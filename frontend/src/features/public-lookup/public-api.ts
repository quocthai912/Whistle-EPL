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
