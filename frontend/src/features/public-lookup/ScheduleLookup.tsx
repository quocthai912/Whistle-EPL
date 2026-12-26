import { useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { useSession } from '../../shared/http/use-session';
import { DateOnlyPicker } from '../../shared/DatePickers';
import { parseDisplayDate, formatDisplayDate } from '../../shared/date-format';
import { hcmInputToUtcInstant } from '../../shared/hcm-time';
import { AdminIcon } from '../accounts/AdminIcon';
import { AdminSelect } from '../accounts/AdminSelect';
import { Pagination } from '../accounts/AdminLists';
import { ClubFilter } from './ClubFilter';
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

  const hasActiveFilters =
    params.has('roundNumber') ||
    params.has('clubId') ||
    params.has('from') ||
    params.has('to') ||
    (params.has('sort') && params.get('sort') !== 'roundAsc');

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
      <div className={css.filterActions}>
        <button type="submit" className={css.btnPrimary}>
          Áp dụng
        </button>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={() => {
              const next = new URLSearchParams();
              const ps = params.get('pageSize');
              if (ps && ps !== '20') next.set('pageSize', ps);
              apply(next);
            }}
          >
            Xóa lọc
          </button>
        )}
      </div>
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
      <div className={css.pageHead}>
        <h1>{collection === 'schedule' ? 'Lịch thi đấu' : 'Trận đấu và kết quả'}</h1>
        <span className={`${css.pill} ${css.pillNeutral}`}>Giờ Việt Nam (UTC+7)</span>
      </div>
      <Filters
        refreshKey={refreshKey}
        key={seasonId + collection + filters}
        seasonId={seasonId}
        params={filters}
        apply={setParams}
      />
      {changed && (
        <div className={`${css.stateBanner} ${css.stateInfo}`} role="status">
          <span>Dữ liệu đã thay đổi. Đã trở về trang đầu.</span>
        </div>
      )}
      <div className={css.resultsToolbar}>
        <div className={css.resultsMeta}>
          {response && (
            <>
              <span>
                Tổng cộng <strong>{response.meta.total}</strong> trận
              </span>
              <small>· Tải lúc {loadedTime(response.meta.loadedAt)} (giờ Việt Nam)</small>
            </>
          )}
        </div>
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
            <AdminIcon name="refresh" />
            Cập nhật trận đấu
          </button>
        </div>
      </div>
      {loading && (
        <div className={css.stateLoading} role="status">
          Đang tải trận đấu…
        </div>
      )}
      {error && (
        <div className={`${css.stateBanner} ${css.stateError}`} role="alert">
          <span>
            {error.status === 400
              ? 'Bộ lọc không hợp lệ.'
              : error.status === 404
                ? 'Không tìm thấy mùa giải.'
                : 'Không thể tải danh sách trận đấu.'}
          </span>
          <button type="button" onClick={refreshMatches}>
            Thử lại
          </button>
        </div>
      )}
      {response && (
        <>
          {!response.data.length ? (
            <div className={css.stateEmpty}>
              <p>Không có trận đấu phù hợp.</p>
            </div>
          ) : (
            <div className={css.fixtureList}>
              {response.data.map((match) => (
                <Fixture key={match.id} match={match} />
              ))}
            </div>
          )}
          <Pagination data={{ items: response.data, ...response.meta }} change={(n) => change(n)} />
        </>
      )}
    </section>
  );
}
