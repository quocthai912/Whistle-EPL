import { Injectable } from '@nestjs/common';
import { BusinessHistoryService } from '../audit/business-history.service';
import type { TransactionContext, LockResource } from '../platform/transaction-context';
import type { Request } from 'express';
import { AuthService } from '../identity-access/auth.service';
import { conflict, invalid, missing, listQuery } from '../identity-access/accounts.dto';
import { withPaginationMeta } from '../platform/response-envelope.interceptor';
import { requireReportAction } from '../identity-access/authority.policy';
import { DatabaseService } from '../platform/database.service';
import { HttpBusinessExecutionAdapter } from '../platform/http-business-execution';
import { currentVietnamDateIso } from '../platform/vietnam-date';
import { lockHint, ReportCommandService } from './report-command.service';
import { SeasonStatistics } from './season-statistics.service';
import { SummaryEligibilityService } from './summary-eligibility.service';
import {
  actions,
  fields,
  freshKeys,
  freshEvidence,
  id,
  parseCommand,
  parseScope,
  text,
  type Action,
  type Fields,
} from './ranking-input';
import {
  caseDetails,
  createDraft,
  exactVersion,
  facts,
  content,
  live,
  type Case,
  type Version,
} from './ranking-cases';
import { rankingReview, rankingProjection, proposalLinks } from './ranking-review.service';
import { rankingLocks } from './ranking-sources';

const states = {
  create: 'DRAFT',
  edit: 'DRAFT',
  submit: 'SUBMITTED',
  approve: 'APPROVED',
  return: 'RETURNED',
  withdraw: 'WITHDRAWN',
};
function edit(v: Version, body: Fields, now: Date) {
  const fresh = v.evidenceMode === 'FRESH';
  const allowed = [
    ...(fresh ? freshKeys : []),
    ...(v.predecessorVersionId ? ['reason'] : []),
    ...(v.evidenceMode === 'REUSE' ? ['applicabilityFinding'] : []),
  ];
  fields(body, ['expectedRevision', 'sourceKey', ...allowed]);
  if (!allowed.some((k) => k in body)) throw invalid();
  return {
    ...(fresh ? freshEvidence({ ...content(v), ...body }, currentVietnamDateIso(now)) : {}),
    ...(body.reason !== undefined ? { reason: text(body.reason) } : {}),
    ...(body.applicabilityFinding !== undefined
      ? { applicabilityFinding: text(body.applicabilityFinding) }
      : {}),
  };
}

@Injectable()
export class RankingResolutionsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly auth: AuthService,
    private readonly execution: HttpBusinessExecutionAdapter,
    private readonly statistics: SeasonStatistics,
    private readonly summaries: SummaryEligibilityService,
  ) {}
  read(request: Request, rawSeason: string, rawCase?: string) {
    const seasonId = lockHint(rawSeason),
      caseId = lockHint(rawCase);
    const locks: LockResource[] = seasonId
      ? [{ kind: 'season', key: seasonId, mode: 'shared' }]
      : [];
    const caseLock: LockResource | undefined =
      caseId && request.query.versionId === undefined
        ? { kind: 'rankingResolutionCase', key: caseId, mode: 'shared' }
        : undefined;
    const authorize = async (ctx: TransactionContext, actor: string) => {
      if (!seasonId) throw invalid();
      await requireReportAction(ctx.db, actor, seasonId, 'REPORT_READ');
    };
    return this.execution.read(
      request,
      {
        locks,
        authorize,
        discover: async (db) =>
          seasonId &&
          caseLock &&
          (await db.rankingResolutionCase.count({ where: { seasonId, id: caseId } }))
            ? [caseLock]
            : [],
      },
      async (ctx, actor) => {
        if (!seasonId || (rawCase !== undefined && !caseId)) throw invalid();
        const filters = caseId ? ['actionCode', 'occurredFrom', 'occurredBefore'] : [];
        const detail = caseId && request.query.versionId !== undefined;
        fields(request.query, detail ? ['versionId'] : ['page', 'pageSize', ...filters]);
        const versionId = detail ? id(request.query.versionId) : undefined;
        const result = await rankingProjection(
          ctx,
          this.statistics,
          seasonId,
          actor,
          caseId,
          versionId,
        );
        if (versionId) return result;
        const { page, pageSize, skip, values } = listQuery(request.query, filters, ['default']);
        if (caseId && caseLock) {
          const actions = await new BusinessHistoryService(this.database, this.auth).listWithin(
            ctx,
            actor,
            {
              kind: 'RankingResolutionCase',
              id: caseId,
              seasonId,
              locks: [...locks, caseLock],
              authorize,
            },
            { ...values, page, pageSize },
          );
          return { ...result, actions };
        }
        if (!('items' in result) || !result.items) throw missing();
        return withPaginationMeta(
          { ...result, items: result.items.slice(skip, skip + pageSize) },
          { page, pageSize, total: result.items.length },
        );
      },
    );
  }
  async command(
    request: Request,
    seasonId: string,
    action: Action,
    caseId?: string,
    versionId?: string,
  ) {
    let body: ReturnType<typeof parseCommand>;
    let scope: ReturnType<typeof parseScope> | undefined;
    if (action === 'create') caseId = request.body?.caseId;
    seasonId = lockHint(seasonId) ?? seasonId;
    caseId = lockHint(caseId) ?? caseId;
    versionId = lockHint(versionId) ?? versionId;
    const commands = new ReportCommandService(
      this.database,
      this.auth,
      process.env.AUTH_ORIGIN ?? '',
    );
    let parent: Case | undefined, v: Version | undefined;
    let review: Awaited<ReturnType<typeof rankingReview>>;
    let basis: unknown;
    const result = await commands.execute(
      request,
      {
        seasonId,
        caseId,
        versionId,
        action: actions[action],
      },
      {
        normalize: () => {
          fields(request.query, []);
          body = parseCommand(action, request.body);
          scope = action === 'create' ? parseScope(body.scope) : undefined;
          return {
            expectedRevision: body.expectedRevision,
            sourceKey: body.sourceKey,
            reason: body.reason,
            content: { ...body, scope },
          };
        },
        discover: (db) => rankingLocks(db, seasonId),
        projectCreation: async ({ db }, outcome) => {
          const draft = await db.rankingResolutionVersion.findFirst({
            where: { id: outcome.data.id, caseId: outcome.data.relatedId, seasonId },
            select: { sourceSnapshot: true },
          });
          if (!draft) throw missing();
          basis = draft.sourceSnapshot;
        },
        load: async ({ db }) => {
          if (caseId) {
            parent =
              (await db.rankingResolutionCase.findFirst({
                where: { id: caseId, seasonId },
                include: caseDetails,
              })) ?? undefined;
            if (!parent) throw missing();
          }
          if (versionId) v = exactVersion(parent, versionId);
          return facts(seasonId, parent, v);
        },
        review: async (ctx) => {
          review = await rankingReview(ctx, this.statistics, seasonId, parent, v, scope, body.kind);
          return review;
        },
        apply: async (ctx, actor, now) => {
          const { db } = ctx;
          let changed;
          if (action === 'create') {
            if (live(parent) || !scope) throw conflict();
            const links = proposalLinks(parent, body, review.sporting);
            changed = await createDraft(db, {
              seasonId,
              parent,
              scope,
              body,
              actor,
              now,
              snapshot: review.snapshot,
              sporting: review.sporting,
              links,
            });
          } else {
            if (!v || !parent) throw missing();
            if (action === 'edit')
              await db.rankingResolutionVersionEditor.upsert({
                where: { versionId_accountId: { versionId: v.id, accountId: actor } },
                create: { versionId: v.id, accountId: actor, firstEditedAt: now },
                update: {},
              });
            changed = await db.rankingResolutionVersion.update({
              where: { id: v.id },
              data: {
                revision: { increment: 1 },
                state: states[action],
                updatedAt: now,
                ...(action === 'edit'
                  ? edit(v, body, now)
                  : action === 'submit'
                    ? { submittedAt: now }
                    : {
                        decidedAt: now,
                        decidedBy: actor,
                        decisionReason: body.reason,
                      }),
              },
            });
          }
          if (parent) {
            const disposition = changed.kind === 'DISPOSITION';
            const decision = action === 'approve';
            await db.rankingResolutionCase.update({
              where: { id: parent.id },
              data: {
                revision: { increment: 1 },
                updatedAt: now,
                ...(decision
                  ? {
                      reviewStatus: disposition ? 'NO_LONGER_REQUIRED' : 'CLEAR',
                      currentApprovedVersionId: disposition ? null : changed.id,
                    }
                  : disposition
                    ? { reviewStatus: action === 'submit' ? 'PENDING_REVIEW' : 'NEEDS_REVIEW' }
                    : {}),
              },
            });
            if (decision) {
              const season = await db.season.update({
                where: { id: seasonId },
                data: { rankingRevision: { increment: 1 } },
              });
              if (!disposition)
                await this.summaries.officialChanged(ctx, seasonId, season.statisticsRevision);
            }
          }
          return {
            caseId: changed.caseId,
            versionId: changed.id,
            state: changed.state,
            revision: changed.revision,
            sourceId: changed.id,
          };
        },
      },
    );
    return {
      caseId: result.data.relatedId,
      versionId: result.data.id,
      revision: result.data.revision,
      state: states[action],
      ...(action === 'create' ? { basis } : {}),
    };
  }
}
