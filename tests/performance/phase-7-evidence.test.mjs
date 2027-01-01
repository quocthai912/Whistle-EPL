import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { URL } from 'node:url';

const widths = [1, 1, 2, 3, 3, 2, 1, 1, 2, 3, 3, 2, 1];
for (const [filename, groups] of [
  [
    'hq02.csv',
    [
      ['confirmation', 10, 5233.61],
      ['correction', 12, 3790.53],
    ],
  ],
  [
    'hq02-rerun.csv',
    [
      ['confirmation', 1, 8378.55],
      ['correction', 2, 7531.55],
    ],
  ],
]) {
  test(filename + ' reproduces both HQ-02 groups without warm-ups', () => {
    const file = new URL('../../docs/verification/phase-7/' + filename, import.meta.url);
    const lines = readFileSync(file, 'utf8').trim().split(/\r?\n/);
    assert.equal(
      lines.shift(),
      'operation,wave,concurrency,request,http,elapsed_ms,acknowledged,verified,within_2s',
    );
    for (const [operation, timely, p95] of groups) {
      const measured = [];
      for (const [wave, width] of widths.entries()) {
        for (let request = 1; request <= width; request++) {
          const row = lines.shift().split(',');
          const ms = Number(row[5]);
          assert.ok(Number.isFinite(ms) && ms > 0);
          assert.deepEqual(row, [
            operation,
            String(wave),
            String(width),
            String(request),
            '200',
            row[5],
            'true',
            'true',
            String(ms <= 2000),
          ]);
          if (wave > 0) measured.push(ms);
        }
      }
      measured.sort((a, b) => a - b);
      assert.equal(measured.length, 24);
      assert.equal(measured.filter((ms) => ms <= 2000).length, timely);
      assert.equal(measured[Math.ceil(measured.length * 0.95) - 1], p95);
    }
    assert.deepEqual(lines, []);
  });
}
