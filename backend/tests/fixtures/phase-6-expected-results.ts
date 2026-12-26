/** Worked examples, keyed by synthetic source code. Never derive these from lookup helpers. */
export const expectedLookup = {
  discovery: {
    beforeMidnight: 'MAIN',
    atMidnight: 'NEXT-A',
    futureOnly: 'NEXT-A',
    empty: [],
    explicitClosed: 'H001',
  },
  rosters: {
    A: [
      'P01',
      'P02',
      'P03',
      'P04',
      'P05',
      'P06',
      'P07',
      'P08',
      'P09',
      'P10',
      'P11',
      'P12',
      'P13',
      'P14',
      'P15',
      'P16',
      'P17',
      'P18',
      'P19',
      'P20',
      'P21',
    ],
    B: ['P01'],
    C: [],
    D: [],
    E: [],
    F: [],
    G: [],
    H: [],
  },
  distinctPlayers: 21,
  representatives: {
    beforeTransfer: 'A1',
    atTransfer: 'B1',
    afterTransfer: 'B1',
    return: 'A2',
    ended: 'P03',
    future: 'P02',
  },
  search: {
    clubANameB: ['P01'],
    literalPercentUnderscore: ['P01'],
    unaccented: [],
    superseded: [],
  },
  categories: { A1: { u21: true }, P02: { u21: true }, P03: { u21: true }, P04: { u21: false } },
  scores: ['1-0', '1-0', '1-0', '1-0', '1-0', '1-0'],
  // A and B beat H and G. C/F and D/E each split their two meetings.
  standings: [
    {
      clubs: ['A', 'B'],
      rank: 1,
      played: 1,
      wins: 1,
      draws: 0,
      losses: 0,
      for: 1,
      against: 0,
      difference: 1,
      points: 3,
    },
    {
      clubs: ['C', 'D', 'E', 'F'],
      rank: 3,
      played: 2,
      wins: 1,
      draws: 0,
      losses: 1,
      for: 1,
      against: 1,
      difference: 0,
      points: 3,
    },
    {
      clubs: ['G', 'H'],
      rank: 7,
      played: 1,
      wins: 0,
      draws: 0,
      losses: 1,
      for: 0,
      against: 1,
      difference: -1,
      points: 0,
    },
  ],
  goals: { P01: 2, S04: 1, S05: 1, S06: 1 },
  contributions: { P01: { A: 1, B: 1 } },
  cleanSheets: { KA: 1, KB: 1, KC: 1, KD: 1, KE: 1, KF: 1 },
  omittedKeepers: 1,
  dashboard: {
    published: 21,
    official: 6,
    notStarted: 12,
    postponed: 1,
    inProgress: 1,
    endedUnofficial: 1,
    unplayed: 13,
    upcoming: [10, 11, 12, 13, 14],
    recent: [6, 5, 4, 3, 2],
  },
  noResults: { sharedRank: 1, points: 0, leaders: [] },
  media: {
    allowed: ['logo', 'portrait'],
    denied: ['old', 'deleted', 'erroneous', 'statisticsOnly'],
    unavailable: ['badSize', 'badChecksum'],
  },
  traversal: {
    first: 20,
    last: 1,
    shrink: 409,
    missingBasis: 400,
    privateDraftResets: false,
    equalReplacementResets: true,
  },
  failures: { absent: 404, corrupt: 503, invalid: 400 },
} as const;
/** Circle schedule. Each club hosts every opponent once, winning 1–0 at home. */
export function loadSeasons(profile: 'full' | 'historical') {
  return Array.from({ length: profile === 'full' ? 1 : 10 }, (_, offset) => {
    const year = 2026 - offset;
    const rotation = Array.from({ length: 20 }, (_, i) => i);
    const fixtures = [];
    for (let round = 1; round <= 38; round++) {
      for (let pair = 0; pair < 10; pair++) {
        const a = rotation[pair],
          b = rotation[19 - pair];
        const reverse = round > 19 !== (pair % 2 === 0);
        fixtures.push({
          round,
          home: reverse ? b : a,
          away: reverse ? a : b,
          slot: new Date(Date.UTC(year, 7, 9 + 7 * (round - 1), 10, pair)).toISOString(),
        });
      }
      rotation.splice(1, 0, rotation.pop()!);
    }
    const window = (from: string, to: string) => ({
      opensAt: from + '-01T00:00:00+07:00',
      closesAt: to + '-01T00:00:00+07:00',
    });
    const regulation = {
      qualificationCount: 4,
      relegationCount: 3,
      clubWindow: window(year + '-06', year + '-08'),
      registrationWindow: window(year + '-06', year + '-09'),
      winterWindow: window(year + 1 + '-01', year + 1 + '-02'),
      cutoff: year - 21 + '-01-01',
      plannedMinutes: 120,
      preparationMinutes: 30,
      releaseMinutes: 30,
      homegrown: { seasons: 3, months: 36, ages: [15, 21] },
    };
    return {
      code: 'EPL-TEST-' + year,
      year,
      regulation,
      fixtures,
      roster: Array.from({ length: 30 }, (_, i) => ({
        shirt: i + 1,
        u21: i >= 25,
        homegrown: i >= 25 ? null : i < 8,
      })),
      expected: {
        played: 38,
        won: 19,
        lost: 19,
        points: 57,
        goalsFor: 19,
        goalsAgainst: 19,
        rank: 1,
        registered: 30,
      },
    };
  });
}
/** Request samples come from schedule/roster inputs before any HTTP reads. */
export function workload(
  seasonId: string,
  plan: ReturnType<typeof loadSeasons>[number],
  clubs: { id: string; name: string }[],
  players: { id: string; code: string }[],
  matches: string[],
) {
  const root = '/api/v1/public/seasons/' + seasonId;
  const club = clubs[0],
    player = players[0],
    first = plan.fixtures[0];
  const page = (
    group: string,
    resource: string,
    pageSize: number,
    page: number,
    total: number,
    sort: string,
    sample: object,
  ) => ({
    group,
    path: root + '/' + resource,
    query: { sort, pageSize, page },
    requiresReadBasis: page > 1,
    expected: { total, ...sample },
  });
  const scheduledFrom = new Date(first.slot.slice(0, 10) + 'T00:00:00+07:00').toISOString();
  const scheduledBefore = new Date(Date.parse(scheduledFrom) + 86400000).toISOString();
  const scheduleSample = {
    roundNumber: 1,
    homeClubId: clubs[first.home].id,
    awayClubId: clubs[first.away].id,
    matchId: matches[0],
  };
  // Each club hosts at most once per round, so the home UUID resolves every tie.
  const pairings = plan.fixtures
    .map((m, index) => ({
      roundNumber: m.round,
      homeClubId: clubs[m.home].id,
      awayClubId: clubs[m.away].id,
      matchId: matches[index],
    }))
    .sort((a, b) => a.roundNumber - b.roundNumber || a.homeClubId.localeCompare(b.homeClubId));
  const list = (group: string, resource: string) =>
    [1, 2].map((n) =>
      page(group, resource, 20, n, 380, 'roundAsc', {
        ...pairings[(n - 1) * 20],
      }),
    );
  const ordered = [...clubs].sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  return [
    ...[1, 2].map((n) =>
      page('club', 'clubs', 5, n, 20, 'nameAsc', { id: ordered[(n - 1) * 5].id, registered: 30 }),
    ),
    {
      group: 'club',
      path: root + '/clubs',
      query: { q: club.name },
      expected: { total: 1, id: club.id },
    },
    { group: 'club', path: root + '/clubs/' + club.id, expected: { ...club, registered: 30 } },
    ...[1, 2].map((n) =>
      page('player', 'players', 20, n, players.length, 'nameAsc', players[(n - 1) * 20]),
    ),
    {
      group: 'player',
      path: root + '/players',
      query: { clubId: club.id, q: player.code },
      expected: { total: 1, id: player.id },
    },
    {
      group: 'player',
      path: root + '/players/' + player.id,
      expected: { id: player.id, fullName: player.code },
    },
    ...list('schedule', 'schedule'),
    {
      group: 'schedule',
      path: root + '/schedule',
      query: { roundNumber: 1, clubId: scheduleSample.awayClubId },
      expected: { total: 1, ...scheduleSample },
    },
    {
      group: 'schedule',
      path: root + '/schedule',
      query: { scheduledFrom, scheduledBefore },
      expected: { total: 10, ...pairings[0] },
    },
    ...list('result', 'matches'),
    {
      group: 'result',
      path: root + '/matches',
      query: { roundNumber: 1 },
      expected: { total: 10, ...pairings[0] },
    },
    {
      group: 'result',
      path: '/api/v1/public/matches/' + matches[0],
      query: { seasonId },
      expected: { ...scheduleSample, homeScore: 1, awayScore: 0 },
    },
    ...[1, 2, 3, 1].map((n, i) =>
      page('standings', 'standings', i === 3 ? 20 : 5, n, 20, 'rankAsc', plan.expected),
    ),
  ];
}
