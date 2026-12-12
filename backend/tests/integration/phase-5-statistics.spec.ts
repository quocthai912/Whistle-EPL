import { randomUUID } from 'node:crypto';
import { DatabaseService } from '../../src/platform/database.service';
import { SeasonStatistics } from '../../src/statistics-reporting/season-statistics.service';
import { assertIsolatedTarget } from '../fixtures/isolated-target.guard';
import { createPhase1Fixtures, resetPhase1Fixtures } from '../fixtures/phase-1-fixtures';
import { Pool } from 'pg';
import {
  createPhase5SchemaSeason,
  phase5ReportFixtures,
  confirmPhase5Report,
} from '../fixtures/phase-5-schema';
import { officialResultFreezeProvider } from '../../src/match-results/results-dependency-facts';

describe('Transactional full-season projection rebuild', () => {
  const database = new DatabaseService(assertIsolatedTarget(process.env.TEST_DATABASE_URL ?? ''));
  const statistics = new SeasonStatistics();
  let base: Awaited<ReturnType<typeof createPhase1Fixtures>>;
  beforeAll(async () => {
    await resetPhase1Fixtures(process.env.TEST_DATABASE_URL!, 'RESET_ISOLATED_TEST_DATABASE');
    base = await createPhase1Fixtures(process.env.TEST_DATABASE_URL!);
  });
  afterAll(async () => {
    await database.close();
  });
  it('keeps an initialized empty projection current when its first participant is approved', async () => {
    const seasonId = base.seasons[1].id;
    const locks = [{ kind: 'season' as const, key: seasonId, mode: 'exclusive' as const }];
    await database.write(
      locks,
      async () => {},
      (context) => statistics.rebuildSeason(context, seasonId, 0n),
    );
    const club = await database.client.club.create({
      data: {
        id: randomUUID(),
        code: 'FIRST_STATS',
        name: 'First statistics club',
        abbreviation: 'FS',
      },
    });
    const application = await database.client.clubApplication.create({
      data: { seasonId, clubId: club.id },
    });
    const version = await database.client.clubApplicationVersion.create({
      data: {
        seasonId,
        caseId: application.id,
        versionNumber: 1,
        preparedBy: base.accounts[0].id,
        state: 'APPROVED',
      },
    });
    const view = await database.write(
      locks,
      async () => {},
      async (context) => {
        await context.db.clubApplication.update({
          where: { id: application.id },
          data: { currentAcceptedVersionId: version.id },
        });
        await statistics.participationChanged(context, seasonId);
        return statistics.inspect(context, seasonId);
      },
    );
    expect(view).toMatchObject({ complete: true, statisticsRevision: '0', clubIds: [club.id] });
    expect(await database.client.clubSeasonStats.findMany({ where: { seasonId } })).toMatchObject([
      { clubId: club.id, sourceRevision: 0n },
    ]);
    await database.client.clubSeasonStats.deleteMany({ where: { seasonId } });
    const missingProjection = await database.write(
      locks,
      async () => {},
      (context) => statistics.inspect(context, seasonId),
    );
    expect(missingProjection.complete).toBe(false);
  });
  it('rebuilds every approved club including zero contributors and rolls back with its caller', async () => {
    const seasonId = base.seasons[0].id;
    const actor = base.accounts[0].id;
    const stadium = await database.client.stadium.create({
      data: { code: 'STATS_GROUND', name: 'Statistics fixture' },
    });
    const club = await database.client.club.create({
      data: { id: randomUUID(), code: 'STATS_CLUB', name: 'Statistics club', abbreviation: 'SC' },
    });
    const application = await database.client.clubApplication.create({
      data: { seasonId, clubId: club.id },
    });
    const version = await database.client.clubApplicationVersion.create({
      data: {
        seasonId,
        caseId: application.id,
        versionNumber: 1,
        preparedBy: actor,
        state: 'APPROVED',
        receivedAt: new Date(),
        coachName: 'Fixture coach',
        homeStadiumId: stadium.id,
      },
    });
    await database.client.clubApplication.update({
      where: { id: application.id },
      data: { currentAcceptedVersionId: version.id },
    });
    const locks = [{ kind: 'season' as const, key: seasonId, mode: 'exclusive' as const }];
    await expect(
      database.write(
        locks,
        async () => {},
        async (context) => {
          await statistics.rebuildSeason(context, seasonId, 0n);
          expect(
            await context.db.clubSeasonStats.findUnique({
              where: { seasonId_clubId: { seasonId, clubId: club.id } },
            }),
          ).toMatchObject({ clubId: club.id, played: 0, sourceRevision: 0n });
          throw new Error('Injected caller rollback');
        },
      ),
    ).rejects.toThrow('Injected caller rollback');
    expect(
      (await database.client.season.findUniqueOrThrow({ where: { id: seasonId } }))
        .statisticsBasisDigest,
    ).toBeNull();
    // Independent SQL observer is the separately agreed rollback seam (verification.md).
    expect(await database.client.clubSeasonStats.findMany({ where: { seasonId } })).toEqual([]);
    expect(
      (await database.client.season.findUniqueOrThrow({ where: { id: seasonId } }))
        .statisticsRevision,
    ).toBe(0n);
    await database.write(
      locks,
      async () => {},
      (context) => statistics.rebuildSeason(context, seasonId, 0n),
    );
    const view = await database.write(
      [{ kind: 'season', key: seasonId, mode: 'shared' }],
      async () => {},
      (context) => statistics.inspect(context, seasonId),
    );
    expect(
      await database.client.clubSeasonStats.findUnique({
        where: { seasonId_clubId: { seasonId, clubId: club.id } },
      }),
    ).toMatchObject({ clubId: club.id, played: 0, sourceRevision: 0n });
    expect(view).toMatchObject({
      statisticsRevision: '0',
      complete: true,
      reportVersionIds: [],
      clubIds: [club.id],
      playerIds: [],
      clubs: [
        {
          clubId: club.id,
          played: 0,
          wins: 0,
          draws: 0,
          losses: 0,
          goalsFor: 0,
          goalsAgainst: 0,
          goalDifference: 0,
          points: '0',
        },
      ],
      players: [],
    });
  });
  it('commits the second official projection beyond signed 32-bit points and serializes it exactly', async () => {
    const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
    const client = await pool.connect();
    try {
      const season = await createPhase5SchemaSeason(
        client,
        base.accounts[0].id,
        base.accounts[1].id,
        randomUUID().slice(0, 8).toUpperCase(),
        { winPoints: 1073741824, lossPoints: -1073741825 },
      );
      for (const club of season.clubs) {
        await client.query(
          "UPDATE club_application_version SET state='APPROVED',received_at=now(),coach_name='Fixture coach' WHERE id=$1",
          [club.applicationVersionId],
        );
        await client.query(
          'UPDATE club_application SET current_accepted_version_id=$1 WHERE id=$2',
          [club.applicationVersionId, club.applicationId],
        );
      }
      for (const [index, match] of season.matches.slice(0, 2).entries()) {
        const report = await phase5ReportFixtures(client, base.accounts[0].id, {
          ...season,
          matches: [match],
        }).pending();
        await confirmPhase5Report(client, report.versionId, base.accounts[1].id);
        await database.write(
          [{ kind: 'season', key: season.seasonId, mode: 'exclusive' }],
          async () => {},
          async (context) => {
            await context.db.match.update({
              where: { id: report.matchId },
              data: { officialReportVersionId: report.versionId },
            });
            if (index === 0) {
              await context.db
                .$executeRaw`INSERT INTO season_result_freeze(season_id,first_official_report_version_id,first_confirmed_at,ranking_regulation_version_id) SELECT season_id,id,decided_at,${season.regulationId}::uuid FROM match_report_version WHERE id=${report.versionId}::uuid`;
            }
            await statistics.rebuildSeason(context, season.seasonId, BigInt(index + 1));
          },
        );
      }
      expect(
        await database.client.clubSeasonStats.findUniqueOrThrow({
          where: { seasonId_clubId: { seasonId: season.seasonId, clubId: season.clubs[0].clubId } },
        }),
      ).toMatchObject({ wins: 2, points: 2147483648n, sourceRevision: 2n });
      const view = await database.write(
        [{ kind: 'season', key: season.seasonId, mode: 'shared' }],
        async () => {},
        (context) => statistics.inspect(context, season.seasonId),
      );
      expect(view).toMatchObject({
        complete: true,
        statisticsRevision: '2',
        clubs: expect.arrayContaining([
          expect.objectContaining({ clubId: season.clubs[0].clubId, points: '2147483648' }),
          expect.objectContaining({ clubId: season.clubs[1].clubId, points: '-2147483650' }),
        ]),
      });
      expect(() => JSON.stringify(view)).not.toThrow();
    } finally {
      client.release();
      await pool.end();
    }
  });

  it('never labels retained official history without a current pointer as an unplayed season', async () => {
    const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
    const db = await pool.connect();
    try {
      const season = await createPhase5SchemaSeason(
        db,
        base.accounts[0].id,
        base.accounts[1].id,
        randomUUID().slice(0, 8).toUpperCase(),
      );
      const report = await phase5ReportFixtures(db, base.accounts[0].id, season).pending();
      await confirmPhase5Report(db, report.versionId, base.accounts[1].id);
      await db.query(
        'INSERT INTO season_result_freeze(season_id,first_official_report_version_id,first_confirmed_at,ranking_regulation_version_id) SELECT season_id,id,decided_at,$2 FROM match_report_version WHERE id=$1',
        [report.versionId, season.regulationId],
      );
      const locks = [{ kind: 'season' as const, key: season.seasonId, mode: 'exclusive' as const }];
      const inspect = () =>
        database.write(
          locks,
          async () => {},
          (context) => statistics.inspect(context, season.seasonId),
        );
      expect(await inspect()).toMatchObject({
        complete: false,
        statisticsRevision: '0',
        reportVersionIds: [],
      });
      await expect(
        database.write(
          locks,
          async () => {},
          (context) => statistics.rebuildSeason(context, season.seasonId, 0n),
        ),
      ).rejects.toThrow('Official history has no current source');
      expect(await inspect()).toMatchObject({ complete: false, statisticsRevision: '0' });
    } finally {
      db.release();
      await pool.end();
    }
  });
  it('rejects equal totals produced from a superseded report until its successor is rebuilt', async () => {
    const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
    const db = await pool.connect();
    try {
      const actor = base.accounts[0].id,
        decider = base.accounts[1].id;
      const season = await createPhase5SchemaSeason(
        db,
        actor,
        decider,
        randomUUID().slice(0, 8).toUpperCase(),
      );
      await db.query(
        "UPDATE club_application_version SET state='APPROVED',received_at=now(),coach_name='Fixture coach' WHERE season_id=$1",
        [season.seasonId],
      );
      for (const club of season.clubs)
        await db.query('UPDATE club_application SET current_accepted_version_id=$1 WHERE id=$2', [
          club.applicationVersionId,
          club.applicationId,
        ]);
      const first = await phase5ReportFixtures(db, actor, season).pending();
      await confirmPhase5Report(db, first.versionId, decider);
      await db.query('UPDATE match SET official_report_version_id=$1 WHERE id=$2', [
        first.versionId,
        first.matchId,
      ]);
      await db.query(
        'INSERT INTO season_result_freeze(season_id,first_official_report_version_id,first_confirmed_at,ranking_regulation_version_id) SELECT season_id,id,decided_at,$2 FROM match_report_version WHERE id=$1',
        [first.versionId, season.regulationId],
      );
      const locks = [{ kind: 'season' as const, key: season.seasonId, mode: 'exclusive' as const }];
      const inspect = () =>
        database.write(
          locks,
          async () => {},
          (context) => statistics.inspect(context, season.seasonId),
        );
      const rebuild = (revision: bigint) =>
        database.write(
          locks,
          async () => {},
          (context) => statistics.rebuildSeason(context, season.seasonId, revision),
        );
      await rebuild(1n);
      const before = await inspect();
      expect(before.complete).toBe(true);
      const second = randomUUID();
      await db.query(
        `INSERT INTO match_report_version(id,season_id,case_id,match_id,version_number,prepared_by,predecessor_version_id,base_official_report_version_id,correction_reason,actual_kickoff,actual_end,regulation_version_id,entered_home_score,entered_away_score,referee_name,original_report_reference,signature_checked_by,signature_checked_at)
        SELECT $1,season_id,case_id,match_id,2,prepared_by,id,id,'Correct referee reference without sporting changes',actual_kickoff,actual_end,regulation_version_id,entered_home_score,entered_away_score,referee_name,'Updated signed reference',signature_checked_by,signature_checked_at FROM match_report_version WHERE id=$2`,
        [second, first.versionId],
      );
      await db.query(
        'INSERT INTO appearance(id,report_version_id,player_id,club_id,registration_case_id,registration_version_id,shirt_number,match_position_code) SELECT gen_random_uuid(),$1,player_id,club_id,registration_case_id,registration_version_id,shirt_number,match_position_code FROM appearance WHERE report_version_id=$2',
        [second, first.versionId],
      );
      await db.query(
        'INSERT INTO goal_event(id,report_version_id,appearance_id,goal_type_id,main_minute,added_minute) SELECT gen_random_uuid(),$1,n.id,e.goal_type_id,e.main_minute,e.added_minute FROM goal_event e JOIN appearance a ON a.id=e.appearance_id JOIN appearance n ON n.player_id=a.player_id AND n.report_version_id=$1 WHERE e.report_version_id=$2',
        [second, first.versionId],
      );
      await db.query(
        'INSERT INTO card_event(id,report_version_id,appearance_id,card_type_id,main_minute,added_minute) SELECT gen_random_uuid(),$1,n.id,e.card_type_id,e.main_minute,e.added_minute FROM card_event e JOIN appearance a ON a.id=e.appearance_id JOIN appearance n ON n.player_id=a.player_id AND n.report_version_id=$1 WHERE e.report_version_id=$2',
        [second, first.versionId],
      );
      await db.query(
        'INSERT INTO match_report_schedule_basis(report_version_id,match_id,reviewed_schedule_revision_id) SELECT $1,match_id,reviewed_schedule_revision_id FROM match_report_schedule_basis WHERE report_version_id=$2',
        [second, first.versionId],
      );
      await db.query(
        "UPDATE match_report_version SET state='PENDING',submitted_at=clock_timestamp() WHERE id=$1",
        [second],
      );
      await confirmPhase5Report(db, second, decider);
      await db.query('UPDATE match SET official_report_version_id=$1 WHERE id=$2', [
        second,
        first.matchId,
      ]);
      expect(await inspect()).toMatchObject({
        complete: false,
        statisticsRevision: '1',
        reportVersionIds: [second],
      });
      await rebuild(2n);
      const after = await inspect();
      expect(after).toMatchObject({
        complete: true,
        statisticsRevision: '2',
        reportVersionIds: [second],
      });
      expect(after.clubs).toEqual(before.clubs);
      expect(after.players).toEqual(before.players);
    } finally {
      db.release();
      await pool.end();
    }
  });
  it('uses only current official pointers, ignores pending corrections, detects stale values and repairs atomically', async () => {
    const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
    const db = await pool.connect();
    let verificationFailure: unknown;
    const cleanupFailures: unknown[] = [];
    try {
      const actor = base.accounts[0].id,
        decider = base.accounts[1].id;
      const f = await createPhase5SchemaSeason(db, actor, decider, 'C');
      await db.query(
        "UPDATE club_application_version SET state='APPROVED',received_at=now(),coach_name='Fixture coach' WHERE season_id=$1",
        [f.seasonId],
      );
      for (const club of f.clubs)
        await db.query('UPDATE club_application SET current_accepted_version_id=$1 WHERE id=$2', [
          club.applicationVersionId,
          club.applicationId,
        ]);
      const report = await phase5ReportFixtures(db, actor, f).pending();
      await confirmPhase5Report(db, report.versionId, decider);
      await db.query('BEGIN');
      await db.query('UPDATE match SET official_report_version_id=$1 WHERE id=$2', [
        report.versionId,
        report.matchId,
      ]);
      await db.query(
        'INSERT INTO season_result_freeze(season_id,first_official_report_version_id,first_confirmed_at,ranking_regulation_version_id) SELECT season_id,id,decided_at,$1 FROM match_report_version WHERE id=$2',
        [f.regulationId, report.versionId],
      );
      await db.query('COMMIT');
      const locks = [{ kind: 'season' as const, key: f.seasonId, mode: 'exclusive' as const }];
      const inspect = () =>
        database.write(
          locks,
          async () => {},
          (context) => statistics.inspect(context, f.seasonId),
        );
      await database.write(
        locks,
        async () => {},
        (context) => statistics.rebuildSeason(context, f.seasonId, 1n),
      );
      const before = await inspect();
      expect(before).toMatchObject({
        statisticsRevision: '1',
        complete: true,
        reportVersionIds: [report.versionId],
      });
      expect(before.clubs).toEqual(
        expect.arrayContaining([
          {
            clubId: f.clubs[0].clubId,
            played: 1,
            wins: 1,
            draws: 0,
            losses: 0,
            goalsFor: 1,
            goalsAgainst: 0,
            goalDifference: 1,
            points: '3',
          },
          {
            clubId: f.clubs[1].clubId,
            played: 1,
            wins: 0,
            draws: 0,
            losses: 1,
            goalsFor: 0,
            goalsAgainst: 1,
            goalDifference: -1,
            points: '0',
          },
        ]),
      );
      expect(before.players).toEqual(
        expect.arrayContaining([
          { playerId: f.clubs[0].playerId, goals: 1, cleanSheets: 1 },
          { playerId: f.clubs[1].playerId, goals: 0, cleanSheets: 0 },
        ]),
      );
      const correction = randomUUID();
      await db.query(
        `INSERT INTO match_report_version(id,season_id,case_id,match_id,version_number,prepared_by,predecessor_version_id,base_official_report_version_id,correction_reason,actual_kickoff,actual_end,regulation_version_id,entered_home_score,entered_away_score,referee_name,original_report_reference,signature_checked_by,signature_checked_at)
        SELECT $1,season_id,case_id,match_id,2,prepared_by,id,id,'Pending 0-0 correction',actual_kickoff,actual_end,regulation_version_id,0,0,referee_name,original_report_reference,signature_checked_by,signature_checked_at FROM match_report_version WHERE id=$2`,
        [correction, report.versionId],
      );
      await db.query(
        `INSERT INTO appearance(id,report_version_id,player_id,club_id,registration_case_id,registration_version_id,shirt_number,match_position_code)
        SELECT gen_random_uuid(),$1,player_id,club_id,registration_case_id,registration_version_id,shirt_number,match_position_code FROM appearance WHERE report_version_id=$2`,
        [correction, report.versionId],
      );
      await db.query(
        `INSERT INTO match_report_schedule_basis(report_version_id,match_id,reviewed_schedule_revision_id) SELECT $1,match_id,reviewed_schedule_revision_id FROM match_report_schedule_basis WHERE report_version_id=$2`,
        [correction, report.versionId],
      );
      await db.query(
        "UPDATE match_report_version SET state='PENDING',submitted_at=now() WHERE id=$1",
        [correction],
      );
      await database.write(
        locks,
        async () => {},
        (context) => statistics.rebuildSeason(context, f.seasonId, 1n),
      );
      expect(await inspect()).toEqual(before);
      await expect(
        database.write(
          locks,
          async () => {},
          async (context) => {
            await statistics.rebuildSeason(context, f.seasonId, 2n);
            throw new Error('Rollback official transaction');
          },
        ),
      ).rejects.toThrow('Rollback official transaction');
      expect(await inspect()).toEqual(before);
      await db.query('UPDATE club_season_stats SET points=6 WHERE season_id=$1 AND club_id=$2', [
        f.seasonId,
        f.clubs[0].clubId,
      ]);
      expect(await inspect()).toMatchObject({ statisticsRevision: '1', complete: false });
      await database.write(
        locks,
        async () => {},
        (context) => statistics.rebuildSeason(context, f.seasonId, 1n),
      );
      expect(await inspect()).toEqual(before);
      await confirmPhase5Report(db, correction, decider);
      await db.query('UPDATE match SET official_report_version_id=$1 WHERE id=$2', [
        correction,
        report.matchId,
      ]);
      await database.write(
        locks,
        async () => {},
        (context) => statistics.rebuildSeason(context, f.seasonId, 2n),
      );
      const corrected = await inspect();
      expect(corrected).toMatchObject({
        statisticsRevision: '2',
        complete: true,
        reportVersionIds: [correction],
      });
      expect(corrected.clubs).toEqual(
        expect.arrayContaining(
          f.clubs.map((club) => ({
            clubId: club.clubId,
            played: 1,
            wins: 0,
            draws: 1,
            losses: 0,
            goalsFor: 0,
            goalsAgainst: 0,
            goalDifference: 0,
            points: '1',
          })),
        ),
      );
      expect(corrected.players).toEqual(
        expect.arrayContaining(
          f.clubs.map((club) => ({ playerId: club.playerId, goals: 0, cleanSheets: 1 })),
        ),
      );
      const freeze = await database.write(
        locks,
        async () => {},
        (context) =>
          officialResultFreezeProvider.read(context, {
            seasonId: f.seasonId,
            candidateVersionId: f.regulationId,
          }),
      );
      expect(freeze.facts.firstOfficialReportVersionId).toBe(report.versionId);
      expect(freeze.facts.confirmedReportVersionIds).toEqual(
        expect.arrayContaining([report.versionId, correction]),
      );
      expect(freeze.facts.confirmedReportVersionIds).toHaveLength(2);
    } catch (error) {
      verificationFailure = error;
    } finally {
      for (const cleanup of [
        async () => {
          await db.query('ROLLBACK');
        },
        async () => {
          db.release(true);
        },
        async () => {
          await pool.end();
        },
      ]) {
        try {
          await cleanup();
        } catch (error) {
          cleanupFailures.push(error);
        }
      }
    }
    if (cleanupFailures.length)
      throw new AggregateError(
        verificationFailure ? [verificationFailure, ...cleanupFailures] : cleanupFailures,
        'Statistics verification cleanup failed',
      );
    if (verificationFailure) throw verificationFailure;
  });
});
