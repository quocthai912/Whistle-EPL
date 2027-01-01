import { execFileSync } from 'node:child_process';
import { ensureLookupMediaRoot, publishLookupImage } from './phase-6-media';
import { readdir, unlink } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { Pool, type PoolClient } from 'pg';
import { DatabaseService } from '../../src/platform/database.service';
import { prepareInitialStatistics } from './phase-5-statistics-read';
import {
  createPhase5SchemaSeason,
  confirmPhase5Report,
  phase5ReportFixtures,
  type Phase5SchemaSeason,
} from './phase-5-schema';
import { createHash, randomUUID } from 'node:crypto';
import { assertIsolatedTarget } from './isolated-target.guard';
import { TestClock, barrier } from './test-clock';
import { loadSeasons, workload } from './phase-6-expected-results';

const trustedNow = '2027-01-01T00:00:00.000Z';
const transfer = '2026-12-15T00:00:00.000Z';
const start = '2026-08-01T00:00:00.000Z';
const returnAt = '2027-02-01T00:00:00.000Z';
const id = (n: number) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');

function registration(shirt: number, homegrownFinding: boolean | null, u21 = true) {
  const player = 'P' + String(shirt).padStart(2, '0');
  return {
    player,
    code: player,
    club: 'A',
    shirt,
    // P20 and P21 share an approved name to exercise ascending UUID ties in both directions.
    name: 'Cầu thủ ' + (shirt === 21 ? 'P20' : player),
    birthDate: u21 ? '2007-02-03' : '1998-03-12',
    nationality: 'VN',
    position: 'ST',
    u21,
    homegrownFinding,
    current: true,
    disposition: 'VALID',
    playingStart: start,
    playingEnd: null as string | null,
  };
}

function registrations() {
  const original = { ...registration(1, null), name: 'Trần An', code: 'A1', playingEnd: transfer };
  return [
    original,
    { ...registration(2, false), playingStart: returnAt },
    { ...registration(3, true), playingEnd: transfer, corrected: true },
    registration(4, true, false),
    ...Array.from({ length: 17 }, (_, i) => registration(i + 5, null)),
    {
      ...original,
      code: 'B1',
      club: 'B',
      name: 'Minh %_ Tú',
      shirt: 9,
      playingStart: transfer,
      playingEnd: returnAt,
    },
    { ...original, code: 'A2', playingStart: returnAt, playingEnd: null },
    { ...original, code: 'OLD', name: 'Tên cũ', current: false },
    { ...registration(22, null), disposition: 'CANCELLED_BEFORE_EFFECTIVITY' },
    { ...registration(23, null), disposition: 'RECORDED_ERRONEOUS' },
    { ...registration(24, null), current: false, disposition: 'UNVALIDATED' },
  ].map((r, i) => ({ ...r, id: id(200 + i), versionId: id(300 + i) }));
}

function fixtures(returningScorer = false) {
  const teams = [
    'AH',
    'BG',
    'CF',
    'DE',
    'ED',
    'FC',
    'AB',
    'BC',
    'CD',
    'DA',
    'EB',
    'FA',
    'GA',
    'HA',
    'AE',
    'BE',
    'CE',
    'DF',
    'EG',
    'FH',
    'GH',
  ];
  const scorers = ['P01', 'P01', 'OG', 'S04', 'S05', 'S06'];
  return teams.map(([home, away], i) => {
    const number = i + 1;
    const scheduled = new Date(Date.UTC(2027, 0, 1, 17 + (i - 9) * 24)).toISOString();
    const afterReturn = returningScorer && home === 'A' && away === 'E';
    const scorer = afterReturn ? 'P01' : scorers[i];
    const homeGoals = returningScorer && i < 2 ? i + 2 : 1;
    const actual = afterReturn
      ? '2027-02-02T12:00:00.000Z'
      : i === 0
        ? '2026-12-10T12:00:00.000Z'
        : new Date(Date.UTC(2026, 11, 15 + i, 12)).toISOString();
    const official =
      i < 6 || afterReturn
        ? {
            pointer: id(500 + i),
            score: homeGoals + '-0',
            actual,
            keeper: 'K' + home,
            goal: {
              player: scorer,
              name: 'Official ' + scorer,
              club: i === 2 ? away : home,
              own: i === 2,
            },
          }
        : null;
    return {
      number,
      id: id(400 + i),
      round: number,
      home,
      away,
      stadium: 'Sân ' + home,
      status: ['POSTPONED', 'IN_PROGRESS', 'ENDED'][i - 6] ?? (official ? 'ENDED' : 'NOT_STARTED'),
      slot:
        i === 6
          ? null
          : official
            ? actual
            : i === 7
              ? trustedNow
              : i === 8
                ? '2026-12-31T12:00:00.000Z'
                : scheduled,
      previousSlot: i === 6 || i === 9 ? '2026-12-01T17:00:00.000Z' : null,
      proposedSlot: i === 9 ? '2027-04-20T17:00:00.000Z' : null,
      official,
      priorScore: i === 0 ? '0-0' : null,
      pendingScore: i === 0 ? '2-0' : null,
    };
  });
}

function discovery() {
  return [
    ...Array.from({ length: 100 }, (_, i) => ({
      code: 'H' + String(i + 1).padStart(3, '0'),
      start: 1900 + i + '-01-01',
      state: 'CLOSED',
    })),
    { code: 'MAIN', start: '2026-08-01', state: 'ACTIVE' },
    { code: 'NEXT-B', start: '2027-01-02', state: 'EMPTY' },
    { code: 'NEXT-A', start: '2027-01-02', state: 'EMPTY' },
  ].map((s, i) => ({ ...s, id: id(i + 1) }));
}
const pixel =
  'UklGRjoAAABXRUJQVlA4IC4AAACQAQCdASoBAAEAAUAmJaACdLoAA5gA/vtV4/+lwf/S4P/pcH/pcH8bss4bpAAA';
function manifest(returningScorer = false) {
  const seasons = discovery(),
    memberships = registrations(),
    matches = fixtures(returningScorer);
  const clubs = Array.from('ABCDEFGH', (code, i) => ({
    id: id(150 + i),
    code,
    name: 'CLB ' + code,
    coach: 'HLV ' + code,
    ground: 'Sân ' + code,
    masterName: 'Renamed ' + code,
    discontinued: i === 0,
  }));
  const bytes = Buffer.from(pixel, 'base64');
  const checksum = createHash('sha256').update(bytes).digest('hex');
  const media = [
    ['logo', 'H'],
    ['portrait', 'P01'],
    ['old', 'P01'],
    ['deleted', 'P02'],
    ['erroneous', 'P23'],
    ['statisticsOnly', 'S04'],
    ['badSize', 'P03'],
    ['badChecksum', 'P04'],
  ].map(([code, owner], i) => ({
    code,
    id: id(600 + i),
    owner,
    current: code !== 'old',
    deleted: code === 'deleted',
    size: bytes.length + Number(code === 'badSize'),
    checksum: code === 'badChecksum' ? '0'.repeat(64) : checksum,
  }));
  const facts = { seasons, clubs, memberships, matches, media };
  return {
    profile: 'functional',
    seed: 'synthetic-6-v1',
    season: 'MAIN',
    clockMode: 'TestClock',
    trustedNow,
    sourceRevision: execFileSync('git', ['rev-parse', 'HEAD'], {
      cwd: __dirname,
      encoding: 'utf8',
      windowsHide: true,
    }).trim(),
    factsDigest: createHash('sha256').update(JSON.stringify(facts)).digest('hex'),
    runtime: { node: process.version, v8: process.versions.v8, icu: process.versions.icu },
    regulation: { version: 1, win: 3, draw: 1, loss: 0 },
    mediaProvenance: 'synthetic single pixel WebP',
    counts: {
      seasons: seasons.length,
      clubs: clubs.length,
      memberships: memberships.length,
      matches: matches.length,
      media: media.length,
    },
    facts,
    cases: {
      transfer,
      returnAt,
      midnight: '2027-01-01T17:00:00.000Z',
      missingSeason: id(900),
      unpublishedMatch: { id: id(901), home: 'A', away: 'C', published: false },
      pendingClub: { id: id(902), state: 'PENDING_APPROVAL' },
      equalReplacement: { match: 1, pointer: id(903) },
      draftOnly: { match: 1, pendingScore: '3-0' },
      pageShrink: { removePlayer: 'P21' },
      outsidePage: { sort: 'nameAsc', player: 'P01', code: 'B1', name: 'Đổi tên' },
      overlap: { code: 'A1', playingEnd: returnAt },
      invalidCategory: { code: 'P02', u21: null },
      statistics: {
        complete: matches.slice(0, 6),
        zero: matches.map((m) => ({ ...m, official: null })),
        insufficient: { clubs: [], regulation: null },
        corrupt: { match: 1, missingPointer: id(990) },
        unavailable: { source: 'regulation', failure: 'timeout' },
      },
      news: ['ABSENT', 'EMPTY', 'ERROR'],
      denied: ['P22', 'P23', 'P24', 'S04'],
    },
  };
}

/** Call seed only after the suite's own foundation reset. No destructive reset here. */
export function prepareLookup(env: NodeJS.ProcessEnv): LookupFixture {
  return prepareProfile(env, false);
}
export function prepareBrowserProfile(env: NodeJS.ProcessEnv): LookupFixture {
  return prepareProfile(env, true);
}
function prepareProfile(env: NodeJS.ProcessEnv, browser: boolean): LookupFixture {
  const integration = !env.PHASE6_TEST_DATABASE_URL;
  const url = assertIsolatedTarget(
    (integration ? env.TEST_DATABASE_URL : env.PHASE6_TEST_DATABASE_URL) ?? '',
    { nodeEnv: env.NODE_ENV, operationalUrl: env.DATABASE_URL },
  );
  const profile = browser ? 'browser' : integration ? 'integration' : 'functional';
  const path = env.PHASE6_MEDIA_ROOT ?? '';
  if (
    process.env.NODE_ENV !== 'test' ||
    (browser
      ? integration ||
        url !== env.E2E_TEST_DATABASE_URL ||
        !/^\/whistle_test_browser(?:_[a-z0-9_]+)?$/.test(new URL(url).pathname)
      : !new URL(url).pathname.startsWith('/whistle_test_phase6_' + profile)) ||
    !new RegExp('^\\.verification/phase-6/media-' + profile + '(?:-[a-z0-9]+)?$').test(path)
  )
    throw new Error('An isolated functional fixture target is required.');
  return new LookupFixture(
    () => prepareProfile(env, browser),
    () => ensureLookupMediaRoot(path),
    async (options) => {
      const run = await seedDatabase(url, path, browser || integration, options);
      // The owner reads through a separate connection and must see committed reports.
      try {
        if (!options?.noResults) await initializeStatistics(url, [run.seasonId]);
        return run;
      } catch (cause) {
        throw new CommittedLookupSeedError(run, cause);
      }
    },
  );
}

export type LookupSeed = Awaited<ReturnType<typeof seedDatabase>>;

/** The caller's isolated reset must use the committed identities, even on setup failure. */
export class CommittedLookupSeedError extends Error {
  constructor(
    readonly run: LookupSeed,
    cause: unknown,
  ) {
    super('Lookup sources committed but statistics setup failed. Reset the isolated fixture.', {
      cause,
    });
  }
}

class LookupFixture {
  readonly manifest = manifest();
  readonly mediaBytes = Buffer.from(pixel, 'base64');
  readonly clock = new TestClock(new Date(trustedNow));
  private readonly ready = barrier();
  private readonly resume = barrier();
  readonly writerReady = this.ready.reached;
  readonly resumeWriter = this.resume.release;
  pauseWriter() {
    this.ready.release();
    return this.resume.reached;
  }
  constructor(
    private readonly recreate: () => LookupFixture,
    readonly ensureMediaRoot: () => Promise<string>,
    readonly seed: (options?: StatisticsFixture) => ReturnType<typeof seedDatabase>,
  ) {}
  reset(ack: string): LookupFixture {
    if (ack !== 'RESET_PHASE6_ISOLATED_FIXTURES')
      throw new Error('Reset acknowledgement required.');
    return this.recreate();
  }
}
type Facts = ReturnType<typeof manifest>['facts'];

/** Attempt all compensations, preserving the original failure as the primary cause. */
export async function abortLookupSeed(
  cause: unknown,
  rollback: () => Promise<unknown>,
  cleanups: readonly (() => Promise<void>)[],
): Promise<never> {
  const errors = [cause];
  try {
    await rollback();
  } catch (error) {
    errors.push(error);
  }
  for (const cleanup of cleanups) {
    try {
      await cleanup();
    } catch (error) {
      errors.push(error);
    }
  }
  if (errors.length > 1)
    throw new AggregateError(errors, 'Lookup seed recovery was incomplete', { cause });
  throw cause;
}

type StatisticsFixture = { noResults?: boolean; lossPoints?: number; returningScorer?: boolean };
async function createTestAccounts(db: PoolClient) {
  return (
    await db.query<{
      id: string;
    }>(`INSERT INTO account(id,personnel_code,full_name,username,password_hash,must_change_password)
 SELECT gen_random_uuid(),'P6_'||n,'Synthetic','synthetic'||n,'$argon2id$v=19$m=19456,t=2,p=1$fixture$fixture',true FROM generate_series(1,2)n RETURNING id`)
  ).rows;
}
async function seedDatabase(
  url: string,
  path: string,
  createAccounts: boolean,
  options?: StatisticsFixture,
) {
  if (process.env.NODE_ENV !== 'test') throw new Error('Expected isolated test process.');
  assertIsolatedTarget(url);
  const root = resolve(__dirname, '../../..', path);
  const pool = new Pool({ connectionString: url, max: 1 });
  const cleanups: (() => Promise<void>)[] = [];
  let committing = false;
  try {
    const db = await pool.connect();
    try {
      await db.query('BEGIN');
      await db.query('LOCK TABLE season IN SHARE ROW EXCLUSIVE MODE');
      if ((await db.query('SELECT 1 FROM season LIMIT 1')).rowCount)
        throw new Error('Refusing nonempty season target');
      await ensureLookupMediaRoot(path);
      if ((await readdir(root)).length) throw new Error('Refusing nonempty media target');
      const { facts, cases } = manifest(options?.returningScorer);
      if (createAccounts) await createTestAccounts(db);
      const [actor, decider] = (
        await db.query<{ id: string }>('SELECT id FROM account ORDER BY id LIMIT 2')
      ).rows;
      if (!decider) throw new Error('Foundation reset must supply two test accounts');
      const index = (code: string) => facts.clubs.findIndex((c) => c.code === code);
      const season = await createPhase5SchemaSeason(db, actor.id, decider.id, 'P6', {
        clubCount: facts.clubs.length,
        homeGrounds: facts.clubs.map((club) => club.ground),
        includeOwnGoal: true,
        lossPoints: options?.lossPoints,
        fixtures: facts.matches.map((m) => ({
          home: index(m.home),
          away: index(m.away),
          round: m.round,
          slot: m.slot,
        })),
      });
      await db.query(
        "UPDATE season SET code='MAIN',name='MAIN',current_regulation_version_id=$2 WHERE id=$1",
        [season.seasonId, season.regulationId],
      );
      for (const s of facts.seasons) {
        if (s.code !== 'MAIN')
          await db.query(
            "INSERT INTO season(id,code,name,competition_name,start_date,end_date,state) VALUES($1,$2,$2,'Synthetic',$3::date,$3::date+180,$4)",
            [s.id, s.code, s.start, s.state === 'CLOSED' ? 'CLOSED' : 'OPEN'],
          );
      }
      await db.query('UPDATE schedule_case SET current_approved_version_id=$1 WHERE season_id=$2', [
        season.scheduleId,
        season.seasonId,
      ]);
      await db.query(
        "INSERT INTO club(id,code,name,abbreviation) VALUES($1,'P6_PENDING','Pending','P6P')",
        [cases.pendingClub.id],
      );
      await db.query('INSERT INTO club_application(id,season_id,club_id) VALUES($1,$2,$3)', [
        id(904),
        season.seasonId,
        cases.pendingClub.id,
      ]);
      await db.query(
        'INSERT INTO club_application_version(id,season_id,case_id,version_number,prepared_by,state) VALUES($1,$2,$3,1,$4,$5)',
        [id(905), season.seasonId, id(904), actor.id, cases.pendingClub.state],
      );
      await db.query(
        'INSERT INTO schedule_version(id,season_id,case_id,version_number,prepared_by,regulation_version_id) SELECT $1,season_id,case_id,2,prepared_by,regulation_version_id FROM schedule_version WHERE id=$2',
        [id(906), season.scheduleId],
      );
      await db.query(
        'INSERT INTO schedule_version_participation_basis(id,season_id,schedule_version_id,club_id,club_application_id,approved_application_version_id,home_stadium_id) SELECT gen_random_uuid(),season_id,$1,club_id,club_application_id,approved_application_version_id,home_stadium_id FROM schedule_version_participation_basis WHERE schedule_version_id=$2',
        [id(906), season.scheduleId],
      );
      await db.query(
        'INSERT INTO schedule_draft_item(id,season_id,schedule_version_id,round_number,home_club_id,away_club_id) VALUES($1,$2,$3,1,$4,$5)',
        [
          cases.unpublishedMatch.id,
          season.seasonId,
          id(906),
          season.clubs[0].clubId,
          season.clubs[2].clubId,
        ],
      );
      const players = await seedRegistry(db, season, facts, actor.id);
      if (options?.noResults) {
        // The statistics-only portrait still needs a master owner without any appearances.
        players.set('S04', id(803));
        await db.query(
          "INSERT INTO player(id,code,full_name,birth_date,nationality_code,position_code) VALUES($1,'S04','S04','1998-01-01','VN','ST')",
          [id(803)],
        );
      } else await seedMatches(db, season, facts, actor.id, decider.id, players);
      for (const asset of facts.media) {
        const club = asset.code === 'logo' ? season.clubs[index(asset.owner)].clubId : null;
        const player = club ? null : players.get(asset.owner);
        const key = asset.id + '.webp';
        await db.query(
          `INSERT INTO media_asset(id,club_id,player_id,object_key,mime_type,byte_size,width,height,checksum,stored_by,unreferenced_at,content_deleted_at)
 VALUES($1,$2,$3,$4,'image/webp',$5,1,1,$6,$7,$8,$9)`,
          [
            asset.id,
            club,
            player,
            key,
            asset.size,
            asset.checksum,
            actor.id,
            asset.deleted || !asset.current ? trustedNow : null,
            asset.deleted ? trustedNow : null,
          ],
        );
        if (asset.deleted) continue;
        const file = join(root, key);
        await publishLookupImage(file, Buffer.from(pixel, 'base64'));
        cleanups.push(() => unlink(file));
        if (asset.current)
          await db.query(
            club
              ? 'UPDATE club SET current_logo_id=$1 WHERE id=$2'
              : 'UPDATE player SET current_portrait_id=$1 WHERE id=$2',
            [asset.id, club ?? player],
          );
      }
      const reports = (
        await db.query(
          'SELECT id,official_report_version_id FROM match WHERE season_id=$1 ORDER BY id',
          [season.seasonId],
        )
      ).rows;
      committing = true;
      await db.query('COMMIT');
      return {
        ...season,
        players,
        root,
        bindings: {
          season: season.seasonId,
          clubs: Object.fromEntries(season.clubs.map((c, i) => [facts.clubs[i].code, c.clubId])),
          players: Object.fromEntries(players),
          matches: season.matches.map((m) => m.matchId),
          reports,
        },
      };
    } catch (error) {
      // A lost COMMIT response may already have made the assets current.
      if (committing) throw error;
      return await abortLookupSeed(error, () => db.query('ROLLBACK'), cleanups);
    } finally {
      db.release();
    }
  } finally {
    await pool.end();
  }
}

type ScoringProfile =
  | 'standard'
  | 'ranking'
  | 'timing'
  | 'paginated'
  | 'missingFinding'
  | 'missingSnapshot'
  | 'conflict'
  | 'transfer';
function registrationEvidence(
  profile: ScoringProfile,
  playingStart: string,
  regulationId: string,
  actor: string,
) {
  const ranking = profile === 'ranking';
  const verified = ranking ? new Date(Date.parse(playingStart) - 86400000) : null;
  // UC19 checks the receipt and training evidence omitted by read-only lookup fixtures.
  return [
    verified,
    ranking ? 'ON_TIME' : null,
    ranking ? regulationId : null,
    ranking ? 'SEASONS' : null,
    ranking ? 3 : null,
    ranking ? 'Three training seasons' : null,
    ranking ? 'P7-TRAINING' : null,
    ranking ? true : null,
    ranking ? actor : null,
  ];
}
async function seedRegistry(
  db: PoolClient,
  season: Phase5SchemaSeason,
  facts: Pick<Facts, 'clubs' | 'memberships'>,
  actor: string,
  seasonCode = 'MAIN',
  profile: ScoringProfile = 'standard',
) {
  const players = new Map<string, string>();
  const sid = season.seasonId;
  for (const [i, c] of season.clubs.entries()) {
    const club = facts.clubs[i];
    players.set('K' + club.code, c.playerId);
    await db.query('UPDATE club SET name=$2,discontinued_at=$3 WHERE id=$1', [
      c.clubId,
      club.masterName,
      club.discontinued ? trustedNow : null,
    ]);
    const snapshot = {
      id: c.clubId,
      name: club.name,
      code: club.code,
      abbreviation: c.abbreviation,
      acceptedApplicationVersionId: c.applicationVersionId,
      representativeContact: 'synthetic-private-canary',
    };
    await db.query(
      `UPDATE club_application_version v SET state='APPROVED',coach_name=$2,official_snapshot=jsonb_build_object('club',$3::jsonb,'coachName',$2::text,'homeStadium',jsonb_build_object('id',s.id,'code',s.code,'name',s.name)) FROM stadium s WHERE v.id=$1 AND v.home_stadium_id=s.id`,
      [c.applicationVersionId, club.coach, snapshot],
    );
    await db.query('UPDATE club_application SET current_accepted_version_id=$1 WHERE id=$2', [
      c.applicationVersionId,
      c.applicationId,
    ]);
    for (const r of facts.memberships.filter((m) => m.club === club.code)) {
      const keeper = r.id === c.registrationId;
      const playerId = keeper ? c.playerId : id(700 + Number(r.player.slice(1)));
      if (!players.has(r.player)) {
        await db.query(
          keeper
            ? 'UPDATE player SET full_name=$2,birth_date=$3,nationality_code=$4,position_code=$5 WHERE id=$1'
            : 'INSERT INTO player(id,code,full_name,birth_date,nationality_code,position_code) VALUES($1,$2,$2,$3,$4,$5)',
          [playerId, r.player, r.birthDate, r.nationality, r.position],
        );
        players.set(r.player, playerId);
      }
      const player = {
        id: playerId,
        code: r.player,
        fullName: r.name,
        birthDate: r.birthDate,
        nationalityCode: r.nationality,
        positionCode: r.position,
      };
      const firstScorer = i === 0 && r.shirt === 2;
      const registration = {
        caseId: r.id,
        versionId: r.versionId,
        versionNumber: 1,
        shirtNumber: r.shirt,
        playingStart: r.playingStart,
        playingEnd: r.playingEnd,
        u21Finding:
          firstScorer && profile === 'missingSnapshot'
            ? null
            : firstScorer && profile === 'conflict'
              ? !r.u21
              : r.u21,
        homegrownFinding: r.homegrownFinding,
        trainingEvidence: 'synthetic-private-canary',
      };
      if (!keeper)
        await db.query(
          'INSERT INTO player_registration(id,season_id,club_id,player_id) VALUES($1,$2,$3,$4)',
          [r.id, sid, c.clubId, playerId],
        );
      const disposition =
        r.disposition === 'VALID'
          ? 'corrected' in r
            ? 'ENDED_BY_CORRECTION'
            : 'ACTIVE'
          : r.disposition;
      await db.query(
        `INSERT INTO registration_version(id,season_id,case_id,version_number,prepared_by,state,shirt_number,playing_start,playing_end,u21_finding,homegrown_finding,playing_disposition,official_snapshot,received_at,receipt_timing_status,receipt_regulation_version_id,decision_regulation_version_id,evidence_branch,qualifying_value,evidence_summary,evidence_reference,affiliated_association_basis,verified_by,verified_at)
 VALUES($1,$2,$3,1,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$15,$16,$17,$18,$19,$20,$21,$13)`,
        [
          r.versionId,
          sid,
          r.id,
          actor,
          r.current ? 'VALID' : 'DRAFT',
          r.shirt,
          r.playingStart,
          r.playingEnd,
          firstScorer && profile === 'missingFinding' ? null : r.u21,
          r.homegrownFinding,
          r.current ? disposition : null,
          {
            player,
            registration,
            ...(profile === 'ranking' && {
              basis: { verifiedRegulationVersionId: season.regulationId },
            }),
            club: snapshot,
            season: { id: sid, code: seasonCode, name: seasonCode },
          },
          ...registrationEvidence(profile, r.playingStart, season.regulationId, actor),
        ],
      );
      if (r.current)
        await db.query(
          'UPDATE player_registration SET current_validated_version_id=$1 WHERE id=$2',
          [r.versionId, r.id],
        );
    }
  }
  return players;
}
async function seedMatches(
  db: PoolClient,
  season: Phase5SchemaSeason,
  facts: {
    memberships: Facts['memberships'];
    matches: {
      home: string;
      status: string;
      slot: string | null;
      official: {
        actual: string;
        score: string;
        goal: { own: boolean; player: string; name: string };
      } | null;
    }[];
  },
  actor: string,
  decider: string,
  players: Map<string, string>,
) {
  const own = (
    await db.query('SELECT id FROM goal_type WHERE regulation_version_id=$1 AND is_own_goal', [
      season.regulationId,
    ])
  ).rows[0].id;
  for (const [i, m] of season.matches.entries()) {
    const f = facts.matches[i];
    const kickoff =
      f.official?.actual ?? (['ENDED', 'IN_PROGRESS'].includes(f.status) ? f.slot : null);
    await db.query(
      "UPDATE match SET state=$2,actual_kickoff=$3,actual_end=CASE WHEN $2='ENDED' THEN $3::timestamptz+interval '110 minutes' END WHERE id=$1",
      [m.matchId, f.status, kickoff],
    );
    if (!f.official) continue;
    const builder = phase5ReportFixtures(db, actor, season);
    const { versionId: v } = await builder.draft(season, m);
    await builder.appearance(v, m.home);
    const away = await builder.appearance(v, m.away);
    const goal = f.official.goal;
    const { actual, score } = f.official;
    const homeGoals = Number(score.split('-')[0]);
    let appearance = away;
    if (!goal.own) {
      const r = facts.memberships.find(
        (row) =>
          row.current &&
          row.player === goal.player &&
          row.club === f.home &&
          Date.parse(row.playingStart) <= Date.parse(actual) &&
          (!row.playingEnd || Date.parse(actual) < Date.parse(row.playingEnd)),
      );
      const playerId = players.get(goal.player) ?? id(800 + i);
      const registrationId = r?.id ?? id(820 + i),
        registrationVersionId = r?.versionId ?? id(840 + i);
      if (!r) {
        players.set(goal.player, playerId);
        await db.query(
          "INSERT INTO player(id,code,full_name,birth_date,nationality_code,position_code) VALUES($1,$2,$2,'1998-01-01','VN','ST')",
          [playerId, goal.player],
        );
        await db.query(
          'INSERT INTO player_registration(id,season_id,club_id,player_id) VALUES($1,$2,$3,$4)',
          [registrationId, season.seasonId, m.home.clubId, playerId],
        );
        await db.query(
          "INSERT INTO registration_version(id,season_id,case_id,version_number,prepared_by,state,shirt_number,playing_start) VALUES($1,$2,$3,1,$4,'VALID',9,$5)",
          [registrationVersionId, season.seasonId, registrationId, actor, start],
        );
      }
      appearance = await builder.appearance(v, {
        ...m.home,
        playerId,
        registrationId,
        registrationVersionId,
      });
      await db.query(
        "UPDATE appearance SET recorded_name=$1,match_position_code='ST',shirt_number=$2 WHERE id=$3",
        [goal.name, r?.shirt ?? 9, appearance],
      );
    }
    await db.query(
      "UPDATE match_report_version SET actual_kickoff=$1,actual_end=$1::timestamptz+interval '110 minutes',regulation_version_id=$2,entered_home_score=$5,entered_away_score=0,referee_name='Synthetic',original_report_reference='P6',signature_checked_by=$3,signature_checked_at=now() WHERE id=$4",
      [kickoff, season.regulationId, actor, v, homeGoals],
    );
    await db.query(
      'INSERT INTO match_report_schedule_basis(report_version_id,match_id,reviewed_schedule_revision_id) VALUES($1,$2,$3)',
      [v, m.matchId, m.revisionId],
    );
    await db.query(
      'INSERT INTO goal_event(id,report_version_id,appearance_id,goal_type_id,main_minute,added_minute) SELECT gen_random_uuid(),$1,$2,$3,29+n,0 FROM generate_series(1,$4::int) n',
      [v, appearance, goal.own ? own : season.goalType, homeGoals],
    );
    await db.query(
      "UPDATE match_report_version SET state='PENDING',submitted_at=now() WHERE id=$1",
      [v],
    );
    await confirmPhase5Report(db, v, decider);
    await db.query('UPDATE match SET official_report_version_id=$1 WHERE id=$2', [v, m.matchId]);
    if (i === 0)
      await db.query(
        'INSERT INTO season_result_freeze(season_id,first_official_report_version_id,first_confirmed_at,ranking_regulation_version_id) SELECT season_id,id,decided_at,$1 FROM match_report_version WHERE id=$2',
        [season.regulationId, v],
      );
  }
}
/** Shared relational round robin for isolated lookup and reporting tests. */
export async function seedLeague(
  db: PoolClient,
  actor: string,
  decider: string,
  plan: ReturnType<typeof loadSeasons>[number],
  offset: number,
  label: string,
  officialCount = plan.fixtures.length,
  postponed = false,
  firstScore = '1-0',
  clubCount = 20,
  scoringProfile: ScoringProfile = 'standard',
) {
  const { year, code } = plan;
  const playerCode = (index: number, shirt: number) =>
    'P' + (10000 + (offset * 20 + index) * plan.roster.length + shirt);
  const season = await createPhase5SchemaSeason(db, actor, decider, label, {
    ...plan.regulation,
    clubCount,
    homeGrounds: Array.from({ length: clubCount }, (_, i) => 'Ground ' + label + '-' + i),
    fixtures: plan.fixtures,
    loadYear: year,
    keeperCodes: Array.from({ length: clubCount }, (_, i) => playerCode(i, 1)),
    includeOwnGoal: true,
  });
  await db.query(
    'UPDATE season SET code=$2,name=$2,start_date=$3,end_date=$4,current_regulation_version_id=$5 WHERE id=$1',
    [season.seasonId, code, year + '-08-01', year + 1 + '-05-31', season.regulationId],
  );
  await db.query('UPDATE schedule_case SET current_approved_version_id=$1 WHERE season_id=$2', [
    season.scheduleId,
    season.seasonId,
  ]);
  const clubs = season.clubs.map((c, i) => ({
    id: c.clubId,
    code: 'P5_' + label + i,
    name: c.name,
    masterName: c.name,
    discontinued: false,
    coach: 'Coach ' + label + i,
    ground: 'Ground ' + label + '-' + i,
  }));
  const memberships = season.clubs.flatMap((c, i) =>
    plan.roster.map(({ shirt, u21, homegrown }) => {
      const player = playerCode(i, shirt);
      return {
        ...registration(shirt, scoringProfile === 'ranking' || homegrown, u21),
        player,
        code: player,
        name: scoringProfile === 'paginated' && shirt === 3 ? '=Nguyễn ' + player : player,
        club: clubs[i].code,
        id: shirt === 1 ? c.registrationId : randomUUID(),
        versionId: shirt === 1 ? c.registrationVersionId : randomUUID(),
        birthDate: year - (u21 ? 18 : 26) + '-02-03',
        playingStart: year + '-08-01T00:00:00Z',
        playingEnd: year + 1 + '-06-01T00:00:00Z',
        position: shirt === 1 ? 'GK' : 'ST',
      };
    }),
  );
  if (scoringProfile === 'transfer') {
    const scorer = memberships[1];
    const moved = year + '-09-01T00:00:00Z';
    memberships.push({
      ...scorer,
      id: randomUUID(),
      versionId: randomUUID(),
      club: clubs[2].code,
      shirt: 9,
      playingStart: moved,
    });
    scorer.playingEnd = moved;
  }
  const players = await seedRegistry(
    db,
    season,
    { clubs, memberships },
    actor,
    code,
    scoringProfile,
  );
  const hosts = new Set<number>();
  const matches = plan.fixtures.map(({ home, away, slot }, index) => {
    const firstHome = scoringProfile === 'paginated' && !hosts.has(home);
    hosts.add(home);
    const scorer = memberships[home * plan.roster.length + (firstHome ? 2 : 1)];
    return {
      home: clubs[home].code,
      status:
        index < officialCount
          ? 'ENDED'
          : postponed && index === officialCount
            ? 'POSTPONED'
            : 'NOT_STARTED',
      slot,
      official:
        index >= officialCount
          ? null
          : {
              actual: slot,
              // HQ-04: each lower-index host adds one goal against each higher index.
              score:
                scoringProfile === 'timing'
                  ? home < away
                    ? '2-0'
                    : '1-0'
                  : index === 0
                    ? firstScore
                    : '1-0',
              goal: { own: false, player: scorer.player, name: scorer.name },
            },
    };
  });
  await seedMatches(db, season, { memberships, matches }, actor, decider, players);
  const roster = memberships.map((m) => ({
    id: players.get(m.player)!,
    code: m.player,
    club: m.club,
    shirt: m.shirt,
  }));

  return { code, clubs, season, roster };
}
export async function seedCampaign(
  url: string,
  path: string,
  profile: 'functional' | 'full' | 'historical',
) {
  assertIsolatedTarget(url);
  const base = manifest();
  if (profile === 'functional') {
    const run = await seedDatabase(url, path, true);
    return { ...base, bindings: run.bindings };
  }
  const root = await ensureLookupMediaRoot(path);
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = await pool.connect();
  const cleanups: (() => Promise<void>)[] = [];
  let committing = false;
  const seasons = loadSeasons(profile);
  const bindings = [];
  const media = [];
  const bytes = Buffer.from(pixel, 'base64');
  const checksum = createHash('sha256').update(bytes).digest('hex');
  try {
    await db.query('BEGIN');
    const [actor, decider] = await createTestAccounts(db);
    for (const [offset, plan] of seasons.entries()) {
      const { code, clubs, season, roster } = await seedLeague(
        db,
        actor.id,
        decider.id,
        plan,
        offset,
        'L' + offset,
      );
      for (const owner of [
        ...clubs.map((c) => ({ id: c.id, kind: 'logo' })),
        ...roster.filter((p) => p.shirt <= 15).map((p) => ({ id: p.id, kind: 'portrait' })),
      ]) {
        const asset = randomUUID(),
          key = asset + '.webp',
          logo = owner.kind === 'logo';
        await db.query(
          "INSERT INTO media_asset(id,club_id,player_id,object_key,mime_type,byte_size,width,height,checksum,stored_by) VALUES($1,$2,$3,$4,'image/webp',$5,1,1,$6,$7)",
          [
            asset,
            logo ? owner.id : null,
            logo ? null : owner.id,
            key,
            bytes.length,
            checksum,
            actor.id,
          ],
        );
        await db.query(
          logo
            ? 'UPDATE club SET current_logo_id=$1 WHERE id=$2'
            : 'UPDATE player SET current_portrait_id=$1 WHERE id=$2',
          [asset, owner.id],
        );
        const file = join(root, key);
        await publishLookupImage(file, bytes);
        cleanups.push(() => unlink(file));
        media.push({ id: asset, owner, checksum, season: code });
      }
      const ids = season.matches.map((m) => m.matchId);
      bindings.push({
        code,
        season: season.seasonId,
        regulation: season.regulationId,
        clubs,
        players: roster,
        matches: ids,
        workload: workload(season.seasonId, plan, clubs, roster, ids),
      });
    }
    committing = true;
    await db.query('COMMIT');
  } catch (error) {
    if (committing) throw error;
    return await abortLookupSeed(error, () => db.query('ROLLBACK'), cleanups);
  } finally {
    db.release();
    await pool.end();
  }
  const n = seasons.length;
  return {
    profile,
    seed: 'synthetic-load-v1',
    trustedNow,
    clockMode: 'TestClock',
    sourceRevision: base.sourceRevision,
    runtime: base.runtime,
    regulation: { ...base.regulation, squadLimit: 25, nonHomegrownLimit: 17, u21PerClub: 5 },
    counts: {
      seasons: n,
      clubs: 20 * n,
      profiles: 600 * n,
      memberships: 600 * n,
      rounds: 38 * n,
      matches: 380 * n,
      official: 380 * n,
      logos: 20 * n,
      portraits: 300 * n,
    },
    mediaProvenance: base.mediaProvenance,
    media,
    bindings,
    facts: seasons,
    factsDigest: createHash('sha256').update(JSON.stringify(seasons)).digest('hex'),
  };
}
export async function initializeStatistics(url: string, seasons: string[]) {
  assertIsolatedTarget(url);
  const database = new DatabaseService(url, new TestClock(new Date(trustedNow)));
  try {
    for (const sid of seasons) await prepareInitialStatistics(database, sid);
  } finally {
    await database.close();
  }
}
