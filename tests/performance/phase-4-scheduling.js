import http from 'k6/http';
import exec from 'k6/execution';
import { sleep } from 'k6';
import { Counter, Rate, Trend } from 'k6/metrics';

const origin = __ENV.PHASE4_ORIGIN;
if (
  __ENV.PHASE4_ISOLATED !== 'ISOLATED_PHASE4_SCHEDULING' ||
  !/^https:\/\/(localhost|127\.0\.0\.1):\d{1,5}$/.test(origin ?? '') ||
  !__ENV.PHASE4_FIXTURE
) {
  throw new Error('Explicit isolated HTTPS origin and protected Phase 4 fixture required.');
}

const fixture = JSON.parse(open(__ENV.PHASE4_FIXTURE));
if (
  fixture.evidenceKind !== 'ISOLATED_TEST_FIXTURE' ||
  fixture.accounts?.length !== 20 ||
  !fixture.accounts.every(
    (account) => /^p4\.load\.\d{2}$/.test(account.username) && typeof account.password === 'string',
  ) ||
  fixture.totals?.clubs !== 20 ||
  fixture.totals?.players !== 600 ||
  fixture.totals?.registrations !== 600 ||
  fixture.totals?.rounds !== 38 ||
  fixture.totals?.fixtures !== 380 ||
  fixture.totals?.matches !== 380 ||
  fixture.totals?.changeRequests !== 25 ||
  fixture.totals?.logos !== 20 ||
  !fixture.seasonId ||
  !fixture.scheduleVersionId ||
  !fixture.targetClubId ||
  !fixture.targetChangeCaseId ||
  !fixture.targetAdjustedMatchId ||
  !fixture.targetBeforeRevisionId ||
  !fixture.targetAfterRevisionId ||
  !Array.isArray(fixture.matchSampleIds) ||
  fixture.matchSampleIds.length !== 40 ||
  !Array.isArray(fixture.draftItemSampleIds) ||
  fixture.draftItemSampleIds.length !== 40
) {
  throw new Error(
    'Use the declared 20-user, 20-club, 600-player, 380-fixture isolated Phase 4 scheduling fixture.',
  );
}

const accepted = new Rate('phase4_scheduling_success');
const samples = new Counter('phase4_scheduling_samples');
const interrupted = new Counter('phase4_interrupted_iterations');
const complete = new Rate('phase4_paging_complete');
const authenticationFailure = new Error('Synthetic Phase 4 scheduling authentication failed.');

const latency = {
  publishedPaging: new Trend('p4_published_schedule_paging_ms', true),
  scheduleItemsFilter: new Trend('p4_schedule_items_filter_ms', true),
  versionDetailHistory: new Trend('p4_schedule_versions_detail_ms', true),
  draftItemsPaging: new Trend('p4_draft_items_paging_ms', true),
  changeRequestsPaging: new Trend('p4_change_requests_paging_ms', true),
  changeDetailRefs: new Trend('p4_change_request_detail_refs_ms', true),
};

const within = {
  publishedPaging: new Rate('p4_published_schedule_paging_within_2s'),
  scheduleItemsFilter: new Rate('p4_schedule_items_filter_within_2s'),
  versionDetailHistory: new Rate('p4_schedule_versions_detail_within_2s'),
  draftItemsPaging: new Rate('p4_draft_items_paging_within_2s'),
  changeRequestsPaging: new Rate('p4_change_requests_paging_within_2s'),
  changeDetailRefs: new Rate('p4_change_request_detail_refs_within_2s'),
};

export const options = {
  hosts: { localhost: '127.0.0.1' },
  noCookiesReset: true,
  scenarios: {
    warmup: {
      executor: 'constant-vus',
      vus: 20,
      duration: '1m',
      exec: 'warmup',
      gracefulStop: '10s',
    },
    measured: {
      executor: 'constant-vus',
      vus: 20,
      duration: '10m',
      startTime: '1m10s',
      exec: 'measured',
      gracefulStop: '10s',
    },
    verifyNoInterruptions: {
      executor: 'shared-iterations',
      vus: 1,
      iterations: 1,
      startTime: '11m21s',
      exec: 'verifyNoInterruptions',
      gracefulStop: '5s',
    },
  },
  thresholds: {
    phase4_scheduling_samples: ['count>0'],
    phase4_interrupted_iterations: ['count==0'],
    phase4_scheduling_success: ['rate==1'],
    phase4_paging_complete: ['rate==1'],
    p4_published_schedule_paging_within_2s: ['rate>=0.95'],
    p4_schedule_items_filter_within_2s: ['rate>=0.95'],
    p4_schedule_versions_detail_within_2s: ['rate>=0.95'],
    p4_draft_items_paging_within_2s: ['rate>=0.95'],
    p4_change_requests_paging_within_2s: ['rate>=0.95'],
    p4_change_request_detail_refs_within_2s: ['rate>=0.95'],
  },
};

function login() {
  if (http.cookieJar().cookiesForURL(origin)['__Host-whistle-session']?.length) return;
  const account = fixture.accounts[Math.max(0, exec.vu.idInTest - 1) % 20];
  const csrfResponse = http.get(origin + '/api/v1/auth/csrf');
  const csrf = csrfResponse.status === 200 ? csrfResponse.json('data.csrfToken') : null;
  if (!csrf) throw authenticationFailure;
  const response = http.post(origin + '/api/v1/auth/login', JSON.stringify(account), {
    headers: { Origin: origin, 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
  });
  if (response.status !== 200 || response.json('data.changeRequired') !== false) {
    throw authenticationFailure;
  }
}

function payload(response) {
  if (response.status !== 200) return null;
  try {
    return response.json();
  } catch {
    return null;
  }
}

function listData(response) {
  const body = payload(response);
  const items = Array.isArray(body?.data) ? body.data : body?.data?.items;
  return Array.isArray(items) && items.every((item) => item && typeof item.id === 'string')
    ? { ids: items.map((item) => item.id), total: body?.meta?.total }
    : null;
}

function sameIds(actual, expected) {
  return (
    Array.isArray(actual) &&
    Array.isArray(expected) &&
    actual.length === expected.length &&
    actual.every((id, index) => id === expected[index])
  );
}

export function setup() {
  const ready = http.get(origin + '/ready', { timeout: '10s' });
  if (ready.status !== 200) throw new Error('Isolated Phase 4 scheduling backend is not ready.');
  login();
  const scheduleProbe = http.get(
    origin + `/api/v1/seasons/${fixture.seasonId}/schedule?pageSize=20&page=1`,
  );
  if (scheduleProbe.status !== 200 || scheduleProbe.json('meta.total') !== 380) {
    throw new Error('Authenticated 380-match published schedule fixture is unavailable.');
  }
  const itemsProbe = http.get(
    origin + `/api/v1/schedule-versions/${fixture.scheduleVersionId}/items?pageSize=20&page=1`,
  );
  if (itemsProbe.status !== 200 || itemsProbe.json('meta.total') !== 380) {
    throw new Error('Authenticated 380-item draft fixture is unavailable.');
  }
  const changesProbe = http.get(
    origin + `/api/v1/seasons/${fixture.seasonId}/schedule-adjustment-requests?pageSize=20&page=1`,
  );
  if (changesProbe.status !== 200 || changesProbe.json('meta.total') !== 25) {
    throw new Error('Authenticated 25-request schedule adjustment fixture is unavailable.');
  }
}

function executeSchedulingLookup(measure) {
  login();

  // Group 1: Published schedule list & >20 pagination (380 matches)
  const g1Start = Date.now();
  const sPage1 = http.get(
    origin + `/api/v1/seasons/${fixture.seasonId}/schedule?pageSize=20&page=1`,
  );
  const sPage2 = http.get(
    origin + `/api/v1/seasons/${fixture.seasonId}/schedule?pageSize=20&page=2`,
  );
  const g1Duration = Date.now() - g1Start;
  const sp1 = listData(sPage1);
  const sp2 = listData(sPage2);
  const validG1 =
    sp1?.total === 380 &&
    sp2?.total === 380 &&
    sp1.ids.length === 20 &&
    sp2.ids.length === 20 &&
    new Set([...sp1.ids, ...sp2.ids]).size === 40 &&
    sameIds(sp1.ids, fixture.matchSampleIds.slice(0, 20)) &&
    sameIds(sp2.ids, fixture.matchSampleIds.slice(20, 40));

  // Group 2: Schedule items round & club filtering (10 per round, 38 per club)
  const g2Start = Date.now();
  const sRound = http.get(
    origin + `/api/v1/schedule-versions/${fixture.scheduleVersionId}/items?round=1&pageSize=20`,
  );
  const sClub = http.get(
    origin +
      `/api/v1/schedule-versions/${fixture.scheduleVersionId}/items?clubId=${fixture.targetClubId}&pageSize=50`,
  );
  const g2Duration = Date.now() - g2Start;
  const sr = listData(sRound);
  const sc = listData(sClub);
  const validG2 =
    sr?.total === 10 && sr.ids.length === 10 && sc?.total === 38 && sc.ids.length === 38;

  // Group 3: Schedule versions list, version detail & history
  const g3Start = Date.now();
  const vList = http.get(
    origin + `/api/v1/seasons/${fixture.seasonId}/schedule-versions?pageSize=20&page=1`,
  );
  const vDetail = http.get(origin + `/api/v1/schedule-versions/${fixture.scheduleVersionId}`);
  const vHist = http.get(origin + `/api/v1/schedule-versions/${fixture.scheduleVersionId}/history`);
  const g3Duration = Date.now() - g3Start;
  const vl = listData(vList);
  const vd = payload(vDetail)?.data;
  const vh = payload(vHist)?.data;
  const validG3 =
    vl?.total >= 1 &&
    vd?.id === fixture.scheduleVersionId &&
    Array.isArray(vh) &&
    vh.some((event) => event.actionCode === 'SCHEDULE_INITIAL_APPROVED');

  // Group 4: Draft items >20 pagination (380 fixtures)
  const g4Start = Date.now();
  const dPage1 = http.get(
    origin + `/api/v1/schedule-versions/${fixture.scheduleVersionId}/items?pageSize=20&page=1`,
  );
  const dPage2 = http.get(
    origin + `/api/v1/schedule-versions/${fixture.scheduleVersionId}/items?pageSize=20&page=2`,
  );
  const g4Duration = Date.now() - g4Start;
  const dp1 = listData(dPage1);
  const dp2 = listData(dPage2);
  const validG4 =
    dp1?.total === 380 &&
    dp2?.total === 380 &&
    dp1.ids.length === 20 &&
    dp2.ids.length === 20 &&
    new Set([...dp1.ids, ...dp2.ids]).size === 40 &&
    sameIds(dp1.ids, fixture.draftItemSampleIds.slice(0, 20)) &&
    sameIds(dp2.ids, fixture.draftItemSampleIds.slice(20, 40));

  // Group 5: Schedule adjustment requests >20 pagination (25 requests: 20 + 5)
  const g5Start = Date.now();
  const cPage1 = http.get(
    origin + `/api/v1/seasons/${fixture.seasonId}/schedule-adjustment-requests?pageSize=20&page=1`,
  );
  const cPage2 = http.get(
    origin + `/api/v1/seasons/${fixture.seasonId}/schedule-adjustment-requests?pageSize=20&page=2`,
  );
  const g5Duration = Date.now() - g5Start;
  const cp1 = listData(cPage1);
  const cp2 = listData(cPage2);
  const validG5 =
    cp1?.total === 25 &&
    cp2?.total === 25 &&
    cp1.ids.length === 20 &&
    cp2.ids.length === 5 &&
    new Set([...cp1.ids, ...cp2.ids]).size === 25;

  // Group 6: Adjustment request detail, history & season schedule references
  const g6Start = Date.now();
  const cDetail = http.get(
    origin + `/api/v1/schedule-adjustment-requests/${fixture.targetChangeCaseId}`,
  );
  const cHist = http.get(
    origin + `/api/v1/schedule-adjustment-requests/${fixture.targetChangeCaseId}/history`,
  );
  const refs = http.get(origin + `/api/v1/seasons/${fixture.seasonId}/schedule-references`);
  const g6Duration = Date.now() - g6Start;
  const cd = payload(cDetail)?.data;
  const ch = payload(cHist)?.data;
  const rf = payload(refs)?.data;
  const validG6 =
    cd?.id === fixture.targetChangeCaseId &&
    Array.isArray(ch) &&
    ch.some(
      (event) =>
        event.actionCode === 'SCHEDULE_CHANGE_APPROVED' &&
        Array.isArray(event.allocations) &&
        event.allocations.some(
          (allocation) =>
            allocation.matchId === fixture.targetAdjustedMatchId &&
            allocation.before?.scheduleRevisionId === fixture.targetBeforeRevisionId &&
            allocation.after?.scheduleRevisionId === fixture.targetAfterRevisionId,
        ),
    ) &&
    Array.isArray(rf) &&
    rf.length === 20 &&
    rf.every((item) => Boolean(item?.homeStadium?.id));

  if (measure) {
    samples.add(1);
    complete.add(validG1 && validG4 && validG5);
    accepted.add(validG1 && validG2 && validG3 && validG4 && validG5 && validG6);
    for (const [group, valid, duration] of [
      ['publishedPaging', validG1, g1Duration],
      ['scheduleItemsFilter', validG2, g2Duration],
      ['versionDetailHistory', validG3, g3Duration],
      ['draftItemsPaging', validG4, g4Duration],
      ['changeRequestsPaging', validG5, g5Duration],
      ['changeDetailRefs', validG6, g6Duration],
    ]) {
      latency[group].add(duration);
      within[group].add(valid && duration <= 2000);
    }
  }
  sleep(0.25);
}

function lookup(measure) {
  try {
    executeSchedulingLookup(measure);
  } catch (error) {
    exec.test.abort(
      error === authenticationFailure
        ? 'Phase 4 scheduling authentication failed.'
        : 'Phase 4 scheduling lookup attempt failed.',
    );
  }
}

export function warmup() {
  lookup(false);
}

export function measured() {
  lookup(true);
}

export function verifyNoInterruptions() {
  interrupted.add(exec.instance.iterationsInterrupted);
}
