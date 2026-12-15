import type { TransactionContext } from '../platform/transaction-context';
import { contentDigest } from '../platform/content-digest';
import {
  calculateStandings,
  type StandingRow,
  type FrozenRankingRules,
} from './standings-calculation';
import { calculateAchievements, type AchievementReport } from './achievement-calculation';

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
  private async sources(context: TransactionContext, seasonId: string) {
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
      const freeze = await context.db.seasonResultFreeze.findUniqueOrThrow({ where: { seasonId } });
      const rule = await context.db.regulationVersion.findUniqueOrThrow({
        where: { id: freeze.rankingRegulationVersionId },
        include: { rankingPriority: { orderBy: { position: 'asc' } } },
      });
      if (
        [
          rule.winPoints,
          rule.drawPoints,
          rule.lossPoints,
          rule.qualificationCount,
          rule.relegationCount,
        ].some((value) => value === null)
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
  async inspect(context: TransactionContext, seasonId: string) {
    const source = await this.sources(context, seasonId);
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
