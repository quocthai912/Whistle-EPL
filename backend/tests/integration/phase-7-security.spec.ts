import { randomUUID } from 'node:crypto';
import { mkdtemp, mkdir, readdir, rm, truncate, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { Writable } from 'node:stream';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Request, Response } from 'express';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../../src/app.module';
import { SESSION_COOKIE } from '../../src/identity-access/csrf.service';
import { SecurityPrimitivesService } from '../../src/identity-access/security-primitives.service';
import { DatabaseService } from '../../src/platform/database.service';
import { SafeErrorFilter } from '../../src/platform/error.filter';
import { ResponseEnvelopeInterceptor } from '../../src/platform/response-envelope.interceptor';
import { ReportReleaseService } from '../../src/statistics-reporting/report-release.service';
import { WorkbookStaging } from '../../src/statistics-reporting/report-staging';
import { WorkbookPool } from '../../src/statistics-reporting/report-workbook.pool';
import { reportSuite, seedReports } from './phase-7-suite';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const ORIGIN = 'https://localhost:8443';
const REASON = 'Đối chiếu kiểm thử bảo mật T052';

const FORBIDDEN_DIAGNOSTIC_PATTERNS = [
  /\bSELECT\b.+\bFROM\b/i,
  /\bINSERT\s+INTO\b/i,
  /\bUPDATE\s+\w+\s+SET\b/i,
  /\bDELETE\s+FROM\b/i,
  /\bprisma\b/i,
  /\bpg_\w+/i,
  /\bDATABASE_URL\b/i,
  /node_modules/i,
  /\bat\s+\S+\s+\([^)]+:\d+:\d+\)/,
  /passwordHash|temporaryPassword|csrfToken|tokenHash|\$argon2id\$/i,
];

function expectNoDiagnosticLeak(payload: unknown, secrets: string[] = []) {
  const serialized = typeof payload === 'string' ? payload : JSON.stringify(payload);
  for (const pattern of FORBIDDEN_DIAGNOSTIC_PATTERNS) {
    expect(serialized).not.toMatch(pattern);
  }
  for (const secret of secrets) {
    if (secret) expect(serialized).not.toContain(secret);
  }
}

function expectDeniedExport(
  response: request.Response,
  allowedStatuses: number[],
  secrets: string[] = [],
) {
  expect(response.headers['cache-control']).toBe('no-store');
  expect(allowedStatuses).toContain(response.status);
  expect(response.headers['content-disposition']).toBeUndefined();
  expect(response.type).toBe('application/json');
  const raw = Buffer.isBuffer(response.body)
    ? response.body.toString('utf8')
    : (response.text ?? JSON.stringify(response.body));
  expect(raw).not.toContain('PK\u0003\u0004');
  const parsed = Buffer.isBuffer(response.body)
    ? (JSON.parse(raw) as { error?: { code?: string }; requestId?: string })
    : (response.body as { error?: { code?: string }; requestId?: string });
  expect(parsed.error?.code).toBeTruthy();
  expect(parsed.requestId).toBeTruthy();
  expectNoDiagnosticLeak(parsed, secrets);
  return parsed;
}

type ActorKey = 'manager' | 'reviewer' | 'other' | 'officer' | 'admin' | 'revoked';

reportSuite('UC22 security, release barrier, audit rollback and resource faults (T052)', () => {
  const workers = new WorkbookPool(require.resolve('../fixtures/phase-7-worker.cjs'));
  const originalRoot = process.env.REPORT_STAGING_ROOT;
  const originalOrigin = process.env.AUTH_ORIGIN;
  let stagingRoot: string;
  let app: INestApplication;
  let db: DatabaseService;
  let pool: Pool;
  let now = new Date('2026-12-28T16:59:59Z');
  let seed: Awaited<ReturnType<typeof seedReports>>;
  let rankingSeason: Awaited<ReturnType<typeof seedReports>>['seasons'][number];
  let summarySeason: Awaited<ReturnType<typeof seedReports>>['seasons'][number];
  let emptySeason: Awaited<ReturnType<typeof seedReports>>['seasons'][number];
  let sessions: Map<
    ActorKey,
    { id: string; token: string; csrfToken: string; headers: Record<string, string> }
  >;

  beforeAll(async () => {
    stagingRoot = await mkdtemp(join(tmpdir(), 'uc22-security-'));
    process.env.REPORT_STAGING_ROOT = stagingRoot;
    process.env.AUTH_ORIGIN = ORIGIN;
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
    for (let i = 0; i < 100 && (await readdir(stagingRoot)).length; i++) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    expect(await readdir(stagingRoot)).toEqual([]);
  });

  afterAll(async () => {
    await app?.close();
    await db?.close();
    await pool?.end();
    if (originalRoot === undefined) delete process.env.REPORT_STAGING_ROOT;
    else process.env.REPORT_STAGING_ROOT = originalRoot;
    if (originalOrigin === undefined) delete process.env.AUTH_ORIGIN;
    else process.env.AUTH_ORIGIN = originalOrigin;
    if (stagingRoot) await rm(stagingRoot, { recursive: true, force: true });
  });

  beforeEach(async () => {
    now = new Date('2026-12-28T16:59:59Z');
    seed = await seedReports('integration', ['empty', 'ranking', 'summary'], 4);
    emptySeason = seed.seasons[0];
    rankingSeason = seed.seasons[1];
    summarySeason = seed.seasons[2];
    sessions = new Map();
    const security = new SecurityPrimitivesService();
    for (const actor of ['manager', 'reviewer', 'other', 'officer', 'admin', 'revoked'] as const) {
      const accountId = seed.accounts[actor];
      const { token, tokenHash, csrfToken } = security.createSessionTokens();
      const account = await db.client.account.findUniqueOrThrow({ where: { id: accountId } });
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
      sessions.set(actor, {
        id: row.id,
        token,
        csrfToken,
        headers: {
          Cookie: `${SESSION_COOKIE}=${token}`,
          Origin: ORIGIN,
          'X-CSRF-Token': csrfToken,
        },
      });
    }
  }, 180000);

  const apiGet = (path: string, actor?: ActorKey) => {
    const req = request(app.getHttpServer()).get('/api/v1' + path);
    return actor ? req.set(sessions.get(actor)!.headers) : req;
  };

  const apiSend = (
    path: string,
    body: object,
    actor?: ActorKey,
    key: string = randomUUID(),
    method: 'post' | 'patch' = 'post',
  ) => {
    const req = request(app.getHttpServer())[method]('/api/v1' + path);
    if (actor) req.set(sessions.get(actor)!.headers);
    if (key) req.set('Idempotency-Key', key);
    return req.send(body);
  };

  const apiDownload = (path: string, previewKey?: string, actor?: ActorKey) => {
    const req = request(app.getHttpServer()).get('/api/v1' + path);
    if (actor) req.set(sessions.get(actor)!.headers);
    if (previewKey !== undefined) req.set('X-Report-Preview', previewKey);
    return req.buffer(true).parse((res, cb) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer) => chunks.push(chunk));
      res.on('end', () => cb(null, Buffer.concat(chunks)));
    });
  };

  function secretList() {
    return [...sessions.values()].flatMap((s) => [s.token, s.csrfToken]);
  }

  async function snapshotState() {
    const [rCases, rVersions, sCases, sVersions, successAudits, receipts] = await Promise.all([
      db.client.rankingResolutionCase.count(),
      db.client.rankingResolutionVersion.count(),
      db.client.seasonSummaryCase.count(),
      db.client.seasonSummaryVersion.count(),
      db.client.auditRecord.count({ where: { outcome: 'SUCCESS' } }),
      db.client.commandReceipt.count(),
    ]);
    return { rCases, rVersions, sCases, sVersions, successAudits, receipts };
  }

  async function createAndSubmitRanking(seasonId: string, draftEditors: ActorKey[] = []) {
    const root = `/seasons/${seasonId}/ranking-resolutions`;
    const list = (await apiGet(root, 'manager').expect(200)).body.data;
    const opp = list.items.find(
      (x: { kind: string; state?: string; sourceKey?: string }) =>
        x.kind === 'ORDER' && x.sourceKey && x.state !== 'CLEAR',
    );
    expect(opp).toBeDefined();
    const created = (
      await apiSend(
        root,
        {
          scope: opp.scope,
          sourceKey: opp.sourceKey,
          kind: 'ORDER',
          ...(opp.caseId
            ? {
                caseId: opp.caseId,
                expectedRevision: opp.revision,
                predecessorVersionId: opp.predecessorVersionId,
                reason: REASON,
              }
            : {}),
          playedOn: '2026-12-20',
          playoffSummary: 'Kết quả trận phân hạng bí mật T052',
          originalReference: 'BB-T052-SECRET',
          evidenceMode: 'FRESH',
          orderedClubIds: opp.scope.clubIds,
        },
        'manager',
      ).expect(201)
    ).body.data;
    const caseId: string = created.caseId;
    const versionId: string = created.versionId;
    for (const editor of draftEditors) {
      await db.client.rankingResolutionVersionEditor.create({
        data: { versionId, accountId: seed.accounts[editor] },
      });
    }
    const d1 = (await apiGet(`${root}/${caseId}?versionId=${versionId}`, 'manager').expect(200))
      .body.data;
    const submitKey: string = d1.allowedActions.find(
      (a: { action: string }) => a.action === 'submit',
    ).sourceKey;
    await apiSend(
      `${root}/${caseId}/versions/${versionId}/submit`,
      { expectedRevision: d1.revision, sourceKey: submitKey },
      'manager',
    ).expect(200);
    return { root, caseId, versionId };
  }

  async function approveRanking(seasonId: string, caseId: string, versionId: string) {
    const root = `/seasons/${seasonId}/ranking-resolutions`;
    const d2 = (await apiGet(`${root}/${caseId}?versionId=${versionId}`, 'reviewer').expect(200))
      .body.data;
    const approveKey: string = d2.allowedActions.find(
      (a: { action: string }) => a.action === 'approve',
    ).sourceKey;
    return apiSend(
      `${root}/${caseId}/versions/${versionId}/approve`,
      { expectedRevision: d2.revision, sourceKey: approveKey },
      'reviewer',
    ).expect(200);
  }

  async function createAndSubmitSummary(
    seasonId: string,
    extra: Record<string, unknown> = {},
    actor: ActorKey = 'manager',
    draftEditors: ActorKey[] = [],
  ) {
    const root = `/seasons/${seasonId}/summary-versions`;
    const readiness = (await apiGet(root, actor).expect(200)).body.data;
    const created = (
      await apiSend(
        root,
        {
          sourceKey: readiness.sourceKey,
          ...(readiness.caseId ? { expectedRevision: readiness.revision } : {}),
          ...(extra.predecessorVersionId ? { reason: REASON } : {}),
          ...extra,
        },
        actor,
      ).expect(201)
    ).body.data;
    const versionId: string = created.id ?? created.versionId;
    const caseId: string = created.relatedId ?? created.caseId;
    for (const editor of draftEditors) {
      await db.client.seasonSummaryVersionEditor.create({
        data: { versionId, accountId: seed.accounts[editor] },
      });
    }
    const d1 = (await apiGet(`${root}/${versionId}`, actor).expect(200)).body.data;
    const submitKey: string = d1.allowedActions.find(
      (a: { action: string }) => a.action === 'submit',
    ).sourceKey;
    await apiSend(
      `${root}/${versionId}/submit`,
      { expectedRevision: d1.revision, sourceKey: submitKey },
      actor,
    ).expect(200);
    return { root, caseId, versionId };
  }

  async function confirmSummary(
    seasonId: string,
    versionId: string,
    actor: ActorKey = 'reviewer',
    key: string = randomUUID(),
  ) {
    const root = `/seasons/${seasonId}/summary-versions`;
    const d2 = (await apiGet(`${root}/${versionId}`, actor).expect(200)).body.data;
    const confirmKey: string = d2.allowedActions.find(
      (a: { action: string }) => a.action === 'confirm',
    ).sourceKey;
    return {
      confirmKey,
      revision: d2.revision as string,
      key,
      response: await apiSend(
        `${root}/${versionId}/confirm`,
        { expectedRevision: d2.revision, sourceKey: confirmKey },
        actor,
        key,
      ),
    };
  }

  async function grantOfficerEligibilityRoles(seasonId: string) {
    await db.client.sharedMasterGrant.create({
      data: {
        accountId: seed.accounts.officer,
        masterKind: 'PLAYER_MASTER',
        grantedBy: seed.accounts.admin,
        grantedAt: now,
      },
    });
    await db.client.seasonRoleAssignment.create({
      data: {
        seasonId,
        accountId: seed.accounts.officer,
        roleCode: 'REGISTRATION_OFFICER',
        grantedBy: seed.accounts.admin,
        grantedAt: now,
      },
    });
  }

  async function holdWriterDuringExport(
    path: string,
    previewKey: string,
    mutate: () => Promise<void>,
  ) {
    const origWrite = workers.write.bind(workers);
    let entered!: () => void;
    let release!: () => void;
    const started = new Promise<void>((resolve) => {
      entered = resolve;
    });
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const spy = jest.spyOn(workers, 'write').mockImplementationOnce(async (job, signal) => {
      const receipt = await origWrite(job, signal);
      entered();
      await gate;
      return receipt;
    });
    const responsePromise = apiDownload(path, previewKey, 'manager').then((r) => r);
    try {
      await Promise.race([
        started,
        responsePromise.then(() => {
          throw new Error('Export finished before writer barrier engaged');
        }),
      ]);
      expect(await readdir(stagingRoot)).toHaveLength(1);
      await mutate();
    } finally {
      release();
      spy.mockRestore();
    }
    return responsePromise;
  }

  // 1. Release barrier campaign (FR-010, FR-011, FR-012, FR-032, SC-005)
  test('release barrier denies BM5.3 when an eligibility hold opens during generation', async () => {
    const s = await createAndSubmitSummary(summarySeason.seasonId);
    const confirmed = await confirmSummary(summarySeason.seasonId, s.versionId);
    expect(confirmed.response.status).toBe(200);
    await grantOfficerEligibilityRoles(summarySeason.seasonId);
    const preview = (
      await apiGet(
        `/seasons/${summarySeason.seasonId}/reports/BM5.3?versionId=${s.versionId}`,
        'manager',
      ).expect(200)
    ).body.data;
    expect(preview.exportable).toBe(true);

    const appearance = await db.client.appearance.findFirstOrThrow({
      where: { reportVersion: { seasonId: summarySeason.seasonId, state: 'CONFIRMED' } },
      select: { playerId: true },
    });
    const player = await db.client.player.findUniqueOrThrow({ where: { id: appearance.playerId } });

    const res = await holdWriterDuringExport(
      `/seasons/${summarySeason.seasonId}/reports/BM5.3/export?versionId=${s.versionId}`,
      preview.previewKey,
      async () => {
        await apiSend(
          `/players/${player.id}`,
          {
            expectedRevision: String(player.revision),
            birthDate: '1999-03-03',
            correctionReason: REASON,
            correctionBasis: 'Hồ sơ đối chiếu barrier T052',
          },
          'officer',
          randomUUID(),
          'patch',
        ).expect(200);
      },
    );
    expectDeniedExport(res, [409], [...secretList(), preview.previewKey]);
  }, 120000);

  test('release barrier denies BM5.3 V1 when superseded by V2 during generation and never substitutes V2', async () => {
    const v1 = await createAndSubmitSummary(summarySeason.seasonId);
    expect((await confirmSummary(summarySeason.seasonId, v1.versionId)).response.status).toBe(200);
    const v2 = await createAndSubmitSummary(summarySeason.seasonId, {
      predecessorVersionId: v1.versionId,
    });
    const previewV1 = (
      await apiGet(
        `/seasons/${summarySeason.seasonId}/reports/BM5.3?versionId=${v1.versionId}`,
        'manager',
      ).expect(200)
    ).body.data;
    expect(previewV1.exportable).toBe(true);

    const res = await holdWriterDuringExport(
      `/seasons/${summarySeason.seasonId}/reports/BM5.3/export?versionId=${v1.versionId}`,
      previewV1.previewKey,
      async () => {
        expect((await confirmSummary(summarySeason.seasonId, v2.versionId)).response.status).toBe(
          200,
        );
      },
    );
    expectDeniedExport(res, [409], [...secretList(), previewV1.previewKey]);
  }, 120000);

  test('release barrier denies BM5.1 when ranking resolution is applied during generation', async () => {
    const rk = await createAndSubmitRanking(rankingSeason.seasonId);
    const preview = (
      await apiGet(`/seasons/${rankingSeason.seasonId}/reports/BM5.1`, 'manager').expect(200)
    ).body.data;
    expect(preview.exportable).toBe(true);

    const res = await holdWriterDuringExport(
      `/seasons/${rankingSeason.seasonId}/reports/BM5.1/export`,
      preview.previewKey,
      async () => {
        await approveRanking(rankingSeason.seasonId, rk.caseId, rk.versionId);
      },
    );
    const denied = expectDeniedExport(res, [409], [...secretList(), preview.previewKey]);
    expect(denied.error?.code).toBe('BASIS_CHANGED');
  }, 120000);

  test('release barrier blocks BM5.1 across Vietnam midnight while preserving BM5.3 reportDate', async () => {
    const v1 = await createAndSubmitSummary(summarySeason.seasonId);
    expect((await confirmSummary(summarySeason.seasonId, v1.versionId)).response.status).toBe(200);
    const bm51Preview = (
      await apiGet(`/seasons/${summarySeason.seasonId}/reports/BM5.1`, 'manager').expect(200)
    ).body.data;
    const bm53Preview = (
      await apiGet(
        `/seasons/${summarySeason.seasonId}/reports/BM5.3?versionId=${v1.versionId}`,
        'manager',
      ).expect(200)
    ).body.data;

    const bm51Res = await holdWriterDuringExport(
      `/seasons/${summarySeason.seasonId}/reports/BM5.1/export`,
      bm51Preview.previewKey,
      async () => {
        now = new Date('2026-12-28T17:00:00Z');
      },
    );
    const deniedBm51 = expectDeniedExport(
      bm51Res,
      [409],
      [...secretList(), bm51Preview.previewKey],
    );
    expect(deniedBm51.error?.code).toBe('BASIS_CHANGED');

    // BM5.3 retains its creation reportDate (2026-12-28) even after Vietnam midnight rollover.
    const bm53Res = await apiDownload(
      `/seasons/${summarySeason.seasonId}/reports/BM5.3/export?versionId=${v1.versionId}`,
      bm53Preview.previewKey,
      'manager',
    ).expect(200);
    expect(bm53Res.type).toBe(XLSX_MIME);
    expect(bm53Res.headers['cache-control']).toBe('no-store');
    expect(Number(bm53Res.headers['content-length'])).toBeGreaterThan(0);
    expect(bm53Res.headers['content-disposition']).toContain('2026-12-28');
  }, 120000);

  test('release barrier rejects session/role revocation with 0 bytes and allows unrelated season changes', async () => {
    const preview = (
      await apiGet(`/seasons/${summarySeason.seasonId}/reports/BM5.1`, 'manager').expect(200)
    ).body.data;

    const unrelatedRes = await holdWriterDuringExport(
      `/seasons/${summarySeason.seasonId}/reports/BM5.1/export`,
      preview.previewKey,
      async () => {
        await db.client.season.update({
          where: { id: emptySeason.seasonId },
          data: { name: 'Mùa giải khác thay đổi' },
        });
      },
    );
    expect(unrelatedRes.status).toBe(200);
    expect(unrelatedRes.type).toBe(XLSX_MIME);

    const roleRevokedRes = await holdWriterDuringExport(
      `/seasons/${summarySeason.seasonId}/reports/BM5.1/export`,
      preview.previewKey,
      async () => {
        await db.client.seasonRoleAssignment.updateMany({
          where: {
            seasonId: summarySeason.seasonId,
            accountId: seed.accounts.manager,
            roleCode: 'SEASON_MANAGER',
            revokedAt: null,
          },
          data: { revokedAt: now },
        });
      },
    );
    expectDeniedExport(roleRevokedRes, [403], [...secretList(), preview.previewKey]);

    // Restore role and test session revocation mid-generation.
    await db.client.seasonRoleAssignment.updateMany({
      where: {
        seasonId: summarySeason.seasonId,
        accountId: seed.accounts.manager,
        roleCode: 'SEASON_MANAGER',
      },
      data: { revokedAt: null },
    });
    const sessionRevokedRes = await holdWriterDuringExport(
      `/seasons/${summarySeason.seasonId}/reports/BM5.1/export`,
      preview.previewKey,
      async () => {
        await db.client.session.update({
          where: { id: sessions.get('manager')!.id },
          data: { revokedAt: now },
        });
      },
    );
    expectDeniedExport(sessionRevokedRes, [401], [...secretList(), preview.previewKey]);
  }, 120000);

  // 2. Malformed request campaign (FR-001, FR-010, FR-012, FR-022)
  test('rejects malformed paths, queries, headers, prohibited body fields, invalid reasons and idempotency keys', async () => {
    const validKey = 'a'.repeat(64);
    const sId = summarySeason.seasonId;
    const secrets = secretList();

    for (const path of [
      `/seasons/not-a-uuid/reports/BM5.1`,
      `/seasons/${sId}/reports/BM5.9`,
      `/seasons/${sId}/reports/..%2FBM5.1`,
      `/seasons/${sId}/reports/BM5.1?pageSize=101`,
      `/seasons/${sId}/reports/BM5.1?page=0`,
      `/seasons/${sId}/reports/BM5.1?page=1&page=2`,
      `/seasons/${sId}/reports/BM5.1?actor=x`,
      `/seasons/${sId}/reports/BM5.1?versionId=${randomUUID()}`,
      `/seasons/${sId}/reports/BM5.2?versionId=${randomUUID()}`,
      `/seasons/${sId}/reports/BM5.3?versionId=not-a-uuid`,
      `/seasons/${sId}/ranking-resolutions/not-a-uuid`,
      `/seasons/${sId}/summary-versions/not-a-uuid`,
    ]) {
      const res = await apiGet(path, 'manager');
      expect([400, 404]).toContain(res.status);
      if (!path.includes('..')) expect(res.status).toBe(400);
      expectNoDiagnosticLeak(res.body, secrets);
    }

    for (const [path, key] of [
      [`/seasons/${sId}/reports/BM5.1/export`, undefined],
      [`/seasons/${sId}/reports/BM5.1/export`, 'bad'],
      [`/seasons/${sId}/reports/BM5.1/export`, 'A'.repeat(64)],
      [`/seasons/${sId}/reports/BM5.1/export`, 'a'.repeat(63)],
      [`/seasons/${sId}/reports/BM5.1/export?page=1`, validKey],
      [`/seasons/${sId}/reports/BM5.3/export`, validKey],
    ] as const) {
      expectDeniedExport(await apiDownload(path, key, 'manager'), [400], secrets);
    }

    // Prohibited client-supplied fields on ranking & summary creation.
    const rList = (
      await apiGet(`/seasons/${rankingSeason.seasonId}/ranking-resolutions`, 'manager').expect(200)
    ).body.data;
    const opp = rList.items.find(
      (x: { kind: string; sourceKey?: string }) => x.kind === 'ORDER' && x.sourceKey,
    );
    const sReadiness = (await apiGet(`/seasons/${sId}/summary-versions`, 'manager').expect(200))
      .body.data;

    for (const badField of [
      { state: 'APPROVED' },
      { preparedBy: seed.accounts.reviewer },
      { decidedBy: seed.accounts.reviewer },
      { totalCompetitionGoals: 99 },
      { content: { fake: true } },
    ]) {
      const rkRes = await apiSend(
        `/seasons/${rankingSeason.seasonId}/ranking-resolutions`,
        {
          scope: opp.scope,
          sourceKey: opp.sourceKey,
          kind: 'ORDER',
          evidenceMode: 'FRESH',
          orderedClubIds: opp.scope.clubIds,
          playedOn: '2026-12-20',
          playoffSummary: 'Tóm tắt hợp lệ',
          originalReference: 'BB-1',
          ...badField,
        },
        'manager',
      ).expect(400);
      expectNoDiagnosticLeak(rkRes.body, secrets);

      const smRes = await apiSend(
        `/seasons/${sId}/summary-versions`,
        { sourceKey: sReadiness.sourceKey, ...badField },
        'manager',
      ).expect(400);
      expectNoDiagnosticLeak(smRes.body, secrets);
    }

    // Reject missing/non-UUID Idempotency-Key.
    for (const badKey of ['', 'not-a-uuid']) {
      const res = await apiSend(
        `/seasons/${sId}/summary-versions`,
        { sourceKey: sReadiness.sourceKey },
        'manager',
        badKey,
      ).expect(400);
      expectNoDiagnosticLeak(res.body, secrets);
    }

    // Reject reason validation failures & unexpected reason on BM5.3 confirm.
    const v = await createAndSubmitSummary(sId);
    const d = (
      await apiGet(`/seasons/${sId}/summary-versions/${v.versionId}`, 'reviewer').expect(200)
    ).body.data;
    const confirmKey: string = d.allowedActions.find(
      (a: { action: string }) => a.action === 'confirm',
    ).sourceKey;
    const confirmWithReason = await apiSend(
      `/seasons/${sId}/summary-versions/${v.versionId}/confirm`,
      { expectedRevision: d.revision, sourceKey: confirmKey, reason: 'Unexpected' },
      'reviewer',
    ).expect(400);
    expectNoDiagnosticLeak(confirmWithReason.body, secrets);

    for (const badReason of ['   ', 'a'.repeat(2001), 42, 'a\0b', 'a\ud800b']) {
      const retRes = await apiSend(
        `/seasons/${sId}/summary-versions/${v.versionId}/return`,
        { expectedRevision: d.revision, reason: badReason },
        'reviewer',
      ).expect(400);
      expectNoDiagnosticLeak(retRes.body, secrets);
    }
  }, 120000);

  // 3. Twelve explicit unauthorized cases (U01-U12) with zero state mutation
  test('U01-U12 deny twelve unauthorized scenarios without mutating state or leaking diagnostics', async () => {
    const rk = await createAndSubmitRanking(rankingSeason.seasonId, ['other']);
    const sm = await createAndSubmitSummary(summarySeason.seasonId, {}, 'manager', ['other']);
    const smPreview = (
      await apiGet(
        `/seasons/${summarySeason.seasonId}/reports/BM5.3?versionId=${sm.versionId}`,
        'manager',
      ).expect(200)
    ).body.data;
    const bm51Preview = (
      await apiGet(`/seasons/${summarySeason.seasonId}/reports/BM5.1`, 'manager').expect(200)
    ).body.data;
    const rkDetail = (
      await apiGet(
        `/seasons/${rankingSeason.seasonId}/ranking-resolutions/${rk.caseId}?versionId=${rk.versionId}`,
        'reviewer',
      ).expect(200)
    ).body.data;
    const smDetail = (
      await apiGet(
        `/seasons/${summarySeason.seasonId}/summary-versions/${sm.versionId}`,
        'reviewer',
      ).expect(200)
    ).body.data;
    const rkApproveKey: string = rkDetail.allowedActions.find(
      (a: { action: string }) => a.action === 'approve',
    ).sourceKey;
    const smConfirmKey: string = smDetail.allowedActions.find(
      (a: { action: string }) => a.action === 'confirm',
    ).sourceKey;
    const secrets = secretList();

    // Grant officer a real DelegationGrant for UC19 preparation to verify nondelegable approval (U09).
    const grantWindow = {
      recipientId: seed.accounts.officer,
      actionCode: 'PREPARE_OFFICIAL_RESULT_CORRECTION' as const,
      startsAt: new Date(now.getTime() - 60_000),
      endsAt: new Date(now.getTime() + 3_600_000),
    };
    const delCase = await db.client.delegationCase.create({
      data: {
        seasonId: summarySeason.seasonId,
        recipientId: seed.accounts.officer,
        proposerId: seed.accounts.manager,
      },
    });
    const delVer = await db.client.delegationVersion.create({
      data: {
        ...grantWindow,
        caseId: delCase.id,
        versionNumber: 1,
        state: 'GRANTED',
        reason: REASON,
        startMode: 'SCHEDULED',
        preparedBy: seed.accounts.manager,
        submittedAt: grantWindow.startsAt,
        decidedBy: seed.accounts.reviewer,
        decidedAt: grantWindow.startsAt,
      },
    });
    const delGrant = await db.client.delegationGrant.create({
      data: {
        ...grantWindow,
        approvedVersionId: delVer.id,
        seasonId: summarySeason.seasonId,
        grantedBy: seed.accounts.reviewer,
        grantedAt: grantWindow.startsAt,
      },
    });
    await db.client.delegationBoundary.create({
      data: {
        grantId: delGrant.id,
        boundaryKind: 'START',
        effectiveAt: grantWindow.startsAt,
        processedAt: grantWindow.startsAt,
      },
    });

    const before = await snapshotState();
    const auditIdsBefore = new Set(
      (await db.client.auditRecord.findMany({ select: { id: true } })).map((a) => a.id),
    );

    // U01: Anonymous
    expectDeniedExport(
      await apiDownload(
        `/seasons/${summarySeason.seasonId}/reports/BM5.1/export`,
        bm51Preview.previewKey,
      ),
      [401],
      [...secrets, bm51Preview.previewKey],
    );
    expectNoDiagnosticLeak(
      (await apiGet(`/seasons/${summarySeason.seasonId}/reports/BM5.1`).expect(401)).body,
      secrets,
    );
    expectNoDiagnosticLeak(
      (await apiGet(`/seasons/${summarySeason.seasonId}/summary-versions`).expect(401)).body,
      secrets,
    );
    expectNoDiagnosticLeak(
      (await apiGet(`/seasons/${rankingSeason.seasonId}/ranking-resolutions`).expect(401)).body,
      secrets,
    );

    // U02: Expired session
    const expired = new Date(now.getTime() - 9 * 60 * 60 * 1000);
    await db.client.session.update({
      where: { id: sessions.get('revoked')!.id },
      data: {
        createdAt: expired,
        lastActivityAt: expired,
        absoluteExpiresAt: new Date(expired.getTime() + 8 * 60 * 60 * 1000),
      },
    });
    const u02 = await apiGet(`/seasons/${summarySeason.seasonId}/reports/BM5.1`, 'revoked').expect(
      401,
    );
    expect(u02.body.error.code).toBe('SESSION_EXPIRED');
    expectNoDiagnosticLeak(u02.body, secrets);

    // U03: Revoked session (restore valid timestamps so only revokedAt triggers 401 PERMISSION_CHANGED)
    const validSecurity = new SecurityPrimitivesService();
    await db.client.session.update({
      where: { id: sessions.get('revoked')!.id },
      data: {
        createdAt: now,
        lastActivityAt: now,
        absoluteExpiresAt: validSecurity.sessionExpiry(now),
        revokedAt: now,
      },
    });
    const u03 = expectDeniedExport(
      await apiDownload(
        `/seasons/${summarySeason.seasonId}/reports/BM5.1/export`,
        bm51Preview.previewKey,
        'revoked',
      ),
      [401],
      [...secrets, bm51Preview.previewKey],
    );
    expect(u03.error?.code).toBe('PERMISSION_CHANGED');

    // U04: Stale session auth generation (clear revokedAt & keep valid timestamps so only authRevision triggers 401)
    await db.client.session.update({
      where: { id: sessions.get('revoked')!.id },
      data: {
        createdAt: now,
        lastActivityAt: now,
        absoluteExpiresAt: validSecurity.sessionExpiry(now),
        revokedAt: null,
      },
    });
    await db.client.account.update({
      where: { id: seed.accounts.revoked },
      data: { authRevision: { increment: 1 } },
    });
    const u04 = await apiGet(
      `/seasons/${summarySeason.seasonId}/summary-versions`,
      'revoked',
    ).expect(401);
    expect(u04.body.error.code).toBe('PERMISSION_CHANGED');
    expectNoDiagnosticLeak(u04.body, secrets);

    // U05: Password-only session
    await db.client.account.update({
      where: { id: seed.accounts.other },
      data: {
        mustChangePassword: true,
        temporaryPasswordExpiresAt: new Date(now.getTime() + 60_000),
      },
    });
    try {
      await apiGet(`/seasons/${summarySeason.seasonId}/reports/BM5.1`, 'other').expect(403);
    } finally {
      await db.client.account.update({
        where: { id: seed.accounts.other },
        data: { mustChangePassword: false, temporaryPasswordExpiresAt: null },
      });
    }

    // U06: SYSTEM_ADMINISTRATOR without SEASON_MANAGER
    expectDeniedExport(
      await apiDownload(
        `/seasons/${summarySeason.seasonId}/reports/BM5.1/export`,
        bm51Preview.previewKey,
        'admin',
      ),
      [403],
      [...secrets, bm51Preview.previewKey],
    );
    await apiGet(`/seasons/${summarySeason.seasonId}/summary-versions`, 'admin').expect(403);

    // U07: Same-season RESULTS_OFFICER (wrong seasonal role)
    expectDeniedExport(
      await apiDownload(
        `/seasons/${summarySeason.seasonId}/reports/BM5.1/export`,
        bm51Preview.previewKey,
        'officer',
      ),
      [403],
      [...secrets, bm51Preview.previewKey],
    );

    // U08: Other-season SEASON_MANAGER (assigned to rankingSeason/summarySeason but NOT emptySeason)
    expectDeniedExport(
      await apiDownload(
        `/seasons/${emptySeason.seasonId}/reports/BM5.1/export`,
        bm51Preview.previewKey,
        'other',
      ),
      [403],
      [...secrets, bm51Preview.previewKey],
    );
    await apiGet(`/seasons/${emptySeason.seasonId}/summary-versions`, 'other').expect(403);

    // U09: Delegated officer attempting nondelegable ranking approval & summary confirmation
    await apiSend(
      `/seasons/${rankingSeason.seasonId}/ranking-resolutions/${rk.caseId}/versions/${rk.versionId}/approve`,
      { expectedRevision: rkDetail.revision, sourceKey: rkApproveKey },
      'officer',
    ).expect(403);
    await apiSend(
      `/seasons/${summarySeason.seasonId}/summary-versions/${sm.versionId}/confirm`,
      { expectedRevision: smDetail.revision, sourceKey: smConfirmKey },
      'officer',
    ).expect(403);

    // U10: Preparer self-approval / self-confirmation
    await apiSend(
      `/seasons/${rankingSeason.seasonId}/ranking-resolutions/${rk.caseId}/versions/${rk.versionId}/approve`,
      { expectedRevision: rkDetail.revision, sourceKey: rkApproveKey },
      'manager',
    ).expect(403);
    await apiSend(
      `/seasons/${summarySeason.seasonId}/summary-versions/${sm.versionId}/confirm`,
      { expectedRevision: smDetail.revision, sourceKey: smConfirmKey },
      'manager',
    ).expect(403);

    // U11: Recorded editor (`other`, assigned SEASON_MANAGER and recorded while DRAFT) cannot approve or confirm.
    const u11Ranking = await apiSend(
      `/seasons/${rankingSeason.seasonId}/ranking-resolutions/${rk.caseId}/versions/${rk.versionId}/approve`,
      { expectedRevision: rkDetail.revision, sourceKey: rkApproveKey },
      'other',
    ).expect(403);
    expectNoDiagnosticLeak(u11Ranking.body, secrets);
    const u11Summary = await apiSend(
      `/seasons/${summarySeason.seasonId}/summary-versions/${sm.versionId}/confirm`,
      { expectedRevision: smDetail.revision, sourceKey: smConfirmKey },
      'other',
    ).expect(403);
    expectNoDiagnosticLeak(u11Summary.body, secrets);

    // U12: Missing/foreign Origin and missing/wrong CSRF token
    const badOrigin = await request(app.getHttpServer())
      .post(`/api/v1/seasons/${summarySeason.seasonId}/summary-versions/${sm.versionId}/confirm`)
      .set('Cookie', `${SESSION_COOKIE}=${sessions.get('reviewer')!.token}`)
      .set('Origin', 'https://attacker.invalid')
      .set('X-CSRF-Token', sessions.get('reviewer')!.csrfToken)
      .set('Idempotency-Key', randomUUID())
      .send({ expectedRevision: smDetail.revision, sourceKey: smConfirmKey })
      .expect(403);
    expectNoDiagnosticLeak(badOrigin.body, secrets);

    const badCsrf = await request(app.getHttpServer())
      .post(`/api/v1/seasons/${summarySeason.seasonId}/summary-versions/${sm.versionId}/confirm`)
      .set('Cookie', `${SESSION_COOKIE}=${sessions.get('reviewer')!.token}`)
      .set('Origin', ORIGIN)
      .set('X-CSRF-Token', 'forged-csrf')
      .set('Idempotency-Key', randomUUID())
      .send({ expectedRevision: smDetail.revision, sourceKey: smConfirmKey })
      .expect(403);
    expectNoDiagnosticLeak(badCsrf.body, secrets);

    // Direct BM5.3 draft download must also fail.
    expectDeniedExport(
      await apiDownload(
        `/seasons/${summarySeason.seasonId}/reports/BM5.3/export?versionId=${sm.versionId}`,
        smPreview.previewKey,
        'manager',
      ),
      [409],
      secrets,
    );

    const addedAudits = (
      await db.client.auditRecord.findMany({
        select: { id: true, actionCode: true, outcome: true },
      })
    ).filter((a) => !auditIdsBefore.has(a.id));
    expect(addedAudits.filter((entry) => entry.outcome === 'SUCCESS')).toEqual([]);
    expect(await snapshotState()).toEqual(before);
  }, 180000);

  // 4. Cross-scope history & UC04/UC22 boundary (FR-001, FR-023, D094)
  test('enforces cross-scope 404/403 separation and D094 UC04 metadata-only audit isolation', async () => {
    const rk = await createAndSubmitRanking(rankingSeason.seasonId);
    await approveRanking(rankingSeason.seasonId, rk.caseId, rk.versionId);
    const sm = await createAndSubmitSummary(summarySeason.seasonId);
    expect((await confirmSummary(summarySeason.seasonId, sm.versionId)).response.status).toBe(200);
    const secrets = secretList();

    // Cross-season path probes return 404 for authorized target season manager, 403 for unauthorized caller.
    await apiGet(
      `/seasons/${emptySeason.seasonId}/ranking-resolutions/${rk.caseId}`,
      'manager',
    ).expect(404);
    await apiGet(
      `/seasons/${emptySeason.seasonId}/ranking-resolutions/${rk.caseId}?versionId=${rk.versionId}`,
      'manager',
    ).expect(404);
    await apiGet(
      `/seasons/${emptySeason.seasonId}/summary-versions/${sm.versionId}`,
      'manager',
    ).expect(404);
    await apiGet(
      `/seasons/${emptySeason.seasonId}/reports/BM5.3?versionId=${sm.versionId}`,
      'manager',
    ).expect(404);
    await apiGet(
      `/seasons/${emptySeason.seasonId}/ranking-resolutions/${rk.caseId}`,
      'admin',
    ).expect(403);
    await apiGet(
      `/seasons/${emptySeason.seasonId}/summary-versions/${sm.versionId}`,
      'admin',
    ).expect(403);

    // UC04 metadata view for admin withholds reasons, snapshots, evidence, and version details.
    const adminAudit = (await apiGet(`/audit-logs?objectId=${rk.caseId}`, 'admin').expect(200)).body
      .data;
    expect(adminAudit.items.length).toBeGreaterThan(0);
    for (const item of adminAudit.items) {
      expect(item.reason).toBeNull();
      expect(item.before).toBeNull();
      expect(item.after).toBeNull();
    }
    expectNoDiagnosticLeak(adminAudit, [
      ...secrets,
      'BB-T052-SECRET',
      'Kết quả trận phân hạng bí mật T052',
      rk.versionId,
    ]);

    // UC22 history denied for admin without SEASON_MANAGER, allowed while assigned, revoked immediately after.
    await apiGet(
      `/seasons/${rankingSeason.seasonId}/ranking-resolutions/${rk.caseId}`,
      'admin',
    ).expect(403);
    const tempRole = await db.client.seasonRoleAssignment.create({
      data: {
        seasonId: rankingSeason.seasonId,
        accountId: seed.accounts.admin,
        roleCode: 'SEASON_MANAGER',
        grantedBy: seed.accounts.manager,
        grantedAt: now,
      },
    });
    try {
      await apiGet(
        `/seasons/${rankingSeason.seasonId}/ranking-resolutions/${rk.caseId}`,
        'admin',
      ).expect(200);
      const dualAudit = (await apiGet(`/audit-logs?objectId=${rk.caseId}`, 'admin').expect(200))
        .body.data;
      expectNoDiagnosticLeak(dualAudit, [...secrets, 'BB-T052-SECRET', rk.versionId]);
    } finally {
      await db.client.seasonRoleAssignment.update({
        where: { id: tempRole.id },
        data: { revokedAt: now },
      });
    }
    await apiGet(
      `/seasons/${rankingSeason.seasonId}/ranking-resolutions/${rk.caseId}`,
      'admin',
    ).expect(403);
    await apiGet(`/audit-logs?objectId=${rk.caseId}`, 'admin').expect(200);
  }, 120000);

  // 5. Audit rollback, receipt replay, changed intent, post-revocation replay & Closed season
  test('audit insert failure rolls back ranking and summary decisions, preserves idempotent replay, and denies revoked replay', async () => {
    const rk = await createAndSubmitRanking(rankingSeason.seasonId);
    const sm = await createAndSubmitSummary(summarySeason.seasonId);
    const secrets = secretList();

    // Ranking approval audit fault rollback.
    const rkDetail = (
      await apiGet(
        `/seasons/${rankingSeason.seasonId}/ranking-resolutions/${rk.caseId}?versionId=${rk.versionId}`,
        'reviewer',
      ).expect(200)
    ).body.data;
    const rkKey = randomUUID();
    await pool.query(
      "ALTER TABLE audit_record ADD CONSTRAINT p7_t052_rk_fault CHECK (action_code <> 'RANKING_APPROVED') NOT VALID",
    );
    try {
      const failed = await apiSend(
        `/seasons/${rankingSeason.seasonId}/ranking-resolutions/${rk.caseId}/versions/${rk.versionId}/approve`,
        {
          expectedRevision: rkDetail.revision,
          sourceKey: rkDetail.allowedActions.find((a: { action: string }) => a.action === 'approve')
            .sourceKey,
        },
        'reviewer',
        rkKey,
      ).expect(500);
      expectNoDiagnosticLeak(failed.body, secrets);
    } finally {
      await pool.query('ALTER TABLE audit_record DROP CONSTRAINT p7_t052_rk_fault');
    }
    expect(
      (await db.client.rankingResolutionVersion.findUniqueOrThrow({ where: { id: rk.versionId } }))
        .state,
    ).toBe('SUBMITTED');
    expect(
      (await db.client.rankingResolutionCase.findUniqueOrThrow({ where: { id: rk.caseId } }))
        .currentApprovedVersionId,
    ).toBeNull();
    expect(await db.client.commandReceipt.count({ where: { requestKey: rkKey } })).toBe(0);

    // Exact same key succeeds once fault clears.
    const rkApproveKey: string = rkDetail.allowedActions.find(
      (a: { action: string }) => a.action === 'approve',
    ).sourceKey;
    const rkOk = await apiSend(
      `/seasons/${rankingSeason.seasonId}/ranking-resolutions/${rk.caseId}/versions/${rk.versionId}/approve`,
      { expectedRevision: rkDetail.revision, sourceKey: rkApproveKey },
      'reviewer',
      rkKey,
    ).expect(200);
    // Exact replay returns identical result with no duplicate audit row.
    const rkAudits = await db.client.auditRecord.count({
      where: { objectId: rk.caseId, actionCode: 'RANKING_APPROVED' },
    });
    expect(rkAudits).toBe(1);
    const rkReplay = await apiSend(
      `/seasons/${rankingSeason.seasonId}/ranking-resolutions/${rk.caseId}/versions/${rk.versionId}/approve`,
      { expectedRevision: rkDetail.revision, sourceKey: rkApproveKey },
      'reviewer',
      rkKey,
    ).expect(200);
    expect(rkReplay.body.data).toEqual(rkOk.body.data);
    expect(
      await db.client.auditRecord.count({
        where: { objectId: rk.caseId, actionCode: 'RANKING_APPROVED' },
      }),
    ).toBe(1);
    // Altered intent with same key conflicts.
    const rkReuse = await apiSend(
      `/seasons/${rankingSeason.seasonId}/ranking-resolutions/${rk.caseId}/versions/${rk.versionId}/approve`,
      { expectedRevision: rkDetail.revision, sourceKey: '0'.repeat(64) },
      'reviewer',
      rkKey,
    ).expect(409);
    expect(rkReuse.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED');

    // Summary confirm audit fault rollback & replay.
    const smKey = randomUUID();
    const smDetail = (
      await apiGet(
        `/seasons/${summarySeason.seasonId}/summary-versions/${sm.versionId}`,
        'reviewer',
      ).expect(200)
    ).body.data;
    const smConfirmKey: string = smDetail.allowedActions.find(
      (a: { action: string }) => a.action === 'confirm',
    ).sourceKey;
    await pool.query(
      "ALTER TABLE audit_record ADD CONSTRAINT p7_t052_sm_fault CHECK (action_code <> 'SUMMARY_CONFIRMED') NOT VALID",
    );
    try {
      const failed = await apiSend(
        `/seasons/${summarySeason.seasonId}/summary-versions/${sm.versionId}/confirm`,
        { expectedRevision: smDetail.revision, sourceKey: smConfirmKey },
        'reviewer',
        smKey,
      ).expect(500);
      expectNoDiagnosticLeak(failed.body, secrets);
    } finally {
      await pool.query('ALTER TABLE audit_record DROP CONSTRAINT p7_t052_sm_fault');
    }
    expect(
      (await db.client.seasonSummaryVersion.findUniqueOrThrow({ where: { id: sm.versionId } }))
        .state,
    ).toBe('SUBMITTED');
    expect(await db.client.commandReceipt.count({ where: { requestKey: smKey } })).toBe(0);

    const smOk = await apiSend(
      `/seasons/${summarySeason.seasonId}/summary-versions/${sm.versionId}/confirm`,
      { expectedRevision: smDetail.revision, sourceKey: smConfirmKey },
      'reviewer',
      smKey,
    ).expect(200);
    expect(
      (
        await apiSend(
          `/seasons/${summarySeason.seasonId}/summary-versions/${sm.versionId}/confirm`,
          { expectedRevision: smDetail.revision, sourceKey: smConfirmKey },
          'reviewer',
          smKey,
        ).expect(200)
      ).body.data,
    ).toEqual(smOk.body.data);

    // Revoking role before replay denies cached 200.
    await db.client.seasonRoleAssignment.updateMany({
      where: {
        seasonId: summarySeason.seasonId,
        accountId: seed.accounts.reviewer,
        roleCode: 'SEASON_MANAGER',
        revokedAt: null,
      },
      data: { revokedAt: now },
    });
    await apiSend(
      `/seasons/${summarySeason.seasonId}/summary-versions/${sm.versionId}/confirm`,
      { expectedRevision: smDetail.revision, sourceKey: smConfirmKey },
      'reviewer',
      smKey,
    ).expect(403);

    // Closed season denies an otherwise-valid successor creation while allowing reads and eligible exports.
    const openState = (
      await apiGet(`/seasons/${summarySeason.seasonId}/summary-versions`, 'manager').expect(200)
    ).body.data;
    const closedPayload = {
      expectedRevision: openState.revision,
      sourceKey: openState.sourceKey,
      predecessorVersionId: sm.versionId,
      reason: 'Successor while closed',
    };
    await db.client.season.update({
      where: { id: summarySeason.seasonId },
      data: { state: 'CLOSED' },
    });
    const closedWrite = await apiSend(
      `/seasons/${summarySeason.seasonId}/summary-versions`,
      closedPayload,
      'manager',
    ).expect(409);
    expectNoDiagnosticLeak(closedWrite.body, secrets);
    const closedPreview = (
      await apiGet(
        `/seasons/${summarySeason.seasonId}/reports/BM5.3?versionId=${sm.versionId}`,
        'manager',
      ).expect(200)
    ).body.data;
    expect(closedPreview.exportable).toBe(true);
    await apiDownload(
      `/seasons/${summarySeason.seasonId}/reports/BM5.3/export?versionId=${sm.versionId}`,
      closedPreview.previewKey,
      'manager',
    ).expect(200);
    // Re-opening lets the exact same payload succeed with 201, proving CLOSED was the sole gate.
    await db.client.season.update({
      where: { id: summarySeason.seasonId },
      data: { state: 'OPEN' },
    });
    await apiSend(
      `/seasons/${summarySeason.seasonId}/summary-versions`,
      closedPayload,
      'manager',
    ).expect(201);
  }, 180000);

  // 6. Resource fault & staging recovery campaign (FR-011, FR-012, SC-005)
  test('saturation, ENOSPC write fault, truncated workbook, offline staging root, abandoned cleanup and stalled stream fail safely', async () => {
    const preview = (
      await apiGet(`/seasons/${summarySeason.seasonId}/reports/BM5.1`, 'manager').expect(200)
    ).body.data;
    const secrets = secretList();

    // Two held workers reject a third with 503 and no third directory.
    const origWrite = workers.write.bind(workers);
    let releasePool!: () => void;
    let bothStarted!: () => void;
    const gate = new Promise<void>((resolve) => {
      releasePool = resolve;
    });
    const ready = new Promise<void>((resolve) => {
      bothStarted = resolve;
    });
    let count = 0;
    const satSpy = jest.spyOn(workers, 'write').mockImplementation(async (job, signal) => {
      if (++count <= 2) {
        if (count === 2) bothStarted();
        await gate;
      }
      return origWrite(job, signal);
    });
    const held = [
      apiDownload(
        `/seasons/${summarySeason.seasonId}/reports/BM5.1/export`,
        preview.previewKey,
        'manager',
      ).then((r) => r),
      apiDownload(
        `/seasons/${summarySeason.seasonId}/reports/BM5.1/export`,
        preview.previewKey,
        'manager',
      ).then((r) => r),
    ];
    try {
      await ready;
      const third = await apiDownload(
        `/seasons/${summarySeason.seasonId}/reports/BM5.1/export`,
        preview.previewKey,
        'manager',
      );
      const deniedThird = expectDeniedExport(third, [503], [...secrets, preview.previewKey]);
      expect(deniedThird.error?.code).toBe('TEMPORARILY_UNAVAILABLE');
      expect(await readdir(stagingRoot)).toHaveLength(2);
    } finally {
      releasePool();
      satSpy.mockRestore();
      expect((await Promise.all(held)).map((r) => r.status)).toEqual([200, 200]);
    }

    // ENOSPC write fault yields redacted 503 and cleans staging dir.
    jest.spyOn(workers, 'write').mockImplementationOnce(async () => {
      const err = new Error(
        'ENOSPC: no space left on device ' + stagingRoot,
      ) as NodeJS.ErrnoException;
      err.code = 'ENOSPC';
      throw err;
    });
    const enospcRes = await apiDownload(
      `/seasons/${summarySeason.seasonId}/reports/BM5.1/export`,
      preview.previewKey,
      'manager',
    );
    expectDeniedExport(enospcRes, [503], [...secrets, preview.previewKey, stagingRoot, 'ENOSPC']);

    // Truncated workbook yields 503 and cleans staging dir.
    jest.spyOn(workers, 'write').mockImplementationOnce(async (job, signal) => {
      const receipt = await origWrite(job, signal);
      await truncate(job.path, 12);
      return receipt;
    });
    const truncRes = await apiDownload(
      `/seasons/${summarySeason.seasonId}/reports/BM5.1/export`,
      preview.previewKey,
      'manager',
    );
    expectDeniedExport(truncRes, [503], [...secrets, preview.previewKey]);

    // Offline/invalid staging root returns 503 without disclosing filesystem paths.
    const stagingInstance = app.get(WorkbookStaging);
    jest.spyOn(stagingInstance, 'create').mockRejectedValueOnce(new Error('ENOENT ' + stagingRoot));
    const offlineRes = await apiDownload(
      `/seasons/${summarySeason.seasonId}/reports/BM5.1/export`,
      preview.previewKey,
      'manager',
    );
    expectDeniedExport(offlineRes, [503], [...secrets, preview.previewKey, stagingRoot, 'ENOENT']);

    // Abandoned staging recovery removes only dead-PID report directories.
    const recoveryDir = await mkdtemp(join(tmpdir(), 'uc22-recover-'));
    try {
      const deadDir = join(recoveryDir, `whistle-report-v1-99999999-${randomUUID()}-abc123`);
      const unexpectedDir = join(recoveryDir, `whistle-report-v1-99999998-${randomUUID()}-def456`);
      const sentinel = join(recoveryDir, 'keep-me.txt');
      await mkdir(deadDir);
      await writeFile(join(deadDir, 'report.xlsx'), 'abandoned');
      await mkdir(unexpectedDir);
      await writeFile(join(unexpectedDir, 'extra.tmp'), 'unexpected');
      await writeFile(sentinel, 'sentinel');
      const recoverer = new WorkbookStaging(recoveryDir);
      await recoverer.onModuleInit();
      const remaining = (await readdir(recoveryDir)).sort();
      expect(remaining).toEqual([basename(unexpectedDir), 'keep-me.txt'].sort());
    } finally {
      await rm(recoveryDir, { recursive: true, force: true });
    }

    // Stalled receiver starts transfer, destroys response on timeout, clears staging, and frees both slots.
    const req = {
      headers: { cookie: sessions.get('manager')!.headers.Cookie },
      query: {},
      get: (name: string) => (name === 'X-Report-Preview' ? preview.previewKey : undefined),
    } as Request;
    let started!: () => void;
    const writing = new Promise<void>((resolve) => {
      started = resolve;
    });
    const stalled = Object.assign(
      new Writable({
        highWaterMark: 1,
        write() {
          stalled.headersSent = true;
          started();
        },
      }),
      { setHeader() {}, headersSent: false },
    );
    const sending = app.get(ReportReleaseService).send(req, stalled as unknown as Response, {
      seasonId: summarySeason.seasonId,
      reportType: 'BM5.1',
    });
    try {
      await Promise.race([
        writing,
        sending.then(() => {
          throw new Error('No bytes sent');
        }),
      ]);
      let timer: NodeJS.Timeout | undefined;
      try {
        await Promise.race([
          sending,
          new Promise<never>((_, reject) => {
            timer = setTimeout(() => reject(new Error('Stalled transfer did not expire')), 7000);
          }),
        ]);
      } finally {
        clearTimeout(timer);
      }
      expect(stalled.destroyed).toBe(true);
      expect(await readdir(stagingRoot)).toEqual([]);
    } finally {
      stalled.destroy();
      await sending;
    }

    // Prove both admission slots recovered by holding two concurrent downloads in generation.
    let releaseTwo!: () => void;
    let bothInGen!: () => void;
    const holdTwo = new Promise<void>((resolve) => {
      releaseTwo = resolve;
    });
    const twoReady = new Promise<void>((resolve) => {
      bothInGen = resolve;
    });
    let entered = 0;
    const recoverySpy = jest.spyOn(workers, 'write').mockImplementation(async (job, signal) => {
      if (++entered === 2) bothInGen();
      await holdTwo;
      return origWrite(job, signal);
    });
    const followUps = [
      apiDownload(
        `/seasons/${summarySeason.seasonId}/reports/BM5.1/export`,
        preview.previewKey,
        'manager',
      ).then((r) => r),
      apiDownload(
        `/seasons/${summarySeason.seasonId}/reports/BM5.1/export`,
        preview.previewKey,
        'manager',
      ).then((r) => r),
    ];
    try {
      await twoReady;
      expect(entered).toBe(2);
    } finally {
      releaseTwo();
      recoverySpy.mockRestore();
      expect((await Promise.all(followUps)).map((r) => r.status)).toEqual([200, 200]);
    }
  }, 120000);
});
