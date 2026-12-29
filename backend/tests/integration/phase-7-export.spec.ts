import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { Workbook } from 'exceljs';
import type { Request, Response } from 'express';
import { Writable } from 'node:stream';
import { ReportReleaseService } from '../../src/statistics-reporting/report-release.service';
import { mkdtemp, readdir, rm, truncate } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WorkbookPool } from '../../src/statistics-reporting/report-workbook.pool';
import { Pool } from 'pg';
import { copyReport } from '../../src/match-results/report-content';
import { officialScoringContexts } from '../../src/match-results/match-reports.service';
import { scoringRegistrations } from '../../src/registry-registration/registration-dependency-facts';
import { LockSetChanged } from '../../src/platform/transaction-context';
import { confirmPhase5Report } from '../fixtures/phase-5-schema';
import { AppModule } from '../../src/app.module';
import { CompetitionReports } from '../../src/statistics-reporting/report-projection.service';
import { SeasonStatistics } from '../../src/statistics-reporting/season-statistics.service';
import { firstTwoNil } from '../fixtures/phase-7-expected';
import { DatabaseService } from '../../src/platform/database.service';
import { SafeErrorFilter } from '../../src/platform/error.filter';
import { ResponseEnvelopeInterceptor } from '../../src/platform/response-envelope.interceptor';
import { SESSION_COOKIE } from '../../src/identity-access/csrf.service';
import { SecurityPrimitivesService } from '../../src/identity-access/security-primitives.service';
import { reportSuite, seedReports } from './phase-7-suite';

const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
reportSuite('UC22 reviewed workbook release', () => {
  let app: INestApplication,
    db: DatabaseService,
    seasonId: string,
    other: string,
    cookie: string,
    sessionId: string,
    now: Date;
  let form: string;
  const workers = new WorkbookPool(require.resolve('../fixtures/phase-7-worker.cjs'));
  const originalRoot = process.env.REPORT_STAGING_ROOT;
  let root: string;
  const get = (suffix = '') =>
    request(app.getHttpServer())
      .get('/api/v1/seasons/' + seasonId + '/reports/' + form + suffix)
      .set('Cookie', cookie);
  const download = (key: string) => get('/export').set('X-Report-Preview', key);
  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'uc22-test-'));
    process.env.REPORT_STAGING_ROOT = root;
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
    // The HTTP client can finish before the server's asynchronous finally block.
    for (let i = 0; i < 100 && (await readdir(root)).length; i++)
      await new Promise((resolve) => setTimeout(resolve, 20));
    expect(await readdir(root)).toEqual([]);
  });
  afterAll(async () => {
    await app?.close();
    await db?.close();
    if (originalRoot === undefined) delete process.env.REPORT_STAGING_ROOT;
    else process.env.REPORT_STAGING_ROOT = originalRoot;
    if (root) await rm(root, { recursive: true, force: true });
  });
  let accounts: Awaited<ReturnType<typeof seedReports>>['accounts'];
  beforeEach(async () => {
    form = 'BM5.1';
    const seed = await seedReports('integration', ['twoNil', 'empty'], 4);
    accounts = seed.accounts;
    seasonId = seed.seasons[0].seasonId;
    other = seed.seasons[1].seasonId;
    now = new Date('2026-12-28T16:59:59Z');
    await login(accounts.manager);
  }, 180000);
  async function login(accountId: string) {
    const security = new SecurityPrimitivesService();
    const { token, tokenHash, csrfToken } = security.createSessionTokens();
    const account = await db.client.account.findUniqueOrThrow({ where: { id: accountId } });
    const session = await db.client.session.create({
      data: {
        accountId: account.id,
        accountAuthRevision: account.authRevision,
        tokenHash,
        csrfToken,
        createdAt: now,
        lastActivityAt: now,
        absoluteExpiresAt: security.sessionExpiry(now),
      },
    });
    sessionId = session.id;
    cookie = SESSION_COOKIE + '=' + token;
  }
  test('scoring sources reject a shared lock for a different season before reading facts', async () => {
    await db.write(
      [{ kind: 'season', key: other, mode: 'shared' }],
      async () => {},
      async (context) => {
        await expect(officialScoringContexts(context, seasonId, [])).rejects.toThrow(
          LockSetChanged,
        );
        await expect(scoringRegistrations(context, seasonId, [])).rejects.toThrow(LockSetChanged);
      },
    );
  });
  test('one reviewed key across pages, bound to the form and assigned account', async () => {
    const first = await get('?pageSize=1').expect(200).expect('Cache-Control', 'no-store');
    expect(first.body.meta).toEqual({ page: 1, pageSize: 1, total: 4 });
    const key = first.body.data.previewKey;
    expect(key).toMatch(/^[a-f0-9]{64}$/);
    expect(first.body.data.rows).toHaveLength(1);
    expect((await get('?pageSize=1&page=4').expect(200)).body.data).toMatchObject({
      previewKey: key,
      rows: [{ rank: 4 }],
    });
    form = 'BM5.2';
    expect(await preview()).not.toBe(key);
    form = 'BM5.1';
    await login(accounts.reviewer);
    expect(await preview()).not.toBe(key);
    denied(await download(key), [409]);
  });
  // Fixture correction while the external writer is held. Keep 2–0, credit the home keeper.
  async function correctScorer() {
    const locks = [{ kind: 'season', key: seasonId, mode: 'exclusive' }] as const;
    const draft = await db.write(
      locks,
      async () => {},
      async (c) => {
        const original = await c.db.matchReportVersion.findFirstOrThrow({
          where: { seasonId, state: 'CONFIRMED' },
        });
        const replacement = await copyReport(c, original, original.preparedBy, 2, {
          baseOfficialReportVersionId: original.id,
          correctionReason: 'Điều chỉnh cầu thủ ghi bàn',
        });
        const match = await c.db.match.findUniqueOrThrow({ where: { id: original.matchId } });
        const keeper = await c.db.appearance.findFirstOrThrow({
          where: {
            reportVersionId: replacement.id,
            clubId: match.homeClubId,
            matchPositionCode: 'GK',
          },
        });
        await c.db.goalEvent.updateMany({
          where: { reportVersionId: replacement.id },
          data: { appearanceId: keeper.id },
        });
        await c.db.matchReportVersion.update({
          where: { id: replacement.id },
          data: { state: 'PENDING', submittedAt: new Date() },
        });
        return { id: replacement.id, matchId: match.id, reviewer: original.decidedBy! };
      },
    );
    const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
    const sql = await pool.connect();
    try {
      await confirmPhase5Report(sql, draft.id, draft.reviewer);
    } finally {
      sql.release();
      await pool.end();
    }
    await db.write(
      locks,
      async () => {},
      async (c) => {
        await c.db.match.update({
          where: { id: draft.matchId },
          data: { officialReportVersionId: draft.id },
        });
        await new SeasonStatistics().rebuildSeason(c, seasonId, 2n);
      },
    );
  }
  test('verified projection reads historical names and exact scoring registrations under one season lock', async () => {
    const reports = new CompetitionReports(new SeasonStatistics());
    const read = (form: 'BM5.1' | 'BM5.2', id = seasonId) =>
      db.write(
        [{ kind: 'season', key: id, mode: 'shared' }],
        async () => {},
        (c) => reports.read(c, id, form, now),
      );
    expect((await read('BM5.1', other)).report).toMatchObject({
      exportable: false,
      conditions: ['NO_OFFICIAL_RESULT'],
      rows: Array(4).fill({ rank: 1, played: 0 }),
    });
    expect((await read('BM5.2', other)).report).toMatchObject({ exportable: false, rows: [] });
    expect((await read('BM5.1')).report).toMatchObject({
      exportable: true,
      rows: [
        { rank: 1, team: 'Club R00', goalsFor: 2 },
        { rank: 2, played: 0 },
        { rank: 2, played: 0 },
        { rank: 4, goalsAgainst: 2 },
      ],
    });
    expect((await read('BM5.2')).report).toMatchObject({
      exportable: true,
      rows: [
        {
          no: 1,
          total: firstTwoNil.totalGoals,
          contexts: [
            {
              name: 'P10002',
              club: 'Club R00',
              category: firstTwoNil.scorer.category,
            },
          ],
        },
      ],
    });
    await correctScorer();
    expect((await read('BM5.2')).report).toMatchObject({
      rows: [{ total: 2, contexts: [{ name: 'P10001' }] }],
    });
  }, 60000);
  async function preview() {
    const response = await get().expect(200);
    expect(response.body.data.exportable).toBe(true);
    return response.body.data.previewKey as string;
  }
  async function sheet() {
    const key = await preview();
    const response = await download(key)
      .buffer(true)
      .parse((res, done) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => done(null, Buffer.concat(chunks)));
      })
      .expect(200)
      .expect('Cache-Control', 'no-store');
    expect(response.type).toBe(mime);
    expect(response.headers['content-disposition']).toMatch(
      /^attachment; filename="BM5\.[12]-\d{4}-\d{2}-\d{2}\.xlsx"$/,
    );
    expect(response.body.length).toBe(Number(response.headers['content-length']));
    const book = new Workbook();
    await book.xlsx.load(response.body);
    expect(book.worksheets.map((s) => s.name)).toEqual([form]);
    const rows: unknown[][] = [];
    book.worksheets[0].eachRow((row) => {
      const values: unknown[] = [];
      row.eachCell((cell) => {
        if (cell.master === cell) values.push(cell.value);
      });
      rows.push(values);
    });
    return rows;
  }
  test('reopened full workbooks preserve literal labels, Vietnamese dates and numeric totals', async () => {
    await db.client.season.update({ where: { id: seasonId }, data: { name: '=SUM(1,2)' } });
    const header = [
      ['Mùa giải', '=SUM(1,2)'],
      ['Ngày', '28/12/2026'],
    ];
    expect(await sheet()).toEqual([
      ['Bảng xếp hạng'],
      ...header,
      ['Hạng', 'Đội', 'Trận', 'Thắng', 'Hòa', 'Thua', 'BT', 'BB', 'HS', 'Điểm'],
      [1, 'Club R00', 1, 1, 0, 0, 2, 0, 2, 3],
      [2, 'Club R01', 0, 0, 0, 0, 0, 0, 0, 0],
      [2, 'Club R02', 0, 0, 0, 0, 0, 0, 0, 0],
      [4, 'Club R03', 1, 0, 0, 1, 0, 2, -2, 0],
    ]);
    form = 'BM5.2';
    expect(await sheet()).toEqual([
      ['Danh sách cầu thủ ghi bàn'],
      ...header,
      ['STT', 'Tên cầu thủ', 'Tên đội', 'Loại đăng ký', 'Tổng số bàn thắng'],
      [1, 'P10002', 'Club R00', 'Không thuộc U21', 2],
    ]);
  }, 60000);
  test('scoreless first result keeps scorer headings and final ties precede standings columns', async () => {
    const seed = await seedReports('integration', ['draw', 'complete'], 4);
    await login(seed.accounts.manager);
    seasonId = seed.seasons[0].seasonId;
    form = 'BM5.2';
    expect(await sheet()).toEqual([
      ['Danh sách cầu thủ ghi bàn'],
      ['Mùa giải', 'P7_0'],
      ['Ngày', '28/12/2026'],
      ['STT', 'Tên cầu thủ', 'Tên đội', 'Loại đăng ký', 'Tổng số bàn thắng'],
    ]);
    seasonId = seed.seasons[1].seasonId;
    form = 'BM5.1';
    const rows = await sheet();
    expect(rows[3]).toEqual([
      'Chờ phân hạng · Vị trí 1–4 · Club R10, Club R11, Club R12, Club R13 · Vô địch, Dự cúp, Xuống hạng',
    ]);
    expect(rows[4][0]).toBe('Hạng');
    expect(rows.slice(5)).toEqual(
      ['Club R10', 'Club R11', 'Club R12', 'Club R13'].map((team) => [
        1,
        team,
        6,
        3,
        0,
        3,
        3,
        3,
        0,
        9,
      ]),
    );
  }, 120000);
  function denied(response: request.Response, status: number[]) {
    expect(response.headers['cache-control']).toBe('no-store');
    expect(status).toContain(response.status);
    expect(response.headers['content-disposition']).toBeUndefined();
    expect(response.type).toBe('application/json');
    expect(response.body.error.code).toBeTruthy();
    expect(response.text).not.toContain('PK\u0003\u0004');
  }
  test('direct downloads enforce current authority, exact scope and strict input', async () => {
    const key = await preview();
    for (const suffix of ['?pageSize=101', '?actor=x', '?versionId=x', '?page=1&page=2']) {
      denied(await get(suffix), [400]);
    }
    denied(await get('/export?page=1').set('X-Report-Preview', key), [400]);
    denied(await download('bad'), [400]);
    const season = seasonId;
    seasonId = other;
    const empty = await get().expect(200);
    expect(empty.body.data.exportable).toBe(false);
    denied(await download(empty.body.data.previewKey), [409]);
    seasonId = season;
    for (const id of [accounts.admin, accounts.other, accounts.officer]) {
      await login(id);
      denied(await get(), [403]);
      denied(await download(key), [403]);
    }
    cookie = '';
    denied(await download(key), [401]);
  }, 60000);
  test('a manager can preview and download both eligible forms after closure', async () => {
    await db.client.season.update({ where: { id: seasonId }, data: { state: 'CLOSED' } });
    for (form of ['BM5.1', 'BM5.2']) expect((await sheet()).length).toBeGreaterThan(4);
  }, 60000);
  test('a later non-scoring registration at club C cannot change the official club', async () => {
    const seed = await seedReports('integration', ['transfer'], 4);
    seasonId = seed.seasons[0].seasonId;
    await login(seed.accounts.manager);
    form = 'BM5.2';
    expect((await get().expect(200)).body.data.rows[0].contexts).toEqual([
      { name: 'P10002', club: 'Club R00', category: 'Không thuộc U21', goals: 1 },
    ]);
    expect((await sheet()).slice(4)).toEqual([[1, 'P10002', 'Club R00', 'Không thuộc U21', 1]]);
  }, 60000);
  test('a missing U21 finding on either side blocks export and conflicting findings fail verification', async () => {
    const seed = await seedReports(
      'integration',
      ['missingFinding', 'missingSnapshot', 'conflict'],
      4,
    );
    await login(seed.accounts.manager);
    form = 'BM5.2';
    for (const s of seed.seasons.slice(0, 2)) {
      seasonId = s.seasonId;
      const { data } = (await get().expect(200)).body;
      expect(data).toMatchObject({
        conditions: ['MISSING_U21'],
        exportable: false,
        rows: [{ contexts: [{ category: null }] }],
      });
      const result = await download(data.previewKey);
      denied(result, [409]);
      expect(result.body.error.code).toBe('STATE_CONFLICT');
    }
    seasonId = seed.seasons[2].seasonId;
    denied(await get(), [503]);
  }, 120000);
  test('missing, stale and fresh reviews', async () => {
    const key = await preview();
    denied(await get('/export'), [400]);
    await db.client.season.update({ where: { id: seasonId }, data: { name: 'Mùa mới' } });
    denied(await download(key), [409]);
    await download(await preview())
      .expect(200)
      .expect('Content-Type', new RegExp(mime));
  });
  test('a stalled receiver loses its slot and private file before another download', async () => {
    const key = await preview();
    const req = {
      headers: { cookie },
      query: {},
      get: (name: string) => (name === 'X-Report-Preview' ? key : undefined),
    } as Request;
    const release = app.get(ReportReleaseService);
    let started!: () => void;
    const writing = new Promise<void>((resolve) => {
      started = resolve;
    });
    const stalled = Object.assign(
      new Writable({
        highWaterMark: 1,
        write() {
          started(); /* Receiver never drains. */
        },
      }),
      { setHeader() {}, headersSent: true },
    );
    const sending = release.send(req, stalled as unknown as Response, {
      seasonId,
      reportType: form,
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
      expect(await readdir(root)).toEqual([]);
    } finally {
      stalled.destroy();
      await sending;
    }
    expect((await Promise.all([download(key), download(key)])).map((r) => r.status)).toEqual([
      200, 200,
    ]);
  });
  test('two held releases reject a third without staging it and release capacity afterwards', async () => {
    const key = await preview();
    let resume!: () => void, ready!: () => void;
    const hold = new Promise<void>((resolve) => {
      resume = resolve;
    });
    const both = new Promise<void>((resolve) => {
      ready = resolve;
    });
    let entered = 0;
    const write = workers.write.bind(workers);
    jest.spyOn(workers, 'write').mockImplementation(async (job, signal) => {
      if (++entered <= 2) {
        if (entered === 2) ready();
        await hold;
      }
      return write(job, signal);
    });
    const pending = [download(key).then((r) => r), download(key).then((r) => r)];
    try {
      await Promise.race([
        both,
        ...pending.map((p) =>
          p.then(() => {
            throw new Error('Expected two held writers');
          }),
        ),
      ]);
      const third = await download(key);
      denied(third, [503]);
      expect(third.body.error.code).toBe('TEMPORARILY_UNAVAILABLE');
      expect(await readdir(root)).toHaveLength(2);
    } finally {
      resume();
      await Promise.all(pending);
    }
    expect((await Promise.all(pending)).map((r) => r.status)).toEqual([200, 200]);
    await download(key).expect(200);
  }, 120000);
  test.each([
    'source',
    'correction',
    'unrelated',
    'midnight',
    'revoked',
    'role revoked',
    'write failure',
    'truncated',
  ])(
    '%s during generation',
    async (change) => {
      if (change === 'correction') form = 'BM5.2';
      const key = await preview();
      // Hold the external streaming writer before it returns the staged file.
      const write = workers.write.bind(workers);
      let resume!: () => void, entered!: () => void;
      const hold = new Promise<void>((resolve) => {
        resume = resolve;
      });
      const started = new Promise<void>((resolve) => {
        entered = resolve;
      });
      const spy = jest.spyOn(workers, 'write').mockImplementationOnce(async (job, signal) => {
        const receipt = await write(job, signal);
        entered();
        await hold;
        if (change === 'write failure') throw new Error('simulated disk fault');
        if (change === 'truncated') await truncate(job.path, 8);
        return receipt;
      });
      const response = download(key)
        .buffer(true)
        .then((r) => r);
      try {
        await Promise.race([
          started,
          response.then(() => {
            throw new Error('Released before writer barrier');
          }),
        ]);
        expect(await readdir(root)).toHaveLength(1);
        if (change === 'role revoked') {
          const revoked = await db.client.seasonRoleAssignment.updateMany({
            where: {
              seasonId,
              accountId: accounts.manager,
              roleCode: 'SEASON_MANAGER',
              revokedAt: null,
            },
            data: { revokedAt: now },
          });
          expect(revoked.count).toBe(1);
        }
        if (change === 'source' || change === 'unrelated')
          await db.client.season.update({
            where: { id: change === 'source' ? seasonId : other },
            data: { name: 'Thay đổi' },
          });
        if (change === 'correction') await correctScorer();
        if (change === 'midnight') now = new Date('2026-12-28T17:00:00Z');
        if (change === 'revoked')
          await db.client.session.update({ where: { id: sessionId }, data: { revokedAt: now } });
      } finally {
        resume();
        spy.mockRestore();
      }
      const result = await response;
      if (change === 'unrelated') {
        expect(result.status).toBe(200);
        expect(result.type).toBe(mime);
        expect(Number(result.headers['content-length'])).toBeGreaterThan(0);
      } else
        denied(
          result,
          change === 'role revoked'
            ? [403]
            : change === 'revoked'
              ? [401, 403]
              : change === 'write failure' || change === 'truncated'
                ? [503]
                : [409],
        );
    },
    30000,
  );
});
