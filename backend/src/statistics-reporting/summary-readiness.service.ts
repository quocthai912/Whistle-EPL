import { officialAwardNames } from '../match-results/match-reports.service';
import { isKnownRollback } from '../platform/database.service';
import type { LockResource, TransactionContext } from '../platform/transaction-context';
import { loadSeasonApprovedClubFacts } from '../registry-registration/registry-public-facts';
import type { SeasonDependenciesPort } from '../season-regulations/season-dependencies.port';
import { effectiveStandings } from './effective-standings';
import type { SeasonStatistics } from './season-statistics.service';
import {
  buildSummarySnapshot,
  parseSummarySnapshot,
  sameSummaryBasis,
  type SeasonSummarySnapshot,
  type SummaryVersionBasis,
} from './summary-snapshot';

export type SummaryVersionLabel =
  'CURRENT_CONFIRMED' | 'ACTIVE_DRAFT' | 'ACTIVE_SUBMITTED' | 'ACTIVE_SUCCESSOR' | 'HISTORICAL';

export type SummarySourceStatus =
  'CURRENT' | 'STALE' | 'TEMPORARILY_BLOCKED' | 'UNAVAILABLE' | 'UNVERIFIABLE';

export type SummaryPendingCorrection = Readonly<{
  kind: 'OFFICIAL_RESULT_CORRECTION' | 'RANKING_PROPOSAL';
  id: string;
  targetId: string;
}>;

export type SummaryEligibilityHoldFact = Readonly<{
  reviewCaseId: string;
  matchId: string | null;
  disposition: string | null;
  unresolved: boolean;
  holdReleased: boolean | null;
}>;

export type SummaryHistoricalReview = Readonly<{
  caseId: string;
  obligationId: string;
  reviewStatus: string;
  clubIds: readonly string[];
  positions: readonly number[];
  stakes: readonly string[];
}>;

export type SummaryUnresolvedScope = Readonly<{
  clubs: readonly string[];
  first: number;
  last: number;
  stakes: readonly string[];
}>;

export type SummaryLabeledVersion = Readonly<{
  versionId: string;
  versionNumber: number;
  state: string;
  label: SummaryVersionLabel;
  reportDate: string | null;
  preparedBy: string;
  predecessorVersionId: string | null;
  reason: string | null;
  submittedAt: string | null;
  decidedAt: string | null;
  decidedBy: string | null;
  decisionReason: string | null;
  revision: string;
}>;

export type SummaryCaseReadModel = Readonly<{
  caseId: string;
  revision: string;
  currentConfirmedVersionId: string | null;
  activeVersionId: string | null;
  needsReconfirmation: boolean;
  needsEligibilityReview: boolean;
  versions: readonly SummaryLabeledVersion[];
}>;

export type SummaryReadinessEvaluation = Readonly<{
  seasonId: string;
  seasonState: string;
  seasonName: string;
  officialCount: number | null;
  scheduledCount: number | null;
  unresolvedScopes: readonly SummaryUnresolvedScope[] | null;
  historicalReviews: readonly SummaryHistoricalReview[] | null;
  pendingCorrections: readonly SummaryPendingCorrection[] | null;
  eligibilityHolds: readonly SummaryEligibilityHoldFact[] | null;
  missingSources: readonly string[];
  unavailableSources: readonly string[];
  conditions: readonly string[];
  canCreate: boolean;
  caseSummary: SummaryCaseReadModel | null;
  currentBasis: SummaryVersionBasis | null;
  candidateSnapshot: SeasonSummarySnapshot | null;
}>;

export type SummaryVersionClassification = Readonly<{
  sourceStatus: SummarySourceStatus;
  blockers: readonly string[];
  parsedSnapshot: SeasonSummarySnapshot | null;
  isExportableConfirmed: boolean;
}>;

export const formatDateOnly = (value: Date | null) =>
  value ? value.toISOString().slice(0, 10) : null;

const conditionLabels: Readonly<Record<string, string>> = {
  SEASON_CLOSED: 'Mùa giải đã đóng, chỉ được phép xem và xuất bản tổng kết đủ điều kiện.',
  ACTIVE_SUMMARY_EXISTS: 'Đang có phiên bản tổng kết chờ xử lý hoặc đang soạn thảo.',
  MISSING_REGULATION: 'Mùa giải chưa có quy định hiệu lực.',
  INCOMPLETE_SCHEDULE: 'Lịch thi đấu chính thức chưa đủ số trận vòng tròn hai lượt của mùa giải.',
  INCOMPLETE_RESULTS: 'Chưa có đủ kết quả chính thức cho toàn bộ lịch thi đấu.',
  UNRESOLVED_RANKING: 'Còn nhóm đồng hạng quyết định chưa được phân hạng.',
  OPEN_HISTORICAL_REVIEW: 'Còn hồ sơ phân hạng cần xem xét lại.',
  PENDING_CORRECTION: 'Đang có đề xuất điều chỉnh kết quả hoặc phân hạng chờ duyệt.',
  ELIGIBILITY_HOLD: 'Còn ảnh hưởng tư cách thi đấu chưa được giải tỏa.',
  MISSING_AWARD_SOURCE: 'Chưa thể xác minh đầy đủ dữ liệu danh hiệu tổng kết.',
};

/** Single source of truth for classifying summary version labels across list and detail views. */
export function labelSummaryVersion(
  version: { id: string; state: string },
  currentConfirmedId: string | null,
): SummaryVersionLabel {
  if (version.id === currentConfirmedId && version.state === 'CONFIRMED') {
    return 'CURRENT_CONFIRMED';
  }
  if (version.state === 'DRAFT' || version.state === 'SUBMITTED') {
    if (currentConfirmedId) return 'ACTIVE_SUCCESSOR';
    return version.state === 'DRAFT' ? 'ACTIVE_DRAFT' : 'ACTIVE_SUBMITTED';
  }
  return 'HISTORICAL';
}

/** Read-only UC22 summary readiness evaluator. Never creates cases or versions. */
export class SummaryReadinessService {
  constructor(
    private readonly statistics: SeasonStatistics,
    private readonly dependencies: SeasonDependenciesPort,
  ) {}

  async discoverLocks(db: TransactionContext['db'], seasonId: string): Promise<LockResource[]> {
    const [impacts, summaryCase, rankingCases] = await Promise.all([
      this.dependencies.discover('resultImpactReviews', db, { seasonId }),
      db.seasonSummaryCase.findUnique({
        where: { seasonId },
        select: {
          id: true,
          currentConfirmedVersionId: true,
          versions: {
            where: { state: { in: ['DRAFT', 'SUBMITTED'] } },
            select: { id: true },
          },
        },
      }),
      db.rankingResolutionCase.findMany({
        where: { seasonId, reviewStatus: { not: 'NO_LONGER_REQUIRED' } },
        select: {
          id: true,
          currentApprovedVersionId: true,
          versions: { where: { state: 'SUBMITTED' }, select: { id: true } },
        },
      }),
    ]);

    const locks: LockResource[] = [
      { kind: 'season', key: seasonId, mode: 'shared' },
      ...(impacts.status === 'KNOWN' ? impacts.locks : []),
    ];
    for (const rc of rankingCases) {
      locks.push({ kind: 'rankingResolutionCase', key: rc.id, mode: 'shared' });
      const rankingVersionIds = new Set<string>();
      if (rc.currentApprovedVersionId) rankingVersionIds.add(rc.currentApprovedVersionId);
      for (const v of rc.versions) rankingVersionIds.add(v.id);
      for (const id of rankingVersionIds) {
        locks.push({ kind: 'rankingResolutionVersion', key: id, mode: 'shared' });
      }
    }
    if (summaryCase) {
      locks.push({ kind: 'seasonSummaryCase', key: summaryCase.id, mode: 'shared' });
      const versionIds = new Set<string>();
      if (summaryCase.currentConfirmedVersionId) {
        versionIds.add(summaryCase.currentConfirmedVersionId);
      }
      for (const v of summaryCase.versions) versionIds.add(v.id);
      for (const id of versionIds) {
        locks.push({ kind: 'seasonSummaryVersion', key: id, mode: 'shared' });
      }
    }
    return locks;
  }

  async evaluate(
    context: TransactionContext,
    seasonId: string,
  ): Promise<SummaryReadinessEvaluation> {
    context.assertLockCoverage([{ kind: 'season', key: seasonId, mode: 'shared' }]);
    const season = await context.db.season.findUniqueOrThrow({
      where: { id: seasonId },
      select: {
        id: true,
        name: true,
        state: true,
        currentRegulationVersionId: true,
        statisticsRevision: true,
      },
    });

    const summaryCaseRow = await context.db.seasonSummaryCase.findUnique({
      where: { seasonId },
      include: {
        versions: { orderBy: { versionNumber: 'desc' } },
        seasonSummaryEligibilityHolds: {
          where: { releasedAt: null },
          select: { reviewCaseId: true },
        },
      },
    });
    const activeVersion =
      summaryCaseRow?.versions.find((v) => v.state === 'DRAFT' || v.state === 'SUBMITTED') ?? null;
    if (summaryCaseRow) {
      const summaryLocks: LockResource[] = [
        { kind: 'seasonSummaryCase', key: summaryCaseRow.id, mode: 'shared' },
      ];
      if (summaryCaseRow.currentConfirmedVersionId) {
        summaryLocks.push({
          kind: 'seasonSummaryVersion',
          key: summaryCaseRow.currentConfirmedVersionId,
          mode: 'shared',
        });
      }
      if (activeVersion && activeVersion.id !== summaryCaseRow.currentConfirmedVersionId) {
        summaryLocks.push({
          kind: 'seasonSummaryVersion',
          key: activeVersion.id,
          mode: 'shared',
        });
      }
      context.assertLockCoverage(summaryLocks);
    }
    const caseSummary: SummaryCaseReadModel | null = summaryCaseRow
      ? {
          caseId: summaryCaseRow.id,
          revision: String(summaryCaseRow.revision),
          currentConfirmedVersionId: summaryCaseRow.currentConfirmedVersionId,
          activeVersionId: activeVersion?.id ?? null,
          needsReconfirmation: summaryCaseRow.needsReconfirmation,
          needsEligibilityReview: summaryCaseRow.needsEligibilityReview,
          versions: summaryCaseRow.versions.map((v) => ({
            versionId: v.id,
            versionNumber: v.versionNumber,
            state: v.state,
            label: labelSummaryVersion(v, summaryCaseRow.currentConfirmedVersionId),
            reportDate: formatDateOnly(v.reportDate),
            preparedBy: v.preparedBy,
            predecessorVersionId: v.predecessorVersionId,
            reason: v.reason,
            submittedAt: v.submittedAt?.toISOString() ?? null,
            decidedAt: v.decidedAt?.toISOString() ?? null,
            decidedBy: v.decidedBy,
            decisionReason: v.decisionReason,
            revision: String(v.revision),
          })),
        }
      : null;

    const unavailableSources: string[] = [];
    const missingSources: string[] = [];

    // 1. Read pending corrections & historical ranking reviews (independent of projection health).
    const [pendingResults, rankingCases, pendingRankingVersions, impacts] = await Promise.all([
      context.db.matchReportVersion.findMany({
        where: { seasonId, state: 'PENDING', baseOfficialReportVersionId: { not: null } },
        select: { id: true, matchId: true },
        orderBy: { id: 'asc' },
      }),
      context.db.rankingResolutionCase.findMany({
        where: { seasonId, reviewStatus: { not: 'NO_LONGER_REQUIRED' } },
        include: { obligation: true },
        orderBy: { id: 'asc' },
      }),
      context.db.rankingResolutionVersion.findMany({
        where: { seasonId, state: 'SUBMITTED' },
        select: { id: true, caseId: true },
        orderBy: { id: 'asc' },
      }),
      this.dependencies.read('resultImpactReviews', context, { seasonId }),
    ]);
    if (rankingCases.length || pendingRankingVersions.length) {
      const rankingLocks: LockResource[] = [
        ...rankingCases.flatMap((rc) => [
          { kind: 'rankingResolutionCase' as const, key: rc.id, mode: 'shared' as const },
          ...(rc.currentApprovedVersionId
            ? [
                {
                  kind: 'rankingResolutionVersion' as const,
                  key: rc.currentApprovedVersionId,
                  mode: 'shared' as const,
                },
              ]
            : []),
        ]),
        ...pendingRankingVersions.map((v) => ({
          kind: 'rankingResolutionVersion' as const,
          key: v.id,
          mode: 'shared' as const,
        })),
      ];
      context.assertLockCoverage(rankingLocks);
    }

    const pendingCorrections: SummaryPendingCorrection[] = [
      ...pendingResults.map((row) => ({
        kind: 'OFFICIAL_RESULT_CORRECTION' as const,
        id: row.id,
        targetId: row.matchId,
      })),
      ...pendingRankingVersions.map((row) => ({
        kind: 'RANKING_PROPOSAL' as const,
        id: row.id,
        targetId: row.caseId,
      })),
    ];

    const historicalReviews: SummaryHistoricalReview[] = rankingCases
      .filter((rc) => rc.reviewStatus === 'NEEDS_REVIEW' || rc.reviewStatus === 'PENDING_REVIEW')
      .map((rc) => ({
        caseId: rc.id,
        obligationId: rc.obligationId,
        reviewStatus: rc.reviewStatus,
        clubIds: rc.obligation.clubIds,
        positions: rc.obligation.positions,
        stakes: rc.obligation.stakes,
      }));

    let eligibilityHolds: SummaryEligibilityHoldFact[] | null = null;
    if (impacts.status === 'UNAVAILABLE') {
      unavailableSources.push('RESULT_IMPACT_REVIEWS');
    } else if (impacts.status === 'KNOWN') {
      const openHoldIds = new Set(
        summaryCaseRow?.seasonSummaryEligibilityHolds.map((h) => h.reviewCaseId) ?? [],
      );
      const causeMap = new Map(impacts.facts.causes.map((c) => [c.caseId, c]));
      const holdMap = new Map(impacts.facts.holds.map((h) => [h.reviewCaseId, h]));
      const allIds = new Set<string>([
        ...impacts.facts.causes.filter((c) => c.unresolved).map((c) => c.caseId),
        ...impacts.facts.holds.filter((h) => !h.released).map((h) => h.reviewCaseId),
        ...openHoldIds,
      ]);
      eligibilityHolds = [...allIds].sort().map((reviewCaseId) => {
        const cause = causeMap.get(reviewCaseId);
        const hold = holdMap.get(reviewCaseId);
        return {
          reviewCaseId,
          matchId: cause?.matchId ?? null,
          disposition: cause?.disposition ?? null,
          unresolved: cause?.unresolved ?? true,
          holdReleased: hold ? hold.released : openHoldIds.has(reviewCaseId) ? false : null,
        };
      });
    } else {
      // VERIFIED_NOT_INTRODUCED
      eligibilityHolds = [];
    }

    // 2. Inspect statistics projections and effective standings safely.
    let officialCount: number | null = null;
    let scheduledCount: number | null = null;
    let completeRegularSeason: boolean | null = null;
    let expectedRegularMatches: number | null = null;
    let unresolvedScopes: SummaryUnresolvedScope[] | null = null;
    let currentBasis: SummaryVersionBasis | null = null;
    let candidateSnapshot: SeasonSummarySnapshot | null = null;

    try {
      const view = await this.statistics.inspect(context, seasonId, 'report');
      if (!view.complete) {
        unavailableSources.push('STATISTICS_PROJECTION');
      } else {
        const totalScheduled = await context.db.match.count({ where: { seasonId } });
        const officialMatchesCount = view.reportVersionIds.length;
        if (officialMatchesCount > totalScheduled) {
          unavailableSources.push('STATISTICS_PROJECTION');
        } else {
          scheduledCount = totalScheduled;
          officialCount = officialMatchesCount;
          const standingView = await effectiveStandings(context, seasonId, view.interpretation);
          completeRegularSeason = standingView.completeRegularSeason;
          expectedRegularMatches =
            standingView.rows.length > 1
              ? standingView.rows.length * (standingView.rows.length - 1)
              : null;
          unresolvedScopes = standingView.pendingScopes.map((scope) => ({
            clubs: scope.clubs,
            first: scope.first,
            last: scope.last,
            stakes: scope.stakes,
          }));
          const regulationVersionId =
            view.interpretation.frozenRankingBasis &&
            typeof view.interpretation.frozenRankingBasis === 'object' &&
            'rankingRegulationVersionId' in view.interpretation.frozenRankingBasis &&
            typeof view.interpretation.frozenRankingBasis.rankingRegulationVersionId === 'string'
              ? view.interpretation.frozenRankingBasis.rankingRegulationVersionId
              : season.currentRegulationVersionId;

          if (regulationVersionId) {
            currentBasis = {
              regulationVersionId: regulationVersionId.toLowerCase(),
              basisStatisticsRevision: String(season.statisticsRevision),
              officialReportVersionIds: [...view.reportVersionIds]
                .map((id) => id.toLowerCase())
                .sort(),
              rankingResolutionVersionIds: [...standingView.rankingResolutionVersionIds]
                .map((id) => id.toLowerCase())
                .sort(),
            };
          }

          const completeCoverage =
            totalScheduled > 0 &&
            officialCount === totalScheduled &&
            standingView.completeRegularSeason;
          const readyForSnapshot =
            completeCoverage &&
            unresolvedScopes.length === 0 &&
            historicalReviews.length === 0 &&
            pendingCorrections.length === 0 &&
            eligibilityHolds !== null &&
            eligibilityHolds.length === 0 &&
            unavailableSources.length === 0 &&
            currentBasis !== null;

          if (readyForSnapshot && currentBasis) {
            try {
              const approvedClubs = await loadSeasonApprovedClubFacts(context, seasonId);
              const namesByClub = new Map(approvedClubs.clubs.map((c) => [c.clubId, c.name]));
              const { achievements, frozenRankingBasis } = view.interpretation;
              const relegationCount =
                frozenRankingBasis &&
                typeof frozenRankingBasis === 'object' &&
                'relegationCount' in frozenRankingBasis &&
                Number.isSafeInteger(frozenRankingBasis.relegationCount)
                  ? (frozenRankingBasis.relegationCount as number)
                  : null;
              if (relegationCount === null) throw new Error('Missing frozen relegationCount.');
              const topScorerIds = achievements.topScorers;
              const goldenGloveIds = achievements.goldenGloves;
              const playerStats = new Map(achievements.players.map((p) => [p.player, p]));
              const awardNames = await officialAwardNames(
                context,
                seasonId,
                view.reportVersionIds,
                {
                  topScorerIds,
                  goldenGloveIds,
                },
              );
              const topGoals = topScorerIds.length
                ? (playerStats.get(topScorerIds[0])?.goals ?? 0)
                : 0;
              const topCleanSheets = goldenGloveIds.length
                ? (playerStats.get(goldenGloveIds[0])?.cleanSheets ?? 0)
                : 0;
              const standings = standingView.rows.map((row) => {
                const name = namesByClub.get(row.club);
                if (!name) throw new Error('Missing approved club name.');
                return {
                  clubId: row.club,
                  name,
                  rank: row.rank,
                  goalsFor: row.goalsFor,
                  goalsAgainst: row.goalsAgainst,
                };
              });
              const totalCompetitionGoals = standings.reduce((acc, row) => acc + row.goalsFor, 0);
              candidateSnapshot = buildSummarySnapshot({
                seasonName: season.name,
                basis: {
                  regulationVersionId: currentBasis.regulationVersionId,
                  officialReportVersionIds: currentBasis.officialReportVersionIds,
                  rankingResolutionVersionIds: currentBasis.rankingResolutionVersionIds,
                },
                completeRegularSeason: true,
                unresolvedTieCount: unresolvedScopes.length,
                relegationCount,
                standings,
                topScorers: topScorerIds.length
                  ? {
                      value: topGoals,
                      recipients: topScorerIds.map((playerId) => ({
                        playerId,
                        contexts: awardNames.topScorerContexts.get(playerId) ?? [],
                      })),
                    }
                  : { value: null, recipients: [] },
                goldenGloves: goldenGloveIds.length
                  ? {
                      value: topCleanSheets,
                      recipients: goldenGloveIds.map((playerId) => ({
                        playerId,
                        contexts: awardNames.goldenGloveContexts.get(playerId) ?? [],
                      })),
                    }
                  : { value: null, recipients: [] },
                totalCompetitionGoals,
              });
            } catch (error) {
              if (isKnownRollback(error)) throw error;
              unavailableSources.push('AWARD_SOURCE');
            }
          }
        }
      }
    } catch (error) {
      if (isKnownRollback(error)) throw error;
      unavailableSources.push('STATISTICS_PROJECTION');
      officialCount = null;
      scheduledCount = null;
      completeRegularSeason = null;
      expectedRegularMatches = null;
      unresolvedScopes = null;
      currentBasis = null;
      candidateSnapshot = null;
    }

    if (season.state !== 'OPEN') missingSources.push('SEASON_CLOSED');
    if (activeVersion) missingSources.push('ACTIVE_SUMMARY_EXISTS');
    if (!season.currentRegulationVersionId && !currentBasis?.regulationVersionId) {
      missingSources.push('MISSING_REGULATION');
    }
    if (officialCount !== null && scheduledCount !== null) {
      const scheduleShort =
        scheduledCount === 0 ||
        (expectedRegularMatches !== null &&
          expectedRegularMatches > 0 &&
          scheduledCount < expectedRegularMatches) ||
        (officialCount === scheduledCount && completeRegularSeason === false);
      if (scheduleShort) missingSources.push('INCOMPLETE_SCHEDULE');
      if (scheduledCount > 0 && officialCount < scheduledCount) {
        missingSources.push('INCOMPLETE_RESULTS');
      }
    }
    if (unresolvedScopes !== null && unresolvedScopes.length > 0) {
      missingSources.push('UNRESOLVED_RANKING');
    }
    if (historicalReviews.length > 0) missingSources.push('OPEN_HISTORICAL_REVIEW');
    if (pendingCorrections.length > 0) missingSources.push('PENDING_CORRECTION');
    if (eligibilityHolds !== null && eligibilityHolds.length > 0) {
      missingSources.push('ELIGIBILITY_HOLD');
    }

    const uniqueMissing = [...new Set(missingSources)];
    const uniqueUnavailable = [...new Set(unavailableSources)];
    const conditions = uniqueMissing.map((code) => conditionLabels[code] ?? code);
    const canCreate =
      season.state === 'OPEN' &&
      uniqueUnavailable.length === 0 &&
      uniqueMissing.length === 0 &&
      candidateSnapshot !== null;

    return {
      seasonId: season.id,
      seasonState: season.state,
      seasonName: season.name,
      officialCount,
      scheduledCount,
      unresolvedScopes,
      historicalReviews,
      pendingCorrections,
      eligibilityHolds,
      missingSources: uniqueMissing,
      unavailableSources: uniqueUnavailable,
      conditions,
      canCreate,
      caseSummary,
      currentBasis,
      candidateSnapshot,
    };
  }

  classifyVersion(
    evaluation: SummaryReadinessEvaluation,
    version: {
      id: string;
      state: string;
      reportDate: Date | null;
      basisStatisticsRevision: bigint | null;
      sourceSnapshot: unknown;
    },
  ): SummaryVersionClassification {
    const parsedSnapshot = parseSummarySnapshot(version.sourceSnapshot);
    if (evaluation.unavailableSources.length > 0) {
      return {
        sourceStatus: 'UNAVAILABLE',
        blockers: ['Chưa thể xác minh đầy đủ nguồn dữ liệu tổng kết.'],
        parsedSnapshot,
        isExportableConfirmed: false,
      };
    }
    if (!parsedSnapshot || version.basisStatisticsRevision === null || !version.reportDate) {
      return {
        sourceStatus: 'UNVERIFIABLE',
        blockers: ['Phiên bản tổng kết thiếu dữ liệu căn cứ đầy đủ.'],
        parsedSnapshot: null,
        isExportableConfirmed: false,
      };
    }
    const storedBasis: SummaryVersionBasis = {
      ...parsedSnapshot.basis,
      basisStatisticsRevision: String(version.basisStatisticsRevision),
    };
    if (!evaluation.currentBasis || !sameSummaryBasis(storedBasis, evaluation.currentBasis)) {
      return {
        sourceStatus: 'STALE',
        blockers: ['Căn cứ chính thức đã thay đổi.'],
        parsedSnapshot,
        isExportableConfirmed: false,
      };
    }

    // Matching IDs can still describe a partial season in a legacy snapshot.
    const blockers = evaluation.missingSources
      .filter((code) => code === 'INCOMPLETE_SCHEDULE' || code === 'INCOMPLETE_RESULTS')
      .map((code) => conditionLabels[code]);
    if (version.state === 'CONFIRMED') {
      const isCurrentConfirmed = evaluation.caseSummary?.currentConfirmedVersionId === version.id;
      if (evaluation.caseSummary?.needsEligibilityReview) {
        blockers.push('Còn ảnh hưởng tư cách thi đấu chưa được giải tỏa.');
      }
      if ((evaluation.eligibilityHolds?.length ?? 0) > 0) {
        blockers.push('Đang có hồ sơ tạm giữ tư cách thi đấu.');
      }
      if (evaluation.caseSummary?.needsReconfirmation) {
        return {
          sourceStatus: 'STALE',
          blockers: ['Bản tổng kết cần được xác nhận lại.'],
          parsedSnapshot,
          isExportableConfirmed: false,
        };
      }
      if (blockers.length > 0) {
        return {
          sourceStatus: 'TEMPORARILY_BLOCKED',
          blockers,
          parsedSnapshot,
          isExportableConfirmed: false,
        };
      }
      return {
        sourceStatus: 'CURRENT',
        blockers: [],
        parsedSnapshot,
        isExportableConfirmed: isCurrentConfirmed,
      };
    }

    // For DRAFT / SUBMITTED: Closed state, pending corrections, holds, and unresolved ranking block temporarily.
    if (evaluation.seasonState !== 'OPEN') {
      blockers.push('Mùa giải đã đóng.');
    }
    if (evaluation.caseSummary?.needsEligibilityReview) {
      blockers.push('Còn ảnh hưởng tư cách thi đấu chưa được giải tỏa.');
    }
    if ((evaluation.pendingCorrections?.length ?? 0) > 0) {
      blockers.push('Đang có đề xuất điều chỉnh chờ duyệt.');
    }
    if ((evaluation.eligibilityHolds?.length ?? 0) > 0) {
      blockers.push('Còn ảnh hưởng tư cách thi đấu chưa được giải tỏa.');
    }
    if ((evaluation.historicalReviews?.length ?? 0) > 0) {
      blockers.push('Còn hồ sơ phân hạng cần xem xét lại.');
    }
    if ((evaluation.unresolvedScopes?.length ?? 0) > 0) {
      blockers.push('Còn nhóm đồng hạng quyết định chưa được phân hạng.');
    }
    if (blockers.length > 0) {
      return {
        sourceStatus: 'TEMPORARILY_BLOCKED',
        blockers,
        parsedSnapshot,
        isExportableConfirmed: false,
      };
    }
    return {
      sourceStatus: 'CURRENT',
      blockers: [],
      parsedSnapshot,
      isExportableConfirmed: false,
    };
  }
}
