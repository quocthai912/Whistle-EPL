import { randomUUID } from 'node:crypto';
import { createSeasonDependenciesService } from '../../src/app.module';
import { schedulingFreezeProvider } from '../../src/scheduling/scheduling-dependency-facts';
import { SeasonDependenciesService } from '../../src/season-regulations/season-dependencies.service';
import { setupPhase4SchedulingFixture } from '../fixtures/phase-4-scheduling';

describe('PHASE 4 retained scheduling dependency facts', () => {
  const fixture = setupPhase4SchedulingFixture();
  const { database } = fixture;

  // Upstream UC06/BM1 decisions are real. Only Scheduling's not-yet-exposed approval
  // state is controlled here; this is provider verification, not UC13 acceptance.
  async function retainedApproval() {
    const prepared = await fixture.prepareSeason(4);
    const { seasonId, regulationVersionId, participations } = prepared;
    const schedule = await database.client.scheduleCase.create({ data: { seasonId } });
    const version = await database.client.scheduleVersion.create({
      data: {
        seasonId,
        caseId: schedule.id,
        versionNumber: 1,
        preparedBy: fixture.staff.seasonManagerA,
        regulationVersionId,
      },
    });
    await database.client.scheduleVersionParticipationBasis.createMany({
      data: participations.map((p) => ({
        seasonId,
        scheduleVersionId: version.id,
        clubId: p.clubId,
        clubApplicationId: p.caseId,
        approvedApplicationVersionId: p.versionId,
        homeStadiumId: p.stadiumId,
      })),
    });
    const clubs = await database.client.club.findMany({
      where: { id: { in: participations.map((p) => p.clubId) } },
      select: { id: true, name: true, abbreviation: true },
    });
    const stadiums = await database.client.stadium.findMany({
      where: { id: { in: participations.map((p) => p.stadiumId) } },
      select: { id: true, code: true, name: true },
    });
    const item = await database.client.scheduleDraftItem.create({
      data: {
        seasonId,
        scheduleVersionId: version.id,
        roundNumber: 1,
        homeClubId: participations[0].clubId,
        awayClubId: participations[1].clubId,
        scheduledAt: new Date('2026-08-20T10:00:00Z'),
        stadiumId: participations[0].stadiumId,
      },
    });
    await database.client.scheduleVersion.update({
      where: { id: version.id },
      data: { state: 'PENDING', submittedAt: new Date('2026-08-10T10:00:00Z') },
    });
    const frozenAt = '2026-08-10T10:01:00.000Z';
    await database.client.scheduleVersion.update({
      where: { id: version.id },
      data: {
        state: 'APPROVED',
        decidedBy: fixture.staff.seasonManagerB,
        decidedAt: new Date(frozenAt),
        officialSnapshot: {
          schemaVersion: 1,
          source: { scheduleVersionId: version.id, regulationVersionId },
          participationBasis: participations.map((p) => ({
            club: clubs.find((c) => c.id === p.clubId)!,
            clubApplicationId: p.caseId,
            approvedApplicationVersionId: p.versionId,
            homeStadiumId: p.stadiumId,
          })),
          stadiums,
        },
      },
    });
    await database.client.scheduleCase.update({
      where: { id: schedule.id },
      data: { currentApprovedVersionId: version.id },
    });
    const round = await database.client.round.create({ data: { seasonId, number: 1 } });
    const match = await database.client.match.create({
      data: {
        seasonId,
        roundId: round.id,
        homeClubId: item.homeClubId,
        awayClubId: item.awayClubId,
        approvedDraftItemId: item.id,
        initialVersionId: version.id,
      },
    });
    const revision = await database.client.matchScheduleRevision.create({
      data: {
        seasonId,
        matchId: match.id,
        number: 1,
        scheduledAt: item.scheduledAt,
        stadiumId: item.stadiumId,
        allocationState: 'ALLOCATED',
        initialVersionId: version.id,
        officialSnapshot: {
          schemaVersion: 1,
          source: { initialVersionId: version.id, approvedDraftItemId: item.id },
          homeClub: clubs.find((c) => c.id === item.homeClubId)!,
          awayClub: clubs.find((c) => c.id === item.awayClubId)!,
          stadium: stadiums.find((s) => s.id === item.stadiumId)!,
        },
      },
    });
    await database.client.match.update({
      where: { id: match.id },
      data: { currentScheduleRevisionId: revision.id },
    });
    return { ...prepared, schedule, version, item, match, revision, frozenAt };
  }

  it('keeps the actual initial frozen rule after a subsequent effective rule and a newer schedule draft', async () => {
    const f = await retainedApproval();
    const dependencies = await createSeasonDependenciesService(database);
    const query = { seasonId: f.seasonId, candidateVersionId: randomUUID() };
    const read = () =>
      database.write(
        [],
        async () => {},
        (context) => dependencies.read('scheduleFreeze', context, query),
        async (db) => [...(await dependencies.discover('scheduleFreeze', db, query)).locks],
      );
    expect(await read()).toMatchObject({
      status: 'KNOWN',
      facts: {
        initialApprovalVersionId: f.version.id,
        frozenAt: f.frozenAt,
        structure: { clubCount: 4, formatCode: 'DOUBLE_ROUND_ROBIN', legs: 2 },
        planning: { plannedMinutes: 90, preparationMinutes: 30, releaseMinutes: 30 },
        affectedScheduleVersionIds: [f.version.id],
      },
      basis: {
        references: expect.arrayContaining([
          f.seasonId,
          f.schedule.id,
          f.version.id,
          f.regulationVersionId,
        ]),
      },
    });
    query.seasonId = f.seasonId.toUpperCase();
    expect(await read()).toMatchObject({
      status: 'KNOWN',
      facts: { initialApprovalVersionId: f.version.id },
    });
    query.seasonId = f.seasonId;
    // Controlled later owner state intentionally has different planning values to detect latest-rule reads.
    await database.client.regulationVersion.update({
      where: { id: f.regulationVersionId },
      data: { state: 'SUPERSEDED' },
    });
    const next = await fixture.seedEffectiveRegulation(f.seasonId, {
      activeFrom: '2026-08-11T00:00:00Z',
    });
    await database.client.scheduleVersion.create({
      data: {
        seasonId: f.seasonId,
        caseId: f.schedule.id,
        versionNumber: 2,
        preparedBy: fixture.staff.seasonManagerA,
        regulationVersionId: next.versionId,
      },
    });
    const result = await read();
    expect(result).toMatchObject({
      status: 'KNOWN',
      facts: {
        initialApprovalVersionId: f.version.id,
        frozenAt: f.frozenAt,
        structure: { clubCount: 4, formatCode: 'DOUBLE_ROUND_ROBIN', legs: 2 },
        planning: { plannedMinutes: 90, preparationMinutes: 30, releaseMinutes: 30 },
        affectedScheduleVersionIds: [f.version.id],
      },
    });
    expect(result.basis).toMatchObject({
      references: expect.arrayContaining([f.regulationVersionId]),
    });
    expect(result.basis).not.toMatchObject({
      references: expect.arrayContaining([next.versionId]),
    });
  });

  it('uses UUID identity for retained fact references and rejects case-variant duplicates', async () => {
    const f = await retainedApproval();
    const query = { seasonId: f.seasonId, candidateVersionId: randomUUID() };
    const statuses: string[] = [];
    for (const mode of ['mixed', 'duplicate'] as const) {
      const dependencies = new SeasonDependenciesService({
        registeredWriters: ['scheduling'],
        providers: {
          scheduleFreeze: {
            discoverLocks: (db, request) => schedulingFreezeProvider.discoverLocks(db, request),
            async read(context, request) {
              const observed = await schedulingFreezeProvider.read(context, request);
              return {
                ...observed,
                facts:
                  mode === 'mixed'
                    ? {
                        ...observed.facts,
                        initialApprovalVersionId:
                          observed.facts.initialApprovalVersionId!.toUpperCase(),
                        affectedScheduleVersionIds: observed.facts.affectedScheduleVersionIds.map(
                          (id) => id.toUpperCase(),
                        ),
                      }
                    : observed.facts,
                basis: {
                  ...observed.basis,
                  references:
                    mode === 'duplicate'
                      ? [...observed.basis.references, observed.basis.references[0].toUpperCase()]
                      : observed.basis.references,
                },
              };
            },
          },
        },
      });
      const result = await database.write(
        [],
        async () => {},
        (context) => dependencies.read('scheduleFreeze', context, query),
        async (db) => [...(await dependencies.discover('scheduleFreeze', db, query)).locks],
      );
      statuses.push(result.status);
    }
    expect(statuses).toEqual(['KNOWN', 'UNAVAILABLE']);
  });

  it('discovers exact Scheduling master impacts including proposed and retained stadium references', async () => {
    const f = await retainedApproval();
    const dependencies = await createSeasonDependenciesService(database);
    const change = await database.client.scheduleChangeCase.create({
      data: { seasonId: f.seasonId },
    });
    const version = await database.client.scheduleChangeVersion.create({
      data: {
        seasonId: f.seasonId,
        caseId: change.id,
        versionNumber: 1,
        preparedBy: fixture.staff.seasonManagerA,
        action: 'ALLOCATE',
      },
    });
    const other = await database.client.stadium.create({
      data: { code: 'PROPOSED_GROUND', name: 'Proposed ground' },
    });
    await database.client.scheduleChangeItem.create({
      data: {
        seasonId: f.seasonId,
        changeVersionId: version.id,
        matchId: f.match.id,
        expectedScheduleRevisionId: f.revision.id,
        expectedMatchRevision: 1n,
        proposedAt: new Date('2026-08-21T10:00:00Z'),
        proposedStadiumId: other.id,
      },
    });
    const read = (resourceKind: 'CLUB' | 'STADIUM', resourceId: string) => {
      const query = { seasonId: f.seasonId, resourceKind, resourceId };
      return database.write(
        [],
        async () => {},
        (context) => dependencies.read('schedulingMasterImpact', context, query),
        async (db) => [...(await dependencies.discover('schedulingMasterImpact', db, query)).locks],
      );
    };
    expect(await read('CLUB', f.participations[0].clubId)).toMatchObject({
      status: 'KNOWN',
      facts: {
        affected: expect.arrayContaining([
          { kind: 'SCHEDULE_VERSION', id: f.version.id },
          { kind: 'SCHEDULE_CHANGE_VERSION', id: version.id },
          { kind: 'MATCH', id: f.match.id },
        ]),
      },
    });
    expect(await read('STADIUM', other.id)).toMatchObject({
      status: 'KNOWN',
      facts: { affected: [{ kind: 'SCHEDULE_CHANGE_VERSION', id: version.id }] },
    });
    expect(await read('STADIUM', f.participations[0].stadiumId)).toMatchObject({
      status: 'KNOWN',
      facts: {
        affected: expect.arrayContaining([
          { kind: 'SCHEDULE_VERSION', id: f.version.id },
          { kind: 'MATCH', id: f.match.id },
          { kind: 'SCHEDULE_CHANGE_VERSION', id: version.id },
        ]),
      },
    });
    const untouched = await database.client.stadium.create({
      data: { code: 'UNUSED_GROUND', name: 'Unused ground' },
    });
    expect(await read('STADIUM', untouched.id)).toMatchObject({
      status: 'KNOWN',
      facts: { affected: [] },
    });
    expect(
      await database.client.$transaction((db) =>
        dependencies.discover('masterImpact', db, {
          seasonId: f.seasonId,
          resourceKind: 'STADIUM',
          resourceId: other.id,
        }),
      ),
    ).toMatchObject({ status: 'UNAVAILABLE' });
  });
});
