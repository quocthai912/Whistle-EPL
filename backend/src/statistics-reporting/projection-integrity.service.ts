import type { TransactionContext } from '../platform/transaction-context';
import { ApplicationError } from '../platform/application-error';
import { isKnownRollback } from '../platform/database.service';
import { SeasonStatistics, type StatisticsReadContext } from './season-statistics.service';

/** Controlled recovery Interface; the admitted caller owns locking and commit. No HTTP writer. */
export class ProjectionIntegrityService {
  constructor(private readonly statistics: SeasonStatistics) {}

  async verify(context: StatisticsReadContext, seasonId: string) {
    let view;
    try {
      view = await this.statistics.inspect(context, seasonId);
    } catch (error) {
      if (isKnownRollback(error)) throw error;
      throw this.unavailable();
    }
    if (!view.complete) throw this.unavailable();
    return view;
  }

  async rebuild(context: TransactionContext, seasonId: string, expectedStatisticsRevision: string) {
    context.assertLockCoverage([{ kind: 'season', key: seasonId, mode: 'exclusive' }]);
    const season = await context.db.season.findUniqueOrThrow({ where: { id: seasonId } });
    if (season.statisticsRevision.toString() !== expectedStatisticsRevision)
      throw new ApplicationError(409, 'BASIS_CHANGED', 'Nguồn thống kê đã thay đổi.');
    await this.statistics.rebuildSeason(context, seasonId, season.statisticsRevision);
    return this.verify(context, seasonId);
  }

  private unavailable() {
    return new ApplicationError(
      503,
      'DEPENDENCY_UNAVAILABLE',
      'Nguồn thống kê chưa được xác minh. Vui lòng thử lại sau.',
    );
  }
}
