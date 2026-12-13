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
import { parseUtcInstant } from '../platform/utc-instant';
import { resultsDigest } from './report-validation';
import { ResultsExecution } from './results-execution';
import type { ReportReview, ReportProcessing } from './match-reports.service';

export type ProgressionProposal = {
  expectedMatchRevision: string;
  expectedCaseRevision?: string;
  expectedRevision?: string;
  predecessorVersionId?: string;
  reviewedScheduleRevisionId: string;
  reviewedReportVersionId?: string | null;
  proposedState: 'NOT_STARTED' | 'IN_PROGRESS';
  proposedKickoff?: string | null;
  proposedEnd?: string | null;
  correctionReason: string;
  supportingBasis: string;
};

export type ProgressionDraftUpdate = {
  expectedRevision: string;
  expectedCaseRevision: string;
  expectedMatchRevision?: string;
  reviewedScheduleRevisionId?: string;
  reviewedReportVersionId?: string | null;
  proposedState?: 'NOT_STARTED' | 'IN_PROGRESS';
  proposedKickoff?: string | null;
  proposedEnd?: string | null;
  correctionReason?: string;
  supportingBasis?: string;
  reviewedContentDigest?: string;
  reviewedBasisDigest?: string;
};

export async function assessProgressionCorrection(context: TransactionContext, versionId: string) {
  const version = await context.db.matchProgressionCorrectionVersion.findUniqueOrThrow({
    where: { id: versionId },
  });
  const match = await context.db.match.findUniqueOrThrow({ where: { id: version.matchId } });
  const report = version.reviewedReportVersionId
    ? await context.db.matchReportVersion.findUnique({
        where: { id: version.reviewedReportVersionId },
      })
    : null;
  return {
    version,
    match,
    report,
    contentDigest: resultsDigest(version),
    basisDigest: resultsDigest([match, report]),
  };
}

/** Separate factual-reversal proposals never mutate the recorded occurrence until approval. */
export class ProgressionCorrectionsService {
  private readonly resultsExecution: ResultsExecution;

  constructor(
    private readonly execution: BusinessExecutionService,
    private readonly activation: RegulationActivationService,
    private readonly audit: AuditWriterService,
  ) {
    this.resultsExecution = new ResultsExecution(execution);
  }

  async create(
    scope: BusinessExecutionScope,
    matchId: string,
    input: ProgressionProposal,
    key: string,
  ) {
    return this.createProposal(scope, uuid(matchId), false, input, key);
  }

  async createSuccessor(
    scope: BusinessExecutionScope,
    versionId: string,
    input: ProgressionProposal & { expectedCaseRevision: string; predecessorVersionId: string },
    key: string,
  ) {
    versionId = uuid(versionId);
    if (uuid(input.predecessorVersionId) !== versionId) throw invalid();
    return this.createProposal(
      scope,
      versionId,
      true,
      { ...input, predecessorVersionId: versionId },
      key,
    );
  }

  private async createProposal(
    scope: BusinessExecutionScope,
    targetId: string,
    versionTarget: boolean,
    input: ProgressionProposal,
    key: string,
  ) {
    const parsedKickoff =
      input.proposedKickoff === undefined || input.proposedKickoff === null
        ? null
        : parseUtcInstant(input.proposedKickoff).toISOString();
    const parsedEnd =
      input.proposedEnd === undefined || input.proposedEnd === null
        ? null
        : parseUtcInstant(input.proposedEnd).toISOString();
    if (parsedEnd !== null || (input.proposedState === 'NOT_STARTED' && parsedKickoff !== null))
      throw invalid();
    const intent = Object.freeze({
      ...input,
      reviewedScheduleRevisionId: uuid(input.reviewedScheduleRevisionId),
      reviewedReportVersionId:
        input.reviewedReportVersionId === undefined || input.reviewedReportVersionId === null
          ? undefined
          : uuid(input.reviewedReportVersionId),
      predecessorVersionId:
        input.predecessorVersionId === undefined ? undefined : uuid(input.predecessorVersionId),
      proposedKickoff: parsedKickoff,
      proposedEnd: parsedEnd,
      correctionReason: businessText(input.correctionReason, 'reason'),
      supportingBasis: businessText(input.supportingBasis, 'reason'),
    });
    return this.resultsExecution.executeIntent(
      this.scope(scope, targetId, versionTarget, 'PREPARE'),
      async (context) => {
        const matchId = versionTarget
          ? (
              await context.db.matchProgressionCorrectionVersion.findUniqueOrThrow({
                where: { id: targetId },
                select: { matchId: true },
              })
            ).matchId
          : targetId;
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
        const matchId = versionTarget
          ? (
              await context.db.matchProgressionCorrectionVersion.findUniqueOrThrow({
                where: { id: targetId },
                select: { matchId: true },
              })
            ).matchId
          : targetId;
        const match = await context.db.match.findUniqueOrThrow({ where: { id: matchId } });
        const { resolvedAt } = await resolveEffectiveRegulationWithInstant(
          context,
          match.seasonId,
          this.activation,
        );
        await this.reviewMatch(context, match, intent);
        if (context.executionActor?.kind !== 'ACCOUNT') throw denied();
        if (
          await context.db.matchProgressionCorrectionVersion.count({
            where: { matchId, state: 'PENDING' },
          })
        )
          throw conflict('STATE_CONFLICT', 'Đang có đề nghị đảo tiến trình chờ xử lý.');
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
        return { status: 201, data: { id: created.id, revision: created.revision.toString() } };
      },
      async (_context, result) => result,
    );
  }

  inspect(scope: BusinessExecutionScope, versionId: string) {
    versionId = uuid(versionId);
    return this.execution.execute(this.scope(scope, versionId, true, 'READ'), (context) =>
      this.assess(context, versionId),
    );
  }

  reviseDraft(
    scope: BusinessExecutionScope,
    versionId: string,
    input: ProgressionDraftUpdate & { predecessorVersionId?: string },
  ) {
    versionId = uuid(versionId);
    if (input.predecessorVersionId) throw invalid();
    const parsedKickoff =
      input.proposedKickoff === undefined || input.proposedKickoff === null
        ? input.proposedKickoff
        : parseUtcInstant(input.proposedKickoff).toISOString();
    const parsedEnd =
      input.proposedEnd === undefined || input.proposedEnd === null
        ? input.proposedEnd
        : parseUtcInstant(input.proposedEnd).toISOString();
    if (parsedEnd !== undefined && parsedEnd !== null) throw invalid();
    const reasonInput =
      input.correctionReason === undefined
        ? undefined
        : businessText(input.correctionReason, 'reason');
    const basisInput =
      input.supportingBasis === undefined
        ? undefined
        : businessText(input.supportingBasis, 'reason');
    return this.execution.execute(
      this.scope(scope, versionId, true, 'PREPARE'),
      async (context) => {
        const assessment = await this.assess(context, versionId);
        const { version, match } = assessment;
        const { resolvedAt } = await resolveEffectiveRegulationWithInstant(
          context,
          version.seasonId,
          this.activation,
        );
        const proposalCase = await context.db.matchProgressionCorrectionCase.findUniqueOrThrow({
          where: { id: version.caseId },
        });
        assertRevision(version.revision, input.expectedRevision);
        assertRevision(proposalCase.revision, input.expectedCaseRevision);
        if (version.state !== 'DRAFT' || proposalCase.currentDraftVersionId !== versionId)
          throw conflict();
        if (
          (input.reviewedContentDigest !== undefined &&
            assessment.contentDigest !== input.reviewedContentDigest) ||
          (input.reviewedBasisDigest !== undefined &&
            assessment.basisDigest !== input.reviewedBasisDigest)
        )
          throw conflict('BASIS_CHANGED');
        const nextProposedState = (input.proposedState ?? version.proposedState) as
          'NOT_STARTED' | 'IN_PROGRESS';
        if (
          nextProposedState === 'NOT_STARTED' &&
          parsedKickoff !== undefined &&
          parsedKickoff !== null
        )
          throw invalid();
        const effective: ProgressionProposal = {
          expectedMatchRevision:
            input.expectedMatchRevision ?? version.expectedMatchRevision.toString(),
          reviewedScheduleRevisionId:
            input.reviewedScheduleRevisionId !== undefined
              ? uuid(input.reviewedScheduleRevisionId)
              : version.reviewedScheduleRevisionId,
          reviewedReportVersionId:
            input.reviewedReportVersionId === undefined
              ? (version.reviewedReportVersionId ?? undefined)
              : input.reviewedReportVersionId === null
                ? undefined
                : uuid(input.reviewedReportVersionId),
          proposedState: nextProposedState,
          proposedKickoff: parsedKickoff ?? null,
          proposedEnd: null,
          correctionReason: reasonInput ?? businessText(version.correctionReason ?? '', 'reason'),
          supportingBasis: basisInput ?? businessText(version.supportingBasis ?? '', 'reason'),
        };
        await this.reviewMatch(context, match, effective);
        if (context.executionActor?.kind !== 'ACCOUNT') throw denied();
        const updated = await context.db.matchProgressionCorrectionVersion.update({
          where: { id: versionId },
          data: {
            expectedMatchRevision: match.revision,
            reviewedReportVersionId: effective.reviewedReportVersionId ?? null,
            reviewedScheduleRevisionId: effective.reviewedScheduleRevisionId,
            beforeState: match.state,
            beforeKickoff: match.actualKickoff,
            beforeEnd: match.actualEnd,
            proposedState: effective.proposedState,
            proposedKickoff: effective.proposedState === 'IN_PROGRESS' ? match.actualKickoff : null,
            proposedEnd: null,
            correctionReason: effective.correctionReason,
            supportingBasis: effective.supportingBasis,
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
          reason: effective.correctionReason,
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
      intent.proposedState === 'IN_PROGRESS' &&
      intent.proposedKickoff !== undefined &&
      intent.proposedKickoff !== null &&
      parseUtcInstant(intent.proposedKickoff).getTime() !== match.actualKickoff?.getTime()
    )
      throw invalid();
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
    versionId = uuid(versionId);
    const intent = Object.freeze({ ...input });
    return this.execution.execute(
      this.scope(scope, versionId, true, 'PREPARE'),
      async (context) => {
        const assessment = await this.assess(context, versionId);
        await this.check(context, assessment, intent, 'DRAFT');
        const proposalCase = await context.db.matchProgressionCorrectionCase.findUniqueOrThrow({
          where: { id: assessment.version.caseId },
        });
        if (proposalCase.currentDraftVersionId !== versionId) throw conflict();
        if (
          await context.db.matchProgressionCorrectionVersion.count({
            where: { matchId: assessment.match.id, state: 'PENDING', id: { not: versionId } },
          })
        )
          throw conflict('STATE_CONFLICT', 'Đang có đề nghị đảo tiến trình chờ xử lý.');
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
    versionId = uuid(versionId);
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
    return this.resultsExecution.executeIntent(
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
        return {
          status: 200,
          data: { id: versionId, revision: updated.revision.toString(), relatedId: match.id },
        };
      },
      async (_context, result) => result,
    );
  }

  private assess(context: TransactionContext, versionId: string) {
    return assessProgressionCorrection(context, versionId);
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
        const accountId = scope.principal.accountId;
        if (
          !(await hasSeasonRole(
            context.db,
            accountId,
            ['RESULTS_OFFICER', 'SEASON_MANAGER'],
            match.seasonId,
          ))
        )
          throw missing();
        if (
          access === 'DECIDE' &&
          !(await hasSeasonRole(context.db, accountId, ['SEASON_MANAGER'], match.seasonId))
        )
          throw denied();
        if (
          access === 'PREPARE' &&
          !(await hasSeasonRole(context.db, accountId, ['RESULTS_OFFICER'], match.seasonId))
        )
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
