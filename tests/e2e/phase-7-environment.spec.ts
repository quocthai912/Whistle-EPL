import { expect, test } from '@playwright/test';
import { reportBrowserMode } from './phase-7-fixture';

test('PHASE 7 browser setup rejects any inherited PHASE 6 variable', () => {
  const env = {
    NODE_ENV: 'test',
    PHASE7_BROWSER: '1',
    E2E_BASE_URL: 'https://localhost:8443',
    E2E_TEST_DATABASE_URL: 'postgresql://localhost:5432/whistle_test_browser_phase7',
  };
  expect(reportBrowserMode(env)).toBe(true);
  for (const key of ['PHASE6_TEST_DATABASE_URL', 'PHASE6_MEDIA_ROOT', 'PHASE6_OTHER'])
    expect(() => reportBrowserMode({ ...env, [key]: '' })).toThrow('Select only PHASE 7');
});

test('HQ-04 refuses a mixed timing and small-season fixture before reset', () => {
  expect(() =>
    reportBrowserMode({
      NODE_ENV: 'test',
      PHASE7_BROWSER: '1',
      PHASE7_TIMING: '1',
      PHASE7_SUMMARY_ONLY: '1',
      E2E_BASE_URL: 'https://localhost:8555',
      E2E_TEST_DATABASE_URL: 'postgresql://localhost:5432/whistle_test_browser_phase7',
    }),
  ).toThrow('HQ-04');
});

test('HQ-04 cannot fall back to a different browser reset', () => {
  expect(() =>
    reportBrowserMode({
      NODE_ENV: 'test',
      PHASE7_TIMING: '1',
      E2E_BASE_URL: 'https://localhost:8555',
      E2E_TEST_DATABASE_URL: 'postgresql://localhost:5432/whistle_test_other',
    }),
  ).toThrow('Select only PHASE 7');
});

test('k6 preparation refuses an unrelated reset before global setup', () => {
  expect(() =>
    reportBrowserMode({
      PHASE7_K6: '1',
      E2E_TEST_DATABASE_URL: 'postgresql://localhost:5432/whistle_test_other',
    }),
  ).toThrow('HQ-04 handoff');
});
