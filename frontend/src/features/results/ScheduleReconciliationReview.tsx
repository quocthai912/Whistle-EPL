import {
  formatResultInstant,
  type ReportDetail,
  type ScheduleRevisionSummary,
} from './results-model';
import css from './Results.module.css';

const allocationStateLabels: Record<string, string> = {
  ALLOCATED: 'Đang phân bổ',
  RELEASED: 'Đã giải phóng',
};

function formatScheduleSummary(schedule: ScheduleRevisionSummary | null): string {
  if (!schedule) return 'Chưa có căn cứ lịch hợp lệ';
  const allocation = allocationStateLabels[schedule.allocationState] ?? schedule.allocationState;
  return `Lịch ${schedule.number} · ${formatResultInstant(schedule.scheduledAt)} · ${schedule.stadiumName ?? 'Chưa phân bổ sân'} · ${allocation}`;
}

/** Read-only evidence and consequence block embedded inside independent UC18/UC19 review. */
export function ScheduleReconciliationReview({ detail }: { detail: ReportDetail }) {
  const review = detail.reconciliationReview;
  const discrepancyReason =
    review?.discrepancyReason ?? detail.scheduleBasis?.discrepancyReason ?? null;
  const requested = review?.status === 'REQUESTED' || detail.scheduleBasis?.reconciliationRequested;
  const reconciled = review?.status === 'RECONCILED';

  if (!review && !discrepancyReason && !requested) return null;

  return (
    <section
      className={css.panel}
      aria-label={
        reconciled
          ? 'Nguồn gốc đối soát lịch đã ghi nhận'
          : requested
            ? 'Căn cứ đối soát lịch thi đấu'
            : 'Căn cứ chênh lệch lịch thi đấu'
      }
    >
      <div className={css.heading}>
        <h3>
          {reconciled
            ? 'Nguồn gốc đối soát lịch đã ghi nhận'
            : requested
              ? 'Đối soát và giải phóng cam kết lịch ghi nhầm'
              : 'Chênh lệch giữa giờ thực tế và lịch dự kiến'}
        </h3>
        <span className={css.badge}>
          {reconciled
            ? 'Đã đối soát và giải phóng lịch'
            : requested
              ? 'Đề nghị đối soát cùng quyết định kết quả'
              : 'Chênh lệch lịch thi đấu'}
        </span>
      </div>
      <dl className={css.facts}>
        <div>
          <dt>Thời gian thi đấu thực tế</dt>
          <dd>
            {formatResultInstant(detail.actualKickoff ?? null)} –{' '}
            {formatResultInstant(detail.actualEnd ?? null)}
          </dd>
        </div>
        <div>
          <dt>Lịch hiện hành đang xem xét</dt>
          <dd>
            {formatResultInstant(detail.match.schedule?.scheduledAt ?? null)} ·{' '}
            {detail.match.schedule?.stadium?.name ?? 'Chưa phân bổ sân'} ·{' '}
            {detail.match.schedule
              ? (allocationStateLabels[detail.match.schedule.allocationState] ??
                detail.match.schedule.allocationState)
              : '—'}
          </dd>
        </div>
        {(review?.historicalSchedule || review?.historicalScheduleRevisionId) && (
          <div>
            <dt>Lịch lịch sử hợp lệ tại giờ bắt đầu</dt>
            <dd>
              {formatScheduleSummary(review.historicalSchedule)}
              {review.historicalSchedule?.decidedAt
                ? ` (phê duyệt ${formatResultInstant(review.historicalSchedule.decidedAt)})`
                : ''}
            </dd>
          </div>
        )}
        {(review?.erroneousSchedule || review?.erroneousScheduleRevisionId) && (
          <div>
            <dt>Bản điều chỉnh lịch ghi nhầm sau trận</dt>
            <dd>
              {formatScheduleSummary(review.erroneousSchedule)}
              {review.erroneousSchedule?.decidedAt
                ? ` (quyết định ${formatResultInstant(review.erroneousSchedule.decidedAt)})`
                : ''}
            </dd>
          </div>
        )}
        {review?.noPlayEvidenceSummary && (
          <div className={css.wide}>
            <dt>Bằng chứng xác nhận chưa thi đấu của bản điều chỉnh sai</dt>
            <dd>
              {review.noPlayEvidenceSummary}
              {review.noPlayEvidenceReference
                ? ` · Tham chiếu: ${review.noPlayEvidenceReference}`
                : ''}
              {review.noPlayEvidenceCheckedAt
                ? ` · Ghi nhận ${formatResultInstant(review.noPlayEvidenceCheckedAt)}`
                : ''}
            </dd>
          </div>
        )}
        {discrepancyReason && (
          <div className={css.wide}>
            <dt>Lý do chênh lệch / đề nghị đối soát</dt>
            <dd>{discrepancyReason}</dd>
          </div>
        )}
        {detail.originalReportReference && (
          <div className={css.wide}>
            <dt>Căn cứ biên bản gốc</dt>
            <dd>{detail.originalReportReference}</dd>
          </div>
        )}
        {reconciled && (
          <div className={css.wide}>
            <dt>Biên bản xác nhận đối soát ban đầu</dt>
            <dd>
              {review.authorizingReportVersionNumber
                ? `Phiên bản ${review.authorizingReportVersionNumber}`
                : 'Biên bản chính thức ban đầu'}
              {review.reconciledAt
                ? ` · Thời điểm đối soát ${formatResultInstant(review.reconciledAt)}`
                : ''}
            </dd>
          </div>
        )}
      </dl>
      {review && (
        <p className={css.notice}>
          <strong>Hệ quả đối với lịch thi đấu:</strong> {review.consequence}
        </p>
      )}
    </section>
  );
}
