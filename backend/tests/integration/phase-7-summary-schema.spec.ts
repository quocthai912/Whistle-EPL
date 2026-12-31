import { randomUUID } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { Pool } from 'pg';
import {
  buildSummarySnapshot,
  parseSummarySnapshot,
} from '../../src/statistics-reporting/summary-snapshot';
import { reportSuite, seedReports } from './phase-7-suite';
import { makeValidSummarySnapshot } from '../fixtures/summary-snapshot-fixture';

reportSuite('UC22 PostgreSQL season summary invariants (T041)', () => {
  test('enforces draft metadata, live uniqueness, immutability, editor separation, and withdrawal rules', async () => {
    const seed = await seedReports('integration', ['empty', 'empty'], 4);
    const { accounts, seasons } = seed;
    const seasonId = seasons[0].seasonId;
    const otherSeasonId = seasons[1].seasonId;
    const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
    const db = await pool.connect();
    const sql = (query: string, ...values: unknown[]) => db.query(query, values);

    async function reject(code: string, attempt: () => Promise<unknown>) {
      await sql('SAVEPOINT invalid_summary');
      await expect(attempt()).rejects.toMatchObject({ code });
      await sql('ROLLBACK TO invalid_summary');
    }

    try {
      await sql('BEGIN');
      const caseId = randomUUID();
      const otherCaseId = randomUUID();
      const v1 = randomUUID();
      const v2 = randomUUID();
      const otherV1 = randomUUID();
      async function snapshotFor(id: string) {
        const { rows } = await sql(
          'SELECT current_regulation_version_id FROM season WHERE id=$1',
          id,
        );
        const regulationVersionId: string = rows[0].current_regulation_version_id;
        expect(regulationVersionId).toBeTruthy();
        return JSON.stringify(makeValidSummarySnapshot({ regulationVersionId }));
      }
      const snapshot = await snapshotFor(seasonId);
      const otherSnapshot = await snapshotFor(otherSeasonId);

      await sql(
        'INSERT INTO season_summary_case(id, season_id) VALUES ($1,$2),($3,$4)',
        caseId,
        seasonId,
        otherCaseId,
        otherSeasonId,
      );

      // Reject missing report_date / basis_statistics_revision / source_snapshot on new Draft.
      await reject('23514', () =>
        sql(
          `INSERT INTO season_summary_version(id,season_id,case_id,version_number,prepared_by,basis_statistics_revision,source_snapshot)
           VALUES($1,$2,$3,1,$4,0,$5::jsonb)`,
          v1,
          seasonId,
          caseId,
          accounts.manager,
          snapshot,
        ),
      );
      await reject('23514', () =>
        sql(
          `INSERT INTO season_summary_version(id,season_id,case_id,version_number,prepared_by,report_date,source_snapshot)
           VALUES($1,$2,$3,1,$4,'2026-12-28',$5::jsonb)`,
          v1,
          seasonId,
          caseId,
          accounts.manager,
          snapshot,
        ),
      );
      await reject('23514', () =>
        sql(
          `INSERT INTO season_summary_version(id,season_id,case_id,version_number,prepared_by,report_date,basis_statistics_revision)
           VALUES($1,$2,$3,1,$4,'2026-12-28',0)`,
          v1,
          seasonId,
          caseId,
          accounts.manager,
        ),
      );
      // Reject non-object and malformed JSON objects on INSERT.
      for (const bad of [
        '[]',
        '{}',
        '{"basis":{},"content":{"foo":1}}',
        JSON.stringify({
          basis: {
            regulationVersionId: randomUUID(),
            officialReportVersionIds: [],
            rankingResolutionVersionIds: [],
          },
          content: { foo: 1 },
        }),
      ]) {
        await reject('23514', () =>
          sql(
            `INSERT INTO season_summary_version(id,season_id,case_id,version_number,prepared_by,report_date,basis_statistics_revision,source_snapshot)
             VALUES($1,$2,$3,1,$4,'2026-12-28',0,$5::jsonb)`,
            v1,
            seasonId,
            caseId,
            accounts.manager,
            bad,
          ),
        );
      }

      // Valid V1 Draft.
      await sql(
        `INSERT INTO season_summary_version(id,season_id,case_id,version_number,prepared_by,report_date,basis_statistics_revision,source_snapshot)
         VALUES($1,$2,$3,1,$4,'2026-12-28',0,$5::jsonb)`,
        v1,
        seasonId,
        caseId,
        accounts.manager,
        snapshot,
      );
      await sql(
        `INSERT INTO season_summary_version(id,season_id,case_id,version_number,prepared_by,report_date,basis_statistics_revision,source_snapshot)
         VALUES($1,$2,$3,1,$4,'2026-12-28',0,$5::jsonb)`,
        otherV1,
        otherSeasonId,
        otherCaseId,
        accounts.manager,
        otherSnapshot,
      );

      // Second live DRAFT/SUBMITTED in same case is rejected both by partial unique index
      // (summary_one_live_version) and by the predecessor guard while V1 is still DRAFT.
      const indexCheck = await sql(
        "SELECT indexdef FROM pg_indexes WHERE tablename='season_summary_version' AND indexname='summary_one_live_version'",
      );
      expect(indexCheck.rows).toHaveLength(1);
      expect(indexCheck.rows[0].indexdef).toContain("ARRAY['DRAFT'::text, 'SUBMITTED'::text]");
      await reject('23514', () =>
        sql(
          `INSERT INTO season_summary_version(id,season_id,case_id,version_number,prepared_by,predecessor_version_id,reason,report_date,basis_statistics_revision,source_snapshot)
           VALUES($1,$2,$3,2,$4,$5,'Reason','2026-12-29',0,$6::jsonb)`,
          v2,
          seasonId,
          caseId,
          accounts.manager,
          v1,
          snapshot,
        ),
      );
      // Verify the unique index itself rejects a second live version with a distinct version number.
      await sql('SET CONSTRAINTS ALL IMMEDIATE');
      await sql('SAVEPOINT live_index_probe');
      await sql('ALTER TABLE season_summary_version DISABLE TRIGGER summary_version_guard');
      await sql(
        'ALTER TABLE season_summary_version DISABLE TRIGGER season_summary_version_seed_preparer',
      );
      await sql('ALTER TABLE season_summary_version DISABLE TRIGGER summary_preparer_editor_guard');
      await expect(
        sql(
          `INSERT INTO season_summary_version(id,season_id,case_id,version_number,prepared_by,predecessor_version_id,reason,report_date,basis_statistics_revision,source_snapshot)
           VALUES($1,$2,$3,2,$4,$5,'Reason','2026-12-29',0,$6::jsonb)`,
          v2,
          seasonId,
          caseId,
          accounts.manager,
          v1,
          snapshot,
        ),
      ).rejects.toMatchObject({ code: '23505' });
      await sql('ROLLBACK TO live_index_probe');

      // Draft content is immutable even before submission.
      await reject('23514', () =>
        sql("UPDATE season_summary_version SET report_date='2026-12-30' WHERE id=$1", v1),
      );
      // Record another editor on V1 while DRAFT.
      await sql(
        'INSERT INTO season_summary_version_editor(version_id, account_id) VALUES ($1,$2)',
        v1,
        accounts.other,
      );
      // Unsubmitted Draft withdrawal by another manager succeeds and retains submitted_at = NULL.
      await sql(
        `UPDATE season_summary_version
         SET state='WITHDRAWN', decided_at=now(), decided_by=$2, decision_reason='Withdrawn draft'
         WHERE id=$1`,
        v1,
        accounts.reviewer,
      );
      const afterWithdraw = await sql(
        'SELECT state, submitted_at FROM season_summary_version WHERE id=$1',
        v1,
      );
      expect(afterWithdraw.rows[0]).toEqual({ state: 'WITHDRAWN', submitted_at: null });

      // Cannot insert editor after Draft withdrawal.
      await reject('23514', () =>
        sql(
          'INSERT INTO season_summary_version_editor(version_id, account_id) VALUES ($1,$2)',
          v1,
          accounts.reviewer,
        ),
      );
      // Terminal version is immutable.
      await reject('23514', () =>
        sql("UPDATE season_summary_version SET decision_reason='Changed' WHERE id=$1", v1),
      );

      // Successor without reason fails.
      await reject('23514', () =>
        sql(
          `INSERT INTO season_summary_version(id,season_id,case_id,version_number,prepared_by,predecessor_version_id,report_date,basis_statistics_revision,source_snapshot)
           VALUES($1,$2,$3,2,$4,$5,'2026-12-29',0,$6::jsonb)`,
          v2,
          seasonId,
          caseId,
          accounts.manager,
          v1,
          snapshot,
        ),
      );
      // Valid successor V2.
      await sql(
        `INSERT INTO season_summary_version(id,season_id,case_id,version_number,prepared_by,predecessor_version_id,reason,report_date,basis_statistics_revision,source_snapshot)
         VALUES($1,$2,$3,2,$4,$5,'Replace withdrawn draft','2026-12-29',0,$6::jsonb)`,
        v2,
        seasonId,
        caseId,
        accounts.manager,
        v1,
        snapshot,
      );
      await sql(
        'INSERT INTO season_summary_version_editor(version_id, account_id) VALUES ($1,$2)',
        v2,
        accounts.other,
      );
      await sql(
        "UPDATE season_summary_version SET state='SUBMITTED', submitted_at=now() WHERE id=$1",
        v2,
      );
      // Self-confirm and editor-confirm fail.
      await reject('23514', () =>
        sql(
          "UPDATE season_summary_version SET state='CONFIRMED', decided_at=now(), decided_by=$2 WHERE id=$1",
          v2,
          accounts.manager,
        ),
      );
      await reject('23514', () =>
        sql(
          "UPDATE season_summary_version SET state='CONFIRMED', decided_at=now(), decided_by=$2 WHERE id=$1",
          v2,
          accounts.other,
        ),
      );
      // Non-preparer pending withdrawal fails.
      await reject('23514', () =>
        sql(
          "UPDATE season_summary_version SET state='WITHDRAWN', decided_at=now(), decided_by=$2, decision_reason='No' WHERE id=$1",
          v2,
          accounts.reviewer,
        ),
      );
      // Independent confirm succeeds.
      await sql(
        "UPDATE season_summary_version SET state='CONFIRMED', decided_at=now(), decided_by=$2 WHERE id=$1",
        v2,
        accounts.reviewer,
      );
      // Cross-case pointer fails.
      await reject('23514', () =>
        sql(
          'UPDATE season_summary_case SET current_confirmed_version_id=$2 WHERE id=$1',
          caseId,
          otherV1,
        ),
      );
      await sql(
        'UPDATE season_summary_case SET current_confirmed_version_id=$2 WHERE id=$1',
        caseId,
        v2,
      );
      await reject('23514', () => sql('DELETE FROM season_summary_case WHERE id=$1', caseId));
      await sql('ROLLBACK');
    } finally {
      db.release();
      await pool.end();
    }
  });

  test('upgrade preserves legacy nullable summary rows and blocks advancing them', async () => {
    const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
    const schema = `p7_summary_upg_${randomUUID().replaceAll('-', '')}`;
    const db = await pool.connect();
    try {
      await db.query(`CREATE SCHEMA "${schema}"`);
      await db.query(`SET search_path TO "${schema}", public`);
      const migrations = readdirSync(resolve('prisma/migrations'))
        .filter((name) => /^\d/.test(name))
        .sort();
      const target = '202612280002_phase7_summary';
      for (const dir of migrations.filter((name) => name < target)) {
        await db.query(readFileSync(resolve('prisma/migrations', dir, 'migration.sql'), 'utf8'));
      }
      const actor = randomUUID();
      const season = randomUUID();
      const caseId = randomUUID();
      const legacyId = randomUUID();
      await db.query(
        `INSERT INTO account(id,personnel_code,full_name,username,password_hash,must_change_password)
         VALUES($1,'LEG1','Legacy User','legacy.user','$argon2id$v=19$m=19456,t=2,p=1$a$b',false)`,
        [actor],
      );
      await db.query(
        `INSERT INTO season(id,code,name,competition_name,start_date,end_date)
         VALUES($1,'LEG','Legacy','Legacy League','2026-01-01','2026-12-31')`,
        [season],
      );
      await db.query('INSERT INTO season_summary_case(id,season_id) VALUES($1,$2)', [
        caseId,
        season,
      ]);
      await db.query(
        'INSERT INTO season_summary_version(id,season_id,case_id,version_number,prepared_by) VALUES($1,$2,$3,1,$4)',
        [legacyId, season, caseId, actor],
      );
      // Apply the new migration over existing legacy nullable Draft.
      await db.query(readFileSync(resolve('prisma/migrations', target, 'migration.sql'), 'utf8'));
      const kept = await db.query(
        'SELECT state, report_date FROM season_summary_version WHERE id=$1',
        [legacyId],
      );
      expect(kept.rows[0]).toEqual({ state: 'DRAFT', report_date: null });
      // Advancing the legacy nullable Draft must fail.
      await expect(
        db.query(
          "UPDATE season_summary_version SET state='SUBMITTED', submitted_at=now() WHERE id=$1",
          [legacyId],
        ),
      ).rejects.toMatchObject({ code: '23514' });
    } finally {
      await db.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      db.release();
      await pool.end();
    }
  });

  test.each([
    ['empty object', '{}'],
    ['empty basis with arbitrary content', '{"basis":{},"content":{"foo":1}}'],
    [
      'valid basis shape with arbitrary content',
      JSON.stringify({
        basis: {
          regulationVersionId: randomUUID(),
          officialReportVersionIds: [],
          rankingResolutionVersionIds: [],
        },
        content: { foo: 1 },
      }),
    ],
  ])('S02: preflight rejects malformed legacy source_snapshot (%s)', async (_label, badJson) => {
    const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
    const schema = `p7_summary_bad_${randomUUID().replaceAll('-', '')}`;
    const db = await pool.connect();
    try {
      await db.query(`CREATE SCHEMA "${schema}"`);
      await db.query(`SET search_path TO "${schema}", public`);
      const migrations = readdirSync(resolve('prisma/migrations'))
        .filter((name) => /^\d/.test(name))
        .sort();
      const target = '202612280002_phase7_summary';
      for (const dir of migrations.filter((name) => name < target)) {
        await db.query(readFileSync(resolve('prisma/migrations', dir, 'migration.sql'), 'utf8'));
      }
      const actor = randomUUID();
      const season = randomUUID();
      const caseId = randomUUID();
      const legacyId = randomUUID();
      await db.query(
        `INSERT INTO account(id,personnel_code,full_name,username,password_hash,must_change_password)
         VALUES($1,'LEG2','Legacy Bad','legacy.bad','$argon2id$v=19$m=19456,t=2,p=1$a$b',false)`,
        [actor],
      );
      await db.query(
        `INSERT INTO season(id,code,name,competition_name,start_date,end_date)
         VALUES($1,'LEGB','Legacy Bad','Legacy League','2026-01-01','2026-12-31')`,
        [season],
      );
      await db.query('INSERT INTO season_summary_case(id,season_id) VALUES($1,$2)', [
        caseId,
        season,
      ]);
      await db.query(
        `INSERT INTO season_summary_version(id,season_id,case_id,version_number,prepared_by,source_snapshot)
         VALUES($1,$2,$3,1,$4,$5::jsonb)`,
        [legacyId, season, caseId, actor, badJson],
      );
      await expect(
        db.query(readFileSync(resolve('prisma/migrations', target, 'migration.sql'), 'utf8')),
      ).rejects.toMatchObject({ code: '23514' });
      await db.query('ROLLBACK');
      // Verify historical data was preserved in the schema.
      const kept = await db.query('SELECT id FROM season_summary_version WHERE id=$1', [legacyId]);
      expect(kept.rows).toHaveLength(1);
    } finally {
      await db.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      db.release();
      await pool.end();
    }
  });

  test('S02: valid v1 legacy snapshot upgrades cleanly while orphan/cross-season refs halt', async () => {
    const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
    const schema = `p7_summary_ref_${randomUUID().replaceAll('-', '')}`;
    const db = await pool.connect();
    try {
      await db.query(`CREATE SCHEMA "${schema}"`);
      await db.query(`SET search_path TO "${schema}", public`);
      const migrations = readdirSync(resolve('prisma/migrations'))
        .filter((name) => /^\d/.test(name))
        .sort();
      const target = '202612280002_phase7_summary';
      for (const dir of migrations.filter((name) => name < target)) {
        await db.query(readFileSync(resolve('prisma/migrations', dir, 'migration.sql'), 'utf8'));
      }
      const actor = randomUUID();
      const season = randomUUID();
      const regCase = randomUUID();
      const regVer = randomUUID();
      const caseId = randomUUID();
      const vId = randomUUID();
      await db.query(
        `INSERT INTO account(id,personnel_code,full_name,username,password_hash,must_change_password)
         VALUES($1,'LEG3','Legacy Valid','legacy.valid','$argon2id$v=19$m=19456,t=2,p=1$a$b',false)`,
        [actor],
      );
      await db.query(
        `INSERT INTO season(id,code,name,competition_name,start_date,end_date)
         VALUES($1,'LEGV','Legacy Valid','Legacy League','2026-01-01','2026-12-31')`,
        [season],
      );
      await db.query('INSERT INTO regulation_case(id,season_id) VALUES($1,$2)', [regCase, season]);
      await db.query(
        'INSERT INTO regulation_version(id,season_id,case_id,version_number,prepared_by) VALUES($1,$2,$3,1,$4)',
        [regVer, season, regCase, actor],
      );
      await db.query('INSERT INTO season_summary_case(id,season_id) VALUES($1,$2)', [
        caseId,
        season,
      ]);
      // First test orphan regulation reference halts migration cleanly.
      const orphanSnap = JSON.stringify(
        makeValidSummarySnapshot({ regulationVersionId: randomUUID() }),
      );
      await db.query(
        `INSERT INTO season_summary_version(id,season_id,case_id,version_number,prepared_by,report_date,basis_statistics_revision,source_snapshot)
         VALUES($1,$2,$3,1,$4,'2026-12-28',0,$5::jsonb)`,
        [vId, season, caseId, actor, orphanSnap],
      );
      await expect(
        db.query(readFileSync(resolve('prisma/migrations', target, 'migration.sql'), 'utf8')),
      ).rejects.toMatchObject({ code: '23514' });
      await db.query('ROLLBACK');
      // Now replace with a valid scoped snapshot referencing regVer in the same season -> upgrades cleanly.
      const validSnap = JSON.stringify(makeValidSummarySnapshot({ regulationVersionId: regVer }));
      await db.query('UPDATE season_summary_version SET source_snapshot=$2::jsonb WHERE id=$1', [
        vId,
        validSnap,
      ]);
      await db.query(readFileSync(resolve('prisma/migrations', target, 'migration.sql'), 'utf8'));
      const kept = await db.query(
        'SELECT source_snapshot FROM season_summary_version WHERE id=$1',
        [vId],
      );
      expect(kept.rows[0].source_snapshot.basis.regulationVersionId).toBe(regVer.toLowerCase());
    } finally {
      await db.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      db.release();
      await pool.end();
    }
  });

  test('R2-01: validator and trigger functions resolve schema objects under empty search_path in public and custom schemas', async () => {
    const seed = await seedReports('integration', ['empty'], 4);
    const { accounts, seasons } = seed;
    const seasonId = seasons[0].seasonId;
    const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
    const db = await pool.connect();
    try {
      const regRow = (
        await db.query('SELECT current_regulation_version_id FROM season WHERE id=$1', [seasonId])
      ).rows[0] as { current_regulation_version_id: string };
      const validSnap = JSON.stringify(
        makeValidSummarySnapshot(
          { regulationVersionId: regRow.current_regulation_version_id },
          'Empty Search Path Test',
        ),
      );
      const caseId = randomUUID();
      const vId = randomUUID();
      // Verify all 11 Phase 7 summary validator & trigger functions pin search_path = public, pg_catalog.
      const spRows = await db.query(
        `SELECT p.proname, p.proconfig
         FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public'
           AND p.proname = ANY($1::text[])
         ORDER BY p.proname`,
        [
          [
            'is_valid_uuid4_text',
            'has_exact_jsonb_keys',
            'is_nonneg_jsonb_int',
            'is_sorted_unique_uuid4_array',
            'is_valid_summary_award',
            'is_valid_summary_snapshot',
            'prevent_summary_case_delete',
            'check_summary_case',
            'check_summary_version',
            'check_summary_editor_draft',
            'check_summary_preparer_editor',
          ],
        ],
      );
      expect(spRows.rows).toHaveLength(11);
      for (const row of spRows.rows as { proname: string; proconfig: string[] | null }[]) {
        expect(row.proconfig).toContain('search_path=public, pg_catalog');
      }

      // Direct CHECK / validator invocation under empty search_path (matches pg_restore COPY context).
      await db.query('BEGIN');
      await db.query("SET LOCAL search_path TO ''");
      const emptyCheck = await db.query(
        "SELECT public.is_valid_summary_snapshot('{}'::jsonb) AS ok",
      );
      expect(emptyCheck.rows[0].ok).toBe(false);
      const validCheck = await db.query(
        'SELECT public.is_valid_summary_snapshot($1::jsonb) AS ok',
        [validSnap],
      );
      expect(validCheck.rows[0].ok).toBe(true);
      await db.query(
        'SELECT public.is_valid_summary_award(\'{"value":null,"recipients":[],"absenceLabel":"Không có"}\'::jsonb) AS ok',
      );
      await db.query("SELECT public.is_sorted_unique_uuid4_array('[]'::jsonb) AS ok");
      await db.query(
        'ALTER TABLE public.season_summary_version VALIDATE CONSTRAINT summary_snapshot_object',
      );
      await db.query('ROLLBACK');

      // Also verify malformed insert is rejected (normal search_path for pre-existing Phase 2 editor-seed trigger).
      await db.query('BEGIN');
      await db.query('INSERT INTO public.season_summary_case(id,season_id) VALUES($1,$2)', [
        caseId,
        seasonId,
      ]);
      await db.query('SAVEPOINT bad_empty_sp');
      await expect(
        db.query(
          `INSERT INTO public.season_summary_version(id,season_id,case_id,version_number,prepared_by,report_date,basis_statistics_revision,source_snapshot)
         VALUES($1,$2,$3,1,$4,'2026-12-28',0,$5::jsonb)`,
          [vId, seasonId, caseId, accounts.manager, JSON.stringify({ foo: 1 })],
        ),
      ).rejects.toMatchObject({
        code: '23514',
        message: expect.stringContaining('valid source_snapshot'),
      });
      await db.query('ROLLBACK TO bad_empty_sp');
      await db.query(
        `INSERT INTO public.season_summary_version(id,season_id,case_id,version_number,prepared_by,report_date,basis_statistics_revision,source_snapshot)
         VALUES($1,$2,$3,1,$4,'2026-12-28',0,$5::jsonb)`,
        [vId, seasonId, caseId, accounts.manager, validSnap],
      );
      await db.query('ROLLBACK');

      // Custom schema migration and empty search_path validation.
      const schema = `p7_summary_sp_${randomUUID().replaceAll('-', '')}`;
      try {
        await db.query(`CREATE SCHEMA "${schema}"`);
        await db.query(`SET search_path TO "${schema}", public`);
        const migrations = readdirSync(resolve('prisma/migrations'))
          .filter((name) => /^\d/.test(name))
          .sort();
        for (const dir of migrations) {
          await db.query(readFileSync(resolve('prisma/migrations', dir, 'migration.sql'), 'utf8'));
        }
        await db.query('BEGIN');
        await db.query("SET LOCAL search_path TO ''");
        const customBad = await db.query(
          `SELECT "${schema}".is_valid_summary_snapshot('{}'::jsonb) AS ok`,
        );
        expect(customBad.rows[0].ok).toBe(false);
        const customGood = await db.query(
          `SELECT "${schema}".is_valid_summary_snapshot($1::jsonb) AS ok`,
          [validSnap],
        );
        expect(customGood.rows[0].ok).toBe(true);
        await db.query('ROLLBACK');
      } finally {
        await db.query(`SET search_path TO public`);
        await db.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      }
    } finally {
      db.release();
      await pool.end();
    }
  });

  test('R2-04: persists and validates UTF-8 COLLATE C award context sorting including U+20000 and U+FF21', async () => {
    const seed = await seedReports('integration', ['empty'], 4);
    const { accounts, seasons } = seed;
    const seasonId = seasons[0].seasonId;
    const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
    const db = await pool.connect();
    try {
      const regRow = (
        await db.query('SELECT current_regulation_version_id FROM season WHERE id=$1', [seasonId])
      ).rows[0] as { current_regulation_version_id: string };
      const extIdeograph = '\u{20000}';
      const fullwidthA = '\uFF21';
      const snap = buildSummarySnapshot({
        seasonName: 'Unicode Persist Season',
        basis: {
          regulationVersionId: regRow.current_regulation_version_id,
          officialReportVersionIds: [],
          rankingResolutionVersionIds: [],
        },
        completeRegularSeason: true,
        unresolvedTieCount: 0,
        relegationCount: 0,
        standings: [
          { clubId: randomUUID(), name: 'CLB Alpha', rank: 1, goalsFor: 2, goalsAgainst: 2 },
          { clubId: randomUUID(), name: 'CLB Beta', rank: 2, goalsFor: 2, goalsAgainst: 2 },
        ],
        topScorers: {
          value: 2,
          recipients: [
            {
              playerId: randomUUID(),
              contexts: [
                { name: extIdeograph, club: 'CLB Beta' },
                { name: 'Nguyễn Văn Đức', club: 'CLB Alpha' },
                { name: fullwidthA, club: 'CLB Beta' },
                { name: 'Nguyễn Văn An', club: 'CLB Alpha' },
              ],
            },
          ],
        },
        goldenGloves: { value: null, recipients: [] },
        totalCompetitionGoals: 4,
      });
      expect(snap.content.topScorer.recipients[0].contexts).toEqual([
        { name: 'Nguyễn Văn An', club: 'CLB Alpha' },
        { name: 'Nguyễn Văn Đức', club: 'CLB Alpha' },
        { name: fullwidthA, club: 'CLB Beta' },
        { name: extIdeograph, club: 'CLB Beta' },
      ]);
      const utf16Reversed = {
        ...snap,
        content: {
          ...snap.content,
          topScorer: {
            ...snap.content.topScorer,
            recipients: [
              {
                playerId: snap.content.topScorer.recipients[0].playerId,
                contexts: [
                  { name: extIdeograph, club: 'CLB Beta' },
                  { name: fullwidthA, club: 'CLB Beta' },
                ],
              },
            ],
          },
        },
      };

      const caseId = randomUUID();
      const vId = randomUUID();
      await db.query('BEGIN');
      await db.query('INSERT INTO season_summary_case(id,season_id) VALUES($1,$2)', [
        caseId,
        seasonId,
      ]);
      await db.query('SAVEPOINT bad_unicode_order');
      await expect(
        db.query(
          `INSERT INTO season_summary_version(id,season_id,case_id,version_number,prepared_by,report_date,basis_statistics_revision,source_snapshot)
         VALUES($1,$2,$3,1,$4,'2026-12-28',0,$5::jsonb)`,
          [vId, seasonId, caseId, accounts.manager, JSON.stringify(utf16Reversed)],
        ),
      ).rejects.toMatchObject({
        code: '23514',
        message: expect.stringContaining('valid source_snapshot'),
      });
      await db.query('ROLLBACK TO bad_unicode_order');
      await db.query(
        `INSERT INTO season_summary_version(id,season_id,case_id,version_number,prepared_by,report_date,basis_statistics_revision,source_snapshot)
         VALUES($1,$2,$3,1,$4,'2026-12-28',0,$5::jsonb)`,
        [vId, seasonId, caseId, accounts.manager, JSON.stringify(snap)],
      );
      await db.query(
        'INSERT INTO season_summary_version_editor(version_id,account_id) VALUES($1,$2) ON CONFLICT DO NOTHING',
        [vId, accounts.manager],
      );
      const readBack = await db.query(
        'SELECT source_snapshot FROM season_summary_version WHERE id=$1',
        [vId],
      );
      expect(parseSummarySnapshot(readBack.rows[0].source_snapshot)).toEqual(snap);
      expect(parseSummarySnapshot(utf16Reversed)).toBeNull();
      await db.query('ROLLBACK');
    } finally {
      db.release();
      await pool.end();
    }
  });
});
