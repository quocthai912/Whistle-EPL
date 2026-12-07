import { useState } from 'react';
import { Pagination } from '../accounts/AdminLists';
import type { ChangeValidation } from './schedule-change-model';
import css from './Scheduling.module.css';

export function ScheduleChangeValidation({
  result,
  onLocate,
}: {
  result: ChangeValidation;
  onLocate?: (itemId: string) => void;
}) {
  const [requestedPage, setPage] = useState(1);
  const findings = result.fixtures.filter((f) => f.findings.length > 0);
  const page = Math.min(requestedPage, Math.max(1, Math.ceil(findings.length / 20)));
  return (
    <section aria-label="Kết quả kiểm tra đề nghị" className={css.changeSection}>
      <h3>Kết quả kiểm tra</h3>
      <p className={result.errorCount ? css.error : css.validationSummary}>
        {result.errorCount} lỗi · {result.warningCount} cảnh báo · Đã kiểm tra{' '}
        {result.fixtures.length} / {result.totalFixtures} trận
      </p>
      {result.generalFindings.map((f, n) => (
        <p key={n} role={f.severity === 'ERROR' ? 'alert' : undefined}>
          <strong className={f.severity === 'ERROR' ? css.findingError : css.findingWarning}>
            {f.severity === 'ERROR' ? 'Lỗi' : 'Cảnh báo'}:
          </strong>{' '}
          {f.message}
        </p>
      ))}
      {findings.slice((page - 1) * 20, page * 20).map((f) => (
        <article key={f.id} className={css.historyEvent}>
          <strong>{f.label}</strong>
          {f.findings.map((finding, n) => (
            <p key={n}>
              <strong
                className={finding.severity === 'ERROR' ? css.findingError : css.findingWarning}
              >
                {finding.severity === 'ERROR' ? 'Lỗi' : 'Cảnh báo'}:
              </strong>{' '}
              {finding.message}
            </p>
          ))}
          {onLocate && (
            <div className={css.inlineActions}>
              <button type="button" onClick={() => onLocate(f.id)}>
                Đến trận đấu
              </button>
            </div>
          )}
        </article>
      ))}
      {findings.length > 20 && (
        <Pagination
          data={{
            items: findings.slice((page - 1) * 20, page * 20),
            page,
            pageSize: 20,
            total: findings.length,
          }}
          change={setPage}
        />
      )}
    </section>
  );
}
