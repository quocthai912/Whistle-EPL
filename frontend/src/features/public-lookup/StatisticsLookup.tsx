import { Link } from 'react-router';
import { PlayerPortrait } from '../players/PlayerPortrait';
import table from '../results/Results.module.css';
import { StatisticsPage } from './StatisticsPage';
import css from './PublicLookup.module.css';

export function StatisticsLookup() {
  return (
    <StatisticsPage collection="player-statistics">
      {(rows, seasonId, keepers) => {
        const metric = keepers ? 'cleanSheets' : 'goals';
        const unit = keepers ? 'trận giữ sạch lưới' : 'bàn';
        return (
          <div className={css.tableCard}>
            <div className={css.scrollHint}>← Vuốt ngang để xem thêm cột →</div>
            <div className={table.tableScroll} tabIndex={0}>
              <table aria-label="Thành tích cầu thủ" className={css.achievements}>
                <thead>
                  <tr>
                    <th scope="col">Cầu thủ</th>
                    <th scope="col">{keepers ? 'Giữ sạch lưới' : 'Bàn thắng cả mùa'}</th>
                    <th scope="col">Đóng góp theo câu lạc bộ</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <div className={css.clubIdentity}>
                          <PlayerPortrait
                            small
                            seasonId={seasonId}
                            name={row.officialDescriptionContexts
                              .map((c) => c.fullName)
                              .join(' / ')}
                            portrait={row.portrait}
                          />
                          <div>
                            {row.officialDescriptionContexts.map(({ fullName, club }) => (
                              <div
                                key={JSON.stringify([
                                  club.id,
                                  club.name,
                                  club.abbreviation,
                                  fullName,
                                ])}
                              >
                                <strong>{fullName}</strong> · {club.name} ({club.abbreviation})
                              </div>
                            ))}
                            {row.profileAvailable && (
                              <Link to={'/seasons/' + seasonId + '/players/' + row.id}>
                                Xem hồ sơ
                              </Link>
                            )}
                          </div>
                        </div>
                      </td>
                      <td>
                        <strong className={css.dashboardLeaderValue}>{row[metric]}</strong>
                      </td>
                      <td>
                        <div className={css.chipRow}>
                          {row.clubContributions.map((c) => (
                            <span key={c.club.id} className={`${css.pill} ${css.pillNeutral}`}>
                              {c.club.name} · {c[metric]} {unit}
                            </span>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );
      }}
    </StatisticsPage>
  );
}
