import { AuditWriterService } from '../audit/audit-writer.service';
import type { TransactionContext } from '../platform/transaction-context';
import type { SeasonDependenciesPort } from '../season-regulations/season-dependencies.port';
import { validSummarySnapshot } from '../season-regulations/season-dependencies.service';
import { conflict } from '../identity-access/accounts.dto';
import { ApplicationError } from '../platform/application-error';

/** Statistics owns stored summary eligibility metadata; snapshots remain retained content. */
export class SummaryEligibilityService {
  constructor(
    private readonly audit: AuditWriterService,
    private readonly dependencies: SeasonDependenciesPort,
  ) {}

  async officialChanged(
    context: TransactionContext,
    seasonId: string,
    previousStatisticsRevision: bigint,
  ) {
    context.assertLockCoverage([{ kind: 'season', key: seasonId, mode: 'exclusive' }]);
    const summary = await context.db.seasonSummaryCase.findUnique({ where: { seasonId } });
    if (!summary?.currentConfirmedVersionId) return;
    context.assertLockCoverage([{ kind: 'seasonSummaryCase', key: summary.id, mode: 'exclusive' }]);
    const season = await context.db.season.findUniqueOrThrow({ where: { id: seasonId } });
    const changed = await context.db.seasonSummaryCase.update({
      where: { id: summary.id },
      data: {
        needsReconfirmation: true,
        revision: { increment: 1 },
        updatedAt: await context.now(),
      },
    });
    await this.audit.append(context, {
      action: 'SUMMARY_OFFICIAL_SOURCE_CHANGED',
      actor: context.executionActor!,
      objectKind: 'Season',
      objectId: seasonId,
      seasonId,
      outcome: 'SUCCESS',
      before: {
        summaryCaseId: summary.id,
        summaryVersionId: summary.currentConfirmedVersionId,
        revision: summary.revision.toString(),
        statisticsRevision: previousStatisticsRevision.toString(),
        needsReconfirmation: summary.needsReconfirmation,
      },
      after: {
        summaryCaseId: summary.id,
        summaryVersionId: summary.currentConfirmedVersionId,
        revision: changed.revision.toString(),
        statisticsRevision: season.statisticsRevision.toString(),
        needsReconfirmation: true,
      },
    });
  }

  async release(context: TransactionContext, reviewCaseId: string, reviewVersionId: string) {
    const review = await context.db.resultEligibilityReviewVersion.findUniqueOrThrow({
      where: { id: reviewVersionId },
    });
    const cause = await context.db.resultEligibilityReviewCase.findUniqueOrThrow({
      where: { id: reviewCaseId },
    });
    const season = await context.db.season.findUniqueOrThrow({ where: { id: review.seasonId } });
    context.assertLockCoverage([{ kind: 'season', key: season.id, mode: 'exclusive' }]);
    if (
      season.state !== 'OPEN' ||
      review.caseId !== reviewCaseId ||
      review.state !== 'APPROVED' ||
      review.disposition !== 'VERIFIED_NO_IMPACT' ||
      cause.currentDecisionVersionId !== reviewVersionId
    )
      throw conflict('BASIS_CHANGED');
    const holds = await context.db.seasonSummaryEligibilityHold.findMany({
      where: { reviewCaseId, releasedAt: null },
    });
    for (const hold of holds) {
      const summary = await context.db.seasonSummaryCase.findUniqueOrThrow({
        where: { id: hold.summaryCaseId },
      });
      context.assertLockCoverage([
        { kind: 'seasonSummaryCase', key: summary.id, mode: 'exclusive' },
      ]);
      const now = await context.now();
      await context.db.seasonSummaryEligibilityHold.update({
        where: { summaryCaseId_reviewCaseId: { summaryCaseId: summary.id, reviewCaseId } },
        data: { releasedAt: now, releasedByReviewVersionId: reviewVersionId },
      });
      const version = summary.currentConfirmedVersionId
        ? await context.db.seasonSummaryVersion.findUniqueOrThrow({
            where: { id: summary.currentConfirmedVersionId },
          })
        : null;
      const snapshot = version?.sourceSnapshot;
      const matches = await context.db.match.findMany({
        where: { seasonId: season.id, officialReportVersionId: { not: null } },
        select: { officialReportVersionId: true },
      });
      const currentReports = matches.map((row) => row.officialReportVersionId!).sort();
      const unchanged =
        !!version &&
        validSummarySnapshot(snapshot) &&
        snapshot.basis.regulationVersionId === season.currentRegulationVersionId &&
        JSON.stringify([...snapshot.basis.officialReportVersionIds].sort()) ===
          JSON.stringify(currentReports) &&
        snapshot.basis.rankingResolutionVersionIds.length === 0 &&
        version.basisStatisticsRevision === season.statisticsRevision;
      const remaining = await context.db.seasonSummaryEligibilityHold.count({
        where: { summaryCaseId: summary.id, releasedAt: null },
      });
      const impacts = await this.dependencies.read('resultImpactReviews', context, {
        seasonId: season.id,
      });
      if (!remaining && impacts.status !== 'KNOWN')
        throw new ApplicationError(
          503,
          'DEPENDENCY_UNAVAILABLE',
          'Chưa thể xác minh đầy đủ các ảnh hưởng tư cách thi đấu.',
        );
      // This flag projects source eligibility only. Other readiness gates and the
      // independent reconfirmation flag still prevent summary/closure eligibility.
      const clear =
        !remaining &&
        impacts.status === 'KNOWN' &&
        impacts.facts.causes.every((row) => !row.unresolved);
      const changed = await context.db.seasonSummaryCase.update({
        where: { id: summary.id },
        data: {
          needsEligibilityReview: !clear,
          ...(version && !unchanged ? { needsReconfirmation: true } : {}),
          revision: { increment: 1 },
          updatedAt: now,
        },
      });
      await this.audit.append(context, {
        action: 'SUMMARY_ELIGIBILITY_HOLD_RELEASED',
        actor: context.executionActor!,
        objectKind: 'ResultEligibilityReviewCase',
        objectId: reviewCaseId,
        seasonId: season.id,
        outcome: 'SUCCESS',
        before: {
          summaryCaseId: summary.id,
          reviewCaseId,
          holdState: 'OPEN',
          revision: summary.revision.toString(),
        },
        after: {
          summaryCaseId: summary.id,
          reviewCaseId,
          holdState: 'RELEASED',
          revision: changed.revision.toString(),
          reviewVersionId,
        },
      });
    }
  }

  async open(context: TransactionContext, causes: readonly { id: string; seasonId: string }[]) {
    for (const seasonId of [...new Set(causes.map((row) => row.seasonId))].sort()) {
      context.assertLockCoverage([{ kind: 'season', key: seasonId, mode: 'exclusive' }]);
      const summary = await context.db.seasonSummaryCase.findUnique({ where: { seasonId } });
      if (!summary) continue;
      context.assertLockCoverage([
        { kind: 'seasonSummaryCase', key: summary.id, mode: 'exclusive' },
      ]);
      const changes: { reviewCaseId: string; before: 'ABSENT' | 'RELEASED' }[] = [];
      const now = await context.now();
      for (const cause of causes.filter((row) => row.seasonId === seasonId)) {
        const key = { summaryCaseId: summary.id, reviewCaseId: cause.id };
        const hold = await context.db.seasonSummaryEligibilityHold.findUnique({
          where: { summaryCaseId_reviewCaseId: key },
        });
        if (!hold) {
          await context.db.seasonSummaryEligibilityHold.create({
            data: { ...key, seasonId, openedAt: now },
          });
          changes.push({ reviewCaseId: cause.id, before: 'ABSENT' });
        } else if (hold.releasedAt) {
          await context.db.seasonSummaryEligibilityHold.update({
            where: { summaryCaseId_reviewCaseId: key },
            data: { releasedAt: null, releasedByReviewVersionId: null },
          });
          changes.push({ reviewCaseId: cause.id, before: 'RELEASED' });
        }
      }
      if (!changes.length && summary.needsEligibilityReview) continue;
      const changed = await context.db.seasonSummaryCase.update({
        where: { id: summary.id },
        data: { needsEligibilityReview: true, revision: { increment: 1 }, updatedAt: now },
      });
      for (const change of changes)
        await this.audit.append(context, {
          action: 'SUMMARY_ELIGIBILITY_HOLD_OPENED',
          actor: context.executionActor!,
          objectKind: 'ResultEligibilityReviewCase',
          objectId: change.reviewCaseId,
          seasonId,
          outcome: 'SUCCESS',
          before: {
            summaryCaseId: summary.id,
            reviewCaseId: change.reviewCaseId,
            holdState: change.before,
            revision: summary.revision.toString(),
          },
          after: {
            summaryCaseId: summary.id,
            reviewCaseId: change.reviewCaseId,
            holdState: 'OPEN',
            revision: changed.revision.toString(),
          },
        });
    }
  }
}
