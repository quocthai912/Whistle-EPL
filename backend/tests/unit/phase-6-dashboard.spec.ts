import { ApplicationError } from '../../src/platform/application-error';
import type {
  PublicReadContext,
  PublicReadExecutionService,
} from '../../src/platform/public-read-execution';
import type { ResultsPublicReadService } from '../../src/match-results/results-public-read.service';
import type { RegistryPublicReadService } from '../../src/registry-registration/registry-public-read.service';
import type { SchedulePublicReadService } from '../../src/scheduling/schedule-public-read.service';
import type { SeasonsPublicReadService } from '../../src/season-regulations/seasons-public-read.service';
import type {
  PublicSeasonStatistics,
  StatisticsPublicReadService,
} from '../../src/statistics-reporting/statistics-public-read.service';
import type {
  PublicPlayerStatistics,
  PublicStanding,
  SeasonOverview,
} from '../../src/public-queries/public-query.dto';
import { DashboardQueryService } from '../../src/public-queries/dashboard-query.service';
import { expectedLookup } from '../fixtures/phase-6-expected-results';

const id = (n: number) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const SEASON_ID = id(101);
const REQUEST_ID = 'req-dashboard-test-1';

const metaSeason = { asOf: '2027-01-01T00:00:01.000Z', loadedAt: '2027-01-01T00:00:02.000Z' };
const metaMatches = { asOf: '2027-01-01T00:00:03.000Z', loadedAt: '2027-01-01T00:00:04.000Z' };
const metaStats = { asOf: '2027-01-01T00:00:05.000Z', loadedAt: '2027-01-01T00:00:06.000Z' };

const CLUB_CODES = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'] as const;
const CLUB_IDS = new Map<string, string>(CLUB_CODES.map((c, i) => [c, id(150 + i)]));
const CLUB_LABELS = new Map(
  CLUB_CODES.map((c) => [c, { id: CLUB_IDS.get(c)!, name: 'CLB ' + c, abbreviation: c }]),
);

function buildSeasonOverview(overrides: Partial<SeasonOverview> = {}): SeasonOverview {
  return {
    id: SEASON_ID,
    competitionName: 'Synthetic',
    name: 'MAIN',
    state: 'OPEN',
    startDate: '2026-08-01',
    endDate: '2027-05-30',
    approvedClubCount: 8,
    publishedRoundCount: 21,
    publishedFixtureCount: 21,
    configuredSize: 8,
    ...overrides,
  };
}

function buildMatchesAndResults() {
  const pairings = [
    'AH',
    'BG',
    'CF',
    'DE',
    'ED',
    'FC',
    'AB',
    'BC',
    'CD',
    'DA',
    'EB',
    'FA',
    'GA',
    'HA',
    'AE',
    'BE',
    'CE',
    'DF',
    'EG',
    'FH',
    'GH',
  ];

  const fixtures = pairings.map(([home, away], i) => {
    const homeCode = home as (typeof CLUB_CODES)[number];
    const awayCode = away as (typeof CLUB_CODES)[number];
    const number = i + 1;
    const scheduled = new Date(Date.UTC(2027, 0, 1, 17 + (i - 9) * 24)).toISOString();
    const actual =
      i === 0 ? '2026-12-10T12:00:00.000Z' : new Date(Date.UTC(2026, 11, 15 + i, 12)).toISOString();
    const status = (['POSTPONED', 'IN_PROGRESS', 'ENDED'][i - 6] ??
      (i < 6 ? 'ENDED' : 'NOT_STARTED')) as 'NOT_STARTED' | 'POSTPONED' | 'IN_PROGRESS' | 'ENDED';
    return {
      pointer: id(450 + i),
      id: id(400 + i),
      roundNumber: number,
      state: status,
      homeClub: CLUB_LABELS.get(homeCode)!,
      awayClub: CLUB_LABELS.get(awayCode)!,
      scheduledAt:
        i === 6
          ? null
          : i < 6
            ? actual
            : i === 7
              ? '2027-01-01T00:00:00.000Z'
              : i === 8
                ? '2026-12-31T12:00:00.000Z'
                : scheduled,
      stadium:
        i === 6 ? null : { id: id(180 + CLUB_CODES.indexOf(homeCode)), name: 'Sân ' + homeCode },
      ...(i === 6 || i === 9
        ? {
            previousSchedule: {
              scheduledAt: '2026-12-01T17:00:00.000Z',
              stadium: { id: id(180), name: 'Sân ' + homeCode },
            },
          }
        : {}),
    };
  });

  const officialMap = new Map<
    string,
    {
      pointer: string;
      result: { homeScore: number; awayScore: number; actualKickoff: string; actualEnd: string };
    }
  >(
    fixtures.slice(0, 6).map((f, i) => {
      const kickoff =
        i === 0
          ? '2026-12-10T12:00:00.000Z'
          : new Date(Date.UTC(2026, 11, 15 + i, 12)).toISOString();
      const end = new Date(Date.parse(kickoff) + 110 * 60_000).toISOString();
      return [
        f.id,
        {
          pointer: id(500 + i),
          result: {
            homeScore: 1,
            awayScore: 0,
            actualKickoff: kickoff,
            actualEnd: end,
          },
        },
      ] as const;
    }),
  );

  return { fixtures, officialMap };
}

function buildStatistics(): PublicSeasonStatistics {
  const standings: PublicStanding[] = expectedLookup.standings.flatMap((group) =>
    group.clubs.map((code) => ({
      club: CLUB_LABELS.get(code)!,
      rank: group.rank,
      played: group.played,
      wins: group.wins,
      draws: group.draws,
      losses: group.losses,
      goalsFor: group.for,
      goalsAgainst: group.against,
      goalDifference: group.difference,
      points: String(group.points),
      sharedRank: true,
    })),
  );

  const scorer: PublicPlayerStatistics = {
    id: id(701),
    officialDescriptionContexts: [
      { club: CLUB_LABELS.get('A')!, fullName: 'Official P01' },
      { club: CLUB_LABELS.get('B')!, fullName: 'Official P01' },
    ],
    goals: 2,
    cleanSheets: 0,
    clubContributions: [
      { club: CLUB_LABELS.get('A')!, goals: 1, cleanSheets: 0 },
      { club: CLUB_LABELS.get('B')!, goals: 1, cleanSheets: 0 },
    ],
    profileAvailable: true,
    portrait: {
      id: id(601),
      seasonId: SEASON_ID,
      url: `/api/v1/public/seasons/${SEASON_ID}/media/${id(601)}`,
      width: 1,
      height: 1,
    },
  };

  const keepers: PublicPlayerStatistics[] = Object.keys(expectedLookup.cleanSheets).map(
    (code, i) => ({
      id: id(710 + i),
      officialDescriptionContexts: [
        { club: CLUB_LABELS.get(CLUB_CODES[i])!, fullName: 'Official ' + code },
      ],
      goals: 0,
      cleanSheets: 1,
      clubContributions: [{ club: CLUB_LABELS.get(CLUB_CODES[i])!, goals: 0, cleanSheets: 1 }],
      profileAvailable: i === 0,
      portrait: null,
    }),
  );

  const all = [scorer, ...keepers];
  return {
    seasonId: SEASON_ID,
    standings,
    playerStatistics: all,
    playerStatsById: new Map(all.map((p) => [p.id, p])),
    scorers: [scorer],
    cleanSheets: keepers,
    scoringLeaders: [scorer],
    cleanSheetLeaders: keepers,
    standingsSources: [],
    playerStatisticsSources: [],
  };
}

function createHarness(overrides?: {
  seasonExists?: boolean;
  seasonDetail?: () => Promise<{ data: SeasonOverview; meta: typeof metaSeason }>;
  matchesFixtures?: () => ReturnType<typeof buildMatchesAndResults>;
  matchBundleError?: Error;
  statsRead?: () => Promise<PublicSeasonStatistics>;
  onBundle?: (name: 'precheck' | 'season' | 'matches' | 'statistics') => Promise<void> | void;
}) {
  const { fixtures, officialMap } = (overrides?.matchesFixtures ?? buildMatchesAndResults)();
  const clubRows = CLUB_CODES.map((c) => ({ id: CLUB_IDS.get(c)!, currentLogo: null }));
  const seasonExists = overrides?.seasonExists ?? true;

  const execution = {
    read: jest.fn(
      async (
        _request: { method: string },
        scope: { discover?: unknown },
        work: (ctx: PublicReadContext) => Promise<unknown>,
      ) => {
        if (!scope.discover) {
          await overrides?.onBundle?.('precheck');
          const ctx = {
            db: {
              season: {
                findUnique: jest.fn(async () => (seasonExists ? { id: SEASON_ID } : null)),
              },
            },
            asOf: metaSeason.asOf,
            assertLockCoverage: jest.fn(),
          } as unknown as PublicReadContext;
          const data = await work(ctx);
          return { data, meta: metaSeason };
        }
        const ctx = {
          db: {
            club: {
              findMany: jest.fn(async () => clubRows),
            },
          },
          asOf: metaMatches.asOf,
          assertLockCoverage: jest.fn(),
        } as unknown as PublicReadContext;
        // Differentiate match vs stats bundle by checking which service work triggers.
        const pending = work(ctx);
        const data = await pending;
        const isStats = !Array.isArray(data);
        return { data, meta: isStats ? metaStats : metaMatches };
      },
    ),
  };

  const seasons = {
    exists: jest.fn(async () => seasonExists),
    detail: jest.fn(async () => {
      await overrides?.onBundle?.('season');
      if (overrides?.seasonDetail) return overrides.seasonDetail();
      return { data: buildSeasonOverview(), meta: metaSeason };
    }),
  };

  const schedule = {
    dependencies: jest.fn(async () => []),
    fixtures: jest.fn(async () => {
      await overrides?.onBundle?.('matches');
      if (overrides?.matchBundleError) throw overrides.matchBundleError;
      return fixtures;
    }),
  };

  const results = {
    official: jest.fn(async () => officialMap),
  };

  const registry = {
    playerDependencies: jest.fn(async () => []),
  };

  const statistics = {
    readSeason: jest.fn(async () => {
      await overrides?.onBundle?.('statistics');
      if (overrides?.statsRead) return overrides.statsRead();
      return buildStatistics();
    }),
  };

  const service = new DashboardQueryService(
    execution as unknown as PublicReadExecutionService,
    seasons as unknown as SeasonsPublicReadService,
    schedule as unknown as SchedulePublicReadService,
    results as unknown as ResultsPublicReadService,
    registry as unknown as RegistryPublicReadService,
    statistics as unknown as StatisticsPublicReadService,
  );

  return { service, execution, seasons, schedule, results, registry, statistics };
}

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

describe('DashboardQueryService (T049)', () => {
  it('rejects invalid UUID and unexpected query parameters before admission', async () => {
    const { service, execution } = createHarness();

    for (const badId of [
      'not-a-uuid',
      '00000000-0000-0000-0000-000000000000',
      SEASON_ID.replace('-4000-', '-7000-'),
    ]) {
      await expect(service.read({ method: 'GET' }, badId, {})).rejects.toMatchObject({
        status: 400,
        code: 'INVALID_INPUT',
      });
    }

    await expect(service.read({ method: 'GET' }, SEASON_ID, { extra: '1' })).rejects.toMatchObject({
      status: 400,
      code: 'INVALID_INPUT',
    });

    expect(execution.read).not.toHaveBeenCalled();
  });

  it('throws 404 before starting any source bundle when season does not exist', async () => {
    const { service, seasons, schedule, statistics } = createHarness({ seasonExists: false });

    await expect(service.read({ method: 'GET' }, SEASON_ID, {})).rejects.toMatchObject({
      status: 404,
      code: 'NOT_FOUND',
    });

    expect(seasons.detail).not.toHaveBeenCalled();
    expect(schedule.fixtures).not.toHaveBeenCalled();
    expect(statistics.readSeason).not.toHaveBeenCalled();
  });

  it('builds exact D068 counter partition, previews, ties, profile navigation and unavailable news with no loading state', async () => {
    const { service, statistics } = createHarness();
    const dashboard = await service.read(
      { method: 'GET' },
      SEASON_ID.toUpperCase(),
      {},
      REQUEST_ID,
    );

    // No completed server block may report loading (C18).
    for (const block of Object.values(dashboard)) {
      expect((block as { state: string }).state).not.toBe('loading');
    }

    expect(dashboard.season).toEqual({
      state: 'ready',
      data: buildSeasonOverview(),
      meta: metaSeason,
    });

    expect(dashboard.counters).toEqual({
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
      meta: metaMatches,
    });

    expect(dashboard.upcoming.state).toBe('ready');
    if (dashboard.upcoming.state === 'ready') {
      expect(dashboard.upcoming.data.items.map((m) => m.roundNumber)).toEqual(
        expectedLookup.dashboard.upcoming,
      );
      expect(dashboard.upcoming.data.total).toBe(12);
      expect(dashboard.upcoming.data.remainingCount).toBe(7);
      expect(dashboard.upcoming.data.fullViewPath).toBe(`/seasons/${SEASON_ID}/schedule`);
      expect(dashboard.upcoming.meta).toEqual(metaMatches);
    }

    expect(dashboard.postponed.state).toBe('ready');
    if (dashboard.postponed.state === 'ready') {
      expect(dashboard.postponed.data.items.map((m) => m.roundNumber)).toEqual([7]);
      expect(dashboard.postponed.data.items[0].scheduledAt).toBeNull();
      expect(dashboard.postponed.data.items[0].stadium).toBeNull();
      expect(dashboard.postponed.data.total).toBe(1);
      expect(dashboard.postponed.data.remainingCount).toBe(0);
      expect(dashboard.postponed.data.fullViewPath).toBe(`/seasons/${SEASON_ID}/schedule`);
      expect(dashboard.postponed.meta).toEqual(metaMatches);
    }

    expect(dashboard.recentResults.state).toBe('ready');
    if (dashboard.recentResults.state === 'ready') {
      expect(dashboard.recentResults.data.items.map((m) => m.roundNumber)).toEqual(
        expectedLookup.dashboard.recent,
      );
      expect(dashboard.recentResults.data.total).toBe(6);
      expect(dashboard.recentResults.data.remainingCount).toBe(1);
      expect(dashboard.recentResults.data.fullViewPath).toBe(`/seasons/${SEASON_ID}/matches`);
      expect(dashboard.recentResults.meta).toEqual(metaMatches);
    }

    expect(dashboard.standings.state).toBe('ready');
    if (dashboard.standings.state === 'ready') {
      expect(dashboard.standings.data.items).toHaveLength(5);
      expect(dashboard.standings.data.items.map((r) => r.rank)).toEqual([1, 1, 3, 3, 3]);
      expect(dashboard.standings.data.total).toBe(8);
      expect(dashboard.standings.data.remainingCount).toBe(3);
      expect(dashboard.standings.data.fullViewPath).toBe(`/seasons/${SEASON_ID}/standings`);
      expect(dashboard.standings.meta).toEqual(metaStats);
    }

    expect(dashboard.scoringLeaders.state).toBe('ready');
    if (dashboard.scoringLeaders.state === 'ready') {
      expect(dashboard.scoringLeaders.data.items).toHaveLength(1);
      expect(dashboard.scoringLeaders.data.total).toBe(1);
      expect(dashboard.scoringLeaders.data.remainingCount).toBe(0);
      expect(dashboard.scoringLeaders.data.tiedLeaderCount).toBe(1);
      expect(dashboard.scoringLeaders.data.omittedLeaderCount).toBe(0);
      expect(dashboard.scoringLeaders.data.leadingTotal).toBe(2);
      expect(dashboard.scoringLeaders.data.fullViewPath).toBe(
        `/seasons/${SEASON_ID}/statistics?kind=scorers`,
      );
      expect(dashboard.scoringLeaders.meta).toEqual(metaStats);
    }

    expect(dashboard.cleanSheetLeaders.state).toBe('ready');
    if (dashboard.cleanSheetLeaders.state === 'ready') {
      expect(dashboard.cleanSheetLeaders.data.items).toHaveLength(5);
      expect(dashboard.cleanSheetLeaders.data.total).toBe(6);
      expect(dashboard.cleanSheetLeaders.data.remainingCount).toBe(expectedLookup.omittedKeepers);
      expect(dashboard.cleanSheetLeaders.data.tiedLeaderCount).toBe(6);
      expect(dashboard.cleanSheetLeaders.data.omittedLeaderCount).toBe(
        expectedLookup.omittedKeepers,
      );
      expect(dashboard.cleanSheetLeaders.data.leadingTotal).toBe(1);
      expect(dashboard.cleanSheetLeaders.data.fullViewPath).toBe(
        `/seasons/${SEASON_ID}/statistics?kind=cleanSheets`,
      );
      expect(dashboard.cleanSheetLeaders.meta).toEqual(metaStats);
    }

    expect(dashboard.profileNavigation).toEqual({
      state: 'ready',
      data: {
        clubsPath: `/seasons/${SEASON_ID}/clubs`,
        playersPath: `/seasons/${SEASON_ID}/players`,
      },
      meta: metaSeason,
    });

    expect(dashboard.news).toEqual({
      state: 'unavailable',
      reason: 'CAPABILITY_NOT_IMPLEMENTED',
    });

    // Exactly one statistical snapshot read per dashboard request.
    expect(statistics.readSeason).toHaveBeenCalledTimes(1);
  });

  it('breaks equal upcoming/recent timestamps deterministically and excludes null-slot NOT_STARTED from upcoming preview', async () => {
    const sharedSlot = '2027-02-01T12:00:00.000Z';
    const sharedEnd = '2027-01-10T14:00:00.000Z';
    const { service } = createHarness({
      matchesFixtures: () => ({
        fixtures: [
          {
            pointer: id(450),
            id: id(403),
            roundNumber: 2,
            state: 'NOT_STARTED',
            homeClub: CLUB_LABELS.get('A')!,
            awayClub: CLUB_LABELS.get('B')!,
            scheduledAt: sharedSlot,
            stadium: { id: id(180), name: 'Sân A' },
          },
          {
            pointer: id(451),
            id: id(401),
            roundNumber: 2,
            state: 'NOT_STARTED',
            homeClub: CLUB_LABELS.get('A')!,
            awayClub: CLUB_LABELS.get('C')!,
            scheduledAt: sharedSlot,
            stadium: { id: id(180), name: 'Sân A' },
          },
          {
            pointer: id(452),
            id: id(402),
            roundNumber: 1,
            state: 'NOT_STARTED',
            homeClub: CLUB_LABELS.get('B')!,
            awayClub: CLUB_LABELS.get('C')!,
            scheduledAt: sharedSlot,
            stadium: { id: id(181), name: 'Sân B' },
          },
          {
            pointer: id(453),
            id: id(404),
            roundNumber: 3,
            state: 'NOT_STARTED',
            homeClub: CLUB_LABELS.get('C')!,
            awayClub: CLUB_LABELS.get('D')!,
            scheduledAt: null,
            stadium: null,
          },
          {
            pointer: id(454),
            id: id(405),
            roundNumber: 1,
            state: 'ENDED',
            homeClub: CLUB_LABELS.get('D')!,
            awayClub: CLUB_LABELS.get('E')!,
            scheduledAt: '2027-01-10T12:00:00.000Z',
            stadium: { id: id(183), name: 'Sân D' },
          },
          {
            pointer: id(455),
            id: id(406),
            roundNumber: 2,
            state: 'ENDED',
            homeClub: CLUB_LABELS.get('E')!,
            awayClub: CLUB_LABELS.get('F')!,
            scheduledAt: '2027-01-10T12:10:00.000Z',
            stadium: { id: id(184), name: 'Sân E' },
          },
        ],
        officialMap: new Map([
          [
            id(405),
            {
              pointer: id(505),
              result: {
                homeScore: 1,
                awayScore: 0,
                actualKickoff: '2027-01-10T12:00:00.000Z',
                actualEnd: sharedEnd,
              },
            },
          ],
          [
            id(406),
            {
              pointer: id(506),
              result: {
                homeScore: 2,
                awayScore: 1,
                actualKickoff: '2027-01-10T12:10:00.000Z',
                actualEnd: sharedEnd,
              },
            },
          ],
        ]),
      }),
    });

    const dashboard = await service.read({ method: 'GET' }, SEASON_ID, {});
    expect(dashboard.counters).toMatchObject({
      state: 'ready',
      data: { published: 6, official: 2, notStarted: 4, postponed: 0, unplayed: 4 },
    });
    expect(dashboard.upcoming.state).toBe('ready');
    if (dashboard.upcoming.state === 'ready') {
      // Round 1 (402) precedes Round 2; within Round 2, A vs B (403) precedes A vs C (401) by awayClub.id.
      expect(dashboard.upcoming.data.items.map((m) => m.id)).toEqual([id(402), id(403), id(401)]);
      expect(dashboard.upcoming.data.total).toBe(3);
    }
    expect(dashboard.recentResults.state).toBe('ready');
    if (dashboard.recentResults.state === 'ready') {
      // Ordered by actualKickoff descending so displayed timestamps are monotonic even if durations differ.
      expect(dashboard.recentResults.data.items.map((m) => m.id)).toEqual([id(406), id(405)]);
    }
  });

  it('orders recent results by actualKickoff desc ahead of actualEnd and keeps only undetermined postponed fixtures in preview', async () => {
    const { service } = createHarness({
      matchesFixtures: () => ({
        fixtures: [
          {
            pointer: id(460),
            id: id(410),
            roundNumber: 1,
            state: 'POSTPONED',
            homeClub: CLUB_LABELS.get('A')!,
            awayClub: CLUB_LABELS.get('B')!,
            scheduledAt: null,
            stadium: null,
          },
          {
            pointer: id(461),
            id: id(411),
            roundNumber: 2,
            state: 'POSTPONED',
            homeClub: CLUB_LABELS.get('C')!,
            awayClub: CLUB_LABELS.get('D')!,
            scheduledAt: '2027-02-05T12:00:00.000Z',
            stadium: { id: id(182), name: 'Sân C' },
          },
          {
            pointer: id(462),
            id: id(412),
            roundNumber: 1,
            state: 'ENDED',
            homeClub: CLUB_LABELS.get('A')!,
            awayClub: CLUB_LABELS.get('C')!,
            scheduledAt: '2027-01-10T10:00:00.000Z',
            stadium: { id: id(180), name: 'Sân A' },
          },
          {
            pointer: id(463),
            id: id(413),
            roundNumber: 2,
            state: 'ENDED',
            homeClub: CLUB_LABELS.get('B')!,
            awayClub: CLUB_LABELS.get('D')!,
            scheduledAt: '2027-01-10T11:00:00.000Z',
            stadium: { id: id(181), name: 'Sân B' },
          },
        ],
        officialMap: new Map([
          [
            id(412),
            {
              pointer: id(512),
              result: {
                homeScore: 1,
                awayScore: 0,
                actualKickoff: '2027-01-10T10:00:00.000Z',
                actualEnd: '2027-01-10T13:30:00.000Z',
              },
            },
          ],
          [
            id(413),
            {
              pointer: id(513),
              result: {
                homeScore: 2,
                awayScore: 0,
                actualKickoff: '2027-01-10T11:00:00.000Z',
                actualEnd: '2027-01-10T12:50:00.000Z',
              },
            },
          ],
        ]),
      }),
    });

    const dashboard = await service.read({ method: 'GET' }, SEASON_ID, {});
    expect(dashboard.counters).toMatchObject({
      state: 'ready',
      data: { published: 4, official: 2, postponed: 2, unplayed: 2 },
    });
    expect(dashboard.postponed.state).toBe('ready');
    if (dashboard.postponed.state === 'ready') {
      expect(dashboard.postponed.data.items.map((m) => m.id)).toEqual([id(410)]);
    }
    expect(dashboard.recentResults.state).toBe('ready');
    if (dashboard.recentResults.state === 'ready') {
      expect(dashboard.recentResults.data.items.map((m) => m.id)).toEqual([id(413), id(412)]);
    }
  });

  it('returns typed empty states when season has no matches, clubs or positive leaders', async () => {
    const { service } = createHarness({
      seasonDetail: async () => ({
        data: buildSeasonOverview({
          approvedClubCount: 0,
          publishedRoundCount: 0,
          publishedFixtureCount: 0,
        }),
        meta: metaSeason,
      }),
      matchesFixtures: () => ({ fixtures: [], officialMap: new Map() }),
      statsRead: async () => ({
        seasonId: SEASON_ID,
        standings: [],
        playerStatistics: [],
        playerStatsById: new Map(),
        scorers: [],
        cleanSheets: [],
        scoringLeaders: [],
        cleanSheetLeaders: [],
        standingsSources: [],
        playerStatisticsSources: [],
      }),
    });

    const dashboard = await service.read({ method: 'GET' }, SEASON_ID, {});
    expect(dashboard.season.state).toBe('ready');
    expect(dashboard.counters).toMatchObject({
      state: 'empty',
      data: {
        published: 0,
        official: 0,
        unplayed: 0,
        notStarted: 0,
        postponed: 0,
        inProgress: 0,
        endedUnofficial: 0,
      },
      meta: metaMatches,
    });
    expect(dashboard.upcoming).toMatchObject({ state: 'empty', data: { items: [], total: 0 } });
    expect(dashboard.postponed).toMatchObject({ state: 'empty', data: { items: [], total: 0 } });
    expect(dashboard.recentResults).toMatchObject({
      state: 'empty',
      data: { items: [], total: 0 },
    });
    expect(dashboard.standings).toMatchObject({ state: 'empty', data: { items: [], total: 0 } });
    expect(dashboard.scoringLeaders).toMatchObject({
      state: 'empty',
      data: { items: [], total: 0, leadingTotal: null },
    });
    expect(dashboard.cleanSheetLeaders).toMatchObject({
      state: 'empty',
      data: { items: [], total: 0, leadingTotal: null },
    });
    expect(dashboard.news).toEqual({
      state: 'unavailable',
      reason: 'CAPABILITY_NOT_IMPLEMENTED',
    });
  });

  it('isolates season metadata failure while match and statistics blocks survive', async () => {
    const { service } = createHarness({
      seasonDetail: async () => {
        throw new ApplicationError(503, 'DEPENDENCY_UNAVAILABLE', 'Không thể tải mùa giải.');
      },
    });

    const dashboard = await service.read({ method: 'GET' }, SEASON_ID, {}, REQUEST_ID);
    expect(dashboard.season).toEqual({
      state: 'error',
      error: { code: 'DEPENDENCY_UNAVAILABLE', message: 'Không thể tải mùa giải.' },
      requestId: REQUEST_ID,
    });
    expect(dashboard.counters.state).toBe('ready');
    expect(dashboard.standings.state).toBe('ready');
    expect(dashboard.profileNavigation).toMatchObject({
      state: 'ready',
      data: {
        clubsPath: `/seasons/${SEASON_ID}/clubs`,
        playersPath: `/seasons/${SEASON_ID}/players`,
      },
    });
  });

  it('isolates match bundle failure while season and statistics blocks survive', async () => {
    const { service } = createHarness({
      matchBundleError: new ApplicationError(503, 'DEPENDENCY_UNAVAILABLE', 'Không thể tải trận.'),
    });

    const dashboard = await service.read({ method: 'GET' }, SEASON_ID, {}, REQUEST_ID);
    expect(dashboard.season.state).toBe('ready');
    expect(dashboard.standings.state).toBe('ready');
    for (const key of ['counters', 'upcoming', 'postponed', 'recentResults'] as const) {
      expect(dashboard[key]).toEqual({
        state: 'error',
        error: { code: 'DEPENDENCY_UNAVAILABLE', message: 'Không thể tải trận.' },
        requestId: REQUEST_ID,
      });
    }
  });

  it('maps STATISTICS_NOT_READY to unavailable while keeping season and match blocks ready', async () => {
    const { service } = createHarness({
      statsRead: async () => {
        throw new ApplicationError(
          503,
          'STATISTICS_NOT_READY',
          'Chưa đủ dữ liệu quy định đã phê duyệt.',
        );
      },
    });

    const dashboard = await service.read({ method: 'GET' }, SEASON_ID, {}, REQUEST_ID);
    expect(dashboard.season.state).toBe('ready');
    expect(dashboard.counters.state).toBe('ready');
    for (const key of ['standings', 'scoringLeaders', 'cleanSheetLeaders'] as const) {
      expect(dashboard[key]).toEqual({
        state: 'unavailable',
        reason: 'STATISTICS_NOT_READY',
        requestId: REQUEST_ID,
      });
    }
    expect(dashboard.news).toEqual({
      state: 'unavailable',
      reason: 'CAPABILITY_NOT_IMPLEMENTED',
    });
  });

  it('redacts raw non-application errors into safe DEPENDENCY_UNAVAILABLE blocks', async () => {
    const { service } = createHarness({
      statsRead: async () => {
        throw new Error('secret postgres url postgres://admin:pw@db:5432/prod');
      },
    });

    const dashboard = await service.read({ method: 'GET' }, SEASON_ID, {}, REQUEST_ID);
    const serialized = JSON.stringify(dashboard);
    expect(serialized).not.toMatch(/secret|postgres|pw@db/i);
    for (const key of ['standings', 'scoringLeaders', 'cleanSheetLeaders'] as const) {
      expect(dashboard[key]).toEqual({
        state: 'error',
        error: {
          code: 'DEPENDENCY_UNAVAILABLE',
          message: 'Không thể tải dữ liệu. Vui lòng thử lại sau.',
        },
        requestId: REQUEST_ID,
      });
    }
  });

  it('runs the three source bundles with maximum two concurrent admissions and settles all even when the first rejects', async () => {
    const gate1 = deferred();
    const gate2 = deferred();
    const gate3 = deferred();
    let active = 0;
    let maxActive = 0;
    const started: string[] = [];

    const { service } = createHarness({
      seasonDetail: async () => {
        throw new Error('boom');
      },
      onBundle: async (name) => {
        if (name === 'precheck') return;
        started.push(name);
        active++;
        maxActive = Math.max(maxActive, active);
        try {
          if (name === 'season') await gate1.promise;
          if (name === 'matches') await gate2.promise;
          if (name === 'statistics') await gate3.promise;
        } finally {
          active--;
        }
      },
    });

    const run = service.read({ method: 'GET' }, SEASON_ID, {}, REQUEST_ID);
    await new Promise((r) => setImmediate(r));
    expect(maxActive).toBe(2);
    expect(started).toEqual(['season', 'matches']);

    gate1.resolve();
    await new Promise((r) => setImmediate(r));
    expect(maxActive).toBe(2);
    expect(started).toEqual(['season', 'matches', 'statistics']);

    gate2.resolve();
    gate3.resolve();

    const dashboard = await run;
    expect(maxActive).toBe(2);
    expect(dashboard.season.state).toBe('error');
    expect(dashboard.counters.state).toBe('ready');
    expect(dashboard.standings.state).toBe('ready');
  });
});
