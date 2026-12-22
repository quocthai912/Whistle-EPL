import { Link, useLocation } from 'react-router';
import { formatDisplayDate } from '../../shared/date-format';
import { PlayerPortrait } from '../players/PlayerPortrait';
import type { PlayerSeasonEntry } from './public-model';
import { utcInstantToHcmInput } from '../../shared/hcm-time';
import { Directory } from './Directory';
import css from './PublicLookup.module.css';

const statuses = { active: 'Đang có hiệu lực', ended: 'Đã kết thúc', upcoming: 'Sắp có hiệu lực' };
function playingTime(value: string) {
  const local = utcInstantToHcmInput(value);
  const time = local
    .slice(11)
    .replace(/:00\.000$/, '')
    .replace(/\.000$/, '');
  return formatDisplayDate(local.slice(0, 10)) + ' ' + time;
}
function period(m: { playingStart: string; playingEnd: string | null }) {
  return (
    playingTime(m.playingStart) +
    (m.playingEnd ? ' đến trước ' + playingTime(m.playingEnd) : ' trở đi')
  );
}
function description(p: PlayerSeasonEntry['representative']) {
  return [formatDisplayDate(p.birthDate), p.nationality.label, p.position.label].join(' · ');
}
export function PlayerCard({
  player,
  seasonId,
  detail = false,
}: {
  player: PlayerSeasonEntry;
  seasonId: string;
  detail?: boolean;
}) {
  const location = useLocation();
  const p = player.representative;
  return (
    <article className={css.clubDetail}>
      <div className={css.clubIdentity}>
        <PlayerPortrait
          portrait={player.portrait}
          seasonId={seasonId}
          name={p.fullName}
          small={!detail}
        />
        <div>
          <h2>{p.fullName}</h2>
          <p className={css.clubMeta}>{description(p)}</p>
        </div>
      </div>
      {player.matchedNameContexts.map((m) => (
        <strong key={m.club.id + m.playingStart}>
          Tên khớp tại {m.club.name} · {m.fullName} ({period(m)})
        </strong>
      ))}
      <div className={css.clubStats}>
        {player.memberships.map((m) => (
          <div key={m.club.id + m.playingStart}>
            <strong>{m.club.name}</strong>
            <p>
              Số {m.shirtNumber} · {m.registrationCategory.u21 ? 'U21' : 'Không thuộc U21'}
            </p>
            {(m.fullName !== p.fullName || description(m) !== description(p)) && (
              <p>
                {m.fullName} · {description(m)}
              </p>
            )}
            <span>{statuses[m.status]}</span>
            <br />
            <small>{period(m)} (giờ Việt Nam)</small>
          </div>
        ))}
      </div>
      <div className={css.clubActions}>
        <strong>Bàn thắng cả mùa · {player.seasonGoals}</strong>
        {player.clubContributions.length > 0 && (
          <>
            <span>Tổng theo CLB trong mùa</span>
            {player.clubContributions.map((c) => (
              <span key={c.club.id}>
                {c.club.name} · {c.goals} bàn
              </span>
            ))}
          </>
        )}
        {!detail && (
          <Link
            aria-label={'Xem hồ sơ ' + p.fullName}
            state={{ back: location.pathname + location.search }}
            to={
              '/seasons/' +
              encodeURIComponent(seasonId) +
              '/players/' +
              encodeURIComponent(player.id)
            }
          >
            Xem hồ sơ
          </Link>
        )}
      </div>
    </article>
  );
}
export function PlayerLookup() {
  return (
    <Directory
      collection="players"
      render={(player, seasonId) => (
        <PlayerCard key={player.id} player={player} seasonId={seasonId} />
      )}
    />
  );
}
