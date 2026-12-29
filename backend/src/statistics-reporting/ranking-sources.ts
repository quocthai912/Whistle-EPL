import type { Prisma } from '../generated/prisma/client';
import { isKnownRollback } from '../platform/database.service';
import { conflict } from '../identity-access/accounts.dto';
import type { TransactionContext, LockResource } from '../platform/transaction-context';
import type { SeasonStatistics } from './season-statistics.service';
import { scopeOf, sameScope, matchingBasis } from './ranking-basis';
import {
  caseDetails,
  exactVersion,
  json,
  ensureObligation,
  priorOrder,
  type Case,
} from './ranking-cases';
export async function rankingLocks(
  db: Prisma.TransactionClient,
  seasonId: string,
): Promise<LockResource[]> {
  const cases = await db.rankingResolutionCase.findMany({
    where: { seasonId, reviewStatus: { not: 'NO_LONGER_REQUIRED' } },
    select: { id: true, versions: { select: { id: true } } },
  });
  const summary = await db.seasonSummaryCase.findUnique({ where: { seasonId } });
  return [
    ...cases.flatMap((c) => [
      { kind: 'rankingResolutionCase' as const, key: c.id, mode: 'exclusive' as const },
      ...c.versions.map((v) => ({
        kind: 'rankingResolutionVersion' as const,
        key: v.id,
        mode: 'shared' as const,
      })),
    ]),
    ...(summary
      ? [{ kind: 'seasonSummaryCase' as const, key: summary.id, mode: 'exclusive' as const }]
      : []),
  ];
}

export async function sources(
  ctx: TransactionContext,
  statistics: SeasonStatistics,
  seasonId: string,
) {
  const source = await readSources(ctx, statistics, seasonId, false);
  if (!source) throw conflict('BASIS_CHANGED');
  return source;
}
export async function readSources(
  ctx: TransactionContext,
  statistics: SeasonStatistics,
  seasonId: string,
  allowRecovery = true,
) {
  const view = await statistics.inspect(ctx, seasonId, 'report').catch((error) => {
    if (!allowRecovery || isKnownRollback(error)) throw error;
    return undefined;
  });
  if (!view?.complete) return undefined;
  const cases = await ctx.db.rankingResolutionCase.findMany({
    where: { seasonId, reviewStatus: { not: 'NO_LONGER_REQUIRED' } },
    include: caseDetails,
    orderBy: { id: 'asc' },
  });
  const pending = await ctx.db.matchReportVersion.count({
    where: { seasonId, state: 'PENDING', baseOfficialReportVersionId: { not: null } },
  });
  const snapshot = {
    seasonId,
    statisticsRevision: view.statisticsRevision,
    officialReportVersionIds: view.reportVersionIds,
    rankingResolutionVersionIds: cases
      .flatMap((c) => (c.currentApprovedVersionId ? [c.currentApprovedVersionId] : []))
      .sort(),
    rules: view.interpretation.frozenRankingBasis,
  };
  const { bases, completeRegularSeason, rows } = view.interpretation;
  const clubs = view.interpretation.clubs.map(({ id, name }) => ({ id, name }));
  return { cases, snapshot, bases, completeRegularSeason, pending, rows, clubs };
}
export type Sources = Awaited<ReturnType<typeof sources>>;

/** Capture pre-order facts before UC19 moves the official pointer, then compare after rebuild. */
export async function prepareRankingRecheck(
  ctx: TransactionContext,
  statistics: SeasonStatistics,
  seasonId: string,
) {
  ctx.assertLockCoverage(await rankingLocks(ctx.db, seasonId));
  const active = await ctx.db.rankingResolutionCase.count({
    where: {
      seasonId,
      reviewStatus: { not: 'NO_LONGER_REQUIRED' },
      OR: [
        { currentApprovedVersionId: { not: null } },
        { reviewStatus: { in: ['NEEDS_REVIEW', 'PENDING_REVIEW'] } },
      ],
    },
  });
  if (!active) return async () => {};
  const before = await sources(ctx, statistics, seasonId);
  return async (correctionVersionId: string, actorId: string, createdAt: Date) => {
    const after = await sources(ctx, statistics, seasonId);
    const surviving = before.cases
      .flatMap((parent) => {
        if (!parent.currentApprovedVersionId) return [];
        const order = exactVersion(parent, parent.currentApprovedVersionId);
        return matchingBasis(after.bases, parent.obligation, order.sportingBasis) ? [order.id] : [];
      })
      .sort();
    after.snapshot.rankingResolutionVersionIds = surviving;
    const targets = [];
    for (const basis of after.bases)
      targets.push(await ensureObligation(ctx.db, seasonId, basis.scope));
    for (const parent of before.cases) {
      const applied = parent.currentApprovedVersionId;
      if (!applied && !suspended(parent)) continue;
      const order = applied ? exactVersion(parent, applied) : priorOrder(parent);
      if (
        !order ||
        order.state !== 'APPROVED' ||
        order.kind !== 'ORDER' ||
        !after.completeRegularSeason
      )
        throw conflict('BASIS_CHANGED');
      const scope = scopeOf(parent.obligation);
      const find = (source: Sources) => source.bases.find((b) => sameScope(b.scope, scope));
      const previous = applied
          ? matchingBasis(before.bases, scope, order.sportingBasis)
          : find(before),
        current = find(after);
      if (applied && !previous) throw conflict('BASIS_CHANGED');
      const retain = surviving.includes(order.id);
      const affected = targets.filter(
        (t) =>
          t.clubIds.some((c) => scope.clubIds.includes(c)) ||
          t.positions.some((p) => scope.positions.includes(p)) ||
          t.stakes.some((s) => scope.stakes.includes(s)),
      );
      const comparison = await ctx.db.rankingRecheck.create({
        data: {
          seasonId,
          approvedVersionId: order.id,
          correctionVersionId,
          actorId,
          createdAt,
          oldReferences: json(before.snapshot),
          newReferences: json(after.snapshot),
          beforeFacts: json(previous ?? { rows: before.rows, groups: before.bases }),
          afterFacts: json(current ?? { rows: after.rows, groups: after.bases }),
          outcome: retain ? 'UNCHANGED' : 'NEEDS_REVIEW',
        },
      });
      for (const target of affected)
        await ctx.db.rankingScopeLink.create({
          data: { seasonId, recheckId: comparison.id, obligationId: target.id },
        });
      if (applied && !retain) {
        await ctx.db.rankingResolutionCase.update({
          where: { id: parent.id },
          data: {
            reviewStatus: 'NEEDS_REVIEW',
            updatedAt: createdAt,
            currentApprovedVersionId: null,
            revision: { increment: 1 },
          },
        });
        await ctx.db.season.update({
          where: { id: seasonId },
          data: { rankingRevision: { increment: 1 } },
        });
      }
    }
  };
}
export function suspended(parent: Case) {
  return parent.reviewStatus === 'NEEDS_REVIEW' || parent.reviewStatus === 'PENDING_REVIEW';
}
