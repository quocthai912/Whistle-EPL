import { randomUUID } from 'node:crypto';
import { SecurityPrimitivesService } from '../../src/identity-access/security-primitives.service';
import { SESSION_COOKIE } from '../../src/identity-access/csrf.service';
import type { PlayerSeasonEntry } from '../../src/public-queries/public-query.dto';
import { expectedLookup } from '../fixtures/phase-6-expected-results';
import { lookupSuite, useMatchHttp } from './phase-6-integration-fixture';

lookupSuite('US4 seasonal players', () => {
  const { fixture, get } = useMatchHttp();
  it('keeps six season goals split 3/3 after a scorer returns to club A and filters by A', async () => {
    const {
      seasonId,
      bindings: { players, clubs },
    } = await fixture.seed({ returningScorer: true });
    fixture.clock.set(new Date('2027-02-03T12:00:00Z'));
    const base = '/seasons/' + seasonId + '/players';
    const response = await get(base).query({ clubId: clubs.A, pageSize: 100 }).expect(200);
    const rows = (response.body.data as PlayerSeasonEntry[]).filter((p) => p.id === players.P01);
    expect(rows).toHaveLength(1);
    const [row] = rows;
    expect(row).toMatchObject({ id: players.P01, seasonGoals: 6 });
    expect(row.memberships.map((m) => [m.club.id, m.status])).toEqual([
      [clubs.A, 'ended'],
      [clubs.B, 'ended'],
      [clubs.A, 'active'],
    ]);
    expect(row.clubContributions).toHaveLength(2);
    expect(row.clubContributions.map((c) => [c.club.id, c.goals])).toEqual(
      expect.arrayContaining([
        [clubs.A, 3],
        [clubs.B, 3],
      ]),
    );
    expect((await get(base + '/' + players.P01).expect(200)).body.data).toEqual(row);
  });

  it('qualifies by registration, keeps all stints and applies independent literal predicates for both audiences', async () => {
    const {
      seasonId,
      bindings: { players, clubs },
    } = await fixture.seed();
    const base = '/seasons/' + seasonId + '/players';
    const security = new SecurityPrimitivesService();
    const tokens = security.createSessionTokens();
    const account = await fixture.db.client.account.findFirstOrThrow();
    const createdAt = await fixture.clock.now();
    await fixture.db.client.session.create({
      data: {
        id: randomUUID(),
        accountId: account.id,
        tokenHash: tokens.tokenHash,
        csrfToken: tokens.csrfToken,
        accountAuthRevision: account.authRevision,
        createdAt,
        lastActivityAt: createdAt,
        absoluteExpiresAt: security.sessionExpiry(createdAt),
      },
    });
    const cookie = SESSION_COOKIE + '=' + tokens.token;

    const path =
      base + '?clubId=' + clubs.A + '&q=' + encodeURIComponent(' minh   %_ tú '.normalize('NFD'));
    const response = await get(path).expect(200);
    const [row] = response.body.data as PlayerSeasonEntry[];
    expect(response.body.data).toHaveLength(1);
    expect(row).toMatchObject({
      id: players.P01,
      representative: { fullName: 'Minh %_ Tú', birthDate: '2007-02-03' },
      seasonGoals: 2,
      portrait: { seasonId },
    });
    expect(
      row.memberships.map((m) => [m.club.id, m.shirtNumber, m.status, m.registrationCategory]),
    ).toEqual([
      [clubs.A, 1, 'ended', { u21: true }],
      [clubs.B, 9, 'active', { u21: true }],
      [clubs.A, 1, 'upcoming', { u21: true }],
    ]);
    expect(row.clubContributions.map((c) => [c.club.id, c.goals])).toEqual(
      expect.arrayContaining([
        [clubs.A, 1],
        [clubs.B, 1],
      ]),
    );
    expect(row.clubContributions).toHaveLength(2);
    expect(response.text).not.toMatch(
      /homegrown|finding|evidence|registrationId|versionId|objectKey/i,
    );
    const detail = base + '/' + players.P01;
    for (const url of [path, detail]) {
      expect((await get(url).expect(200)).body.data).toEqual(url === path ? [row] : row);
      expect((await get(url).set('Cookie', cookie).expect(200)).body.data).toEqual(
        url === path ? [row] : row,
      );
    }
    const aliases = await get(base).query({ clubId: clubs.B, q: 'Trần' }).expect(200);
    expect(aliases.body.data[0].matchedNameContexts).toHaveLength(2);
    for (const q of ['Tran', 'Tên cũ', '%__'])
      expect((await get(base).query({ q }).expect(200)).body.data).toEqual([]);
    for (const id of [players.P23, players.S04, randomUUID()])
      await get(base + '/' + id).expect(404);
    const first = await get(base).expect(200);
    expect(first.body.meta.total).toBe(expectedLookup.distinctPlayers);
    const last = await get(base)
      .query({ page: 2, readBasis: first.body.meta.readBasis })
      .expect(200);
    const all: PlayerSeasonEntry[] = [...first.body.data, ...last.body.data];
    const ordered = [...expectedLookup.rosters.A.slice(1), 'P01'].map((code) => players[code]);
    expect(all.map((p) => p.id)).toEqual(ordered);
    expect(all.filter((p) => p.representative.fullName === 'Cầu thủ P20').map((p) => p.id)).toEqual(
      [players.P20, players.P21],
    );
    expect(
      (await get(base).query({ sort: 'nameDesc', pageSize: 100 }).expect(200)).body.data.map(
        (p: PlayerSeasonEntry) => p.id,
      ),
    ).toEqual([players.P01, players.P20, players.P21, ...ordered.slice(0, -3).reverse()]);
    expect(all.map((p) => p.id).sort()).toEqual(
      expectedLookup.rosters.A.map((code) => players[code]).sort(),
    );
    expect(all.find((p) => p.id === players.P04)).toMatchObject({
      seasonGoals: 0,
      memberships: [{ registrationCategory: { u21: false } }],
    });
  });
  it('distinguishes empty qualification from missing rules and a contradictory statistics revision', async () => {
    const run = await fixture.seed();
    const db = fixture.db.client;
    const sid = fixture.manifest.facts.seasons.find((s) => s.code === 'NEXT-A')!.id;
    const club = run.bindings.clubs.A;
    const player = run.bindings.players.P02;
    const path = '/seasons/' + sid + '/players';
    await get(path + '/' + player).expect(404);
    const app = randomUUID(),
      approval = randomUUID(),
      registration = randomUUID(),
      version = randomUUID();
    // Seed a second season with one approved club and one validated membership but no calculation rules.
    await db.$executeRaw`INSERT INTO club_application(id,season_id,club_id) VALUES(${app}::uuid,${sid}::uuid,${club}::uuid)`;
    await db.$executeRaw`INSERT INTO club_application_version(id,season_id,case_id,version_number,prepared_by,state,home_stadium_id,coach_name,official_snapshot)
 SELECT ${approval}::uuid,${sid}::uuid,${app}::uuid,1,v.prepared_by,v.state,v.home_stadium_id,v.coach_name,jsonb_set(v.official_snapshot,'{club,acceptedApplicationVersionId}',to_jsonb(${approval}::text))
 FROM club_application a JOIN club_application_version v ON a.current_accepted_version_id=v.id WHERE a.season_id=${run.seasonId}::uuid AND a.club_id=${club}::uuid`;
    await db.$executeRaw`UPDATE club_application SET current_accepted_version_id=${approval}::uuid WHERE id=${app}::uuid`;
    await db.$executeRaw`INSERT INTO player_registration(id,season_id,club_id,player_id) VALUES(${registration}::uuid,${sid}::uuid,${club}::uuid,${player}::uuid)`;
    await db.$executeRaw`INSERT INTO registration_version(id,season_id,case_id,version_number,prepared_by,state,shirt_number,playing_start,u21_finding,homegrown_finding,playing_disposition,official_snapshot)
 SELECT ${version}::uuid,${sid}::uuid,${registration}::uuid,1,v.prepared_by,v.state,v.shirt_number,v.playing_start,v.u21_finding,v.homegrown_finding,v.playing_disposition,
 jsonb_set(jsonb_set(jsonb_set(v.official_snapshot,'{season,id}',to_jsonb(${sid}::text)),'{registration,caseId}',to_jsonb(${registration}::text)),'{registration,versionId}',to_jsonb(${version}::text))
 FROM player_registration r JOIN registration_version v ON r.current_validated_version_id=v.id WHERE r.season_id=${run.seasonId}::uuid AND r.player_id=${player}::uuid`;
    await db.$executeRaw`UPDATE player_registration SET current_validated_version_id=${version}::uuid WHERE id=${registration}::uuid`;
    expect((await get(path + '?q=absent').expect(200)).body.data).toEqual([]);
    for (const url of [path, path + '/' + player])
      expect((await get(url).expect(503)).body.error.code).toBe('STATISTICS_NOT_READY');
    await db.season.update({ where: { id: sid }, data: { statisticsRevision: 1n } });
    for (const url of [path, path + '/' + player])
      expect((await get(url).expect(503)).body.error.code).toBe('DEPENDENCY_UNAVAILABLE');
  }, 40000);
  it('preserves filtered traversal on an unrelated approval but invalidates equal-value replacement outside the page', async () => {
    const {
      seasonId,
      bindings: { players, clubs },
    } = await fixture.seed();
    const path = '/seasons/' + seasonId + '/players';
    const filtered = { clubId: clubs.A, q: 'Cầu thủ P0', pageSize: 1 };
    const first = await get(path).query(filtered).expect(200);
    const other = { clubId: clubs.A, q: 'P1', pageSize: 1 };
    const unrelated = await get(path).query(other).expect(200);
    const db = fixture.db.client;
    const next = randomUUID();
    // A replacement with identical public values exercises source identity independently of row hashing.
    await db.$executeRaw`INSERT INTO registration_version(id,season_id,case_id,version_number,prepared_by,state,shirt_number,playing_start,u21_finding,homegrown_finding,playing_disposition,official_snapshot)
SELECT ${next}::uuid,v.season_id,v.case_id,2,v.prepared_by,v.state,v.shirt_number,v.playing_start,v.u21_finding,v.homegrown_finding,v.playing_disposition,
jsonb_set(jsonb_set(v.official_snapshot,'{registration,versionId}',to_jsonb(${next}::text)),'{registration,versionNumber}','2')
FROM player_registration r JOIN registration_version v ON v.id=r.current_validated_version_id WHERE r.season_id=${seasonId}::uuid AND r.player_id=${players.P04}::uuid`;
    expect(
      await db.$executeRaw`UPDATE player_registration SET current_validated_version_id=${next}::uuid WHERE season_id=${seasonId}::uuid AND player_id=${players.P04}::uuid`,
    ).toBe(1);
    const second = await get(path)
      .query({ ...other, page: 2, readBasis: unrelated.body.meta.readBasis })
      .expect(200);
    expect(second.body.data[0].id).toBe(players.P11);
    expect(
      (
        await get(path)
          .query({ ...filtered, page: 2, readBasis: first.body.meta.readBasis })
          .expect(409)
      ).body.error.code,
    ).toBe('BASIS_CHANGED');
  }, 40000);
});
