// Real matched backup/restore drill. Requires a positively admitted temporary target.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { URL } = require('node:url');
const app = process.env.OPS_APP_DIR;
const { Pool } = require(path.join(app, 'backend/node_modules/pg'));
const run = (script, args = []) =>
  execFileSync('bash', [path.join(app, 'ops/backup', script), ...args], {
    encoding: 'utf8',
    maxBuffer: 4 * 1024 * 1024,
  });
const verify = () =>
  execFileSync('node', [path.join(app, 'ops/backup/verify-results.cjs')], { stdio: 'pipe' });
async function main() {
  const url = new URL(process.env.DATABASE_URL);
  assert.equal(process.env.NODE_ENV, 'test');
  assert.equal(process.env.OPS_PROFILE, 'test');
  assert.equal(process.env.OPS_ISOLATED, 'yes');
  assert.equal(url.hostname, '127.0.0.1');
  assert.equal(url.pathname, '/' + process.env.OPS_DB_NAME);
  assert(
    /^whistle_test_phase5_integration_restore_source_[a-f0-9]{12}$/.test(process.env.OPS_DB_NAME),
  );
  assert.equal(url.search + url.hash, '');
  execFileSync('node', [path.join(app, 'ops/backup/verify-target.cjs'), 'isolated'], {
    stdio: 'pipe',
  });
  const pool = new Pool({ connectionString: url.href });
  try {
    const media = (
      await pool.query(
        'SELECT object_key,checksum FROM media_asset WHERE content_deleted_at IS NULL ORDER BY id',
      )
    ).rows;
    assert.equal(media.length, 2);
    const official = (
      await pool.query(
        'SELECT id,official_report_version_id FROM match WHERE official_report_version_id IS NOT NULL',
      )
    ).rows;
    assert.equal(official.length, 1);
    verify();
    await pool.query('DROP INDEX match_report_pending');
    try {
      await pool.query(
        "CREATE UNIQUE INDEX match_report_pending ON match_report_version(case_id,id) WHERE state='PENDING'",
      );
      assert.throws(verify);
    } finally {
      await pool.query('DROP INDEX IF EXISTS match_report_pending');
      await pool.query(
        "CREATE UNIQUE INDEX match_report_pending ON match_report_version(case_id) WHERE state='PENDING'",
      );
    }
    // Each negative probe reaches the actual operator gate and restores its own change.
    await pool.query('ALTER TABLE appearance DISABLE TRIGGER appearance_scope');
    try {
      assert.throws(verify);
    } finally {
      await pool.query('ALTER TABLE appearance ENABLE TRIGGER appearance_scope');
    }
    const key = (
      await pool.query(
        "SELECT conname,pg_get_constraintdef(oid) AS definition FROM pg_constraint WHERE conrelid='goal_event'::regclass AND contype='f' AND array_length(conkey,1)=2",
      )
    ).rows[0];
    assert(key && /^[a-z_]+$/.test(key.conname));
    await pool.query(`ALTER TABLE goal_event DROP CONSTRAINT "${key.conname}"`);
    try {
      assert.throws(verify);
    } finally {
      await pool.query(`ALTER TABLE goal_event ADD CONSTRAINT "${key.conname}" ${key.definition}`);
    }
    const simpleKey = (
      await pool.query(
        "SELECT conname,pg_get_constraintdef(oid) AS definition FROM pg_constraint WHERE conrelid='goal_event'::regclass AND contype='f' AND confrelid='goal_type'::regclass",
      )
    ).rows[0];
    assert(simpleKey && /^[a-z_]+$/.test(simpleKey.conname));
    await pool.query(`ALTER TABLE goal_event DROP CONSTRAINT "${simpleKey.conname}"`);
    try {
      assert.throws(verify);
    } finally {
      await pool.query(
        `ALTER TABLE goal_event ADD CONSTRAINT "${simpleKey.conname}" ${simpleKey.definition}`,
      );
    }
    await pool.query('UPDATE club_season_stats SET source_revision=source_revision+1');
    try {
      assert.throws(verify);
    } finally {
      await pool.query('UPDATE club_season_stats SET source_revision=source_revision-1');
    }
    verify();
    const set = run('backup.sh', ['PR283 isolated PHASE5 Results and media'])
      .trim()
      .split('\n')
      .at(-1);
    assert(/^[0-9]{8}T[0-9]{6}Z-[0-9a-f-]{36}$/.test(set));
    run('verify-set.sh', [set]);
    const directory = path.join(process.env.OPS_BACKUP_DIR, set);
    const manifest = JSON.parse(fs.readFileSync(path.join(directory, 'manifest.json')));
    const inventory = JSON.parse(fs.readFileSync(path.join(directory, 'inventory.json')));
    assert.equal(manifest.scope, 'available-phase-5');
    assert.equal(manifest.media.length, 2);
    const installed = (
      await pool.query(
        'SELECT count(*)::int AS count FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL',
      )
    ).rows[0].count;
    assert.equal(manifest.migrationInventory.length, installed);
    assert.equal(inventory.match_report_version.rows, 1);
    assert.equal(inventory.appearance.rows, 2);
    assert.equal(inventory.goal_event.rows, 1);
    assert.equal(inventory.match_actual_time_correction.rows, 1);
    // Restore must recover missing physical media from the same Results database set.
    await pool.query('UPDATE club_season_stats SET source_revision=source_revision+1');
    assert.throws(() => run('backup.sh', ['Stale projections must fail backup verification']));
    const retainedMarker = JSON.parse(
      fs.readFileSync(path.join(process.env.OPS_STATE_DIR, 'maintenance.json')),
    );
    assert.equal(retainedMarker.kind, 'backup');
    assert.throws(() =>
      run('maintenance.sh', [
        'verify',
        'restore',
        'Wrong kind cannot bypass projection checks',
        retainedMarker.operationId,
      ]),
    );
    assert.throws(() =>
      run('maintenance.sh', [
        'release',
        'restore',
        'Wrong kind cannot release backup closure',
        retainedMarker.operationId,
      ]),
    );
    assert.throws(() =>
      run('maintenance.sh', [
        'verify',
        'backup',
        'Stale projections must stay closed',
        retainedMarker.operationId,
      ]),
    );
    assert.throws(() =>
      run('maintenance.sh', [
        'release',
        'backup',
        'Stale projections must stay closed',
        retainedMarker.operationId,
      ]),
    );
    assert.equal(
      (await pool.query('SELECT closed FROM maintenance_state WHERE singleton_id=1')).rows[0]
        .closed,
      true,
    );
    for (const asset of media)
      fs.unlinkSync(path.join(process.env.OPS_MEDIA_ROOT, asset.object_key));
    run('restore.sh', [
      set,
      `RESTORE:${process.env.OPS_DB_NAME}:${set}`,
      `--from-backup=${retainedMarker.operationId}`,
    ]);
    verify();
    assert.deepEqual(
      (
        await pool.query(
          'SELECT id,official_report_version_id FROM match WHERE official_report_version_id IS NOT NULL',
        )
      ).rows,
      official,
    );
    for (const asset of media)
      assert.equal(
        createHash('sha256')
          .update(fs.readFileSync(path.join(process.env.OPS_MEDIA_ROOT, asset.object_key)))
          .digest('hex'),
        asset.checksum,
      );
    assert.equal(
      (await pool.query('SELECT closed FROM maintenance_state WHERE singleton_id=1')).rows[0]
        .closed,
      false,
    );
    assert.equal(fs.existsSync(path.join(process.env.OPS_STATE_DIR, 'maintenance.json')), false);
    console.log(
      JSON.stringify({
        status: 'PASS',
        profile: manifest.scope,
        media: media.length,
        migrations: manifest.migrationInventory.length,
        tables: Object.keys(inventory).length,
        officialReports: official.length,
        negativeGuards: [
          'weakened Pending index',
          'disabled Results trigger',
          'missing scoped FK',
          'missing simple FK',
          'stale projection',
        ],
        matchedBackupRestore: true,
        failedBackupHandoff: true,
        staleMaintenanceReleaseBlocked: true,
      }),
    );
  } finally {
    await pool.end();
  }
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
