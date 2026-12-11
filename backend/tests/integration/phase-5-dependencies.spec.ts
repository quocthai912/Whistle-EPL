import { DatabaseService } from '../../src/platform/database.service';
import { createSeasonDependenciesService } from '../../src/app.module';
import { assertIsolatedTarget } from '../fixtures/isolated-target.guard';
import { createPhase1Fixtures, resetPhase1Fixtures } from '../fixtures/phase-1-fixtures';

describe('Installed Results capabilities', () => {
  const database = new DatabaseService(assertIsolatedTarget(process.env.TEST_DATABASE_URL ?? ''));
  let base: Awaited<ReturnType<typeof createPhase1Fixtures>>;
  beforeAll(async () => {
    await resetPhase1Fixtures(process.env.TEST_DATABASE_URL!, 'RESET_ISOLATED_TEST_DATABASE');
    base = await createPhase1Fixtures(process.env.TEST_DATABASE_URL!);
  });
  afterAll(async () => {
    await database.close();
  });
  it('starts with complete real sources and returns known empty freeze without claiming UC22 readiness', async () => {
    const sources = await createSeasonDependenciesService(database);
    const result = await database.write(
      [{ kind: 'season', key: base.seasons[0].id, mode: 'shared' }],
      async () => {},
      async (context) => ({
        freeze: await sources.read('officialResultFreeze', context, {
          seasonId: base.seasons[0].id,
          candidateVersionId: base.seasons[0].id,
        }),
        closure: await sources.read('seasonClosingReadiness', context, {
          seasonId: base.seasons[0].id,
        }),
      }),
    );
    expect(result.freeze).toMatchObject({
      status: 'KNOWN',
      facts: { firstOfficialReportVersionId: null, confirmedReportVersionIds: [] },
    });
    expect(result.closure).toMatchObject({ status: 'UNAVAILABLE', facts: null });
  });
  it('fails startup when a required installed source column is missing', async () => {
    await database.client.$transaction(async (db) => {
      await db.$executeRawUnsafe(
        'ALTER TABLE goal_event RENAME COLUMN goal_type_id TO missing_goal_type',
      );
      try {
        const { SeasonDependenciesService, registerDependencyModules } =
          await import('../../src/season-regulations/season-dependencies.service');
        const { resultsDependencyModule } =
          await import('../../src/match-results/results-dependency-facts');
        const sources = new SeasonDependenciesService(
          registerDependencyModules([resultsDependencyModule]),
        );
        const result = await sources.discover('referencedCatalogUsage', db, {
          seasonId: base.seasons[0].id,
          candidateVersionId: base.seasons[0].id,
          catalogCodes: ['A'],
        });
        expect(result).toMatchObject({
          status: 'UNAVAILABLE',
          basis: { cause: 'PARTIAL_SOURCE_SCHEMA' },
        });
      } finally {
        await db.$executeRawUnsafe(
          'ALTER TABLE goal_event RENAME COLUMN missing_goal_type TO goal_type_id',
        );
      }
    });
  });
});
