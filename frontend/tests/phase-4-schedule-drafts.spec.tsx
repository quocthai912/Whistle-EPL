import { afterEach, expect, test, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { App } from '../src/app/App';
import { ConfigProvider } from 'antd';
import { HttpClient } from '../src/shared/http/client';
import { SessionStore } from '../src/shared/http/session-store';
import {
  hcmInputToUtcInstant,
  schedulingChoices,
  utcInstantToHcmInput,
} from '../src/features/scheduling/scheduling-model';

test('scheduling wall time uses HCM and retains seconds and milliseconds independently of device time', () => {
  expect(hcmInputToUtcInstant('2027-08-14T18:30:45.123')).toBe('2027-08-14T11:30:45.123Z');
  expect(utcInstantToHcmInput('2027-08-14T23:30:45.123Z')).toBe('2027-08-15T06:30:45.123');
  expect(hcmInputToUtcInstant('2027-02-29T18:30')).toBeNull();
  expect(hcmInputToUtcInstant('2027-08-14T24:00')).toBeNull();
  expect(hcmInputToUtcInstant('')).toBeNull();
  expect(utcInstantToHcmInput(null)).toBe('');
});

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const seasonId = id(1),
  versionId = id(2);
const names = [
  'Manchester United',
  'Arsenal',
  'Liverpool',
  'Chelsea',
  'Manchester City',
  'Tottenham Hotspur',
  'Newcastle United',
  'Aston Villa',
  'Brighton & Hove Albion',
  'West Ham United',
  'Fulham',
  'Crystal Palace',
  'Everton',
  'Brentford',
  'Wolverhampton Wanderers',
  'Nottingham Forest',
  'Bournemouth',
  'Leeds United',
  'Burnley',
  'Sunderland',
];
const codes = [
  'MUN',
  'ARS',
  'LIV',
  'CHE',
  'MCI',
  'TOT',
  'NEW',
  'AVL',
  'BHA',
  'WHU',
  'FUL',
  'CRY',
  'EVE',
  'BRE',
  'WOL',
  'NFO',
  'BOU',
  'LEE',
  'BUR',
  'SUN',
];
const clubs = names.map((name, i) => ({
  id: id(100 + i),
  code: codes[i],
  name,
  homeStadium: {
    id: id(200 + i),
    code: i === 0 ? 'OTF' : `S${i}`,
    name: i === 0 ? 'Old Trafford' : `Sân ${name}`,
  },
}));
function fixtures() {
  const order = clubs.map((_, i) => i),
    result = [];
  for (let round = 1; round <= 19; round++) {
    for (let i = 0; i < 10; i++) {
      const home = clubs[order[i]],
        away = clubs[order[19 - i]];
      result.push({
        id: id(1000 + result.length),
        roundNumber: round,
        homeClubId: home.id,
        awayClubId: away.id,
        homeClubCode: home.code,
        homeClubName: home.name,
        awayClubCode: away.code,
        awayClubName: away.name,
        label: `Vòng ${round}: ${home.name} – ${away.name}`,
        scheduledAt: null as string | null,
        stadiumId: home.homeStadium.id as string | null,
        stadium: home.homeStadium as typeof home.homeStadium | null,
      });
    }
    order.splice(1, 0, order.pop()!);
  }
  return [
    ...result,
    ...result.map((item, i) => ({
      ...item,
      id: id(1190 + i),
      roundNumber: item.roundNumber + 19,
      homeClubId: item.awayClubId,
      awayClubId: item.homeClubId,
      homeClubCode: item.awayClubCode,
      awayClubCode: item.homeClubCode,
      homeClubName: item.awayClubName,
      awayClubName: item.homeClubName,
      label: `Vòng ${item.roundNumber + 19}: ${item.awayClubName} – ${item.homeClubName}`,
    })),
  ];
}
function harness(
  options: {
    empty?: boolean;
    readOnly?: boolean;
    admin?: boolean;
    failSave?: number;
    unknown?: boolean;
    unknownGenerate?: boolean;
    failGenerate?: boolean;
    failRead?: boolean;
    failDetail?: boolean;
    failAllocationRefresh?: boolean;
    returned?: boolean;
    incompleteValidation?: boolean;
    versionCount?: number;
    allocated?: boolean;
    unknownUncommitted?: boolean;
    generationConflict?: boolean;
  } = {},
) {
  let exists = !options.empty,
    revision = '1',
    regenerated = false;
  const items = fixtures();
  if (options.allocated) items[0].scheduledAt = '2027-08-14T11:30:45.123Z';
  const successorItems = fixtures().map((item, i) => ({ ...item, id: id(2000 + i) }));
  const account = {
    id: id(3),
    personnelCode: 'NV024',
    fullName: 'Nguyễn Minh Anh',
    username: 'scheduler',
    changeRequired: false,
    systemRoles: options.admin ? [{ roleCode: 'SYSTEM_ADMINISTRATOR' }] : [],
    seasonRoles: options.admin
      ? []
      : [
          { seasonId, roleCode: options.readOnly ? 'SEASON_MANAGER' : 'SCHEDULING_OFFICER' },
          { seasonId: id(4), roleCode: 'SCHEDULING_OFFICER' },
        ],
  };
  const seasons = [
    {
      id: seasonId,
      code: 'EPL-2027',
      name: 'Ngoại hạng Anh 2027–2028',
      state: 'OPEN',
      capabilities: { canPrepare: !options.readOnly, canReviewInitial: !!options.readOnly },
    },
    {
      id: id(4),
      code: 'EPL-2028',
      name: 'Ngoại hạng Anh 2028–2029',
      state: 'OPEN',
      capabilities: { canPrepare: true, canReviewInitial: false },
    },
  ];
  const summary = (successor = false) => ({
    id: successor ? id(6) : versionId,
    seasonId,
    caseId: id(5),
    versionNumber: successor ? 2 : 1,
    revision: successor ? '1' : revision,
    state: successor ? 'DRAFT' : regenerated ? 'REPLACED' : options.returned ? 'RETURNED' : 'DRAFT',
    totalFixtures: 380,
    currentDraftVersionId: regenerated ? id(6) : options.returned ? null : versionId,
    currentApprovedVersionId: null,
    createdAt: '2026-12-02T04:00:00.000Z',
    replacementReason: successor ? 'Cập nhật cơ sở' : null,
    predecessorVersionId: successor ? versionId : null,
    preparedBy: account.id,
  });
  const envelope = (data: unknown, meta?: unknown) =>
    Response.json({ data, meta, requestId: 'schedule-ui-test' });
  const failure = (status: number, code: string) =>
    Response.json({ error: { code }, requestId: 'schedule-ui-test' }, { status });
  const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'https://whistle.test'),
      path = url.pathname.replace('/api/v1', '');
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    if (path === '/auth/session') return envelope(account);
    if (path === '/auth/csrf') return envelope({ csrfToken: 'a'.repeat(43) });
    if (path === '/schedule-seasons')
      return envelope(seasons, { page: 1, pageSize: 100, total: 2 });
    if (path.endsWith('/schedule-references'))
      return envelope(clubs, { page: 1, pageSize: 100, total: 20 });
    if (path === '/stadiums')
      return envelope(
        { items: clubs.map((c) => ({ ...c.homeStadium, discontinuedAt: null })) },
        { page: 1, pageSize: 100, total: 20 },
      );
    if (path.endsWith('/schedule-versions')) {
      if (init?.method === 'POST') {
        if (options.unknownGenerate && exists) return failure(409, 'STATE_CONFLICT');
        if (options.failGenerate) return failure(400, 'VALIDATION_FAILED');
        exists = true;
        if (body.predecessorVersionId) {
          regenerated = true;
          return envelope({ id: id(6), revision: '1' });
        }
        if (options.unknownGenerate) throw new TypeError('Lost generation response');
        return envelope({ id: versionId, revision });
      }
      if (options.failRead) return failure(503, 'DEPENDENCY_UNAVAILABLE');
      if (options.versionCount) {
        const rows = Array.from({ length: options.versionCount }, (_, i) => ({
          ...summary(),
          id: i === options.versionCount! - 1 ? versionId : id(600 + i),
          versionNumber: i + 1,
          state: i === options.versionCount! - 1 ? 'DRAFT' : 'REPLACED',
        }));
        const page = Number(url.searchParams.get('page') ?? 1),
          pageSize = Number(url.searchParams.get('pageSize') ?? 20);
        return envelope(rows.slice((page - 1) * pageSize, page * pageSize), {
          page,
          pageSize,
          total: rows.length,
        });
      }
      return envelope(exists ? (regenerated ? [summary(), summary(true)] : [summary()]) : [], {
        page: 1,
        pageSize: 20,
        total: exists ? (regenerated ? 2 : 1) : 0,
      });
    }
    const historical = options.versionCount === 2 && path === `/schedule-versions/${id(600)}`;
    if (
      historical ||
      path === `/schedule-versions/${versionId}` ||
      path === `/schedule-versions/${id(6)}`
    ) {
      if (init?.method === 'PATCH') {
        if (options.unknownUncommitted) throw new TypeError('Response lost before observed commit');
        if (body.expectedRevision !== revision) return failure(409, 'REVISION_CONFLICT');
        if (options.failSave)
          return failure(
            options.failSave,
            options.failSave === 409 ? 'REVISION_CONFLICT' : 'INVALID_INPUT',
          );
        for (const edit of body.items)
          Object.assign(
            items.find((i) => i.id === edit.itemId)!,
            edit,
          );
        revision = String(Number(revision) + 1);
        if (options.unknown) throw new TypeError('Network response lost');
        return envelope({ id: versionId, revision });
      }
      if (!historical && options.failDetail) return failure(503, 'DEPENDENCY_UNAVAILABLE');
      const successor = path.endsWith(id(6)),
        editable = !options.readOnly && (successor || (!options.returned && !regenerated));
      return envelope({
        ...summary(successor),
        ...(historical
          ? { id: id(600), versionNumber: 1, state: 'REPLACED' }
          : options.versionCount
            ? { versionNumber: options.versionCount }
            : {}),
        participationBasis: clubs.map((c) => ({
          clubId: c.id,
          club: c,
          homeStadiumId: c.homeStadium.id,
          homeStadium: c.homeStadium,
        })),
        sourceDriftFindings: [],
        capabilities: { canEdit: editable, canRegenerate: editable, canValidate: true },
      });
    }
    if (path.endsWith('/validate'))
      return envelope({
        versionId,
        revision,
        currentBasisDigest: 'basis-1',
        totalFixtures: 380,
        errorCount: 380,
        warningCount: 0,
        isValid: false,
        isComplete: false,
        generalFindings: [],
        fixtures: (options.incompleteValidation ? items.slice(0, 64) : items).map((item, i) => ({
          ...item,
          findings: [
            {
              field: 'scheduledAt',
              code: 'REQUIRED',
              message: `Chưa có giờ thi đấu · ${i + 1}`,
              severity: 'ERROR',
            },
          ],
        })),
      });
    if (path.endsWith('/items')) {
      if (revision !== '1' && options.failAllocationRefresh)
        return failure(503, 'DEPENDENCY_UNAVAILABLE');
      const round = url.searchParams.get('round'),
        club = url.searchParams.get('clubId');
      const selected = (path.includes(id(6)) ? successorItems : items).filter(
        (i) =>
          (!round || i.roundNumber === Number(round)) &&
          (!club || [i.homeClubId, i.awayClubId].includes(club)),
      );
      const page = Number(url.searchParams.get('page') ?? 1),
        pageSize = Number(url.searchParams.get('pageSize') ?? 20);
      return envelope(selected.slice((page - 1) * pageSize, page * pageSize), {
        page,
        pageSize,
        total: selected.length,
      });
    }
    if (path.endsWith('/regenerate')) {
      if (options.generationConflict) {
        revision = '2';
        return failure(409, 'REVISION_CONFLICT');
      }
      if (options.failGenerate) return failure(400, 'VALIDATION_FAILED');
      regenerated = true;
      return envelope({ id: id(6), revision: '1' });
    }
    return failure(404, 'NOT_FOUND');
  });
  vi.stubGlobal('fetch', fetcher);
  const router = createMemoryRouter([{ path: '*', element: <App /> }], {
    initialEntries: ['/workspace/seasons/schedules', `/workspace/seasons/${seasonId}/schedules`],
    initialIndex: 1,
  });
  render(
    <ConfigProvider theme={{ token: { motion: false } }}>
      <RouterProvider router={router} />
    </ConfigProvider>,
  );
  return { fetcher, items, options, router };
}
afterEach(() => vi.unstubAllGlobals());

test('an uncertain generation stays frozen when its exact retry conflicts until read-back resolves the original result', async () => {
  const h = harness({ empty: true, unknownGenerate: true });
  fireEvent.click(
    await screen.findByRole('button', { name: 'Sinh lịch nháp' }, { timeout: 10000 }),
  );
  const dialog = await screen.findByRole('dialog', { name: 'Sinh lịch nháp' });
  await within(dialog).findByText('Manchester United', { selector: 'label' });
  for (const checkbox of within(dialog).getAllByRole('checkbox')) fireEvent.click(checkbox);
  fireEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận sinh lịch' }));
  await within(dialog).findByText(/Chưa xác định kết quả sinh lịch/);
  fireEvent.click(within(dialog).getByRole('button', { name: 'Thử lại đúng nội dung' }));
  await within(dialog).findByText(/Trạng thái đã thay đổi/);
  expect(within(dialog).getByRole('button', { name: 'Hủy' })).toBeDisabled();
  expect(screen.getByRole('combobox', { name: 'Mùa giải' })).toBeDisabled();
  expect(within(dialog).queryByText(/Lệnh chưa được áp dụng/)).not.toBeInTheDocument();
  const attempts = h.fetcher.mock.calls.filter(
    ([url, init]) => String(url).endsWith('/schedule-versions') && init?.method === 'POST',
  );
  expect(attempts).toHaveLength(2);
  expect(attempts[0][1]?.body).toBe(attempts[1][1]?.body);
  fireEvent.click(within(dialog).getByRole('button', { name: 'Kiểm tra kết quả sinh lịch' }));
  await screen.findByRole('heading', { name: 'Bản nháp · Phiên bản 1' });
}, 20000);

test('history Back and Forward require confirmation before a dirty scheduling workspace can unmount', async () => {
  const h = harness();
  const label = `Giờ thi đấu · ${h.items[0].label}`;
  fireEvent.change(await screen.findByRole('textbox', { name: label }, { timeout: 10000 }), {
    target: { value: '14/08/2027 18:30' },
  });
  await act(() => h.router.navigate(-1));
  const dialog = await screen.findByRole('dialog', { name: 'Bỏ thay đổi chưa lưu?' });
  await act(async () => {
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tiếp tục chỉnh sửa' }));
  });
  await waitFor(() =>
    expect(screen.queryByRole('dialog', { name: 'Bỏ thay đổi chưa lưu?' })).not.toBeInTheDocument(),
  );
  expect(screen.getByRole('textbox', { name: label })).toHaveValue('14/08/2027 18:30');
  await act(() => h.router.navigate(-1));
  await act(async () => {
    fireEvent.click(
      within(await screen.findByRole('dialog', { name: 'Bỏ thay đổi chưa lưu?' })).getByRole(
        'button',
        { name: 'Bỏ thay đổi và tiếp tục' },
      ),
    );
  });
  await screen.findByRole('link', { name: 'Ngoại hạng Anh 2028–2029' }, { timeout: 7000 });
  await act(() => h.router.navigate(1));
  expect(await screen.findByRole('textbox', { name: label })).toHaveValue('');
}, 25000);

test('an uncommitted uncertain save remains frozen after unchanged reads and across history traversal', async () => {
  const h = harness({ unknownUncommitted: true });
  const label = `Giờ thi đấu · ${h.items[0].label}`;
  const input = await screen.findByRole('textbox', { name: label }, { timeout: 10000 });
  fireEvent.change(input, { target: { value: '14/08/2027 18:30' } });
  fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
  await screen.findByText(/Chưa xác định kết quả lưu/);
  await act(() => h.router.navigate(-1));
  const navigation = await screen.findByRole('dialog', { name: 'Đang chờ xác minh kết quả' });
  expect(
    within(navigation).getByRole('button', { name: 'Bỏ thay đổi và tiếp tục' }),
  ).toBeDisabled();
  fireEvent.click(within(navigation).getByRole('button', { name: 'Tiếp tục xác minh' }));
  fireEvent.click(screen.getByRole('button', { name: 'Đối chiếu bản hiện tại' }));
  await screen.findByRole('heading', { name: 'So sánh thay đổi' });
  expect(
    screen.queryByRole('button', { name: 'Tải bản hiện tại, bỏ chỉnh sửa' }),
  ).not.toBeInTheDocument();
  expect(input).toBeDisabled();
  h.options.unknownUncommitted = false;
  fireEvent.click(screen.getByRole('button', { name: 'Thử lại đúng nội dung' }));
  await screen.findByText('Đã lưu bản nháp.');
  await waitFor(() => expect(screen.getByRole('textbox', { name: label })).not.toBeDisabled());
}, 25000);

test('a known regeneration conflict permits comparison and cancellation without becoming an uncertain command', async () => {
  const h = harness({ generationConflict: true });
  const label = `Giờ thi đấu · ${h.items[0].label}`;
  fireEvent.change(await screen.findByRole('textbox', { name: label }, { timeout: 10000 }), {
    target: { value: '14/08/2027 18:30' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Sinh lại lịch' }));
  const dialog = await screen.findByRole('dialog', { name: 'Sinh lại lịch · Phiên bản 1' });
  fireEvent.change(within(dialog).getByRole('textbox', { name: 'Lý do sinh lại lịch' }), {
    target: { value: 'Cập nhật cơ sở' },
  });
  fireEvent.click(within(dialog).getByRole('checkbox', { name: /Tôi xác nhận thay thế/ }));
  fireEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận sinh lại' }));
  await within(dialog).findByText(/Dữ liệu đã thay đổi/);
  expect(within(dialog).getByRole('button', { name: 'Tiếp tục chỉnh sửa' })).toBeEnabled();
  expect(within(dialog).queryByText(/Chưa xác định kết quả sinh lịch/)).not.toBeInTheDocument();
  fireEvent.click(within(dialog).getByRole('button', { name: 'Đối chiếu bản hiện tại' }));
  await within(dialog).findByRole('heading', { name: 'Bản hiện tại cần xem lại' });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Tiếp tục chỉnh sửa' }));
  expect(screen.getByRole('textbox', { name: label })).toHaveValue('14/08/2027 18:30');
}, 25000);

test('assigned scheduling officer can generate a draft from approved club choices through the actual route', async () => {
  const h = harness({ empty: true });
  expect(
    await screen.findByRole('heading', { name: 'Lập lịch thi đấu' }, { timeout: 10000 }),
  ).toBeVisible();
  fireEvent.click(await screen.findByRole('button', { name: 'Sinh lịch nháp' }));
  await screen.findByText('Manchester United', { selector: 'label' });
  await waitFor(() =>
    expect(screen.getByText('Manchester United', { selector: 'label' })).toBeVisible(),
  );
  for (const checkbox of screen.getAllByRole('checkbox')) fireEvent.click(checkbox);
  fireEvent.click(screen.getByRole('button', { name: 'Xác nhận sinh lịch' }));
  expect(await screen.findByRole('heading', { name: /Bản nháp · Phiên bản 1/ })).toBeVisible();
  expect(
    h.fetcher.mock.calls.some(
      ([url, init]) =>
        String(url).endsWith('/schedule-versions') &&
        init?.method === 'POST' &&
        JSON.parse(String(init.body)).selectedClubIds.length === 20,
    ),
  ).toBe(true);
}, 20000);

test('a saved draft hides pre-save allocations when the refresh fails and shows fresh values on retry', async () => {
  const h = harness({ failAllocationRefresh: true });
  const label = `Giờ thi đấu · ${h.items[0].label}`;
  const savedTime = '14/08/2027 18:30';
  fireEvent.change(await screen.findByRole('textbox', { name: label }, { timeout: 10000 }), {
    target: { value: savedTime },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
  await screen.findByText('Đã lưu bản nháp.');
  const retry = within(await screen.findByRole('alert')).getByRole('button', { name: 'Thử lại' });
  expect(screen.queryByRole('textbox', { name: label })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Lưu bản nháp' })).toBeDisabled();

  h.options.failAllocationRefresh = false;
  fireEvent.click(retry);
  expect(await screen.findByRole('textbox', { name: label })).toHaveValue(savedTime);
}, 15000);

test('scheduling choices reject a page collection whose reported total changed', async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({
        requestId: 'choices-test',
        data: Array.from({ length: 100 }, (_, i) => i),
        meta: { page: 1, pageSize: 100, total: 102 },
      }),
    )
    .mockResolvedValueOnce(
      Response.json({
        requestId: 'choices-test',
        data: [100],
        meta: { page: 2, pageSize: 100, total: 101 },
      }),
    );
  const client = new HttpClient(new SessionStore(), fetcher);
  await expect(
    schedulingChoices(client, '/schedule-seasons', (data) => data as number[]),
  ).rejects.toThrow('Danh sách lựa chọn chưa đầy đủ. Vui lòng tải lại.');
});

test('returning to a version after a successful detail read clears its old error', async () => {
  const h = harness({ versionCount: 2, failDetail: true });
  await screen.findByRole('button', { name: 'Thử lại' }, { timeout: 10000 });

  fireEvent.click(screen.getByRole('button', { name: /Phiên bản 1/ }));
  await screen.findByRole('heading', { name: 'Đã thay thế · Phiên bản 1' }, { timeout: 10000 });
  h.options.failDetail = false;
  fireEvent.click(screen.getByRole('button', { name: /Phiên bản 2/ }));
  await screen.findByRole('heading', { name: 'Bản nháp · Phiên bản 2' }, { timeout: 10000 });
  expect(screen.queryByRole('button', { name: 'Thử lại' })).not.toBeInTheDocument();
}, 15000);

test('corrections survive fixture pagination and save together as sparse HCM allocations', async () => {
  const h = harness();
  const label = `Giờ thi đấu · ${h.items[0].label}`;
  const input = await screen.findByRole('textbox', { name: label }, { timeout: 10000 });
  fireEvent.change(input, { target: { value: '14/08/2027 18:30:45.123' } });
  const pager = () => within(screen.getByRole('group', { name: 'Phân trang trận đấu' }));
  fireEvent.click(pager().getByRole('button', { name: 'Trang sau' }));
  const second = await screen.findByRole('textbox', { name: `Giờ thi đấu · ${h.items[20].label}` });
  fireEvent.change(second, { target: { value: '15/08/2027 20:00' } });
  fireEvent.click(pager().getByRole('button', { name: 'Trang trước' }));
  await waitFor(() =>
    expect(screen.getByRole('textbox', { name: label })).toHaveValue('14/08/2027 18:30:45.123'),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
  await screen.findByText('Đã lưu bản nháp.');
  const patch = h.fetcher.mock.calls.find(([, init]) => init?.method === 'PATCH');
  expect(JSON.parse(String(patch?.[1]?.body))).toEqual({
    expectedRevision: '1',
    items: [
      { itemId: h.items[0].id, scheduledAt: '2027-08-14T11:30:45.123Z' },
      { itemId: h.items[20].id, scheduledAt: '2027-08-15T13:00:00.000Z' },
    ],
  });
}, 20000);

test('whole validation keeps all 380 fixture findings reachable and focuses an affected off-page allocation', async () => {
  const h = harness();
  fireEvent.click(
    await screen.findByRole('button', { name: 'Kiểm tra toàn bộ lịch' }, { timeout: 10000 }),
  );
  expect(await screen.findByText('380 lỗi')).toBeVisible();
  const pager = () => within(screen.getByRole('group', { name: 'Phân trang kết quả kiểm tra' }));
  const seen = new Set<string>();
  for (let page = 1; page <= 19; page++) {
    for (const el of screen.getAllByText(/^Chưa có giờ thi đấu · /)) seen.add(el.textContent!);
    if (page < 19) fireEvent.click(pager().getByRole('button', { name: 'Trang sau' }));
  }
  expect(seen.size).toBe(380);
  expect(screen.getByText('Chưa có giờ thi đấu · 380')).toBeVisible();
  const row = screen.getByText('Chưa có giờ thi đấu · 380').closest('tr')!;
  fireEvent.click(within(row).getByRole('button', { name: 'Đến trận đấu' }));
  const affected = await screen.findByRole('textbox', {
    name: `Giờ thi đấu · ${h.items[379].label}`,
  });
  await waitFor(() => expect(affected.closest('tr')).toHaveFocus());
  expect(h.fetcher.mock.calls.filter(([url]) => String(url).endsWith('/validate'))).toHaveLength(1);
}, 30000);

test('dirty workspace navigation requires explicit discard and cancel keeps corrections', async () => {
  const h = harness();
  const label = `Giờ thi đấu · ${h.items[0].label}`;
  fireEvent.change(await screen.findByRole('textbox', { name: label }, { timeout: 10000 }), {
    target: { value: '14/08/2027 18:30' },
  });
  fireEvent.click(screen.getByRole('link', { name: 'Lập lịch thi đấu' }));
  let dialog = await screen.findByRole('dialog', { name: 'Bỏ thay đổi chưa lưu?' });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Tiếp tục chỉnh sửa' }));
  expect(screen.getByRole('textbox', { name: label })).toHaveValue('14/08/2027 18:30');
  fireEvent.click(screen.getByRole('link', { name: 'Lập lịch thi đấu' }));
  dialog = await screen.findByRole('dialog', { name: 'Bỏ thay đổi chưa lưu?' });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Bỏ thay đổi và tiếp tục' }));
  expect(await screen.findByRole('link', { name: 'Ngoại hạng Anh 2028–2029' })).toBeVisible();
  expect(h.fetcher.mock.calls.filter(([, init]) => init?.method === 'PATCH')).toHaveLength(0);
}, 20000);

test('regeneration requires reason and replacement confirmation, while a failed replacement preserves corrections', async () => {
  const h = harness({ failGenerate: true });
  const label = `Giờ thi đấu · ${h.items[0].label}`;
  fireEvent.change(await screen.findByRole('textbox', { name: label }, { timeout: 10000 }), {
    target: { value: '14/08/2027 18:30' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Sinh lại lịch' }));
  const dialog = await screen.findByRole('dialog', { name: 'Sinh lại lịch · Phiên bản 1' });
  await waitFor(() =>
    expect(within(dialog).getByText(/Toàn bộ ngày giờ và sân đã nhập/)).toBeVisible(),
  );
  const submit = within(dialog).getByRole('button', { name: 'Xác nhận sinh lại' });
  expect(submit).toBeDisabled();
  fireEvent.change(within(dialog).getByRole('textbox', { name: 'Lý do sinh lại lịch' }), {
    target: { value: 'Thay đổi danh sách câu lạc bộ' },
  });
  fireEvent.click(within(dialog).getByRole('checkbox', { name: /Tôi xác nhận thay thế/ }));
  fireEvent.click(submit);
  expect(await within(dialog).findByRole('alert')).toBeVisible();
  fireEvent.click(within(dialog).getByRole('button', { name: 'Tiếp tục chỉnh sửa' }));
  expect(screen.getByRole('textbox', { name: label })).toHaveValue('14/08/2027 18:30');
  const regen = h.fetcher.mock.calls.find(([url]) => String(url).endsWith('/regenerate'));
  expect(JSON.parse(String(regen?.[1]?.body))).toEqual({
    expectedRevision: '1',
    selectedClubIds: clubs.map((c) => c.id),
    replacementConfirmed: true,
    reason: 'Thay đổi danh sách câu lạc bộ',
  });
}, 20000);

test('a lost save response freezes edits and retries the exact intent before explicit current-content review', async () => {
  const h = harness({ unknown: true });
  const label = `Giờ thi đấu · ${h.items[0].label}`;
  const input = await screen.findByRole('textbox', { name: label }, { timeout: 10000 });
  fireEvent.change(input, { target: { value: '14/08/2027 18:30' } });
  fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
  await screen.findByText(/Chưa xác định kết quả lưu/);
  expect(input).toBeDisabled();
  expect(screen.getByRole('combobox', { name: 'Mùa giải' })).toBeDisabled();
  h.options.unknown = false;
  fireEvent.click(screen.getByRole('button', { name: 'Thử lại đúng nội dung' }));
  await screen.findByText(/Dữ liệu đã thay đổi/);
  const attempts = h.fetcher.mock.calls.filter(([, init]) => init?.method === 'PATCH');
  expect(attempts).toHaveLength(2);
  expect(attempts[1][1]?.body).toBe(attempts[0][1]?.body);
  fireEvent.click(screen.getByRole('button', { name: 'Đối chiếu bản hiện tại' }));
  await screen.findByRole('heading', { name: 'So sánh thay đổi' });
  expect(input).toHaveValue('14/08/2027 18:30');
  fireEvent.click(screen.getByRole('button', { name: 'Tải bản hiện tại, bỏ chỉnh sửa' }));
  await waitFor(() => expect(screen.getByRole('textbox', { name: label })).not.toBeDisabled());
  expect(screen.getByRole('textbox', { name: label })).toHaveValue('14/08/2027 18:30');
}, 25000);

test('whole validation asks before saving unsaved corrections and cancel performs neither write nor validation', async () => {
  const h = harness();
  const label = `Giờ thi đấu · ${h.items[0].label}`;
  fireEvent.change(await screen.findByRole('textbox', { name: label }, { timeout: 10000 }), {
    target: { value: '14/08/2027 18:30' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra toàn bộ lịch' }));
  let dialog = await screen.findByRole('dialog', { name: 'Lưu trước khi kiểm tra?' });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Tiếp tục chỉnh sửa' }));
  expect(
    h.fetcher.mock.calls.some(
      ([url, init]) => String(url).endsWith('/validate') || init?.method === 'PATCH',
    ),
  ).toBe(false);
  expect(screen.getByRole('textbox', { name: label })).toHaveValue('14/08/2027 18:30');
  fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra toàn bộ lịch' }));
  dialog = await screen.findByRole('dialog', { name: 'Lưu trước khi kiểm tra?' });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu và kiểm tra' }));
  await screen.findByText('380 lỗi');
  const commands = h.fetcher.mock.calls.filter(
    ([url, init]) => String(url).endsWith('/validate') || init?.method === 'PATCH',
  );
  expect(commands.map(([, init]) => init?.method)).toEqual(['PATCH', 'POST']);
  expect(JSON.parse(String(commands[1][1]?.body))).toEqual({ expectedRevision: '2' });
}, 25000);

test('uncertain generation freezes its selection until the saved result is discovered without another generation', async () => {
  const h = harness({ empty: true, unknownGenerate: true });
  fireEvent.click(
    await screen.findByRole('button', { name: 'Sinh lịch nháp' }, { timeout: 10000 }),
  );
  const dialog = await screen.findByRole('dialog', { name: 'Sinh lịch nháp' });
  await within(dialog).findByText('Manchester United', { selector: 'label' });
  for (const checkbox of within(dialog).getAllByRole('checkbox')) fireEvent.click(checkbox);
  fireEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận sinh lịch' }));
  await within(dialog).findByText(/Chưa xác định kết quả sinh lịch/);
  expect(within(dialog).getByRole('button', { name: 'Hủy' })).toBeDisabled();
  for (const checkbox of within(dialog).getAllByRole('checkbox')) expect(checkbox).toBeDisabled();
  fireEvent.click(within(dialog).getByRole('button', { name: 'Kiểm tra kết quả sinh lịch' }));
  await screen.findByRole('heading', { name: 'Bản nháp · Phiên bản 1' });
  expect(
    h.fetcher.mock.calls.filter(
      ([url, init]) => String(url).endsWith('/schedule-versions') && init?.method === 'POST',
    ),
  ).toHaveLength(1);
}, 20000);

test('a returned version can create an explicit copied successor without resubmitting the club selection', async () => {
  const h = harness({ returned: true });
  fireEvent.click(
    await screen.findByRole('button', { name: 'Tạo bản nháp kế tiếp' }, { timeout: 10000 }),
  );
  const dialog = await screen.findByRole('dialog', { name: 'Tạo bản nháp từ phiên bản 1' });
  fireEvent.change(within(dialog).getByRole('textbox', { name: 'Lý do tạo bản nháp kế tiếp' }), {
    target: { value: 'Bổ sung theo yêu cầu thẩm định' },
  });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Tạo bản nháp kế tiếp' }));
  await screen.findByRole('heading', { name: 'Bản nháp · Phiên bản 2' });
  const create = h.fetcher.mock.calls.find(
    ([url, init]) => String(url).endsWith('/schedule-versions') && init?.method === 'POST',
  );
  expect(JSON.parse(String(create?.[1]?.body))).toEqual({
    predecessorVersionId: versionId,
    replacementReason: 'Bổ sung theo yêu cầu thẩm định',
  });
}, 20000);

test('version pagination reaches the current off-page draft without discarding its corrections', async () => {
  const h = harness({ versionCount: 21 });
  const label = `Giờ thi đấu · ${h.items[0].label}`;
  fireEvent.change(await screen.findByRole('textbox', { name: label }, { timeout: 10000 }), {
    target: { value: '14/08/2027 18:30' },
  });
  const pager = within(screen.getByRole('group', { name: 'Phân trang phiên bản lịch' }));
  fireEvent.click(pager.getByRole('button', { name: 'Trang sau' }));
  await screen.findByRole('button', { name: /Phiên bản 21/ });
  expect(screen.getByRole('textbox', { name: label })).toHaveValue('14/08/2027 18:30');
  expect(
    h.fetcher.mock.calls.some(([url]) => String(url).includes('schedule-versions?page=2')),
  ).toBe(true);
}, 20000);

test('responsible read-only managers can inspect exact HCM allocations without writer actions', async () => {
  harness({ readOnly: true, allocated: true });
  expect(await screen.findByText('14/08/2027 18:30:45.123', {}, { timeout: 10000 })).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Lưu bản nháp' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Sinh lại lịch' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Kiểm tra toàn bộ lịch' })).toBeEnabled();
}, 15000);

test('administrator status alone does not reveal scheduling content or business navigation', async () => {
  const h = harness({ admin: true });
  expect(
    await screen.findByRole('heading', { name: 'Bạn chưa có quyền truy cập' }, { timeout: 10000 }),
  ).toBeVisible();
  expect(screen.queryByRole('link', { name: 'Lập lịch thi đấu' })).not.toBeInTheDocument();
  expect(h.fetcher.mock.calls.some(([url]) => String(url).includes('/schedule-'))).toBe(false);
}, 15000);

test('truncated validation data is reported as incomplete instead of claiming full-schedule validity', async () => {
  harness({ incompleteValidation: true });
  fireEvent.click(
    await screen.findByRole('button', { name: 'Kiểm tra toàn bộ lịch' }, { timeout: 10000 }),
  );
  expect(await screen.findByText(/Kết quả kiểm tra chưa đầy đủ/)).toBeVisible();
  expect(screen.queryByText('380 lỗi')).not.toBeInTheDocument();
}, 15000);

test('a failed version read can be retried without being mistaken for an empty schedule', async () => {
  const h = harness({ failRead: true });
  const alert = await screen.findByRole('alert', {}, { timeout: 10000 });
  expect(screen.queryByText('Chưa có bản nháp lịch thi đấu.')).not.toBeInTheDocument();
  h.options.failRead = false;
  fireEvent.click(within(alert).getByRole('button', { name: 'Thử lại' }));
  expect(await screen.findByRole('heading', { name: 'Bản nháp · Phiên bản 1' })).toBeVisible();
}, 15000);

test('invalid calendar text remains correctable and is never sent as a null allocation', async () => {
  const h = harness();
  const input = await screen.findByRole(
    'textbox',
    { name: `Giờ thi đấu · ${h.items[0].label}` },
    { timeout: 10000 },
  );
  fireEvent.change(input, { target: { value: '31/02/2027 18:30' } });
  fireEvent.blur(input);
  expect(screen.getByText('Ngày giờ không hợp lệ.')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Lưu bản nháp' })).toBeDisabled();
  expect(h.fetcher.mock.calls.some(([, init]) => init?.method === 'PATCH')).toBe(false);
}, 15000);

test('round and club filters retain edits while paging only the requested allocation set', async () => {
  const h = harness();
  const label = `Giờ thi đấu · ${h.items[0].label}`;
  fireEvent.change(await screen.findByRole('textbox', { name: label }, { timeout: 10000 }), {
    target: { value: '14/08/2027 18:30' },
  });
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Vòng đấu' }));
  fireEvent.click(await screen.findByRole('option', { name: 'Vòng 3' }));
  await screen.findByRole('textbox', { name: `Giờ thi đấu · ${h.items[20].label}` });
  expect(
    within(screen.getByRole('group', { name: 'Phân trang trận đấu' })).getByText(
      /tổng số 10 kết quả/,
    ),
  ).toBeVisible();
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Câu lạc bộ' }));
  fireEvent.click(await screen.findByRole('option', { name: 'MUN · Manchester United' }));
  await waitFor(() =>
    expect(
      within(screen.getByRole('group', { name: 'Phân trang trận đấu' })).getByText(
        /tổng số 1 kết quả/,
      ),
    ).toBeVisible(),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
  await screen.findByText('Đã lưu bản nháp.');
  const patch = h.fetcher.mock.calls.find(([, init]) => init?.method === 'PATCH');
  expect(JSON.parse(String(patch?.[1]?.body)).items).toEqual([
    { itemId: h.items[0].id, scheduledAt: '2027-08-14T11:30:00.000Z' },
  ]);
}, 25000);
