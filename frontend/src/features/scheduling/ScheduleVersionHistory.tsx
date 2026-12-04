import { useEffect, useState } from 'react';
import { ListFeedback, Pagination } from '../accounts/AdminLists';
import { useAdminList } from '../accounts/use-admin-list';
import { actions } from '../audit/audit-filters';
import {
  formatScheduleInstant,
  scheduleStateLabels,
  type PageMeta,
  type ScheduleState,
  type ScheduleHistoryEvent,
} from './scheduling-model';
import css from './Scheduling.module.css';

function state(value: unknown) {
  return typeof value === 'string' && value in scheduleStateLabels
    ? scheduleStateLabels[value as ScheduleState]
    : '—';
}
function venue(value: unknown) {
  if (value === null) return 'Chưa phân bổ sân';
  if (
    value &&
    typeof value === 'object' &&
    'code' in value &&
    'name' in value &&
    typeof value.code === 'string' &&
    typeof value.name === 'string'
  )
    return `${value.code} · ${value.name}`;
  return 'Không thể tải thông tin sân';
}
export function ScheduleVersionHistory({
  versionId,
  onAccessLost,
}: {
  versionId: string;
  onAccessLost: () => void;
}) {
  const [page, setPage] = useState(1);
  const history = useAdminList<ScheduleHistoryEvent[], PageMeta>(
    `/schedule-versions/${versionId}/history?page=${page}&pageSize=20`,
  );
  const rows = history.loading || history.error ? undefined : history.data;
  useEffect(() => {
    if (history.status === 403 || history.status === 404) onAccessLost();
  }, [history.status, onAccessLost]);
  return (
    <section aria-label="Lịch sử thao tác của phiên bản" className={css.history}>
      <ListFeedback
        loading={history.loading}
        error={history.error}
        empty={rows?.length === 0}
        onRetry={history.reload}
      />
      {rows?.map((event) => (
        <article key={event.id} className={css.historyEvent}>
          <div>
            <strong>{actions[event.actionCode] ?? 'Thao tác lịch thi đấu'}</strong>
            <time dateTime={event.occurredAt}>{formatScheduleInstant(event.occurredAt)}</time>
          </div>
          <p>
            {event.actorName ?? 'Chưa có thông tin người thực hiện'} ·{' '}
            {event.outcome === 'SUCCESS' ? 'Thành công' : 'Không thành công'}
          </p>
          {event.reason && <p>Lý do: {event.reason}</p>}
          {event.fixture && <p>{event.fixture.label}</p>}
          {(event.before?.stadiumId !== undefined || event.after?.stadiumId !== undefined) && (
            <p>
              Sân vận động: {venue(event.before?.stadium)} → {venue(event.after?.stadium)}
            </p>
          )}
          {!!(event.before?.state || event.after?.state) && (
            <p>
              {state(event.before?.state)} → {state(event.after?.state)}
            </p>
          )}
          {(event.before?.scheduledAt !== undefined || event.after?.scheduledAt !== undefined) && (
            <p>
              Giờ thi đấu:{' '}
              {formatScheduleInstant(
                typeof event.before?.scheduledAt === 'string' ? event.before.scheduledAt : null,
              )}{' '}
              →{' '}
              {formatScheduleInstant(
                typeof event.after?.scheduledAt === 'string' ? event.after.scheduledAt : null,
              )}
            </p>
          )}
        </article>
      ))}
      {rows && history.meta && history.meta.total > history.meta.pageSize && (
        <div role="group" aria-label="Phân trang lịch sử phiên bản">
          <Pagination data={{ items: rows, ...history.meta }} change={setPage} />
        </div>
      )}
    </section>
  );
}
