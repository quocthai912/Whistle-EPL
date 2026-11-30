import { randomUUID } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { Pool, type PoolClient } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../src/generated/prisma/client';
import { assertIsolatedTarget } from '../fixtures/isolated-target.guard';

describe('PHASE 4 deployed scheduling constraints', () => {
  const pool = new Pool({
    connectionString: assertIsolatedTarget(process.env.TEST_DATABASE_URL ?? ''),
  });
  const schema = `schedule_test_${randomUUID().replaceAll('-', '')}`;
  let db: PoolClient;
  let actor: string;
  let season: string;

  beforeAll(async () => {
    db = await pool.connect();
    await db.query(`CREATE SCHEMA "${schema}"`);
    await db.query(`SET search_path TO "${schema}", public`);
    for (const directory of readdirSync(resolve('prisma/migrations'))
      .filter((name) => /^\d/.test(name))
      .sort()) {
      await db.query(
        readFileSync(resolve('prisma/migrations', directory, 'migration.sql'), 'utf8'),
      );
    }
  });
  afterAll(async () => {
    const failures: unknown[] = [];
    if (db) {
      let discard = false;
      try {
        await db.query('ROLLBACK');
        await db.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      } catch (error) {
        discard = true;
        failures.push(error);
      } finally {
        try {
          db.release(discard);
        } catch (error) {
          failures.push(error);
        }
      }
    }
    try {
      await pool.end();
    } catch (error) {
      failures.push(error);
    }
    if (failures.length)
      throw new AggregateError(failures, 'Scheduling schema fixture cleanup failed');
  });
  beforeEach(async () => {
    await db.query('BEGIN');
    actor = randomUUID();
    season = randomUUID();
    await db.query(
      `INSERT INTO account(id,personnel_code,full_name,username,password_hash,must_change_password)
       VALUES($1,'SCHEDULE_TEST','Nhân viên kiểm thử','schedule.test',
       '$argon2id$v=19$m=19456,t=2,p=1$fixture$fixture',true)`,
      [actor],
    );
    await db.query(
      `INSERT INTO season(id,code,name,competition_name,start_date,end_date)
       VALUES($1,'SCHEDULE_TEST','Mùa giải kiểm thử','Premier League Test','2026-08-01','2027-05-31')`,
      [season],
    );
  });
  afterEach(async () => {
    if (db) await db.query('ROLLBACK');
  });

  async function initialVersion() {
    const caseId = randomUUID();
    const versionId = randomUUID();
    await db.query('INSERT INTO schedule_case(id,season_id) VALUES($1,$2)', [caseId, season]);
    await db.query(
      `INSERT INTO schedule_version(id,season_id,case_id,version_number,prepared_by)
       VALUES($1,$2,$3,1,$4)`,
      [versionId, season, caseId, actor],
    );
    return { caseId, versionId };
  }

  async function rejected(sql: string, values: unknown[], code = '23514') {
    await db.query('SAVEPOINT invalid_write');
    try {
      await expect(db.query(sql, values)).rejects.toMatchObject({ code });
    } finally {
      await db.query('ROLLBACK TO SAVEPOINT invalid_write');
      await db.query('RELEASE SAVEPOINT invalid_write');
    }
  }

  // Controlled relational fixtures, not evidence of UC08/UC13 workflow acceptance.
  async function initialStructure() {
    const initial = await initialVersion();
    const regulationCaseId = randomUUID();
    const regulationVersionId = randomUUID();
    await db.query('INSERT INTO regulation_case(id,season_id) VALUES($1,$2)', [
      regulationCaseId,
      season,
    ]);
    await db.query(
      `INSERT INTO regulation_version(id,season_id,case_id,version_number,prepared_by)
      VALUES($1,$2,$3,1,$4)`,
      [regulationVersionId, season, regulationCaseId, actor],
    );
    await db.query('UPDATE schedule_version SET regulation_version_id=$1 WHERE id=$2', [
      regulationVersionId,
      initial.versionId,
    ]);
    const stadiumId = randomUUID();
    await db.query("INSERT INTO stadium(id,code,name) VALUES($1,'TEST_GROUND','Sân kiểm thử')", [
      stadiumId,
    ]);
    const clubs = [];
    for (let index = 0; index < 2; index++) {
      const clubId = randomUUID();
      const applicationId = randomUUID();
      const applicationVersionId = randomUUID();
      await db.query('INSERT INTO club(id,code,name,abbreviation) VALUES($1,$2,$3,$4)', [
        clubId,
        `CLUB_${index}`,
        `Câu lạc bộ ${index}`,
        `CL${index}`,
      ]);
      await db.query('INSERT INTO club_application(id,season_id,club_id) VALUES($1,$2,$3)', [
        applicationId,
        season,
        clubId,
      ]);
      await db.query(
        `INSERT INTO club_application_version(id,season_id,case_id,version_number,prepared_by,home_stadium_id)
         VALUES($1,$2,$3,1,$4,$5)`,
        [applicationVersionId, season, applicationId, actor, stadiumId],
      );
      const basisId = randomUUID();
      await db.query(
        `INSERT INTO schedule_version_participation_basis(id,season_id,schedule_version_id,club_id,
         club_application_id,approved_application_version_id,home_stadium_id) VALUES($1,$2,$3,$4,$5,$6,$7)`,
        [
          basisId,
          season,
          initial.versionId,
          clubId,
          applicationId,
          applicationVersionId,
          stadiumId,
        ],
      );
      clubs.push({ clubId, applicationId, applicationVersionId, basisId });
    }
    const itemId = randomUUID();
    await db.query(
      `INSERT INTO schedule_draft_item(id,season_id,schedule_version_id,round_number,home_club_id,away_club_id)
       VALUES($1,$2,$3,1,$4,$5)`,
      [itemId, season, initial.versionId, clubs[0].clubId, clubs[1].clubId],
    );
    return { ...initial, regulationVersionId, stadiumId, clubs, itemId };
  }

  async function publishedMatch() {
    const f = await initialStructure();
    const roundId = randomUUID();
    const matchId = randomUUID();
    const revisionId = randomUUID();
    const secondItemId = randomUUID();
    const secondMatchId = randomUUID();
    const secondRevisionId = randomUUID();
    const secondRoundId = randomUUID();
    await db.query(
      `INSERT INTO schedule_draft_item(id,season_id,schedule_version_id,round_number,home_club_id,away_club_id)
      VALUES($1,$2,$3,2,$4,$5)`,
      [secondItemId, season, f.versionId, f.clubs[1].clubId, f.clubs[0].clubId],
    );
    const snapshot = {
      schemaVersion: 1,
      source: { initialVersionId: f.versionId, approvedDraftItemId: f.itemId },
      homeClub: { id: f.clubs[0].clubId, name: 'Câu lạc bộ 0', abbreviation: 'CL0' },
      awayClub: { id: f.clubs[1].clubId, name: 'Câu lạc bộ 1', abbreviation: 'CL1' },
      stadium: { id: f.stadiumId, code: 'TEST_GROUND', name: 'Sân kiểm thử' },
    };
    await db.query('UPDATE schedule_draft_item SET scheduled_at=$1,stadium_id=$2 WHERE id=$3', [
      '2026-08-20T10:00:00Z',
      f.stadiumId,
      f.itemId,
    ]);
    await db.query("UPDATE schedule_version SET state='PENDING',submitted_at=now() WHERE id=$1", [
      f.versionId,
    ]);
    await db.query(
      `UPDATE schedule_version SET state='APPROVED',decided_at=now(),decided_by=$1,
      official_snapshot=$2 WHERE id=$3`,
      [
        actor,
        JSON.stringify({
          schemaVersion: 1,
          source: { scheduleVersionId: f.versionId, regulationVersionId: f.regulationVersionId },
          participationBasis: f.clubs.map((club, index) => ({
            club: { id: club.clubId, name: `Câu lạc bộ ${index}`, abbreviation: `CL${index}` },
            clubApplicationId: club.applicationId,
            approvedApplicationVersionId: club.applicationVersionId,
            homeStadiumId: f.stadiumId,
          })),
          stadiums: [snapshot.stadium],
        }),
        f.versionId,
      ],
    );
    await db.query('INSERT INTO round(id,season_id,number) VALUES($1,$2,1)', [roundId, season]);
    await db.query('INSERT INTO round(id,season_id,number) VALUES($1,$2,2)', [
      secondRoundId,
      season,
    ]);
    await db.query(
      `INSERT INTO match(id,season_id,round_id,home_club_id,away_club_id,approved_draft_item_id,initial_version_id)
      VALUES($1,$2,$3,$4,$5,$6,$7)`,
      [matchId, season, roundId, f.clubs[0].clubId, f.clubs[1].clubId, f.itemId, f.versionId],
    );
    await db.query(
      `INSERT INTO match_schedule_revision(id,season_id,match_id,number,scheduled_at,stadium_id,
      allocation_state,initial_version_id,official_snapshot) VALUES($1,$2,$3,1,$4,$5,'ALLOCATED',$6,$7)`,
      [
        revisionId,
        season,
        matchId,
        '2026-08-20T10:00:00Z',
        f.stadiumId,
        f.versionId,
        JSON.stringify(snapshot),
      ],
    );
    await db.query('UPDATE match SET current_schedule_revision_id=$1 WHERE id=$2', [
      revisionId,
      matchId,
    ]);
    await db.query(
      `INSERT INTO match(id,season_id,round_id,home_club_id,away_club_id,approved_draft_item_id,initial_version_id)
      VALUES($1,$2,$3,$4,$5,$6,$7)`,
      [
        secondMatchId,
        season,
        secondRoundId,
        f.clubs[1].clubId,
        f.clubs[0].clubId,
        secondItemId,
        f.versionId,
      ],
    );
    await db.query(
      `INSERT INTO match_schedule_revision(id,season_id,match_id,number,scheduled_at,stadium_id,
      allocation_state,initial_version_id,official_snapshot) VALUES($1,$2,$3,1,$4,$5,'ALLOCATED',$6,$7)`,
      [
        secondRevisionId,
        season,
        secondMatchId,
        '2026-08-21T10:00:00Z',
        f.stadiumId,
        f.versionId,
        JSON.stringify({
          ...snapshot,
          source: { initialVersionId: f.versionId, approvedDraftItemId: secondItemId },
          homeClub: snapshot.awayClub,
          awayClub: snapshot.homeClub,
        }),
      ],
    );
    return { ...f, roundId, matchId, revisionId, secondMatchId, secondRevisionId, snapshot };
  }

  async function changeVersion(matchId: string, expectedRevisionId: string, action = 'ALLOCATE') {
    const caseId = randomUUID();
    const versionId = randomUUID();
    const itemId = randomUUID();
    await db.query('INSERT INTO schedule_change_case(id,season_id) VALUES($1,$2)', [
      caseId,
      season,
    ]);
    await db.query(
      `INSERT INTO schedule_change_version(id,season_id,case_id,version_number,prepared_by,action)
      VALUES($1,$2,$3,1,$4,$5)`,
      [versionId, season, caseId, actor, action],
    );
    await db.query(
      `INSERT INTO schedule_change_item(id,season_id,change_version_id,match_id,
      expected_schedule_revision_id,expected_match_revision) VALUES($1,$2,$3,$4,$5,1)`,
      [itemId, season, versionId, matchId, expectedRevisionId],
    );
    return { caseId, versionId, itemId };
  }

  it('rejects a Match whose Round disagrees with its approved draft item', async () => {
    const f = await initialStructure();
    const wrongRound = randomUUID();
    await db.query('INSERT INTO round(id,season_id,number) VALUES($1,$2,2)', [wrongRound, season]);
    await rejected(
      `INSERT INTO match(id,season_id,round_id,home_club_id,away_club_id,approved_draft_item_id,initial_version_id)
       VALUES($1,$2,$3,$4,$5,$6,$7)`,
      [
        randomUUID(),
        season,
        wrongRound,
        f.clubs[0].clubId,
        f.clubs[1].clubId,
        f.itemId,
        f.versionId,
      ],
    );
  });

  it('saves an initial version with a same-case work pointer and positive default revisions', async () => {
    const { caseId, versionId } = await initialVersion();
    await db.query('UPDATE schedule_case SET current_draft_version_id=$1 WHERE id=$2', [
      versionId,
      caseId,
    ]);
    const saved = await db.query(
      `SELECT c.revision AS case_revision,v.revision,v.state,v.id
       FROM schedule_case c JOIN schedule_version v ON v.id=c.current_draft_version_id`,
    );
    expect(saved.rows).toEqual([
      { case_revision: '1', revision: '1', state: 'DRAFT', id: versionId },
    ]);
  });

  it('rejects invalid initial identities, revisions, states and non-NFC/overlong reasons', async () => {
    const { caseId, versionId } = await initialVersion();
    await rejected('UPDATE schedule_case SET revision=0 WHERE id=$1', [caseId]);
    await rejected('UPDATE schedule_version SET revision=0 WHERE id=$1', [versionId]);
    await rejected('UPDATE schedule_version SET version_number=0 WHERE id=$1', [versionId]);
    await rejected("UPDATE schedule_version SET state='UNKNOWN' WHERE id=$1", [versionId]);
    for (const text of ['e\u0301', 'x'.repeat(2001), '   ']) {
      await rejected('UPDATE schedule_version SET replacement_reason=$1 WHERE id=$2', [
        text,
        versionId,
      ]);
    }
    await rejected('UPDATE schedule_case SET id=$1 WHERE id=$2', [
      '00000000-0000-1000-8000-000000000001',
      caseId,
    ]);
    await db.query('UPDATE schedule_version SET replacement_reason=$1 WHERE id=$2', [
      '🦉'.repeat(2000),
      versionId,
    ]);
  });

  it('keeps one active initial version, immutable submitted content and retained editors/history', async () => {
    const { caseId, versionId } = await initialVersion();
    const insertSuccessor = `INSERT INTO schedule_version(id,season_id,case_id,version_number,prepared_by,predecessor_version_id)
       VALUES($1,$2,$3,2,$4,$5)`;
    await rejected(insertSuccessor, [randomUUID(), season, caseId, actor, versionId], '23505');
    expect(
      (
        await db.query('SELECT account_id FROM schedule_version_editor WHERE version_id=$1', [
          versionId,
        ])
      ).rows,
    ).toEqual([{ account_id: actor }]);
    await db.query(
      `UPDATE schedule_version SET state='PENDING',submitted_at=now(),algorithm_version='CIRCLE_V1'
       WHERE id=$1`,
      [versionId],
    );
    await rejected(insertSuccessor, [randomUUID(), season, caseId, actor, versionId], '23505');
    await rejected('UPDATE schedule_version SET input_order_snapshot=$1 WHERE id=$2', [
      '[]',
      versionId,
    ]);
    await rejected('DELETE FROM schedule_version_editor WHERE version_id=$1', [versionId]);
    await rejected('DELETE FROM schedule_version WHERE id=$1', [versionId]);
    await db.query("UPDATE schedule_version SET state='WITHDRAWN' WHERE id=$1", [versionId]);
    await rejected("UPDATE schedule_version SET state='DRAFT' WHERE id=$1", [versionId]);
    await db.query(insertSuccessor, [randomUUID(), season, caseId, actor, versionId]);
  });

  it('binds participation, directed fixtures and pointers to their exact season/case/version', async () => {
    const f = await initialStructure();
    expect(
      (
        await db.query('SELECT scheduled_at,stadium_id FROM schedule_draft_item WHERE id=$1', [
          f.itemId,
        ])
      ).rows,
    ).toEqual([{ scheduled_at: null, stadium_id: null }]);
    await rejected(
      'INSERT INTO schedule_case(id,season_id) VALUES($1,$2)',
      [randomUUID(), season],
      '23505',
    );
    await rejected(
      'UPDATE schedule_case SET current_draft_version_id=$1 WHERE id=$2',
      [randomUUID(), f.caseId],
      '23503',
    );
    await rejected('INSERT INTO round(id,season_id,number) VALUES($1,$2,39)', [
      randomUUID(),
      season,
    ]);
    const otherSeason = randomUUID();
    await db.query(
      `INSERT INTO season(id,code,name,competition_name,start_date,end_date)
      VALUES($1,'OTHER','Mùa khác','Test','2027-08-01','2028-05-31')`,
      [otherSeason],
    );
    const otherCase = randomUUID();
    const otherVersion = randomUUID();
    await db.query('INSERT INTO schedule_case(id,season_id) VALUES($1,$2)', [
      otherCase,
      otherSeason,
    ]);
    await db.query(
      `INSERT INTO schedule_version(id,season_id,case_id,version_number,prepared_by)
      VALUES($1,$2,$3,1,$4)`,
      [otherVersion, otherSeason, otherCase, actor],
    );
    await rejected(
      'UPDATE schedule_case SET current_approved_version_id=$1 WHERE id=$2',
      [otherVersion, f.caseId],
      '23503',
    );
    await rejected(
      `INSERT INTO schedule_version(id,season_id,case_id,version_number,prepared_by,state,submitted_at)
      VALUES($1,$2,$3,2,$4,'WITHDRAWN',now())`,
      [randomUUID(), otherSeason, f.caseId, actor],
      '23503',
    );
    const insertBasis = `INSERT INTO schedule_version_participation_basis(id,season_id,schedule_version_id,club_id,
      club_application_id,approved_application_version_id,home_stadium_id) VALUES($1,$2,$3,$4,$5,$6,$7)`;
    await rejected(
      insertBasis,
      [
        randomUUID(),
        otherSeason,
        otherVersion,
        f.clubs[0].clubId,
        f.clubs[1].applicationId,
        f.clubs[1].applicationVersionId,
        f.stadiumId,
      ],
      '23503',
    );
    await rejected(
      insertBasis,
      [
        randomUUID(),
        otherSeason,
        otherVersion,
        f.clubs[0].clubId,
        f.clubs[0].applicationId,
        f.clubs[1].applicationVersionId,
        f.stadiumId,
      ],
      '23503',
    );
    const insertItem = `INSERT INTO schedule_draft_item(id,season_id,schedule_version_id,round_number,home_club_id,away_club_id)
      VALUES($1,$2,$3,$4,$5,$6)`;
    await rejected(
      insertItem,
      [randomUUID(), season, f.versionId, 1, f.clubs[0].clubId, f.clubs[1].clubId],
      '23505',
    );
    await rejected(insertItem, [
      randomUUID(),
      season,
      f.versionId,
      1,
      f.clubs[0].clubId,
      f.clubs[0].clubId,
    ]);
    await rejected(
      insertItem,
      [randomUUID(), otherSeason, otherVersion, 1, f.clubs[0].clubId, f.clubs[1].clubId],
      '23503',
    );
    await rejected('DELETE FROM stadium WHERE id=$1', [f.stadiumId]);
    await rejected('DELETE FROM club WHERE id=$1', [f.clubs[0].clubId]);
    await rejected('DELETE FROM season WHERE id=$1', [season], '23503');
  });

  it('retains generated structure and locks allocations/basis once submitted', async () => {
    const f = await initialStructure();
    await db.query('UPDATE schedule_draft_item SET scheduled_at=$1,stadium_id=$2 WHERE id=$3', [
      '2026-08-20T10:00:00Z',
      f.stadiumId,
      f.itemId,
    ]);
    await rejected('UPDATE schedule_draft_item SET round_number=2 WHERE id=$1', [f.itemId]);
    await db.query("UPDATE schedule_version SET state='PENDING',submitted_at=now() WHERE id=$1", [
      f.versionId,
    ]);
    await rejected('UPDATE schedule_draft_item SET scheduled_at=NULL WHERE id=$1', [f.itemId]);
    await rejected('DELETE FROM schedule_draft_item WHERE id=$1', [f.itemId]);
    await rejected('DELETE FROM schedule_version_participation_basis WHERE id=$1', [
      f.clubs[0].basisId,
    ]);
  });

  it('requires submitted/decision envelopes and schema-versioned approval snapshots', async () => {
    const { versionId } = await initialVersion();
    await rejected("UPDATE schedule_version SET state='PENDING' WHERE id=$1", [versionId]);
    await rejected('UPDATE schedule_version SET decided_by=$1 WHERE id=$2', [actor, versionId]);
    await db.query("UPDATE schedule_version SET state='PENDING',submitted_at=now() WHERE id=$1", [
      versionId,
    ]);
    await rejected(
      "UPDATE schedule_version SET state='RETURNED',decided_by=$1,decided_at=now() WHERE id=$2",
      [actor, versionId],
    );
    await rejected(
      "UPDATE schedule_version SET state='APPROVED',decided_by=$1,decided_at=now(),official_snapshot='{}' WHERE id=$2",
      [actor, versionId],
    );
    await rejected(
      `UPDATE schedule_version SET state='APPROVED',decided_by=$1,decided_at=now(),
       official_snapshot='{"schemaVersion":1}' WHERE id=$2`,
      [actor, versionId],
    );
    await db.query(
      `UPDATE schedule_version SET state='RETURNED',decided_by=$1,decided_at=now(),
      decision_reason='Cần sửa lịch thi đấu' WHERE id=$2`,
      [actor, versionId],
    );
    await rejected('UPDATE schedule_version SET decision_reason=$1 WHERE id=$2', [
      'Sửa lại',
      versionId,
    ]);
  });

  it('stores stable Match identity separately from its approved current allocation and descriptors', async () => {
    const f = await publishedMatch();
    const current = await db.query(
      `SELECT m.state,m.revision,r.number,r.allocation_state,r.official_snapshot
      FROM match m JOIN match_schedule_revision r ON r.id=m.current_schedule_revision_id WHERE m.id=$1`,
      [f.matchId],
    );
    expect(current.rows).toEqual([
      {
        state: 'NOT_STARTED',
        revision: '1',
        number: 1,
        allocation_state: 'ALLOCATED',
        official_snapshot: f.snapshot,
      },
    ]);
    expect(f.matchId).not.toBe(f.itemId);
    await db.query("UPDATE stadium SET name='Tên sân hiện tại' WHERE id=$1", [f.stadiumId]);
    expect(
      (
        await db.query('SELECT official_snapshot FROM match_schedule_revision WHERE id=$1', [
          f.revisionId,
        ])
      ).rows[0].official_snapshot,
    ).toEqual(f.snapshot);
  });

  it('requires exactly one correct revision origin, complete allocated fields and immutable revision history', async () => {
    const f = await publishedMatch();
    const insert = `INSERT INTO match_schedule_revision(id,season_id,match_id,number,scheduled_at,stadium_id,
      allocation_state,initial_version_id,change_version_id,official_snapshot) VALUES($1,$2,$3,2,$4,$5,$6,$7,$8,$9)`;
    const values = [
      randomUUID(),
      season,
      f.matchId,
      '2026-08-22T10:00:00Z',
      f.stadiumId,
      'ALLOCATED',
      f.versionId,
      null,
      JSON.stringify(f.snapshot),
    ];
    const changed = (index: number, value: string | null) =>
      values.map((entry, position) => (position === index ? value : entry));
    await rejected(insert, changed(6, null));
    await rejected(insert, changed(3, null));
    await rejected(insert, changed(4, null));
    await rejected(insert, changed(5, 'UNKNOWN'));
    await rejected(insert, changed(8, '{}'));
    await rejected(
      'UPDATE match SET current_schedule_revision_id=$1 WHERE id=$2',
      [f.secondRevisionId, f.matchId],
      '23503',
    );
    const c = await changeVersion(f.matchId, f.revisionId);
    await rejected(insert, changed(7, c.versionId));
    await rejected(insert, changed(6, randomUUID()), '23503');
    await rejected('UPDATE match_schedule_revision SET official_snapshot=$1 WHERE id=$2', [
      '{}',
      f.revisionId,
    ]);
    await rejected('DELETE FROM match_schedule_revision WHERE id=$1', [f.revisionId]);
    await rejected('UPDATE match SET home_club_id=away_club_id WHERE id=$1', [f.matchId]);
  });

  it('allows competing cases for a Match while excluding DRAFT and PENDING siblings in one case', async () => {
    const f = await publishedMatch();
    const first = await changeVersion(f.matchId, f.revisionId);
    const second = await changeVersion(f.matchId, f.revisionId);
    const sibling = `INSERT INTO schedule_change_version(id,season_id,case_id,version_number,prepared_by,action)
      VALUES($1,$2,$3,2,$4,'ALLOCATE')`;
    await rejected(sibling, [randomUUID(), season, first.caseId, actor], '23505');
    await rejected("UPDATE schedule_change_version SET action='MIXED' WHERE id=$1", [
      first.versionId,
    ]);
    await rejected('UPDATE schedule_change_version SET revision=0 WHERE id=$1', [first.versionId]);
    await rejected('UPDATE schedule_change_item SET expected_match_revision=0 WHERE id=$1', [
      first.itemId,
    ]);
    await rejected(
      'UPDATE schedule_change_item SET expected_schedule_revision_id=$1 WHERE id=$2',
      [f.secondRevisionId, first.itemId],
      '23503',
    );
    await db.query('UPDATE schedule_change_item SET proposed_at=$1,proposed_stadium_id=$2', [
      '2026-08-25T10:00:00Z',
      f.stadiumId,
    ]);
    await db.query(
      `UPDATE schedule_change_version SET reason='Điều chỉnh lịch',state='PENDING',submitted_at=now()
      WHERE id IN ($1,$2)`,
      [first.versionId, second.versionId],
    );
    expect(
      (
        await db.query(
          "SELECT count(*)::int AS total FROM schedule_change_version WHERE state='PENDING'",
        )
      ).rows,
    ).toEqual([{ total: 2 }]);
    await rejected(sibling, [randomUUID(), season, first.caseId, actor], '23505');
    await rejected('UPDATE schedule_change_item SET proposed_at=NULL WHERE id=$1', [first.itemId]);
    await rejected('UPDATE schedule_change_version SET supporting_basis=$1 WHERE id=$2', [
      'Nội dung khác',
      first.versionId,
    ]);
    await rejected('DELETE FROM schedule_change_version_editor WHERE version_id=$1', [
      first.versionId,
    ]);
    await db.query("UPDATE schedule_change_version SET state='WITHDRAWN' WHERE id=$1", [
      first.versionId,
    ]);
    await db.query(sibling, [randomUUID(), season, first.caseId, actor]);
  });

  it('stores restricted decision evidence separately, bound to the decided version/item and retained unchanged', async () => {
    const f = await publishedMatch();
    const c = await changeVersion(f.matchId, f.revisionId, 'POSTPONE');
    await rejected('UPDATE schedule_change_item SET proposed_stadium_id=$1 WHERE id=$2', [
      f.stadiumId,
      c.itemId,
    ]);
    for (const text of ['e\u0301', 'x'.repeat(2001), '   ']) {
      await rejected('UPDATE schedule_change_version SET reason=$1 WHERE id=$2', [
        text,
        c.versionId,
      ]);
      await rejected('UPDATE schedule_change_version SET supporting_basis=$1 WHERE id=$2', [
        text,
        c.versionId,
      ]);
    }
    const insert = `INSERT INTO schedule_change_decision_evidence(id,version_id,match_id,approver_id,checked_at,summary,reference)
      VALUES($1,$2,$3,$4,now(),$5,$6)`;
    await rejected(insert, [
      randomUUID(),
      c.versionId,
      f.matchId,
      actor,
      'Đã xác minh chưa thi đấu',
      null,
    ]);
    await db.query(
      `UPDATE schedule_change_version SET state='PENDING',submitted_at=now(),reason='Hoãn trận'
      WHERE id=$1`,
      [c.versionId],
    );
    await db.query(
      `UPDATE schedule_change_version SET state='APPROVED',decided_at=now(),decided_by=$1
      WHERE id=$2`,
      [actor, c.versionId],
    );
    await rejected(
      insert,
      [randomUUID(), c.versionId, f.secondMatchId, actor, 'Đã xác minh chưa thi đấu', null],
      '23503',
    );
    for (const summary of ['e\u0301', 'x'.repeat(2001), '   '])
      await rejected(insert, [randomUUID(), c.versionId, f.matchId, actor, summary, null]);
    await rejected(insert, [
      randomUUID(),
      c.versionId,
      f.matchId,
      actor,
      'Đã xác minh',
      '🦉'.repeat(501),
    ]);
    const evidenceId = randomUUID();
    await db.query(insert, [
      evidenceId,
      c.versionId,
      f.matchId,
      actor,
      '🦉'.repeat(2000),
      '🦉'.repeat(500),
    ]);
    await rejected(
      insert,
      [randomUUID(), c.versionId, f.matchId, actor, 'Đã xác minh', null],
      '23505',
    );
    await rejected('UPDATE schedule_change_decision_evidence SET summary=$1 WHERE id=$2', [
      'Khác',
      evidenceId,
    ]);
    await rejected('DELETE FROM schedule_change_decision_evidence WHERE id=$1', [evidenceId]);
    expect(
      (
        await db.query('SELECT supporting_basis FROM schedule_change_version WHERE id=$1', [
          c.versionId,
        ])
      ).rows,
    ).toEqual([{ supporting_basis: null }]);
  });

  it('cannot turn allocated Draft items into a postponement by changing the parent action', async () => {
    const f = await publishedMatch();
    const c = await changeVersion(f.matchId, f.revisionId);
    await db.query(
      'UPDATE schedule_change_item SET proposed_at=$1,proposed_stadium_id=$2 WHERE id=$3',
      ['2026-08-25T10:00:00Z', f.stadiumId, c.itemId],
    );
    await rejected("UPDATE schedule_change_version SET action='POSTPONE' WHERE id=$1", [
      c.versionId,
    ]);
  });

  it('rejects incomplete, non-NFC or private descriptor snapshots at the revision seam', async () => {
    const f = await publishedMatch();
    const insert = `INSERT INTO match_schedule_revision(id,season_id,match_id,number,scheduled_at,stadium_id,
      allocation_state,initial_version_id,official_snapshot) VALUES($1,$2,$3,2,$4,$5,'ALLOCATED',$6,$7)`;
    for (const snapshot of [
      { schemaVersion: 1 },
      { ...f.snapshot, homeClub: null },
      { ...f.snapshot, stadium: { ...f.snapshot.stadium, name: 'e\u0301' } },
      { ...f.snapshot, privateEvidence: 'Must not be retained in public descriptors' },
    ]) {
      await rejected(insert, [
        randomUUID(),
        season,
        f.matchId,
        '2026-08-25T10:00:00Z',
        f.stadiumId,
        f.versionId,
        JSON.stringify(snapshot),
      ]);
    }
  });

  it('rolls back revision, current pointer, Match state and decision evidence together after a fault', async () => {
    const f = await publishedMatch();
    const c = await changeVersion(f.matchId, f.revisionId, 'POSTPONE');
    await db.query(
      `UPDATE schedule_change_version SET state='PENDING',submitted_at=now(),reason='Hoãn trận'
      WHERE id=$1`,
      [c.versionId],
    );
    await db.query('SAVEPOINT approval');
    await db.query(
      `UPDATE schedule_change_version SET state='APPROVED',decided_at=now(),decided_by=$1
      WHERE id=$2`,
      [actor, c.versionId],
    );
    const releasedId = randomUUID();
    await db.query(
      `INSERT INTO match_schedule_revision(id,season_id,match_id,number,scheduled_at,stadium_id,
      allocation_state,change_version_id,official_snapshot) VALUES($1,$2,$3,2,$4,$5,'RELEASED',$6,$7)`,
      [
        releasedId,
        season,
        f.matchId,
        '2026-08-20T10:00:00Z',
        f.stadiumId,
        c.versionId,
        JSON.stringify({
          ...f.snapshot,
          source: { ...f.snapshot.source, changeVersionId: c.versionId },
        }),
      ],
    );
    await db.query(
      "UPDATE match SET state='POSTPONED',current_schedule_revision_id=$1,revision=revision+1 WHERE id=$2",
      [releasedId, f.matchId],
    );
    await db.query(
      `INSERT INTO schedule_change_decision_evidence(id,version_id,match_id,approver_id,checked_at,summary)
      VALUES($1,$2,$3,$4,now(),'Đã xác minh chưa thi đấu')`,
      [randomUUID(), c.versionId, f.matchId, actor],
    );
    await expect(db.query('SELECT 1/0')).rejects.toMatchObject({ code: '22012' });
    await db.query('ROLLBACK TO SAVEPOINT approval');
    expect(
      (
        await db.query(
          'SELECT state,current_schedule_revision_id,revision FROM match WHERE id=$1',
          [f.matchId],
        )
      ).rows,
    ).toEqual([
      { state: 'NOT_STARTED', current_schedule_revision_id: f.revisionId, revision: '1' },
    ]);
    expect(
      (await db.query('SELECT id FROM match_schedule_revision WHERE id=$1', [releasedId])).rows,
    ).toEqual([]);
    expect(
      (
        await db.query('SELECT id FROM schedule_change_decision_evidence WHERE version_id=$1', [
          c.versionId,
        ])
      ).rows,
    ).toEqual([]);
    expect(
      (await db.query('SELECT state FROM schedule_change_version WHERE id=$1', [c.versionId])).rows,
    ).toEqual([{ state: 'PENDING' }]);
  });

  it('round-trips generated Prisma relations/UUID v4 defaults and rolls back a failed client transaction', async () => {
    const client = new PrismaClient({
      adapter: new PrismaPg(
        {
          connectionString: process.env.TEST_DATABASE_URL,
          options: `-c search_path=${schema},public`,
        },
        { schema },
      ),
    });
    let createdCaseId: string | undefined;
    try {
      await expect(
        client.$transaction(async (tx) => {
          const account = await tx.account.create({
            data: {
              personnelCode: 'PRISMA_SCHEDULE',
              username: 'prisma.schedule',
              fullName: 'Nhân viên kiểm thử',
              passwordHash: '$argon2id$v=19$m=19456,t=2,p=1$fixture$fixture',
              mustChangePassword: true,
            },
          });
          const season = await tx.season.create({
            data: {
              id: randomUUID(),
              code: 'PRISMA_SCHEDULE',
              name: 'Mùa giải kiểm thử',
              competitionName: 'Test',
              startDate: new Date('2026-08-01'),
              endDate: new Date('2027-05-31'),
            },
          });
          const schedule = await tx.scheduleCase.create({ data: { seasonId: season.id } });
          createdCaseId = schedule.id;
          const version = await tx.scheduleVersion.create({
            data: {
              seasonId: season.id,
              caseId: schedule.id,
              versionNumber: 1,
              preparedBy: account.id,
            },
          });
          await tx.scheduleCase.update({
            where: { id: schedule.id },
            data: { currentDraftVersionId: version.id },
          });
          const reloaded = await tx.scheduleCase.findUniqueOrThrow({
            where: { id: schedule.id },
            include: { currentDraftVersion: { include: { editors: true } } },
          });
          expect(reloaded.id).toMatch(
            /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
          );
          expect(reloaded.revision).toBe(1n);
          expect(reloaded.currentDraftVersion?.editors.map((editor) => editor.accountId)).toEqual([
            account.id,
          ]);
          throw new Error('Injected client rollback');
        }),
      ).rejects.toThrow('Injected client rollback');
      expect(await client.scheduleCase.findUnique({ where: { id: createdCaseId } })).toBeNull();
    } finally {
      await client.$disconnect();
    }
  });
  it('serializes all Scheduling child writes behind submission and rechecks the committed state', async () => {
    const f = await publishedMatch();
    const versionId = randomUUID();
    const itemId = randomUUID();
    await db.query(
      `INSERT INTO schedule_version(id,season_id,case_id,version_number,prepared_by)
      VALUES($1,$2,$3,2,$4)`,
      [versionId, season, f.caseId, actor],
    );
    await db.query(
      `INSERT INTO schedule_version_participation_basis(id,season_id,schedule_version_id,
      club_id,club_application_id,approved_application_version_id,home_stadium_id)
      SELECT gen_random_uuid(),season_id,$1,club_id,club_application_id,approved_application_version_id,home_stadium_id
      FROM schedule_version_participation_basis WHERE schedule_version_id=$2`,
      [versionId, f.versionId],
    );
    await db.query(
      `INSERT INTO schedule_draft_item(id,season_id,schedule_version_id,round_number,home_club_id,away_club_id)
      VALUES($1,$2,$3,1,$4,$5)`,
      [itemId, season, versionId, f.clubs[0].clubId, f.clubs[1].clubId],
    );
    const clubId = randomUUID(),
      applicationId = randomUUID(),
      applicationVersionId = randomUUID();
    await db.query(
      `INSERT INTO club(id,code,name,abbreviation) VALUES($1,'RACE_THIRD','Race third club','RTC')`,
      [clubId],
    );
    await db.query('INSERT INTO club_application(id,season_id,club_id) VALUES($1,$2,$3)', [
      applicationId,
      season,
      clubId,
    ]);
    await db.query(
      `INSERT INTO club_application_version(id,season_id,case_id,version_number,prepared_by,home_stadium_id)
      VALUES($1,$2,$3,1,$4,$5)`,
      [applicationVersionId, season, applicationId, actor, f.stadiumId],
    );
    const change = await changeVersion(f.matchId, f.revisionId);
    await db.query('COMMIT');
    const observer = new Pool({
      connectionString: assertIsolatedTarget(process.env.TEST_DATABASE_URL ?? ''),
    });
    const clients: PoolClient[] = [];
    let outcomes: Promise<{ code: string | null }>[] = [];
    let failed = false;
    let blockerIndex = 0;
    const cleanup: unknown[] = [];
    try {
      for (let index = 0; index < 4; index++) {
        const client = await observer.connect();
        clients.push(client);
        await client.query(`SET search_path TO "${schema}", public`);
        await client.query("SET statement_timeout='5s'");
        await client.query('BEGIN');
      }
      const submitter = clients[0];
      await submitter.query(
        `UPDATE schedule_change_version SET state='PENDING',submitted_at=now(),reason='Race submission' WHERE id=$1`,
        [change.versionId],
      );
      await submitter.query(
        `UPDATE schedule_version SET state='PENDING',submitted_at=now() WHERE id=$1`,
        [versionId],
      );
      const parentPid = (await submitter.query('SELECT pg_backend_pid() AS pid')).rows[0]
        .pid as number;
      const childPids: number[] = [];
      for (const client of clients.slice(1))
        childPids.push(
          (await client.query('SELECT pg_backend_pid() AS pid')).rows[0].pid as number,
        );
      let finished = 0;
      const statements = [
        {
          text: 'UPDATE schedule_draft_item SET scheduled_at=$1 WHERE id=$2',
          values: ['2026-08-25T10:00:00Z', itemId],
        },
        {
          text: `INSERT INTO schedule_version_participation_basis(id,season_id,schedule_version_id,club_id,
          club_application_id,approved_application_version_id,home_stadium_id) VALUES($1,$2,$3,$4,$5,$6,$7)`,
          values: [
            randomUUID(),
            season,
            versionId,
            clubId,
            applicationId,
            applicationVersionId,
            f.stadiumId,
          ],
        },
        {
          text: 'UPDATE schedule_change_item SET proposed_at=$1 WHERE id=$2',
          values: ['2026-08-25T10:00:00Z', change.itemId],
        },
      ];
      outcomes = statements.map((statement, index) =>
        clients[index + 1].query(statement).then(
          () => {
            finished++;
            return { code: null };
          },
          (error: unknown) => {
            finished++;
            return { code: (error as { code: string }).code };
          },
        ),
      );
      const deadline = Date.now() + 4000;
      let allBlocked = false;
      while (Date.now() < deadline) {
        if (finished)
          throw new Error('A child write completed before the submitting parent committed.');
        const observed = await observer.query(
          `SELECT count(*)::int AS total,
          bool_and($1=ANY(pg_blocking_pids(pid))) AS blocked FROM pg_stat_activity WHERE pid=ANY($2::int[])`,
          [parentPid, childPids],
        );
        if (observed.rows[0].total === 3 && observed.rows[0].blocked) {
          allBlocked = true;
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      expect(allBlocked).toBe(true);
      await submitter.query('COMMIT');
      expect(await Promise.all(outcomes)).toEqual([
        { code: '23514' },
        { code: '23514' },
        { code: '23514' },
      ]);
      // A FK wait must not turn an invisible, newly submitted parent into permission to append.
      await db.query("UPDATE schedule_version SET state='WITHDRAWN' WHERE id=$1", [versionId]);
      const hiddenVersionId = randomUUID();
      await submitter.query('BEGIN');
      await submitter.query(
        `INSERT INTO schedule_version(id,season_id,case_id,version_number,prepared_by,state,submitted_at)
        VALUES($1,$2,$3,3,$4,'PENDING',now())`,
        [hiddenVersionId, season, f.caseId, actor],
      );
      await clients[1].query('ROLLBACK');
      await clients[1].query('BEGIN');
      let hiddenCompleted = false;
      const hiddenOutcome = clients[1]
        .query(
          `INSERT INTO schedule_version_participation_basis(id,season_id,schedule_version_id,
        club_id,club_application_id,approved_application_version_id,home_stadium_id) VALUES($1,$2,$3,$4,$5,$6,$7)`,
          [
            randomUUID(),
            season,
            hiddenVersionId,
            f.clubs[0].clubId,
            f.clubs[0].applicationId,
            f.clubs[0].applicationVersionId,
            f.stadiumId,
          ],
        )
        .then(
          () => {
            hiddenCompleted = true;
            return { code: null };
          },
          (error: unknown) => {
            hiddenCompleted = true;
            return { code: (error as { code: string }).code };
          },
        );
      outcomes.push(hiddenOutcome);
      const hiddenDeadline = Date.now() + 4000;
      let observedHidden = false;
      while (Date.now() < hiddenDeadline) {
        if (hiddenCompleted) {
          observedHidden = true;
          break;
        }
        const blocked = await observer.query('SELECT $1=ANY(pg_blocking_pids($2)) AS blocked', [
          parentPid,
          childPids[0],
        ]);
        if (blocked.rows[0].blocked) {
          observedHidden = true;
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      expect(observedHidden).toBe(true);
      await submitter.query('COMMIT');
      expect(await hiddenOutcome).toEqual({ code: '23503' });
      // Reverse order: an edit that owns the parent share lock finishes before submission.
      await db.query("UPDATE schedule_change_version SET state='WITHDRAWN' WHERE id=$1", [
        change.versionId,
      ]);
      const editFirstVersion = randomUUID(),
        editFirstItem = randomUUID();
      await db.query(
        `INSERT INTO schedule_change_version(id,season_id,case_id,version_number,prepared_by,action)
        VALUES($1,$2,$3,2,$4,'ALLOCATE')`,
        [editFirstVersion, season, change.caseId, actor],
      );
      await db.query(
        `INSERT INTO schedule_change_item(id,season_id,change_version_id,match_id,expected_schedule_revision_id,expected_match_revision)
        VALUES($1,$2,$3,$4,$5,1)`,
        [editFirstItem, season, editFirstVersion, f.matchId, f.revisionId],
      );
      await clients[1].query('ROLLBACK');
      await clients[1].query('BEGIN');
      await clients[1].query(
        'UPDATE schedule_change_item SET proposed_at=$1,proposed_stadium_id=$2 WHERE id=$3',
        ['2026-08-26T10:00:00Z', f.stadiumId, editFirstItem],
      );
      blockerIndex = 1;
      await submitter.query('BEGIN');
      let parentFinished = false;
      const parentOutcome = submitter
        .query(
          `UPDATE schedule_change_version SET state='PENDING',submitted_at=now(),reason='Edit first' WHERE id=$1`,
          [editFirstVersion],
        )
        .then(
          () => {
            parentFinished = true;
            return { code: null };
          },
          (error: unknown) => {
            parentFinished = true;
            return { code: (error as { code: string }).code };
          },
        );
      outcomes.push(parentOutcome);
      const editDeadline = Date.now() + 4000;
      let submissionBlocked = false;
      while (Date.now() < editDeadline) {
        if (parentFinished) throw new Error('Submission overtook an uncommitted child edit.');
        const blocked = await observer.query('SELECT $1=ANY(pg_blocking_pids($2)) AS blocked', [
          childPids[0],
          parentPid,
        ]);
        if (blocked.rows[0].blocked) {
          submissionBlocked = true;
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      expect(submissionBlocked).toBe(true);
      await clients[1].query('COMMIT');
      expect(await parentOutcome).toEqual({ code: null });
      await submitter.query('COMMIT');
      expect(
        (
          await db.query('SELECT proposed_at FROM schedule_change_item WHERE id=$1', [
            editFirstItem,
          ])
        ).rows[0].proposed_at,
      ).toEqual(new Date('2026-08-26T10:00:00Z'));
    } catch (error) {
      failed = true;
      throw error;
    } finally {
      // Unblock children before awaiting them, even when an assertion/setup step failed.
      if (clients[blockerIndex])
        try {
          await clients[blockerIndex].query('ROLLBACK');
        } catch (error) {
          cleanup.push(error);
        }
      await Promise.allSettled(outcomes);
      for (const client of clients) {
        let discard = false;
        try {
          await client.query('ROLLBACK');
        } catch (error) {
          discard = true;
          cleanup.push(error);
        } finally {
          client.release(discard);
        }
      }
      try {
        await observer.end();
      } catch (error) {
        cleanup.push(error);
      }
    }
    if (!failed && cleanup.length)
      throw new AggregateError(cleanup, 'PostgreSQL test cleanup failed');
  });
});
