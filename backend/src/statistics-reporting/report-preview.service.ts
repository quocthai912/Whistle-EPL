import { Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from '../identity-access/auth.service';
import { requireReportAction } from '../identity-access/authority.policy';
import { denied, invalid, listQuery, uuid } from '../identity-access/accounts.dto';
import { readCookie, SESSION_COOKIE } from '../identity-access/csrf.service';
import { ApplicationError } from '../platform/application-error';
import { contentDigest } from '../platform/content-digest';
import { DatabaseService } from '../platform/database.service';
import { withPaginationMeta } from '../platform/response-envelope.interceptor';
import { currentVietnamDateIso } from '../platform/vietnam-date';
import { missingReportResource } from './report-command.service';
import { CompetitionReports } from './report-projection.service';
import { SeasonStatistics } from './season-statistics.service';

export type ReportTarget = { seasonId: string; reportType: string };
export type CompetitionReport = Awaited<ReturnType<CompetitionReports['read']>>['report'];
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
  ) {
    this.reports = new CompetitionReports(statistics);
  }

  async page(request: Request, target: ReportTarget) {
    const { report, previewKey, pagination } = await this.review(request, target, 'REPORT_READ');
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
    return this.db.write(
      [...sessions.locks(candidate), { kind: 'season', key: seasonId, mode: 'shared' }],
      async (context, now) => {
        const live = await sessions.require(context, candidate, now);
        if (live.account.mustChangePassword) throw denied();
        await requireReportAction(context.db, actor, seasonId, action);
      },
      async (context) => {
        const form = target.reportType;
        if (form !== 'BM5.1' && form !== 'BM5.2') throw invalid();
        const exporting = action === 'REPORT_EXPORT';
        const allowed = exporting ? [] : ['page', 'pageSize'];
        if (Object.keys(request.query).some((k) => !allowed.includes(k))) throw invalid();
        const pagination = listQuery(request.query, [], ['default']);
        const key = request.get('X-Report-Preview');
        if (exporting && (!key || !/^[a-f0-9]{64}$/.test(key))) throw invalid();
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
        return { report, previewKey, pagination };
      },
      undefined,
      undefined,
      missingReportResource,
    );
  }
}
