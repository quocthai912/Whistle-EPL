import { SeasonStatistics } from './season-statistics.service';
import type { LockResource, TransactionContext } from '../platform/transaction-context';
import type {
  ClosingRequestKind,
  DependencyModuleRegistration,
  DependencyProvider,
  SeasonSummarySourceSnapshot,
} from '../season-regulations/season-dependencies.port';
import {
  regulationsClosingFactsProvider,
  validSummarySnapshot,
} from '../season-regulations/season-dependencies.service';
import { resultsClosingFactsProvider } from '../match-results/results-dependency-facts';
import { registrationClosingFactsProvider } from '../registry-registration/registration-dependency-facts';
import { schedulingPendingWorkProvider } from '../scheduling/scheduling-dependency-facts';
import { loadEffectiveSummaryBasis, matchesCurrentSummaryVersionBasis } from './summary-basis';

function uniqueSortedIds(ids: readonly (string | null | undefined)[]): string[] {
  return [
    ...new Set(
      ids.filter((id): id is string => typeof id === 'string').map((id) => id.toLowerCase()),
    ),
  ].sort();
}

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
    const [summaryCase, rankingCases] = await Promise.all([
      db.seasonSummaryCase.findUnique({
        where: { seasonId: request.seasonId },
        select: { id: true, currentConfirmedVersionId: true },
      }),
      db.rankingResolutionCase.findMany({
        where: { seasonId: request.seasonId, reviewStatus: { not: 'NO_LONGER_REQUIRED' } },
        select: { id: true, currentApprovedVersionId: true },
      }),
    ]);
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
    for (const rc of rankingCases) {
      locks.push({ kind: 'rankingResolutionCase', key: rc.id, mode: 'shared' });
      if (rc.currentApprovedVersionId)
        locks.push({
          kind: 'rankingResolutionVersion',
          key: rc.currentApprovedVersionId,
          mode: 'shared',
        });
    }
    return locks;
  },
  async read(context, request) {
    context.assertLockCoverage([{ kind: 'season', key: request.seasonId, mode: 'shared' }]);
    const [season, summaryCase] = await Promise.all([
      context.db.season.findUnique({
        where: { id: request.seasonId },
        select: {
          statisticsRevision: true,
          resultReviewRevision: true,
          rankingRevision: true,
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
              reportDate: true,
              basisStatisticsRevision: true,
              sourceSnapshot: true,
            },
          },
        },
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
    const effectiveBasis = await loadEffectiveSummaryBasis(
      context,
      request.seasonId,
      season.currentRegulationVersionId,
      { assertRankingLocks: true },
    );
    if (summaryCase?.currentConfirmedVersionId && !summaryCase.currentConfirmedVersion)
      throw new Error('Season summary pointer is unavailable.');

    const currentVersion = summaryCase?.currentConfirmedVersion ?? null;
    const sourceSnapshotValue = currentVersion?.sourceSnapshot ?? null;
    const validSnapshot = validSummarySnapshot(sourceSnapshotValue);
    const sourceSnapshot = sourceSnapshotValue as SeasonSummarySourceSnapshot | null;
    const basisChanged =
      !!currentVersion &&
      !matchesCurrentSummaryVersionBasis(currentVersion, season.statisticsRevision, effectiveBasis);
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
    const references = uniqueSortedIds([
      summaryCase?.id,
      currentVersion?.id,
      ...snapshotRefs,
      ...effectiveBasis.effectiveRankingIds,
    ]);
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
        sourceRevision: `${season.statisticsRevision}:${season.resultReviewRevision}:${season.rankingRevision}:${summaryCase?.revision ?? 0n}:${currentVersion?.revision ?? 0n}`,
        references,
      },
    };
  },
};

async function completeClosingCoverage(context: TransactionContext, seasonId: string) {
  // An outstanding result is already a known blocker. Only a candidate for
  // closure needs validation of the full published draw and projections.
  const outstanding = await context.db.match.findFirst({
    where: { seasonId, officialReportVersionId: null },
    select: { id: true },
  });
  if (outstanding) return false;
  const view = await new SeasonStatistics().inspect(context, seasonId, 'report');
  if (!view.complete) throw new Error('Season statistics projection is unavailable.');
  return view.reportVersionIds.length > 0 && view.interpretation.completeRegularSeason;
}

export const seasonClosingReadinessProvider: DependencyProvider<'seasonClosingReadiness'> = {
  async discoverLocks(db, request) {
    const [
      summaryLocks,
      regLocks,
      schedLocks,
      resultLocks,
      regulationLocks,
      submittedRankings,
      openRankingReviews,
      submittedSummaries,
    ] = await Promise.all([
      seasonSummaryProvider.discoverLocks(db, { seasonId: request.seasonId }),
      registrationClosingFactsProvider.discoverLocks(db, { seasonId: request.seasonId }),
      schedulingPendingWorkProvider.discoverLocks(db, { seasonId: request.seasonId }),
      resultsClosingFactsProvider.discoverLocks(db, { seasonId: request.seasonId }),
      regulationsClosingFactsProvider.discoverLocks(db, request),
      db.rankingResolutionVersion.findMany({
        where: { seasonId: request.seasonId, state: 'SUBMITTED' },
        select: { id: true, caseId: true },
      }),
      db.rankingResolutionCase.findMany({
        where: {
          seasonId: request.seasonId,
          reviewStatus: { in: ['NEEDS_REVIEW', 'PENDING_REVIEW'] },
        },
        select: { id: true },
      }),
      db.seasonSummaryVersion.findMany({
        where: { seasonId: request.seasonId, state: 'SUBMITTED' },
        select: { id: true },
      }),
    ]);
    return [
      ...summaryLocks,
      ...regLocks,
      ...schedLocks,
      ...resultLocks,
      ...regulationLocks,
      ...submittedRankings.flatMap((r) => [
        { kind: 'rankingResolutionCase' as const, key: r.caseId, mode: 'shared' as const },
        { kind: 'rankingResolutionVersion' as const, key: r.id, mode: 'shared' as const },
      ]),
      ...openRankingReviews.map((r) => ({
        kind: 'rankingResolutionCase' as const,
        key: r.id,
        mode: 'shared' as const,
      })),
      ...submittedSummaries.map((r) => ({
        kind: 'seasonSummaryVersion' as const,
        key: r.id,
        mode: 'shared' as const,
      })),
    ];
  },

  async read(context, request) {
    const excludeId = request.excludeLifecycleRequestId?.toLowerCase();
    context.assertLockCoverage(await this.discoverLocks(context.db, request));
    const [
      season,
      summary,
      registration,
      scheduling,
      results,
      regulations,
      submittedRankings,
      openRankingReviews,
      submittedSummaries,
    ] = await Promise.all([
      context.db.season.findUniqueOrThrow({
        where: { id: request.seasonId },
        select: { statisticsRevision: true, resultReviewRevision: true, rankingRevision: true },
      }),
      seasonSummaryProvider.read(context, { seasonId: request.seasonId }),
      registrationClosingFactsProvider.read(context, { seasonId: request.seasonId }),
      schedulingPendingWorkProvider.read(context, { seasonId: request.seasonId }),
      resultsClosingFactsProvider.read(context, { seasonId: request.seasonId }),
      regulationsClosingFactsProvider.read(context, request),
      context.db.rankingResolutionVersion.findMany({
        where: { seasonId: request.seasonId, state: 'SUBMITTED' },
        select: { id: true, caseId: true, revision: true },
        orderBy: { id: 'asc' },
      }),
      context.db.rankingResolutionCase.findMany({
        where: {
          seasonId: request.seasonId,
          reviewStatus: { in: ['NEEDS_REVIEW', 'PENDING_REVIEW'] },
        },
        select: { id: true, revision: true },
        orderBy: { id: 'asc' },
      }),
      context.db.seasonSummaryVersion.findMany({
        where: { seasonId: request.seasonId, state: 'SUBMITTED' },
        select: { id: true, revision: true },
        orderBy: { id: 'asc' },
      }),
    ]);

    const confirmedVersion = summary.facts.currentConfirmedVersionId
      ? await context.db.seasonSummaryVersion.findUnique({
          where: { id: summary.facts.currentConfirmedVersionId },
          select: { revision: true },
        })
      : null;

    // Closing requires a complete published draw even for matching legacy IDs.
    // Keep this derived check separate from the persisted reconfirmation flag.
    let closingSummary = summary.facts;
    if (
      confirmedVersion &&
      !closingSummary.needsReconfirmation &&
      !(await completeClosingCoverage(context, request.seasonId))
    ) {
      closingSummary = { ...closingSummary, needsReconfirmation: true };
    }
    const unresolvedRequests: { kind: ClosingRequestKind; id: string }[] = [
      ...regulations.unresolvedRequests,
      ...registration.pendingRequests,
      ...scheduling.facts.pendingRequests,
      ...results.pendingRequests,
      ...submittedRankings.map((r) => ({ kind: 'RANKING_RESOLUTION' as const, id: r.caseId })),
      ...openRankingReviews.map((r) => ({ kind: 'RANKING_REVIEW' as const, id: r.id })),
      // FR-033: unsubmitted successor Drafts are excluded from pending requests.
      ...submittedSummaries.map((r) => ({ kind: 'SEASON_SUMMARY' as const, id: r.id })),
    ];
    const waitingEffects = [...regulations.waitingEffects, ...registration.waitingEffects];
    // Exclude summaryCase.revision so creating an unsubmitted successor Draft cannot
    // invalidate an already-submitted CLOSE request before the submit/close race resolves.
    const sourceRevision = [
      `s:${season.statisticsRevision}`,
      `rr:${season.resultReviewRevision}`,
      `rk:${season.rankingRevision}`,
      `cv:${summary.facts.currentConfirmedVersionId ?? 'none'}:${confirmedVersion?.revision ?? 0n}`,
      `fl:${closingSummary.needsReconfirmation ? 1 : 0}:${closingSummary.needsEligibilityReview ? 1 : 0}`,
      regulations.sourceRevision,
      `rkp:${submittedRankings.map((r) => `${r.id}:${r.revision}`).join(',')}|${openRankingReviews.map((r) => `${r.id}:${r.revision}`).join(',')}`,
      `smp:${submittedSummaries.map((r) => `${r.id}:${r.revision}`).join(',')}`,
      `rg:${registration.sourceRevision}`,
      `sc:${scheduling.basis.sourceRevision}`,
      `rs:${results.sourceRevision}`,
    ].join(';');

    const references = uniqueSortedIds([
      ...summary.basis.references,
      ...registration.references,
      ...scheduling.basis.references,
      ...results.references,
      ...regulations.references,
      ...submittedRankings.flatMap((r) => [r.caseId, r.id]),
      ...openRankingReviews.map((r) => r.id),
      ...submittedSummaries.map((r) => r.id),
    ]).filter((id) => !excludeId || id !== excludeId);

    return {
      facts: {
        summary: closingSummary,
        unresolvedRequests,
        waitingEffects,
        playingIntervals: registration.playingIntervals,
        unresolvedFuturePlans: registration.unresolvedFuturePlans,
      },
      basis: {
        owner: 'statistics-reporting',
        sourceRevision,
        references,
      },
    };
  },
};

export const statisticsDependencyModule: DependencyModuleRegistration = {
  writer: 'statistics-reporting',
  capabilities: ['seasonProjections', 'seasonSummary', 'seasonClosingReadiness'],
  providers: {
    seasonProjections: seasonProjectionsProvider,
    seasonSummary: seasonSummaryProvider,
    seasonClosingReadiness: seasonClosingReadinessProvider,
  },
};
