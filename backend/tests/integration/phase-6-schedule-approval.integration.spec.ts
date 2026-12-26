import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import request from 'supertest';
import { setupPhase3HttpFixture } from './phase-3-fixtures';
import { preparePhase5Workflow } from '../fixtures/phase-5-workflow';
import { lookupSuite } from './phase-6-integration-fixture';

// Hold only Match. The actual approval must own Season before it waits on Match.
// A public detail reader must then wait on that writer's Season lock.
async function waitForLock(pool: Pool, blocker: number, table: 'match' | 'season') {
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    const { rows } = await pool.query<{ pid: number }>(
      `SELECT pid FROM pg_stat_activity
 WHERE datname=current_database() AND $1=ANY(pg_blocking_pids(pid)) AND query LIKE $2`,
      [blocker, '%FROM "' + table + '"%FOR ' + (table === 'match' ? 'UPDATE' : 'SHARE') + '%'],
    );
    if (rows.length === 1) return rows[0].pid;
    await new Promise((resolve) => setTimeout(resolve, 15));
  }
  throw new Error('Missing PostgreSQL lock wait on ' + table);
}
lookupSuite('US2 public detail during UC14 approval', () => {
  const f = setupPhase3HttpFixture('2026-08-19T12:00:00.000Z');
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  afterAll(async () => {
    await pool.end();
  });
  it('waits for real adjustment, postponement and return decisions under the Season lock', async () => {
    const sql = await pool.connect();
    const season = await preparePhase5Workflow(
      sql,
      f.database,
      {
        officer: f.staff.registrationOfficerA,
        manager: f.staff.seasonManagerA,
        admin: f.staff.admin,
      },
      randomUUID().slice(0, 7).toUpperCase(),
    ).finally(() => sql.release());
    const db = f.database.client;
    const { seasonId } = season;
    const { matchId } = season.matches[1];
    await db.seasonRoleAssignment.create({
      data: {
        accountId: f.staff.registrationOfficerA,
        seasonId,
        roleCode: 'SCHEDULING_OFFICER',
        grantedBy: f.staff.admin,
        grantedAt: await f.database.now(),
      },
    });
    await db.scheduleCase.update({
      where: { seasonId },
      data: { currentApprovedVersionId: season.scheduleId },
    });
    const officer = await f.authenticate(f.staff.registrationOfficerA);
    const manager = await f.authenticate(f.staff.seasonManagerA);
    const read = () =>
      request(f.app.getHttpServer()).get(
        '/api/v1/public/matches/' + matchId + '?seasonId=' + seasonId,
      );
    const original = (await read().expect(200)).body.data;
    let previous = original;
    for (const proposedAt of ['2026-09-22T11:00:00.000Z', null, '2026-09-23T11:00:00.000Z']) {
      const current = await db.match.findUniqueOrThrow({ where: { id: matchId } });
      const created = (
        await f
          .apiRequest(
            officer,
            'post',
            '/seasons/' + seasonId + '/schedule-adjustment-requests',
            {
              action: proposedAt ? 'ALLOCATE' : 'POSTPONE',
              reason: 'Thay đổi lịch thi đấu',
              items: [
                {
                  matchId,
                  expectedMatchRevision: String(current.revision),
                  expectedScheduleRevisionId: current.currentScheduleRevisionId,
                  ...(proposedAt ? { proposedAt, proposedStadiumId: original.stadium.id } : {}),
                },
              ],
            },
            randomUUID(),
          )
          .expect(201)
      ).body.data;
      const path = '/schedule-adjustment-requests/' + created.id;
      await f
        .apiRequest(officer, 'post', path + '/submit', {
          versionId: created.relatedId,
          expectedRevision: created.revision,
        })
        .expect(200);
      const { version } = (await f.apiRequest(manager, 'get', path).expect(200)).body.data;
      expect((await read().expect(200)).body.data).toEqual(previous);
      const blocker = await pool.connect();
      let writer: Promise<request.Response> | undefined;
      let reader: Promise<request.Response> | undefined;
      try {
        await blocker.query('BEGIN');
        const pid = (await blocker.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
        await blocker.query('SELECT id FROM match WHERE id=$1 FOR SHARE', [matchId]);
        writer = f
          .apiRequest(
            manager,
            'post',
            path + '/approve',
            {
              submittedVersionId: version.id,
              expectedRevision: version.revision,
              reviewedContentDigest: version.reviewedContentDigest,
              reviewedBasisDigest: version.currentBasisDigest,
              acknowledgedOutsideSeasonItemIds: [],
              noPlayEvidence: [],
            },
            randomUUID(),
          )
          .then((r) => r);
        const writerPid = await waitForLock(pool, pid, 'match');
        reader = read().then((r) => r);
        await waitForLock(pool, writerPid, 'season');
      } finally {
        await blocker.query('ROLLBACK');
        blocker.release();
        await Promise.allSettled([writer, reader]);
      }
      const approval = await writer;
      expect(approval.status).toBe(200);
      const response = await reader;
      expect(response.status).toBe(200);
      const history = previous.scheduledAt
        ? { scheduledAt: previous.scheduledAt, stadium: previous.stadium }
        : previous.previousSchedule;
      previous = {
        ...original,
        state: proposedAt ? 'NOT_STARTED' : 'POSTPONED',
        scheduledAt: proposedAt,
        stadium: proposedAt ? original.stadium : null,
        previousSchedule: history,
      };
      expect(response.body.data).toEqual(previous);
      expect((await read().expect(200)).body.data).toEqual(previous);
    }
  }, 90000);
});
