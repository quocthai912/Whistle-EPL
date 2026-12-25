import { Link, useLocation } from 'react-router';
import { formatDisplayDate } from '../../shared/date-format';
import { PlayerPortrait } from '../players/PlayerPortrait';
import type { PlayerSeasonEntry } from './public-model';
import { utcInstantToHcmInput } from '../../shared/hcm-time';
import { Directory } from './Directory';
import css from './PublicLookup.module.css';

const statuses = {
  active: { label: 'Đang có hiệu lực', className: css.pillOk },
  ended: { label: 'Đã kết thúc', className: css.pillNeutral },
  upcoming: { label: 'Sắp có hiệu lực', className: css.pillWarn },
} as const;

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
    <article className={detail ? css.clubDetail : css.playerListCard}>
      <div className={css.playerTop}>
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
        <strong className={`${css.pill} ${css.pillGoal}`}>
          Bàn thắng cả mùa · {player.seasonGoals}
        </strong>
      </div>

      {player.matchedNameContexts.map((m) => (
        <div key={m.club.id + m.playingStart} className={css.aliasBanner}>
          <strong>
            Tên khớp tại {m.club.name} · {m.fullName} ({period(m)})
          </strong>
        </div>
      ))}

      <div className={css.stintGrid}>
        {player.memberships.map((m) => {
          const st = statuses[m.status];
          return (
            <div
              key={m.club.id + m.playingStart}
              className={`${css.stintCard} ${m.status === 'active' ? css.stintCardActive : ''}`}
            >
              <strong>{m.club.name}</strong>
              <div className={css.chipRow}>
                <span className={`${css.pill} ${css.pillNeutral}`}>Số {m.shirtNumber}</span>
                <span
                  className={`${css.pill} ${m.registrationCategory.u21 ? css.pillU21 : css.pillNeutral}`}
                >
                  {m.registrationCategory.u21 ? 'U21' : 'Không thuộc U21'}
                </span>
                <span className={`${css.pill} ${css.pillDot} ${st.className}`}>{st.label}</span>
              </div>
              {(m.fullName !== p.fullName || description(m) !== description(p)) && (
                <small>
                  {m.fullName} · {description(m)}
                </small>
              )}
              <small>{period(m)} (giờ Việt Nam)</small>
            </div>
          );
        })}
      </div>

      {(!detail || player.clubContributions.length > 0) && (
        <div className={css.playerFoot}>
          <div className={css.chipRow}>
            {player.clubContributions.length > 0 && (
              <>
                <small>Tổng theo CLB trong mùa:</small>
                {player.clubContributions.map((c) => (
                  <span key={c.club.id} className={`${css.pill} ${css.pillNeutral}`}>
                    {c.club.name} · {c.goals} bàn
                  </span>
                ))}
              </>
            )}
          </div>
          {!detail && (
            <Link
              className={css.btnTinted}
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
      )}
    </article>
  );
}

export function PlayerLookup() {
  return (
    <Directory
      collection="players"
      gridClass={css.playerList}
      render={(player, seasonId) => (
        <PlayerCard key={player.id} player={player} seasonId={seasonId} />
      )}
    />
  );
}
