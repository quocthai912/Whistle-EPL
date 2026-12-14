const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { URL } = require('node:url');

test('warm-up requires its actual measured logos, including intact bytes, before adding a season', () => {
  assert.equal(new URL(process.env.TEST_DATABASE_URL).pathname, '/whistle_test_phase5_results');
  const root = fs.mkdtempSync(path.join(fs.realpathSync(tmpdir()), 'whistle-media-cli-'));
  const media = path.join(root, 'media');
  const held = path.join(root, 'held');
  fs.mkdirSync(media, { mode: 0o700 });
  fs.mkdirSync(held, { mode: 0o700 });
  const script = path.resolve('backend/scripts/prepare-phase4-scheduling.cjs');
  const prepare = (namespace, existingSeasonId, suffix) =>
    spawnSync(
      process.execPath,
      [
        '-e',
        'require(process.argv[1]).prepare(JSON.parse(process.argv[2])).catch(() => { console.error("fixture rejected"); process.exitCode = 1; });',
        script,
        JSON.stringify({ profile: 'results', namespace, existingSeasonId }),
      ],
      {
        env: {
          ...process.env,
          NODE_ENV: 'test',
          DATABASE_URL: '',
          MEDIA_STORAGE_PROFILE: 'local',
          MEDIA_ROOT: media,
          PHASE5_RESET_ACK: 'RESET_ISOLATED_PHASE5_RESULTS',
          PHASE5_SEASON_FIXTURE: path.join(root, suffix + '.json'),
        },
        encoding: 'utf8',
        timeout: 120000,
      },
    );
  try {
    const measured = prepare('measured', undefined, 'measured');
    assert.equal(measured.status, 0, measured.stderr);
    const { seasonId } = JSON.parse(fs.readFileSync(path.join(root, 'measured.json'), 'utf8'));
    const names = fs.readdirSync(media);
    assert.equal(names.length, 20);
    for (const name of names) fs.renameSync(path.join(media, name), path.join(held, name));
    assert.equal(
      prepare('warmup', seasonId, 'empty').status,
      1,
      'missing measured media must be refused',
    );
    for (let i = 0; i < 20; i++)
      fs.writeFileSync(path.join(media, `unrelated-${i}.webp`), 'unrelated');
    assert.equal(
      prepare('warmup', seasonId, 'unrelated').status,
      1,
      'same count is not measured identity',
    );
    for (const name of fs.readdirSync(media)) fs.unlinkSync(path.join(media, name));
    for (const name of names) fs.copyFileSync(path.join(held, name), path.join(media, name));
    fs.writeFileSync(path.join(media, names[0]), 'corrupt');
    assert.equal(
      prepare('warmup', seasonId, 'corrupt').status,
      1,
      'matching keys require intact bytes',
    );
    fs.copyFileSync(path.join(held, names[0]), path.join(media, names[0]));
    assert.equal(
      prepare('warmup', seasonId, 'valid').status,
      0,
      'valid measured media must allow warm-up',
    );
  } finally {
    fs.rmSync(root, { recursive: true });
  }
});
