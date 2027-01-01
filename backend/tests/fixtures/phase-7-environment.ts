import { assertIsolatedTarget } from './isolated-target.guard';

export function phase7Target(mode: 'integration' | 'browser', env = process.env) {
  const browser = mode === 'browser';
  const key = browser ? 'E2E_TEST_DATABASE_URL' : 'TEST_DATABASE_URL';
  const options = { nodeEnv: env.NODE_ENV, operationalUrl: env.DATABASE_URL };
  const url = assertIsolatedTarget(env[key] ?? '', options);
  const target = new URL(url);
  if (
    target.pathname !==
      (browser ? '/whistle_test_browser_phase7' : '/whistle_test_phase7_integration') ||
    /[?#]/.test(url)
  )
    throw new Error('Expected a dedicated PHASE 7 database.');
  for (const other of [
    'TEST_DATABASE_URL',
    'E2E_TEST_DATABASE_URL',
    'RESTORE_TEST_DATABASE_URL',
    'PERFORMANCE_TEST_DATABASE_URL',
  ]) {
    if (other === key || !env[other]) continue;
    const candidate = new URL(assertIsolatedTarget(env[other], options));
    if (candidate.port === target.port && candidate.pathname === target.pathname)
      throw new Error('Separate PHASE 7 test profiles required.');
  }
  return url;
}
