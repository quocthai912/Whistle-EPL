/* global __ENV, open, console */
import http from 'k6/http';
import exec from 'k6/execution';
import { Counter, Rate, Trend } from 'k6/metrics';
import { SharedArray } from 'k6/data';

const groups = ['club', 'player', 'schedule', 'result', 'standings'];
const origin = __ENV.PHASE6_BASE_URL;
const campaign = __ENV.PHASE6_CAMPAIGN;
const path = __ENV.PHASE6_MANIFEST;
function requireValid(condition) {
  if (!condition)
    throw new Error('Expected isolated PHASE 6 campaign, matching manifest and fixed workload');
}
requireValid(
  /^https:\/\/(localhost|127\.0\.0\.1):[1-9]\d{0,4}$/.test(origin) &&
    Number(origin.split(':')[2]) <= 65535,
);
requireValid(campaign === 'hq01' || campaign === 'hq03');
requireValid(/^\.verification\/phase-6\/[a-zA-Z0-9_-]+\.json$/.test(path));
const profile = campaign === 'hq01' ? 'full' : 'historical';
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
function validate(s) {
  const root = '/api/v1/public/seasons/' + s.season;
  const club = s.clubs[0],
    player = s.players[0];
  requireValid(
    uuid.test(s.season) &&
      s.matches.length === 380 &&
      s.clubs.length === 20 &&
      s.players.length >= 600 &&
      s.workload.length === 20,
  );
  const list = (resource, sort, pageSize, page) => [
    root + '/' + resource,
    { sort, pageSize, page },
  ];
  const pair = (resource, size, sort) => [
    list(resource, sort, size, 1),
    list(resource, sort, size, 2),
  ];
  const range = s.workload[11].query;
  const expected = [
    ...pair('clubs', 5, 'nameAsc'),
    [root + '/clubs', { q: club.name }],
    [root + '/clubs/' + club.id, {}],
    ...pair('players', 20, 'nameAsc'),
    [root + '/players', { clubId: club.id, q: player.code }],
    [root + '/players/' + player.id, {}],
    ...pair('schedule', 20, 'roundAsc'),
    [root + '/schedule', { roundNumber: 1, clubId: s.workload[10].expected.awayClubId }],
    [
      root + '/schedule',
      { scheduledFrom: range.scheduledFrom, scheduledBefore: range.scheduledBefore },
    ],
    ...pair('matches', 20, 'roundAsc'),
    [root + '/matches', { roundNumber: 1 }],
    ['/api/v1/public/matches/' + s.matches[0], { seasonId: s.season }],
    ...pair('standings', 5, 'rankAsc'),
    list('standings', 'rankAsc', 5, 3),
    list('standings', 'rankAsc', 20, 1),
  ];
  requireValid(
    /T17:00:00\.000Z$/.test(range.scheduledFrom) &&
      Date.parse(range.scheduledBefore) - Date.parse(range.scheduledFrom) === 86400000,
  );
  s.workload.forEach((entry, i) => {
    const [url, q] = expected[i];
    const e = entry.expected;
    requireValid(
      entry.group === groups[Math.floor(i / 4)] &&
        entry.path === url &&
        JSON.stringify(entry.query || {}) === JSON.stringify(q) &&
        !!entry.requiresReadBasis === q.page > 1 &&
        (url.endsWith('/' + club.id) ||
          url.endsWith('/' + player.id) ||
          url.endsWith('/' + s.matches[0]) ||
          e.total > 0),
    );
    if (entry.group === 'club' || entry.group === 'player') {
      const records = entry.group === 'club' ? s.clubs : s.players;
      requireValid(uuid.test(e.id) && records.some((row) => row.id === e.id));
    } else if (entry.group === 'schedule' || entry.group === 'result')
      requireValid(
        uuid.test(e.matchId) &&
          s.matches.includes(e.matchId) &&
          [e.homeClubId, e.awayClubId].every((id) => s.clubs.some((c) => c.id === id)),
      );
    else requireValid(e.rank === 1 && e.played === 38 && e.points === 57);
  });
}
// Each VU reads only its current season. Never use a manifest-supplied origin.
const seasons = new SharedArray('isolated workload', () => {
  const m = JSON.parse(open('../../' + path));
  const n = m.bindings.length;
  requireValid(
    m.profile === profile &&
      m.complete === true &&
      m.seed === 'synthetic-load-v1' &&
      /^whistle_test_phase6_load[a-z0-9_]*$/.test(m.database) &&
      /^[a-f0-9]{64}$/.test(m.factsDigest) &&
      (profile === 'full' ? n === 1 : n >= 10) &&
      m.counts.seasons === n &&
      m.counts.matches === 380 * n &&
      m.counts.profiles >= 600 * n &&
      new Set(m.bindings.map((s) => s.season)).size === n,
  );
  return m.bindings.map((s) => {
    validate(s);
    const logo = m.media.find((a) => a.season === s.code);
    requireValid(logo && uuid.test(logo.id));
    return {
      id: s.season,
      code: s.code,
      clubs: s.clubs.map((c) => c.id),
      players: s.players.map((p) => p.id),
      matches: s.matches,
      work: s.workload,
      logo: logo.id,
      digest: m.factsDigest,
      revision: m.sourceRevision,
    };
  });
});

const started = new Counter('lookup_started');
const finished = new Counter('lookup_finished');
const timely = new Rate('correct_within_2s');
const correct = new Rate('correct_response');
const elapsed = new Trend('driver_ms', true);
const errors = new Counter('lookup_errors');
const violations = new Counter('public_shape_violations');
const windowEnd = new Counter('lookup_window_end');
const thresholds = { public_shape_violations: ['count==0'], lookup_window_end: ['count>0'] };
for (const name of ['media', 'dashboard'])
  thresholds['http_req_duration{name:' + name + '}'] = ['min>=0'];
for (const phase of ['warmup', 'measured'])
  for (const group of groups) {
    const tags = '{group:' + group + ',phase:' + phase + '}';
    for (const metric of ['driver_ms', 'http_req_waiting']) thresholds[metric + tags] = ['min>=0'];
    for (const metric of ['lookup_started', 'lookup_finished', 'lookup_errors'])
      thresholds[metric + tags] = ['count>=0'];
  }
for (const group of groups) {
  thresholds['correct_within_2s{group:' + group + ',phase:measured}'] = ['rate>=0.95'];
  thresholds['correct_response{group:' + group + ',phase:measured}'] = ['rate==1'];
  thresholds['lookup_finished{group:' + group + ',phase:measured}'] = ['count>0'];
}
export const options = {
  scenarios: {
    lookup: { executor: 'constant-vus', vus: 20, duration: '11m', gracefulStop: '30s' },
  },
  thresholds,
  systemTags: ['status', 'method', 'name', 'scenario', 'error_code'],
  setupTimeout: '10m',
};

// Public DTO allowlists. A null schema denotes a scalar, never an arbitrary object.
// Numeric facts and required identifiers are checked separately by valid().
function fields(names, children = {}) {
  return { ...Object.fromEntries(names.split(' ').map((name) => [name, null])), ...children };
}
const meta = fields('asOf loadedAt nextChangeAt');
const listMeta = { ...meta, ...fields('page pageSize total readBasis') };
const ground = fields('id name');
const label = fields('id name abbreviation');
const media = fields('id seasonId url width height');
const clubRef = { ...label, logo: media };
const classification = fields('code label');
const descriptor = fields('fullName birthDate', {
  nationality: classification,
  position: classification,
});
const context = fields('fullName playingStart playingEnd', { club: label });
const match = fields('id roundNumber state scheduledAt', {
  homeClub: clubRef,
  awayClub: clubRef,
  stadium: ground,
  previousSchedule: fields('scheduledAt', { stadium: ground }),
  officialResult: fields('homeScore awayScore actualKickoff actualEnd'),
});
const standing = fields(
  'rank played wins draws losses goalsFor goalsAgainst goalDifference points sharedRank',
  { club: label },
);
const shapes = {
  club: { ...clubRef, ...fields('coach seasonalRegisteredPlayerCount', { homeGround: ground }) },
  player: fields('id seasonGoals', {
    representative: descriptor,
    portrait: media,
    memberships: [
      {
        ...context,
        ...descriptor,
        ...fields('status shirtNumber', { registrationCategory: fields('u21') }),
      },
    ],
    matchedNameContexts: [context],
    clubContributions: [fields('goals', { club: label })],
  }),
  result: match,
  schedule: match,
  standings: standing,
};
const overview = fields(
  'id competitionName name state startDate endDate approvedClubCount publishedRoundCount publishedFixtureCount configuredSize',
);
const leader = fields('id goals cleanSheets profileAvailable', {
  portrait: media,
  officialDescriptionContexts: [fields('fullName', { club: label })],
  clubContributions: [fields('goals cleanSheets', { club: label })],
});
const block = (data) =>
  fields('state reason requestId', { data, meta, error: fields('code message') });
const preview = (item) => fields('total remainingCount fullViewPath', { items: [item] });
const leaders = block({
  ...preview(leader),
  ...fields('tiedLeaderCount omittedLeaderCount leadingTotal'),
});
const dashboard = {
  season: block(overview),
  counters: block(
    fields('published official unplayed notStarted postponed inProgress endedUnofficial'),
  ),
  upcoming: block(preview(match)),
  postponed: block(preview(match)),
  recentResults: block(preview(match)),
  standings: block(preview(standing)),
  scoringLeaders: leaders,
  cleanSheetLeaders: leaders,
  profileNavigation: block(fields('clubsPath playersPath')),
  news: fields('state reason'),
};
function allowed(value, shape) {
  if (value === null) return true;
  if (shape === null) return typeof value !== 'object';
  if (Array.isArray(shape))
    return Array.isArray(value) && value.every((item) => allowed(item, shape[0]));
  return (
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.keys(value).every(
      (key) => Object.prototype.hasOwnProperty.call(shape, key) && allowed(value[key], shape[key]),
    )
  );
}
function publicBody(response, shape, list, tags) {
  const body = response.json();
  if (
    !allowed(body, {
      requestId: null,
      meta: list ? listMeta : meta,
      data: list ? [shape] : shape,
    }) ||
    /homegrown|evidence|contact|finding|snapshot|reportId|versionId|objectKey|checksum|password|preparedBy|approvedBy|https?:\/\//i.test(
      response.body,
    )
  ) {
    violations.add(1, tags);
    return null;
  }
  return body;
}

function valid(s, entry, body) {
  const { data, meta } = body;
  const e = entry.expected,
    q = entry.query || {};
  const list = e.total !== undefined;
  if (!meta || !data || !uuid.test(body.requestId) || !meta.loadedAt || !meta.asOf) return false;
  if (
    list &&
    (!Array.isArray(data) ||
      meta.total !== e.total ||
      meta.page !== (q.page || 1) ||
      meta.pageSize !== (q.pageSize || 20) ||
      !/^v1\.[0-9a-f]{64}$/.test(meta.readBasis) ||
      data.length !== Math.min(meta.pageSize, meta.total - (meta.page - 1) * meta.pageSize))
  )
    return false;
  const keys =
    entry.group === 'player'
      ? s.players
      : entry.group === 'club' || entry.group === 'standings'
        ? s.clubs
        : s.matches;
  const ids = (list ? data : [data]).map((item) =>
    entry.group === 'standings' ? item.club.id : item.id,
  );
  if (!ids.length || new Set(ids).size !== ids.length || !ids.every((id) => keys.includes(id)))
    return false;
  if (entry.group === 'standings')
    return data.every(
      (r) =>
        r.rank === e.rank &&
        r.played === e.played &&
        r.wins === e.won &&
        r.losses === e.lost &&
        r.points === String(e.points) &&
        r.goalsFor === e.goalsFor &&
        r.goalsAgainst === e.goalsAgainst,
    );
  const row = list ? data[0] : data;
  if (!row || row.id !== (e.id || e.matchId)) return false;
  if (entry.group === 'club')
    return (
      row.seasonalRegisteredPlayerCount === 30 &&
      (!e.name || row.name === e.name) &&
      (!q.q || row.name === q.q)
    );
  if (entry.group === 'player')
    return (
      row.representative.fullName === (e.fullName || e.code || q.q) &&
      row.memberships.some(
        (m) => s.clubs.includes(m.club.id) && (!q.clubId || m.club.id === q.clubId),
      )
    );
  return (
    row.roundNumber === e.roundNumber &&
    row.homeClub.id === e.homeClubId &&
    row.awayClub.id === e.awayClubId &&
    row.officialResult.homeScore === 1 &&
    row.officialResult.awayScore === 0
  );
}

function read(s, index, basis, phase) {
  const entry = s.work[index],
    group = entry.group;
  const query = { ...entry.query };
  if (entry.requiresReadBasis && basis) query.readBasis = basis;
  const tags = { group, phase, name: group + '-' + index };
  const url =
    origin +
    entry.path +
    '?' +
    Object.entries(query)
      .map(([k, v]) => k + '=' + encodeURIComponent(v))
      .join('&');
  started.add(1, tags);
  const start = Date.now();
  let ok = false,
    status = 0,
    next;
  try {
    const r = http.get(url, { tags, timeout: '10s', redirects: 0 });
    const ms = Date.now() - start;
    elapsed.add(ms, tags);
    status = r.status;
    if (status === 200) {
      const body = publicBody(r, shapes[group], entry.expected.total !== undefined, tags);
      ok =
        !!body &&
        valid(s, entry, body) &&
        (!entry.requiresReadBasis || basis === body.meta.readBasis);
      if (ok) next = body.meta.readBasis;
    }
    timely.add(ok && ms <= 2000, tags);
  } catch {
    timely.add(false, tags);
  }
  correct.add(ok, tags);
  finished.add(1, tags);
  if (!ok) errors.add(1, { ...tags, status: String(status) });
  return { ok, next };
}

export function setup() {
  console.log(
    JSON.stringify({
      campaign,
      path,
      source: seasons[0].revision,
      digest: seasons[0].digest,
      seasons: seasons.length,
      warmupSeconds: 60,
      measuredSeconds: 600,
    }),
  );
  for (const s of seasons) {
    const root = origin + '/api/v1/public/seasons/' + s.id;
    const get = (suffix, name) =>
      http.get(root + suffix, { redirects: 0, timeout: '10s', tags: { name, phase: 'preflight' } });
    const diagnostic = (suffix, name, shape) => {
      const response = get(suffix, name);
      requireValid(response.status === 200);
      const body = publicBody(response, shape, false, { name, phase: 'preflight' });
      requireValid(body?.data);
      return body.data;
    };
    const detail = diagnostic('', 'season', overview);
    requireValid(
      detail.id === s.id &&
        detail.name === s.code &&
        detail.approvedClubCount === 20 &&
        detail.publishedFixtureCount === 380 &&
        detail.publishedRoundCount === 38,
    );
    let basis;
    for (let i = 0; i < 20; i++) {
      const r = read(s, i, basis, 'preflight');
      if (!r.ok) throw new Error('Preflight failed at workload entry ' + i);
      basis = r.next;
    }
    // Separate diagnostic series, excluded from ordinary-request counters.
    diagnostic('/dashboard', 'dashboard', dashboard);
    requireValid(get('/media/' + s.logo, 'media').status === 200);
  }
}

let basis;
export default function () {
  const vu = exec.vu.idInTest - 1;
  const iteration = exec.vu.iterationInScenario;
  const index = (iteration + 4 * (vu % 5)) % 20;
  // Rotate after each group, shifting by one season per cycle so each
  // group covers every historical season even when the count divides 20.
  const season =
    (vu + (Math.floor(iteration / 4) % 5) * 2 + Math.floor(iteration / 20)) % seasons.length;
  const current = seasons[season];
  const phase = () => (Date.now() - exec.scenario.startTime < 60000 ? 'warmup' : 'measured');
  // A failed prerequisite clears the token. Count one same-season page-one
  // recovery in this group before continuing. Never send an unbound later page.
  const continuation = current.work[index].requiresReadBasis;
  if (continuation && !basis) {
    const first = index - (index % 4);
    basis = read(current, first, undefined, phase()).next;
  }
  if (!continuation || basis) basis = read(current, index, basis, phase()).next;
  // k6 includes setup in testRunDurationMs. Only a completed iteration at
  // the scenario boundary can witness the full window, including warm-up.
  if (exec.scenario.progress === 1 && Date.now() - exec.scenario.startTime >= 660000)
    windowEnd.add(1);
}

export function handleSummary(data) {
  const count = (name) => data.metrics[name]?.values.count || 0;
  const measured = {};
  const interrupted = count('lookup_started') - count('lookup_finished');
  const windowObserved = count('lookup_window_end') > 0;
  let complete = windowObserved && interrupted === 0;
  for (const group of groups) {
    const tags = '{group:' + group + ',phase:measured}';
    const total = count('lookup_started' + tags),
      done = count('lookup_finished' + tags);
    const timelyCount = data.metrics['correct_within_2s' + tags]?.values.passes || 0;
    measured[group] = {
      total,
      done,
      interrupted: total - done,
      rate: total ? timelyCount / total : 0,
    };
    if (!total || total !== done) complete = false;
  }
  return {
    stdout:
      JSON.stringify(
        {
          campaign,
          path,
          complete,
          measured,
          windowObserved,
          interrupted,
          publicShapeViolations: count('public_shape_violations'),
          ...data,
        },
        null,
        2,
      ) + '\n',
  };
}
