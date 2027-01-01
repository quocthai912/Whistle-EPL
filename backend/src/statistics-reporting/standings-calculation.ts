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

export function verifyPublishedFixtures(
  clubs: readonly { id: string }[],
  fixtures: readonly {
    id: string;
    home: string;
    away: string;
    initialVersionId: string;
    currentScheduleRevisionId: string | null;
  }[],
  version: string | null,
) {
  const members = new Set(clubs.map((c) => c.id));
  if (
    !version ||
    members.size !== clubs.length ||
    fixtures.length !== clubs.length * (clubs.length - 1) ||
    new Set(fixtures.map((f) => f.id)).size !== fixtures.length ||
    new Set(fixtures.map((f) => f.home + ':' + f.away)).size !== fixtures.length ||
    fixtures.some(
      (f) =>
        !f.currentScheduleRevisionId ||
        f.initialVersionId !== version ||
        f.home === f.away ||
        !members.has(f.home) ||
        !members.has(f.away),
    )
  )
    throw new Error('Published draw does not match approved participants.');
}

export function fixedGroupFacts(
  clubs: readonly string[],
  matches: readonly ScoreMatch[],
  rules: FrozenRankingRules,
) {
  const group = new Map(clubs.map((club) => [club, { club, points: 0n, awayGoals: 0 }]));
  for (const match of matches) {
    const home = group.get(match.home),
      away = group.get(match.away);
    if (!home || !away) continue;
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
        : match.homeScore === match.awayScore
          ? rules.drawPoints
          : rules.lossPoints,
    );
    away.awayGoals += match.awayScore;
  }
  return [...group.values()];
}

export type PendingScope = { clubs: string[]; first: number; last: number; stakes: string[] };

export function validRankingRules(rules: {
  winPoints: number | null;
  drawPoints: number | null;
  lossPoints: number | null;
  qualificationCount: number | null;
  relegationCount: number | null;
  rankingPriority: readonly string[];
}) {
  const {
    qualificationCount: q,
    relegationCount: r,
    rankingPriority: priority,
    winPoints,
    drawPoints,
    lossPoints,
  } = rules;
  return (
    [q, r, winPoints, drawPoints, lossPoints].every(Number.isSafeInteger) &&
    q! >= 0 &&
    r! >= 0 &&
    winPoints! > drawPoints! &&
    drawPoints! > lossPoints! &&
    priority.length === 3 &&
    ['POINTS', 'GOAL_DIFFERENCE', 'GOALS_FOR'].every((code) => priority.includes(code))
  );
}

/** Pure interpretation of current official regular-season scores and frozen rules. */
export function calculateStandings(input: StandingsInput) {
  const { clubs, matches, rules } = input;
  const { qualificationCount: q, relegationCount: r } = rules;
  if (!validRankingRules(rules) || r >= clubs.length || q + r > clubs.length)
    throw new Error('Invalid seasonal ranking rules.');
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
  function stakes(first: number, last: number) {
    const values: string[] = [];
    if (first === 1) values.push('CHAMPION');
    if (first <= q && last > q) values.push('QUALIFICATION');
    if (first <= clubs.length - r && last > clubs.length - r) values.push('RELEGATION');
    return values;
  }
  const pendingScopes: PendingScope[] = [];
  const originalGroups: ReturnType<typeof fixedGroupFacts>[] = [];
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
    const resolve =
      !!input.seasonEnd && complete && original.length > 1 && stakes(start + 1, end).length > 0;
    const facts = resolve
      ? fixedGroupFacts(
          original.map((row) => row.club),
          matches,
          rules,
        )
      : [];
    if (resolve) originalGroups.push(facts);
    const h2h = new Map(facts.map((row) => [row.club, row]));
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
      const affected = stakes(start + index + 1, start + next);
      if (next - index > 1 && affected.length) {
        const tied = original.slice(index, next).map((row) => row.club);
        unresolvedGroups.push(tied);
        if (resolve)
          pendingScopes.push({
            clubs: tied,
            first: start + index + 1,
            last: start + next,
            stakes: affected,
          });
      }
      index = next;
    }
    start = end;
  }
  return {
    originalGroups,
    pendingScopes,
    rows: result,
    unresolvedGroups,
    completeRegularSeason: complete,
  };
}
