import { Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { ApplicationError } from '../platform/application-error';
import { PublicReadExecutionService } from '../platform/public-read-execution';
import { ResultsPublicReadService } from '../match-results/results-public-read.service';
import { RegistryPublicReadService } from '../registry-registration/registry-public-read.service';
import { SchedulePublicReadService } from '../scheduling/schedule-public-read.service';
import { SeasonsPublicReadService } from '../season-regulations/seasons-public-read.service';
import {
  type PublicSeasonStatistics,
  StatisticsPublicReadService,
} from '../statistics-reporting/statistics-public-read.service';
import { loadSeasonPublicMatches } from './public-match-projection';
import {
  parsePublicDetail,
  publicId,
  type PublicBlock,
  type PublicDashboard,
  type PublicDashboardCounters,
  type PublicDashboardPreview,
  type PublicLeaderPreview,
  type PublicMatch,
  type PublicReadMeta,
  type PublicStanding,
  type SeasonOverview,
} from './public-query.dto';

const PREVIEW_LIMIT = 5;
const SAFE_REQUEST_ID = /^[A-Za-z0-9-]{1,80}$/;
const ALLOWED_BLOCK_ERROR_CODES = new Set([
  'DEPENDENCY_UNAVAILABLE',
  'MAINTENANCE',
  'TRANSACTION_UNAVAILABLE',
  'NOT_FOUND',
]);
const SAFE_UNAVAILABLE_MESSAGE = 'Không thể tải dữ liệu. Vui lòng thử lại sau.';

function safeBlockError(error: unknown, requestId: string) {
  if (error instanceof ApplicationError && ALLOWED_BLOCK_ERROR_CODES.has(error.code)) {
    return {
      state: 'error' as const,
      error: { code: error.code, message: error.message },
      requestId,
    };
  }
  return {
    state: 'error' as const,
    error: { code: 'DEPENDENCY_UNAVAILABLE', message: SAFE_UNAVAILABLE_MESSAGE },
    requestId,
  };
}

function safeStatisticsFailure<T>(error: unknown, requestId: string): PublicBlock<T> {
  if (error instanceof ApplicationError && error.code === 'STATISTICS_NOT_READY') {
    return { state: 'unavailable', reason: 'STATISTICS_NOT_READY', requestId };
  }
  return safeBlockError(error, requestId);
}

async function runAllSettledWithConcurrency<T extends readonly (() => Promise<unknown>)[]>(
  tasks: T,
  limit: number,
): Promise<{ [K in keyof T]: PromiseSettledResult<Awaited<ReturnType<T[K]>>> }> {
  const results = new Array<PromiseSettledResult<unknown>>(tasks.length);
  let nextIndex = 0;

  async function worker() {
    while (nextIndex < tasks.length) {
      const index = nextIndex++;
      try {
        const value = await tasks[index]();
        results[index] = { status: 'fulfilled', value };
      } catch (reason) {
        results[index] = { status: 'rejected', reason };
      }
    }
  }

  const workerCount = Math.max(1, Math.min(limit, tasks.length));
  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  return results as { [K in keyof T]: PromiseSettledResult<Awaited<ReturnType<T[K]>>> };
}

function compareText(a: string, b: string) {
  return a < b ? -1 : a > b ? 1 : 0;
}

function buildPreview<T>(
  all: readonly T[],
  fullViewPath: string,
  meta: PublicReadMeta,
): PublicBlock<PublicDashboardPreview<T>> {
  const items = all.slice(0, PREVIEW_LIMIT);
  const total = all.length;
  return {
    state: total > 0 ? 'ready' : 'empty',
    data: {
      items,
      total,
      remainingCount: total - items.length,
      fullViewPath,
    },
    meta,
  };
}

function buildMatchDashboardBlocks(
  matches: readonly PublicMatch[],
  seasonId: string,
  meta: PublicReadMeta,
): Pick<PublicDashboard, 'counters' | 'upcoming' | 'postponed' | 'recentResults'> {
  let official = 0;
  let notStarted = 0;
  let postponed = 0;
  let inProgress = 0;
  let endedUnofficial = 0;

  const upcomingRows: PublicMatch[] = [];
  const postponedRows: PublicMatch[] = [];
  const recentRows: PublicMatch[] = [];

  for (const match of matches) {
    if (match.officialResult !== null) {
      official++;
      recentRows.push(match);
    } else if (match.state === 'NOT_STARTED') {
      notStarted++;
      if (match.scheduledAt !== null) upcomingRows.push(match);
    } else if (match.state === 'POSTPONED') {
      postponed++;
      if (match.scheduledAt === null) postponedRows.push(match);
    } else if (match.state === 'IN_PROGRESS') {
      inProgress++;
    } else {
      endedUnofficial++;
    }
  }

  upcomingRows.sort(
    (a, b) =>
      compareText(a.scheduledAt!, b.scheduledAt!) ||
      a.roundNumber - b.roundNumber ||
      compareText(a.homeClub.id, b.homeClub.id) ||
      compareText(a.awayClub.id, b.awayClub.id) ||
      compareText(a.id, b.id),
  );

  postponedRows.sort(
    (a, b) =>
      a.roundNumber - b.roundNumber ||
      compareText(a.homeClub.id, b.homeClub.id) ||
      compareText(a.awayClub.id, b.awayClub.id) ||
      compareText(a.id, b.id),
  );

  recentRows.sort(
    (a, b) =>
      compareText(b.officialResult!.actualKickoff, a.officialResult!.actualKickoff) ||
      compareText(b.officialResult!.actualEnd, a.officialResult!.actualEnd) ||
      b.roundNumber - a.roundNumber ||
      compareText(a.id, b.id),
  );

  const counterData: PublicDashboardCounters = {
    published: matches.length,
    official,
    unplayed: notStarted + postponed,
    notStarted,
    postponed,
    inProgress,
    endedUnofficial,
  };

  return {
    counters: {
      state: matches.length > 0 ? 'ready' : 'empty',
      data: counterData,
      meta,
    },
    upcoming: buildPreview(upcomingRows, `/seasons/${seasonId}/schedule`, meta),
    postponed: buildPreview(postponedRows, `/seasons/${seasonId}/schedule`, meta),
    recentResults: buildPreview(recentRows, `/seasons/${seasonId}/matches`, meta),
  };
}

function buildLeaderPreview(
  leaders: PublicSeasonStatistics['scoringLeaders'],
  metric: 'goals' | 'cleanSheets',
  fullViewPath: string,
  meta: PublicReadMeta,
): PublicBlock<PublicLeaderPreview> {
  const items = leaders.slice(0, PREVIEW_LIMIT);
  const total = leaders.length;
  const remainingCount = total - items.length;
  return {
    state: total > 0 ? 'ready' : 'empty',
    data: {
      items,
      total,
      remainingCount,
      tiedLeaderCount: total,
      omittedLeaderCount: remainingCount,
      leadingTotal: total > 0 ? leaders[0][metric] : null,
      fullViewPath,
    },
    meta,
  };
}

function buildStatisticsDashboardBlocks(
  stats: PublicSeasonStatistics,
  seasonId: string,
  meta: PublicReadMeta,
): Pick<PublicDashboard, 'standings' | 'scoringLeaders' | 'cleanSheetLeaders'> {
  return {
    standings: buildPreview<PublicStanding>(
      stats.standings,
      `/seasons/${seasonId}/standings`,
      meta,
    ),
    scoringLeaders: buildLeaderPreview(
      stats.scoringLeaders,
      'goals',
      `/seasons/${seasonId}/statistics?kind=scorers`,
      meta,
    ),
    cleanSheetLeaders: buildLeaderPreview(
      stats.cleanSheetLeaders,
      'cleanSheets',
      `/seasons/${seasonId}/statistics?kind=cleanSheets`,
      meta,
    ),
  };
}

@Injectable()
export class DashboardQueryService {
  constructor(
    @Inject(PublicReadExecutionService) private readonly execution: PublicReadExecutionService,
    @Inject(SeasonsPublicReadService) private readonly seasons: SeasonsPublicReadService,
    @Inject(SchedulePublicReadService) private readonly schedule: SchedulePublicReadService,
    @Inject(ResultsPublicReadService) private readonly results: ResultsPublicReadService,
    @Inject(RegistryPublicReadService) private readonly registry: RegistryPublicReadService,
    @Inject(StatisticsPublicReadService) private readonly statistics: StatisticsPublicReadService,
  ) {}

  async read(
    request: { method: string },
    rawSeasonId: string,
    query: unknown,
    requestId?: string,
  ): Promise<PublicDashboard> {
    const seasonId = publicId(rawSeasonId);
    parsePublicDetail('dashboard', query);
    const safeRequestId = requestId && SAFE_REQUEST_ID.test(requestId) ? requestId : randomUUID();

    // Establish selected-season existence before starting independent source bundles.
    const precheck = await this.execution.read(
      request,
      { requested: [{ kind: 'season', key: seasonId }] },
      async (context) => {
        if (!(await this.seasons.exists(context, seasonId)))
          throw new ApplicationError(404, 'NOT_FOUND', 'Không tìm thấy mùa giải.');
        return true;
      },
    );

    const [seasonResult, matchesResult, statisticsResult] = await runAllSettledWithConcurrency(
      [
        () => this.seasons.detail(request, seasonId),
        () =>
          this.execution.read(
            request,
            {
              requested: [{ kind: 'season', key: seasonId }],
              discover: (db) => this.schedule.dependencies(db, seasonId),
            },
            async (context) =>
              (await loadSeasonPublicMatches(context, this.schedule, this.results, seasonId)).rows,
          ),
        () =>
          this.execution.read(
            request,
            {
              requested: [{ kind: 'season', key: seasonId }],
              discover: (db) => this.registry.playerDependencies(db, seasonId),
            },
            (context) => this.statistics.readSeason(context, seasonId),
          ),
      ] as const,
      2,
    );

    return this.assembleDashboard(
      seasonId,
      safeRequestId,
      precheck.meta,
      seasonResult,
      matchesResult,
      statisticsResult,
    );
  }

  assembleDashboard(
    seasonId: string,
    safeRequestId: string,
    precheckMeta: PublicReadMeta,
    seasonResult: PromiseSettledResult<{ data: SeasonOverview; meta: PublicReadMeta }>,
    matchesResult: PromiseSettledResult<{ data: readonly PublicMatch[]; meta: PublicReadMeta }>,
    statisticsResult: PromiseSettledResult<{ data: PublicSeasonStatistics; meta: PublicReadMeta }>,
  ): PublicDashboard {
    const seasonBlock: PublicDashboard['season'] =
      seasonResult.status === 'fulfilled'
        ? { state: 'ready', data: seasonResult.value.data, meta: seasonResult.value.meta }
        : safeBlockError(seasonResult.reason, safeRequestId);

    const matchBlocks =
      matchesResult.status === 'fulfilled'
        ? buildMatchDashboardBlocks(matchesResult.value.data, seasonId, matchesResult.value.meta)
        : {
            counters: safeBlockError(matchesResult.reason, safeRequestId),
            upcoming: safeBlockError(matchesResult.reason, safeRequestId),
            postponed: safeBlockError(matchesResult.reason, safeRequestId),
            recentResults: safeBlockError(matchesResult.reason, safeRequestId),
          };

    const statisticsBlocks =
      statisticsResult.status === 'fulfilled'
        ? buildStatisticsDashboardBlocks(
            statisticsResult.value.data,
            seasonId,
            statisticsResult.value.meta,
          )
        : {
            standings: safeStatisticsFailure<PublicDashboardPreview<PublicStanding>>(
              statisticsResult.reason,
              safeRequestId,
            ),
            scoringLeaders: safeStatisticsFailure<PublicLeaderPreview>(
              statisticsResult.reason,
              safeRequestId,
            ),
            cleanSheetLeaders: safeStatisticsFailure<PublicLeaderPreview>(
              statisticsResult.reason,
              safeRequestId,
            ),
          };

    const navMeta = seasonResult.status === 'fulfilled' ? seasonResult.value.meta : precheckMeta;

    return {
      season: seasonBlock,
      ...matchBlocks,
      ...statisticsBlocks,
      profileNavigation: {
        state: 'ready',
        data: {
          clubsPath: `/seasons/${seasonId}/clubs`,
          playersPath: `/seasons/${seasonId}/players`,
        },
        meta: navMeta,
      },
      news: { state: 'unavailable', reason: 'CAPABILITY_NOT_IMPLEMENTED' },
    };
  }
}
