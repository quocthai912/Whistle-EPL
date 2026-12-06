import { useEffect, useState } from 'react';
import { ListFeedback, Pagination } from '../accounts/AdminLists';
import { useAdminList } from '../accounts/use-admin-list';
import { actions } from '../audit/audit-filters';
import {
  formatScheduleInstant,
  scheduleStateLabels,
  type PageMeta,
  type ScheduleState,
} from './scheduling-model';
import {
  changeActionLabel,
  isPostponedAllocation,
  postponedSlotLines,
  stadiumDisplayName,
  type ChangeHistoryAllocation,
  type ChangeHistoryEvent,
  type ChangeVersion,
} from './schedule-change-model';
import css from './Scheduling.module.css';

function stateLabel(value: unknown) {
  return typeof value === 'string' && value in scheduleStateLabels
    ? scheduleStateLabels[value as ScheduleState]
    : '—';
}

function allocationSummary(
  side: ChangeHistoryAllocation['before'] | ChangeHistoryAllocation['after'],
) {
  if (isPostponedAllocation(undefined, side.allocationState)) {
    return postponedSlotLines(side.scheduledAt, side.officialSnapshot.stadium).join(' · ');
  }
  return `${formatScheduleInstant(side.scheduledAt)} · ${stadiumDisplayName(side.officialSnapshot.stadium)}`;
}

function versionContext(event: ChangeHistoryEvent, versions?: ChangeVersion[]) {
  const afterVersionId = typeof event.after?.versionId === 'string' ? event.after.versionId : null;
  const beforeVersionId =
    typeof event.before?.versionId === 'string' ? event.before.versionId : null;
  const versionId = afterVersionId ?? beforeVersionId;
  const matched = versionId ? versions?.find((v) => v.id === versionId) : undefined;
  const revision = typeof event.after?.revision === 'string' ? event.after.revision : null;
  if (!matched && !revision) return null;
  const parts: string[] = [];
  if (matched)
    parts.push(`Phiên bản ${matched.versionNumber} (${changeActionLabel(matched.action)})`);
  if (revision) parts.push(`Lần sửa ${revision}`);
  return parts.join(' · ');
}

function fixtureLabel(allocation: ChangeHistoryAllocation) {
  const snapshot = allocation.after?.officialSnapshot ?? allocation.before?.officialSnapshot;
  const home = snapshot?.homeClub?.name;
  const away = snapshot?.awayClub?.name;
  return home && away ? `${home} – ${away}` : 'Trận đấu trong đề nghị';
}

export function ScheduleChangeHistory({
  requestId,
  versions,
  onAccessLost,
}: {
  requestId: string;
  versions?: ChangeVersion[];
  onAccessLost: () => void;
}) {
  const [page, setPage] = useState(1);
  const history = useAdminList<ChangeHistoryEvent[], PageMeta>(
    `/schedule-adjustment-requests/${requestId}/history?page=${page}&pageSize=20`,
  );
  const rows = history.loading || history.error ? undefined : history.data;
  useEffect(() => {
    if (history.status === 403 || history.status === 404) onAccessLost();
  }, [history.status, onAccessLost]);
  return (
    <section aria-label="Lịch sử thao tác đề nghị" className={css.history}>
      <ListFeedback
        loading={history.loading}
        error={history.error}
        empty={rows?.length === 0}
        onRetry={history.reload}
      />
      {rows?.map((event) => (
        <article key={event.id} className={css.historyEvent}>
          <div>
            <strong>{actions[event.actionCode] ?? 'Thao tác điều chỉnh lịch'}</strong>
            <time dateTime={event.occurredAt}>{formatScheduleInstant(event.occurredAt)}</time>
          </div>
          {versionContext(event, versions) && <p>{versionContext(event, versions)}</p>}
          <p>
            {event.actorName ?? 'Chưa có thông tin người thực hiện'} ·{' '}
            {event.outcome === 'SUCCESS' ? 'Thành công' : 'Không thành công'}
          </p>
          {event.reason && <p>Lý do: {event.reason}</p>}
          {!!(event.before?.state || event.after?.state) && (
            <p>
              {stateLabel(event.before?.state)} → {stateLabel(event.after?.state)}
            </p>
          )}
          {event.allocations?.map((allocation) => (
            <div key={allocation.matchId} className={css.finding}>
              <strong>{fixtureLabel(allocation)}</strong>
              <p>Trước: {allocationSummary(allocation.before)}</p>
              <p>Sau: {allocationSummary(allocation.after)}</p>
              {allocation.noPlayEvidence && (
                <p>
                  Căn cứ xác nhận chưa thi đấu: {allocation.noPlayEvidence.summary}
                  {allocation.noPlayEvidence.reference
                    ? ` (Tham chiếu: ${allocation.noPlayEvidence.reference})`
                    : ''}
                </p>
              )}
            </div>
          ))}
        </article>
      ))}
      {rows && history.meta && history.meta.total > history.meta.pageSize && (
        <div role="group" aria-label="Phân trang lịch sử đề nghị">
          <Pagination data={{ items: rows, ...history.meta }} change={setPage} />
        </div>
      )}
    </section>
  );
}
