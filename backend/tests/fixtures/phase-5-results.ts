import { assertIsolatedTarget } from './isolated-target.guard';
import { resetPhase1Fixtures } from './phase-1-fixtures';

const profiles = {
  integration: {
    variable: 'TEST_DATABASE_URL',
    name: /^\/whistle_test_phase5_integration(?:_[a-z0-9_]+)?$/,
  },
  browser: {
    variable: 'E2E_TEST_DATABASE_URL',
    name: /^\/whistle_test_browser_phase5(?:_[a-z0-9_]+)?$/,
  },
  performance: {
    variable: 'PERFORMANCE_TEST_DATABASE_URL',
    name: /^\/whistle_test_phase5_performance(?:_[a-z0-9_]+)?$/,
  },
  restore: {
    variable: 'RESTORE_TEST_DATABASE_URL',
    name: /^\/whistle_test_phase5_restore(?:_[a-z0-9_]+)?$/,
  },
} as const;

export type Phase5TestProfile = keyof typeof profiles;

/** Declarative synthetic actor slots, not grants or evidence of created accounts. */
export const PHASE5_SYNTHETIC_ACTORS = [
  {
    key: 'results-preparer',
    season: 'A',
    role: 'RESULTS_OFFICER',
    purpose: 'Initial report/progression and review preparation',
  },
  {
    key: 'results-coeditor',
    season: 'A',
    role: 'RESULTS_OFFICER',
    purpose: 'Inherited editor exclusion',
  },
  {
    key: 'manager-preparer',
    season: 'A',
    role: 'SEASON_MANAGER',
    purpose: 'Official correction preparation; cannot approve own work',
  },
  {
    key: 'independent-manager',
    season: 'A',
    role: 'SEASON_MANAGER',
    purpose: 'Independent decisions; no contribution to reviewed version',
  },
  {
    key: 'delegated-preparer',
    season: 'A',
    role: 'RESULTS_OFFICER',
    purpose: 'Only approved delegated correction preparation, never approval',
  },
  {
    key: 'other-season-officer',
    season: 'B',
    role: 'RESULTS_OFFICER',
    purpose: 'Cross-season denial and isolation',
  },
  {
    key: 'administrator-only',
    season: null,
    role: 'SYSTEM_ADMINISTRATOR',
    purpose: 'No implied seasonal business authority',
  },
  { key: 'unassigned', season: null, role: null, purpose: 'No business access' },
] as const;

/** Test-only profiles. Never import this module from application startup. */
export function selectPhase5TestProfile(
  kind: Phase5TestProfile,
  environment: NodeJS.ProcessEnv = process.env,
) {
  const profile = profiles[kind];
  const databaseUrl = assertIsolatedTarget(environment[profile.variable] ?? '', {
    nodeEnv: environment.NODE_ENV,
    operationalUrl: environment.DATABASE_URL,
  });
  if (!profile.name.test(new URL(databaseUrl).pathname))
    throw new Error('Select the dedicated PHASE 5 database for this profile.');
  const target = new URL(databaseUrl);
  for (const other of Object.values(profiles)) {
    if (other.variable === profile.variable || !environment[other.variable]) continue;
    const url = assertIsolatedTarget(environment[other.variable]!, {
      nodeEnv: environment.NODE_ENV,
      operationalUrl: environment.DATABASE_URL,
    });
    const candidate = new URL(url);
    // Every admitted host is loopback, including IPv6; credentials are not identity.
    if (candidate.port === target.port && candidate.pathname === target.pathname)
      throw new Error('PHASE 5 test profiles must use separate databases.');
  }
  return { kind, databaseUrl };
}

/** Reuse the upstream scoped reset; explicit admission occurs before any DB access. */
export async function resetPhase5Fixtures(
  kind: Phase5TestProfile,
  acknowledgement: string,
  environment: NodeJS.ProcessEnv = process.env,
): Promise<void> {
  const { databaseUrl } = selectPhase5TestProfile(kind, environment);
  if (acknowledgement !== 'RESET_ISOLATED_TEST_DATABASE')
    throw new Error('Explicit isolated reset acknowledgement required.');
  await resetPhase1Fixtures(databaseUrl, acknowledgement);
}
