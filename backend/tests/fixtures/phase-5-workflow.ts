import { Pool, type PoolClient } from 'pg';
import { DatabaseService } from '../../src/platform/database.service';
import { createPhase5SchemaSeason } from './phase-5-schema';
import { assertIsolatedTarget } from './isolated-target.guard';

export async function preparePhase5BrowserWorkflow(
  url: string,
  actors: { officer: string; manager: string; admin: string },
  label: string,
) {
  const target = assertIsolatedTarget(url);
  if (!new URL(target).pathname.startsWith('/whistle_test_browser_'))
    throw new Error('Dedicated browser fixture target required.');
  const db = new DatabaseService(target),
    pool = new Pool({ connectionString: target });
  const sql = await pool.connect();
  try {
    return await preparePhase5Workflow(sql, db, actors, label);
  } finally {
    sql.release();
    await pool.end();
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

/** Explicit isolated upstream basis; Results commands remain real HTTP/browser operations. */
export async function preparePhase5Workflow(
  sql: PoolClient,
  db: DatabaseService,
  actors: { officer: string; manager: string; admin: string },
  label: string,
) {
  const season = await createPhase5SchemaSeason(sql, actors.officer, actors.manager, label, {
    includeOwnGoal: true,
  });
  await db.client.season.update({
    where: { id: season.seasonId },
    data: { currentRegulationVersionId: season.regulationId },
  });
  for (const club of season.clubs) {
    const application = await db.client.clubApplicationVersion.create({
      data: {
        seasonId: season.seasonId,
        caseId: club.applicationId,
        versionNumber: 2,
        preparedBy: actors.officer,
        state: 'APPROVED',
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
        officialSnapshot: { basis: { verifiedRegulationVersionId: season.regulationId } },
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
  return season;
}
