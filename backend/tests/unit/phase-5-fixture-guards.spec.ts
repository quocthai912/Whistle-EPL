import { resetPhase5Fixtures, selectPhase5TestProfile } from '../fixtures/phase-5-results';

describe('PHASE 5 isolated profile admission', () => {
  it('refuses a loopback alias assigned to another profile', () => {
    expect(() =>
      selectPhase5TestProfile('integration', {
        NODE_ENV: 'test',
        TEST_DATABASE_URL: 'postgresql://synthetic@127.0.0.1:55444/whistle_test_phase5_integration',
        PERFORMANCE_TEST_DATABASE_URL:
          'postgresql://other@localhost:55444/whistle_test_phase5_integration',
      }),
    ).toThrow('separate');
  });

  it('refuses reset without explicit acknowledgement before opening a connection', async () => {
    await expect(
      resetPhase5Fixtures('integration', '', {
        NODE_ENV: 'test',
        TEST_DATABASE_URL: 'postgresql://synthetic@127.0.0.1:1/whistle_test_phase5_integration',
      }),
    ).rejects.toThrow('acknowledgement');
  });
  it('selects four separately named targets and refuses profile substitution', () => {
    const environment = {
      NODE_ENV: 'test',
      TEST_DATABASE_URL: 'postgresql://synthetic@127.0.0.1:55444/whistle_test_phase5_integration',
      E2E_TEST_DATABASE_URL: 'postgresql://synthetic@localhost:55444/whistle_test_browser_phase5',
      PERFORMANCE_TEST_DATABASE_URL:
        'postgresql://synthetic@127.0.0.1:55444/whistle_test_phase5_performance',
      RESTORE_TEST_DATABASE_URL:
        'postgresql://synthetic@127.0.0.1:55444/whistle_test_phase5_restore',
    };
    expect(selectPhase5TestProfile('browser', environment).databaseUrl).toBe(
      environment.E2E_TEST_DATABASE_URL,
    );
    expect(selectPhase5TestProfile('performance', environment).databaseUrl).toBe(
      environment.PERFORMANCE_TEST_DATABASE_URL,
    );
    expect(selectPhase5TestProfile('restore', environment).databaseUrl).toBe(
      environment.RESTORE_TEST_DATABASE_URL,
    );
    expect(() =>
      selectPhase5TestProfile('integration', {
        ...environment,
        TEST_DATABASE_URL: environment.E2E_TEST_DATABASE_URL,
      }),
    ).toThrow('profile');
  });
  it('refuses a remote target before connecting', () => {
    expect(() =>
      selectPhase5TestProfile('integration', {
        NODE_ENV: 'test',
        TEST_DATABASE_URL: 'postgresql://synthetic@remote:55444/whistle_test_phase5_integration',
      }),
    ).toThrow('isolated test database');
  });
});
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { mkdtempSync, mkdirSync, rmSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, isAbsolute } from 'node:path';

describe('PHASE 5 fixture CLI admission', () => {
  it.each(['localhost', '[::1]'])(
    'refuses the %s operational alias of an otherwise admitted recovery target',
    (host) => {
      const directory = mkdtempSync(join(tmpdir(), 'whistle-phase5-guard-'));
      const media = join(directory, 'media');
      mkdirSync(media);
      try {
        const result = spawnSync(
          process.execPath,
          [resolve('scripts/prepare-phase5-results.cjs')],
          {
            env: {
              ...process.env,
              NODE_ENV: 'test',
              TEST_DATABASE_URL:
                'postgresql://fixture@127.0.0.1:55444/whistle_test_phase5_restore_guard',
              DATABASE_URL: `postgresql://fixture@${host}:55444/whistle_test_phase5_restore_guard`,
              PHASE5_RESET_ACK: 'RESET_ISOLATED_PHASE5_RESULTS',
              PHASE5_CAMPAIGN: 'recovery',
              MEDIA_STORAGE_PROFILE: 'local',
              MEDIA_ROOT: media,
              PHASE5_FIXTURE: join(directory, 'manifest.json'),
              PHASE5_RECOVERY_SOURCE: '',
            },
            encoding: 'utf8',
          },
        );
        expect(result.status).toBe(1);
        expect(result.stderr).toContain('PHASE5 fixture admission refused');
      } finally {
        const contained = relative(realpathSync(tmpdir()), realpathSync(directory));
        if (
          !contained.startsWith('..') &&
          !isAbsolute(contained) &&
          contained.startsWith('whistle-phase5-guard-')
        )
          rmSync(directory, { recursive: true });
      }
    },
  );
  it('rejects a non-test database name before opening a manifest or connecting', () => {
    const result = spawnSync(process.execPath, [resolve('scripts/prepare-phase5-results.cjs')], {
      env: {
        ...process.env,
        NODE_ENV: 'test',
        TEST_DATABASE_URL: 'postgresql://fixture@127.0.0.1:55444/whistle',
        PHASE5_RESET_ACK: 'RESET_ISOLATED_PHASE5_RESULTS',
      },
      encoding: 'utf8',
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('PHASE5 fixture admission refused');
    expect(result.stderr).not.toContain('postgresql://');
  });
});
