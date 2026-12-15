import { calculateAchievements } from '../../src/statistics-reporting/achievement-calculation';
import {
  OWN_GOAL_ORACLE,
  SCORELESS_ORACLE,
  TRANSFER_ORACLE,
  TWENTY_CLUB_ORACLE,
} from '../fixtures/phase-5-expected-results';

describe('Official individual achievements', () => {
  it('excludes own goals from personal scoring and uses the historical report goalkeeper', () => {
    const f = OWN_GOAL_ORACLE;
    const result = calculateAchievements([
      {
        ...f.match,
        appearances: f.appearances.map((row) => ({
          ...row,
          matchPosition: row.matchPosition === 'GOALKEEPER' ? 'GK' : row.matchPosition,
        })),
        goals: f.goals,
      },
    ]);
    expect(result.players).toEqual(expect.arrayContaining(f.expectedPlayers));
    expect(result.players).toHaveLength(f.expectedPlayers.length);
    expect(result.topScorers).toEqual(f.expectedTopScorers);
    expect(result.goldenGloves).toEqual(f.expectedGoldenGloves);
  });
  it('shares clean-sheet awards for 0–0 and awards no zero-goal scorer', () => {
    const f = SCORELESS_ORACLE;
    const result = calculateAchievements([
      {
        ...f.match,
        appearances: f.appearances.map((row) => ({ ...row, id: row.player, matchPosition: 'GK' })),
        goals: [],
      },
    ]);
    expect(result.players).toEqual(f.expectedPlayers);
    expect(result.topScorers).toEqual(f.expectedTopScorers);
    expect(result.goldenGloves).toEqual(f.expectedGoldenGloves);
  });
  it('keeps a transferred player’s same-looking goals and original club attribution', () => {
    const f = TRANSFER_ORACLE;
    const reports = f.matches.map((match) => ({
      ...match,
      appearances: [
        { id: 'scorer', player: f.player, club: match.home, matchPosition: 'FW' },
        ...['home', 'away'].map((side) => ({
          id: `${side}-GK`,
          player: `${match.id}-${side}`,
          club: side === 'home' ? match.home : match.away,
          matchPosition: 'GK',
        })),
      ],
      goals: f.goals
        .filter((goal) => goal.match === match.id)
        .map((goal) => ({ ...goal, appearance: 'scorer' })),
    }));
    const result = calculateAchievements(reports);
    expect(result.players.find((row) => row.player === f.player)).toEqual({
      player: f.player,
      ...f.expectedPlayer,
    });
    expect(
      result.byClub
        .filter((row) => row.player === f.player)
        .map(({ club, goals }) => ({ club, goals })),
    ).toEqual([
      { club: 'A', goals: 2 },
      { club: 'B', goals: 1 },
    ]);
  });
  it('projects only official appearances and shares all 20 full-season goalkeeper awards', () => {
    const f = TWENTY_CLUB_ORACLE;
    const result = calculateAchievements(
      f.matches.map((match) => ({
        ...match,
        appearances: [match.home, match.away].map((club) => ({
          id: club,
          player: `${club}-P01`,
          club,
          matchPosition: 'GK',
        })),
        goals: [],
      })),
    );
    expect(result.players).toEqual(
      f.expectedGoldenGloves.map((player) => ({ player, ...f.expectedEveryAppearingGoalkeeper })),
    );
    expect(result.topScorers).toEqual([]);
    expect(result.goldenGloves).toEqual(f.expectedGoldenGloves);
  });
});
