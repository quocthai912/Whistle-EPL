import { loadSeasons, workload } from '../fixtures/phase-6-expected-results';
import { parsePreparation, prepareCampaign } from '../fixtures/phase-6-preparation';
import fs from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { resolve } from 'node:path';

it('covers every ordered club pair once and declares independent season totals', () => {
  const history = loadSeasons('historical');
  expect(history).toHaveLength(10);
  expect(history[0]).toMatchObject({
    code: 'EPL-TEST-2026',
    regulation: { cutoff: '2005-01-01', qualificationCount: 4, relegationCount: 3 },
  });
  expect(loadSeasons('full')).toEqual(history.slice(0, 1));
  expect(new Set(history.map((s) => s.code)).size).toBe(10);
  for (const season of history) {
    expect(season.fixtures).toHaveLength(380);
    expect(new Set(season.fixtures.map((m) => m.home + '-' + m.away)).size).toBe(380);
    for (let round = 1; round <= 38; round++) {
      const matches = season.fixtures.filter((m) => m.round === round);
      expect(new Set(matches.flatMap((m) => [m.home, m.away])).size).toBe(20);
    }
    expect(season.roster.filter((p) => p.u21)).toHaveLength(5);
    expect(season.roster.filter((p) => !p.u21)).toHaveLength(25);
  }
});
it('binds the ordinary cycle to the Vietnam day and first immutable pairing on each page', () => {
  const [plan] = loadSeasons('full');
  const clubs = Array.from({ length: 20 }, (_, i) => ({
    id: String(i).padStart(2, '0'),
    name: 'Club ' + i,
  }));
  const players = Array.from({ length: 600 }, (_, i) => ({ id: String(i), code: 'P' + i }));
  const cycle = workload(
    'season',
    plan,
    clubs,
    players,
    plan.fixtures.map((_, i) => 'm' + i),
  );
  expect(cycle).toHaveLength(20);
  expect(cycle[8]).toMatchObject({ expected: { matchId: 'm1', roundNumber: 1, total: 380 } });
  expect(cycle[11]).toMatchObject({
    query: {
      scheduledFrom: '2026-08-08T17:00:00.000Z',
      scheduledBefore: '2026-08-09T17:00:00.000Z',
    },
  });
});

const args = ['--profile', 'full', '--manifest', '.verification/phase-6/full.json'];
const target = {
  NODE_ENV: 'test',
  PHASE6_TEST_DATABASE_URL: 'postgresql://localhost:55444/whistle_test_phase6_load',
  PHASE6_MEDIA_ROOT: '.verification/phase-6/media-full',
};
it('requires dedicated isolated targets and explicit acknowledgement before reset', () => {
  expect(parsePreparation(args, target)).toMatchObject({ profile: 'full', reset: false });
  expect(() => parsePreparation([...args, '--reset'], target)).toThrow();
  for (const name of ['integration', 'restore', 'functional'])
    expect(() =>
      parsePreparation(args, {
        ...target,
        PHASE6_TEST_DATABASE_URL: target.PHASE6_TEST_DATABASE_URL.replace(
          'phase6_load',
          'phase6_' + name,
        ),
      }),
    ).toThrow();
  expect(
    parsePreparation([...args, '--reset'], {
      ...target,
      PHASE6_RESET_ACK: 'RESET_PHASE6_ISOLATED_FIXTURES',
    }).reset,
  ).toBe(true);
  for (const invalid of [
    { NODE_ENV: 'production' },
    { DATABASE_URL: target.PHASE6_TEST_DATABASE_URL },
    { PHASE6_TEST_DATABASE_URL: 'postgresql://localhost:55444/whistle_test_other' },
    { PHASE6_MEDIA_ROOT: '.verification/phase-6/media-full/../other' },
  ])
    expect(() => parsePreparation(args, { ...target, ...invalid })).toThrow();
  for (const invalid of [
    args.slice(0, 2),
    [...args, '--reset', '--reset'],
    [...args, '--unknown'],
    [...args, '--profile', 'full'],
    [...args.slice(0, 3), '.verification/phase-6/../x.json'],
  ])
    expect(() => parsePreparation(invalid, target)).toThrow();
});
// Opt in with a dedicated migrated functional database, never the integration target.
const cycle = process.env.PHASE6_CYCLE_TEST === 'true' ? it : it.skip;
cycle(
  'replays the real CLI only with acknowledged ownership and preserves normalized facts',
  async () => {
    const output = '.verification/phase-6/functional-cycle.json';
    const cwd = resolve(__dirname, '../../..');
    function run(reset: boolean, ack = process.env.PHASE6_RESET_ACK) {
      const child = spawnSync(
        process.execPath,
        [
          'backend/scripts/prepare-phase6-lookup.cjs',
          '--profile',
          'functional',
          '--manifest',
          output,
          ...(reset ? ['--reset'] : []),
        ],
        {
          cwd,
          encoding: 'utf8',
          windowsHide: true,
          env: { ...process.env, PHASE6_RESET_ACK: ack },
        },
      );
      expect(child.stdout + child.stderr).not.toContain('postgresql:');
      return child.status;
    }
    expect(run(true)).toBe(0);
    const first = JSON.parse(readFileSync(resolve(cwd, output), 'utf8'));
    expect(run(false)).toBe(1);
    expect(run(true, 'invalid')).toBe(1);
    expect(first.complete).toBe(true);
    expect(first.preparationClock).toEqual({
      mode: 'TestClock',
      trustedNow: '2027-01-01T00:00:00.000Z',
    });
    expect(first.applicationClock).toEqual({
      defaultSource: 'PostgreSQL clock_timestamp()',
      observed: false,
    });
    const foreign = resolve(cwd, first.path, 'unowned.txt');
    writeFileSync(foreign, 'unowned', { flag: 'wx' });
    try {
      expect(run(true)).toBe(1);
      expect(readFileSync(foreign, 'utf8')).toBe('unowned');
      expect(JSON.parse(readFileSync(resolve(cwd, output), 'utf8'))).toEqual(first);
    } finally {
      unlinkSync(foreign);
    }
    // Fail at the first deletion. The DB rolls back, and the unchanged inventory
    // must still permit a guarded retry without advertising the old campaign.
    const failure = new Error('Simulated media deletion failure');
    const deletion = jest.spyOn(fs, 'unlink').mockRejectedValueOnce(failure);
    try {
      await expect(
        prepareCampaign(['--profile', 'functional', '--manifest', output, '--reset'], process.env),
      ).rejects.toBe(failure);
      const interrupted = JSON.parse(readFileSync(resolve(cwd, output), 'utf8'));
      expect(interrupted).toMatchObject({ complete: false, signature: first.signature });
      expect(interrupted).not.toHaveProperty('bindings');
    } finally {
      deletion.mockRestore();
    }
    expect(run(true)).toBe(0);
    const next = JSON.parse(readFileSync(resolve(cwd, output), 'utf8'));
    expect(next.facts).toEqual(first.facts);
    expect(next.factsDigest).toBe(first.factsDigest);
    expect(next.bindings.season).not.toBe(first.bindings.season);
  },
  300000,
);
