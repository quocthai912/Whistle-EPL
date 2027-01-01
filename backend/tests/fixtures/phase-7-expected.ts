/** Manual scorecards. Club indices follow the fixture draw, never database UUID order.
 * Columns: rank, matches, W, D, L, BT, BB, HS, points (FR-005). */
const unplayed = [3, 0, 0, 0, 0, 0, 0, 0, 0] as const;
export const firstDraw = {
  leaders: [1, 1, 0, 1, 0, 0, 0, 0, 1],
  unplayed,
  leaderCount: 2,
  unplayedCount: 18,
  scorers: [],
  totalGoals: 0,
};
export const firstTwoNil = {
  winner: [1, 1, 1, 0, 0, 2, 0, 2, 3],
  unplayed: [2, 0, 0, 0, 0, 0, 0, 0, 0],
  loser: [20, 1, 0, 0, 1, 0, 2, -2, 0],
  scorer: { no: 1, shirt: 2, category: 'Không thuộc U21', goals: 2 },
  totalGoals: 2,
};
export const transferScorers = [
  {
    no: 1,
    identity: 'P1',
    contexts: [
      { club: 'A', name: 'An', category: 'U21', goals: 2 },
      { club: 'B', name: 'An Nguyễn', category: 'U21', goals: 3 },
    ],
    total: 5,
  },
  {
    no: 2,
    identity: 'P2',
    contexts: [{ club: 'B', name: 'An', category: 'Không thuộc U21', goals: 4 }],
    total: 4,
  },
] as const;

// Readiness §10. Keep all six meetings when B and C remain equal on mutual points.
export const originalGroup = {
  qualificationCount: 2,
  meetings: ['A-B 2-1', 'B-A 0-1', 'A-C 1-0', 'C-A 0-1', 'B-C 0-0', 'C-B 0-0'],
  rows: [
    { club: 'A', points: 12, awayGoals: 2, rank: 1 },
    { club: 'B', points: 2, awayGoals: 1, rank: 2 },
    { club: 'C', points: 2, awayGoals: 0, rank: 3 },
  ],
};
export const twoClubGroup = {
  meetings: ['A-B 1-0', 'B-A 2-1'],
  rows: [
    { club: 'A', points: 3, awayGoals: 1, rank: 1 },
    { club: 'B', points: 3, awayGoals: 0, rank: 2 },
  ],
};
// Four clubs play home and away. Every home team wins 1–0 via shirt 2.
export const completeFour = {
  row: [1, 6, 3, 0, 3, 3, 3, 0, 9],
  clubs: [0, 1, 2, 3],
  pending: ['CHAMPION', 'QUALIFICATION', 'RELEGATION'],
  topScorers: ['P10002', 'P10004', 'P10006', 'P10008'],
  goalsEach: 3,
  goldenGloves: ['P10001', 'P10003', 'P10005', 'P10007'],
  cleanSheetsEach: 3,
  totalGoals: 12,
};
export const absence = {
  ownGoalThenDraw: { totalGoals: 1, topScorers: [], cleanSheets: [2, 1] },
  bothConcede: { scores: ['1-1', '2-2'], goldenGloves: [] },
  sharedSecond: { podium: [['A'], ['B', 'C'], []], relegationCount: 0, relegated: [] },
};
