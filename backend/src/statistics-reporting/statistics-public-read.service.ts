import { ApplicationError } from '../platform/application-error';
import { isKnownRollback } from '../platform/database.service';
import type { PublicReadContext } from '../platform/public-read-execution';
import {
  invalidPublicSource,
  publicText,
  type PublicMediaReference,
  type PublicPlayerStatistics,
  type PublicStanding,
} from '../public-queries/public-query.dto';
import {
  canonicalSourceId,
  compareCodePoints,
  compareText,
  isRecord,
  type PublicClubDescriptor,
  type PublicSourcePointer,
} from '../registry-registration/public-player-membership';
import {
  loadSeasonApprovedClubFacts,
  loadSeasonRegistryPublicFacts,
  type ApprovedSeasonalClubFact,
} from '../registry-registration/registry-public-facts';
import { SeasonStatistics } from './season-statistics.service';
import type { StatisticsQueryService } from './statistics-query.service';

export type PublicSeasonStandings = Readonly<{
  seasonId: string;
  standings: PublicStanding[];
  standingsSources: readonly PublicSourcePointer[];
}>;

export type PublicSeasonStatistics = PublicSeasonStandings &
  Readonly<{
    playerStatistics: PublicPlayerStatistics[];
    playerStatsById: ReadonlyMap<string, PublicPlayerStatistics>;
    scorers: PublicPlayerStatistics[];
    cleanSheets: PublicPlayerStatistics[];
    scoringLeaders: PublicPlayerStatistics[];
    cleanSheetLeaders: PublicPlayerStatistics[];
    playerStatisticsSources: readonly PublicSourcePointer[];
  }>;

type OfficialDescriptionContext = { club: PublicClubDescriptor; fullName: string };
type StatisticsSnapshot = Awaited<ReturnType<StatisticsQueryService['snapshot']>>;

const SIGNED_DECIMAL_INT = /^-?(?:0|[1-9]\d*)$/;

function compareDescription(a: OfficialDescriptionContext, b: OfficialDescriptionContext) {
  return (
    compareText(a.club.id, b.club.id) ||
    compareCodePoints(a.club.name, b.club.name) ||
    compareCodePoints(a.club.abbreviation, b.club.abbreviation) ||
    compareCodePoints(a.fullName, b.fullName)
  );
}

function parseOfficialTeamDescriptor(value: unknown): PublicClubDescriptor {
  if (!isRecord(value)) invalidPublicSource();
  return {
    id: canonicalSourceId(value.id),
    name: publicText(value.name, 'name'),
    abbreviation: publicText(value.abbreviation, 'abbreviation'),
  };
}

function requireNonnegativeInt(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    invalidPublicSource();
  }
  return value;
}

function requireSignedInt(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
    invalidPublicSource();
  }
  return value;
}

function requireSignedDecimalString(value: unknown): string {
  if (typeof value !== 'string' || !SIGNED_DECIMAL_INT.test(value)) {
    invalidPublicSource();
  }
  return value;
}

function toClubLabel(club: ApprovedSeasonalClubFact): PublicClubDescriptor {
  return { id: club.clubId, name: club.name, abbreviation: club.abbreviation };
}

function parseOfficialDescriptions(
  seasonId: string,
  reports: readonly {
    id: string;
    matchId: string;
    seasonId: string;
    state: string;
    officialSnapshot: unknown;
  }[],
  clubsById: ReadonlyMap<string, ApprovedSeasonalClubFact>,
): Map<string, OfficialDescriptionContext[]> {
  const byPlayer = new Map<string, Map<string, OfficialDescriptionContext>>();

  for (const report of reports) {
    const reportId = canonicalSourceId(report.id);
    const matchId = canonicalSourceId(report.matchId);
    if (report.seasonId !== seasonId || report.state !== 'CONFIRMED') invalidPublicSource();
    if (!isRecord(report.officialSnapshot)) invalidPublicSource();
    const snap = report.officialSnapshot;

    if (
      !isRecord(snap.source) ||
      canonicalSourceId(snap.source.reportVersionId) !== reportId ||
      canonicalSourceId(snap.source.matchId) !== matchId ||
      canonicalSourceId(snap.source.seasonId) !== seasonId
    ) {
      invalidPublicSource();
    }

    if (!isRecord(snap.teams)) invalidPublicSource();
    const homeClub = parseOfficialTeamDescriptor(snap.teams.home);
    const awayClub = parseOfficialTeamDescriptor(snap.teams.away);
    if (homeClub.id === awayClub.id || !clubsById.has(homeClub.id) || !clubsById.has(awayClub.id)) {
      invalidPublicSource();
    }
    const matchTeams = new Map<string, PublicClubDescriptor>([
      [homeClub.id, homeClub],
      [awayClub.id, awayClub],
    ]);

    if (!Array.isArray(snap.appearances)) invalidPublicSource();
    for (const entry of snap.appearances) {
      if (!isRecord(entry)) invalidPublicSource();
      const playerId = canonicalSourceId(entry.playerId);
      const clubId = canonicalSourceId(entry.clubId);
      const club = matchTeams.get(clubId);
      if (!club) invalidPublicSource();
      const fullName = publicText(entry.name, 'name');
      const contexts = byPlayer.get(playerId) ?? new Map<string, OfficialDescriptionContext>();
      contexts.set(`${club.id}\0${club.name}\0${club.abbreviation}\0${fullName}`, {
        club,
        fullName,
      });
      byPlayer.set(playerId, contexts);
    }
  }

  const result = new Map<string, OfficialDescriptionContext[]>();
  for (const [playerId, contexts] of byPlayer.entries()) {
    result.set(playerId, [...contexts.values()].sort(compareDescription));
  }
  return result;
}

function projectStandings(
  snapshot: StatisticsSnapshot,
  clubsById: ReadonlyMap<string, ApprovedSeasonalClubFact>,
): PublicStanding[] {
  const rankCounts = new Map<number, number>();
  for (const group of snapshot.standingGroups) {
    rankCounts.set(group.rank, group.clubIds.length);
  }

  // Preserve the common engine's exact rank + club-code presentation order within tied ranks.
  return snapshot.clubRows.map((row) => {
    const clubId = canonicalSourceId(row.clubId);
    const approvedClub = clubsById.get(clubId);
    if (!approvedClub) invalidPublicSource();
    const rank = requireNonnegativeInt(row.rank);
    if (rank < 1) invalidPublicSource();
    return {
      club: toClubLabel(approvedClub),
      rank,
      played: requireNonnegativeInt(row.played),
      wins: requireNonnegativeInt(row.wins),
      draws: requireNonnegativeInt(row.draws),
      losses: requireNonnegativeInt(row.losses),
      goalsFor: requireNonnegativeInt(row.goalsFor),
      goalsAgainst: requireNonnegativeInt(row.goalsAgainst),
      goalDifference: requireSignedInt(row.goalDifference),
      points: requireSignedDecimalString(row.points),
      sharedRank: (rankCounts.get(rank) ?? 0) > 1,
    };
  });
}

async function loadCurrentOfficialReportSources(
  context: PublicReadContext,
  seasonId: string,
  currentOfficialReportVersionIds: readonly string[],
): Promise<PublicSourcePointer[]> {
  const reportIds = [...new Set(currentOfficialReportVersionIds.map(canonicalSourceId))];
  if (!reportIds.length) return [];
  const reports = await context.db.matchReportVersion.findMany({
    where: { id: { in: reportIds }, seasonId, state: 'CONFIRMED' },
    select: { id: true, matchId: true },
  });
  if (reports.length !== reportIds.length) invalidPublicSource();
  return reports.map((report) => ({
    ownerId: canonicalSourceId(report.matchId),
    currentId: canonicalSourceId(report.id),
  }));
}

async function loadCurrentOfficialDescriptions(
  context: PublicReadContext,
  seasonId: string,
  currentOfficialReportVersionIds: readonly string[],
  clubsById: ReadonlyMap<string, ApprovedSeasonalClubFact>,
): Promise<{
  descriptions: Map<string, OfficialDescriptionContext[]>;
  reportSources: PublicSourcePointer[];
}> {
  const reportIds = [...new Set(currentOfficialReportVersionIds.map(canonicalSourceId))];
  if (!reportIds.length) {
    return { descriptions: new Map(), reportSources: [] };
  }
  const reports = await context.db.matchReportVersion.findMany({
    where: { id: { in: reportIds }, seasonId, state: 'CONFIRMED' },
    select: { id: true, matchId: true, seasonId: true, state: true, officialSnapshot: true },
  });
  if (reports.length !== reportIds.length) invalidPublicSource();
  return {
    descriptions: parseOfficialDescriptions(seasonId, reports, clubsById),
    reportSources: reports.map((report) => ({
      ownerId: canonicalSourceId(report.matchId),
      currentId: canonicalSourceId(report.id),
    })),
  };
}

async function loadQualifiedPlayerPortraits(
  context: PublicReadContext,
  seasonId: string,
  qualifiedPlayerIds: ReadonlySet<string>,
  statPlayerIds: readonly string[],
): Promise<{
  portraitsByPlayerId: Map<string, PublicMediaReference | null>;
  portraitSources: PublicSourcePointer[];
}> {
  const targets = statPlayerIds
    .map(canonicalSourceId)
    .filter((playerId) => qualifiedPlayerIds.has(playerId))
    .sort(compareText);
  const portraitsByPlayerId = new Map<string, PublicMediaReference | null>();
  const portraitSources: PublicSourcePointer[] = [];
  if (!targets.length) return { portraitsByPlayerId, portraitSources };

  const rows = await context.db.player.findMany({
    where: { id: { in: targets } },
    select: {
      id: true,
      currentPortraitId: true,
      currentPortrait: {
        select: {
          id: true,
          playerId: true,
          width: true,
          height: true,
          unreferencedAt: true,
          contentDeletedAt: true,
        },
      },
    },
  });

  for (const row of rows) {
    const playerId = canonicalSourceId(row.id);
    if (!qualifiedPlayerIds.has(playerId)) continue;
    if (!row.currentPortraitId) {
      portraitsByPlayerId.set(playerId, null);
      continue;
    }
    const asset = row.currentPortrait;
    if (!asset || asset.id !== row.currentPortraitId || asset.playerId !== playerId) {
      invalidPublicSource();
    }
    if (asset.unreferencedAt !== null || asset.contentDeletedAt !== null) {
      portraitsByPlayerId.set(playerId, null);
      continue;
    }
    const assetId = canonicalSourceId(asset.id);
    if (
      !Number.isSafeInteger(asset.width) ||
      !Number.isSafeInteger(asset.height) ||
      asset.width < 1 ||
      asset.height < 1
    ) {
      invalidPublicSource();
    }
    portraitsByPlayerId.set(playerId, {
      id: assetId,
      seasonId,
      url: `/api/v1/public/seasons/${seasonId}/media/${assetId}`,
      width: asset.width,
      height: asset.height,
    });
    portraitSources.push({ ownerId: playerId, currentId: assetId });
  }
  return { portraitsByPlayerId, portraitSources };
}

function projectPlayerStatistics(
  snapshot: StatisticsSnapshot,
  clubsById: ReadonlyMap<string, ApprovedSeasonalClubFact>,
  qualifiedPlayerIds: ReadonlySet<string>,
  descriptions: ReadonlyMap<string, OfficialDescriptionContext[]>,
  portraitsByPlayerId: ReadonlyMap<string, PublicMediaReference | null>,
): PublicPlayerStatistics[] {
  return snapshot.playerRows
    .map((row) => {
      const playerId = canonicalSourceId(row.playerId);
      const contexts = descriptions.get(playerId);
      if (!contexts || !contexts.length) invalidPublicSource();

      const clubContributions = row.clubContributions
        .map((contribution) => {
          const clubId = canonicalSourceId(contribution.clubId);
          const approvedClub = clubsById.get(clubId);
          if (!approvedClub) invalidPublicSource();
          return {
            club: toClubLabel(approvedClub),
            goals: requireNonnegativeInt(contribution.goals),
            cleanSheets: requireNonnegativeInt(contribution.cleanSheets),
          };
        })
        .sort((a, b) => compareText(a.club.id, b.club.id));

      const profileAvailable = qualifiedPlayerIds.has(playerId);
      return {
        id: playerId,
        officialDescriptionContexts: contexts,
        goals: requireNonnegativeInt(row.goals),
        cleanSheets: requireNonnegativeInt(row.cleanSheets),
        clubContributions,
        profileAvailable,
        portrait: profileAvailable ? (portraitsByPlayerId.get(playerId) ?? null) : null,
      };
    })
    .sort((a, b) => compareText(a.id, b.id));
}

function resolvePositiveLeaders(
  leaderIds: readonly string[],
  playerStatsById: ReadonlyMap<string, PublicPlayerStatistics>,
  metric: 'goals' | 'cleanSheets',
): PublicPlayerStatistics[] {
  return leaderIds
    .map((playerId) => {
      const entry = playerStatsById.get(canonicalSourceId(playerId));
      if (!entry || entry[metric] <= 0) invalidPublicSource();
      return entry;
    })
    .sort((a, b) => compareText(a.id, b.id));
}

/**
 * Public statistical read adapter: positively classifies calculation readiness, invokes the owning
 * StatisticsQueryService.snapshot once per ready read, replaces live master labels with approved
 * seasonal/official descriptions, and enforces independent profile/media qualification.
 */
export class StatisticsPublicReadService {
  constructor(
    private readonly statistics: SeasonStatistics,
    private readonly statisticsQuery: StatisticsQueryService,
  ) {}

  private async loadVerifiedSnapshot(
    context: PublicReadContext,
    seasonId: string,
  ): Promise<StatisticsSnapshot> {
    const readiness = await this.statistics.classifyPublicReadiness(context, seasonId);
    if (readiness === 'INSUFFICIENT') {
      throw new ApplicationError(
        503,
        'STATISTICS_NOT_READY',
        'Chưa đủ dữ liệu quy định đã phê duyệt để tổng hợp thống kê.',
      );
    }
    if (readiness === 'SOURCE_UNAVAILABLE') invalidPublicSource();

    try {
      return await this.statisticsQuery.snapshot(context, seasonId);
    } catch (error) {
      if (isKnownRollback(error)) throw error;
      invalidPublicSource();
    }
  }

  /**
   * Standalone public standings projection: depends only on verified statistical readiness/snapshot,
   * approved seasonal club applications, and current confirmed official report pointers (never player
   * registrations, lookup catalogs, or portraits).
   */
  async readStandings(
    context: PublicReadContext,
    rawSeasonId: string,
  ): Promise<PublicSeasonStandings> {
    const seasonId = canonicalSourceId(rawSeasonId);
    context.assertLockCoverage([{ kind: 'season', key: seasonId, mode: 'shared' }]);

    const snapshot = await this.loadVerifiedSnapshot(context, seasonId);
    const [clubFacts, reportSources] = await Promise.all([
      loadSeasonApprovedClubFacts(context, seasonId),
      loadCurrentOfficialReportSources(context, seasonId, snapshot.currentOfficialReportVersionIds),
    ]);

    return {
      seasonId,
      standings: projectStandings(snapshot, clubFacts.clubsById),
      standingsSources: [...reportSources, ...clubFacts.clubSources],
    };
  }

  async readSeason(
    context: PublicReadContext,
    rawSeasonId: string,
  ): Promise<PublicSeasonStatistics> {
    const seasonId = canonicalSourceId(rawSeasonId);
    context.assertLockCoverage([{ kind: 'season', key: seasonId, mode: 'shared' }]);

    const snapshot = await this.loadVerifiedSnapshot(context, seasonId);

    const registryFacts = await loadSeasonRegistryPublicFacts(context, seasonId);
    const standings = projectStandings(snapshot, registryFacts.clubsById);
    const { descriptions, reportSources } = await loadCurrentOfficialDescriptions(
      context,
      seasonId,
      snapshot.currentOfficialReportVersionIds,
      registryFacts.clubsById,
    );
    const { portraitsByPlayerId, portraitSources } = await loadQualifiedPlayerPortraits(
      context,
      seasonId,
      registryFacts.qualifiedPlayerIds,
      snapshot.playerRows.map((row) => row.playerId),
    );
    const playerStatistics = projectPlayerStatistics(
      snapshot,
      registryFacts.clubsById,
      registryFacts.qualifiedPlayerIds,
      descriptions,
      portraitsByPlayerId,
    );
    const playerStatsById = new Map(playerStatistics.map((row) => [row.id, row]));

    return {
      seasonId,
      standings,
      playerStatistics,
      playerStatsById,
      scorers: playerStatistics
        .filter((row) => row.goals > 0)
        .sort((a, b) => b.goals - a.goals || compareText(a.id, b.id)),
      cleanSheets: playerStatistics
        .filter((row) => row.cleanSheets > 0)
        .sort((a, b) => b.cleanSheets - a.cleanSheets || compareText(a.id, b.id)),
      scoringLeaders: resolvePositiveLeaders(
        snapshot.positiveScoringLeaders,
        playerStatsById,
        'goals',
      ),
      cleanSheetLeaders: resolvePositiveLeaders(
        snapshot.positiveCleanSheetLeaders,
        playerStatsById,
        'cleanSheets',
      ),
      standingsSources: [...reportSources, ...registryFacts.clubSources],
      playerStatisticsSources: [
        ...reportSources,
        ...registryFacts.clubSources,
        ...registryFacts.membershipSources,
        ...portraitSources,
      ],
    };
  }
}
