import type { Prisma } from '../generated/prisma/client';
import { missing, invalid } from '../identity-access/accounts.dto';
import { scopeOf, type Scope } from './ranking-basis';
import type { ReportFacts } from './report-command.service';
import { id, permutation, text, freshEvidence, type Fields } from './ranking-input';
import { currentVietnamDateIso } from '../platform/vietnam-date';

export const caseDetails = {
  obligation: true,
  versions: {
    orderBy: { versionNumber: 'desc' },
    include: {
      preparer: { select: { fullName: true } },
      decider: { select: { fullName: true } },
      editors: { orderBy: { accountId: 'asc' } },
      clubs: { orderBy: { resolvedOrder: 'asc' } },
      cancellation: true,
      rechecks: {
        orderBy: { createdAt: 'asc' },
        include: { links: { include: { obligation: true } } },
      },
    },
  },
} satisfies Prisma.RankingResolutionCaseInclude;
export type Case = Prisma.RankingResolutionCaseGetPayload<{ include: typeof caseDetails }>;
export type Version = Case['versions'][number];
export function exactVersion(parent: Case | undefined, versionId: string) {
  const v = parent?.versions.find((v) => v.id === versionId);
  if (!v) throw missing();
  return v;
}
export function facts(seasonId: string, parent?: Case, v?: Version): ReportFacts {
  return {
    seasonId,
    caseId: parent?.id,
    versionId: v?.id,
    revision: v?.revision ?? parent?.revision ?? 0n,
    state: v?.state ?? parent?.reviewStatus ?? 'NEW',
    sourceId: v?.id ?? parent?.id ?? seasonId,
    preparedBy: v?.preparedBy ?? '',
    editors: v?.editors.map((e) => e.accountId) ?? [],
  };
}
export function content(v: Version) {
  return {
    kind: v.kind,
    reason: v.reason,
    predecessorVersionId: v.predecessorVersionId,
    priorDecisionVersionId: v.priorDecisionVersionId,
    ...(v.kind === 'ORDER'
      ? {
          orderedClubIds: v.clubs.map((c) => c.clubId),
          playedOn: v.playedOn?.toISOString().slice(0, 10),
          playoffSummary: v.playoffSummary,
          originalReference: v.originalReference,
          evidenceMode: v.evidenceMode,
          originalEvidenceVersionId: v.originalEvidenceVersionId,
          basisDifferences: v.basisDifferences,
          applicabilityFinding: v.applicabilityFinding,
        }
      : { correctionVersionId: v.correctionVersionId, comparisonId: v.comparisonId }),
  };
}
export function priorOrder(parent: Case) {
  return parent.versions.find((v) => v.kind === 'ORDER' && v.state === 'APPROVED');
}
export function live(parent?: Case) {
  return parent?.versions.find((v) => v.state === 'DRAFT' || v.state === 'SUBMITTED');
}
export async function ensureObligation(
  db: Prisma.TransactionClient,
  seasonId: string,
  scope: Scope,
) {
  const data = { seasonId, ...scopeOf(scope) };
  return (
    (await db.rankingObligation.findFirst({
      where: {
        seasonId,
        clubIds: { equals: data.clubIds },
        positions: { equals: data.positions },
        stakes: { equals: data.stakes },
      },
    })) ?? db.rankingObligation.create({ data })
  );
}
export function json(value: unknown): Prisma.InputJsonObject {
  return JSON.parse(JSON.stringify(value));
}

type DraftInput = {
  seasonId: string;
  parent?: Case;
  scope: Scope;
  body: Fields;
  actor: string;
  now: Date;
  snapshot: { statisticsRevision: string };
  sporting: unknown;
  links: Partial<Prisma.RankingResolutionVersionUncheckedCreateInput>;
};
export async function createDraft(db: Prisma.TransactionClient, input: DraftInput) {
  const { seasonId, parent, scope, body, actor, now, snapshot, sporting, links } = input;
  const predecessor = parent?.versions[0];
  if (parent && id(body.predecessorVersionId) !== predecessor?.id) throw invalid();
  const order = body.kind === 'ORDER' ? permutation(body.orderedClubIds, scope) : [];
  const caseId =
    parent?.id ??
    (
      await db.rankingResolutionCase.create({
        data: {
          seasonId,
          obligationId: (await ensureObligation(db, seasonId, scope)).id,
          createdAt: now,
          updatedAt: now,
        },
      })
    ).id;
  const draft = await db.rankingResolutionVersion.create({
    data: {
      ...links,
      seasonId,
      caseId,
      versionNumber: (predecessor?.versionNumber ?? 0) + 1,
      predecessorVersionId: predecessor?.id,
      preparedBy: actor,
      createdAt: now,
      updatedAt: now,
      kind: String(body.kind),
      reason: parent ? text(body.reason) : undefined,
      sourceSnapshot: json(snapshot),
      sportingBasis: json(sporting),
      basisStatisticsRevision: BigInt(snapshot.statisticsRevision),
      ...(body.evidenceMode === 'FRESH'
        ? { evidenceMode: 'FRESH', ...freshEvidence(body, currentVietnamDateIso(now)) }
        : {}),
      editors: { create: { accountId: actor, firstEditedAt: now } },
      clubs: {
        create: order.map((clubId, i) => ({
          clubId,
          affectedPosition: scope.positions[i],
          resolvedOrder: i + 1,
        })),
      },
    },
  });
  return draft;
}
