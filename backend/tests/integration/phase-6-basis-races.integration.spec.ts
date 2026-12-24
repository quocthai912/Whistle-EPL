import { randomUUID } from 'node:crypto';
import { expectedLookup } from '../fixtures/phase-6-expected-results';
import {
  confirmScorelessCorrection,
  pendingScorelessCorrection,
} from './phase-6-correction-fixture';
import { lookupSuite, useMatchHttp } from './phase-6-integration-fixture';

lookupSuite('PHASE 6 public traversal across database and clock changes', () => {
  const { fixture, get } = useMatchHttp();

  function changed(path: string, readBasis: string, filters: Record<string, string | number> = {}) {
    return get(path)
      .query({ ...filters, page: 2, readBasis })
      .expect(409)
      .expect(({ body }) => {
        expect(body.error.code).toBe('BASIS_CHANGED');
        expect(body).not.toHaveProperty('data');
      });
  }

  it('keeps the exact filtered roster through a clock tick and restarts at the transfer instant', async () => {
    const {
      seasonId,
      bindings: { clubs, players },
    } = await fixture.seed();
    const path = '/seasons/' + seasonId + '/players';
    const filters = { clubId: clubs.A };
    fixture.clock.set(new Date('2026-12-14T23:59:59.000Z'));
    const first = await get(path).query(filters).expect(200);
    const { readBasis } = first.body.meta;
    expect(first.body.meta).toMatchObject({ page: 1, pageSize: 20, total: 21 });
    expect(first.body.data).toHaveLength(20);
    fixture.clock.set(new Date('2026-12-14T23:59:59.999Z'));
    const next = await get(path)
      .query({ ...filters, page: 2, readBasis })
      .expect(200);
    expect(next.body.meta).toMatchObject({ page: 2, readBasis, total: 21 });
    expect(next.body.data).toMatchObject([
      { id: players.P01, representative: { fullName: 'Trần An' } },
    ]);
    expect([...first.body.data, ...next.body.data].map((p) => p.id)).toEqual(
      [...expectedLookup.rosters.A.slice(1), 'P01'].map((code) => players[code]),
    );
    fixture.clock.set(new Date('2026-12-15T00:00:00.000Z'));
    await changed(path, readBasis, filters);
    const restarted = await get(path).query(filters).expect(200);
    const last = await get(path)
      .query({ ...filters, page: 2, readBasis: restarted.body.meta.readBasis })
      .expect(200);
    expect(last.body.data).toMatchObject([
      { id: players.P01, representative: { fullName: 'Minh %_ Tú' } },
    ]);
  });

  it('invalidates discovery at Vietnam midnight without invalidating an explicit season', async () => {
    const {
      seasonId,
      bindings: { matches },
    } = await fixture.seed();
    const path = '/seasons/' + seasonId + '/matches';
    fixture.clock.set(new Date('2027-01-01T16:59:59.999Z'));
    const discovery = await get('/seasons').expect(200);
    expect(discovery.body.meta.defaultSeasonId).toBe(seasonId);
    const first = await get(path).expect(200);
    fixture.clock.set(new Date('2027-01-01T17:00:00.000Z'));
    await changed('/seasons', discovery.body.meta.readBasis);
    const current = await get('/seasons').expect(200);
    expect(current.body.meta.defaultSeasonId).toBe(
      fixture.manifest.facts.seasons.find((s) => s.code === expectedLookup.discovery.atMidnight)!
        .id,
    );
    const second = await get(path)
      .query({ page: 2, readBasis: first.body.meta.readBasis })
      .expect(200);
    expect([...first.body.data, ...second.body.data].map((row) => row.id)).toEqual(matches);
  });

  it('ignores private corrections but detects changed scores and equal-value official replacements off page one', async () => {
    const {
      seasonId,
      bindings: { matches },
    } = await fixture.seed();
    const path = '/seasons/' + seasonId + '/matches';
    const filters = { pageSize: 1 };
    const db = fixture.db.client;
    const matchId = matches[1];
    for (const homeScore of [1, 0]) {
      const first = await get(path).query(filters).expect(200);
      const { readBasis } = first.body.meta;
      const query = { ...filters, page: 2, readBasis };
      const before = await get(path).query(query).expect(200);
      expect(before.body.data).toMatchObject([
        { id: matchId, officialResult: { homeScore, awayScore: 0 } },
      ]);
      const correction = await pendingScorelessCorrection(db, seasonId, matchId);
      const pending = await get(path).query(query).expect(200);
      expect(pending.body.data).toEqual(before.body.data);
      await db.$transaction((tx) => confirmScorelessCorrection(tx, correction));
      await changed(path, readBasis, filters);
      const fresh = await get(path).query(filters).expect(200);
      expect(fresh.body.data).toEqual(first.body.data);
      const after = await get(path)
        .query({ ...query, readBasis: fresh.body.meta.readBasis })
        .expect(200);
      expect(after.body.data).toMatchObject([
        { id: matchId, officialResult: { homeScore: 0, awayScore: 0 } },
      ]);
      if (homeScore === 0) expect(after.body.data).toEqual(before.body.data);
    }
  });

  it('reports a shrink to zero before page bounds and enforces bounds after restart', async () => {
    const {
      seasonId,
      bindings: { players },
    } = await fixture.seed();
    const path = '/seasons/' + seasonId + '/players';
    const filters = { q: 'P20', pageSize: 1 };
    const first = await get(path).query(filters).expect(200);
    expect(first.body.meta.total).toBe(2);
    await fixture.db.client.playerRegistration.updateMany({
      where: { seasonId, playerId: { in: [players.P20, players.P21] } },
      data: { currentValidatedVersionId: null },
    });
    await changed(path, first.body.meta.readBasis, filters);
    const empty = await get(path).query(filters).expect(200);
    expect(empty.body).toMatchObject({ data: [], meta: { total: 0, page: 1 } });
    await get(path)
      .query({ ...filters, page: 2, readBasis: empty.body.meta.readBasis })
      .expect(400);
  });

  it('qualifies the season and verifies its sources before comparing a well-formed stale token', async () => {
    const { seasonId } = await fixture.seed();
    const path = '/seasons/' + seasonId + '/matches';
    const query = { page: 2, readBasis: (await get('/seasons').expect(200)).body.meta.readBasis };
    await get(path).query({ page: 2 }).expect(400);
    await get(path).query({ page: 2, readBasis: 'invalid' }).expect(400);
    await changed(path, query.readBasis);
    await get('/seasons/' + randomUUID() + '/matches')
      .query(query)
      .expect(404);
    await fixture.db.client.scheduleCase.update({
      where: { seasonId },
      data: { currentApprovedVersionId: null },
    });
    const failed = await get(path).query(query).expect(503);
    expect(failed.body.error.code).toBe('DEPENDENCY_UNAVAILABLE');
  });
});
