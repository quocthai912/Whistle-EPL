import { Injectable } from '@nestjs/common';
import type { Request } from 'express';
import {
  businessText,
  conflict,
  invalid,
  listQuery,
  missing,
  uuid,
} from '../identity-access/accounts.dto';
import { AuthService } from '../identity-access/auth.service';
import {
  reportPolicy,
  requireReportAction,
  requireReportContributor,
  type ReportWrite,
} from '../identity-access/authority.policy';
import { ApplicationError } from '../platform/application-error';
import { DatabaseService } from '../platform/database.service';
import { HttpBusinessExecutionAdapter } from '../platform/http-business-execution';
import { withPaginationMeta } from '../platform/response-envelope.interceptor';
import type { LockResource, TransactionContext } from '../platform/transaction-context';
import { currentVietnamDateIso } from '../platform/vietnam-date';
import {
  lockHint,
  ReportCommandService,
  reportSourceKey,
  type ReportFacts,
} from './report-command.service';
import {
  formatDateOnly,
  labelSummaryVersion,
  SummaryReadinessService,
  type SummaryCaseReadModel,
  type SummaryReadinessEvaluation,
} from './summary-readiness.service';
import {
  assertNewSummaryDraftMetadata,
  parseSummarySnapshot,
  toDependencySourceSnapshot,
  type SummaryVersionBasis,
} from './summary-snapshot';

export type SummaryAction =
  'create' | 'submit' | 'confirm' | 'return' | 'withdraw' | 'withdraw-draft';

const actionPolicy: Readonly<Record<SummaryAction, ReportWrite>> = {
  create: 'SUMMARY_CREATED',
  submit: 'SUMMARY_SUBMITTED',
  confirm: 'SUMMARY_CONFIRMED',
  return: 'SUMMARY_RETURNED',
  withdraw: 'SUMMARY_WITHDRAWN',
  'withdraw-draft': 'SUMMARY_DRAFT_WITHDRAWN',
};

const targetStates: Readonly<Record<SummaryAction, string>> = {
  create: 'DRAFT',
  submit: 'SUBMITTED',
  confirm: 'CONFIRMED',
  return: 'RETURNED',
  withdraw: 'WITHDRAWN',
  'withdraw-draft': 'WITHDRAWN',
};

const allowedBodyKeys: Readonly<Record<SummaryAction, readonly string[]>> = {
  create: ['sourceKey', 'expectedRevision', 'predecessorVersionId', 'reason'],
  submit: ['expectedRevision', 'sourceKey'],
  confirm: ['expectedRevision', 'sourceKey'],
  return: ['expectedRevision', 'reason'],
  withdraw: ['expectedRevision', 'reason'],
  'withdraw-draft': ['expectedRevision', 'reason'],
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function assertAllowedKeys(obj: unknown, allowed: readonly string[]): Record<string, unknown> {
  if (!isPlainObject(obj)) throw invalid();
  for (const key of Object.keys(obj)) {
    if (!allowed.includes(key)) throw invalid();
  }
  return obj;
}

function withdrawalStage(
  state: string,
  submittedAt: Date | string | null,
): 'DRAFT' | 'PENDING' | null {
  if (state !== 'WITHDRAWN') return null;
  return submittedAt ? 'PENDING' : 'DRAFT';
}

function createFacts(seasonId: string, caseSummary: SummaryCaseReadModel | null): ReportFacts {
  return {
    seasonId,
    caseId: caseSummary?.caseId,
    versionId: undefined,
    revision: caseSummary ? BigInt(caseSummary.revision) : 0n,
    state: caseSummary ? 'EXISTING' : 'NEW',
    preparedBy: '',
    editors: [],
    sourceId: seasonId,
  };
}

function createReview(evaluation: SummaryReadinessEvaluation) {
  return {
    current:
      evaluation.canCreate && evaluation.currentBasis && evaluation.candidateSnapshot
        ? evaluation.currentBasis
        : null,
    content: {
      caseId: evaluation.caseSummary?.caseId ?? null,
      caseRevision: evaluation.caseSummary?.revision ?? null,
      currentConfirmedVersionId: evaluation.caseSummary?.currentConfirmedVersionId ?? null,
      latestVersionId: evaluation.caseSummary?.versions[0]?.versionId ?? null,
    },
  };
}

function versionFacts(
  seasonId: string,
  version: {
    id: string;
    caseId: string;
    revision: bigint;
    state: string;
    preparedBy: string;
    editors: readonly { accountId: string }[];
  },
): ReportFacts {
  return {
    seasonId,
    caseId: version.caseId,
    versionId: version.id,
    revision: version.revision,
    state: version.state,
    preparedBy: version.preparedBy,
    editors: version.editors.map((e) => e.accountId).sort(),
    sourceId: version.id,
  };
}

function versionReview(
  evaluation: SummaryReadinessEvaluation,
  readiness: SummaryReadinessService,
  version: {
    id: string;
    caseId: string;
    versionNumber: number;
    state: string;
    reportDate: Date | null;
    basisStatisticsRevision: bigint | null;
    sourceSnapshot: unknown;
  },
) {
  const classification = readiness.classifyVersion(evaluation, version);
  const stored: SummaryVersionBasis | null =
    classification.parsedSnapshot && version.basisStatisticsRevision !== null
      ? {
          ...classification.parsedSnapshot.basis,
          basisStatisticsRevision: String(version.basisStatisticsRevision),
        }
      : null;
  const current: SummaryVersionBasis | null =
    classification.sourceStatus === 'CURRENT' && evaluation.currentBasis
      ? evaluation.currentBasis
      : null;
  return {
    classification,
    review: {
      stored,
      current,
      content: {
        caseId: version.caseId,
        versionId: version.id,
        versionNumber: version.versionNumber,
        reportDate: formatDateOnly(version.reportDate),
        content: classification.parsedSnapshot?.content ?? null,
      },
    },
  };
}

type LoadedVersion = {
  id: string;
  seasonId: string;
  caseId: string;
  versionNumber: number;
  revision: bigint;
  state: string;
  preparedBy: string;
  predecessorVersionId: string | null;
  reason: string | null;
  reportDate: Date | null;
  basisStatisticsRevision: bigint | null;
  sourceSnapshot: unknown;
  createdAt: Date;
  submittedAt: Date | null;
  decidedAt: Date | null;
  decidedBy: string | null;
  decisionReason: string | null;
  editors: { accountId: string; account: { fullName: string } }[];
  preparer: { fullName: string };
  decider: { fullName: string } | null;
};

@Injectable()
export class SummaryVersionsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly auth: AuthService,
    private readonly execution: HttpBusinessExecutionAdapter,
    private readonly readiness: SummaryReadinessService,
  ) {}

  read(request: Request, rawSeason: string) {
    const seasonId = lockHint(rawSeason);
    const locks: LockResource[] = seasonId
      ? [{ kind: 'season', key: seasonId, mode: 'shared' }]
      : [];
    const authorize = async (ctx: TransactionContext, actor: string) => {
      if (!seasonId) throw invalid();
      await requireReportAction(ctx.db, actor, seasonId, 'REPORT_READ');
    };
    return this.execution.read(
      request,
      {
        locks,
        authorize,
        discover: (db) =>
          seasonId ? this.readiness.discoverLocks(db, seasonId) : Promise.resolve([]),
      },
      async (ctx, actor) => {
        if (!seasonId) throw invalid();
        assertAllowedKeys(request.query, ['page', 'pageSize']);
        const { page, pageSize, skip } = listQuery(request.query, [], ['default']);
        const evaluation = await this.readiness.evaluate(ctx, seasonId);
        // Contract (uc22.md): partial source failure returns 200 with unavailableSources;
        // complete read failure returns a safe 503 TEMPORARILY_UNAVAILABLE.
        if (
          evaluation.unavailableSources.includes('STATISTICS_PROJECTION') &&
          evaluation.unavailableSources.includes('RESULT_IMPACT_REVIEWS')
        ) {
          throw new ApplicationError(
            503,
            'TEMPORARILY_UNAVAILABLE',
            'Không thể đọc trạng thái tổng kết mùa giải. Vui lòng thử lại sau.',
          );
        }
        const rawVersions = evaluation.caseSummary?.versions ?? [];
        const accountIds = [
          ...new Set(
            rawVersions
              .flatMap((v) => [v.preparedBy, v.decidedBy])
              .filter((id): id is string => typeof id === 'string'),
          ),
        ];
        const names = accountIds.length
          ? new Map(
              (
                await ctx.db.account.findMany({
                  where: { id: { in: accountIds } },
                  select: { id: true, fullName: true },
                })
              ).map((a) => [a.id, a.fullName]),
            )
          : new Map<string, string>();
        const versions = rawVersions.map((v) => ({
          ...v,
          preparedByName: names.get(v.preparedBy) ?? null,
          decidedByName: v.decidedBy ? (names.get(v.decidedBy) ?? null) : null,
          withdrawalStage: withdrawalStage(v.state, v.submittedAt),
        }));
        const canIssueKey =
          evaluation.canCreate &&
          evaluation.currentBasis !== null &&
          evaluation.candidateSnapshot !== null;
        const sourceKey = canIssueKey
          ? reportSourceKey(
              actor,
              'SUMMARY_CREATED',
              createFacts(seasonId, evaluation.caseSummary),
              createReview(evaluation),
            )
          : undefined;
        return withPaginationMeta(
          {
            seasonId: evaluation.seasonId,
            seasonState: evaluation.seasonState,
            seasonName: evaluation.seasonName,
            officialCount: evaluation.officialCount,
            scheduledCount: evaluation.scheduledCount,
            unresolvedScopes: evaluation.unresolvedScopes,
            historicalReviews: evaluation.historicalReviews,
            pendingCorrections: evaluation.pendingCorrections,
            eligibilityHolds: evaluation.eligibilityHolds,
            missingSources: evaluation.missingSources,
            unavailableSources: evaluation.unavailableSources,
            conditions: evaluation.conditions,
            canCreate: evaluation.canCreate,
            caseId: evaluation.caseSummary?.caseId ?? null,
            revision: evaluation.caseSummary?.revision ?? null,
            currentConfirmedVersionId: evaluation.caseSummary?.currentConfirmedVersionId ?? null,
            activeVersionId: evaluation.caseSummary?.activeVersionId ?? null,
            needsReconfirmation: evaluation.caseSummary?.needsReconfirmation ?? false,
            needsEligibilityReview: evaluation.caseSummary?.needsEligibilityReview ?? false,
            versions: versions.slice(skip, skip + pageSize),
            ...(sourceKey ? { sourceKey } : {}),
          },
          { page, pageSize, total: versions.length },
        );
      },
    );
  }

  detail(request: Request, rawSeason: string, rawVersion: string) {
    const seasonId = lockHint(rawSeason);
    const versionId = lockHint(rawVersion);
    const locks: LockResource[] = seasonId
      ? [{ kind: 'season', key: seasonId, mode: 'shared' }]
      : [];
    const authorize = async (ctx: TransactionContext, actor: string) => {
      if (!seasonId) throw invalid();
      await requireReportAction(ctx.db, actor, seasonId, 'REPORT_READ');
    };
    return this.execution.read(
      request,
      {
        locks,
        authorize,
        discover: async (db) => {
          if (!seasonId) return [];
          const discovered = await this.readiness.discoverLocks(db, seasonId);
          if (!versionId) return discovered;
          const exists = await db.seasonSummaryVersion.count({
            where: { id: versionId, seasonId },
          });
          return exists
            ? [...discovered, { kind: 'seasonSummaryVersion', key: versionId, mode: 'shared' }]
            : discovered;
        },
      },
      async (ctx, actor) => {
        if (!seasonId || !versionId) throw invalid();
        assertAllowedKeys(request.query, []);
        const version = await ctx.db.seasonSummaryVersion.findFirst({
          where: { id: versionId, seasonId },
          include: {
            preparer: { select: { fullName: true } },
            decider: { select: { fullName: true } },
            editors: {
              include: { account: { select: { fullName: true } } },
              orderBy: { firstEditedAt: 'asc' },
            },
          },
        });
        if (!version) throw missing();
        const evaluation = await this.readiness.evaluate(ctx, seasonId);
        // Contract (uc22.md): partial source failure returns 200 with unavailableSources;
        // complete read failure returns a safe 503 TEMPORARILY_UNAVAILABLE.
        if (
          evaluation.unavailableSources.includes('STATISTICS_PROJECTION') &&
          evaluation.unavailableSources.includes('RESULT_IMPACT_REVIEWS')
        ) {
          throw new ApplicationError(
            503,
            'TEMPORARILY_UNAVAILABLE',
            'Không thể đọc trạng thái tổng kết mùa giải. Vui lòng thử lại sau.',
          );
        }
        const { classification, review } = versionReview(evaluation, this.readiness, version);
        const facts = versionFacts(seasonId, version);
        const allowedActions: { action: Exclude<SummaryAction, 'create'>; sourceKey?: string }[] =
          [];
        if (
          evaluation.seasonState === 'OPEN' &&
          (version.state === 'DRAFT' || version.state === 'SUBMITTED')
        ) {
          for (const action of [
            'submit',
            'confirm',
            'return',
            'withdraw',
            'withdraw-draft',
          ] as const) {
            const code = actionPolicy[action];
            const policy = reportPolicy[code];
            if (!policy.states.some((s) => s === version.state)) continue;
            if (policy.basis && !review.current) continue;
            try {
              requireReportContributor(code, actor, facts);
            } catch {
              continue;
            }
            allowedActions.push({
              action,
              ...(policy.basis ? { sourceKey: reportSourceKey(actor, code, facts, review) } : {}),
            });
          }
        }
        return {
          seasonId: version.seasonId,
          caseId: version.caseId,
          versionId: version.id,
          versionNumber: version.versionNumber,
          revision: String(version.revision),
          state: version.state,
          label: labelSummaryVersion(
            version,
            evaluation.caseSummary?.currentConfirmedVersionId ?? null,
          ),
          withdrawalStage: withdrawalStage(version.state, version.submittedAt),
          reportDate: formatDateOnly(version.reportDate),
          preparedBy: version.preparedBy,
          preparedByName: version.preparer.fullName,
          editors: version.editors.map((e) => e.accountId),
          editorNames: version.editors.map((e) => e.account.fullName),
          predecessorVersionId: version.predecessorVersionId,
          reason: version.reason,
          createdAt: version.createdAt.toISOString(),
          submittedAt: version.submittedAt?.toISOString() ?? null,
          decidedAt: version.decidedAt?.toISOString() ?? null,
          decidedBy: version.decidedBy,
          decidedByName: version.decider?.fullName ?? null,
          decisionReason: version.decisionReason,
          sourceStatus: classification.sourceStatus,
          blockers: classification.blockers,
          exportable: classification.isExportableConfirmed,
          allowedActions,
          basis: classification.parsedSnapshot?.basis ?? null,
          content: classification.parsedSnapshot?.content ?? null,
        };
      },
    );
  }

  async command(request: Request, rawSeason: string, action: SummaryAction, rawVersion?: string) {
    const seasonId = lockHint(rawSeason) ?? rawSeason;
    const versionId = lockHint(rawVersion) ?? rawVersion;
    const creating = action === 'create';

    const commands = new ReportCommandService(
      this.database,
      this.auth,
      process.env.AUTH_ORIGIN ?? '',
    );

    let normalizedBody: Record<string, unknown> = {};
    let loadedEvaluation: SummaryReadinessEvaluation | undefined;
    let loadedVersion: LoadedVersion | undefined;
    let createdProjection:
      { reportDate: string | null; preparedBy: string; snapshot: unknown } | undefined;

    const result = await commands.execute(
      request,
      {
        seasonId,
        versionId,
        action: actionPolicy[action],
      },
      {
        resolveCase: true,
        normalize: () => {
          assertAllowedKeys(request.query, []);
          normalizedBody = assertAllowedKeys(request.body, allowedBodyKeys[action]);
          if (
            creating &&
            normalizedBody.predecessorVersionId !== undefined &&
            normalizedBody.predecessorVersionId !== null
          ) {
            if (typeof normalizedBody.predecessorVersionId !== 'string') throw invalid();
            uuid(normalizedBody.predecessorVersionId);
          }
          return {
            expectedRevision: normalizedBody.expectedRevision as string | undefined,
            sourceKey: normalizedBody.sourceKey as string | undefined,
            reason: normalizedBody.reason as string | undefined,
            content: creating
              ? {
                  predecessorVersionId:
                    typeof normalizedBody.predecessorVersionId === 'string'
                      ? normalizedBody.predecessorVersionId.toLowerCase()
                      : null,
                }
              : { versionId: versionId?.toLowerCase() ?? null },
          };
        },
        discover: async (db) => {
          if (!lockHint(rawSeason)) return [];
          const base = await this.readiness.discoverLocks(db, seasonId);
          const summaryCase = await db.seasonSummaryCase.findUnique({
            where: { seasonId },
            select: { id: true },
          });
          const versionLockId = lockHint(rawVersion);
          const hasVersion =
            versionLockId !== undefined &&
            (await db.seasonSummaryVersion.count({ where: { id: versionLockId, seasonId } })) > 0;
          return [
            ...base,
            ...(summaryCase
              ? [
                  {
                    kind: 'seasonSummaryCase' as const,
                    key: summaryCase.id,
                    mode: 'exclusive' as const,
                  },
                ]
              : []),
            ...(hasVersion
              ? [
                  {
                    kind: 'seasonSummaryVersion' as const,
                    key: versionLockId,
                    mode: 'exclusive' as const,
                  },
                ]
              : []),
          ];
        },
        projectCreation: async ({ db }, outcome) => {
          const draft = await db.seasonSummaryVersion.findFirst({
            where: { id: outcome.data.id, caseId: outcome.data.relatedId, seasonId },
            select: { reportDate: true, preparedBy: true, sourceSnapshot: true },
          });
          if (!draft) throw missing();
          createdProjection = {
            reportDate: formatDateOnly(draft.reportDate),
            preparedBy: draft.preparedBy,
            snapshot: parseSummarySnapshot(draft.sourceSnapshot) ?? draft.sourceSnapshot,
          };
        },
        load: async (ctx) => {
          if (creating) {
            const currentCase = await ctx.db.seasonSummaryCase.findUnique({
              where: { seasonId },
              include: {
                versions: {
                  orderBy: { versionNumber: 'desc' },
                  select: { id: true, versionNumber: true, state: true },
                },
              },
            });
            if (!currentCase) return createFacts(seasonId, null);
            if (currentCase.versions.some((v) => v.state === 'DRAFT' || v.state === 'SUBMITTED')) {
              throw conflict('STATE_CONFLICT');
            }
            return createFacts(seasonId, {
              caseId: currentCase.id,
              revision: String(currentCase.revision),
              currentConfirmedVersionId: currentCase.currentConfirmedVersionId,
              activeVersionId: null,
              needsReconfirmation: currentCase.needsReconfirmation,
              needsEligibilityReview: currentCase.needsEligibilityReview,
              versions: [],
            });
          }
          if (!versionId) throw missing();
          const version = await ctx.db.seasonSummaryVersion.findFirst({
            where: { id: versionId, seasonId },
            include: {
              preparer: { select: { fullName: true } },
              decider: { select: { fullName: true } },
              editors: {
                include: { account: { select: { fullName: true } } },
                orderBy: { firstEditedAt: 'asc' },
              },
            },
          });
          if (!version) throw missing();
          loadedVersion = version;
          return versionFacts(seasonId, version);
        },
        review: async (ctx) => {
          loadedEvaluation = await this.readiness.evaluate(ctx, seasonId);
          if (creating) return createReview(loadedEvaluation);
          if (!loadedVersion) throw missing();
          return versionReview(loadedEvaluation, this.readiness, loadedVersion).review;
        },
        apply: async (ctx, actor, now) => {
          const { db } = ctx;
          if (creating) {
            const evaluation = loadedEvaluation ?? (await this.readiness.evaluate(ctx, seasonId));
            if (
              !evaluation.canCreate ||
              !evaluation.currentBasis ||
              !evaluation.candidateSnapshot
            ) {
              throw conflict('STATE_CONFLICT');
            }
            const existing = await db.seasonSummaryCase.findUnique({
              where: { seasonId },
              include: {
                versions: {
                  orderBy: { versionNumber: 'desc' },
                  take: 1,
                },
              },
            });
            const latest = existing?.versions[0] ?? null;
            const rawPred = normalizedBody.predecessorVersionId;
            if (!latest && (rawPred !== undefined || normalizedBody.reason !== undefined)) {
              throw invalid();
            }
            if (latest) {
              if (typeof rawPred !== 'string') throw invalid();
              if (uuid(rawPred) !== latest.id) throw conflict('BASIS_CHANGED');
              if (typeof normalizedBody.reason !== 'string') throw invalid();
            }
            const reportDateIso = currentVietnamDateIso(now);
            let metadata: ReturnType<typeof assertNewSummaryDraftMetadata>;
            try {
              metadata = assertNewSummaryDraftMetadata({
                reportDate: reportDateIso,
                basisStatisticsRevision: BigInt(evaluation.currentBasis.basisStatisticsRevision),
                sourceSnapshot: evaluation.candidateSnapshot,
                predecessorVersionId: latest ? latest.id : null,
                reason: latest ? normalizedBody.reason : null,
              });
            } catch {
              throw invalid();
            }
            const summaryCase = existing
              ? await db.seasonSummaryCase.update({
                  where: { id: existing.id },
                  data: { revision: { increment: 1 }, updatedAt: now },
                })
              : await db.seasonSummaryCase.create({
                  data: { seasonId, createdAt: now, updatedAt: now },
                });
            const versionNumber = latest ? latest.versionNumber + 1 : 1;
            const created = await db.seasonSummaryVersion.create({
              data: {
                seasonId,
                caseId: summaryCase.id,
                versionNumber,
                preparedBy: actor,
                predecessorVersionId: metadata.predecessorVersionId,
                reason: metadata.reason,
                state: 'DRAFT',
                reportDate: new Date(metadata.reportDate + 'T00:00:00.000Z'),
                basisStatisticsRevision: metadata.basisStatisticsRevision,
                sourceSnapshot: toDependencySourceSnapshot(metadata.sourceSnapshot),
                createdAt: now,
              },
            });
            // Ensure preparer editor row exists (trigger may already seed it).
            await db.seasonSummaryVersionEditor.upsert({
              where: { versionId_accountId: { versionId: created.id, accountId: actor } },
              create: { versionId: created.id, accountId: actor, firstEditedAt: now },
              update: {},
            });
            return {
              caseId: summaryCase.id,
              versionId: created.id,
              state: created.state,
              revision: created.revision,
              sourceId: created.id,
            };
          }

          if (!loadedVersion) throw missing();
          const normalizedReason =
            typeof normalizedBody.reason === 'string'
              ? businessText(normalizedBody.reason, 'reason')
              : undefined;
          let updated: { id: string; caseId: string; state: string; revision: bigint };
          if (action === 'submit') {
            updated = await db.seasonSummaryVersion.update({
              where: { id: loadedVersion.id },
              data: {
                state: 'SUBMITTED',
                submittedAt: now,
                revision: { increment: 1 },
              },
            });
            await db.seasonSummaryCase.update({
              where: { id: loadedVersion.caseId },
              data: { revision: { increment: 1 }, updatedAt: now },
            });
          } else if (action === 'confirm') {
            updated = await db.seasonSummaryVersion.update({
              where: { id: loadedVersion.id },
              data: {
                state: 'CONFIRMED',
                decidedAt: now,
                decidedBy: actor,
                decisionReason: null,
                revision: { increment: 1 },
              },
            });
            await db.seasonSummaryCase.update({
              where: { id: loadedVersion.caseId },
              data: {
                currentConfirmedVersionId: loadedVersion.id,
                needsReconfirmation: false,
                revision: { increment: 1 },
                updatedAt: now,
              },
            });
          } else {
            // return, withdraw (from SUBMITTED), withdraw-draft (from DRAFT)
            updated = await db.seasonSummaryVersion.update({
              where: { id: loadedVersion.id },
              data: {
                state: targetStates[action],
                decidedAt: now,
                decidedBy: actor,
                decisionReason: normalizedReason!,
                revision: { increment: 1 },
              },
            });
            await db.seasonSummaryCase.update({
              where: { id: loadedVersion.caseId },
              data: { revision: { increment: 1 }, updatedAt: now },
            });
          }
          return {
            caseId: updated.caseId,
            versionId: updated.id,
            state: updated.state,
            revision: updated.revision,
            sourceId: updated.id,
          };
        },
      },
    );

    return {
      id: result.data.id,
      relatedId: result.data.relatedId,
      caseId: result.data.relatedId,
      versionId: result.data.id,
      revision: result.data.revision,
      state: targetStates[action],
      ...(creating && createdProjection ? createdProjection : {}),
    };
  }
}
