import { SeasonStatistics } from './season-statistics.service';
import type {
  DependencyModuleRegistration,
  DependencyProvider,
} from '../season-regulations/season-dependencies.port';

export const seasonProjectionsProvider: DependencyProvider<'seasonProjections'> = {
  async discoverLocks(_db, request) {
    return [{ kind: 'season', key: request.seasonId, mode: 'shared' }];
  },
  async read(context, request) {
    context.assertLockCoverage([{ kind: 'season', key: request.seasonId, mode: 'shared' }]);
    const view = await new SeasonStatistics().inspect(context, request.seasonId);
    const facts = {
      statisticsRevision: view.statisticsRevision,
      reportVersionIds: view.reportVersionIds,
      clubIds: view.clubIds,
      playerIds: view.playerIds,
      complete: view.complete,
    };
    return {
      facts,
      basis: {
        owner: 'statistics-reporting',
        sourceRevision: facts.statisticsRevision,
        references: [
          ...new Set([...facts.reportVersionIds, ...facts.clubIds, ...facts.playerIds]),
        ].sort(),
      },
    };
  },
};
export const statisticsDependencyModule: DependencyModuleRegistration = {
  writer: 'statistics-reporting',
  capabilities: ['seasonProjections'],
  providers: { seasonProjections: seasonProjectionsProvider },
};
