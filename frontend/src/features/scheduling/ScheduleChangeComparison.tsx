import { formatScheduleInstant, scheduleStateLabels } from './scheduling-model';
import {
  isPostponedAllocation,
  postponedSlotLines,
  stadiumDisplayName,
  type ChangeAction,
  type ChangeDetail,
  type ChangeItem,
} from './schedule-change-model';
import css from './Scheduling.module.css';

function savedAllocation(item: ChangeItem | undefined, action: ChangeAction, missing: string) {
  if (!item) return <p>{missing}</p>;
  if (action === 'POSTPONE') {
    return <p>Đề xuất: Hoãn trận · Chưa xác định lịch mới</p>;
  }
  return (
    <>
      <p>Đề xuất: {formatScheduleInstant(item.proposedAt)}</p>
      <p>Sân đề xuất: {stadiumDisplayName(item.proposedStadium, 'Chưa tải được tên sân')}</p>
    </>
  );
}
export function ScheduleChangeComparison({
  reviewed,
  current,
  reviewedHeading = 'Đã xem',
}: {
  reviewed: ChangeDetail;
  current: ChangeDetail;
  reviewedHeading?: string;
}) {
  const target = current.versions.find((v) => v.id === reviewed.version.id) ?? current.version;
  const ids = [
    ...new Set([
      ...reviewed.version.items.map((i) => i.matchId),
      ...target.items.map((i) => i.matchId),
    ]),
  ];
  return (
    <div
      className={css.tableScroll}
      tabIndex={0}
      role="region"
      aria-label="Bảng so sánh đã xem và hiện tại"
    >
      <table className={css.comparisonTable} aria-label="Đã xem và hiện tại">
        <thead>
          <tr>
            <th>Nội dung</th>
            <th>{reviewedHeading}</th>
            <th>Hiện tại</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th>Phiên bản / lần lưu</th>
            <td>
              {reviewed.version.versionNumber} / {reviewed.version.revision}
            </td>
            <td>
              {target.versionNumber} / {target.revision}
            </td>
          </tr>
          <tr>
            <th>Trạng thái đề nghị</th>
            <td>{scheduleStateLabels[reviewed.version.state]}</td>
            <td>{scheduleStateLabels[target.state]}</td>
          </tr>
          <tr>
            <th>Lý do đã lưu</th>
            <td>{reviewed.version.reason}</td>
            <td>{target.reason}</td>
          </tr>
          <tr>
            <th>Căn cứ đề nghị</th>
            <td>{reviewed.version.supportingBasis || 'Chưa có'}</td>
            <td>{target.supportingBasis || 'Chưa có'}</td>
          </tr>
          {ids.map((id) => {
            const old = reviewed.version.items.find((i) => i.matchId === id),
              next = target.items.find((i) => i.matchId === id),
              now = next?.current;
            const oldPostponed = isPostponedAllocation(undefined, old?.before.allocationState);
            const nowPostponed = now
              ? isPostponedAllocation(now.state, now.allocationState)
              : false;
            return (
              <tr key={id}>
                <th>{old?.label ?? next?.label}</th>
                <td>
                  {savedAllocation(old, reviewed.version.action, 'Không có trong bản đã xem')}
                  {old && (
                    <>
                      {oldPostponed ? (
                        postponedSlotLines(
                          old.before.scheduledAt,
                          old.before.snapshot.stadium,
                          'Lịch đã xem: Đã hoãn · Chưa xác định lịch mới',
                        ).map((line) => <p key={line}>{line}</p>)
                      ) : (
                        <>
                          <p>Lịch đã xem: {formatScheduleInstant(old.before.scheduledAt)}</p>
                          <p>{stadiumDisplayName(old.before.snapshot.stadium)}</p>
                        </>
                      )}
                      <p>Lần lưu trận {old.expectedMatchRevision}</p>
                    </>
                  )}
                </td>
                <td>
                  {savedAllocation(next, target.action, 'Đã loại khỏi đề nghị')}
                  {now && (
                    <>
                      <p>Lịch chính thức hiện tại:</p>
                      {nowPostponed ? (
                        postponedSlotLines(now.scheduledAt, now.stadium).map((line) => (
                          <p key={line}>{line}</p>
                        ))
                      ) : (
                        <>
                          <p>{formatScheduleInstant(now.scheduledAt)}</p>
                          <p>{stadiumDisplayName(now.stadium, 'Chưa tải được tên sân')}</p>
                        </>
                      )}
                      <p>Lần lưu trận {now.revision}</p>
                    </>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
