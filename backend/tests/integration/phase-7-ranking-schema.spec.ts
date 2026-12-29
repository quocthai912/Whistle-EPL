import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { confirmPhase5Report } from '../fixtures/phase-5-schema';
import { rankingHttp } from './phase-7-ranking-http';
import { reportSuite } from './phase-7-suite';

reportSuite('UC22 PostgreSQL ranking invariants', () => {
  const h = rankingHttp();
  test('only complete scoped orders can commit, decisions and comparisons retain exact references', async () => {
    const { accounts, seasons } = h.seed;
    const { seasonId, matches } = seasons[1];
    // Seed the correction before the synthetic order so UC19 cannot also create our recheck.
    const correction = await h.correct(0, 2);
    const [a, b, c] = [
      matches[0].home.clubId,
      matches[0].away.clubId,
      matches[1].home.clubId,
    ].sort();
    const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
    const db = await pool.connect();
    const sql = (query: string, ...values: unknown[]) => db.query(query, values);
    async function reject(code: string, attempt: () => Promise<unknown>) {
      await sql('SAVEPOINT invalid');
      await expect(attempt()).rejects.toMatchObject({ code });
      await sql('ROLLBACK TO invalid');
    }
    try {
      await sql('BEGIN');
      const scope = randomUUID(),
        parent = randomUUID(),
        v = randomUUID();
      const obligation = (clubs: string[]) =>
        sql(
          "INSERT INTO ranking_obligation(id,season_id,club_ids,positions,stakes) VALUES($1,$2,$3,ARRAY[1,2],ARRAY['CHAMPION'])",
          scope,
          seasonId,
          clubs,
        );
      await reject('23514', () => obligation([b, a]));
      await obligation([a, b]);
      const open = (season: string) =>
        sql(
          'INSERT INTO ranking_resolution_case(id,season_id,obligation_id) VALUES($1,$2,$3)',
          randomUUID(),
          season,
          scope,
        );
      await reject('23503', () => open(seasons[0].seasonId));
      await sql(
        'INSERT INTO ranking_resolution_case(id,season_id,obligation_id) VALUES($1,$2,$3)',
        parent,
        seasonId,
        scope,
      );
      await reject('23505', () => open(seasonId));
      const order = (summary: string, ref: string) =>
        sql(
          `INSERT INTO ranking_resolution_version(id,season_id,case_id,version_number,prepared_by,kind,evidence_mode,played_on,playoff_summary,original_reference,basis_statistics_revision,source_snapshot,sporting_basis)
 VALUES($1,$2,$3,1,$4,'ORDER','FRESH',CURRENT_DATE,$5,$6,1,'{}','{}')`,
          v,
          seasonId,
          parent,
          accounts.manager,
          summary,
          ref,
        );
      await reject('23514', () => order('x'.repeat(2001), 'BB'));
      await reject('23514', () => order('OK', 'x'.repeat(501)));
      await order('x'.repeat(2000), 'x'.repeat(500));
      await sql(
        'INSERT INTO ranking_resolution_version_editor(version_id,account_id) VALUES($1,$2),($1,$3)',
        v,
        accounts.manager,
        accounts.other,
      );
      const assign = (id: string, club: string, pos: number, rank: number) =>
        sql(
          'INSERT INTO ranking_resolution_club(season_id,resolution_version_id,club_id,affected_position,resolved_order) VALUES($1,$2,$3,$4,$5)',
          seasonId,
          id,
          club,
          pos,
          rank,
        );
      await reject('23514', () => assign(v, a, 1, 2));
      await assign(v, a, 2, 2);
      await reject('23505', () => assign(v, a, 1, 1));
      await reject('23505', () => assign(v, b, 2, 2));
      await reject('23514', () => sql('SET CONSTRAINTS ALL IMMEDIATE'));
      await reject('23514', () => assign(v, c, 1, 1));
      await reject('23514', () => assign(v, b, 3, 1));
      await assign(v, b, 1, 1);
      await sql('SET CONSTRAINTS ALL IMMEDIATE');
      await reject('23514', () =>
        sql(
          'UPDATE ranking_resolution_case SET current_approved_version_id=$1 WHERE id=$2',
          v,
          parent,
        ),
      );
      await sql(
        "UPDATE ranking_resolution_version SET state='SUBMITTED',submitted_at=now() WHERE id=$1",
        v,
      );
      const approve = (actor: string) =>
        sql(
          "UPDATE ranking_resolution_version SET state='APPROVED',decided_at=now(),decided_by=$1 WHERE id=$2",
          actor,
          v,
        );
      await reject('23514', () => approve(accounts.other));
      await approve(accounts.reviewer);
      await reject('23514', () =>
        sql("UPDATE ranking_resolution_version SET original_reference='changed' WHERE id=$1", v),
      );
      await sql(
        'UPDATE ranking_resolution_case SET current_approved_version_id=$1 WHERE id=$2',
        v,
        parent,
      );
      await sql('COMMIT');
      const check = randomUUID(),
        disposition = randomUUID();
      await sql('BEGIN');
      await sql('SAVEPOINT evidence');
      const reused = randomUUID();
      const reuse = (finding = 'Same scope') =>
        sql(
          `INSERT INTO ranking_resolution_version(id,season_id,case_id,version_number,prepared_by,
            predecessor_version_id,prior_decision_version_id,original_evidence_version_id,kind,
            evidence_mode,played_on,playoff_summary,original_reference,reason,applicability_finding,
            basis_differences,basis_statistics_revision,source_snapshot,sporting_basis)
           SELECT $1,season_id,case_id,2,prepared_by,id,id,id,'ORDER','REUSE',played_on,
             playoff_summary,original_reference,'Recheck',$3,'{}',2,'{}','{}'
           FROM ranking_resolution_version WHERE id=$2`,
          reused,
          v,
          finding,
        );
      await reject('23514', () => reuse('x'.repeat(2001)));
      await reuse();
      await sql(
        'INSERT INTO ranking_resolution_version_editor(version_id,account_id) VALUES($1,$2)',
        reused,
        accounts.manager,
      );
      await assign(reused, a, 1, 1);
      await assign(reused, b, 2, 2);
      await reject('23514', () => sql('SET CONSTRAINTS ALL IMMEDIATE'));
      await sql('ROLLBACK TO evidence');
      await sql(
        "INSERT INTO ranking_evidence_cancellation(version_id,actor_id,reason) VALUES($1,$2,'Cancelled')",
        v,
        accounts.reviewer,
      );
      await reject('23514', reuse);
      await sql('ROLLBACK TO evidence');
      await sql(
        `INSERT INTO ranking_recheck(id,season_id,approved_version_id,correction_version_id,old_references,new_references,before_facts,after_facts,outcome,actor_id)
 VALUES($1,$2,$3,$4,'{"revision":1}','{"revision":2}','{"score":1}','{"score":2}','NEEDS_REVIEW',$5)`,
        check,
        seasonId,
        v,
        correction,
        accounts.reviewer,
      );
      await reject('23514', () => sql('DELETE FROM ranking_recheck WHERE id=$1', check));
      await sql(
        "UPDATE ranking_resolution_case SET current_approved_version_id=NULL,review_status='NEEDS_REVIEW' WHERE id=$1",
        parent,
      );
      const edge = (season: string) =>
        sql(
          'INSERT INTO ranking_scope_link(season_id,recheck_id,obligation_id) VALUES($1,$2,$3)',
          season,
          check,
          scope,
        );
      await reject('23503', () => edge(seasons[0].seasonId));
      await edge(seasonId);
      await reject('23514', () =>
        sql('UPDATE ranking_scope_link SET obligation_id=$1 WHERE recheck_id=$2', scope, check),
      );
      await sql(
        `INSERT INTO ranking_resolution_version(id,season_id,case_id,version_number,prepared_by,kind,predecessor_version_id,prior_decision_version_id,correction_version_id,comparison_id,reason,basis_statistics_revision,source_snapshot,sporting_basis)
 VALUES($1,$2,$3,2,$4,'DISPOSITION',$5,$5,$6,$7,'Scope disappeared',2,'{}','{}')`,
        disposition,
        seasonId,
        parent,
        accounts.manager,
        v,
        correction,
        check,
      );
      await sql(
        'INSERT INTO ranking_resolution_version_editor(version_id,account_id) VALUES($1,$2)',
        disposition,
        accounts.manager,
      );
      await reject('23514', () => assign(disposition, a, 1, 1));
      await sql(
        "UPDATE ranking_resolution_version SET state='SUBMITTED',submitted_at=now() WHERE id=$1",
        disposition,
      );
      await sql(
        "UPDATE ranking_resolution_version SET state='APPROVED',decided_at=now(),decided_by=$2 WHERE id=$1",
        disposition,
        accounts.reviewer,
      );
      await sql(
        "UPDATE ranking_resolution_case SET review_status='NO_LONGER_REQUIRED' WHERE id=$1",
        parent,
      );
      await reject('23514', () =>
        sql(
          "UPDATE ranking_resolution_case SET review_status='CLEAR',current_approved_version_id=$1 WHERE id=$2",
          v,
          parent,
        ),
      );
      await sql('COMMIT');
    } finally {
      await sql('ROLLBACK');
      db.release();
      await pool.end();
    }
  }, 120000);
  test('rejects an official correction that skips ranking recheck while an order is active', async () => {
    const { accounts, seasons } = h.seed;
    const { matchId } = seasons[1].matches[0];
    await h.approve(await h.draft());
    const pending = await h.correction(0, 2);
    const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
    const db = await pool.connect();
    try {
      await db.query('BEGIN');
      await confirmPhase5Report(db, pending.id, accounts.reviewer);
      await db.query('UPDATE match SET official_report_version_id=$1 WHERE id=$2', [
        pending.id,
        matchId,
      ]);
      await expect(db.query('COMMIT')).rejects.toMatchObject({
        code: '23514',
        message: expect.stringMatching(/Official correction requires ranking recheck/),
      });
    } finally {
      await db.query('ROLLBACK');
      db.release();
      await pool.end();
    }
    await pending.approve().expect(200);
  }, 120000);
});
