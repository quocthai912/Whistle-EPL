import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { useSession } from '../../shared/http/use-session';
import { AdminIcon } from '../accounts/AdminIcon';
import { ClubLogo } from '../clubs/ClubLogo';
import type { PublicMatch, PublicResponse } from './public-model';
import { readDetail } from './public-api';
import { loadedTime } from './season-display';
import css from './PublicLookup.module.css';

const statuses = {
  NOT_STARTED: { label: 'Chưa bắt đầu', className: css.pillNeutral },
  POSTPONED: { label: 'Đã hoãn', className: css.pillWarn },
  IN_PROGRESS: { label: 'Đang diễn ra', className: css.pillLive },
  ENDED: { label: 'Đã kết thúc', className: css.pillOk },
} as const;

export function Fixture({ match, detail = false }: { match: PublicMatch; detail?: boolean }) {
  const { seasonId } = useParams();
  const location = useLocation();
  const { officialResult: score, previousSchedule: prior } = match;
  const st = statuses[match.state];
  const shortClock = match.scheduledAt ? loadedTime(match.scheduledAt).slice(11, 16) : null;

  function team(club: PublicMatch['homeClub'], away = false) {
    return (
      <span className={`${css.team} ${away ? css.teamAway : ''}`}>
        <ClubLogo small seasonId={seasonId} name={club.name} logo={club.logo} />
        {club.name}
      </span>
    );
  }

  if (detail) {
    return (
      <>
        <section className={css.mcHero} aria-label="Tóm tắt trận đấu">
          <div className={css.mcBadges}>
            <span className={`${css.pill} ${css.pillNeutral}`}>Vòng {match.roundNumber}</span>
            <span className={`${css.pill} ${css.pillDot} ${st.className}`}>{st.label}</span>
          </div>
          <div className={css.mcBoard}>
            <div className={css.mcTeam}>
              <ClubLogo seasonId={seasonId} name={match.homeClub.name} logo={match.homeClub.logo} />
              <strong>{match.homeClub.name}</strong>
              <small>Chủ nhà</small>
            </div>
            <div className={css.mcScoreBox}>
              {score ? (
                <strong className={css.mcScore}>
                  <span className={css.mcScoreLabel}>
                    Chính thức<span className={css.srOnly}> ·</span>{' '}
                  </span>
                  {score.homeScore} – {score.awayScore}
                </strong>
              ) : (
                <>
                  <span className={css.mcTime}>
                    {shortClock ?? (match.state === 'POSTPONED' ? 'Hoãn' : 'Chưa đá')}
                  </span>
                  <small>Chưa có kết quả chính thức</small>
                </>
              )}
            </div>
            <div className={css.mcTeam}>
              <ClubLogo seasonId={seasonId} name={match.awayClub.name} logo={match.awayClub.logo} />
              <strong>{match.awayClub.name}</strong>
              <small>Đội khách</small>
            </div>
          </div>
          <p className={css.mcSubtitle}>
            {match.scheduledAt
              ? `${loadedTime(match.scheduledAt)} (giờ Việt Nam) · ${match.stadium?.name ?? 'Chưa có sân thi đấu'}`
              : 'Chưa có lịch mới'}
          </p>
        </section>

        <div className={css.mcGrid}>
          <article className={css.mcCard}>
            <h2>Thông tin lịch thi đấu</h2>
            <dl className={css.kvList}>
              <div>
                <dt>Vòng đấu</dt>
                <dd>Vòng {match.roundNumber}</dd>
              </div>
              <div>
                <dt>Giờ thi đấu đã duyệt</dt>
                <dd>{match.scheduledAt ? loadedTime(match.scheduledAt) : 'Chưa có lịch mới'}</dd>
              </div>
              <div>
                <dt>Sân vận động</dt>
                <dd>{match.stadium?.name ?? 'Chưa có sân thi đấu'}</dd>
              </div>
              <div>
                <dt>Trạng thái</dt>
                <dd>{st.label}</dd>
              </div>
            </dl>
          </article>

          <article className={css.mcCard}>
            <h2>Kết quả chính thức</h2>
            {score ? (
              <dl className={css.kvList}>
                <div>
                  <dt>Xác nhận kết quả</dt>
                  <dd>Chính thức</dd>
                </div>
                <div>
                  <dt>Bắt đầu thực tế</dt>
                  <dd>{loadedTime(score.actualKickoff)}</dd>
                </div>
                <div>
                  <dt>Kết thúc thực tế</dt>
                  <dd>{loadedTime(score.actualEnd)}</dd>
                </div>
              </dl>
            ) : (
              <p className={css.dashboardMuted}>Chưa có kết quả chính thức.</p>
            )}
          </article>

          {prior && (
            <article className={`${css.mcCard} ${css.mcCardHist}`}>
              <h2>Lịch cũ</h2>
              <p>
                Lịch thi đấu trước đây: <strong>{loadedTime(prior.scheduledAt)}</strong> tại{' '}
                <strong>{prior.stadium.name}</strong>. Thông tin này chỉ mang tính lịch sử và không
                thay thế lịch hiện tại.
              </p>
            </article>
          )}
        </div>
      </>
    );
  }

  return (
    <article className={css.fixture}>
      <div className={css.fixtureStatus}>
        <small>Vòng {match.roundNumber}</small>
        <span className={`${css.pill} ${css.pillDot} ${st.className}`}>{st.label}</span>
      </div>
      <div className={css.fixturePairing}>
        {team(match.homeClub)}
        {score ? (
          <strong className={css.fixtureScore}>
            {score.homeScore} – {score.awayScore}
          </strong>
        ) : (
          <span className={css.fixtureVs}>
            {shortClock ?? (match.state === 'POSTPONED' ? 'Hoãn' : '–')}
          </span>
        )}
        {team(match.awayClub, true)}
      </div>
      <div className={css.fixtureVenue}>
        {match.scheduledAt ? (
          <>
            <strong>{loadedTime(match.scheduledAt)}</strong>
            <small>{match.stadium?.name ?? 'Chưa có sân thi đấu'}</small>
          </>
        ) : (
          <strong>Chưa có lịch mới</strong>
        )}
        {prior && (
          <small className={css.histBadge}>
            Lịch cũ · {loadedTime(prior.scheduledAt)} · {prior.stadium.name}
          </small>
        )}
      </div>
      <div className={css.fixtureResultCol}>
        {score ? (
          <span className={css.fixtureOfficialScore}>
            Chính thức · {score.homeScore} – {score.awayScore}
          </span>
        ) : (
          <span className={css.fixtureResultLabel}>Chưa có kết quả chính thức</span>
        )}
        <Link
          className={css.btnTinted}
          aria-label={'Chi tiết ' + match.homeClub.name + ' gặp ' + match.awayClub.name}
          state={{ back: location.pathname + location.search }}
          to={'/seasons/' + seasonId + '/matches/' + match.id}
        >
          Chi tiết
        </Link>
      </div>
    </article>
  );
}

export function MatchDetails() {
  const { seasonId = '', matchId = '' } = useParams();
  const { client } = useSession();
  const { state } = useLocation();
  const [attempt, retry] = useState(0);
  const key = JSON.stringify([seasonId, matchId, attempt]);
  const [result, setResult] = useState<{
    key: string;
    response?: PublicResponse<PublicMatch>;
    status?: number;
  }>();
  useEffect(() => {
    const controller = new AbortController();
    void readDetail(client, 'matches', seasonId, controller.signal, matchId)
      .then((response) => {
        if (!controller.signal.aborted) setResult({ key, response });
      })
      .catch((error) => {
        if (!controller.signal.aborted) setResult({ key, status: error.status });
      });
    return () => controller.abort();
  }, [key, seasonId, matchId, client]);
  const root = '/seasons/' + seasonId + '/';
  const back =
    typeof state?.back === 'string' && state.back.startsWith(root) ? state.back : root + 'matches';
  return (
    <section>
      <Link className={css.backLink} to={back}>
        ‹ Danh sách trận đấu
      </Link>
      <div className={css.pageHead}>
        <h1>Chi tiết trận đấu</h1>
        <button type="button" onClick={() => retry((n) => n + 1)}>
          <AdminIcon name="refresh" />
          Làm mới
        </button>
      </div>
      {result?.key !== key ? (
        <div className={css.stateLoading} role="status">
          Đang tải trận đấu…
        </div>
      ) : result.response ? (
        <>
          <div className={css.resultsToolbar}>
            <small>Tải lúc {loadedTime(result.response.meta.loadedAt)} (giờ Việt Nam)</small>
          </div>
          <Fixture match={result.response.data} detail />
        </>
      ) : result.status === 404 || result.status === 400 ? (
        <div className={css.stateNotFound} role="alert">
          <p>Không tìm thấy trận đấu.</p>
        </div>
      ) : (
        <div className={`${css.stateBanner} ${css.stateError}`} role="alert">
          <span>Không thể tải trận đấu.</span>
          <button type="button" onClick={() => retry((n) => n + 1)}>
            Thử lại
          </button>
        </div>
      )}
    </section>
  );
}
