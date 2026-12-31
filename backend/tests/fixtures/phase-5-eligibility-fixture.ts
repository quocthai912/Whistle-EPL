import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import type { setupPhase3HttpFixture } from '../integration/phase-3-fixtures';
import {
  confirmPhase5Report,
  createPhase5SchemaSeason,
  phase5ReportFixtures,
} from './phase-5-schema';
import { SeasonStatistics } from '../../src/statistics-reporting/season-statistics.service';
import { makeValidSummarySnapshot } from './summary-snapshot-fixture';

export async function createOfficialEligibilitySeasonFixture(
  fixture: ReturnType<typeof setupPhase3HttpFixture>,
  pool: Pool,
  options?: {
    withSummary?: boolean;
    closed?: boolean;
    existingPlayerId?: string;
    labelPrefix?: string;
    includeResultsRoles?: boolean;
    withRegistrationWindows?: boolean;
  },
) {
  const db = await pool.connect();
  try {
    const label = `${options?.labelPrefix ?? 'E'}${randomUUID().slice(0, 6).toUpperCase()}`;
    const season = await createPhase5SchemaSeason(
      db,
      fixture.staff.registrationOfficerA,
      fixture.staff.seasonManagerA,
      label,
      options?.withRegistrationWindows
        ? {
            includeOwnGoal: true,
            clubWindow: { opensAt: '2026-06-01T00:00:00Z', closesAt: '2026-07-31T00:00:00Z' },
            registrationWindow: {
              opensAt: '2026-07-01T00:00:00Z',
              closesAt: '2026-08-31T00:00:00Z',
            },
          }
        : {},
    );
    if (options?.existingPlayerId) {
      await db.query('UPDATE player_registration SET player_id=$1 WHERE id=$2', [
        options.existingPlayerId,
        season.clubs[0].registrationId,
      ]);
      season.clubs[0].playerId = options.existingPlayerId;
    }
    for (const club of season.clubs) {
      const regVerId = randomUUID();
      await fixture.database.client.registrationVersion.create({
        data: {
          id: regVerId,
          seasonId: season.seasonId,
          caseId: club.registrationId,
          versionNumber: 2,
          preparedBy: fixture.staff.registrationOfficerA,
          state: 'VALID',
          shirtNumber: 1,
          playingStart: new Date('2026-08-01T00:00:00Z'),
          playingEnd: new Date('2027-06-01T00:00:00Z'),
          receivedAt: new Date('2026-07-25T00:00:00Z'),
          receiptTimingStatus: 'ON_TIME',
          receiptRegulationVersionId: season.regulationId,
          decisionRegulationVersionId: season.regulationId,
          homegrownFinding: true,
          u21Finding: false,
          evidenceBranch: 'SEASONS',
          qualifyingValue: 3,
          evidenceSummary: 'Verified three qualifying training seasons',
          evidenceReference: 'Registry training evidence',
          affiliatedAssociationBasis: true,
          verifiedBy: fixture.staff.registrationOfficerA,
          verifiedAt: new Date('2026-07-26T00:00:00Z'),
          officialSnapshot: {
            basis: {
              decisionRegulationVersionId: season.regulationId,
              verifiedRegulationVersionId: season.regulationId,
            },
          },
        },
      });
      await fixture.database.client.playerRegistration.update({
        where: { id: club.registrationId },
        data: { currentValidatedVersionId: regVerId },
      });
      club.registrationVersionId = regVerId;

      const accepted = await fixture.database.client.clubApplicationVersion.create({
        data: {
          seasonId: season.seasonId,
          caseId: club.applicationId,
          versionNumber: 2,
          preparedBy: fixture.staff.registrationOfficerA,
          state: 'APPROVED',
        },
      });
      await fixture.database.client.clubApplication.update({
        where: { id: club.applicationId },
        data: { currentAcceptedVersionId: accepted.id },
      });
    }
    await fixture.database.client.season.update({
      where: { id: season.seasonId },
      data: { currentRegulationVersionId: season.regulationId },
    });

    const report = await phase5ReportFixtures(
      db,
      fixture.staff.registrationOfficerA,
      season,
    ).pending();
    await confirmPhase5Report(db, report.versionId, fixture.staff.seasonManagerA);
    await db.query(
      'INSERT INTO season_result_freeze(season_id,first_official_report_version_id,first_confirmed_at,ranking_regulation_version_id) SELECT season_id,id,decided_at,$2 FROM match_report_version WHERE id=$1',
      [report.versionId, season.regulationId],
    );
    await fixture.database.client.match.update({
      where: { id: report.matchId },
      data: { officialReportVersionId: report.versionId },
    });
    await fixture.database.write(
      [{ kind: 'season', key: season.seasonId, mode: 'exclusive' }],
      async () => {},
      (context) => new SeasonStatistics().rebuildSeason(context, season.seasonId, 1n),
    );

    let summaryCaseId: string | null = null;
    let summaryVersionId: string | null = null;
    if (options?.withSummary) {
      const sc = await fixture.database.client.seasonSummaryCase.create({
        data: { seasonId: season.seasonId },
      });
      const sv = await fixture.database.client.seasonSummaryVersion.create({
        data: {
          seasonId: season.seasonId,
          caseId: sc.id,
          versionNumber: 1,
          preparedBy: fixture.staff.registrationOfficerA,
          basisStatisticsRevision: 1n,
          reportDate: new Date('2026-12-11T00:00:00.000Z'),
          sourceSnapshot: makeValidSummarySnapshot({
            regulationVersionId: season.regulationId,
            officialReportVersionIds: [report.versionId],
          }),
        },
      });
      const now = await fixture.database.now();
      await fixture.database.client.seasonSummaryVersion.update({
        where: { id: sv.id },
        data: { state: 'SUBMITTED', submittedAt: now },
      });
      await fixture.database.client.seasonSummaryVersion.update({
        where: { id: sv.id },
        data: { state: 'CONFIRMED', decidedBy: fixture.staff.seasonManagerA, decidedAt: now },
      });
      await fixture.database.client.seasonSummaryCase.update({
        where: { id: sc.id },
        data: { currentConfirmedVersionId: sv.id },
      });
      summaryCaseId = sc.id;
      summaryVersionId = sv.id;
    }

    if (options?.closed) {
      await fixture.database.client.season.update({
        where: { id: season.seasonId },
        data: { state: 'CLOSED' },
      });
    }

    const grantedAt = await fixture.database.now();
    await fixture.database.client.seasonRoleAssignment.createMany({
      data: [
        {
          seasonId: season.seasonId,
          accountId: fixture.staff.playerMasterGrantee,
          roleCode: 'REGISTRATION_OFFICER',
          grantedBy: fixture.staff.admin,
          grantedAt,
        },
        ...(options?.includeResultsRoles
          ? [
              {
                seasonId: season.seasonId,
                accountId: fixture.staff.registrationOfficerA,
                roleCode: 'RESULTS_OFFICER' as const,
                grantedBy: fixture.staff.admin,
                grantedAt,
              },
              {
                seasonId: season.seasonId,
                accountId: fixture.staff.seasonManagerA,
                roleCode: 'SEASON_MANAGER' as const,
                grantedBy: fixture.staff.admin,
                grantedAt,
              },
            ]
          : []),
      ],
      skipDuplicates: true,
    });

    return { season, report, summaryCaseId, summaryVersionId };
  } finally {
    db.release();
  }
}
