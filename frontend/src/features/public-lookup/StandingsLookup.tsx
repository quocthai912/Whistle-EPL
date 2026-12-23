import { Link } from 'react-router';
import table from '../results/Results.module.css';
import { StatisticsPage } from './StatisticsPage';

export function StandingsLookup() {
  return (
    <StatisticsPage collection="standings">
      {(rows, seasonId) => (
        <div className={table.tableScroll} tabIndex={0}>
          <table aria-label="Bảng xếp hạng" className={table.table + ' ' + table.statisticsTable}>
            <thead>
              <tr>
                {[
                  'Hạng',
                  'Câu lạc bộ',
                  'Trận',
                  'Thắng',
                  'Hòa',
                  'Thua',
                  'Bàn thắng',
                  'Bàn thua',
                  'Hiệu số',
                  'Điểm',
                ].map((label) => (
                  <th key={label} scope="col">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.club.id}>
                  <td>
                    {r.sharedRank ? 'Đồng hạng ' : ''}
                    {r.rank}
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
                  <td>{r.goalDifference}</td>
                  <td>
                    <strong>{r.points}</strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </StatisticsPage>
  );
}
