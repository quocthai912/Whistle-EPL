import { useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { useSession } from '../../shared/http/use-session';
import { DateOnlyPicker } from '../../shared/DatePickers';
import { parseDisplayDate, formatDisplayDate } from '../../shared/date-format';
import { hcmInputToUtcInstant } from '../../shared/hcm-time';
import { AdminSelect } from '../accounts/AdminSelect';
import { Pagination } from '../accounts/AdminLists';
import { Fixture } from './MatchDetails';
import { loadedTime } from './season-display';

import { usePublicRead } from './use-public-read';
import css from './PublicLookup.module.css';

const sorts = [
  { value: 'roundAsc', label: 'Theo vòng' },
  { value: 'scheduledAsc', label: 'Sớm nhất trước' },
  { value: 'scheduledDesc', label: 'Muộn nhất trước' },
];
function midnight(value: string, end = false) {
  if (!value) return undefined;
  const instant = hcmInputToUtcInstant(value + 'T00:00');
  if (!instant) return 'invalid';
  return new Date(Date.parse(instant) + (end ? 86400000 : 0)).toISOString();
}
import { ClubFilter } from './ClubFilter';
function Filters({
  refreshKey,
  seasonId,
  params,
  apply,
}: {
  seasonId: string;
  refreshKey: number;
  params: URLSearchParams;
  apply: (next: URLSearchParams) => void;
}) {
  const [club, setClub] = useState(params.get('clubId') ?? '');
  const [sort, setSort] = useState(params.get('sort') ?? 'roundAsc');
  const [from, setFrom] = useState(formatDisplayDate(params.get('from') ?? ''));
  const [to, setTo] = useState(formatDisplayDate(params.get('to') ?? ''));
  const [error, setError] = useState(false);
  return (
    <form
      className={css.filters}
      onSubmit={(event) => {
        event.preventDefault();
        const start = parseDisplayDate(from),
          end = parseDisplayDate(to);
        if ((from && !start) || (to && !end) || (start && end && start > end)) {
          setError(true);
          return;
        }
        setError(false);
        const next = new URLSearchParams();
        const round = String(new FormData(event.currentTarget).get('roundNumber') ?? '');
        for (const [key, value] of Object.entries({
          pageSize: params.get('pageSize') ?? '20',
          roundNumber: round,
          clubId: club,
          from: start,
          to: end,
          sort,
        }))
          if (value) next.set(key, value);
        apply(next);
      }}
    >
      <label>
        Vòng
        <input
          name="roundNumber"
          placeholder="Tất cả"
          type="number"
          min="1"
          max="2147483647"
          defaultValue={params.get('roundNumber') ?? ''}
        />
      </label>
      <ClubFilter key={refreshKey} seasonId={seasonId} value={club} onChange={setClub} />
      <label>
        Từ ngày
        <DateOnlyPicker
          label="Từ ngày"
          initialDate={params.get('from')}
          onDateTextChange={setFrom}
        />
      </label>
      <label>
        Đến hết ngày
        <DateOnlyPicker
          label="Đến hết ngày"
          initialDate={params.get('to')}
          onDateTextChange={setTo}
        />
      </label>
      <AdminSelect
        label="Sắp xếp"
        hideLabel={false}
        value={sort}
        options={sorts}
        onChange={setSort}
      />
      <button>Áp dụng</button>
      {error && <span role="alert">Khoảng ngày không hợp lệ.</span>}
    </form>
  );
}
export function ScheduleLookup({ collection }: { collection: 'schedule' | 'matches' }) {
  const { seasonId = '' } = useParams();
  const { client } = useSession();
  const [params, setParams] = useSearchParams();
  const page = Number(params.get('page') ?? 1);
  const filters = new URLSearchParams(params);
  filters.delete('page');
  function change(n: number, replace = false) {
    const next = new URLSearchParams(filters);
    if (n > 1) next.set('page', String(n));
    setParams(next, { replace });
  }
  function refreshMatches() {
    refreshClubs((n) => n + 1);
    retry();
  }
  const sort = params.get('sort') ?? 'roundAsc';
  const [refreshKey, refreshClubs] = useState(0);
  const { response, error, loading, changed, retry } = usePublicRead(
    client,
    {
      collection,
      seasonId,
      query: {
        page,
        pageSize: Number(params.get('pageSize') ?? 20),
        sort: sort as 'roundAsc' | 'scheduledAsc' | 'scheduledDesc',
        roundNumber: params.has('roundNumber') ? Number(params.get('roundNumber')) : undefined,
        clubId: params.get('clubId') ?? undefined,
        scheduledFrom: midnight(params.get('from') ?? ''),
        scheduledBefore: midnight(params.get('to') ?? '', true),
      },
    },
    (n) => change(n, true),
  );
  return (
    <section>
      <h1>{collection === 'schedule' ? 'Lịch thi đấu' : 'Trận đấu và kết quả'}</h1>
      <Filters
        refreshKey={refreshKey}
        key={seasonId + collection + filters}
        seasonId={seasonId}
        params={filters}
        apply={setParams}
      />
      {changed && <p role="status">Dữ liệu đã thay đổi. Đã trở về trang đầu.</p>}
      <div className={css.matchTools}>
        <AdminSelect
          label="Số trận mỗi trang"
          hideLabel={false}
          value={params.get('pageSize') ?? '20'}
          options={['10', '20', '50', '100'].map((value) => ({ value, label: value }))}
          onChange={(value) => {
            const next = new URLSearchParams(filters);
            next.set('pageSize', value);
            setParams(next);
          }}
        />
        <button type="button" onClick={refreshMatches}>
          Cập nhật trận đấu
        </button>
      </div>
      {loading && <p role="status">Đang tải trận đấu…</p>}
      {error && (
        <p role="alert">
          {error.status === 400
            ? 'Bộ lọc không hợp lệ.'
            : error.status === 404
              ? 'Không tìm thấy mùa giải.'
              : 'Không thể tải danh sách trận đấu.'}{' '}
          <button onClick={refreshMatches}>Thử lại</button>
        </p>
      )}
      {response && (
        <>
          <small>Tải lúc {loadedTime(response.meta.loadedAt)} (giờ Việt Nam)</small>
          {!response.data.length && <p>Không có trận đấu phù hợp.</p>}
          {response.data.map((match) => (
            <Fixture key={match.id} match={match} />
          ))}
          <Pagination data={{ items: response.data, ...response.meta }} change={(n) => change(n)} />
        </>
      )}
    </section>
  );
}
