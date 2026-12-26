import { type ReactNode, useEffect, useState } from 'react';
import { Navigate, useNavigate, Outlet, useParams } from 'react-router';
import { HttpClient, type HttpFailure } from '../../shared/http/client';
import { SessionStore } from '../../shared/http/session-store';
import { loadedTime, seasonState } from './season-display';
import { AdminIcon } from '../accounts/AdminIcon';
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

export function SeasonSelector({ nav }: { nav?: ReactNode }) {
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
  const selectOptions =
    missing && options.length > 0
      ? [{ value: '', label: 'Chọn mùa giải khác', disabled: true }, ...options]
      : options;
  const selectedId =
    chosen?.id ??
    (missing ? '' : (options.find((o) => o.value === seasonId?.toLowerCase())?.value ?? ''));

  const hasAlerts =
    discovery.changed || discovery.loading || discovery.error || (list && list.meta.total === 0);

  return (
    <>
      <div className={css.navStrip}>
        <div className={css.navStripInner}>
          {nav ?? <div />}
          <section aria-label="Chọn mùa giải" className={css.seasonBar}>
            {selectOptions.length > 0 && (
              <AdminSelect
                label="Mùa giải"
                hideLabel
                className={css.seasonSelectWrap}
                value={selectedId}
                options={selectOptions}
                onChange={(id) => {
                  if (id) navigate('/seasons/' + id);
                }}
              />
            )}
            {pages > 1 && (
              <div className={css.seasonPaging}>
                <button
                  type="button"
                  className={css.seasonIconBtn}
                  disabled={page === 1}
                  onClick={() => setPage(page - 1)}
                >
                  <span aria-hidden="true">‹</span>
                  <span className={css.pagerLabel}>Trang trước</span>
                </button>
                <span>
                  Trang {page} / {pages}
                </span>
                <button
                  type="button"
                  className={css.seasonIconBtn}
                  disabled={page === pages}
                  onClick={() => setPage(page + 1)}
                >
                  <span className={css.pagerLabel}>Trang sau</span>
                  <span aria-hidden="true">›</span>
                </button>
              </div>
            )}
            <button
              type="button"
              className={css.seasonIconBtn}
              title={discovery.error || detail.error ? 'Thử lại' : 'Làm mới danh sách mùa giải'}
              onClick={() => {
                discovery.retry();
                detail.refresh();
              }}
            >
              <AdminIcon name="refresh" />
              <span className={css.srOnly}>
                {discovery.error || detail.error ? 'Thử lại' : 'Làm mới'}
              </span>
            </button>
          </section>
        </div>
      </div>

      {hasAlerts && (
        <div className={css.seasonMetaAlerts}>
          {discovery.changed && (
            <div className={`${css.stateBanner} ${css.stateInfo}`} role="status">
              <span>Dữ liệu đã thay đổi. Đã trở về trang đầu.</span>
            </div>
          )}
          {discovery.loading && (
            <div className={css.stateLoading} role="status">
              Đang tải danh sách mùa giải…
            </div>
          )}
          {discovery.error && (
            <div className={`${css.stateBanner} ${css.stateError}`} role="alert">
              <span>Không thể tải danh sách mùa giải.</span>
            </div>
          )}
          {list && list.meta.total === 0 && <div className={css.stateEmpty}>Chưa có mùa giải.</div>}
        </div>
      )}

      {list && (
        <div className={css.seasonMetaStrip}>
          <small>Danh sách tải lúc {loadedTime(list.meta.loadedAt)} (giờ Việt Nam)</small>
        </div>
      )}

      <main id="main-content" className={css.lookup}>
        {missing ? (
          <div className={css.stateNotFound} role="alert">
            <p>Không tìm thấy mùa giải.</p>
            <button type="button" className={css.btnPrimary} onClick={() => navigate('/')}>
              Về mùa mặc định
            </button>
          </div>
        ) : detail.error ? (
          <>
            <div className={`${css.stateBanner} ${css.stateError}`} role="alert">
              <span>Không thể tải thông tin mùa giải.</span>
              <button type="button" onClick={() => detail.refresh()}>
                Thử lại
              </button>
            </div>
            <Outlet context={undefined} />
          </>
        ) : seasonId && !chosen ? (
          <div className={css.stateLoading} role="status">
            Đang tải mùa giải…
          </div>
        ) : chosen ? (
          <Outlet context={detail.response} />
        ) : null}
      </main>
    </>
  );
}
