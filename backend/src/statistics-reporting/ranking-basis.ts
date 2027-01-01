import type { calculateStandings, FrozenRankingRules, ScoreMatch } from './standings-calculation';
import { contentDigest } from '../platform/content-digest';

export type Scope = { clubIds: string[]; positions: number[]; stakes: string[] };
export function scopeOf({ clubIds, positions, stakes }: Scope) {
  return {
    clubIds: [...clubIds].sort(),
    positions: [...positions].sort((a, b) => a - b),
    stakes: [...stakes].sort(),
  };
}
export function sameScope(a: Scope, b: Scope) {
  return contentDigest(scopeOf(a)) === contentDigest(scopeOf(b));
}

// Use the original group from the standings pass, even when only a subset still ties.
export function rankingBasis(
  result: ReturnType<typeof calculateStandings>,
  matches: readonly ScoreMatch[],
  rules: FrozenRankingRules,
) {
  return result.pendingScopes.map(({ clubs, first, stakes }) => {
    const scope = scopeOf({ clubIds: clubs, positions: clubs.map((_, i) => first + i), stakes });
    const group = result.originalGroups.find((g) => g.some((row) => row.club === clubs[0]))!;
    const members = group
      .map(({ club, points, awayGoals }) => {
        const row = result.rows.find((r) => r.club === club)!;
        return {
          club,
          points: String(row.points),
          goalDifference: row.goalDifference,
          goalsFor: row.goalsFor,
          mutualPoints: String(points),
          awayGoals,
        };
      })
      .sort((a, b) => (a.club < b.club ? -1 : 1));
    const ids = new Set(members.map((m) => m.club));
    const mutual = matches
      .filter((m) => ids.has(m.home) && ids.has(m.away))
      .map(({ id, home, away, homeScore, awayScore }) => ({ id, home, away, homeScore, awayScore }))
      .sort((a, b) => (a.id < b.id ? -1 : 1));
    return {
      scope,
      members,
      mutual,
      rules: { ...rules, rankingPriority: [...rules.rankingPriority] },
      complete: result.completeRegularSeason,
      clubCount: result.rows.length,
    };
  });
}
export type SportingBasis = ReturnType<typeof rankingBasis>[number];

export function matchingBasis(bases: readonly SportingBasis[], scope: Scope, stored: unknown) {
  const basis = bases.find((b) => sameScope(b.scope, scope));
  return basis && contentDigest(basis) === contentDigest(stored) ? basis : undefined;
}
