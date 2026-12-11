const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { randomUUID, createHash } = require('node:crypto');
const assert = require('node:assert/strict');
// Run from the repository root with the admitted PHASE 5 test profile.
const root = process.cwd();
fs.mkdirSync(path.resolve('.verification/results-completion'), { recursive: true });
const { Pool } = require(path.resolve('backend/node_modules/pg'));
const ts = require(path.resolve('node_modules/typescript'));
const { DatabaseService } = require(path.resolve('backend/dist/platform/database.service'));
const { SeasonStatistics } = require(
  path.resolve('backend/dist/statistics-reporting/season-statistics.service'),
);
const controlUrl = new URL(process.env.TEST_DATABASE_URL);
assert.equal(process.env.NODE_ENV, 'test');
assert.equal(controlUrl.hostname, '127.0.0.1');
assert.equal(controlUrl.pathname, '/whistle_test_phase5_integration');
assert(!process.env.DATABASE_URL);
const token = randomUUID().replaceAll('-', '').slice(0, 12);
const sourceName = `whistle_test_phase5_integration_restore_source_${token}`;
const targetName = `whistle_test_phase5_restore_${token}`;
assert(/^whistle_test_phase5_integration_restore_source_[a-f0-9]{12}$/.test(sourceName));
assert(/^whistle_test_phase5_restore_[a-f0-9]{12}$/.test(targetName));
const sourceUrl = new URL(controlUrl);
sourceUrl.pathname = '/' + sourceName;
const targetUrl = new URL(controlUrl);
targetUrl.pathname = '/' + targetName;
const container = (
  process.env.PHASE5_TEST_CONTAINER ||
  fs.readFileSync('.verification/foundation/container-name.txt', 'utf8')
).trim();
assert(/^whistle-foundation-[a-f0-9]{8}$/.test(container));
const info = JSON.parse(execFileSync('docker', ['inspect', container], { encoding: 'utf8' }))[0];
assert.equal(info.Image, 'sha256:839fbb5a4942a7758dd93e18b42ea5649807491a0545b5eeeb8f0b8bb11857a5');
assert(!info.Mounts.some((m) => m.Type === 'bind'));
assert.equal(info.NetworkSettings.Ports['5432/tcp'][0].HostPort, controlUrl.port);
const control = new Pool({ connectionString: controlUrl.href });
let source, target, database;
let sourceCreated = false,
  targetCreated = false;
const docker = (args) =>
  execFileSync('docker', ['exec', container, ...args], {
    encoding: 'utf8',
    maxBuffer: 4 * 1024 * 1024,
  });
const sha = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
async function tableDigests(pool) {
  const tables = (
    await pool.query("SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename")
  ).rows;
  const result = {};
  for (const { tablename } of tables) {
    assert(/^[a-z_][a-z0-9_]*$/.test(tablename));
    result[tablename] = (
      await pool.query(
        `SELECT count(*)::int AS count,md5(coalesce(string_agg(to_jsonb(t)::text,E'\\n' ORDER BY to_jsonb(t)::text),'')) AS digest FROM "${tablename}" t`,
      )
    ).rows[0];
  }
  return result;
}
async function schemaDigest(pool, label) {
  const result = {};
  result.constraints = (
    await pool.query(
      "SELECT r.relname,c.conname,c.contype AS type,c.convalidated AS validated,c.connoinherit AS no_inherit,pg_get_expr(c.conbin,c.conrelid) AS expression,pg_get_constraintdef(c.oid) AS definition FROM pg_constraint c JOIN pg_class r ON r.oid=c.conrelid JOIN pg_namespace n ON n.oid=r.relnamespace WHERE n.nspname='public' ORDER BY r.relname,c.conname",
    )
  ).rows;
  result.triggers = (
    await pool.query(
      "SELECT r.relname,t.tgname,t.tgenabled,pg_get_triggerdef(t.oid) AS definition FROM pg_trigger t JOIN pg_class r ON r.oid=t.tgrelid JOIN pg_namespace n ON n.oid=r.relnamespace WHERE n.nspname='public' AND NOT t.tgisinternal ORDER BY r.relname,t.tgname",
    )
  ).rows;
  result.functions = (
    await pool.query(
      "SELECT p.proname,pg_get_function_identity_arguments(p.oid) AS arguments,pg_get_functiondef(p.oid) AS definition FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.prokind='f' ORDER BY p.proname,arguments",
    )
  ).rows;
  result.indexes = (
    await pool.query(
      "SELECT tablename,indexname,indexdef FROM pg_indexes WHERE schemaname='public' ORDER BY tablename,indexname",
    )
  ).rows;
  if (label)
    fs.writeFileSync(
      `.verification/results-completion/restore-schema-${label}.json`,
      JSON.stringify(result, null, 2),
    );
  // PostgreSQL reparses dumped BETWEEN-derived checks into flattened AND trees.
  // Compare native parse/deparse forms, retaining constraint type/validation/inheritance;
  // do not erase parentheses or ignore constraints. Other definitions compare exactly.
  const normalized = structuredClone(result);
  const client = await pool.connect();
  try {
    for (const row of normalized.constraints) {
      if (row.type === 'c') {
        assert(/^[a-z_][a-z0-9_]*$/.test(row.relname));
        await client.query(
          `CREATE OR REPLACE TEMP VIEW results_restore_check_probe AS SELECT (${row.expression}) AS result FROM public."${row.relname}"`,
        );
        row.definition = (
          await client.query(
            "SELECT pg_get_viewdef('pg_temp.results_restore_check_probe'::regclass) AS definition",
          )
        ).rows[0].definition;
      }
      delete row.expression;
    }
    await client.query('DROP VIEW IF EXISTS pg_temp.results_restore_check_probe');
  } finally {
    client.release();
  }
  return {
    sha256: sha(normalized),
    constraints: result.constraints.length,
    triggers: result.triggers.length,
    functions: result.functions.length,
    indexes: result.indexes.length,
  };
}
(async () => {
  try {
    await control.query(`CREATE DATABASE "${sourceName}"`);
    sourceCreated = true;
    const output = execFileSync(process.env.ComSpec || 'cmd.exe', ['/d', '/c', 'pnpm db:migrate'], {
      cwd: root,
      env: { ...process.env, DATABASE_URL: sourceUrl.href },
      encoding: 'utf8',
      maxBuffer: 4 * 1024 * 1024,
    });
    assert(output.includes('All migrations have been successfully applied.'));
    source = new Pool({ connectionString: sourceUrl.href });
    assert.equal(
      (
        await source.query(
          'SELECT count(*)::int AS count FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL',
        )
      ).rows[0].count,
      25,
    );
    const compiledFixture = path.resolve('.verification/results-completion/restore-fixture.cjs');
    fs.writeFileSync(
      compiledFixture,
      ts.transpileModule(fs.readFileSync('backend/tests/fixtures/phase-5-schema.ts', 'utf8'), {
        compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
      }).outputText,
    );
    const { createPhase5SchemaSeason, phase5ReportFixtures, confirmPhase5Report } = require(
      compiledFixture,
    );
    const client = await source.connect();
    let season;
    try {
      const actor = randomUUID(),
        decider = randomUUID();
      await client.query(
        `INSERT INTO account(id,personnel_code,full_name,username,password_hash,must_change_password) VALUES($1,'RESTORE_ACTOR','Restore fixture actor','restore.actor','$argon2id$v=19$m=19456,t=2,p=1$fixture$fixture',true),($2,'RESTORE_REVIEWER','Restore fixture reviewer','restore.reviewer','$argon2id$v=19$m=19456,t=2,p=1$fixture$fixture',true)`,
        [actor, decider],
      );
      season = await createPhase5SchemaSeason(client, actor, decider, 'RESTORE_P5');
      for (const club of season.clubs) {
        await client.query("UPDATE club_application_version SET state='APPROVED' WHERE id=$1", [
          club.applicationVersionId,
        ]);
        await client.query(
          'UPDATE club_application SET current_accepted_version_id=$1 WHERE id=$2',
          [club.applicationVersionId, club.applicationId],
        );
      }
      const report = await phase5ReportFixtures(client, actor, season).pending();
      await confirmPhase5Report(client, report.versionId, decider);
      await client.query('UPDATE match SET official_report_version_id=$1 WHERE id=$2', [
        report.versionId,
        report.matchId,
      ]);
      await client.query(
        'INSERT INTO season_result_freeze(season_id,first_official_report_version_id,first_confirmed_at,ranking_regulation_version_id) SELECT season_id,id,decided_at,$2 FROM match_report_version WHERE id=$1',
        [report.versionId, season.regulationId],
      );
    } finally {
      client.release();
    }
    database = new DatabaseService(sourceUrl.href);
    const statistics = new SeasonStatistics();
    const locks = [{ kind: 'season', key: season.seasonId, mode: 'exclusive' }];
    await database.write(
      locks,
      async () => {},
      (context) => statistics.rebuildSeason(context, season.seasonId, 1n),
    );
    await database.close();
    database = undefined;
    const before = await tableDigests(source),
      sourceSchema = await schemaDigest(source, 'source');
    await control.query(`CREATE DATABASE "${targetName}"`);
    targetCreated = true;
    const dump = `/tmp/results-completion-${token}.dump`;
    docker(['pg_dump', '-U', 'whistle_test', '-d', sourceName, '-Fc', '-f', dump]);
    docker(['pg_restore', '-U', 'whistle_test', '-d', targetName, '--exit-on-error', dump]);
    target = new Pool({ connectionString: targetUrl.href });
    assert.deepEqual(await tableDigests(target), before);
    assert.deepEqual(await schemaDigest(target, 'target'), sourceSchema);
    database = new DatabaseService(targetUrl.href);
    const inspect = () =>
      database.write(
        locks,
        async () => {},
        (context) => statistics.inspect(context, season.seasonId),
      );
    const initial = await inspect();
    assert(initial.complete);
    await target.query(
      'UPDATE club_season_stats SET source_revision=source_revision+1 WHERE season_id=$1',
      [season.seasonId],
    );
    assert.equal((await inspect()).complete, false);
    await database.write(
      locks,
      async () => {},
      (context) =>
        statistics.rebuildSeason(context, season.seasonId, BigInt(initial.statisticsRevision)),
    );
    assert.deepEqual(await inspect(), initial);
    assert.deepEqual(await tableDigests(target), before);
    assert.deepEqual(await schemaDigest(target, 'target'), sourceSchema);
    const result = {
      status: 'PASS',
      postgres: (await target.query('SHOW server_version')).rows[0].server_version,
      appliedMigrations: 25,
      publicTables: Object.keys(before).length,
      rows: Object.values(before).reduce((sum, row) => sum + row.count, 0),
      schema: sourceSchema,
      restoredRowsEqual: true,
      restoredSchemaEqual: true,
      checkExpressionComparison: 'PostgreSQL parse/deparse with constraint flags retained',
      staleProjectionRejected: true,
      rebuildEquivalent: true,
      allProtectedTablesUnchanged: true,
      officialSeasons: 1,
      officialReports: initial.reportVersionIds.length,
    };
    fs.writeFileSync(
      '.verification/results-completion/restore-verified.json',
      JSON.stringify(result, null, 2) + '\n',
    );
    console.log(JSON.stringify(result));
    docker(['rm', dump]);
  } finally {
    if (database) await database.close();
    if (target) await target.end();
    if (source) await source.end();
    if (targetCreated) await control.query(`DROP DATABASE "${targetName}"`);
    if (sourceCreated) await control.query(`DROP DATABASE "${sourceName}"`);
    await control.end();
  }
})().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
