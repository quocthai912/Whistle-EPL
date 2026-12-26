import { ApplicationError } from '../platform/application-error';
import { parseUtcInstant } from '../platform/utc-instant';
import { isISO8601 } from 'class-validator';
export type PublicCollection =
  'seasons' | 'matches' | 'schedule' | 'clubs' | 'players' | 'standings' | 'player-statistics';
export type PublicListQuery = {
  page: number;
  pageSize: number;
  readBasis?: string;
  sort:
    | 'startDateAsc'
    | 'startDateDesc'
    | 'roundAsc'
    | 'scheduledAsc'
    | 'scheduledDesc'
    | 'nameAsc'
    | 'nameDesc'
    | 'rankAsc'
    | 'totalDesc';
  q?: string;
  clubId?: string;
  roundNumber?: number;
  scheduledFrom?: string;
  scheduledBefore?: string;
  kind?: 'scorers' | 'cleanSheets';
};
export type PublicReadMeta = { asOf: string; loadedAt: string; nextChangeAt?: string };
export type PublicListMeta = PublicReadMeta & {
  page: number;
  pageSize: number;
  total: number;
  readBasis: string;
  defaultSeasonId?: string | null;
};
export type PublicResponse<T, M extends PublicReadMeta = PublicReadMeta> = {
  data: T;
  meta: M;
  requestId: string;
};
export type SeasonSummary = {
  id: string;
  competitionName: string;
  name: string;
  state: 'OPEN' | 'CLOSED';
  startDate: string;
  endDate: string;
};
export type SeasonOverview = SeasonSummary & {
  approvedClubCount: number;
  publishedRoundCount: number;
  publishedFixtureCount: number;
  configuredSize?: number;
};
export type PublicMediaReference = {
  id: string;
  seasonId: string;
  url: string;
  width: number;
  height: number;
};
type Ground = { id: string; name: string };
type ClubLabel = { id: string; name: string; abbreviation: string };
type ClubReference = ClubLabel & { logo: PublicMediaReference | null };
export type PublicClub = ClubReference & {
  coach: string;
  homeGround: Ground;
  seasonalRegisteredPlayerCount: number;
};
type PlayerDescriptor = {
  fullName: string;
  birthDate: string;
  nationality: { code: string; label: string };
  position: {
    code:
      'GK' | 'LB' | 'CB' | 'RB' | 'CDM' | 'CM' | 'CAM' | 'LW' | 'LM' | 'RW' | 'RM' | 'ST' | 'CF';
    label: string;
  };
};
type OfficialContext = { club: ClubLabel; fullName: string };
type NameContext = OfficialContext & { playingStart: string; playingEnd: string | null };
export type IncludedMembership = NameContext &
  PlayerDescriptor & {
    status: 'upcoming' | 'active' | 'ended';
    shirtNumber: number;
    registrationCategory: { u21: boolean };
  };
type Contribution = { club: ClubLabel; goals: number };
export type PlayerSeasonEntry = {
  id: string;
  representative: PlayerDescriptor;
  memberships: IncludedMembership[];
  matchedNameContexts: NameContext[];
  seasonGoals: number;
  clubContributions: Contribution[];
  portrait: PublicMediaReference | null;
};
export type PublicMatch = {
  id: string;
  roundNumber: number;
  homeClub: ClubReference;
  awayClub: ClubReference;
  state: 'NOT_STARTED' | 'POSTPONED' | 'IN_PROGRESS' | 'ENDED';
  scheduledAt: string | null;
  stadium: Ground | null;
  previousSchedule?: { scheduledAt: string; stadium: Ground } | null;
  officialResult: {
    homeScore: number;
    awayScore: number;
    actualKickoff: string;
    actualEnd: string;
  } | null;
};
export type PublicStanding = {
  club: ClubLabel;
  rank: number;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: string;
  sharedRank: boolean;
};
export type PublicPlayerStatistics = {
  id: string;
  officialDescriptionContexts: OfficialContext[];
  goals: number;
  cleanSheets: number;
  clubContributions: (Contribution & { cleanSheets: number })[];
  profileAvailable: boolean;
  portrait: PublicMediaReference | null;
};
export type PublicDashboardCounters = {
  published: number;
  official: number;
  unplayed: number;
  notStarted: number;
  postponed: number;
  inProgress: number;
  endedUnofficial: number;
};
export type PublicDashboardPreview<T> = {
  items: T[];
  total: number;
  remainingCount: number;
  fullViewPath: string;
};
export type PublicLeaderPreview = PublicDashboardPreview<PublicPlayerStatistics> & {
  tiedLeaderCount: number;
  omittedLeaderCount: number;
  leadingTotal: number | null;
};
export type PublicProfileNavigation = {
  clubsPath: string;
  playersPath: string;
};
export type UnavailableNews = { state: 'unavailable'; reason: 'CAPABILITY_NOT_IMPLEMENTED' };
export type PublicBlock<T> =
  | { state: 'ready' | 'empty'; data: T; meta: PublicReadMeta }
  | { state: 'error'; error: { code: string; message: string }; requestId: string }
  | { state: 'unavailable'; reason: 'STATISTICS_NOT_READY'; requestId: string }
  | UnavailableNews;
export type PublicDashboard = {
  season: PublicBlock<SeasonOverview>;
  counters: PublicBlock<PublicDashboardCounters>;
  upcoming: PublicBlock<PublicDashboardPreview<PublicMatch>>;
  postponed: PublicBlock<PublicDashboardPreview<PublicMatch>>;
  recentResults: PublicBlock<PublicDashboardPreview<PublicMatch>>;
  standings: PublicBlock<PublicDashboardPreview<PublicStanding>>;
  scoringLeaders: PublicBlock<PublicLeaderPreview>;
  cleanSheetLeaders: PublicBlock<PublicLeaderPreview>;
  profileNavigation: PublicBlock<PublicProfileNavigation>;
  news: UnavailableNews;
};

export function invalidPublicInput(): never {
  throw new ApplicationError(400, 'INVALID_INPUT', 'Dữ liệu không hợp lệ.');
}
export function invalidPublicSource(): never {
  throw new ApplicationError(503, 'DEPENDENCY_UNAVAILABLE', 'Không thể xác minh dữ liệu.');
}
export function publicId(value: unknown) {
  if (
    typeof value !== 'string' ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
  )
    invalidPublicInput();
  return value.toLowerCase();
}
export function publicText(value: unknown, kind: 'name' | 'abbreviation' = 'name') {
  if (
    typeof value !== 'string' ||
    !value.trim() ||
    [...value].length > (kind === 'name' ? 200 : 20)
  )
    invalidPublicSource();
  return value;
}
export function publicDate(value: unknown) {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    !isISO8601(value, { strict: true })
  )
    invalidPublicSource();
  return value;
}
export function publicCategory(source: unknown) {
  if (
    !source ||
    typeof source !== 'object' ||
    !('u21' in source) ||
    typeof source.u21 !== 'boolean'
  )
    invalidPublicSource();
  return { u21: source.u21 };
}
function normalize(value: string) {
  return value
    .normalize('NFC')
    .trim()
    .replace(/\s+/gu, ' ')
    .toLocaleLowerCase('vi')
    .normalize('NFC');
}
export function publicNameMatches(name: string, q: string) {
  return normalize(name).includes(normalize(q));
}
const matchSort = ['roundAsc', 'scheduledAsc', 'scheduledDesc'] as const;
const matchFilters = ['clubId', 'roundNumber', 'scheduledFrom', 'scheduledBefore'];
const endpoints = {
  seasons: [['startDateDesc', 'startDateAsc'], []],
  schedule: [matchSort, matchFilters],
  matches: [matchSort, matchFilters],
  clubs: [['nameAsc', 'nameDesc'], ['q']],
  players: [
    ['nameAsc', 'nameDesc'],
    ['q', 'clubId'],
  ],
  standings: [['rankAsc'], []],
  'player-statistics': [['totalDesc'], ['kind']],
} as const;
function scalars(raw: unknown, allowed: string[]): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) invalidPublicInput();
  const fields: Record<string, string> = Object.create(null);
  for (const [key, value] of Object.entries(raw)) {
    if (!allowed.includes(key) || typeof value !== 'string') invalidPublicInput();
    fields[key] = value;
  }
  return fields;
}
export function parsePublicDetail(
  kind: 'season' | 'match' | 'club' | 'player' | 'media' | 'dashboard',
  raw: unknown,
) {
  const { seasonId } = scalars(raw, kind === 'match' ? ['seasonId'] : []);
  return seasonId === undefined ? {} : { seasonId: publicId(seasonId) };
}
function integer(value: string, max: number) {
  if (!/^[1-9]\d*$/.test(value) || Number(value) > max) invalidPublicInput();
  return Number(value);
}
export function validReadBasis(value: unknown): value is string {
  return typeof value === 'string' && /^v1\.[0-9a-f]{64}$/.test(value);
}
export function parsePublicList(collection: PublicCollection, raw: unknown): PublicListQuery {
  const [sorts, filters] = endpoints[collection];
  const fields = scalars(raw, ['page', 'pageSize', 'readBasis', 'sort', ...filters]);
  const sort = sorts.find((s) => s === (fields.sort ?? sorts[0]));
  if (!sort) invalidPublicInput();
  const query: PublicListQuery = {
    sort,
    page: integer(fields.page ?? '1', 20000000),
    pageSize: integer(fields.pageSize ?? '20', 100),
  };
  if (query.page > 1 || fields.readBasis !== undefined) {
    if (!validReadBasis(fields.readBasis)) invalidPublicInput();
    query.readBasis = fields.readBasis;
  }
  if (fields.q !== undefined) {
    const q = normalize(fields.q);
    if ([...q].length > 200) invalidPublicInput();
    if (q) query.q = q;
  }
  if (fields.clubId !== undefined) query.clubId = publicId(fields.clubId);
  if (fields.roundNumber !== undefined) query.roundNumber = integer(fields.roundNumber, 2147483647);
  for (const key of ['scheduledFrom', 'scheduledBefore'] as const) {
    if (fields[key] !== undefined) {
      try {
        query[key] = parseUtcInstant(fields[key]).toISOString();
      } catch {
        invalidPublicInput();
      }
    }
  }
  if (query.scheduledFrom && query.scheduledBefore && query.scheduledFrom >= query.scheduledBefore)
    invalidPublicInput();
  if (collection === 'player-statistics') {
    const kind = fields.kind ?? 'scorers';
    if (kind !== 'scorers' && kind !== 'cleanSheets') invalidPublicInput();
    query.kind = kind;
  }
  return query;
}
