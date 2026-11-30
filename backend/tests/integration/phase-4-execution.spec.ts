import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { ApplicationError } from '../../src/platform/application-error';
import { BusinessExecutionService } from '../../src/platform/business-execution';
import {
  CommandReceiptService,
  type ReceiptCommand,
} from '../../src/platform/command-receipt.service';
import { LockSetChanged, type LockResource } from '../../src/platform/transaction-context';
import { setupPhase3HttpFixture } from './phase-3-fixtures';
import { RegulationActivationService } from '../../src/season-regulations/regulation-activation.service';
import {
  discoverSeasonWithDueRules,
  resolveEffectiveRegulationWithInstant,
} from '../../src/season-regulations/season-write-context';
import { waitForBlockedBy } from '../fixtures/test-clock';
import { withPostgresClients } from '../fixtures/postgres-clients';

describe('PHASE 4 transaction and exact approval receipt foundation', () => {
  const fixture = setupPhase3HttpFixture();

  async function versions() {
    const db = fixture.database.client;
    const seasonId = fixture.seasons[0].id;
    const preparedBy = fixture.staff.seasonManagerA;
    const initialCase = await db.scheduleCase.create({ data: { seasonId } });
    const initial = await db.scheduleVersion.create({
      data: {
        seasonId,
        caseId: initialCase.id,
        preparedBy,
        versionNumber: 1,
      },
    });
    const changeCase = await db.scheduleChangeCase.create({ data: { seasonId } });
    const change = await db.scheduleChangeVersion.create({
      data: {
        seasonId,
        caseId: changeCase.id,
        preparedBy,
        versionNumber: 1,
        action: 'ALLOCATE',
      },
    });
    return { seasonId, initialCase, initial, changeCase, change };
  }

  it('locks actual scheduling rows with dedicated group-8 kinds and rejects an absent Match row', async () => {
    const rows = await versions();
    const locks: LockResource[] = [
      { kind: 'scheduleVersion', key: rows.initial.id, mode: 'exclusive' },
      { kind: 'scheduleCase', key: rows.initialCase.id, mode: 'shared' },
      { kind: 'scheduleChangeVersion', key: rows.change.id, mode: 'shared' },
      { kind: 'scheduleChangeCase', key: rows.changeCase.id, mode: 'exclusive' },
    ];
    await fixture.database.write(
      locks,
      async () => {},
      async (context) => {
        context.assertLockCoverage(locks);
        await expect(
          context.db.scheduleVersion.findUniqueOrThrow({ where: { id: rows.initial.id } }),
        ).resolves.toMatchObject({ state: 'DRAFT' });
      },
    );
    const matchId = randomUUID();
    await expect(
      fixture.database.write(
        [{ kind: 'match', key: matchId, mode: 'exclusive' }],
        async () => {},
        async () => {},
      ),
    ).rejects.toMatchObject({ kind: 'match', key: matchId });
  });

  it('binds canonical normalized evidence and exact acknowledgement item sets without retaining raw evidence in receipts', () => {
    const receipts = new CommandReceiptService();
    const first = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const second = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    const digest = receipts.schedulingEvidenceDigest({
      acknowledgedOutsideSeasonItemIds: [second, first],
      noPlayEvidence: [
        {
          matchId: first.toUpperCase(),
          summary: '  Đã kiểm tra\r\nChưa thi đấu  ',
          reference: ' Biên bản ',
        },
      ],
    });
    expect(digest).toMatch(/^[0-9a-f]{64}$/);
    expect(
      receipts.schedulingEvidenceDigest({
        acknowledgedOutsideSeasonItemIds: [first.toUpperCase(), second],
        noPlayEvidence: [
          { reference: 'Biên bản', summary: 'Đã kiểm tra\nChưa thi đấu', matchId: first },
        ],
      }),
    ).toBe(digest);
    expect(
      receipts.schedulingEvidenceDigest({
        acknowledgedOutsideSeasonItemIds: [first],
        noPlayEvidence: [
          { matchId: first, summary: 'Đã kiểm tra\nChưa thi đấu', reference: 'Biên bản' },
        ],
      }),
    ).not.toBe(digest);
    expect(() =>
      receipts.schedulingEvidenceDigest({ acknowledgedOutsideSeasonItemIds: [first, first] }),
    ).toThrow(ApplicationError);
    expect(() =>
      receipts.schedulingEvidenceDigest({
        acknowledgedOutsideSeasonItemIds: [],
        noPlayEvidence: [{ matchId: first, summary: '   ' }],
      }),
    ).toThrow(ApplicationError);
    expect(() =>
      receipts.schedulingEvidenceDigest({
        acknowledgedOutsideSeasonItemIds: [],
        noPlayEvidence: [{ matchId: first, summary: 'Hợp lệ', reference: '🦉'.repeat(501) }],
      }),
    ).toThrow(ApplicationError);
  });

  it('rejects sparse receipt evidence arrays while retaining valid empty sets', () => {
    const receipts = new CommandReceiptService();
    expect(() =>
      receipts.schedulingEvidenceDigest({ acknowledgedOutsideSeasonItemIds: new Array<string>(1) }),
    ).toThrow(ApplicationError);
    expect(() =>
      receipts.schedulingEvidenceDigest({
        acknowledgedOutsideSeasonItemIds: [],
        noPlayEvidence: new Array<{ matchId: string; summary: string }>(1),
      }),
    ).toThrow(ApplicationError);
    expect(receipts.schedulingEvidenceDigest({ acknowledgedOutsideSeasonItemIds: [] })).toBe(
      receipts.schedulingEvidenceDigest({
        acknowledgedOutsideSeasonItemIds: [],
        noPlayEvidence: [],
      }),
    );
  });

  it.each(['SCHEDULE_INITIAL_APPROVED', 'SCHEDULE_CHANGE_APPROVED'] as const)(
    '%s recovers its exact outcome before stale/time/source checks, but rechecks current access',
    async (action) => {
      const rows = await versions();
      const receipts = new CommandReceiptService();
      const execution = new BusinessExecutionService(fixture.database, receipts);
      const actor = fixture.staff.seasonManagerB;
      const version = action === 'SCHEDULE_INITIAL_APPROVED' ? rows.initial : rows.change;
      const command = {
        action,
        key: randomUUID(),
        targetId: version.id,
        payload: {
          expectedRevision: '1',
          submittedVersionId: version.id,
          reviewedContentDigest: 'a'.repeat(64),
          reviewedBasisDigest: 'b'.repeat(64),
          decisionEvidenceDigest: receipts.schedulingEvidenceDigest({
            acknowledgedOutsideSeasonItemIds: [],
          }),
        },
      };
      let firstExecutionChecks = 0;
      const run = (input = command) =>
        execution.executeCritical(
          {
            principal: { kind: 'session', accountId: actor },
            locks: [
              { kind: 'account', key: actor, mode: 'shared' },
              { kind: 'season', key: rows.seasonId, mode: 'exclusive' },
            ],
            authority: async (context) => {
              const role = await context.db.seasonRoleAssignment.findFirst({
                where: {
                  accountId: actor,
                  seasonId: rows.seasonId,
                  roleCode: 'SEASON_MANAGER',
                  revokedAt: null,
                },
              });
              if (!role) throw new ApplicationError(403, 'ACCESS_DENIED', 'Không có quyền.');
            },
          },
          input,
          async (context) => {
            firstExecutionChecks++;
            if (firstExecutionChecks > 1)
              throw new ApplicationError(409, 'BASIS_CHANGED', 'Cơ sở đã đổi.');
            await context.db.scheduleCase.update({
              where: { id: rows.initialCase.id },
              data: { revision: { increment: 1 } },
            });
            return { status: 200, data: { id: version.id, revision: '2' } };
          },
          async (_context, outcome) => outcome,
        );
      const expected = { status: 200, data: { id: version.id, revision: '2' } };
      expect(await run()).toEqual(expected);
      fixture.clock.set(new Date('2026-08-10T22:00:00.000Z'));
      expect(await run()).toEqual(expected);
      expect(firstExecutionChecks).toBe(1);
      await expect(
        run({ ...command, payload: { ...command.payload, reviewedBasisDigest: 'c'.repeat(64) } }),
      ).rejects.toMatchObject({ code: 'IDEMPOTENCY_KEY_REUSED' });
      await expect(
        run({
          ...command,
          payload: { ...command.payload, decisionEvidenceDigest: 'd'.repeat(64) },
        }),
      ).rejects.toMatchObject({ code: 'IDEMPOTENCY_KEY_REUSED' });
      const receipt = await fixture.database.client.commandReceipt.findFirstOrThrow({
        where: { requestKey: command.key },
      });
      expect(receipt.expiresAt!.getTime() - receipt.completedAt!.getTime()).toBe(86400000);
      expect(receipt.responseData).toEqual(expected.data);
      await fixture.database.client.seasonRoleAssignment.updateMany({
        where: { accountId: actor, seasonId: rows.seasonId, revokedAt: null },
        data: { revokedAt: await fixture.database.now() },
      });
      await expect(run()).rejects.toMatchObject({ status: 403 });
      expect(firstExecutionChecks).toBe(1);
    },
  );

  it('reuses Season-owned effective-rule resolution and blocks a Closed season', async () => {
    const seasonId = fixture.seasons[0].id;
    const rule = await fixture.seedEffectiveRegulation(seasonId);
    const activation = fixture.app.get(RegulationActivationService);
    const run = () =>
      fixture.database.write(
        [],
        async () => {},
        (context) =>
          resolveEffectiveRegulationWithInstant(context, seasonId.toUpperCase(), activation),
        (db) => discoverSeasonWithDueRules(db, seasonId, activation),
      );
    const current = await run();
    expect(current.regulation.id).toBe(rule.versionId);
    expect(current.resolvedAt).toEqual(new Date('2026-08-10T10:00:00.000Z'));
    await fixture.database.client.season.update({
      where: { id: seasonId },
      data: { state: 'CLOSED' },
    });
    await expect(run()).rejects.toMatchObject({ code: 'STATE_CONFLICT' });
  });

  it.each(['40001', '40P01'] as const)(
    'limits confirmed PostgreSQL %s rollbacks to three total attempts',
    async (code) => {
      let attempts = 0;
      const marker = `p4-rollback-${randomUUID()}`;
      await expect(
        fixture.database.write(
          [],
          async () => {},
          async (context) => {
            attempts++;
            await context.db.systemGuard.create({ data: { key: marker } });
            // A real PostgreSQL error aborts the transaction; only its approved rollback code varies.
            await context.db.$executeRawUnsafe(
              `DO $$ BEGIN RAISE EXCEPTION 'isolated retry probe' USING ERRCODE = '${code}'; END $$`,
            );
          },
        ),
      ).rejects.toMatchObject({ code: 'TRANSACTION_UNAVAILABLE' });
      expect(attempts).toBe(3);
      expect(
        await fixture.database.client.systemGuard.findUnique({ where: { key: marker } }),
      ).toBeNull();
    },
  );

  it('expires a receipt at exactly 24 hours while retaining the owner revision guard against duplicate effect', async () => {
    const rows = await versions();
    const receipts = new CommandReceiptService();
    const command: ReceiptCommand = {
      accountId: fixture.staff.seasonManagerB,
      action: 'SCHEDULE_INITIAL_APPROVED',
      key: randomUUID(),
      targetId: rows.initial.id,
      payload: {
        expectedRevision: '1',
        submittedVersionId: rows.initial.id,
        reviewedContentDigest: 'a'.repeat(64),
        reviewedBasisDigest: 'b'.repeat(64),
        decisionEvidenceDigest: receipts.schedulingEvidenceDigest({
          acknowledgedOutsideSeasonItemIds: [],
        }),
      },
    };
    const run = () =>
      fixture.database.write(
        [{ kind: 'season', key: rows.seasonId, mode: 'exclusive' }],
        async () => {},
        (context) =>
          receipts.execute(
            context,
            command,
            async (current) => {
              const schedule = await current.db.scheduleCase.findUniqueOrThrow({
                where: { id: rows.initialCase.id },
              });
              if (schedule.revision !== 1n)
                throw new ApplicationError(409, 'REVISION_CONFLICT', 'Phiên bản đã đổi.');
              await current.db.scheduleCase.update({
                where: { id: schedule.id },
                data: { revision: { increment: 1 } },
              });
              return { status: 200, data: { id: rows.initial.id, revision: '2' } };
            },
            async (_current, outcome) => outcome,
          ),
      );
    await run();
    fixture.clock.set(new Date('2026-08-11T10:00:00.000Z'));
    await expect(run()).rejects.toMatchObject({ code: 'REVISION_CONFLICT' });
    expect(
      await fixture.database.client.scheduleCase.findUniqueOrThrow({
        where: { id: rows.initialCase.id },
      }),
    ).toMatchObject({ revision: 2n });
  });

  it('restarts the entire acquisition when rediscovery introduces an earlier Club guard', async () => {
    const rows = await versions();
    const { club } = await fixture.seedClubAndStadium('COVERAGE');
    let discoveries = 0;
    const transactionIds = new Set<string>();
    const version: LockResource = { kind: 'scheduleVersion', key: rows.initial.id, mode: 'shared' };
    const clubLock: LockResource = { kind: 'club', key: club.id, mode: 'exclusive' };
    await fixture.database.write(
      [{ kind: 'season', key: rows.seasonId, mode: 'exclusive' }],
      async () => {},
      async (context) => {
        context.assertLockCoverage([version, clubLock]);
        await context.db.scheduleCase.update({
          where: { id: rows.initialCase.id },
          data: { revision: { increment: 1 } },
        });
      },
      async (db) => {
        transactionIds.add(
          (await db.$queryRaw<Array<{ id: string }>>`SELECT txid_current()::text AS id`)[0].id,
        );
        return ++discoveries === 1 ? [version] : [version, clubLock];
      },
    );
    expect(transactionIds.size).toBe(2);
    expect(
      await fixture.database.client.scheduleCase.findUniqueOrThrow({
        where: { id: rows.initialCase.id },
      }),
    ).toMatchObject({ revision: 2n });
    let attempts = 0;
    await expect(
      fixture.database.write(
        [],
        async () => {},
        async () => {
          attempts++;
          throw new LockSetChanged();
        },
      ),
    ).rejects.toMatchObject({ code: 'TRANSACTION_UNAVAILABLE' });
    expect(attempts).toBe(3);
  });

  it('takes Club before scheduling cases, and scheduling cases before versions, despite reversed input', async () => {
    const rows = await versions();
    const { club } = await fixture.seedClubAndStadium('ORDER');
    const observer = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
    let pending: Promise<void> | undefined;
    let failed = false;
    let originalError: unknown;
    let pendingFailed = false;
    let pendingError: unknown;
    try {
      await withPostgresClients(observer, 2, async ([clubHolder, caseHolder]) => {
        await clubHolder.query('BEGIN');
        await caseHolder.query('BEGIN');
        await clubHolder.query('SELECT id FROM club WHERE id=$1 FOR UPDATE', [club.id]);
        await caseHolder.query('SELECT id FROM schedule_case WHERE id=$1 FOR UPDATE', [
          rows.initialCase.id,
        ]);
        const clubPid = (await clubHolder.query('SELECT pg_backend_pid() AS pid')).rows[0]
          .pid as number;
        const casePid = (await caseHolder.query('SELECT pg_backend_pid() AS pid')).rows[0]
          .pid as number;
        pending = fixture.database.write(
          [
            { kind: 'scheduleVersion', key: rows.initial.id, mode: 'exclusive' },
            { kind: 'scheduleCase', key: rows.initialCase.id, mode: 'exclusive' },
            { kind: 'club', key: club.id, mode: 'exclusive' },
          ],
          async () => {},
          async () => {},
        );
        await waitForBlockedBy(observer, clubPid);
        // NOWAIT proves the waiting transaction did not prematurely acquire the later version.
        await caseHolder.query('SELECT id FROM schedule_version WHERE id=$1 FOR UPDATE NOWAIT', [
          rows.initial.id,
        ]);
        await caseHolder.query('ROLLBACK');
        await caseHolder.query('BEGIN');
        await caseHolder.query('SELECT id FROM schedule_case WHERE id=$1 FOR UPDATE', [
          rows.initialCase.id,
        ]);
        await clubHolder.query('ROLLBACK');
        await waitForBlockedBy(observer, casePid);
        await clubHolder.query('BEGIN');
        await clubHolder.query('SELECT id FROM schedule_version WHERE id=$1 FOR UPDATE NOWAIT', [
          rows.initial.id,
        ]);
      });
    } catch (error) {
      failed = true;
      originalError = error;
    } finally {
      try {
        await pending;
      } catch (error) {
        pendingFailed = true;
        pendingError = error;
      }
    }
    if (failed) throw originalError;
    if (pendingFailed) throw pendingError;
  });
});
