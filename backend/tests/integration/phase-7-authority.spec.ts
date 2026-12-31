import { randomUUID } from 'node:crypto';
import { Controller, Get, Post, Req, HttpCode, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { makeValidSummarySnapshot } from '../fixtures/summary-snapshot-fixture';
import type { Request } from 'express';
import request from 'supertest';
import { AuditController } from '../../src/audit/audit.controller';
import { AuditQueryService } from '../../src/audit/audit-query.service';
import { DatabaseService } from '../../src/platform/database.service';
import { SafeErrorFilter } from '../../src/platform/error.filter';
import { SESSION_COOKIE } from '../../src/identity-access/csrf.service';
import { SecurityPrimitivesService } from '../../src/identity-access/security-primitives.service';
import { AuthService } from '../../src/identity-access/auth.service';
import {
  ReportCommandService,
  reportSourceKey,
  type ReportFacts,
} from '../../src/statistics-reporting/report-command.service';
import { reportSuite, seedReports } from './phase-7-suite';
import { holdCommittedRow, runCommittedRace, waitForLockWaiters } from '../fixtures/committed-race';

reportSuite('UC22 protected HTTP command seam', () => {
  const origin = 'https://localhost:8443';
  const security = new SecurityPrimitivesService();
  let app: INestApplication, db: DatabaseService, auth: AuthService, guard: ReportCommandService;
  let accounts: Awaited<ReturnType<typeof seedReports>>['accounts'];
  let seasonId: string, caseId: string, versionId: string;
  let facts: ReportFacts;
  let basis: string;
  let applications: number;
  let discoveries = 0;
  let simulateTopologyChange = false;
  let action: 'SUMMARY_CONFIRMED' | 'SUMMARY_RETURNED' = 'SUMMARY_CONFIRMED';
  @Controller()
  class Probe {
    @Get('history') history(@Req() req: Request) {
      return guard.history(
        req,
        req.get('X-Test-Season') ?? seasonId,
        'SeasonSummaryCase',
        req.get('X-Test-Case') ?? caseId,
        {
          page: 1,
          pageSize: 10,
          actionCode: action,
        },
      );
    }
    @Post('command')
    @HttpCode(200)
    command(@Req() req: Request) {
      return guard.execute(
        req,
        {
          seasonId: req.get('X-Test-Season') ?? seasonId,
          action,
          caseId: req.get('X-Test-Case') ?? caseId,
          versionId: req.get('X-Test-Version') ?? versionId,
          expectedRevision: req.body.expectedRevision,
          reason: req.body.reason,
          sourceKey: req.body.sourceKey,
        },
        {
          discover: simulateTopologyChange
            ? async () =>
                ++discoveries === 1
                  ? []
                  : [{ kind: 'account', key: accounts.manager, mode: 'shared' }]
            : undefined,
          load: async (context) => {
            const row = await context.db.seasonSummaryCase.findUniqueOrThrow({
              where: { id: caseId },
            });
            return { ...facts, revision: row.revision };
          },
          review: async () => ({
            current: { official: basis },
            stored: { official: facts.sourceId },
            content: { total: 2 },
          }),
          apply: async (context) => {
            applications++;
            const row = await context.db.seasonSummaryCase.update({
              where: { id: caseId },
              data: { revision: { increment: 1 } },
            });
            return {
              caseId,
              versionId,
              revision: row.revision,
              state: action === 'SUMMARY_RETURNED' ? 'RETURNED' : 'CONFIRMED',
              sourceId: facts.sourceId,
            };
          },
        },
      );
    }
  }
  beforeAll(async () => {
    const seed = await seedReports('integration', ['empty', 'empty'], 4);
    accounts = seed.accounts;
    seasonId = seed.seasons[0].seasonId;
    db = new DatabaseService(process.env.TEST_DATABASE_URL!);
    auth = new AuthService(db);
    guard = new ReportCommandService(db, auth, origin);
    const seasonRow = await db.client.season.findUniqueOrThrow({ where: { id: seasonId } });
    caseId = (await db.client.seasonSummaryCase.create({ data: { seasonId } })).id;
    versionId = (
      await db.client.seasonSummaryVersion.create({
        data: {
          seasonId,
          caseId,
          versionNumber: 1,
          preparedBy: accounts.manager,
          basisStatisticsRevision: 0n,
          sourceSnapshot: makeValidSummarySnapshot(
            { regulationVersionId: seasonRow.currentRegulationVersionId! },
            'phase-7-authority',
          ),
          reportDate: new Date('2026-12-28T00:00:00.000Z'),
        },
      })
    ).id;
    const module = await Test.createTestingModule({
      controllers: [Probe, AuditController],
      providers: [{ provide: AuditQueryService, useValue: new AuditQueryService(db, auth) }],
    }).compile();
    app = module.createNestApplication();
    app.useGlobalFilters(new SafeErrorFilter());
    await app.init();
  }, 180000);
  afterAll(async () => {
    await app?.close();
    await db?.close();
  });
  beforeEach(async () => {
    action = 'SUMMARY_CONFIRMED';
    basis = randomUUID();
    const row = await db.client.seasonSummaryCase.findUniqueOrThrow({ where: { id: caseId } });
    facts = {
      seasonId,
      caseId,
      versionId,
      revision: row.revision,
      state: 'SUBMITTED',
      preparedBy: accounts.manager,
      editors: [],
      sourceId: basis,
    };
    discoveries = 0;
    applications = 0;
    simulateTopologyChange = false;
  });
  async function session(accountId: string) {
    const account = await db.client.account.findUniqueOrThrow({ where: { id: accountId } });
    const now = await db.now();
    const { token, tokenHash, csrfToken } = security.createSessionTokens();
    const row = await db.client.session.create({
      data: {
        accountId,
        tokenHash,
        csrfToken,
        accountAuthRevision: account.authRevision,
        createdAt: now,
        lastActivityAt: now,
        absoluteExpiresAt: security.sessionExpiry(now),
      },
    });
    return { id: row.id, cookie: SESSION_COOKIE + '=' + token, csrfToken, token };
  }
  async function client(actor: keyof typeof accounts = 'reviewer') {
    const accountId = accounts[actor];
    const live = await session(accountId);
    const sourceKey = reportSourceKey(accountId, action, facts, {
      current: { official: basis },
      content: { total: 2 },
    });
    const key = randomUUID();
    const post = (body = {}, id: string = key) =>
      request(app.getHttpServer())
        .post('/command')
        .set('Cookie', live.cookie)
        .set('Origin', origin)
        .set('X-CSRF-Token', live.csrfToken)
        .set('Idempotency-Key', id)
        .send({ expectedRevision: String(facts.revision), sourceKey, ...body });
    const history = () => request(app.getHttpServer()).get('/history').set('Cookie', live.cookie);
    const audit = () =>
      request(app.getHttpServer())
        .get('/api/v1/audit-logs')
        .query({ objectId: caseId })
        .set('Cookie', live.cookie);
    return { ...live, sourceKey, post, history, audit };
  }
  test.each(['admin', 'other', 'officer', 'manager'] as const)(
    'denies %s as decision maker',
    async (actor) => {
      await (await client(actor)).post().expect(403);
    },
  );
  test('projects only direct manager actions and refuses cross-season history', async () => {
    const reviewer = await client();
    expect((await auth.current(reviewer.token))?.data).toMatchObject({
      reportCapabilities: expect.arrayContaining([
        expect.objectContaining({
          seasonId,
          actions: expect.arrayContaining(['SUMMARY_CONFIRMED', 'REPORT_EXPORT']),
        }),
      ]),
    });
    expect((await auth.current((await client('officer')).token))?.data).toMatchObject({
      reportCapabilities: [],
    });
    const other = await db.client.season.findFirstOrThrow({ where: { id: { not: seasonId } } });
    await reviewer.history().set('X-Test-Season', other.id).expect(404);
  });
  test.each([
    ['reviewer', 404, 'NOT_FOUND'],
    ['admin', 403, 'ACCESS_DENIED'],
    ['revoked', 401, 'PERMISSION_CHANGED'],
  ] as const)(
    'checks %s access before reporting missing resources',
    async (actor, status, code) => {
      const c = await client(actor === 'revoked' ? 'reviewer' : actor);
      if (actor === 'revoked')
        await db.client.session.update({
          where: { id: c.id },
          data: { revokedAt: await db.now() },
        });
      const absent = randomUUID();
      for (const send of [
        () => c.history().set('X-Test-Case', absent),
        () => c.post().set('X-Test-Case', absent),
        () => c.post().set('X-Test-Version', absent),
      ]) {
        const response = await send();
        expect([response.status, response.body.error?.code]).toEqual([status, code]);
      }
    },
  );
  test('session and CSRF take precedence over an absent season on reads and writes', async () => {
    const c = await client();
    const absent = randomUUID();
    const history = () => c.history().set('X-Test-Season', absent);
    const command = () => c.post().set('X-Test-Season', absent);
    await command().set('X-CSRF-Token', 'invalid').expect(403);
    await history().expect(404);
    await command().expect(404);
    await db.client.session.update({ where: { id: c.id }, data: { revokedAt: await db.now() } });
    await history().expect(401);
    await command().expect(401);
  });
  test('requires a current session and independent editor history', async () => {
    await request(app.getHttpServer()).post('/command').set('Origin', origin).send({}).expect(401);
    facts.editors = [accounts.reviewer];
    await (await client()).post().expect(403);
  });
  test('rejects a revoked session before disclosing scope', async () => {
    const c = await client();
    await db.client.session.update({ where: { id: c.id }, data: { revokedAt: await db.now() } });
    await c.post().expect(401);
  });
  test('denies password-only sessions and stale generations', async () => {
    const c = await client();
    const where = { id: accounts.reviewer };
    await db.client.account.update({
      where,
      data: { mustChangePassword: true, temporaryPasswordExpiresAt: new Date(Date.now() + 60000) },
    });
    try {
      await c.post().expect(403);
    } finally {
      await db.client.account.update({
        where,
        data: {
          mustChangePassword: false,
          temporaryPasswordExpiresAt: null,
          authRevision: { increment: 1 },
        },
      });
    }
    await c.post().expect(401);
  });
  test('rejects foreign origin, incorrect CSRF, wrong scope and stale reviews', async () => {
    const c = await client();
    await c.post().set('Origin', 'https://example.org').expect(403);
    await c.post().set('X-CSRF-Token', 'bad').expect(403);
    facts.seasonId = randomUUID();
    await c.post().expect(404);
    facts.seasonId = seasonId;
    await c.post({ expectedRevision: '999' }).expect(409);
    await c.post({ sourceKey: 'malformed' }).expect(400);
    await c.post({ sourceKey: '0'.repeat(64) }).expect(409);
    basis = randomUUID();
    await (await client()).post().expect(409);
  });
  test.each([
    ['blank', ' \r\n\t '],
    ['too long', 'a'.repeat(2001)],
    ['non-string', 42],
    ['NUL-containing', 'a\0b'],
    ['malformed Unicode', 'a\ud800b'],
  ])('rejects a %s confirmation reason before applying the decision', async (_, reason) => {
    const c = await client();
    const prior = (await c.history().expect(200)).body.total;
    await c.post({ reason }).expect(400);
    expect(applications).toBe(0);
    expect((await c.history().expect(200)).body.total).toBe(prior);
    // The same key and revision must remain usable with the optional reason omitted.
    await c.post().expect(200);
    expect(applications).toBe(1);
  });
  test('accepts 2,000 normalized Unicode code points and replays equivalent input', async () => {
    const c = await client();
    const reason = '⚽'.repeat(1998) + '🏆é';
    await c.post({ reason: ' ' + reason.normalize('NFD') + ' ' }).expect(200);
    await c.post({ reason }).expect(200);
    expect(applications).toBe(1);
    expect((await c.history().expect(200)).body.items[0].reason).toBe(reason);
  });
  test('normalizes CRLF and bare CR in audit history and replays the LF-only reason', async () => {
    const c = await client();
    const prior = (await c.history().expect(200)).body.total;
    const first = await c.post({ reason: 'Line one\r\nLine two\rLine three' }).expect(200);
    const reason = 'Line one\nLine two\nLine three';
    const history = (await c.history().expect(200)).body;
    expect(history.total).toBe(prior + 1);
    expect(history.items[0].reason).toBe(reason);

    const replay = await c.post({ reason }).expect(200);
    expect(replay.body).toEqual(first.body);
    expect(applications).toBe(1);
    expect((await c.history().expect(200)).body.total).toBe(prior + 1);
  });
  test('an independent manager can return a stale submission with a reason and no source key', async () => {
    action = 'SUMMARY_RETURNED';
    const c = await client();
    basis = randomUUID();
    const body = { sourceKey: undefined, reason: 'Changed official sources' };
    await c.post({ sourceKey: undefined }).expect(400);
    await c.post({ sourceKey: undefined, reason: '  ' }).expect(400);
    await c.post({ sourceKey: undefined, reason: 'x'.repeat(2001) }).expect(400);
    expect(applications).toBe(0);
    await c.post(body).expect(200);
    await c.post({ ...body, reason: ' Changed official sources ' }).expect(200);
    await c.post({ ...body, reason: 'Different reason' }).expect(409);
    expect((await c.history().expect(200)).body.items[0]).toMatchObject({
      reason: body.reason,
      after: { state: 'RETURNED', sourceId: facts.sourceId },
    });
  });
  test('UC04 exposes only report metadata before and after losing UC22 access', async () => {
    const reviewer = await client();
    const admin = await client('admin');
    const reason = 'Private report review ' + randomUUID();
    await reviewer.post({ reason }).expect(200);
    await reviewer.audit().expect(403);
    const event = (await reviewer.history().expect(200)).body.items[0];
    expect(event).toMatchObject({
      reason,
      before: { state: 'SUBMITTED' },
      after: { versionId, sourceId: basis },
    });
    async function checkMetadata() {
      const { body } = await admin.audit().expect(200);
      expect(body.items).toContainEqual(
        expect.objectContaining({
          id: event.id,
          actorId: accounts.reviewer,
          occurredAt: event.occurredAt,
          actionCode: 'SUMMARY_CONFIRMED',
          objectKind: 'SeasonSummaryCase',
          objectId: caseId,
          seasonId,
          outcome: 'SUCCESS',
          reason: null,
          before: null,
          after: null,
        }),
      );
      for (const value of [reason, versionId, basis, reviewer.sourceKey])
        expect(JSON.stringify(body)).not.toContain(value);
    }
    await admin.history().expect(403);
    await checkMetadata();
    const { id } = await db.client.seasonRoleAssignment.create({
      data: {
        seasonId,
        accountId: accounts.admin,
        roleCode: 'SEASON_MANAGER',
        grantedBy: accounts.manager,
        grantedAt: await db.now(),
      },
    });
    try {
      expect((await admin.history().expect(200)).body.items[0]).toEqual(event);
      await checkMetadata();
    } finally {
      await db.client.seasonRoleAssignment.update({
        where: { id },
        data: { revokedAt: await db.now() },
      });
    }
    await admin.history().expect(403);
    await checkMetadata();
  });
  test('a closed season permits history but denies a new decision', async () => {
    const c = await client();
    const where = { id: seasonId };
    await db.client.season.update({ where, data: { state: 'CLOSED' } });
    try {
      await c.post().expect(409);
      await c.history().expect(200);
    } finally {
      await db.client.season.update({ where, data: { state: 'OPEN' } });
    }
  });
  test('rolls back effect and receipt on a failed audit insert', async () => {
    const c = await client();
    const prior = (await c.history().expect(200)).body.total;
    await db.client.$executeRawUnsafe(
      "ALTER TABLE audit_record ADD CONSTRAINT p7_fault CHECK(action_code <> 'SUMMARY_CONFIRMED') NOT VALID",
    );
    try {
      await c.post().expect(500);
    } finally {
      await db.client.$executeRawUnsafe('ALTER TABLE audit_record DROP CONSTRAINT p7_fault');
    }
    expect((await c.history().expect(200)).body.total).toBe(prior);
    await c.post().expect(200);
  });
  test('two different keys contend for one revision and only one decision commits', async () => {
    const c = await client();
    const prior = (await c.history().expect(200)).body.total;
    const keys = [randomUUID(), randomUUID()];
    const release = await holdCommittedRow(db, {
      kind: 'account',
      key: accounts.reviewer,
      mode: 'exclusive',
    });
    const results = await runCommittedRace<request.Response>(release, async (start) => {
      for (const key of keys) start(c.post({}, key));
      await waitForLockWaiters(db, '"account"', 2);
    });
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    const winner = results.findIndex((r) => r.status === 200);
    expect(results[1 - winner].body.error.code).toBe('REVISION_CONFLICT');
    expect(results[winner].body.data.revision).toBe(String(facts.revision + 1n));
    expect((await c.post({}, keys[winner]).expect(200)).body).toEqual(results[winner].body);
    expect((await c.history().expect(200)).body.total).toBe(prior + 1);
  });
  test('a live session expiring during a PostgreSQL lock wait cannot commit', async () => {
    const c = await client();
    const reader = await client('manager');
    const prior = (await reader.history().expect(200)).body.total;
    const now = await db.now();
    const expires = new Date(now.getTime() + 5000);
    await db.client.session.update({
      where: { id: c.id },
      data: {
        createdAt: new Date(expires.getTime() - 8 * 60 * 60 * 1000),
        absoluteExpiresAt: expires,
      },
    });
    const release = await holdCommittedRow(db, {
      kind: 'season',
      key: seasonId,
      mode: 'exclusive',
    });
    const [response] = await runCommittedRace<request.Response>(release, async (start) => {
      start(c.post());
      await waitForLockWaiters(db, '"season"');
      const remaining = expires.getTime() - (await db.now()).getTime();
      expect(remaining).toBeGreaterThan(0);
      await new Promise((resolve) => setTimeout(resolve, remaining + 50));
      expect((await db.now()).getTime()).toBeGreaterThanOrEqual(expires.getTime());
    });
    expect([response.status, response.body.error?.code]).toEqual([401, 'SESSION_EXPIRED']);
    expect((await reader.history().expect(200)).body.total).toBe(prior);
    await (await client()).post().expect(200);
  });
  test('ordered restart, concurrent receipt replay, real clock and protected history', async () => {
    simulateTopologyChange = true;
    const c = await client();
    const before = await db.now();
    const prior = (await c.history().expect(200)).body.total;
    const [a, b] = await Promise.all([c.post(), c.post()]);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect(a.body).toEqual(b.body);
    expect(discoveries).toBeGreaterThanOrEqual(6);
    await c.post({ sourceKey: '1'.repeat(64) }).expect(409);
    await c.post({}, randomUUID()).expect(409);
    const history = (await c.history().expect(200)).body;
    expect(history.total).toBe(prior + 1);
    expect(history.items[0]).toMatchObject({
      actorId: accounts.reviewer,
      after: { versionId, sourceId: basis },
      before: { state: 'SUBMITTED' },
    });
    expect(new Date(history.items[0].occurredAt).getTime()).toBeGreaterThanOrEqual(
      before.getTime(),
    );
    expect(JSON.stringify(history)).not.toContain(c.sourceKey);
    await (await client('admin')).history().expect(403);
    const { id } = await db.client.seasonRoleAssignment.findFirstOrThrow({
      where: { accountId: accounts.reviewer, seasonId, revokedAt: null },
    });
    await db.client.seasonRoleAssignment.update({
      where: { id },
      data: { revokedAt: await db.now() },
    });
    try {
      await c.post().expect(403);
      await c.history().expect(403);
    } finally {
      await db.client.seasonRoleAssignment.update({ where: { id }, data: { revokedAt: null } });
    }
  });
});
