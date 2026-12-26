import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import request from 'supertest';
import { phase3Workflows } from '../fixtures/phase-3-workflows';
import { setupPhase3HttpFixture } from './phase-3-fixtures';
import { lookupSuite, useMatchHttp } from './phase-6-integration-fixture';
import { runSerializedRace } from '../fixtures/phase-6-writer-race';
import { expectedLookup } from '../fixtures/phase-6-expected-results';
import type { PlayerSeasonEntry } from '../../src/public-queries/public-query.dto';

lookupSuite('US4 temporal basis', () => {
  const { fixture, get } = useMatchHttp();
  it('changes traversal exactly on transfer and return and agrees with unfiltered club counts', async () => {
    const {
      seasonId,
      bindings: { players, clubs },
    } = await fixture.seed();
    const base = '/seasons/' + seasonId;
    const path = base + '/players';
    for (const [boundary, before, after] of [
      ['2026-12-15T00:00:00.000Z', 'Trần An', 'Minh %_ Tú'],
      ['2027-02-01T00:00:00.000Z', 'Minh %_ Tú', 'Trần An'],
    ]) {
      fixture.clock.set(new Date(Date.parse(boundary) - 1));
      const first = await get(path).expect(200);
      expect(first.body.meta.nextChangeAt).toBe(boundary);
      const detail = path + '/' + players.P01;
      expect((await get(detail).expect(200)).body.data.representative.fullName).toBe(before);
      fixture.clock.set(new Date(boundary));
      expect(
        (await get(path).query({ page: 2, readBasis: first.body.meta.readBasis }).expect(409)).body
          .error.code,
      ).toBe('BASIS_CHANGED');
      expect((await get(detail).expect(200)).body.data.representative.fullName).toBe(after);
    }
    for (const code of ['A', 'B', 'C'] as const) {
      const clubId = clubs[code];
      const club = await get(base + '/clubs/' + clubId).expect(200);
      const list = await get(path).query({ clubId, pageSize: 100 }).expect(200);
      expect(list.body.data).toHaveLength(club.body.data.seasonalRegisteredPlayerCount);
      expect(list.body.data.map((p: PlayerSeasonEntry) => p.id).sort()).toEqual(
        expectedLookup.rosters[code].map((k) => players[k]).sort(),
      );
    }
  });
});
lookupSuite('US4 real registration writers', () => {
  const f = setupPhase3HttpFixture('2026-08-10T10:00:00.000Z');
  const w = phase3Workflows(f);
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  afterAll(async () => {
    await pool.end();
  });
  async function setup() {
    const seasonId = f.seasons[0].id;
    expect((await w.rule(seasonId)).approved.status).toBe(200);
    const suffix = randomUUID().slice(0, 6).toUpperCase();
    const player = await w.player(suffix);
    const a = await w.participation(seasonId, player.id, suffix);
    const reg = await w.registration(seasonId, a.clubId, player.id);
    const { officer, manager } = await w.staff();
    const read = () =>
      request(f.app.getHttpServer()).get(
        '/api/v1/public/seasons/' + seasonId + '/players/' + player.id,
      );
    async function race(caseId: string, command: request.Test, status = 200) {
      const result = await runSerializedRace(
        pool,
        'player_registration',
        caseId,
        () => command.then((r) => r),
        { table: 'player_registration', mode: 'UPDATE' },
        () => read().then((r) => r),
        { table: 'season', mode: 'SHARE' },
      );
      expect(result.writer.status).toBe(200);
      expect(result.reader.status).toBe(status);
      expect(result.reader.body.data).toEqual((await read().expect(status)).body.data);
      return {
        receipt: result.writer.body.data,
        player: result.reader.body.data as PlayerSeasonEntry,
      };
    }
    return {
      seasonId,
      player,
      reg,
      officer,
      manager,
      race,
      root: '/player-registrations/' + reg.caseId,
    };
  }
  it('moves both ends of a paired plan atomically', async () => {
    const { seasonId, player, reg, officer, race, root } = await setup();
    const b = await w.participation(seasonId, player.id, randomUUID().slice(0, 6).toUpperCase());
    const effectiveAt = '2026-09-01T00:00:00.000Z';
    const transfer = await race(
      reg.caseId,
      f.apiRequest(
        officer,
        'post',
        root + '/transfer',
        {
          oldVersionId: reg.versionId,
          expectedRevision: reg.revision,
          effectiveMode: 'SCHEDULED',
          effectiveAt,
          destinationSeasonId: seasonId,
          destinationClubId: b.clubId,
          shirtNumber: 11,
          nonHomegrownOptIn: true,
          reason: 'Chuyển nhượng theo hồ sơ hợp lệ.',
        },
        randomUUID(),
      ),
    );
    expect(transfer.player.memberships).toMatchObject([
      { playingEnd: effectiveAt },
      { playingStart: effectiveAt, status: 'upcoming' },
    ]);
    const { newCaseId, newVersionId, transferOperationId } = transfer.receipt;
    const playingStart = '2026-09-15T00:00:00.000Z';
    const changed = await race(
      newCaseId,
      f.apiRequest(
        officer,
        'post',
        '/player-registrations/' + newCaseId + '/plan-change',
        {
          versionId: newVersionId,
          expectedRevision: '1',
          transferOperationId,
          playingStart,
          shirtNumber: 25,
          reason: 'Đổi thời điểm chuyển nhượng theo đề nghị.',
        },
        randomUUID(),
      ),
    );
    expect(changed.player.memberships).toMatchObject([
      { playingEnd: playingStart },
      { playingStart, shirtNumber: 25 },
    ]);
  }, 60000);
  it('retains a terminated membership with its revised end', async () => {
    const { reg, race, officer, root } = await setup();
    const effectiveAt = '2026-09-01T00:00:00.000Z';
    const result = await race(
      reg.caseId,
      f.apiRequest(
        officer,
        'post',
        root + '/terminate',
        {
          versionId: reg.versionId,
          expectedRevision: reg.revision,
          effectiveMode: 'SCHEDULED',
          effectiveAt,
          reason: 'Kết thúc đăng ký theo quyết định.',
        },
        randomUUID(),
      ),
    );
    expect(result.player.memberships).toMatchObject([{ playingEnd: effectiveAt }]);
  }, 60000);
  it.each(['RETAIN_VALID', 'RECORD_ERRONEOUS'])(
    'publishes only the approved correction %s',
    async (disposition) => {
      const { reg, race, officer, manager, root } = await setup();
      const path = root + '/corrections';
      const targetVersionId = reg.versionId;
      const reason = 'Đính chính hồ sơ theo biên bản đã xác minh.';
      const draft = (
        await f
          .apiRequest(officer, 'post', path, {
            targetVersionId,
            shirtNumber: 25,
            nonHomegrownOptIn: true,
            disposition,
            reason,
            basis: 'Biên bản xác nhận số áo gốc có dấu CLB.',
          })
          .expect(201)
      ).body.data;
      const version = path + '/' + draft.correctionVersionId;
      const submitted = await f
        .apiRequest(officer, 'post', version + '/submit', { expectedRevision: draft.revision })
        .expect(200);
      const valid = disposition === 'RETAIN_VALID';
      const result = await race(
        reg.caseId,
        f.apiRequest(
          manager,
          'post',
          version + '/approve',
          { targetVersionId, expectedRevision: submitted.body.data.revision, disposition, reason },
          randomUUID(),
        ),
        valid ? 200 : 404,
      );
      if (valid) expect(result.player.memberships).toMatchObject([{ shirtNumber: 25 }]);
    },
    60000,
  );
});
