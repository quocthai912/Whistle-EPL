import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { expect, test, vi, afterEach } from 'vitest';
import { FoundationRouter } from '../src/app/router';

const token = 'v1.' + 'a'.repeat(64);
const loadedAt = '2027-01-01T17:05:00.000Z';
const rows = Array.from({ length: 103 }, (_, i) => ({
  id: '00000000-0000-4000-8000-' + String(i + 1).padStart(12, '0'),
  competitionName: 'Giải ngoại hạng',
  name: 'Mùa ' + (i + 1),
  state: 'CLOSED',
  startDate: '2026-01-01',
  endDate: '2026-10-31',
}));
function mount(path: string, status = 200, empty = false, defaultSeason = () => rows[102].id) {
  const fetcher = vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input), 'http://localhost');
    const page = Number(url.searchParams.get('page'));
    const pageSize = Number(url.searchParams.get('pageSize'));
    const meta = { loadedAt, asOf: loadedAt };
    if (page)
      return Response.json({
        data: empty ? [] : rows.slice((page - 1) * pageSize, page * pageSize),
        meta: {
          ...meta,
          defaultSeasonId: empty ? null : defaultSeason(),
          total: empty ? 0 : 103,
          page,
          pageSize,
          readBasis: token,
        },
        requestId: 'list',
      });
    if (status !== 200)
      return Response.json(
        {
          error: { code: status === 404 ? 'NOT_FOUND' : 'DEPENDENCY_UNAVAILABLE' },
          requestId: 'error',
        },
        { status },
      );
    return Response.json({
      data: {
        ...rows.find((r) => url.pathname.endsWith(r.id)),
        approvedClubCount: 8,
        publishedRoundCount: 3,
        publishedFixtureCount: 12,
        configuredSize: 10,
      },
      meta,
      requestId: 'detail',
    });
  });
  vi.stubGlobal('fetch', fetcher);
  render(
    <MemoryRouter initialEntries={[path]}>
      <FoundationRouter />
    </MemoryRouter>,
  );
  return fetcher;
}
afterEach(() => vi.unstubAllGlobals());
test('returning home resolves the latest server default instead of reusing the previous visit', async () => {
  let current = rows[0].id;
  mount('/seasons/' + current, 200, false, () => current);
  await screen.findByRole('heading', { name: 'Mùa 1' }, { timeout: 5000 });
  await screen.findByText('Trang 1 / 6');
  current = rows[102].id;
  fireEvent.click(screen.getByRole('link', { name: 'Whistle-EPL' }));
  await screen.findByRole('heading', { name: 'Mùa 103' }, { timeout: 3000 });
}, 10000);
test('opens the server default beyond row 100 and keeps the explicit route in navigation', async () => {
  mount('/');
  expect(await screen.findByRole('heading', { name: 'Mùa 103' }, { timeout: 5000 })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Lịch thi đấu' }).getAttribute('href')).toBe(
    '/seasons/' + rows[102].id + '/schedule',
  );
  expect(screen.getByText(/01\/01\/2026/)).toBeTruthy();
  expect(screen.getByText(/Thông tin tải lúc 02\/01\/2027 00:05/)).toBeTruthy();
});
test('traverses all 103 choices independently of URL page and preserves a selected label', async () => {
  const fetcher = mount('/seasons/' + rows[99].id + '?page=4');
  await screen.findByRole('heading', { name: 'Mùa 100' });
  for (let page = 2; page <= 6; page++) {
    fireEvent.click(await screen.findByText('Trang sau'));
    await screen.findByText('Trang ' + page + ' / 6');
    expect(screen.getByText('Mùa 100 · Đã đóng')).toBeTruthy();
  }
  expect(fetcher.mock.calls.at(-1)?.[0]).toContain('page=6&readBasis=' + token);
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Mùa giải' }));
  fireEvent.click(await screen.findByText('Mùa 102 · Đã đóng'));
  await screen.findByRole('heading', { name: 'Mùa 102' });
  expect(screen.getByText('10 CLB')).toBeTruthy();
  expect(screen.getByText('8')).toBeTruthy();
}, 15000);
test('distinguishes empty discovery from errors', async () => {
  mount('/', 200, true);
  await screen.findByText('Chưa có mùa giải.');
  expect(screen.queryByRole('heading')).toBeNull();
});
test.each([404, 503])('does not substitute default or zero counts for %i', async (status) => {
  mount('/seasons/' + rows[0].id, status);
  if (status === 503) await screen.findByText('Mùa 1 · Đã đóng');
  await screen.findByText(
    status === 404 ? /Không tìm thấy mùa giải/ : /Không thể tải thông tin mùa giải/,
  );
  expect(screen.queryByRole('heading')).toBeNull();
  expect(screen.queryByText('0')).toBeNull();
});
