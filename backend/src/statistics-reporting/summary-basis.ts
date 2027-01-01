import type { LockResource, TransactionContext } from '../platform/transaction-context';
import { matchesEffectiveSummaryBasis } from './summary-snapshot';

export type EffectiveSummaryRankingCase = Readonly<{
  id: string;
  reviewStatus: string;
  currentApprovedVersionId: string | null;
}>;

export type EffectiveSummaryBasis = Readonly<{
  expectedRegulationVersionId: string | null;
  officialReportVersionIds: readonly (string | null | undefined)[];
  rankingCases: readonly EffectiveSummaryRankingCase[];
  effectiveRankingIds: readonly string[];
}>;

function uniqueSortedIds(ids: readonly (string | null | undefined)[]): string[] {
  return [
    ...new Set(
      ids.filter((id): id is string => typeof id === 'string').map((id) => id.toLowerCase()),
    ),
  ].sort();
}

/**
 * Shared read helper for effective summary basis within the caller's existing transaction.
 * Never opens an independent transaction.
 */
export async function loadEffectiveSummaryBasis(
  context: TransactionContext,
  seasonId: string,
  currentRegulationVersionId: string | null,
  options: { assertRankingLocks?: boolean } = {},
): Promise<EffectiveSummaryBasis> {
  context.assertLockCoverage([{ kind: 'season', key: seasonId, mode: 'shared' }]);
  const [officialMatches, freeze, rankingCases] = await Promise.all([
    context.db.match.findMany({
      where: { seasonId, officialReportVersionId: { not: null } },
      select: { officialReportVersionId: true },
    }),
    context.db.seasonResultFreeze.findUnique({
      where: { seasonId },
      select: { rankingRegulationVersionId: true },
    }),
    context.db.rankingResolutionCase.findMany({
      where: { seasonId, reviewStatus: { not: 'NO_LONGER_REQUIRED' } },
      select: { id: true, reviewStatus: true, currentApprovedVersionId: true },
      orderBy: { id: 'asc' },
    }),
  ]);

  if (options.assertRankingLocks && rankingCases.length) {
    const rankingLocks: LockResource[] = rankingCases.flatMap((rc) => [
      { kind: 'rankingResolutionCase' as const, key: rc.id, mode: 'shared' as const },
      ...(rc.currentApprovedVersionId
        ? [
            {
              kind: 'rankingResolutionVersion' as const,
              key: rc.currentApprovedVersionId,
              mode: 'shared' as const,
            },
          ]
        : []),
    ]);
    context.assertLockCoverage(rankingLocks);
  }

  return {
    expectedRegulationVersionId: freeze?.rankingRegulationVersionId ?? currentRegulationVersionId,
    officialReportVersionIds: officialMatches.map((row) => row.officialReportVersionId),
    rankingCases,
    effectiveRankingIds: uniqueSortedIds(
      rankingCases
        .filter((rc) => rc.reviewStatus === 'CLEAR' && rc.currentApprovedVersionId)
        .map((rc) => rc.currentApprovedVersionId),
    ),
  };
}

/** Strict comparison of a stored summary version against the loaded effective basis. */
export function matchesCurrentSummaryVersionBasis(
  version: {
    reportDate: Date | null;
    basisStatisticsRevision: bigint | null;
    sourceSnapshot: unknown;
  },
  currentStatisticsRevision: bigint,
  effectiveBasis: EffectiveSummaryBasis,
): boolean {
  return matchesEffectiveSummaryBasis({
    snapshot: version.sourceSnapshot,
    reportDate: version.reportDate,
    basisStatisticsRevision: version.basisStatisticsRevision,
    currentStatisticsRevision,
    expectedRegulationVersionId: effectiveBasis.expectedRegulationVersionId,
    officialReportVersionIds: effectiveBasis.officialReportVersionIds,
    rankingCases: effectiveBasis.rankingCases,
  });
}
