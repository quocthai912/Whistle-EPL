import { randomUUID } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { Pool, type PoolClient } from 'pg';
import { assertIsolatedTarget } from '../fixtures/isolated-target.guard';
import { dropTestDatabase } from '../fixtures/drop-test-database';
import {
  createPhase5SchemaSeason,
  phase5ReportFixtures,
  confirmPhase5Report,
} from '../fixtures/phase-5-schema';

import * as recovery from '../../scripts/phase5-migration-recovery.cjs';

describe('immutable Results migration recovery and real 003 to 005 upgrade', () => {
  const url = assertIsolatedTarget(process.env.TEST_DATABASE_URL ?? '');
  const control = new Pool({ connectionString: url, connectionTimeoutMillis: 5000 });
  afterAll(async () => {
    await control.end();
  });
  it.each([
    'first validation',
    'second validation',
    'after repair before bookkeeping',
    'already repaired by 003',
    'historical prefix',
  ])(
    'verifies the immutable migration boundary: %s',
    async (stage) => {
      const historicalPrefix = stage === 'historical prefix';
      if (historicalPrefix) stage = 'first validation';
      const name = `whistle_test_phase5_integration_migration_${randomUUID().replaceAll('-', '').slice(0, 12)}`;
      const target = new URL(url);
      target.pathname = `/${name}`;
      assertIsolatedTarget(target.href);
      const workRoot = resolve('../.verification/pr283-r2/migrations');
      mkdirSync(workRoot, { recursive: true });
      const directory = mkdtempSync(join(workRoot, 'attempt-'));
      const migrations = join(directory, 'migrations');
      mkdirSync(migrations);
      const config = join(directory, 'prisma.config.cjs');
      writeFileSync(
        config,
        `const {defineConfig}=require(${JSON.stringify(require.resolve('prisma/config'))});module.exports=defineConfig({schema:${JSON.stringify(resolve('prisma/schema.prisma'))},migrations:{path:${JSON.stringify(migrations)}},datasource:{url:process.env.DATABASE_URL}});`,
      );
      cpSync(
        resolve('prisma/migrations/migration_lock.toml'),
        join(migrations, 'migration_lock.toml'),
      );
      const installed = new Set<string>();
      const addThrough = (last: string) => {
        for (const migration of readdirSync('prisma/migrations')
          .filter(
            (item) =>
              /^\d/.test(item) &&
              item <= last &&
              !(historicalPrefix && item === '202612100001a_progression_preflight'),
          )
          .sort()) {
          if (!installed.has(migration))
            cpSync(resolve('prisma/migrations', migration), join(migrations, migration), {
              recursive: true,
            });
          installed.add(migration);
        }
      };
      const prisma = (...args: string[]) =>
        execFileSync(
          process.execPath,
          [resolve('node_modules/prisma/build/index.js'), 'migrate', ...args, '--config', config],
          {
            cwd: process.cwd(),
            env: { ...process.env, DATABASE_URL: target.href },
            encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'pipe'],
            timeout: 60000,
          },
        );
      let created = false;
      let db: PoolClient | undefined;
      let pool: Pool | undefined;
      const priorDrain = process.env.PHASE5_MIGRATION_WRITES_DRAINED;
      try {
        await control.query(`CREATE DATABASE "${name}"`);
        created = true;
        pool = new Pool({
          connectionString: target.href,
          connectionTimeoutMillis: 5000,
          statement_timeout: 45000,
        });
        db = await pool.connect();
        addThrough('202612110002_eligibility_basis_digest');
        expect(prisma('deploy')).toContain('All migrations have been successfully applied.');
        const actor = randomUUID(),
          decider = randomUUID();
        for (const [id, code] of [
          [actor, 'MIG_ACTOR'],
          [decider, 'MIG_DECIDER'],
        ])
          await db.query(
            "INSERT INTO account(id,personnel_code,full_name,username,password_hash,must_change_password) VALUES($1,$2,$2,$3,'$argon2id$v=19$m=19456,t=2,p=1$fixture$fixture',true)",
            [id, code, code.toLowerCase()],
          );
        const season = await createPhase5SchemaSeason(
          db,
          actor,
          decider,
          randomUUID().slice(0, 8).toUpperCase(),
        );
        const report = await phase5ReportFixtures(db, actor, season).pending();
        await confirmPhase5Report(db, report.versionId, decider);
        await db.query('UPDATE match SET official_report_version_id=$1 WHERE id=$2', [
          report.versionId,
          report.matchId,
        ]);
        const cause = randomUUID(),
          review = randomUUID(),
          version = randomUUID(),
          summary = randomUUID();
        await db.query(
          "INSERT INTO player_master_correction_basis(id,player_id,source_player_revision,corrected_facts,correction_reason,recorded_by) VALUES($1,$2,2,$3,'Fixture correction',$4)",
          [
            cause,
            season.clubs[0].playerId,
            JSON.stringify({
              schemaVersion: 1,
              before: { fullName: 'Before' },
              after: { fullName: 'After' },
            }),
            actor,
          ],
        );
        await db.query(
          'INSERT INTO result_eligibility_review_case(id,season_id,match_id,affected_report_version_id,player_master_correction_basis_id) VALUES($1,$2,$3,$4,$5)',
          [review, season.seasonId, report.matchId, report.versionId, cause],
        );
        await db.query(
          'INSERT INTO result_eligibility_review_version(id,season_id,case_id,version_number,prepared_by) VALUES($1,$2,$3,1,$4)',
          [version, season.seasonId, review, actor],
        );
        await db.query('INSERT INTO season_summary_case(id,season_id) VALUES($1,$2)', [
          summary,
          season.seasonId,
        ]);
        await db.query(
          'INSERT INTO season_summary_eligibility_hold(summary_case_id,review_case_id,season_id) VALUES($1,$2,$3)',
          [summary, review, season.seasonId],
        );
        const sourceRevision = (
          await db.query('SELECT revision FROM player WHERE id=$1', [season.clubs[0].playerId])
        ).rows[0].revision;
        await db.query(
          "UPDATE result_eligibility_review_version SET assessed_report_version_id=$1,evidence='Reviewed evidence',rationale='No sporting impact',reviewed_source_basis=$2,disposition='VERIFIED_NO_IMPACT' WHERE id=$3",
          [
            report.versionId,
            JSON.stringify({ schemaVersion: 1, sourceCauseId: cause, sourceRevision }),
            version,
          ],
        );
        await db.query(
          "UPDATE result_eligibility_review_version SET state='PENDING',submitted_at=now() WHERE id=$1",
          [version],
        );
        await db.query(
          "UPDATE result_eligibility_review_version SET state='APPROVED',decided_at=clock_timestamp(),decided_by=$1 WHERE id=$2",
          [decider, version],
        );
        await db.query(
          'UPDATE result_eligibility_review_case SET current_decision_version_id=$1 WHERE id=$2',
          [version, review],
        );
        addThrough('202612110004_results_review_remediation');
        prisma('deploy');
        // The pre-005 guard actually admitted a null-proof release AFTER 003 repaired it.
        if (stage !== 'already repaired by 003')
          await db.query(
            'UPDATE season_summary_eligibility_hold SET released_at=clock_timestamp(),released_by_review_version_id=$1 WHERE summary_case_id=$2',
            [version, summary],
          );
        await db.query("UPDATE season SET state='CLOSED' WHERE id=$1", [season.seasonId]);
        await db.query('UPDATE maintenance_state SET closed=true');
        process.env.PHASE5_MIGRATION_WRITES_DRAINED = 'YES';
        // Persist/parse exactly like the operator checkpoint file (Dates become JSON strings).
        const saved: recovery.Checkpoint = JSON.parse(
          JSON.stringify(await recovery.checkpoint(db)),
        );
        const history = (
          await db.query(
            'SELECT to_jsonb(v) AS value FROM result_eligibility_review_version v WHERE id=$1',
            [version],
          )
        ).rows[0].value;
        const hold = (
          await db.query(
            'SELECT opened_at::text AS opened FROM season_summary_eligibility_hold WHERE summary_case_id=$1',
            [summary],
          )
        ).rows[0];
        const before = (
          await db.query(
            'SELECT result_review_revision,statistics_revision FROM season WHERE id=$1',
            [season.seasonId],
          )
        ).rows[0];
        if (stage === 'already repaired by 003') {
          const unchangedHold = (
            await db.query(
              'SELECT to_jsonb(h) AS value FROM season_summary_eligibility_hold h WHERE summary_case_id=$1',
              [summary],
            )
          ).rows[0].value;
          addThrough(recovery.migration);
          prisma('deploy');
          expect(
            (
              await db.query(
                'SELECT to_jsonb(h) AS value FROM season_summary_eligibility_hold h WHERE summary_case_id=$1',
                [summary],
              )
            ).rows[0].value,
          ).toEqual(unchangedHold);
          // Characterization of unresolved finding 2, NOT a passing changed-only repair claim.
          expect(
            (
              await db.query('SELECT result_review_revision FROM season WHERE id=$1', [
                season.seasonId,
              ])
            ).rows[0].result_review_revision,
          ).toBe(String(BigInt(before.result_review_revision) + 1n));
          return;
        }
        if (stage === 'after repair before bookkeeping') {
          await db.query(
            `CREATE FUNCTION test_migration_fault() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.migration_name='${recovery.migration}' AND NEW.finished_at IS NOT NULL THEN RAISE EXCEPTION 'Injected bookkeeping interruption'; END IF; RETURN NEW; END; $$; CREATE TRIGGER test_migration_fault BEFORE UPDATE ON _prisma_migrations FOR EACH ROW EXECUTE FUNCTION test_migration_fault()`,
          );
        } else {
          const table =
            stage === 'first validation'
              ? 'match_report_version_editor'
              : 'match_progression_correction_version_editor';
          await db.query(
            `CREATE FUNCTION test_migration_fault() RETURNS event_trigger LANGUAGE plpgsql AS $$ BEGIN IF EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='${table}'::regclass AND contype='f' AND confdeltype='c' AND convalidated) THEN RAISE EXCEPTION 'Injected validation interruption at ${table}; first=%; second=%',
              (SELECT convalidated::text FROM pg_constraint WHERE conname='match_report_version_editor_version_id_fkey'),
              (SELECT convalidated::text FROM pg_constraint WHERE conname='match_progression_correction_version_editor_version_id_fkey'); END IF; END; $$; CREATE EVENT TRIGGER test_migration_fault ON ddl_command_end WHEN TAG IN ('ALTER TABLE') EXECUTE FUNCTION test_migration_fault()`,
          );
        }
        addThrough(recovery.migration);
        let interrupted: unknown;
        try {
          prisma('deploy');
        } catch (error) {
          interrupted = error;
        }
        expect(interrupted).toBeDefined();
        const diagnostic = String((interrupted as { stderr?: string }).stderr ?? '');
        if (stage === 'first validation')
          expect(diagnostic).toContain(
            'Injected validation interruption at match_report_version_editor; first=true; second=false',
          );
        if (stage === 'second validation')
          expect(diagnostic).toContain(
            'Injected validation interruption at match_progression_correction_version_editor; first=true; second=true',
          );
        if (stage === 'after repair before bookkeeping')
          expect(diagnostic).toContain('Injected bookkeeping interruption');
        if (stage === 'after repair before bookkeeping')
          await db.query(
            'DROP TRIGGER test_migration_fault ON _prisma_migrations; DROP FUNCTION test_migration_fault()',
          );
        else
          await db.query(
            'DROP EVENT TRIGGER test_migration_fault; DROP FUNCTION test_migration_fault()',
          );
        if (stage === 'after repair before bookkeeping') {
          const damaged = await recovery.rows(db),
            damagedSchema = await recovery.schema(db);
          await expect(recovery.rollback(db, saved)).rejects.toThrow('Business rows changed');
          expect(await recovery.rows(db)).toEqual(damaged);
          expect(await recovery.schema(db)).toEqual(damagedSchema);
          expect((await db.query('SELECT closed FROM maintenance_state')).rows[0].closed).toBe(
            true,
          );
          return;
        }
        expect(
          (
            await db.query(
              "SELECT count(*)::int AS count FROM pg_constraint WHERE conname='results_summary_season_key'",
            )
          ).rows[0].count,
        ).toBe(0);
        await recovery.rollback(db, saved);
        expect(await recovery.rows(db)).toEqual(saved.rows);
        expect(await recovery.schema(db)).toEqual(saved.schema);
        // Recovery itself may be retried before the operator resolves the failed attempt.
        await recovery.rollback(db, saved);
        expect(await recovery.rows(db)).toEqual(saved.rows);
        expect(await recovery.schema(db)).toEqual(saved.schema);
        prisma('resolve', '--rolled-back', recovery.migration);
        expect(prisma('deploy')).toContain('All migrations have been successfully applied.');
        const validated = (
          await db.query(
            "SELECT convalidated FROM pg_constraint WHERE connamespace='public'::regnamespace AND conname=ANY($1::text[])",
            [saved.originalKeys.map((key) => key.name)],
          )
        ).rows;
        expect(validated).toHaveLength(4);
        expect(validated.every((key) => key.convalidated)).toBe(true);
        expect(
          (
            await db.query(
              'SELECT opened_at::text AS opened,released_at,released_by_review_version_id FROM season_summary_eligibility_hold WHERE summary_case_id=$1',
              [summary],
            )
          ).rows[0],
        ).toEqual({ ...hold, released_at: null, released_by_review_version_id: null });
        expect(
          (
            await db.query(
              'SELECT to_jsonb(v) AS value FROM result_eligibility_review_version v WHERE id=$1',
              [version],
            )
          ).rows[0].value,
        ).toEqual(history);
        expect(
          (
            await db.query(
              'SELECT state,result_review_revision,statistics_revision FROM season WHERE id=$1',
              [season.seasonId],
            )
          ).rows[0],
        ).toEqual({
          state: 'CLOSED',
          result_review_revision: String(BigInt(before.result_review_revision) + 1n),
          statistics_revision: before.statistics_revision,
        });
        expect(
          (
            await db.query('SELECT needs_eligibility_review FROM season_summary_case WHERE id=$1', [
              summary,
            ])
          ).rows[0].needs_eligibility_review,
        ).toBe(true);
        const stable = await recovery.rows(db);
        prisma('deploy');
        expect(await recovery.rows(db)).toEqual(stable);
      } finally {
        if (priorDrain === undefined) delete process.env.PHASE5_MIGRATION_WRITES_DRAINED;
        else process.env.PHASE5_MIGRATION_WRITES_DRAINED = priorDrain;
        db?.release(true);
        await pool?.end();
        if (created) await dropTestDatabase(control, name);
        rmSync(directory, { recursive: true, force: true });
      }
    },
    180000,
  );
});
