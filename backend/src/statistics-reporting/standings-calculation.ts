export type ScoreMatch = Readonly<{
  id: string;
  home: string;
  away: string;
  homeScore: number;
  awayScore: number;
}>;
export type RankingCriterion = 'POINTS' | 'GOAL_DIFFERENCE' | 'GOALS_FOR';
export type FrozenRankingRules = Readonly<{
  winPoints: number;
  drawPoints: number;
  lossPoints: number;
  rankingPriority: readonly RankingCriterion[];
  qualificationCount: number;
  relegationCount: number;
  allScheduledMatchesOfficial: boolean;
}>;
export type StandingRow = {
  club: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: bigint;
  rank: number;
};
export type StandingsInput = Readonly<{
  clubs: readonly Readonly<{ id: string; code: string }>[];
  matches: readonly ScoreMatch[];
  rules: FrozenRankingRules;
  seasonEnd?: boolean;
}>;

/** Pure interpretation of current official regular-season scores and frozen rules. */
export function calculateStandings(input: StandingsInput) {
  const { clubs, matches, rules } = input;
  const rows = new Map<string, StandingRow>(
    clubs.map((club) => [
      club.id,
      {
        club: club.id,
        played: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        goalsFor: 0,
        goalsAgainst: 0,
        goalDifference: 0,
        points: 0n,
        rank: 0,
      },
    ]),
  );
  if (rows.size !== clubs.length || new Set(matches.map((row) => row.id)).size !== matches.length)
    throw new Error('Duplicate official source identity.');
  for (const match of matches) {
    if (
      ![match.homeScore, match.awayScore].every(
        (score) => Number.isSafeInteger(score) && score >= 0,
      ) ||
      match.home === match.away
    )
      throw new Error('Invalid official score.');
    const home = rows.get(match.home);
    const away = rows.get(match.away);
    if (!home || !away) throw new Error('An official Match must belong to approved participants.');
    for (const [row, goalsFor, goalsAgainst] of [
      [home, match.homeScore, match.awayScore],
      [away, match.awayScore, match.homeScore],
    ] as const) {
      row.played++;
      row.goalsFor += goalsFor;
      row.goalsAgainst += goalsAgainst;
      row.goalDifference = row.goalsFor - row.goalsAgainst;
      if (goalsFor > goalsAgainst) {
        row.wins++;
        row.points += BigInt(rules.winPoints);
      } else if (goalsFor === goalsAgainst) {
        row.draws++;
        row.points += BigInt(rules.drawPoints);
      } else {
        row.losses++;
        row.points += BigInt(rules.lossPoints);
      }
    }
  }
  const fields = {
    POINTS: 'points',
    GOAL_DIFFERENCE: 'goalDifference',
    GOALS_FOR: 'goalsFor',
  } as const;
  const compare = (left: StandingRow, right: StandingRow) => {
    for (const criterion of rules.rankingPriority) {
      const a = left[fields[criterion]],
        b = right[fields[criterion]];
      if (a !== b) return a > b ? -1 : 1;
    }
    return 0;
  };
  const codes = new Map(clubs.map((club) => [club.id, club.code]));
  const display = (left: StandingRow, right: StandingRow) =>
    codes.get(left.club)! < codes.get(right.club)!
      ? -1
      : codes.get(left.club)! > codes.get(right.club)!
        ? 1
        : left.club < right.club
          ? -1
          : 1;
  const ordered = [...rows.values()].sort((a, b) => compare(a, b) || display(a, b));
  const consequential = (first: number, last: number) =>
    first === 1 ||
    (first <= rules.qualificationCount && last > rules.qualificationCount) ||
    (first <= clubs.length - rules.relegationCount && last > clubs.length - rules.relegationCount);
  const complete =
    rules.allScheduledMatchesOfficial &&
    matches.length === clubs.length * (clubs.length - 1) &&
    new Set(matches.map((row) => `${row.home}:${row.away}`)).size === matches.length;
  const result: StandingRow[] = [];
  const unresolvedGroups: string[][] = [];
  for (let start = 0; start < ordered.length;) {
    let end = start + 1;
    while (end < ordered.length && compare(ordered[start], ordered[end]) === 0) end++;
    const original = ordered.slice(start, end);
    const members = new Set(original.map((row) => row.club));
    const h2h = new Map(original.map((row) => [row.club, { points: 0n, awayGoals: 0 }]));
    const resolve =
      !!input.seasonEnd && complete && original.length > 1 && consequential(start + 1, end);
    if (resolve)
      for (const match of matches)
        if (members.has(match.home) && members.has(match.away)) {
          const home = h2h.get(match.home)!;
          const away = h2h.get(match.away)!;
          home.points += BigInt(
            match.homeScore > match.awayScore
              ? rules.winPoints
              : match.homeScore === match.awayScore
                ? rules.drawPoints
                : rules.lossPoints,
          );
          away.points += BigInt(
            match.awayScore > match.homeScore
              ? rules.winPoints
              : match.awayScore === match.homeScore
                ? rules.drawPoints
                : rules.lossPoints,
          );
          away.awayGoals += match.awayScore;
        }
    const additional = (left: StandingRow, right: StandingRow) =>
      resolve
        ? (h2h.get(right.club)!.points === h2h.get(left.club)!.points
            ? 0
            : h2h.get(right.club)!.points > h2h.get(left.club)!.points
              ? 1
              : -1) || h2h.get(right.club)!.awayGoals - h2h.get(left.club)!.awayGoals
        : 0;
    original.sort((a, b) => additional(a, b) || display(a, b));
    let previous: StandingRow | undefined;
    original.forEach((row, index) => {
      row.rank = previous && additional(previous, row) === 0 ? previous.rank : start + index + 1;
      previous = row;
      result.push(row);
    });
    for (let index = 0; index < original.length;) {
      let next = index + 1;
      while (next < original.length && original[next].rank === original[index].rank) next++;
      if (next - index > 1 && consequential(start + index + 1, start + next))
        unresolvedGroups.push(original.slice(index, next).map((row) => row.club));
      index = next;
    }
    start = end;
  }
  return { rows: result, unresolvedGroups, completeRegularSeason: complete };
}
