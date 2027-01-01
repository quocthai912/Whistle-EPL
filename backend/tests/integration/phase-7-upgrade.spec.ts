import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { Pool } from 'pg';
import { assertIsolatedTarget } from '../fixtures/isolated-target.guard';
import { dropTestDatabase } from '../fixtures/drop-test-database';
import {
  confirmPhase5Report,
  createPhase5SchemaSeason,
  phase5ReportFixtures,
} from '../fixtures/phase-5-schema';
import { makeValidSummarySnapshot } from '../fixtures/summary-snapshot-fixture';
import { reportSuite } from './phase-7-suite';

const PRE_PHASE7_MIGRATION = '202612120003_results_completion_guards';
const RANKING_MIGRATION = '202612280001_phase7_ranking';
const SUMMARY_MIGRATION = '202612280002_phase7_summary';

const RECOVERY_TABLES = [
  'ranking_obligation',
  'ranking_resolution_case',
  'ranking_resolution_version',
  'ranking_resolution_version_editor',
  'ranking_resolution_club',
  'ranking_recheck',
  'ranking_scope_link',
  'season_summary_case',
  'season_summary_version',
  'season_summary_version_editor',
  'season_summary_eligibility_hold',
  'audit_record',
] as const;

type DumpRestoreDriver =
  { kind: 'docker'; container: string } | { kind: 'native' } | { kind: 'none' };

function detectDumpRestore(): DumpRestoreDriver {
  const container = process.env.PHASE7_PG_CONTAINER;
  if (container) return { kind: 'docker', container };
  try {
    const out = execFileSync('pg_dump', ['--version'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const major = Number(/(\d+)\./.exec(out)?.[1] ?? 0);
    if (major >= 17) return { kind: 'native' };
  } catch {
    // Native pg_dump >= 17 not available.
  }
  return { kind: 'none' };
}

function listMigrations() {
  return readdirSync(resolve('prisma/migrations'))
    .filter((name) => /^\d/.test(name))
    .sort();
}

function makeTempPrismaEnv(targetUrl: string) {
  const workRoot = resolve('../.verification/phase-7-upgrade');
  mkdirSync(workRoot, { recursive: true });
  const dir = mkdtempSync(join(workRoot, 'attempt-'));
  const migrationsDir = join(dir, 'migrations');
  mkdirSync(migrationsDir);
  const configPath = join(dir, 'prisma.config.cjs');
  writeFileSync(
    configPath,
    `const {defineConfig}=require(${JSON.stringify(require.resolve('prisma/config'))});module.exports=defineConfig({schema:${JSON.stringify(resolve('prisma/schema.prisma'))},migrations:{path:${JSON.stringify(migrationsDir)}},datasource:{url:process.env.DATABASE_URL}});`,
  );
  cpSync(
    resolve('prisma/migrations/migration_lock.toml'),
    join(migrationsDir, 'migration_lock.toml'),
  );
  const installed = new Set<string>();
  const addThrough = (last: string) => {
    for (const migration of listMigrations().filter((item) => item <= last)) {
      if (!installed.has(migration)) {
        cpSync(resolve('prisma/migrations', migration), join(migrationsDir, migration), {
          recursive: true,
        });
        installed.add(migration);
      }
    }
  };
  const prisma = (...args: string[]) =>
    execFileSync(
      process.execPath,
      [resolve('node_modules/prisma/build/index.js'), 'migrate', ...args, '--config', configPath],
      {
        cwd: process.cwd(),
        env: { ...process.env, DATABASE_URL: targetUrl },
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout: 90000,
      },
    );
  return { dir, addThrough, prisma };
}

async function captureDigest(pool: Pool) {
  const tables: Record<string, unknown[]> = {};
  for (const table of RECOVERY_TABLES) {
    const orderBy =
      table === 'ranking_resolution_version_editor' || table === 'season_summary_version_editor'
        ? 'version_id, account_id'
        : table === 'ranking_resolution_club'
          ? 'resolution_version_id, club_id'
          : table === 'ranking_scope_link'
            ? 'recheck_id, obligation_id'
            : table === 'season_summary_eligibility_hold'
              ? 'summary_case_id, review_case_id'
              : 'id';
    const { rows } = await pool.query(
      `SELECT to_jsonb(t) AS row FROM public.${table} t ORDER BY ${orderBy}`,
    );
    tables[table] = rows.map((r) => r.row);
  }
  const canonical = JSON.stringify(tables);
  const digest = createHash('sha256').update(canonical).digest('hex');
  const counts = Object.fromEntries(Object.entries(tables).map(([k, v]) => [k, v.length]));
  return { counts, digest, canonical };
}

async function seedAccounts(pool: Pool) {
  const actor = randomUUID();
  const decider = randomUUID();
  const editor = randomUUID();
  const hash = '$argon2id$v=19$m=19456,t=2,p=1$fixture$fixture';
  for (const [id, code] of [
    [actor, 'P7U_ACTOR'],
    [decider, 'P7U_DECIDER'],
    [editor, 'P7U_EDITOR'],
  ]) {
    await pool.query(
      'INSERT INTO account(id,personnel_code,full_name,username,password_hash,must_change_password) VALUES($1,$2,$2,$3,$4,false)',
      [id, code, code.toLowerCase(), hash],
    );
  }
  return { actor, decider, editor };
}

reportSuite('UC22 disposable migration upgrade and D088 restore verification (T054)', () => {
  const controlUrl = assertIsolatedTarget(process.env.TEST_DATABASE_URL ?? '');
  let control: Pool;

  beforeAll(() => {
    control = new Pool({ connectionString: controlUrl, connectionTimeoutMillis: 5000 });
  });

  afterAll(async () => {
    await control?.end();
  });

  async function withDisposableDb<T>(
    prefix: string,
    fn: (name: string, url: string, pool: Pool) => Promise<T>,
  ) {
    const name = `whistle_test_phase7_${prefix}_${randomUUID().replaceAll('-', '').slice(0, 12)}`;
    const parsed = new URL(controlUrl);
    parsed.pathname = `/${name}`;
    const url = assertIsolatedTarget(parsed.href);
    await control.query(`CREATE DATABASE "${name}"`);
    const pool = new Pool({
      connectionString: url,
      connectionTimeoutMillis: 5000,
      statement_timeout: 60000,
    });
    try {
      return await fn(name, url, pool);
    } finally {
      await pool.end();
      await dropTestDatabase(control, name);
    }
  }

  test('clean install and staged pre-Phase-7 upgrade preserve legacy rows, scoped editors and holds', async () => {
    // Clean install of all migrations.
    await withDisposableDb('upgrade', async (_name, url) => {
      const env = makeTempPrismaEnv(url);
      try {
        env.addThrough(SUMMARY_MIGRATION);
        expect(env.prisma('deploy')).toContain('All migrations have been successfully applied.');
        expect(env.prisma('status')).toContain('Database schema is up to date!');
      } finally {
        rmSync(env.dir, { recursive: true, force: true });
      }
    });

    // Staged upgrade from exact pre-Phase-7 baseline.
    await withDisposableDb('upgrade', async (_name, url, pool) => {
      const env = makeTempPrismaEnv(url);
      try {
        env.addThrough(PRE_PHASE7_MIGRATION);
        expect(env.prisma('deploy')).toContain('All migrations have been successfully applied.');
        const { actor, decider, editor } = await seedAccounts(pool);

        // Season 1: legacy nullable Draft with preparer editor + open eligibility hold.
        const client1 = await pool.connect();
        let s1: Awaited<ReturnType<typeof createPhase5SchemaSeason>>;
        let s2: Awaited<ReturnType<typeof createPhase5SchemaSeason>>;
        const s1Case = randomUUID();
        const s1Draft = randomUUID();
        const s2Case = randomUUID();
        const s2V1 = randomUUID();
        try {
          s1 = await createPhase5SchemaSeason(client1, actor, decider, 'UPG1');
          const r1 = await phase5ReportFixtures(client1, actor, s1).pending();
          await confirmPhase5Report(client1, r1.versionId, decider);
          await client1.query('UPDATE match SET official_report_version_id=$1 WHERE id=$2', [
            r1.versionId,
            r1.matchId,
          ]);
          const cause1 = randomUUID();
          const rev1 = randomUUID();
          await client1.query(
            "INSERT INTO player_master_correction_basis(id,player_id,source_player_revision,corrected_facts,correction_reason,recorded_by) VALUES($1,$2,2,$3,'Legacy correction',$4)",
            [
              cause1,
              s1.clubs[0].playerId,
              JSON.stringify({
                schemaVersion: 1,
                before: { fullName: 'A' },
                after: { fullName: 'B' },
              }),
              actor,
            ],
          );
          await client1.query(
            'INSERT INTO result_eligibility_review_case(id,season_id,match_id,affected_report_version_id,player_master_correction_basis_id) VALUES($1,$2,$3,$4,$5)',
            [rev1, s1.seasonId, r1.matchId, r1.versionId, cause1],
          );
          await client1.query('INSERT INTO season_summary_case(id,season_id) VALUES($1,$2)', [
            s1Case,
            s1.seasonId,
          ]);
          await client1.query(
            'INSERT INTO season_summary_version(id,season_id,case_id,version_number,prepared_by) VALUES($1,$2,$3,1,$4)',
            [s1Draft, s1.seasonId, s1Case, actor],
          );
          await client1.query(
            'INSERT INTO season_summary_eligibility_hold(summary_case_id,review_case_id,season_id) VALUES($1,$2,$3)',
            [s1Case, rev1, s1.seasonId],
          );

          // Season 2: valid v1 confirmed snapshot with additional scoped editor + released hold.
          s2 = await createPhase5SchemaSeason(client1, actor, decider, 'UPG2');
          const r2 = await phase5ReportFixtures(client1, actor, s2).pending();
          await confirmPhase5Report(client1, r2.versionId, decider);
          await client1.query('UPDATE match SET official_report_version_id=$1 WHERE id=$2', [
            r2.versionId,
            r2.matchId,
          ]);
          const reg2 = s2.regulationId;
          const validSnap = makeValidSummarySnapshot(
            { regulationVersionId: reg2, officialReportVersionIds: [r2.versionId] },
            'UPG2',
          );
          const cause2 = randomUUID();
          const rev2 = randomUUID();
          const revVer2 = randomUUID();
          await client1.query(
            "INSERT INTO player_master_correction_basis(id,player_id,source_player_revision,corrected_facts,correction_reason,recorded_by) VALUES($1,$2,2,$3,'Legacy correction 2',$4)",
            [
              cause2,
              s2.clubs[0].playerId,
              JSON.stringify({
                schemaVersion: 1,
                before: { fullName: 'C' },
                after: { fullName: 'D' },
              }),
              actor,
            ],
          );
          await client1.query(
            'INSERT INTO result_eligibility_review_case(id,season_id,match_id,affected_report_version_id,player_master_correction_basis_id) VALUES($1,$2,$3,$4,$5)',
            [rev2, s2.seasonId, r2.matchId, r2.versionId, cause2],
          );
          const srcRev = (
            await client1.query('SELECT eligibility_revision FROM player WHERE id=$1', [
              s2.clubs[0].playerId,
            ])
          ).rows[0].eligibility_revision;
          await client1.query(
            `INSERT INTO result_eligibility_review_version(id,season_id,case_id,version_number,prepared_by,assessed_report_version_id,evidence,rationale,reviewed_source_basis,eligibility_basis_digest,disposition)
             VALUES($1,$2,$3,1,$4,$5,'Reviewed','No impact',$6::jsonb,$7,'VERIFIED_NO_IMPACT')`,
            [
              revVer2,
              s2.seasonId,
              rev2,
              actor,
              r2.versionId,
              JSON.stringify({ schemaVersion: 1, sourceCauseId: cause2, sourceRevision: srcRev }),
              createHash('sha256').update(`upgrade-hold-${revVer2}`).digest('hex'),
            ],
          );
          await client1.query(
            "UPDATE result_eligibility_review_version SET state='PENDING',submitted_at=now() WHERE id=$1",
            [revVer2],
          );
          await client1.query(
            "UPDATE result_eligibility_review_version SET state='APPROVED',decided_at=clock_timestamp(),decided_by=$2 WHERE id=$1",
            [revVer2, decider],
          );
          await client1.query(
            'UPDATE result_eligibility_review_case SET current_decision_version_id=$2 WHERE id=$1',
            [rev2, revVer2],
          );
          await client1.query('INSERT INTO season_summary_case(id,season_id) VALUES($1,$2)', [
            s2Case,
            s2.seasonId,
          ]);
          await client1.query(
            `INSERT INTO season_summary_version(id,season_id,case_id,version_number,prepared_by,report_date,basis_statistics_revision,source_snapshot)
             VALUES($1,$2,$3,1,$4,'2026-12-28',1,$5::jsonb)`,
            [s2V1, s2.seasonId, s2Case, actor, JSON.stringify(validSnap)],
          );
          await client1.query(
            'INSERT INTO season_summary_version_editor(version_id,account_id) VALUES($1,$2)',
            [s2V1, editor],
          );
          await client1.query(
            "UPDATE season_summary_version SET state='SUBMITTED',submitted_at=now() WHERE id=$1",
            [s2V1],
          );
          await client1.query(
            "UPDATE season_summary_version SET state='CONFIRMED',decided_at=clock_timestamp(),decided_by=$2 WHERE id=$1",
            [s2V1, decider],
          );
          await client1.query(
            'UPDATE season_summary_case SET current_confirmed_version_id=$2 WHERE id=$1',
            [s2Case, s2V1],
          );
          await client1.query(
            'INSERT INTO season_summary_eligibility_hold(summary_case_id,review_case_id,season_id) VALUES($1,$2,$3)',
            [s2Case, rev2, s2.seasonId],
          );
          await client1.query(
            'UPDATE season_summary_eligibility_hold SET released_at=clock_timestamp(), released_by_review_version_id=$3 WHERE summary_case_id=$1 AND review_case_id=$2',
            [s2Case, rev2, revVer2],
          );
        } finally {
          client1.release();
        }

        const preUpgradeRows = async () => ({
          cases: (
            await pool.query(
              'SELECT id, season_id, current_confirmed_version_id FROM season_summary_case ORDER BY id',
            )
          ).rows,
          versions: (
            await pool.query(
              `SELECT id, season_id, case_id, version_number, predecessor_version_id, state,
                      prepared_by, report_date, basis_statistics_revision, source_snapshot,
                      submitted_at, decided_at, decided_by, decision_reason
               FROM season_summary_version ORDER BY case_id, version_number`,
            )
          ).rows,
          editors: (
            await pool.query(
              'SELECT version_id, account_id, first_edited_at FROM season_summary_version_editor ORDER BY version_id, account_id',
            )
          ).rows,
          holds: (
            await pool.query(
              'SELECT summary_case_id, review_case_id, season_id, opened_at, released_at, released_by_review_version_id FROM season_summary_eligibility_hold ORDER BY summary_case_id, review_case_id',
            )
          ).rows,
        });
        const beforeRows = await preUpgradeRows();
        expect({
          cases: beforeRows.cases.length,
          versions: beforeRows.versions.length,
          editors: beforeRows.editors.length,
          holds: beforeRows.holds.length,
        }).toEqual({ cases: 2, versions: 2, editors: 3, holds: 2 });

        // Upgrade through Phase 7 migrations.
        env.addThrough(SUMMARY_MIGRATION);
        expect(env.prisma('deploy')).toContain('All migrations have been successfully applied.');
        expect(env.prisma('status')).toContain('Database schema is up to date!');

        const afterRows = await preUpgradeRows();
        expect(afterRows).toEqual(beforeRows);

        // Legacy nullable Draft preserved, cannot advance, but can withdraw with reason.
        const legacyRow = (
          await pool.query(
            'SELECT state, report_date, source_snapshot FROM season_summary_version WHERE id=$1',
            [s1Draft],
          )
        ).rows[0];
        expect(legacyRow).toEqual({ state: 'DRAFT', report_date: null, source_snapshot: null });
        await expect(
          pool.query(
            "UPDATE season_summary_version SET state='SUBMITTED', submitted_at=now() WHERE id=$1",
            [s1Draft],
          ),
        ).rejects.toMatchObject({ code: '23514' });
        await pool.query(
          "UPDATE season_summary_version SET state='WITHDRAWN', decided_at=now(), decided_by=$2, decision_reason='Withdraw legacy draft' WHERE id=$1",
          [s1Draft, decider],
        );

        // Valid v1 confirmed snapshot, editors, pointer and released hold remain intact.
        const confirmedAfter = (
          await pool.query(
            'SELECT c.current_confirmed_version_id, v.state, public.is_valid_summary_snapshot(v.source_snapshot) AS ok FROM season_summary_case c JOIN season_summary_version v ON v.id=c.current_confirmed_version_id WHERE c.id=$1',
            [s2Case],
          )
        ).rows[0];
        expect(confirmedAfter).toEqual({
          current_confirmed_version_id: s2V1,
          state: 'CONFIRMED',
          ok: true,
        });
      } finally {
        rmSync(env.dir, { recursive: true, force: true });
      }
    });
  }, 240000);

  test('preflight halts cleanly on duplicate active summary, malformed snapshot, and orphan ranking reference', async () => {
    for (const fault of ['duplicate-live', 'malformed-snapshot', 'orphan-ranking-ref'] as const) {
      await withDisposableDb('upgrade', async (_name, url, pool) => {
        const env = makeTempPrismaEnv(url);
        try {
          env.addThrough(RANKING_MIGRATION);
          expect(env.prisma('deploy')).toContain('All migrations have been successfully applied.');
          const { actor } = await seedAccounts(pool);
          const client = await pool.connect();
          let seasonId: string;
          let regId: string;
          try {
            const s = await createPhase5SchemaSeason(client, actor, actor, 'PFL1');
            seasonId = s.seasonId;
            regId = s.regulationId;
          } finally {
            client.release();
          }
          const caseId = randomUUID();
          await pool.query('INSERT INTO season_summary_case(id,season_id) VALUES($1,$2)', [
            caseId,
            seasonId,
          ]);
          const v1 = randomUUID();
          const v2 = randomUUID();
          if (fault === 'duplicate-live') {
            await pool.query(
              'INSERT INTO season_summary_version(id,season_id,case_id,version_number,prepared_by) VALUES($1,$2,$3,1,$4)',
              [v1, seasonId, caseId, actor],
            );
            await pool.query(
              'INSERT INTO season_summary_version(id,season_id,case_id,version_number,prepared_by) VALUES($1,$2,$3,2,$4)',
              [v2, seasonId, caseId, actor],
            );
            await pool.query(
              "UPDATE season_summary_version SET state='SUBMITTED', submitted_at=now() WHERE id=$1",
              [v2],
            );
          } else if (fault === 'malformed-snapshot') {
            await pool.query(
              'INSERT INTO season_summary_version(id,season_id,case_id,version_number,prepared_by,source_snapshot) VALUES($1,$2,$3,1,$4,$5::jsonb)',
              [v1, seasonId, caseId, actor, '{"basis":{},"content":{"foo":1}}'],
            );
          } else {
            const orphanSnap = makeValidSummarySnapshot({
              regulationVersionId: regId,
              rankingResolutionVersionIds: [randomUUID()],
            });
            await pool.query(
              'INSERT INTO season_summary_version(id,season_id,case_id,version_number,prepared_by,report_date,basis_statistics_revision,source_snapshot) VALUES($1,$2,$3,1,$4,$5,1,$6::jsonb)',
              [v1, seasonId, caseId, actor, '2026-12-28', JSON.stringify(orphanSnap)],
            );
          }

          const expectedDiagnostic =
            fault === 'duplicate-live'
              ? /Preflight failed: duplicate active season_summary_version for cases:/
              : fault === 'malformed-snapshot'
                ? /Preflight failed: malformed source_snapshot on versions:/
                : /Preflight failed: orphan or cross-season source_snapshot references on versions:/;
          const rowsBefore = (
            await pool.query(
              'SELECT id, state, version_number, source_snapshot FROM season_summary_version WHERE case_id=$1 ORDER BY version_number',
              [caseId],
            )
          ).rows;
          expect(rowsBefore).toHaveLength(fault === 'duplicate-live' ? 2 : 1);

          // Verify direct SQL migration emits exact SQLSTATE 23514 and fault-specific Preflight diagnostic.
          await expect(
            pool.query(
              readFileSync(
                resolve('prisma/migrations', SUMMARY_MIGRATION, 'migration.sql'),
                'utf8',
              ),
            ),
          ).rejects.toMatchObject({
            code: '23514',
            message: expect.stringMatching(expectedDiagnostic),
          });
          await pool.query('ROLLBACK').catch(() => {});

          env.addThrough(SUMMARY_MIGRATION);
          let err: unknown;
          try {
            env.prisma('deploy');
          } catch (caught) {
            err = caught;
          }
          expect(err).toBeDefined();
          // Historical rows are preserved exactly on preflight halt.
          const rowsAfter = (
            await pool.query(
              'SELECT id, state, version_number, source_snapshot FROM season_summary_version WHERE case_id=$1 ORDER BY version_number',
              [caseId],
            )
          ).rows;
          expect(rowsAfter).toEqual(rowsBefore);
        } finally {
          rmSync(env.dir, { recursive: true, force: true });
        }
      });
    }
  }, 240000);

  test('D088 pg_dump/pg_restore preserves ranking, nonempty order IDs, scoped editors, legacy rows, holds and empty search_path guards', async () => {
    const driver = detectDumpRestore();
    if (driver.kind === 'none') {
      throw new Error(
        'D088 restore verification requires docker PHASE7_PG_CONTAINER or native pg_dump >= 17.',
      );
    }

    await withDisposableDb('restore', async (srcName, srcUrl, srcPool) => {
      const env = makeTempPrismaEnv(srcUrl);
      const dstName = `whistle_test_phase7_restored_${randomUUID().replaceAll('-', '').slice(0, 12)}`;
      const dstParsed = new URL(controlUrl);
      dstParsed.pathname = `/${dstName}`;
      const dstUrl = assertIsolatedTarget(dstParsed.href);
      let dstPool: Pool | undefined;
      let destinationCreated = false;
      try {
        env.addThrough(SUMMARY_MIGRATION);
        expect(env.prisma('deploy')).toContain('All migrations have been successfully applied.');
        const { actor, decider, editor } = await seedAccounts(srcPool);
        const client = await srcPool.connect();
        let seasonId: string;
        let rankingVersionId: string;
        let summaryCaseId: string;
        let summaryVersionId: string;
        let holdReviewCaseId: string;
        try {
          const s = await createPhase5SchemaSeason(client, actor, decider, 'RST1');
          seasonId = s.seasonId;
          const r1 = await phase5ReportFixtures(client, actor, s).pending();
          await confirmPhase5Report(client, r1.versionId, decider);
          await client.query('UPDATE match SET official_report_version_id=$1 WHERE id=$2', [
            r1.versionId,
            r1.matchId,
          ]);
          const r2VersionId = randomUUID();
          await client.query(
            `INSERT INTO match_report_version(
              id,season_id,case_id,match_id,version_number,prepared_by,
              regulation_version_id,actual_kickoff,actual_end,entered_home_score,entered_away_score,
              referee_name,original_report_reference,signature_checked_by,signature_checked_at,
              base_official_report_version_id,correction_reason
            )
            SELECT $1,season_id,case_id,match_id,2,prepared_by,
              regulation_version_id,actual_kickoff,actual_end,entered_home_score,entered_away_score,
              referee_name,original_report_reference,signature_checked_by,signature_checked_at,
              id,'Correction for recheck'
            FROM match_report_version WHERE id=$2`,
            [r2VersionId, r1.versionId],
          );
          await client.query(
            `INSERT INTO match_report_schedule_basis(report_version_id,match_id,reviewed_schedule_revision_id)
             SELECT $1,match_id,reviewed_schedule_revision_id FROM match_report_schedule_basis WHERE report_version_id=$2`,
            [r2VersionId, r1.versionId],
          );
          const r2AppId = randomUUID();
          await client.query(
            `INSERT INTO appearance(id,report_version_id,player_id,club_id,registration_case_id,
              registration_version_id,shirt_number,match_position_code)
             SELECT $1,$2,player_id,club_id,registration_case_id,registration_version_id,shirt_number,match_position_code
             FROM appearance WHERE id=$3`,
            [r2AppId, r2VersionId, r1.appearanceId],
          );
          await client.query(
            `INSERT INTO appearance(id,report_version_id,player_id,club_id,registration_case_id,
              registration_version_id,shirt_number,match_position_code)
             SELECT gen_random_uuid(),$1,player_id,club_id,registration_case_id,registration_version_id,shirt_number,match_position_code
             FROM appearance WHERE report_version_id=$2 AND id<>$3`,
            [r2VersionId, r1.versionId, r1.appearanceId],
          );
          await client.query(
            `INSERT INTO goal_event(id,report_version_id,appearance_id,goal_type_id,main_minute,added_minute)
             SELECT gen_random_uuid(),$1,$2,goal_type_id,main_minute,added_minute
             FROM goal_event WHERE report_version_id=$3`,
            [r2VersionId, r2AppId, r1.versionId],
          );
          await client.query(
            "UPDATE match_report_version SET state='PENDING',submitted_at=now() WHERE id=$1",
            [r2VersionId],
          );
          await confirmPhase5Report(client, r2VersionId, decider);
          const r2 = { versionId: r2VersionId };

          // Seed ranking obligation, case, approved ORDER, clubs, recheck & scope link inside a single transaction
          // so deferred constraint triggers (complete_ranking_order) verify once club rows exist.
          const obligationId = randomUUID();
          const rkCaseId = randomUUID();
          rankingVersionId = randomUUID();
          const clubs = [s.clubs[0].clubId, s.clubs[1].clubId].sort();
          await client.query('BEGIN');
          try {
            await client.query(
              'INSERT INTO ranking_obligation(id,season_id,club_ids,positions,stakes) VALUES($1,$2,$3::uuid[],$4::int[],$5::text[])',
              [obligationId, seasonId, clubs, [1, 2], ['CHAMPION']],
            );
            await client.query(
              'INSERT INTO ranking_resolution_case(id,season_id,obligation_id) VALUES($1,$2,$3)',
              [rkCaseId, seasonId, obligationId],
            );
            await client.query(
              `INSERT INTO ranking_resolution_version(id,season_id,case_id,version_number,kind,prepared_by,basis_statistics_revision,source_snapshot,sporting_basis,evidence_mode,played_on,playoff_summary,original_reference)
               VALUES($1,$2,$3,1,'ORDER',$4,1,'{"officialReportVersionIds":[]}'::jsonb,'{"regular":true}'::jsonb,'FRESH','2026-12-20','Playoff summary','BB-RST-01')`,
              [rankingVersionId, seasonId, rkCaseId, actor],
            );
            await client.query(
              'INSERT INTO ranking_resolution_version_editor(version_id,account_id) VALUES($1,$2),($1,$3)',
              [rankingVersionId, actor, editor],
            );
            await client.query(
              'INSERT INTO ranking_resolution_club(resolution_version_id,season_id,club_id,affected_position,resolved_order) VALUES($1,$2,$3,1,1),($1,$2,$4,2,2)',
              [rankingVersionId, seasonId, clubs[0], clubs[1]],
            );
            await client.query(
              "UPDATE ranking_resolution_version SET state='SUBMITTED',submitted_at=now() WHERE id=$1",
              [rankingVersionId],
            );
            await client.query(
              "UPDATE ranking_resolution_version SET state='APPROVED',decided_at=clock_timestamp(),decided_by=$2 WHERE id=$1",
              [rankingVersionId, decider],
            );
            await client.query(
              'UPDATE ranking_resolution_case SET current_approved_version_id=$2 WHERE id=$1',
              [rkCaseId, rankingVersionId],
            );
            const recheckId = randomUUID();
            await client.query(
              `INSERT INTO ranking_recheck(id,season_id,approved_version_id,correction_version_id,old_references,new_references,before_facts,after_facts,outcome,actor_id)
               VALUES($1,$2,$3,$4,'{}'::jsonb,'{}'::jsonb,'{}'::jsonb,'{}'::jsonb,'UNCHANGED',$5)`,
              [recheckId, seasonId, rankingVersionId, r2.versionId, decider],
            );
            await client.query(
              'INSERT INTO ranking_scope_link(season_id,recheck_id,obligation_id) VALUES($1,$2,$3)',
              [seasonId, recheckId, obligationId],
            );
            await client.query('COMMIT');
          } catch (error) {
            await client.query('ROLLBACK');
            throw error;
          }

          // Seed confirmed summary referencing nonempty rankingResolutionVersionIds + scoped editor + released hold.
          const regId = s.regulationId;
          const snap = makeValidSummarySnapshot(
            {
              regulationVersionId: regId,
              officialReportVersionIds: [r1.versionId],
              rankingResolutionVersionIds: [rankingVersionId],
            },
            'RST1',
          );
          summaryCaseId = randomUUID();
          summaryVersionId = randomUUID();
          await client.query('INSERT INTO season_summary_case(id,season_id) VALUES($1,$2)', [
            summaryCaseId,
            seasonId,
          ]);
          await client.query(
            `INSERT INTO season_summary_version(id,season_id,case_id,version_number,prepared_by,report_date,basis_statistics_revision,source_snapshot)
             VALUES($1,$2,$3,1,$4,'2026-12-28',1,$5::jsonb)`,
            [summaryVersionId, seasonId, summaryCaseId, actor, JSON.stringify(snap)],
          );
          await client.query(
            'INSERT INTO season_summary_version_editor(version_id,account_id) VALUES($1,$2)',
            [summaryVersionId, editor],
          );
          await client.query(
            "UPDATE season_summary_version SET state='SUBMITTED',submitted_at=now() WHERE id=$1",
            [summaryVersionId],
          );
          await client.query(
            "UPDATE season_summary_version SET state='CONFIRMED',decided_at=clock_timestamp(),decided_by=$2 WHERE id=$1",
            [summaryVersionId, decider],
          );
          await client.query(
            'UPDATE season_summary_case SET current_confirmed_version_id=$2 WHERE id=$1',
            [summaryCaseId, summaryVersionId],
          );

          // Seed real released eligibility hold link.
          const cause = randomUUID();
          holdReviewCaseId = randomUUID();
          const revVer = randomUUID();
          await client.query(
            "INSERT INTO player_master_correction_basis(id,player_id,source_player_revision,corrected_facts,correction_reason,recorded_by) VALUES($1,$2,2,$3,'Restore hold basis',$4)",
            [
              cause,
              s.clubs[0].playerId,
              JSON.stringify({
                schemaVersion: 1,
                before: { fullName: 'X' },
                after: { fullName: 'Y' },
              }),
              actor,
            ],
          );
          await client.query(
            'INSERT INTO result_eligibility_review_case(id,season_id,match_id,affected_report_version_id,player_master_correction_basis_id) VALUES($1,$2,$3,$4,$5)',
            [holdReviewCaseId, seasonId, r1.matchId, r1.versionId, cause],
          );
          const srcRev = (
            await client.query('SELECT eligibility_revision FROM player WHERE id=$1', [
              s.clubs[0].playerId,
            ])
          ).rows[0].eligibility_revision;
          await client.query(
            `INSERT INTO result_eligibility_review_version(id,season_id,case_id,version_number,prepared_by,assessed_report_version_id,evidence,rationale,reviewed_source_basis,eligibility_basis_digest,disposition)
             VALUES($1,$2,$3,1,$4,$5,'Reviewed','No impact',$6::jsonb,$7,'VERIFIED_NO_IMPACT')`,
            [
              revVer,
              seasonId,
              holdReviewCaseId,
              actor,
              r1.versionId,
              JSON.stringify({ schemaVersion: 1, sourceCauseId: cause, sourceRevision: srcRev }),
              createHash('sha256').update(`restore-hold-${revVer}`).digest('hex'),
            ],
          );
          await client.query(
            "UPDATE result_eligibility_review_version SET state='PENDING',submitted_at=now() WHERE id=$1",
            [revVer],
          );
          await client.query(
            "UPDATE result_eligibility_review_version SET state='APPROVED',decided_at=clock_timestamp(),decided_by=$2 WHERE id=$1",
            [revVer, decider],
          );
          await client.query(
            'UPDATE result_eligibility_review_case SET current_decision_version_id=$2 WHERE id=$1',
            [holdReviewCaseId, revVer],
          );
          await client.query(
            'INSERT INTO season_summary_eligibility_hold(summary_case_id,review_case_id,season_id) VALUES($1,$2,$3)',
            [summaryCaseId, holdReviewCaseId, seasonId],
          );
          await client.query(
            'UPDATE season_summary_eligibility_hold SET released_at=clock_timestamp(), released_by_review_version_id=$3 WHERE summary_case_id=$1 AND review_case_id=$2',
            [summaryCaseId, holdReviewCaseId, revVer],
          );

          // Seed a preserved legacy nullable summary Draft in a second season.
          const sLegacy = await createPhase5SchemaSeason(client, actor, decider, 'RST2');
          const legCase = randomUUID();
          const legDraft = randomUUID();
          await client.query('INSERT INTO season_summary_case(id,season_id) VALUES($1,$2)', [
            legCase,
            sLegacy.seasonId,
          ]);
          await client.query('BEGIN');
          try {
            await client.query(
              'ALTER TABLE season_summary_version DISABLE TRIGGER summary_version_guard',
            );
            await client.query(
              'INSERT INTO season_summary_version(id,season_id,case_id,version_number,prepared_by) VALUES($1,$2,$3,1,$4)',
              [legDraft, sLegacy.seasonId, legCase, actor],
            );
            await client.query('COMMIT');
          } catch (error) {
            await client.query('ROLLBACK');
            throw error;
          } finally {
            await client.query(
              'ALTER TABLE season_summary_version ENABLE TRIGGER summary_version_guard',
            );
          }
        } finally {
          client.release(true);
        }

        const before = await captureDigest(srcPool);
        expect(before.counts.ranking_resolution_version).toBe(1);
        expect(before.counts.ranking_resolution_version_editor).toBe(2);
        expect(before.counts.ranking_recheck).toBe(1);
        expect(before.counts.ranking_scope_link).toBe(1);
        expect(before.counts.season_summary_version).toBe(2);
        expect(before.counts.season_summary_version_editor).toBe(3);
        expect(before.counts.season_summary_eligibility_hold).toBe(1);

        await control.query(`CREATE DATABASE "${dstName}"`);
        destinationCreated = true;
        const dumpFile =
          driver.kind === 'docker' ? `/tmp/${srcName}.dump` : join(env.dir, 'p7.dump');
        try {
          if (driver.kind === 'docker') {
            execFileSync(
              'docker',
              [
                'exec',
                driver.container,
                'pg_dump',
                '-U',
                'postgres',
                '-Fc',
                '-d',
                srcName,
                '-f',
                dumpFile,
              ],
              { stdio: ['ignore', 'pipe', 'pipe'], timeout: 90000 },
            );
            execFileSync(
              'docker',
              [
                'exec',
                driver.container,
                'pg_restore',
                '-U',
                'postgres',
                '--exit-on-error',
                '-d',
                dstName,
                dumpFile,
              ],
              { stdio: ['ignore', 'pipe', 'pipe'], timeout: 90000 },
            );
          } else {
            execFileSync('pg_dump', ['-Fc', '-d', srcUrl, '-f', dumpFile], {
              stdio: ['ignore', 'pipe', 'pipe'],
              timeout: 90000,
            });
            execFileSync('pg_restore', ['--exit-on-error', '-d', dstUrl, dumpFile], {
              stdio: ['ignore', 'pipe', 'pipe'],
              timeout: 90000,
            });
          }

          dstPool = new Pool({ connectionString: dstUrl, connectionTimeoutMillis: 5000 });
          const after = await captureDigest(dstPool);
          console.log(
            'T054_RESTORE_BEFORE',
            JSON.stringify({ counts: before.counts, digest: before.digest }),
          );
          console.log(
            'T054_RESTORE_AFTER',
            JSON.stringify({ counts: after.counts, digest: after.digest }),
          );
          expect(after.counts).toEqual(before.counts);
          expect(after.digest).toBe(before.digest);

          // Verify empty search_path validation and post-restore constraints on restored DB.
          const verifyClient = await dstPool.connect();
          try {
            await verifyClient.query('BEGIN');
            await verifyClient.query("SET LOCAL search_path TO ''");
            expect(
              (
                await verifyClient.query(
                  "SELECT public.is_valid_summary_snapshot('{}'::jsonb) AS ok",
                )
              ).rows[0].ok,
            ).toBe(false);
            expect(
              (
                await verifyClient.query(
                  'SELECT public.is_valid_summary_snapshot(source_snapshot) AS ok FROM public.season_summary_version WHERE id=$1',
                  [summaryVersionId],
                )
              ).rows[0].ok,
            ).toBe(true);
            await verifyClient.query(
              'ALTER TABLE public.season_summary_version VALIDATE CONSTRAINT summary_snapshot_object',
            );
            await verifyClient.query('ROLLBACK');

            // Confirm restored DB still enforces summary_version_guard trigger specifically
            // (NULL snapshot passes CHECK summary_snapshot_object and is rejected only by the trigger).
            await verifyClient.query('BEGIN');
            await expect(
              verifyClient.query(
                `INSERT INTO season_summary_version(id,season_id,case_id,version_number,prepared_by,report_date,basis_statistics_revision,source_snapshot)
                 VALUES($1,$2,$3,2,$4,NULL,NULL,NULL)`,
                [randomUUID(), seasonId, summaryCaseId, actor],
              ),
            ).rejects.toMatchObject({
              code: '23514',
              message: expect.stringContaining(
                'New summary draft requires report_date, basis_statistics_revision, and valid source_snapshot',
              ),
            });
            await verifyClient.query('ROLLBACK');
          } finally {
            verifyClient.release();
          }

          // Confirm nonempty rankingResolutionVersionIds & released hold survived intact.
          const restoredMeta = (
            await dstPool.query(
              `SELECT jsonb_array_length(v.source_snapshot->'basis'->'rankingResolutionVersionIds') AS rk_count,
                      h.released_at IS NOT NULL AS hold_released
               FROM season_summary_version v
               JOIN season_summary_eligibility_hold h ON h.summary_case_id = v.case_id
               WHERE v.id = $1 AND h.review_case_id = $2`,
              [summaryVersionId, holdReviewCaseId],
            )
          ).rows[0];
          expect(restoredMeta).toEqual({ rk_count: 1, hold_released: true });
        } finally {
          if (driver.kind === 'docker') {
            try {
              execFileSync('docker', ['exec', driver.container, 'rm', '-f', dumpFile], {
                stdio: 'ignore',
                timeout: 15000,
              });
            } catch {
              // Best-effort cleanup of temp dump inside disposable container.
            }
          }
        }
      } finally {
        await dstPool?.end();
        if (destinationCreated) await dropTestDatabase(control, dstName);
        rmSync(env.dir, { recursive: true, force: true });
      }
    });
  }, 240000);
});
