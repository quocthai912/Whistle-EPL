import { useEffect, useState } from 'react';
import { useAdminList } from '../accounts/use-admin-list';
import { ListFeedback, Pagination } from '../accounts/AdminLists';
import type { OfficialStatistics } from './results-model';
import css from './Results.module.css';

export function OfficialStatisticsPanel({
  seasonId,
  onAccessLost,
}: {
  seasonId: string;
  onAccessLost?: () => void;
}) {
  const list = useAdminList<OfficialStatistics>(`/seasons/${seasonId}/official-statistics`);
  const [page, setPage] = useState(1);
  useEffect(() => {
    if (list.status && [401, 403, 404].includes(list.status)) onAccessLost?.();
  }, [list.status, onAccessLost]);
  const data = !list.loading && !list.error ? list.data : undefined;
  const names = (ids: string[]) =>
    ids
      .map(
        (id) =>
          data?.playerRows.find((p) => p.playerId === id)?.player.fullName ??
          'Chưa tải được tên cầu thủ',
      )
      .join(', ');
  return (
    <section className={css.panel} aria-label="Thống kê chính thức">
      <div className={css.heading}>
        <h2>Thống kê chính thức</h2>
        <button onClick={list.reload}>Tải lại thống kê</button>
      </div>
      <ListFeedback loading={list.loading} error={list.error} onRetry={list.reload} />
      {data && (
        <>
          <p className={css.notice}>
            Nguồn chính thức hiện hành · {data.currentOfficialReportVersionIds.length} trận chính
            thức · {data.completeRegularSeason ? 'Đủ kết quả mùa giải' : 'Mùa giải chưa đủ kết quả'}
          </p>
          {data.consequentialTieGroups.length > 0 && (
            <div role="alert" className={css.error}>
              Chưa thể kết luận các vị trí quyết định. Các nhóm đồng hạng đang chờ phân hạng
              <ul>
                {data.consequentialTieGroups.map((group) => (
                  <li key={group.join(',')}>
                    {group
                      .map(
                        (id) =>
                          data.clubRows.find((row) => row.clubId === id)?.club.name ??
                          'Chưa tải được tên đội',
                      )
                      .join(', ')}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className={css.tableScroll}>
            <table
              className={`${css.table} ${css.statisticsTable}`}
              aria-label="Bảng xếp hạng chính thức"
            >
              <thead>
                <tr>
                  {[
                    'Hạng',
                    'Câu lạc bộ',
                    'Trận',
                    'Thắng',
                    'Hòa',
                    'Thua',
                    'BT',
                    'BB',
                    'HS',
                    'Điểm',
                  ].map((t) => (
                    <th key={t}>{t}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.clubRows.map((row) => (
                  <tr key={row.clubId}>
                    <td>{row.rank}</td>
                    <td>{row.club.name}</td>
                    <td>{row.played}</td>
                    <td>{row.wins}</td>
                    <td>{row.draws}</td>
                    <td>{row.losses}</td>
                    <td>{row.goalsFor}</td>
                    <td>{row.goalsAgainst}</td>
                    <td>{row.goalDifference}</td>
                    <td>{row.points}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!data.clubRows.length && <p>Chưa có câu lạc bộ được chấp thuận.</p>}
          {new Set(data.clubRows.map((row) => row.rank)).size < data.clubRows.length && (
            <p>Các đội đồng hạng có cùng thứ hạng. Thứ tự hiển thị không phân định thành tích.</p>
          )}
          <div className={css.facts}>
            <div>
              <h3>Vua phá lưới</h3>
              <p>
                {data.positiveScoringLeaders.length
                  ? names(data.positiveScoringLeaders)
                  : 'Chưa có cầu thủ ghi bàn dẫn đầu.'}
              </p>
            </div>
            <div>
              <h3>Găng tay vàng</h3>
              <p>
                {data.positiveCleanSheetLeaders.length
                  ? names(data.positiveCleanSheetLeaders)
                  : 'Chưa có thủ môn dẫn đầu.'}
              </p>
            </div>
          </div>
          {data.leadersTruncated && <p role="status">Danh sách dẫn đầu chưa hiển thị đầy đủ.</p>}
          <h3>Đóng góp cầu thủ theo câu lạc bộ tại trận đấu</h3>
          {!data.playerRows.length ? (
            <p>Chưa có lần ra sân chính thức.</p>
          ) : (
            <>
              <div className={css.tableScroll}>
                <table
                  className={`${css.table} ${css.contributions}`}
                  aria-label="Đóng góp cầu thủ"
                >
                  <thead>
                    <tr>
                      <th>Cầu thủ</th>
                      <th>Bàn thắng</th>
                      <th>Giữ sạch lưới</th>
                      <th>Đóng góp lịch sử</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.playerRows.slice((page - 1) * 20, page * 20).map((row) => (
                      <tr key={row.playerId}>
                        <td>
                          {row.player.fullName} · {row.player.code}
                        </td>
                        <td>{row.goals}</td>
                        <td>{row.cleanSheets}</td>
                        <td>
                          {row.clubContributions.map((c) => (
                            <div key={c.clubId}>
                              {c.club.name}: {c.goals} bàn · {c.cleanSheets} sạch lưới
                            </div>
                          ))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination
                data={{ items: [], page, pageSize: 20, total: data.playerRows.length }}
                change={setPage}
              />
            </>
          )}
        </>
      )}
    </section>
  );
}
