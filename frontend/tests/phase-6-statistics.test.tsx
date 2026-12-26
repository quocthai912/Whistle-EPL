import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, test, vi } from 'vitest';
import { FoundationRouter } from '../src/app/router';
import { SessionProvider } from '../src/shared/http/session-context';

const id = (n: number) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const season = {
  id: id(1),
  competitionName: 'Ngoại hạng Anh',
  name: 'Mùa 2027',
  state: 'OPEN',
  startDate: '2027-01-01',
  endDate: '2027-12-31',
};
const club = { id: id(2), name: 'Sông Hồng', abbreviation: 'SH' };
const root = '/seasons/' + season.id;
function mount(path: string, values: (unknown[] | string | { rows: unknown[]; total: number })[]) {
  const calls: URL[] = [];
  vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
    const url = new URL(String(input), 'http://localhost');
    const page = Number(url.searchParams.get('page'));
    const lookup = /\/(standings|player-statistics)$/.test(url.pathname);
    if (lookup) calls.push(url);
    const value = lookup ? values.shift() : undefined;
    const explicitPage =
      value && typeof value === 'object' && !Array.isArray(value) ? value : undefined;
    const data = lookup ? (explicitPage?.rows ?? value) : page ? [season] : season;
    if (typeof data === 'string')
      return Response.json(
        { error: { code: data }, requestId: 'err' },
        { status: data === 'BASIS_CHANGED' ? 409 : 503 },
      );
    const loadedAt = '2027-01-01T00:00:00.000Z';
    return Response.json({
      data,
      meta: {
        page,
        pageSize: 20,
        total: explicitPage?.total ?? (Array.isArray(data) ? data.length : 1),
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
      </SessionProvider>
    </MemoryRouter>,
  );
  return calls;
}
afterEach(() => vi.unstubAllGlobals());
test('verified zero shows shared rank one and a seasonal club link', async () => {
  mount('/standings', [
    [
      {
        club,
        rank: 1,
        sharedRank: true,
        played: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        goalsFor: 0,
        goalsAgainst: 0,
        goalDifference: 0,
        points: '0',
      },
    ],
  ]);
  expect(
    (await screen.findByRole('link', { name: club.name }, { timeout: 12000 })).getAttribute('href'),
  ).toBe(root + '/clubs/' + club.id);
  expect(screen.getByText(/Đồng hạng 1/)).toBeTruthy();
  expect(screen.getAllByRole('cell', { name: '0' })).toHaveLength(8);
}, 20000);
const player = {
  id: id(3),
  officialDescriptionContexts: [
    { fullName: 'Trần An', club },
    { fullName: 'An Nguyễn', club: { ...club, id: id(4), name: 'Sông Đà' } },
  ],
  clubContributions: [{ club, goals: 2, cleanSheets: 1 }],
  goals: 2,
  cleanSheets: 1,
  profileAvailable: true,
  portrait: null,
};
test('shows official descriptions and equal seasonal totals without granting a statistical profile', async () => {
  mount('/statistics', [
    [
      player,
      {
        ...player,
        id: id(5),
        profileAvailable: false,
        officialDescriptionContexts: [{ fullName: 'Lê Bình', club }],
      },
    ],
  ]);
  await screen.findByText(/Lê Bình/, {}, { timeout: 12000 });
  expect(screen.getByText(/Trần An/)).toBeTruthy();
  expect(screen.getByText(/An Nguyễn/)).toBeTruthy();
  expect(
    screen.getAllByRole('link', { name: /Xem hồ sơ/ }).map((a) => a.getAttribute('href')),
  ).toEqual([root + '/players/' + player.id]);
  expect(screen.getAllByRole('cell', { name: '2' })).toHaveLength(2);
  expect(screen.queryByText(/giải thưởng|vua phá lưới|găng tay vàng/i)).toBeNull();
}, 20000);
test('distinguishes insufficient rules, failed sources and verified empty on retry', async () => {
  mount('/statistics', ['STATISTICS_NOT_READY', 'DEPENDENCY_UNAVAILABLE', []]);
  await screen.findByText(/Chưa đủ dữ liệu/, {}, { timeout: 12000 });
  expect(screen.queryByRole('alert')).toBeNull();
  fireEvent.click(screen.getByText('Thử lại'));
  await screen.findByText('Không thể tải thống kê.');
  expect(screen.queryByText(/Chưa có cầu thủ/)).toBeNull();
  fireEvent.click(screen.getByText('Thử lại'));
  await screen.findByText('Chưa có cầu thủ ghi bàn.');
}, 20000);
test('restarts changed clean sheets at page one without stale names or token', async () => {
  const calls = mount('/statistics?kind=cleanSheets', [
    { rows: [player], total: 21 },
    'BASIS_CHANGED',
    [],
  ]);
  await screen.findByText(/Trần An/, {}, { timeout: 12000 });
  fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }));
  await screen.findByText('Chưa có thủ môn giữ sạch lưới.');
  expect(screen.getByText(/Dữ liệu đã thay đổi/)).toBeTruthy();
  expect(screen.queryByText(/Trần An/)).toBeNull();
  expect(
    calls.map(({ searchParams: p }) => [p.get('kind'), p.get('page'), p.has('readBasis')]),
  ).toEqual([
    ['cleanSheets', '1', false],
    ['cleanSheets', '2', true],
    ['cleanSheets', '1', false],
  ]);
}, 20000);
