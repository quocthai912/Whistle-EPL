// Assemble an isolated, exact pre005 recovery application; never mutate this checkout.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');

const sourceCommit = '349bc5d3649b5a02559c0be9c20fc43a00842e4e';
const root = path.resolve(path.dirname(require.resolve('./build-pre005-recovery.cjs')), '../..');
const output = path.resolve(process.argv[2] ?? '');
const privateRoot = path.join(root, '.verification');
assert.equal(process.version, 'v24.14.0', 'Use the repository-pinned Node runtime.');
assert(
  output.startsWith(privateRoot + path.sep),
  'Build output must be a new directory under .verification.',
);
assert(!fs.existsSync(output), 'Refuse to overwrite a recovery build.');
assert.equal(
  execFileSync('git', ['rev-parse', sourceCommit + '^{commit}'], {
    cwd: root,
    encoding: 'utf8',
  }).trim(),
  sourceCommit,
);
fs.mkdirSync(output, { recursive: true });
const archive = path.join(output, 'source.tar');
execFileSync('git', ['archive', '--format=tar', '--output', archive, sourceCommit], { cwd: root });
execFileSync('tar', ['-xf', archive, '-C', output]);
fs.unlinkSync(archive);
for (const file of ['pnpm-lock.yaml', 'package.json', 'backend/package.json'])
  assert.equal(
    fs.readFileSync(path.join(output, file), 'utf8'),
    fs.readFileSync(path.join(root, file), 'utf8'),
    'Recovery dependency lock differs: ' + file,
  );
const migrations = path.join(output, 'backend/prisma/migrations');
const names = fs
  .readdirSync(migrations)
  .filter((name) => /^\d/.test(name))
  .sort();
assert.equal(names.length, 27);
assert.equal(names.at(-1), '202612110005_results_integrity_remediation');
// This is an unpublished build's migration inventory, not published migration editing.
const omittedMigration = fs.realpathSync(path.join(migrations, names.at(-1)));
assert(omittedMigration.startsWith(fs.realpathSync(output) + path.sep));
fs.rmSync(omittedMigration, { recursive: true });
const descriptorPath = path.join(output, 'ops/backup/results-scoped-keys.json');
const descriptors = JSON.parse(fs.readFileSync(descriptorPath, 'utf8'));
let changed = 0;
for (const descriptor of descriptors) {
  if (
    [
      'match_report_version_editor',
      'match_progression_correction_version_editor',
      'result_eligibility_review_version_editor',
    ].includes(descriptor[0]) &&
    descriptor[1] === 'version_id'
  ) {
    assert.equal(descriptor[5], 'c');
    descriptor[5] = 'r';
    changed++;
  }
}
assert.equal(changed, 3);
fs.writeFileSync(descriptorPath, JSON.stringify(descriptors, null, 2) + '\n');
// Reuse only dependencies selected by the identical lockfile; generated clients
// and compiled output are private to this exact historical schema/source tree.
for (const directory of ['node_modules', 'backend/node_modules'])
  fs.symlinkSync(
    path.join(root, directory),
    path.join(output, directory),
    process.platform === 'win32' ? 'junction' : 'dir',
  );
const backend = path.join(output, 'backend');
for (const [module, args] of [
  ['backend/node_modules/prisma/build/index.js', ['generate']],
  ['node_modules/typescript/bin/tsc', ['-p', 'tsconfig.build.json']],
])
  execFileSync(process.execPath, [path.join(root, module), ...args], {
    cwd: backend,
    env: { ...process.env, DATABASE_URL: '' },
    stdio: 'inherit',
  });
const digest = (file) => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const manifest = {
  profile: 'pre005-recovery-v1',
  sourceCommit,
  node: process.version,
  dependencyLockSha256: digest(path.join(output, 'pnpm-lock.yaml')),
  scopedKeysSha256: digest(descriptorPath),
  migrations: names
    .slice(0, -1)
    .map((name) => ({ name, sha256: digest(path.join(migrations, name, 'migration.sql')) })),
  purpose: 'Matched pre005 backup/restore only; no business service or migration005 deployment.',
};
fs.writeFileSync(
  path.join(output, 'pre005-recovery-build.json'),
  JSON.stringify(manifest, null, 2) + '\n',
);
console.log(
  JSON.stringify({
    profile: manifest.profile,
    sourceCommit,
    migrations: manifest.migrations.length,
    output,
  }),
);
