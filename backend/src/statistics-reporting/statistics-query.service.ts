import type { Request } from 'express';
import { effectiveStandings } from './effective-standings';
import { HttpBusinessExecutionAdapter } from '../platform/http-business-execution';
import { requireReportReader } from '../match-results/report-projection';
import { invalid } from '../identity-access/accounts.dto';
import { SeasonStatistics, type StatisticsReadContext } from './season-statistics.service';
import { ProjectionIntegrityService } from './projection-integrity.service';

/** One seasonal read lock covers official pointers, rules and projections for every consumer. */
export class StatisticsQueryService {
  constructor(
    private readonly execution: HttpBusinessExecutionAdapter,
    private readonly statistics: SeasonStatistics,
  ) {}

  read(request: Request, seasonId: string, query: Record<string, unknown>) {
    if (Object.keys(query).length) throw invalid();
    return this.execution.read(
      request,
      {
        locks: [{ kind: 'season', key: seasonId, mode: 'shared' }],
        authorize: (context, accountId) => requireReportReader(context, accountId, seasonId),
      },
      (context) => this.snapshot(context, seasonId),
    );
  }

  /** Verified scoring-only projection for public player lookup; unaffected by playoff orders. */
  async scoringSnapshot(context: StatisticsReadContext, seasonId: string) {
    context.assertLockCoverage([{ kind: 'season', key: seasonId, mode: 'shared' }]);
    const view = await new ProjectionIntegrityService(this.statistics).verify(context, seasonId);
    return {
      currentOfficialReportVersionIds: view.reportVersionIds,
      playerRows: view.players.map((row) => ({
        playerId: row.playerId,
        goals: row.goals,
        clubContributions: view.interpretation.achievements.byClub
          .filter((c) => c.player === row.playerId)
          .map((c) => ({
            clubId: c.club,
            goals: c.goals,
            cleanSheets: c.cleanSheets,
          })),
      })),
    };
  }

  /** Authorized owning callers reuse this interpretation inside their admitted transaction. */
  async snapshot(context: StatisticsReadContext, seasonId: string) {
    context.assertLockCoverage([{ kind: 'season', key: seasonId, mode: 'shared' }]);
    const view = await new ProjectionIntegrityService(this.statistics).verify(context, seasonId);
    const meaning = await effectiveStandings(context, seasonId, view.interpretation);
    const players = await context.db.player.findMany({
      where: { id: { in: view.playerIds } },
      select: { id: true, code: true, fullName: true },
    });
    const clubById = new Map(meaning.clubs.map((club) => [club.id, club]));
    const clubRows = meaning.rows.map(({ club, points, ...row }) => ({
      ...row,
      clubId: club,
      club: clubById.get(club)!,
      points: points.toString(),
    }));
    const playerRows = view.players.map((row) => ({
      ...row,
      player: players.find((player) => player.id === row.playerId)!,
      clubContributions: meaning.achievements.byClub
        .filter((c) => c.player === row.playerId)
        .map((c) => ({
          clubId: c.club,
          club: clubById.get(c.club)!,
          goals: c.goals,
          cleanSheets: c.cleanSheets,
        })),
    }));
    const ranks = [...new Set(clubRows.map((row) => row.rank))];
    return {
      seasonId,
      freshness: 'CURRENT',
      statisticsRevision: view.statisticsRevision,
      currentOfficialReportVersionIds: view.reportVersionIds,
      completeRegularSeason: meaning.completeRegularSeason,
      clubRows,
      playerRows,
      standingGroups: ranks.map((rank) => ({
        rank,
        clubIds: clubRows.filter((row) => row.rank === rank).map((row) => row.clubId),
      })),
      consequentialTieGroups: meaning.consequentialTieGroups,
      positiveScoringLeaders: meaning.achievements.topScorers,
      positiveCleanSheetLeaders: meaning.achievements.goldenGloves,
      leadersTruncated: false,
      rankingResolutionStatus: meaning.consequentialTieGroups.length
        ? 'UNRESOLVED'
        : meaning.rankingResolutionVersionIds.length
          ? 'RESOLVED'
          : 'NOT_REQUIRED',
    };
  }
}
