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
export async function readDetail<K extends keyof Details>(
  client: HttpClient,
  kind: K,
  seasonId: string,
  signal: AbortSignal,
  resourceId?: string,
) {
  const base = '/public/seasons/' + id(seasonId);
  const path =
    kind === 'season'
      ? base
      : kind === 'dashboard'
        ? base + '/dashboard'
        : kind === 'matches'
          ? '/public/matches/' + id(resourceId) + '?seasonId=' + id(seasonId)
          : base + '/' + kind + '/' + id(resourceId);
  return (await client.request<Details[K]>(path, { signal })) as PublicResponse<Details[K]>;
}
