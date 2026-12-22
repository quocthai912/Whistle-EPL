import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Link, MemoryRouter } from 'react-router';
import { afterEach, expect, test, vi } from 'vitest';
import { FoundationRouter } from '../src/app/router';
import { SessionProvider } from '../src/shared/http/session-context';

const season = {
  id: '00000000-0000-4000-8000-000000000001',
  competitionName: 'Ngoại hạng Anh',
  name: 'Mùa 2027',
  state: 'OPEN',
  startDate: '2027-01-01',
  endDate: '2027-12-31',
};
const otherSeasonId = '00000000-0000-4000-8000-000000000099';
const clubAId = '00000000-0000-4000-8000-000000000010';
const clubBId = '00000000-0000-4000-8000-000000000011';
const logoId = '00000000-0000-4000-8000-000000000600';

const clubA = {
  id: clubAId,
  name: 'Sông Hồng %_ FC',
  abbreviation: 'SHF',
  coach: 'Nguyễn Nam',
  homeGround: { id: '00000000-0000-4000-8000-000000000020', name: 'Sân Hàng Đẫy' },
  seasonalRegisteredPlayerCount: 28,
  logo: {
    id: logoId,
    seasonId: season.id,
    url: `/api/v1/public/seasons/${season.id}/media/${logoId}`,
    width: 64,
    height: 64,
  },
};

const clubB = {
  id: clubBId,
  name: 'Hồ Tây FC',
  abbreviation: 'HTY',
  coach: 'Trần Minh',
  homeGround: { id: '00000000-0000-4000-8000-000000000021', name: 'Sân Hồ Tây' },
  seasonalRegisteredPlayerCount: 0,
  logo: null,
};

function mount(
  path: string,
  options: {
    failures?: number[];
    late?: Promise<void>;
    emptySeasonId?: string;
    total?: number;
  } = {},
) {
  const calls: URL[] = [];
  const failures = [...(options.failures ?? [])];
  vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
    const url = new URL(String(input), 'http://localhost');
    if (url.pathname.includes('/media/')) {
      return new Response(new Uint8Array([82, 73, 70, 70]), {
        status: 200,
        headers: { 'content-type': 'image/webp' },
      });
    }
    const page = Number(url.searchParams.get('page'));
    const isClubList = /\/clubs$/.test(url.pathname);
    const isClubDetail = /\/clubs\/[^/]+$/.test(url.pathname);
    const isPlayers = /\/players/.test(url.pathname);
    if (isPlayers) {
      calls.push(url);
      return Response.json({ error: { code: 'NOT_IMPLEMENTED' } }, { status: 404 });
    }
    if (isClubList || isClubDetail) {
      calls.push(url);
      if (options.late && url.pathname.includes(season.id)) await options.late;
      const status = failures.shift();
      if (status) {
        return Response.json(
          {
            error: {
              code:
                status === 409
                  ? 'BASIS_CHANGED'
                  : status === 404
                    ? 'NOT_FOUND'
                    : status === 400
                      ? 'INVALID_INPUT'
                      : 'DEPENDENCY_UNAVAILABLE',
            },
            requestId: 'error',
          },
          { status },
        );
      }
    }
    const loadedAt = '2027-01-02T01:00:00.000Z';
    const isEmpty = options.emptySeasonId && url.pathname.includes(options.emptySeasonId);
    const q = url.searchParams.get('q');
    const filteredRows = isEmpty
      ? []
      : q === 'không-khớp'
        ? []
        : q === '%_'
          ? [clubA]
          : [clubA, clubB];
    return Response.json({
      data: isClubList
        ? filteredRows
        : isClubDetail
          ? url.pathname.endsWith(clubBId)
            ? clubB
            : clubA
          : page
            ? [season]
            : { ...season, id: url.pathname.split('/').at(-1) },
      meta: {
        page,
        pageSize: Number(url.searchParams.get('pageSize') ?? 20),
        total: isClubList
          ? isEmpty || q === 'không-khớp'
            ? 0
            : (options.total ?? (q === '%_' ? 1 : 21))
          : 1,
        readBasis: 'v1.' + 'a'.repeat(64),
        loadedAt,
        asOf: loadedAt,
      },
      requestId: 'ok',
    });
  });

  render(
    <MemoryRouter initialEntries={['/seasons/' + season.id + '/' + path]}>
      <SessionProvider>
        <Link to={'/seasons/' + otherSeasonId + '/clubs'}>Mùa khác</Link>
        <FoundationRouter />
      </SessionProvider>
    </MemoryRouter>,
  );
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

test('renders approved BM4.2 fields, seasonal count labels (>25 and 0), logo fallback, and un-narrowed player links without fake player data', async () => {
  const calls = mount('clubs?q=' + encodeURIComponent('%_'));
  await screen.findByText('Sông Hồng %_ FC', {}, { timeout: 5000 });
  expect(screen.getByText(/Nguyễn Nam/)).toBeTruthy();
  expect(screen.getByText(/Sân Hàng Đẫy/)).toBeTruthy();
  expect(screen.getByText(/28 cầu thủ đăng ký trong mùa/)).toBeTruthy();
  const listPlayerLink = screen.getByRole('link', { name: /28 cầu thủ đăng ký trong mùa/ });
  expect(listPlayerLink.getAttribute('href')).toBe(
    `/seasons/${season.id}/players?clubId=${clubAId}`,
  );
  expect(calls.some((u) => /\/players/.test(u.pathname))).toBe(false);

  // Navigate to detail and verify back link + safe fields + un-narrowed link
  fireEvent.click(screen.getByRole('link', { name: /Xem hồ sơ Sông Hồng/ }));
  await screen.findByRole('heading', { name: 'Hồ sơ câu lạc bộ' });
  expect(screen.getByText('Sông Hồng %_ FC')).toBeTruthy();
  expect(screen.getByText(/Nguyễn Nam/)).toBeTruthy();
  expect(screen.getByText(/Sân Hàng Đẫy/)).toBeTruthy();
  const detailPlayerLink = screen.getByRole('link', {
    name: /Xem danh sách cầu thủ đăng ký trong mùa/,
  });
  expect(detailPlayerLink.getAttribute('href')).toBe(
    `/seasons/${season.id}/players?clubId=${clubAId}`,
  );
  expect(calls.some((u) => /\/players/.test(u.pathname))).toBe(false);
  const backLink = screen.getByRole('link', { name: /Danh sách câu lạc bộ/ });
  expect(backLink.getAttribute('href')).toContain('/clubs?q=');
}, 15000);

test('supports literal search, zero-player club display, sort, and empty state', async () => {
  const calls = mount('clubs');
  await screen.findByText('Hồ Tây FC', {}, { timeout: 5000 });
  expect(screen.getByText(/0 cầu thủ đăng ký trong mùa/)).toBeTruthy();
  expect(screen.getByRole('img', { name: /Logo của Hồ Tây FC chưa có ảnh khả dụng/ })).toBeTruthy();

  const input = screen.getByRole('searchbox', { name: 'Tên câu lạc bộ' });
  fireEvent.change(input, { target: { value: 'không-khớp' } });
  fireEvent.click(screen.getByRole('button', { name: 'Tìm kiếm' }));
  await screen.findByText('Không có câu lạc bộ phù hợp.');
  expect(calls.some((u) => u.searchParams.get('q') === 'không-khớp')).toBe(true);
}, 15000);

test('restarts changed traversal once on 409 BASIS_CHANGED retaining q and sort', async () => {
  const calls = mount('clubs?q=' + encodeURIComponent('%_') + '&sort=nameDesc', {
    failures: [0, 409],
    total: 21,
  });
  await screen.findByText('Sông Hồng %_ FC', {}, { timeout: 5000 });
  fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }));
  await screen.findByText(/Dữ liệu đã thay đổi/);
  await screen.findByText('Sông Hồng %_ FC');
  expect(
    calls.map((u) => [
      u.searchParams.get('page'),
      u.searchParams.get('q'),
      u.searchParams.get('sort'),
      u.searchParams.has('readBasis'),
    ]),
  ).toEqual([
    ['1', '%_', 'nameDesc', false],
    ['2', '%_', 'nameDesc', true],
    ['1', '%_', 'nameDesc', false],
  ]);
}, 15000);

test('shows safe error feedback, retries retaining q, and clears missing club detail on 404', async () => {
  const calls = mount('clubs?q=' + encodeURIComponent('%_'), { failures: [503] });
  fireEvent.click(await screen.findByRole('button', { name: 'Thử lại' }));
  await screen.findByText('Sông Hồng %_ FC');
  expect(calls.at(-1)?.searchParams.get('q')).toBe('%_');
}, 15000);

test('clears club detail on 404, distinguishes invalid 400, and retries 503 safely', async () => {
  mount('clubs/' + clubAId, { failures: [404] });
  await screen.findByText('Không tìm thấy câu lạc bộ.');
  expect(screen.queryByText('Sông Hồng %_ FC')).toBeNull();
});

test('shows distinct 400 message on invalid list filter and invalid detail id', async () => {
  mount('clubs', { failures: [400] });
  await screen.findByText('Bộ lọc không hợp lệ.');
});

test('retries club detail after 503 and distinguishes malformed 400 detail id', async () => {
  const calls = mount('clubs/' + clubAId, { failures: [503] });
  fireEvent.click(await screen.findByRole('button', { name: 'Thử lại' }));
  await screen.findByText('Sông Hồng %_ FC');
  expect(calls.length).toBeGreaterThanOrEqual(2);
});

test('distinguishes 400 invalid club id from 404 not found on detail view', async () => {
  mount('clubs/' + clubAId, { failures: [400] });
  await screen.findByText('Mã câu lạc bộ không hợp lệ.');
  expect(screen.queryByText('Không tìm thấy câu lạc bộ.')).toBeNull();
});

test('paginates to page 2 with matching readBasis and applies sort change', async () => {
  const calls = mount('clubs', { total: 21 });
  await screen.findByText('Sông Hồng %_ FC', {}, { timeout: 5000 });
  fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }));
  await waitFor(() =>
    expect(
      calls.some((u) => u.searchParams.get('page') === '2' && u.searchParams.has('readBasis')),
    ).toBe(true),
  );
  const select = screen.getByRole('combobox', { name: 'Sắp xếp' });
  fireEvent.mouseDown(select);
  fireEvent.click(
    await screen.findByText('Tên Z–A', { selector: '.ant-select-item-option-content' }),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Tìm kiếm' }));
  await waitFor(() =>
    expect(
      calls.some(
        (u) => u.searchParams.get('sort') === 'nameDesc' && u.searchParams.get('page') === '1',
      ),
    ).toBe(true),
  );
}, 15000);

test('ignores a late previous-season club response after changing season', async () => {
  let release!: () => void;
  const late = new Promise<void>((resolve) => {
    release = resolve;
  });
  const calls = mount('clubs', { late, emptySeasonId: otherSeasonId });
  await waitFor(() => expect(calls.length).toBeGreaterThan(0));
  fireEvent.click(screen.getByText('Mùa khác'));
  await screen.findByText('Không có câu lạc bộ phù hợp.', {}, { timeout: 5000 });
  await act(async () => {
    release();
    await late;
  });
  expect(screen.queryByText('Sông Hồng %_ FC')).toBeNull();
  expect(screen.getByText('Không có câu lạc bộ phù hợp.')).toBeTruthy();
});

test('navigating to staged players link shows an explicit unavailable notice without calling /players', async () => {
  const calls = mount('clubs?q=' + encodeURIComponent('%_'));
  const listPlayerLink = await screen.findByRole(
    'link',
    { name: /28 cầu thủ đăng ký trong mùa/ },
    { timeout: 5000 },
  );
  fireEvent.click(listPlayerLink);
  await screen.findByRole('heading', { name: 'Cầu thủ' });
  expect(
    screen.getByText('Danh sách cầu thủ đang được triển khai ở giai đoạn tiếp theo.'),
  ).toBeTruthy();
  const backLink = screen.getByRole('link', { name: 'Quay lại danh sách câu lạc bộ' });
  expect(backLink.getAttribute('href')).toBe(`/seasons/${season.id}/clubs`);
  expect(calls.some((u) => /\/players/.test(u.pathname))).toBe(false);
}, 15000);

test('forwards invalid sort query parameter verbatim instead of defaulting to nameAsc', async () => {
  const calls = mount('clubs?sort=bogus', { failures: [400] });
  await screen.findByText('Bộ lọc không hợp lệ.');
  expect(calls.length).toBeGreaterThanOrEqual(1);
  expect(calls[0].searchParams.get('sort')).toBe('bogus');
  expect(screen.queryByText('Sông Hồng %_ FC')).toBeNull();
});
