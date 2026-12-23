import { randomUUID } from 'node:crypto';
import { DashboardQueryService } from '../../src/public-queries/dashboard-query.service';
import { StatisticsQueryService } from '../../src/statistics-reporting/statistics-query.service';
import { PublicReadExecutionService } from '../../src/platform/public-read-execution';
import { expectedLookup } from '../fixtures/phase-6-expected-results';
import { lookupSuite, snapshotLookup, useMatchHttp } from './phase-6-integration-fixture';

lookupSuite('US6 shared season overview dashboard', () => {
  const { fixture, get } = useMatchHttp();

  it('matches D068 counters, previews, ties, links and news with zero writes', async () => {
    const {
      seasonId,
      bindings: { clubs, players },
    } = await fixture.seed();

    const before = await fixture.db.client.$transaction((tx) => snapshotLookup(tx));
    const started = performance.now();
    const res = await get(`/seasons/${seasonId}/dashboard`).expect(200);
    const totalMs = Math.round(performance.now() - started);

    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.text).not.toMatch(
      /versionId|digest|objectKey|passwordHash|contact|evidence|preparedBy|approvedBy|reason.*review/i,
    );

    const dashboard = res.body.data;
    const isoUtc = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
    for (const block of Object.values(dashboard)) {
      expect((block as { state: string }).state).not.toBe('loading');
    }
    for (const key of [
      'season',
      'counters',
      'upcoming',
      'postponed',
      'recentResults',
      'standings',
      'scoringLeaders',
      'cleanSheetLeaders',
      'profileNavigation',
    ] as const) {
      expect(dashboard[key].meta.asOf).toBe('2027-01-01T00:00:00.000Z');
      expect(dashboard[key].meta.loadedAt).toMatch(isoUtc);
    }

    expect(dashboard.season.state).toBe('ready');
    expect(dashboard.season.data.id).toBe(seasonId);
    expect(dashboard.counters).toMatchObject({
      state: 'ready',
      data: {
        published: expectedLookup.dashboard.published,
        official: expectedLookup.dashboard.official,
        unplayed: expectedLookup.dashboard.unplayed,
        notStarted: expectedLookup.dashboard.notStarted,
        postponed: expectedLookup.dashboard.postponed,
        inProgress: expectedLookup.dashboard.inProgress,
        endedUnofficial: expectedLookup.dashboard.endedUnofficial,
      },
    });
    expect(
      dashboard.upcoming.data.items.map((m: { roundNumber: number }) => m.roundNumber),
    ).toEqual(expectedLookup.dashboard.upcoming);
    expect(dashboard.upcoming.data.remainingCount).toBe(7);
    expect(dashboard.postponed.data.items).toHaveLength(1);
    expect(dashboard.postponed.data.items[0].scheduledAt).toBeNull();
    expect(dashboard.postponed.data.items[0].stadium).toBeNull();
    expect(
      dashboard.recentResults.data.items.map((m: { roundNumber: number }) => m.roundNumber),
    ).toEqual(expectedLookup.dashboard.recent);
    expect(dashboard.standings.data.items).toHaveLength(5);
    expect(dashboard.standings.data.items.map((r: { club: { id: string } }) => r.club.id)).toEqual([
      clubs.A,
      clubs.B,
      clubs.C,
      clubs.D,
      clubs.E,
    ]);
    expect(dashboard.standings.data.remainingCount).toBe(3);
    expect(dashboard.scoringLeaders.data.items).toEqual([
      expect.objectContaining({ id: players.P01, goals: 2, profileAvailable: true }),
    ]);
    expect(dashboard.cleanSheetLeaders.data.items).toHaveLength(5);
    expect(dashboard.cleanSheetLeaders.data.tiedLeaderCount).toBe(6);
    expect(dashboard.cleanSheetLeaders.data.omittedLeaderCount).toBe(expectedLookup.omittedKeepers);
    expect(dashboard.profileNavigation).toMatchObject({
      state: 'ready',
      data: {
        clubsPath: `/seasons/${seasonId}/clubs`,
        playersPath: `/seasons/${seasonId}/players`,
      },
    });
    expect(dashboard.news).toEqual({
      state: 'unavailable',
      reason: 'CAPABILITY_NOT_IMPLEMENTED',
    });

    const after = await fixture.db.client.$transaction((tx) => snapshotLookup(tx));
    expect(after).toEqual(before);

    await get(`/seasons/${seasonId}/dashboard?extra=1`).expect(400);
    await get(`/seasons/not-a-uuid/dashboard`).expect(400);
    await get(`/seasons/${randomUUID()}/dashboard`).expect(404);

    // Record separate latency for verification report.
    process.stdout.write(`dashboard-integration-total-ms=${totalMs}\n`);
  }, 40000);

  it('isolates corrupt statistics projection while season and match blocks stay ready without repair', async () => {
    const { seasonId } = await fixture.seed();
    await fixture.db.client.clubSeasonStats.deleteMany({ where: { seasonId } });

    for (let attempt = 0; attempt < 2; attempt++) {
      const { body } = await get(`/seasons/${seasonId}/dashboard`).expect(200);
      const d = body.data;
      expect(d.season.state).toBe('ready');
      expect(d.counters.state).toBe('ready');
      expect(d.upcoming.state).toBe('ready');
      expect(d.postponed.state).toBe('ready');
      expect(d.recentResults.state).toBe('ready');
      expect(d.profileNavigation.state).toBe('ready');
      for (const key of ['standings', 'scoringLeaders', 'cleanSheetLeaders'] as const) {
        expect(d[key]).toMatchObject({
          state: 'error',
          error: { code: 'DEPENDENCY_UNAVAILABLE', message: expect.any(String) },
          requestId: expect.any(String),
        });
      }
      expect(d.news).toEqual({ state: 'unavailable', reason: 'CAPABILITY_NOT_IMPLEMENTED' });
    }
    expect(await fixture.db.client.clubSeasonStats.count({ where: { seasonId } })).toBe(0);
  }, 40000);

  it('reports STATISTICS_NOT_READY separately from error and absent news capability', async () => {
    await fixture.seed();
    const nextA = fixture.manifest.facts.seasons.find((s) => s.code === 'NEXT-A')!.id;
    const { body } = await get(`/seasons/${nextA}/dashboard`).expect(200);
    const d = body.data;
    expect(d.season.state).toBe('ready');
    expect(d.season.data.approvedClubCount).toBe(0);
    expect(d.counters.state).toBe('empty');
    expect(d.upcoming.state).toBe('empty');
    expect(d.postponed.state).toBe('empty');
    expect(d.recentResults.state).toBe('empty');
    for (const key of ['standings', 'scoringLeaders', 'cleanSheetLeaders'] as const) {
      expect(d[key]).toEqual({
        state: 'unavailable',
        reason: 'STATISTICS_NOT_READY',
        requestId: expect.any(String),
      });
    }
    expect(d.news).toEqual({ state: 'unavailable', reason: 'CAPABILITY_NOT_IMPLEMENTED' });
  }, 40000);

  it('shows verified zero standings and empty leaders when season has no official results', async () => {
    const { seasonId } = await fixture.seed({ noResults: true });
    const { body } = await get(`/seasons/${seasonId}/dashboard`).expect(200);
    const d = body.data;
    expect(d.recentResults.state).toBe('empty');
    expect(d.standings.state).toBe('ready');
    expect(d.standings.data.items).toHaveLength(5);
    expect(d.standings.data.total).toBe(8);
    expect(d.standings.data.remainingCount).toBe(3);
    for (const row of d.standings.data.items) {
      expect(row).toMatchObject({ rank: 1, sharedRank: true, points: '0', played: 0 });
    }
    expect(d.scoringLeaders.state).toBe('empty');
    expect(d.cleanSheetLeaders.state).toBe('empty');
  }, 40000);

  it('invokes StatisticsQueryService.snapshot exactly once per dashboard read with separate bundle admissions and stage timings', async () => {
    const { seasonId } = await fixture.seed();
    const round2 = (ms: number) => Math.round(ms * 100) / 100;
    const stageNames = ['precheck', 'season', 'matches', 'statistics'] as const;
    const snapshotSpy = jest.spyOn(StatisticsQueryService.prototype, 'snapshot');
    const originalRead = PublicReadExecutionService.prototype.read;
    const originalAssemble = DashboardQueryService.prototype.assembleDashboard;
    const stageMs: Record<string, number> = {};
    let readIndex = 0;
    let firstSourceStart: number | null = null;
    let lastSourceEnd: number | null = null;
    let aggregationMs = -1;

    const readSpy = jest
      .spyOn(PublicReadExecutionService.prototype, 'read')
      .mockImplementation(async function (this: PublicReadExecutionService, ...args) {
        const index = readIndex++;
        const stage = stageNames[index] ?? `read-${index}`;
        const started = performance.now();
        if (index > 0 && firstSourceStart === null) firstSourceStart = started;
        try {
          return await originalRead.apply(this, args);
        } finally {
          const ended = performance.now();
          stageMs[stage] = round2(ended - started);
          if (index > 0) lastSourceEnd = Math.max(lastSourceEnd ?? ended, ended);
        }
      });

    const assembleSpy = jest
      .spyOn(DashboardQueryService.prototype, 'assembleDashboard')
      .mockImplementation(function (this: DashboardQueryService, ...args) {
        const started = performance.now();
        try {
          return originalAssemble.apply(this, args);
        } finally {
          aggregationMs = round2(performance.now() - started);
        }
      });

    try {
      const totalStart = performance.now();
      await get(`/seasons/${seasonId}/dashboard`).expect(200);
      const httpTotalMs = round2(performance.now() - totalStart);
      const precheckMs = stageMs.precheck ?? -1;
      const sourcesWallMs =
        firstSourceStart !== null && lastSourceEnd !== null
          ? round2(lastSourceEnd - firstSourceStart)
          : -1;

      expect(snapshotSpy).toHaveBeenCalledTimes(1);
      // Precheck + season metadata + matches + statistics = 4 admitted reads.
      expect(readSpy).toHaveBeenCalledTimes(4);
      expect(assembleSpy).toHaveBeenCalledTimes(1);
      expect(precheckMs).toBeGreaterThanOrEqual(0);
      expect(sourcesWallMs).toBeGreaterThanOrEqual(0);
      expect(aggregationMs).toBeGreaterThanOrEqual(0);
      expect(httpTotalMs).toBeGreaterThanOrEqual(sourcesWallMs);
      process.stdout.write(
        `dashboard-timing httpTotalMs=${httpTotalMs} precheckMs=${precheckMs} sourcesWallMs=${sourcesWallMs} aggregationMs=${aggregationMs} stageMs=${JSON.stringify(stageMs)}\n`,
      );
    } finally {
      snapshotSpy.mockRestore();
      readSpy.mockRestore();
      assembleSpy.mockRestore();
    }
  }, 40000);
});
