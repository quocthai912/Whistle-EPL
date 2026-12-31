import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Pool } from 'pg';
import { AppModule } from '../../src/app.module';
import { DatabaseService } from '../../src/platform/database.service';
import { SafeErrorFilter } from '../../src/platform/error.filter';
import { ResponseEnvelopeInterceptor } from '../../src/platform/response-envelope.interceptor';
import { SESSION_COOKIE } from '../../src/identity-access/csrf.service';
import { SecurityPrimitivesService } from '../../src/identity-access/security-primitives.service';
import { WorkbookPool } from '../../src/statistics-reporting/report-workbook.pool';
import { seedReports } from './phase-7-suite';

type Seed = Awaited<ReturnType<typeof seedReports>>;
export type SummaryActor = 'manager' | 'reviewer' | 'other' | 'officer' | 'admin' | 'revoked';
export type SummaryProposal = {
  id: string;
  relatedId: string;
  revision: string;
  caseId?: string;
  versionId?: string;
};
export const summaryReason = 'Đối chiếu tổng kết mùa giải';

export function summaryHttp(
  profiles: Parameters<typeof seedReports>[1] = ['empty', 'ranking'],
  clubCount: 4 | 20 = 4,
  seasonIndex = 1,
  regulationOverrides?: Parameters<typeof seedReports>[3],
) {
  let seed: Seed;
  let app: INestApplication;
  let db: DatabaseService;
  let pool: Pool;
  let rootDir: string;
  let season: Seed['seasons'][number];
  let base: string;
  let summaries: string;
  let now = new Date('2026-12-29T00:00:00Z');
  const workers = new WorkbookPool(require.resolve('../fixtures/phase-7-worker.cjs'));
  const sessions = new Map<SummaryActor, Record<string, string>>();
  const origin = process.env.AUTH_ORIGIN;
  const originalRoot = process.env.REPORT_STAGING_ROOT;

  beforeAll(async () => {
    rootDir = await mkdtemp(join(tmpdir(), 'uc22-summary-test-'));
    process.env.REPORT_STAGING_ROOT = rootDir;
    process.env.AUTH_ORIGIN = 'https://localhost:8443';
    pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
    db = new DatabaseService(process.env.TEST_DATABASE_URL!, { now: async () => now });
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(WorkbookPool)
      .useValue(workers)
      .overrideProvider('REPORT_DELIVERY_TIMEOUT_MS')
      .useValue(2000)
      .overrideProvider(DatabaseService)
      .useValue(db)
      .compile();
    app = module.createNestApplication();
    app.useGlobalFilters(new SafeErrorFilter());
    app.useGlobalInterceptors(new ResponseEnvelopeInterceptor());
    await app.init();
  }, 120000);

  afterEach(async () => {
    jest.restoreAllMocks();
    if (rootDir) {
      for (let i = 0; i < 100 && (await readdir(rootDir)).length; i++) {
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      expect(await readdir(rootDir)).toEqual([]);
    }
  });

  afterAll(async () => {
    await app?.close();
    await db?.close();
    await pool?.end();
    if (origin === undefined) delete process.env.AUTH_ORIGIN;
    else process.env.AUTH_ORIGIN = origin;
    if (originalRoot === undefined) delete process.env.REPORT_STAGING_ROOT;
    else process.env.REPORT_STAGING_ROOT = originalRoot;
    if (rootDir) await rm(rootDir, { recursive: true, force: true });
  });

  beforeEach(async () => {
    now = new Date('2026-12-29T00:00:00Z');
    seed = await seedReports('integration', profiles, clubCount, regulationOverrides);
    season = seed.seasons[seasonIndex];
    base = '/seasons/' + season.seasonId;
    summaries = base + '/summary-versions';
    const security = new SecurityPrimitivesService();
    for (const actor of ['manager', 'reviewer', 'other', 'officer', 'admin', 'revoked'] as const) {
      const accountId = seed.accounts[actor];
      const { token, tokenHash, csrfToken } = security.createSessionTokens();
      const account = await db.client.account.findUniqueOrThrow({ where: { id: accountId } });
      await db.client.session.create({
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
      sessions.set(actor, {
        Cookie: SESSION_COOKIE + '=' + token,
        Origin: 'https://localhost:8443',
        'X-CSRF-Token': csrfToken,
      });
    }
  }, 120000);

  function setNow(next: Date) {
    now = next;
  }

  function rawGet(path: string, actor?: SummaryActor) {
    const req = request(app.getHttpServer()).get('/api/v1' + path);
    return actor ? req.set(sessions.get(actor)!) : req;
  }

  async function get(path: string, actor: SummaryActor = 'manager') {
    const r = await rawGet(path, actor).expect(200);
    return r.body.data;
  }

  function send(
    path: string,
    body: object,
    actor: SummaryActor = 'manager',
    key: string = randomUUID(),
    method: 'post' | 'patch' = 'post',
  ) {
    const client = request(app.getHttpServer());
    return client[method]('/api/v1' + path)
      .set(sessions.get(actor)!)
      .set('Idempotency-Key', key)
      .send(body);
  }

  function download(path: string, previewKey: string, actor: SummaryActor = 'manager') {
    return request(app.getHttpServer())
      .get('/api/v1' + path)
      .set(sessions.get(actor)!)
      .set('X-Report-Preview', previewKey)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
  }

  const readiness = (actor: SummaryActor = 'manager', seasonId = season.seasonId) =>
    get('/seasons/' + seasonId + '/summary-versions', actor);

  const detail = (versionId: string, actor: SummaryActor = 'manager', seasonId = season.seasonId) =>
    get('/seasons/' + seasonId + '/summary-versions/' + versionId, actor);

  async function createSummary(
    actor: SummaryActor = 'manager',
    extra: Record<string, unknown> = {},
    key: string = randomUUID(),
  ) {
    const current = await readiness(actor);
    const body = {
      sourceKey: current.sourceKey,
      ...(current.caseId ? { expectedRevision: current.revision } : {}),
      ...(extra.predecessorVersionId ? { reason: summaryReason } : {}),
      ...extra,
    };
    return await send(summaries, body, actor, key);
  }

  async function actSummary(
    versionId: string,
    action: 'submit' | 'confirm' | 'return' | 'withdraw' | 'withdraw-draft',
    actor: SummaryActor = action === 'submit' || action === 'withdraw' ? 'manager' : 'reviewer',
    extra: Record<string, unknown> = {},
    key: string = randomUUID(),
  ) {
    const v = await detail(versionId, actor);
    const allowed = v.allowedActions?.find((a: { action: string }) => a.action === action);
    const needsKey = action === 'submit' || action === 'confirm';
    const needsReason = action === 'return' || action === 'withdraw' || action === 'withdraw-draft';
    return await send(
      summaries + '/' + versionId + '/' + action,
      {
        expectedRevision: v.revision,
        ...(needsKey && allowed?.sourceKey ? { sourceKey: allowed.sourceKey } : {}),
        ...(needsReason ? { reason: summaryReason } : {}),
        ...extra,
      },
      actor,
      key,
    );
  }

  async function createAndConfirm(
    preparer: SummaryActor = 'manager',
    confirmer: SummaryActor = 'reviewer',
    extra: Record<string, unknown> = {},
  ) {
    const createdRes = await createSummary(preparer, extra);
    expect(createdRes.status).toBe(201);
    const created = createdRes.body.data;
    const versionId: string = created.id ?? created.versionId;
    expect((await actSummary(versionId, 'submit', preparer)).status).toBe(200);
    expect((await actSummary(versionId, 'confirm', confirmer)).status).toBe(200);
    return {
      caseId: (created.relatedId ?? created.caseId) as string,
      versionId,
      revision: (await detail(versionId, confirmer)).revision as string,
    };
  }

  async function approveAllRankings(
    preparer: SummaryActor = 'manager',
    reviewer: SummaryActor = 'reviewer',
  ) {
    const root = base + '/ranking-resolutions';
    while (true) {
      const list = await get(root, preparer);
      const item = list.items.find(
        (x: { kind: string; state?: string; sourceKey?: string }) =>
          x.kind === 'ORDER' && x.sourceKey && x.state !== 'CLEAR',
      );
      if (!item) break;
      const created = (
        await send(
          root,
          {
            scope: item.scope,
            sourceKey: item.sourceKey,
            kind: 'ORDER',
            ...(item.caseId
              ? {
                  caseId: item.caseId,
                  expectedRevision: item.revision,
                  predecessorVersionId: item.predecessorVersionId,
                  reason: summaryReason,
                }
              : {}),
            playedOn: '2026-12-20',
            playoffSummary: 'Kết quả phân hạng kiểm thử',
            originalReference: 'BB-P7-' + randomUUID().slice(0, 6),
            evidenceMode: 'FRESH',
            orderedClubIds: item.scope.clubIds,
          },
          preparer,
        ).expect(201)
      ).body.data;
      const rCaseId: string = created.caseId ?? created.relatedId;
      const rVersionId: string = created.versionId ?? created.id;
      const pRoot = root + '/' + rCaseId + '/versions/' + rVersionId;
      const d1 = await get(root + '/' + rCaseId + '?versionId=' + rVersionId, preparer);
      const submitKey = d1.allowedActions.find(
        (a: { action: string }) => a.action === 'submit',
      ).sourceKey;
      await send(
        pRoot + '/submit',
        { expectedRevision: d1.revision, sourceKey: submitKey },
        preparer,
      ).expect(200);
      const d2 = await get(root + '/' + rCaseId + '?versionId=' + rVersionId, reviewer);
      const approveKey = d2.allowedActions.find(
        (a: { action: string }) => a.action === 'approve',
      ).sourceKey;
      await send(
        pRoot + '/approve',
        { expectedRevision: d2.revision, sourceKey: approveKey },
        reviewer,
      ).expect(200);
    }
  }

  async function correction(
    index: number,
    score: number,
    scorerOnly = false,
    targetSeason = season,
  ) {
    const match = targetSeason.matches[index];
    const matchPath = '/matches/' + match.matchId;
    const summary = await get(matchPath + '/report');
    const baseOfficialReportVersionId = summary.officialVersionId;
    const id = (
      await send(matchPath + '/result-corrections', {
        expectedMatchRevision: summary.match.revision,
        expectedCaseRevision: summary.reportCase.revision,
        baseOfficialReportVersionId,
        correctionReason: summaryReason,
      }).expect(201)
    ).body.data.id;
    const url = '/result-corrections/' + id;
    const draft = await get(url);
    const player = draft.appearances.find(
      (a: { clubId: string; playerId: string }) =>
        a.clubId === match.home.clubId &&
        (!scorerOnly || a.playerId !== draft.goals[0].appearancePlayerId),
    );
    expect(player).toBeDefined();
    const goals = Array.from({ length: score }, (_, i) => ({
      appearancePlayerId: player.playerId,
      goalTypeId: targetSeason.goalType,
      mainMinute: 30 + i,
      addedMinute: 0,
    }));
    await send(
      url,
      {
        expectedRevision: draft.revision,
        expectedCaseRevision: draft.expectedCaseRevision,
        content: { enteredHomeScore: score, enteredAwayScore: 0, goals },
      },
      'manager',
      randomUUID(),
      'patch',
    ).expect(200);
    const saved = await get(url);
    const validation = (
      await send(url + '/validate', { expectedRevision: saved.revision }).expect(200)
    ).body.data;
    expect(validation.blockingCount).toBe(0);
    const revisions = (v: typeof saved) => ({
      expectedRevision: v.revision,
      expectedCaseRevision: v.expectedCaseRevision,
      expectedMatchRevision: v.expectedMatchRevision,
      baseOfficialReportVersionId,
    });
    await send(url + '/submit', {
      ...revisions(saved),
      reviewedContentDigest: validation.contentDigest,
      reviewedBasisDigest: validation.basisDigest,
    }).expect(200);
    const pending = await get(url, 'reviewer');
    return {
      id: id as string,
      approve: () =>
        send(
          url + '/approve',
          {
            ...revisions(pending),
            submittedVersionId: id,
            reviewedContentDigest: pending.contentDigest,
            reviewedBasisDigest: pending.currentBasisDigest,
          },
          'reviewer',
        ),
      withdraw: () =>
        send(url + '/withdraw', {
          expectedRevision: pending.revision,
          expectedCaseRevision: pending.expectedCaseRevision,
          submittedVersionId: id,
          reason: summaryReason,
        }),
    };
  }

  async function correct(index: number, score: number, scorerOnly = false) {
    const change = await correction(index, score, scorerOnly);
    await change.approve().expect(200);
    return change.id;
  }

  async function submitCloseRequest(preparer: SummaryActor = 'manager') {
    const created = (
      await send(
        base + '/lifecycle-requests',
        { action: 'CLOSE', reason: summaryReason },
        preparer,
      ).expect(201)
    ).body.data;
    const reqPath = '/season-lifecycle-requests/' + created.id;
    const submitted = (
      await send(
        reqPath + '/submit',
        {
          expectedRevision: created.revision,
          submittedVersionId: created.relatedId,
          reason: summaryReason,
        },
        preparer,
      ).expect(200)
    ).body.data;
    return {
      requestId: created.id as string,
      versionId: submitted.relatedId as string,
      revision: submitted.revision as string,
      withdraw: () =>
        send(
          reqPath + '/withdraw',
          {
            expectedRevision: submitted.revision,
            submittedVersionId: submitted.relatedId,
            reason: summaryReason,
          },
          preparer,
        ),
      approve: (actor: SummaryActor = 'reviewer') =>
        send(
          reqPath + '/approve',
          {
            expectedRevision: submitted.revision,
            submittedVersionId: submitted.relatedId,
            reason: summaryReason,
          },
          actor,
        ),
    };
  }

  return {
    get seed() {
      return seed;
    },
    get db() {
      return db;
    },
    get pool() {
      return pool;
    },
    get season() {
      return season;
    },
    get base() {
      return base;
    },
    get summaries() {
      return summaries;
    },
    setNow,
    rawGet,
    get,
    send,
    download,
    readiness,
    detail,
    createSummary,
    actSummary,
    createAndConfirm,
    approveAllRankings,
    correction,
    correct,
    submitCloseRequest,
  };
}
