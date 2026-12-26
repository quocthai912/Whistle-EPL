import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Link, MemoryRouter } from 'react-router';
import { afterEach, expect, test, vi } from 'vitest';
import { FoundationRouter } from '../src/app/router';
import { SessionProvider } from '../src/shared/http/session-context';
const id = (suffix: string) => '00000000-0000-4000-8000-' + suffix.padStart(12, '0');
const season = {
  id: id('1'),
  competitionName: 'Ngoại hạng Anh',
  name: 'Mùa 2027',
  state: 'OPEN',
  startDate: '2027-01-01',
  endDate: '2027-12-31',
};
const a = {
  id: id('2'),
  name: 'CLB Sông Hồng',
  abbreviation: 'SH',
  seasonalRegisteredPlayerCount: 1,
  coach: 'An',
  homeGround: { name: 'Sân nhà' },
  logo: null,
};
const b = { ...a, id: id('3'), name: 'CLB Tây Hồ' };
const representative = {
  fullName: 'Trần An',
  birthDate: '2007-02-03',
  nationality: { code: 'VN', label: 'Việt Nam' },
  position: { code: 'ST', label: 'Tiền đạo' },
};
const alias = {
  ...representative,
  club: b,
  fullName: 'Tú %_',
  playingStart: '2026-01-01T00:00:00.000Z',
  playingEnd: '2026-12-01T00:00:45.123Z',
  registrationCategory: { u21: true },
  shirtNumber: 9,
  status: 'ended',
};
const player = {
  id: id('4'),
  representative,
  portrait: null,
  matchedNameContexts: [alias],
  memberships: [
    alias,
    {
      ...alias,
      ...representative,
      club: a,
      playingStart: alias.playingEnd,
      playingEnd: '2027-02-01T00:00:00.000Z',
      status: 'active',
    },
    {
      ...alias,
      ...representative,
      club: a,
      playingStart: '2027-02-01T00:00:00.000Z',
      playingEnd: null,
      status: 'upcoming',
      registrationCategory: { u21: false },
    },
  ],
  seasonGoals: 4,
  clubContributions: [
    { club: a, goals: 1 },
    { club: b, goals: 2 },
    { club: { id: id('7'), name: 'CLB cũ' }, goals: 1 },
  ],
};
const root = '/seasons/' + season.id;
function mount(path: string, sequence: string[] = [], late?: Promise<void>, clubs = [a, b]) {
  const calls: URL[] = [];
  vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
    const url = new URL(String(input), 'http://localhost');
    const page = Number(url.searchParams.get('page'));
    const players = url.pathname.includes('/players');
    if (players) calls.push(url);
    if (players && url.pathname.includes(season.id)) await late;
    const code = players ? sequence.shift() : undefined;
    if (players && url.pathname.includes(id('99')))
      return Response.json({
        data: [],
        meta: {
          total: 0,
          page: 1,
          pageSize: 20,
          readBasis: 'v1.' + 'b'.repeat(64),
          asOf: '2027-01-01T00:00:00.000Z',
          loadedAt: '2027-01-01T00:00:00.000Z',
        },
        requestId: 'new',
      });
    if (code && code !== 'empty')
      return Response.json(
        { error: { code }, requestId: 'err' },
        { status: code === 'BASIS_CHANGED' ? 409 : code === 'NOT_FOUND' ? 404 : 503 },
      );
    const data = players
      ? page
        ? code === 'empty'
          ? []
          : [player]
        : player
      : url.pathname.endsWith('/clubs')
        ? clubs
        : page
          ? [season]
          : { ...season, id: url.pathname.split('/').at(-1) };
    const loadedAt = '2027-01-01T00:00:00.000Z';
    return Response.json({
      data,
      meta: {
        page,
        pageSize: Number(url.searchParams.get('pageSize') ?? 20),
        total: players ? 21 : 1,
        readBasis: 'v1.' + 'a'.repeat(64),
        loadedAt,
        asOf: loadedAt,
      },
      requestId: 'ok',
    });
  });
  render(
    <MemoryRouter initialEntries={[root + path]}>
      <SessionProvider>
        <FoundationRouter />
        <Link to={'/seasons/' + id('99') + '/players'}>Đổi mùa thử nghiệm</Link>
      </SessionProvider>
    </MemoryRouter>,
  );
  return calls;
}
afterEach(() => vi.unstubAllGlobals());
test('club count opens the un-narrowed season roster, retains both contexts and links to qualified detail', async () => {
  const calls = mount('/clubs');
  fireEvent.click(
    (await screen.findAllByRole('link', { name: /1 cầu thủ đăng ký/ }, { timeout: 12000 }))[0],
  );
  const link = await screen.findByRole('link', { name: 'Xem hồ sơ Trần An' }, { timeout: 12000 });
  expect(calls[0].searchParams.get('clubId')).toBe(a.id);
  expect(calls[0].searchParams.has('q')).toBe(false);
  for (const pattern of [
    /03\/02\/2007/,
    /Tên khớp.*Tú %_/,
    /Bàn thắng cả mùa.*4/,
    /Sắp có hiệu lực/,
    /Không thuộc U21/,
    /Số 9/,
    /07:00:45.123/,
    /Đang có hiệu lực/,
    /CLB Tây Hồ.*2 bàn/,
  ])
    expect(screen.getAllByText(pattern).length).toBeGreaterThan(0);
  expect(document.body.textContent).not.toMatch(/homegrown|đào tạo tại/i);
  expect(screen.getByText(/CLB cũ.*1 bàn/).closest('a')).toBeNull();
  expect(document.querySelectorAll('article a')).toHaveLength(1);
  expect(link.getAttribute('href')).toBe(root + '/players/' + player.id);
  fireEvent.click(link);
  await screen.findByRole('heading', { name: 'Hồ sơ cầu thủ' });
  await waitFor(() => expect(calls.at(-1)?.pathname.endsWith('/players/' + player.id)).toBe(true));
}, 30000);
test('separates insufficient statistics, failed source and no matches on refresh', async () => {
  mount('/players', ['STATISTICS_NOT_READY', 'DEPENDENCY_UNAVAILABLE', 'empty']);
  await screen.findByText(/Chưa đủ dữ liệu để thống kê/, {}, { timeout: 10000 });
  fireEvent.click(screen.getByText('Thử lại'));
  await screen.findByText(/Không thể tải danh sách cầu thủ/);
  fireEvent.click(screen.getByText('Thử lại'));
  await screen.findByText(/Không có cầu thủ phù hợp/);
  expect(screen.queryByText(/Bàn thắng cả mùa/)).toBeNull();
}, 30000);
test('a missing season profile exposes no player links or image', async () => {
  mount('/players/' + player.id, ['NOT_FOUND']);
  await screen.findByText('Không tìm thấy cầu thủ.', {}, { timeout: 10000 });
  expect(screen.queryByText('Trần An')).toBeNull();
  expect(document.querySelector('a[href*="/players/"]')).toBeNull();
  expect(document.querySelector('article img')).toBeNull();
}, 30000);
test('normalizes literal name and preserves the independent club filter through one basis restart', async () => {
  const calls = mount('/players?clubId=' + a.id, ['', '', 'BASIS_CHANGED', '']);
  const input = await screen.findByLabelText('Tên cầu thủ', {}, { timeout: 10000 });
  await screen.findByText('Trần An');
  fireEvent.change(input, { target: { value: '  Tu\u0301  %_ ' } });
  fireEvent.click(screen.getByText('Tìm kiếm'));
  await waitFor(() => expect(calls.at(-1)?.searchParams.get('q')).toBe('Tú %_'));
  fireEvent.click(await screen.findByRole('button', { name: 'Trang sau' }));
  await screen.findByText(/Dữ liệu đã thay đổi/);
  await screen.findByText('Trần An');
  expect(
    calls
      .slice(1)
      .map((u) => ['page', 'q', 'clubId', 'readBasis'].map((k) => u.searchParams.get(k))),
  ).toEqual([
    ['1', 'Tú %_', a.id, null],
    ['2', 'Tú %_', a.id, 'v1.' + 'a'.repeat(64)],
    ['1', 'Tú %_', a.id, null],
  ]);
}, 30000);

test('late player data cannot replace a newly selected season', async () => {
  let release!: () => void;
  const calls = mount(
    '/players',
    [],
    new Promise<void>((resolve) => {
      release = resolve;
    }),
  );
  await waitFor(() => expect(calls.length).toBe(1), { timeout: 10000 });
  fireEvent.click(screen.getByText('Đổi mùa thử nghiệm'));
  await screen.findByText(/Không có cầu thủ phù hợp/, {}, { timeout: 10000 });
  await act(async () => {
    release();
  });
  expect(screen.queryByText('Trần An')).toBeNull();
  expect(document.querySelector('article')).toBeNull();
}, 30000);
test('refreshes approved club choices without discarding the active filters or draft name', async () => {
  const clubs = [a, b];
  const calls = mount('/players?clubId=' + a.id + '&q=An', [], undefined, clubs);
  await screen.findByText('Trần An', {}, { timeout: 10000 });
  const input = screen.getByLabelText('Tên cầu thủ') as HTMLInputElement;
  fireEvent.change(input, { target: { value: 'An mới' } });
  clubs.push({ ...a, id: id('8'), name: 'CLB mới duyệt' });
  fireEvent.click(screen.getByText('Cập nhật danh sách'));
  await waitFor(() => expect(calls).toHaveLength(2));
  expect(calls[1].searchParams.get('clubId')).toBe(a.id);
  expect(calls[1].searchParams.get('q')).toBe('An');
  expect(input.value).toBe('An mới');
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Câu lạc bộ' }));
  expect(await screen.findByText('CLB mới duyệt')).toBeTruthy();
}, 30000);
