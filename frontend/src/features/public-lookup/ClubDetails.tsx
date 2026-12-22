import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { useSession } from '../../shared/http/use-session';
import { ClubCard } from './ClubLookup';
import { readDetail } from './public-api';
import type { PublicClub, PublicResponse } from './public-model';
import { loadedTime } from './season-display';
import css from './PublicLookup.module.css';

export function ClubDetails() {
  const { seasonId = '', clubId = '' } = useParams();
  const { client } = useSession();
  const { state } = useLocation();
  const [attempt, retry] = useState(0);
  const key = JSON.stringify([seasonId, clubId, attempt]);
  const [result, setResult] = useState<{
    key: string;
    response?: PublicResponse<PublicClub>;
    status?: number;
  }>();

  useEffect(() => {
    const controller = new AbortController();
    void readDetail(client, 'clubs', seasonId, controller.signal, clubId)
      .then((response) => {
        if (!controller.signal.aborted) setResult({ key, response });
      })
      .catch((error: { status?: number }) => {
        if (!controller.signal.aborted) setResult({ key, status: error.status });
      });
    return () => controller.abort();
  }, [key, seasonId, clubId, client]);

  const root = '/seasons/' + encodeURIComponent(seasonId) + '/clubs';
  const back =
    typeof state?.back === 'string' && (state.back === root || state.back.startsWith(root + '?'))
      ? state.back
      : root;

  return (
    <section>
      <Link to={back}>‹ Danh sách câu lạc bộ</Link>
      <div className={css.clubHeader}>
        <h1>Hồ sơ câu lạc bộ</h1>
        <button type="button" onClick={() => retry((n) => n + 1)}>
          Làm mới
        </button>
      </div>
      {result?.key !== key ? (
        <p role="status">Đang tải hồ sơ câu lạc bộ…</p>
      ) : result.response ? (
        <>
          <small>Tải lúc {loadedTime(result.response.meta.loadedAt)} (giờ Việt Nam)</small>
          <ClubCard club={result.response.data} seasonId={seasonId} detail />
        </>
      ) : result.status === 404 ? (
        <p role="alert">Không tìm thấy câu lạc bộ.</p>
      ) : result.status === 400 ? (
        <p role="alert">Mã câu lạc bộ không hợp lệ.</p>
      ) : (
        <p role="alert">
          Không thể tải hồ sơ câu lạc bộ.{' '}
          <button type="button" onClick={() => retry((n) => n + 1)}>
            Thử lại
          </button>
        </p>
      )}
    </section>
  );
}
