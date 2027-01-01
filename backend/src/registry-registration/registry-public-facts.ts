import type { PublicReadContext } from '../platform/public-read-execution';
import { parseUtcInstant } from '../platform/utc-instant';
import { invalidPublicSource, publicDate, publicText } from '../public-queries/public-query.dto';
import {
  assertValidCategoryFindings,
  assertValidIncludedMemberships,
  canonicalSourceId,
  compareText,
  isRecord,
  isValidPublicPositionCode,
  type IncludedMembershipFact,
  type PublicClubDescriptor,
  type PublicSourcePointer,
} from './public-player-membership';
import { INACTIVE_PLAYING_DISPOSITIONS, isValidShirtNumber } from './registration-intervals';

const INCLUDED_PLAYING_DISPOSITIONS = new Set(['ACTIVE', 'ENDED_BY_CORRECTION']);

export type ApprovedSeasonalClubFact = Readonly<{
  clubId: string;
  applicationId: string;
  currentAcceptedVersionId: string;
  name: string;
  abbreviation: string;
  coach: string;
  homeGround: Readonly<{ id: string; name: string }>;
}>;

export type SeasonApprovedClubFacts = Readonly<{
  seasonId: string;
  clubs: readonly ApprovedSeasonalClubFact[];
  clubsById: ReadonlyMap<string, ApprovedSeasonalClubFact>;
  clubSources: readonly PublicSourcePointer[];
}>;

export type SeasonRegistryPublicFacts = SeasonApprovedClubFacts &
  Readonly<{
    memberships: readonly IncludedMembershipFact[];
    qualifiedPlayerIds: ReadonlySet<string>;
    membershipSources: readonly PublicSourcePointer[];
  }>;

export type ApprovedClubDetailPublicFacts = Readonly<{
  seasonId: string;
  club: ApprovedSeasonalClubFact;
  memberships: readonly IncludedMembershipFact[];
}>;

const PLAYER_REGISTRATION_PUBLIC_SELECT = {
  id: true,
  seasonId: true,
  clubId: true,
  playerId: true,
  currentValidatedVersionId: true,
  currentValidatedVersion: {
    select: {
      id: true,
      seasonId: true,
      caseId: true,
      state: true,
      shirtNumber: true,
      playingStart: true,
      playingEnd: true,
      u21Finding: true,
      homegrownFinding: true,
      playingDisposition: true,
      officialSnapshot: true,
    },
  },
} as const;

const APPROVED_CLUB_APPLICATION_SELECT = {
  id: true,
  seasonId: true,
  clubId: true,
  currentAcceptedVersionId: true,
  currentAcceptedVersion: {
    select: {
      id: true,
      seasonId: true,
      caseId: true,
      state: true,
      homeStadiumId: true,
      coachName: true,
      officialSnapshot: true,
    },
  },
} as const;

function parseSnapshotInstantMs(value: unknown): number {
  if (typeof value !== 'string') invalidPublicSource();
  try {
    return parseUtcInstant(value).getTime();
  } catch {
    invalidPublicSource();
  }
}

function parseApprovedClubFact(
  seasonId: string,
  row: {
    id: string;
    seasonId: string;
    clubId: string;
    currentAcceptedVersionId: string | null;
    currentAcceptedVersion: {
      id: string;
      seasonId: string;
      caseId: string;
      state: string;
      homeStadiumId: string | null;
      coachName: string | null;
      officialSnapshot: unknown;
    } | null;
  },
): ApprovedSeasonalClubFact {
  const applicationId = canonicalSourceId(row.id);
  const clubId = canonicalSourceId(row.clubId);
  const versionId = canonicalSourceId(row.currentAcceptedVersionId);
  const version = row.currentAcceptedVersion;
  if (
    !version ||
    row.seasonId !== seasonId ||
    version.id !== versionId ||
    version.seasonId !== seasonId ||
    version.caseId !== applicationId ||
    version.state !== 'APPROVED' ||
    !version.homeStadiumId
  ) {
    invalidPublicSource();
  }

  const homeStadiumId = canonicalSourceId(version.homeStadiumId);
  if (!isRecord(version.officialSnapshot)) invalidPublicSource();

  const snapshotClub = version.officialSnapshot.club;
  const snapshotStadium = version.officialSnapshot.homeStadium;
  if (!isRecord(snapshotClub) || !isRecord(snapshotStadium)) invalidPublicSource();
  if (canonicalSourceId(snapshotClub.id) !== clubId) invalidPublicSource();
  if (canonicalSourceId(snapshotStadium.id) !== homeStadiumId) invalidPublicSource();

  const name = publicText(snapshotClub.name, 'name');
  const abbreviation = publicText(snapshotClub.abbreviation, 'abbreviation');
  const coach = publicText(version.officialSnapshot.coachName, 'name');
  if (version.coachName !== null && version.coachName !== coach) invalidPublicSource();
  const homeGround = {
    id: homeStadiumId,
    name: publicText(snapshotStadium.name, 'name'),
  };

  return {
    clubId,
    applicationId,
    currentAcceptedVersionId: versionId,
    name,
    abbreviation,
    coach,
    homeGround,
  };
}

type PendingMembership = {
  playerId: string;
  registrationId: string;
  currentVersionId: string;
  club: PublicClubDescriptor;
  playingStart: string;
  playingEnd: string | null;
  shirtNumber: number;
  u21: boolean;
  homegrownFinding: boolean | null;
  fullName: string;
  birthDate: string;
  nationalityCode: string;
  positionCode: string;
};

function buildApprovedClubFacts(
  seasonId: string,
  applications: readonly Parameters<typeof parseApprovedClubFact>[1][],
): SeasonApprovedClubFacts {
  const clubs = applications
    .map((app) => parseApprovedClubFact(seasonId, app))
    .sort((a, b) => compareText(a.clubId, b.clubId));

  const clubsById = new Map<string, ApprovedSeasonalClubFact>();
  for (const club of clubs) {
    if (clubsById.has(club.clubId)) invalidPublicSource();
    clubsById.set(club.clubId, club);
  }

  return {
    seasonId,
    clubs,
    clubsById,
    clubSources: clubs.map((c) => ({ ownerId: c.clubId, currentId: c.currentAcceptedVersionId })),
  };
}

/**
 * Loads and validates batched current-approved seasonal club applications under the caller's shared
 * Season lock without touching player registrations, catalogs, media, or live master records.
 */
export async function loadSeasonApprovedClubFacts(
  context: Pick<PublicReadContext, 'db' | 'assertLockCoverage'>,
  rawSeasonId: string,
): Promise<SeasonApprovedClubFacts> {
  const seasonId = canonicalSourceId(rawSeasonId);
  context.assertLockCoverage([{ kind: 'season', key: seasonId, mode: 'shared' }]);

  return buildApprovedClubFacts(seasonId, await approvedClubRows(context, seasonId));
}

function approvedClubRows(
  context: Pick<PublicReadContext, 'db'>,
  seasonId: string,
  clubIds?: string[],
) {
  return context.db.clubApplication.findMany({
    where: {
      seasonId,
      currentAcceptedVersionId: { not: null },
      ...(clubIds ? { clubId: { in: clubIds } } : {}),
    },
    select: APPROVED_CLUB_APPLICATION_SELECT,
  });
}

/** Only media reads and single-club detail may narrow the population. Lists and statistics keep full-season validation. */
export async function qualifiesForPublicMedia(
  context: PublicReadContext,
  rawSeasonId: string,
  owner: { clubId: string | null; playerId: string | null },
) {
  const seasonId = canonicalSourceId(rawSeasonId);
  if (owner.clubId) {
    const clubId = canonicalSourceId(owner.clubId);
    context.assertLockCoverage([
      { kind: 'season', key: seasonId, mode: 'shared' },
      { kind: 'club', key: clubId, mode: 'shared' },
    ]);
    const rows = await approvedClubRows(context, seasonId, [clubId]);
    return buildApprovedClubFacts(seasonId, rows).clubsById.has(clubId);
  }
  if (!owner.playerId) return false;
  const playerId = canonicalSourceId(owner.playerId);
  context.assertLockCoverage([{ kind: 'player', key: playerId, mode: 'shared' }]);
  return (await registryFacts(context, seasonId, playerId)).qualifiedPlayerIds.has(playerId);
}

/**
 * Loads and validates a single current-approved seasonal club and its validated registrations
 * under the caller's shared Season lock. Returns null when the target club is absent or
 * unapproved without depending on unrelated clubs' snapshots.
 */
export async function loadApprovedClubDetailPublicFacts(
  context: PublicReadContext,
  rawSeasonId: string,
  rawClubId: string,
): Promise<ApprovedClubDetailPublicFacts | null> {
  const seasonId = canonicalSourceId(rawSeasonId);
  const clubId = canonicalSourceId(rawClubId);
  context.assertLockCoverage([{ kind: 'season', key: seasonId, mode: 'shared' }]);

  const applications = await approvedClubRows(context, seasonId, [clubId]);
  if (!applications.length) return null;

  const { clubsById } = buildApprovedClubFacts(seasonId, applications);
  const club = clubsById.get(clubId);
  if (!club) return null;

  const registrations = await context.db.playerRegistration.findMany({
    where: {
      seasonId,
      clubId,
      currentValidatedVersionId: { not: null },
    },
    select: PLAYER_REGISTRATION_PUBLIC_SELECT,
  });
  const memberships = await validatePlayerRegistrations(
    context,
    seasonId,
    registrations,
    clubsById,
  );
  return { seasonId, club, memberships };
}

/**
 * Loads and validates batched current-approved club applications and included seasonal player
 * memberships under the caller's shared Season lock. Never falls back to live master records or
 * touches media/private fields.
 */
export async function loadSeasonRegistryPublicFacts(
  context: PublicReadContext,
  rawSeasonId: string,
): Promise<SeasonRegistryPublicFacts> {
  return registryFacts(context, canonicalSourceId(rawSeasonId));
}

async function registryFacts(
  context: PublicReadContext,
  seasonId: string,
  onlyPlayerId?: string,
): Promise<SeasonRegistryPublicFacts> {
  context.assertLockCoverage([{ kind: 'season', key: seasonId, mode: 'shared' }]);
  const registrationQuery = Promise.resolve(
    context.db.playerRegistration.findMany({
      where: {
        seasonId,
        currentValidatedVersionId: { not: null },
        ...(onlyPlayerId ? { playerId: onlyPlayerId } : {}),
      },
      select: PLAYER_REGISTRATION_PUBLIC_SELECT,
    }),
  );
  const [registrations, applications] = await Promise.all([
    registrationQuery,
    onlyPlayerId
      ? registrationQuery.then((rows) =>
          approvedClubRows(context, seasonId, [...new Set(rows.map((row) => row.clubId))]),
        )
      : approvedClubRows(context, seasonId),
  ]);
  const { clubs, clubsById, clubSources } = buildApprovedClubFacts(seasonId, applications);
  const memberships = await validatePlayerRegistrations(
    context,
    seasonId,
    registrations,
    clubsById,
  );

  return {
    seasonId,
    clubs,
    clubsById,
    memberships,
    qualifiedPlayerIds: new Set(memberships.map((m) => m.playerId)),
    clubSources,
    membershipSources: memberships.map((m) => ({
      ownerId: m.registrationId,
      currentId: m.currentVersionId,
    })),
  };
}

type ValidatedRegistrationRow = {
  id: string;
  seasonId: string;
  clubId: string;
  playerId: string;
  currentValidatedVersionId: string | null;
  currentValidatedVersion: {
    id: string;
    seasonId: string;
    caseId: string;
    state: string;
    shirtNumber: number | null;
    playingStart: Date | null;
    playingEnd: Date | null;
    u21Finding: boolean | null;
    homegrownFinding: boolean | null;
    playingDisposition: string | null;
    officialSnapshot: unknown;
  } | null;
};

async function validatePlayerRegistrations(
  context: PublicReadContext,
  seasonId: string,
  registrations: readonly ValidatedRegistrationRow[],
  clubsById: ReadonlyMap<string, ApprovedSeasonalClubFact>,
): Promise<IncludedMembershipFact[]> {
  const pending: PendingMembership[] = [];
  const positionCodes = new Set<string>();
  const nationalityCodes = new Set<string>();

  for (const reg of registrations) {
    const registrationId = canonicalSourceId(reg.id);
    const clubId = canonicalSourceId(reg.clubId);
    const playerId = canonicalSourceId(reg.playerId);
    const versionId = canonicalSourceId(reg.currentValidatedVersionId);
    const version = reg.currentValidatedVersion;

    if (
      !version ||
      reg.seasonId !== seasonId ||
      version.id !== versionId ||
      version.seasonId !== seasonId ||
      version.caseId !== registrationId ||
      version.state !== 'VALID'
    ) {
      invalidPublicSource();
    }

    const disposition = version.playingDisposition;
    if (disposition !== null && INACTIVE_PLAYING_DISPOSITIONS.has(disposition)) {
      continue;
    }
    if (disposition !== null && !INCLUDED_PLAYING_DISPOSITIONS.has(disposition)) {
      invalidPublicSource();
    }

    const approvedClub = clubsById.get(clubId);
    if (!approvedClub) invalidPublicSource();

    if (!isValidShirtNumber(version.shirtNumber)) invalidPublicSource();
    const category = assertValidCategoryFindings(version.u21Finding, version.homegrownFinding);

    if (
      !(version.playingStart instanceof Date) ||
      !Number.isFinite(version.playingStart.getTime())
    ) {
      invalidPublicSource();
    }
    if (
      version.playingEnd !== null &&
      (!(version.playingEnd instanceof Date) ||
        !Number.isFinite(version.playingEnd.getTime()) ||
        version.playingEnd.getTime() <= version.playingStart.getTime())
    ) {
      invalidPublicSource();
    }

    if (!isRecord(version.officialSnapshot)) invalidPublicSource();
    const snap = version.officialSnapshot;
    if (!isRecord(snap.season) || canonicalSourceId(snap.season.id) !== seasonId) {
      invalidPublicSource();
    }
    if (!isRecord(snap.club) || canonicalSourceId(snap.club.id) !== clubId) {
      invalidPublicSource();
    }
    publicText(snap.club.name, 'name');
    publicText(snap.club.abbreviation, 'abbreviation');

    if (!isRecord(snap.player) || canonicalSourceId(snap.player.id) !== playerId) {
      invalidPublicSource();
    }
    const fullName = publicText(snap.player.fullName, 'name');
    const birthDate = publicDate(snap.player.birthDate);
    const nationalityCode = publicText(snap.player.nationalityCode, 'abbreviation');
    const positionCode = snap.player.positionCode;
    if (!isValidPublicPositionCode(positionCode)) invalidPublicSource();

    if (!isRecord(snap.registration)) invalidPublicSource();
    if (
      canonicalSourceId(snap.registration.caseId) !== registrationId ||
      canonicalSourceId(snap.registration.versionId) !== versionId ||
      snap.registration.shirtNumber !== version.shirtNumber ||
      parseSnapshotInstantMs(snap.registration.playingStart) !== version.playingStart.getTime()
    ) {
      invalidPublicSource();
    }
    if (version.playingEnd === null) {
      if (snap.registration.playingEnd !== null) invalidPublicSource();
    } else if (
      parseSnapshotInstantMs(snap.registration.playingEnd) !== version.playingEnd.getTime()
    ) {
      invalidPublicSource();
    }
    if (snap.registration.u21Finding !== category.u21) invalidPublicSource();
    if (snap.registration.homegrownFinding !== category.homegrownFinding) invalidPublicSource();

    positionCodes.add(positionCode);
    nationalityCodes.add(nationalityCode);
    pending.push({
      playerId,
      registrationId,
      currentVersionId: versionId,
      club: {
        id: approvedClub.clubId,
        name: approvedClub.name,
        abbreviation: approvedClub.abbreviation,
      },
      playingStart: version.playingStart.toISOString(),
      playingEnd: version.playingEnd?.toISOString() ?? null,
      shirtNumber: version.shirtNumber,
      u21: category.u21,
      homegrownFinding: category.homegrownFinding,
      fullName,
      birthDate,
      nationalityCode,
      positionCode,
    });
  }

  if (!pending.length) return [];

  const [positions, nationalities] = await Promise.all([
    context.db.position.findMany({
      where: { code: { in: [...positionCodes] } },
      select: { code: true, vietnameseLabel: true },
    }),
    context.db.nationality.findMany({
      where: { code: { in: [...nationalityCodes] } },
      select: { code: true, vietnameseLabel: true },
    }),
  ]);

  const positionLabels = new Map(
    positions.map((row) => [row.code, publicText(row.vietnameseLabel, 'name')]),
  );
  const nationalityLabels = new Map(
    nationalities.map((row) => [row.code, publicText(row.vietnameseLabel, 'name')]),
  );

  const memberships: IncludedMembershipFact[] = pending.map((item) => {
    const positionLabel = positionLabels.get(item.positionCode);
    const nationalityLabel = nationalityLabels.get(item.nationalityCode);
    if (!positionLabel || !nationalityLabel || !isValidPublicPositionCode(item.positionCode)) {
      invalidPublicSource();
    }
    return {
      playerId: item.playerId,
      registrationId: item.registrationId,
      currentVersionId: item.currentVersionId,
      club: item.club,
      playingStart: item.playingStart,
      playingEnd: item.playingEnd,
      shirtNumber: item.shirtNumber,
      u21: item.u21,
      homegrownFinding: item.homegrownFinding,
      descriptor: {
        fullName: item.fullName,
        birthDate: item.birthDate,
        nationality: { code: item.nationalityCode, label: nationalityLabel },
        position: { code: item.positionCode, label: positionLabel },
      },
    };
  });

  assertValidIncludedMemberships(memberships);
  return memberships;
}
