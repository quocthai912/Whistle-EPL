import { useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { useSession } from '../../shared/http/use-session';
import { AdminSelect } from '../accounts/AdminSelect';
import { Pagination } from '../accounts/AdminLists';
import { ClubFilter } from './ClubFilter';
import type { ListResult } from './public-api';
import { loadedTime } from './season-display';
import { usePublicRead } from './use-public-read';
import css from './PublicLookup.module.css';

const sorts = [
  { value: 'nameAsc', label: 'Tên A–Z' },
  { value: 'nameDesc', label: 'Tên Z–A' },
];

function normalizeSearchQuery(raw: string) {
  return raw.normalize('NFC').trim().replace(/\s+/gu, ' ');
}

function DirectoryFilters({
  refreshKey,
  players,
  params,
  apply,
}: {
  refreshKey: number;
  players: boolean;
  params: URLSearchParams;
  apply: (next: URLSearchParams) => void;
}) {
  const { seasonId = '' } = useParams();
  const [clubId, setClub] = useState(params.get('clubId') ?? '');
  const [sort, setSort] = useState(params.get('sort') ?? 'nameAsc');
  const [error, setError] = useState(false);

  return (
    <form
      className={[css.clubFilters, players ? css.playerFilters : ''].join(' ')}
      onSubmit={(event) => {
        event.preventDefault();
        const rawQuery = String(new FormData(event.currentTarget).get('q') ?? '');
        const normalized = normalizeSearchQuery(rawQuery);
        if ([...normalized].length > 200) {
          setError(true);
          return;
        }
        setError(false);
        const next = new URLSearchParams();
        for (const [key, value] of Object.entries({
          pageSize: params.get('pageSize') ?? '20',
          q: normalized,
          ...(players ? { clubId } : {}),
          sort,
        })) {
          if (value) next.set(key, value);
        }
        apply(next);
      }}
    >
      <label>
        {players ? 'Tên cầu thủ' : 'Tên câu lạc bộ'}
        <input
          name="q"
          type="search"
          placeholder={players ? 'Nhập tên cầu thủ' : 'Nhập tên câu lạc bộ'}
          defaultValue={params.get('q') ?? ''}
        />
      </label>
      {players && (
        <ClubFilter
          key={refreshKey}
          source="clubs"
          seasonId={seasonId}
          value={clubId}
          onChange={setClub}
        />
      )}
      <AdminSelect
        label="Sắp xếp"
        hideLabel={false}
        value={sort}
        options={sorts}
        onChange={setSort}
      />
      <button type="submit">Tìm kiếm</button>
      {error && <span role="alert">Từ khóa tìm kiếm tối đa 200 ký tự.</span>}
    </form>
  );
}

export function Directory<K extends 'players' | 'clubs'>({
  collection,
  render,
}: {
  collection: K;
  render: (row: ListResult<K>['data'][number], seasonId: string) => React.ReactNode;
}) {
  const players = collection === 'players';
  const noun = players ? 'cầu thủ' : 'câu lạc bộ';
  const { seasonId = '' } = useParams();
  const { client } = useSession();
  const [params, setParams] = useSearchParams();
  const [refreshKey, refreshClubs] = useState(0);
  const page = Number(params.get('page') ?? 1);
  const filters = new URLSearchParams(params);
  filters.delete('page');

  function change(nextPage: number, replace = false) {
    const next = new URLSearchParams(filters);
    if (nextPage > 1) next.set('page', String(nextPage));
    setParams(next, { replace });
  }

  const sort = params.get('sort') ?? 'nameAsc';
  const q = params.get('q') ?? undefined;
  const pageSize = Number(params.get('pageSize') ?? 20);

  const { response, error, loading, changed, retry } = usePublicRead(
    client,
    {
      collection,
      seasonId,
      query: {
        page,
        pageSize,
        sort: sort as 'nameAsc' | 'nameDesc',
        ...(players && params.has('clubId') ? { clubId: params.get('clubId')! } : {}),
        ...(q ? { q } : {}),
      },
    },
    (nextPage) => change(nextPage, true),
  );

  return (
    <section>
      <h1>{players ? 'Cầu thủ' : 'Câu lạc bộ'}</h1>
      <DirectoryFilters
        refreshKey={refreshKey}
        players={players}
        key={JSON.stringify([seasonId, filters.toString()])}
        params={filters}
        apply={setParams}
      />
      {changed && <p role="status">Dữ liệu đã thay đổi. Đã trở về trang đầu.</p>}
      <div className={css.matchTools}>
        <AdminSelect
          label={players ? 'Số cầu thủ mỗi trang' : 'Số CLB mỗi trang'}
          hideLabel={false}
          value={params.get('pageSize') ?? '20'}
          options={['10', '20', '50', '100'].map((value) => ({ value, label: value }))}
          onChange={(value) => {
            const next = new URLSearchParams(filters);
            next.set('pageSize', value);
            setParams(next);
          }}
        />
        <button
          type="button"
          onClick={() => {
            if (players) refreshClubs((n) => n + 1);
            retry();
          }}
        >
          Cập nhật danh sách
        </button>
      </div>
      {loading && <p role="status">Đang tải danh sách {noun}…</p>}
      {error && (
        <p role={error.code === 'STATISTICS_NOT_READY' ? 'status' : 'alert'}>
          {error.code === 'STATISTICS_NOT_READY'
            ? 'Chưa đủ dữ liệu để thống kê bàn thắng.'
            : error.status === 400
              ? 'Bộ lọc không hợp lệ.'
              : error.status === 404
                ? 'Không tìm thấy mùa giải.'
                : 'Không thể tải danh sách ' + noun + '.'}{' '}
          <button type="button" onClick={retry}>
            Thử lại
          </button>
        </p>
      )}
      {response && (
        <>
          <small>Tải lúc {loadedTime(response.meta.loadedAt)} (giờ Việt Nam)</small>
          {!response.data.length && <p>Không có {noun} phù hợp.</p>}
          {response.data.map((row) => render(row, seasonId))}
          <Pagination data={{ items: response.data, ...response.meta }} change={(n) => change(n)} />
        </>
      )}
    </section>
  );
}
