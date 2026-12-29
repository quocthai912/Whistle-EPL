import { PassThrough } from 'node:stream';
import { Workbook } from 'exceljs';
import { writeWorkbook } from '../../src/statistics-reporting/report-workbook.service';
import { calculateAchievements } from '../../src/statistics-reporting/achievement-calculation';
import {
  calculateStandings,
  fixedGroupFacts,
  verifyPublishedFixtures,
  type ScoreMatch,
} from '../../src/statistics-reporting/standings-calculation';
import {
  standingsReport,
  scorersReport,
} from '../../src/statistics-reporting/report-projection.service';
import {
  firstDraw,
  firstTwoNil,
  transferScorers,
  originalGroup,
  twoClubGroup,
  completeFour,
} from '../fixtures/phase-7-expected';

const clubs = Array.from('ABCDEFGHIJKLMNOPQRST', (id) => ({ id, code: id, name: id }));
const rules = {
  winPoints: 3,
  drawPoints: 1,
  lossPoints: 0,
  qualificationCount: 2,
  relegationCount: 1,
  rankingPriority: ['POINTS', 'GOAL_DIFFERENCE', 'GOALS_FOR'] as const,
  allScheduledMatchesOfficial: true,
};
const at = new Date('2026-12-28T17:00:00Z');
const match = (home: string, away: string, homeScore = 1, awayScore = 0) => ({
  id: home + away,
  home,
  away,
  homeScore,
  awayScore,
});
const four = clubs.slice(0, 4);
const full = four.flatMap((a) => four.filter((b) => a !== b).map((b) => match(a.id, b.id)));
function table(matches: ScoreMatch[], teams = clubs) {
  const result = calculateStandings({ clubs: teams, matches, rules, seasonEnd: true });
  return standingsReport('EPL', at, teams, result.rows, result.pendingScopes, matches.length);
}
test('only the full directed published draw can underpin an official season', () => {
  const draw = full.map((m) => ({ ...m, initialVersionId: 'v', currentScheduleRevisionId: 'r' }));
  expect(() => verifyPublishedFixtures(four, draw, 'v')).not.toThrow();
  for (const bad of [
    draw.slice(1),
    [...draw.slice(1), { ...draw[1], id: 'other' }],
    [{ ...draw[0], currentScheduleRevisionId: null }, ...draw.slice(1)],
  ])
    expect(() => verifyPublishedFixtures(four, bad, 'v')).toThrow();
  expect(() => verifyPublishedFixtures(four, draw, 'wrong')).toThrow();
});
test.each([originalGroup, twoClubGroup])('mutual results retain original members', (oracle) => {
  const meetings = oracle.meetings.map((line) =>
    match(line[0], line[2], Number(line[4]), Number(line[6])),
  );
  expect(
    fixedGroupFacts(
      oracle.rows.map((r) => r.club),
      meetings,
      rules,
    ),
  ).toEqual(
    oracle.rows.map(({ club, points, awayGoals }) => ({ club, points: BigInt(points), awayGoals })),
  );
});
test('frozen points, priority and Q/R limits', () => {
  const input = {
    clubs: four,
    matches: [match('A', 'B'), match('C', 'D', 3, 3)],
    rules: {
      ...rules,
      winPoints: 5,
      drawPoints: 2,
      lossPoints: 1,
      rankingPriority: ['GOALS_FOR', 'POINTS', 'GOAL_DIFFERENCE'] as const,
    },
  };
  expect(calculateStandings(input).rows.map((r) => [r.club, r.points])).toEqual([
    ['C', 2n],
    ['D', 2n],
    ['A', 5n],
    ['B', 1n],
  ]);
  for (const patch of [
    { qualificationCount: 4 },
    { qualificationCount: -1 },
    { qualificationCount: 0, relegationCount: 4 },
    { rankingPriority: ['POINTS', 'POINTS', 'GOALS_FOR'] as const },
  ])
    expect(() => calculateStandings({ ...input, rules: { ...rules, ...patch } })).toThrow();
});
test('before the first result both forms explain blocked export', () => {
  const view = table([]);
  expect(view.rows).toHaveLength(20);
  expect(view.rows.every((r) => r.rank === 1 && !r.played)).toBe(true);
  for (const form of [view, scorersReport('EPL', at, [], 0)])
    expect(form).toMatchObject({ exportable: false, conditions: ['NO_OFFICIAL_RESULT'] });
});
test('first draws and wins include every idle club in Vietnam on the next date', () => {
  const values = (n: number) =>
    table([match('A', 'B', n)]).rows.map(
      ({ rank, played, wins, draws, losses, goalsFor, goalsAgainst, goalDifference, points }) => [
        rank,
        played,
        wins,
        draws,
        losses,
        goalsFor,
        goalsAgainst,
        goalDifference,
        Number(points),
      ],
    );
  expect(values(0)).toEqual([
    firstDraw.leaders,
    firstDraw.leaders,
    ...Array(18).fill(firstDraw.unplayed),
  ]);
  expect(values(2)).toEqual([
    firstTwoNil.winner,
    ...Array(18).fill(firstTwoNil.unplayed),
    firstTwoNil.loser,
  ]);
  expect(table([match('A', 'B', 0)])).toMatchObject({
    date: '2026-12-29',
    exportable: true,
    notices: [],
  });
  expect(scorersReport('EPL', at, [], 1)).toMatchObject({ exportable: true, rows: [] });
});
test('pending scope includes all positions and stakes only after last official result', () => {
  expect(table(full.slice(1), four).notices).toEqual([]);
  expect(table(full, four).notices).toEqual([
    { teams: ['A', 'B', 'C', 'D'], first: 1, last: 4, stakes: completeFour.pending },
  ]);
});
async function reopen(report: Parameters<typeof writeWorkbook>[0]) {
  const out = new PassThrough();
  const chunks: Buffer[] = [];
  out.on('data', (chunk: Buffer) => chunks.push(chunk));
  await writeWorkbook(report, out);
  const book = new Workbook();
  await book.xlsx.load(Uint8Array.from(Buffer.concat(chunks)).buffer);
  return book.worksheets[0];
}

test.each([150, 200])(
  'BM5.1 preserves all 20 tied clubs with %i-character names',
  async (length) => {
    const teams = clubs.map((c) => ({ ...c, name: ('Đội ' + c.id).padEnd(length, 'W') }));
    const matches = teams.flatMap((a) =>
      teams.filter((b) => a !== b).map((b) => match(a.id, b.id)),
    );
    const sheet = await reopen(table(matches, teams));
    const names = teams.map((team) => team.name);
    const notices: string[] = [];
    const entries: string[] = [];
    sheet.eachRow((row, index) => {
      if (index <= 3 || row.getCell(1).value === 'Hạng') return;
      if (row.getCell(1).value === 1) {
        entries.push(String(row.getCell(2).value));
        return;
      }
      expect(entries).toHaveLength(0);
      const text = String(row.getCell(1).value);
      expect(text).toMatch(/^Chờ phân hạng · Vị trí 1–20 · .+ · Vô địch, Dự cúp, Xuống hạng$/);
      expect(row.height).toBeLessThanOrEqual(409);
      notices.push(...text.split(' · ')[2].split(', '));
    });
    expect(notices).toEqual(names);
    expect(entries).toEqual(names);
  },
);
test('a completed tie wholly between the cup and relegation cutoffs needs no notice', () => {
  const matches = full.map(({ home, away }) => {
    const strength: Record<string, number> = { A: 3, B: 2, C: 2, D: 1 };
    return strength[home] >= strength[away] ? match(home, away) : match(home, away, 0, 1);
  });
  const result = calculateStandings({
    clubs: four,
    matches,
    rules: { ...rules, qualificationCount: 1 },
    seasonEnd: true,
  });
  expect(result.rows.map((r) => r.rank)).toEqual([1, 2, 2, 4]);
  expect(result.pendingScopes).toEqual([]);
});
const scorer = {
  identity: 'P1',
  clubCode: 'AA',
  club: 'A',
  name: 'An',
  registrationVersionId: 'a',
  u21: true,
  goals: 2,
};
test('BM5.2 keeps a 200-character official name aligned across two scoring registrations', async () => {
  const name = 'Nguyễn ' + 'W'.repeat(193);
  const club = 'B'.repeat(200);
  const report = scorersReport(
    'EPL',
    at,
    [
      { ...scorer, name },
      { ...scorer, name: '=An', club, registrationVersionId: 'second', goals: 3 },
    ],
    2,
  );
  const sheet = await reopen(report);
  expect(sheet.getCell('B5').value).toBe(name + '\n=An');
  expect(sheet.getCell('C5').value).toBe('A\n' + club);
  expect(sheet.getCell('D5').value).toBe('U21\nU21');
  expect(sheet.getCell('E5').value).toBe(5);
  expect(sheet.getRow(5).height).toBeGreaterThanOrEqual(30);
  for (const col of ['B', 'C']) {
    const cell = sheet.getCell(col + '5');
    expect(cell.alignment.wrapText).toBe(true);
    expect(sheet.getColumn(col).width).toBeGreaterThanOrEqual(200);
    expect(cell.font.size).toBeLessThan(11);
  }
});
test.each([
  [23, 1],
  [24, 2],
  [50, 3],
])('BM5.2 preserves %i registrations in one scorer group', async (count, parts) => {
  const history = Array.from({ length: count }, (_, index) => ({
    ...scorer,
    registrationVersionId: String(index).padStart(2, '0'),
    name: '=An ' + index,
    club: 'CLB ' + index,
    u21: index % 3 === 0,
    goals: 1,
  }));
  const sheet = await reopen(
    scorersReport(
      'EPL',
      at,
      [...history, { ...scorer, identity: 'next', name: 'Bình', goals: 1 }],
      count,
    ),
  );
  expect(sheet.rowCount).toBe(5 + parts);
  for (const [col, expected] of [
    ['B', history.map((h) => h.name)],
    ['C', history.map((h) => h.club)],
    ['D', history.map((h) => (h.u21 ? 'U21' : 'Không thuộc U21'))],
  ] as const) {
    const values = Array.from({ length: parts }, (_, i) =>
      String(sheet.getCell(col + (5 + i)).value),
    );
    expect(values.join('\n')).toEqual(expected.join('\n'));
  }
  for (let i = 5; i < 5 + parts; i++) {
    expect(sheet.getRow(i).height).toBeLessThanOrEqual(409);
    expect(sheet.getCell('A' + i).master.address).toBe('A5');
    expect(sheet.getCell('E' + i).master.address).toBe('E5');
  }
  expect(sheet.getCell('A5').value).toBe(1);
  expect(sheet.getCell('E5').value).toBe(count);
  expect(sheet.getCell('A' + (5 + parts)).value).toBe(2);
  expect(sheet.getCell('E' + (5 + parts)).value).toBe(1);
});
test('own goals belong only to the beneficiary score', () => {
  const report = {
    ...match('A', 'B'),
    appearances: ['A', 'B'].map((club) => ({ id: club, player: club, club, matchPosition: 'GK' })),
    goals: [{ id: 'goal', appearance: 'B', meaning: 'OWN_GOAL' }],
  };
  expect(calculateAchievements([report]).topScorers).toEqual([]);
  expect(table([report]).rows[0]).toMatchObject({ team: 'A', goalsFor: 1 });
});
test('historical club codes precede registration ids regardless of display labels', () => {
  const rows = scorersReport(
    'EPL',
    at,
    [
      { ...scorer, club: 'Alpha', clubCode: 'ZZ', registrationVersionId: 'a' },
      { ...scorer, club: 'Zulu', clubCode: 'AA', registrationVersionId: 'z' },
    ],
    2,
  ).rows;
  expect(rows[0].contexts.map((c) => c.club)).toEqual(['Zulu', 'Alpha']);
});
test('paired names, repeated categories and namesakes survive transfers', () => {
  const rows = scorersReport(
    'EPL',
    at,
    [
      { ...scorer, identity: 'P2', registrationVersionId: 'c', club: 'B', u21: false, goals: 4 },
      { ...scorer, club: 'B', registrationVersionId: 'b', name: 'An Nguyễn', goals: 3 },
      scorer,
    ],
    3,
  ).rows;
  expect(rows).toEqual(transferScorers);
});
test('missing historical U21 blocks only the affected output', () => {
  expect(scorersReport('EPL', at, [{ ...scorer, u21: null }], 1)).toMatchObject({
    exportable: false,
    conditions: ['MISSING_U21'],
  });
});
test('equal totals use identity order and preserve each distinct contributing name', () => {
  const result = scorersReport(
    'EPL',
    at,
    [
      { ...scorer, identity: 'P2', registrationVersionId: 'other', goals: 4 },
      { ...scorer, name: 'Bình', goals: 1 },
      { ...scorer, goals: 1 },
      scorer,
    ],
    4,
  );
  expect(result.rows.map((row) => [row.no, row.identity, row.total])).toEqual([
    [1, 'P1', 4],
    [2, 'P2', 4],
  ]);
  expect(result.rows[0].contexts).toEqual([
    { club: 'A', name: 'An', category: 'U21', goals: 3 },
    { club: 'A', name: 'Bình', category: 'U21', goals: 1 },
  ]);
});
