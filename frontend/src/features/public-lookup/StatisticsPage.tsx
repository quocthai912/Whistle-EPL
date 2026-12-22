import type { ReactNode } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { useSession } from '../../shared/http/use-session';
import { Pagination } from '../accounts/AdminLists';
import { AdminSelect } from '../accounts/AdminSelect';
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
  return (
    <section className={css.statistics}>
      <h1>{standings ? 'Bảng xếp hạng' : 'Thống kê cầu thủ'}</h1>
      <div className={css.matchTools}>
        {kind !== undefined && (
          <AdminSelect
            label="Thành tích"
            hideLabel={false}
            value={kind}
            options={[
              { value: 'scorers', label: 'Ghi bàn' },
              { value: 'cleanSheets', label: 'Giữ sạch lưới' },
            ]}
            onChange={(value) => setParams({ kind: value })}
          />
        )}
        <button type="button" onClick={retry}>
          {error ? 'Thử lại' : 'Cập nhật danh sách'}
        </button>
      </div>
      {changed && <p role="status">Dữ liệu đã thay đổi. Đã trở về trang đầu.</p>}
      {loading && <p role="status">Đang tải thống kê…</p>}
      {error &&
        (error.code === 'STATISTICS_NOT_READY' ? (
          <p role="status">Chưa đủ dữ liệu để tổng hợp thống kê.</p>
        ) : (
          <p role="alert">
            {error.status === 404
              ? 'Không tìm thấy mùa giải.'
              : error.status === 400
                ? 'Bộ lọc không hợp lệ.'
                : 'Không thể tải thống kê.'}
          </p>
        ))}
      {response && (
        <>
          <small>Tải lúc {loadedTime(response.meta.loadedAt)} (giờ Việt Nam)</small>
          {response.data.length ? (
            children(response.data, seasonId, keepers)
          ) : (
            <p>
              {standings
                ? 'Chưa có câu lạc bộ trong bảng xếp hạng.'
                : keepers
                  ? 'Chưa có thủ môn giữ sạch lưới.'
                  : 'Chưa có cầu thủ ghi bàn.'}
            </p>
          )}
          <Pagination data={{ items: response.data, ...response.meta }} change={(n) => change(n)} />
        </>
      )}
    </section>
  );
}
