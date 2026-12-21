import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { useSession } from '../../shared/http/use-session';
import { ClubLogo } from '../clubs/ClubLogo';
import type { PublicMatch, PublicResponse } from './public-model';
import { readDetail } from './public-api';
import { loadedTime } from './season-display';
import css from './PublicLookup.module.css';

const statuses = {
  NOT_STARTED: 'Chưa bắt đầu',
  POSTPONED: 'Đã hoãn',
  IN_PROGRESS: 'Đang diễn ra',
  ENDED: 'Đã kết thúc',
};
export function Fixture({ match, detail = false }: { match: PublicMatch; detail?: boolean }) {
  const { seasonId } = useParams();
  const location = useLocation();
  const { officialResult: score, previousSchedule: prior } = match;
  function team(club: PublicMatch['homeClub']) {
    return (
      <span className={css.team}>
        <ClubLogo small seasonId={seasonId} name={club.name} logo={club.logo} />
        {club.name}
      </span>
    );
  }
  return (
    <article className={css.fixture}>
      <div>
        <small>Vòng {match.roundNumber}</small>
        <strong>{statuses[match.state]}</strong>
      </div>
      <div>
        {team(match.homeClub)}
        {team(match.awayClub)}
      </div>
      <div>
        {match.scheduledAt ? (
          <>
            <strong>{loadedTime(match.scheduledAt)}</strong>
            {match.stadium?.name}
          </>
        ) : (
          'Chưa có lịch mới'
        )}
        {prior && (
          <small>
            Lịch cũ · {loadedTime(prior.scheduledAt)} · {prior.stadium.name}
          </small>
        )}
      </div>
      <div>
        {score ? (
          <>
            <strong>
              Chính thức · {score.homeScore} – {score.awayScore}
            </strong>
            {detail && (
              <small>
                Bắt đầu thực tế · {loadedTime(score.actualKickoff)}
                <br />
                Kết thúc thực tế · {loadedTime(score.actualEnd)}
              </small>
            )}
          </>
        ) : (
          <span>Chưa có kết quả chính thức</span>
        )}
        {!detail && (
          <Link
            aria-label={'Chi tiết ' + match.homeClub.name + ' gặp ' + match.awayClub.name}
            state={{ back: location.pathname + location.search }}
            to={'/seasons/' + seasonId + '/matches/' + match.id}
          >
            Chi tiết
          </Link>
        )}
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
      <Link to={back}>‹ Danh sách trận đấu</Link>
      <h1>Chi tiết trận đấu</h1>
      {result?.key !== key ? (
        <p role="status">Đang tải trận đấu…</p>
      ) : result.response ? (
        <>
          <small>Tải lúc {loadedTime(result.response.meta.loadedAt)} (giờ Việt Nam)</small>
          <Fixture match={result.response.data} detail />
        </>
      ) : result.status === 404 || result.status === 400 ? (
        <p role="alert">Không tìm thấy trận đấu.</p>
      ) : (
        <p role="alert">
          Không thể tải trận đấu. <button onClick={() => retry((n) => n + 1)}>Thử lại</button>
        </p>
      )}
    </section>
  );
}
