import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { useSession } from '../../shared/http/use-session';
import { AdminIcon } from '../accounts/AdminIcon';
import { Pagination } from '../accounts/AdminLists';
import { usePublicRead } from './use-public-read';
import { loadedTime } from './season-display';
import type { ListResult } from './public-api';
import css from './PublicLookup.module.css';

export function StatisticsPage<K extends 'standings' | 'player-statistics'>({
  collection,
  children,
}: {
  collection: K;
  children: (rows: ListResult<K>['data'], seasonId: string, keepers: boolean) => ReactNode;
}) {
  const { seasonId = '' } = useParams();
  const { client } = useSession();
  const [params, setParams] = useSearchParams();
  const standings = collection === 'standings';
  const kind = standings
    ? undefined
    : ((params.get('kind') ?? 'scorers') as 'scorers' | 'cleanSheets');
  const keepers = kind === 'cleanSheets';
  const baseId = useId();
  const scorersTabId = `${baseId}-tab-scorers`;
  const cleanSheetsTabId = `${baseId}-tab-clean-sheets`;
  const panelId = `${baseId}-panel`;
  const scorersRef = useRef<HTMLButtonElement>(null);
  const cleanSheetsRef = useRef<HTMLButtonElement>(null);
  function selectKind(nextKind: 'scorers' | 'cleanSheets') {
    setParams({ kind: nextKind });
  }
  function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (kind === undefined) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      const next = kind === 'scorers' ? 'cleanSheets' : 'scorers';
      selectKind(next);
      (next === 'scorers' ? scorersRef : cleanSheetsRef).current?.focus();
    } else if (event.key === 'Home') {
      event.preventDefault();
      selectKind('scorers');
      scorersRef.current?.focus();
    } else if (event.key === 'End') {
      event.preventDefault();
      selectKind('cleanSheets');
      cleanSheetsRef.current?.focus();
    }
  }
  function change(page: number, replace = false) {
    const next = new URLSearchParams(params);
    if (page > 1) next.set('page', String(page));
    else next.delete('page');
    setParams(next, { replace });
  }
  const { response, loading, error, retry, changed } = usePublicRead(
    client,
    {
      collection,
      seasonId,
      query: {
        page: Number(params.get('page') ?? 1),
        pageSize: 20,
        sort: standings ? 'rankAsc' : 'totalDesc',
        kind,
      },
    },
    () => change(1, true),
  );
  const panelContent = (
    <>
      {changed && (
        <div className={`${css.stateBanner} ${css.stateInfo}`} role="status">
          <span>Dữ liệu đã thay đổi. Đã trở về trang đầu.</span>
        </div>
      )}
      {loading && (
        <div className={css.stateLoading} role="status">
          Đang tải thống kê…
        </div>
      )}
      {error &&
        (error.code === 'STATISTICS_NOT_READY' ? (
          <div className={`${css.stateBanner} ${css.stateWarn}`} role="status">
            <span>Chưa đủ dữ liệu để tổng hợp thống kê.</span>
          </div>
        ) : (
          <div className={`${css.stateBanner} ${css.stateError}`} role="alert">
            <span>
              {error.status === 404
                ? 'Không tìm thấy mùa giải.'
                : error.status === 400
                  ? 'Bộ lọc không hợp lệ.'
                  : 'Không thể tải thống kê.'}
            </span>
          </div>
        ))}
      {response && (
        <>
          <div className={css.resultsToolbar}>
            <div className={css.resultsMeta}>
              <small>Tải lúc {loadedTime(response.meta.loadedAt)} (giờ Việt Nam)</small>
              {!standings && (
                <small className={css.statMetaNote} style={{ margin: 0 }}>
                  · Tên ghi nhận theo biên bản chính thức
                </small>
              )}
            </div>
          </div>
          {response.data.length ? (
            children(response.data, seasonId, keepers)
          ) : (
            <div className={css.stateEmpty}>
              <p>
                {standings
                  ? 'Chưa có câu lạc bộ trong bảng xếp hạng.'
                  : keepers
                    ? 'Chưa có thủ môn giữ sạch lưới.'
                    : 'Chưa có cầu thủ ghi bàn.'}
              </p>
            </div>
          )}
          <Pagination data={{ items: response.data, ...response.meta }} change={(n) => change(n)} />
        </>
      )}
    </>
  );
  return (
    <section className={css.statistics}>
      <div className={css.pageHead}>
        <h1>{standings ? 'Bảng xếp hạng' : 'Thống kê cầu thủ'}</h1>
        <div className={css.matchToolsCompact}>
          {kind !== undefined && (
            <div className={css.segTabs} role="tablist" aria-label="Loại thống kê">
              <button
                ref={scorersRef}
                id={scorersTabId}
                type="button"
                role="tab"
                aria-selected={kind === 'scorers'}
                aria-controls={panelId}
                tabIndex={kind === 'scorers' ? 0 : -1}
                onClick={() => selectKind('scorers')}
                onKeyDown={onTabKeyDown}
              >
                Ghi bàn
              </button>
              <button
                ref={cleanSheetsRef}
                id={cleanSheetsTabId}
                type="button"
                role="tab"
                aria-selected={kind === 'cleanSheets'}
                aria-controls={panelId}
                tabIndex={kind === 'cleanSheets' ? 0 : -1}
                onClick={() => selectKind('cleanSheets')}
                onKeyDown={onTabKeyDown}
              >
                Giữ sạch lưới
              </button>
            </div>
          )}
          <button type="button" onClick={retry}>
            <AdminIcon name="refresh" />
            {error ? 'Thử lại' : 'Cập nhật danh sách'}
          </button>
        </div>
      </div>

      {kind !== undefined ? (
        <div
          id={panelId}
          role="tabpanel"
          aria-labelledby={keepers ? cleanSheetsTabId : scorersTabId}
        >
          {panelContent}
        </div>
      ) : (
        panelContent
      )}
    </section>
  );
}
