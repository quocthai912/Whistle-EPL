import { calculateStandings } from '../../src/statistics-reporting/standings-calculation';
import {
  OWN_GOAL_ORACLE,
  N6_TIE_ORACLE,
  N4_TIE_ORACLE,
  TWENTY_CLUB_ORACLE,
} from '../fixtures/phase-5-expected-results';

describe('Official standings calculation', () => {
  it('keeps exact signed 64-bit points beyond the 32-bit projection range', () => {
    const result = calculateStandings({
      clubs: ['A', 'B'].map((id) => ({ id, code: id })),
      matches: [
        { id: 'first', home: 'A', away: 'B', homeScore: 1, awayScore: 0 },
        { id: 'second', home: 'B', away: 'A', homeScore: 0, awayScore: 1 },
      ],
      rules: {
        ...OWN_GOAL_ORACLE.rules,
        winPoints: 1073741824,
        drawPoints: 1,
        lossPoints: -1073741825,
      },
    });
    expect(result.rows.find((row) => row.club === 'A')?.points).toBe(2147483648n);
    expect(result.rows.find((row) => row.club === 'B')?.points).toBe(-2147483650n);
    expect(result.rows.map((row) => row.club)).toEqual(['A', 'B']);
  });
  it('counts one own-goal-inclusive official result with configured points and every participating club', () => {
    const result = calculateStandings({
      clubs: ['A', 'B'].map((id) => ({ id, code: id })),
      matches: [OWN_GOAL_ORACLE.match],
      rules: OWN_GOAL_ORACLE.rules,
    });
    expect(result.rows).toEqual(
      OWN_GOAL_ORACLE.expectedClubs.map((row) => ({ ...row, points: BigInt(row.points) })),
    );
  });
  it('uses the original three-club group for both season-end head-to-head criteria', () => {
    const fixture = N6_TIE_ORACLE;
    const matches = fixture.scores.flatMap((row, home) =>
      row.flatMap((score, away) =>
        score === null
          ? []
          : [
              {
                id: `${home}-${away}`,
                home: fixture.clubs[home],
                away: fixture.clubs[away],
                homeScore: score[0],
                awayScore: score[1],
              },
            ],
      ),
    );
    const input = {
      clubs: fixture.clubs.map((id) => ({ id, code: id })),
      matches,
      rules: fixture.rules,
    };
    expect(calculateStandings(input).rows.map((row) => row.rank)).toEqual(fixture.inSeasonRanks);
    expect(calculateStandings({ ...input, seasonEnd: true }).rows).toEqual(
      fixture.expectedClubs.map((row) => ({ ...row, points: BigInt(row.points) })),
    );
  });
  it('applies the independent complete four-club oracle', () => {
    const f = N4_TIE_ORACLE;
    const matches = f.scores.flatMap((row, home) =>
      row.flatMap((score, away) =>
        score === null
          ? []
          : [
              {
                id: `${home}-${away}`,
                home: f.clubs[home],
                away: f.clubs[away],
                homeScore: score[0],
                awayScore: score[1],
              },
            ],
      ),
    );
    expect(
      calculateStandings({
        clubs: f.clubs.map((id) => ({ id, code: id })),
        matches,
        rules: f.rules,
        seasonEnd: true,
      }).rows,
    ).toEqual(f.expectedClubs.map((row) => ({ ...row, points: BigInt(row.points) })));
  });
  it('retains signed frozen points and zero rows without an invented points floor', () => {
    const result = calculateStandings({
      clubs: ['A', 'B', 'C'].map((id) => ({ id, code: id })),
      matches: [{ id: 'one', home: 'A', away: 'B', homeScore: 0, awayScore: 0 }],
      rules: { ...OWN_GOAL_ORACLE.rules, winPoints: 1, drawPoints: -1, lossPoints: -3 },
    });
    expect(result.rows.map(({ club, points, rank }) => ({ club, points, rank }))).toEqual([
      { club: 'C', points: 0n, rank: 1 },
      { club: 'A', points: -1n, rank: 2 },
      { club: 'B', points: -1n, rank: 2 },
    ]);
  });
  it('preserves shared ranks and unresolved stakes for the complete 380-Match scoreless season', () => {
    const f = TWENTY_CLUB_ORACLE;
    const result = calculateStandings({
      clubs: f.clubs.map((id) => ({ id, code: id })),
      matches: f.matches,
      rules: f.rules,
      seasonEnd: true,
    });
    expect(result.rows).toEqual(
      f.clubs.map((club) => ({
        club,
        ...f.expectedEveryClub,
        points: BigInt(f.expectedEveryClub.points),
      })),
    );
    expect(result.unresolvedGroups).toEqual([f.expectedUnresolvedGroup]);
  });
});
