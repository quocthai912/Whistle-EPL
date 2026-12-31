import { Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from '../identity-access/auth.service';
import { requireReportAction } from '../identity-access/authority.policy';
import { denied, invalid, listQuery, missing, uuid } from '../identity-access/accounts.dto';
import { readCookie, SESSION_COOKIE } from '../identity-access/csrf.service';
import { ApplicationError } from '../platform/application-error';
import { contentDigest } from '../platform/content-digest';
import { DatabaseService } from '../platform/database.service';
import { withPaginationMeta } from '../platform/response-envelope.interceptor';
import type { LockResource } from '../platform/transaction-context';
import { currentVietnamDateIso } from '../platform/vietnam-date';
import { lockHint, missingReportResource } from './report-command.service';
import {
  CompetitionReports,
  summaryReport,
  type SummaryReportProjection,
} from './report-projection.service';
import { SeasonStatistics } from './season-statistics.service';
import { formatDateOnly, SummaryReadinessService } from './summary-readiness.service';

export type ReportTarget = { seasonId: string; reportType: string };
export type CompetitionReport =
  Awaited<ReturnType<CompetitionReports['read']>>['report'] | SummaryReportProjection;

function changed() {
  return new ApplicationError(
    409,
    'BASIS_CHANGED',
    'Dữ liệu đã thay đổi. Vui lòng xem lại báo cáo.',
  );
}

@Injectable()
export class ReportPreviewService {
  private readonly reports: CompetitionReports;
  constructor(
    private readonly db: DatabaseService,
    private readonly auth: AuthService,
    statistics: SeasonStatistics,
    private readonly summaryReadiness: SummaryReadinessService,
  ) {
    this.reports = new CompetitionReports(statistics);
  }

  async page(request: Request, target: ReportTarget) {
    const { report, previewKey, pagination, readiness } = await this.review(
      request,
      target,
      'REPORT_READ',
    );
    const { page, pageSize, skip } = pagination;
    const rows = report.rows
      .slice(skip, skip + pageSize)
      .map((row) =>
        'identity' in row ? { no: row.no, contexts: row.contexts, total: row.total } : row,
      );
    return withPaginationMeta(
      {
        ...report,
        season: { id: target.seasonId.toLowerCase(), name: report.season },
        rows,
        previewKey,
        ...(readiness ? { readiness } : {}),
      },
      { page, pageSize, total: report.rows.length },
    );
  }

  async confirmed(request: Request, target: ReportTarget, admit?: () => void) {
    return (await this.review(request, target, 'REPORT_EXPORT', admit)).report;
  }

  private async review(
    request: Request,
    target: ReportTarget,
    action: 'REPORT_READ' | 'REPORT_EXPORT',
    admit?: () => void,
  ) {
    const { sessions } = this.auth;
    const candidate = await sessions.candidate(readCookie(request, SESSION_COOKIE));
    if (!candidate) return sessions.missing();
    const seasonId = uuid(target.seasonId);
    const actor = candidate.accountId;
    const isSummary = target.reportType === 'BM5.3';
    const requestedVersionHint =
      typeof request.query.versionId === 'string' ? lockHint(request.query.versionId) : undefined;
    return this.db.write(
      [...sessions.locks(candidate), { kind: 'season', key: seasonId, mode: 'shared' }],
      async (context, now) => {
        const live = await sessions.require(context, candidate, now);
        if (live.account.mustChangePassword) throw denied();
        await requireReportAction(context.db, actor, seasonId, action);
      },
      async (context) => {
        const form = target.reportType;
        if (form !== 'BM5.1' && form !== 'BM5.2' && form !== 'BM5.3') throw invalid();
        const exporting = action === 'REPORT_EXPORT';
        const allowed =
          form === 'BM5.3'
            ? exporting
              ? ['versionId']
              : ['versionId', 'page', 'pageSize']
            : exporting
              ? []
              : ['page', 'pageSize'];
        if (Object.keys(request.query).some((k) => !allowed.includes(k))) throw invalid();
        const pagination = listQuery(
          form === 'BM5.3'
            ? Object.fromEntries(
                Object.entries(request.query).filter(([k]) => k === 'page' || k === 'pageSize'),
              )
            : request.query,
          [],
          ['default'],
        );
        const key = request.get('X-Report-Preview');
        if (exporting && (!key || !/^[a-f0-9]{64}$/.test(key))) throw invalid();

        if (form === 'BM5.3') {
          let requestedVersionId: string | undefined;
          if (exporting || request.query.versionId !== undefined) {
            if (typeof request.query.versionId !== 'string') throw invalid();
            requestedVersionId = uuid(request.query.versionId);
          }
          admit?.();
          const now = await context.now();
          await sessions.touch(context, await sessions.require(context, candidate, now));
          const evaluation = await this.summaryReadiness.evaluate(context, seasonId);
          if (exporting && evaluation.unavailableSources.length > 0) {
            throw new ApplicationError(
              503,
              'TEMPORARILY_UNAVAILABLE',
              'Không thể xác minh nguồn báo cáo. Vui lòng thử lại sau.',
            );
          }
          const targetVersionId =
            requestedVersionId ?? evaluation.caseSummary?.currentConfirmedVersionId ?? null;
          if (!targetVersionId) {
            const report = summaryReport({
              season: evaluation.seasonName,
              date: null,
              versionId: null,
              versionNumber: null,
              state: null,
              sourceStatus: null,
              exportable: false,
              conditions: evaluation.conditions,
              warnings: evaluation.unavailableSources,
              content: null,
            });
            const readiness = {
              officialCount: evaluation.officialCount,
              scheduledCount: evaluation.scheduledCount,
              unresolvedScopes: evaluation.unresolvedScopes,
              historicalReviews: evaluation.historicalReviews,
              pendingCorrections: evaluation.pendingCorrections,
              eligibilityHolds: evaluation.eligibilityHolds,
              missingSources: evaluation.missingSources,
              unavailableSources: evaluation.unavailableSources,
              canCreate: evaluation.canCreate,
            };
            const previewKey = contentDigest({ actor, seasonId, form, report, readiness });
            return { report, previewKey, pagination, readiness };
          }
          const version = await context.db.seasonSummaryVersion.findFirst({
            where: { id: targetVersionId, seasonId },
          });
          if (!version) throw missing();
          const classification = this.summaryReadiness.classifyVersion(evaluation, version);
          const warnings = [...classification.blockers];
          if (evaluation.unavailableSources.length > 0) {
            warnings.push(...evaluation.unavailableSources);
          }
          const conditions = classification.isExportableConfirmed
            ? []
            : classification.blockers.length > 0
              ? classification.blockers
              : version.state !== 'CONFIRMED'
                ? ['VERSION_NOT_CONFIRMED']
                : ['NOT_CURRENT_CONFIRMED'];
          const report = summaryReport({
            season: classification.parsedSnapshot?.content.seasonName ?? evaluation.seasonName,
            date: formatDateOnly(version.reportDate),
            versionId: version.id,
            versionNumber: version.versionNumber,
            state: version.state,
            sourceStatus: classification.sourceStatus,
            exportable: classification.isExportableConfirmed,
            conditions,
            warnings,
            content: classification.parsedSnapshot?.content ?? null,
          });
          // Exclude case.revision, activeVersionId, and pendingCorrections so a successor
          // Draft or pending UC19 never invalidates a valid confirmed V1 preview.
          const basis = {
            versionId: version.id,
            versionRevision: String(version.revision),
            state: version.state,
            reportDate: report.date,
            storedBasis: classification.parsedSnapshot?.basis ?? null,
            basisStatisticsRevision: version.basisStatisticsRevision?.toString() ?? null,
            currentBasis: evaluation.currentBasis,
            currentConfirmedVersionId: evaluation.caseSummary?.currentConfirmedVersionId ?? null,
            needsReconfirmation: evaluation.caseSummary?.needsReconfirmation ?? false,
            needsEligibilityReview: evaluation.caseSummary?.needsEligibilityReview ?? false,
            eligibilityHolds: evaluation.eligibilityHolds,
          };
          const previewKey = contentDigest({ actor, seasonId, form, report, basis });
          if (exporting && !report.exportable) {
            throw new ApplicationError(409, 'STATE_CONFLICT', 'Báo cáo chưa đủ điều kiện xuất.');
          }
          if (exporting && key !== previewKey) throw changed();
          await context.recheckAuthority();
          return { report, previewKey, pagination, readiness: undefined };
        }

        admit?.();
        const now = await context.now();
        await sessions.touch(context, await sessions.require(context, candidate, now));
        const { report, basis } = await this.reports.read(context, seasonId, form, now);
        // Bind the complete ordered projection before slicing or stripping internal identities.
        const previewKey = contentDigest({ actor, seasonId, report, basis });
        if (exporting && key !== previewKey) throw changed();
        if (exporting && !report.exportable)
          throw new ApplicationError(409, 'STATE_CONFLICT', 'Báo cáo chưa đủ điều kiện xuất.');
        if (currentVietnamDateIso(await context.recheckAuthority()) !== report.date)
          throw changed();
        return { report, previewKey, pagination, readiness: undefined };
      },
      isSummary
        ? async (db): Promise<LockResource[]> => {
            const locks = await this.summaryReadiness.discoverLocks(db, seasonId);
            if (requestedVersionHint) {
              const exists = await db.seasonSummaryVersion.count({
                where: { id: requestedVersionHint, seasonId },
              });
              if (exists) {
                locks.push({
                  kind: 'seasonSummaryVersion',
                  key: requestedVersionHint,
                  mode: 'shared',
                });
              }
            }
            return locks;
          }
        : undefined,
      undefined,
      missingReportResource,
    );
  }
}
