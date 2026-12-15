import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { setupPhase3HttpFixture } from './phase-3-fixtures';
import {
  createPhase5SchemaSeason,
  phase5ReportFixtures,
  confirmPhase5Report,
} from '../fixtures/phase-5-schema';
import { SeasonStatistics } from '../../src/statistics-reporting/season-statistics.service';

describe('Registry participation and current Results projection atomicity', () => {
  const fixture = setupPhase3HttpFixture('2026-08-10T00:00:00Z');
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  const clearAuditFault = () =>
    pool.query(
      'DROP TRIGGER IF EXISTS test_p5_participation_audit ON audit_record; DROP FUNCTION IF EXISTS test_p5_participation_audit(); DROP TRIGGER IF EXISTS test_participation_audit ON audit_record; DROP FUNCTION IF EXISTS test_participation_audit()',
    );
  beforeEach(async () => {
    await clearAuditFault();
  });
  afterAll(async () => {
    await pool.end();
  });
  it.each(['projection', 'audit'] as const)(
    'adopts a timely pending participant after an official result and rolls back %s failure',
    async (boundary) => {
      const client = await pool.connect();
      let season: Awaited<ReturnType<typeof createPhase5SchemaSeason>>;
      try {
        season = await createPhase5SchemaSeason(
          client,
          fixture.staff.registrationOfficerA,
          fixture.staff.seasonManagerA,
          randomUUID().slice(0, 8).toUpperCase(),
          { clubWindow: { opensAt: '2026-08-01T00:00:00Z', closesAt: '2026-08-20T00:00:00Z' } },
        );
        await fixture.database.client.season.update({
          where: { id: season.seasonId },
          data: { currentRegulationVersionId: season.regulationId },
        });
        await fixture.database.client.seasonRoleAssignment.createMany({
          data: [
            {
              accountId: fixture.staff.registrationOfficerA,
              seasonId: season.seasonId,
              roleCode: 'REGISTRATION_OFFICER',
              grantedBy: fixture.staff.admin,
              grantedAt: await fixture.database.now(),
            },
            {
              accountId: fixture.staff.seasonManagerA,
              seasonId: season.seasonId,
              roleCode: 'SEASON_MANAGER',
              grantedBy: fixture.staff.admin,
              grantedAt: await fixture.database.now(),
            },
          ],
        });
        // Controlled retained participation/schedule inputs; the late approval below uses real HTTP.
        for (const club of season.clubs) {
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
      } finally {
        client.release();
      }
      const { club, stadium } = await fixture.seedClubAndStadium(
        `P5_${randomUUID().slice(0, 8).toUpperCase()}`,
      );
      const player = await fixture.seedPlayer(
        `P_${randomUUID().slice(0, 8).toUpperCase()}`,
        'Late participant player',
        '2000-01-01',
      );
      const officer = await fixture.authenticate(fixture.staff.registrationOfficerA);
      const draft = (
        await fixture
          .apiRequest(officer, 'post', `/seasons/${season.seasonId}/club-applications`, {
            clubId: club.id,
            homeStadiumId: stadium.id,
            coachName: 'Qualified coach',
            representativeName: 'Club representative',
            representativePhone: '0901234567',
            contactAddress: '10 London Road',
            proposedPlayers: [{ playerId: player.id, shirtNumber: 9 }],
          })
          .expect(201)
      ).body.data;
      const path = `/club-applications/${draft.caseId}`;
      const received = (
        await fixture
          .apiRequest(officer, 'post', `${path}/receive`, {
            versionId: draft.versionId,
            expectedRevision: draft.revision,
          })
          .expect(200)
      ).body.data;
      expect(received.receiptTimingStatus).toBe('ON_TIME');
      const pending = (
        await fixture
          .apiRequest(officer, 'post', `${path}/submit`, {
            versionId: draft.versionId,
            expectedRevision: received.revision,
          })
          .expect(200)
      ).body.data;
      fixture.clock.set(new Date('2026-08-25T12:00:00Z'));
      const sql = await pool.connect();
      let report: Awaited<ReturnType<ReturnType<typeof phase5ReportFixtures>['pending']>>;
      try {
        report = await phase5ReportFixtures(
          sql,
          fixture.staff.registrationOfficerA,
          season,
        ).pending();
        await confirmPhase5Report(sql, report.versionId, fixture.staff.seasonManagerA);
        await sql.query('UPDATE match SET official_report_version_id=$1 WHERE id=$2', [
          report.versionId,
          report.matchId,
        ]);
        await sql.query(
          'INSERT INTO season_result_freeze(season_id,first_official_report_version_id,first_confirmed_at,ranking_regulation_version_id) SELECT season_id,id,decided_at,$2 FROM match_report_version WHERE id=$1',
          [report.versionId, season.regulationId],
        );
      } finally {
        sql.release();
      }
      const statistics = fixture.app.get(SeasonStatistics);
      const inspect = () =>
        fixture.database.write(
          [{ kind: 'season', key: season.seasonId, mode: 'shared' }],
          async () => {},
          (context) => statistics.inspect(context, season.seasonId),
        );
      await fixture.database.write(
        [{ kind: 'season', key: season.seasonId, mode: 'exclusive' }],
        async () => {},
        (context) => statistics.rebuildSeason(context, season.seasonId, 1n),
      );
      const before = await inspect();
      expect(before.complete).toBe(true);
      const manager = await fixture.authenticate(fixture.staff.seasonManagerA);
      const key = randomUUID();
      const input = {
        versionId: draft.versionId,
        expectedRevision: pending.revision,
        reason: 'Approve timely received participation after Results initialization',
      };
      const failure =
        boundary === 'projection'
          ? jest
              .spyOn(SeasonStatistics.prototype, 'rebuildSeason')
              .mockRejectedValueOnce(new Error('Injected projection failure'))
          : null;
      try {
        if (boundary === 'audit')
          await pool.query(
            `CREATE FUNCTION test_p5_participation_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action_code='CLUB_APPLICATION_APPROVED' AND NEW.object_id='${draft.caseId}'::uuid THEN RAISE EXCEPTION 'Injected participation audit failure'; END IF; RETURN NEW; END; $$; CREATE TRIGGER test_p5_participation_audit BEFORE INSERT ON audit_record FOR EACH ROW EXECUTE FUNCTION test_p5_participation_audit()`,
          );
        await fixture.apiRequest(manager, 'post', `${path}/approve`, input, key).expect(500);
        expect(
          await fixture.database.client.clubApplication.findUnique({ where: { id: draft.caseId } }),
        ).toMatchObject({ currentAcceptedVersionId: null });
        expect(
          await fixture.database.client.clubApplicationVersion.findUnique({
            where: { id: draft.versionId },
          }),
        ).toMatchObject({ state: 'PENDING_APPROVAL' });
        expect(
          await fixture.database.client.commandReceipt.count({ where: { requestKey: key } }),
        ).toBe(0);
        expect(await inspect()).toEqual(before);
      } finally {
        failure?.mockRestore();
        if (boundary === 'audit') await clearAuditFault();
      }
      const approved = await fixture
        .apiRequest(manager, 'post', `${path}/approve`, input, key)
        .expect(200);
      const after = await inspect();
      expect(after.complete).toBe(true);
      expect(after.statisticsRevision).toBe('2');
      expect(after.reportVersionIds).toEqual(before.reportVersionIds);
      expect(after.clubs).toContainEqual({
        clubId: club.id,
        played: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        goalsFor: 0,
        goalsAgainst: 0,
        goalDifference: 0,
        points: '0',
      });
      expect(
        (await fixture.apiRequest(manager, 'post', `${path}/approve`, input, key).expect(200)).body
          .data,
      ).toEqual(approved.body.data);
      expect(await inspect()).toEqual(after);
    },
    90000,
  );
});
