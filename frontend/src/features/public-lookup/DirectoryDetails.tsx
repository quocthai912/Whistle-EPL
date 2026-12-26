import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { useSession } from '../../shared/http/use-session';
import { AdminIcon } from '../accounts/AdminIcon';
import type { Details } from './public-api';
import { readDetail } from './public-api';
import type { PublicResponse } from './public-model';
import { loadedTime } from './season-display';
import css from './PublicLookup.module.css';

export function DirectoryDetails<K extends 'clubs' | 'players'>({
  collection,
  render,
}: {
  collection: K;
  render: (row: Details[K], seasonId: string) => React.ReactNode;
}) {
  const noun = collection === 'players' ? 'cầu thủ' : 'câu lạc bộ';
  const { seasonId = '', clubId, playerId } = useParams();
  const target = (collection === 'clubs' ? clubId : playerId) ?? '';
  const { client } = useSession();
  const { state } = useLocation();
  const [attempt, retry] = useState(0);
  const key = JSON.stringify([collection, seasonId, target, attempt]);
  const [result, setResult] = useState<{
    key: string;
    response?: PublicResponse<Details[K]>;
    status?: number;
    code?: string;
  }>();

  useEffect(() => {
    const controller = new AbortController();
    void readDetail(client, collection, seasonId, controller.signal, target)
      .then((response) => {
        if (!controller.signal.aborted) setResult({ key, response });
      })
      .catch((error: { status?: number; code?: string }) => {
        if (!controller.signal.aborted) setResult({ key, status: error.status, code: error.code });
      });
    return () => controller.abort();
  }, [key, seasonId, target, client, collection]);

  const root = '/seasons/' + encodeURIComponent(seasonId) + '/' + collection;
  const back =
    typeof state?.back === 'string' && (state.back === root || state.back.startsWith(root + '?'))
      ? state.back
      : root;

  return (
    <section>
      <Link className={css.backLink} to={back}>
        ‹ Danh sách {noun}
      </Link>
      <div className={css.clubHeader}>
        <h1>Hồ sơ {noun}</h1>
        <button type="button" onClick={() => retry((n) => n + 1)}>
          <AdminIcon name="refresh" />
          Làm mới
        </button>
      </div>
      {result?.key !== key ? (
        <div className={css.stateLoading} role="status">
          Đang tải hồ sơ {noun}…
        </div>
      ) : result.response ? (
        <>
          <div className={css.resultsToolbar}>
            <small>Tải lúc {loadedTime(result.response.meta.loadedAt)} (giờ Việt Nam)</small>
          </div>
          {render(result.response.data, seasonId)}
        </>
      ) : result.code === 'STATISTICS_NOT_READY' ? (
        <div className={`${css.stateBanner} ${css.stateWarn}`} role="status">
          <span>Chưa đủ dữ liệu để thống kê bàn thắng.</span>
        </div>
      ) : result.status === 404 ? (
        <div className={css.stateNotFound} role="alert">
          <p>Không tìm thấy {noun}.</p>
        </div>
      ) : result.status === 400 ? (
        <div className={`${css.stateBanner} ${css.stateError}`} role="alert">
          <span>Mã {noun} không hợp lệ.</span>
        </div>
      ) : (
        <div className={`${css.stateBanner} ${css.stateError}`} role="alert">
          <span>Không thể tải hồ sơ {noun}.</span>
          <button type="button" onClick={() => retry((n) => n + 1)}>
            Thử lại
          </button>
        </div>
      )}
    </section>
  );
}
