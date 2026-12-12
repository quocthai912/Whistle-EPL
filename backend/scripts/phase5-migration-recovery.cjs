// Operator-only recovery of immutable 202612110005. Never changes Prisma history.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const migrationDirectory = path.join(
  path.dirname(require.resolve('../prisma/schema.prisma')),
  'migrations',
);
const { createHash } = require('node:crypto');
const migration = '202612110005_results_integrity_remediation';
const functions = [
  'guard_summary_hold',
  'guard_report_milestone',
  'valid_report_snapshot',
  'guard_selective_results_snapshots',
  'guard_results_editor',
];
const keys = [
  ['match_report_version_editor', 'match_report_version_editor_version_id_fkey'],
  [
    'match_progression_correction_version_editor',
    'match_progression_correction_version_editor_version_id_fkey',
  ],
  [
    'result_eligibility_review_version_editor',
    'result_eligibility_review_version_editor_version_id_fkey',
  ],
  ['season_summary_eligibility_hold', 'results_hold_summary_scope'],
];
const digest = (value) => createHash('sha256').update(value).digest('hex');
// Normalize driver Dates and native/Jest realms exactly as a persisted JSON checkpoint does.
const equal = (actual, expected, message) =>
  assert.equal(JSON.stringify(actual), JSON.stringify(expected), message);
const identifier = (value) => {
  assert(/^[a-z_][a-z0-9_]*$/.test(value));
  return `"${value}"`;
};
const checksum = () =>
  digest(fs.readFileSync(path.join(migrationDirectory, migration, 'migration.sql')));
async function identity(db) {
  return (
    await db.query(
      'SELECT current_database() AS name,(SELECT oid::text FROM pg_database WHERE datname=current_database()) AS oid,(SELECT system_identifier::text FROM pg_control_system()) AS cluster',
    )
  ).rows[0];
}
async function tables(db) {
  return (
    await db.query("SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename")
  ).rows.map((row) => row.tablename);
}
async function rows(db) {
  const hashes = {};
  for (const table of await tables(db)) {
    if (table === '_prisma_migrations') continue; // Engine bookkeeping necessarily changes on failure.
    hashes[table] = (
      await db.query(
        `SELECT count(*)::text AS count,md5(coalesce(string_agg(to_jsonb(t)::text,E'\\n' ORDER BY to_jsonb(t)::text),'')) AS hash FROM public.${identifier(table)} t`,
      )
    ).rows[0];
  }
  return hashes;
}
async function schema(db) {
  const queries = {
    constraints:
      "SELECT c.conrelid::regclass::text AS relation,c.conname,c.convalidated,pg_get_constraintdef(c.oid) AS definition FROM pg_constraint c WHERE c.connamespace='public'::regnamespace ORDER BY relation,c.conname",
    functions:
      "SELECT p.proname,pg_get_function_identity_arguments(p.oid) AS arguments,pg_get_functiondef(p.oid) AS definition FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.prokind='f' ORDER BY p.proname,arguments",
    triggers:
      "SELECT c.relname,t.tgname,t.tgenabled,pg_get_triggerdef(t.oid) AS definition FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid WHERE c.relnamespace='public'::regnamespace AND NOT t.tgisinternal ORDER BY c.relname,t.tgname",
    indexes:
      "SELECT tablename,indexname,indexdef FROM pg_indexes WHERE schemaname='public' ORDER BY tablename,indexname",
    columns:
      "SELECT table_name,column_name,ordinal_position,data_type,udt_name,is_nullable,column_default FROM information_schema.columns WHERE table_schema='public' ORDER BY table_name,ordinal_position",
  };
  const result = {};
  for (const [key, sql] of Object.entries(queries)) result[key] = (await db.query(sql)).rows;
  return result;
}
async function closed(db) {
  assert.equal(
    process.env.PHASE5_MIGRATION_WRITES_DRAINED,
    'YES',
    'Explicit operator write-drain attestation required.',
  );
  const state = (await db.query('SELECT closed FROM maintenance_state')).rows;
  assert(
    state.length === 1 && state[0].closed,
    'Keep maintenance closed throughout checkpoint, rollback and retry.',
  );
}
async function checkpoint(db) {
  await closed(db);
  const history = (
    await db.query(
      'SELECT migration_name,checksum,finished_at,rolled_back_at FROM _prisma_migrations ORDER BY started_at',
    )
  ).rows;
  assert(
    history.every(
      (row) => row.finished_at && !row.rolled_back_at && row.migration_name < migration,
    ),
  );
  const prefix = fs
    .readdirSync(migrationDirectory)
    .filter((name) => /^\d/.test(name) && name < migration)
    .sort();
  const names = history.map((row) => row.migration_name).sort();
  const historicalPrefix = prefix.filter((name) => name !== '202612100001a_progression_preflight');
  assert.equal(historicalPrefix.length, 26, 'Unrecognized published prefix through 004.');
  equal(names, history.length === 26 ? historicalPrefix : prefix);
  for (const row of history)
    assert.equal(
      row.checksum,
      digest(fs.readFileSync(path.join(migrationDirectory, row.migration_name, 'migration.sql'))),
      `Published prefix checksum differs: ${row.migration_name}`,
    );
  const before = await schema(db);
  const originalFunctions = before.functions.filter((row) => functions.includes(row.proname));
  assert.equal(originalFunctions.length, 5);
  const originalKeys = keys.map(([table, name]) => {
    const key = before.constraints.find((row) => row.relation === table && row.conname === name);
    assert(key?.convalidated, `Missing validated preimage: ${name}`);
    return { table, name, definition: key.definition };
  });
  const redundant = before.constraints.find(
    (row) => row.relation === 'season_summary_case' && row.conname === 'results_summary_season_key',
  );
  assert.equal(redundant?.definition, 'UNIQUE (season_id, id)');
  return {
    version: 1,
    migration,
    checksum: checksum(),
    identity: await identity(db),
    history,
    schema: before,
    rows: await rows(db),
    originalFunctions,
    originalKeys,
  };
}
async function rollback(db, saved) {
  await closed(db);
  assert.equal(saved.version, 1);
  assert.equal(saved.migration, migration);
  assert.equal(saved.checksum, checksum(), 'Published migration checksum changed.');
  equal(await identity(db), saved.identity, 'Checkpoint belongs to another database.');
  const history = (
    await db.query(
      'SELECT migration_name,checksum,finished_at,rolled_back_at FROM _prisma_migrations ORDER BY started_at',
    )
  ).rows;
  equal(history.slice(0, saved.history.length), saved.history);
  assert.equal(history.length, saved.history.length + 1);
  const failed = history[saved.history.length];
  assert(
    failed.migration_name === migration &&
      failed.checksum === saved.checksum &&
      !failed.finished_at &&
      !failed.rolled_back_at,
    'Require the exact unresolved failed 005 attempt.',
  );
  await db.query('BEGIN');
  try {
    await db.query("SET LOCAL lock_timeout='5s'; SET LOCAL statement_timeout='60s'");
    await db.query(
      `LOCK TABLE ${(await tables(db)).map((table) => `public.${identifier(table)}`).join(',')} IN ACCESS EXCLUSIVE MODE`,
    );
    equal(
      await rows(db),
      saved.rows,
      'Business rows changed: schema-only recovery is unsafe; restore the verified pre-005 matched backup.',
    );
    for (const [table, name] of keys)
      await db.query(`ALTER TABLE public.${identifier(table)} DROP CONSTRAINT ${identifier(name)}`);
    const redundant = (
      await db.query(
        "SELECT 1 FROM pg_constraint WHERE conrelid='public.season_summary_case'::regclass AND conname='results_summary_season_key'",
      )
    ).rowCount;
    if (!redundant)
      await db.query(
        'ALTER TABLE public.season_summary_case ADD CONSTRAINT results_summary_season_key UNIQUE(season_id,id)',
      );
    for (const row of saved.originalFunctions) await db.query(row.definition);
    for (const key of saved.originalKeys)
      await db.query(
        `ALTER TABLE public.${identifier(key.table)} ADD CONSTRAINT ${identifier(key.name)} ${key.definition}`,
      );
    equal(
      await schema(db),
      saved.schema,
      'Schema differs from trusted preimage; rollback refused.',
    );
    equal(await rows(db), saved.rows);
    await db.query('COMMIT');
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  }
}
module.exports = { checkpoint, rollback, rows, schema, migration, digest };
if (require.main === module) {
  (async () => {
    const { Pool } = require('pg');
    const [mode, filename] = process.argv.slice(2);
    assert(
      ['checkpoint', 'rollback'].includes(mode) && filename && process.argv.length === 4,
      'Usage: node backend/scripts/phase5-migration-recovery.cjs checkpoint|rollback <trusted-private-file>',
    );
    const pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 1,
      connectionTimeoutMillis: 5000,
    });
    const db = await pool.connect();
    try {
      if (mode === 'checkpoint') {
        const content = JSON.stringify(await checkpoint(db));
        fs.writeFileSync(filename, content, { flag: 'wx', mode: 0o600 });
        console.log(
          `Checkpoint SHA256: ${digest(content)}. Store independently; keep the file private.`,
        );
      } else {
        const content = fs.readFileSync(filename);
        assert.equal(
          digest(content),
          process.env.PHASE5_CHECKPOINT_SHA256,
          'Trusted out-of-band checkpoint SHA256 required.',
        );
        await rollback(db, JSON.parse(content));
        console.log(
          'Verified pre-005 schema and business rows restored. Resolve the exact failed migration as rolled back, then retry ordinary deploy while maintenance remains closed.',
        );
      }
    } finally {
      db.release();
      await pool.end();
    }
  })().catch((error) => {
    console.error(
      `Recovery refused (${error.code ?? error.name}); keep maintenance closed. Inspect privately; use the verified pre-005 matched backup when rows differ.`,
    );
    process.exitCode = 1;
  });
}
