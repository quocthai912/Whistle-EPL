import { randomUUID } from 'node:crypto';
import { Pool, type PoolClient } from 'pg';
import { DatabaseService } from '../../src/platform/database.service';
import { createPhase5SchemaSeason, phase5ReportFixtures } from './phase-5-schema';
import { assertIsolatedTarget } from './isolated-target.guard';

export async function preparePhase5BrowserWorkflow(
  url: string,
  actors: { officer: string; manager: string; admin: string },
  label: string,
  publicLookup = false,
) {
  const target = assertIsolatedTarget(url);
  if (!new URL(target).pathname.startsWith('/whistle_test_browser_'))
    throw new Error('Dedicated browser fixture target required.');
  const db = new DatabaseService(target),
    pool = new Pool({ connectionString: target });
  const sql = await pool.connect();
  try {
    return await preparePhase5Workflow(sql, db, actors, label, publicLookup);
  } finally {
    sql.release();
    await pool.end();
    await db.close();
  }
}

/** D090 upstream pending report and source authority; confirmation/correction/review use live HTTP. */
export async function preparePhase5BrowserEligibility(
  url: string,
  actors: { officer: string; manager: string; admin: string },
  label: string,
) {
  const target = assertIsolatedTarget(url);
  if (!new URL(target).pathname.startsWith('/whistle_test_browser_'))
    throw new Error('Dedicated browser fixture target required.');
  const db = new DatabaseService(target);
  const pool = new Pool({ connectionString: target });
  const sql = await pool.connect();
  try {
    const season = await preparePhase5Workflow(sql, db, actors, label);
    const report = await phase5ReportFixtures(sql, actors.officer, season).pending();
    await db.client.sharedMasterGrant.create({
      data: {
        accountId: actors.officer,
        masterKind: 'PLAYER_MASTER',
        grantedBy: actors.admin,
        grantedAt: await db.now(),
      },
    });
    return { season, report };
  } finally {
    sql.release();
    await pool.end();
    await db.close();
  }
}

/** D090 existing PHASE 7 consumer snapshot only; no summary workflow/acceptance is claimed. */
export async function preparePhase5BrowserSummary(
  url: string,
  seasonId: string,
  reportId: string,
  officer: string,
  manager: string,
) {
  const target = assertIsolatedTarget(url);
  if (!new URL(target).pathname.startsWith('/whistle_test_browser_'))
    throw new Error('Dedicated browser target required.');
  const db = new DatabaseService(target);
  try {
    const season = await db.client.season.findUniqueOrThrow({ where: { id: seasonId } });
    const summary = await db.client.seasonSummaryCase.create({ data: { seasonId } });
    const version = await db.client.seasonSummaryVersion.create({
      data: {
        seasonId,
        caseId: summary.id,
        versionNumber: 1,
        preparedBy: officer,
        basisStatisticsRevision: season.statisticsRevision,
        reportDate: new Date('2026-12-11T00:00:00.000Z'),
        sourceSnapshot: {
          basis: {
            regulationVersionId: season.currentRegulationVersionId,
            officialReportVersionIds: [reportId],
            rankingResolutionVersionIds: [],
          },
          content: {
            schemaVersion: 1,
            seasonName: season.name,
            podium: [
              { position: 1, label: 'Vô địch', clubs: [], absenceLabel: 'Không có' },
              { position: 2, label: 'Á quân', clubs: [], absenceLabel: 'Không có' },
              { position: 3, label: 'Hạng ba', clubs: [], absenceLabel: 'Không có' },
            ],
            relegated: [],
            relegatedAbsence: 'Không có',
            topScorer: { value: null, recipients: [], absenceLabel: 'Không có' },
            goldenGlove: { value: null, recipients: [], absenceLabel: 'Không có' },
            totalCompetitionGoals: 0,
          },
        },
      },
    });
    const now = await db.now();
    await db.client.seasonSummaryVersion.update({
      where: { id: version.id },
      data: { state: 'SUBMITTED', submittedAt: now },
    });
    await db.client.seasonSummaryVersion.update({
      where: { id: version.id },
      data: { state: 'CONFIRMED', decidedBy: manager, decidedAt: now },
    });
    await db.client.seasonSummaryCase.update({
      where: { id: summary.id },
      data: { currentConfirmedVersionId: version.id },
    });
  } finally {
    await db.close();
  }
}

/** D090 upstream delegation setup; browser tests still exercise real UC19 commands. */
export async function grantPhase5BrowserCorrection(
  url: string,
  seasonId: string,
  officer: string,
  manager: string,
  decider: string,
) {
  const target = assertIsolatedTarget(url);
  if (!new URL(target).pathname.startsWith('/whistle_test_browser_'))
    throw new Error('Dedicated browser target required.');
  const db = new DatabaseService(target);
  try {
    const now = await db.now(),
      startsAt = new Date(now.getTime() - 60000),
      endsAt = new Date(now.getTime() + 3600000);
    const proposal = await db.client.delegationCase.create({
      data: { seasonId, proposerId: manager, recipientId: officer },
    });
    const version = await db.client.delegationVersion.create({
      data: {
        caseId: proposal.id,
        versionNumber: 1,
        state: 'GRANTED',
        recipientId: officer,
        actionCode: 'PREPARE_OFFICIAL_RESULT_CORRECTION',
        reason: 'D090 browser correction preparation',
        startMode: 'SCHEDULED',
        startsAt,
        endsAt,
        preparedBy: manager,
        submittedAt: startsAt,
        decidedBy: decider,
        decidedAt: startsAt,
      },
    });
    await db.client.delegationGrant.create({
      data: {
        approvedVersionId: version.id,
        seasonId,
        recipientId: officer,
        actionCode: 'PREPARE_OFFICIAL_RESULT_CORRECTION',
        startsAt,
        endsAt,
        grantedBy: decider,
        grantedAt: startsAt,
      },
    });
  } finally {
    await db.close();
  }
}

/** Independent PostgreSQL reader for verifying browser-committed official and statistical state. */
export async function readPhase5BrowserOfficialState(
  url: string,
  seasonId: string,
  matchId: string,
) {
  const target = assertIsolatedTarget(url);
  const pool = new Pool({ connectionString: target });
  try {
    const summary = (
      await pool.query<{
        official: string | null;
        firstOfficial: string | null;
        rev: string;
        freezes: number;
        clubs: number;
        players: number;
        confirmedAudits: number;
      }>(
        `SELECT m.official_report_version_id::text AS official,
         (SELECT first_official_report_version_id::text FROM season_result_freeze WHERE season_id=s.id LIMIT 1) AS "firstOfficial",
         s.statistics_revision::text AS rev,
         (SELECT count(*)::int FROM season_result_freeze WHERE season_id=s.id) AS freezes,
         (SELECT count(*)::int FROM club_season_stats WHERE season_id=s.id) AS clubs,
         (SELECT count(*)::int FROM player_season_stats WHERE season_id=s.id) AS players,
         (SELECT count(*)::int FROM audit_record WHERE season_id=s.id AND action_code='OFFICIAL_RESULT_CONFIRMED') AS "confirmedAudits"
         FROM match m JOIN season s ON s.id=m.season_id WHERE m.id=$1`,
        [matchId],
      )
    ).rows[0];
    const clubStats = (
      await pool.query<{
        club: string;
        played: number;
        wins: number;
        draws: number;
        losses: number;
        goals_for: number;
        goals_against: number;
        goal_difference: number;
        points: string;
        source_revision: string;
      }>(
        `SELECT club_id::text AS club, played, wins, draws, losses, goals_for, goals_against, goal_difference, points::text, source_revision::text
         FROM club_season_stats WHERE season_id=$1`,
        [seasonId],
      )
    ).rows;
    const playerStats = (
      await pool.query<{
        player: string;
        goals: number;
        clean_sheets: number;
        source_revision: string;
      }>(
        `SELECT player_id::text AS player, goals, clean_sheets, source_revision::text
         FROM player_season_stats WHERE season_id=$1`,
        [seasonId],
      )
    ).rows;
    return { summary, clubStats, playerStats };
  } finally {
    await pool.end();
  }
}

/** Independent PostgreSQL reader for verifying browser-committed US5 reversal & return linkage. */
export async function readPhase5BrowserProgressionState(
  url: string,
  seasonId: string,
  matchId: string,
) {
  const target = assertIsolatedTarget(url);
  const pool = new Pool({ connectionString: target });
  try {
    const match = (
      await pool.query<{
        state: string;
        actual_kickoff: Date | null;
        actual_end: Date | null;
        official_report_version_id: string | null;
      }>(
        'SELECT state, actual_kickoff, actual_end, official_report_version_id::text FROM match WHERE id=$1',
        [matchId],
      )
    ).rows[0];
    const corrections = (
      await pool.query<{
        id: string;
        version_number: number;
        state: string;
        before_state: string;
        proposed_state: string;
      }>(
        `SELECT v.id::text, v.version_number, v.state, v.before_state, v.proposed_state
         FROM match_progression_correction_version v
         JOIN match_progression_correction_case c ON c.id=v.case_id
         WHERE c.match_id=$1 ORDER BY v.version_number ASC`,
        [matchId],
      )
    ).rows;
    const returns = (
      await pool.query<{
        correction_version_id: string;
        report_version_id: string;
        report_state: string;
        report_version_number: number;
      }>(
        `SELECT r.correction_version_id::text, r.report_version_id::text,
                rv.state AS report_state, rv.version_number AS report_version_number
         FROM match_report_progression_return r
         JOIN match_report_version rv ON rv.id=r.report_version_id
         JOIN match_report_case rc ON rc.id=rv.case_id
         WHERE rc.match_id=$1`,
        [matchId],
      )
    ).rows;
    const audits = (
      await pool.query<{ action_code: string }>(
        `SELECT action_code FROM audit_record
         WHERE season_id=$1
         ORDER BY occurred_at ASC`,
        [seasonId],
      )
    ).rows.map((r) => r.action_code);
    return { match, corrections, returns, audits };
  } finally {
    await pool.end();
  }
}

/** Enables real UC14 role assignment & currentApprovedVersionId pointer for US6 browser E2E. */
export async function enablePhase5BrowserScheduling(
  url: string,
  seasonId: string,
  scheduleId: string,
  officerId: string,
  managerBId: string,
  adminId: string,
) {
  const target = assertIsolatedTarget(url);
  if (!new URL(target).pathname.startsWith('/whistle_test_browser_'))
    throw new Error('Dedicated browser fixture target required.');
  const db = new DatabaseService(target);
  try {
    const now = await db.now();
    const initial = await db.client.scheduleVersion.findUniqueOrThrow({
      where: { id: scheduleId },
    });
    await db.client.scheduleCase.update({
      where: { id: initial.caseId },
      data: { currentApprovedVersionId: initial.id },
    });
    await db.client.seasonRoleAssignment.createMany({
      data: [
        {
          accountId: officerId,
          seasonId,
          roleCode: 'SCHEDULING_OFFICER',
          grantedBy: adminId,
          grantedAt: now,
        },
        {
          accountId: managerBId,
          seasonId,
          roleCode: 'SEASON_MANAGER',
          grantedBy: adminId,
          grantedAt: now,
        },
      ],
    });
    const revision = await db.client.matchScheduleRevision.findFirstOrThrow({
      where: { initialVersionId: scheduleId },
      select: { stadiumId: true },
    });
    if (!revision.stadiumId) throw new Error('Expected initial schedule stadium.');
    return { stadiumId: revision.stadiumId };
  } finally {
    await db.close();
  }
}

/** Independent PostgreSQL reader for verifying US6 reconciliation lineage and freed occupancy. */
export async function readPhase5BrowserReconciliationState(
  url: string,
  seasonId: string,
  matchId: string,
) {
  const target = assertIsolatedTarget(url);
  const pool = new Pool({ connectionString: target });
  try {
    const match = (
      await pool.query<{
        state: string;
        official_report_version_id: string | null;
        current_schedule_revision_id: string | null;
      }>(
        'SELECT state, official_report_version_id::text, current_schedule_revision_id::text FROM match WHERE id=$1',
        [matchId],
      )
    ).rows[0];
    const revisions = (
      await pool.query<{
        id: string;
        number: number;
        allocation_state: string;
        initial_version_id: string | null;
        change_version_id: string | null;
        reconciliation_id: string | null;
      }>(
        `SELECT id::text, number, allocation_state, initial_version_id::text, change_version_id::text, reconciliation_id::text
         FROM match_schedule_revision WHERE match_id=$1 ORDER BY number ASC`,
        [matchId],
      )
    ).rows;
    const reconciliations = (
      await pool.query<{
        id: string;
        historical_schedule_revision_id: string;
        erroneous_schedule_revision_id: string;
        authorizing_report_version_id: string;
      }>(
        `SELECT id::text, historical_schedule_revision_id::text, erroneous_schedule_revision_id::text, authorizing_report_version_id::text
         FROM match_schedule_reconciliation WHERE match_id=$1`,
        [matchId],
      )
    ).rows;
    const clubStats = (
      await pool.query<{ played: number; wins: number; draws: number; points: string }>(
        'SELECT played, wins, draws, points::text FROM club_season_stats WHERE season_id=$1 ORDER BY club_id',
        [seasonId],
      )
    ).rows;
    const audits = (
      await pool.query<{ action_code: string }>(
        'SELECT action_code FROM audit_record WHERE season_id=$1 ORDER BY occurred_at ASC',
        [seasonId],
      )
    ).rows.map((row) => row.action_code);
    return { match, revisions, reconciliations, clubStats, audits };
  } finally {
    await pool.end();
  }
}

/** Explicit isolated upstream basis; Results commands remain real HTTP/browser operations. */
export async function preparePhase5Workflow(
  sql: PoolClient,
  db: DatabaseService,
  actors: { officer: string; manager: string; admin: string },
  label: string,
  publicLookup = false,
) {
  const season = await createPhase5SchemaSeason(sql, actors.officer, actors.manager, label, {
    includeOwnGoal: true,
  });
  await db.client.season.update({
    where: { id: season.seasonId },
    data: { currentRegulationVersionId: season.regulationId },
  });
  for (const club of season.clubs) {
    // Public projections require frozen descriptions at approval time.
    const versionId = randomUUID();
    const code = 'P5_' + label + season.clubs.indexOf(club);
    const descriptor = { id: club.clubId, name: club.name, abbreviation: club.abbreviation, code };
    const ground = publicLookup
      ? (
          await db.client.clubApplicationVersion.findUniqueOrThrow({
            where: { id: club.applicationVersionId },
            select: { homeStadium: { select: { id: true, name: true, code: true } } },
          })
        ).homeStadium
      : null;
    const application = await db.client.clubApplicationVersion.create({
      data: {
        seasonId: season.seasonId,
        caseId: club.applicationId,
        versionNumber: 2,
        preparedBy: actors.officer,
        state: 'APPROVED',
        ...(ground && {
          homeStadiumId: ground.id,
          coachName: 'Coach',
          officialSnapshot: { club: descriptor, coachName: 'Coach', homeStadium: ground },
        }),
      },
    });
    await db.client.clubApplication.update({
      where: { id: club.applicationId },
      data: { currentAcceptedVersionId: application.id },
    });
    const registration = await db.client.registrationVersion.create({
      data: {
        seasonId: season.seasonId,
        caseId: club.registrationId,
        versionNumber: 2,
        preparedBy: actors.officer,
        state: 'VALID',
        shirtNumber: 1,
        playingStart: new Date('2026-08-01T00:00:00Z'),
        playingEnd: new Date('2027-06-01T00:00:00Z'),
        receivedAt: new Date('2026-07-25T00:00:00Z'),
        receiptTimingStatus: 'ON_TIME',
        receiptRegulationVersionId: season.regulationId,
        decisionRegulationVersionId: season.regulationId,
        u21Finding: false,
        homegrownFinding: true,
        evidenceBranch: 'SEASONS',
        qualifyingValue: 3,
        evidenceSummary: 'Verified three eligible training seasons',
        evidenceReference: 'Synthetic registry training evidence',
        affiliatedAssociationBasis: true,
        verifiedBy: actors.officer,
        verifiedAt: new Date('2026-07-26T00:00:00Z'),
        id: versionId,
        officialSnapshot: {
          basis: { verifiedRegulationVersionId: season.regulationId },
          ...(publicLookup && {
            season: { id: season.seasonId, code: 'P5_' + label, name: 'P5_' + label },
            club: descriptor,
            player: {
              id: club.playerId,
              code,
              fullName: code,
              birthDate: '2000-01-01',
              nationalityCode: 'ENG',
              positionCode: 'GK',
            },
            registration: {
              caseId: club.registrationId,
              versionId,
              shirtNumber: 1,
              playingStart: '2026-08-01T00:00:00.000Z',
              playingEnd: '2027-06-01T00:00:00.000Z',
              u21Finding: false,
              homegrownFinding: true,
            },
          }),
        },
      },
    });
    await db.client.playerRegistration.update({
      where: { id: club.registrationId },
      data: { currentValidatedVersionId: registration.id },
    });
    club.registrationVersionId = registration.id;
  }
  await db.client.seasonRoleAssignment.createMany({
    data: [
      {
        accountId: actors.officer,
        seasonId: season.seasonId,
        roleCode: 'RESULTS_OFFICER',
        grantedBy: actors.admin,
        grantedAt: await db.now(),
      },
      {
        accountId: actors.manager,
        seasonId: season.seasonId,
        roleCode: 'SEASON_MANAGER',
        grantedBy: actors.admin,
        grantedAt: await db.now(),
      },
    ],
  });
  if (publicLookup)
    await db.client.scheduleCase.update({
      where: { seasonId: season.seasonId },
      data: { currentApprovedVersionId: season.scheduleId },
    });
  return season;
}
