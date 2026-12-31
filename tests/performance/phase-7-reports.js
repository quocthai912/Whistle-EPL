/* global __ENV, open, console */
import http from 'k6/http';
import encoding from 'k6/encoding';
import { check, fail } from 'k6';
import { Trend } from 'k6/metrics';

const origin = __ENV.PHASE7_ORIGIN;
if (
  __ENV.PHASE7_ISOLATED !== 'ISOLATED_PHASE7_REPORTS' ||
  !/^https:\/\/(localhost|127\.0\.0\.1):[1-9]\d{0,4}$/.test(origin || '') ||
  Number(origin.split(':')[2]) > 65535 ||
  __ENV.PHASE7_FIXTURE !== '.verification/phase-7-k6.json'
)
  throw new Error('Explicit isolated loopback HQ-04 target required.');
const fixture = JSON.parse(open('../../' + __ENV.PHASE7_FIXTURE));
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
if (
  fixture.origin !== origin ||
  fixture.kind !== __ENV.PHASE7_ISOLATED ||
  !uuid.test(fixture.seasonId) ||
  !/^[a-f0-9]{64}$/.test(fixture.digest) ||
  !fixture.password ||
  fixture.matches !== 380 ||
  fixture.clubs !== 20 ||
  fixture.q !== 4 ||
  fixture.r !== 3
)
  throw new Error('Wrong HQ-04 fixture.');

const total = new Trend('report_complete_ms', true);
const preview = new Trend('report_preview_ms', true);
const delivery = new Trend('report_delivery_ms', true);
const forms = ['BM5.1', 'BM5.2', 'BM5.3'];
export const options = {
  vus: 1,
  iterations: 1,
  maxRedirects: 0,
  thresholds: {
    checks: ['rate==1'],
    http_req_failed: ['rate==0'],
    report_complete_ms: ['max<=5000'],
  },
};

function measure(form) {
  const url = origin + '/api/v1/seasons/' + fixture.seasonId + '/reports/' + form;
  const start = Date.now();
  const read = http.get(url);
  const report = read.json('data');
  const reviewed = Date.now();
  if (
    read.status !== 200 ||
    report?.form !== form ||
    report.season?.id !== fixture.seasonId ||
    !report.exportable ||
    !report.previewKey ||
    (form === 'BM5.3'
      ? !uuid.test(report.versionId) || report.content?.totalCompetitionGoals !== 570
      : report.rows?.length !== 20)
  )
    throw new Error('Invalid preview');
  const query = form === 'BM5.3' ? '?versionId=' + report.versionId : '';
  const file = http.get(url + '/export' + query, {
    headers: { 'X-Report-Preview': report.previewKey },
    responseType: 'binary',
  });
  const end = Date.now();
  const bytes = file.body?.byteLength;
  preview.add(reviewed - start, { form });
  delivery.add(end - reviewed, { form });
  total.add(end - start, { form });
  console.log(
    JSON.stringify({
      form,
      previewMs: reviewed - start,
      humanWaitMs: 0,
      deliveryMs: end - reviewed,
      totalMs: end - start,
      bytes,
      status: file.status,
    }),
  );
  if (
    file.status !== 200 ||
    !bytes ||
    Number(file.headers['Content-Length']) !== bytes ||
    !file.headers['Content-Type']?.startsWith(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    )
  )
    throw new Error('Incomplete delivery');
  // Retain synthetic OOXML for independent offline reopening outside the timed interval.
  console.log('HQ04_XLSX ' + form + ' ' + encoding.b64encode(file.body));
  return end - start <= 5000;
}

export default function () {
  const csrf = http.get(origin + '/api/v1/auth/csrf');
  const login = http.post(
    origin + '/api/v1/auth/login',
    JSON.stringify({ username: 'phase7.manager', password: fixture.password }),
    {
      headers: {
        Origin: origin,
        'Content-Type': 'application/json',
        'X-CSRF-Token': csrf.json('data.csrfToken'),
      },
    },
  );
  if (login.status !== 200) fail('HQ-04 login failed');
  for (const form of forms) {
    let ok = false;
    try {
      ok = measure(form);
    } catch {
      console.error(form + ' preview or complete delivery failed');
    }
    check(ok, { [form + ' complete within 5 s']: (value) => value }, { form });
  }
}
