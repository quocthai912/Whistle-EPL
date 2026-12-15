import type { BusinessExecutionScope } from '../platform/business-execution';
import { BusinessExecutionService } from '../platform/business-execution';
import type { RegulationActivationService } from '../season-regulations/regulation-activation.service';
import { resolveEffectiveRegulationWithInstant } from '../season-regulations/season-write-context';
import { AuditWriterService } from '../audit/audit-writer.service';
import {
  assertRevision,
  businessText,
  conflict,
  invalid,
  uuid,
} from '../identity-access/accounts.dto';
import { assessReport, resultsDigest } from './report-validation';
import { reportScope } from './results-access';
import { ResultsExecution } from './results-execution';
import { parseUtcInstant } from '../platform/utc-instant';

export type ActualRecording = {
  kind: 'START' | 'END' | 'COMPLETED' | 'CORRECT_TIMES';
  expectedRevision: string;
  expectedMatchRevision: string;
  reviewedScheduleRevisionId: string;
  actualKickoff?: string;
  actualEnd?: string;
  correctionReason?: string;
  supportingBasis?: string;
  discrepancyReason?: string;
};

/** Explicit sporting facts and their editable candidates share the caller transaction. */
export class MatchProgressionService {
  private readonly resultsExecution: ResultsExecution;

  constructor(
    private readonly execution: BusinessExecutionService,
    private readonly activation: RegulationActivationService,
    private readonly audit: AuditWriterService,
  ) {
    this.resultsExecution = new ResultsExecution(execution);
  }

  async record(
    scope: BusinessExecutionScope,
    versionId: string,
    input: ActualRecording,
    key: string,
    expectedMatchId?: string,
  ) {
    const intent = Object.freeze({
      ...input,
      ...(input.discrepancyReason === undefined
        ? {}
        : { discrepancyReason: businessText(input.discrepancyReason, 'reason') }),
      reviewedScheduleRevisionId: uuid(input.reviewedScheduleRevisionId),
      ...(input.actualKickoff === undefined
        ? {}
        : { actualKickoff: parseUtcInstant(input.actualKickoff).toISOString() }),
      ...(input.actualEnd === undefined
        ? {}
        : { actualEnd: parseUtcInstant(input.actualEnd).toISOString() }),
    });
    const actions = {
      START: 'MATCH_ACTUAL_STARTED',
      END: 'MATCH_ACTUAL_ENDED',
      COMPLETED: 'MATCH_ACTUAL_COMPLETED',
      CORRECT_TIMES: 'MATCH_ACTUAL_TIMES_CORRECTED',
    } as const;
    if (!Object.hasOwn(actions, intent.kind)) throw invalid();
    if (intent.kind !== 'END' && !intent.actualKickoff) throw invalid();
    const reason =
      intent.kind === 'CORRECT_TIMES'
        ? businessText(intent.correctionReason ?? '', 'reason')
        : undefined;
    const supportingBasis =
      intent.kind === 'CORRECT_TIMES'
        ? businessText(intent.supportingBasis ?? '', 'reason')
        : undefined;
    return this.resultsExecution.executeIntent(
      reportScope(scope, versionId, 'PREPARE', this.activation),
      async (context) => {
        const report = await context.db.matchReportVersion.findUniqueOrThrow({
          where: { id: versionId },
        });
        if (expectedMatchId !== undefined && report.matchId !== expectedMatchId) throw invalid();
        return {
          action: actions[intent.kind],
          key,
          targetId: report.matchId,
          payload: {
            seasonId: report.seasonId,
            reportVersionId: versionId,
            expectedRevision: intent.expectedRevision,
            expectedMatchRevision: intent.expectedMatchRevision,
            currentScheduleRevisionId: intent.reviewedScheduleRevisionId,
            ...(intent.actualKickoff ? { actualKickoff: intent.actualKickoff } : {}),
            ...(intent.actualEnd ? { actualEnd: intent.actualEnd } : {}),
            ...(reason ? { reason } : {}),
            contentDigest: resultsDigest({
              ...intent,
              ...(reason ? { correctionReason: reason, supportingBasis } : {}),
            }),
          },
        };
      },
      async (context) => {
        const assessment = await assessReport(context, versionId);
        const { report, match } = assessment;
        const { resolvedAt } = await resolveEffectiveRegulationWithInstant(
          context,
          report.seasonId,
          this.activation,
        );
        assertRevision(report.revision, intent.expectedRevision);
        assertRevision(match.revision, intent.expectedMatchRevision);
        const reportCase = await context.db.matchReportCase.findUniqueOrThrow({
          where: { id: report.caseId },
        });
        if (reportCase.currentDraftVersionId !== versionId) throw conflict();
        if (
          report.state !== 'DRAFT' ||
          report.baseOfficialReportVersionId ||
          match.officialReportVersionId
        )
          throw conflict();
        if (
          intent.kind === 'START' || intent.kind === 'COMPLETED'
            ? match.state !== 'NOT_STARTED'
            : intent.kind === 'END'
              ? match.state !== 'IN_PROGRESS'
              : !['IN_PROGRESS', 'ENDED'].includes(match.state)
        )
          throw conflict();
        if (match.currentScheduleRevisionId !== intent.reviewedScheduleRevisionId)
          throw conflict('BASIS_CHANGED');
        const schedule = await context.db.matchScheduleRevision.findUniqueOrThrow({
          where: { id: intent.reviewedScheduleRevisionId },
        });
        if (schedule.allocationState !== 'ALLOCATED') throw conflict();
        if (
          await context.db.matchProgressionCorrectionVersion.count({
            where: { matchId: match.id, state: 'PENDING' },
          })
        )
          throw conflict('STATE_CONFLICT', 'Đang có đề nghị đảo tiến trình chờ xử lý.');
        const kickoff =
          intent.kind === 'END' ? match.actualKickoff! : new Date(intent.actualKickoff!);
        const end = intent.actualEnd ? new Date(intent.actualEnd) : null;
        const needsEnd =
          intent.kind === 'END' ||
          intent.kind === 'COMPLETED' ||
          (intent.kind === 'CORRECT_TIMES' && match.state === 'ENDED');
        if (
          kickoff > resolvedAt ||
          needsEnd !== (end !== null) ||
          (end && (kickoff >= end || end > resolvedAt))
        )
          throw invalid();
        if (
          intent.kind === 'END' &&
          intent.actualKickoff &&
          new Date(intent.actualKickoff).getTime() !== match.actualKickoff?.getTime()
        )
          throw conflict('BASIS_CHANGED');
        const catalog = await context.db.regulationVersion.findMany({
          where: {
            seasonId: report.seasonId,
            state: { in: ['EFFECTIVE', 'SUPERSEDED'] },
            approvedAt: { not: null },
            activeFrom: { lte: kickoff },
            OR: [{ activeUntil: null }, { activeUntil: { gt: kickoff } }],
          },
        });
        if (catalog.length !== 1) throw conflict('BASIS_CHANGED');
        await context.db.matchReportVersion.update({
          where: { id: versionId },
          data: {
            actualKickoff: kickoff,
            actualEnd: end,
            regulationVersionId: catalog[0].id,
            revision: { increment: 1 },
          },
        });
        await context.db.matchReportScheduleBasis.upsert({
          where: { reportVersionId: versionId },
          create: {
            reportVersionId: versionId,
            matchId: match.id,
            reviewedScheduleRevisionId: schedule.id,
            discrepancyReason: intent.discrepancyReason ?? null,
          },
          // Recording actual facts does not attest old discrepancy evidence
          // against a replacement schedule. Explicit report review owns that.
          update:
            intent.discrepancyReason === undefined
              ? {}
              : {
                  reviewedScheduleRevisionId: schedule.id,
                  discrepancyReason: intent.discrepancyReason,
                  ...(assessment.schedule?.reviewedScheduleRevisionId === schedule.id
                    ? {}
                    : {
                        historicalScheduleRevisionId: null,
                        reconciliationRequested: false,
                      }),
                },
        });
        await context.db.matchReportCase.update({
          where: { id: report.caseId },
          data: { revision: { increment: 1 }, updatedAt: resolvedAt },
        });
        if (context.executionActor?.kind !== 'ACCOUNT')
          throw new Error('Results requires an account actor.');
        const accountId = context.executionActor.accountId;
        await context.db.matchReportVersionEditor.upsert({
          where: { versionId_accountId: { versionId, accountId } },
          create: { versionId, accountId },
          update: {},
        });
        let previous = match;
        const steps =
          intent.kind === 'COMPLETED'
            ? [
                {
                  state: 'IN_PROGRESS',
                  actualKickoff: kickoff,
                  actualEnd: null,
                  action: 'MATCH_ACTUAL_STARTED' as const,
                },
                {
                  state: 'ENDED',
                  actualKickoff: kickoff,
                  actualEnd: end,
                  action: 'MATCH_ACTUAL_ENDED' as const,
                },
              ]
            : [
                {
                  state:
                    intent.kind === 'START'
                      ? 'IN_PROGRESS'
                      : intent.kind === 'END'
                        ? 'ENDED'
                        : match.state,
                  actualKickoff: kickoff,
                  actualEnd: end,
                  action: actions[intent.kind],
                },
              ];
        for (const step of steps) {
          const updated = await context.db.match.update({
            where: { id: match.id },
            data: {
              state: step.state,
              actualKickoff: step.actualKickoff,
              actualEnd: step.actualEnd,
              revision: { increment: 1 },
              updatedAt: resolvedAt,
            },
          });
          const evidence =
            intent.kind === 'CORRECT_TIMES'
              ? await context.db.matchActualTimeCorrection.create({
                  data: {
                    matchId: match.id,
                    reportVersionId: versionId,
                    recordedBy: accountId,
                    recordedAt: resolvedAt,
                    beforeMatchRevision: previous.revision,
                    afterMatchRevision: updated.revision,
                    beforeKickoff: previous.actualKickoff!,
                    beforeEnd: previous.actualEnd,
                    afterKickoff: kickoff,
                    afterEnd: end,
                    reason: reason!,
                    supportingBasis: supportingBasis!,
                  },
                })
              : null;
          await this.audit.append(context, {
            action: step.action,
            actor: context.executionActor!,
            objectKind: 'Match',
            objectId: match.id,
            seasonId: report.seasonId,
            outcome: 'SUCCESS',
            reason,
            before: actualHistory(previous, versionId),
            after: {
              ...actualHistory(updated, versionId),
              ...(evidence ? { timeCorrectionId: evidence.id } : {}),
            },
          });
          previous = updated;
        }
        const checked = await assessReport(context, versionId);
        if (
          checked.findings.some((row) =>
            ['EVENT_CATALOG_INVALID', 'REGISTRATION_INELIGIBLE', 'SHIRT_NUMBER_CHANGED'].includes(
              row.code,
            ),
          )
        )
          throw invalid('Cần sửa nội dung biên bản theo thời điểm thực tế.');
        return {
          status: 200,
          data: { id: match.id, revision: previous.revision.toString(), relatedId: versionId },
        };
      },
      async (_context, result) => result,
    );
  }
}

function actualHistory(
  match: { revision: bigint; state: string; actualKickoff: Date | null; actualEnd: Date | null },
  reportVersionId: string,
) {
  return {
    revision: match.revision.toString(),
    state: match.state,
    actualKickoff: match.actualKickoff?.toISOString() ?? null,
    actualEnd: match.actualEnd?.toISOString() ?? null,
    reportVersionId,
  };
}
