import { randomUUID } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { Pool, type PoolClient } from 'pg';
import { DatabaseService } from '../../src/platform/database.service';
import {
  PostgresRelationCatalog,
  SeasonDependenciesService,
} from '../../src/season-regulations/season-dependencies.service';
import { selectPhase5TestProfile } from '../fixtures/phase-5-results';

/** T004 is a RED authoring task. T005–T010 supply the missing schema/capabilities.
 * SQL is the agreed interface here; these fixtures do not prove business workflows.
 * Run against a guarded PHASE 5 integration profile with CREATE DATABASE permission.
 */
describe('PHASE 5 additive Results schema contracts (T004)', () => {
  const { databaseUrl } = selectPhase5TestProfile('integration');
  const target = new URL(databaseUrl);
  const databaseName = `whistle_test_phase5_integration_schema_${randomUUID().replaceAll('-', '').slice(0, 16)}`;
  target.pathname = `/${databaseName}`;
  // Admit the derived target too, before opening either connection.
  const isolatedUrl = selectPhase5TestProfile('integration', {
    ...process.env,
    TEST_DATABASE_URL: target.href,
  }).databaseUrl;
  const control = new Pool({ connectionString: databaseUrl });
  let pool: Pool;
  let db: PoolClient;
  let database: DatabaseService;
  let created = false;
  const actor = randomUUID();
  const decider = randomUUID();
  let a: Awaited<ReturnType<typeof scheduledSeason>>;
  let b: Awaited<ReturnType<typeof scheduledSeason>>;

  beforeAll(async () => {
    await control.query(`CREATE DATABASE "${databaseName}"`);
    created = true;
    pool = new Pool({ connectionString: isolatedUrl });
    db = await pool.connect();
    const migrations = readdirSync(resolve('prisma/migrations'))
      .filter((name) => /^\d/.test(name))
      .sort();
    // Exercise the actual public-schema SQL, including restore search_path guards.
    // Populated PHASE 4 data exists BEFORE the additive PHASE 5 migrations run.
    for (const name of migrations.filter((name) => name < '202612100001'))
      await db.query(readFileSync(resolve('prisma/migrations', name, 'migration.sql'), 'utf8'));
    await db.query(
      `INSERT INTO account(id,personnel_code,full_name,username,password_hash,must_change_password)
       VALUES($1,'P5_SCHEMA','Schema fixture actor','p5.schema',
       '$argon2id$v=19$m=19456,t=2,p=1$fixture$fixture',true)`,
      [actor],
    );
    await db.query(
      `INSERT INTO account(id,personnel_code,full_name,username,password_hash,must_change_password)
       VALUES($1,'P5_DECIDER','Independent fixture actor','p5.decider',
       '$argon2id$v=19$m=19456,t=2,p=1$fixture$fixture',true)`,
      [decider],
    );
    a = await scheduledSeason('A');
    b = await scheduledSeason('B');
    for (const name of migrations.filter((name) => name >= '202612100001'))
      await db.query(readFileSync(resolve('prisma/migrations', name, 'migration.sql'), 'utf8'));
    database = new DatabaseService(isolatedUrl);
  }, 60000);

  beforeEach(async () => {
    await db.query('BEGIN');
  });
  afterEach(async () => {
    if (db) await db.query('ROLLBACK');
  });
  afterAll(async () => {
    const failures: unknown[] = [];
    if (database)
      try {
        await database.close();
      } catch (error) {
        failures.push(error);
      }
    if (db) {
      try {
        await db.query('ROLLBACK');
      } catch (error) {
        failures.push(error);
      } finally {
        db.release(true);
      }
    }
    if (pool)
      try {
        await pool.end();
      } catch (error) {
        failures.push(error);
      }
    try {
      // Only the positively admitted database created by this suite is removed.
      if (created) await control.query(`DROP DATABASE "${databaseName}"`);
    } catch (error) {
      failures.push(error);
    } finally {
      await control.end();
    }
    if (failures.length) throw new AggregateError(failures, 'PHASE 5 schema cleanup failed');
  });

  async function rejected(sql: string, values: unknown[], codes = ['23503', '23514']) {
    await db.query('SAVEPOINT rejected_write');
    try {
      // Flush deferred scoped-pointer checks too; a missing relation/column is NOT
      // an acceptable integrity rejection and must leave this authoring test RED.
      await expect(
        (async () => {
          await db.query(sql, values);
          await db.query('SET CONSTRAINTS ALL IMMEDIATE');
        })(),
      ).rejects.toHaveProperty('code', expect.stringMatching(`^(${codes.join('|')})$`));
    } finally {
      await db.query('ROLLBACK TO SAVEPOINT rejected_write');
      await db.query('RELEASE SAVEPOINT rejected_write');
    }
  }

  async function scheduledSeason(label: string) {
    const seasonId = randomUUID();
    const regulationCaseId = randomUUID();
    const regulationId = randomUUID();
    const scheduleCaseId = randomUUID();
    const scheduleId = randomUUID();
    const stadiumId = randomUUID();
    await db.query(
      `INSERT INTO season(id,code,name,competition_name,start_date,end_date)
       VALUES($1,$2,$2,'Schema fixture','2026-08-01','2027-05-31')`,
      [seasonId, `P5_${label}`],
    );
    await db.query('INSERT INTO regulation_case(id,season_id) VALUES($1,$2)', [
      regulationCaseId,
      seasonId,
    ]);
    await db.query(
      `INSERT INTO regulation_version(id,season_id,case_id,version_number,prepared_by)
       VALUES($1,$2,$3,1,$4)`,
      [regulationId, seasonId, regulationCaseId, actor],
    );
    const goalType = randomUUID();
    const cardType = randomUUID();
    await db.query(
      `INSERT INTO goal_type(id,regulation_version_id,code,name,is_own_goal,enabled)
       VALUES($1,$2,'A','Ordinary goal',false,true)`,
      [goalType, regulationId],
    );
    await db.query(
      `INSERT INTO card_type(id,regulation_version_id,code,name,meaning,enabled)
       VALUES($1,$2,'Y','Yellow card','YELLOW',true)`,
      [cardType, regulationId],
    );
    await db.query(
      `INSERT INTO ranking_priority(regulation_version_id,position,criterion_code)
       VALUES($1,1,'POINTS'),($1,2,'GOAL_DIFFERENCE'),($1,3,'GOALS_FOR')`,
      [regulationId],
    );
    // Historical approved basis is a controlled fixture, not evidence of UC06.
    await db.query(
      `UPDATE regulation_version SET state='EFFECTIVE',effective_mode='IMMEDIATE',
       submitted_at='2026-07-19T00:00:00Z',approved_at='2026-07-20T00:00:00Z',
       decided_at='2026-07-20T00:00:00Z',decided_by=$2,active_from='2026-08-01T00:00:00Z',
       squad_limit=25,non_homegrown_limit=17,homegrown_seasons=3,homegrown_months=36,
       homegrown_age_start=15,homegrown_age_end=21,u21_cutoff='2005-01-01',club_count=4,
       format_code='DOUBLE_ROUND_ROBIN',legs=2,planned_minutes=120,preparation_minutes=30,
       release_minutes=30,win_points=3,draw_points=1,loss_points=0,
       qualification_count=0,relegation_count=1 WHERE id=$1`,
      [regulationId, decider],
    );
    // A second approved historical catalog in the SAME season distinguishes
    // exact regulation context from a weaker season-only event check.
    const otherRegulationId = randomUUID();
    const otherGoalType = randomUUID();
    const otherCardType = randomUUID();
    await db.query(
      `INSERT INTO regulation_version(id,season_id,case_id,version_number,prepared_by)
       VALUES($1,$2,$3,2,$4)`,
      [otherRegulationId, seasonId, regulationCaseId, actor],
    );
    await db.query(
      `INSERT INTO goal_type(id,regulation_version_id,code,name,is_own_goal,enabled)
       VALUES($1,$2,'A','Other approved goal catalog',false,true)`,
      [otherGoalType, otherRegulationId],
    );
    await db.query(
      `INSERT INTO card_type(id,regulation_version_id,code,name,meaning,enabled)
       VALUES($1,$2,'Y','Other approved card catalog','YELLOW',true)`,
      [otherCardType, otherRegulationId],
    );
    await db.query(
      `UPDATE regulation_version SET state='SUPERSEDED',effective_mode='IMMEDIATE',
       submitted_at='2026-07-01T00:00:00Z',approved_at='2026-07-02T00:00:00Z',
       decided_at='2026-07-02T00:00:00Z',decided_by=$2,
       active_from='2026-07-02T00:00:00Z',active_until='2026-08-01T00:00:00Z' WHERE id=$1`,
      [otherRegulationId, decider],
    );
    await db.query('INSERT INTO stadium(id,code,name) VALUES($1,$2,$2)', [
      stadiumId,
      `GROUND_${label}`,
    ]);
    await db.query('INSERT INTO schedule_case(id,season_id) VALUES($1,$2)', [
      scheduleCaseId,
      seasonId,
    ]);
    await db.query(
      `INSERT INTO schedule_version(id,season_id,case_id,version_number,prepared_by,regulation_version_id)
       VALUES($1,$2,$3,1,$4,$5)`,
      [scheduleId, seasonId, scheduleCaseId, actor, regulationId],
    );
    const clubs = [];
    for (let index = 0; index < 2; index++) {
      const clubId = randomUUID();
      const applicationId = randomUUID();
      const applicationVersionId = randomUUID();
      const playerId = randomUUID();
      const registrationId = randomUUID();
      const registrationVersionId = randomUUID();
      const name = `Club ${label}${index}`;
      const abbreviation = `${label}${index}`;
      await db.query('INSERT INTO club(id,code,name,abbreviation) VALUES($1,$2,$3,$4)', [
        clubId,
        `P5_${label}${index}`,
        name,
        abbreviation,
      ]);
      await db.query('INSERT INTO club_application(id,season_id,club_id) VALUES($1,$2,$3)', [
        applicationId,
        seasonId,
        clubId,
      ]);
      await db.query(
        `INSERT INTO club_application_version(id,season_id,case_id,version_number,prepared_by,home_stadium_id)
         VALUES($1,$2,$3,1,$4,$5)`,
        [applicationVersionId, seasonId, applicationId, actor, stadiumId],
      );
      await db.query(
        `INSERT INTO schedule_version_participation_basis(id,season_id,schedule_version_id,club_id,
         club_application_id,approved_application_version_id,home_stadium_id)
         VALUES($1,$2,$3,$4,$5,$6,$7)`,
        [
          randomUUID(),
          seasonId,
          scheduleId,
          clubId,
          applicationId,
          applicationVersionId,
          stadiumId,
        ],
      );
      await db.query(
        `INSERT INTO player(id,code,full_name,birth_date,nationality_code,position_code)
         VALUES($1,$2,$2,'2000-01-01','ENG','GK')`,
        [playerId, `P5_${label}${index}`],
      );
      await db.query(
        'INSERT INTO player_registration(id,season_id,club_id,player_id) VALUES($1,$2,$3,$4)',
        [registrationId, seasonId, clubId, playerId],
      );
      await db.query(
        `INSERT INTO registration_version(id,season_id,case_id,version_number,prepared_by,state,
         shirt_number,playing_start,playing_end)
         VALUES($1,$2,$3,1,$4,'VALID',1,'2026-08-01T00:00:00Z','2027-06-01T00:00:00Z')`,
        [registrationVersionId, seasonId, registrationId, actor],
      );
      clubs.push({
        clubId,
        applicationId,
        applicationVersionId,
        playerId,
        registrationId,
        registrationVersionId,
        name,
        abbreviation,
      });
    }
    const matches = [];
    for (let number = 1; number <= 2; number++) {
      const roundId = randomUUID();
      const matchId = randomUUID();
      const itemId = randomUUID();
      const revisionId = randomUUID();
      const home = clubs[number === 1 ? 0 : 1];
      const away = clubs[number === 1 ? 1 : 0];
      await db.query(
        `INSERT INTO schedule_draft_item(id,season_id,schedule_version_id,round_number,
         home_club_id,away_club_id,scheduled_at,stadium_id)
         VALUES($1,$2,$3,$4,$5,$6,'2026-08-20T10:00:00Z',$7)`,
        [itemId, seasonId, scheduleId, number, home.clubId, away.clubId, stadiumId],
      );
      matches.push({ roundId, matchId, itemId, revisionId, number, home, away });
    }
    await db.query("UPDATE schedule_version SET state='PENDING',submitted_at=now() WHERE id=$1", [
      scheduleId,
    ]);
    await db.query(
      `UPDATE schedule_version SET state='APPROVED',decided_at=now(),decided_by=$1,
       official_snapshot=$2 WHERE id=$3`,
      [
        actor,
        JSON.stringify({
          schemaVersion: 1,
          source: { scheduleVersionId: scheduleId, regulationVersionId: regulationId },
          participationBasis: clubs.map((club) => ({
            club: { id: club.clubId, name: club.name, abbreviation: club.abbreviation },
            clubApplicationId: club.applicationId,
            approvedApplicationVersionId: club.applicationVersionId,
            homeStadiumId: stadiumId,
          })),
          stadiums: [{ id: stadiumId, code: `GROUND_${label}`, name: `GROUND_${label}` }],
        }),
        scheduleId,
      ],
    );
    for (const match of matches) {
      await db.query('INSERT INTO round(id,season_id,number) VALUES($1,$2,$3)', [
        match.roundId,
        seasonId,
        match.number,
      ]);
      await db.query(
        `INSERT INTO match(id,season_id,round_id,home_club_id,away_club_id,approved_draft_item_id,initial_version_id)
         VALUES($1,$2,$3,$4,$5,$6,$7)`,
        [
          match.matchId,
          seasonId,
          match.roundId,
          match.home.clubId,
          match.away.clubId,
          match.itemId,
          scheduleId,
        ],
      );
      await db.query(
        `INSERT INTO match_schedule_revision(id,season_id,match_id,number,scheduled_at,stadium_id,
         allocation_state,initial_version_id,official_snapshot)
         VALUES($1,$2,$3,1,'2026-08-20T10:00:00Z',$4,'ALLOCATED',$5,$6)`,
        [
          match.revisionId,
          seasonId,
          match.matchId,
          stadiumId,
          scheduleId,
          JSON.stringify({
            schemaVersion: 1,
            source: { initialVersionId: scheduleId, approvedDraftItemId: match.itemId },
            homeClub: {
              id: match.home.clubId,
              name: match.home.name,
              abbreviation: match.home.abbreviation,
            },
            awayClub: {
              id: match.away.clubId,
              name: match.away.name,
              abbreviation: match.away.abbreviation,
            },
            stadium: { id: stadiumId, code: `GROUND_${label}`, name: `GROUND_${label}` },
          }),
        ],
      );
      await db.query('UPDATE match SET current_schedule_revision_id=$1 WHERE id=$2', [
        match.revisionId,
        match.matchId,
      ]);
    }
    return {
      seasonId,
      regulationId,
      goalType,
      cardType,
      otherGoalType,
      otherCardType,
      clubs,
      matches,
      scheduleId,
    };
  }

  async function draft(f = a, match = f.matches[0]) {
    const caseId = randomUUID();
    const versionId = randomUUID();
    await db.query('INSERT INTO match_report_case(id,season_id,match_id) VALUES($1,$2,$3)', [
      caseId,
      f.seasonId,
      match.matchId,
    ]);
    await db.query(
      `INSERT INTO match_report_version(id,season_id,case_id,match_id,version_number,prepared_by)
       VALUES($1,$2,$3,$4,1,$5)`,
      [versionId, f.seasonId, caseId, match.matchId, actor],
    );
    return { caseId, versionId, matchId: match.matchId };
  }

  async function appearance(versionId: string, club = a.clubs[0]) {
    const id = randomUUID();
    await db.query(
      `INSERT INTO appearance(id,report_version_id,player_id,club_id,registration_case_id,
       registration_version_id,shirt_number,match_position_code) VALUES($1,$2,$3,$4,$5,$6,1,'GK')`,
      [id, versionId, club.playerId, club.clubId, club.registrationId, club.registrationVersionId],
    );
    return id;
  }

  async function pending() {
    const report = await draft();
    await db.query('UPDATE match_report_version SET regulation_version_id=$1 WHERE id=$2', [
      a.regulationId,
      report.versionId,
    ]);
    const appearanceId = await appearance(report.versionId);
    await appearance(report.versionId, a.clubs[1]);
    const goalId = randomUUID();
    const cardId = randomUUID();
    await db.query(
      `INSERT INTO goal_event(id,report_version_id,appearance_id,goal_type_id,main_minute,added_minute)
       VALUES($1,$2,$3,$4,45,2)`,
      [goalId, report.versionId, appearanceId, a.goalType],
    );
    await db.query(
      `INSERT INTO card_event(id,report_version_id,appearance_id,card_type_id,main_minute,added_minute)
       VALUES($1,$2,$3,$4,90,1)`,
      [cardId, report.versionId, appearanceId, a.cardType],
    );
    await db.query(
      `INSERT INTO match_report_schedule_basis(report_version_id,match_id,reviewed_schedule_revision_id)
       VALUES($1,$2,$3)`,
      [report.versionId, report.matchId, a.matches[0].revisionId],
    );
    await db.query(
      `UPDATE match SET state='ENDED',actual_kickoff='2026-08-20T10:00:00Z',
       actual_end='2026-08-20T12:00:00Z',revision=revision+1 WHERE id=$1`,
      [report.matchId],
    );
    await db.query(
      `UPDATE match_report_version SET actual_kickoff='2026-08-20T10:00:00Z',
       actual_end='2026-08-20T12:00:00Z',regulation_version_id=$1,entered_home_score=1,
       entered_away_score=0,referee_name='Fixture referee',original_report_reference='BM3 fixture',
       signature_checked_by=$2,signature_checked_at=now() WHERE id=$3`,
      [a.regulationId, actor, report.versionId],
    );
    await db.query(
      "UPDATE match_report_version SET state='PENDING',submitted_at=now() WHERE id=$1",
      [report.versionId],
    );
    return { ...report, appearanceId, goalId, cardId };
  }

  it('preserves populated PHASE 4 Match identities, schedules and genuine null actual defaults (C05/C42)', async () => {
    const result = await db.query(
      `SELECT season_id,round_id,home_club_id,away_club_id,approved_draft_item_id,initial_version_id,
       current_schedule_revision_id,state,actual_kickoff,actual_end,official_report_version_id
       FROM match WHERE id=$1`,
      [a.matches[0].matchId],
    );
    expect(result.rows).toEqual([
      {
        season_id: a.seasonId,
        round_id: a.matches[0].roundId,
        home_club_id: a.clubs[0].clubId,
        away_club_id: a.clubs[1].clubId,
        approved_draft_item_id: a.matches[0].itemId,
        initial_version_id: a.scheduleId,
        current_schedule_revision_id: a.matches[0].revisionId,
        state: 'NOT_STARTED',
        actual_kickoff: null,
        actual_end: null,
        official_report_version_id: null,
      },
    ]);
  });

  it.each([
    'season_id',
    'round_id',
    'home_club_id',
    'away_club_id',
    'approved_draft_item_id',
    'initial_version_id',
  ])('retains the legacy published Match %s identity guard (FR-062)', async (column) => {
    await rejected(
      `UPDATE match SET ${column}=$1 WHERE id=$2`,
      [randomUUID(), a.matches[0].matchId],
      ['23514'],
    );
  });
  it('retains published Match and schedule history against deletion/rewriting (FR-062)', async () => {
    await rejected('DELETE FROM match WHERE id=$1', [a.matches[0].matchId], ['23514']);
    await rejected(
      'UPDATE match_schedule_revision SET scheduled_at=now() WHERE id=$1',
      [a.matches[0].revisionId],
      ['23514'],
    );
  });

  it('allows incomplete Draft content with a same-case selected Draft, separate from official (C08/C10)', async () => {
    const report = await draft();
    await db.query('UPDATE match_report_case SET current_draft_version_id=$1 WHERE id=$2', [
      report.versionId,
      report.caseId,
    ]);
    expect(
      (
        await db.query(
          `SELECT v.state,v.actual_kickoff,m.official_report_version_id FROM match_report_case c
       JOIN match_report_version v ON v.id=c.current_draft_version_id JOIN match m ON m.id=c.match_id
       WHERE c.id=$1`,
          [report.caseId],
        )
      ).rows,
    ).toEqual([{ state: 'DRAFT', actual_kickoff: null, official_report_version_id: null }]);
  });
  it('rejects a report case for an existing Match in another season (C03)', async () => {
    await rejected(
      'INSERT INTO match_report_case(id,season_id,match_id) VALUES($1,$2,$3)',
      [randomUUID(), b.seasonId, a.matches[0].matchId],
      ['23503'],
    );
  });
  it('keeps one report case per Match (C08)', async () => {
    await draft();
    await rejected(
      'INSERT INTO match_report_case(id,season_id,match_id) VALUES($1,$2,$3)',
      [randomUUID(), a.seasonId, a.matches[0].matchId],
      ['23505'],
    );
  });
  it.each(['season', 'Match'] as const)(
    'rejects an existing wrong-%s version parent (C03)',
    async (scope) => {
      const report = await draft();
      await rejected(
        `INSERT INTO match_report_version(id,season_id,case_id,match_id,version_number,prepared_by)
       VALUES($1,$2,$3,$4,2,$5)`,
        [
          randomUUID(),
          scope === 'season' ? b.seasonId : a.seasonId,
          report.caseId,
          scope === 'Match' ? a.matches[1].matchId : report.matchId,
          actor,
        ],
        ['23503'],
      );
    },
  );
  it('rejects foreign Draft pointers and ancestry/baseline edits (C03/C13)', async () => {
    const first = await draft();
    const other = await draft(a, a.matches[1]);
    await rejected(
      'UPDATE match_report_case SET current_draft_version_id=$1 WHERE id=$2',
      [other.versionId, first.caseId],
      ['23503'],
    );
    await rejected('UPDATE match_report_version SET predecessor_version_id=$1 WHERE id=$2', [
      other.versionId,
      first.versionId,
    ]);
    await rejected(
      'UPDATE match_report_version SET base_official_report_version_id=$1 WHERE id=$2',
      [other.versionId, first.versionId],
    );
  });
  it('rejects nonconfirmed own and foreign reports as current official (C12)', async () => {
    const own = await draft();
    const other = await draft(a, a.matches[1]);
    await rejected('UPDATE match SET official_report_version_id=$1 WHERE id=$2', [
      own.versionId,
      own.matchId,
    ]);
    await rejected('UPDATE match SET official_report_version_id=$1 WHERE id=$2', [
      other.versionId,
      own.matchId,
    ]);
  });
  it('declares scoped official, predecessor and correction-baseline FKs independently of state guards (C03/C12/C13)', async () => {
    // These scoped keys are part of the approved SQL interface. Inspect their
    // semantic columns, never implementation-chosen constraint names. This
    // catches a missing scope FK even if a state/ancestry guard rejects a Draft.
    const keys = await db.query(
      `SELECT source.relname AS source_table,target.relname AS target_table,
       array_agg(sa.attname::text ORDER BY pair.ordinality) AS source_columns,
       array_agg(ta.attname::text ORDER BY pair.ordinality) AS target_columns
       FROM pg_constraint c JOIN pg_class source ON source.oid=c.conrelid
       JOIN pg_class target ON target.oid=c.confrelid
       JOIN pg_namespace n ON n.oid=source.relnamespace
       CROSS JOIN LATERAL unnest(c.conkey,c.confkey) WITH ORDINALITY AS pair(source_key,target_key,ordinality)
       JOIN pg_attribute sa ON sa.attrelid=source.oid AND sa.attnum=pair.source_key
       JOIN pg_attribute ta ON ta.attrelid=target.oid AND ta.attnum=pair.target_key
       WHERE c.contype='f' AND n.nspname='public'
       AND source.relname IN ('match','match_report_version')
       AND target.relname='match_report_version'
       GROUP BY c.oid,source.relname,target.relname`,
    );
    expect(keys.rows).toEqual(
      expect.arrayContaining([
        {
          source_table: 'match',
          target_table: 'match_report_version',
          source_columns: ['id', 'official_report_version_id'],
          target_columns: ['match_id', 'id'],
        },
        {
          source_table: 'match_report_version',
          target_table: 'match_report_version',
          source_columns: ['case_id', 'predecessor_version_id'],
          target_columns: ['case_id', 'id'],
        },
        {
          source_table: 'match_report_version',
          target_table: 'match_report_version',
          source_columns: ['case_id', 'base_official_report_version_id'],
          target_columns: ['case_id', 'id'],
        },
      ]),
    );
  });
  it('binds reviewed and historical schedule basis to the report Match (C14)', async () => {
    const report = await draft();
    await db.query(
      `INSERT INTO match_report_schedule_basis(report_version_id,match_id,reviewed_schedule_revision_id)
      VALUES($1,$2,$3)`,
      [report.versionId, report.matchId, a.matches[0].revisionId],
    );
    await rejected(
      'UPDATE match_report_schedule_basis SET reviewed_schedule_revision_id=$1 WHERE report_version_id=$2',
      [a.matches[1].revisionId, report.versionId],
    );
    await rejected(
      'UPDATE match_report_schedule_basis SET historical_schedule_revision_id=$1 WHERE report_version_id=$2',
      [b.matches[0].revisionId, report.versionId],
    );
  });
  it('requires the exact registered player/club/season and registration version context (C15)', async () => {
    const report = await draft();
    const id = await appearance(report.versionId);
    await rejected('UPDATE appearance SET player_id=$1 WHERE id=$2', [a.clubs[1].playerId, id]);
    await rejected('UPDATE appearance SET club_id=$1 WHERE id=$2', [a.clubs[1].clubId, id]);
    await rejected('UPDATE appearance SET registration_version_id=$1 WHERE id=$2', [
      a.clubs[1].registrationVersionId,
      id,
    ]);
    await rejected(
      `INSERT INTO appearance(id,report_version_id,player_id,club_id,registration_case_id,
      registration_version_id,shirt_number,match_position_code) VALUES($1,$2,$3,$4,$5,$6,1,'GK')`,
      [
        randomUUID(),
        report.versionId,
        b.clubs[0].playerId,
        b.clubs[0].clubId,
        b.clubs[0].registrationId,
        b.clubs[0].registrationVersionId,
      ],
    );
  });
  it.each(['goal', 'card'] as const)(
    'rejects a %s event using another report Appearance or another regulation catalog (C18)',
    async (kind) => {
      const report = await draft();
      const other = await draft(a, a.matches[1]);
      const ownAppearance = await appearance(report.versionId);
      const otherAppearance = await appearance(other.versionId);
      await db.query(
        'UPDATE match_report_version SET regulation_version_id=$1 WHERE id IN ($2,$3)',
        [a.regulationId, report.versionId, other.versionId],
      );
      const type = kind === 'goal' ? a.goalType : a.cardType;
      const foreignType = kind === 'goal' ? b.goalType : b.cardType;
      const otherCatalogType = kind === 'goal' ? a.otherGoalType : a.otherCardType;
      const insert = `INSERT INTO ${kind}_event(id,report_version_id,appearance_id,${kind}_type_id,main_minute,added_minute)
      VALUES($1,$2,$3,$4,45,2)`;
      await db.query(insert, [randomUUID(), report.versionId, ownAppearance, type]);
      await rejected(insert, [randomUUID(), report.versionId, otherAppearance, type], ['23503']);
      await rejected(insert, [randomUUID(), report.versionId, ownAppearance, foreignType]);
      await rejected(insert, [randomUUID(), report.versionId, ownAppearance, otherCatalogType]);
    },
  );
  it('keeps distinct equal-looking event identities while forbidding duplicate report/player appearances (C15/C20)', async () => {
    const report = await draft();
    const id = await appearance(report.versionId);
    await db.query('UPDATE match_report_version SET regulation_version_id=$1 WHERE id=$2', [
      a.regulationId,
      report.versionId,
    ]);
    const goalIds = [randomUUID(), randomUUID()];
    for (const goalId of goalIds)
      await db.query(
        `INSERT INTO goal_event(id,report_version_id,appearance_id,goal_type_id,main_minute,added_minute)
      VALUES($1,$2,$3,$4,45,2)`,
        [goalId, report.versionId, id, a.goalType],
      );
    expect(
      (
        await db.query('SELECT id FROM goal_event WHERE report_version_id=$1 ORDER BY id', [
          report.versionId,
        ])
      ).rows.map((row: { id: string }) => row.id),
    ).toEqual([...goalIds].sort());
    await rejected(
      `INSERT INTO appearance(id,report_version_id,player_id,club_id,registration_case_id,
      registration_version_id,shirt_number,match_position_code) VALUES($1,$2,$3,$4,$5,$6,1,'GK')`,
      [
        randomUUID(),
        report.versionId,
        a.clubs[0].playerId,
        a.clubs[0].clubId,
        a.clubs[0].registrationId,
        a.clubs[0].registrationVersionId,
      ],
      ['23505'],
    );
  });

  it('allows one pending report and preserves submitted content through withdrawal (C04/C08)', async () => {
    const report = await pending();
    await rejected(
      `INSERT INTO match_report_version(id,season_id,case_id,match_id,version_number,prepared_by,
       state,submitted_at,predecessor_version_id,actual_kickoff,actual_end,regulation_version_id,
       entered_home_score,entered_away_score,referee_name,original_report_reference,
       signature_checked_by,signature_checked_at)
       SELECT $1,season_id,case_id,match_id,2,prepared_by,'PENDING',now(),id,
       actual_kickoff,actual_end,regulation_version_id,entered_home_score,entered_away_score,
       referee_name,original_report_reference,signature_checked_by,signature_checked_at
       FROM match_report_version WHERE id=$2`,
      [randomUUID(), report.versionId],
      ['23505'],
    );
    const before = (
      await db.query(
        'SELECT entered_home_score,actual_kickoff,original_report_reference FROM match_report_version WHERE id=$1',
        [report.versionId],
      )
    ).rows;
    await rejected(
      'UPDATE match_report_version SET entered_home_score=3 WHERE id=$1',
      [report.versionId],
      ['23514'],
    );
    await rejected('DELETE FROM match_report_version WHERE id=$1', [report.versionId], ['23514']);
    await db.query(
      "UPDATE match_report_version SET state='WITHDRAWN',decided_at=now(),decided_by=$1 WHERE id=$2",
      [actor, report.versionId],
    );
    await rejected(
      "UPDATE match_report_version SET state='DRAFT' WHERE id=$1",
      [report.versionId],
      ['23514'],
    );
    expect(
      (
        await db.query(
          'SELECT entered_home_score,actual_kickoff,original_report_reference FROM match_report_version WHERE id=$1',
          [report.versionId],
        )
      ).rows,
    ).toEqual(before);
  });
  it.each(['appearance', 'goal_event', 'card_event', 'match_report_schedule_basis'] as const)(
    'retains submitted %s against mutation and deletion (C04/C40)',
    async (table) => {
      const report = await pending();
      const column = table === 'match_report_schedule_basis' ? 'report_version_id' : 'id';
      const id =
        table === 'appearance'
          ? report.appearanceId
          : table === 'goal_event'
            ? report.goalId
            : table === 'card_event'
              ? report.cardId
              : report.versionId;
      const change =
        table === 'appearance'
          ? 'shirt_number=2'
          : table === 'match_report_schedule_basis'
            ? "discrepancy_reason='Changed after submit'"
            : 'main_minute=46';
      await rejected(`UPDATE ${table} SET ${change} WHERE ${column}=$1`, [id], ['23514']);
      await rejected(`DELETE FROM ${table} WHERE ${column}=$1`, [id], ['23514']);
    },
  );
  it('retains the preparer editor and immutable submitted catalog meaning (C04/C11)', async () => {
    const report = await pending();
    expect(
      (
        await db.query('SELECT account_id FROM match_report_version_editor WHERE version_id=$1', [
          report.versionId,
        ])
      ).rows,
    ).toEqual([{ account_id: actor }]);
    await rejected(
      'DELETE FROM match_report_version_editor WHERE version_id=$1',
      [report.versionId],
      ['23514'],
    );
    await rejected('UPDATE goal_type SET is_own_goal=true WHERE id=$1', [a.goalType], ['23514']);
    await rejected("UPDATE card_type SET meaning='RED' WHERE id=$1", [a.cardType], ['23514']);
  });

  it('reports the complete Results-owned relation catalog, not just old shared Match (FR-058/C41)', async () => {
    const expected = [
      'match_report_case',
      'match_report_version',
      'match_report_version_editor',
      'match_report_schedule_basis',
      'appearance',
      'goal_event',
      'card_event',
      'season_result_freeze',
    ];
    const actual = await new PostgresRelationCatalog().existing(database.client, expected);
    expect(actual).toEqual(expected);
  });
  it('does not report installed report tables without an adapter as absent or empty-ready (FR-058)', async () => {
    const dependencies = new SeasonDependenciesService({ registeredWriters: [] });
    const result = await dependencies.discover('officialResultFreeze', database.client, {
      seasonId: a.seasonId,
      candidateVersionId: a.regulationId,
    });
    expect(result).toMatchObject({
      status: 'UNAVAILABLE',
      basis: { cause: 'SOURCE_SCHEMA_WITHOUT_ADAPTER' },
    });
  });
  it.each(['absent', 'partial', 'failed'] as const)(
    'keeps %s source discovery truthful without a fake provider (FR-058)',
    async (mode) => {
      const real = new PostgresRelationCatalog();
      const dependencies = new SeasonDependenciesService({
        registeredWriters: [],
        relationCatalog: {
          async existing(client, expected) {
            if (!expected.includes('match_report_case')) return real.existing(client, expected);
            if (mode === 'failed') throw new Error('Private source-catalog diagnostic');
            return mode === 'partial' ? ['match', 'match_report_case'] : ['match'];
          },
        },
      });
      const result = await dependencies.discover('officialResultFreeze', database.client, {
        seasonId: a.seasonId,
        candidateVersionId: a.regulationId,
      });
      expect(result).toMatchObject(
        mode === 'absent'
          ? { status: 'VERIFIED_NOT_INTRODUCED' }
          : {
              status: 'UNAVAILABLE',
              basis: {
                cause: mode === 'partial' ? 'PARTIAL_SOURCE_SCHEMA' : 'SCHEMA_CATALOG_FAILURE',
              },
            },
      );
      expect(JSON.stringify(result)).not.toContain('Private');
    },
  );
});
