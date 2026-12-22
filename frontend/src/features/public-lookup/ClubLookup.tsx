import { useState } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router';
import { useSession } from '../../shared/http/use-session';
import { AdminSelect } from '../accounts/AdminSelect';
import { Pagination } from '../accounts/AdminLists';
import { ClubLogo } from '../clubs/ClubLogo';
import type { PublicClub } from './public-model';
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

export function ClubCard({
  club,
  seasonId,
  detail = false,
}: {
  club: PublicClub;
  seasonId: string;
  detail?: boolean;
}) {
  const location = useLocation();
  const encodedSeason = encodeURIComponent(seasonId);
  const playersPath = `/seasons/${encodedSeason}/players?clubId=${encodeURIComponent(club.id)}`;
  const countText = `${club.seasonalRegisteredPlayerCount} cầu thủ đăng ký trong mùa`;
  return (
    <article className={detail ? css.clubDetail : css.clubCard}>
      <div className={css.clubIdentity}>
        <ClubLogo small={!detail} seasonId={seasonId} name={club.name} logo={club.logo} />
        <div>
          <h2>
            {club.name} <small>· {club.abbreviation}</small>
          </h2>
          {!detail && (
            <p className={css.clubMeta}>
              Huấn luyện viên trưởng: <strong>{club.coach}</strong>
              <br />
              Sân nhà: <strong>{club.homeGround.name}</strong>
            </p>
          )}
        </div>
      </div>
      <div className={css.clubActions}>
        {detail ? (
          <>
            <dl className={css.clubStats}>
              <div>
                <dt>Huấn luyện viên trưởng</dt>
                <dd>{club.coach}</dd>
              </div>
              <div>
                <dt>Sân nhà</dt>
                <dd>{club.homeGround.name}</dd>
              </div>
              <div>
                <dt>Cầu thủ đăng ký trong mùa</dt>
                <dd>{countText}</dd>
              </div>
            </dl>
            <small>
              Tổng số cầu thủ khác nhau có đăng ký hợp lệ trong mùa giải này (không phải hạn ngạch
              đội hình hiện tại).
            </small>
            <Link to={playersPath}>Xem danh sách cầu thủ đăng ký trong mùa</Link>
          </>
        ) : (
          <>
            <Link to={playersPath}>{countText}</Link>
            <Link
              aria-label={'Xem hồ sơ ' + club.name}
              state={{ back: location.pathname + location.search }}
              to={`/seasons/${encodedSeason}/clubs/${encodeURIComponent(club.id)}`}
            >
              Xem hồ sơ
            </Link>
          </>
        )}
      </div>
    </article>
  );
}

function ClubFilters({
  params,
  apply,
}: {
  params: URLSearchParams;
  apply: (next: URLSearchParams) => void;
}) {
  const [sort, setSort] = useState(params.get('sort') ?? 'nameAsc');
  const [error, setError] = useState(false);

  return (
    <form
      className={css.clubFilters}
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
          sort,
        })) {
          if (value) next.set(key, value);
        }
        apply(next);
      }}
    >
      <label>
        Tên câu lạc bộ
        <input
          name="q"
          type="search"
          placeholder="Nhập tên câu lạc bộ"
          defaultValue={params.get('q') ?? ''}
        />
      </label>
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

export function ClubLookup() {
  const { seasonId = '' } = useParams();
  const { client } = useSession();
  const [params, setParams] = useSearchParams();
  const page = Number(params.get('page') ?? 1);
  const filters = new URLSearchParams(params);
  filters.delete('page');

  function change(nextPage: number, replace = false) {
    const next = new URLSearchParams(filters);
    if (nextPage > 1) next.set('page', String(nextPage));
    setParams(next, { replace });
  }

  const sort: 'nameAsc' | 'nameDesc' = params.get('sort') === 'nameDesc' ? 'nameDesc' : 'nameAsc';
  const q = params.get('q') ?? undefined;
  const pageSize = Number(params.get('pageSize') ?? 20);

  const { response, error, loading, changed, retry } = usePublicRead(
    client,
    {
      collection: 'clubs',
      seasonId,
      query: {
        page,
        pageSize,
        sort,
        ...(q ? { q } : {}),
      },
    },
    (nextPage) => change(nextPage, true),
  );

  return (
    <section>
      <h1>Câu lạc bộ</h1>
      <ClubFilters
        key={JSON.stringify([seasonId, filters.toString()])}
        params={filters}
        apply={setParams}
      />
      {changed && <p role="status">Dữ liệu đã thay đổi. Đã trở về trang đầu.</p>}
      <div className={css.matchTools}>
        <AdminSelect
          label="Số CLB mỗi trang"
          hideLabel={false}
          value={params.get('pageSize') ?? '20'}
          options={['10', '20', '50', '100'].map((value) => ({ value, label: value }))}
          onChange={(value) => {
            const next = new URLSearchParams(filters);
            next.set('pageSize', value);
            setParams(next);
          }}
        />
        <button type="button" onClick={retry}>
          Cập nhật danh sách
        </button>
      </div>
      {loading && <p role="status">Đang tải danh sách câu lạc bộ…</p>}
      {error && (
        <p role="alert">
          {error.status === 400
            ? 'Bộ lọc không hợp lệ.'
            : error.status === 404
              ? 'Không tìm thấy mùa giải.'
              : 'Không thể tải danh sách câu lạc bộ.'}{' '}
          <button type="button" onClick={retry}>
            Thử lại
          </button>
        </p>
      )}
      {response && (
        <>
          <small>Tải lúc {loadedTime(response.meta.loadedAt)} (giờ Việt Nam)</small>
          {!response.data.length && <p>Không có câu lạc bộ phù hợp.</p>}
          {response.data.map((club) => (
            <ClubCard key={club.id} club={club} seasonId={seasonId} />
          ))}
          <Pagination data={{ items: response.data, ...response.meta }} change={(n) => change(n)} />
        </>
      )}
    </section>
  );
}
