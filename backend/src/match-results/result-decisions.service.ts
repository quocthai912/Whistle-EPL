import type { Prisma } from '../generated/prisma/client';
import type { BusinessExecutionScope } from '../platform/business-execution';
import { BusinessExecutionService } from '../platform/business-execution';
import type { TransactionContext } from '../platform/transaction-context';
import type { RegulationActivationService } from '../season-regulations/regulation-activation.service';
import { resolveEffectiveRegulationWithInstant } from '../season-regulations/season-write-context';
import { AuditWriterService } from '../audit/audit-writer.service';
import { assertRevision, conflict, denied, invalid } from '../identity-access/accounts.dto';
import { SeasonStatistics } from '../statistics-reporting/season-statistics.service';
import { assessReport } from './report-validation';
import { reportScope } from './results-access';
import type { ReportReview } from './match-reports.service';
import { ScheduleReconciliationService } from '../scheduling/schedule-reconciliation.service';
import { ResultImpactService } from './result-impact.service';
import { SummaryEligibilityService } from '../statistics-reporting/summary-eligibility.service';
import { prepareRankingRecheck } from '../statistics-reporting/ranking-sources';

export type OfficialDecision = ReportReview & { submittedVersionId: string };
export type CorrectionDecision = OfficialDecision & { baseOfficialReportVersionId: string };

/** Official recognition owns the transaction; each dependent owner shares its context. */
export class ResultDecisionsService {
  constructor(
    private readonly execution: BusinessExecutionService,
    private readonly activation: RegulationActivationService,
    private readonly audit: AuditWriterService,
    private readonly statistics: SeasonStatistics,
    private readonly reconciliation: ScheduleReconciliationService,
    private readonly impact: ResultImpactService,
    private readonly summaries: SummaryEligibilityService,
  ) {}

  async confirm(
    scope: BusinessExecutionScope,
    versionId: string,
    input: OfficialDecision,
    key: string,
  ) {
    return this.recognize(scope, versionId, input, key, false);
  }

  async approveCorrection(
    scope: BusinessExecutionScope,
    versionId: string,
    input: CorrectionDecision,
    key: string,
  ) {
    return this.recognize(scope, versionId, input, key, true);
  }

  private async recognize(
    scope: BusinessExecutionScope,
    versionId: string,
    input: OfficialDecision & { baseOfficialReportVersionId?: string },
    key: string,
    correction: boolean,
  ) {
    const intent = Object.freeze({ ...input });
    const action = correction ? 'OFFICIAL_RESULT_CORRECTED' : 'OFFICIAL_RESULT_CONFIRMED';
    return this.execution.executeCritical(
      reportScope(scope, versionId, 'DECIDE', this.activation),
      async (context) => {
        const report = await context.db.matchReportVersion.findUniqueOrThrow({
          where: { id: versionId },
        });
        if (correction && !report.baseOfficialReportVersionId) throw invalid();
        if (!correction && report.baseOfficialReportVersionId) throw invalid();
        return {
          action,
          key,
          targetId: versionId,
          payload: {
            seasonId: report.seasonId,
            submittedVersionId: intent.submittedVersionId,
            expectedRevision: intent.expectedRevision,
            expectedCaseRevision: intent.expectedCaseRevision,
            expectedMatchRevision: intent.expectedMatchRevision,
            contentDigest: intent.reviewedContentDigest,
            reviewedBasisDigest: intent.reviewedBasisDigest,
            ...(correction
              ? {
                  baseOfficialReportVersionId: intent.baseOfficialReportVersionId!,
                  reason: report.correctionReason ?? '',
                }
              : {}),
          },
        };
      },
      async (context) => {
        const assessment = await assessReport(context, versionId);
        const { report, match } = assessment;
        if (
          report.baseOfficialReportVersionId !== match.officialReportVersionId ||
          (correction && report.baseOfficialReportVersionId !== intent.baseOfficialReportVersionId)
        )
          throw conflict('BASIS_CHANGED');
        assertRevision(report.revision, intent.expectedRevision);
        assertRevision(match.revision, intent.expectedMatchRevision);
        const reportCase = await context.db.matchReportCase.findUniqueOrThrow({
          where: { id: report.caseId },
        });
        assertRevision(reportCase.revision, intent.expectedCaseRevision);
        if (intent.submittedVersionId !== versionId || report.state !== 'PENDING') throw conflict();
        if (
          correction
            ? !report.baseOfficialReportVersionId ||
              report.baseOfficialReportVersionId !== intent.baseOfficialReportVersionId ||
              match.officialReportVersionId !== intent.baseOfficialReportVersionId
            : report.baseOfficialReportVersionId !== null || match.officialReportVersionId !== null
        )
          throw conflict('BASIS_CHANGED');
        if (
          assessment.contentDigest !== intent.reviewedContentDigest ||
          assessment.basisDigest !== intent.reviewedBasisDigest
        )
          throw conflict('BASIS_CHANGED');
        if (context.executionActor?.kind !== 'ACCOUNT') throw denied();
        const accountId = context.executionActor.accountId;
        if (
          report.preparedBy === accountId ||
          (await context.db.matchReportVersionEditor.count({ where: { versionId, accountId } }))
        )
          throw denied();
        if (
          await context.db.matchProgressionCorrectionVersion.count({
            where: { matchId: match.id, state: 'PENDING' },
          })
        )
          throw conflict();
        if (assessment.findings.length) throw invalid('Biên bản còn phát hiện chặn.');
        const { regulation, resolvedAt } = await resolveEffectiveRegulationWithInstant(
          context,
          report.seasonId,
          this.activation,
        );
        const final = await assessReport(context, versionId);
        if (
          final.contentDigest !== assessment.contentDigest ||
          final.basisDigest !== assessment.basisDigest
        )
          throw conflict('BASIS_CHANGED');
        if (final.findings.length) throw invalid();
        const snapshot = await officialSnapshot(context, assessment);
        const recheck = correction
          ? await prepareRankingRecheck(context, this.statistics, report.seasonId)
          : undefined;
        const updated = await context.db.matchReportVersion.update({
          where: { id: versionId },
          data: {
            state: 'CONFIRMED',
            decidedAt: resolvedAt,
            decidedBy: accountId,
            officialSnapshot: snapshot,
            revision: { increment: 1 },
          },
        });
        const freeze = await context.db.seasonResultFreeze.findUnique({
          where: { seasonId: report.seasonId },
        });
        if (!freeze)
          await context.db.seasonResultFreeze.create({
            data: {
              seasonId: report.seasonId,
              firstOfficialReportVersionId: versionId,
              firstConfirmedAt: resolvedAt,
              rankingRegulationVersionId: regulation.id,
            },
          });
        const updatedMatch = await context.db.match.update({
          where: { id: match.id },
          data: {
            officialReportVersionId: versionId,
            ...(correction
              ? { actualKickoff: report.actualKickoff, actualEnd: report.actualEnd }
              : {}),
            revision: { increment: 1 },
            updatedAt: resolvedAt,
          },
        });
        if (
          correction &&
          (match.actualKickoff?.getTime() !== report.actualKickoff?.getTime() ||
            match.actualEnd?.getTime() !== report.actualEnd?.getTime())
        )
          await this.audit.append(context, {
            action: 'MATCH_ACTUAL_CORRECTED_BY_RESULT',
            actor: context.executionActor,
            objectKind: 'Match',
            objectId: match.id,
            seasonId: report.seasonId,
            outcome: 'SUCCESS',
            reason: report.correctionReason!,
            before: {
              revision: match.revision.toString(),
              state: match.state,
              actualKickoff: match.actualKickoff?.toISOString() ?? null,
              actualEnd: match.actualEnd?.toISOString() ?? null,
              reportVersionId: versionId,
            },
            after: {
              revision: updatedMatch.revision.toString(),
              state: updatedMatch.state,
              actualKickoff: updatedMatch.actualKickoff?.toISOString() ?? null,
              actualEnd: updatedMatch.actualEnd?.toISOString() ?? null,
              reportVersionId: versionId,
            },
          });
        await context.db.matchReportCase.update({
          where: { id: report.caseId },
          data: { revision: { increment: 1 }, updatedAt: resolvedAt },
        });
        const season = await context.db.season.findUniqueOrThrow({
          where: { id: report.seasonId },
        });
        const nextStatisticsRevision = season.statisticsRevision + 1n;
        await this.reconciliation.apply(context, report.id);
        await this.statistics.rebuildSeason(context, report.seasonId, nextStatisticsRevision);
        await recheck?.(report.id, accountId, resolvedAt);
        await this.impact.officialChanged(
          context,
          match.id,
          match.officialReportVersionId,
          report.id,
        );
        await this.summaries.officialChanged(context, report.seasonId, season.statisticsRevision);
        await this.audit.append(context, {
          action,
          actor: context.executionActor,
          objectKind: 'MatchReportCase',
          objectId: report.caseId,
          seasonId: report.seasonId,
          outcome: 'SUCCESS',
          reason: report.correctionReason ?? undefined,
          before: {
            matchId: match.id,
            reportVersionId: versionId,
            revision: report.revision.toString(),
            state: report.state,
            statisticsRevision: season.statisticsRevision.toString(),
            ...(correction
              ? { baseOfficialReportVersionId: report.baseOfficialReportVersionId! }
              : {}),
          },
          after: {
            matchId: match.id,
            reportVersionId: versionId,
            revision: updated.revision.toString(),
            state: updated.state,
            statisticsRevision: nextStatisticsRevision.toString(),
            ...(correction
              ? { baseOfficialReportVersionId: report.baseOfficialReportVersionId! }
              : {}),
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
}

async function officialSnapshot(
  context: TransactionContext,
  assessment: Awaited<ReturnType<typeof assessReport>>,
): Promise<Prisma.InputJsonObject> {
  const { report, appearances, goals, cards, schedule } = assessment;
  if (!schedule || !report.signatureCheckedAt || !report.regulationVersionId) throw invalid();
  const allocation = await context.db.matchScheduleRevision.findUniqueOrThrow({
    where: { id: schedule.reviewedScheduleRevisionId },
  });
  const descriptors = allocation.officialSnapshot as Prisma.JsonObject;
  const playerRows = await context.db.player.findMany({
    where: { id: { in: appearances.map((row) => row.playerId) } },
  });
  const goalTypes = await context.db.goalType.findMany({
    where: { id: { in: goals.map((row) => row.goalTypeId) } },
  });
  const cardTypes = await context.db.cardType.findMany({
    where: { id: { in: cards.map((row) => row.cardTypeId) } },
  });
  return {
    schemaVersion: 1,
    teams: {
      home: descriptors.homeClub as Prisma.InputJsonValue,
      away: descriptors.awayClub as Prisma.InputJsonValue,
    },
    source: {
      reportVersionId: report.id,
      matchId: report.matchId,
      seasonId: report.seasonId,
      regulationVersionId: report.regulationVersionId,
    },
    referee: {
      name: report.refereeName,
      reference: report.originalReportReference,
      signatureCheckedBy: report.signatureCheckedBy,
      signatureCheckedAt: report.signatureCheckedAt.toISOString(),
    },
    appearances: appearances.map((row) => ({
      id: row.id,
      playerId: row.playerId,
      clubId: row.clubId,
      registrationCaseId: row.registrationCaseId,
      registrationVersionId: row.registrationVersionId,
      shirtNumber: row.shirtNumber,
      matchPositionCode: row.matchPositionCode,
      name: row.recordedName ?? playerRows.find((player) => player.id === row.playerId)!.fullName,
    })),
    goals: goals.map((row) => {
      const type = goalTypes.find((type) => type.id === row.goalTypeId)!;
      return {
        id: row.id,
        appearanceId: row.appearanceId,
        typeId: type.id,
        code: type.code,
        name: type.name,
        isOwnGoal: type.isOwnGoal,
        mainMinute: row.mainMinute,
        addedMinute: row.addedMinute,
      };
    }),
    cards: cards.map((row) => {
      const type = cardTypes.find((type) => type.id === row.cardTypeId)!;
      return {
        id: row.id,
        appearanceId: row.appearanceId,
        typeId: type.id,
        code: type.code,
        name: type.name,
        meaning: type.meaning,
        mainMinute: row.mainMinute,
        addedMinute: row.addedMinute,
      };
    }),
    schedule: {
      reviewedScheduleRevisionId: schedule.reviewedScheduleRevisionId,
      historicalScheduleRevisionId: schedule.historicalScheduleRevisionId,
      discrepancyReason: schedule.discrepancyReason,
      reconciliationRequested: schedule.reconciliationRequested,
    },
  };
}
