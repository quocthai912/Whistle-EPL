import { realpath, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, relative, resolve } from 'node:path';

/** Protected browser-to-recovery handoff; never write credentials into tracked evidence. */
export async function writeRecoveryFixture(filename: string, fixture: unknown) {
  if (!isAbsolute(filename)) throw new Error('Absolute protected recovery fixture path required.');
  const parent = await realpath(dirname(filename));
  const normalize = (value: string) => (process.platform === 'win32' ? value.toLowerCase() : value);
  if (normalize(parent) !== normalize(resolve(dirname(filename))))
    throw new Error('Canonical recovery fixture parent required.');
  const within = (root: string) => {
    const rel = relative(normalize(root), normalize(parent));
    return !rel.startsWith('..') && !isAbsolute(rel);
  };
  if (!within(await realpath(tmpdir())) && !within(await realpath(resolve('.verification'))))
    throw new Error('Isolated recovery fixture parent required.');
  await writeFile(filename, JSON.stringify(fixture), { mode: 0o600, flag: 'wx' });
}
