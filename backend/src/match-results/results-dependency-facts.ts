import type { Prisma } from '../generated/prisma/client';
import type { LockResource } from '../platform/transaction-context';
import {
  assessRecordedRegistrations,
  recordedRegistrationLocks,
} from '../registry-registration/registration-results-eligibility';
import type {
  DependencyModuleRegistration,
  DependencyProvider,
} from '../season-regulations/season-dependencies.port';

const seasonLock = (seasonId: string): LockResource[] => [
  { kind: 'season', key: seasonId, mode: 'shared' },
];
const references = (ids: readonly string[]) => [...new Set(ids)].sort();

export const officialResultFreezeProvider: DependencyProvider<'officialResultFreeze'> = {
  async discoverLocks(_db, request) {
    return seasonLock(request.seasonId);
  },
  async read(context, request) {
    context.assertLockCoverage(seasonLock(request.seasonId));
    const season = await context.db.season.findUniqueOrThrow({ where: { id: request.seasonId } });
    const freeze = await context.db.seasonResultFreeze.findUnique({
      where: { seasonId: request.seasonId },
    });
    const confirmed = await context.db.matchReportVersion.findMany({
      where: { seasonId: request.seasonId, state: 'CONFIRMED' },
      select: { id: true },
      orderBy: { id: 'asc' },
    });
    const ids = confirmed.map((row) => row.id);
    if (!freeze) {
      if (ids.length) throw new Error('Confirmed results have no frozen basis.');
      return {
        facts: {
          firstOfficialReportVersionId: null,
          firstConfirmedAt: null,
          basisRegulationVersionId: null,
          frozenRules: null,
          confirmedReportVersionIds: [],
        },
        basis: {
          owner: 'match-results',
          sourceRevision: String(season.statisticsRevision),
          references: [],
        },
      };
    }
    const rule = await context.db.regulationVersion.findUniqueOrThrow({
      where: { id: freeze.rankingRegulationVersionId },
      include: { rankingPriority: { orderBy: { position: 'asc' } } },
    });
    if (
      ![
        rule.clubCount,
        rule.winPoints,
        rule.drawPoints,
        rule.lossPoints,
        rule.qualificationCount,
        rule.relegationCount,
      ].every((value) => value !== null)
    )
      throw new Error('Incomplete frozen regulation.');
    return {
      facts: {
        firstOfficialReportVersionId: freeze.firstOfficialReportVersionId,
        firstConfirmedAt: freeze.firstConfirmedAt.toISOString(),
        basisRegulationVersionId: rule.id,
        frozenRules: {
          clubCount: rule.clubCount!,
          winPoints: rule.winPoints!,
          drawPoints: rule.drawPoints!,
          lossPoints: rule.lossPoints!,
          qualificationCount: rule.qualificationCount!,
          relegationCount: rule.relegationCount!,
          rankingPriority: rule.rankingPriority.map(
            (row) => row.criterionCode as 'POINTS' | 'GOAL_DIFFERENCE' | 'GOALS_FOR',
          ),
        },
        confirmedReportVersionIds: ids,
      },
      basis: {
        owner: 'match-results',
        sourceRevision: String(season.statisticsRevision),
        references: references([...ids, rule.id]),
      },
    };
  },
};

export const referencedCatalogUsageProvider: DependencyProvider<'referencedCatalogUsage'> = {
  async discoverLocks(_db, request) {
    return seasonLock(request.seasonId);
  },
  async read(context, request) {
    context.assertLockCoverage(seasonLock(request.seasonId));
    const rows = await context.db.$queryRaw<
      Array<{
        catalogCode: string;
        sourceVersionId: string;
        reportVersionId: string;
        catalogKind: 'GOAL' | 'CARD';
        catalogTypeId: string;
        enabledWhenRecorded: boolean;
      }>
    >`
      SELECT t.code AS "catalogCode",t.regulation_version_id AS "sourceVersionId",r.id AS "reportVersionId",'GOAL'::text AS "catalogKind",t.id AS "catalogTypeId",t.enabled AS "enabledWhenRecorded"
      FROM goal_event e JOIN match_report_version r ON r.id=e.report_version_id JOIN goal_type t ON t.id=e.goal_type_id
      WHERE r.season_id=${request.seasonId}::uuid AND t.code=ANY(${[...request.catalogCodes]}::text[])
      UNION SELECT t.code,t.regulation_version_id,r.id,'CARD'::text,t.id,t.enabled FROM card_event e JOIN match_report_version r ON r.id=e.report_version_id
      JOIN card_type t ON t.id=e.card_type_id WHERE r.season_id=${request.seasonId}::uuid AND t.code=ANY(${[...request.catalogCodes]}::text[])
      ORDER BY "catalogCode","sourceVersionId"`;
    const season = await context.db.season.findUniqueOrThrow({ where: { id: request.seasonId } });
    return {
      facts: { references: rows },
      basis: {
        owner: 'match-results',
        sourceRevision: String(season.statisticsRevision),
        references: references(
          rows.flatMap((row) => [row.sourceVersionId, row.reportVersionId, row.catalogTypeId]),
        ),
      },
    };
  },
};

export const targetMatchResultsProvider: DependencyProvider<'targetMatchResults'> = {
  async discoverLocks(_db, request) {
    return [
      ...seasonLock(request.seasonId),
      ...request.matchIds.map((key) => ({ kind: 'match' as const, key, mode: 'shared' as const })),
    ];
  },
  async read(context, request) {
    context.assertLockCoverage(await this.discoverLocks(context.db, request));
    const rows = await context.db.match.findMany({
      where: { seasonId: request.seasonId, id: { in: [...request.matchIds] } },
      orderBy: { id: 'asc' },
    });
    if (rows.length !== request.matchIds.length)
      throw new Error('Incomplete requested Match scope.');
    return {
      facts: {
        matches: rows.map((row) => ({
          matchId: row.id,
          state: row.state,
          officialReportVersionId: row.officialReportVersionId,
          revision: String(row.revision),
        })),
      },
      basis: {
        owner: 'match-results',
        sourceRevision: rows.map((row) => String(row.revision)).join(':') || '0',
        references: references(
          rows.flatMap((row) => [
            row.id,
            ...(row.officialReportVersionId ? [row.officialReportVersionId] : []),
          ]),
        ),
      },
    };
  },
};

/** Readiness is conservative until an exact fresh independently approved assessment exists.
 * A decided proposal is not itself a resolved cause. No writable resolved flag is exposed.
 */
export const resultImpactReviewsProvider: DependencyProvider<'resultImpactReviews'> = {
  async discoverLocks(_db, request) {
    return discoverImpactReviewLocks(_db, request.seasonId);
  },
  async read(context, request) {
    context.assertLockCoverage(seasonLock(request.seasonId));
    const season = await context.db.season.findUniqueOrThrow({ where: { id: request.seasonId } });
    const causes = await context.db.$queryRaw<
      Array<{
        caseId: string;
        matchId: string;
        affectedReportVersionId: string;
        currentDecisionVersionId: string | null;
        disposition: string | null;
        unresolved: boolean;
        eligibilityBasisDigest: string | null;
        playerId: string;
        officialReportVersionId: string | null;
      }>
    >`
      SELECT c.id AS "caseId",c.match_id AS "matchId",c.affected_report_version_id AS "affectedReportVersionId",
      c.current_decision_version_id AS "currentDecisionVersionId",v.disposition,
      v.eligibility_basis_digest AS "eligibilityBasisDigest",coalesce(pb.player_id,pr.player_id) AS "playerId",m.official_report_version_id AS "officialReportVersionId",
      NOT coalesce(v.state='APPROVED' AND v.disposition='VERIFIED_NO_IMPACT' AND v.assessed_report_version_id=m.official_report_version_id
        AND v.reviewed_source_basis->>'sourceCauseId'=coalesce(c.registration_correction_version_id,c.player_master_correction_basis_id)::text
        AND v.reviewed_source_basis->>'sourceRevision'=coalesce(p.eligibility_revision,rv.revision)::text,false) AS unresolved
      FROM result_eligibility_review_case c JOIN match m ON m.id=c.match_id
      LEFT JOIN result_eligibility_review_version v ON v.id=c.current_decision_version_id
      LEFT JOIN player_master_correction_basis pb ON pb.id=c.player_master_correction_basis_id
      LEFT JOIN player p ON p.id=pb.player_id
      LEFT JOIN registration_correction_version rc ON rc.id=c.registration_correction_version_id
      LEFT JOIN player_registration pr ON pr.id=rc.registration_id
      LEFT JOIN registration_version rv ON rv.id=rc.proposed_version_id
      WHERE c.season_id=${request.seasonId}::uuid ORDER BY c.id`;
    const pending = causes.filter(
      (c) => !c.unresolved && c.eligibilityBasisDigest && c.officialReportVersionId,
    );
    const assessments = await assessRecordedRegistrations(
      context,
      pending.map((c) => ({ reportVersionId: c.officialReportVersionId!, playerId: c.playerId })),
    );
    const digests = new Map(
      pending.map((c, i) => [c.caseId, assessments[i].eligibilityBasisDigest]),
    );
    const assessedCauses = causes.map((row) => ({
      caseId: row.caseId,
      matchId: row.matchId,
      affectedReportVersionId: row.affectedReportVersionId,
      currentDecisionVersionId: row.currentDecisionVersionId,
      disposition: row.disposition,
      unresolved:
        row.unresolved ||
        !row.eligibilityBasisDigest ||
        row.eligibilityBasisDigest !== digests.get(row.caseId),
    }));
    const holds = (
      await context.db.seasonSummaryEligibilityHold.findMany({
        where: { seasonId: request.seasonId },
      })
    ).map((row) => ({
      summaryCaseId: row.summaryCaseId,
      reviewCaseId: row.reviewCaseId,
      released: row.releasedAt !== null,
    }));
    return {
      facts: { reviewRevision: String(season.resultReviewRevision), causes: assessedCauses, holds },
      basis: {
        owner: 'match-results',
        sourceRevision: String(season.resultReviewRevision),
        references: references([
          ...causes.flatMap((row) => [
            row.caseId,
            row.matchId,
            row.affectedReportVersionId,
            ...(row.currentDecisionVersionId ? [row.currentDecisionVersionId] : []),
          ]),
          ...holds.flatMap((row) => [row.summaryCaseId, row.reviewCaseId]),
        ]),
      },
    };
  },
};

/** Discover Registry sources before admission; never acquire these locks during a read. */
export async function discoverImpactReviewLocks(
  db: Prisma.TransactionClient,
  seasonId: string,
  caseIds?: string[],
): Promise<LockResource[]> {
  const causes = await db.resultEligibilityReviewCase.findMany({
    where: { seasonId, id: caseIds ? { in: caseIds } : undefined },
    include: {
      playerMasterCorrectionBasis: true,
      registrationCorrectionVersion: {
        include: { correctionCase: { include: { registration: true } } },
      },
    },
  });
  const locks: LockResource[] = seasonLock(seasonId);
  const matches = await db.match.findMany({
    where: { id: { in: references(causes.map((c) => c.matchId)) } },
    select: { id: true, officialReportVersionId: true },
  });
  const roster = await db.appearance.findMany({
    where: {
      reportVersionId: {
        in: matches.flatMap((m) => (m.officialReportVersionId ? [m.officialReportVersionId] : [])),
      },
    },
  });
  for (const cause of causes) {
    const match = matches.find((m) => m.id === cause.matchId)!;
    const playerId =
      cause.playerMasterCorrectionBasis?.playerId ??
      cause.registrationCorrectionVersion!.correctionCase.registration.playerId;
    locks.push(
      { kind: 'match', key: match.id, mode: 'shared' },
      { kind: 'resultEligibilityReviewCase', key: cause.id, mode: 'shared' },
    );
    if (cause.currentDecisionVersionId)
      locks.push({
        kind: 'resultEligibilityReviewVersion',
        key: cause.currentDecisionVersionId,
        mode: 'shared',
      });
    if (match.officialReportVersionId)
      locks.push(
        ...recordedRegistrationLocks(
          playerId,
          roster.filter(
            (a) => a.reportVersionId === match.officialReportVersionId && a.playerId === playerId,
          ),
        ),
      );
  }
  return locks;
}

export async function resultMasterImpactIds(
  db: Prisma.TransactionClient,
  request: { seasonId: string; resourceKind: 'CLUB' | 'STADIUM' | 'PLAYER'; resourceId: string },
) {
  const rows = await db.$queryRaw<
    Array<{ id: string }>
  >`SELECT DISTINCT r.id FROM match_report_version r JOIN match m ON m.id=r.match_id
    LEFT JOIN appearance a ON a.report_version_id=r.id LEFT JOIN match_report_schedule_basis b ON b.report_version_id=r.id
    LEFT JOIN match_schedule_revision sr ON sr.id IN (b.reviewed_schedule_revision_id,b.historical_schedule_revision_id)
    WHERE r.season_id=${request.seasonId}::uuid
      AND (r.state IN ('DRAFT', 'PENDING') OR m.official_report_version_id=r.id)
      AND ((${request.resourceKind}='CLUB' AND (m.home_club_id=${request.resourceId}::uuid OR m.away_club_id=${request.resourceId}::uuid))
      OR (${request.resourceKind}='PLAYER' AND a.player_id=${request.resourceId}::uuid)
      OR (${request.resourceKind}='STADIUM' AND sr.stadium_id=${request.resourceId}::uuid)) ORDER BY r.id`;
  return rows.map((row) => row.id);
}

export type ResultsClosingFacts = {
  pendingRequests: readonly {
    kind: 'MATCH_REPORT' | 'MATCH_PROGRESSION_CORRECTION' | 'RESULT_ELIGIBILITY_REVIEW';
    id: string;
  }[];
  sourceRevision: string;
  references: readonly string[];
};

export const resultsClosingFactsProvider = {
  async discoverLocks(
    db: Prisma.TransactionClient,
    request: { seasonId: string },
  ): Promise<readonly LockResource[]> {
    const [impactLocks, pendingReports, pendingProgressions, pendingReviews] = await Promise.all([
      discoverImpactReviewLocks(db, request.seasonId),
      db.matchReportVersion.findMany({
        where: { seasonId: request.seasonId, state: 'PENDING' },
        select: { id: true, caseId: true },
        orderBy: { id: 'asc' },
      }),
      db.matchProgressionCorrectionVersion.findMany({
        where: { seasonId: request.seasonId, state: 'SUBMITTED' },
        select: { id: true, caseId: true },
        orderBy: { id: 'asc' },
      }),
      db.resultEligibilityReviewVersion.findMany({
        where: { seasonId: request.seasonId, state: 'SUBMITTED' },
        select: { id: true, caseId: true },
        orderBy: { id: 'asc' },
      }),
    ]);
    return [
      ...seasonLock(request.seasonId),
      ...impactLocks,
      ...pendingReports.flatMap((row) => [
        { kind: 'matchReportCase' as const, key: row.caseId, mode: 'shared' as const },
        { kind: 'matchReportVersion' as const, key: row.id, mode: 'shared' as const },
      ]),
      ...pendingProgressions.flatMap((row) => [
        {
          kind: 'matchProgressionCorrectionCase' as const,
          key: row.caseId,
          mode: 'shared' as const,
        },
        {
          kind: 'matchProgressionCorrectionVersion' as const,
          key: row.id,
          mode: 'shared' as const,
        },
      ]),
      ...pendingReviews.flatMap((row) => [
        {
          kind: 'resultEligibilityReviewCase' as const,
          key: row.caseId,
          mode: 'shared' as const,
        },
        {
          kind: 'resultEligibilityReviewVersion' as const,
          key: row.id,
          mode: 'shared' as const,
        },
      ]),
    ];
  },
  async read(
    context: Parameters<DependencyProvider<'resultImpactReviews'>['read']>[0],
    request: { seasonId: string },
  ): Promise<ResultsClosingFacts> {
    context.assertLockCoverage(await this.discoverLocks(context.db, request));
    const [impacts, pendingReports, pendingProgressions, pendingReviews] = await Promise.all([
      resultImpactReviewsProvider.read(context, request),
      context.db.matchReportVersion.findMany({
        where: { seasonId: request.seasonId, state: 'PENDING' },
        select: { id: true, caseId: true, revision: true },
        orderBy: { id: 'asc' },
      }),
      context.db.matchProgressionCorrectionVersion.findMany({
        where: { seasonId: request.seasonId, state: 'SUBMITTED' },
        select: { id: true, caseId: true, revision: true },
        orderBy: { id: 'asc' },
      }),
      context.db.resultEligibilityReviewVersion.findMany({
        where: { seasonId: request.seasonId, state: 'SUBMITTED' },
        select: { id: true, caseId: true, revision: true },
        orderBy: { id: 'asc' },
      }),
    ]);
    const eligibilityIds = new Set<string>([
      ...impacts.facts.causes.filter((c) => c.unresolved).map((c) => c.caseId),
      ...impacts.facts.holds.filter((h) => !h.released).map((h) => h.reviewCaseId),
      ...pendingReviews.map((r) => r.caseId),
    ]);
    const reportCaseIds = [...new Set(pendingReports.map((r) => r.caseId))].sort();
    const progressionCaseIds = [...new Set(pendingProgressions.map((r) => r.caseId))].sort();
    const pendingRequests: ResultsClosingFacts['pendingRequests'] = [
      ...reportCaseIds.map((id) => ({ kind: 'MATCH_REPORT' as const, id })),
      ...progressionCaseIds.map((id) => ({ kind: 'MATCH_PROGRESSION_CORRECTION' as const, id })),
      ...[...eligibilityIds]
        .sort()
        .map((id) => ({ kind: 'RESULT_ELIGIBILITY_REVIEW' as const, id })),
    ];
    const revs = [
      `rev:${impacts.facts.reviewRevision}`,
      ...pendingReports.map((r) => `mr:${r.id}:${r.revision}`),
      ...pendingProgressions.map((r) => `mp:${r.id}:${r.revision}`),
      ...pendingReviews.map((r) => `re:${r.id}:${r.revision}`),
    ];
    return {
      pendingRequests,
      sourceRevision: revs.join('|'),
      references: references([
        ...impacts.basis.references,
        ...pendingReports.flatMap((r) => [r.caseId, r.id]),
        ...pendingProgressions.flatMap((r) => [r.caseId, r.id]),
        ...pendingReviews.flatMap((r) => [r.caseId, r.id]),
        ...eligibilityIds,
      ]),
    };
  },
};

export const resultsDependencyModule: DependencyModuleRegistration = {
  writer: 'match-results',
  capabilities: [
    'officialResultFreeze',
    'referencedCatalogUsage',
    'targetMatchResults',
    'resultImpactReviews',
  ],
  providers: {
    officialResultFreeze: officialResultFreezeProvider,
    referencedCatalogUsage: referencedCatalogUsageProvider,
    targetMatchResults: targetMatchResultsProvider,
    resultImpactReviews: resultImpactReviewsProvider,
  },
};
