import type { BusinessExecutionScope } from '../platform/business-execution';
import { BusinessExecutionService } from '../platform/business-execution';
import {
  assertRevision,
  businessText,
  conflict,
  denied,
  invalid,
  uuid,
} from '../identity-access/accounts.dto';
import { assessReport, resultsDigest } from './report-validation';
import { correctionScope, reportScope } from './results-access';
import type { RegulationActivationService } from '../season-regulations/regulation-activation.service';
import { resolveEffectiveRegulationWithInstant } from '../season-regulations/season-write-context';
import { AuditWriterService } from '../audit/audit-writer.service';
import { copyReport } from './report-content';
import { parseUtcInstant } from '../platform/utc-instant';
import { normalizeMultilineText } from '../platform/business-text';

export type ReportValidationQuery = {
  expectedRevision: string;
  page?: number;
  pageSize?: number;
  reviewedContentDigest?: string;
  reviewedBasisDigest?: string;
};
export type ReportReview = {
  expectedRevision: string;
  expectedCaseRevision: string;
  expectedMatchRevision: string;
  reviewedContentDigest: string;
  reviewedBasisDigest: string;
};
export type CorrectionCreation = {
  expectedMatchRevision: string;
  expectedCaseRevision: string;
  baseOfficialReportVersionId: string;
  correctionReason: string;
};
export type ReportProcessing = {
  expectedRevision: string;
  expectedCaseRevision: string;
  submittedVersionId: string;
  reason: string;
};
export type ReportSuccessor = {
  expectedRevision: string;
  expectedCaseRevision: string;
  expectedMatchRevision: string;
  baseOfficialReportVersionId?: string;
  correctionReason?: string;
};
export type ReportSave = {
  expectedRevision: string;
  expectedCaseRevision: string;
  expectedMatchRevision: string;
  content: {
    actualKickoff?: string | null;
    actualEnd?: string | null;
    refereeName?: string | null;
    originalReportReference?: string | null;
    signatureCrossChecked?: boolean;
    discrepancyReason?: string | null;
    historicalScheduleRevisionId?: string | null;
    reconciliationRequested?: boolean;
    enteredHomeScore?: number | null;
    enteredAwayScore?: number | null;
    goals?: {
      id?: string;
      appearancePlayerId: string;
      goalTypeId: string;
      mainMinute: number;
      addedMinute: number;
    }[];
  };
};

/** Application interface for saved report assessment and processing. */
export class MatchReportsService {
  constructor(
    private readonly execution: BusinessExecutionService,
    private readonly activation: RegulationActivationService,
    private readonly audit: AuditWriterService,
  ) {}

  async createCorrection(
    scope: BusinessExecutionScope,
    matchId: string,
    input: CorrectionCreation,
    key: string,
  ) {
    const intent = Object.freeze({
      ...input,
      correctionReason: businessText(input.correctionReason, 'reason'),
    });
    return this.execution.executeCritical(
      correctionScope(scope, matchId, this.activation),
      async (context) => {
        const match = await context.db.match.findUniqueOrThrow({ where: { id: matchId } });
        return {
          action: 'OFFICIAL_RESULT_CORRECTION_CREATED',
          key,
          targetId: matchId,
          payload: {
            seasonId: match.seasonId,
            baseOfficialReportVersionId: intent.baseOfficialReportVersionId,
            expectedMatchRevision: intent.expectedMatchRevision,
            expectedCaseRevision: intent.expectedCaseRevision,
            reason: intent.correctionReason,
            contentDigest: resultsDigest(intent),
          },
        };
      },
      async (context) => {
        const match = await context.db.match.findUniqueOrThrow({ where: { id: matchId } });
        await resolveEffectiveRegulationWithInstant(context, match.seasonId, this.activation);
        if (match.officialReportVersionId !== intent.baseOfficialReportVersionId)
          throw conflict('BASIS_CHANGED');
        assertRevision(match.revision, intent.expectedMatchRevision);
        const reportCase = await context.db.matchReportCase.findUniqueOrThrow({
          where: { matchId },
        });
        assertRevision(reportCase.revision, intent.expectedCaseRevision);
        if (reportCase.currentDraftVersionId) throw conflict();
        const source = await context.db.matchReportVersion.findUniqueOrThrow({
          where: { id: intent.baseOfficialReportVersionId },
        });
        if (context.executionActor?.kind !== 'ACCOUNT') throw denied();
        const last = await context.db.matchReportVersion.findFirstOrThrow({
          where: { caseId: reportCase.id },
          orderBy: { versionNumber: 'desc' },
        });
        const created = await copyReport(
          context,
          source,
          context.executionActor.accountId,
          last.versionNumber + 1,
          { baseOfficialReportVersionId: source.id, correctionReason: intent.correctionReason },
        );
        await context.db.matchReportCase.update({
          where: { id: reportCase.id },
          data: {
            currentDraftVersionId: created.id,
            revision: { increment: 1 },
            updatedAt: await context.now(),
          },
        });
        await this.audit.append(context, {
          action: 'OFFICIAL_RESULT_CORRECTION_CREATED',
          actor: context.executionActor,
          objectKind: 'MatchReportCase',
          objectId: reportCase.id,
          seasonId: match.seasonId,
          outcome: 'SUCCESS',
          reason: intent.correctionReason,
          after: {
            matchId,
            reportVersionId: created.id,
            revision: created.revision.toString(),
            state: created.state,
            baseOfficialReportVersionId: source.id,
          },
        });
        await context.recheckAuthority();
        return {
          status: 201,
          data: { id: created.id, revision: created.revision.toString(), relatedId: matchId },
        };
      },
      async (_context, result) => result,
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
      return: { state: 'RETURNED', audit: 'MATCH_REPORT_RETURNED' },
      reject: { state: 'REJECTED', audit: 'MATCH_REPORT_REJECTED' },
      withdraw: { state: 'WITHDRAWN', audit: 'MATCH_REPORT_WITHDRAWN' },
    } as const;
    if (!Object.hasOwn(transitions, action)) throw invalid();
    return this.execution.execute(
      reportScope(scope, versionId, action === 'withdraw' ? 'PREPARE' : 'DECIDE', this.activation),
      async (context) => {
        const report = await context.db.matchReportVersion.findUniqueOrThrow({
          where: { id: versionId },
        });
        const reportCase = await context.db.matchReportCase.findUniqueOrThrow({
          where: { id: report.caseId },
        });
        assertRevision(report.revision, intent.expectedRevision);
        assertRevision(reportCase.revision, intent.expectedCaseRevision);
        if (report.state !== 'PENDING' || intent.submittedVersionId !== versionId) throw conflict();
        if (context.executionActor?.kind !== 'ACCOUNT') throw denied();
        const accountId = context.executionActor.accountId;
        if (
          action === 'withdraw'
            ? report.preparedBy !== accountId
            : report.preparedBy === accountId ||
              !!(await context.db.matchReportVersionEditor.count({
                where: { versionId, accountId },
              }))
        )
          throw denied();
        const { resolvedAt } = await resolveEffectiveRegulationWithInstant(
          context,
          report.seasonId,
          this.activation,
        );
        const transition = transitions[action];
        const updated = await context.db.matchReportVersion.update({
          where: { id: versionId },
          data: {
            state: transition.state,
            decidedBy: accountId,
            decidedAt: resolvedAt,
            decisionReason: intent.reason,
            revision: { increment: 1 },
          },
        });
        await context.db.matchReportCase.update({
          where: { id: report.caseId },
          data: { revision: { increment: 1 }, updatedAt: resolvedAt },
        });
        await this.audit.append(context, {
          action: transition.audit,
          actor: context.executionActor,
          objectKind: 'MatchReportCase',
          objectId: report.caseId,
          seasonId: report.seasonId,
          outcome: 'SUCCESS',
          reason: intent.reason,
          before: {
            matchId: report.matchId,
            reportVersionId: versionId,
            revision: report.revision.toString(),
            state: report.state,
          },
          after: {
            matchId: report.matchId,
            reportVersionId: versionId,
            revision: updated.revision.toString(),
            state: updated.state,
          },
        });
        await context.recheckAuthority();
        return { id: versionId, revision: updated.revision.toString(), state: updated.state };
      },
    );
  }

  async successor(
    scope: BusinessExecutionScope,
    versionId: string,
    input: ReportSuccessor,
    key: string,
  ) {
    const intent = Object.freeze({
      ...input,
      ...(input.correctionReason === undefined
        ? {}
        : { correctionReason: businessText(input.correctionReason, 'reason') }),
    });
    return this.execution.executeCritical(
      reportScope(scope, versionId, 'PREPARE', this.activation),
      async (context) => {
        const report = await context.db.matchReportVersion.findUniqueOrThrow({
          where: { id: versionId },
        });
        return {
          action: report.baseOfficialReportVersionId
            ? 'OFFICIAL_RESULT_CORRECTION_SUCCESSOR_CREATED'
            : 'MATCH_REPORT_DRAFT_CREATED',
          key,
          targetId: report.matchId,
          payload: {
            seasonId: report.seasonId,
            expectedMatchRevision: intent.expectedMatchRevision,
            expectedCaseRevision: intent.expectedCaseRevision,
            predecessorVersionId: versionId,
            contentDigest: resultsDigest(intent),
            ...(report.baseOfficialReportVersionId
              ? {
                  baseOfficialReportVersionId: intent.baseOfficialReportVersionId ?? '',
                  expectedRevision: intent.expectedRevision,
                  reason: intent.correctionReason ?? '',
                }
              : {}),
          },
        };
      },
      async (context) => {
        const source = await context.db.matchReportVersion.findUniqueOrThrow({
          where: { id: versionId },
        });
        const reportCase = await context.db.matchReportCase.findUniqueOrThrow({
          where: { id: source.caseId },
        });
        const match = await context.db.match.findUniqueOrThrow({ where: { id: source.matchId } });
        const { resolvedAt } = await resolveEffectiveRegulationWithInstant(
          context,
          source.seasonId,
          this.activation,
        );
        if (
          source.baseOfficialReportVersionId
            ? !intent.baseOfficialReportVersionId ||
              match.officialReportVersionId !== intent.baseOfficialReportVersionId
            : match.officialReportVersionId !== null
        )
          throw conflict('BASIS_CHANGED');
        assertRevision(source.revision, intent.expectedRevision);
        assertRevision(reportCase.revision, intent.expectedCaseRevision);
        assertRevision(match.revision, intent.expectedMatchRevision);
        if (
          !['RETURNED', 'REJECTED', 'WITHDRAWN'].includes(source.state) ||
          reportCase.currentDraftVersionId
        )
          throw conflict();
        if (context.executionActor?.kind !== 'ACCOUNT') throw denied();
        const last = await context.db.matchReportVersion.findFirstOrThrow({
          where: { caseId: source.caseId },
          orderBy: { versionNumber: 'desc' },
        });
        const created = await copyReport(
          context,
          source,
          context.executionActor.accountId,
          last.versionNumber + 1,
          {
            predecessorVersionId: source.id,
            baseOfficialReportVersionId: source.baseOfficialReportVersionId
              ? intent.baseOfficialReportVersionId!
              : null,
            correctionReason: source.baseOfficialReportVersionId ? intent.correctionReason! : null,
          },
        );
        await context.db.matchReportCase.update({
          where: { id: source.caseId },
          data: {
            currentDraftVersionId: created.id,
            revision: { increment: 1 },
            updatedAt: resolvedAt,
          },
        });
        await this.audit.append(context, {
          action: source.baseOfficialReportVersionId
            ? 'OFFICIAL_RESULT_CORRECTION_SUCCESSOR_CREATED'
            : 'MATCH_REPORT_DRAFT_CREATED',
          actor: context.executionActor,
          objectKind: 'MatchReportCase',
          objectId: source.caseId,
          seasonId: source.seasonId,
          outcome: 'SUCCESS',
          reason: intent.correctionReason,
          after: {
            matchId: match.id,
            reportVersionId: created.id,
            revision: created.revision.toString(),
            state: created.state,
            ...(source.baseOfficialReportVersionId
              ? {
                  baseOfficialReportVersionId: intent.baseOfficialReportVersionId!,
                  predecessorVersionId: source.id,
                }
              : {}),
          },
        });
        await context.recheckAuthority();
        return {
          status: 201,
          data: { id: created.id, revision: created.revision.toString(), relatedId: match.id },
        };
      },
      async (_context, result) => result,
    );
  }

  async save(scope: BusinessExecutionScope, versionId: string, input: ReportSave, key: string) {
    const intent: ReportSave = structuredClone(input);
    if (
      Object.keys(intent.content).some(
        (field) =>
          ![
            'actualKickoff',
            'actualEnd',
            'refereeName',
            'originalReportReference',
            'signatureCrossChecked',
            'discrepancyReason',
            'historicalScheduleRevisionId',
            'reconciliationRequested',
            'enteredHomeScore',
            'enteredAwayScore',
            'goals',
          ].includes(field),
      )
    )
      throw invalid();
    for (const field of ['actualKickoff', 'actualEnd'] as const) {
      const value = intent.content[field];
      if (value !== undefined && value !== null)
        intent.content[field] = parseUtcInstant(value).toISOString();
    }
    if (intent.content.refereeName !== undefined && intent.content.refereeName !== null)
      intent.content.refereeName = businessText(intent.content.refereeName, 'name');
    if (intent.content.discrepancyReason !== undefined && intent.content.discrepancyReason !== null)
      intent.content.discrepancyReason = businessText(intent.content.discrepancyReason, 'reason');
    if (
      intent.content.originalReportReference !== undefined &&
      intent.content.originalReportReference !== null
    ) {
      const text = normalizeMultilineText(intent.content.originalReportReference);
      if (
        !text ||
        [...text].length > 500 ||
        text.includes('\0') ||
        Buffer.from(text).toString() !== text
      )
        throw invalid();
      intent.content.originalReportReference = text;
    }
    for (const value of [
      intent.content.signatureCrossChecked,
      intent.content.reconciliationRequested,
    ])
      if (value !== undefined && typeof value !== 'boolean') throw invalid();
    for (const score of [intent.content.enteredHomeScore, intent.content.enteredAwayScore])
      if (
        score !== undefined &&
        score !== null &&
        (!Number.isSafeInteger(score) || score < 0 || score > 2147483647)
      )
        throw invalid();
    if (intent.content.goals !== undefined) {
      if (!Array.isArray(intent.content.goals)) throw invalid();
      for (const goal of intent.content.goals) {
        if (
          !goal ||
          typeof goal !== 'object' ||
          Object.keys(goal).some(
            (key) =>
              !['id', 'appearancePlayerId', 'goalTypeId', 'mainMinute', 'addedMinute'].includes(
                key,
              ),
          ) ||
          !Number.isInteger(goal.mainMinute) ||
          goal.mainMinute < 1 ||
          goal.mainMinute > 90 ||
          !Number.isInteger(goal.addedMinute) ||
          goal.addedMinute < 0 ||
          goal.addedMinute > 2147483647 ||
          (goal.addedMinute > 0 && goal.mainMinute !== 45 && goal.mainMinute !== 90)
        )
          throw invalid();
        if (goal.id !== undefined) goal.id = uuid(goal.id);
        goal.appearancePlayerId = uuid(goal.appearancePlayerId);
        goal.goalTypeId = uuid(goal.goalTypeId);
      }
    }
    return this.execution.executeCritical(
      reportScope(scope, versionId, 'PREPARE', this.activation),
      async (context) => {
        const report = await context.db.matchReportVersion.findUniqueOrThrow({
          where: { id: versionId },
        });
        return {
          action: 'MATCH_REPORT_DRAFT_SAVED',
          key,
          targetId: versionId,
          payload: {
            seasonId: report.seasonId,
            expectedRevision: intent.expectedRevision,
            expectedCaseRevision: intent.expectedCaseRevision,
            expectedMatchRevision: intent.expectedMatchRevision,
            contentDigest: resultsDigest(intent.content),
          },
        };
      },
      async (context) => {
        const report = await context.db.matchReportVersion.findUniqueOrThrow({
          where: { id: versionId },
        });
        const reportCase = await context.db.matchReportCase.findUniqueOrThrow({
          where: { id: report.caseId },
        });
        const match = await context.db.match.findUniqueOrThrow({ where: { id: report.matchId } });
        const { resolvedAt } = await resolveEffectiveRegulationWithInstant(
          context,
          report.seasonId,
          this.activation,
        );
        if (report.baseOfficialReportVersionId !== match.officialReportVersionId)
          throw conflict('BASIS_CHANGED');
        assertRevision(report.revision, intent.expectedRevision);
        assertRevision(reportCase.revision, intent.expectedCaseRevision);
        assertRevision(match.revision, intent.expectedMatchRevision);
        if (report.state !== 'DRAFT' || reportCase.currentDraftVersionId !== versionId)
          throw conflict();
        if (context.executionActor?.kind !== 'ACCOUNT') throw denied();
        const accountId = context.executionActor.accountId;
        if (
          report.baseOfficialReportVersionId &&
          report.baseOfficialReportVersionId !== match.officialReportVersionId
        )
          throw conflict('BASIS_CHANGED');
        const actualKickoff =
          intent.content.actualKickoff === undefined
            ? report.actualKickoff
            : intent.content.actualKickoff === null
              ? null
              : parseUtcInstant(intent.content.actualKickoff);
        const actualEnd =
          intent.content.actualEnd === undefined
            ? report.actualEnd
            : intent.content.actualEnd === null
              ? null
              : parseUtcInstant(intent.content.actualEnd);
        if (actualEnd && (!actualKickoff || actualEnd <= actualKickoff)) throw invalid();
        if (intent.content.actualKickoff !== undefined) {
          let regulationVersionId: string | null = null;
          if (actualKickoff) {
            const catalogs = await context.db.regulationVersion.findMany({
              where: {
                seasonId: report.seasonId,
                state: { in: ['EFFECTIVE', 'SUPERSEDED'] },
                approvedAt: { not: null },
                activeFrom: { lte: actualKickoff },
                OR: [{ activeUntil: null }, { activeUntil: { gt: actualKickoff } }],
              },
            });
            regulationVersionId = catalogs.length === 1 ? catalogs[0].id : null;
          }
          await context.db.matchReportVersion.update({
            where: { id: versionId },
            data: { regulationVersionId },
          });
        }
        if (intent.content.goals) {
          if (intent.content.goals.length) {
            const catalog = await context.db.matchReportVersion.findUniqueOrThrow({
              where: { id: versionId },
              select: { regulationVersionId: true },
            });
            const typeIds = [...new Set(intent.content.goals.map((goal) => goal.goalTypeId))];
            if (
              !catalog.regulationVersionId ||
              (await context.db.goalType.count({
                where: { id: { in: typeIds }, regulationVersionId: catalog.regulationVersionId },
              })) !== typeIds.length
            )
              throw invalid('Loại sự kiện không thuộc danh mục áp dụng tại giờ bắt đầu.');
          }
          const existing = await context.db.goalEvent.findMany({
            where: { reportVersionId: versionId },
          });
          const existingIds = new Set(existing.map((row) => row.id));
          if (intent.content.goals.some((goal) => goal.id && !existingIds.has(goal.id)))
            throw invalid();
          const identified = intent.content.goals.flatMap((goal) => (goal.id ? [goal.id] : []));
          if (new Set(identified).size !== identified.length) throw invalid();
          await context.db.goalEvent.deleteMany({
            where: { reportVersionId: versionId, id: { notIn: identified } },
          });
          for (const goal of intent.content.goals) {
            const appearance = await context.db.appearance.findUnique({
              where: {
                reportVersionId_playerId: {
                  reportVersionId: versionId,
                  playerId: goal.appearancePlayerId,
                },
              },
            });
            if (!appearance) throw invalid();
            const data = {
              appearanceId: appearance.id,
              goalTypeId: goal.goalTypeId,
              mainMinute: goal.mainMinute,
              addedMinute: goal.addedMinute,
            };
            if (goal.id) await context.db.goalEvent.update({ where: { id: goal.id }, data });
            else
              await context.db.goalEvent.create({ data: { ...data, reportVersionId: versionId } });
          }
        }
        const updated = await context.db.matchReportVersion.update({
          where: { id: versionId },
          data: {
            enteredHomeScore: intent.content.enteredHomeScore,
            enteredAwayScore: intent.content.enteredAwayScore,
            actualKickoff,
            actualEnd,
            refereeName: intent.content.refereeName,
            originalReportReference: intent.content.originalReportReference,
            ...(intent.content.signatureCrossChecked === undefined &&
            (intent.content.originalReportReference === undefined ||
              intent.content.originalReportReference === report.originalReportReference)
              ? {}
              : {
                  signatureCheckedBy: intent.content.signatureCrossChecked ? accountId : null,
                  signatureCheckedAt: intent.content.signatureCrossChecked ? resolvedAt : null,
                }),
            revision: { increment: 1 },
          },
        });
        if (
          intent.content.discrepancyReason !== undefined ||
          intent.content.historicalScheduleRevisionId !== undefined ||
          intent.content.reconciliationRequested !== undefined
        ) {
          if (!match.currentScheduleRevisionId) throw conflict('BASIS_CHANGED');
          if (
            intent.content.historicalScheduleRevisionId &&
            !(await context.db.matchScheduleRevision.count({
              where: { id: intent.content.historicalScheduleRevisionId, matchId: match.id },
            }))
          )
            throw invalid();
          const previousBasis = await context.db.matchReportScheduleBasis.findUnique({
            where: { reportVersionId: versionId },
          });
          const sameSchedule =
            previousBasis?.reviewedScheduleRevisionId === match.currentScheduleRevisionId;
          const reviewedEvidence = {
            discrepancyReason:
              intent.content.discrepancyReason !== undefined
                ? intent.content.discrepancyReason
                : sameSchedule
                  ? (previousBasis?.discrepancyReason ?? null)
                  : null,
            historicalScheduleRevisionId:
              intent.content.historicalScheduleRevisionId !== undefined
                ? intent.content.historicalScheduleRevisionId
                : sameSchedule
                  ? (previousBasis?.historicalScheduleRevisionId ?? null)
                  : null,
            reconciliationRequested:
              intent.content.reconciliationRequested !== undefined
                ? intent.content.reconciliationRequested
                : sameSchedule
                  ? (previousBasis?.reconciliationRequested ?? false)
                  : false,
          };
          if (
            reviewedEvidence.reconciliationRequested &&
            (!reviewedEvidence.historicalScheduleRevisionId || !reviewedEvidence.discrepancyReason)
          )
            throw invalid('Cần lịch sử lịch đấu và căn cứ sai lệch để yêu cầu đối soát.');
          await context.db.matchReportScheduleBasis.upsert({
            where: { reportVersionId: versionId },
            create: {
              reportVersionId: versionId,
              matchId: match.id,
              reviewedScheduleRevisionId: match.currentScheduleRevisionId,
              ...reviewedEvidence,
            },
            update: {
              reviewedScheduleRevisionId: match.currentScheduleRevisionId,
              ...reviewedEvidence,
            },
          });
        }
        const assessment = await assessReport(context, versionId);
        if (assessment.findings.some((row) => row.code === 'EVENT_CATALOG_INVALID'))
          throw invalid('Loại sự kiện không thuộc danh mục áp dụng tại giờ bắt đầu.');
        await context.db.matchReportVersionEditor.upsert({
          where: { versionId_accountId: { versionId, accountId } },
          create: { versionId, accountId },
          update: {},
        });
        await context.db.matchReportCase.update({
          where: { id: report.caseId },
          data: { revision: { increment: 1 }, updatedAt: resolvedAt },
        });
        await this.audit.append(context, {
          action: 'MATCH_REPORT_DRAFT_SAVED',
          actor: context.executionActor,
          objectKind: 'MatchReportCase',
          objectId: report.caseId,
          seasonId: report.seasonId,
          outcome: 'SUCCESS',
          before: {
            matchId: match.id,
            reportVersionId: versionId,
            revision: report.revision.toString(),
            state: report.state,
          },
          after: {
            matchId: match.id,
            reportVersionId: versionId,
            revision: updated.revision.toString(),
            state: updated.state,
          },
        });
        await context.recheckAuthority();
        return { status: 200, data: { id: versionId, revision: updated.revision.toString() } };
      },
      async (_context, result) => result,
    );
  }

  /** Explicitly review a replacement baseline; ordinary Save never rebases a correction. */
  reviewCorrectionBaseline(
    scope: BusinessExecutionScope,
    versionId: string,
    input: ReportReview & { baseOfficialReportVersionId: string; correctionReason: string },
  ) {
    const intent = Object.freeze({
      ...input,
      correctionReason: businessText(input.correctionReason, 'reason'),
    });
    return this.execution.execute(
      reportScope(scope, versionId, 'PREPARE', this.activation),
      async (context) => {
        const initial = await context.db.matchReportVersion.findUniqueOrThrow({
          where: { id: versionId },
        });
        const { resolvedAt } = await resolveEffectiveRegulationWithInstant(
          context,
          initial.seasonId,
          this.activation,
        );
        const assessment = await assessReport(context, versionId);
        const { report, match } = assessment;
        const reportCase = await context.db.matchReportCase.findUniqueOrThrow({
          where: { id: report.caseId },
        });
        if (
          !report.baseOfficialReportVersionId ||
          report.state !== 'DRAFT' ||
          reportCase.currentDraftVersionId !== versionId
        )
          throw conflict();
        if (
          match.officialReportVersionId !== intent.baseOfficialReportVersionId ||
          assessment.contentDigest !== intent.reviewedContentDigest ||
          assessment.basisDigest !== intent.reviewedBasisDigest
        )
          throw conflict('BASIS_CHANGED');
        assertRevision(report.revision, intent.expectedRevision);
        assertRevision(reportCase.revision, intent.expectedCaseRevision);
        assertRevision(match.revision, intent.expectedMatchRevision);
        if (context.executionActor?.kind !== 'ACCOUNT') throw denied();
        const updated = await context.db.matchReportVersion.update({
          where: { id: versionId },
          data: {
            baseOfficialReportVersionId: intent.baseOfficialReportVersionId,
            correctionReason: intent.correctionReason,
            revision: { increment: 1 },
          },
        });
        await context.db.matchReportVersionEditor.upsert({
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
        await context.db.matchReportCase.update({
          where: { id: report.caseId },
          data: { revision: { increment: 1 }, updatedAt: resolvedAt },
        });
        await this.audit.append(context, {
          action: 'OFFICIAL_RESULT_CORRECTION_BASELINE_REVIEWED',
          actor: context.executionActor,
          objectKind: 'MatchReportCase',
          objectId: report.caseId,
          seasonId: report.seasonId,
          outcome: 'SUCCESS',
          reason: intent.correctionReason,
          before: {
            matchId: match.id,
            reportVersionId: versionId,
            revision: report.revision.toString(),
            state: report.state,
            baseOfficialReportVersionId: report.baseOfficialReportVersionId,
          },
          after: {
            matchId: match.id,
            reportVersionId: versionId,
            revision: updated.revision.toString(),
            state: updated.state,
            baseOfficialReportVersionId: intent.baseOfficialReportVersionId,
          },
        });
        await context.recheckAuthority();
        return { id: versionId, revision: updated.revision.toString(), state: updated.state };
      },
    );
  }

  submit(scope: BusinessExecutionScope, versionId: string, input: ReportReview) {
    const reviewed = Object.freeze({ ...input });
    return this.execution.execute(
      reportScope(scope, versionId, 'PREPARE', this.activation),
      async (context) => {
        let assessment = await assessReport(context, versionId);
        const { report, match } = assessment;
        const { resolvedAt } = await resolveEffectiveRegulationWithInstant(
          context,
          report.seasonId,
          this.activation,
        );
        assessment = await assessReport(context, versionId);
        if (report.baseOfficialReportVersionId !== match.officialReportVersionId)
          throw conflict('BASIS_CHANGED');
        assertRevision(report.revision, reviewed.expectedRevision);
        const reportCase = await context.db.matchReportCase.findUniqueOrThrow({
          where: { id: report.caseId },
        });
        assertRevision(reportCase.revision, reviewed.expectedCaseRevision);
        assertRevision(match.revision, reviewed.expectedMatchRevision);
        if (report.state !== 'DRAFT' || reportCase.currentDraftVersionId !== versionId)
          throw conflict();
        if (
          (report.baseOfficialReportVersionId ?? null) !== match.officialReportVersionId ||
          assessment.contentDigest !== reviewed.reviewedContentDigest ||
          assessment.basisDigest !== reviewed.reviewedBasisDigest
        )
          throw conflict('BASIS_CHANGED');
        if (
          await context.db.matchProgressionCorrectionVersion.count({
            where: { matchId: match.id, state: 'PENDING' },
          })
        )
          throw conflict('STATE_CONFLICT', 'Đang có đề nghị đảo tiến trình chờ xử lý.');
        if (assessment.findings.length) throw invalid('Biên bản còn phát hiện chặn.');
        if (
          await context.db.matchReportVersion.count({
            where: { matchId: match.id, state: 'PENDING', id: { not: versionId } },
          })
        )
          throw conflict('STATE_CONFLICT', 'Đang có biên bản chờ xử lý.');
        await context.recheckAuthority();
        const updated = await context.db.matchReportVersion.update({
          where: { id: versionId },
          data: { state: 'PENDING', submittedAt: resolvedAt, revision: { increment: 1 } },
        });
        await context.db.matchReportCase.update({
          where: { id: report.caseId },
          data: { currentDraftVersionId: null, revision: { increment: 1 }, updatedAt: resolvedAt },
        });
        await this.audit.append(context, {
          action: 'MATCH_REPORT_SUBMITTED',
          actor: context.executionActor!,
          objectKind: 'MatchReportCase',
          objectId: report.caseId,
          seasonId: report.seasonId,
          outcome: 'SUCCESS',
          before: {
            matchId: match.id,
            reportVersionId: report.id,
            revision: report.revision.toString(),
            state: report.state,
          },
          after: {
            matchId: match.id,
            reportVersionId: report.id,
            revision: updated.revision.toString(),
            state: updated.state,
          },
        });
        await context.recheckAuthority();
        return { id: versionId, revision: updated.revision.toString(), state: updated.state };
      },
    );
  }

  validate(scope: BusinessExecutionScope, versionId: string, query: ReportValidationQuery) {
    const { page = 1, pageSize = 20 } = query;
    if (
      !Number.isSafeInteger(page) ||
      page < 1 ||
      !Number.isSafeInteger(pageSize) ||
      pageSize < 1 ||
      pageSize > 100
    )
      throw invalid();
    return this.execution.execute(reportScope(scope, versionId, 'READ'), async (context) => {
      const assessment = await assessReport(context, versionId);
      assertRevision(assessment.report.revision, query.expectedRevision);
      if (
        (query.reviewedContentDigest && query.reviewedContentDigest !== assessment.contentDigest) ||
        (query.reviewedBasisDigest && query.reviewedBasisDigest !== assessment.basisDigest)
      )
        throw conflict('BASIS_CHANGED');
      const countsByCategory: Record<string, number> = {};
      for (const finding of assessment.findings)
        countsByCategory[finding.category] = (countsByCategory[finding.category] ?? 0) + 1;
      return {
        versionId,
        validatedRevision: assessment.report.revision.toString(),
        contentDigest: assessment.contentDigest,
        basisDigest: assessment.basisDigest,
        totalFindings: assessment.findings.length,
        blockingCount: assessment.findings.length,
        countsByCategory,
        countsBySeverity: { BLOCKING: assessment.findings.length },
        findings: assessment.findings.slice((page - 1) * pageSize, page * pageSize),
        page,
        pageSize,
      };
    });
  }
}
