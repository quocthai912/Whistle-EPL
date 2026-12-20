import { assertIsolatedTarget } from '../../backend/tests/fixtures/isolated-target.guard';
import { resolve } from 'node:path';
import { realpath, readdir, readFile, unlink, lstat } from 'node:fs/promises';
import { prepareBrowserProfile } from '../../backend/tests/fixtures/phase-6-lookup';

const workspace = resolve(__dirname, '../..');
function key(url: string) {
  const parsed = new URL(assertIsolatedTarget(url));
  return parsed.port + ':' + decodeURIComponent(parsed.pathname);
}
export function prepareBrowserLookup(env: NodeJS.ProcessEnv) {
  const target = env.E2E_TEST_DATABASE_URL;
  const media = env.PHASE6_MEDIA_ROOT;
  if (
    !target ||
    !media ||
    !env.E2E_MEDIA_ROOT ||
    env.PHASE6_MANIFEST !== undefined ||
    env.E2E_RESET_ACK !== 'RESET_ISOLATED_TEST_DATABASE' ||
    (env.PHASE6_TEST_DATABASE_URL && key(env.PHASE6_TEST_DATABASE_URL) !== key(target)) ||
    [env.TEST_DATABASE_URL, env.RESTORE_TEST_DATABASE_URL].some(
      (other) => other && key(other) === key(target),
    ) ||
    resolve(workspace, media) !== resolve(env.E2E_MEDIA_ROOT)
  )
    throw new Error('Expected isolated browser fixture');
  const fixture = prepareBrowserProfile({ ...env, PHASE6_TEST_DATABASE_URL: target });
  return {
    async seed(reset: (target: string, ack: string) => Promise<unknown>) {
      let dir = workspace;
      for (const segment of media.split('/')) {
        dir = resolve(dir, segment);
        const actual = await realpath(dir).catch((error: NodeJS.ErrnoException) => {
          if (error.code !== 'ENOENT') throw error;
        });
        if (!actual) break;
        if (actual !== dir) throw new Error('Expected isolated media directory');
      }
      const root = resolve(workspace, media);
      const allowed = new Set(
        fixture.manifest.facts.media
          .filter((asset) => !asset.deleted)
          .map((asset) => asset.id + '.webp'),
      );
      const names = await readdir(root).catch((error: NodeJS.ErrnoException) => {
        if (error.code === 'ENOENT') return [];
        throw error;
      });
      const owned = async (name: string) => {
        const file = resolve(root, name);
        const info = await lstat(file);
        if (
          !allowed.has(name) ||
          !info.isFile() ||
          info.size !== fixture.mediaBytes.length ||
          !(await readFile(file)).equals(fixture.mediaBytes)
        )
          throw new Error('Unexpected browser media');
        return file;
      };
      for (const name of names) await owned(name);
      await reset(target, 'RESET_ISOLATED_TEST_DATABASE');
      for (const name of names) await unlink(await owned(name));
      const run = await fixture.seed();
      return { ...fixture.manifest, bindings: run.bindings };
    },
  };
}

type BrowserManifest = Awaited<ReturnType<ReturnType<typeof prepareBrowserLookup>['seed']>>;
export function browserLookup() {
  const current = process.env.PHASE6_BROWSER_BINDINGS;
  if (!current) throw new Error('Missing browser fixture after global reset');
  return JSON.parse(current) as Pick<BrowserManifest, 'bindings' | 'factsDigest' | 'trustedNow'>;
}
