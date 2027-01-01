import { afterEach, expect, test, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { ReportsPage, ReportsWorkspace } from '../src/features/reports/ReportsWorkspace';
import { resultIds, resultUi } from './phase-5-ui.fixture';

const seasonId = resultIds[3];
const key = 'a'.repeat(64);
const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const view = {
  season: { id: seasonId, name: 'Mùa thử' },
  form: 'BM5.1',
  date: '2026-12-29',
  previewKey: key,
  exportable: true,
  conditions: [] as string[],
  notices: [],
  page: 1,
  pageSize: 20,
  total: 21,
};
function resultResponse({ page, pageSize, total, ...data }: typeof view & { rows: unknown[] }) {
  return Response.json({ data, meta: { page, pageSize, total }, requestId: 'p7' });
}
function page(n: number, replacement?: string) {
  return resultResponse({
    ...view,
    previewKey: replacement ?? key,
    page: n,
    rows: Array.from({ length: n === 1 ? 20 : 1 }, (_, i) => ({
      team: replacement && i === 0 ? 'CLB vừa cập nhật' : 'CLB ' + ((n - 1) * 20 + i + 1),
      rank: 1,
      played: 1,
      wins: 0,
      draws: 1,
      losses: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      goalDifference: 0,
      points: '1',
    })),
  });
}
async function open(fetcher: typeof fetch) {
  return resultUi(fetcher, <ReportsWorkspace seasonId={seasonId} />);
}
const button = (name: RegExp) => screen.findByRole('button', { name });
test('explicit refresh accepts a new basis in a single request without a conflict', async () => {
  let reads = 0;
  await open(async () => page(1, ++reads === 1 ? undefined : 'b'.repeat(64)));
  await screen.findByText('CLB 1');
  expect(screen.getByText(/Ngày tổng hợp/)).not.toHaveTextContent(/\d+ dòng/);
  fireEvent.click(await button(/Làm mới/));
  await screen.findByText('CLB vừa cập nhật');
  expect(reads).toBe(2);
  expect(screen.queryByRole('alert')).toBeNull();
});
test('a changed basis during paging discards the old page and returns to page one', async () => {
  const pages: number[] = [];
  await open(async (url) => {
    const n = String(url).includes('page=2') ? 2 : 1;
    pages.push(n);
    return page(n, pages.length === 1 ? undefined : 'b'.repeat(64));
  });
  await screen.findByText('CLB 1');
  fireEvent.click(await button(/Trang sau/));
  await screen.findByText('CLB 20');
  expect(screen.getByRole('alert')).toHaveTextContent(/thay đổi/);
  expect(screen.getByText('CLB vừa cập nhật')).toBeVisible();
  expect(screen.queryByText('CLB 1')).toBeNull();
  expect(pages).toEqual([1, 2, 1]);
  expect(await button(/Trang trước/)).toBeDisabled();
});
test('scoring contexts keep one number and one total across paired rows', async () => {
  await open(async (url) =>
    String(url).includes('BM5.2')
      ? resultResponse({
          ...view,
          form: 'BM5.2',
          total: 1,
          rows: [
            {
              no: 1,
              total: 5,
              contexts: [
                { name: 'An', club: 'Đội A', category: 'U21' },
                { name: 'An Nguyễn', club: 'Đội B', category: 'Không thuộc U21' },
              ],
            },
          ],
        })
      : page(1),
  );
  await screen.findByText('CLB 1');
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Loại báo cáo' }));
  fireEvent.click(await screen.findByRole('option', { name: 'Danh sách cầu thủ ghi bàn' }));
  await screen.findByText('An Nguyễn');
  expect(screen.getByText(/Ngày tổng hợp/)).not.toHaveTextContent(/\d+ dòng/);
  const [, first, second] = screen.getAllByRole('row');
  const cells = within(first).getAllByRole('cell');
  expect(cells.map((c) => c.textContent)).toEqual(['1', 'An', 'Đội A', 'U21', '5']);
  for (const i of [0, 4]) expect(cells[i]).toHaveAttribute('rowspan', '2');
  expect(
    within(second)
      .getAllByRole('cell')
      .map((c) => c.textContent),
  ).toEqual(['An Nguyễn', 'Đội B', 'Không thuộc U21']);
});
test.each([
  [500, 'INTERNAL_ERROR'],
  [503, 'TEMPORARILY_UNAVAILABLE'],
  [401, 'SESSION_EXPIRED'],
] as const)(
  'workbook failure %i preserves the safe code and clears only expired sessions',
  async (status, code) => {
    const { client, store } = resultUi(
      async () =>
        Response.json({ error: { code, message: 'private detail' }, requestId: 'p7' }, { status }),
      <div />,
    );
    await expect(
      client.requestWorkbook(
        '/seasons/' + seasonId + '/reports/BM5.1/export',
        key,
        new AbortController().signal,
      ),
    ).rejects.toMatchObject({
      status,
      code,
      requestId: 'p7',
      message:
        status === 500
          ? 'Không thể hoàn tất yêu cầu. Vui lòng thử lại sau.'
          : expect.not.stringContaining('private detail'),
    });
    expect(!!store.getSnapshot().session).toBe(status !== 401);
    if (status === 401) expect(store.getSnapshot().notice).toMatch(/hết hạn/);
  },
);
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
test('season lookup failure can be retried beside the selector without losing the preview', async () => {
  let attempts = 0;
  resultUi(
    async (url) => {
      if (!String(url).includes('/results-seasons')) return page(1);
      if (++attempts === 1)
        return Response.json(
          { error: { code: 'DEPENDENCY_UNAVAILABLE' }, requestId: 'p7' },
          { status: 503 },
        );
      return Response.json({ data: [], meta: { total: 0 }, requestId: 'p7' });
    },
    <MemoryRouter>
      <ReportsPage seasonId={seasonId} />
    </MemoryRouter>,
  );
  await screen.findByText('CLB 1');
  await screen.findByRole('alert');
  const picker = within(screen.getByRole('group', { name: 'Mùa giải' }));
  expect(picker.getByRole('combobox', { name: 'Mùa giải' })).toBeVisible();
  expect(picker.getByRole('alert')).toHaveTextContent('Không thể tải danh sách mùa giải');
  fireEvent.click(picker.getByRole('button', { name: 'Thử lại' }));
  await waitFor(() => expect(attempts).toBe(2));
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.getByText('CLB 1')).toBeVisible();
});
test('page two replaces the first twenty rows', async () => {
  await open(async (url) => page(String(url).includes('page=2') ? 2 : 1));
  await screen.findByText('CLB 20');
  expect(screen.getByText(/Cuộn ngang trong bảng/)).toBeInTheDocument();
  fireEvent.click(await button(/Trang sau/i));
  await screen.findByText('CLB 21');
  expect(screen.queryByText('CLB 1')).toBeNull();
});
test('pages above twenty discard the late response from the previous form', async () => {
  let finish!: (r: Response) => void;
  const delayed = new Promise<Response>((resolve) => {
    finish = resolve;
  });
  const fetcher = vi.fn<typeof fetch>(async (url) => {
    if (String(url).includes('BM5.2'))
      return resultResponse({ ...view, form: 'BM5.2', rows: [], total: 0 });
    return String(url).includes('page=2') ? delayed : page(1);
  });
  await open(fetcher);
  await screen.findByText('CLB 1');
  fireEvent.click(await button(/Trang sau/i));
  await waitFor(() =>
    expect(fetcher.mock.calls.some(([url]) => String(url).includes('page=2'))).toBe(true),
  );
  fireEvent.mouseDown(screen.getByRole('combobox', { name: /Loại báo cáo/i }));
  fireEvent.click(await screen.findByRole('option', { name: 'Danh sách cầu thủ ghi bàn' }));
  await screen.findByText(/chưa có cầu thủ|không có cầu thủ/i);
  expect(screen.queryByText(/Cuộn ngang trong bảng/)).toBeNull();
  await act(async () => {
    finish(page(2));
    await delayed;
  });
  expect(screen.queryByText('CLB 21')).toBeNull();
  expect(screen.queryByRole('alert')).toBeNull();
});
test('both forms explain the first-result gate and withhold export', async () => {
  await open(async (url) => {
    const standings = !String(url).includes('BM5.2');
    return resultResponse({
      ...view,
      form: standings ? 'BM5.1' : 'BM5.2',
      exportable: false,
      conditions: ['NO_OFFICIAL_RESULT'],
      total: standings ? 1 : 0,
      rows: standings
        ? [
            {
              team: 'CLB A',
              rank: 1,
              played: 0,
              wins: 0,
              draws: 0,
              losses: 0,
              goalsFor: 0,
              goalsAgainst: 0,
              goalDifference: 0,
              points: '0',
            },
          ]
        : [],
    });
  });
  const blocked = async () => {
    await screen.findByText(/chưa có.*kết quả chính thức/i);
    expect(screen.queryByRole('button', { name: /Xuất XLSX/i })?.matches(':enabled')).toBeFalsy();
  };
  await screen.findByText('CLB A');
  await blocked();
  fireEvent.mouseDown(screen.getByRole('combobox', { name: /Loại báo cáo/i }));
  fireEvent.click(await screen.findByRole('option', { name: 'Danh sách cầu thủ ghi bàn' }));
  await waitFor(() => expect(screen.queryByText('CLB A')).toBeNull());
  await blocked();
});
test('failed preview announces failure and withholds export', async () => {
  await open(
    async () =>
      new Response(
        JSON.stringify({
          error: { code: 'TEMPORARILY_UNAVAILABLE', message: 'Không thể tải báo cáo.' },
          requestId: 'p7',
        }),
        { status: 503, headers: { 'Content-Type': 'application/json' } },
      ),
  );
  expect((await screen.findByRole('alert')).textContent).toMatch(/không thể|thử lại/i);
  expect(screen.queryByRole('button', { name: /Xuất XLSX/i })?.matches(':enabled')).toBeFalsy();
});
test.each([mime, 'text/html'])('explicit confirmation protects download of %s', async (type) => {
  const create = vi.fn(() => 'blob:report'),
    revoke = vi.fn();
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL = create;
      static revokeObjectURL = revoke;
    },
  );
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  const requests: RequestInit[] = [];
  await open(async (url, init) => {
    if (!String(url).includes('/export')) return page(1);
    expect(String(url)).not.toContain(key);
    requests.push(init!);
    return new Response(new Uint8Array([80, 75, 3, 4]), {
      headers: {
        'Content-Type': type,
        'Content-Length': '4',
        'Content-Disposition': 'attachment; filename="report.xlsx"',
      },
    });
  });
  const trigger = await button(/Xuất XLSX/i);
  trigger.focus();
  fireEvent.click(trigger);
  fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /Hủy/i }));
  await waitFor(() => expect(document.activeElement).toBe(trigger));
  expect(requests).toHaveLength(0);
  fireEvent.click(await button(/Xuất XLSX/i));
  fireEvent.click(
    within(await screen.findByRole('dialog')).getByRole('button', { name: /Xác nhận|Tải xuống/i }),
  );
  await waitFor(() => expect(requests).toHaveLength(1));
  expect(new Headers(requests[0].headers).get('X-Report-Preview')).toBe(key);
  if (type === mime) {
    await waitFor(() => expect(revoke).toHaveBeenCalledWith('blob:report'));
    expect(click).toHaveBeenCalledTimes(1);
  } else {
    await screen.findByRole('alert');
    expect(create).not.toHaveBeenCalled();
    expect(click).not.toHaveBeenCalled();
  }
});
test('409 BASIS_CHANGED requires fresh review and explicit confirmation with the new key', async () => {
  const freshKey = 'b'.repeat(64);
  const sent: (string | null)[] = [];
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  await open(async (url, init) => {
    if (!String(url).includes('/export')) {
      if (!sent.length) return page(1);
      return page(1, freshKey);
    }
    sent.push(new Headers(init?.headers).get('X-Report-Preview'));
    return new Response(
      JSON.stringify({
        error: { code: 'BASIS_CHANGED', message: 'Dữ liệu đã thay đổi. Vui lòng xem lại báo cáo.' },
        requestId: 'p7',
      }),
      { status: 409, headers: { 'Content-Type': 'application/json' } },
    );
  });
  async function confirm(previousAttempts: number) {
    fireEvent.click(await button(/Xuất XLSX/i));
    const dialog = await screen.findByRole('dialog');
    expect(sent).toHaveLength(previousAttempts);
    fireEvent.click(within(dialog).getByRole('button', { name: /Xác nhận|Tải xuống/i }));
  }
  await screen.findByText('CLB 1');
  await confirm(0);
  expect((await screen.findByRole('alert')).textContent).toMatch(/thay đổi|xem lại/i);
  expect(sent).toEqual([key]);
  expect(click).not.toHaveBeenCalled();
  const reload = await waitFor(() => {
    if (screen.queryByText('CLB vừa cập nhật')) return null;
    expect(screen.queryByRole('button', { name: /Xuất XLSX/i })?.matches(':enabled')).toBeFalsy();
    const action = screen.getByRole('button', { name: /Xem lại|Tải lại|Làm mới/i });
    expect(action).toBeEnabled();
    return action;
  });
  if (reload) fireEvent.click(reload);
  await screen.findByText('CLB vừa cập nhật');
  await confirm(1);
  await waitFor(() => expect(sent).toEqual([key, freshKey]));
  expect(click).not.toHaveBeenCalled();
});
test('protected images remain image-only', async () => {
  const { client } = resultUi(
    async (url) =>
      new Response(new Uint8Array([1]), {
        headers: { 'Content-Type': String(url).endsWith('logo') ? 'image/png' : mime },
      }),
    <div />,
  );
  expect((await client.requestFile('/media/logo')).type).toBe('image/png');
  await expect(client.requestFile('/media/book')).rejects.toThrow();
});
