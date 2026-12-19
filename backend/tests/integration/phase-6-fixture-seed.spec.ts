import { randomUUID } from 'node:crypto';
import { rmdir, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { Test } from '@nestjs/testing';
import { AppModule } from '../../src/app.module';
import { DatabaseService } from '../../src/platform/database.service';
import { StatisticsQueryService } from '../../src/statistics-reporting/statistics-query.service';
import { resetPhase1Fixtures } from '../fixtures/phase-1-fixtures';
import {
  CommittedLookupSeedError,
  prepareLookup,
  type LookupSeed,
} from '../fixtures/phase-6-lookup';
import { expectedLookup } from '../fixtures/phase-6-expected-results';

const url = process.env.TEST_DATABASE_URL!;
const isolated = new URL(url).pathname.startsWith('/whistle_test_phase6_integration');
const suite = isolated ? describe : describe.skip;
suite('T003 functional seed on the dedicated PHASE 6 integration target', () => {
  let committed: LookupSeed | undefined;
  let db: DatabaseService;
  let fixture: ReturnType<typeof prepareLookup>;
  beforeEach(async () => {
    committed = undefined;
    fixture = prepareLookup({
      NODE_ENV: process.env.NODE_ENV,
      TEST_DATABASE_URL: url,
      DATABASE_URL: process.env.DATABASE_URL,
      PHASE6_MEDIA_ROOT:
        '.verification/phase-6/media-integration-' + randomUUID().replaceAll('-', ''),
    });
    await resetPhase1Fixtures(url, 'RESET_ISOLATED_TEST_DATABASE');
    db = new DatabaseService(url, fixture.clock);
    await db.client
      .$executeRaw`INSERT INTO account(id,personnel_code,full_name,username,password_hash,must_change_password)
 SELECT gen_random_uuid(),'P6_'||n,'Synthetic','synthetic'||n,'$argon2id$v=19$m=19456,t=2,p=1$fixture$fixture',true FROM generate_series(1,2)n`;
  });
  async function seed() {
    try {
      committed = await fixture.seed();
      return committed;
    } catch (error) {
      if (error instanceof CommittedLookupSeedError) committed = error.run;
      throw error;
    }
  }
  afterEach(async () => {
    await db?.close();
    const run = committed;
    if (run) {
      await resetPhase1Fixtures(url, 'RESET_ISOLATED_TEST_DATABASE');
      await Promise.all(
        fixture.manifest.facts.media
          .filter((a) => !a.deleted)
          .map((a) => unlink(join(run.root, a.id + '.webp'))),
      );
      await rmdir(run.root);
    }
  });

  it('retains committed identities when statistics preparation is denied', async () => {
    const previous = process.env.MAINTENANCE_MARKER_PATH;
    try {
      process.env.MAINTENANCE_MARKER_PATH = __filename;
      await expect(seed()).rejects.toBeInstanceOf(CommittedLookupSeedError);
      expect(committed?.bindings.matches).toHaveLength(21);
      expect(committed?.bindings.season).toEqual(expect.any(String));
    } finally {
      if (previous === undefined) delete process.env.MAINTENANCE_MARKER_PATH;
      else process.env.MAINTENANCE_MARKER_PATH = previous;
    }
  });

  it('matches all eight approved grounds and every published home venue to the manifest', async () => {
    const run = await seed();
    const { clubs, matches } = fixture.manifest.facts;
    const venues = await db.client.$queryRaw<
      Array<{
        matchId: string;
        clubId: string;
        groundId: string;
        name: string;
        clubGround: string;
        basis: string;
        scheduled: string;
        published: string;
        venue: string;
        scheduleGround: string;
        scheduleName: string;
      }>
    >`
 SELECT m.id AS "matchId", m.home_club_id AS "clubId",s.id AS "groundId",s.name,
 v.official_snapshot#>>'{homeStadium,name}' AS "clubGround",
 b.home_stadium_id AS basis,d.stadium_id AS scheduled,r.stadium_id AS published,
 r.official_snapshot#>>'{stadium,name}' AS venue,
 p->>'homeStadiumId' AS "scheduleGround", g->>'name' AS "scheduleName"
 FROM match m
 JOIN club_application a ON a.season_id=m.season_id AND a.club_id=m.home_club_id
 JOIN club_application_version v ON v.id=a.current_accepted_version_id
 JOIN stadium s ON s.id=v.home_stadium_id
 JOIN schedule_version_participation_basis b ON b.schedule_version_id=m.initial_version_id AND b.club_id=a.club_id
 JOIN schedule_version sv ON sv.id=m.initial_version_id
 JOIN LATERAL jsonb_array_elements(sv.official_snapshot->'participationBasis') p ON p#>>'{club,id}'=a.club_id::text
 JOIN LATERAL jsonb_array_elements(sv.official_snapshot->'stadiums') g ON g->>'id'=s.id::text
 JOIN schedule_draft_item d ON d.id=m.approved_draft_item_id
 JOIN match_schedule_revision r ON r.id=m.current_schedule_revision_id
 WHERE m.season_id=${run.seasonId}::uuid`;
    expect(venues).toHaveLength(matches.length);
    expect(new Set(venues.map((v) => v.groundId)).size).toBe(8);
    for (const [i, m] of matches.entries()) {
      const venue = venues.find((v) => v.matchId === run.bindings.matches[i])!;
      const ground = clubs.find((c) => c.code === m.home)!.ground;
      expect(venue).toMatchObject({
        clubId: run.bindings.clubs[m.home],
        name: ground,
        clubGround: ground,
        venue: m.stadium,
        basis: venue.groundId,
        scheduled: venue.groundId,
        published: venue.groundId,
        scheduleGround: venue.groundId,
        scheduleName: ground,
      });
    }
  });
  it('binds all eight goalkeeper codes to their own clubs', async () => {
    const run = await seed();
    for (const [index, club] of run.clubs.entries()) {
      expect(run.bindings.players['K' + fixture.manifest.facts.clubs[index].code]).toBe(
        club.playerId,
      );
    }
  });
  it('returns a verified snapshot with the independent ranks, points and goal totals', async () => {
    const run = await seed();
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DatabaseService)
      .useValue(db)
      .compile();
    try {
      const query = module.get(StatisticsQueryService);
      const view = await db.write(
        [{ kind: 'season', key: run.seasonId, mode: 'shared' }],
        async () => {},
        (ctx) => query.snapshot(ctx, run.seasonId),
      );
      expect(view.currentOfficialReportVersionIds).toHaveLength(6);
      expect(view.clubRows).toHaveLength(8);
      for (const group of expectedLookup.standings)
        for (const club of group.clubs) {
          expect(view.clubRows.find((r) => r.clubId === run.bindings.clubs[club])).toMatchObject({
            rank: group.rank,
            points: String(group.points),
            goalsFor: group.for,
            goalsAgainst: group.against,
          });
        }
      for (const [code, goals] of Object.entries(expectedLookup.goals)) {
        expect(view.playerRows.find((r) => r.playerId === run.bindings.players[code])?.goals).toBe(
          goals,
        );
      }
      for (const [code, cleanSheets] of Object.entries(expectedLookup.cleanSheets)) {
        expect(
          view.playerRows.find((r) => r.playerId === run.bindings.players[code])?.cleanSheets,
        ).toBe(cleanSheets);
      }
    } finally {
      await module.close();
    }
  });
});
