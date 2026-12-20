import { parseUtcInstant } from '../platform/utc-instant';
import {
  invalidPublicSource,
  publicCategory,
  publicDate,
  publicId,
  publicNameMatches,
  publicText,
  type IncludedMembership,
} from '../public-queries/public-query.dto';
import { isValidShirtNumber } from './registration-intervals';

export const PUBLIC_POSITION_CODES = [
  'GK',
  'LB',
  'CB',
  'RB',
  'CDM',
  'CM',
  'CAM',
  'LW',
  'LM',
  'RW',
  'RM',
  'ST',
  'CF',
] as const;

export type PublicPositionCode = (typeof PUBLIC_POSITION_CODES)[number];

const positionCodeSet = new Set<string>(PUBLIC_POSITION_CODES);

export type PublicSourcePointer = Readonly<{
  ownerId: string;
  currentId: string;
}>;

export type PublicClubDescriptor = Readonly<{
  id: string;
  name: string;
  abbreviation: string;
}>;

export type PublicPlayerDescriptor = Readonly<{
  fullName: string;
  birthDate: string;
  nationality: Readonly<{ code: string; label: string }>;
  position: Readonly<{ code: PublicPositionCode; label: string }>;
}>;

/** Internal owner fact. homegrownFinding stays internal (null distinct from false); never serialized. */
export type IncludedMembershipFact = Readonly<{
  playerId: string;
  registrationId: string;
  currentVersionId: string;
  club: PublicClubDescriptor;
  playingStart: string;
  playingEnd: string | null;
  shirtNumber: number;
  u21: boolean;
  homegrownFinding: boolean | null;
  descriptor: PublicPlayerDescriptor;
}>;

export type PublicMembershipProjection = IncludedMembership & {
  registrationId: string;
  currentVersionId: string;
};

export type MatchedNameContext = Readonly<{
  club: PublicClubDescriptor;
  fullName: string;
  playingStart: string;
  playingEnd: string | null;
}>;

export type PlayerSeasonGroup = Readonly<{
  playerId: string;
  representative: PublicPlayerDescriptor;
  memberships: PublicMembershipProjection[];
  clubIds: ReadonlySet<string>;
  nextChangeAt: string | null;
}>;

export type FilteredPlayerSeasonGroup = PlayerSeasonGroup &
  Readonly<{
    matchedNameContexts: MatchedNameContext[];
  }>;

type ValidatedFact = IncludedMembershipFact & {
  startMs: number;
  endMs: number | null;
};

export function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

export function compareText(a: string, b: string) {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function compareCodePoints(a: string, b: string) {
  const left = Array.from(a);
  const right = Array.from(b);
  for (let i = 0; i < Math.min(left.length, right.length); i++) {
    const diff = left[i].codePointAt(0)! - right[i].codePointAt(0)!;
    if (diff) return diff;
  }
  return left.length - right.length;
}

export function isValidPublicPositionCode(value: unknown): value is PublicPositionCode {
  return typeof value === 'string' && positionCodeSet.has(value);
}

export function canonicalSourceId(value: unknown): string {
  try {
    const normalized = publicId(value);
    if (normalized === value) return normalized;
  } catch {
    invalidPublicSource();
  }
  return invalidPublicSource();
}

/** Enforces C10/D121: confirmed u21 boolean required; non-U21 requires boolean homegrownFinding. */
export function assertValidCategoryFindings(
  u21: unknown,
  homegrownFinding: unknown,
): { u21: boolean; homegrownFinding: boolean | null } {
  if (typeof u21 !== 'boolean') invalidPublicSource();
  if (u21) {
    if (homegrownFinding !== null && typeof homegrownFinding !== 'boolean') {
      invalidPublicSource();
    }
    return { u21, homegrownFinding };
  }
  if (typeof homegrownFinding !== 'boolean') invalidPublicSource();
  return { u21, homegrownFinding };
}

function parseSourceInstant(value: unknown): { iso: string; ms: number } {
  if (typeof value !== 'string') invalidPublicSource();
  try {
    const parsed = parseUtcInstant(value);
    return { iso: parsed.toISOString(), ms: parsed.getTime() };
  } catch {
    invalidPublicSource();
  }
}

function validateFact(fact: IncludedMembershipFact): ValidatedFact {
  const playerId = canonicalSourceId(fact.playerId);
  const registrationId = canonicalSourceId(fact.registrationId);
  const currentVersionId = canonicalSourceId(fact.currentVersionId);
  const club: PublicClubDescriptor = {
    id: canonicalSourceId(fact.club?.id),
    name: publicText(fact.club?.name, 'name'),
    abbreviation: publicText(fact.club?.abbreviation, 'abbreviation'),
  };

  if (!isValidShirtNumber(fact.shirtNumber)) invalidPublicSource();
  const category = assertValidCategoryFindings(fact.u21, fact.homegrownFinding);

  const start = parseSourceInstant(fact.playingStart);
  const end = fact.playingEnd === null ? null : parseSourceInstant(fact.playingEnd);
  if (end !== null && end.ms <= start.ms) invalidPublicSource();

  if (!fact.descriptor || typeof fact.descriptor !== 'object') invalidPublicSource();
  if (!isValidPublicPositionCode(fact.descriptor.position?.code)) invalidPublicSource();

  const descriptor: PublicPlayerDescriptor = {
    fullName: publicText(fact.descriptor.fullName, 'name'),
    birthDate: publicDate(fact.descriptor.birthDate),
    nationality: {
      code: publicText(fact.descriptor.nationality?.code, 'abbreviation'),
      label: publicText(fact.descriptor.nationality?.label, 'name'),
    },
    position: {
      code: fact.descriptor.position.code,
      label: publicText(fact.descriptor.position?.label, 'name'),
    },
  };

  return {
    playerId,
    registrationId,
    currentVersionId,
    club,
    playingStart: start.iso,
    startMs: start.ms,
    playingEnd: end?.iso ?? null,
    endMs: end?.ms ?? null,
    shirtNumber: fact.shirtNumber,
    u21: category.u21,
    homegrownFinding: category.homegrownFinding,
    descriptor,
  };
}

function compareTieKeys(a: ValidatedFact, b: ValidatedFact) {
  return (
    compareText(a.club.id, b.club.id) ||
    compareText(a.registrationId, b.registrationId) ||
    compareText(a.currentVersionId, b.currentVersionId)
  );
}

function compareCanonicalMembership(a: ValidatedFact, b: ValidatedFact) {
  return a.startMs - b.startMs || compareTieKeys(a, b);
}

function compareRepresentativeDescending(a: ValidatedFact, b: ValidatedFact) {
  return b.startMs - a.startMs || compareTieKeys(a, b);
}

function compareMatchedContext(a: MatchedNameContext, b: MatchedNameContext) {
  const order =
    compareText(a.club.id, b.club.id) ||
    compareCodePoints(a.fullName, b.fullName) ||
    Date.parse(a.playingStart) - Date.parse(b.playingStart);
  if (order || a.playingEnd === b.playingEnd) return order;
  if (a.playingEnd === null) return 1;
  if (b.playingEnd === null) return -1;
  return Date.parse(a.playingEnd) - Date.parse(b.playingEnd);
}

function validateAndBucketByPlayer(facts: readonly IncludedMembershipFact[]) {
  const seenRegistrations = new Set<string>();
  const seenVersions = new Set<string>();
  const byPlayer = new Map<string, ValidatedFact[]>();

  for (const raw of facts) {
    const fact = validateFact(raw);
    if (seenRegistrations.has(fact.registrationId) || seenVersions.has(fact.currentVersionId)) {
      invalidPublicSource();
    }
    seenRegistrations.add(fact.registrationId);
    seenVersions.add(fact.currentVersionId);
    const list = byPlayer.get(fact.playerId) ?? [];
    list.push(fact);
    byPlayer.set(fact.playerId, list);
  }

  for (const list of byPlayer.values()) {
    list.sort(compareCanonicalMembership);
    for (let i = 1; i < list.length; i++) {
      const previous = list[i - 1];
      const current = list[i];
      // Half-open [start, end): adjacent (previous.endMs === current.startMs) is valid; any overlap fails closed.
      if (previous.endMs === null || current.startMs < previous.endMs) {
        invalidPublicSource();
      }
    }
  }

  return byPlayer;
}

/** Validates uniqueness, invariants and non-overlapping intervals across included seasonal facts. */
export function assertValidIncludedMemberships(facts: readonly IncludedMembershipFact[]): void {
  validateAndBucketByPlayer(facts);
}

/**
 * Validates and groups all included seasonal memberships per player before any club/name filter.
 * Selects D119 representative over the full included group and projects strictly D121 { u21 }.
 */
export function groupPlayerMemberships(
  facts: readonly IncludedMembershipFact[],
  asOf: string,
): PlayerSeasonGroup[] {
  const asOfMs = parseSourceInstant(asOf).ms;
  const byPlayer = validateAndBucketByPlayer(facts);
  const playerIds = [...byPlayer.keys()].sort(compareText);
  const groups: PlayerSeasonGroup[] = [];

  for (const playerId of playerIds) {
    const ordered = byPlayer.get(playerId)!;
    const active: ValidatedFact[] = [];
    const ended: ValidatedFact[] = [];
    const upcoming: ValidatedFact[] = [];
    let nextBoundaryMs: number | null = null;

    const recordBoundary = (ms: number | null) => {
      if (ms !== null && ms > asOfMs && (nextBoundaryMs === null || ms < nextBoundaryMs)) {
        nextBoundaryMs = ms;
      }
    };

    const memberships: PublicMembershipProjection[] = ordered.map((fact) => {
      let status: 'upcoming' | 'active' | 'ended';
      if (asOfMs < fact.startMs) {
        status = 'upcoming';
        upcoming.push(fact);
      } else if (fact.endMs === null || asOfMs < fact.endMs) {
        status = 'active';
        active.push(fact);
      } else {
        status = 'ended';
        ended.push(fact);
      }
      recordBoundary(fact.startMs);
      recordBoundary(fact.endMs);

      return {
        club: fact.club,
        fullName: fact.descriptor.fullName,
        birthDate: fact.descriptor.birthDate,
        nationality: fact.descriptor.nationality,
        position: fact.descriptor.position,
        playingStart: fact.playingStart,
        playingEnd: fact.playingEnd,
        status,
        shirtNumber: fact.shirtNumber,
        registrationCategory: publicCategory({ u21: fact.u21 }),
        registrationId: fact.registrationId,
        currentVersionId: fact.currentVersionId,
      };
    });

    const representativeSource = active.length
      ? [...active].sort(compareRepresentativeDescending)[0]
      : ended.length
        ? [...ended].sort(compareRepresentativeDescending)[0]
        : [...upcoming].sort(compareCanonicalMembership)[0];

    groups.push({
      playerId,
      representative: representativeSource.descriptor,
      memberships,
      clubIds: new Set(ordered.map((fact) => fact.club.id)),
      nextChangeAt: nextBoundaryMs === null ? null : new Date(nextBoundaryMs).toISOString(),
    });
  }

  return groups;
}

/** Evaluates club and name predicates independently over full included player groups (D114/D119). */
export function filterPlayerSeasonGroups(
  groups: readonly PlayerSeasonGroup[],
  filter: { clubId?: string; q?: string },
): FilteredPlayerSeasonGroup[] {
  const clubId = filter.clubId;
  const q = filter.q;
  const matched: FilteredPlayerSeasonGroup[] = [];

  for (const group of groups) {
    if (clubId !== undefined && !group.clubIds.has(clubId)) continue;
    if (q === undefined) {
      matched.push({ ...group, matchedNameContexts: [] });
      continue;
    }

    const nameMatches = group.memberships.filter((m) => publicNameMatches(m.fullName, q));
    if (!nameMatches.length) continue;

    const seen = new Set<string>();
    const differing: MatchedNameContext[] = [];
    for (const m of nameMatches) {
      if (m.fullName === group.representative.fullName) continue;
      const key = `${m.club.id}\0${m.fullName}\0${m.playingStart}\0${m.playingEnd ?? ''}`;
      if (seen.has(key)) continue;
      seen.add(key);
      differing.push({
        club: m.club,
        fullName: m.fullName,
        playingStart: m.playingStart,
        playingEnd: m.playingEnd,
      });
    }
    differing.sort(compareMatchedContext);

    matched.push({ ...group, matchedNameContexts: differing });
  }

  return matched;
}

/** D120/C16: counts distinct players per club across all validated included seasonal memberships. */
export function countDistinctSeasonalPlayersByClub(
  facts: readonly IncludedMembershipFact[],
): Map<string, number> {
  const byPlayer = validateAndBucketByPlayer(facts);
  const playersByClub = new Map<string, Set<string>>();

  for (const [playerId, list] of byPlayer.entries()) {
    for (const fact of list) {
      const players = playersByClub.get(fact.club.id) ?? new Set<string>();
      players.add(playerId);
      playersByClub.set(fact.club.id, players);
    }
  }

  const counts = new Map<string, number>();
  for (const [clubId, players] of playersByClub.entries()) {
    counts.set(clubId, players.size);
  }
  return counts;
}
