import { afterEach, expect, test, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { reviewFixture, versionId, id } from './phase-4-initial-review.fixture';
vi.setConfig({ testTimeout: 20000 });
afterEach(() => vi.unstubAllGlobals());
async function open(label = 'Duyệt và công bố', title = 'Duyệt và công bố lịch ban đầu?') {
  fireEvent.click(await screen.findByRole('button', { name: label }, { timeout: 10000 }));
  const dialog = await screen.findByRole('dialog', { name: title });
  return dialog;
}
function intercept(
  h: ReturnType<typeof reviewFixture>,
  handler: (path: string, init?: RequestInit) => Promise<Response | undefined>,
) {
  const original = h.fetcher.getMockImplementation()!;
  h.fetcher.mockImplementation(
    async (input, init) =>
      (await handler(new URL(String(input), 'https://whistle.test').pathname, init)) ??
      original(input, init),
  );
}
const failure = (status: number, code: string) =>
  Response.json({ error: { code }, requestId: 'pr197' }, { status });
test('PR197 saving while history is visible refreshes events without resetting the editor tab', async () => {
  const h = reviewFixture({ actor: 'preparer', state: 'DRAFT' });
  const original = h.fetcher.getMockImplementation()!;
  let saved = false;
  intercept(h, async (p, i) => {
    const response = await original(p, i);
    if (i?.method === 'PATCH') saved = true;
    if (p.endsWith('/history')) {
      const b = await response.json();
      b.data[0].reason = saved ? 'Cập nhật mới đã lưu' : 'Lịch sử trước khi lưu';
      return Response.json(b);
    }
    return response;
  });
  const [input] = await screen.findAllByRole(
    'textbox',
    { name: `Giờ thi đấu · ${h.items[0].label}` },
    { timeout: 10000 },
  );
  fireEvent.change(input, { target: { value: '15/08/2027 18:30' } });
  fireEvent.click(screen.getByRole('button', { name: 'Lịch sử thao tác' }));
  await screen.findByText('Lý do: Lịch sử trước khi lưu');
  fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
  await screen.findByText('Lý do: Cập nhật mới đã lưu');
  expect(screen.getByRole('button', { name: 'Lịch sử thao tác' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});
test.each(['detail', 'validation', 'history'])(
  'PR197 concealed read loss clears protected state at %s',
  async (location) => {
    const h = reviewFixture();
    await screen.findByRole('heading', { name: 'Chờ duyệt · Phiên bản 2' }, { timeout: 10000 });
    intercept(h, async (p) => {
      if (
        (location === 'detail' && p.endsWith(versionId)) ||
        (location === 'validation' && p.endsWith('/validate')) ||
        (location === 'history' && p.endsWith('/history'))
      )
        return failure(404, 'NOT_FOUND');
    });
    if (location === 'history')
      fireEvent.click(screen.getByRole('button', { name: 'Lịch sử thao tác' }));
    else await open();
    await screen.findByText('Bạn không còn quyền xem lịch của mùa giải này.');
    expect(screen.queryByText('Trần Quốc Bảo · NV020')).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  },
);
test.each([false, true])(
  'PR197 CSRF rejection refreshes token while retaining intent, unknown=%s',
  async (unknown) => {
    const h = reviewFixture({ unknown });
    let calls = 0;
    intercept(h, async (p) => {
      if (p.endsWith('/approve') && ++calls === (unknown ? 2 : 1))
        return failure(403, 'CSRF_REJECTED');
    });
    const d = await open();
    const confirm = within(d).getByRole('button', { name: 'Duyệt và công bố' });
    await waitFor(() => expect(confirm).toBeEnabled());
    fireEvent.click(confirm);
    if (unknown) {
      await within(d).findByText(/Chưa xác định được kết quả/);
      fireEvent.click(within(d).getByRole('button', { name: 'Xác minh lại kết quả' }));
    }
    await within(d).findByRole('alert');
    expect(
      screen.queryByText('Bạn không còn quyền xem lịch của mùa giải này.'),
    ).not.toBeInTheDocument();
    fireEvent.click(
      within(d).getByRole('button', { name: unknown ? 'Xác minh lại kết quả' : 'Thử lại yêu cầu' }),
    );
    await screen.findByRole('heading', { name: 'Đã duyệt · Phiên bản 2' });
    const requests = h.fetcher.mock.calls.filter(([p]) => String(p).endsWith('/approve'));
    expect(new Set(requests.map(([, i]) => i?.body)).size).toBe(1);
    expect(
      new Set(requests.map(([, i]) => new Headers(i?.headers).get('Idempotency-Key'))).size,
    ).toBe(1);
    expect(h.fetcher.mock.calls.filter(([p]) => String(p).endsWith('/auth/csrf'))).toHaveLength(2);
  },
);
test('a definite rejection after a CSRF retry allows the reason to be corrected', async () => {
  const h = reviewFixture();
  let attempts = 0;
  intercept(h, async (path) => {
    if (!path.endsWith('/return')) return;
    attempts++;
    if (attempts === 1) return failure(403, 'CSRF_REJECTED');
    if (attempts === 2) return failure(400, 'VALIDATION_FAILED');
  });
  const d = await open('Trả lại bổ sung', 'Trả lại lịch để bổ sung?');
  const reason = within(d).getByRole('textbox', { name: 'Lý do' });
  await waitFor(() => expect(reason).toBeEnabled());
  fireEvent.change(reason, { target: { value: 'Bổ sung căn cứ.' } });
  const confirm = within(d).getByRole('button', { name: 'Trả lại bổ sung' });
  fireEvent.click(confirm);
  fireEvent.click(await within(d).findByRole('button', { name: 'Thử lại yêu cầu' }));
  await within(d).findByText('Vui lòng kiểm tra dữ liệu đã nhập.');
  expect(reason).toBeEnabled();
  expect(reason).toHaveValue('Bổ sung căn cứ.');
  fireEvent.change(reason, { target: { value: 'Bổ sung sân thi đấu.' } });
  fireEvent.click(confirm);
  await screen.findByRole('heading', { name: 'Trả lại bổ sung · Phiên bản 2' });
  expect(h.commands[0].body.reason).toBe('Bổ sung sân thi đấu.');
});

test('PR197 write denial preserves readable draft and unsaved allocations', async () => {
  const h = reviewFixture({ actor: 'preparer', state: 'DRAFT' });
  const [input] = await screen.findAllByRole(
    'textbox',
    { name: `Giờ thi đấu · ${h.items[0].label}` },
    { timeout: 10000 },
  );
  intercept(h, async (p, i) => {
    if (p.endsWith(versionId) && i?.method === 'PATCH') return failure(403, 'ACCESS_DENIED');
  });
  fireEvent.change(input, { target: { value: '15/08/2027 18:30' } });
  fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
  await screen.findByRole('alert');
  expect(input).toBeInTheDocument();
  expect(input).toHaveValue('15/08/2027 18:30');
  expect(
    screen.queryByText('Bạn không còn quyền xem lịch của mùa giải này.'),
  ).not.toBeInTheDocument();
});
test('PR197 changing the review basis without a version revision requires explicit adoption', async () => {
  const h = reviewFixture();
  await screen.findByRole('heading', { name: 'Chờ duyệt · Phiên bản 2' }, { timeout: 10000 });
  const original = h.fetcher.getMockImplementation()!;
  intercept(h, async (p, init) => {
    if (p.endsWith(versionId) || p.endsWith('/validate')) {
      const r = await original(p, init);
      const b = await r.json();
      b.data.currentBasisDigest = 'c'.repeat(64);
      return Response.json(b);
    }
  });
  const d = await open();
  await within(d).findByRole('alert');
  expect(within(d).getByRole('button', { name: 'Duyệt và công bố' })).toBeDisabled();
  expect(h.commands).toEqual([]);
  fireEvent.click(within(d).getByRole('button', { name: 'Tải lại để xem xét' }));
  fireEvent.click(await within(d).findByRole('button', { name: 'Dùng bản hiện tại để xem xét' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  const fresh = await open();
  await waitFor(() =>
    expect(within(fresh).getByRole('button', { name: 'Duyệt và công bố' })).toBeEnabled(),
  );
});
test('PR197 a competing recorded decision releases unknown recovery only through explicit conflict adoption', async () => {
  const h = reviewFixture();
  await screen.findByRole('heading', { name: 'Chờ duyệt · Phiên bản 2' }, { timeout: 10000 });
  const original = h.fetcher.getMockImplementation()!;
  let sent = false;
  intercept(h, async (p, init) => {
    if (p.endsWith('/return')) {
      if (!sent) {
        sent = true;
        throw new TypeError('lost before commit');
      }
      return failure(409, 'STATE_CONFLICT');
    }
    if (sent && p.endsWith('/history'))
      return Response.json({
        data: [
          {
            id: id(900),
            objectId: versionId,
            actorId: id(99),
            actionCode: 'SCHEDULE_REJECTED',
            outcome: 'SUCCESS',
            reason: 'Quyết định khác',
            before: { state: 'PENDING', revision: '4' },
            after: { state: 'REJECTED', revision: '5' },
          },
        ],
        meta: { page: 1, pageSize: 100, total: 1 },
        requestId: 'pr197',
      });
    if (sent && p.endsWith(versionId)) {
      const r = await original(p, init);
      const b = await r.json();
      Object.assign(b.data, { state: 'REJECTED', revision: '5' });
      return Response.json(b);
    }
  });
  const d = await open('Trả lại bổ sung', 'Trả lại lịch để bổ sung?');
  const reason = within(d).getByRole('textbox', { name: 'Lý do' });
  await waitFor(() => expect(reason).toBeEnabled());
  fireEvent.change(reason, { target: { value: 'Bổ sung căn cứ.' } });
  fireEvent.click(within(d).getByRole('button', { name: 'Trả lại bổ sung' }));
  await within(d).findByText(/Chưa xác định được kết quả/);
  fireEvent.click(within(d).getByRole('button', { name: 'Xác minh lại kết quả' }));
  await within(d).findByRole('alert');
  fireEvent.click(within(d).getByRole('button', { name: 'Đối chiếu kết quả đã gửi' }));
  const adopt = await within(d).findByRole('button', { name: 'Dùng bản hiện tại để xem xét' });
  expect(within(d).getByRole('textbox', { name: 'Lý do' })).toHaveValue('Bổ sung căn cứ.');
  fireEvent.click(adopt);
  await screen.findByRole('heading', { name: 'Đã từ chối · Phiên bản 2' });
});
test('PR197 recovery refuses a detail read older than the successful history transition', async () => {
  const h = reviewFixture({ actor: 'preparer', state: 'DRAFT', unknown: true });
  const original = h.fetcher.getMockImplementation()!;
  let stale = false;
  intercept(h, async (p, init) => {
    if (stale && p.endsWith(versionId) && (init?.method ?? 'GET') === 'GET') {
      const r = await original(p, init);
      const b = await r.json();
      b.data.revision = '4';
      return Response.json(b);
    }
  });
  const d = await open('Nộp duyệt lịch', 'Nộp duyệt lịch ban đầu?');
  const submit = within(d).getByRole('button', { name: 'Xác nhận nộp duyệt' });
  await waitFor(() => expect(submit).toBeEnabled());
  fireEvent.click(submit);
  await within(d).findByText(/Chưa xác định được kết quả/);
  stale = true;
  fireEvent.click(within(d).getByRole('button', { name: 'Đối chiếu kết quả đã gửi' }));
  await within(d).findByRole('alert');
  expect(within(d).getByRole('button', { name: 'Hủy' })).toBeDisabled();
  stale = false;
  fireEvent.click(within(d).getByRole('button', { name: 'Đối chiếu kết quả đã gửi' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
});
test('PR197 receipt replay cannot swallow a different subsequent command', async () => {
  const h = reviewFixture({ actor: 'preparer', state: 'DRAFT', unknown: true });
  const d = await open('Nộp duyệt lịch', 'Nộp duyệt lịch ban đầu?');
  const submit = within(d).getByRole('button', { name: 'Xác nhận nộp duyệt' });
  await waitFor(() => expect(submit).toBeEnabled());
  fireEvent.click(submit);
  await within(d).findByText(/Chưa xác định được kết quả/);
  fireEvent.click(within(d).getByRole('button', { name: 'Đối chiếu kết quả đã gửi' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  const w = await open('Rút lịch đã nộp', 'Rút lịch đã nộp?');
  const confirm = within(w).getByRole('button', { name: 'Xác nhận rút lịch' });
  await waitFor(() => expect(confirm).toBeEnabled());
  fireEvent.click(confirm);
  await within(w).findByText(/Chưa xác định được kết quả/);
  fireEvent.click(within(w).getByRole('button', { name: 'Đối chiếu kết quả đã gửi' }));
  await screen.findByRole('heading', { name: 'Đã rút · Phiên bản 2' });
  expect(h.commands.map((c) => c.action)).toEqual(['submit', 'withdraw']);
});
