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
