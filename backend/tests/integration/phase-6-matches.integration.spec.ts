import { lookupSuite, useMatchHttp, snapshotLookup } from './phase-6-integration-fixture';
lookupSuite('US2 public matches', () => {
  const { fixture, get } = useMatchHttp();
  it('publishes all fixtures with only approved scores and current time filters', async () => {
    const {
      seasonId,
      bindings: { matches },
    } = await fixture.seed();
    const before = await snapshotLookup(fixture.db.client);
    const base = '/seasons/' + seasonId;
    const result = await get(base + '/schedule?pageSize=100').expect(200);
    const rows = result.body.data;
    expect(rows.map((m: { id: string }) => m.id)).toEqual(matches);
    const first = await get(base + '/matches').expect(200);
    expect(first.body.meta).toMatchObject({ page: 1, pageSize: 20, total: 21 });
    const second = await get(
      base + '/matches?page=2&readBasis=' + first.body.meta.readBasis,
    ).expect(200);
    expect([...first.body.data, ...second.body.data]).toEqual(rows);
    expect(
      (await get(base + '/schedule?roundNumber=1&clubId=' + rows[0].homeClub.id).expect(200)).body
        .data,
    ).toEqual([rows[0]]);
    expect(
      (await get(base + '/schedule?roundNumber=1&clubId=' + rows[1].homeClub.id).expect(200)).body
        .data,
    ).toEqual([]);
    expect(
      (
        await get(
          base +
            '/schedule?scheduledFrom=2027-01-01T17:00:00Z&scheduledBefore=2027-01-02T17:00:00Z',
        ).expect(200)
      ).body.data,
    ).toEqual([rows[9]]);
    expect(rows[0].officialResult).toEqual({
      homeScore: 1,
      awayScore: 0,
      actualKickoff: '2026-12-10T12:00:00.000Z',
      actualEnd: '2026-12-10T13:50:00.000Z',
    });
    expect(result.text).not.toMatch(
      /report|revision|referee|appearance|evidence|reason|signature|event/i,
    );
    expect(rows.slice(6, 10)).toMatchObject(
      ['POSTPONED', 'IN_PROGRESS', 'ENDED', 'NOT_STARTED'].map((state) => ({
        state,
        officialResult: null,
      })),
    );
    expect(rows[6]).toMatchObject({ scheduledAt: null, stadium: null });
    expect((await get(base + '/matches?pageSize=100').expect(200)).body.data).toEqual(rows);
    const id = matches[9];
    const detail = '/matches/' + id;
    expect((await get(detail + '?seasonId=' + seasonId).expect(200)).body.data).toEqual(rows[9]);
    await get(detail + '?seasonId=' + fixture.manifest.facts.seasons[0].id).expect(404);
    await get('/matches/' + fixture.manifest.cases.unpublishedMatch.id).expect(404);
    const filter = base + '/matches?roundNumber=10&clubId=' + rows[9].awayClub.id;
    expect(
      (await get(filter + '&scheduledFrom=' + rows[9].scheduledAt).expect(200)).body.data,
    ).toEqual([rows[9]]);
    expect(
      (await get(filter + '&scheduledBefore=' + rows[9].scheduledAt).expect(200)).body.data,
    ).toEqual([]);
    for (const sort of ['scheduledAsc', 'scheduledDesc']) {
      const sorted = await get(base + '/schedule?pageSize=100&sort=' + sort).expect(200);
      expect(sorted.body.data.at(-1)).toEqual(rows[6]);
    }
    await get(base + '/schedule?page=500&readBasis=' + result.body.meta.readBasis).expect(409);
    await get(base + '/schedule?scheduledBefore=bad').expect(400);
    expect(await snapshotLookup(fixture.db.client)).toEqual(before);
    await fixture.db.client.scheduleCase.update({
      where: { seasonId },
      data: { currentApprovedVersionId: null },
    });
    await get(base + '/matches?page=2&readBasis=' + result.body.meta.readBasis).expect(503);
  }, 60000);
});
