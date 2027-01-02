import { useEffect, useState } from 'react';
import { ListFeedback, Pagination } from '../accounts/AdminLists';
import { useAdminList } from '../accounts/use-admin-list';
import { actions } from '../audit/audit-filters';
import {
  formatOperationalTimestamp,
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

export type ScheduleHistoryVersionSummary = Pick<ChangeVersion, 'id' | 'versionNumber' | 'action'>;

const outcomeLabels: Record<string, string> = {
  SUCCESS: 'Thành công',
  DENIED: 'Bị từ chối',
  FAILURE: 'Thất bại',
};

function stateLabel(value: unknown) {
  return typeof value === 'string' && value in scheduleStateLabels
    ? scheduleStateLabels[value as ScheduleState]
    : '—';
}

function outcomeLabel(outcome: string) {
  return Object.hasOwn(outcomeLabels, outcome) ? outcomeLabels[outcome] : 'Không thành công';
}

function venueLabel(value: unknown) {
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

function allocationSummary(
  side: ChangeHistoryAllocation['before'] | ChangeHistoryAllocation['after'],
) {
  if (isPostponedAllocation(undefined, side.allocationState)) {
    return postponedSlotLines(side.scheduledAt, side.officialSnapshot.stadium).map((line) => (
      <span key={line}>{line}</span>
    ));
  }
  return `${formatScheduleInstant(side.scheduledAt)} · ${stadiumDisplayName(side.officialSnapshot.stadium)}`;
}

function revisionContext(event: ChangeHistoryEvent) {
  const beforeRev = typeof event.before?.revision === 'string' ? event.before.revision : null;
  const afterRev = typeof event.after?.revision === 'string' ? event.after.revision : null;
  if (beforeRev && afterRev && beforeRev !== afterRev) return `Lần sửa ${beforeRev} → ${afterRev}`;
  if (afterRev) return `Lần sửa ${afterRev}`;
  return null;
}

function eventContext(
  event: ChangeHistoryEvent,
  versions?: readonly ScheduleHistoryVersionSummary[],
) {
  const afterVersionId = typeof event.after?.versionId === 'string' ? event.after.versionId : null;
  const beforeVersionId =
    typeof event.before?.versionId === 'string' ? event.before.versionId : null;
  const versionId = afterVersionId ?? beforeVersionId;
  const matched = versionId ? versions?.find((v) => v.id === versionId) : undefined;
  const revision = revisionContext(event);
  if (!matched && !revision) return null;
  const parts: string[] = [];
  if (matched)
    parts.push(`Phiên bản ${matched.versionNumber} (${changeActionLabel(matched.action)})`);
  if (revision) parts.push(revision);
  return parts.join(' · ');
}

function fixtureLabel(allocation: ChangeHistoryAllocation) {
  const snapshot = allocation.after?.officialSnapshot ?? allocation.before?.officialSnapshot;
  const home = snapshot?.homeClub?.name;
  const away = snapshot?.awayClub?.name;
  return home && away ? `${home} – ${away}` : 'Trận đấu trong đề nghị';
}

const historyConfig = {
  version: {
    endpoint: (id: string, page: number) =>
      `/schedule-versions/${id}/history?page=${page}&pageSize=20`,
    sectionLabel: 'Lịch sử thao tác của phiên bản',
    pagerLabel: 'Phân trang lịch sử phiên bản',
    fallbackAction: 'Thao tác lịch thi đấu',
  },
  change: {
    endpoint: (id: string, page: number) =>
      `/schedule-adjustment-requests/${id}/history?page=${page}&pageSize=20`,
    sectionLabel: 'Lịch sử thao tác đề nghị',
    pagerLabel: 'Phân trang lịch sử đề nghị',
    fallbackAction: 'Thao tác điều chỉnh lịch',
  },
} as const;

export function ScheduleHistory({
  kind,
  targetId,
  versions,
  onAccessLost,
}: {
  kind: 'version' | 'change';
  targetId: string;
  versions?: readonly ScheduleHistoryVersionSummary[];
  onAccessLost: () => void;
}) {
  const [paging, setPaging] = useState({ key: `${kind}:${targetId}`, page: 1 });
  const page = paging.key === `${kind}:${targetId}` ? paging.page : 1;
  const config = historyConfig[kind];
  const history = useAdminList<ChangeHistoryEvent[], PageMeta>(config.endpoint(targetId, page));
  const rows = history.loading || history.error ? undefined : history.data;
  useEffect(() => {
    if (history.status === 403 || history.status === 404) onAccessLost();
  }, [history.status, onAccessLost]);

  return (
    <section aria-label={config.sectionLabel} className={css.history}>
      <ListFeedback
        loading={history.loading}
        error={history.error}
        empty={rows?.length === 0}
        onRetry={history.reload}
      />
      {rows && rows.length > 0 && (
        <p className={css.zone}>Múi giờ hiển thị: Asia/Ho_Chi_Minh (UTC+07:00)</p>
      )}
      {rows?.map((event) => {
        const context = eventContext(event, versions);
        return (
          <article key={event.id} className={css.historyEvent}>
            <header>
              <strong>{actions[event.actionCode] ?? config.fallbackAction}</strong>
              <time dateTime={event.occurredAt}>
                {formatOperationalTimestamp(event.occurredAt)}
              </time>
            </header>
            {context && <p className={css.historyMeta}>{context}</p>}
            <p>
              {event.actorName ?? 'Chưa có thông tin người thực hiện'} ·{' '}
              {outcomeLabel(event.outcome)}
            </p>
            {event.reason && <p>Lý do: {event.reason}</p>}
            {event.fixture && <p>{event.fixture.label}</p>}
            {(event.before?.stadiumId !== undefined || event.after?.stadiumId !== undefined) && (
              <p>
                Sân vận động: {venueLabel(event.before?.stadium)} →{' '}
                {venueLabel(event.after?.stadium)}
              </p>
            )}
            {!!(event.before?.state || event.after?.state) && (
              <p>
                {stateLabel(event.before?.state)} → {stateLabel(event.after?.state)}
              </p>
            )}
            {(event.before?.scheduledAt !== undefined ||
              event.after?.scheduledAt !== undefined) && (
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
            {event.allocations?.map((allocation) => (
              <div key={allocation.matchId} className={css.historyAllocation}>
                <strong>{fixtureLabel(allocation)}</strong>
                <dl>
                  <dt>Trước</dt>
                  <dd>{allocationSummary(allocation.before)}</dd>
                  <dt>Sau</dt>
                  <dd>{allocationSummary(allocation.after)}</dd>
                </dl>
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
        );
      })}
      {rows && history.meta && history.meta.total > history.meta.pageSize && (
        <div role="group" aria-label={config.pagerLabel}>
          <Pagination
            data={{ items: rows, ...history.meta }}
            change={(next) => setPaging({ key: `${kind}:${targetId}`, page: next })}
          />
        </div>
      )}
    </section>
  );
}
