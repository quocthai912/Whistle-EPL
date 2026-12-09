import { setupPhase4SchedulingFixture } from '../fixtures/phase-4-scheduling';

describe('PHASE 4 reusable upstream preparation', () => {
  const fixture = setupPhase4SchedulingFixture();

  it('prepares four approved same-season BM1 applications through actual upstream decisions', async () => {
    const prepared = await fixture.prepareSeason(4);
    expect(prepared.participations).toHaveLength(4);
    expect(new Set(prepared.participations.map((item) => item.clubId)).size).toBe(4);
    const manager = await fixture.authenticate(fixture.staff.seasonManagerA);
    for (const item of prepared.participations) {
      const detail = await fixture
        .apiRequest(manager, 'get', `/club-applications/${item.caseId}`)
        .expect(200);
      expect(detail.body.data.currentAcceptedVersionId).toBe(item.versionId);
    }
    expect(await fixture.clock.now()).toEqual(new Date('2026-08-10T10:00:00.000Z'));
    fixture.clock.set(new Date('2026-08-11T10:00:00.000Z'));
  });

  it('starts each test with reset clock and no prior club masters', async () => {
    expect(await fixture.clock.now()).toEqual(new Date('2026-08-10T10:00:00.000Z'));
    const manager = await fixture.authenticate(fixture.staff.seasonManagerA);
    const list = await fixture.apiRequest(manager, 'get', '/clubs').expect(200);
    expect(list.body.data.items).toEqual([]);
    await expect(fixture.prepareSeason(5)).rejects.toThrow('even test club count');
  });
});
