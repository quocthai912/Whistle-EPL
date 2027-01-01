import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { URL } from 'node:url';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('./phase-6-lookups.js', import.meta.url), 'utf8')
  .replace(/^import .*;$/gm, '')
  .replace('export default function ()', 'function iteration()')
  .replace(/export /g, '');
const groups = ['club', 'player', 'schedule', 'result', 'standings'];
const id = '12345678-abcd-4abc-8abc-123456789012';
function host() {
  const metrics = {};
  class Metric {
    constructor(name) {
      this.name = name;
    }
    add(value, tags = {}) {
      const keys = [this.name];
      if (tags.group) keys.push(this.name + '{group:' + tags.group + ',phase:' + tags.phase + '}');
      for (const key of keys) {
        const { values } = (metrics[key] ??= { values: { count: 0, passes: 0, fails: 0 } });
        values.count += Number(value);
        if (value) values.passes++;
        else values.fails++;
      }
    }
  }
  const expected = {
    total: 1,
    rank: 1,
    played: 38,
    won: 19,
    lost: 19,
    points: 57,
    goalsFor: 19,
    goalsAgainst: 19,
  };
  const entry = { group: 'standings', expected, query: { pageSize: 5 }, path: '/standings' };
  const row = {
    club: { id },
    rank: 1,
    played: 38,
    wins: 19,
    losses: 19,
    points: '57',
    goalsFor: 19,
    goalsAgainst: 19,
  };
  const body = {
    requestId: id,
    data: [row],
    meta: {
      page: 1,
      pageSize: 5,
      total: 1,
      asOf: 'now',
      loadedAt: 'now',
      readBasis: 'v1.' + 'a'.repeat(64),
    },
  };
  const season = {
    id,
    code: 'MAIN',
    clubs: [id],
    matches: [id],
    players: [id],
    work: Array(20).fill(entry),
  };
  const scenario = { startTime: 0, progress: 1 };
  const ctx = {
    __ENV: {
      PHASE6_BASE_URL: 'https://localhost:9448',
      PHASE6_CAMPAIGN: 'hq01',
      PHASE6_MANIFEST: '.verification/phase-6/full.json',
    },
    SharedArray: class {
      constructor() {
        return [season];
      }
    },
    Counter: Metric,
    Rate: Metric,
    Trend: Metric,
    exec: { scenario, vu: { idInTest: 1, iterationInScenario: 0 } },
    Date: { now: () => scenario.progress * 660000 },
    console: { log() {} },
    http: {
      get: (url, { tags }) => {
        const value =
          tags.name === 'season'
            ? {
                data: {
                  id,
                  name: 'MAIN',
                  approvedClubCount: 20,
                  publishedFixtureCount: 380,
                  publishedRoundCount: 38,
                },
              }
            : tags.name === 'dashboard'
              ? { data: overview }
              : body;
        return { status: 200, json: () => value, body: JSON.stringify(value) };
      },
    },
  };
  const overview = { standings: { state: 'ready', data: { items: [row] } } };
  runInNewContext(source, ctx);
  return {
    overview,
    setup: () => ctx.setup(),
    body,
    row,
    entry,
    metrics,
    scenario,
    run: () => ctx.iteration(),
    summary: () =>
      JSON.parse(ctx.handleSummary({ metrics, state: { testRunDurationMs: 660000 } }).stdout),
  };
}
test('preflight rejects unexpected dashboard fields outside the measured groups', () => {
  const h = host();
  h.setup();
  h.overview.standings.data.storageKey = 'hidden';
  assert.throws(h.setup, /Expected isolated/);
  assert.equal(h.metrics.public_shape_violations.values.count, 1);
});
test('setup time cannot substitute for scenario completion, even with balanced groups', () => {
  const h = host();
  for (const group of groups.slice(0, 4)) {
    for (const metric of ['lookup_started', 'lookup_finished'])
      h.metrics[metric + '{group:' + group + ',phase:measured}'] = { values: { count: 1 } };
  }
  h.scenario.progress = 9 / 11;
  h.run();
  assert.equal(h.summary().complete, false);
  h.scenario.startTime = 120000;
  h.scenario.progress = 1;
  h.run();
  assert.equal(h.summary().complete, false);
  h.scenario.startTime = 0;
  h.run();
  assert.equal(h.summary().complete, true);
  h.metrics.lookup_started.values.count++;
  assert.equal(h.summary().complete, false);
});
test('standings use club identity and reject other seasons and duplicate clubs', () => {
  const h = host();
  h.run();
  assert.equal(h.metrics.correct_response.values.passes, 1);
  h.row.club.id = 'other';
  h.run();
  h.row.club.id = id;
  h.body.data.push(h.row);
  h.body.meta.total = h.entry.expected.total = 2;
  h.run();
  assert.equal(h.metrics.correct_response.values.fails, 2);
});
for (const key of ['auditId', 'storageKey', 'unknownField', 'constructor']) {
  test('reject unexpected club field ' + key + ' without logging its value', () => {
    const h = host();
    h.row.club[key] = 'private-canary';
    h.run();
    assert.equal(h.metrics.correct_response.values.fails, 1);
    assert.equal(h.metrics.correct_within_2s.values.fails, 1);
    assert.equal(h.metrics.public_shape_violations.values.count, 1);
    assert.equal(JSON.stringify(h.summary()).includes('private-canary'), false);
  });
}

test('nested membership and match fields are scoped to their public DTOs', () => {
  const h = host();
  const club = { id, name: 'club', abbreviation: 'FC' };
  const player = {
    id,
    representative: { fullName: 'player' },
    memberships: [{ club, registrationCategory: { u21: true } }],
  };
  const match = {
    id,
    roundNumber: 1,
    homeClub: club,
    awayClub: { ...club, id: 'away' },
    officialResult: { homeScore: 1, awayScore: 0 },
  };
  const cases = [
    [
      'club',
      { ...club, seasonalRegisteredPlayerCount: 30, homeGround: { id, name: 'ground' } },
      { id },
      'homeGround',
    ],
    ['player', player, { id, fullName: 'player' }, 'memberships'],
    [
      'schedule',
      match,
      { matchId: id, roundNumber: 1, homeClubId: id, awayClubId: 'away' },
      'officialResult',
    ],
    [
      'result',
      match,
      { matchId: id, roundNumber: 1, homeClubId: id, awayClubId: 'away' },
      'homeClub',
    ],
  ];
  for (const [group, data, expected, key] of cases) {
    h.entry.group = group;
    h.entry.expected = { ...expected, total: 1 };
    h.body.data = [data];
    h.run();
    const child = key === 'memberships' ? data.memberships[0].registrationCategory : data[key];
    child.privateNote = 'hidden';
    h.run();
    delete child.privateNote;
  }
  assert.equal(h.metrics.correct_response.values.passes, 4);
  assert.equal(h.metrics.public_shape_violations.values.count, 4);
});
test('reject unexpected metadata and objects smuggled into scalar fields', () => {
  const h = host();
  h.body.meta.internal = 1;
  h.run();
  delete h.body.meta.internal;
  h.row.club.name = { privateNote: 'hidden' };
  h.run();
  assert.equal(h.metrics.public_shape_violations.values.count, 2);
});
