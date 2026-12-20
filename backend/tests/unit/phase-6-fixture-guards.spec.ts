import { expectedLookup } from '../fixtures/phase-6-expected-results';
import { prepareLookup, abortLookupSeed } from '../fixtures/phase-6-lookup';

const target = 'postgresql://localhost:55444/whistle_test_phase6_functional';
const env = {
  NODE_ENV: 'test',
  PHASE6_TEST_DATABASE_URL: target,
  PHASE6_MEDIA_ROOT: '.verification/phase-6/media-functional',
};
it.each([
  { NODE_ENV: 'production' },
  { DATABASE_URL: target.replace('localhost', '127.0.0.1') },
  { PHASE6_TEST_DATABASE_URL: target.replace('phase6', 'phase5') },
  { PHASE6_TEST_DATABASE_URL: target.replace('localhost', 'remote') },
  { PHASE6_MEDIA_ROOT: '../outside' },
  { PHASE6_MEDIA_ROOT: '.verification/phase-6/../media-functional' },
])('refuses unsafe preparation %#', (overrides) => {
  expect(() => prepareLookup({ ...env, ...overrides })).toThrow(/isolated/);
});

it('recreates an isolated clock and writer rendezvous only on acknowledged reset', async () => {
  const first = prepareLookup(env);
  first.clock.set(new Date('2027-01-02T00:00:00Z'));
  const events: string[] = [];
  const writer = first.pauseWriter().then(() => events.push('committed'));
  await first.writerReady;
  expect(events).toEqual([]);
  first.resumeWriter();
  await writer;
  expect(events).toEqual(['committed']);
  expect(() => first.reset('')).toThrow(/acknowledgement/);
  const second = first.reset('RESET_PHASE6_ISOLATED_FIXTURES');
  expect((await second.clock.now()).toISOString()).toBe('2027-01-01T00:00:00.000Z');
  expect(await first.clock.now()).toEqual(new Date('2027-01-02T00:00:00Z'));
});

it('reproduces normalized source facts and the independently worked membership cases', () => {
  const fixture = prepareLookup(env);
  const { manifest } = fixture;
  const valid = manifest.facts.memberships.filter(
    (row) => row.current && row.disposition === 'VALID',
  );
  expect(
    ['A1', 'P02', 'P03', 'P04'].map((code) => {
      const row = valid.find((r) => r.code === code);
      return [row?.u21, row?.homegrownFinding];
    }),
  ).toEqual([
    [true, null],
    [true, false],
    [true, true],
    [false, true],
  ]);
  for (const [club, players] of Object.entries(expectedLookup.rosters)) {
    expect(
      [...new Set(valid.filter((row) => row.club === club).map((row) => row.player))].sort(),
    ).toEqual(players);
  }
  expect(manifest.facts.seasons).toHaveLength(103);
  expect(manifest.counts.matches).toBe(21);
  expect(
    manifest.facts.matches.filter((row) => row.official).map((row) => row.official?.score),
  ).toEqual(expectedLookup.scores);
  expect(JSON.stringify(manifest)).not.toContain('postgresql:');
  const initial = structuredClone(manifest);
  fixture.manifest.facts.memberships[0].name = 'private mutation';
  const next = fixture.reset('RESET_PHASE6_ISOLATED_FIXTURES');
  expect(next.manifest).toEqual(initial);
  expect(next.reset('RESET_PHASE6_ISOLATED_FIXTURES').manifest).toEqual(initial);
});

it('retains the seed error and attempts every owned cleanup even if rollback and one file fail', async () => {
  const failed = new Error('seed');
  const rollback = new Error('rollback');
  const locked = new Error('locked file');
  const released: string[] = [];
  const result = abortLookupSeed(failed, async () => {
    throw rollback;
  }, [
    async () => {
      throw locked;
    },
    async () => {
      released.push('last file');
    },
  ]);
  await expect(result).rejects.toMatchObject({ cause: failed, errors: [failed, rollback, locked] });
  expect(released).toEqual(['last file']);
});
import { resolve } from 'node:path';
import { prepareBrowserLookup } from '../../../tests/e2e/phase-6-fixture';
const browser = {
  NODE_ENV: 'test',
  E2E_TEST_DATABASE_URL: 'postgresql://localhost:55444/whistle_test_browser_p6',
  E2E_MEDIA_ROOT: resolve(__dirname, '../../../.verification/phase-6/media-browser'),
  PHASE6_MEDIA_ROOT: '.verification/phase-6/media-browser',
  E2E_RESET_ACK: 'RESET_ISOLATED_TEST_DATABASE',
};
it.each([
  { NODE_ENV: 'production' },
  { E2E_TEST_DATABASE_URL: target },
  { PHASE6_TEST_DATABASE_URL: target },
  { PHASE6_TEST_DATABASE_URL: browser.E2E_TEST_DATABASE_URL.replace('localhost', 'remote') },
  { E2E_MEDIA_ROOT: '.' },
  { PHASE6_MEDIA_ROOT: '../outside' },
  { PHASE6_MANIFEST: '../stale.json' },
  { E2E_RESET_ACK: '' },
  { TEST_DATABASE_URL: browser.E2E_TEST_DATABASE_URL },
])('refuses unsafe browser inputs %#', (overrides) => {
  expect(() => prepareBrowserLookup({ ...browser, ...overrides })).toThrow();
});
it('requires matching global reset before preparing fresh in-memory browser bindings', async () => {
  const fixture = prepareBrowserLookup(browser);
  const reset = jest.fn(async () => {
    throw new Error('reset denied');
  });
  await expect(fixture.seed(reset)).rejects.toThrow('reset denied');
  expect(reset).toHaveBeenCalledWith(browser.E2E_TEST_DATABASE_URL, browser.E2E_RESET_ACK);
});
