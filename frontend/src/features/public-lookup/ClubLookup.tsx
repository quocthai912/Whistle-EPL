import { Link, useLocation } from 'react-router';
import { ClubLogo } from '../clubs/ClubLogo';
import type { PublicClub } from './public-model';
import { Directory } from './Directory';
import css from './PublicLookup.module.css';

export function ClubCard({
  club,
  seasonId,
  detail = false,
}: {
  club: PublicClub;
  seasonId: string;
  detail?: boolean;
}) {
  const location = useLocation();
  const encodedSeason = encodeURIComponent(seasonId);
  const playersPath = `/seasons/${encodedSeason}/players?clubId=${encodeURIComponent(club.id)}`;
  const countText = `${club.seasonalRegisteredPlayerCount} cầu thủ đăng ký trong mùa`;
  return (
    <article className={detail ? css.clubDetail : css.clubCard}>
      <div className={css.clubIdentity}>
        <ClubLogo small={!detail} seasonId={seasonId} name={club.name} logo={club.logo} />
        <div>
          <h2>
            <span>{club.name}</span>
            <span className={`${css.pill} ${css.pillNeutral}`}>{club.abbreviation}</span>
          </h2>
          {!detail && (
            <p className={css.clubMeta}>
              HLV trưởng: <strong>{club.coach}</strong>
              <br />
              Sân nhà: <strong>{club.homeGround.name}</strong>
            </p>
          )}
        </div>
      </div>
      {detail ? (
        <>
          <dl className={css.clubStats}>
            <div>
              <dt>Huấn luyện viên trưởng</dt>
              <dd>{club.coach}</dd>
            </div>
            <div>
              <dt>Sân nhà</dt>
              <dd>{club.homeGround.name}</dd>
            </div>
            <div>
              <dt>Cầu thủ đăng ký trong mùa</dt>
              <dd>{club.seasonalRegisteredPlayerCount}</dd>
            </div>
          </dl>
          <div className={css.clubDetailFoot}>
            <small>
              Bao gồm tất cả cầu thủ từng có đăng ký hợp lệ trong mùa (không tính theo giới hạn đội
              hình hiện tại).
            </small>
            <Link className={css.btnTinted} to={playersPath}>
              Xem danh sách cầu thủ đăng ký trong mùa
            </Link>
          </div>
        </>
      ) : (
        <div className={css.clubCardFoot}>
          <Link className={`${css.pill} ${css.pillRank}`} to={playersPath}>
            {countText}
          </Link>
          <Link
            className={css.btnTinted}
            aria-label={'Xem hồ sơ ' + club.name}
            state={{ back: location.pathname + location.search }}
            to={`/seasons/${encodedSeason}/clubs/${encodeURIComponent(club.id)}`}
          >
            Xem hồ sơ
          </Link>
        </div>
      )}
    </article>
  );
}

export function ClubLookup() {
  return (
    <Directory
      collection="clubs"
      gridClass={css.clubGrid}
      render={(club, seasonId) => <ClubCard key={club.id} club={club} seasonId={seasonId} />}
    />
  );
}
