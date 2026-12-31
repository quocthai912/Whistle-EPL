import { officialScoringContexts } from '../match-results/match-reports.service';
import { loadSeasonApprovedClubFacts } from '../registry-registration/registry-public-facts';
import { currentVietnamDateIso } from '../platform/vietnam-date';
import { SeasonStatistics, type StatisticsReadContext } from './season-statistics.service';
import { effectiveStandings } from './effective-standings';
import type { PendingScope, StandingRow } from './standings-calculation';
import { ApplicationError } from '../platform/application-error';
import { isKnownRollback } from '../platform/database.service';
import type { SummarySourceStatus } from './summary-readiness.service';
import type { SummaryContent } from './summary-snapshot';

type Contribution = Awaited<ReturnType<typeof officialScoringContexts>>[number];
type Context = {
  club: string;
  name: string;
  category: 'U21' | 'Không thuộc U21' | null;
  goals: number;
};
type Scorer = { identity: string; total: number; contexts: Context[] };
type Row = Omit<StandingRow, 'points'> & { points: string | bigint };
const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

function header(season: string, at: Date, count: number, missing = false) {
  const conditions = !count ? ['NO_OFFICIAL_RESULT'] : missing ? ['MISSING_U21'] : [];
  return { season, date: currentVietnamDateIso(at), conditions, exportable: !conditions.length };
}

export function standingsReport(
  season: string,
  at: Date,
  clubs: readonly { id: string; name: string }[],
  standings: Row[],
  scopes: PendingScope[],
  count: number,
) {
  const names = new Map(clubs.map((c) => [c.id, c.name]));
  function name(id: string) {
    const value = names.get(id);
    if (!value) throw new Error('Missing approved team.');
    return value;
  }
  const rows = standings.map(
    ({
      rank,
      club,
      played,
      wins,
      draws,
      losses,
      goalsFor,
      goalsAgainst,
      goalDifference,
      points,
    }) => ({
      rank,
      team: name(club),
      played,
      wins,
      draws,
      losses,
      goalsFor,
      goalsAgainst,
      goalDifference,
      points: String(points),
    }),
  );
  const notices = scopes.map(({ clubs, first, last, stakes }) => ({
    teams: clubs.map(name),
    first,
    last,
    stakes,
  }));
  return { ...header(season, at, count), form: 'BM5.1' as const, rows, notices };
}

export function scorersReport(
  season: string,
  at: Date,
  contributions: Contribution[],
  count: number,
) {
  const people = new Map<string, Scorer>();
  const contexts = new Map<string, Context>();
  for (const { identity, registrationVersionId, name, club, u21, goals } of [...contributions].sort(
    (a, b) =>
      compare(a.clubCode, b.clubCode) ||
      compare(a.registrationVersionId, b.registrationVersionId) ||
      compare(a.name, b.name),
  )) {
    const person: Scorer = people.get(identity) ?? { identity, total: 0, contexts: [] };
    const key = JSON.stringify([identity, registrationVersionId, name]);
    let context = contexts.get(key);
    if (!context) {
      context = {
        name,
        club,
        category: u21 === null ? null : u21 ? 'U21' : 'Không thuộc U21',
        goals: 0,
      };
      contexts.set(key, context);
      person.contexts.push(context);
    }
    context.goals += goals;
    person.total += goals;
    people.set(identity, person);
  }
  const rows = [...people.values()]
    .sort((a, b) => b.total - a.total || compare(a.identity, b.identity))
    .map(({ identity, contexts, total }, i) => ({ no: i + 1, identity, contexts, total }));
  return {
    ...header(
      season,
      at,
      count,
      contributions.some((c) => c.u21 === null),
    ),
    form: 'BM5.2' as const,
    rows,
    notices: [],
  };
}

export type SummaryReportProjection = {
  form: 'BM5.3';
  season: string;
  date: string | null;
  versionId: string | null;
  versionNumber: number | null;
  state: string | null;
  sourceStatus: SummarySourceStatus | null;
  exportable: boolean;
  conditions: readonly string[];
  warnings: readonly string[];
  notices: [];
  rows: [];
  content: SummaryContent | null;
};

export function summaryReport(input: {
  season: string;
  date: string | null;
  versionId: string | null;
  versionNumber: number | null;
  state: string | null;
  sourceStatus: SummarySourceStatus | null;
  exportable: boolean;
  conditions: readonly string[];
  warnings: readonly string[];
  content: SummaryContent | null;
}): SummaryReportProjection {
  return {
    form: 'BM5.3',
    season: input.season,
    date: input.date,
    versionId: input.versionId,
    versionNumber: input.versionNumber,
    state: input.state,
    sourceStatus: input.sourceStatus,
    exportable: input.exportable,
    conditions: [...input.conditions],
    warnings: [...input.warnings],
    notices: [],
    rows: [],
    content: input.content,
  };
}

/** Caller authorizes and holds one shared season lock. Keep basis separate from visible fields. */
export class CompetitionReports {
  constructor(private readonly statistics: SeasonStatistics) {}
  async read(context: StatisticsReadContext, seasonId: string, form: 'BM5.1' | 'BM5.2', at: Date) {
    try {
      const { complete, statisticsRevision, reportVersionIds, interpretation, players } =
        await this.statistics.inspect(context, seasonId, 'report');
      if (!complete) throw new Error('Inconsistent seasonal projection.');
      const basis = { statisticsRevision, reportVersionIds };
      const count = reportVersionIds.length;
      if (form === 'BM5.1') {
        const view = await effectiveStandings(context, seasonId, interpretation);
        const approved = await loadSeasonApprovedClubFacts(context, seasonId);
        const clubs = approved.clubs.map((c) => ({ id: c.clubId, name: c.name }));
        return {
          report: standingsReport(view.seasonName, at, clubs, view.rows, view.pendingScopes, count),
          basis: {
            ...basis,
            clubs: approved.clubSources,
            rules: view.frozenRankingBasis,
            groups: view.originalGroups,
            rankingResolutionVersionIds: view.rankingResolutionVersionIds,
          },
        };
      }
      const contributions = await officialScoringContexts(context, seasonId, reportVersionIds);
      const report = scorersReport(interpretation.seasonName, at, contributions, count);
      const expected = new Map(
        players.filter((p) => p.goals > 0).map((p) => [p.playerId, p.goals]),
      );
      if (
        expected.size !== report.rows.length ||
        report.rows.some((r) => expected.get(r.identity) !== r.total)
      )
        throw new Error('Unreconciled scorer totals.');
      return { report, basis: { ...basis, contributions } };
    } catch (error) {
      if (isKnownRollback(error)) throw error;
      throw new ApplicationError(
        503,
        'TEMPORARILY_UNAVAILABLE',
        'Không thể xác minh nguồn báo cáo. Vui lòng thử lại sau.',
      );
    }
  }
}
