import type { Prisma } from '../../src/generated/prisma/client';
export async function pendingScorelessCorrection(
  db: Prisma.TransactionClient,
  seasonId: string,
  matchId: string,
) {
  const { officialReportVersionId } = await db.match.findUniqueOrThrow({
    where: { id: matchId },
  });
  const report = await db.matchReportVersion.findUniqueOrThrow({
    where: { id: officialReportVersionId! },
  });
  const corrected = await db.matchReportVersion.create({
    data: {
      caseId: report.caseId,
      seasonId,
      matchId,
      versionNumber: report.versionNumber + 1,
      preparedBy: report.preparedBy,
      baseOfficialReportVersionId: report.id,
      correctionReason: 'Private correction',
      actualKickoff: report.actualKickoff,
      actualEnd: report.actualEnd,
      regulationVersionId: report.regulationVersionId,
      enteredHomeScore: 0,
      enteredAwayScore: 0,
      refereeName: report.refereeName,
      originalReportReference: report.originalReportReference,
      signatureCheckedBy: report.signatureCheckedBy,
      signatureCheckedAt: report.signatureCheckedAt,
    },
  });
  // Keep both goalkeeper appearances so the corrected draw is a valid statistical source.
  const appearances = [];
  for (const keeper of await db.appearance.findMany({
    where: { reportVersionId: report.id, matchPositionCode: 'GK' },
    include: { player: true },
  })) {
    const {
      playerId,
      clubId,
      registrationCaseId,
      registrationVersionId,
      shirtNumber,
      matchPositionCode,
      recordedName,
    } = keeper;
    const facts = {
      playerId,
      clubId,
      registrationCaseId,
      registrationVersionId,
      shirtNumber,
      matchPositionCode,
    };
    const created = await db.appearance.create({
      data: { ...facts, recordedName, reportVersionId: corrected.id },
    });
    appearances.push({ ...facts, id: created.id, name: recordedName ?? keeper.player.fullName });
  }
  const basis = await db.matchReportScheduleBasis.findFirstOrThrow({
    where: { reportVersionId: report.id },
  });
  await db.matchReportScheduleBasis.create({ data: { ...basis, reportVersionId: corrected.id } });
  await db.matchReportVersion.update({
    where: { id: corrected.id },
    data: { state: 'PENDING', submittedAt: new Date() },
  });
  return { report, corrected, matchId, appearances };
}
export async function confirmScorelessCorrection(
  tx: Prisma.TransactionClient,
  {
    report,
    corrected,
    matchId,
    appearances,
  }: Awaited<ReturnType<typeof pendingScorelessCorrection>>,
) {
  const snapshot = report.officialSnapshot as Record<string, object>;
  await tx.matchReportVersion.update({
    where: { id: corrected.id },
    data: {
      state: 'CONFIRMED',
      decidedAt: new Date(),
      decidedBy: report.decidedBy,
      officialSnapshot: JSON.parse(
        JSON.stringify({
          ...snapshot,
          source: { ...snapshot.source, reportVersionId: corrected.id },
          appearances,
          goals: [],
          cards: [],
        }),
      ),
    },
  });
  await tx.match.update({
    where: { id: matchId },
    data: { officialReportVersionId: corrected.id, revision: { increment: 1 } },
  });
}
