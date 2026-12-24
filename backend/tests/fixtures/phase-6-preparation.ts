import { parseArgs } from 'node:util';
import { createHash, randomUUID } from 'node:crypto';
import { join, resolve } from 'node:path';
import { lstat, open, readFile, readdir, realpath, rename, unlink } from 'node:fs/promises';
import { Client } from 'pg';
import { assertIsolatedTarget } from './isolated-target.guard';
import { ensureLookupMediaRoot } from './phase-6-media';
import { seedCampaign, initializeStatistics } from './phase-6-lookup';

export function parsePreparation(args: string[], env: NodeJS.ProcessEnv) {
  const { values, tokens } = parseArgs({
    args,
    options: {
      profile: { type: 'string' },
      manifest: { type: 'string' },
      reset: { type: 'boolean' },
    },
    tokens: true,
  });
  const { profile, manifest, reset = false } = values;
  const url = assertIsolatedTarget(env.PHASE6_TEST_DATABASE_URL ?? '', {
    nodeEnv: env.NODE_ENV,
    operationalUrl: env.DATABASE_URL,
  });
  const database = new URL(url).pathname.slice(1);
  const path = env.PHASE6_MEDIA_ROOT ?? '';
  const browser =
    profile === 'functional' &&
    url === env.E2E_TEST_DATABASE_URL &&
    /^whistle_test_browser(?:_[a-z0-9_]+)?$/.test(database);
  if (
    process.env.NODE_ENV !== 'test' ||
    (profile !== 'functional' && profile !== 'full' && profile !== 'historical') ||
    tokens.length !== (reset ? 3 : 2) ||
    !manifest ||
    !/^\.verification\/phase-6\/[a-zA-Z0-9_-]+\.json$/.test(manifest) ||
    (!browser &&
      !database.startsWith(
        'whistle_test_phase6_' + (profile === 'functional' ? 'functional' : 'load'),
      )) ||
    !new RegExp(
      '^\\.verification/phase-6/media-' + (browser ? 'browser' : profile) + '(?:-[a-z0-9]+)?$',
    ).test(path) ||
    (reset && env.PHASE6_RESET_ACK !== 'RESET_PHASE6_ISOLATED_FIXTURES')
  )
    throw new Error('Invalid isolated preparation');
  return {
    profile: profile as 'functional' | 'full' | 'historical',
    reset,
    path,
    database,
    url,
    output: resolve(__dirname, '../../..', manifest),
  };
}
const digest = (data: Buffer | string) => createHash('sha256').update(data).digest('hex');

// Exclude only migration-owned reference tables. A changed row or extra file invalidates ownership.
async function inventory(db: Client, root: string) {
  const { rows } = await db.query<{ name: string }>(
    `SELECT quote_ident(tablename) AS name FROM pg_tables WHERE schemaname='public' AND tablename NOT IN ('_prisma_migrations','position','nationality','system_guard','maintenance_state') ORDER BY tablename`,
  );
  const tables = rows.map((r) => 'public.' + r.name);
  await db.query('LOCK TABLE ' + tables.join(',') + ' IN ACCESS EXCLUSIVE MODE');
  const data: Record<string, string> = {};
  for (const table of tables) {
    const {
      rows: [{ hash }],
    } = await db.query(
      `SELECT md5(string_agg(to_jsonb(t)::text,',' ORDER BY to_jsonb(t)::text)) AS hash FROM ${table} t`,
    );
    if (hash) data[table] = hash;
  }
  const files = (await readdir(root)).sort();
  const sums = [];
  for (const file of files) {
    const path = join(root, file);
    if (!/^[a-f0-9-]{36}\.webp$/.test(file) || !(await lstat(path)).isFile())
      throw new Error('Foreign media');
    sums.push([file, digest(await readFile(path))]);
  }
  return {
    tables,
    files,
    empty: !files.length && !Object.keys(data).length,
    signature: digest(JSON.stringify({ data, sums })),
  };
}
export async function prepareCampaign(args: string[], env: NodeJS.ProcessEnv) {
  const { profile, reset, path, database, url, output } = parsePreparation(args, env);
  const root = await ensureLookupMediaRoot(path);
  // Publish in the same directory so readers never observe a partially written record.
  async function publish(record: object) {
    const temp = output + '.' + randomUUID() + '.tmp';
    const file = await open(temp, 'wx', 0o600);
    try {
      try {
        await file.writeFile(JSON.stringify(record, null, 2));
        await file.sync();
      } finally {
        await file.close();
      }
      await rename(temp, output);
    } catch (error) {
      await unlink(temp);
      throw error;
    }
  }
  const incomplete = (signature: string) =>
    publish({ database, path, profile, signature, complete: false });
  const db = new Client({ connectionString: url });
  await db.connect();
  try {
    await db.query("SET timezone='UTC'");
    await db.query("SELECT pg_advisory_lock(hashtext('phase6 preparation'))");
    const existing = await lstat(output).catch((e: NodeJS.ErrnoException) => {
      if (e.code !== 'ENOENT') throw e;
      return undefined;
    });
    if (
      existing &&
      (!reset || !existing.isFile() || existing.nlink !== 1 || (await realpath(output)) !== output)
    )
      throw new Error('Unsafe output');
    const previous = existing ? JSON.parse(await readFile(output, 'utf8')) : undefined;
    await db.query('BEGIN');
    const before = await inventory(db, root);
    if (!before.empty || existing) {
      if (
        !reset ||
        !previous ||
        previous.database !== database ||
        previous.path !== path ||
        previous.profile !== profile ||
        typeof previous.signature !== 'string' ||
        (!before.empty && previous.signature !== before.signature)
      )
        throw new Error('Refusing unowned target');
    }
    // Filesystem changes cannot roll back with PostgreSQL. Retire readiness only
    // after validating ownership, before any truncate, media deletion or seed.
    await incomplete(before.signature);
    if (!before.empty) await db.query('TRUNCATE TABLE ' + before.tables.join(','));
    for (const file of before.files) await unlink(join(root, file));
    await db.query('COMMIT');
    const run = await seedCampaign(url, path, profile);
    // The statistics owner requires committed sources. Save reset ownership on failure,
    // without publishing a usable load manifest for a partial campaign.
    const seasons = Array.isArray(run.bindings)
      ? run.bindings.map((s) => s.season)
      : [run.bindings.season];
    let complete = false;
    try {
      await initializeStatistics(url, seasons);
      complete = true;
    } finally {
      if (!complete) {
        await db.query('BEGIN');
        const { signature } = await inventory(db, root);
        await incomplete(signature);
        await db.query('COMMIT');
      }
    }
    await db.query('BEGIN');
    const after = await inventory(db, root);
    const manifest = {
      ...run,
      // Legacy clockMode/trustedNow describe preparation. The CLI does not
      // observe the separate server process or any injected integration clock.
      preparationClock: { mode: run.clockMode, trustedNow: run.trustedNow },
      applicationClock: { defaultSource: 'PostgreSQL clock_timestamp()', observed: false },
      complete,
      database,
      path,
      signature: after.signature,
      reset,
      postgres: (await db.query('SHOW server_version')).rows[0].server_version,
    };
    await publish(manifest);
    await db.query('COMMIT');
    return manifest;
  } finally {
    await db.end();
  }
}
