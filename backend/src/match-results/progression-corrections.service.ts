import type { Prisma, Match, MatchProgressionCorrectionVersion } from '../generated/prisma/client';
import { AuditWriterService } from '../audit/audit-writer.service';
import {
  assertRevision,
  businessText,
  conflict,
  denied,
  invalid,
  missing,
  uuid,
} from '../identity-access/accounts.dto';
import { hasSeasonRole } from '../identity-access/authority.policy';
import {
  BusinessExecutionService,
  snapshotBusinessScope,
  type BusinessExecutionScope,
} from '../platform/business-execution';
import type { TransactionContext } from '../platform/transaction-context';
import type { RegulationActivationService } from '../season-regulations/regulation-activation.service';
import { resolveEffectiveRegulationWithInstant } from '../season-regulations/season-write-context';
import { resultsDigest } from './report-validation';
import type { ReportReview, ReportProcessing } from './match-reports.service';

export type ProgressionProposal = {
  expectedMatchRevision: string;
  expectedCaseRevision?: string;
  expectedRevision?: string;
  predecessorVersionId?: string;
  reviewedScheduleRevisionId: string;
  reviewedReportVersionId?: string;
  proposedState: 'NOT_STARTED' | 'IN_PROGRESS';
  correctionReason: string;
  supportingBasis: string;
};

/** Separate factual-reversal proposals never mutate the recorded occurrence until approval. */
export class ProgressionCorrectionsService {
  constructor(
    private readonly execution: BusinessExecutionService,
    private readonly activation: RegulationActivationService,
    private readonly audit: AuditWriterService,
  ) {}

  async create(
    scope: BusinessExecutionScope,
    matchId: string,
    input: ProgressionProposal,
    key: string,
  ) {
    const intent = Object.freeze({
      ...input,
      correctionReason: businessText(input.correctionReason, 'reason'),
      supportingBasis: businessText(input.supportingBasis, 'reason'),
    });
    return this.execution.executeCritical(
      this.scope(scope, matchId, false, 'PREPARE'),
      async (context) => {
        const match = await context.db.match.findUniqueOrThrow({ where: { id: matchId } });
        const predecessor = intent.predecessorVersionId
          ? await context.db.matchProgressionCorrectionVersion.findFirst({
              where: { id: intent.predecessorVersionId, matchId },
            })
          : null;
        if (intent.predecessorVersionId && !predecessor) throw missing();
        return {
          action: predecessor
            ? 'MATCH_PROGRESSION_CORRECTION_SUCCESSOR_CREATED'
            : 'MATCH_PROGRESSION_CORRECTION_CREATED',
          key,
          targetId: matchId,
          payload: {
            seasonId: match.seasonId,
            expectedMatchRevision: intent.expectedMatchRevision,
            ...(predecessor
              ? {
                  predecessorVersionId: predecessor.id,
                  ...(intent.expectedRevision ? { expectedRevision: intent.expectedRevision } : {}),
                  ...(intent.expectedCaseRevision
                    ? { expectedCaseRevision: intent.expectedCaseRevision }
                    : {}),
                }
              : {}),
            contentDigest: resultsDigest(intent),
            reviewedBasisDigest: resultsDigest([
              intent.expectedMatchRevision,
              intent.reviewedScheduleRevisionId,
              intent.reviewedReportVersionId ?? null,
            ]),
          },
        };
      },
      async (context) => {
        const match = await context.db.match.findUniqueOrThrow({ where: { id: matchId } });
        const { resolvedAt } = await resolveEffectiveRegulationWithInstant(
          context,
          match.seasonId,
          this.activation,
        );
        await this.reviewMatch(context, match, intent);
        if (context.executionActor?.kind !== 'ACCOUNT') throw denied();
        let proposalCase = await context.db.matchProgressionCorrectionCase.findUnique({
          where: { matchId },
        });
        if (proposalCase?.currentDraftVersionId) throw conflict();
        if (!proposalCase)
          proposalCase = await context.db.matchProgressionCorrectionCase.create({
            data: { seasonId: match.seasonId, matchId },
          });
        const last = await context.db.matchProgressionCorrectionVersion.findFirst({
          where: { caseId: proposalCase.id },
          orderBy: { versionNumber: 'desc' },
        });
        if (last) {
          if (
            intent.predecessorVersionId !== last.id ||
            !['APPROVED', 'RETURNED', 'REJECTED', 'WITHDRAWN'].includes(last.state) ||
            !intent.expectedCaseRevision
          )
            throw conflict('BASIS_CHANGED');
          assertRevision(proposalCase.revision, intent.expectedCaseRevision);
          if (intent.expectedRevision) assertRevision(last.revision, intent.expectedRevision);
        } else if (intent.predecessorVersionId) throw conflict('BASIS_CHANGED');
        const created = await context.db.matchProgressionCorrectionVersion.create({
          data: {
            seasonId: match.seasonId,
            caseId: proposalCase.id,
            matchId,
            versionNumber: (last?.versionNumber ?? 0) + 1,
            predecessorVersionId: last?.id ?? null,
            preparedBy: context.executionActor.accountId,
            expectedMatchRevision: match.revision,
            reviewedReportVersionId: intent.reviewedReportVersionId ?? null,
            reviewedScheduleRevisionId: intent.reviewedScheduleRevisionId,
            beforeState: match.state,
            beforeKickoff: match.actualKickoff,
            beforeEnd: match.actualEnd,
            proposedState: intent.proposedState,
            proposedKickoff: intent.proposedState === 'IN_PROGRESS' ? match.actualKickoff : null,
            proposedEnd: null,
            correctionReason: intent.correctionReason,
            supportingBasis: intent.supportingBasis,
          },
        });
        await context.db.matchProgressionCorrectionCase.update({
          where: { id: proposalCase.id },
          data: {
            currentDraftVersionId: created.id,
            updatedAt: resolvedAt,
            ...(last ? { revision: { increment: 1 } } : {}),
          },
        });
        await this.audit.append(context, {
          action: last
            ? 'MATCH_PROGRESSION_CORRECTION_SUCCESSOR_CREATED'
            : 'MATCH_PROGRESSION_CORRECTION_CREATED',
          actor: context.executionActor,
          objectKind: 'MatchProgressionCorrectionCase',
          objectId: proposalCase.id,
          seasonId: match.seasonId,
          outcome: 'SUCCESS',
          reason: intent.correctionReason,
          after: {
            ...proposalHistory(created),
            ...(last ? { predecessorVersionId: last.id } : {}),
          },
        });
        await context.recheckAuthority();
        return { status: 201, data: { id: created.id, revision: created.revision.toString() } };
      },
      async (_context, result) => result,
    );
  }

  inspect(scope: BusinessExecutionScope, versionId: string) {
    return this.execution.execute(this.scope(scope, versionId, true, 'READ'), (context) =>
      this.assess(context, versionId),
    );
  }

  reviseDraft(
    scope: BusinessExecutionScope,
    versionId: string,
    input: ProgressionProposal & ReportReview,
  ) {
    const intent = Object.freeze({
      ...input,
      correctionReason: businessText(input.correctionReason, 'reason'),
      supportingBasis: businessText(input.supportingBasis, 'reason'),
    });
    if (intent.predecessorVersionId) throw invalid();
    return this.execution.execute(
      this.scope(scope, versionId, true, 'PREPARE'),
      async (context) => {
        const initial = await context.db.matchProgressionCorrectionVersion.findUniqueOrThrow({
          where: { id: versionId },
        });
        const { resolvedAt } = await resolveEffectiveRegulationWithInstant(
          context,
          initial.seasonId,
          this.activation,
        );
        const assessment = await this.assess(context, versionId);
        const { version, match } = assessment;
        const proposalCase = await context.db.matchProgressionCorrectionCase.findUniqueOrThrow({
          where: { id: version.caseId },
        });
        assertRevision(version.revision, intent.expectedRevision);
        assertRevision(proposalCase.revision, intent.expectedCaseRevision);
        if (version.state !== 'DRAFT' || proposalCase.currentDraftVersionId !== versionId)
          throw conflict();
        if (
          assessment.contentDigest !== intent.reviewedContentDigest ||
          assessment.basisDigest !== intent.reviewedBasisDigest
        )
          throw conflict('BASIS_CHANGED');
        await this.reviewMatch(context, match, intent);
        if (context.executionActor?.kind !== 'ACCOUNT') throw denied();
        const updated = await context.db.matchProgressionCorrectionVersion.update({
          where: { id: versionId },
          data: {
            expectedMatchRevision: match.revision,
            reviewedReportVersionId: intent.reviewedReportVersionId ?? null,
            reviewedScheduleRevisionId: intent.reviewedScheduleRevisionId,
            beforeState: match.state,
            beforeKickoff: match.actualKickoff,
            beforeEnd: match.actualEnd,
            proposedState: intent.proposedState,
            proposedKickoff: intent.proposedState === 'IN_PROGRESS' ? match.actualKickoff : null,
            proposedEnd: null,
            correctionReason: intent.correctionReason,
            supportingBasis: intent.supportingBasis,
            revision: { increment: 1 },
          },
        });
        await context.db.matchProgressionCorrectionVersionEditor.upsert({
          where: {
            versionId_accountId: { versionId, accountId: context.executionActor.accountId },
          },
          create: {
            versionId,
            accountId: context.executionActor.accountId,
            firstEditedAt: resolvedAt,
          },
          update: {},
        });
        await context.db.matchProgressionCorrectionCase.update({
          where: { id: version.caseId },
          data: { revision: { increment: 1 }, updatedAt: resolvedAt },
        });
        await this.audit.append(context, {
          action: 'MATCH_PROGRESSION_CORRECTION_DRAFT_REVISED',
          actor: context.executionActor,
          objectKind: 'MatchProgressionCorrectionCase',
          objectId: version.caseId,
          seasonId: version.seasonId,
          outcome: 'SUCCESS',
          reason: intent.correctionReason,
          before: { ...proposalHistory(version), contentDigest: assessment.contentDigest },
          after: { ...proposalHistory(updated), contentDigest: resultsDigest(updated) },
        });
        await context.recheckAuthority();
        return { id: versionId, revision: updated.revision.toString(), state: updated.state };
      },
    );
  }

  private async reviewMatch(
    context: TransactionContext,
    match: Match,
    intent: ProgressionProposal,
  ) {
    assertRevision(match.revision, intent.expectedMatchRevision);
    if (
      match.officialReportVersionId ||
      !['IN_PROGRESS', 'ENDED'].includes(match.state) ||
      (intent.proposedState === 'IN_PROGRESS' && match.state !== 'ENDED') ||
      !['IN_PROGRESS', 'NOT_STARTED'].includes(intent.proposedState)
    )
      throw conflict();
    if (
      await context.db.matchReportVersion.count({
        where: { matchId: match.id, state: 'CONFIRMED' },
      })
    )
      throw conflict();
    if (match.currentScheduleRevisionId !== intent.reviewedScheduleRevisionId)
      throw conflict('BASIS_CHANGED');
    const pendingReport = await context.db.matchReportVersion.findFirst({
      where: { matchId: match.id, state: 'PENDING', baseOfficialReportVersionId: null },
    });
    if ((pendingReport?.id ?? null) !== (intent.reviewedReportVersionId ?? null))
      throw conflict('BASIS_CHANGED');
  }

  submit(scope: BusinessExecutionScope, versionId: string, input: ReportReview) {
    const intent = Object.freeze({ ...input });
    return this.execution.execute(
      this.scope(scope, versionId, true, 'PREPARE'),
      async (context) => {
        const assessment = await this.assess(context, versionId);
        await this.check(context, assessment, intent, 'DRAFT');
        const { resolvedAt } = await resolveEffectiveRegulationWithInstant(
          context,
          assessment.version.seasonId,
          this.activation,
        );
        const updated = await context.db.matchProgressionCorrectionVersion.update({
          where: { id: versionId },
          data: { state: 'PENDING', submittedAt: resolvedAt, revision: { increment: 1 } },
        });
        await context.db.matchProgressionCorrectionCase.update({
          where: { id: updated.caseId },
          data: { currentDraftVersionId: null, revision: { increment: 1 }, updatedAt: resolvedAt },
        });
        await this.audit.append(context, {
          action: 'MATCH_PROGRESSION_CORRECTION_SUBMITTED',
          actor: context.executionActor!,
          objectKind: 'MatchProgressionCorrectionCase',
          objectId: updated.caseId,
          seasonId: updated.seasonId,
          outcome: 'SUCCESS',
          before: proposalHistory(assessment.version),
          after: proposalHistory(updated),
        });
        await context.recheckAuthority();
        return { id: versionId, revision: updated.revision.toString(), state: updated.state };
      },
    );
  }

  async process(
    scope: BusinessExecutionScope,
    versionId: string,
    action: 'return' | 'reject' | 'withdraw',
    input: ReportProcessing,
  ) {
    const intent = Object.freeze({ ...input, reason: businessText(input.reason, 'reason') });
    const transitions = {
      return: { state: 'RETURNED', audit: 'MATCH_PROGRESSION_CORRECTION_RETURNED' },
      reject: { state: 'REJECTED', audit: 'MATCH_PROGRESSION_CORRECTION_REJECTED' },
      withdraw: { state: 'WITHDRAWN', audit: 'MATCH_PROGRESSION_CORRECTION_WITHDRAWN' },
    } as const;
    if (!Object.hasOwn(transitions, action)) throw invalid();
    return this.execution.execute(
      this.scope(scope, versionId, true, action === 'withdraw' ? 'PREPARE' : 'DECIDE'),
      async (context) => {
        const version = await context.db.matchProgressionCorrectionVersion.findUniqueOrThrow({
          where: { id: versionId },
        });
        const proposalCase = await context.db.matchProgressionCorrectionCase.findUniqueOrThrow({
          where: { id: version.caseId },
        });
        assertRevision(version.revision, intent.expectedRevision);
        assertRevision(proposalCase.revision, intent.expectedCaseRevision);
        if (version.state !== 'PENDING' || intent.submittedVersionId !== versionId)
          throw conflict();
        if (context.executionActor?.kind !== 'ACCOUNT') throw denied();
        const accountId = context.executionActor.accountId;
        if (
          action === 'withdraw'
            ? version.preparedBy !== accountId
            : version.preparedBy === accountId ||
              !!(await context.db.matchProgressionCorrectionVersionEditor.count({
                where: { versionId, accountId },
              }))
        )
          throw denied();
        const { resolvedAt } = await resolveEffectiveRegulationWithInstant(
          context,
          version.seasonId,
          this.activation,
        );
        const transition = transitions[action];
        const updated = await context.db.matchProgressionCorrectionVersion.update({
          where: { id: versionId },
          data: {
            state: transition.state,
            decidedBy: accountId,
            decidedAt: resolvedAt,
            decisionReason: intent.reason,
            revision: { increment: 1 },
          },
        });
        await context.db.matchProgressionCorrectionCase.update({
          where: { id: version.caseId },
          data: { revision: { increment: 1 }, updatedAt: resolvedAt },
        });
        await this.audit.append(context, {
          action: transition.audit,
          actor: context.executionActor,
          objectKind: 'MatchProgressionCorrectionCase',
          objectId: version.caseId,
          seasonId: version.seasonId,
          outcome: 'SUCCESS',
          reason: intent.reason,
          before: proposalHistory(version),
          after: proposalHistory(updated),
        });
        await context.recheckAuthority();
        return { id: versionId, revision: updated.revision.toString(), state: updated.state };
      },
    );
  }

  approve(
    scope: BusinessExecutionScope,
    versionId: string,
    input: ReportReview & { submittedVersionId: string },
    key: string,
  ) {
    versionId = uuid(versionId);
    const intent = Object.freeze({ ...input, submittedVersionId: uuid(input.submittedVersionId) });
    return this.execution.executeCritical(
      this.scope(scope, versionId, true, 'DECIDE'),
      async (context) => {
        const version = await context.db.matchProgressionCorrectionVersion.findUniqueOrThrow({
          where: { id: versionId },
        });
        return {
          action: 'MATCH_PROGRESSION_CORRECTION_APPROVED',
          key,
          targetId: versionId,
          payload: {
            seasonId: version.seasonId,
            submittedVersionId: intent.submittedVersionId,
            expectedRevision: intent.expectedRevision,
            expectedCaseRevision: intent.expectedCaseRevision,
            expectedMatchRevision: intent.expectedMatchRevision,
            contentDigest: intent.reviewedContentDigest,
            reviewedBasisDigest: intent.reviewedBasisDigest,
          },
        };
      },
      async (context) => {
        const assessment = await this.assess(context, versionId);
        await this.check(context, assessment, intent, 'PENDING');
        const { version, match } = assessment;
        if (intent.submittedVersionId !== versionId) throw conflict('BASIS_CHANGED');
        if (context.executionActor?.kind !== 'ACCOUNT') throw denied();
        const accountId = context.executionActor.accountId;
        if (
          accountId === version.preparedBy ||
          (await context.db.matchProgressionCorrectionVersionEditor.count({
            where: { versionId, accountId },
          }))
        )
          throw denied();
        const { resolvedAt } = await resolveEffectiveRegulationWithInstant(
          context,
          version.seasonId,
          this.activation,
        );
        const updated = await context.db.matchProgressionCorrectionVersion.update({
          where: { id: versionId },
          data: {
            state: 'APPROVED',
            decidedAt: resolvedAt,
            decidedBy: accountId,
            revision: { increment: 1 },
          },
        });
        const pendingReport = await context.db.matchReportVersion.findFirst({
          where: { matchId: match.id, state: 'PENDING', baseOfficialReportVersionId: null },
        });
        if (pendingReport && pendingReport.id !== version.reviewedReportVersionId)
          throw conflict('BASIS_CHANGED');
        if (pendingReport) {
          context.assertLockCoverage([
            { kind: 'matchReportCase', key: pendingReport.caseId, mode: 'exclusive' },
            { kind: 'matchReportVersion', key: pendingReport.id, mode: 'exclusive' },
          ]);
          const returned = await context.db.matchReportVersion.update({
            where: { id: pendingReport.id },
            data: {
              state: 'RETURNED',
              decidedAt: resolvedAt,
              decidedBy: accountId,
              decisionReason: version.correctionReason,
              revision: { increment: 1 },
            },
          });
          await context.db.matchReportProgressionReturn.create({
            data: {
              matchId: match.id,
              reportVersionId: pendingReport.id,
              correctionVersionId: versionId,
              createdAt: resolvedAt,
            },
          });
          const returnedCase = await context.db.matchReportCase.update({
            where: { id: pendingReport.caseId },
            data: { revision: { increment: 1 }, updatedAt: resolvedAt },
          });
          await this.audit.append(context, {
            action: 'MATCH_REPORT_RETURNED_BY_PROGRESSION',
            actor: context.executionActor,
            objectKind: 'MatchReportCase',
            objectId: pendingReport.caseId,
            seasonId: pendingReport.seasonId,
            outcome: 'SUCCESS',
            reason: version.correctionReason!,
            before: {
              matchId: match.id,
              reportVersionId: pendingReport.id,
              revision: pendingReport.revision.toString(),
              state: pendingReport.state,
            },
            after: {
              matchId: match.id,
              reportVersionId: returned.id,
              revision: returned.revision.toString(),
              state: returned.state,
              correctionVersionId: versionId,
              caseRevision: returnedCase.revision.toString(),
            },
          });
        }
        const changed = await context.db.match.update({
          where: { id: match.id },
          data: {
            state: version.proposedState,
            actualKickoff: version.proposedKickoff,
            actualEnd: version.proposedEnd,
            revision: { increment: 1 },
            updatedAt: resolvedAt,
          },
        });
        await context.db.matchProgressionCorrectionCase.update({
          where: { id: version.caseId },
          data: {
            currentAcceptedVersionId: versionId,
            revision: { increment: 1 },
            updatedAt: resolvedAt,
          },
        });
        await this.audit.append(context, {
          action: 'MATCH_PROGRESSION_CORRECTION_APPROVED',
          actor: context.executionActor,
          objectKind: 'MatchProgressionCorrectionCase',
          objectId: version.caseId,
          seasonId: version.seasonId,
          outcome: 'SUCCESS',
          reason: version.correctionReason!,
          before: proposalHistory(version),
          after: {
            ...proposalHistory(updated),
            ...(pendingReport ? { reportVersionId: pendingReport.id } : {}),
          },
        });
        await this.audit.append(context, {
          action: 'MATCH_ACTUAL_REVERSED',
          actor: context.executionActor,
          objectKind: 'Match',
          objectId: match.id,
          seasonId: match.seasonId,
          outcome: 'SUCCESS',
          reason: version.correctionReason!,
          before: {
            revision: match.revision.toString(),
            state: match.state,
            actualKickoff: match.actualKickoff?.toISOString() ?? null,
            actualEnd: match.actualEnd?.toISOString() ?? null,
            versionId,
          },
          after: {
            revision: changed.revision.toString(),
            state: changed.state,
            actualKickoff: changed.actualKickoff?.toISOString() ?? null,
            actualEnd: changed.actualEnd?.toISOString() ?? null,
            versionId,
          },
        });
        await context.recheckAuthority();
        return {
          status: 200,
          data: { id: versionId, revision: updated.revision.toString(), relatedId: match.id },
        };
      },
      async (_context, result) => result,
    );
  }

  private async assess(context: TransactionContext, versionId: string) {
    const version = await context.db.matchProgressionCorrectionVersion.findUniqueOrThrow({
      where: { id: versionId },
    });
    const match = await context.db.match.findUniqueOrThrow({ where: { id: version.matchId } });
    const report = version.reviewedReportVersionId
      ? await context.db.matchReportVersion.findUniqueOrThrow({
          where: { id: version.reviewedReportVersionId },
        })
      : null;
    return {
      version,
      match,
      contentDigest: resultsDigest(version),
      basisDigest: resultsDigest([match, report]),
    };
  }

  private async check(
    context: TransactionContext,
    assessment: Awaited<ReturnType<ProgressionCorrectionsService['assess']>>,
    intent: ReportReview,
    state: 'DRAFT' | 'PENDING',
  ) {
    const { version, match } = assessment;
    const pendingReport = await context.db.matchReportVersion.findFirst({
      where: { matchId: match.id, state: 'PENDING', baseOfficialReportVersionId: null },
      select: { id: true },
    });
    if ((pendingReport?.id ?? null) !== version.reviewedReportVersionId)
      throw conflict('BASIS_CHANGED');
    const proposalCase = await context.db.matchProgressionCorrectionCase.findUniqueOrThrow({
      where: { id: version.caseId },
    });
    assertRevision(version.revision, intent.expectedRevision);
    assertRevision(proposalCase.revision, intent.expectedCaseRevision);
    assertRevision(match.revision, intent.expectedMatchRevision);
    if (
      version.state !== state ||
      match.officialReportVersionId ||
      !version.correctionReason ||
      !version.supportingBasis
    )
      throw conflict();
    if (
      await context.db.matchReportVersion.count({
        where: { matchId: match.id, state: 'CONFIRMED' },
      })
    )
      throw conflict();
    if (
      assessment.contentDigest !== intent.reviewedContentDigest ||
      assessment.basisDigest !== intent.reviewedBasisDigest ||
      match.revision !== version.expectedMatchRevision ||
      match.currentScheduleRevisionId !== version.reviewedScheduleRevisionId ||
      match.state !== version.beforeState ||
      match.actualKickoff?.getTime() !== version.beforeKickoff?.getTime() ||
      match.actualEnd?.getTime() !== version.beforeEnd?.getTime()
    )
      throw conflict('BASIS_CHANGED');
  }

  private scope(
    scope: BusinessExecutionScope,
    id: string,
    versionTarget: boolean,
    access: 'READ' | 'PREPARE' | 'DECIDE',
  ): BusinessExecutionScope {
    scope = snapshotBusinessScope(scope);
    const target = async (db: Prisma.TransactionClient) => {
      const version = versionTarget
        ? await db.matchProgressionCorrectionVersion.findUnique({ where: { id } })
        : null;
      const match = await db.match.findUnique({
        where: { id: versionTarget ? (version?.matchId ?? id) : id },
      });
      return { version, match: versionTarget && !version ? null : match };
    };
    return {
      ...scope,
      discover: async (db) => {
        const { version, match } = await target(db);
        if (!match) return [...((await scope.discover?.(db)) ?? [])];
        const existingCase = version
          ? null
          : await db.matchProgressionCorrectionCase.findUnique({ where: { matchId: match.id } });
        const predecessor = existingCase
          ? await db.matchProgressionCorrectionVersion.findFirst({
              where: { caseId: existingCase.id },
              orderBy: { versionNumber: 'desc' },
              select: { id: true },
            })
          : null;
        const reportCase =
          access === 'READ'
            ? null
            : await db.matchReportCase.findUnique({ where: { matchId: match.id } });
        const pendingReport =
          access === 'READ'
            ? null
            : await db.matchReportVersion.findFirst({
                where: { matchId: match.id, state: 'PENDING', baseOfficialReportVersionId: null },
                select: { id: true },
              });
        const reportVersionIds = new Set<string>(
          access === 'READ'
            ? []
            : [pendingReport?.id, version?.reviewedReportVersionId].filter(
                (value): value is string => Boolean(value),
              ),
        );
        return [
          ...((await scope.discover?.(db)) ?? []),
          { kind: 'season', key: match.seasonId, mode: access === 'READ' ? 'shared' : 'exclusive' },
          ...(access === 'READ' ? [] : await this.activation.discoverWaiting(db, match.seasonId)),
          { kind: 'match', key: match.id, mode: access === 'READ' ? 'shared' : 'exclusive' },
          ...(existingCase
            ? [
                {
                  kind: 'matchProgressionCorrectionCase' as const,
                  key: existingCase.id,
                  mode: 'exclusive' as const,
                },
              ]
            : []),
          ...(predecessor
            ? [
                {
                  kind: 'matchProgressionCorrectionVersion' as const,
                  key: predecessor.id,
                  mode: 'shared' as const,
                },
              ]
            : []),
          ...(reportCase
            ? [{ kind: 'matchReportCase' as const, key: reportCase.id, mode: 'exclusive' as const }]
            : []),
          ...[...reportVersionIds].map((reportVersionId) => ({
            kind: 'matchReportVersion' as const,
            key: reportVersionId,
            mode: 'exclusive' as const,
          })),
          ...(version
            ? [
                {
                  kind: 'matchProgressionCorrectionCase' as const,
                  key: version.caseId,
                  mode: 'exclusive' as const,
                },
                {
                  kind: 'matchProgressionCorrectionVersion' as const,
                  key: version.id,
                  mode: 'exclusive' as const,
                },
              ]
            : []),
        ];
      },
      authority: async (context, now) => {
        await scope.authority(context, now);
        const { match } = await target(context.db);
        if (!match || scope.principal.kind !== 'session') throw missing();
        const roles =
          access === 'READ'
            ? ['RESULTS_OFFICER', 'SEASON_MANAGER']
            : access === 'DECIDE'
              ? ['SEASON_MANAGER']
              : ['RESULTS_OFFICER'];
        if (!(await hasSeasonRole(context.db, scope.principal.accountId, roles, match.seasonId)))
          throw denied();
      },
    };
  }
}

function proposalHistory(version: MatchProgressionCorrectionVersion) {
  return {
    matchId: version.matchId,
    versionId: version.id,
    revision: version.revision.toString(),
    state: version.state,
  };
}
