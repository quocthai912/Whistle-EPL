import type { Appearance, Prisma } from '../generated/prisma/client';
import type { LockResource, TransactionContext } from '../platform/transaction-context';
import {
  assessRegistrationEligibility,
  assessHistoricalRegistrationEligibility,
} from './registration-eligibility';
import {
  isActivePlayingDisposition,
  intervalSelect,
  mapIntervalRows,
} from './registration-intervals';
import { formatDateOnly } from './registration-validation';
import { contentDigest } from '../platform/content-digest';
import { readEvidenceRegulationVersionId } from './registration-verification-basis';

/** Registry owns the competition/club footprint of direct and paired registration plans. */
export async function registrationReviewFootprint(
  db: Prisma.TransactionClient,
  registrationId: string,
  additionalClubs: readonly { seasonId: string; clubId: string }[] = [],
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
    select: { seasonId: true, clubId: true },
  });
  return {
    playerId: registration.playerId,
    clubs: [
      { seasonId: registration.seasonId, clubId: registration.clubId },
      ...paired,
      ...additionalClubs,
    ],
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
  return (await assessRecordedRegistrations(context, [{ reportVersionId, playerId }]))[0];
}

export async function assessRecordedRegistrations(
  context: TransactionContext,
  requests: readonly { reportVersionId: string; playerId: string }[],
) {
  if (!requests.length) return [];
  const db = context.db;
  const ids = (values: string[]) => [...new Set(values)];
  const reportIds = ids(requests.map((r) => r.reportVersionId)),
    playerIds = ids(requests.map((r) => r.playerId));
  const roster = await db.appearance.findMany({
    where: { reportVersionId: { in: reportIds }, playerId: { in: playerIds } },
    orderBy: { id: 'asc' },
  });
  const reports = await db.matchReportVersion.findMany({ where: { id: { in: reportIds } } });
  const players = await db.player.findMany({ where: { id: { in: playerIds } } });
  const clubIds = ids(roster.map((r) => r.clubId)),
    seasonIds = ids(reports.map((r) => r.seasonId));
  const regs = await db.playerRegistration.findMany({
    where: { id: { in: ids(roster.map((a) => a.registrationCaseId)) } },
    include: { currentValidatedVersion: true },
  });
  const versions = await db.registrationVersion.findMany({
    where: { id: { in: ids(roster.map((a) => a.registrationVersionId)) } },
  });
  const sources = [
    ...versions,
    ...regs.flatMap((r) => (r.currentValidatedVersion ? [r.currentValidatedVersion] : [])),
  ];
  const rules = await db.regulationVersion.findMany({
    where: {
      id: {
        in: ids(
          [
            ...reports.map((r) => r.regulationVersionId),
            ...sources.map(readEvidenceRegulationVersionId),
          ].filter((x): x is string => !!x),
        ),
      },
    },
  });
  const clubs = await db.clubApplication.findMany({
    where: { seasonId: { in: seasonIds }, clubId: { in: clubIds } },
  });
  const exceptionIds = sources.flatMap((s) => {
    const basis = (s.officialSnapshot as Prisma.JsonObject | null)?.basis as
      Prisma.JsonObject | undefined;
    return typeof basis?.receiptExceptionVersionId === 'string'
      ? [basis.receiptExceptionVersionId]
      : [];
  });
  const exceptions = await db.receiptExceptionVersion.findMany({
    where: { id: { in: ids(exceptionIds) }, state: 'APPROVED' },
    select: { id: true, seasonId: true, registrationVersion: { select: { caseId: true } } },
  });
  const allIntervals = mapIntervalRows(
    await db.playerRegistration.findMany({
      where: {
        currentValidatedVersionId: { not: null },
        OR: [
          { playerId: { in: playerIds } },
          { clubId: { in: clubIds }, seasonId: { in: seasonIds } },
        ],
      },
      select: intervalSelect,
      orderBy: { id: 'asc' },
    }),
  );
  return requests.map(({ reportVersionId, playerId }) => {
    const appearances = roster.filter(
      (a) => a.reportVersionId === reportVersionId && a.playerId === playerId,
    );
    context.assertLockCoverage(recordedRegistrationLocks(playerId, appearances));
    const report = reports.find((r) => r.id === reportVersionId)!,
      player = players.find((p) => p.id === playerId)!;
    const rule = rules.find((r) => r.id === report.regulationVersionId);
    const relevantAtKickoff = (row: { playingStart: Date; playingEnd: Date | null }) =>
      !report.actualKickoff ||
      (row.playingStart <= report.actualKickoff &&
        (!row.playingEnd || report.actualKickoff < row.playingEnd));
    const registrations = [];
    const assessments = [];
    const basis: unknown[] = [
      reportVersionId,
      report.actualKickoff,
      { id: player.id, revision: player.eligibilityRevision, birthDate: player.birthDate },
    ];
    for (const appearance of appearances) {
      const registration = regs.find((r) => r.id === appearance.registrationCaseId)!;
      const retained = versions.find((r) => r.id === appearance.registrationVersionId)!;
      const source = registration.currentValidatedVersion ?? retained;
      const intervals = {
        existingPlayerIntervals: allIntervals.filter(
          (i) => i.registrationId !== registration.id && i.playerId === playerId,
        ),
        existingClubSeasonIntervals: allIntervals.filter(
          (i) =>
            i.registrationId !== registration.id &&
            i.clubId === appearance.clubId &&
            i.seasonId === report.seasonId,
        ),
      };
      const club = clubs.find(
        (c) => c.seasonId === report.seasonId && c.clubId === appearance.clubId,
      );
      const sourceBasis = (source.officialSnapshot as Prisma.JsonObject | null)?.basis as
        Prisma.JsonObject | undefined;
      const exception = exceptions.find(
        (e) =>
          e.id === sourceBasis?.receiptExceptionVersionId &&
          e.seasonId === report.seasonId &&
          e.registrationVersion?.caseId === registration.id,
      );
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
      const verificationRule = rules.find(
        (r) =>
          r.id === verificationId &&
          r.seasonId === report.seasonId &&
          r.approvedAt &&
          ['EFFECTIVE', 'SUPERSEDED'].includes(r.state),
      );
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
          existingPlayerIntervals:
            eligibilityInput.existingPlayerIntervals.filter(relevantAtKickoff),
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
  });
}
