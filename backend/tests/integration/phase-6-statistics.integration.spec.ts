import { randomUUID } from 'node:crypto';
import { expectedLookup } from '../fixtures/phase-6-expected-results';
import { lookupSuite, useMatchHttp } from './phase-6-integration-fixture';

lookupSuite('US5 public statistics', () => {
  const { fixture, get } = useMatchHttp();
  it('preserves competition ranks, club code order and signed values', async () => {
    const {
      seasonId,
      bindings: { clubs },
    } = await fixture.seed();
    const path = '/seasons/' + seasonId + '/standings';
    const { body } = await get(path + '?sort=rankAsc').expect(200);
    expect(body.data).toEqual(
      expectedLookup.standings.flatMap((group) =>
        group.clubs.map((code) => ({
          club: expect.objectContaining({ id: clubs[code] }),
          rank: group.rank,
          sharedRank: true,
          played: group.played,
          wins: group.wins,
          draws: group.draws,
          losses: group.losses,
          goalsFor: group.for,
          goalsAgainst: group.against,
          goalDifference: group.difference,
          points: String(group.points),
        })),
      ),
    );
    for (const query of ['sort=totalDesc', 'kind=scorers', 'reportId=1'])
      await get(path + '?' + query).expect(400);
    await get('/seasons/' + randomUUID() + '/standings').expect(404);
  }, 40000);
  it('counts current goals once, excludes own goals and keeps all equal keepers without granting profiles', async () => {
    const {
      seasonId,
      bindings: { players, clubs },
    } = await fixture.seed();
    const path = '/seasons/' + seasonId + '/player-statistics';
    const result = await get(path).expect(200);
    expect(result.text).not.toMatch(
      /versionId|digest|reason|award|objectKey|revision|review|Minh %_ Tú/i,
    );
    expect(result.body.data).toEqual(
      ['P01', 'S04', 'S05', 'S06'].map((code, i) =>
        expect.objectContaining({
          id: players[code],
          goals: i === 0 ? 2 : 1,
          profileAvailable: i === 0,
          portrait: i === 0 ? expect.objectContaining({ seasonId }) : null,
        }),
      ),
    );
    const scorer = result.body.data[0];
    expect(scorer.officialDescriptionContexts).toEqual(
      expect.arrayContaining(
        [clubs.A, clubs.B].map((id) => ({
          club: expect.objectContaining({ id }),
          fullName: 'Official P01',
        })),
      ),
    );
    expect(scorer.clubContributions).toEqual(
      expect.arrayContaining(
        [clubs.A, clubs.B].map((id) =>
          expect.objectContaining({ club: expect.objectContaining({ id }), goals: 1 }),
        ),
      ),
    );
    const keepers = await get(path + '?kind=cleanSheets&sort=totalDesc').expect(200);
    expect(keepers.body.data).toEqual(
      Object.keys(expectedLookup.cleanSheets)
        .map((code) => players[code])
        .sort()
        .map((id) => expect.objectContaining({ id, cleanSheets: 1 })),
    );
    for (const q of ['kind=goals', 'kind=scorers&kind=cleanSheets', 'sort=rankAsc', 'award=true'])
      await get(path + '?' + q).expect(400);
  }, 40000);
  it('distinguishes insufficient rules from broken sources on repeated reads', async () => {
    await fixture.seed();
    const id = fixture.manifest.facts.seasons.find((s) => s.code === 'NEXT-A')!.id;
    const paths = ['standings', 'player-statistics'].map((route) => '/seasons/' + id + '/' + route);
    for (const path of paths)
      expect((await get(path).expect(503)).body.error.code).toBe('STATISTICS_NOT_READY');
    await fixture.db.client.season.update({ where: { id }, data: { statisticsRevision: 1n } });
    for (const path of paths)
      expect((await get(path).expect(503)).body.error.code).toBe('DEPENDENCY_UNAVAILABLE');
  }, 40000);
  it('returns shared zero rank and no positive achievements before any result', async () => {
    const { seasonId } = await fixture.seed({ noResults: true });
    const base = '/seasons/' + seasonId;
    const { body } = await get(base + '/standings').expect(200);
    expect(body.data).toHaveLength(8);
    for (const row of body.data)
      expect(row).toMatchObject({
        rank: 1,
        sharedRank: true,
        played: 0,
        points: '0',
        goalsFor: 0,
        goalsAgainst: 0,
      });
    for (const kind of ['scorers', 'cleanSheets'])
      expect((await get(base + '/player-statistics?kind=' + kind).expect(200)).body.data).toEqual(
        [],
      );
  }, 40000);
  it('retains negative points and rejects a damaged projection without repairing it', async () => {
    const { seasonId } = await fixture.seed({ lossPoints: -2 });
    const base = '/seasons/' + seasonId;
    const { body } = await get(base + '/standings').expect(200);
    expect(body.data[7].points).toBe('-2');
    await fixture.db.client.clubSeasonStats.deleteMany({ where: { seasonId } });
    for (const route of ['/standings', '/player-statistics', '/standings'])
      expect((await get(base + route).expect(503)).body.error.code).toBe('DEPENDENCY_UNAVAILABLE');
  }, 40000);
});
