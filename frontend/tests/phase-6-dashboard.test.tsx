import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useNavigate } from 'react-router';
import { afterEach, expect, test, vi } from 'vitest';
import { FoundationRouter } from '../src/app/router';
import { SessionProvider } from '../src/shared/http/session-context';
import { useSession } from '../src/shared/http/use-session';
import type {
  PublicBlock,
  PublicDashboard,
  PublicReadMeta,
} from '../src/features/public-lookup/public-model';

const id = (n: number) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const SEASON_A = id(1);
const SEASON_B = id(2);
const CLUB_IDS = Array.from({ length: 8 }, (_, i) => id(150 + i));
const clubLabel = (i: number) => ({
  id: CLUB_IDS[i],
  name: `CLB ${String.fromCharCode(65 + i)}`,
  abbreviation: String.fromCharCode(65 + i),
});
const clubRef = (i: number) => ({ ...clubLabel(i), logo: null });

const seasonMeta = { asOf: '2027-01-01T00:00:01.000Z', loadedAt: '2027-01-01T00:05:00.000Z' };
const matchMeta = { asOf: '2027-01-01T00:00:02.000Z', loadedAt: '2027-01-01T00:06:00.000Z' };
const statsMeta = { asOf: '2027-01-01T00:00:03.000Z', loadedAt: '2027-01-01T00:07:00.000Z' };

function makeSeason(seasonId: string, name: string) {
  return {
    id: seasonId,
    competitionName: 'Ngoại hạng Anh',
    name,
    state: 'OPEN' as const,
    startDate: '2026-08-01',
    endDate: '2027-05-30',
    approvedClubCount: 8,
    publishedRoundCount: 21,
    publishedFixtureCount: 21,
    configuredSize: 8,
  };
}

function makeMatch(n: number, state: 'NOT_STARTED' | 'POSTPONED' | 'ENDED', official = false) {
  const scheduledAt =
    state === 'POSTPONED' ? null : new Date(Date.UTC(2027, 0, 1 + n, 12)).toISOString();
  return {
    id: id(400 + n),
    roundNumber: n,
    homeClub: clubRef(n % 4),
    awayClub: clubRef(4 + (n % 4)),
    state,
    scheduledAt,
    stadium: scheduledAt ? { id: id(180 + n), name: `Sân ${n}` } : null,
    ...(state === 'POSTPONED'
      ? {
          previousSchedule: {
            scheduledAt: '2026-12-01T12:00:00.000Z',
            stadium: { id: id(199), name: 'Sân cũ' },
          },
        }
      : {}),
    officialResult: official
      ? {
          homeScore: 1,
          awayScore: 0,
          actualKickoff: new Date(Date.UTC(2026, 11, 10 + n, 12)).toISOString(),
          actualEnd: new Date(Date.UTC(2026, 11, 10 + n, 14)).toISOString(),
        }
      : null,
  };
}

function makeDashboard(seasonId: string, name: string): PublicDashboard {
  const scorer = {
    id: id(701),
    officialDescriptionContexts: [
      { club: clubLabel(0), fullName: 'Trần An' },
      { club: clubLabel(1), fullName: 'Trần An' },
    ],
    goals: 2,
    cleanSheets: 0,
    clubContributions: [
      { club: clubLabel(0), goals: 1, cleanSheets: 0 },
      { club: clubLabel(1), goals: 1, cleanSheets: 0 },
    ],
    profileAvailable: true,
    portrait: null,
  };
  const keepers = Array.from({ length: 5 }, (_, i) => ({
    id: id(710 + i),
    officialDescriptionContexts: [{ club: clubLabel(i), fullName: `Thủ môn ${i + 1}` }],
    goals: 0,
    cleanSheets: 1,
    clubContributions: [{ club: clubLabel(i), goals: 0, cleanSheets: 1 }],
    profileAvailable: i === 0,
    portrait: null,
  }));

  return {
    season: { state: 'ready', data: makeSeason(seasonId, name), meta: seasonMeta },
    counters: {
      state: 'ready',
      data: {
        published: 21,
        official: 6,
        unplayed: 13,
        notStarted: 12,
        postponed: 1,
        inProgress: 1,
        endedUnofficial: 1,
      },
      meta: matchMeta,
    },
    upcoming: {
      state: 'ready',
      data: {
        items: [10, 11, 12, 13, 14].map((n) => makeMatch(n, 'NOT_STARTED')),
        total: 12,
        remainingCount: 7,
        fullViewPath: `/seasons/${seasonId}/schedule`,
      },
      meta: matchMeta,
    },
    postponed: {
      state: 'ready',
      data: {
        items: [makeMatch(7, 'POSTPONED')],
        total: 1,
        remainingCount: 0,
        fullViewPath: `/seasons/${seasonId}/schedule`,
      },
      meta: matchMeta,
    },
    recentResults: {
      state: 'ready',
      data: {
        items: [6, 5, 4, 3, 2].map((n) => makeMatch(n, 'ENDED', true)),
        total: 6,
        remainingCount: 1,
        fullViewPath: `/seasons/${seasonId}/matches`,
      },
      meta: matchMeta,
    },
    standings: {
      state: 'ready',
      data: {
        items: [0, 1, 2, 3, 4].map((i) => ({
          club: clubLabel(i),
          rank: i < 2 ? 1 : 3,
          played: 1,
          wins: 1,
          draws: 0,
          losses: 0,
          goalsFor: 1,
          goalsAgainst: 0,
          goalDifference: 1,
          points: '3',
          sharedRank: true,
        })),
        total: 8,
        remainingCount: 3,
        fullViewPath: `/seasons/${seasonId}/standings`,
      },
      meta: statsMeta,
    },
    scoringLeaders: {
      state: 'ready',
      data: {
        items: [scorer],
        total: 1,
        remainingCount: 0,
        tiedLeaderCount: 1,
        omittedLeaderCount: 0,
        leadingTotal: 2,
        fullViewPath: `/seasons/${seasonId}/statistics?kind=scorers`,
      },
      meta: statsMeta,
    },
    cleanSheetLeaders: {
      state: 'ready',
      data: {
        items: keepers,
        total: 6,
        remainingCount: 1,
        tiedLeaderCount: 6,
        omittedLeaderCount: 1,
        leadingTotal: 1,
        fullViewPath: `/seasons/${seasonId}/statistics?kind=cleanSheets`,
      },
      meta: statsMeta,
    },
    profileNavigation: {
      state: 'ready',
      data: {
        clubsPath: `/seasons/${seasonId}/clubs`,
        playersPath: `/seasons/${seasonId}/players`,
      },
      meta: seasonMeta,
    },
    news: { state: 'unavailable', reason: 'CAPABILITY_NOT_IMPLEMENTED' },
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

function TestControls() {
  const { store } = useSession();
  const navigate = useNavigate();
  return (
    <div>
      <button type="button" onClick={() => navigate(`/seasons/${SEASON_B}`)}>
        Switch to B
      </button>
      <button type="button" onClick={() => store.clear('Phiên hết hạn')}>
        Expire session
      </button>
    </div>
  );
}

afterEach(() => vi.unstubAllGlobals());

test('renders loading then exact counters, previews, ties, profile nav and honest unavailable news', async () => {
  const dashboardGate = deferred<Response>();
  const requestedPaths: string[] = [];

  vi.stubGlobal('fetch', (input: RequestInfo | URL) => {
    const url = new URL(String(input), 'http://localhost');
    requestedPaths.push(url.pathname);
    if (url.pathname.endsWith('/dashboard')) return dashboardGate.promise;
    if (url.pathname.endsWith('/auth/session')) {
      return Promise.resolve(
        Response.json({ error: { code: 'AUTH_REQUIRED' }, requestId: 'anon' }, { status: 401 }),
      );
    }
    const page = Number(url.searchParams.get('page'));
    const data = page ? [makeSeason(SEASON_A, 'Mùa 2026/27')] : makeSeason(SEASON_A, 'Mùa 2026/27');
    return Promise.resolve(
      Response.json({
        data,
        meta: {
          ...seasonMeta,
          page: page || undefined,
          pageSize: page ? 20 : undefined,
          total: page ? 1 : undefined,
          readBasis: page ? 'v1.' + 'a'.repeat(64) : undefined,
        },
        requestId: 'ok',
      }),
    );
  });

  render(
    <MemoryRouter initialEntries={[`/seasons/${SEASON_A}`]}>
      <SessionProvider>
        <FoundationRouter />
      </SessionProvider>
    </MemoryRouter>,
  );

  expect(await screen.findByText(/Đang tải bộ đếm trận đấu/)).toBeTruthy();

  await act(async () => {
    dashboardGate.resolve(
      Response.json({ data: makeDashboard(SEASON_A, 'Mùa 2026/27'), requestId: 'dash' }),
    );
  });

  const countersSection = screen.getByLabelText('Thông tin mùa giải');
  expect(
    await within(countersSection).findByText(/Trong đó 1 trận hoãn · 12 chưa bắt đầu/),
  ).toBeTruthy();
  const countersList = countersSection.querySelectorAll('dl')[1];
  const counterValue = (label: string) =>
    within(countersList).getByText(label).closest('div')?.querySelector('dd')?.textContent;
  expect(counterValue('Trận đã công bố')).toBe('21');
  expect(counterValue('Đã có kết quả chính thức')).toBe('6');
  expect(counterValue('Chưa thi đấu')).toBe('13');
  expect(counterValue('Đang diễn ra')).toBe('1');
  expect(counterValue('Đã kết thúc, chờ kết quả chính thức')).toBe('1');

  // Upcoming & postponed
  const upcomingCard = screen.getByLabelText('Sắp diễn ra');
  const [upcomingList, postponedList] = within(upcomingCard).getAllByRole('list');
  const upcomingRows = within(upcomingList).getAllByRole('listitem');
  expect(upcomingRows).toHaveLength(5);
  expect(
    upcomingRows.map((row) => ({
      round: within(row).getByText(/^Vòng \d+$/).textContent,
      stadium: within(row).getByText(/Sân \d+/).textContent,
      href: within(row).getByRole('link', { name: 'Chi tiết' }).getAttribute('href'),
    })),
  ).toEqual(
    [10, 11, 12, 13, 14].map((n) => ({
      round: `Vòng ${n}`,
      stadium: `Sân ${n}`,
      href: `/seasons/${SEASON_A}/matches/${id(400 + n)}`,
    })),
  );
  expect(within(upcomingCard).getByText(/Còn 7 trận khác/)).toBeTruthy();

  const postponedRows = within(postponedList).getAllByRole('listitem');
  expect(postponedRows).toHaveLength(1);
  expect(within(postponedRows[0]).getByText('Vòng 7')).toBeTruthy();
  expect(within(postponedRows[0]).getByText('Chưa có lịch mới')).toBeTruthy();
  expect(within(postponedRows[0]).getByText(/Lịch cũ:/)).toBeTruthy();
  expect(
    within(postponedRows[0]).getByRole('link', { name: 'Chi tiết' }).getAttribute('href'),
  ).toBe(`/seasons/${SEASON_A}/matches/${id(407)}`);

  // Recent results
  const recentCard = screen.getByLabelText('Kết quả gần đây');
  const recentRows = within(within(recentCard).getByRole('list')).getAllByRole('listitem');
  expect(recentRows).toHaveLength(5);
  expect(
    recentRows.map((row) => ({
      round: within(row).getByText(/^Vòng \d+$/).textContent,
      score: within(row).getByText('1 – 0').textContent,
      href: within(row).getByRole('link', { name: 'Chi tiết' }).getAttribute('href'),
    })),
  ).toEqual(
    [6, 5, 4, 3, 2].map((n) => ({
      round: `Vòng ${n}`,
      score: '1 – 0',
      href: `/seasons/${SEASON_A}/matches/${id(400 + n)}`,
    })),
  );
  expect(within(recentCard).getByText(/Còn 1 kết quả khác/)).toBeTruthy();

  // Standings
  const standingsCard = screen.getByLabelText('Bảng xếp hạng');
  const standingRows = within(within(standingsCard).getByRole('table'))
    .getAllByRole('row')
    .slice(1);
  expect(standingRows).toHaveLength(5);
  expect(
    standingRows.map((row) => {
      const cells = within(row).getAllByRole('cell');
      const link = within(cells[1]).getByRole('link');
      return {
        rank: cells[0].textContent,
        club: link.textContent,
        href: link.getAttribute('href'),
        points: cells[4].textContent,
      };
    }),
  ).toEqual(
    [0, 1, 2, 3, 4].map((i) => ({
      rank: i < 2 ? 'Đồng hạng 1' : 'Đồng hạng 3',
      club: `CLB ${String.fromCharCode(65 + i)}`,
      href: `/seasons/${SEASON_A}/clubs/${CLUB_IDS[i]}`,
      points: '3',
    })),
  );
  expect(
    within(standingsCard).getByText(
      /Còn 3 câu lạc bộ khác \(có thể bao gồm câu lạc bộ đồng hạng\)/,
    ),
  ).toBeTruthy();

  // Leaders: tied disclosure, omitted count, stats-only profile link restriction, no final awards
  const achievements = screen.getByLabelText('Thành tích nổi bật');
  const [scorerList, keeperList] = within(achievements).getAllByRole('list');
  expect(within(scorerList).getAllByRole('listitem')).toHaveLength(1);
  expect(within(scorerList).getByText('2 bàn')).toBeTruthy();
  expect(within(keeperList).getAllByRole('listitem')).toHaveLength(5);
  expect(within(keeperList).getAllByText('1 trận')).toHaveLength(5);
  expect(within(achievements).getByText(/Đồng dẫn đầu \(6 thủ môn cùng 1 trận\)/)).toBeTruthy();
  expect(within(achievements).getByText(/Còn 1 thủ môn đồng dẫn đầu khác/)).toBeTruthy();
  expect(
    within(achievements)
      .getAllByRole('link', { name: 'Xem hồ sơ' })
      .map((a) => a.getAttribute('href')),
  ).toEqual([`/seasons/${SEASON_A}/players/${id(701)}`, `/seasons/${SEASON_A}/players/${id(710)}`]);
  expect(screen.queryByText(/giải thưởng|vua phá lưới|găng tay vàng/i)).toBeNull();

  // Profile nav & honest news capability
  const profileCard = screen.getByLabelText('Hồ sơ câu lạc bộ và cầu thủ');
  expect(within(profileCard).getByText(/Tải lúc 01\/01\/2027 07:05/)).toBeTruthy();
  expect(
    within(profileCard).getByRole('link', { name: 'Danh sách câu lạc bộ' }).getAttribute('href'),
  ).toBe(`/seasons/${SEASON_A}/clubs`);
  expect(
    within(profileCard).getByRole('link', { name: 'Danh sách cầu thủ' }).getAttribute('href'),
  ).toBe(`/seasons/${SEASON_A}/players`);
  const newsCard = screen.getByLabelText('Tin tức và thông báo');
  expect(within(newsCard).getByText(/chưa được hỗ trợ/i)).toBeTruthy();
  expect(within(newsCard).queryByRole('link')).toBeNull();
  expect(within(newsCard).queryByText(/chưa có tin tức/i)).toBeNull();

  // Profile sections must not preload clubs/players lists
  expect(requestedPaths.some((p) => p.endsWith('/clubs') || p.endsWith('/players'))).toBe(false);
}, 20000);

test('preserves surviving neighbors across error -> STATISTICS_NOT_READY -> verified empty on targeted retry', async () => {
  const base = makeDashboard(SEASON_A, 'Mùa 2026/27');
  const queue: PublicDashboard[] = [
    {
      ...base,
      standings: {
        state: 'error',
        error: { code: 'DEPENDENCY_UNAVAILABLE', message: 'Lỗi' },
        requestId: 'err-1',
      },
      scoringLeaders: {
        state: 'error',
        error: { code: 'DEPENDENCY_UNAVAILABLE', message: 'Lỗi' },
        requestId: 'err-1',
      },
      cleanSheetLeaders: {
        state: 'error',
        error: { code: 'DEPENDENCY_UNAVAILABLE', message: 'Lỗi' },
        requestId: 'err-1',
      },
    },
    {
      ...base,
      standings: { state: 'unavailable', reason: 'STATISTICS_NOT_READY', requestId: 'nr-1' },
      scoringLeaders: { state: 'unavailable', reason: 'STATISTICS_NOT_READY', requestId: 'nr-1' },
      cleanSheetLeaders: {
        state: 'unavailable',
        reason: 'STATISTICS_NOT_READY',
        requestId: 'nr-1',
      },
    },
    {
      ...base,
      standings: {
        state: 'empty',
        data: {
          items: [],
          total: 0,
          remainingCount: 0,
          fullViewPath: `/seasons/${SEASON_A}/standings`,
        },
        meta: statsMeta,
      },
      scoringLeaders: {
        state: 'empty',
        data: {
          items: [],
          total: 0,
          remainingCount: 0,
          tiedLeaderCount: 0,
          omittedLeaderCount: 0,
          leadingTotal: null,
          fullViewPath: `/seasons/${SEASON_A}/statistics?kind=scorers`,
        },
        meta: statsMeta,
      },
      cleanSheetLeaders: {
        state: 'empty',
        data: {
          items: [],
          total: 0,
          remainingCount: 0,
          tiedLeaderCount: 0,
          omittedLeaderCount: 0,
          leadingTotal: null,
          fullViewPath: `/seasons/${SEASON_A}/statistics?kind=cleanSheets`,
        },
        meta: statsMeta,
      },
    },
  ];

  vi.stubGlobal('fetch', (input: RequestInfo | URL) => {
    const url = new URL(String(input), 'http://localhost');
    if (url.pathname.endsWith('/dashboard')) {
      return Promise.resolve(Response.json({ data: queue.shift(), requestId: 'd' }));
    }
    if (url.pathname.endsWith('/auth/session')) {
      return Promise.resolve(
        Response.json({ error: { code: 'AUTH_REQUIRED' }, requestId: 'anon' }, { status: 401 }),
      );
    }
    const page = Number(url.searchParams.get('page'));
    return Promise.resolve(
      Response.json({
        data: page ? [makeSeason(SEASON_A, 'Mùa 2026/27')] : makeSeason(SEASON_A, 'Mùa 2026/27'),
        meta: {
          ...seasonMeta,
          page: page || undefined,
          pageSize: page ? 20 : undefined,
          total: page ? 1 : undefined,
          readBasis: page ? 'v1.' + 'a'.repeat(64) : undefined,
        },
        requestId: 'ok',
      }),
    );
  });

  render(
    <MemoryRouter initialEntries={[`/seasons/${SEASON_A}`]}>
      <SessionProvider>
        <FoundationRouter />
      </SessionProvider>
    </MemoryRouter>,
  );

  // 1. Error state with surviving neighbors
  const standingsCard = await screen.findByLabelText('Bảng xếp hạng');
  expect(await within(standingsCard).findByRole('alert')).toBeTruthy();
  expect(screen.getByText(/Trong đó 1 trận hoãn/)).toBeTruthy();

  // 2. Targeted retry -> STATISTICS_NOT_READY (status, not alert)
  fireEvent.click(within(standingsCard).getByRole('button', { name: 'Thử lại' }));
  expect(await within(standingsCard).findByText(/Chưa đủ dữ liệu/)).toBeTruthy();
  expect(within(standingsCard).queryByRole('alert')).toBeNull();
  expect(screen.getByText(/Trong đó 1 trận hoãn/)).toBeTruthy();

  // 3. Targeted refresh -> verified empty
  fireEvent.click(within(standingsCard).getByRole('button', { name: 'Làm mới' }));
  expect(
    await within(standingsCard).findByText('Chưa có câu lạc bộ trong bảng xếp hạng.'),
  ).toBeTruthy();
  expect(screen.getByText('Chưa có cầu thủ ghi bàn.')).toBeTruthy();
  expect(screen.getByText('Chưa có thủ môn giữ sạch lưới.')).toBeTruthy();
  expect(screen.getByText(/chưa được hỗ trợ/i)).toBeTruthy();
  expect(screen.getByText(/Trong đó 1 trận hoãn/)).toBeTruthy();
}, 20000);

test('preserves previous valid blocks and displays alert when explicit refresh fails transiently', async () => {
  let failRefresh = false;
  vi.stubGlobal('fetch', (input: RequestInfo | URL) => {
    const url = new URL(String(input), 'http://localhost');
    if (url.pathname.endsWith('/auth/session')) {
      return Promise.resolve(
        Response.json({ error: { code: 'AUTH_REQUIRED' }, requestId: 'anon' }, { status: 401 }),
      );
    }
    if (url.pathname.endsWith('/dashboard')) {
      if (failRefresh) {
        return Promise.resolve(
          Response.json(
            { error: { code: 'DEPENDENCY_UNAVAILABLE', message: 'Lỗi' }, requestId: 'tmp' },
            { status: 503 },
          ),
        );
      }
      return Promise.resolve(
        Response.json({ data: makeDashboard(SEASON_A, 'Mùa ổn định'), requestId: 'ok-d' }),
      );
    }
    const page = Number(url.searchParams.get('page'));
    return Promise.resolve(
      Response.json({
        data: page ? [makeSeason(SEASON_A, 'Mùa ổn định')] : makeSeason(SEASON_A, 'Mùa ổn định'),
        meta: {
          ...seasonMeta,
          page: page || undefined,
          pageSize: page ? 20 : undefined,
          total: page ? 1 : undefined,
          readBasis: page ? 'v1.' + 'a'.repeat(64) : undefined,
        },
        requestId: 'ok',
      }),
    );
  });

  render(
    <MemoryRouter initialEntries={[`/seasons/${SEASON_A}`]}>
      <SessionProvider>
        <FoundationRouter />
      </SessionProvider>
    </MemoryRouter>,
  );

  expect(await screen.findByText(/Trong đó 1 trận hoãn/)).toBeTruthy();
  failRefresh = true;
  fireEvent.click(
    within(screen.getByLabelText('Tổng quan mùa giải')).getByRole('button', { name: 'Làm mới' }),
  );
  expect(
    await screen.findByText(
      /Không thể cập nhật dữ liệu mới\. Dữ liệu hiển thị là từ lần tải thành công trước đó/,
    ),
  ).toBeTruthy();
  expect(screen.getByText(/Trong đó 1 trận hoãn/)).toBeTruthy();
}, 20000);

test('suppresses late responses from an old season and recovers cleanly after session remount', async () => {
  const slowA = deferred<Response>();
  let requestedA = false;
  let dashCountB = 0;

  vi.stubGlobal('fetch', (input: RequestInfo | URL) => {
    const url = new URL(String(input), 'http://localhost');
    if (url.pathname.endsWith('/auth/session')) {
      return Promise.resolve(
        Response.json({ error: { code: 'AUTH_REQUIRED' }, requestId: 'anon' }, { status: 401 }),
      );
    }
    if (url.pathname.endsWith(`/seasons/${SEASON_A}/dashboard`)) {
      requestedA = true;
      return slowA.promise;
    }
    if (url.pathname.endsWith(`/seasons/${SEASON_B}/dashboard`)) {
      dashCountB++;
      return Promise.resolve(
        Response.json({
          data: makeDashboard(SEASON_B, `Mùa B lần ${dashCountB}`),
          requestId: 'dash-b',
        }),
      );
    }
    const page = Number(url.searchParams.get('page'));
    const target = url.pathname.includes(SEASON_B) ? SEASON_B : SEASON_A;
    const label = target === SEASON_B ? 'Mùa B' : 'Mùa A';
    return Promise.resolve(
      Response.json({
        data: page
          ? [makeSeason(SEASON_A, 'Mùa A'), makeSeason(SEASON_B, 'Mùa B')]
          : makeSeason(target, label),
        meta: {
          ...seasonMeta,
          page: page || undefined,
          pageSize: page ? 20 : undefined,
          total: page ? 2 : undefined,
          readBasis: page ? 'v1.' + 'a'.repeat(64) : undefined,
        },
        requestId: 'ok',
      }),
    );
  });

  render(
    <MemoryRouter initialEntries={[`/seasons/${SEASON_A}`]}>
      <SessionProvider>
        <TestControls />
        <FoundationRouter />
      </SessionProvider>
    </MemoryRouter>,
  );

  // Wait until season A's dashboard request is genuinely in flight.
  await waitFor(() => expect(requestedA).toBe(true), { timeout: 5000 });

  // Switch to B before A resolves
  fireEvent.click(screen.getByRole('button', { name: 'Switch to B' }));
  const headingB = await screen.findByRole('heading', { name: /Mùa B lần \d+/ }, { timeout: 5000 });
  const beforeLate = headingB.textContent;
  const beforeExpireCount = dashCountB;

  // Late response for A arrives and must NOT overwrite B
  await act(async () => {
    slowA.resolve(
      Response.json({ data: makeDashboard(SEASON_A, 'Mùa A muộn'), requestId: 'late' }),
    );
  });
  expect(screen.getByRole('heading', { name: beforeLate ?? '' })).toBeTruthy();
  expect(screen.queryByRole('heading', { name: 'Mùa A muộn' })).toBeNull();

  // Session epoch bump remounts and reloads public dashboard cleanly
  fireEvent.click(screen.getByRole('button', { name: 'Expire session' }));
  await waitFor(
    () => {
      expect(dashCountB).toBeGreaterThan(beforeExpireCount);
      expect(screen.getByRole('heading', { name: `Mùa B lần ${dashCountB}` })).toBeTruthy();
    },
    { timeout: 5000 },
  );
}, 20000);

test('mounts dashboard and displays healthy blocks when standalone season metadata returns 503', async () => {
  const base = makeDashboard(SEASON_A, 'Mùa 2026/27');
  const dashboardPayload: PublicDashboard = {
    ...base,
    season: {
      state: 'error',
      error: { code: 'DEPENDENCY_UNAVAILABLE', message: 'Lỗi' },
      requestId: 'season-err',
    },
  };

  vi.stubGlobal('fetch', (input: RequestInfo | URL) => {
    const url = new URL(String(input), 'http://localhost');
    if (url.pathname.endsWith('/auth/session')) {
      return Promise.resolve(
        Response.json({ error: { code: 'AUTH_REQUIRED' }, requestId: 'anon' }, { status: 401 }),
      );
    }
    if (url.pathname.endsWith('/dashboard')) {
      return Promise.resolve(Response.json({ data: dashboardPayload, requestId: 'dash-ok' }));
    }
    const page = Number(url.searchParams.get('page'));
    if (page) {
      return Promise.resolve(
        Response.json({
          data: [makeSeason(SEASON_A, 'Mùa 2026/27')],
          meta: {
            ...seasonMeta,
            page,
            pageSize: 20,
            total: 1,
            readBasis: 'v1.' + 'a'.repeat(64),
          },
          requestId: 'list',
        }),
      );
    }
    return Promise.resolve(
      Response.json(
        { error: { code: 'DEPENDENCY_UNAVAILABLE', message: 'Lỗi' }, requestId: 'detail-503' },
        { status: 503 },
      ),
    );
  });

  render(
    <MemoryRouter initialEntries={[`/seasons/${SEASON_A}`]}>
      <SessionProvider>
        <FoundationRouter />
      </SessionProvider>
    </MemoryRouter>,
  );

  expect(await screen.findByText(/Trong đó 1 trận hoãn · 12 chưa bắt đầu/)).toBeTruthy();
  expect(screen.getByLabelText('Bảng xếp hạng')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Danh sách câu lạc bộ' }).getAttribute('href')).toBe(
    `/seasons/${SEASON_A}/clubs`,
  );
  expect(screen.getAllByText(/Không thể tải thông tin mùa giải\./).length).toBeGreaterThanOrEqual(
    1,
  );
}, 20000);

function withMeta<T>(block: PublicBlock<T>, meta: PublicReadMeta): PublicBlock<T> {
  return block.state === 'ready' || block.state === 'empty' ? { ...block, meta } : block;
}

test('preserves prior ready blocks and freshness stamps during partial failure on full refresh', async () => {
  const initial = makeDashboard(SEASON_A, 'Mùa 2026/27');
  const updatedMatchMeta = {
    asOf: '2027-01-01T00:00:02.000Z',
    loadedAt: '2027-01-01T00:15:00.000Z',
  };
  const partialFailure: PublicDashboard = {
    ...initial,
    counters: withMeta(initial.counters, updatedMatchMeta),
    upcoming: withMeta(initial.upcoming, updatedMatchMeta),
    postponed: withMeta(initial.postponed, updatedMatchMeta),
    recentResults: withMeta(initial.recentResults, updatedMatchMeta),
    standings: {
      state: 'error',
      error: { code: 'DEPENDENCY_UNAVAILABLE', message: 'Lỗi' },
      requestId: 'stats-fail',
    },
    scoringLeaders: {
      state: 'error',
      error: { code: 'DEPENDENCY_UNAVAILABLE', message: 'Lỗi' },
      requestId: 'stats-fail',
    },
    cleanSheetLeaders: {
      state: 'error',
      error: { code: 'DEPENDENCY_UNAVAILABLE', message: 'Lỗi' },
      requestId: 'stats-fail',
    },
  };
  const recoveredStatsMeta = {
    asOf: '2027-01-01T00:00:03.000Z',
    loadedAt: '2027-01-01T00:20:00.000Z',
  };
  const recovered: PublicDashboard = {
    ...partialFailure,
    standings: withMeta(initial.standings, recoveredStatsMeta),
    scoringLeaders: withMeta(initial.scoringLeaders, recoveredStatsMeta),
    cleanSheetLeaders: withMeta(initial.cleanSheetLeaders, recoveredStatsMeta),
  };
  const queue = [initial, partialFailure, recovered];

  vi.stubGlobal('fetch', (input: RequestInfo | URL) => {
    const url = new URL(String(input), 'http://localhost');
    if (url.pathname.endsWith('/auth/session')) {
      return Promise.resolve(
        Response.json({ error: { code: 'AUTH_REQUIRED' }, requestId: 'anon' }, { status: 401 }),
      );
    }
    if (url.pathname.endsWith('/dashboard')) {
      return Promise.resolve(Response.json({ data: queue.shift(), requestId: 'd' }));
    }
    const page = Number(url.searchParams.get('page'));
    return Promise.resolve(
      Response.json({
        data: page ? [makeSeason(SEASON_A, 'Mùa 2026/27')] : makeSeason(SEASON_A, 'Mùa 2026/27'),
        meta: {
          ...seasonMeta,
          page: page || undefined,
          pageSize: page ? 20 : undefined,
          total: page ? 1 : undefined,
          readBasis: page ? 'v1.' + 'a'.repeat(64) : undefined,
        },
        requestId: 'ok',
      }),
    );
  });

  render(
    <MemoryRouter initialEntries={[`/seasons/${SEASON_A}`]}>
      <SessionProvider>
        <FoundationRouter />
      </SessionProvider>
    </MemoryRouter>,
  );

  const standingsCard = await screen.findByLabelText('Bảng xếp hạng');
  expect(await within(standingsCard).findByRole('table')).toBeTruthy();
  expect(within(standingsCard).getByText(/Tải lúc 01\/01\/2027 07:07/)).toBeTruthy();

  // Full refresh: matches advance to 07:15 while standings keep 07:07 table + inline alert.
  fireEvent.click(
    within(screen.getByLabelText('Tổng quan mùa giải')).getByRole('button', { name: 'Làm mới' }),
  );
  expect(
    await within(standingsCard).findByText(
      /Không thể tải bảng xếp hạng\. Dữ liệu hiển thị bên dưới là từ lần tải thành công trước đó/,
    ),
  ).toBeTruthy();
  expect(within(standingsCard).getByRole('table')).toBeTruthy();
  expect(within(standingsCard).getByText(/Tải lúc 01\/01\/2027 07:07/)).toBeTruthy();
  expect(
    within(screen.getByLabelText('Sắp diễn ra')).getAllByText(/Tải lúc 01\/01\/2027 07:15/),
  ).toHaveLength(2);

  // Retry standings clears alert and advances stamp to 07:20.
  fireEvent.click(within(standingsCard).getByRole('button', { name: 'Thử lại' }));
  expect(await within(standingsCard).findByText(/Tải lúc 01\/01\/2027 07:20/)).toBeTruthy();
  expect(within(standingsCard).queryByRole('alert')).toBeNull();
}, 20000);

test.each([
  [
    'null counters payload',
    (d: PublicDashboard) => ({ ...d, counters: { state: 'ready', data: null, meta: matchMeta } }),
  ],
  [
    'null preview item',
    (d: PublicDashboard) => ({
      ...d,
      upcoming: {
        state: 'ready',
        data: {
          items: [null],
          total: 1,
          remainingCount: 0,
          fullViewPath: `/seasons/${SEASON_A}/schedule`,
        },
        meta: matchMeta,
      },
    }),
  ],
])(
  'rejects malformed 200 dashboard response (%s) without render crash',
  async (_name, mutate) => {
    vi.stubGlobal('fetch', (input: RequestInfo | URL) => {
      const url = new URL(String(input), 'http://localhost');
      if (url.pathname.endsWith('/auth/session')) {
        return Promise.resolve(
          Response.json({ error: { code: 'AUTH_REQUIRED' }, requestId: 'anon' }, { status: 401 }),
        );
      }
      if (url.pathname.endsWith('/dashboard')) {
        return Promise.resolve(
          Response.json({ data: mutate(makeDashboard(SEASON_A, 'Mùa lỗi')), requestId: 'bad' }),
        );
      }
      const page = Number(url.searchParams.get('page'));
      return Promise.resolve(
        Response.json({
          data: page ? [makeSeason(SEASON_A, 'Mùa lỗi')] : makeSeason(SEASON_A, 'Mùa lỗi'),
          meta: {
            ...seasonMeta,
            page: page || undefined,
            pageSize: page ? 20 : undefined,
            total: page ? 1 : undefined,
            readBasis: page ? 'v1.' + 'a'.repeat(64) : undefined,
          },
          requestId: 'ok',
        }),
      );
    });

    render(
      <MemoryRouter initialEntries={[`/seasons/${SEASON_A}`]}>
        <SessionProvider>
          <FoundationRouter />
        </SessionProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Không thể tải tổng quan mùa giải.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Thử lại' })).toBeTruthy();
  },
  20000,
);
