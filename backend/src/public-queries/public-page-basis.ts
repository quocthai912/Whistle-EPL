import { ApplicationError } from '../platform/application-error';
import { contentDigest } from '../platform/content-digest';
import {
  invalidPublicInput,
  invalidPublicSource,
  publicCategory,
  publicText,
  publicDate,
  publicId,
  validReadBasis,
  type PublicListQuery,
  type PublicCollection,
  type PublicListMeta,
  type PublicStanding,
  type PublicClub,
  type PublicMatch,
  type PlayerSeasonEntry,
  type PublicPlayerStatistics,
  type SeasonSummary,
  type IncludedMembership,
  type PublicMediaReference,
} from './public-query.dto';

type Scope =
  | { collection: 'seasons' }
  | { collection: Exclude<PublicCollection, 'seasons'>; seasonId: string };
type Population<T> = {
  rows: readonly T[];
  sources: readonly { ownerId: string; currentId: string }[];
  defaultSeasonId?: string | null;
};
type Rows = {
  seasons: SeasonSummary;
  clubs: PublicClub;
  players: PlayerSeasonEntry;
  matches: PublicMatch;
  schedule: PublicMatch;
  standings: PublicStanding;
  'player-statistics': PublicPlayerStatistics;
};
type InputRows = Omit<Rows, 'players'> & {
  players: Omit<PlayerSeasonEntry, 'memberships'> & { memberships: Membership[] };
};
type Membership = IncludedMembership & { registrationId: string; currentVersionId: string };
type ClubContext = { club: PublicStanding['club'] };
type Description = PublicPlayerStatistics['officialDescriptionContexts'][number];
type Alias = PlayerSeasonEntry['matchedNameContexts'][number];
function compare(a: string, b: string) {
  return a < b ? -1 : a > b ? 1 : 0;
}
function byClub(a: ClubContext, b: ClubContext) {
  return compare(a.club.id, b.club.id);
}
function byDescription(a: Description, b: Description) {
  const club = byClub(a, b);
  if (club) return club;
  const left = Array.from(a.fullName),
    right = Array.from(b.fullName);
  for (let i = 0; i < Math.min(left.length, right.length); i++) {
    const difference = left[i].codePointAt(0)! - right[i].codePointAt(0)!;
    if (difference) return difference;
  }
  return left.length - right.length;
}
function byAlias(a: Alias, b: Alias) {
  const order = byDescription(a, b) || Date.parse(a.playingStart) - Date.parse(b.playingStart);
  if (order || a.playingEnd === b.playingEnd) return order;
  if (a.playingEnd === null) return 1;
  if (b.playingEnd === null) return -1;
  return Date.parse(a.playingEnd) - Date.parse(b.playingEnd);
}
function byMembership(a: Membership, b: Membership) {
  return (
    Date.parse(a.playingStart) - Date.parse(b.playingStart) ||
    byClub(a, b) ||
    compare(a.registrationId, b.registrationId) ||
    compare(a.currentVersionId, b.currentVersionId)
  );
}

function sourceId(value: string) {
  try {
    if (publicId(value) === value) return value;
  } catch {
    invalidPublicSource();
  }
  return invalidPublicSource();
}

// Pick every field before hashing. Structural typing alone cannot remove extra snapshot keys.
function club({ id, name, abbreviation }: ClubContext['club']) {
  return {
    id: sourceId(id),
    name: publicText(name),
    abbreviation: publicText(abbreviation, 'abbreviation'),
  };
}
function ground({ id, name }: PublicClub['homeGround']) {
  return { id: sourceId(id), name: publicText(name) };
}
function image(value: PublicMediaReference | null) {
  if (!value) return null;
  const { id, seasonId, url, width, height } = value;
  if (
    url !== `/api/v1/public/seasons/${sourceId(seasonId)}/media/${sourceId(id)}` ||
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width < 1 ||
    height < 1
  )
    invalidPublicSource();
  return { id, seasonId, url, width, height };
}
function descriptor({
  fullName,
  birthDate,
  nationality,
  position,
}: PlayerSeasonEntry['representative']) {
  return {
    fullName: publicText(fullName),
    birthDate: publicDate(birthDate),
    nationality: { code: nationality.code, label: nationality.label },
    position: { code: position.code, label: position.label },
  };
}
function alias(value: Alias) {
  return {
    club: club(value.club),
    fullName: publicText(value.fullName),
    playingStart: value.playingStart,
    playingEnd: value.playingEnd,
  };
}
function clubReference(team: PublicMatch['homeClub'], scope: Scope) {
  if (team.logo !== null && (!('seasonId' in scope) || team.logo?.seasonId !== scope.seasonId))
    invalidPublicSource();
  return { ...club(team), logo: image(team.logo) };
}
function match(
  {
    id,
    roundNumber,
    homeClub,
    awayClub,
    state,
    scheduledAt,
    stadium,
    previousSchedule,
    officialResult,
  }: PublicMatch,
  scope: Scope,
) {
  return {
    id: sourceId(id),
    roundNumber,
    homeClub: clubReference(homeClub, scope),
    awayClub: clubReference(awayClub, scope),
    state,
    scheduledAt,
    stadium: stadium && ground(stadium),
    previousSchedule: previousSchedule && {
      scheduledAt: previousSchedule.scheduledAt,
      stadium: ground(previousSchedule.stadium),
    },
    officialResult: officialResult && {
      homeScore: officialResult.homeScore,
      awayScore: officialResult.awayScore,
      actualKickoff: officialResult.actualKickoff,
      actualEnd: officialResult.actualEnd,
    },
  };
}
const project: { [K in PublicCollection]: (row: InputRows[K], scope: Scope) => Rows[K] } = {
  seasons: ({ id, competitionName, name, state, startDate, endDate }) => ({
    id: sourceId(id),
    competitionName: publicText(competitionName),
    name: publicText(name),
    state,
    startDate: publicDate(startDate),
    endDate: publicDate(endDate),
  }),
  clubs: (row, scope) => ({
    ...clubReference(row, scope),
    coach: publicText(row.coach),
    homeGround: ground(row.homeGround),
    seasonalRegisteredPlayerCount: row.seasonalRegisteredPlayerCount,
  }),
  matches: match,
  schedule: match,
  standings: ({
    club: team,
    rank,
    played,
    wins,
    draws,
    losses,
    goalsFor,
    goalsAgainst,
    goalDifference,
    points,
    sharedRank,
  }) => ({
    club: club(team),
    rank,
    played,
    wins,
    draws,
    losses,
    goalsFor,
    goalsAgainst,
    goalDifference,
    points,
    sharedRank,
  }),
  players: ({
    id,
    representative,
    memberships,
    matchedNameContexts,
    seasonGoals,
    clubContributions,
    portrait,
  }) => ({
    id: sourceId(id),
    representative: descriptor(representative),
    seasonGoals,
    portrait: image(portrait),
    memberships: [...memberships].sort(byMembership).map((m) => ({
      ...alias(m),
      ...descriptor(m),
      status: m.status,
      shirtNumber: m.shirtNumber,
      registrationCategory: publicCategory(m.registrationCategory),
    })),
    matchedNameContexts: [...matchedNameContexts].sort(byAlias).map(alias),
    clubContributions: [...clubContributions]
      .sort(byClub)
      .map((c) => ({ club: club(c.club), goals: c.goals })),
  }),
  'player-statistics': ({
    id,
    officialDescriptionContexts,
    goals,
    cleanSheets,
    clubContributions,
    profileAvailable,
    portrait,
  }) => ({
    id: sourceId(id),
    goals,
    cleanSheets,
    profileAvailable,
    portrait: image(portrait),
    officialDescriptionContexts: [...officialDescriptionContexts]
      .sort(byDescription)
      .map((c) => ({ club: club(c.club), fullName: publicText(c.fullName) })),
    clubContributions: [...clubContributions]
      .sort(byClub)
      .map((c) => ({ club: club(c.club), goals: c.goals, cleanSheets: c.cleanSheets })),
  }),
};

export function publicPlayerDetail(row: InputRows['players'], seasonId: string) {
  return project.players(row, { collection: 'players', seasonId });
}

/** Resolve qualification and integrity before comparing even a stale traversal. */
export function publicPage<K extends PublicCollection>(
  scope: Scope & { collection: K },
  query: PublicListQuery,
  verifiedPopulation: () => Population<InputRows[K]>,
) {
  const {
    page,
    pageSize,
    readBasis,
    sort,
    q,
    clubId,
    roundNumber,
    scheduledFrom,
    scheduledBefore,
    kind,
  } = query;
  if ((page > 1 || readBasis !== undefined) && !validReadBasis(readBasis)) invalidPublicInput();
  const population = verifiedPopulation();
  const collection: K = scope.collection;
  const rows = population.rows.map((row) => project[collection](row, scope));
  const sources = population.sources
    .map(({ ownerId, currentId }) => ({ ownerId, currentId }))
    .sort((a, b) => compare(a.ownerId, b.ownerId) || compare(a.currentId, b.currentId));
  const discovery: Pick<PublicListMeta, 'defaultSeasonId'> = {};
  if (scope.collection === 'seasons') {
    const { defaultSeasonId } = population;
    if (
      defaultSeasonId === undefined ||
      (rows.length === 0
        ? defaultSeasonId !== null
        : !rows.some((row) => 'id' in row && row.id === defaultSeasonId))
    )
      invalidPublicSource();
    discovery.defaultSeasonId = defaultSeasonId;
  }
  const digest = contentDigest({
    version: 1,
    collection: scope.collection,
    seasonId: 'seasonId' in scope ? scope.seasonId : undefined,
    sort,
    pageSize,
    filters: { q, clubId, roundNumber, scheduledFrom, scheduledBefore, kind },
    sources,
    rows,
    ...discovery,
  });
  const current = 'v1.' + digest;
  if (readBasis !== undefined && readBasis !== current)
    throw new ApplicationError(
      409,
      'BASIS_CHANGED',
      'Dữ liệu đã thay đổi. Vui lòng tải lại từ trang đầu.',
    );
  if (page > Math.max(1, Math.ceil(rows.length / pageSize))) invalidPublicInput();
  const start = (page - 1) * pageSize;
  return {
    data: rows.slice(start, start + pageSize),
    meta: { page, pageSize, total: rows.length, readBasis: current, ...discovery },
  };
}
