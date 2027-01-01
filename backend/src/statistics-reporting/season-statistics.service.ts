import type { LockResource, TransactionContext } from '../platform/transaction-context';
import type { ReadDatabase } from '../platform/public-read-execution';
import { rankingBasis, type SportingBasis } from './ranking-basis';
import { isKnownRollback } from '../platform/database.service';
import { contentDigest } from '../platform/content-digest';
import { publishedScheduleVersion } from '../scheduling/published-schedule-version';
import {
  calculateStandings,
  verifyPublishedFixtures,
  validRankingRules,
  type StandingRow,
  type FrozenRankingRules,
} from './standings-calculation';
import { calculateAchievements, type AchievementReport } from './achievement-calculation';

export type StatisticsReadContext = Readonly<{
  db: ReadDatabase;
  assertLockCoverage: (locks: readonly LockResource[]) => void;
}>;

export type PublicStatisticsReadiness = 'READY' | 'INSUFFICIENT' | 'SOURCE_UNAVAILABLE';

const regulationRankingSelect = {
  seasonId: true,
  state: true,
  winPoints: true,
  drawPoints: true,
  lossPoints: true,
  qualificationCount: true,
  relegationCount: true,
  rankingPriority: {
    orderBy: { position: 'asc' as const },
    select: { position: true, criterionCode: true },
  },
};

function hasCompleteRankingRules(
  rule: {
    seasonId: string;
    winPoints: number | null;
    drawPoints: number | null;
    lossPoints: number | null;
    qualificationCount: number | null;
    relegationCount: number | null;
    rankingPriority: readonly { position: number; criterionCode: string }[];
  } | null,
  seasonId: string,
): boolean {
  if (!rule || rule.seasonId !== seasonId) return false;
  const ordered = [...rule.rankingPriority].sort((a, b) => a.position - b.position);
  if (ordered.some((item, index) => item.position !== index + 1)) return false;
  return validRankingRules({ ...rule, rankingPriority: ordered.map((item) => item.criterionCode) });
}

/** A full rebuild belongs to the caller transaction. There is no internal commit. */
const clubValues = (row: Omit<StandingRow, 'club' | 'rank'>) => ({
  played: row.played,
  wins: row.wins,
  draws: row.draws,
  losses: row.losses,
  goalsFor: row.goalsFor,
  goalsAgainst: row.goalsAgainst,
  goalDifference: row.goalDifference,
  points: row.points.toString(),
});
function groupByReport<T extends { reportVersionId: string }>(rows: readonly T[]) {
  const grouped = new Map<string, T[]>();
  for (const row of rows) {
    const members = grouped.get(row.reportVersionId) ?? [];
    members.push(row);
    grouped.set(row.reportVersionId, members);
  }
  return grouped;
}
export class SeasonStatistics {
  /** Registry calls this inside its approval transaction after accepted participation changes. */
  async participationChanged(
    context: TransactionContext,
    seasonId: string,
  ): Promise<bigint | null> {
    context.assertLockCoverage([{ kind: 'season', key: seasonId, mode: 'exclusive' }]);
    const season = await context.db.season.findUniqueOrThrow({ where: { id: seasonId } });
    const official = await context.db.match.count({
      where: { seasonId, officialReportVersionId: { not: null } },
    });
    if (
      season.statisticsRevision === 0n &&
      season.statisticsBasisDigest === null &&
      !official &&
      !(await context.db.clubSeasonStats.count({ where: { seasonId } })) &&
      !(await context.db.playerSeasonStats.count({ where: { seasonId } }))
    )
      return null;
    // Before any official result, explicitly initialized zero projections keep their existing revision.
    await this.rebuildSeason(
      context,
      seasonId,
      official ? season.statisticsRevision + 1n : season.statisticsRevision,
    );
    return season.statisticsRevision;
  }
  /** Query-only public readiness classification under the caller's shared Season lock. */
  async classifyPublicReadiness(
    context: StatisticsReadContext,
    seasonId: string,
  ): Promise<PublicStatisticsReadiness> {
    context.assertLockCoverage([{ kind: 'season', key: seasonId, mode: 'shared' }]);
    try {
      const [season, officialMatches, confirmedReports, freeze] = await Promise.all([
        context.db.season.findUnique({
          where: { id: seasonId },
          select: {
            id: true,
            state: true,
            currentRegulationVersionId: true,
            statisticsRevision: true,
            statisticsBasisDigest: true,
          },
        }),
        context.db.match.findMany({
          where: { seasonId, officialReportVersionId: { not: null } },
          select: { id: true, officialReportVersionId: true },
        }),
        context.db.matchReportVersion.findMany({
          where: { seasonId, state: 'CONFIRMED' },
          select: { id: true, matchId: true },
        }),
        context.db.seasonResultFreeze.findUnique({
          where: { seasonId },
          select: {
            seasonId: true,
            firstOfficialReportVersionId: true,
            rankingRegulationVersionId: true,
          },
        }),
      ]);

      if (!season) return 'SOURCE_UNAVAILABLE';

      const officialMatchIds = new Set(officialMatches.map((row) => row.id));
      const confirmedById = new Map(confirmedReports.map((row) => [row.id, row]));
      if (
        confirmedReports.some((row) => !officialMatchIds.has(row.matchId)) ||
        officialMatches.some((row) => {
          const report = confirmedById.get(row.officialReportVersionId!);
          return !report || report.matchId !== row.id;
        })
      ) {
        return 'SOURCE_UNAVAILABLE';
      }

      if (officialMatches.length > 0) {
        if (!freeze) return 'SOURCE_UNAVAILABLE';
        const frozenRule = await context.db.regulationVersion.findUnique({
          where: { id: freeze.rankingRegulationVersionId },
          select: regulationRankingSelect,
        });
        return hasCompleteRankingRules(frozenRule, seasonId) ? 'READY' : 'SOURCE_UNAVAILABLE';
      }

      if (freeze) return 'SOURCE_UNAVAILABLE';

      if (season.currentRegulationVersionId === null) {
        if (season.statisticsRevision !== 0n || season.statisticsBasisDigest !== null) {
          return 'SOURCE_UNAVAILABLE';
        }
        const [effective, clubProjectionCount, playerProjectionCount] = await Promise.all([
          context.db.regulationVersion.findFirst({
            where: { seasonId, state: 'EFFECTIVE' },
            select: { id: true },
          }),
          context.db.clubSeasonStats.count({ where: { seasonId } }),
          context.db.playerSeasonStats.count({ where: { seasonId } }),
        ]);
        if (effective || clubProjectionCount > 0 || playerProjectionCount > 0) {
          return 'SOURCE_UNAVAILABLE';
        }
        return 'INSUFFICIENT';
      }

      const currentRule = await context.db.regulationVersion.findUnique({
        where: { id: season.currentRegulationVersionId },
        select: regulationRankingSelect,
      });
      if (!currentRule || currentRule.state !== 'EFFECTIVE') return 'SOURCE_UNAVAILABLE';
      return hasCompleteRankingRules(currentRule, seasonId) ? 'READY' : 'SOURCE_UNAVAILABLE';
    } catch (error) {
      if (isKnownRollback(error)) throw error;
      return 'SOURCE_UNAVAILABLE';
    }
  }

  private async sources(context: StatisticsReadContext, seasonId: string, forReport = false) {
    context.assertLockCoverage([{ kind: 'season', key: seasonId, mode: 'shared' }]);
    const season = await context.db.season.findUniqueOrThrow({ where: { id: seasonId } });
    const participants = await context.db.clubApplication.findMany({
      where: { seasonId, currentAcceptedVersionId: { not: null } },
      select: { clubId: true },
    });
    const clubs = await context.db.club.findMany({
      where: { id: { in: participants.map((row) => row.clubId) } },
      orderBy: { code: 'asc' },
      select: { id: true, code: true, name: true, abbreviation: true },
    });
    const matches = await context.db.match.findMany({
      where: { seasonId },
      orderBy: { id: 'asc' },
    });
    const official = matches.filter((row) => row.officialReportVersionId !== null);
    if (forReport) {
      const version = await publishedScheduleVersion(context, seasonId);
      if (version || matches.length) {
        verifyPublishedFixtures(
          clubs,
          matches.map((m) => ({
            id: m.id,
            home: m.homeClubId,
            away: m.awayClubId,
            initialVersionId: m.initialVersionId,
            currentScheduleRevisionId: m.currentScheduleRevisionId,
          })),
          version,
        );
      }
    }
    const ids = official.map((row) => row.officialReportVersionId!);
    const reports = await context.db.matchReportVersion.findMany({
      where: { id: { in: ids }, seasonId, state: 'CONFIRMED' },
    });
    if (reports.length !== ids.length)
      throw new Error('Current official report source is incomplete.');
    const officialMatchIds = new Set(official.map((row) => row.id));
    const history = await context.db.matchReportVersion.findMany({
      where: { seasonId, state: 'CONFIRMED' },
      select: { matchId: true },
    });
    const retainedFreeze = await context.db.seasonResultFreeze.findUnique({ where: { seasonId } });
    const officialHistoryConsistent =
      history.every((row) => officialMatchIds.has(row.matchId)) &&
      (!retainedFreeze || official.length > 0);
    const appearances = await context.db.appearance.findMany({
      where: { reportVersionId: { in: ids } },
    });
    const goals = await context.db.goalEvent.findMany({ where: { reportVersionId: { in: ids } } });
    const types = await context.db.goalType.findMany({
      where: { id: { in: goals.map((row) => row.goalTypeId) } },
    });
    const reportsById = new Map(reports.map((row) => [row.id, row]));
    const appearancesByReport = groupByReport(appearances);
    const goalsByReport = groupByReport(goals);
    const typesById = new Map(types.map((row) => [row.id, row]));
    const source: AchievementReport[] = official.map((match) => {
      const report = reportsById.get(match.officialReportVersionId!)!;
      if (
        report.matchId !== match.id ||
        report.enteredHomeScore === null ||
        report.enteredAwayScore === null
      )
        throw new Error('Invalid official Match basis.');
      return {
        id: match.id,
        home: match.homeClubId,
        away: match.awayClubId,
        homeScore: report.enteredHomeScore,
        awayScore: report.enteredAwayScore,
        appearances: (appearancesByReport.get(report.id) ?? []).map((row) => ({
          id: row.id,
          player: row.playerId,
          club: row.clubId,
          matchPosition: row.matchPositionCode,
        })),
        goals: (goalsByReport.get(report.id) ?? []).map((row) => ({
          id: row.id,
          appearance: row.appearanceId,
          meaning: typesById.get(row.goalTypeId)!.isOwnGoal ? 'OWN_GOAL' : 'ORDINARY',
        })),
      };
    });
    let rows: StandingRow[];
    let ranking: ReturnType<typeof calculateStandings> | undefined;
    let bases: SportingBasis[] = [];
    let frozenRankingBasis: unknown = null;
    if (!source.length)
      rows = clubs.map((club) => ({
        club: club.id,
        played: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        goalsFor: 0,
        goalsAgainst: 0,
        goalDifference: 0,
        points: 0n,
        rank: 1,
      }));
    else {
      const freeze = retainedFreeze;
      if (!freeze) throw new Error('Missing result freeze.');
      const rule = await context.db.regulationVersion.findUniqueOrThrow({
        where: { id: freeze.rankingRegulationVersionId },
        include: { rankingPriority: { orderBy: { position: 'asc' } } },
      });
      if (
        !hasCompleteRankingRules(rule, seasonId) ||
        !['EFFECTIVE', 'SUPERSEDED'].includes(rule.state)
      )
        throw new Error('Frozen ranking rule is incomplete.');
      const rules: FrozenRankingRules = {
        winPoints: rule.winPoints!,
        drawPoints: rule.drawPoints!,
        lossPoints: rule.lossPoints!,
        qualificationCount: rule.qualificationCount!,
        relegationCount: rule.relegationCount!,
        rankingPriority: rule.rankingPriority.map(
          (row) => row.criterionCode as 'POINTS' | 'GOAL_DIFFERENCE' | 'GOALS_FOR',
        ),
        allScheduledMatchesOfficial: matches.length === official.length,
      };
      frozenRankingBasis = {
        firstOfficialReportVersionId: freeze.firstOfficialReportVersionId,
        firstConfirmedAt: freeze.firstConfirmedAt,
        rankingRegulationVersionId: freeze.rankingRegulationVersionId,
        winPoints: rules.winPoints,
        drawPoints: rules.drawPoints,
        lossPoints: rules.lossPoints,
        qualificationCount: rules.qualificationCount,
        relegationCount: rules.relegationCount,
        rankingPriority: rules.rankingPriority,
      };
      rows = calculateStandings({ clubs, matches: source, rules }).rows;
      ranking = calculateStandings({ clubs, matches: source, rules, seasonEnd: true });
      bases = rankingBasis(ranking, source, rules);
    }
    const achievements = calculateAchievements(source);
    return {
      season,
      officialHistoryConsistent,
      basisDigest: contentDigest({
        schemaVersion: 1,
        reports: official.map((match) => ({
          matchId: match.id,
          reportVersionId: match.officialReportVersionId,
        })),
        ranking: frozenRankingBasis,
      }),
      rows,
      players: achievements.players,
      interpretation: {
        bases,
        seasonName: season.name,
        frozenRankingBasis,
        pendingScopes: ranking?.pendingScopes ?? [],
        originalGroups: ranking?.originalGroups ?? [],
        clubs,
        rows: (ranking?.rows ?? rows).map((row) => ({ ...row, points: row.points.toString() })),
        completeRegularSeason: ranking?.completeRegularSeason ?? false,
        consequentialTieGroups: ranking?.completeRegularSeason ? ranking.unresolvedGroups : [],
        achievements,
      },
      reportVersionIds: ids.sort(),
    };
  }

  async rebuildSeason(
    context: TransactionContext,
    seasonId: string,
    nextStatisticsRevision: bigint,
  ) {
    context.assertLockCoverage([{ kind: 'season', key: seasonId, mode: 'exclusive' }]);
    const source = await this.sources(context, seasonId);
    if (!source.officialHistoryConsistent)
      throw new Error('Official history has no current source');
    if (
      !source.reportVersionIds.length &&
      nextStatisticsRevision !== source.season.statisticsRevision
    )
      throw new Error('No official change can advance statistics.');
    if (
      nextStatisticsRevision < 0n ||
      nextStatisticsRevision < source.season.statisticsRevision ||
      nextStatisticsRevision > source.season.statisticsRevision + 1n
    )
      throw new Error('Invalid rebuild revision.');
    await context.db.clubSeasonStats.deleteMany({ where: { seasonId } });
    await context.db.playerSeasonStats.deleteMany({ where: { seasonId } });
    if (source.rows.length)
      await context.db.clubSeasonStats.createMany({
        data: source.rows.map((row) => ({
          seasonId,
          clubId: row.club,
          ...clubValues(row),
          points: row.points,
          sourceRevision: nextStatisticsRevision,
        })),
      });
    if (source.players.length)
      await context.db.playerSeasonStats.createMany({
        data: source.players.map(({ player, ...row }) => ({
          seasonId,
          playerId: player,
          ...row,
          sourceRevision: nextStatisticsRevision,
        })),
      });
    await context.db.season.update({
      where: { id: seasonId },
      data: {
        statisticsRevision: nextStatisticsRevision,
        statisticsBasisDigest: source.basisDigest,
      },
    });
    return {
      sourceRevision: String(nextStatisticsRevision),
      reportVersionIds: source.reportVersionIds,
    };
  }

  /** Recompute expected values from immutable current sources; revision equality alone is insufficient. */
  async inspect(
    context: StatisticsReadContext,
    seasonId: string,
    purpose: 'statistics' | 'report' = 'statistics',
  ) {
    const source = await this.sources(context, seasonId, purpose === 'report');
    const clubs = await context.db.clubSeasonStats.findMany({
      where: { seasonId },
      orderBy: { clubId: 'asc' },
    });
    const players = await context.db.playerSeasonStats.findMany({
      where: { seasonId },
      orderBy: { playerId: 'asc' },
    });
    const expectedClubs = source.rows
      .map((row) => ({ clubId: row.club, ...clubValues(row) }))
      .sort((a, b) => (a.clubId < b.clubId ? -1 : 1));
    const expectedPlayers = source.players
      .map(({ player, ...row }) => ({ playerId: player, ...row }))
      .sort((a, b) => (a.playerId < b.playerId ? -1 : 1));
    const actualClubs = clubs.map((row) => ({ clubId: row.clubId, ...clubValues(row) }));
    const actualPlayers = players.map((row) => ({
      playerId: row.playerId,
      goals: row.goals,
      cleanSheets: row.cleanSheets,
    }));
    const empty =
      source.officialHistoryConsistent &&
      source.reportVersionIds.length === 0 &&
      source.season.statisticsRevision === 0n &&
      source.season.statisticsBasisDigest === null &&
      clubs.length === 0 &&
      players.length === 0;
    const complete =
      source.officialHistoryConsistent &&
      (empty ||
        (source.season.statisticsBasisDigest === source.basisDigest &&
          clubs.every((row) => row.sourceRevision === source.season.statisticsRevision) &&
          players.every((row) => row.sourceRevision === source.season.statisticsRevision) &&
          JSON.stringify(expectedClubs) === JSON.stringify(actualClubs) &&
          JSON.stringify(expectedPlayers) === JSON.stringify(actualPlayers)));
    const visibleClubs = empty ? expectedClubs : actualClubs;
    const visiblePlayers = empty ? expectedPlayers : actualPlayers;
    return {
      statisticsRevision: String(source.season.statisticsRevision),
      reportVersionIds: source.reportVersionIds,
      clubIds: visibleClubs.map((row) => row.clubId),
      playerIds: visiblePlayers.map((row) => row.playerId),
      complete,
      clubs: visibleClubs,
      players: visiblePlayers,
      interpretation: source.interpretation,
    };
  }
}
