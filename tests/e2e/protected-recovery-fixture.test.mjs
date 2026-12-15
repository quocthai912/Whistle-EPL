import assert from 'node:assert/strict';
import { mkdtemp, readFile, realpath, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { writeRecoveryFixture } from './protected-recovery-fixture.ts';

test('a fresh checkout can export into temp without .verification, exclusively and privately', async () => {
  const directory = await mkdtemp(join(await realpath(tmpdir()), 'whistle-export-'));
  const original = process.cwd();
  try {
    process.chdir(directory);
    const filename = join(directory, 'recovery.json');
    await writeRecoveryFixture(filename, { evidenceKind: 'ISOLATED_PHASE5_RECOVERY' });
    assert.deepEqual(JSON.parse(await readFile(filename, 'utf8')), {
      evidenceKind: 'ISOLATED_PHASE5_RECOVERY',
    });
    if (process.platform !== 'win32') assert.equal((await stat(filename)).mode & 0o077, 0);
    await assert.rejects(writeRecoveryFixture(filename, { overwritten: true }), { code: 'EEXIST' });
  } finally {
    process.chdir(original);
    await rm(directory, { recursive: true });
  }
});
