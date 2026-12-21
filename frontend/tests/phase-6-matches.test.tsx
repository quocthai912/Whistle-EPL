import { act, waitFor, render, screen, fireEvent } from '@testing-library/react';
import { Link, MemoryRouter } from 'react-router';
import { expect, test, vi, afterEach } from 'vitest';
import { FoundationRouter } from '../src/app/router';
import { SessionProvider } from '../src/shared/http/session-context';
const season = {
  id: '00000000-0000-4000-8000-000000000001',
  name: 'Mùa 2027',
  state: 'OPEN',
  startDate: '2027-01-01',
  endDate: '2027-12-31',
};
const match = {
  id: '00000000-0000-4000-8000-000000000002',
  roundNumber: 2,
  homeClub: { id: '00000000-0000-4000-8000-000000000003', name: 'Hoa Mai', logo: null },
  awayClub: { id: '00000000-0000-4000-8000-000000000004', name: 'Sông Hồng', logo: null },
  state: 'POSTPONED',
  scheduledAt: null,
  stadium: null,
  previousSchedule: { scheduledAt: '2027-01-01T17:00:00.000Z', stadium: { name: 'Sân cũ' } },
  officialResult: null,
};
function mount(
  path: string,
  failures: number[] = [],
  late?: Promise<void>,
  published = () => true,
) {
  const calls: URL[] = [];
  vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
    const url = new URL(String(input), 'http://localhost');
    const page = Number(url.searchParams.get('page'));
    const list = /\/(matches|schedule)$/.test(url.pathname);
    const detail = url.pathname.endsWith(match.id);
    if ((list && url.searchParams.get('pageSize') !== '100') || detail) {
      calls.push(url);
      if (late && url.pathname.includes(season.id)) await late;
      const status = failures.shift();
      if (status)
        return Response.json(
          {
            error: {
              code:
                status === 409
                  ? 'BASIS_CHANGED'
                  : status === 404
                    ? 'NOT_FOUND'
                    : 'DEPENDENCY_UNAVAILABLE',
            },
            requestId: 'error',
          },
          { status },
        );
    }
    const loadedAt = '2027-01-02T01:00:00.000Z';
    return Response.json({
      data: list
        ? !published() || url.searchParams.get('roundNumber') === '99'
          ? []
          : [match]
        : detail
          ? {
              ...match,
              state: 'ENDED',
              officialResult: {
                homeScore: 2,
                awayScore: 1,
                actualKickoff: loadedAt,
                actualEnd: '2027-01-02T03:00:00.000Z',
              },
            }
          : page
            ? [season]
            : { ...season, id: url.pathname.split('/').at(-1) },
      meta: {
        page,
        pageSize: 20,
        total:
          (list && !published()) || url.searchParams.get('roundNumber') === '99'
            ? 0
            : list
              ? 21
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
        <Link to={'/seasons/' + match.homeClub.id + '/matches?roundNumber=99'}>Mùa khác</Link>
        <FoundationRouter />
      </SessionProvider>
    </MemoryRouter>,
  );
  return calls;
}
afterEach(() => vi.unstubAllGlobals());
test('keeps previous timing historical and uses inclusive Vietnam days', async () => {
  const calls = mount('schedule?from=2027-01-02&to=2027-01-02');
  await screen.findByText('Đã hoãn', {}, { timeout: 5000 });
  expect(screen.getByText(/Lịch cũ.*Sân cũ/)).toBeTruthy();
  expect(screen.getByText('Chưa có kết quả chính thức')).toBeTruthy();
  expect(
    calls.some(
      (u) =>
        u.searchParams.get('scheduledFrom') === '2027-01-01T17:00:00.000Z' &&
        u.searchParams.get('scheduledBefore') === '2027-01-02T17:00:00.000Z',
    ),
  ).toBe(true);
  fireEvent.click(screen.getByText('Chi tiết'));
  await screen.findByText(/2 – 1/);
  expect(calls.at(-1)?.searchParams.get('seasonId')).toBe(season.id);
}, 15000);
test('restarts changed traversal once with the same filters', async () => {
  const calls = mount('matches?roundNumber=2', [0, 409]);
  await screen.findByText('Đã hoãn', {}, { timeout: 5000 });
  fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }));
  await screen.findByText(/Dữ liệu đã thay đổi/);
  await screen.findByText('Đã hoãn');
  expect(
    calls
      .filter((u) => u.searchParams.has('roundNumber'))
      .map((u) => [u.searchParams.get('page'), u.searchParams.has('readBasis')]),
  ).toEqual([
    ['1', false],
    ['2', true],
    ['1', false],
  ]);
}, 15000);
test('retries failures and retains round', async () => {
  const calls = mount('schedule?roundNumber=2', [503]);
  fireEvent.click(await screen.findByText('Thử lại'));
  await screen.findByText('Đã hoãn');
  expect(calls.at(-1)?.searchParams.get('roundNumber')).toBe('2');
});
test('clears missing details', async () => {
  mount('matches/' + match.id, [404]);
  await screen.findByText('Không tìm thấy trận đấu.');
  expect(screen.queryByText(/2 – 1/)).toBeNull();
});
test('a late previous season cannot replace the new empty result', async () => {
  let release!: () => void;
  const late = new Promise<void>((resolve) => {
    release = resolve;
  });
  const calls = mount('matches', [], late);
  await waitFor(() => expect(calls.length).toBeGreaterThan(0));
  fireEvent.click(screen.getByText('Mùa khác'));
  await screen.findByText('Không có trận đấu phù hợp.', {}, { timeout: 5000 });
  await act(async () => {
    release();
    await late;
  });
  expect(screen.queryByText('Đã hoãn')).toBeNull();
  expect(screen.getByText('Không có trận đấu phù hợp.')).toBeTruthy();
});
test('refresh populates club choices after publication without resetting the draft round', async () => {
  let ready = false;
  mount('schedule', [], undefined, () => ready);
  await screen.findByText('Không có trận đấu phù hợp.', {}, { timeout: 5000 });
  const round = screen.getByRole('spinbutton');
  fireEvent.change(round, { target: { value: '2' } });
  ready = true;
  fireEvent.click(screen.getByText('Cập nhật trận đấu'));
  await screen.findByText('Đã hoãn');
  expect(screen.getByRole('spinbutton')).toHaveProperty('value', '2');
  const select = screen.getByRole('combobox', { name: 'Câu lạc bộ' });
  fireEvent.mouseDown(select);
  await screen.findByText(
    'Hoa Mai',
    { selector: '.ant-select-item-option-content' },
    { timeout: 5000 },
  );
}, 15000);
