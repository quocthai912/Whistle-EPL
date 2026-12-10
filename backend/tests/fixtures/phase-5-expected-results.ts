/**
 * Independent D090 calculation inputs/oracles for T003. No production imports.
 * Sources: specs/005-phase-5-results-statistics/verification.md and
 * context/phase-5-readiness.md#manual-expected-result-scenarios.
 * Symbolic identities are mapped to UUID-v4 by later report builders, not stored as DB IDs.
 * These inputs do not prove real approvals, registration validity or browser workflows.
 */
export const PHASE5_CALCULATION_RULES = {
  winPoints: 3,
  drawPoints: 1,
  lossPoints: 0,
  rankingPriority: ['POINTS', 'GOAL_DIFFERENCE', 'GOALS_FOR'],
  qualificationCount: 0,
  relegationCount: 1,
  allScheduledMatchesOfficial: true,
  playoffResults: [],
} as const;

export type ExpectedClubRow = {
  club: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
  rank: number;
};

export type CalculationMatch = {
  id: string;
  home: string;
  away: string;
  homeScore: number;
  awayScore: number;
};

export const OWN_GOAL_ORACLE = {
  rules: {
    ...PHASE5_CALCULATION_RULES,
    qualificationCount: 0,
    relegationCount: 0,
    allScheduledMatchesOfficial: false,
  },
  match: { id: 'A-B', home: 'A', away: 'B', homeScore: 2, awayScore: 0 },
  appearances: [
    { id: 'A-GK', player: 'keeper-A', club: 'A', matchPosition: 'GOALKEEPER', shirtNumber: 1 },
    { id: 'A-FW', player: 'scorer-A', club: 'A', matchPosition: 'FORWARD', shirtNumber: 9 },
    { id: 'B-GK', player: 'keeper-B', club: 'B', matchPosition: 'GOALKEEPER', shirtNumber: 1 },
    { id: 'B-DF', player: 'defender-B', club: 'B', matchPosition: 'DEFENDER', shirtNumber: 5 },
  ],
  goals: [
    { id: 'ordinary-1', appearance: 'A-FW', meaning: 'ORDINARY', mainMinute: 12, addedMinute: 0 },
    { id: 'own-1', appearance: 'B-DF', meaning: 'OWN_GOAL', mainMinute: 45, addedMinute: 2 },
  ],
  expectedClubs: [
    {
      club: 'A',
      played: 1,
      wins: 1,
      draws: 0,
      losses: 0,
      goalsFor: 2,
      goalsAgainst: 0,
      goalDifference: 2,
      points: 3,
      rank: 1,
    },
    {
      club: 'B',
      played: 1,
      wins: 0,
      draws: 0,
      losses: 1,
      goalsFor: 0,
      goalsAgainst: 2,
      goalDifference: -2,
      points: 0,
      rank: 2,
    },
  ] satisfies ExpectedClubRow[],
  expectedPlayers: [
    { player: 'keeper-A', goals: 0, cleanSheets: 1 },
    { player: 'scorer-A', goals: 1, cleanSheets: 0 },
    { player: 'keeper-B', goals: 0, cleanSheets: 0 },
    { player: 'defender-B', goals: 0, cleanSheets: 0 },
  ],
  expectedTopScorers: ['scorer-A'],
  expectedGoldenGloves: ['keeper-A'],
  correction: {
    candidateScore: [1, 1],
    // One ordinary goal per club, replacing both prior event contributions at approval.
    goals: [
      {
        id: 'corrected-A',
        appearance: 'A-FW',
        meaning: 'ORDINARY',
        mainMinute: 12,
        addedMinute: 0,
      },
      {
        id: 'corrected-B',
        appearance: 'B-DF',
        meaning: 'ORDINARY',
        mainMinute: 80,
        addedMinute: 0,
      },
    ],
    pendingOfficialScore: [2, 0],
    approvedClubs: [
      {
        club: 'A',
        played: 1,
        wins: 0,
        draws: 1,
        losses: 0,
        goalsFor: 1,
        goalsAgainst: 1,
        goalDifference: 0,
        points: 1,
        rank: 1,
      },
      {
        club: 'B',
        played: 1,
        wins: 0,
        draws: 1,
        losses: 0,
        goalsFor: 1,
        goalsAgainst: 1,
        goalDifference: 0,
        points: 1,
        rank: 1,
      },
    ] satisfies ExpectedClubRow[],
    approvedPlayers: [
      { player: 'keeper-A', goals: 0, cleanSheets: 0 },
      { player: 'scorer-A', goals: 1, cleanSheets: 0 },
      { player: 'keeper-B', goals: 0, cleanSheets: 0 },
      { player: 'defender-B', goals: 1, cleanSheets: 0 },
    ],
    expectedTopScorers: ['scorer-A', 'defender-B'],
    expectedGoldenGloves: [],
  },
} as const;

export const SCORELESS_ORACLE = {
  rules: {
    ...PHASE5_CALCULATION_RULES,
    qualificationCount: 0,
    relegationCount: 0,
    allScheduledMatchesOfficial: false,
  },
  match: { id: 'A-B-zero', home: 'A', away: 'B', homeScore: 0, awayScore: 0 },
  appearances: [
    { player: 'keeper-A', club: 'A', matchPosition: 'GOALKEEPER', shirtNumber: 1 },
    { player: 'keeper-B', club: 'B', matchPosition: 'GOALKEEPER', shirtNumber: 1 },
  ],
  goals: [],
  expectedClubs: [
    {
      club: 'A',
      played: 1,
      wins: 0,
      draws: 1,
      losses: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      goalDifference: 0,
      points: 1,
      rank: 1,
    },
    {
      club: 'B',
      played: 1,
      wins: 0,
      draws: 1,
      losses: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      goalDifference: 0,
      points: 1,
      rank: 1,
    },
  ] satisfies ExpectedClubRow[],
  expectedPlayers: [
    { player: 'keeper-A', goals: 0, cleanSheets: 1 },
    { player: 'keeper-B', goals: 0, cleanSheets: 1 },
  ],
  expectedTopScorers: [],
  expectedGoldenGloves: ['keeper-A', 'keeper-B'],
} as const;

export const TRANSFER_ORACLE = {
  rules: {
    ...PHASE5_CALCULATION_RULES,
    qualificationCount: 0,
    relegationCount: 0,
    allScheduledMatchesOfficial: false,
  },
  season: 'transfer-season',
  player: 'transferred-scorer',
  transferAt: '2026-09-01T10:00:00.000Z',
  registrations: [
    {
      id: 'old-registration',
      club: 'A',
      shirtNumber: 9,
      start: '2026-08-01T00:00:00.000Z',
      end: '2026-09-01T10:00:00.000Z',
    },
    {
      id: 'new-registration',
      club: 'B',
      shirtNumber: 18,
      start: '2026-09-01T10:00:00.000Z',
      end: null,
    },
  ],
  matches: [
    {
      id: 'before-T',
      home: 'A',
      away: 'C',
      homeScore: 2,
      awayScore: 0,
      actualKickoff: '2026-08-31T10:00:00.000Z',
      registration: 'old-registration',
    },
    {
      id: 'at-T',
      home: 'B',
      away: 'D',
      homeScore: 1,
      awayScore: 0,
      actualKickoff: '2026-09-01T10:00:00.000Z',
      registration: 'new-registration',
    },
  ],
  // Distinct equal-looking event identities must both count; replay of an ID adds none.
  goals: [
    {
      id: 'twin-1',
      match: 'before-T',
      player: 'transferred-scorer',
      mainMinute: 30,
      addedMinute: 0,
      meaning: 'ORDINARY',
    },
    {
      id: 'twin-2',
      match: 'before-T',
      player: 'transferred-scorer',
      mainMinute: 30,
      addedMinute: 0,
      meaning: 'ORDINARY',
    },
    {
      id: 'after-transfer',
      match: 'at-T',
      player: 'transferred-scorer',
      mainMinute: 60,
      addedMinute: 0,
      meaning: 'ORDINARY',
    },
  ],
  assumptions:
    'All other appearances are eligible; each club has exactly one report goalkeeper. These are calculation inputs, not complete report/scheduling manifests.',
  expectedRegistrationAtBoundary: [
    { kickoff: '2026-09-01T09:59:59.999Z', registration: 'old-registration' },
    { kickoff: '2026-09-01T10:00:00.000Z', registration: 'new-registration' },
  ],
  expectedPlayer: { goals: 3, cleanSheets: 0 },
  expectedContributions: [
    { club: 'A', shirtNumber: 9, goals: 2 },
    { club: 'B', shirtNumber: 18, goals: 1 },
  ],
  afterSameEventReplay: { goals: 3 },
  unrelatedSeason: { season: 'other-season', officialMatches: [], expectedPlayerGoals: 0 },
} as const;

/** Complete directed matrices: row = home, column = away; diagonal is not a Match. */
export const N4_TIE_ORACLE = {
  rules: PHASE5_CALCULATION_RULES,
  clubs: ['A', 'B', 'C', 'D'],
  scores: [
    [null, [1, 0], [1, 0], [1, 0]],
    [[2, 1], null, [1, 0], [1, 0]],
    [[0, 1], [0, 1], null, [1, 0]],
    [[0, 1], [0, 1], [0, 0], null],
  ],
  expectedClubs: [
    {
      club: 'A',
      played: 6,
      wins: 5,
      draws: 0,
      losses: 1,
      goalsFor: 6,
      goalsAgainst: 2,
      goalDifference: 4,
      points: 15,
      rank: 1,
    },
    {
      club: 'B',
      played: 6,
      wins: 5,
      draws: 0,
      losses: 1,
      goalsFor: 6,
      goalsAgainst: 2,
      goalDifference: 4,
      points: 15,
      rank: 2,
    },
    {
      club: 'C',
      played: 6,
      wins: 1,
      draws: 1,
      losses: 4,
      goalsFor: 1,
      goalsAgainst: 4,
      goalDifference: -3,
      points: 4,
      rank: 3,
    },
    {
      club: 'D',
      played: 6,
      wins: 0,
      draws: 1,
      losses: 5,
      goalsFor: 0,
      goalsAgainst: 5,
      goalDifference: -5,
      points: 1,
      rank: 4,
    },
  ] satisfies ExpectedClubRow[],
  expectedHeadToHead: [
    { club: 'A', points: 3, awayGoals: 1 },
    { club: 'B', points: 3, awayGoals: 0 },
  ],
  inSeasonRanks: [1, 1, 3, 4],
  expectedChampion: 'A',
  expectedRelegated: ['D'],
} as const;

export const N6_TIE_ORACLE = {
  rules: PHASE5_CALCULATION_RULES,
  clubs: ['A', 'B', 'C', 'D', 'E', 'F'],
  scores: [
    [null, [3, 2], [1, 0], [3, 0], [0, 1], [0, 2]],
    [[0, 1], null, [0, 0], [2, 0], [2, 1], [2, 1]],
    [[0, 1], [0, 0], null, [3, 1], [2, 1], [2, 1]],
    [[0, 3], [1, 2], [1, 2], null, [0, 0], [0, 0]],
    [[1, 0], [1, 2], [1, 2], [0, 0], null, [0, 0]],
    [[2, 0], [0, 0], [1, 1], [0, 0], [0, 0], null],
  ],
  expectedClubs: [
    {
      club: 'A',
      played: 10,
      wins: 6,
      draws: 0,
      losses: 4,
      goalsFor: 12,
      goalsAgainst: 8,
      goalDifference: 4,
      points: 18,
      rank: 1,
    },
    {
      club: 'B',
      played: 10,
      wins: 5,
      draws: 3,
      losses: 2,
      goalsFor: 12,
      goalsAgainst: 8,
      goalDifference: 4,
      points: 18,
      rank: 2,
    },
    {
      club: 'C',
      played: 10,
      wins: 5,
      draws: 3,
      losses: 2,
      goalsFor: 12,
      goalsAgainst: 8,
      goalDifference: 4,
      points: 18,
      rank: 3,
    },
    {
      club: 'F',
      played: 10,
      wins: 2,
      draws: 6,
      losses: 2,
      goalsFor: 7,
      goalsAgainst: 5,
      goalDifference: 2,
      points: 12,
      rank: 4,
    },
    {
      club: 'E',
      played: 10,
      wins: 2,
      draws: 4,
      losses: 4,
      goalsFor: 6,
      goalsAgainst: 8,
      goalDifference: -2,
      points: 10,
      rank: 5,
    },
    {
      club: 'D',
      played: 10,
      wins: 0,
      draws: 4,
      losses: 6,
      goalsFor: 3,
      goalsAgainst: 15,
      goalDifference: -12,
      points: 4,
      rank: 6,
    },
  ] satisfies ExpectedClubRow[],
  expectedHeadToHead: [
    { club: 'A', points: 12, awayGoals: 2 },
    { club: 'B', points: 2, awayGoals: 2 },
    { club: 'C', points: 2, awayGoals: 0 },
  ],
  originalTiedGroup: ['A', 'B', 'C'],
  inSeasonRanks: [1, 1, 1, 4, 5, 6],
  expectedChampion: 'A',
  expectedRelegated: ['D'],
} as const;

// Input expansion only: circle rotation supplies 19 rounds and their reverse legs.
// Expected totals below are independent literals: 38 scoreless draws = 38 points.
const baselineClubs = Array.from({ length: 20 }, (_, i) => `C${String(i + 1).padStart(2, '0')}`);
const baselineMatches: (CalculationMatch & { round: number })[] = [];
const rotation = [...baselineClubs];
for (let round = 1; round <= 19; round++) {
  for (let pair = 0; pair < 10; pair++) {
    const home = rotation[pair];
    const away = rotation[19 - pair];
    baselineMatches.push(
      { id: `${home}-${away}`, round, home, away, homeScore: 0, awayScore: 0 },
      {
        id: `${away}-${home}`,
        round: round + 19,
        home: away,
        away: home,
        homeScore: 0,
        awayScore: 0,
      },
    );
  }
  rotation.splice(1, 0, rotation.pop()!);
}

export const TWENTY_CLUB_ORACLE = {
  rules: { ...PHASE5_CALCULATION_RULES, qualificationCount: 4, relegationCount: 3 },
  assumptions: {
    season: 'baseline-20',
    startDate: '2026-08-01',
    endDate: '2027-05-31',
    timeZone: 'Asia/Ho_Chi_Minh',
    seasonClock: '2027-06-01T00:00:00.000Z',
    u21Cutoff: '2005-01-01',
    profilesPerClub: 30,
    seniorRegisteredPerClub: 25,
    exemptU21PerClub: 5,
    reportAppearancePolicy:
      'Only the designated goalkeeper appears for each club; no invented eleven-player requirement. Remaining registered players have no official appearances.',
    calendarPolicy:
      'Calculation-only rounds; actual allocation, approved catalogs, full source snapshots, valid registration/media manifests and real report decisions belong to later executable fixtures.',
    allScores:
      '0–0; no goal/card events, no playoff results, no transfers or corrections in this baseline.',
  },
  clubs: baselineClubs,
  matches: baselineMatches.sort((a, b) => a.round - b.round),
  players: baselineClubs.flatMap((club) =>
    Array.from({ length: 30 }, (_, index) => ({
      id: `${club}-P${String(index + 1).padStart(2, '0')}`,
      club,
      shirtNumber: index + 1,
      dateOfBirth: index < 25 ? '2000-01-01' : '2006-01-01',
      matchPosition: index === 0 ? 'GOALKEEPER' : 'FORWARD',
      appearsInEveryClubMatch: index === 0,
    })),
  ),
  expectedCounts: { clubs: 20, rounds: 38, matches: 380, profiles: 600 },
  // One row template applies identically to EVERY club, not calculated from inputs.
  expectedEveryClub: {
    played: 38,
    wins: 0,
    draws: 38,
    losses: 0,
    goalsFor: 0,
    goalsAgainst: 0,
    goalDifference: 0,
    points: 38,
    rank: 1,
  },
  expectedEveryAppearingGoalkeeper: { goals: 0, cleanSheets: 38 },
  expectedNonAppearingPlayerProjection: 'ABSENT',
  expectedTopScorers: [],
  expectedGoldenGloves: baselineClubs.map((club) => `${club}-P01`),
  expectedHeadToHeadEveryClub: { points: 38, awayGoals: 0 },
  expectedUnresolvedGroup: baselineClubs,
  expectedBlockedConclusions: ['CHAMPIONSHIP', 'QUALIFICATION', 'RELEGATION'],
  expectedQualified: null,
  expectedRelegated: null,
  // Code order is presentation only; it cannot award any of the tied places.
  expectedPresentationOrder: baselineClubs,
} as const;
