import { SeasonStatistics } from './season-statistics.service';
import type { LockResource } from '../platform/transaction-context';
import type {
  DependencyModuleRegistration,
  DependencyProvider,
  SeasonSummarySourceSnapshot,
} from '../season-regulations/season-dependencies.port';
import { validSummarySnapshot } from '../season-regulations/season-dependencies.service';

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

/**
 * Statistics-owned stored summary reader: preserves historical confirmed snapshots verbatim,
 * surfaces genuine official-source and eligibility-hold freshness, and never advertises UC22.
 */
export const seasonSummaryProvider: DependencyProvider<'seasonSummary'> = {
  async discoverLocks(db, request) {
    const summaryCase = await db.seasonSummaryCase.findUnique({
      where: { seasonId: request.seasonId },
      select: { id: true, currentConfirmedVersionId: true },
    });
    const locks: LockResource[] = [{ kind: 'season', key: request.seasonId, mode: 'shared' }];
    if (summaryCase) {
      locks.push({ kind: 'seasonSummaryCase', key: summaryCase.id, mode: 'shared' });
      if (summaryCase.currentConfirmedVersionId)
        locks.push({
          kind: 'seasonSummaryVersion',
          key: summaryCase.currentConfirmedVersionId,
          mode: 'shared',
        });
    }
    return locks;
  },
  async read(context, request) {
    context.assertLockCoverage([{ kind: 'season', key: request.seasonId, mode: 'shared' }]);
    const [season, summaryCase, officialMatches] = await Promise.all([
      context.db.season.findUnique({
        where: { id: request.seasonId },
        select: {
          statisticsRevision: true,
          resultReviewRevision: true,
          currentRegulationVersionId: true,
        },
      }),
      context.db.seasonSummaryCase.findUnique({
        where: { seasonId: request.seasonId },
        select: {
          id: true,
          revision: true,
          currentConfirmedVersionId: true,
          needsReconfirmation: true,
          needsEligibilityReview: true,
          currentConfirmedVersion: {
            select: {
              id: true,
              revision: true,
              state: true,
              basisStatisticsRevision: true,
              sourceSnapshot: true,
            },
          },
        },
      }),
      context.db.match.findMany({
        where: { seasonId: request.seasonId, officialReportVersionId: { not: null } },
        select: { officialReportVersionId: true },
      }),
    ]);
    if (!season) throw new Error('Season summary source is unavailable.');
    if (summaryCase) {
      context.assertLockCoverage([
        { kind: 'seasonSummaryCase', key: summaryCase.id, mode: 'shared' },
        ...(summaryCase.currentConfirmedVersionId
          ? [
              {
                kind: 'seasonSummaryVersion' as const,
                key: summaryCase.currentConfirmedVersionId,
                mode: 'shared' as const,
              },
            ]
          : []),
      ]);
    }
    if (summaryCase?.currentConfirmedVersionId && !summaryCase.currentConfirmedVersion)
      throw new Error('Season summary pointer is unavailable.');

    const currentVersion = summaryCase?.currentConfirmedVersion ?? null;
    const sourceSnapshotValue = currentVersion?.sourceSnapshot ?? null;
    const validSnapshot = validSummarySnapshot(sourceSnapshotValue);
    const sourceSnapshot = sourceSnapshotValue as SeasonSummarySourceSnapshot | null;
    const currentOfficialIds = officialMatches.map((row) => row.officialReportVersionId!).sort();
    const basisChanged =
      !!currentVersion &&
      (!validSnapshot ||
        currentVersion.basisStatisticsRevision !== season.statisticsRevision ||
        sourceSnapshotValue.basis.regulationVersionId !== season.currentRegulationVersionId ||
        JSON.stringify([...sourceSnapshotValue.basis.officialReportVersionIds].sort()) !==
          JSON.stringify(currentOfficialIds));
    const openHolds = summaryCase
      ? await context.db.seasonSummaryEligibilityHold.count({
          where: { summaryCaseId: summaryCase.id, releasedAt: null },
        })
      : 0;
    const snapshotRefs = validSnapshot
      ? [
          sourceSnapshotValue.basis.regulationVersionId,
          ...sourceSnapshotValue.basis.officialReportVersionIds,
          ...sourceSnapshotValue.basis.rankingResolutionVersionIds,
        ]
      : [];
    const references = [
      ...new Set(
        [summaryCase?.id, currentVersion?.id, ...snapshotRefs].filter(
          (id): id is string => typeof id === 'string',
        ),
      ),
    ].sort();
    return {
      facts: {
        caseExists: summaryCase !== null,
        caseId: summaryCase?.id ?? null,
        currentConfirmedVersionId: summaryCase?.currentConfirmedVersionId ?? null,
        currentVersionState: currentVersion?.state ?? null,
        currentStatisticsRevision: season.statisticsRevision.toString(),
        basisStatisticsRevision: currentVersion?.basisStatisticsRevision?.toString() ?? null,
        sourceSnapshot: sourceSnapshot ?? null,
        needsReconfirmation: (summaryCase?.needsReconfirmation ?? false) || basisChanged,
        needsEligibilityReview: (summaryCase?.needsEligibilityReview ?? false) || openHolds > 0,
      },
      basis: {
        owner: 'statistics-reporting',
        sourceRevision: `${season.statisticsRevision}:${season.resultReviewRevision}:${summaryCase?.revision ?? 0n}:${currentVersion?.revision ?? 0n}`,
        references,
      },
    };
  },
};

// UC22 seasonClosingReadiness remains deliberately deferred until PHASE 7.
export const statisticsDependencyModule: DependencyModuleRegistration = {
  writer: 'statistics-reporting',
  capabilities: ['seasonProjections', 'seasonSummary'],
  providers: {
    seasonProjections: seasonProjectionsProvider,
    seasonSummary: seasonSummaryProvider,
  },
};
