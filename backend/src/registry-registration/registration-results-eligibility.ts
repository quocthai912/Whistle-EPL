import type { Appearance, Prisma } from '../generated/prisma/client';
import type { LockResource, TransactionContext } from '../platform/transaction-context';
import {
  assessRegistrationEligibility,
  assessHistoricalRegistrationEligibility,
} from './registration-eligibility';
import {
  isActivePlayingDisposition,
  loadCompetitionAndClubIntervals,
} from './registration-intervals';
import { formatDateOnly } from './registration-validation';
import { contentDigest } from '../platform/content-digest';
import { readEvidenceRegulationVersionId } from './registration-verification-basis';

/** Registry owns the competition/club footprint of direct and paired registration plans. */
export async function registrationReviewFootprint(
  db: Prisma.TransactionClient,
  registrationId: string,
  additionalSeasonIds: readonly string[] = [],
) {
  const registration = await db.playerRegistration.findUniqueOrThrow({
    where: { id: registrationId },
  });
  const pairs = await db.transferOperation.findMany({
    where: { OR: [{ oldCaseId: registrationId }, { newCaseId: registrationId }] },
    select: { oldCaseId: true, newCaseId: true },
  });
  const paired = await db.playerRegistration.findMany({
    where: { id: { in: pairs.flatMap((row) => [row.oldCaseId, row.newCaseId]) } },
    select: { seasonId: true },
  });
  return {
    playerId: registration.playerId,
    seasonIds: [
      ...new Set([
        registration.seasonId,
        ...paired.map((row) => row.seasonId),
        ...additionalSeasonIds,
      ]),
    ].sort(),
  };
}

/** Historical Results assessment belongs to Registry: evaluate corrected facts at kickoff. */
export async function discoverRecordedRegistration(
  db: Prisma.TransactionClient,
  reportVersionId: string,
  playerId: string,
): Promise<LockResource[]> {
  const appearances = await db.appearance.findMany({ where: { reportVersionId, playerId } });
  return recordedRegistrationLocks(playerId, appearances);
}

export function recordedRegistrationLocks(
  playerId: string,
  appearances: readonly Pick<
    Appearance,
    'clubId' | 'registrationCaseId' | 'registrationVersionId'
  >[],
): LockResource[] {
  // Player/Club locks protect interval topology; the registration-case lock protects
  // its current pointer. VALID source content is immutable. Do not rediscover a
  // newly created successor as an unheld pre-existing row during its owner's write.
  return [
    { kind: 'player', key: playerId, mode: 'shared' },
    ...appearances.flatMap((row) => [
      { kind: 'club' as const, key: row.clubId, mode: 'shared' as const },
      {
        kind: 'playerRegistration' as const,
        key: row.registrationCaseId,
        mode: 'shared' as const,
      },
      {
        kind: 'registrationVersion' as const,
        key: row.registrationVersionId,
        mode: 'shared' as const,
      },
    ]),
  ];
}

export async function assessRecordedRegistration(
  context: TransactionContext,
  reportVersionId: string,
  playerId: string,
) {
  const appearances = await context.db.appearance.findMany({
    where: { reportVersionId, playerId },
    orderBy: { id: 'asc' },
  });
  context.assertLockCoverage(recordedRegistrationLocks(playerId, appearances));
  const report = await context.db.matchReportVersion.findUniqueOrThrow({
    where: { id: reportVersionId },
  });
  const player = await context.db.player.findUniqueOrThrow({ where: { id: playerId } });
  const rule = report.regulationVersionId
    ? await context.db.regulationVersion.findUnique({ where: { id: report.regulationVersionId } })
    : null;
  const relevantAtKickoff = (row: { playingStart: Date; playingEnd: Date | null }) =>
    !report.actualKickoff ||
    (row.playingStart <= report.actualKickoff &&
      (!row.playingEnd || report.actualKickoff < row.playingEnd));
  const registrations = [];
  const assessments = [];
  const basis: unknown[] = [
    reportVersionId,
    report.actualKickoff,
    { id: player.id, revision: player.revision, birthDate: player.birthDate },
  ];
  for (const appearance of appearances) {
    const registration = await context.db.playerRegistration.findUniqueOrThrow({
      where: { id: appearance.registrationCaseId },
      include: { currentValidatedVersion: true },
    });
    const retained = await context.db.registrationVersion.findUniqueOrThrow({
      where: { id: appearance.registrationVersionId },
    });
    const source = registration.currentValidatedVersion ?? retained;
    const intervals = await loadCompetitionAndClubIntervals(context.db, {
      seasonId: report.seasonId,
      playerId,
      clubId: appearance.clubId,
      excludeRegistrationIds: [registration.id],
    });
    const club = await context.db.clubApplication.findUnique({
      where: { seasonId_clubId: { seasonId: report.seasonId, clubId: appearance.clubId } },
    });
    const snapshot = source.officialSnapshot as Prisma.JsonObject | null;
    const sourceBasis = snapshot?.basis as Prisma.JsonObject | undefined;
    const exceptionId = sourceBasis?.receiptExceptionVersionId;
    const exception =
      typeof exceptionId === 'string'
        ? await context.db.receiptExceptionVersion.findFirst({
            where: {
              id: exceptionId,
              seasonId: report.seasonId,
              state: 'APPROVED',
              registrationVersion: { caseId: registration.id },
            },
          })
        : null;
    const regulation = rule
      ? {
          id: rule.id,
          seasonId: rule.seasonId,
          squadLimit: rule.squadLimit,
          nonHomegrownLimit: rule.nonHomegrownLimit,
          homegrownSeasons: rule.homegrownSeasons,
          homegrownMonths: rule.homegrownMonths,
          homegrownAgeStart: rule.homegrownAgeStart,
          homegrownAgeEnd: rule.homegrownAgeEnd,
          u21CutoffIso: rule.u21Cutoff ? formatDateOnly(rule.u21Cutoff) : null,
        }
      : null;
    const verificationId = readEvidenceRegulationVersionId(source);
    const verificationRule = verificationId
      ? await context.db.regulationVersion.findFirst({
          where: {
            id: verificationId,
            seasonId: report.seasonId,
            approvedAt: { not: null },
            state: { in: ['EFFECTIVE', 'SUPERSEDED'] },
          },
        })
      : null;
    const verificationRegulation = verificationRule
      ? {
          id: verificationRule.id,
          seasonId: verificationRule.seasonId,
          squadLimit: verificationRule.squadLimit,
          nonHomegrownLimit: verificationRule.nonHomegrownLimit,
          homegrownSeasons: verificationRule.homegrownSeasons,
          homegrownMonths: verificationRule.homegrownMonths,
          homegrownAgeStart: verificationRule.homegrownAgeStart,
          homegrownAgeEnd: verificationRule.homegrownAgeEnd,
          u21CutoffIso: verificationRule.u21Cutoff
            ? formatDateOnly(verificationRule.u21Cutoff)
            : null,
        }
      : null;
    const atKickoff =
      report.actualKickoff &&
      source.playingStart &&
      source.playingStart <= report.actualKickoff &&
      (!source.playingEnd || report.actualKickoff < source.playingEnd) &&
      isActivePlayingDisposition(source.playingDisposition) &&
      source.state === 'VALID' &&
      retained.state === 'VALID';
    const eligibilityInput = {
      mode: 'CONFIRMATION',
      seasonId: report.seasonId,
      clubId: appearance.clubId,
      playerId,
      regulation,
      clubParticipation: {
        clubExists: true,
        hasApprovedApplication: !!club?.currentAcceptedVersionId,
        acceptedApplicationVersionId: club?.currentAcceptedVersionId ?? null,
        clubDiscontinued: false,
      },
      receipt: {
        receivedAt: source.receivedAt,
        receiptTimingStatus:
          source.receiptTimingStatus === 'ON_TIME' || source.receiptTimingStatus === 'LATE'
            ? source.receiptTimingStatus
            : null,
        receiptRegulationVersionId: source.receiptRegulationVersionId,
        receiptWindowId: source.receiptWindowId,
        approvedExceptionVersionId: exception?.id ?? null,
      },
      player: { id: playerId, birthDateIso: formatDateOnly(player.birthDate) },
      candidate: {
        registrationId: registration.id,
        excludeRegistrationIds: [registration.id],
        shirtNumber: source.shirtNumber,
        playingStart: atKickoff ? report.actualKickoff : null,
        playingEnd: atKickoff ? new Date(report.actualKickoff!.getTime() + 1) : null,
        nonHomegrownOptIn: source.nonHomegrownOptIn,
        homegrownEvidence: {
          evidenceBranch:
            source.evidenceBranch === 'SEASONS' || source.evidenceBranch === 'MONTHS'
              ? source.evidenceBranch
              : null,
          qualifyingValue: source.qualifyingValue,
          evidenceSummary: source.evidenceSummary,
          evidenceReference: source.evidenceReference,
          affiliatedAssociationBasis: source.affiliatedAssociationBasis,
          verifiedBy: source.verifiedBy,
          verifiedAt: source.verifiedAt,
          verifiedRegulationVersionId: readEvidenceRegulationVersionId(source),
        },
      },
      existingPlayerIntervals: intervals.existingPlayerIntervals,
      existingClubSeasonIntervals: intervals.existingClubSeasonIntervals,
    } satisfies Parameters<typeof assessRegistrationEligibility>[0];
    const assessed = assessHistoricalRegistrationEligibility(
      eligibilityInput,
      verificationRegulation,
    );
    registrations.push({
      registrationCaseId: registration.id,
      registrationVersionId: source.id,
      seasonId: report.seasonId,
    });
    assessments.push({
      appearanceId: appearance.id,
      intervalValid: !!atKickoff,
      shirtMatches: source.shirtNumber === appearance.shirtNumber,
      eligible: assessed.eligibleForConfirmation && source.shirtNumber === appearance.shirtNumber,
      findings: assessed.blockingCriteria,
    });
    basis.push({
      registrationId: registration.id,
      sourceId: source.id,
      sourceRevision: source.revision,
      retainedId: retained.id,
      retainedState: retained.state,
      eligibilityInput: {
        ...eligibilityInput,
        existingPlayerIntervals: eligibilityInput.existingPlayerIntervals.filter(relevantAtKickoff),
        existingClubSeasonIntervals:
          eligibilityInput.existingClubSeasonIntervals.filter(relevantAtKickoff),
        // Accepted participation is the eligibility fact. A descriptive approved
        // successor does not change it or invalidate historical player eligibility.
        clubParticipation: {
          clubExists: eligibilityInput.clubParticipation.clubExists,
          hasApprovedApplication: eligibilityInput.clubParticipation.hasApprovedApplication,
          clubDiscontinued: eligibilityInput.clubParticipation.clubDiscontinued,
        },
      },
      verificationRegulation,
    });
  }
  return {
    registrations,
    assessments,
    // An absent player cannot affect this report's eligibility. The caller still
    // validates the entire official report and the exact retained cause/basis.
    eligible: assessments.every((row) => row.eligible),
    basis,
    eligibilityBasisDigest: contentDigest(basis),
  };
}
