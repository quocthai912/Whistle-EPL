import { randomUUID } from 'node:crypto';
import { DatabaseService } from '../../src/platform/database.service';
import { BusinessExecutionService } from '../../src/platform/business-execution';
import { ApplicationError } from '../../src/platform/application-error';
import { ResultsExecution } from '../../src/match-results/results-execution';
import { assertIsolatedTarget } from '../fixtures/isolated-target.guard';
import { createPhase1Fixtures, resetPhase1Fixtures } from '../fixtures/phase-1-fixtures';
import { auditPayload, validateAuditEvent } from '../../src/audit/audit-payload.policy';

describe('Results command execution through the shared transaction interface', () => {
  const database = new DatabaseService(assertIsolatedTarget(process.env.TEST_DATABASE_URL ?? ''));
  const execution = new ResultsExecution(new BusinessExecutionService(database));
  let base: Awaited<ReturnType<typeof createPhase1Fixtures>>;
  beforeAll(async () => {
    await resetPhase1Fixtures(process.env.TEST_DATABASE_URL!, 'RESET_ISOLATED_TEST_DATABASE');
    base = await createPhase1Fixtures(process.env.TEST_DATABASE_URL!);
  });
  afterAll(async () => {
    await database.close();
  });
  it('reconciles an unchanged intent only while current authority remains valid', async () => {
    let allowed = true;
    const scope = {
      principal: { kind: 'session' as const, accountId: base.accounts[0].id },
      locks: [{ kind: 'season' as const, key: base.seasons[0].id, mode: 'exclusive' as const }],
      authority: async () => {
        if (!allowed) throw new ApplicationError(403, 'ACCESS_DENIED', 'Access revoked');
      },
    };
    const command = {
      action: 'MATCH_REPORT_DRAFT_CREATED' as const,
      key: randomUUID(),
      targetId: base.seasons[0].id,
      payload: {
        seasonId: base.seasons[0].id,
        expectedMatchRevision: '1',
        contentDigest: 'a'.repeat(64),
      },
    };
    const acknowledgement = { status: 201 as const, data: { id: randomUUID(), revision: '1' } };
    expect(await execution.execute(scope, command, async () => acknowledgement)).toEqual(
      acknowledgement,
    );
    expect(
      await execution.execute(scope, command, async () => {
        throw new Error('A replay must not execute another mutation');
      }),
    ).toEqual(acknowledgement);
    await expect(
      execution.execute(
        scope,
        { ...command, payload: { ...command.payload, contentDigest: 'b'.repeat(64) } },
        async () => acknowledgement,
      ),
    ).rejects.toMatchObject({ code: 'IDEMPOTENCY_KEY_REUSED' });
    allowed = false;
    await expect(
      execution.execute(scope, command, async () => acknowledgement),
    ).rejects.toMatchObject({ code: 'ACCESS_DENIED' });
  });
  it('rolls back work and receipt when authority expires during execution', async () => {
    const seasonId = base.seasons[0].id;
    let allowed = true;
    const before = await database.client.season.findUniqueOrThrow({ where: { id: seasonId } });
    const key = randomUUID();
    await expect(
      execution.execute(
        {
          principal: { kind: 'session', accountId: base.accounts[0].id },
          locks: [{ kind: 'season', key: seasonId, mode: 'exclusive' }],
          authority: async () => {
            if (!allowed) throw new ApplicationError(403, 'ACCESS_DENIED', 'Access expired');
          },
        },
        {
          action: 'MATCH_REPORT_DRAFT_CREATED',
          key,
          targetId: seasonId,
          payload: { seasonId, expectedMatchRevision: '1', contentDigest: 'a'.repeat(64) },
        },
        async (context) => {
          await context.db.season.update({
            where: { id: seasonId },
            data: { revision: { increment: 1n } },
          });
          allowed = false;
          return { status: 201, data: { id: randomUUID(), revision: '1' } };
        },
      ),
    ).rejects.toMatchObject({ code: 'ACCESS_DENIED' });
    expect(
      (await database.client.season.findUniqueOrThrow({ where: { id: seasonId } })).revision,
    ).toBe(before.revision);
    expect(await database.client.commandReceipt.count({ where: { requestKey: key } })).toBe(0);
  });
  it('freezes the caller intent before lock waits and retries only established rollbacks', async () => {
    const seasonId = base.seasons[0].id;
    const scope = {
      principal: { kind: 'session' as const, accountId: base.accounts[0].id },
      locks: [{ kind: 'season' as const, key: seasonId, mode: 'exclusive' as const }],
      authority: async () => {},
    };
    const command = {
      action: 'MATCH_REPORT_DRAFT_CREATED' as const,
      key: randomUUID(),
      targetId: seasonId,
      payload: { seasonId, expectedMatchRevision: '1', contentDigest: 'c'.repeat(64) },
    };
    const acknowledgement = { status: 201 as const, data: { id: randomUUID(), revision: '1' } };
    const pending = execution.execute(scope, command, async (_context, frozen) => ({
      ...acknowledgement,
      data: { ...acknowledgement.data, revision: frozen.payload.expectedMatchRevision },
    }));
    command.payload.expectedMatchRevision = '2';
    expect(await pending).toEqual(acknowledgement);
    let attempts = 0;
    const before = (await database.client.season.findUniqueOrThrow({ where: { id: seasonId } }))
      .revision;
    const result = await execution.execute(
      scope,
      { ...command, key: randomUUID() },
      async (context) => {
        await context.db.season.update({
          where: { id: seasonId },
          data: { revision: { increment: 1n } },
        });
        attempts++;
        if (attempts < 3)
          await context.db.$executeRawUnsafe(
            "DO $$ BEGIN RAISE EXCEPTION 'controlled serialization rollback' USING ERRCODE='40001'; END $$",
          );
        return acknowledgement;
      },
    );
    expect(result).toEqual(acknowledgement);
    expect(attempts).toBe(3);
    // Independent committed observer verifies failed executions left no partial revision effects.
    expect(
      (await database.client.season.findUniqueOrThrow({ where: { id: seasonId } })).revision,
    ).toBe(before + 1n);
  });
  it('owns bounded Results audit projections and refuses invalid typed acknowledgement evidence', () => {
    const after = {
      matchId: randomUUID(),
      reportVersionId: randomUUID(),
      revision: '1',
      state: 'DRAFT',
      rawRequest: { password: 'fixture must be removed' },
    };
    expect(() => auditPayload('MATCH_REPORT_DRAFT_CREATED', after)).toThrow('allowlist');
    expect(
      auditPayload('MATCH_REPORT_DRAFT_CREATED', {
        matchId: after.matchId,
        reportVersionId: after.reportVersionId,
        revision: after.revision,
        state: after.state,
      }),
    ).toEqual({
      matchId: after.matchId,
      reportVersionId: after.reportVersionId,
      revision: '1',
      state: 'DRAFT',
    });
    expect(() =>
      validateAuditEvent({
        action: 'MATCH_REPORT_DRAFT_CREATED',
        objectKind: 'MatchReportCase',
        objectId: randomUUID(),
        seasonId: base.seasons[0].id,
        outcome: 'SUCCESS',
        after: { ...after, reportVersionId: 'not-a-reference' },
      }),
    ).toThrow('reference');
  });
});
