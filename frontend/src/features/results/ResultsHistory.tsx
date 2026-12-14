import { useEffect, useState } from 'react';
import { useAdminList } from '../accounts/use-admin-list';
import { ListFeedback, Pagination } from '../accounts/AdminLists';
import { actions } from '../audit/audit-filters';
import {
  formatResultInstant,
  matchStateLabels,
  progressionProposalStateLabels,
  reportStateLabels,
  type ResultHistory,
} from './results-model';
import css from './Results.module.css';

export function ResultsHistory({
  matchId,
  versions,
  onAccessLost,
}: {
  matchId: string;
  versions: readonly { id: string; versionNumber: number }[];
  onAccessLost?: () => void;
}) {
  const [page, setPage] = useState(1);
  const list = useAdminList<ResultHistory[], { page: number; pageSize: number; total: number }>(
    `/matches/${matchId}/result-history?page=${page}&pageSize=20`,
  );
  useEffect(() => {
    if (list.status && [401, 403, 404].includes(list.status)) onAccessLost?.();
  }, [list.status, onAccessLost]);
  const formatState = (rawState: unknown, objectKind: string): string | null => {
    if (typeof rawState !== 'string') return null;
    if (
      objectKind === 'MatchProgressionCorrectionCase' &&
      Object.hasOwn(progressionProposalStateLabels, rawState)
    )
      return progressionProposalStateLabels[
        rawState as keyof typeof progressionProposalStateLabels
      ];
    if (objectKind === 'Match' && Object.hasOwn(matchStateLabels, rawState))
      return matchStateLabels[rawState as keyof typeof matchStateLabels];
    if (Object.hasOwn(reportStateLabels, rawState))
      return reportStateLabels[rawState as keyof typeof reportStateLabels];
    if (Object.hasOwn(progressionProposalStateLabels, rawState))
      return progressionProposalStateLabels[
        rawState as keyof typeof progressionProposalStateLabels
      ];
    if (Object.hasOwn(matchStateLabels, rawState))
      return matchStateLabels[rawState as keyof typeof matchStateLabels];
    return null;
  };
  const side = (value: Record<string, unknown> | null, objectKind: string) => {
    if (!value) return '—';
    const id = value.reportVersionId ?? value.versionId;
    const version = value.versionNumber ?? versions.find((v) => v.id === id)?.versionNumber;
    const score =
      typeof value.homeScore === 'number' && typeof value.awayScore === 'number'
        ? `${value.homeScore} – ${value.awayScore}`
        : null;
    const rawState = value.sourceState ?? value.state;
    const state = formatState(rawState, objectKind);
    const kickoff =
      typeof value.actualKickoff === 'string'
        ? `Bắt đầu ${formatResultInstant(value.actualKickoff)}`
        : null;
    const end =
      typeof value.actualEnd === 'string'
        ? `Kết thúc ${formatResultInstant(value.actualEnd)}`
        : null;
    const allocation =
      typeof value.allocationState === 'string'
        ? value.allocationState === 'RELEASED'
          ? 'Đã giải phóng cam kết lịch'
          : value.allocationState === 'ALLOCATED'
            ? 'Đang phân bổ lịch'
            : null
        : null;
    const scheduleNumber =
      typeof value.scheduleNumber === 'number' ? `Lịch ${value.scheduleNumber}` : null;
    const reconciliationLineage =
      typeof value.historicalScheduleNumber === 'number' &&
      typeof value.erroneousScheduleNumber === 'number'
        ? `Đối soát từ Lịch ${value.historicalScheduleNumber} / giải phóng Lịch ${value.erroneousScheduleNumber}`
        : null;
    const authorizingVersion =
      typeof value.authorizingVersionNumber === 'number'
        ? `Theo phiên bản ${value.authorizingVersionNumber}`
        : null;
    return (
      [
        version ? `Phiên bản ${version}` : null,
        score,
        state,
        scheduleNumber,
        allocation,
        reconciliationLineage,
        authorizingVersion,
        kickoff,
        end,
      ]
        .filter(Boolean)
        .join(' · ') || 'Không có thay đổi nội dung hiển thị'
    );
  };
  const rows = !list.loading && !list.error ? list.data : undefined;
  return (
    <section className={css.panel} aria-label="Lịch sử kết quả">
      <div className={css.heading}>
        <h2>Lịch sử kết quả</h2>
        <button onClick={list.reload}>Tải lại lịch sử</button>
      </div>
      <ListFeedback
        loading={list.loading}
        error={list.error}
        empty={rows?.length === 0}
        onRetry={list.reload}
      />
      {rows && rows.length > 0 && (
        <>
          <div className={css.tableScroll}>
            <table className={css.table} aria-label="Lịch sử thao tác kết quả">
              <thead>
                <tr>
                  <th>Thời gian · Người thực hiện</th>
                  <th>Thao tác · Lý do</th>
                  <th>Trước</th>
                  <th>Sau</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td>
                      {formatResultInstant(row.occurredAt)}
                      <br />
                      <span>{row.actorName ?? 'Hệ thống'}</span>
                    </td>
                    <td>
                      {actions[row.actionCode] ?? 'Thao tác kết quả'}
                      {row.reason && <p>{row.reason}</p>}
                    </td>
                    <td>{side(row.before, row.objectKind)}</td>
                    <td>{side(row.after, row.objectKind)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {list.meta && <Pagination data={{ items: rows, ...list.meta }} change={setPage} />}
        </>
      )}
    </section>
  );
}
