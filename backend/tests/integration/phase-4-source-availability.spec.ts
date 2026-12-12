import { randomUUID } from 'node:crypto';
import { DatabaseService } from '../../src/platform/database.service';
import { createSeasonDependenciesService } from '../../src/app.module';
import { SeasonDependenciesService } from '../../src/season-regulations/season-dependencies.service';
import { registryRegistrationDependencyModule } from '../../src/registry-registration/registration-dependency-facts';
import { assertIsolatedTarget } from '../fixtures/isolated-target.guard';
import { createPhase1Fixtures, resetPhase1Fixtures } from '../fixtures/phase-1-fixtures';
import {
  dependencySources,
  type DependencyProvider,
  type DependencyWriter,
  type RelationCatalog,
} from '../../src/season-regulations/season-dependencies.port';

describe('PHASE 4 owner introduction versus shared prerequisites', () => {
  const database = new DatabaseService(assertIsolatedTarget(process.env.TEST_DATABASE_URL ?? ''));
  beforeAll(async () => {
    await resetPhase1Fixtures(process.env.TEST_DATABASE_URL!, 'RESET_ISOLATED_TEST_DATABASE');
    request.seasonId = (await createPhase1Fixtures(process.env.TEST_DATABASE_URL!)).seasons[0].id;
  });
  afterAll(async () => {
    try {
      await resetPhase1Fixtures(process.env.TEST_DATABASE_URL!, 'RESET_ISOLATED_TEST_DATABASE');
    } finally {
      await database.close();
    }
  });
  const request: { seasonId: string; candidateVersionId: string } = {
    seasonId: randomUUID(),
    candidateVersionId: randomUUID(),
  };

  it('treats a pre-Results catalog containing Scheduling Match as a prerequisite, not an introduction signal', async () => {
    const dependencies = new SeasonDependenciesService({
      registeredWriters: [],
      relationCatalog: reportCatalog(['match']),
    });
    const result = await database.client.$transaction((db) =>
      dependencies.discover('officialResultFreeze', db, request),
    );
    expect(result).toMatchObject({
      status: 'VERIFIED_NOT_INTRODUCED',
      basis: {
        owner: 'match-results',
        absentRelations: expect.arrayContaining([
          'match_report_case',
          'match_report_version',
          'season_result_freeze',
        ]),
        registeredWriters: [],
      },
    });
  });

  it('refuses startup as well as runtime when the actual scheduling schema has no registered provider', async () => {
    const dependencies = new SeasonDependenciesService({
      registeredWriters: ['registry-registration'],
      providers: registryRegistrationDependencyModule.providers,
    });
    expect(
      await database.client.$transaction((db) =>
        dependencies.discover('scheduleFreeze', db, request),
      ),
    ).toMatchObject({ status: 'UNAVAILABLE', basis: { cause: 'SOURCE_SCHEMA_WITHOUT_ADAPTER' } });
    await expect(
      database.client.$transaction((db) => dependencies.assertStartupCatalog(db)),
    ).rejects.toThrow('startup catalog is incomplete for scheduleFreeze');
  });

  // Fault-injected catalog inventories exercise the port's failure contract. No report stub
  // tables or fictitious successful Results workflow/provider are installed in PostgreSQL.
  function reportCatalog(relations: readonly string[]): RelationCatalog {
    return {
      async existing(_db, expected) {
        return expected.includes('match_report_case')
          ? relations
          : expected.filter((relation) =>
              dependencySources.seasonSummary.relations.includes(relation),
            );
      },
    };
  }
  const failingProvider: DependencyProvider<'officialResultFreeze'> = {
    async discoverLocks() {
      return [{ kind: 'season', key: request.seasonId, mode: 'shared' }];
    },
    async read() {
      throw new Error('Private provider failure detail');
    },
  };

  it.each([
    ['a report-owned relation', ['match_report_case'], []],
    [
      'report schema without shared Match',
      dependencySources.officialResultFreeze.relations.filter((name) => name !== 'match'),
      ['match-results'],
    ],
    ['an installed Results writer with only Match', ['match'], ['match-results']],
    [
      'all report tables without a provider',
      dependencySources.officialResultFreeze.relations,
      ['match-results'],
    ],
  ] as const)('fails closed at startup/runtime for %s', async (_name, relations, writers) => {
    const dependencies = new SeasonDependenciesService({
      registeredWriters: [...writers] as DependencyWriter[],
      relationCatalog: reportCatalog(relations),
    });
    const discovery = await database.client.$transaction((db) =>
      dependencies.discover('officialResultFreeze', db, request),
    );
    expect(discovery).toMatchObject({
      status: 'UNAVAILABLE',
      basis: {
        cause:
          _name === 'all report tables without a provider'
            ? 'SOURCE_WRITER_WITHOUT_ADAPTER'
            : 'PARTIAL_SOURCE_SCHEMA',
      },
    });
    await expect(
      database.client.$transaction((db) => dependencies.assertStartupCatalog(db)),
    ).rejects.toThrow('startup catalog is incomplete for officialResultFreeze');
  });

  it.each(['duplicate', 'unrecognized', 'failure'] as const)(
    'never infers absence from a %s catalog result',
    async (mode) => {
      const base = reportCatalog(
        mode === 'duplicate' ? ['match', 'match'] : ['unexpected_relation'],
      );
      const relationCatalog: RelationCatalog = {
        async existing(db, expected) {
          if (expected.includes('match_report_case') && mode === 'failure')
            throw new Error('Private catalog details');
          return base.existing(db, expected);
        },
      };
      const dependencies = new SeasonDependenciesService({
        registeredWriters: [],
        relationCatalog,
      });
      expect(
        await database.client.$transaction((db) =>
          dependencies.discover('officialResultFreeze', db, request),
        ),
      ).toMatchObject({
        status: 'UNAVAILABLE',
        basis: { cause: mode === 'failure' ? 'SCHEMA_CATALOG_FAILURE' : 'INVALID_SCHEMA_CATALOG' },
      });
      await expect(
        database.client.$transaction((db) => dependencies.assertStartupCatalog(db)),
      ).rejects.toThrow('startup catalog');
    },
  );

  it('requires full prerequisites even when a provider alone introduces its owner', async () => {
    const dependencies = new SeasonDependenciesService({
      registeredWriters: [],
      providers: { officialResultFreeze: failingProvider },
      relationCatalog: reportCatalog(['match']),
    });
    expect(
      await database.client.$transaction((db) =>
        dependencies.discover('officialResultFreeze', db, request),
      ),
    ).toMatchObject({ status: 'UNAVAILABLE', basis: { cause: 'PARTIAL_SOURCE_SCHEMA' } });
    await expect(
      database.client.$transaction((db) => dependencies.assertStartupCatalog(db)),
    ).rejects.toThrow('startup catalog is incomplete');
  });

  it.each(['read-failure', 'malformed-facts', 'invalid-locks'] as const)(
    'keeps an introduced source unavailable on %s',
    async (mode) => {
      const provider: DependencyProvider<'officialResultFreeze'> = {
        ...failingProvider,
        async discoverLocks() {
          return mode === 'invalid-locks'
            ? []
            : failingProvider.discoverLocks(database.client, request);
        },
        async read() {
          if (mode === 'malformed-facts')
            return {
              facts: {},
              basis: { owner: 'match-results', sourceRevision: '1', references: [] },
            } as never;
          throw new Error('Private provider diagnostic');
        },
      };
      const dependencies = new SeasonDependenciesService({
        registeredWriters: ['match-results'],
        providers: { officialResultFreeze: provider },
        relationCatalog: reportCatalog(dependencySources.officialResultFreeze.relations),
      });
      const result = await database.write(
        [{ kind: 'season', key: request.seasonId, mode: 'shared' }],
        async () => {},
        (context) => dependencies.read('officialResultFreeze', context, request),
      );
      expect(result).toMatchObject({
        status: 'UNAVAILABLE',
        facts: null,
        basis: { cause: mode === 'read-failure' ? 'PROVIDER_FAILURE' : 'INVALID_PROVIDER_RESULT' },
      });
      expect(JSON.stringify(result)).not.toContain('Private');
    },
  );
});

describe('PHASE 4 actual registered scheduling facts', () => {
  const database = new DatabaseService(assertIsolatedTarget(process.env.TEST_DATABASE_URL ?? ''));
  let base: Awaited<ReturnType<typeof createPhase1Fixtures>>;
  beforeEach(async () => {
    await resetPhase1Fixtures(process.env.TEST_DATABASE_URL!, 'RESET_ISOLATED_TEST_DATABASE');
    base = await createPhase1Fixtures(process.env.TEST_DATABASE_URL!);
  });
  afterAll(async () => {
    try {
      await resetPhase1Fixtures(process.env.TEST_DATABASE_URL!, 'RESET_ISOLATED_TEST_DATABASE');
    } finally {
      await database.close();
    }
  });

  it.each(['masterImpact', 'schedulingMasterImpact'] as const)(
    '%s rejects non-string resource kinds before source discovery',
    async (kind) => {
      const dependencies = await createSeasonDependenciesService(database);
      for (const resourceKind of [['CLUB'], new String('STADIUM'), { toString: () => 'CLUB' }]) {
        await expect(
          database.client.$transaction((db) =>
            dependencies.discover(kind, db, {
              seasonId: base.seasons[0].id,
              resourceId: randomUUID(),
              resourceKind,
            } as never),
          ),
        ).rejects.toThrow('Dependency request is invalid.');
      }
    },
  );

  it('rejects malformed owner kinds and sparse catalog request lists', async () => {
    const dependencies = await createSeasonDependenciesService(database);
    await expect(
      database.client.$transaction((db) =>
        dependencies.discover('publicMediaScope', db, {
          seasonId: base.seasons[0].id,
          ownerId: randomUUID(),
          ownerKind: ['CLUB'],
        } as never),
      ),
    ).rejects.toThrow('Dependency request is invalid.');
    await expect(
      database.client.$transaction((db) =>
        dependencies.discover('referencedCatalogUsage', db, {
          seasonId: base.seasons[0].id,
          candidateVersionId: randomUUID(),
          catalogCodes: new Array<string>(1),
        }),
      ),
    ).rejects.toThrow('Dependency request is invalid.');
  });

  it('reports actual Pending initial/change cases without claiming complete closure', async () => {
    const dependencies = await createSeasonDependenciesService(database);
    const seasonId = base.seasons[0].id;
    const initial = await database.client.scheduleCase.create({ data: { seasonId } });
    const version = await database.client.scheduleVersion.create({
      data: { seasonId, caseId: initial.id, versionNumber: 1, preparedBy: base.accounts[0].id },
    });
    const change = await database.client.scheduleChangeCase.create({ data: { seasonId } });
    const changeVersion = await database.client.scheduleChangeVersion.create({
      data: {
        seasonId,
        caseId: change.id,
        versionNumber: 1,
        preparedBy: base.accounts[0].id,
        action: 'ALLOCATE',
      },
    });
    const query = { seasonId };
    const read = () =>
      database.write(
        [],
        async () => {},
        (context) => dependencies.read('schedulingPendingWork', context, query),
        async (db) => [...(await dependencies.discover('schedulingPendingWork', db, query)).locks],
      );
    expect(await read()).toMatchObject({ status: 'KNOWN', facts: { pendingRequests: [] } });
    await database.client.scheduleVersion.update({
      where: { id: version.id },
      data: { state: 'PENDING', submittedAt: new Date() },
    });
    await database.client.scheduleChangeVersion.update({
      where: { id: changeVersion.id },
      data: {
        state: 'PENDING',
        submittedAt: new Date(),
        reason: 'Controlled Pending contribution',
      },
    });
    const result = await read();
    expect(result).toMatchObject({
      status: 'KNOWN',
      facts: {
        pendingRequests: expect.arrayContaining([
          { kind: 'SCHEDULE_INITIAL', id: initial.id },
          { kind: 'SCHEDULE_CHANGE', id: change.id },
        ]),
      },
    });
    if (result.status === 'KNOWN') expect(result.facts.pendingRequests).toHaveLength(2);
    await database.client.scheduleVersion.update({
      where: { id: version.id },
      data: { state: 'WITHDRAWN' },
    });
    expect(await read()).toMatchObject({
      status: 'KNOWN',
      facts: { pendingRequests: [{ kind: 'SCHEDULE_CHANGE', id: change.id }] },
    });
  });

  it('registers real empty/draft scheduling and installed Results facts without inventing publication readiness', async () => {
    const dependencies = await createSeasonDependenciesService(database);
    const query = { seasonId: base.seasons[0].id, candidateVersionId: randomUUID() };
    const read = () =>
      database.write(
        [],
        async () => {},
        (context) => dependencies.read('scheduleFreeze', context, query),
        async (db) => [...(await dependencies.discover('scheduleFreeze', db, query)).locks],
      );
    const expected = {
      status: 'KNOWN',
      facts: {
        initialApprovalVersionId: null,
        frozenAt: null,
        structure: null,
        planning: null,
        affectedScheduleVersionIds: [],
      },
    };
    expect(await read()).toMatchObject(expected);
    const initialCase = await database.client.scheduleCase.create({
      data: { seasonId: query.seasonId },
    });
    await database.client.scheduleVersion.create({
      data: {
        seasonId: query.seasonId,
        caseId: initialCase.id,
        preparedBy: base.accounts[0].id,
        versionNumber: 1,
      },
    });
    expect(await read()).toMatchObject(expected);
    expect(
      await database.client.$transaction((db) =>
        dependencies.discover('officialResultFreeze', db, query),
      ),
    ).toMatchObject({ status: 'KNOWN', basis: { registeredWriters: ['match-results'] } });
    expect(
      await database.client.$transaction((db) =>
        dependencies.discover('seasonClosingReadiness', db, { seasonId: query.seasonId }),
      ),
    ).toMatchObject({ status: 'UNAVAILABLE' });
  });
});
