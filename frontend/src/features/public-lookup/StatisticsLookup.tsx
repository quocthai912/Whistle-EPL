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
          <div className={table.tableScroll} tabIndex={0}>
            <table aria-label="Thành tích cầu thủ" className={table.table + ' ' + css.achievements}>
              <thead>
                <tr>
                  <th scope="col">Cầu thủ theo biên bản</th>
                  <th scope="col">{keepers ? 'Trận giữ sạch lưới cả mùa' : 'Bàn thắng cả mùa'}</th>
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
                          name={row.officialDescriptionContexts.map((c) => c.fullName).join(' / ')}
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
                      <strong>{row[metric]}</strong>
                    </td>
                    <td>
                      {row.clubContributions.map((c) => (
                        <div key={c.club.id}>
                          {c.club.name} · {c[metric]} {unit}
                        </div>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      }}
    </StatisticsPage>
  );
}
