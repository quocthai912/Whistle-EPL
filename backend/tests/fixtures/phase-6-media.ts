import { randomUUID } from 'node:crypto';
import { link, lstat, mkdir, open, realpath, unlink } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';

/** Called only with a validated profile path, before any browser reset. */
export async function ensureLookupMediaRoot(path: string) {
  if (
    !/^\.verification\/phase-6\/media-(browser|integration|functional|full|historical)(?:-[a-z0-9]+)?$/.test(
      path,
    )
  )
    throw new Error('Expected isolated media path');
  let dir = resolve(__dirname, '../../..');
  for (const part of path.split('/')) {
    dir = join(dir, part);
    await mkdir(dir, { mode: 0o700 }).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'EEXIST') throw error;
    });
    if ((await realpath(dir)) !== dir) throw new Error('Expected isolated media directory');
  }
  const info = await lstat(dir);
  if (
    !info.isDirectory() ||
    (process.platform !== 'win32' && ((info.mode & 0o077) !== 0 || info.uid !== process.getuid?.()))
  )
    throw new Error('Expected private fixture media directory owned by the test process');
  return dir;
}

/** Stage beside the root. A killed writer can leave a private temporary file, never a partial asset. */
export async function publishLookupImage(file: string, bytes: Buffer | AsyncIterable<Uint8Array>) {
  const staged = join(dirname(dirname(file)), '.lookup-' + randomUUID() + '.tmp');
  const handle = await open(staged, 'wx', 0o600);
  try {
    try {
      await handle.writeFile(bytes);
      await handle.sync();
    } finally {
      await handle.close();
    }
    // Unlike rename, link refuses to overwrite a destination created by another writer.
    await link(staged, file);
  } finally {
    await unlink(staged);
  }
}
