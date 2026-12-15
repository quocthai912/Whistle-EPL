import type { MatchReportVersion, MatchScheduleRevision, Prisma } from '../generated/prisma/client';
import type { LockMode, LockResource, TransactionContext } from '../platform/transaction-context';
import { AuditWriterService } from '../audit/audit-writer.service';
import { conflict } from '../identity-access/accounts.dto';
import {
  projectScheduleReconciliationReview,
  type ScheduleReconciliationReviewProjection,
} from './schedule-projection';

export type { ScheduleReconciliationReviewProjection };

export async function discoverReportScheduleResources(
  db: Prisma.TransactionClient,
  versionId: string,
  mode: LockMode,
): Promise<LockResource[]> {
  const report = await db.matchReportVersion.findUnique({ where: { id: versionId } });
  if (!report) return [];
  const match = await db.match.findUniqueOrThrow({ where: { id: report.matchId } });
  const revisions = await db.matchScheduleRevision.findMany({ where: { matchId: match.id } });
  return [
    { kind: 'club', key: match.homeClubId, mode },
    { kind: 'club', key: match.awayClubId, mode },
    ...revisions.flatMap((row) =>
      row.stadiumId ? [{ kind: 'stadium' as const, key: row.stadiumId, mode }] : [],
    ),
  ];
}

/** Scheduling assesses retained approval/no-play evidence; a discrepancy never releases by itself. */
export async function assessReportSchedule(
  context: TransactionContext,
  report: MatchReportVersion,
) {
  const match = await context.db.match.findUniqueOrThrow({ where: { id: report.matchId } });
  const basis = await context.db.matchReportScheduleBasis.findUnique({
    where: { reportVersionId: report.id },
  });
  const current = match.currentScheduleRevisionId
    ? await context.db.matchScheduleRevision.findUnique({
        where: { id: match.currentScheduleRevisionId },
      })
    : null;
  const findings: { field: string; code: string; message: string }[] = [];
  const add = (code: string, message: string) =>
    findings.push({ field: 'schedule', code, message });
  const revisions = await context.db.matchScheduleRevision.findMany({
    where: { matchId: match.id },
    orderBy: { number: 'asc' },
  });
  const retained = current?.reconciliationId
    ? await context.db.matchScheduleReconciliation.findUnique({
        where: { id: current.reconciliationId },
      })
    : null;
  const retainedAuthorizer =
    !!retained &&
    retained.authorizingReportVersionId === report.id &&
    !!basis?.reconciliationRequested &&
    basis.reviewedScheduleRevisionId === retained.erroneousScheduleRevisionId &&
    basis.historicalScheduleRevisionId === retained.historicalScheduleRevisionId;
  if (!basis || !current) add('SCHEDULE_REQUIRED', 'Cần cơ sở lịch đã phê duyệt.');
  else if (basis.reviewedScheduleRevisionId !== current.id && !retainedAuthorizer)
    add('SCHEDULE_REVIEW_CHANGED', 'Lịch hiện hành đã thay đổi, cần xem xét lại.');
  const historicalId =
    basis?.reconciliationRequested && !retainedAuthorizer
      ? basis.historicalScheduleRevisionId
      : retained?.historicalScheduleRevisionId;
  const erroneousId =
    basis?.reconciliationRequested && !retainedAuthorizer
      ? current?.id
      : retained?.erroneousScheduleRevisionId;
  const historical = historicalId
    ? (revisions.find((row) => row.id === historicalId) ?? null)
    : null;
  const erroneous = erroneousId ? (revisions.find((row) => row.id === erroneousId) ?? null) : null;
  const change = erroneous?.changeVersionId
    ? await context.db.scheduleChangeVersion.findUnique({
        where: { id: erroneous.changeVersionId },
      })
    : null;
  const evidence = change
    ? await context.db.scheduleChangeDecisionEvidence.findUnique({
        where: { versionId_matchId: { versionId: change.id, matchId: match.id } },
      })
    : null;
  const historicalApproval = historical ? await approval(context.db, historical) : null;
  if (basis?.reconciliationRequested || retained) {
    if (
      !historical ||
      !erroneous ||
      !report.actualKickoff ||
      match.state === 'POSTPONED' ||
      historical.allocationState !== 'ALLOCATED' ||
      historical.number >= erroneous.number ||
      !historicalApproval ||
      historicalApproval > report.actualKickoff ||
      historical.createdAt > report.actualKickoff ||
      revisions.some(
        (row) =>
          row.number > historical.number &&
          row.number < erroneous.number &&
          row.createdAt <= report.actualKickoff!,
      ) ||
      !change ||
      change.state !== 'APPROVED' ||
      !change.decidedAt ||
      change.decidedAt <= report.actualKickoff ||
      !evidence ||
      evidence.approverId !== change.decidedBy ||
      evidence.checkedAt < change.decidedAt ||
      !evidence.summary.trim() ||
      !erroneous.scheduledAt ||
      erroneous.scheduledAt <= report.actualKickoff
    )
      add(
        'RECONCILIATION_BASIS_INVALID',
        'Chưa chứng minh được lịch lịch sử hợp lệ và sửa đổi sau đó ghi nhận sai việc chưa thi đấu.',
      );
    if (
      basis?.reconciliationRequested &&
      !retainedAuthorizer &&
      (retained ||
        current?.allocationState !== 'ALLOCATED' ||
        !basis.discrepancyReason?.trim() ||
        !report.originalReportReference?.trim())
    )
      add(
        'RECONCILIATION_EVIDENCE_REQUIRED',
        'Cần lý do, biên bản gốc và đúng sửa đổi lịch cần giải phóng.',
      );
  } else if (report.actualKickoff && current) {
    if (current.allocationState !== 'ALLOCATED')
      add('SCHEDULE_NOT_ALLOCATED', 'Cơ sở lịch chưa có phân bổ hợp lệ.');
    if (current.createdAt > report.actualKickoff && current.changeVersionId)
      add(
        'RECONCILIATION_REQUIRED',
        'Cần xử lý mâu thuẫn với sửa đổi lịch được phê duyệt sau khi trận đấu đã diễn ra.',
      );
  }
  const planned = historical ?? current;
  if (
    report.actualKickoff &&
    planned?.scheduledAt &&
    (report.actualKickoff < planned.scheduledAt ||
      vietnamDate(report.actualKickoff) !== vietnamDate(planned.scheduledAt)) &&
    (!basis?.discrepancyReason?.trim() || !report.originalReportReference?.trim())
  )
    add(
      'SCHEDULE_DISCREPANCY_REQUIRED',
      'Cần lý do chênh lệch giờ hoặc ngày thi đấu và căn cứ biên bản gốc.',
    );
  const authorizingReport = retained
    ? await context.db.matchReportVersion.findUnique({
        where: { id: retained.authorizingReportVersionId },
        select: { versionNumber: true },
      })
    : null;
  const reconciliationReview = projectScheduleReconciliationReview({
    reconciliationRequested: !!basis?.reconciliationRequested,
    discrepancyReason: basis?.discrepancyReason ?? null,
    historical,
    historicalApproval,
    erroneous,
    erroneousDecidedAt: change?.decidedAt ?? null,
    evidence,
    retained,
    authorizingReportVersionNumber: authorizingReport?.versionNumber ?? null,
    isCorrection: !!report.baseOfficialReportVersionId,
  });
  return {
    findings,
    historical,
    erroneous,
    evidence,
    retained,
    reconciliationReview,
    basis: [basis, current, revisions, retained, historicalApproval, change, evidence],
  };
}

export class ScheduleReconciliationService {
  constructor(private readonly audit: AuditWriterService) {}

  async apply(context: TransactionContext, reportVersionId: string) {
    const report = await context.db.matchReportVersion.findUniqueOrThrow({
      where: { id: reportVersionId },
    });
    const basis = await context.db.matchReportScheduleBasis.findUniqueOrThrow({
      where: { reportVersionId },
    });
    if (!basis.reconciliationRequested) return;
    context.assertLockCoverage(
      await discoverReportScheduleResources(context.db, reportVersionId, 'exclusive'),
    );
    const assessed = await assessReportSchedule(context, report);
    if (
      assessed.findings.length ||
      !assessed.historical ||
      !assessed.erroneous ||
      !assessed.evidence ||
      report.state !== 'CONFIRMED' ||
      context.executionActor?.kind !== 'ACCOUNT' ||
      report.decidedBy !== context.executionActor.accountId
    )
      throw conflict('BASIS_CHANGED');
    const match = await context.db.match.findUniqueOrThrow({ where: { id: report.matchId } });
    const now = await context.now();
    const supportingBasis = [
      ...[
        assessed.evidence.summary.trim(),
        assessed.evidence.reference?.trim() ? `(${assessed.evidence.reference.trim()})` : '',
      ]
        .filter(Boolean)
        .join(' '),
    ]
      .slice(0, 2000)
      .join('');
    const record = await context.db.matchScheduleReconciliation.create({
      data: {
        seasonId: report.seasonId,
        matchId: match.id,
        historicalScheduleRevisionId: assessed.historical.id,
        erroneousScheduleRevisionId: assessed.erroneous.id,
        authorizingReportVersionId: report.id,
        approvedBy: context.executionActor.accountId,
        reason: basis.discrepancyReason!,
        supportingBasis,
        createdAt: now,
      },
    });
    const last = await context.db.matchScheduleRevision.findFirstOrThrow({
      where: { matchId: match.id },
      orderBy: { number: 'desc' },
    });
    const descriptors = assessed.historical.officialSnapshot as Prisma.JsonObject;
    const revision = await context.db.matchScheduleRevision.create({
      data: {
        seasonId: report.seasonId,
        matchId: match.id,
        number: last.number + 1,
        scheduledAt: assessed.historical.scheduledAt,
        stadiumId: assessed.historical.stadiumId,
        allocationState: 'RELEASED',
        reconciliationId: record.id,
        createdAt: now,
        officialSnapshot: {
          schemaVersion: 1,
          source: {
            initialVersionId: match.initialVersionId,
            approvedDraftItemId: match.approvedDraftItemId,
            reconciliationId: record.id,
          },
          homeClub: descriptors.homeClub as Prisma.InputJsonValue,
          awayClub: descriptors.awayClub as Prisma.InputJsonValue,
          stadium: descriptors.stadium as Prisma.InputJsonValue,
        },
      },
    });
    const changed = await context.db.match.update({
      where: { id: match.id },
      data: { currentScheduleRevisionId: revision.id, revision: { increment: 1 }, updatedAt: now },
    });
    await this.audit.append(context, {
      action: 'MATCH_SCHEDULE_RECONCILED',
      actor: context.executionActor,
      objectKind: 'Match',
      objectId: match.id,
      seasonId: report.seasonId,
      outcome: 'SUCCESS',
      reason: basis.discrepancyReason!,
      before: {
        revision: match.revision.toString(),
        scheduleRevisionId: assessed.erroneous.id,
        allocationState: assessed.erroneous.allocationState,
      },
      after: {
        revision: changed.revision.toString(),
        scheduleRevisionId: revision.id,
        allocationState: 'RELEASED',
        reconciliationId: record.id,
        authorizingReportVersionId: report.id,
        historicalScheduleRevisionId: assessed.historical.id,
        erroneousScheduleRevisionId: assessed.erroneous.id,
      },
    });
  }
}

async function approval(db: Prisma.TransactionClient, revision: MatchScheduleRevision) {
  if (revision.initialVersionId) {
    const version = await db.scheduleVersion.findUnique({
      where: { id: revision.initialVersionId },
    });
    return version?.state === 'APPROVED' ? version.decidedAt : null;
  }
  if (revision.changeVersionId) {
    const version = await db.scheduleChangeVersion.findUnique({
      where: { id: revision.changeVersionId },
    });
    return version?.state === 'APPROVED' ? version.decidedAt : null;
  }
  return null;
}

function vietnamDate(value: Date) {
  return new Date(value.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}
