import { sources, readSources, suspended, type Sources } from './ranking-sources';
import type { Prisma } from '../generated/prisma/client';
import { conflict, invalid, missing } from '../identity-access/accounts.dto';
import { reportPolicy, requireReportContributor } from '../identity-access/authority.policy';
import { contentDigest } from '../platform/content-digest';
import type { TransactionContext } from '../platform/transaction-context';
import { reportSourceKey } from './report-command.service';
import type { SeasonStatistics } from './season-statistics.service';
import { actions, id, text, type Fields } from './ranking-input';
import { scopeOf, sameScope, type Scope } from './ranking-basis';
import {
  caseDetails,
  content,
  exactVersion,
  facts,
  json,
  live,
  priorOrder,
  type Case,
  type Version,
} from './ranking-cases';

function evidence(parent: Case, priorId: unknown, originalId: unknown, order: unknown) {
  const prior = priorOrder(parent);
  if (
    !suspended(parent) ||
    !prior ||
    prior.id !== priorId ||
    (prior.originalEvidenceVersionId ?? prior.id) !== originalId
  )
    return;
  const original = parent.versions.find((v) => v.id === originalId);
  if (
    original?.state !== 'APPROVED' ||
    original.evidenceMode !== 'FRESH' ||
    original.cancellation ||
    prior.cancellation ||
    contentDigest(original.clubs.map((c) => c.clubId)) !== contentDigest(order)
  )
    return;
  return { original, prior };
}
function trigger(parent: Case) {
  // Rechecks can share an instant. The first suspension, not a later correction,
  // is the immutable trigger for a disposition.
  const checks = priorOrder(parent)?.rechecks.filter((r) => r.outcome === 'NEEDS_REVIEW') ?? [];
  const revision = (check: (typeof checks)[number]) =>
    BigInt(String((check.newReferences as Prisma.JsonObject).statisticsRevision));
  return checks.sort((a, b) => (revision(a) < revision(b) ? -1 : 1))[0];
}
export function proposalLinks(parent: Case | undefined, body: Fields, sporting: unknown) {
  if (body.kind === 'DISPOSITION') {
    const comparison = parent && trigger(parent);
    if (
      !comparison ||
      comparison.approvedVersionId !== id(body.priorDecisionVersionId) ||
      comparison.correctionVersionId !== id(body.correctionVersionId)
    )
      throw invalid();
    return {
      comparisonId: comparison.id,
      priorDecisionVersionId: comparison.approvedVersionId,
      correctionVersionId: comparison.correctionVersionId,
    };
  }
  if (body.evidenceMode === 'FRESH') return {};
  const valid =
    parent &&
    evidence(
      parent,
      id(body.priorDecisionVersionId),
      id(body.originalEvidenceVersionId),
      body.orderedClubIds,
    );
  if (!valid) throw invalid();
  const { prior, original } = valid;
  return {
    evidenceMode: 'REUSE',
    priorDecisionVersionId: prior.id,
    originalEvidenceVersionId: original.id,
    applicabilityFinding: text(body.applicabilityFinding),
    playedOn: original.playedOn,
    playoffSummary: original.playoffSummary,
    originalReference: original.originalReference,
    basisDifferences: json({ before: prior.sportingBasis, after: sporting }),
  };
}
function evaluate(
  source: Sources,
  parent: Case | undefined,
  v: Version | undefined,
  scope: Scope,
  kind: unknown,
) {
  const basis = source.bases.find((b) => sameScope(b.scope, scope));
  const comparison = parent && trigger(parent);
  const disposition = kind === 'DISPOSITION';
  const sporting = basis ?? {
    complete: source.completeRegularSeason,
    rows: source.rows,
    scopes: source.bases,
    prior: comparison?.beforeFacts,
    after: comparison?.afterFacts,
    comparisonId: comparison?.id,
  };
  // A proposal can supersede only its own applied order. UC19 comparisons
  // retain the full season references in source.snapshot.
  const snapshot = {
    ...source.snapshot,
    rankingResolutionVersionIds: parent?.currentApprovedVersionId
      ? [parent.currentApprovedVersionId]
      : [],
    scope,
    kind,
    sporting,
  };
  const stored = v?.sourceSnapshot;
  const stale = !!v && contentDigest(stored) !== contentDigest(snapshot);
  const blockers: string[] = [];
  if (stale) blockers.push('Căn cứ đã thay đổi');
  if (source.pending) blockers.push('Đang chờ duyệt điều chỉnh kết quả');
  if (!source.completeRegularSeason) blockers.push('Chưa đủ kết quả chính thức');
  if (
    disposition
      ? !parent ||
        !suspended(parent) ||
        basis ||
        !comparison ||
        (v && v.comparisonId !== comparison.id)
      : !basis
  )
    blockers.push('Phạm vi phân hạng đã thay đổi');
  if (
    v?.evidenceMode === 'REUSE' &&
    parent &&
    !evidence(
      parent,
      v.priorDecisionVersionId,
      v.originalEvidenceVersionId,
      v.clubs.map((c) => c.clubId),
    )
  )
    blockers.push('Biên bản gốc không còn hợp lệ');
  return {
    snapshot,
    sporting,
    stored,
    current: blockers.length ? null : snapshot,
    content: {
      scope,
      kind,
      parentRevision: parent?.revision,
      proposal: v ? content(v) : undefined,
      predecessor: parent?.versions[0]?.id,
    },
    blockers,
    stale,
  };
}
export async function rankingReview(
  ctx: TransactionContext,
  statistics: SeasonStatistics,
  seasonId: string,
  parent?: Case,
  v?: Version,
  input?: Scope,
  kind?: unknown,
) {
  const source = await sources(ctx, statistics, seasonId);
  const scope = input ?? scopeOf(parent!.obligation);
  const owner = source.cases.find((c) => sameScope(c.obligation, scope));
  if (owner?.id !== parent?.id || (!v && live(parent))) throw conflict('BASIS_CHANGED');
  return evaluate(source, parent, v, scope, v?.kind ?? kind);
}

function versionDetail(parent: Case, v: Version) {
  return {
    seasonId: v.seasonId,
    caseId: parent.id,
    versionId: v.id,
    versionNumber: v.versionNumber,
    revision: String(v.revision),
    state: v.state,
    kind: v.kind,
    scope: scopeOf(parent.obligation),
    content: content(v),
    preparedBy: v.preparedBy,
    preparedByName: v.preparer.fullName,
    decidedByName: v.decider?.fullName,
    editors: v.editors.map((e) => e.accountId),
    createdAt: v.createdAt,
    submittedAt: v.submittedAt,
    decidedAt: v.decidedAt,
    decidedBy: v.decidedBy,
    decisionReason: v.decisionReason,
    basis: v.sourceSnapshot,
  };
}
function history(parent: Case) {
  return {
    caseId: parent.id,
    reviewStatus: parent.reviewStatus,
    revision: String(parent.revision),
    currentApprovedVersionId: parent.currentApprovedVersionId,
    versions: parent.versions.map((v) => versionDetail(parent, v)),
    comparisons: parent.versions.flatMap((v) =>
      v.rechecks.map(({ links, ...r }) => ({
        ...r,
        newScopes: links
          .map((l) => scopeOf(l.obligation))
          .sort((a, b) => a.positions[0] - b.positions[0]),
      })),
    ),
  };
}
export async function rankingProjection(
  ctx: TransactionContext,
  statistics: SeasonStatistics,
  seasonId: string,
  actor: string,
  caseId?: string,
  versionId?: string,
) {
  const open =
    (await ctx.db.season.findUniqueOrThrow({ where: { id: seasonId } })).state === 'OPEN';
  if (caseId) {
    const parent = await ctx.db.rankingResolutionCase.findFirst({
      where: { seasonId, id: caseId },
      include: caseDetails,
    });
    if (!parent) throw missing();
    if (!versionId) return history(parent);
    const v = exactVersion(parent, versionId);
    if (v.state !== 'DRAFT' && v.state !== 'SUBMITTED') {
      return {
        ...versionDetail(parent, v),
        allowedActions: [],
        blockers: [],
        basisStatus: parent.currentApprovedVersionId === v.id ? 'CURRENT' : 'HISTORICAL',
      };
    }
    const f = facts(seasonId, parent, v);
    const source = await readSources(ctx, statistics, seasonId);
    const review = source
      ? evaluate(source, parent, v, scopeOf(parent.obligation), v.kind)
      : {
          current: null,
          content: null,
          stale: false,
          blockers: [
            'Chưa thể xác minh nguồn thống kê. Chỉ có thể rút hoặc trả lại hồ sơ nếu được phép.',
          ],
        };
    const allowedActions = [];
    if (open)
      for (const action of ['edit', 'submit', 'approve', 'return', 'withdraw'] as const) {
        const code = actions[action],
          policy = reportPolicy[code];
        if (!policy.states.some((s) => s === v.state) || (!review.current && policy.basis))
          continue;
        try {
          requireReportContributor(code, actor, f);
        } catch {
          continue;
        }
        allowedActions.push({
          action,
          ...(policy.basis ? { sourceKey: reportSourceKey(actor, code, f, review) } : {}),
        });
      }
    return {
      ...versionDetail(parent, v),
      allowedActions,
      blockers: review.blockers,
      basisStatus: review.stale ? 'STALE' : review.current ? 'CURRENT' : 'BLOCKED',
    };
  }
  const source = await readSources(ctx, statistics, seasonId);
  if (!source) {
    const cases = await ctx.db.rankingResolutionCase.findMany({
      where: { seasonId },
      include: caseDetails,
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    });
    const history = cases.map((c) => ({
      id: c.id,
      scope: scopeOf(c.obligation),
      reviewStatus: c.reviewStatus,
    }));
    const clubs = await ctx.db.club.findMany({
      where: { id: { in: history.flatMap((c) => c.scope.clubIds) } },
      select: { id: true, name: true },
    });
    const items = cases.flatMap((c) => {
      const v = live(c);
      return v
        ? [
            {
              caseId: c.id,
              scope: scopeOf(c.obligation),
              kind: v.kind,
              state: v.state,
              versionId: v.id,
              revision: String(c.revision),
            },
          ]
        : [];
    });
    return {
      sourceUnavailable: true,
      history,
      items,
      clubs,
      historicalReviews: cases
        .filter(suspended)
        .map((c) => ({ caseId: c.id, scope: scopeOf(c.obligation), reviewStatus: c.reviewStatus })),
    };
  }
  const historicalReviews = source.cases.filter(suspended);
  const item = (scope: Scope, kind: string, parent?: Case) => {
    const active = live(parent);
    const review = evaluate(source, parent, undefined, scope, kind);
    const comparison = parent && trigger(parent);
    const prior = parent && priorOrder(parent);
    return {
      scope,
      kind: active?.kind ?? kind,
      reusable:
        kind === 'ORDER' &&
        !!prior &&
        !!parent &&
        !!evidence(
          parent,
          prior.id,
          prior.originalEvidenceVersionId ?? prior.id,
          prior.clubs.map((c) => c.clubId),
        ),
      caseId: parent?.id,
      revision: parent && String(parent.revision),
      predecessorVersionId: parent?.versions[0]?.id,
      priorDecisionVersionId: comparison?.approvedVersionId,
      correctionVersionId: comparison?.correctionVersionId,
      versionId: active?.id ?? parent?.currentApprovedVersionId,
      state: active?.state ?? parent?.reviewStatus,
      ...(open && !active && review.current
        ? { sourceKey: reportSourceKey(actor, actions.create, facts(seasonId, parent), review) }
        : {}),
    };
  };
  const items = source.bases.map(({ scope }) =>
    item(
      scope,
      'ORDER',
      source.cases.find((c) => sameScope(c.obligation, scope)),
    ),
  );
  for (const c of source.cases) {
    if (!source.bases.some((b) => sameScope(b.scope, c.obligation)) && (suspended(c) || live(c)))
      items.push(item(scopeOf(c.obligation), 'DISPOSITION', c));
  }
  return {
    items: items.sort((a, b) => Number(!!a.versionId) - Number(!!b.versionId)),
    clubs: source.clubs,
    historicalReviews: historicalReviews.map((c) => ({
      caseId: c.id,
      scope: scopeOf(c.obligation),
      reviewStatus: c.reviewStatus,
    })),
    history: (
      await ctx.db.rankingResolutionCase.findMany({
        where: { seasonId },
        select: { id: true, reviewStatus: true, obligation: true },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      })
    ).map(({ id, reviewStatus, obligation }) => ({ id, reviewStatus, scope: scopeOf(obligation) })),
  };
}
