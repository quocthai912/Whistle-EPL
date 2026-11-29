import { resetPhase4Fixtures } from '../fixtures/phase-4-scheduling';

describe('PHASE 4 reset admission', () => {
  it('refuses a remote database before connecting', async () => {
    await expect(
      resetPhase4Fixtures(
        'postgresql://fixture@remote:5432/whistle_test_phase4',
        'RESET_ISOLATED_TEST_DATABASE',
      ),
    ).rejects.toThrow('isolated test database');
  });

  it('requires explicit reset acknowledgement even for an isolated target', async () => {
    const previous = process.env.NODE_ENV;
    process.env.NODE_ENV = 'test';
    try {
      await expect(
        resetPhase4Fixtures('postgresql://fixture@127.0.0.1:55444/whistle_test_phase4', ''),
      ).rejects.toThrow('acknowledgement');
    } finally {
      process.env.NODE_ENV = previous;
    }
  });
});
