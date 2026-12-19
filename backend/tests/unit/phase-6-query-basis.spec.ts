import { ApplicationError } from '../../src/platform/application-error';
import { parsePublicList } from '../../src/public-queries/public-query.dto';
import { publicPage } from '../../src/public-queries/public-page-basis';
const a = 'aaaaaaaa-1111-4111-8111-111111111111',
  b = 'bbbbbbbb-1111-4111-8111-111111111111';
const scope = { collection: 'players', seasonId: a } as const;
const query = parsePublicList('players', { pageSize: '1' });
const club = { id: a, name: 'A', abbreviation: 'A' };
const representative = {
  fullName: 'A',
  birthDate: '2000-02-01',
  nationality: { code: 'VN', label: 'Việt Nam' },
  position: { code: 'GK' as const, label: 'Thủ môn' },
};
const early = {
  ...representative,
  club,
  playingStart: '2026-01-01T00:00:00Z',
  playingEnd: null,
  status: 'active' as const,
  shirtNumber: 1,
  registrationId: a,
  currentVersionId: b,
  registrationCategory: { u21: true, homegrownFinding: null },
  homegrownFinding: false,
};
const rows = [a, b].map((id) => ({
  id,
  representative,
  memberships: [early],
  matchedNameContexts: [],
  seasonGoals: 0,
  clubContributions: [],
  portrait: null,
}));
const sources = [
  { ownerId: a, currentId: b },
  { ownerId: b, currentId: a },
];
const page = publicPage(scope, query, () => ({ rows, sources }));
const token = page.meta.readBasis;
it('uses the entire ordered population and current pointers, never clocks or drafts', () => {
  expect(page.data.map((row) => row.id)).toEqual([a]);
  expect(token).toMatch(/^v1\.[0-9a-f]{64}$/);
  const next = publicPage(scope, { ...query, page: 2, readBasis: token }, () => ({
    rows,
    sources: [...sources].reverse(),
    draft: 3,
    asOf: 'later',
  }));
  expect(next.data.map((row) => row.id)).toEqual([b]);
  expect(next.meta.readBasis).toBe(token);
  for (const change of [
    { rows: [...rows].reverse(), sources },
    { rows: [rows[0], { ...rows[1], seasonGoals: 1 }], sources },
    { rows, sources: [sources[0]] },
    { rows, sources: [{ ownerId: a, currentId: a }, sources[1]] },
  ]) {
    expect(publicPage(scope, query, () => change).meta.readBasis).not.toBe(token);
  }
  expect(
    publicPage(scope, { ...query, q: 'a' }, () => ({ rows, sources })).meta.readBasis,
  ).not.toBe(token);
});
it('checks source integrity, mismatch, then page bounds including shrink to zero', () => {
  const later = { ...query, page: 3, readBasis: token };
  expect(() =>
    publicPage(scope, later, () => {
      throw new ApplicationError(503, 'DEPENDENCY_UNAVAILABLE', 'source');
    }),
  ).toThrow(expect.objectContaining({ status: 503 }));
  expect(() => publicPage(scope, later, () => ({ rows: [], sources: [] }))).toThrow(
    expect.objectContaining({ status: 409, code: 'BASIS_CHANGED', details: undefined }),
  );
  expect(() => publicPage(scope, later, () => ({ rows, sources }))).toThrow(
    expect.objectContaining({ status: 400 }),
  );
});
it('changes discovery on a semantic midnight only', () => {
  const discover = (defaultSeasonId: string) =>
    publicPage({ collection: 'seasons' }, parsePublicList('seasons', {}), () => ({
      defaultSeasonId,
      rows: [a, b].map((id) => ({
        id,
        name: 'Season',
        competitionName: 'League',
        startDate: '2026-01-01',
        endDate: '2026-12-31',
        state: 'OPEN' as const,
      })),
      sources: [],
    }));
  expect(discover(a).meta.defaultSeasonId).toBe(a);
  expect(discover(a).meta.readBasis).not.toBe(discover(b).meta.readBasis);
  expect(
    publicPage(scope, query, () => ({ defaultSeasonId: b, rows, sources })).meta.readBasis,
  ).toBe(token);
});
it('orders nested sets before hashing and strips private ties', () => {
  const late = { ...early, playingStart: '2026-02-01T00:00:00Z' };
  const name = { club, fullName: 'A', playingStart: early.playingStart, playingEnd: null };
  const finite = { ...name, playingEnd: late.playingStart };
  const first = { club, fullName: '\uE000' },
    last = { club, fullName: '😀' };
  const contributions = [
    { club: { ...club, id: b }, goals: 1, cleanSheets: 0 },
    { club, goals: 2, cleanSheets: 1 },
  ];
  const item = {
    ...rows[0],
    memberships: [late, early],
    matchedNameContexts: [name, finite],
    clubContributions: contributions,
  };
  const run = (row: typeof item) => publicPage(scope, query, () => ({ rows: [row], sources }));
  const result = run(item);
  expect(result.data[0]).toMatchObject({
    memberships: [{ playingStart: early.playingStart }, { playingStart: late.playingStart }],
    matchedNameContexts: [finite, name],
    clubContributions: [{ club }, { club: { id: b } }],
  });
  expect(JSON.stringify(result)).not.toMatch(/registrationId|currentVersionId|homegrown/);
  expect(
    run({
      ...item,
      memberships: [early, late],
      matchedNameContexts: [finite, name],
      clubContributions: [...contributions].reverse(),
    }),
  ).toEqual(result);
  const stats = (contexts: (typeof first)[]) =>
    publicPage(
      { collection: 'player-statistics', seasonId: a },
      parsePublicList('player-statistics', {}),
      () => ({
        rows: [
          {
            id: a,
            officialDescriptionContexts: contexts,
            goals: 3,
            cleanSheets: 1,
            clubContributions: contributions,
            profileAvailable: false,
            portrait: null,
          },
        ],
        sources,
      }),
    );
  expect(stats([last, first]).data[0].officialDescriptionContexts).toEqual([first, last]);
  const official = { ...first, club: { ...club, logo: null } };
  expect(stats([official]).data[0].officialDescriptionContexts).toEqual([first]);
  expect(stats([last, first])).toEqual(stats([first, last]));
});
it('keeps private source fields out of both the payload and the traversal', () => {
  const dirty = rows.map((row) => ({ ...row, reportVersionId: b, contact: 'private' }));
  expect(publicPage(scope, query, () => ({ rows: dirty, sources }))).toEqual(page);
});

it('traverses 21 results exactly once and resets on a membership boundary beyond page one', () => {
  const population = Array.from({ length: 21 }, (_, index) => ({
    ...rows[0],
    id: a.slice(0, -2) + index.toString(16).padStart(2, '0'),
  }));
  const first = publicPage(scope, parsePublicList('players', {}), () => ({
    rows: population,
    sources,
  }));
  expect(first.meta.total).toBe(21);
  const later = parsePublicList('players', { page: '2', readBasis: first.meta.readBasis });
  const second = publicPage(scope, later, () => ({ rows: population, sources }));
  expect([...first.data, ...second.data].map((row) => row.id)).toEqual(
    population.map((row) => row.id),
  );
  const changed = [
    ...population.slice(0, 20),
    {
      ...population[20],
      memberships: [{ ...early, status: 'ended' as const }],
    },
  ];
  expect(() => publicPage(scope, later, () => ({ rows: changed, sources }))).toThrow(
    expect.objectContaining({ code: 'BASIS_CHANGED' }),
  );
});

it('rejects corrupt required public labels even on an unseen page before token comparison', () => {
  const corrupt = { ...rows[1], representative: { ...representative, fullName: ' ' } };
  expect(() =>
    publicPage(scope, { ...query, readBasis: token }, () => ({
      rows: [rows[0], corrupt],
      sources,
    })),
  ).toThrow(expect.objectContaining({ status: 503, code: 'DEPENDENCY_UNAVAILABLE' }));
});

it.each(['matches', 'schedule'] as const)(
  'preserves qualified and null logos in %s and its basis',
  (collection) => {
    const logo = {
      id: b,
      seasonId: a,
      url: `/api/v1/public/seasons/${a}/media/${b}`,
      width: 64,
      height: 64,
    };
    const read = (media: typeof logo | null) => {
      const row = {
        id: a,
        roundNumber: 1,
        homeClub: { ...club, logo: media },
        awayClub: { ...club, id: b, logo: null },
        state: 'NOT_STARTED' as const,
        scheduledAt: null,
        stadium: null,
        officialResult: null,
      };
      return publicPage({ collection, seasonId: a }, parsePublicList(collection, {}), () => ({
        rows: [row],
        sources,
      }));
    };
    const asset = { ...logo, storageKey: 'private' };
    const page = read(asset);
    expect(page.data[0].homeClub).toEqual({ ...club, logo });
    expect(page.data[0].awayClub).toEqual({ ...club, id: b, logo: null });
    expect(page.meta.readBasis).not.toBe(read(null).meta.readBasis);
    expect(() =>
      read({ ...logo, seasonId: b, url: `/api/v1/public/seasons/${b}/media/${b}` }),
    ).toThrow(expect.objectContaining({ code: 'DEPENDENCY_UNAVAILABLE' }));
  },
);
