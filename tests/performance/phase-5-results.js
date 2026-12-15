import http from 'k6/http';
import exec from 'k6/execution';
import { sleep } from 'k6';
import { Counter, Trend } from 'k6/metrics';

const origin = __ENV.PHASE5_ORIGIN;
const campaign = __ENV.PHASE5_CAMPAIGN;
if (
  __ENV.PHASE5_ISOLATED !== 'ISOLATED_PHASE5_RESULTS' ||
  !/^https:\/\/(localhost|127\.0\.0\.1):\d{1,5}$/.test(origin || '') ||
  !['confirmation', 'correction'].includes(campaign) ||
  !__ENV.PHASE5_FIXTURE
)
  throw new Error('Explicit isolated HTTPS PHASE5 campaign and protected manifest required.');
const fixture = JSON.parse(open(__ENV.PHASE5_FIXTURE));
if (
  fixture.evidenceKind !== 'ISOLATED_PHASE5_RESULTS' ||
  fixture.campaign !== campaign ||
  ![fixture, fixture.warmup].every(
    (seed) =>
      seed?.accounts?.length === 20 &&
      seed.totals?.clubs === 20 &&
      seed.totals?.players >= 600 &&
      seed.totals?.matches === 380 &&
      seed.totals?.rounds === 38 &&
      seed.intents?.length === 380 &&
      new Set(seed.intents.map((intent) => intent.matchId)).size === 380,
  ) ||
  fixture.seasonId === fixture.warmup.seasonId ||
  !Array.isArray(fixture.sourceOfficialReportVersionIds) ||
  fixture.sourceOfficialReportVersionIds.length !== (campaign === 'confirmation' ? 80 : 380) ||
  new Set(fixture.sourceOfficialReportVersionIds).size !==
    fixture.sourceOfficialReportVersionIds.length ||
  fixture.sourceOfficialReportVersionIds.some(
    (id, index) => id !== fixture.intents[index].reportVersionId,
  ) ||
  fixture.measured?.users !== 20 ||
  fixture.measured?.waves !== 15 ||
  fixture.measured?.durationSeconds !== 600 ||
  fixture.measured?.warmupSeconds !== 60 ||
  fixture.measured?.plannedValidIntents !== 300 ||
  fixture.measured?.offsetsSeconds?.some((offset, index) => offset !== index * 40) ||
  fixture.measured?.offsetsSeconds?.length !== 15
)
  throw new Error('The complete R09 full-season/warm-up manifest is required.');

const launched = new Counter('p5_launched');
const completed = new Counter('p5_completed');
const timely = new Counter('p5_timely_correct');
const oracleFailures = new Counter('p5_oracle_failures');
const fullWindow = new Counter('p5_full_window');
const finalSourcesVerified = new Counter('p5_final_sources_verified');
const helperRequests = new Counter('p5_helper_requests');
const helperFailures = new Counter('p5_helper_failures');
const failures = new Counter('p5_valid_failures');
const outcomes = new Counter('p5_outcomes');
const latency = new Trend('p5_request_through_commit_ms', true);
const applicationCategories = [
  'BASIS_CHANGED',
  'REVISION_CONFLICT',
  'STATE_CONFLICT',
  'IDEMPOTENCY_CONFLICT',
  'INVALID_INPUT',
  'VALIDATION_FAILED',
  'AUTH_REQUIRED',
  'ACCESS_DENIED',
  'NOT_FOUND',
  'SESSION_EXPIRED',
  'PERMISSION_CHANGED',
  'LOGIN_THROTTLED',
  'TEMPORARILY_UNAVAILABLE',
  'INTERNAL_ERROR',
];
const categoryLatency = Object.fromEntries(
  ['SUCCESS', 'TRANSPORT_ERROR', 'APPLICATION_OTHER', ...applicationCategories].map((category) => [
    category,
    new Trend(`p5_latency_${category.toLowerCase()}`, true),
  ]),
);
const launchLag = new Trend('p5_wave_launch_lag_ms', true);
const helperLatency = new Trend('p5_helper_ms', true);
const warmupLaunched = new Counter('p5_warmup_launched');
const warmupCorrect = new Counter('p5_warmup_correct');
const warmupCompleted = new Counter('p5_warmup_completed');

export const options = {
  hosts: { localhost: '127.0.0.1' },
  noCookiesReset: true,
  setupTimeout: '240s',
  teardownTimeout: '120s',
  scenarios: {
    warmup: {
      executor: 'per-vu-iterations',
      vus: 20,
      iterations: 1,
      maxDuration: '61s',
      gracefulStop: '0s',
      exec: 'warmup',
    },
    measured: {
      executor: 'per-vu-iterations',
      vus: 20,
      iterations: 1,
      startTime: '70s',
      // The decision window remains exactly 600s; allow a separate read-only final proof.
      maxDuration: '631s',
      gracefulStop: '0s',
      exec: 'measured',
    },
  },
  thresholds: {
    p5_launched: ['count==300'],
    p5_completed: ['count==300'],
    p5_timely_correct: ['count>=285'],
    p5_full_window: ['count==20'],
    p5_final_sources_verified: ['count==20'],
    p5_oracle_failures: ['count==0'],
    p5_helper_failures: ['count==0'],
    p5_warmup_launched: ['count==60'],
    p5_warmup_correct: ['count==60'],
    p5_warmup_completed: ['count==20'],
  },
};

function payload(response) {
  try {
    return response.json('data');
  } catch {
    return null;
  }
}
function outcomeCategory(response) {
  if (!response.status) return 'TRANSPORT_ERROR';
  if (response.status >= 200 && response.status < 300) return 'SUCCESS';
  // Bounded labels only: neither arbitrary response bodies nor messages enter metrics/logs.
  try {
    const code = response.json('error.code');
    return applicationCategories.includes(code) ? code : 'APPLICATION_OTHER';
  } catch {
    return 'APPLICATION_OTHER';
  }
}
function call(session, method, path, body, key, measured = false, wave = -1) {
  const warmupDecision = !measured && wave >= 0 && /\/(confirm|approve)$/.test(path);
  const response = http.request(
    method,
    origin + '/api/v1' + path,
    body === undefined ? null : JSON.stringify(body),
    {
      headers: {
        Cookie: session.cookie,
        Origin: origin,
        'Content-Type': 'application/json',
        'X-CSRF-Token': session.csrf,
        ...(key ? { 'Idempotency-Key': key } : {}),
      },
      timeout: '30s',
      tags: {
        campaign,
        kind: measured ? 'decision' : warmupDecision ? 'warmup-decision' : 'helper',
        wave: String(wave),
      },
      redirects: 0,
    },
  );
  if (!measured && !warmupDecision) {
    helperRequests.add(1);
    helperLatency.add(response.timings.duration);
    if (response.status < 200 || response.status >= 300) helperFailures.add(1);
  }
  return response;
}
function authenticate(account) {
  // Separate jars prevent one of the same twenty partner users replacing another's session.
  const jar = new http.CookieJar();
  const csrf = http.get(origin + '/api/v1/auth/csrf', { jar });
  helperRequests.add(1);
  helperLatency.add(csrf.timings.duration);
  const response = http.post(origin + '/api/v1/auth/login', JSON.stringify(account), {
    jar,
    headers: {
      Origin: origin,
      'Content-Type': 'application/json',
      'X-CSRF-Token': payload(csrf)?.csrfToken,
    },
  });
  helperRequests.add(1);
  helperLatency.add(response.timings.duration);
  if (response.status !== 200) throw new Error('Synthetic campaign authentication failed.');
  const cookie = Object.entries(jar.cookiesForURL(origin))
    .flatMap(([name, values]) => values.map((value) => `${name}=${value}`))
    .join('; ');
  const token = http.get(origin + '/api/v1/auth/csrf', { headers: { Cookie: cookie } });
  helperRequests.add(1);
  helperLatency.add(token.timings.duration);
  return { cookie, csrf: payload(token)?.csrfToken };
}
export function setup() {
  for (const metric of [
    launched,
    completed,
    timely,
    oracleFailures,
    fullWindow,
    finalSourcesVerified,
    helperRequests,
    helperFailures,
    failures,
    outcomes,
    warmupLaunched,
    warmupCorrect,
    warmupCompleted,
  ])
    metric.add(0);
  // No resets, seeds, request retries or receipt reconciliation are performed by this runner.
  const data = {
    measured: fixture.accounts.map(authenticate),
    warmup: fixture.warmup.accounts.map(authenticate),
  };
  return {
    ...data,
    firstMeasured: data.measured.map((_, actor) =>
      proposal(fixture, data.measured, actor, 0, campaign === 'confirmation'),
    ),
    preparedWarmup: Array.from({ length: 3 }, (_, wave) =>
      data.warmup.map((_, actor) =>
        proposal(
          fixture.warmup,
          data.warmup,
          actor,
          wave,
          campaign === 'confirmation',
          Infinity,
          wave * 20 + actor,
        ),
      ),
    ),
  };
}
function reviewBody(detail) {
  return {
    expectedRevision: detail.revision,
    expectedCaseRevision: detail.expectedCaseRevision,
    expectedMatchRevision: detail.expectedMatchRevision,
    reviewedContentDigest: detail.contentDigest,
    reviewedBasisDigest: detail.currentBasisDigest,
    ...(detail.baseOfficialReportVersionId
      ? { baseOfficialReportVersionId: detail.baseOfficialReportVersionId }
      : {}),
  };
}
function proposal(
  seed,
  sessions,
  actor,
  wave,
  initial,
  deadline = Infinity,
  correctionIndex = actor,
) {
  if (Date.now() >= deadline) return null;
  const intent = seed.intents[initial ? 80 + wave * 20 + actor : correctionIndex];
  const decider = sessions[actor],
    preparer = sessions[(actor + 1) % 20];
  let id = intent.reportVersionId;
  if (!initial) {
    const current = payload(call(preparer, 'GET', `/matches/${intent.matchId}/report`));
    if (!current || Date.now() >= deadline) return null;
    const created = payload(
      call(
        preparer,
        'POST',
        `/matches/${intent.matchId}/result-corrections`,
        {
          expectedMatchRevision: current.match.revision,
          expectedCaseRevision: current.reportCase.revision,
          baseOfficialReportVersionId: current.officialVersionId,
          correctionReason: `D090 correction campaign, wave ${wave + 1}: verify original report reference`,
        },
        `${intent.key.slice(0, -2)}${String(wave).padStart(2, '0')}`,
      ),
    );
    if (!created?.id) return null;
    id = created.id;
    let draft = payload(call(preparer, 'GET', `/result-corrections/${id}`));
    if (!draft || Date.now() >= deadline) return null;
    const saved = call(
      preparer,
      'PATCH',
      `/result-corrections/${id}`,
      {
        expectedRevision: draft.revision,
        expectedCaseRevision: draft.expectedCaseRevision,
        content: {
          originalReportReference: `D090 certified reference, wave ${wave + 1}`,
          signatureCrossChecked: true,
        },
      },
      id,
    );
    if (saved.status !== 200) return null;
    draft = payload(call(preparer, 'GET', `/result-corrections/${id}`));
    if (!draft || Date.now() >= deadline) return null;
    const submitted = call(preparer, 'POST', `/result-corrections/${id}/submit`, reviewBody(draft));
    if (submitted.status !== 200) return null;
  }
  const detail = payload(call(decider, 'GET', `/match-report-versions/${id}`));
  if (!detail || !detail.allowedActions?.includes(initial ? 'CONFIRM' : 'APPROVE')) return null;
  return {
    intent,
    id,
    readyAt: Date.now(),
    body: { ...reviewBody(detail), submittedVersionId: id },
    decider,
    path: initial ? `/match-report-versions/${id}/confirm` : `/result-corrections/${id}/approve`,
  };
}
function pauseUntil(timestamp) {
  const remaining = timestamp - Date.now();
  if (remaining > 0) sleep(remaining / 1000);
}
function execute(data, measure) {
  const actor = (exec.vu.idInInstance - 1) % 20;
  const seed = measure ? fixture : fixture.warmup;
  const sessions = measure ? data.measured : data.warmup;
  const start = exec.scenario.startTime;
  const waves = measure ? 15 : 3;
  const interval = measure ? 40000 : 20000;
  const end = start + (measure ? 600000 : 60000);
  const lastAcknowledged = new Map();
  for (let wave = 0; wave < waves; wave++) {
    if (measure && Date.now() >= end) {
      helperFailures.add(1);
      break;
    }
    // Wave zero correction helpers finish in setup/preparation time; later helpers run in disclosed gaps.
    const prepared = !measure
      ? data.preparedWarmup[wave][actor]
      : wave === 0
        ? data.firstMeasured[actor]
        : proposal(seed, sessions, actor, wave, campaign === 'confirmation', end);
    if (prepared && prepared.readyAt > start + wave * interval) helperFailures.add(1);
    pauseUntil(start + wave * interval);
    if (!prepared) {
      helperFailures.add(1);
      continue;
    }
    const decisionKey = campaign === 'confirmation' ? prepared.intent.key : prepared.id;
    console.log(
      JSON.stringify({
        kind: 'PRE_DECISION_INTENT',
        campaign,
        measure,
        wave,
        actor,
        preparer: (actor + 1) % 20,
        matchId: prepared.intent.matchId,
        reportVersionId: prepared.id,
        baseOfficialReportVersionId: prepared.body.baseOfficialReportVersionId || null,
        key: decisionKey,
        reviewed: prepared.body,
      }),
    );
    const initiated = Date.now();
    if (measure && initiated >= end) {
      helperFailures.add(1);
      continue;
    }
    if (measure) launched.add(1);
    else warmupLaunched.add(1);
    const response = call(
      prepared.decider,
      'POST',
      prepared.path,
      prepared.body,
      decisionKey,
      measure,
      wave,
    );
    const finished = Date.now();
    const elapsed = finished - initiated;
    if (measure)
      launchLag.add(Math.max(0, initiated - (start + wave * interval)), { wave: String(wave) });
    const acknowledged = response.status === 200 && payload(response)?.id === prepared.id;
    const category = outcomeCategory(response);
    if (measure) {
      if (finished > end) helperFailures.add(1);
      if (acknowledged) lastAcknowledged.set(prepared.intent.matchId, prepared.id);
      const tags = {
        wave: String(wave),
        status: String(response.status),
        error: String(response.error_code || 0),
        category,
      };
      latency.add(elapsed, tags);
      categoryLatency[category].add(elapsed);
      outcomes.add(1, tags);
      if (acknowledged) completed.add(1);
      else failures.add(1);
    }
    // Independent current-pointer check is correctness evidence; its latency cannot replace original timing.
    const after = payload(
      call(prepared.decider, 'GET', `/matches/${prepared.intent.matchId}/report`),
    );
    const correct =
      acknowledged &&
      after?.officialVersionId === prepared.id &&
      after?.officialScore?.home === 0 &&
      after?.officialScore?.away === 0;
    if (measure && correct && elapsed <= 2000) timely.add(1);
    if (measure && !correct) oracleFailures.add(1);
    if (!measure && correct) warmupCorrect.add(1);
    if (!measure && !correct) helperFailures.add(1);
    console.log(
      JSON.stringify({
        campaign,
        measure,
        wave,
        actor,
        scheduledOffsetMs: wave * interval,
        startedOffsetMs: initiated - start,
        finishedOffsetMs: finished - start,
        elapsedMs: elapsed,
        status: response.status,
        category,
        transportError: response.error_code || 0,
        correct,
      }),
    );
  }
  pauseUntil(end);
  if (!measure) warmupCompleted.add(1);
  if (measure) {
    fullWindow.add(1);
    // k6 VU state is isolated. Each actor proves its own final acknowledgements;
    // 20 successful proofs plus the 380-source/unchanged-source checks prove the whole set.
    const statistics = payload(
      call(sessions[actor], 'GET', `/seasons/${seed.seasonId}/official-statistics`),
    );
    const sources = new Set(statistics?.currentOfficialReportVersionIds || []);
    const exact =
      statistics?.freshness === 'CURRENT' &&
      sources.size === 380 &&
      statistics.currentOfficialReportVersionIds.length === 380 &&
      unchangedSources().every((id) => sources.has(id)) &&
      lastAcknowledged.size === (campaign === 'confirmation' ? 15 : 1) &&
      [...lastAcknowledged.values()].every((id) => sources.has(id));
    if (exact) finalSourcesVerified.add(1);
    else oracleFailures.add(1);
    console.log(
      JSON.stringify({
        kind: 'FINAL_SOURCE_CHECK',
        campaign,
        actor,
        exact,
        lastAcknowledged: [...lastAcknowledged.entries()],
      }),
    );
  }
}
function unchangedSources() {
  return campaign === 'confirmation'
    ? fixture.sourceOfficialReportVersionIds
    : fixture.sourceOfficialReportVersionIds.slice(20);
}
export function warmup(data) {
  execute(data, false);
}
export function measured(data) {
  execute(data, true);
}
export function teardown(data) {
  // The declared all-0–0 oracle is independent of the production calculator.
  const statistics = payload(
    call(data.measured[0], 'GET', `/seasons/${fixture.seasonId}/official-statistics`),
  );
  const expected = fixture.expected.finalClub;
  const sources = new Set(statistics?.currentOfficialReportVersionIds || []);
  if (
    !statistics ||
    statistics.freshness !== 'CURRENT' ||
    !statistics.completeRegularSeason ||
    statistics.currentOfficialReportVersionIds?.length !== 380 ||
    sources.size !== 380 ||
    !unchangedSources().every((id) => sources.has(id)) ||
    (campaign === 'confirmation' &&
      !fixture.intents.every((intent) => sources.has(intent.reportVersionId))) ||
    statistics.clubRows?.length !== 20 ||
    !statistics.clubRows.every((row) =>
      Object.entries(expected).every(([key, value]) => row[key] === value),
    ) ||
    statistics.playerRows?.length !== 20 ||
    !statistics.playerRows.every((row) => row.goals === 0 && row.cleanSheets === 38)
  )
    oracleFailures.add(1);
}
export function handleSummary(data) {
  const count = (name) => data.metrics[name]?.values?.count || 0;
  const launchedCount = count('p5_launched'),
    completedCount = count('p5_completed'),
    timelyCount = count('p5_timely_correct');
  const pass =
    launchedCount === 300 &&
    completedCount === 300 &&
    timelyCount >= 285 &&
    count('p5_full_window') === 20 &&
    count('p5_final_sources_verified') === 20 &&
    count('p5_oracle_failures') === 0 &&
    count('p5_helper_failures') === 0 &&
    count('p5_warmup_launched') === 60 &&
    count('p5_warmup_correct') === 60 &&
    count('p5_warmup_completed') === 20;
  const evidence = {
    campaign,
    status: pass ? 'PASS' : 'INCOMPLETE_OR_FAILED',
    planned: 300,
    launched: launchedCount,
    completed: completedCount,
    timelyCorrect: timelyCount,
    timelyFractionOfPlanned: timelyCount / 300,
    helpers: count('p5_helper_requests'),
    helperFailures: count('p5_helper_failures'),
    validFailures: count('p5_valid_failures'),
    oracleFailures: count('p5_oracle_failures'),
    finalSourcesVerified: count('p5_final_sources_verified'),
    warmup: {
      planned: 60,
      launched: count('p5_warmup_launched'),
      correct: count('p5_warmup_correct'),
      completedActors: count('p5_warmup_completed'),
    },
    protocol: fixture.measured,
    density: fixture.density,
    metrics: data.metrics,
  };
  return {
    stdout: JSON.stringify(evidence, null, 2) + '\n',
    ...(__ENV.PHASE5_SAFE_SUMMARY
      ? { [__ENV.PHASE5_SAFE_SUMMARY]: JSON.stringify(evidence, null, 2) }
      : {}),
  };
}
