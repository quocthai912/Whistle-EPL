import { Link } from 'react-router';
import table from '../results/Results.module.css';
import { StatisticsPage } from './StatisticsPage';
import css from './PublicLookup.module.css';

export function StandingsLookup() {
  return (
    <StatisticsPage collection="standings">
      {(rows, seasonId) => (
        <div className={css.tableCard}>
          <div className={css.scrollHint}>← Vuốt ngang để xem thêm cột →</div>
          <div className={table.tableScroll} tabIndex={0}>
            <table aria-label="Bảng xếp hạng" className={css.standingsTable}>
              <thead>
                <tr>
                  <th scope="col">Hạng</th>
                  <th scope="col">Câu lạc bộ</th>
                  <th scope="col">Trận</th>
                  <th scope="col">
                    <abbr title="Thắng">T</abbr>
                  </th>
                  <th scope="col">
                    <abbr title="Hòa">H</abbr>
                  </th>
                  <th scope="col">
                    <abbr title="Thua">B</abbr>
                  </th>
                  <th scope="col">
                    <abbr title="Bàn thắng">BT</abbr>
                  </th>
                  <th scope="col">
                    <abbr title="Bàn thua">BB</abbr>
                  </th>
                  <th scope="col">
                    <abbr title="Hiệu số">HS</abbr>
                  </th>
                  <th scope="col">Điểm</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.club.id}>
                    <td>
                      {r.sharedRank ? (
                        <span className={`${css.pill} ${css.pillRank}`}>Đồng hạng {r.rank}</span>
                      ) : (
                        r.rank
                      )}
                    </td>
                    <td>
                      <Link to={'/seasons/' + seasonId + '/clubs/' + r.club.id}>{r.club.name}</Link>
                    </td>
                    <td>{r.played}</td>
                    <td>{r.wins}</td>
                    <td>{r.draws}</td>
                    <td>{r.losses}</td>
                    <td>{r.goalsFor}</td>
                    <td>{r.goalsAgainst}</td>
                    <td>{r.goalDifference > 0 ? `+${r.goalDifference}` : r.goalDifference}</td>
                    <td>
                      <strong>{r.points}</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className={css.tableLegend}>
            <span>T: Thắng · H: Hòa · B: Thua · BT: Bàn thắng · BB: Bàn thua · HS: Hiệu số</span>
          </div>
        </div>
      )}
    </StatisticsPage>
  );
}
