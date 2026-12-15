import type { ScoreMatch } from './standings-calculation';

export type AchievementReport = ScoreMatch &
  Readonly<{
    appearances: readonly Readonly<{
      id: string;
      player: string;
      club: string;
      matchPosition: string;
    }>[];
    goals: readonly Readonly<{ id: string; appearance: string; meaning: string }>[];
  }>;
export type PlayerAchievement = { player: string; goals: number; cleanSheets: number };

/** Uses each official report's historical Appearance, never current membership. */
export function calculateAchievements(reports: readonly AchievementReport[]) {
  const players = new Map<string, PlayerAchievement>();
  const byClub = new Map<
    string,
    { player: string; club: string; goals: number; cleanSheets: number }
  >();
  if (new Set(reports.map((row) => row.id)).size !== reports.length)
    throw new Error('Duplicate official report source.');
  for (const report of reports) {
    const appearances = new Map(report.appearances.map((row) => [row.id, row]));
    if (
      appearances.size !== report.appearances.length ||
      new Set(report.appearances.map((row) => row.player)).size !== report.appearances.length ||
      new Set(report.goals.map((row) => row.id)).size !== report.goals.length
    )
      throw new Error('Duplicate report source identity.');
    const score = { home: 0, away: 0 };
    for (const appearance of report.appearances) {
      if (![report.home, report.away].includes(appearance.club))
        throw new Error('Appearance outside Match clubs.');
      if (!players.has(appearance.player))
        players.set(appearance.player, { player: appearance.player, goals: 0, cleanSheets: 0 });
      const key = `${appearance.player}:${appearance.club}`;
      if (!byClub.has(key))
        byClub.set(key, {
          player: appearance.player,
          club: appearance.club,
          goals: 0,
          cleanSheets: 0,
        });
    }
    for (const goal of report.goals) {
      const appearance = appearances.get(goal.appearance);
      if (!appearance) throw new Error('Goal does not reference this report Appearance.');
      const own = goal.meaning === 'OWN_GOAL';
      const home = own ? appearance.club === report.away : appearance.club === report.home;
      score[home ? 'home' : 'away']++;
      if (!own) {
        players.get(appearance.player)!.goals++;
        byClub.get(`${appearance.player}:${appearance.club}`)!.goals++;
      }
    }
    if (score.home !== report.homeScore || score.away !== report.awayScore)
      throw new Error('Official score and events disagree.');
    for (const club of [report.home, report.away]) {
      const keepers = report.appearances.filter(
        (row) => row.club === club && row.matchPosition === 'GK',
      );
      if (keepers.length !== 1)
        throw new Error('An official report needs one report goalkeeper per club.');
      if ((club === report.home ? report.awayScore : report.homeScore) === 0) {
        const keeper = keepers[0];
        players.get(keeper.player)!.cleanSheets++;
        byClub.get(`${keeper.player}:${club}`)!.cleanSheets++;
      }
    }
  }
  const ordered = [...players.values()].sort((a, b) =>
    a.player < b.player ? -1 : a.player > b.player ? 1 : 0,
  );
  const leaders = (field: 'goals' | 'cleanSheets') => {
    const maximum = ordered.reduce((best, row) => Math.max(best, row[field]), 0);
    return maximum > 0
      ? ordered.filter((row) => row[field] === maximum).map((row) => row.player)
      : [];
  };
  return {
    players: ordered,
    byClub: [...byClub.values()],
    topScorers: leaders('goals'),
    goldenGloves: leaders('cleanSheets'),
  };
}
