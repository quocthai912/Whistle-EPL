import { HttpFailure, type HttpClient } from '../../shared/http/client';
import type {
  PublicListQuery,
  PublicListMeta,
  PublicResponse,
  PublicClub,
  SeasonSummary,
  PublicMatch,
  PlayerSeasonEntry,
  PublicStanding,
  PublicPlayerStatistics,
  PublicDashboard,
  SeasonOverview,
} from './public-model';
type Lists = {
  seasons: SeasonSummary;
  clubs: PublicClub;
  players: PlayerSeasonEntry;
  schedule: PublicMatch;
  matches: PublicMatch;
  standings: PublicStanding;
  'player-statistics': PublicPlayerStatistics;
};
export type Details = {
  season: SeasonOverview;
  dashboard: PublicDashboard;
  clubs: PublicClub;
  players: PlayerSeasonEntry;
  matches: PublicMatch;
};
export type ListIntent<K extends keyof Lists> = {
  collection: K;
  seasonId?: string;
  query: Omit<PublicListQuery, 'readBasis'>;
};
export type ListResult<K extends keyof Lists> = PublicResponse<Lists[K][], PublicListMeta>;
function id(value?: string) {
  if (!value || !/^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(value))
    throw new HttpFailure(400, 'INVALID_INPUT');
  return value.toLowerCase();
}
function listScope<K extends keyof Lists>({ collection, seasonId, query }: ListIntent<K>) {
  const path =
    collection === 'seasons'
      ? '/public/seasons'
      : '/public/seasons/' + id(seasonId) + '/' + collection;
  const params = new URLSearchParams();
  for (const key of [
    'pageSize',
    'sort',
    'q',
    'clubId',
    'kind',
    'roundNumber',
    'scheduledFrom',
    'scheduledBefore',
  ] as const) {
    const value = query[key];
    if (value !== undefined) params.set(key, String(value));
  }
  return path + '?' + params;
}
export async function readPage<K extends keyof Lists>(
  client: HttpClient,
  intent: ListIntent<K>,
  page: number,
  signal: AbortSignal,
  basis?: string,
) {
  const url =
    listScope(intent) + '&page=' + page + (basis ? '&readBasis=' + encodeURIComponent(basis) : '');
  const response = await client.request<Lists[K][]>(url, { signal });
  const meta = response.meta as PublicListMeta | undefined;
  if (
    !Array.isArray(response.data) ||
    !meta ||
    meta.page !== page ||
    !/^v1\.[0-9a-f]{64}$/.test(meta.readBasis) ||
    (basis && basis !== meta.readBasis)
  )
    throw new HttpFailure(502, 'INVALID_RESPONSE');
  return { ...response, meta };
}
const DASHBOARD_STATS_KEYS = new Set(['standings', 'scoringLeaders', 'cleanSheetLeaders']);
const DASHBOARD_PREVIEW_KEYS = [
  'upcoming',
  'postponed',
  'recentResults',
  'standings',
  'scoringLeaders',
  'cleanSheetLeaders',
] as const;
const DASHBOARD_BLOCK_KEYS = [
  'season',
  'counters',
  ...DASHBOARD_PREVIEW_KEYS,
  'profileNavigation',
  'news',
] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function isNonNegativeInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function isMediaRefOrNull(value: unknown): boolean {
  if (value === null) return true;
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.seasonId === 'string' &&
    typeof value.url === 'string' &&
    typeof value.width === 'number' &&
    Number.isFinite(value.width) &&
    value.width > 0 &&
    typeof value.height === 'number' &&
    Number.isFinite(value.height) &&
    value.height > 0
  );
}

function isGround(value: unknown): boolean {
  return isRecord(value) && typeof value.id === 'string' && typeof value.name === 'string';
}

function isClubLabel(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    typeof value.abbreviation === 'string'
  );
}

function isClubRef(value: unknown): boolean {
  return isClubLabel(value) && isMediaRefOrNull((value as Record<string, unknown>).logo);
}

function isSeasonOverview(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.competitionName === 'string' &&
    typeof value.name === 'string' &&
    (value.state === 'OPEN' || value.state === 'CLOSED') &&
    typeof value.startDate === 'string' &&
    typeof value.endDate === 'string' &&
    isNonNegativeInt(value.approvedClubCount) &&
    isNonNegativeInt(value.publishedRoundCount) &&
    isNonNegativeInt(value.publishedFixtureCount) &&
    (value.configuredSize === undefined || isNonNegativeInt(value.configuredSize))
  );
}

function isDashboardCounters(value: unknown): boolean {
  return (
    isRecord(value) &&
    isNonNegativeInt(value.published) &&
    isNonNegativeInt(value.official) &&
    isNonNegativeInt(value.unplayed) &&
    isNonNegativeInt(value.notStarted) &&
    isNonNegativeInt(value.postponed) &&
    isNonNegativeInt(value.inProgress) &&
    isNonNegativeInt(value.endedUnofficial)
  );
}

const MATCH_STATES = new Set(['NOT_STARTED', 'POSTPONED', 'IN_PROGRESS', 'ENDED']);

function isPublicMatchItem(value: unknown): boolean {
  if (!isRecord(value)) return false;
  if (
    typeof value.id !== 'string' ||
    typeof value.roundNumber !== 'number' ||
    !Number.isSafeInteger(value.roundNumber) ||
    !isClubRef(value.homeClub) ||
    !isClubRef(value.awayClub) ||
    typeof value.state !== 'string' ||
    !MATCH_STATES.has(value.state) ||
    !(value.scheduledAt === null || typeof value.scheduledAt === 'string') ||
    !(value.stadium === null || isGround(value.stadium))
  ) {
    return false;
  }
  if (
    value.previousSchedule !== undefined &&
    value.previousSchedule !== null &&
    (!isRecord(value.previousSchedule) ||
      typeof value.previousSchedule.scheduledAt !== 'string' ||
      !isGround(value.previousSchedule.stadium))
  ) {
    return false;
  }
  if (
    value.officialResult !== null &&
    (!isRecord(value.officialResult) ||
      !isNonNegativeInt(value.officialResult.homeScore) ||
      !isNonNegativeInt(value.officialResult.awayScore) ||
      typeof value.officialResult.actualKickoff !== 'string' ||
      typeof value.officialResult.actualEnd !== 'string')
  ) {
    return false;
  }
  return true;
}

function isPublicStandingItem(value: unknown): boolean {
  return (
    isRecord(value) &&
    isClubLabel(value.club) &&
    isNonNegativeInt(value.rank) &&
    isNonNegativeInt(value.played) &&
    isNonNegativeInt(value.wins) &&
    isNonNegativeInt(value.draws) &&
    isNonNegativeInt(value.losses) &&
    isNonNegativeInt(value.goalsFor) &&
    isNonNegativeInt(value.goalsAgainst) &&
    typeof value.goalDifference === 'number' &&
    Number.isSafeInteger(value.goalDifference) &&
    typeof value.points === 'string' &&
    typeof value.sharedRank === 'boolean'
  );
}

function isLeaderItem(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    Array.isArray(value.officialDescriptionContexts) &&
    value.officialDescriptionContexts.every(
      (ctx) => isRecord(ctx) && typeof ctx.fullName === 'string' && isClubLabel(ctx.club),
    ) &&
    isNonNegativeInt(value.goals) &&
    isNonNegativeInt(value.cleanSheets) &&
    Array.isArray(value.clubContributions) &&
    value.clubContributions.every(
      (entry) =>
        isRecord(entry) &&
        isClubLabel(entry.club) &&
        isNonNegativeInt(entry.goals) &&
        isNonNegativeInt(entry.cleanSheets),
    ) &&
    typeof value.profileAvailable === 'boolean' &&
    isMediaRefOrNull(value.portrait)
  );
}

function isValidPreviewPath(key: string, path: unknown, seasonId: string): boolean {
  if (typeof path !== 'string') return false;
  const base = `/seasons/${seasonId}`;
  const allowed: Record<string, string[]> = {
    upcoming: [`${base}/schedule`],
    postponed: [`${base}/schedule`],
    recentResults: [`${base}/matches`],
    standings: [`${base}/standings`],
    scoringLeaders: [`${base}/statistics?kind=scorers`],
    cleanSheetLeaders: [`${base}/statistics?kind=cleanSheets`],
  };
  return allowed[key]?.includes(path) ?? false;
}

function isValidBlock(key: string, value: unknown, seasonId: string): boolean {
  if (!isRecord(value) || typeof value.state !== 'string') return false;
  if (value.state === 'loading') return false;
  if (value.state === 'ready' || value.state === 'empty') {
    if (
      !('data' in value) ||
      !isRecord(value.meta) ||
      typeof value.meta.asOf !== 'string' ||
      typeof value.meta.loadedAt !== 'string'
    ) {
      return false;
    }
    if (key === 'season') {
      return value.state === 'ready'
        ? isSeasonOverview(value.data)
        : value.data === null || isSeasonOverview(value.data);
    }
    if (key === 'counters') {
      return isDashboardCounters(value.data);
    }
    if ((DASHBOARD_PREVIEW_KEYS as readonly string[]).includes(key)) {
      if (
        !isRecord(value.data) ||
        !Array.isArray(value.data.items) ||
        !isNonNegativeInt(value.data.total) ||
        !isNonNegativeInt(value.data.remainingCount) ||
        !isValidPreviewPath(key, value.data.fullViewPath, seasonId)
      ) {
        return false;
      }
      if (key === 'upcoming' || key === 'postponed' || key === 'recentResults') {
        return value.data.items.every(isPublicMatchItem);
      }
      if (key === 'standings') {
        return value.data.items.every(isPublicStandingItem);
      }
      return (
        isNonNegativeInt(value.data.tiedLeaderCount) &&
        isNonNegativeInt(value.data.omittedLeaderCount) &&
        (value.data.leadingTotal === null || isNonNegativeInt(value.data.leadingTotal)) &&
        value.data.items.every(isLeaderItem)
      );
    }
    if (key === 'profileNavigation') {
      if (
        !isRecord(value.data) ||
        value.data.clubsPath !== `/seasons/${seasonId}/clubs` ||
        value.data.playersPath !== `/seasons/${seasonId}/players`
      ) {
        return false;
      }
    }
    return true;
  }
  if (value.state === 'error') {
    return (
      isRecord(value.error) &&
      typeof value.error.code === 'string' &&
      typeof value.error.message === 'string' &&
      typeof value.requestId === 'string'
    );
  }
  if (value.state === 'unavailable') {
    if (key === 'news') return value.reason === 'CAPABILITY_NOT_IMPLEMENTED';
    return (
      DASHBOARD_STATS_KEYS.has(key) &&
      value.reason === 'STATISTICS_NOT_READY' &&
      typeof value.requestId === 'string'
    );
  }
  return false;
}

export function isPublicDashboard(value: unknown, seasonId: string): value is PublicDashboard {
  if (!isRecord(value)) return false;
  for (const key of DASHBOARD_BLOCK_KEYS) {
    if (!isValidBlock(key, value[key], seasonId)) return false;
  }
  const news = value.news as Record<string, unknown>;
  return news.state === 'unavailable' && news.reason === 'CAPABILITY_NOT_IMPLEMENTED';
}

export async function readDetail<K extends keyof Details>(
  client: HttpClient,
  kind: K,
  seasonId: string,
  signal: AbortSignal,
  resourceId?: string,
) {
  const normalizedSeasonId = id(seasonId);
  const base = '/public/seasons/' + normalizedSeasonId;
  const path =
    kind === 'season'
      ? base
      : kind === 'dashboard'
        ? base + '/dashboard'
        : kind === 'matches'
          ? '/public/matches/' + id(resourceId) + '?seasonId=' + normalizedSeasonId
          : base + '/' + kind + '/' + id(resourceId);
  const response = (await client.request<Details[K]>(path, { signal })) as PublicResponse<
    Details[K]
  >;
  if (kind === 'dashboard' && !isPublicDashboard(response.data, normalizedSeasonId)) {
    throw new HttpFailure(502, 'INVALID_RESPONSE', response.requestId);
  }
  return response;
}
