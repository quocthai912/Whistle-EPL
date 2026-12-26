export { contentDigest as resultsDigest } from '../platform/content-digest';
import { contentDigest as resultsDigest } from '../platform/content-digest';
import type { TransactionContext } from '../platform/transaction-context';
import { assessRecordedRegistrations } from '../registry-registration/registration-results-eligibility';
import { assessReportSchedule } from '../scheduling/schedule-reconciliation.service';

/** Structured football minute; storage bounds are technical, never a stoppage-time policy. */
export function validReportMinute(mainMinute: number, addedMinute: number): boolean {
  return (
    Number.isInteger(mainMinute) &&
    mainMinute >= 1 &&
    mainMinute <= 90 &&
    Number.isInteger(addedMinute) &&
    addedMinute >= 0 &&
    addedMinute <= 2147483647 &&
    (addedMinute === 0 || mainMinute === 45 || mainMinute === 90)
  );
}

export type ReportFinding = {
  findingId: string;
  category: string;
  severity: 'BLOCKING';
  field: string;
  code: string;
  message: string;
  entityId?: string;
  playerId?: string;
};

/** A complete assessment of saved content; pagination belongs to the read interface. */
export async function assessReport(context: TransactionContext, versionId: string) {
  const report = await context.db.matchReportVersion.findUniqueOrThrow({
    where: { id: versionId },
  });
  const match = await context.db.match.findUniqueOrThrow({ where: { id: report.matchId } });
  const appearances = await context.db.appearance.findMany({
    where: { reportVersionId: versionId },
    orderBy: { id: 'asc' },
  });
  const goals = await context.db.goalEvent.findMany({
    where: { reportVersionId: versionId },
    orderBy: { id: 'asc' },
  });
  const cards = await context.db.cardEvent.findMany({
    where: { reportVersionId: versionId },
    orderBy: { id: 'asc' },
  });
  const schedule = await context.db.matchReportScheduleBasis.findUnique({
    where: { reportVersionId: versionId },
  });
  const registrations = await context.db.playerRegistration.findMany({
    where: { id: { in: appearances.map((row) => row.registrationCaseId) } },
    include: { currentValidatedVersion: true },
    orderBy: { id: 'asc' },
  });
  const retainedVersions = await context.db.registrationVersion.findMany({
    where: { id: { in: appearances.map((row) => row.registrationVersionId) } },
    orderBy: { id: 'asc' },
  });
  const players = await context.db.player.findMany({
    where: { id: { in: appearances.map((row) => row.playerId) } },
    orderBy: { id: 'asc' },
  });
  const goalTypes = await context.db.goalType.findMany({
    where: { id: { in: goals.map((row) => row.goalTypeId) } },
    orderBy: { id: 'asc' },
  });
  const cardTypes = await context.db.cardType.findMany({
    where: { id: { in: cards.map((row) => row.cardTypeId) } },
    orderBy: { id: 'asc' },
  });
  const catalogs = report.actualKickoff
    ? await context.db.regulationVersion.findMany({
        where: {
          seasonId: report.seasonId,
          state: { in: ['EFFECTIVE', 'SUPERSEDED'] },
          approvedAt: { not: null },
          activeFrom: { lte: report.actualKickoff },
          OR: [{ activeUntil: null }, { activeUntil: { gt: report.actualKickoff } }],
        },
        orderBy: { id: 'asc' },
      })
    : [];
  const findings: ReportFinding[] = [];
  const add = (category: string, field: string, code: string, message: string, entityId?: string) =>
    findings.push({
      findingId: resultsDigest([versionId, category, field, code, entityId]),
      category,
      severity: 'BLOCKING',
      field,
      code,
      message,
      ...(entityId ? { entityId } : {}),
    });
  if (match.state !== 'ENDED')
    add('MATCH', 'match', 'MATCH_NOT_ENDED', 'Trận đấu chưa được ghi nhận kết thúc.');
  if (!report.actualKickoff || !report.actualEnd)
    add(
      'ACTUAL_TIME',
      'actualKickoff',
      'ACTUAL_TIME_REQUIRED',
      'Cần giờ bắt đầu và kết thúc thực tế.',
    );
  const now = await context.now();
  if (
    (report.actualKickoff && report.actualKickoff > now) ||
    (report.actualEnd && report.actualEnd > now)
  )
    add(
      'ACTUAL_TIME',
      'actualKickoff',
      'ACTUAL_TIME_FUTURE',
      'Thời điểm thực tế không được ở tương lai.',
    );
  if (
    !report.baseOfficialReportVersionId &&
    (report.actualKickoff?.getTime() !== match.actualKickoff?.getTime() ||
      report.actualEnd?.getTime() !== match.actualEnd?.getTime())
  )
    add(
      'MATCH',
      'actualKickoff',
      'MATCH_FACTS_DIFFER',
      'Biên bản phải khớp diễn biến đã ghi nhận.',
    );
  if (
    report.baseOfficialReportVersionId &&
    ['DRAFT', 'PENDING'].includes(report.state) &&
    report.baseOfficialReportVersionId !== match.officialReportVersionId
  )
    add(
      'REVIEW',
      'baseOfficialReportVersionId',
      'BASIS_CHANGED',
      'Kết quả chính thức đã thay đổi.',
    );
  if (!report.regulationVersionId)
    add('GOAL', 'regulationVersionId', 'REGULATION_REQUIRED', 'Chưa có danh mục theo giờ bắt đầu.');
  else if (catalogs.length !== 1 || catalogs[0].id !== report.regulationVersionId)
    add(
      'GOAL',
      'regulationVersionId',
      'KICKOFF_CATALOG_CHANGED',
      'Danh mục phải có hiệu lực đúng giờ bắt đầu thực tế.',
    );
  const registryBasis = [];
  const playerIds = [...new Set(appearances.map((row) => row.playerId))];
  const assessments = await assessRecordedRegistrations(
    context,
    playerIds.map((playerId) => ({ reportVersionId: versionId, playerId })),
  );
  for (const assessment of assessments) {
    registryBasis.push(assessment.basis);
    for (const row of assessment.assessments) {
      if (!row.intervalValid)
        add(
          'REGISTRATION',
          'appearances',
          'REGISTRATION_INELIGIBLE',
          'Đăng ký không hợp lệ tại giờ bắt đầu thực tế.',
          row.appearanceId,
        );
      if (!row.shirtMatches)
        add(
          'APPEARANCE',
          'shirtNumber',
          'SHIRT_NUMBER_CHANGED',
          'Số áo không khớp đăng ký áp dụng.',
          row.appearanceId,
        );
      if (!row.eligible)
        add(
          'REGISTRATION',
          'appearances',
          'REGISTRATION_ELIGIBILITY_UNRESOLVED',
          'Chưa đủ căn cứ tư cách thi đấu theo nguồn đăng ký đã đính chính.',
          row.appearanceId,
        );
      for (const finding of row.findings)
        add(
          'REGISTRATION',
          'appearances',
          `REGISTRATION_${finding.criterion}`,
          finding.reason,
          row.appearanceId,
        );
    }
  }
  for (const clubId of [match.homeClubId, match.awayClubId]) {
    if (
      appearances.filter((row) => row.clubId === clubId && row.matchPositionCode === 'GK')
        .length !== 1
    )
      add(
        'APPEARANCE',
        'appearances',
        'GOALKEEPER_REQUIRED',
        'Mỗi đội phải có đúng một thủ môn trong biên bản.',
        clubId,
      );
  }
  if (report.enteredHomeScore === null || report.enteredAwayScore === null)
    add('SCORE', 'enteredHomeScore', 'SCORE_REQUIRED', 'Cần tỷ số của hai đội.');
  let derivedHomeScore = 0;
  let derivedAwayScore = 0;
  for (const goal of goals) {
    const type = goalTypes.find((row) => row.id === goal.goalTypeId);
    const appearance = appearances.find((row) => row.id === goal.appearanceId);
    if (!type || type.regulationVersionId !== report.regulationVersionId || !type.enabled)
      add(
        'GOAL',
        'goalTypeId',
        'EVENT_CATALOG_INVALID',
        'Loại bàn thắng không thuộc danh mục áp dụng.',
        goal.id,
      );
    if (type && appearance) {
      const credited = type.isOwnGoal
        ? appearance.clubId === match.homeClubId
          ? match.awayClubId
          : match.homeClubId
        : appearance.clubId;
      if (credited === match.homeClubId) derivedHomeScore++;
      else if (credited === match.awayClubId) derivedAwayScore++;
    }
  }
  for (const card of cards) {
    const type = cardTypes.find((row) => row.id === card.cardTypeId);
    if (!type || type.regulationVersionId !== report.regulationVersionId || !type.enabled)
      add(
        'CARD',
        'cardTypeId',
        'EVENT_CATALOG_INVALID',
        'Loại thẻ không thuộc danh mục áp dụng.',
        card.id,
      );
  }
  if (
    (report.enteredHomeScore !== null && report.enteredHomeScore !== derivedHomeScore) ||
    (report.enteredAwayScore !== null && report.enteredAwayScore !== derivedAwayScore)
  )
    add(
      'SCORE',
      'enteredHomeScore',
      'SCORE_MISMATCH',
      'Tỷ số phải khớp các bàn thắng trong biên bản.',
    );
  if (
    !report.refereeName ||
    !report.originalReportReference ||
    !report.signatureCheckedBy ||
    !report.signatureCheckedAt
  )
    add(
      'REFEREE',
      'refereeName',
      'REFEREE_REQUIRED',
      'Cần trọng tài, tài liệu gốc và xác nhận đối chiếu chữ ký.',
    );
  const scheduleAssessment = await assessReportSchedule(context, report);
  for (const finding of scheduleAssessment.findings)
    add('SCHEDULE', finding.field, finding.code, finding.message);
  return {
    report,
    match,
    appearances,
    goals,
    cards,
    schedule,
    scheduleAssessment,
    findings,
    derivedHomeScore,
    derivedAwayScore,
    contentDigest: resultsDigest([report, appearances, goals, cards, schedule]),
    basisDigest: resultsDigest([
      match,
      // Selection above proves applicability at kickoff. Approved catalog
      // content is immutable; activation metadata may change without changing
      // that historical applicability. Event/Registry facts are bound below.
      catalogs.map(({ id, seasonId }) => ({ id, seasonId })),
      registrations,
      retainedVersions,
      players,
      goalTypes,
      cardTypes,
      scheduleAssessment.basis,
      registryBasis,
      findings.map((finding) => finding.findingId),
    ]),
  };
}
