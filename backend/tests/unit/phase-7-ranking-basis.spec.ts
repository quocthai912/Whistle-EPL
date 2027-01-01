import { rankingBasis } from '../../src/statistics-reporting/ranking-basis';
import { calculateStandings } from '../../src/statistics-reporting/standings-calculation';
import { N6_TIE_ORACLE } from '../fixtures/phase-5-expected-results';

test('readiness §10 uses the original A/B/C group for the second qualifying place', () => {
  const fixture = N6_TIE_ORACLE;
  const clubs = fixture.clubs.map((id) => ({ id, code: id }));
  const rules = { ...fixture.rules, qualificationCount: 2 };
  // Preserve the main tie at 18 points, +4 and 11 goals while matching §10.
  const matches = fixture.scores.flatMap((row, i) =>
    row.flatMap((score, j) => {
      if (!score) return [];
      const home = clubs[i].id,
        away = clubs[j].id;
      const [homeScore, awayScore] =
        home + away === 'AB' ? [2, 1] : home + away === 'CD' ? [2, 0] : score;
      return [{ id: home + away, home, away, homeScore, awayScore }];
    }),
  );
  const result = calculateStandings({ clubs, matches, rules, seasonEnd: true });
  expect(result.originalGroups).toContainEqual(
    expect.arrayContaining([
      { club: 'A', points: 12n, awayGoals: 2 },
      { club: 'B', points: 2n, awayGoals: 1 },
      { club: 'C', points: 2n, awayGoals: 0 },
    ]),
  );
  expect(result.rows.slice(0, 3).map((r) => [r.club, r.rank])).toEqual([
    ['A', 1],
    ['B', 2],
    ['C', 3],
  ]);
  expect(rankingBasis(result, matches, rules).filter((b) => b.scope.positions.includes(2))).toEqual(
    [],
  );
});

test('pending subgroup keeps the original A/B/C group and all six mutual matches', () => {
  const fixture = N6_TIE_ORACLE;
  const clubs = fixture.clubs.map((id) => ({ id, code: id }));
  const rules = { ...fixture.rules, qualificationCount: 2 };
  const overrides: Record<string, [number, number]> = {
    AB: [3, 0],
    AD: [3, 2],
    EB: [1, 4],
  };
  const matches = fixture.scores.flatMap((row, i) =>
    row.flatMap((score, j) => {
      if (!score) return [];
      const home = clubs[i].id,
        away = clubs[j].id;
      const [homeScore, awayScore] = overrides[home + away] ?? score;
      return [{ id: home + away, home, away, homeScore, awayScore }];
    }),
  );
  const result = calculateStandings({ clubs, matches, rules, seasonEnd: true });
  const bases = rankingBasis(result, matches, rules);
  const qualifying = bases.filter((b) => b.scope.positions.includes(2));
  expect(qualifying).toHaveLength(1);
  expect(qualifying[0].scope).toEqual({
    clubIds: ['B', 'C'],
    positions: [2, 3],
    stakes: ['QUALIFICATION'],
  });
  expect(qualifying[0].members.map((m) => m.club)).toEqual(['A', 'B', 'C']);
  expect(qualifying[0].mutual.map((m) => m.id)).toEqual(['AB', 'AC', 'BA', 'BC', 'CA', 'CB']);
});

test('disjoint title and relegation groups compare only their own mutual scores', () => {
  const clubs = ['d', 'c', 'b', 'a'].map((id) => ({ id, code: id }));
  const matches = clubs.flatMap(({ id: home }) =>
    clubs
      .filter((c) => c.id !== home)
      .map(({ id: away }) => ({
        id: home + away,
        home,
        away,
        homeScore: (home === 'a' && away === 'd') || (home === 'b' && away === 'c') ? 2 : 1,
        awayScore: 0,
      })),
  );
  const rules = {
    winPoints: 3,
    drawPoints: 1,
    lossPoints: 0,
    qualificationCount: 1,
    relegationCount: 1,
    rankingPriority: ['POINTS', 'GOAL_DIFFERENCE', 'GOALS_FOR'] as const,
    allScheduledMatchesOfficial: true,
  };
  const read = () =>
    rankingBasis(calculateStandings({ clubs, matches, rules, seasonEnd: true }), matches, rules);
  const [top, bottom] = read();
  expect(top.scope).toEqual({
    clubIds: ['a', 'b'],
    positions: [1, 2],
    stakes: ['CHAMPION', 'QUALIFICATION'],
  });
  expect(bottom.scope).toEqual({ clubIds: ['c', 'd'], positions: [3, 4], stakes: ['RELEGATION'] });
  matches.find((m) => m.id === 'cd')!.homeScore = 2;
  expect(read()).toEqual([top]);
});
