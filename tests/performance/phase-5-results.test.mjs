import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

// External k6 host adapter: exercise its public summary interface without a timed campaign.
function loadCampaign(host = {}) {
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
    sourceOfficialReportVersionIds: intents.slice(0, 80).map((intent) => intent.reportVersionId),
    expected: { finalClub: { played: 38 } },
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
    Trend: class {},
    ...host,
  };
  runInNewContext(source + '\nthis.summarize = handleSummary;', context);
  if (host.http) return context;
  return context.summarize;
}

// Only the external k6 HTTP/clock/metrics host is replaced; run the real setup and VU callbacks.
function campaignHost({
  decisionMs = 0,
  ledgerMs = 0,
  campaign = 'confirmation',
  revert = false,
  decisionError = null,
} = {}) {
  let now = 0;
  let correctionSequence = 0;
  const metrics = new Map();
  const official = new Map(
    Array.from({ length: campaign === 'correction' ? 380 : 80 }, (_, i) => [`m${i}`, `r${i}`]),
  );
  const versions = new Map();
  const logs = [];
  const requests = [];
  class Metric {
    constructor(name) {
      this.samples = [];
      metrics.set(name, this);
    }
    add(value, tags = {}) {
      this.samples.push({ value, tags });
    }
  }
  const response = (data, status = 200) => ({
    status,
    timings: { duration: 0 },
    json: (selector) => (selector === 'data' ? data : { data }),
  });
  const detail = (id) => ({
    id,
    revision: 1,
    expectedCaseRevision: 1,
    expectedMatchRevision: 1,
    contentDigest: 'content',
    currentBasisDigest: 'basis',
    content: {},
    allowedActions: ['CONFIRM', 'APPROVE'],
  });
  const request = (method, url) => {
    const path = url.split('/api/v1')[1];
    requests.push({ method, path, startedAt: now });
    if (path.startsWith('/auth/')) return response({ csrfToken: 'synthetic' });
    if (path.endsWith('/official-statistics'))
      return response({
        freshness: 'CURRENT',
        completeRegularSeason: true,
        currentOfficialReportVersionIds: [...official.values()],
        clubRows: Array.from({ length: 20 }, () => ({ played: 38 })),
        playerRows: Array.from({ length: 20 }, () => ({ goals: 0, cleanSheets: 38 })),
      });
    const match = /^\/matches\/(m\d+)\/(report|result-corrections)$/.exec(path);
    if (match?.[2] === 'report')
      return response({
        officialVersionId: official.get(match[1]),
        officialScore: { home: 0, away: 0 },
        match: { revision: 1 },
        reportCase: { revision: 1 },
      });
    if (match?.[2] === 'result-corrections') {
      const id = `correction-${++correctionSequence}`;
      versions.set(id, match[1]);
      return response(detail(id));
    }
    const version =
      /^\/(match-report-versions|result-corrections)\/([^/]+)(?:\/(confirm|approve|submit))?$/.exec(
        path,
      );
    assert.ok(version, `unexpected HTTP call ${method} ${path}`);
    if (['confirm', 'approve'].includes(version[3])) {
      now += decisionMs;
      if (decisionError)
        return {
          ...response(null, decisionError.status),
          error_code: decisionError.transport || 0,
          json: (selector) =>
            selector === 'error.code'
              ? decisionError.code
              : { error: { code: decisionError.code, message: 'secret must never be logged' } },
        };
      official.set(versions.get(version[2]) || version[2].replace(/^r/, 'm'), version[2]);
    }
    return response(detail(version[2]));
  };
  const context = loadCampaign({
    __ENV: {
      PHASE5_ORIGIN: 'https://localhost:9448',
      PHASE5_ISOLATED: 'ISOLATED_PHASE5_RESULTS',
      PHASE5_FIXTURE: '/protected/fixture.json',
      PHASE5_CAMPAIGN: campaign,
    },
    open: () => JSON.stringify(hostManifest(campaign)),
    Date: { now: () => now },
    sleep: (seconds) => {
      now += seconds * 1000;
      if (revert && now >= 600000) official.set('m0', 'r0');
    },
    exec: { vu: { idInInstance: 1 }, scenario: { startTime: 0 } },
    Counter: Metric,
    Trend: Metric,
    console: {
      log: (line) => {
        logs.push(JSON.parse(line));
        if (logs.at(-1).kind === 'PRE_DECISION_INTENT') now += ledgerMs;
      },
    },
    http: {
      request,
      get: (url) => request('GET', url),
      post: (url) => request('POST', url),
      CookieJar: class {
        cookiesForURL() {
          return { session: ['synthetic'] };
        }
      },
    },
  });
  return {
    context,
    metrics,
    logs,
    requests,
    total: (name) => metrics.get(name)?.samples.reduce((sum, sample) => sum + sample.value, 0) || 0,
  };
}

function hostManifest(campaign) {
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
      username: `p5.${i}`,
      password: 'fixture-only',
    })),
    intents,
    sourceOfficialReportVersionIds: intents
      .slice(0, campaign === 'correction' ? 380 : 80)
      .map((intent) => intent.reportVersionId),
    expected: { finalClub: { played: 38 } },
    totals: { clubs: 20, players: 600, matches: 380, rounds: 38 },
  };
  return {
    ...seed,
    warmup: { ...seed, seasonId: 'warmup' },
    campaign,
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
}

test('decision timing excludes pre-decision ledger I/O and retains its launch delay', () => {
  const host = campaignHost({ decisionMs: 1990, ledgerMs: 20 });
  host.context.measured(host.context.setup());
  assert.equal(host.total('p5_timely_correct'), 15);
  assert.ok(
    host.metrics.get('p5_request_through_commit_ms').samples.every((s) => s.value === 1990),
  );
  assert.equal(host.metrics.get('p5_wave_launch_lag_ms').samples[0].value, 20);
});

test('all correction warm-up proposals are prepared before its clock starts on sixty distinct Matches', () => {
  const host = campaignHost({ campaign: 'correction' });
  const data = host.context.setup();
  const before = host.requests.length;
  const warmupPreparations = host.requests
    .filter((request) => request.method === 'POST' && request.path.endsWith('/result-corrections'))
    .slice(20);
  assert.equal(warmupPreparations.length, 60);
  assert.equal(new Set(warmupPreparations.map((request) => request.path)).size, 60);
  host.context.warmup(data);
  assert.deepEqual(
    host.logs.filter((row) => row.kind === 'PRE_DECISION_INTENT').map((row) => row.matchId),
    ['m0', 'm20', 'm40'],
  );
  assert.equal(host.total('p5_warmup_launched'), 3);
  assert.equal(host.total('p5_warmup_correct'), 3);
  assert.equal(
    host.requests
      .slice(before)
      .filter((request) => request.method !== 'GET' && !request.path.endsWith('/approve')).length,
    0,
  );
});

test('final source verification rejects a restored old 0–0 pointer with unchanged totals', () => {
  const host = campaignHost({ campaign: 'correction', revert: true });
  const data = host.context.setup();
  host.context.measured(data);
  host.context.teardown(data);
  assert.ok(host.total('p5_oracle_failures') > 0);
  assert.equal(host.total('p5_final_sources_verified'), 0);
});

test('a correction actor verifies its last acknowledged version after all fifteen waves', () => {
  const host = campaignHost({ campaign: 'correction' });
  const data = host.context.setup();
  host.context.measured(data);
  host.context.teardown(data);
  assert.equal(host.total('p5_final_sources_verified'), 1);
  assert.equal(host.total('p5_oracle_failures'), 0);
});

test('an overrun cannot prepare or submit another correction after the decision window', () => {
  const host = campaignHost({ campaign: 'correction', decisionMs: 600000 });
  host.context.measured(host.context.setup());
  assert.equal(
    host.requests.filter((request) => request.method !== 'GET' && request.startedAt >= 600000)
      .length,
    0,
  );
  assert.ok(host.total('p5_helper_failures') > 0);
  assert.ok(host.total('p5_launched') < 300);
});

test('decision metrics distinguish bounded application errors and transport failures without bodies', () => {
  for (const [error, expected] of [
    [{ status: 409, code: 'BASIS_CHANGED', transport: 1409 }, 'BASIS_CHANGED'],
    [{ status: 409, code: 'REVISION_CONFLICT' }, 'REVISION_CONFLICT'],
    [{ status: 409, code: 'untrusted-secret-value' }, 'APPLICATION_OTHER'],
    [{ status: 0, transport: 1050 }, 'TRANSPORT_ERROR'],
  ]) {
    const host = campaignHost({ decisionMs: 30, decisionError: error });
    host.context.measured(host.context.setup());
    const outcome = host.metrics.get('p5_outcomes').samples.find((sample) => sample.value === 1);
    assert.equal(outcome.tags.category, expected);
    assert.ok(
      host.metrics
        .get('p5_request_through_commit_ms')
        .samples.every((s) => s.tags.category === expected && s.value === 30),
    );
    assert.ok(
      host.metrics
        .get(`p5_latency_${expected.toLowerCase()}`)
        ?.samples.every((s) => s.value === 30),
    );
    assert.equal(host.logs.find((entry) => 'elapsedMs' in entry).category, expected);
    assert.ok(!JSON.stringify(host.logs).includes('secret'));
    assert.equal(host.total('p5_valid_failures'), 15);
  }
});

test('missing final actor proofs cannot produce a passing campaign summary', () => {
  const summarize = loadCampaign();
  const metrics = Object.fromEntries(
    Object.entries({
      p5_launched: 300,
      p5_completed: 300,
      p5_timely_correct: 300,
      p5_full_window: 20,
      p5_warmup_launched: 60,
      p5_warmup_correct: 60,
    }).map(([name, count]) => [name, { values: { count } }]),
  );
  assert.equal(JSON.parse(summarize({ metrics }).stdout).status, 'INCOMPLETE_OR_FAILED');
});

test('an interrupted warm-up actor cannot pass even when all sixty decisions committed', () => {
  const summarize = loadCampaign();
  const metrics = Object.fromEntries(
    Object.entries({
      p5_launched: 300,
      p5_completed: 300,
      p5_timely_correct: 300,
      p5_full_window: 20,
      p5_final_sources_verified: 20,
      p5_warmup_launched: 60,
      p5_warmup_correct: 60,
      p5_warmup_completed: 19,
    }).map(([name, count]) => [name, { values: { count } }]),
  );
  assert.equal(JSON.parse(summarize({ metrics }).stdout).status, 'INCOMPLETE_OR_FAILED');
});

test('an incomplete 299-intent campaign cannot pass despite a perfect successful-response rate', () => {
  const summarize = loadCampaign();
  const output = summarize({
    metrics: {
      p5_launched: { values: { count: 299 } },
      p5_completed: { values: { count: 299 } },
      p5_timely_correct: { values: { count: 299 } },
      p5_oracle_failures: { values: { count: 0 } },
      p5_full_window: { values: { count: 20 } },
      p5_final_sources_verified: { values: { count: 20 } },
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
    p5_final_sources_verified: { values: { count: 20 } },
    p5_warmup_launched: { values: { count: 60 } },
    p5_warmup_correct: { values: { count: 60 } },
    p5_warmup_completed: { values: { count: 20 } },
  };
  assert.equal(JSON.parse(summarize({ metrics }).stdout).status, 'PASS');
  metrics.p5_completed.values.count = 299;
  const timedOut = JSON.parse(summarize({ metrics }).stdout);
  assert.equal(timedOut.status, 'INCOMPLETE_OR_FAILED');
  assert.equal(timedOut.launched, 300);
  assert.equal(timedOut.timelyFractionOfPlanned, 0.95);
});
