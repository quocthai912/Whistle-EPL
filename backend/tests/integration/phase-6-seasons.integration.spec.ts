import { randomUUID } from 'node:crypto';
import { SecurityPrimitivesService } from '../../src/identity-access/security-primitives.service';
import { SESSION_COOKIE } from '../../src/identity-access/csrf.service';
import request from 'supertest';
import { Test } from '@nestjs/testing';
import { AppModule } from '../../src/app.module';
import { barrier } from '../fixtures/test-clock';
import { PublicReadExecutionService } from '../../src/platform/public-read-execution';
import { DatabaseService } from '../../src/platform/database.service';
import { SafeErrorFilter } from '../../src/platform/error.filter';
import { ResponseEnvelopeInterceptor } from '../../src/platform/response-envelope.interceptor';
import { lookupSuite, useLookupFixture } from './phase-6-integration-fixture';
const path = '/api/v1/public/seasons';
lookupSuite('US1 public seasons', () => {
  const fixture = useLookupFixture();
  let app: import('@nestjs/common').INestApplication;
  beforeEach(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DatabaseService)
      .useValue(fixture.db)
      .compile();
    app = module.createNestApplication();
    app.useGlobalFilters(new SafeErrorFilter());
    app.useGlobalInterceptors(new ResponseEnvelopeInterceptor());
    await app.init();
  });
  afterEach(async () => {
    await app?.close();
  });
  const get = (suffix = '') => request(app.getHttpServer()).get(path + suffix);
  async function snapshot() {
    const db = fixture.db.client;
    return {
      seasons: await db.season.findMany({ orderBy: { id: 'asc' } }),
      sessions: await db.session.findMany({ orderBy: { id: 'asc' } }),
      receipts: await db.commandReceipt.count(),
      audits: await db.auditRecord.count(),
      regulations: await db.regulationVersion.count(),
    };
  }
  it('returns empty discovery without a synthetic default', async () => {
    const { body } = await get().expect(200);
    expect(body).toMatchObject({
      data: [],
      meta: {
        total: 0,
        defaultSeasonId: null,
        page: 1,
        pageSize: 20,
        readBasis: expect.any(String),
      },
    });
  });
  it('pages the full population with semantic Vietnam midnight changes and stable ties', async () => {
    const run = await fixture.seed();
    const seasons = fixture.manifest.facts.seasons;
    const before = await snapshot();
    const first = await get('?sort=startDateAsc&pageSize=100').expect(200);
    expect(first.body.meta).toMatchObject({ total: 103, defaultSeasonId: run.seasonId });
    expect(first.body.data).toHaveLength(100);
    const next = '?sort=startDateAsc&pageSize=100&page=2&readBasis=' + first.body.meta.readBasis;
    fixture.clock.set(new Date('2027-01-01T16:59:59Z'));
    const page = await get(next).expect(200);
    expect(page.body.data.map((s: { name: string }) => s.name)).toEqual([
      'MAIN',
      'NEXT-A',
      'NEXT-B',
    ]);
    expect(page.body.data[0]).toEqual({
      id: run.seasonId,
      name: 'MAIN',
      competitionName: expect.any(String),
      startDate: expect.any(String),
      endDate: expect.any(String),
      state: 'OPEN',
    });
    fixture.clock.set(new Date('2027-01-01T17:00:00Z'));
    await get(next).expect(409);
    expect((await get().expect(200)).body.meta.defaultSeasonId).toBe(seasons[102].id);
    fixture.clock.set(new Date('1899-01-01T00:00:00Z'));
    expect((await get().expect(200)).body.meta.defaultSeasonId).toBe(seasons[0].id);
    expect(await snapshot()).toEqual(before);
  }, 60000);
  it('reads explicit Closed and published seasons independently of list page and rejects invalid inputs', async () => {
    const run = await fixture.seed();
    const target = fixture.manifest.facts.seasons[0].id;
    const security = new SecurityPrimitivesService();
    const tokens = security.createSessionTokens();
    const account = await fixture.db.client.account.findFirstOrThrow();
    const createdAt = await fixture.clock.now();
    await fixture.db.client.session.create({
      data: {
        id: randomUUID(),
        accountId: account.id,
        tokenHash: tokens.tokenHash,
        csrfToken: tokens.csrfToken,
        accountAuthRevision: account.authRevision,
        createdAt,
        lastActivityAt: createdAt,
        absoluteExpiresAt: security.sessionExpiry(createdAt),
      },
    });
    const cookie = SESSION_COOKIE + '=' + tokens.token;
    const before = await snapshot();
    const closed = await get('/' + target).expect(200);
    expect(closed.body.data).toEqual({
      id: target,
      name: 'H001',
      competitionName: 'Synthetic',
      state: 'CLOSED',
      startDate: '1900-01-01',
      endDate: '1900-06-30',
      approvedClubCount: 0,
      publishedRoundCount: 0,
      publishedFixtureCount: 0,
    });
    const main = await get('/' + run.seasonId).expect(200);
    const signed = await get('/' + run.seasonId)
      .set('Cookie', cookie)
      .expect(200);
    expect(signed.body.data).toEqual(main.body.data);
    const anonymous = await get().expect(200);
    const signedList = await get().set('Cookie', cookie).expect(200);
    expect(signedList.body.data).toEqual(anonymous.body.data);
    expect(signedList.body.meta).toEqual(anonymous.body.meta);
    expect(main.body.data).toMatchObject({
      id: run.seasonId,
      approvedClubCount: 8,
      publishedRoundCount: 21,
      publishedFixtureCount: 21,
      configuredSize: 8,
    });
    await get('/' + target + '?page=1').expect(400);
    await get('?seasonId=' + target).expect(400);
    await get('/invalid').expect(400);
    await get('/aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa').expect(404);
    expect(await snapshot()).toEqual(before);
  }, 60000);
  it('keeps a season discoverable when an approved child source cannot be read safely', async () => {
    const run = await fixture.seed();
    await fixture.db.client.scheduleCase.update({
      where: { seasonId: run.seasonId },
      data: { currentApprovedVersionId: null },
    });
    const before = await snapshot();
    const result = await get('/' + run.seasonId).expect(503);
    expect(result.body.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(result.text).not.toMatch(/official_snapshot|approvedClubCount/);
    const list = await get().expect(200);
    expect(list.body.meta.defaultSeasonId).toBe(run.seasonId);
    expect(await snapshot()).toEqual(before);
  }, 60000);
  it('reserves writer capacity across match and discovery reads and resumes after release', async () => {
    const execution = app.get(PublicReadExecutionService);
    const { seasonId } = await fixture.seed();
    const otherSeason = fixture.manifest.facts.seasons[0].id;
    const gate = barrier();
    const started = Array.from({ length: fixture.db.poolSize - 1 }, barrier);
    const readers = started.map((ready, index) =>
      execution.read(
        { method: 'GET' },
        index % 2
          ? { requested: [], seasonCollection: true }
          : { requested: [{ kind: 'season', key: seasonId }] },
        async () => {
          ready.release();
          await gate.reached;
        },
      ),
    );
    try {
      await Promise.race([
        Promise.all(started.map((ready) => ready.reached)),
        Promise.all(readers),
      ]);
      const pending = Promise.all([
        get('/' + seasonId + '/matches'),
        get('/' + seasonId + '/schedule'),
        get(),
      ]);
      await fixture.db.write(
        [{ kind: 'season', key: otherSeason, mode: 'exclusive' }],
        async () => {},
        async (context) => context.db.season.findUniqueOrThrow({ where: { id: otherSeason } }),
      );
      gate.release();
      expect((await pending).map((res) => res.status)).toEqual([200, 200, 200]);
    } finally {
      gate.release();
      await Promise.all(readers);
    }
    await get().expect(200);
  });
  it('waits for a concurrent season insertion and includes it in the default', async () => {
    let pending: Promise<request.Response> | undefined;
    await fixture.db.client.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended('season-collection:SeasonCollection',0))::text`;
      await tx.season.create({
        data: {
          id: fixture.manifest.facts.seasons[0].id,
          code: 'NEW',
          name: 'New',
          competitionName: 'League',
          startDate: new Date('2027-01-01'),
          endDate: new Date('2027-05-01'),
        },
      });
      pending = get().then((r) => r);
      const deadline = Date.now() + 3000;
      while (Date.now() < deadline) {
        const [row] = await tx.$queryRaw<
          { waiting: boolean }[]
        >`SELECT EXISTS(SELECT FROM pg_locks WHERE NOT granted AND pg_backend_pid()=ANY(pg_blocking_pids(pid))) AS waiting`;
        if (row.waiting) return;
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      throw new Error('Discovery did not wait for creation');
    });
    const response = await pending!;
    expect(response.body.data).toHaveLength(1);
    expect(response.body.meta.defaultSeasonId).toBe(response.body.data[0].id);
  });
});
