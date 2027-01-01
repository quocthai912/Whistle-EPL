import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { dropTestDatabase } from '../fixtures/drop-test-database';

/** Exercise the actual suite hooks, substituting only database/process boundaries. */
export async function probeSchemaLifecycle(
  source: string,
  failConnect = false,
  expireBeforeCreate = false,
) {
  const events: string[] = [];
  let start!: () => void, release!: () => void;
  const started = new Promise<void>((resolve) => {
    start = resolve;
  });
  const creating = new Promise<void>((resolve) => {
    release = resolve;
  });
  let setup!: () => Promise<void>, cleanup!: () => Promise<void>;
  let pools = 0;
  let setupBudget = 0,
    cleanupBudget = 0;
  let expire: (() => void) | undefined;
  class FakePool {
    readonly control = pools++ === 0;
    constructor(readonly config: { statement_timeout?: number }) {}
    async query(sql: string) {
      if (sql.startsWith('CREATE DATABASE')) {
        events.push('create-start');
        start();
        await creating;
        events.push('create-complete');
      }
      if (sql.startsWith('DROP DATABASE')) events.push('drop-owned-database');
      return { rows: [], rowCount: 0 };
    }
    async connect() {
      if (failConnect) throw new Error('Controlled connection failure after creation');
      return {
        query: async (sql: string) => ({
          rows: sql.startsWith('SELECT actual_kickoff=kickoff')
            ? [{ valid: true }, { valid: true }]
            : [],
        }),
        release: () => events.push('release-client'),
      };
    }
    async end() {
      if (this.control) await creating;
      events.push(this.control ? 'close-control' : 'close-isolated-pool');
    }
  }
  const ignored = () => {};
  const it = Object.assign(ignored, { each: () => ignored });
  const imports: Record<string, unknown> = {
    'node:crypto': { randomUUID: () => 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' },
    'node:fs': { readdirSync: () => [], readFileSync: () => '' },
    'node:path': { resolve },
    // Network/process probes are registered test bodies, not suite setup hooks.
    // Keep the lifecycle VM isolated; those probes run against real PostgreSQL.
    'node:net': {},
    'node:child_process': {},
    'node:timers': {
      setTimeout: (callback: () => void) => {
        expire = callback;
        return { unref: ignored };
      },
      clearTimeout: ignored,
    },
    pg: { Pool: FakePool },
    '../fixtures/phase-5-schema': {
      createPhase5SchemaSeason: async () => ({
        matches: [
          { matchId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' },
          { matchId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc' },
        ],
      }),
    },
    '../../src/platform/database.service': {
      DatabaseService: class {
        async close() {
          events.push('close-database-service');
        }
      },
    },
    // Only individual test bodies use these modules. Teardown runs the real
    // drain and drop logic against FakePool so ownership checks stay observable.
    '../../src/match-results/results-dependency-facts': {},
    '../../src/season-regulations/season-dependencies.service': {},
    '../fixtures/drop-test-database': { dropTestDatabase },
    '../fixtures/phase-5-results': {
      selectPhase5TestProfile: (_kind: string, env: Record<string, string>) => ({
        databaseUrl: env.TEST_DATABASE_URL,
      }),
    },
    '../fixtures/isolated-target.guard': { assertIsolatedTarget: (url: string) => url },
  };
  runInNewContext(
    ts.transpile(source, { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }),
    {
      exports: {},
      expect,
      URL,
      process: {
        env: { TEST_DATABASE_URL: 'postgresql://127.0.0.1/whistle_test_phase5_integration' },
      },
      require: (name: string) => {
        if (!(name in imports)) throw new Error(`Unstubbed boundary ${name}`);
        return imports[name];
      },
      describe: (_name: string, body: () => void) => body(),
      it,
      beforeAll: (body: () => Promise<void>, timeout = 20000) => {
        setupBudget = timeout;
        setup = body;
      },
      afterAll: (body: () => Promise<void>, timeout = 20000) => {
        cleanupBudget = timeout;
        cleanup = body;
      },
      beforeEach: ignored,
      afterEach: ignored,
    },
  );
  const setupWork = setup();
  await started;
  if (expireBeforeCreate) expire?.();
  // Reproduce teardown beginning while the server-side CREATE is in flight.
  const cleanupWork = cleanup();
  await Promise.resolve();
  release();
  const outcomes = await Promise.allSettled([setupWork, cleanupWork]);
  return { events, outcomes, setupBudget, cleanupBudget };
}

describe('PHASE 5 schema suite resource ownership after a hook deadline', () => {
  it('stops expired setup after a late CREATE while retaining ownership through teardown', async () => {
    const source = readFileSync(resolve('tests/integration/phase-5-schema.spec.ts'), 'utf8');
    const { events, outcomes, cleanupBudget } = await probeSchemaLifecycle(source, false, true);
    expect(outcomes[0].status).toBe('rejected');
    expect(outcomes[1].status).toBe('fulfilled');
    expect(events).toEqual([
      'create-start',
      'create-complete',
      'drop-owned-database',
      'close-control',
    ]);
    expect(cleanupBudget).toBe(180000);
  });
  it.each([false, true])(
    'waits for CREATE before cleanup (connection failure: %s)',
    async (failConnect) => {
      const source = readFileSync(resolve('tests/integration/phase-5-schema.spec.ts'), 'utf8');
      const { events, outcomes, setupBudget, cleanupBudget } = await probeSchemaLifecycle(
        source,
        failConnect,
      );
      expect(cleanupBudget).toBeGreaterThanOrEqual(setupBudget + 2 * 45000);
      expect(outcomes[0].status).toBe(failConnect ? 'rejected' : 'fulfilled');
      expect(outcomes[1].status).toBe('fulfilled');
      expect(events).toContain('drop-owned-database');
      expect(events.indexOf('drop-owned-database')).toBeGreaterThan(
        events.indexOf('create-complete'),
      );
      expect(events.indexOf('close-control')).toBeGreaterThan(
        events.indexOf('drop-owned-database'),
      );
      expect(events).toContain('close-isolated-pool');
      if (!failConnect) {
        expect(events).toContain('release-client');
        expect(events).toContain('close-database-service');
      }
    },
  );
});
