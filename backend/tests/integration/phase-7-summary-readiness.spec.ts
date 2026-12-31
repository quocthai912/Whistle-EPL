import { createSeasonDependenciesService } from '../../src/app.module';
import { DatabaseService } from '../../src/platform/database.service';
import { SeasonStatistics } from '../../src/statistics-reporting/season-statistics.service';
import { SummaryReadinessService } from '../../src/statistics-reporting/summary-readiness.service';
import { makeValidSummarySnapshot } from '../fixtures/summary-snapshot-fixture';
import { reportSuite, seedReports } from './phase-7-suite';

reportSuite('UC22 summary readiness service (T043)', () => {
  let db: DatabaseService;
  let service: SummaryReadinessService;

  beforeAll(async () => {
    db = new DatabaseService(process.env.TEST_DATABASE_URL!);
    const deps = await createSeasonDependenciesService(db);
    service = new SummaryReadinessService(new SeasonStatistics(), deps);
  }, 120000);

  afterAll(async () => {
    await db?.close();
  });

  async function evaluate(seasonId: string) {
    const locks = await service.discoverLocks(db.client, seasonId);
    return db.write(
      locks,
      async () => {},
      (ctx) => service.evaluate(ctx, seasonId),
    );
  }

  test('reports empty season readiness without creating a summary case', async () => {
    const seed = await seedReports('integration', ['empty'], 4);
    const seasonId = seed.seasons[0].seasonId;
    const r = await evaluate(seasonId);
    expect(r.officialCount).toBe(0);
    expect(r.scheduledCount).toBeGreaterThan(0);
    expect(r.unresolvedScopes).toEqual([]);
    expect(r.historicalReviews).toEqual([]);
    expect(r.pendingCorrections).toEqual([]);
    expect(r.eligibilityHolds).toEqual([]);
    expect(r.unavailableSources).toEqual([]);
    expect(r.missingSources).toContain('INCOMPLETE_RESULTS');
    expect(r.canCreate).toBe(false);
    expect(r.caseSummary).toBeNull();
    expect(await db.client.seasonSummaryCase.count({ where: { seasonId } })).toBe(0);
  });

  test('reports unresolved ranking obligations on complete season without creating a case', async () => {
    const seed = await seedReports('integration', ['ranking'], 4);
    const season = seed.seasons[0];
    const r = await evaluate(season.seasonId);
    expect(r.officialCount).toBe(season.matches.length);
    expect(r.scheduledCount).toBe(season.matches.length);
    expect(r.unresolvedScopes?.length).toBeGreaterThan(0);
    expect(r.missingSources).toContain('UNRESOLVED_RANKING');
    expect(r.canCreate).toBe(false);
    expect(await db.client.seasonSummaryCase.count({ where: { seasonId: season.seasonId } })).toBe(
      0,
    );
  });

  test('returns null counts and UNAVAILABLE classification when projection is corrupt', async () => {
    const seed = await seedReports('integration', ['ranking'], 4);
    const season = seed.seasons[0];
    await db.client.clubSeasonStats.deleteMany({ where: { seasonId: season.seasonId } });
    const r = await evaluate(season.seasonId);
    expect(r.officialCount).toBeNull();
    expect(r.scheduledCount).toBeNull();
    expect(r.unresolvedScopes).toBeNull();
    expect(r.unavailableSources).toContain('STATISTICS_PROJECTION');
    expect(r.canCreate).toBe(false);
    const classification = service.classifyVersion(r, {
      id: '00000000-0000-4000-8000-000000000001',
      state: 'DRAFT',
      reportDate: new Date('2026-12-29T00:00:00Z'),
      basisStatisticsRevision: 1n,
      sourceSnapshot: null,
    });
    expect(classification.sourceStatus).toBe('UNAVAILABLE');
  });

  test('reports Closed season read-only readiness with canCreate false', async () => {
    const seed = await seedReports('integration', ['ranking'], 4);
    const seasonId = seed.seasons[0].seasonId;
    await db.client.season.update({ where: { id: seasonId }, data: { state: 'CLOSED' } });
    const r = await evaluate(seasonId);
    expect(r.seasonState).toBe('CLOSED');
    expect(r.officialCount).toBe(12);
    expect(r.scheduledCount).toBe(12);
    expect(r.missingSources).toContain('SEASON_CLOSED');
    expect(r.canCreate).toBe(false);
    // Unverifiable legacy snapshot.
    expect(
      service.classifyVersion(r, {
        id: '00000000-0000-4000-8000-000000000002',
        state: 'DRAFT',
        reportDate: null,
        basisStatisticsRevision: null,
        sourceSnapshot: null,
      }).sourceStatus,
    ).toBe('UNVERIFIABLE');
    // Non-confirmed version on a valid snapshot while CLOSED is TEMPORARILY_BLOCKED.
    const validBasis = r.currentBasis!;
    const validSnapshot = {
      basis: {
        regulationVersionId: validBasis.regulationVersionId,
        officialReportVersionIds: validBasis.officialReportVersionIds,
        rankingResolutionVersionIds: validBasis.rankingResolutionVersionIds,
      },
      content: {
        schemaVersion: 1,
        seasonName: r.seasonName,
        podium: [
          { position: 1, label: 'Vô địch', clubs: [], absenceLabel: 'Không có' },
          { position: 2, label: 'Á quân', clubs: [], absenceLabel: 'Không có' },
          { position: 3, label: 'Hạng ba', clubs: [], absenceLabel: 'Không có' },
        ],
        relegated: [],
        relegatedAbsence: 'Không có',
        topScorer: { value: null, recipients: [], absenceLabel: 'Không có' },
        goldenGlove: { value: null, recipients: [], absenceLabel: 'Không có' },
        totalCompetitionGoals: 0,
      },
    };
    expect(
      service.classifyVersion(r, {
        id: '00000000-0000-4000-8000-000000000003',
        state: 'DRAFT',
        reportDate: new Date('2026-12-29T00:00:00Z'),
        basisStatisticsRevision: BigInt(validBasis.basisStatisticsRevision),
        sourceSnapshot: validSnapshot,
      }).sourceStatus,
    ).toBe('TEMPORARILY_BLOCKED');
    // Changed basis statistics revision -> STALE.
    expect(
      service.classifyVersion(r, {
        id: '00000000-0000-4000-8000-000000000004',
        state: 'DRAFT',
        reportDate: new Date('2026-12-29T00:00:00Z'),
        basisStatisticsRevision: BigInt(validBasis.basisStatisticsRevision) + 1n,
        sourceSnapshot: validSnapshot,
      }).sourceStatus,
    ).toBe('STALE');
    // Matching basis while OPEN -> CURRENT; uncleared needsEligibilityReview blocks DRAFT even with empty holds.
    expect(
      service.classifyVersion(
        {
          ...r,
          seasonState: 'OPEN',
          pendingCorrections: [],
          eligibilityHolds: [],
          historicalReviews: [],
          unresolvedScopes: [],
        },
        {
          id: '00000000-0000-4000-8000-000000000005',
          state: 'DRAFT',
          reportDate: new Date('2026-12-29T00:00:00Z'),
          basisStatisticsRevision: BigInt(validBasis.basisStatisticsRevision),
          sourceSnapshot: validSnapshot,
        },
      ).sourceStatus,
    ).toBe('CURRENT');
    expect(
      service.classifyVersion(
        {
          ...r,
          seasonState: 'OPEN',
          pendingCorrections: [],
          eligibilityHolds: [],
          historicalReviews: [],
          unresolvedScopes: [],
          caseSummary: {
            caseId: '00000000-0000-4000-8000-000000000010',
            revision: '1',
            currentConfirmedVersionId: null,
            activeVersionId: '00000000-0000-4000-8000-000000000005',
            needsReconfirmation: false,
            needsEligibilityReview: true,
            versions: [],
          },
        },
        {
          id: '00000000-0000-4000-8000-000000000005',
          state: 'DRAFT',
          reportDate: new Date('2026-12-29T00:00:00Z'),
          basisStatisticsRevision: BigInt(validBasis.basisStatisticsRevision),
          sourceSnapshot: validSnapshot,
        },
      ).sourceStatus,
    ).toBe('TEMPORARILY_BLOCKED');
  });

  test('S06: distinguishes corrupt 10/12 schedule (UNAVAILABLE) and explains consistent incomplete regular schedule (10/10 of 12)', async () => {
    const seed = await seedReports('integration', ['ranking'], 4);
    const season = seed.seasons[0];
    // Case 1: Delete 2 matches from a real published 12-match schedule -> verifyPublishedFixtures rejects
    // it honestly as UNAVAILABLE with null counts rather than silently claiming 10/10.
    const toRemove = season.matches.slice(10).map((m) => m.matchId);
    await db.client.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SET session_replication_role = replica');
      const reports = await tx.matchReportVersion.findMany({
        where: { matchId: { in: toRemove } },
        select: { id: true },
      });
      const reportIds = reports.map((r) => r.id);
      if (reportIds.length) {
        const apps = await tx.appearance.findMany({
          where: { reportVersionId: { in: reportIds } },
          select: { id: true },
        });
        const appIds = apps.map((a) => a.id);
        await tx.goalEvent.deleteMany({ where: { appearanceId: { in: appIds } } });
        await tx.cardEvent.deleteMany({ where: { appearanceId: { in: appIds } } });
        await tx.appearance.deleteMany({ where: { reportVersionId: { in: reportIds } } });
        await tx.matchReportScheduleBasis.deleteMany({
          where: { reportVersionId: { in: reportIds } },
        });
        await tx.matchReportVersionEditor.deleteMany({
          where: { versionId: { in: reportIds } },
        });
        await tx.matchReportVersion.deleteMany({ where: { id: { in: reportIds } } });
      }
      await tx.matchReportCase.deleteMany({ where: { matchId: { in: toRemove } } });
      await tx.matchScheduleRevision.deleteMany({ where: { matchId: { in: toRemove } } });
      await tx.match.deleteMany({ where: { id: { in: toRemove } } });
      await tx.$executeRawUnsafe('SET session_replication_role = DEFAULT');
    });
    const currentSeason = await db.client.season.findUniqueOrThrow({
      where: { id: season.seasonId },
    });
    await db.write(
      [{ kind: 'season', key: season.seasonId, mode: 'exclusive' }],
      async () => {},
      (ctx) =>
        new SeasonStatistics().rebuildSeason(
          ctx,
          season.seasonId,
          currentSeason.statisticsRevision + 1n,
        ),
    );
    const corrupt = await evaluate(season.seasonId);
    expect(corrupt.officialCount).toBeNull();
    expect(corrupt.scheduledCount).toBeNull();
    expect(corrupt.unavailableSources).toContain('STATISTICS_PROJECTION');
    expect(corrupt.canCreate).toBe(false);

    // Case 2: Consistent 10/10 projection where completeRegularSeason is false -> explicit INCOMPLETE_SCHEDULE.
    const baseSeed = await seedReports('integration', ['ranking'], 4);
    const baseSeason = baseSeed.seasons[0];
    const baseStats = new SeasonStatistics();
    const deps = await createSeasonDependenciesService(db);
    const stubbedStats = {
      inspect: async (
        ctx: Parameters<SeasonStatistics['inspect']>[0],
        sid: string,
        purpose?: 'statistics' | 'report',
      ) => {
        const full = await baseStats.inspect(ctx, sid, purpose);
        return {
          ...full,
          reportVersionIds: full.reportVersionIds.slice(0, 10),
          interpretation: {
            ...full.interpretation,
            completeRegularSeason: false,
          },
        };
      },
    } as unknown as SeasonStatistics;
    const controlledService = new SummaryReadinessService(stubbedStats, deps);
    const locks = await controlledService.discoverLocks(db.client, baseSeason.seasonId);
    const r = await db.write(
      locks,
      async () => {},
      async (ctx) => {
        const origCount = ctx.db.match.count.bind(ctx.db.match);
        const spy = jest.spyOn(ctx.db.match, 'count').mockImplementation(((
          args?: Parameters<typeof origCount>[0],
        ) => {
          if (
            args?.where &&
            'seasonId' in args.where &&
            args.where.seasonId === baseSeason.seasonId
          ) {
            return Promise.resolve(10);
          }
          return origCount(args);
        }) as typeof ctx.db.match.count);
        try {
          return await controlledService.evaluate(ctx, baseSeason.seasonId);
        } finally {
          spy.mockRestore();
        }
      },
    );
    expect(r.officialCount).toBe(10);
    expect(r.scheduledCount).toBe(10);
    expect(r.unavailableSources).toEqual([]);
    expect(r.canCreate).toBe(false);
    expect(r.missingSources).toContain('INCOMPLETE_SCHEDULE');
    expect(r.conditions.length).toBeGreaterThan(0);
    expect(r.conditions.join(' ')).toMatch(/lịch thi đấu/i);
    const basis = r.currentBasis!;
    const blocked = service.classifyVersion(r, {
      id: '00000000-0000-4000-8000-000000000005',
      state: 'CONFIRMED',
      reportDate: new Date('2026-12-29T00:00:00Z'),
      basisStatisticsRevision: BigInt(basis.basisStatisticsRevision),
      sourceSnapshot: makeValidSummarySnapshot(basis, r.seasonName),
    });
    expect(blocked.sourceStatus).toBe('TEMPORARILY_BLOCKED');
    expect(blocked.blockers.join(' ')).toMatch(/lịch thi đấu/i);
    expect(blocked.isExportableConfirmed).toBe(false);
  });
});
