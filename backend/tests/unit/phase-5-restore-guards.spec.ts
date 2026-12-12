import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';

const script = readFileSync(
  resolve('../docs/verification/phase-5/t005-t007-t012-restore.cjs'),
  'utf8',
);
const checkUrl = (url: string) =>
  runInNewContext(script.slice(0, script.indexOf('const token =')), {
    require: (name: string) =>
      (
        ({
          'node:fs': { mkdirSync: () => {} },
          'node:path': { resolve },
          'node:assert/strict': assert,
        }) as Record<string, unknown>
      )[name] ?? {},
    process: { cwd: () => process.cwd(), env: { NODE_ENV: 'test', TEST_DATABASE_URL: url } },
    URL,
  });

describe('PHASE 5 restore verification isolation', () => {
  it('reports original and nested cleanup errors while redacting connection credentials', () => {
    const messages: string[] = [];
    const index = script.lastIndexOf('.catch((error) => {');
    const callback = script
      .slice(index + '.catch('.length)
      .trim()
      .slice(0, -2);
    const helperStart = script.indexOf('function verificationMessages(');
    const helper =
      helperStart < 0 ? '' : script.slice(helperStart, script.indexOf('// Run from', helperStart));
    const handler = runInNewContext(`${helper}\n(${callback})`, {
      console: { error: (value: string) => messages.push(value) },
      process: { env: {}, exitCode: 0 },
      URL,
    }) as (error: Error) => void;
    handler(
      new AggregateError(
        [
          new Error('Original verification marker postgresql://test:synthetic-secret@127.0.0.1/db'),
          new AggregateError([new Error('Cleanup connection marker')], 'Nested cleanup'),
        ],
        'Restore verification cleanup failed',
      ),
    );
    expect(messages.join('\n')).toContain('Original verification marker');
    expect(messages.join('\n')).toContain('Cleanup connection marker');
    expect(messages.join('\n')).not.toContain('synthetic-secret');
  });
  it('attempts every owned cleanup after a close failure and preserves the verification failure', async () => {
    const start = script.lastIndexOf('const failures = []');
    const end = script.indexOf('\n  }\n})().catch', start);
    expect(start).toBeGreaterThan(0);
    expect(end).toBeGreaterThan(start);
    const calls: string[] = [];
    const original = new Error('original verification failure');
    const cleanup = new Error('database close failure');
    const outcome = runInNewContext(`(async () => { ${script.slice(start, end)} })()`, {
      AggregateError,
      verificationFailure: original,
      dump: '/tmp/owned-verification.dump',
      docker: (args: string[]) => {
        calls.push(args.join(' '));
      },
      database: {
        close: async () => {
          calls.push('database');
          throw cleanup;
        },
      },
      target: {
        end: async () => {
          calls.push('target');
        },
      },
      source: {
        end: async () => {
          calls.push('source');
        },
      },
      targetCreated: true,
      sourceCreated: true,
      targetName: 'owned_target',
      sourceName: 'owned_source',
      control: {
        query: async (query: string) => {
          calls.push(query);
        },
        end: async () => {
          calls.push('control');
        },
      },
    }) as Promise<void>;
    await expect(outcome).rejects.toMatchObject({ errors: [original, cleanup] });
    expect(calls).toEqual([
      'rm -f -- /tmp/owned-verification.dump',
      'database',
      'target',
      'source',
      'DROP DATABASE "owned_target"',
      'DROP DATABASE "owned_source"',
      'control',
    ]);
  });
  it('admits the exact loopback URL without a query or fragment', () => {
    expect(() =>
      checkUrl('postgresql://127.0.0.1:5432/whistle_test_phase5_integration'),
    ).not.toThrow();
  });
  it.each(['linux', 'win32'])(
    'launches migration on %s without assuming a foreign shell',
    (platform) => {
      const calls: { command: string; args: string[] }[] = [];
      const start = script.includes('const migrationCommand =')
        ? script.indexOf('const migrationCommand =')
        : script.indexOf('const output = execFileSync');
      const code = script.slice(start, script.indexOf('assert(output.includes', start));
      runInNewContext(code, {
        process: { platform, env: {} },
        root: '/isolated',
        sourceUrl: new URL('postgresql://127.0.0.1/isolated'),
        execFileSync: (command: string, args: string[]) => {
          calls.push({ command, args });
          return 'done';
        },
      });
      expect(calls).toEqual([
        platform === 'win32'
          ? { command: 'cmd.exe', args: ['/d', '/c', 'pnpm db:migrate'] }
          : { command: 'pnpm', args: ['db:migrate'] },
      ]);
    },
  );
  it.each(['?host=remote.example', '#fragment'])(
    'rejects redirecting URL suffix %s before any connection',
    (suffix) => {
      expect(() =>
        checkUrl(`postgresql://127.0.0.1:5432/whistle_test_phase5_integration${suffix}`),
      ).toThrow();
    },
  );
});
