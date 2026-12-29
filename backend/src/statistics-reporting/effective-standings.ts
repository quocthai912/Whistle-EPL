import { contentDigest } from '../platform/content-digest';
import { matchingBasis } from './ranking-basis';
import type { SeasonStatistics, StatisticsReadContext } from './season-statistics.service';

type Interpretation = Awaited<ReturnType<SeasonStatistics['inspect']>>['interpretation'];

/** Apply only verified orders to the common pre-playoff view. Never mutate regular totals. */
export async function effectiveStandings(
  context: StatisticsReadContext,
  seasonId: string,
  view: Interpretation,
) {
  const rows = [...view.rows];
  const orders = await context.db.rankingResolutionCase.findMany({
    where: { seasonId, currentApprovedVersionId: { not: null } },
    select: {
      obligation: true,
      reviewStatus: true,
      currentApproved: {
        select: {
          id: true,
          kind: true,
          state: true,
          sportingBasis: true,
          clubs: {
            orderBy: { resolvedOrder: 'asc' },
            select: { clubId: true, resolvedOrder: true, affectedPosition: true },
          },
        },
      },
    },
    orderBy: { id: 'asc' },
  });
  const resolved = new Set<number>();
  const rankingResolutionVersionIds = [];
  for (const { obligation, currentApproved: order, reviewStatus } of orders) {
    const basis = order && matchingBasis(view.bases, obligation, order.sportingBasis);
    if (
      !basis ||
      !order ||
      order.kind !== 'ORDER' ||
      order.state !== 'APPROVED' ||
      reviewStatus !== 'CLEAR' ||
      contentDigest(order.clubs.map((c) => c.clubId).sort()) !== contentDigest(basis.scope.clubIds)
    )
      throw new Error('Invalid applicable playoff order');
    resolved.add(obligation.positions[0]);
    rankingResolutionVersionIds.push(order.id);
    order.clubs.forEach(({ clubId, resolvedOrder, affectedPosition }, i) => {
      const row = view.rows.find((r) => r.club === clubId);
      if (
        !row ||
        resolvedOrder !== i + 1 ||
        affectedPosition !== obligation.positions[i] ||
        row.rank !== obligation.positions[0]
      )
        throw new Error('Invalid playoff assignment');
      rows[affectedPosition - 1] = { ...row, rank: affectedPosition };
    });
  }
  const pendingScopes = view.pendingScopes.filter((scope) => !resolved.has(scope.first));
  return {
    ...view,
    rows,
    pendingScopes,
    consequentialTieGroups: pendingScopes.map((s) => s.clubs),
    rankingResolutionVersionIds: rankingResolutionVersionIds.sort(),
  };
}
