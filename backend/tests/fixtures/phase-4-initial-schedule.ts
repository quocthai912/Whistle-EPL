import type { setupPhase4SchedulingFixture } from './phase-4-scheduling';

/** Real UC06/BM1/generation/allocation workflows, using explicitly synthetic future dates. */
export async function prepareInitialSchedule(
  fixture: ReturnType<typeof setupPhase4SchedulingFixture>,
  clubCount = 4,
  options: { seasonId?: string; allocationStartDay?: number; preparationMinutes?: number } = {},
) {
  const season = await fixture.prepareSeason(
    clubCount,
    options.seasonId,
    options.preparationMinutes,
  );
  const officer = await fixture.authenticate(fixture.staff.stadiumMasterGrantee);
  const manager = await fixture.authenticate(fixture.staff.seasonManagerB);
  const created = await fixture
    .apiRequest(officer, 'post', `/seasons/${season.seasonId}/schedule-versions`, {
      selectedClubIds: season.participations.map((p) => p.clubId),
    })
    .expect(201);
  const id = created.body.data.id as string;
  const path = `/schedule-versions/${id}`;
  const items: { id: string; roundNumber: number }[] = [];
  for (let page = 1; ; page++) {
    const response = await fixture
      .apiRequest(officer, 'get', `${path}/items?pageSize=100&page=${page}`)
      .expect(200);
    items.push(...response.body.data);
    if (items.length === response.body.meta.total) break;
  }
  const saved = await fixture
    .apiRequest(officer, 'patch', path, {
      expectedRevision: created.body.data.revision,
      items: items.map((i) => ({
        itemId: i.id,
        scheduledAt: new Date(
          Date.UTC(2026, 7, (options.allocationStartDay ?? 15) + i.roundNumber, 10),
        ).toISOString(),
      })),
    })
    .expect(200);
  return { ...season, officer, manager, path, id, revision: saved.body.data.revision as string };
}
