import { useEffect, useState } from 'react';
import { Navigate, useNavigate, Outlet, useParams } from 'react-router';
import { HttpClient, type HttpFailure } from '../../shared/http/client';
import { SessionStore } from '../../shared/http/session-store';
import { loadedTime, seasonState } from './season-display';
import { AdminSelect } from '../accounts/AdminSelect';
import { readDetail } from './public-api';
import { usePublicRead } from './use-public-read';
import type { SeasonOverview, PublicResponse } from './public-model';
import css from './PublicLookup.module.css';

function useSeason(client: HttpClient, id: string | undefined) {
  const [attempt, retry] = useState(0);
  const [result, setResult] = useState<{
    id: string;
    attempt: number;
    response?: PublicResponse<SeasonOverview>;
    error?: HttpFailure;
  }>();
  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    const { signal } = controller;
    void readDetail(client, 'season', id, signal)
      .then((response) => {
        if (!signal.aborted) setResult({ id, attempt, response });
      })
      .catch((error: HttpFailure) => {
        if (!signal.aborted) setResult({ id, attempt, error });
      });
    return () => controller.abort();
  }, [client, id, attempt]);
  return {
    ...(result?.id === id && result?.attempt === attempt ? result : undefined),
    refresh: () => retry((n) => n + 1),
  };
}

export function SeasonSelector() {
  const { seasonId } = useParams();
  const navigate = useNavigate();
  const [client] = useState(() => new HttpClient(new SessionStore()));
  const [page, setPage] = useState(1);
  const discovery = usePublicRead(
    client,
    { collection: 'seasons', query: { page, pageSize: 20, sort: 'startDateDesc' } },
    setPage,
  );
  const detail = useSeason(client, seasonId);
  const list = discovery.response;
  if (!seasonId && list?.meta.defaultSeasonId)
    return <Navigate replace to={'/seasons/' + list.meta.defaultSeasonId} />;
  const chosen = detail.response?.data;
  const pages = list ? Math.ceil(list.meta.total / list.meta.pageSize) : 0;
  const options = (list?.data ?? []).map((row) => ({
    value: row.id,
    label: row.name + ' · ' + seasonState(row, list!.meta.asOf),
  }));
  if (chosen && !options.some((o) => o.value === chosen.id))
    options.unshift({
      value: chosen.id,
      label: chosen.name + ' · ' + seasonState(chosen, detail.response!.meta.asOf),
    });
  const missing = detail.error?.status === 404 || detail.error?.status === 400;
  const selectedId =
    chosen?.id ??
    (missing ? '' : (options.find((o) => o.value === seasonId?.toLowerCase())?.value ?? ''));
  return (
    <>
      <section aria-label="Chọn mùa giải" className={css.bar}>
        {discovery.changed && <span role="status">Dữ liệu đã thay đổi. Đã trở về trang đầu.</span>}
        {discovery.loading && <span role="status">Đang tải danh sách mùa giải…</span>}
        {discovery.error && <span role="alert">Không thể tải danh sách mùa giải.</span>}
        {list && list.meta.total === 0 && <span>Chưa có mùa giải.</span>}
        {options.length > 0 && (
          <AdminSelect
            label="Mùa giải"
            hideLabel={false}
            className={css.choice}
            value={selectedId}
            options={options}
            onChange={(id) => navigate('/seasons/' + id)}
          />
        )}
        {pages > 1 && (
          <div className={css.paging}>
            <button disabled={page === 1} onClick={() => setPage(page - 1)}>
              Trang trước
            </button>
            <span>
              Trang {page} / {pages}
            </span>
            <button disabled={page === pages} onClick={() => setPage(page + 1)}>
              Trang sau
            </button>
          </div>
        )}
        <button
          onClick={() => {
            discovery.retry();
            detail.refresh();
          }}
        >
          {discovery.error || detail.error ? 'Thử lại' : 'Làm mới'}
        </button>
        {list && <small>Danh sách tải lúc {loadedTime(list.meta.loadedAt)} (giờ Việt Nam)</small>}
      </section>
      {missing ? (
        <p role="alert">
          Không tìm thấy mùa giải. <button onClick={() => navigate('/')}>Về mùa mặc định</button>
        </p>
      ) : detail.error ? (
        <>
          <p role="alert">Không thể tải thông tin mùa giải.</p>
          <Outlet context={undefined} />
        </>
      ) : seasonId && !chosen ? (
        <p role="status">Đang tải mùa giải…</p>
      ) : chosen ? (
        <Outlet context={detail.response} />
      ) : null}
    </>
  );
}
