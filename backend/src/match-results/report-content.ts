import { randomUUID } from 'node:crypto';
import type { TransactionContext } from '../platform/transaction-context';
import type { MatchReportVersion } from '../generated/prisma/client';

export function canCopyReportSuccessor(state: MatchReportVersion['state']): boolean {
  return state === 'RETURNED' || state === 'WITHDRAWN' || state === 'REJECTED';
}

/** Copy candidates into new identities; the official baseline is not contributor ancestry. */
export async function copyReport(
  context: TransactionContext,
  source: MatchReportVersion,
  preparedBy: string,
  versionNumber: number,
  lineage: {
    baseOfficialReportVersionId: string | null;
    correctionReason: string | null;
    predecessorVersionId?: string;
  },
) {
  const created = await context.db.matchReportVersion.create({
    data: {
      seasonId: source.seasonId,
      matchId: source.matchId,
      caseId: source.caseId,
      versionNumber,
      preparedBy,
      baseOfficialReportVersionId: lineage.baseOfficialReportVersionId,
      correctionReason: lineage.correctionReason,
      predecessorVersionId: lineage.predecessorVersionId,
      actualKickoff: source.actualKickoff,
      actualEnd: source.actualEnd,
      regulationVersionId: source.regulationVersionId,
      enteredHomeScore: source.enteredHomeScore,
      enteredAwayScore: source.enteredAwayScore,
      refereeName: source.refereeName,
      originalReportReference: source.originalReportReference,
      signatureCheckedBy: source.signatureCheckedBy,
      signatureCheckedAt: source.signatureCheckedAt,
    },
  });
  const appearances = await context.db.appearance.findMany({
    where: { reportVersionId: source.id },
  });
  const ids = new Map(appearances.map((row) => [row.id, randomUUID()]));
  for (const row of appearances)
    await context.db.appearance.create({
      data: {
        id: ids.get(row.id),
        reportVersionId: created.id,
        playerId: row.playerId,
        clubId: row.clubId,
        registrationCaseId: row.registrationCaseId,
        registrationVersionId: row.registrationVersionId,
        shirtNumber: row.shirtNumber,
        matchPositionCode: row.matchPositionCode,
        recordedName: row.recordedName,
      },
    });
  for (const row of await context.db.goalEvent.findMany({ where: { reportVersionId: source.id } }))
    await context.db.goalEvent.create({
      data: {
        reportVersionId: created.id,
        appearanceId: ids.get(row.appearanceId)!,
        goalTypeId: row.goalTypeId,
        mainMinute: row.mainMinute,
        addedMinute: row.addedMinute,
      },
    });
  for (const row of await context.db.cardEvent.findMany({ where: { reportVersionId: source.id } }))
    await context.db.cardEvent.create({
      data: {
        reportVersionId: created.id,
        appearanceId: ids.get(row.appearanceId)!,
        cardTypeId: row.cardTypeId,
        mainMinute: row.mainMinute,
        addedMinute: row.addedMinute,
      },
    });
  const match = await context.db.match.findUniqueOrThrow({
    where: { id: source.matchId },
    include: { currentScheduleRevision: { select: { reconciliationId: true } } },
  });
  const basis = await context.db.matchReportScheduleBasis.findUniqueOrThrow({
    where: { reportVersionId: source.id },
  });
  const sameBasis = basis.reviewedScheduleRevisionId === match.currentScheduleRevisionId;
  const released = !!match.currentScheduleRevision?.reconciliationId;
  const keepReview = !released && !!lineage.predecessorVersionId;
  await context.db.matchReportScheduleBasis.create({
    data: {
      reportVersionId: created.id,
      matchId: source.matchId,
      reviewedScheduleRevisionId: keepReview
        ? basis.reviewedScheduleRevisionId
        : match.currentScheduleRevisionId!,
      discrepancyReason: keepReview || sameBasis || released ? basis.discrepancyReason : null,
      historicalScheduleRevisionId:
        (keepReview || sameBasis) && !released ? basis.historicalScheduleRevisionId : null,
      reconciliationRequested:
        (keepReview || sameBasis) && !released && basis.reconciliationRequested,
    },
  });
  return created;
}
