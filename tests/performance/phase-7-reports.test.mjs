import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { URL } from 'node:url';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('./phase-7-reports.js', import.meta.url), 'utf8')
  .replace(/^import .*;$/gm, '')
  .replace('export default function ()', 'function iteration()')
  .replace(/export /g, '');
const fixture = {
  origin: 'https://localhost:8555',
  kind: 'ISOLATED_PHASE7_REPORTS',
  seasonId: '12345678-abcd-4abc-8abc-123456789012',
  summaryId: '22345678-abcd-4abc-8abc-123456789012',
  summaryDate: '2026-12-31',
  digest: 'a'.repeat(64),
  password: 'synthetic',
  matches: 380,
  clubs: 20,
  q: 4,
  r: 3,
};
function probe(failure) {
  const checks = [],
    counts = [],
    bodies = [];
  class Counter {
    add(value) {
      counts.push(value);
    }
  }
  class Trend {
    add() {}
  }
  const http = {
    post: () => ({ status: failure === 'login' ? 401 : 200 }),
    get(url) {
      if (url.endsWith('/csrf'))
        return {
          status: 200,
          json() {
            if (failure === 'csrf') throw Error();
            return 'token';
          },
        };
      if (url.includes('/export'))
        return {
          status: 200,
          body: { byteLength: 1 },
          headers: {
            'Content-Length': '1',
            'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          },
        };
      const form = url.split('/').at(-1);
      return {
        status: 200,
        json: () => ({
          form,
          season: { id: fixture.seasonId },
          exportable: true,
          previewKey: 'preview',
          date: form === 'BM5.3' && failure !== 'stale' ? fixture.summaryDate : '2027-01-01',
          versionId: fixture.summaryId,
          content: { totalCompetitionGoals: 570 },
          rows: Array(form === failure ? 0 : 20),
        }),
      };
    },
  };
  const thresholds = runInNewContext(source + '\niteration();options.thresholds;', {
    __ENV: {
      PHASE7_ORIGIN: fixture.origin,
      PHASE7_ISOLATED: fixture.kind,
      PHASE7_FIXTURE: '.verification/phase-7-k6.json',
    },
    open: () => JSON.stringify(fixture),
    http,
    Counter,
    Trend,
    encoding: { b64encode: () => 'AA==' },
    console: {
      log(line) {
        if (line.startsWith('HQ04_XLSX')) bodies.push(line);
      },
      error() {},
    },
    check(value, rules) {
      checks.push(Object.values(rules)[0](value));
    },
  });
  assert.equal(thresholds.reports_delivered[0], 'count==3');
  assert.equal(thresholds.checks[0], 'rate==1');
  return { checks, counts, bodies };
}

for (const failure of ['csrf', 'login'])
  test('HQ-04 fails all forms on ' + failure + ' failure', () => {
    assert.deepEqual(probe(failure), { checks: [false, false, false], counts: [0], bodies: [] });
  });
test('HQ-04 checks the other forms after a failed preview', () => {
  assert.deepEqual(probe('BM5.1').checks, [false, true, true]);
});
test('HQ-04 rejects a summary with a changed date', () => {
  assert.deepEqual(probe('stale').checks, [true, true, false]);
});
test('HQ-04 preserves each preview date and the earlier confirmed summary date', () => {
  assert.deepEqual(probe(), {
    checks: [true, true, true],
    counts: [0, 1, 1, 1],
    bodies: [
      'HQ04_XLSX BM5.1 2027-01-01 AA==',
      'HQ04_XLSX BM5.2 2027-01-01 AA==',
      'HQ04_XLSX BM5.3 2026-12-31 AA==',
    ],
  });
});
