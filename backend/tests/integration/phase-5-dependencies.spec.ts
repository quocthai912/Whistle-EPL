import { DatabaseService } from '../../src/platform/database.service';
import { createSeasonDependenciesService } from '../../src/app.module';
import { assertIsolatedTarget } from '../fixtures/isolated-target.guard';
import { createPhase1Fixtures, resetPhase1Fixtures } from '../fixtures/phase-1-fixtures';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { createPhase5SchemaSeason, phase5ReportFixtures } from '../fixtures/phase-5-schema';
import { RegulationActivationService } from '../../src/season-regulations/regulation-activation.service';
import { AuditWriterService } from '../../src/audit/audit-writer.service';
import { loadRegulationContent } from '../../src/season-regulations/regulation-content';
import { validateCompleteRegulationContent } from '../../src/season-regulations/regulation-validation';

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
  it('starts with complete real sources and returns known empty freeze and closing readiness', async () => {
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
    expect(result.closure).toMatchObject({
      status: 'KNOWN',
      facts: {
        summary: { caseExists: false, currentConfirmedVersionId: null },
        unresolvedRequests: [],
        waitingEffects: [],
      },
    });
  });
  it('keeps owning regulation and report identities separate for catalog usage', async () => {
    const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
    const client = await pool.connect();
    try {
      const season = await createPhase5SchemaSeason(
        client,
        base.accounts[0].id,
        base.accounts[1].id,
        randomUUID().slice(0, 8).toUpperCase(),
      );
      const report = await phase5ReportFixtures(client, base.accounts[0].id, season).pending();
      await phase5ReportFixtures(client, base.accounts[0].id, {
        ...season,
        matches: [season.matches[1]],
      }).pending();
      const sources = await createSeasonDependenciesService(database);
      const usage = await database.write(
        [{ kind: 'season', key: season.seasonId, mode: 'shared' }],
        async () => {},
        (context) =>
          sources.read('referencedCatalogUsage', context, {
            seasonId: season.seasonId,
            candidateVersionId: season.regulationId,
            catalogCodes: ['A', 'Y'],
          }),
      );
      expect(usage).toMatchObject({
        status: 'KNOWN',
        facts: {
          references: expect.arrayContaining([
            {
              catalogCode: 'A',
              sourceVersionId: season.regulationId,
              reportVersionId: report.versionId,
              catalogKind: 'GOAL',
              catalogTypeId: season.goalType,
              enabledWhenRecorded: true,
            },
            {
              catalogCode: 'Y',
              sourceVersionId: season.regulationId,
              reportVersionId: report.versionId,
              catalogKind: 'CARD',
              catalogTypeId: season.cardType,
              enabledWhenRecorded: true,
            },
          ]),
        },
      });
      const target = await database.write(
        [
          { kind: 'season', key: season.seasonId, mode: 'shared' },
          { kind: 'match', key: report.matchId, mode: 'shared' },
        ],
        async () => {},
        (context) =>
          sources.read('targetMatchResults', context, {
            seasonId: season.seasonId,
            matchIds: [report.matchId.toUpperCase()],
          }),
      );
      expect(target).toMatchObject({
        status: 'KNOWN',
        facts: { matches: [{ matchId: report.matchId }] },
      });
      const activation = new RegulationActivationService(sources, new AuditWriterService());
      const candidate = { id: season.regulationId, seasonId: season.seasonId };
      const discovered = await activation.discover(database.client, candidate);
      await database.write(
        [{ kind: 'season', key: season.seasonId, mode: 'exclusive' }, ...discovered],
        async () => {},
        async (context) => {
          const content = validateCompleteRegulationContent({
            ...(await loadRegulationContent(context, season.regulationId)),
            registrationWindows: (['CLUB_APPLICATION', 'PLAYER_CHANGE'] as const).map(
              (intakeKind) => ({
                intakeKind,
                opensAt: '2026-06-01T00:00:00Z',
                closesAt: '2026-07-31T00:00:00Z',
              }),
            ),
          });
          // Actual compatibility service + all installed providers, with used GOAL and CARD identities.
          const sourceLookups = jest.spyOn(context.db.regulationVersion, 'findFirst');
          await expect(
            activation.verifyCompatibility(context, candidate, content, new Date('2026-08-01')),
          ).resolves.toBeUndefined();
          expect(
            sourceLookups.mock.calls.filter(([query]) => query?.select?.goalTypes !== undefined),
          ).toHaveLength(2);
          sourceLookups.mockRestore();
          await expect(
            activation.verifyCompatibility(
              context,
              candidate,
              {
                ...content,
                goalTypes: content.goalTypes.map((goal) => ({
                  ...goal,
                  isOwnGoal: !goal.isOwnGoal,
                })),
              },
              new Date('2026-08-01'),
            ),
          ).rejects.toMatchObject({ code: 'BASIS_CHANGED' });
          await expect(
            activation.verifyCompatibility(
              context,
              candidate,
              {
                ...content,
                cardTypes: content.cardTypes.map((card) => ({ ...card, meaning: 'RED' as const })),
              },
              new Date('2026-08-01'),
            ),
          ).rejects.toMatchObject({ code: 'BASIS_CHANGED' });
        },
      );
    } finally {
      client.release();
      await pool.end();
    }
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
