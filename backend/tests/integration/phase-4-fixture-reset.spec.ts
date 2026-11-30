import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../src/generated/prisma/client';
import { assertIsolatedTarget } from '../fixtures/isolated-target.guard';
import { createPhase1Fixtures, resetPhase1Fixtures } from '../fixtures/phase-1-fixtures';

describe('PHASE 4 shared isolated fixture reset', () => {
  const url = assertIsolatedTarget(process.env.TEST_DATABASE_URL ?? '');
  const client = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }), log: [] });
  afterAll(() => client.$disconnect());

  it('resets the complete scheduling FK graph and retains reference catalogs/migration history', async () => {
    await resetPhase1Fixtures(url, 'RESET_ISOLATED_TEST_DATABASE');
    const before = await client.$queryRaw<Array<{ migrations: bigint; nationalities: bigint }>>`
      SELECT (SELECT count(*) FROM public._prisma_migrations) AS migrations,
             (SELECT count(*) FROM public.nationality) AS nationalities
    `;
    const base = await createPhase1Fixtures(url);
    const schedule = await client.scheduleCase.create({ data: { seasonId: base.seasons[0].id } });
    await client.scheduleVersion.create({
      data: {
        seasonId: base.seasons[0].id,
        caseId: schedule.id,
        versionNumber: 1,
        preparedBy: base.accounts[0].id,
      },
    });
    const change = await client.scheduleChangeCase.create({
      data: { seasonId: base.seasons[0].id },
    });
    await client.scheduleChangeVersion.create({
      data: {
        seasonId: base.seasons[0].id,
        caseId: change.id,
        versionNumber: 1,
        preparedBy: base.accounts[0].id,
        action: 'POSTPONE',
      },
    });
    await client.round.create({ data: { seasonId: base.seasons[0].id, number: 1 } });
    await resetPhase1Fixtures(url, 'RESET_ISOLATED_TEST_DATABASE');
    expect(await client.scheduleCase.count()).toBe(0);
    expect(await client.scheduleVersion.count()).toBe(0);
    expect(await client.scheduleVersionEditor.count()).toBe(0);
    expect(await client.scheduleVersionParticipationBasis.count()).toBe(0);
    expect(await client.scheduleDraftItem.count()).toBe(0);
    expect(await client.round.count()).toBe(0);
    expect(await client.match.count()).toBe(0);
    expect(await client.matchScheduleRevision.count()).toBe(0);
    expect(await client.scheduleChangeCase.count()).toBe(0);
    expect(await client.scheduleChangeVersion.count()).toBe(0);
    expect(await client.scheduleChangeItem.count()).toBe(0);
    expect(await client.scheduleChangeVersionEditor.count()).toBe(0);
    expect(await client.scheduleChangeDecisionEvidence.count()).toBe(0);
    expect(await client.account.count()).toBe(0);
    expect(
      await client.$queryRaw`
      SELECT (SELECT count(*) FROM public._prisma_migrations) AS migrations,
             (SELECT count(*) FROM public.nationality) AS nationalities
    `,
    ).toEqual(before);
    // A second reset must also succeed against the empty, fully migrated schema.
    await resetPhase1Fixtures(url, 'RESET_ISOLATED_TEST_DATABASE');
  });
});
