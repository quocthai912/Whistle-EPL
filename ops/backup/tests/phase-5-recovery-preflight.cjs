const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { tmpdir } = require('node:os');
const { execFileSync } = require('node:child_process');
const { URL } = require('node:url');

function preflight() {
  assert.equal(process.env.NODE_ENV, 'test');
  assert.equal(process.env.OPS_PROFILE, 'test');
  assert.equal(process.env.OPS_ISOLATED, 'yes');
  const target = new URL(process.env.DATABASE_URL);
  assert(['postgres:', 'postgresql:'].includes(target.protocol));
  assert(['localhost', '127.0.0.1'].includes(target.hostname));
  assert(target.port && !target.search && !target.hash);
  assert.match(target.pathname, /^\/whistle_test_phase5_restore[a-z0-9_]*$/);
  assert.equal(target.pathname, '/' + process.env.OPS_DB_NAME);
  assert.equal(process.env.MEDIA_ROOT, process.env.OPS_MEDIA_ROOT);
  const canonical = (value) => {
    const resolved = path.resolve(value);
    assert.equal(fs.realpathSync(resolved), resolved);
    assert(!fs.lstatSync(resolved).isSymbolicLink());
    return resolved;
  };
  const media = canonical(process.env.OPS_MEDIA_ROOT);
  const relative = path.relative(fs.realpathSync(tmpdir()), media);
  assert(relative && !relative.startsWith('..') && !path.isAbsolute(relative));
  for (const name of ['OPS_APP_DIR', 'OPS_BACKUP_DIR', 'OPS_STATE_DIR']) {
    const owned = canonical(process.env[name]);
    for (const [a, b] of [
      [owned, media],
      [media, owned],
    ]) {
      const rel = path.relative(a, b);
      assert(rel && (rel.startsWith('..') || path.isAbsolute(rel)));
    }
  }
  const filename = canonical(process.env.PHASE5_RECOVERY_FIXTURE);
  const fixtureStat = fs.statSync(filename);
  assert(fixtureStat.isFile(), 'Regular protected recovery fixture required');
  assert.equal(fixtureStat.mode & 0o077, 0, 'Protected synthetic recovery fixture required');
  const fixture = JSON.parse(fs.readFileSync(filename, 'utf8'));
  assert.equal(fixture.evidenceKind, 'ISOLATED_PHASE5_RECOVERY');
  for (const field of ['seasonId', 'matchId', 'reportVersionId', 'assetId'])
    assert.match(
      fixture[field],
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  assert.equal(fixture.objectKey, fixture.assetId + '.webp');
  assert(fixture.managerLogin?.username && fixture.managerLogin?.password && fixture.oldCookie);
  execFileSync(
    process.execPath,
    [path.join(process.env.OPS_APP_DIR, 'ops/backup/verify-target.cjs'), 'isolated'],
    { stdio: 'ignore' },
  );
  return fixture;
}
module.exports = preflight;
if (require.main === module) {
  try {
    preflight();
  } catch {
    console.error('T066 isolated Linux recovery admission refused.');
    process.exitCode = 1;
  }
}
