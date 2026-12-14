import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

// External k6 host adapter: exercise its public summary interface without a timed campaign.
function loadCampaign() {
  const source = readFileSync(new URL('./phase-5-results.js', import.meta.url), 'utf8')
    .replace(/^import .*;$/gm, '')
    .replace(/export /g, '');
  const intents = Array.from({ length: 380 }, (_, i) => ({
    matchId: `m${i}`,
    reportVersionId: `r${i}`,
    key: `k${i}`,
    decider: i % 20,
    preparer: (i + 1) % 20,
  }));
  const seed = {
    seasonId: 'measured',
    accounts: Array.from({ length: 20 }, (_, i) => ({
      username: `p5.measured.${i}`,
      password: 'fixture-only',
    })),
    totals: { clubs: 20, players: 600, matches: 380, rounds: 38 },
    intents,
  };
  const manifest = {
    ...seed,
    warmup: { ...seed, seasonId: 'warmup' },
    campaign: 'confirmation',
    evidenceKind: 'ISOLATED_PHASE5_RESULTS',
    measured: {
      users: 20,
      waves: 15,
      durationSeconds: 600,
      warmupSeconds: 60,
      plannedValidIntents: 300,
      offsetsSeconds: Array.from({ length: 15 }, (_, i) => i * 40),
    },
  };
  const context = {
    __ENV: {
      PHASE5_ORIGIN: 'https://localhost:9448',
      PHASE5_ISOLATED: 'ISOLATED_PHASE5_RESULTS',
      PHASE5_FIXTURE: '/protected/fixture.json',
      PHASE5_CAMPAIGN: 'confirmation',
    },
    open: () => JSON.stringify(manifest),
    console,
    Counter: class {},
    Rate: class {},
    Trend: class {},
  };
  runInNewContext(source + '\nthis.summarize = handleSummary;', context);
  return context.summarize;
}

test('an incomplete 299-intent campaign cannot pass despite a perfect successful-response rate', () => {
  const summarize = loadCampaign();
  const output = summarize({
    metrics: {
      p5_launched: { values: { count: 299 } },
      p5_completed: { values: { count: 299 } },
      p5_timely_correct: { values: { count: 299 } },
      p5_oracle_failures: { values: { count: 0 } },
      p5_full_window: { values: { count: 20 } },
      p5_warmup_launched: { values: { count: 60 } },
      p5_warmup_correct: { values: { count: 60 } },
    },
  });
  const evidence = JSON.parse(output.stdout);
  assert.equal(evidence.status, 'INCOMPLETE_OR_FAILED');
  assert.equal(evidence.planned, 300);
  assert.equal(evidence.launched, 299);
});

test('the complete 285/300 threshold can pass, while a valid timeout remains in its denominator', () => {
  const summarize = loadCampaign();
  const metrics = {
    p5_launched: { values: { count: 300 } },
    p5_completed: { values: { count: 300 } },
    p5_timely_correct: { values: { count: 285 } },
    p5_full_window: { values: { count: 20 } },
    p5_warmup_launched: { values: { count: 60 } },
    p5_warmup_correct: { values: { count: 60 } },
  };
  assert.equal(JSON.parse(summarize({ metrics }).stdout).status, 'PASS');
  metrics.p5_completed.values.count = 299;
  const timedOut = JSON.parse(summarize({ metrics }).stdout);
  assert.equal(timedOut.status, 'INCOMPLETE_OR_FAILED');
  assert.equal(timedOut.launched, 300);
  assert.equal(timedOut.timelyFractionOfPlanned, 0.95);
});
