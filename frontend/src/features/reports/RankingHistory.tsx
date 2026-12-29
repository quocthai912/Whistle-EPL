import { AdminSelect } from '../accounts/AdminSelect';
import type { History, HistoryFilter } from './ranking';
import css from '../results/Results.module.css';
import styles from './Reports.module.css';

const actions: Record<string, string> = {
  RANKING_CREATED: 'Lập hồ sơ',
  RANKING_EDITED: 'Chỉnh sửa bản nháp',
  RANKING_SUBMITTED: 'Gửi xét duyệt',
  RANKING_APPROVED: 'Duyệt hồ sơ',
  RANKING_RETURNED: 'Trả lại hồ sơ',
  RANKING_WITHDRAWN: 'Rút hồ sơ',
};
const dateTime = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  timeZone: 'Asia/Ho_Chi_Minh',
});
export function RankingHistory({
  history,
  filter,
  change,
}: {
  history: History;
  filter?: HistoryFilter;
  change: (next: HistoryFilter) => void;
}) {
  if (!history.actions) return null;
  const { items, page, pageSize, total } = history.actions;
  return (
    <section aria-label="Nhật ký phân hạng" className={styles.comparison}>
      <h3>Nhật ký phân hạng</h3>
      <AdminSelect
        label="Lọc thao tác"
        value={filter?.actionCode ?? ''}
        hideLabel={false}
        options={[
          { value: '', label: 'Tất cả thao tác' },
          ...Object.entries(actions).map(([value, label]) => ({ value, label })),
        ]}
        onChange={(actionCode) => change({ actionCode })}
      />
      {items.length ? (
        <ol>
          {items.map((row) => {
            const version = history.versions.find((v) => v.versionId === row.after?.versionId);
            return (
              <li key={row.id}>
                {dateTime.format(new Date(row.occurredAt))} ·{' '}
                {row.actorName ?? 'Chưa rõ người thực hiện'} ·{' '}
                {actions[row.actionCode] ?? 'Cập nhật hồ sơ'}
                {version && ' · Phiên bản ' + version.versionNumber}
                {row.reason && <p>{row.reason}</p>}
              </li>
            );
          })}
        </ol>
      ) : (
        <p role="status">Không có thao tác phù hợp.</p>
      )}
      {total > pageSize && (
        <div className={css.actions}>
          <button disabled={page === 1} onClick={() => change({ ...filter, page: page - 1 })}>
            Trang trước
          </button>
          <span>
            Trang {page} / {Math.ceil(total / pageSize)}
          </span>
          <button
            disabled={page * pageSize >= total}
            onClick={() => change({ ...filter, page: page + 1 })}
          >
            Trang sau
          </button>
        </div>
      )}
    </section>
  );
}
