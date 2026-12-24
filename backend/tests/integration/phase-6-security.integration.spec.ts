import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../src/app.module';

import { LocalMediaStore } from '../../src/media/local-media.store';
import { DatabaseService } from '../../src/platform/database.service';
import { SafeErrorFilter } from '../../src/platform/error.filter';
import { ResponseEnvelopeInterceptor } from '../../src/platform/response-envelope.interceptor';
import { expectedLookup } from '../fixtures/phase-6-expected-results';
import {
  lookupSuite,
  viewerCookie,
  snapshotLookup,
  useLookupFixture,
} from './phase-6-integration-fixture';

const base = '/api/v1/public';
const probe = 'synthetic-private-canary';

// The contract allows different fields on club labels, references and full profiles.
// Arrays use the shape of one item. Null is permitted for optional references.
type Fields = { [key: string]: Fields | true };
function checkFields(value: unknown, fields: Fields) {
  if (value === null) return;
  if (Array.isArray(value)) {
    for (const item of value) checkFields(item, fields);
    return;
  }
  if (typeof value !== 'object') throw new Error('Expected a public record');
  for (const [key, child] of Object.entries(value)) {
    if (!Object.hasOwn(fields, key)) throw new Error('Unexpected public field: ' + key);
    const field = fields[key];
    if (field !== true) checkFields(child, field);
    else if (child !== null && typeof child === 'object') throw new Error('Nested value: ' + key);
  }
}
const ground = { id: true, name: true } as const;
const label = { ...ground, abbreviation: true } as const;
const image = { id: true, seasonId: true, url: true, width: true, height: true } as const;
const club = { ...label, logo: image } as const;
const context = { club: label, fullName: true, playingStart: true, playingEnd: true } as const;
const choice = { code: true, label: true } as const;
const person = { fullName: true, birthDate: true, nationality: choice, position: choice } as const;
const playerFields: Fields = {
  id: true,
  representative: person,
  portrait: image,
  matchedNameContexts: context,
  seasonGoals: true,
  memberships: {
    ...context,
    ...person,
    status: true,
    shirtNumber: true,
    registrationCategory: { u21: true },
  },
  clubContributions: { club: label, goals: true },
};
const matchFields: Fields = {
  id: true,
  roundNumber: true,
  homeClub: club,
  awayClub: club,
  state: true,
  scheduledAt: true,
  stadium: ground,
  previousSchedule: { scheduledAt: true, stadium: ground },
  officialResult: { homeScore: true, awayScore: true, actualKickoff: true, actualEnd: true },
};

function record(test: string, response: request.Response) {
  const { requestId } = response.body;
  expect(requestId).toMatch(
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
  );
  expect(response.headers['cache-control']).toBe('no-store');
  expect(response.text).not.toContain(probe);
  if (response.status >= 400) {
    expect(response.body).toEqual({
      error: { code: expect.stringMatching(/^[A-Z_]+$/), message: expect.any(String) },
      requestId,
    });
  }
  console.info({ test, status: response.status, requestId });
}

lookupSuite('PHASE 6 direct HTTP privacy', () => {
  const fixture = useLookupFixture();
  let app: import('@nestjs/common').INestApplication;
  let http: ReturnType<typeof request>;
  let season: string;
  beforeEach(async () => {
    const run = await fixture.seed();
    season = base + '/seasons/' + run.seasonId;
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DatabaseService)
      .useValue(fixture.db)
      .overrideProvider(LocalMediaStore)
      .useValue(new LocalMediaStore(run.root, 'local'))
      .compile();
    app = module.createNestApplication();
    app.useGlobalFilters(new SafeErrorFilter());
    app.useGlobalInterceptors(new ResponseEnvelopeInterceptor());
    await app.init();
    http = request(app.getHttpServer());
  });
  afterEach(async () => {
    await app?.close();
  });

  it('U01–U10 retains management authority and hides unqualified objects like absent objects', async () => {
    const cookie = await viewerCookie(fixture);
    const { players } = fixture.committed!.bindings;
    const { cases, facts } = fixture.manifest;
    const portrait = (code: string) => facts.media.find((item) => item.code === code)!.id;
    const before = await fixture.db.client.$transaction(snapshotLookup);
    record('U01', await http.get('/api/v1/accounts').expect(401));
    record('U02', await http.get('/api/v1/accounts').set('Cookie', cookie).expect(403));
    for (const [test, path, id] of [
      ['U03', base + '/seasons/' + facts.seasons[0].id + '/players/', players.P01],
      ['U04', season + '/players/', players.P23],
      ['U05', season + '/players/', players.S04],
      ['U06', season + '/media/', portrait('statisticsOnly')],
      ['U06', season + '/media/', portrait('erroneous')],
      ['U07', season + '/media/', portrait('old')],
      ['U08', season + '/media/', portrait('deleted')],
      ['U09', season + '/clubs/', cases.pendingClub.id],
      ['U10', base + '/matches/', cases.unpublishedMatch.id],
    ]) {
      const absent = await http.get(path + randomUUID()).expect(404);
      expect(absent.body.error.code).toBe('NOT_FOUND');
      for (const signed of [false, true]) {
        const attempt = http.get(path + id);
        if (signed) attempt.set('Cookie', cookie);
        const response = await attempt.expect(404);
        record(test + (signed ? '-signed' : '-anonymous'), response);
        expect(response.body.error).toEqual(absent.body.error);
      }
    }
    expect(await fixture.db.client.$transaction(snapshotLookup)).toEqual(before);
  }, 60000);

  it('U12 rejects unsupported methods and malformed or unknown queries without writing', async () => {
    const before = await fixture.db.client.$transaction(snapshotLookup);
    for (const suffix of ['?export=' + probe, '?page=1&page=2', '?page=2']) {
      record('U12', await http.get(season + '/players' + suffix).expect(400));
    }
    await http
      .head(season + '/players')
      .expect(405)
      .expect('Allow', 'GET');
    record(
      'U12',
      await http
        .post(season + '/players')
        .send({ name: probe })
        .expect(405)
        .expect('Allow', 'GET'),
    );
    expect(await fixture.db.client.$transaction(snapshotLookup)).toEqual(before);
  }, 60000);

  it('U11 exposes the same scoped facts, counts and nested fields with or without a session', async () => {
    const cookie = await viewerCookie(fixture);
    // A session touch must be distinguishable from the creation timestamp.
    fixture.clock.set(new Date((await fixture.clock.now()).getTime() + 1000));
    const { players, clubs, matches } = fixture.committed!.bindings;
    const db = fixture.db.client;
    const before = await db.$transaction(snapshotLookup);
    const clubFields: Fields = {
      ...club,
      coach: true,
      homeGround: ground,
      seasonalRegisteredPlayerCount: true,
    };
    const checks: [string, Fields?, number?][] = [
      [base + '/seasons'],
      [season],
      [season + '/dashboard'],
      [season + '/schedule', matchFields, expectedLookup.dashboard.published],
      [season + '/matches', matchFields, expectedLookup.dashboard.published],
      [base + '/matches/' + matches[0], matchFields],
      [season + '/clubs', clubFields, 8],
      [season + '/clubs/' + clubs.A, clubFields],
      [season + '/players?pageSize=100', playerFields, expectedLookup.distinctPlayers],
      [season + '/players/' + players.P01, playerFields],
      [season + '/standings'],
      [season + '/player-statistics'],
      [season + '/player-statistics?kind=cleanSheets'],
    ];
    for (const [path, fields, total] of checks) {
      const anon = await http.get(path).expect(200);
      const signed = await http.get(path).set('Cookie', cookie).expect(200);
      record('U11-anonymous', anon);
      record('U11-signed', signed);
      expect(signed.body.data).toEqual(anon.body.data);
      expect(signed.body.meta).toEqual(anon.body.meta);
      expect(anon.text).not.toMatch(
        /homegrown|evidence|contact|finding|snapshot|reportId|versionId|objectKey|checksum|password|preparedBy|approvedBy|https?:\/\//i,
      );
      if (fields) checkFields(anon.body.data, fields);
      if (total !== undefined) expect(anon.body.meta.total).toBe(total);
      if (path.endsWith('/player-statistics')) {
        expect(anon.body.data).toContainEqual(
          expect.objectContaining({
            id: players.S04,
            profileAvailable: false,
            portrait: null,
            goals: 1,
          }),
        );
      }
    }
    for (const [collection, terms] of [
      ['players', [probe, 'P23', 'S04', 'P24', 'P22', 'Tên cũ']],
      ['clubs', [probe, 'Pending', 'Renamed']],
    ] as const) {
      for (const q of terms) {
        const result = await http
          .get(season + '/' + collection)
          .query({ q })
          .expect(200);
        expect(result.body).toMatchObject({ data: [], meta: { total: 0 } });
      }
    }
    const url = season + '/media/' + fixture.manifest.facts.media[1].id;
    for (const signed of [false, true]) {
      const attempt = http.get(url);
      if (signed) attempt.set('Cookie', cookie);
      const response = await attempt.expect(200);
      expect(response.body).toEqual(fixture.mediaBytes);
      expect(response.headers['cache-control']).toBe('no-store');
    }
    expect(await db.$transaction(snapshotLookup)).toEqual(before);
  }, 60000);
});
