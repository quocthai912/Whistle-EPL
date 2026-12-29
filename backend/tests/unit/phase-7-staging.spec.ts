import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WorkbookStaging } from '../../src/statistics-reporting/report-staging';

test('missing private storage only blocks exports and recovers when the mount returns', async () => {
  const parent = await mkdtemp(join(tmpdir(), 'uc22-mount-'));
  const root = join(parent, 'private');
  const staging = new WorkbookStaging(root);
  try {
    await expect(staging.onModuleInit()).resolves.toBeUndefined();
    await expect(staging.create()).rejects.toMatchObject({ code: 'ENOENT' });
    await mkdir(root);
    const directory = await staging.create();
    expect(await readdir(directory)).toEqual([]);
  } finally {
    await rm(parent, { recursive: true, force: true });
  }
});

test('startup reclaims only abandoned workbooks and leaves other processes and unrelated files alone', async () => {
  const root = await mkdtemp(join(tmpdir(), 'uc22-restart-'));
  const child = spawn(
    process.execPath,
    [
      '-r',
      require.resolve('../fixtures/phase-7-worker.cjs'),
      '-e',
      `
      const { WorkbookStaging } = require(process.argv[1]);
      const { writeFile } = require('node:fs/promises');
      const { join } = require('node:path');
      new WorkbookStaging(process.argv[2]).create().then(async dir => {
        await writeFile(join(dir, 'report.xlsx'), 'held');
        process.send(dir);
        setInterval(() => {}, 1000);
      });
    `,
      require.resolve('../../src/statistics-reporting/report-staging'),
      root,
    ],
    { stdio: ['ignore', 'ignore', 'inherit', 'ipc'], windowsHide: true },
  );
  const exited = once(child, 'exit');
  try {
    const [held] = await Promise.race([
      once(child, 'message'),
      exited.then(() => {
        throw new Error('Writer exited before staging');
      }),
    ]);
    const unrelated = await mkdtemp(join(root, 'whistle-report-'));
    await writeFile(join(unrelated, 'report.xlsx'), 'unrelated');
    const current = await new WorkbookStaging(root).create();
    await new WorkbookStaging(root).onModuleInit();
    expect(await readFile(join(held, 'report.xlsx'), 'utf8')).toBe('held');
    child.kill('SIGKILL');
    await exited;
    await new WorkbookStaging(root).onModuleInit();
    await new WorkbookStaging(root).onModuleInit();
    await expect(readdir(held)).rejects.toMatchObject({ code: 'ENOENT' });
    expect(await readdir(current)).toEqual([]);
    expect(await readFile(join(unrelated, 'report.xlsx'), 'utf8')).toBe('unrelated');
  } finally {
    if (!child.killed) child.kill('SIGKILL');
    await exited;
    await rm(root, { recursive: true, force: true });
  }
}, 60000);
