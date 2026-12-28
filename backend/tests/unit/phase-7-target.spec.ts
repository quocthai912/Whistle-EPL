import { phase7Target } from '../fixtures/phase-7-environment';

const url = 'postgresql://localhost:5432/whistle_test_phase7_integration';
const env = { NODE_ENV: 'test', TEST_DATABASE_URL: url };
test('admits only the dedicated PHASE 7 integration target before reset', () => {
  expect(phase7Target('integration', env)).toBe(url);
  for (const override of [
    { NODE_ENV: 'production' },
    { DATABASE_URL: url },
    { RESTORE_TEST_DATABASE_URL: url },
    { TEST_DATABASE_URL: url + '?schema=ops' },
    { TEST_DATABASE_URL: url.replace('localhost', 'example.org') },
    { TEST_DATABASE_URL: url.replace('phase7_integration', 'browser_phase7') },
  ])
    expect(() => phase7Target('integration', { ...env, ...override })).toThrow();
});
