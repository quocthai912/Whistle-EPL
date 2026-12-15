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
import { setupPhase3HttpFixture } from './phase-3-fixtures';
import { preparePhase5Workflow } from '../fixtures/phase-5-workflow';
import { ProjectionIntegrityService } from '../../src/statistics-reporting/projection-integrity.service';
import { prepareStatisticsRead } from '../fixtures/phase-5-statistics-read';
import {
  N4_TIE_ORACLE,
  N6_TIE_ORACLE,
  TWENTY_CLUB_ORACLE,
} from '../fixtures/phase-5-expected-results';

describe('US4 authorized coherent statistics HTTP reads (T035)', () => {
  const f = setupPhase3HttpFixture('2026-08-21T12:00:00Z');
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  afterAll(() => pool.end());
  it('retains both historical club contributions after transfers instead of assigning the seasonal total to the current club', async () => {
    const sql = await pool.connect();
    try {
      const season = await prepareStatisticsRead(
        sql,
        f.database,
        {
          officer: f.staff.registrationOfficerA,
          manager: f.staff.seasonManagerA,
          admin: f.staff.admin,
        },
        {
          clubs: ['A', 'B'],
          matches: [
            { home: 'A', away: 'B', homeScore: 1, awayScore: 0 },
            { home: 'B', away: 'A', homeScore: 2, awayScore: 0 },
          ],
          swapPlayersAfterFirstMatch: true,
        },
      );
      const officer = await f.authenticate(f.staff.registrationOfficerA);
      const view = (
        await f
          .apiRequest(officer, 'get', `/seasons/${season.seasonId}/official-statistics`)
          .expect(200)
      ).body.data;
      const player = view.playerRows.find(
        (r: { playerId: string }) => r.playerId === season.clubs[0].playerId,
      );
      expect(player).toMatchObject({ goals: 3, cleanSheets: 2 });
      expect(player.clubContributions).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ clubId: season.clubs[0].clubId, goals: 1, cleanSheets: 1 }),
          expect.objectContaining({ clubId: season.clubs[1].clubId, goals: 2, cleanSheets: 1 }),
        ]),
      );
      expect(player.clubContributions).toHaveLength(2);
      expect(player).not.toHaveProperty('currentClubId');
    } finally {
      sql.release();
    }
  });
  it.each([N4_TIE_ORACLE, N6_TIE_ORACLE])(
    'reads fixed-original-group season-end rankings from complete $clubs.length-club sources',
    async (oracle) => {
      const sql = await pool.connect();
      try {
        const matches = oracle.scores.flatMap((row, h) =>
          row.flatMap((score, a) =>
            score
              ? [
                  {
                    home: oracle.clubs[h],
                    away: oracle.clubs[a],
                    homeScore: score[0],
                    awayScore: score[1],
                  },
                ]
              : [],
          ),
        );
        const season = await prepareStatisticsRead(
          sql,
          f.database,
          {
            officer: f.staff.registrationOfficerA,
            manager: f.staff.seasonManagerA,
            admin: f.staff.admin,
          },
          { clubs: oracle.clubs, matches },
        );
        const officer = await f.authenticate(f.staff.registrationOfficerA);
        const view = (
          await f
            .apiRequest(officer, 'get', `/seasons/${season.seasonId}/official-statistics`)
            .expect(200)
        ).body.data;
        expect(view.completeRegularSeason).toBe(true);
        for (const expected of oracle.expectedClubs) {
          const club = season.clubs[oracle.clubs.indexOf(expected.club as never)];
          const { club: _symbol, ...totals } = expected;
          void _symbol;
          expect(
            view.clubRows.find((r: { clubId: string }) => r.clubId === club.clubId),
          ).toMatchObject({ ...totals, points: String(expected.points) });
        }
      } finally {
        sql.release();
      }
    },
  );
  it('matches the independent 20-club 38-round 380-Match 600-profile oracle and isolates a second season', async () => {
    const sql = await pool.connect();
    try {
      const actors = {
        officer: f.staff.registrationOfficerA,
        manager: f.staff.seasonManagerA,
        admin: f.staff.admin,
      };
      const season = await prepareStatisticsRead(sql, f.database, actors, {
        ...TWENTY_CLUB_ORACLE,
        qualificationCount: 4,
        relegationCount: 3,
        profilesPerClub: 30,
      });
      const officer = await f.authenticate(actors.officer);
      expect(season.profileCount).toBe(600);
      expect(new Set(season.matches.map((m) => m.number)).size).toBe(38);
      const path = `/seasons/${season.seasonId}/official-statistics`;
      const view = (await f.apiRequest(officer, 'get', path).expect(200)).body.data;
      expect(view.currentOfficialReportVersionIds).toHaveLength(380);
      expect(view.clubRows).toHaveLength(20);
      for (const row of view.clubRows)
        expect(row).toMatchObject({ ...TWENTY_CLUB_ORACLE.expectedEveryClub, points: '38' });
      expect(view.playerRows).toHaveLength(20);
      for (const row of view.playerRows)
        expect(row).toMatchObject(TWENTY_CLUB_ORACLE.expectedEveryAppearingGoalkeeper);
      expect(view.positiveScoringLeaders).toEqual([]);
      expect(view.positiveCleanSheetLeaders).toHaveLength(20);
      expect(view.consequentialTieGroups).toHaveLength(1);
      expect(view.consequentialTieGroups[0]).toHaveLength(20);
      const other = await prepareStatisticsRead(sql, f.database, actors, {
        clubs: ['X', 'Y'],
        matches: [{ home: 'X', away: 'Y', homeScore: 1, awayScore: 0 }],
      });
      const otherView = (
        await f
          .apiRequest(officer, 'get', `/seasons/${other.seasonId}/official-statistics`)
          .expect(200)
      ).body.data;
      expect(otherView.clubRows).toHaveLength(2);
      expect(otherView.positiveScoringLeaders).toEqual([other.clubs[0].playerId]);
      expect((await f.apiRequest(officer, 'get', path).expect(200)).body.data).toEqual(view);
    } finally {
      sql.release();
    }
  }, 180000);
  it('reads only current official totals, historical club contributions and positive shared leaders; fails closed on missing projections', async () => {
    const sql = await pool.connect();
    try {
      const season = await preparePhase5Workflow(
        sql,
        f.database,
        {
          officer: f.staff.registrationOfficerA,
          manager: f.staff.seasonManagerA,
          admin: f.staff.admin,
        },
        randomUUID().slice(0, 7).toUpperCase(),
      );
      const report = await phase5ReportFixtures(
        sql,
        f.staff.registrationOfficerA,
        season,
      ).pending();
      await confirmPhase5Report(sql, report.versionId, f.staff.seasonManagerA);
      await sql.query('UPDATE match SET official_report_version_id=$1 WHERE id=$2', [
        report.versionId,
        report.matchId,
      ]);
      await sql.query(
        'INSERT INTO season_result_freeze(season_id,first_official_report_version_id,first_confirmed_at,ranking_regulation_version_id) SELECT season_id,id,decided_at,$1 FROM match_report_version WHERE id=$2',
        [season.regulationId, report.versionId],
      );
      await f.database.write(
        [{ kind: 'season', key: season.seasonId, mode: 'exclusive' }],
        async () => {},
        (c) => new SeasonStatistics().rebuildSeason(c, season.seasonId, 1n),
      );
      const officer = await f.authenticate(f.staff.registrationOfficerA);
      const path = `/seasons/${season.seasonId}/official-statistics`;
      const view = (await f.apiRequest(officer, 'get', path).expect(200)).body.data;
      expect(view).toMatchObject({
        freshness: 'CURRENT',
        statisticsRevision: '1',
        currentOfficialReportVersionIds: [report.versionId],
        completeRegularSeason: false,
        positiveScoringLeaders: [season.clubs[0].playerId],
        positiveCleanSheetLeaders: [season.clubs[0].playerId],
      });
      expect(view.clubRows[0]).toMatchObject({
        clubId: season.clubs[0].clubId,
        rank: 1,
        points: '3',
        goalsFor: 1,
        played: 1,
      });
      expect(view.clubRows[1]).toMatchObject({ rank: 2, points: '0', goalsAgainst: 1 });
      expect(view.playerRows).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            playerId: season.clubs[0].playerId,
            goals: 1,
            cleanSheets: 1,
            clubContributions: [
              expect.objectContaining({ clubId: season.clubs[0].clubId, goals: 1, cleanSheets: 1 }),
            ],
          }),
        ]),
      );
      expect(JSON.stringify(view)).not.toMatch(
        /referee|signature|currentClubId|originalReportReference/,
      );
      await sql.query('DELETE FROM player_season_stats WHERE season_id=$1', [season.seasonId]);
      expect((await f.apiRequest(officer, 'get', path).expect(503)).body.error.code).toBe(
        'DEPENDENCY_UNAVAILABLE',
      );
      expect(
        (
          await sql.query('SELECT count(*)::int AS n FROM player_season_stats WHERE season_id=$1', [
            season.seasonId,
          ])
        ).rows[0].n,
      ).toBe(0);
      const integrity = new ProjectionIntegrityService(new SeasonStatistics());
      await expect(
        f.database.write(
          [{ kind: 'season', key: season.seasonId, mode: 'exclusive' }],
          async () => {},
          (c) => integrity.rebuild(c, season.seasonId, '0'),
        ),
      ).rejects.toMatchObject({ code: 'BASIS_CHANGED' });
      await expect(
        f.database.write(
          [{ kind: 'season', key: season.seasonId, mode: 'exclusive' }],
          async () => {},
          async (c) => {
            await integrity.rebuild(c, season.seasonId, '1');
            throw new Error('Recovery rollback');
          },
        ),
      ).rejects.toThrow('Recovery rollback');
      await f.apiRequest(officer, 'get', path).expect(503);
      await f.database.write(
        [{ kind: 'season', key: season.seasonId, mode: 'exclusive' }],
        async () => {},
        (c) => integrity.rebuild(c, season.seasonId, '1'),
      );
      expect((await f.apiRequest(officer, 'get', path).expect(200)).body.data).toEqual(view);
    } finally {
      sql.release();
    }
  });
  it('shows genuine unplayed shared ranks and no recipients only to seasonal readers; exposes no manual editor', async () => {
    const sql = await pool.connect();
    let season;
    try {
      season = await preparePhase5Workflow(
        sql,
        f.database,
        {
          officer: f.staff.registrationOfficerA,
          manager: f.staff.seasonManagerA,
          admin: f.staff.admin,
        },
        randomUUID().slice(0, 7).toUpperCase(),
      );
    } finally {
      sql.release();
    }
    const path = `/seasons/${season.seasonId}/official-statistics`;
    const officer = await f.authenticate(f.staff.registrationOfficerA);
    const manager = await f.authenticate(f.staff.seasonManagerA);
    const admin = await f.authenticate(f.staff.admin);
    const view = (await f.apiRequest(officer, 'get', path).expect(200)).body.data;
    expect(view).toMatchObject({
      freshness: 'CURRENT',
      statisticsRevision: '0',
      currentOfficialReportVersionIds: [],
      completeRegularSeason: false,
      playerRows: [],
      positiveScoringLeaders: [],
      positiveCleanSheetLeaders: [],
    });
    expect(view.clubRows).toHaveLength(season.clubs.length);
    expect(view.clubRows).toEqual(
      expect.arrayContaining(
        season.clubs.map((c) =>
          expect.objectContaining({ clubId: c.clubId, points: '0', rank: 1 }),
        ),
      ),
    );
    await f.apiRequest(manager, 'get', path).expect(200);
    await f.apiRequest(admin, 'get', path).expect(404);
    await f.apiRequest(officer, 'get', `${path}?unknown=1`).expect(400);
    await f.apiRequest(officer, 'patch', path, { points: 999 }).expect(404);
  });
});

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
