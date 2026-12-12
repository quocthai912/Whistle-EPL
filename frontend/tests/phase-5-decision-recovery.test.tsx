import { expect, test, vi } from 'vitest';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { ResultDecisionRecovery } from '../src/features/results/ResultDecisionRecovery';
import { reportFixture, resultResponse, resultUi } from './phase-5-ui.fixture';
import type { ReportValidation } from '../src/features/results/results-model';

test('freezes an unknown confirmation and explicitly reconciles the same payload and request key once', async () => {
  const report = reportFixture();
  report.state = 'PENDING';
  report.allowedActions = ['CONFIRM'];
  const validation: ReportValidation = {
    versionId: report.id,
    validatedRevision: report.revision,
    contentDigest: report.contentDigest,
    basisDigest: report.currentBasisDigest,
    totalFindings: 0,
    blockingCount: 0,
    countsByCategory: {},
    countsBySeverity: {},
    findings: [],
  };
  const requests: { body: string; key: string | undefined }[] = [];
  resultUi(
    async (_url, init) => {
      if (init?.method === 'POST') {
        requests.push({
          body: String(init.body),
          key: (init.headers as Record<string, string>)['Idempotency-Key'],
        });
        if (requests.length === 1) throw new TypeError('Lost successful response');
        return resultResponse({ id: report.id, revision: '2', relatedId: report.matchId });
      }
      return resultResponse({
        ...report,
        revision: '2',
        state: 'CONFIRMED',
        officialVersionId: report.id,
        allowedActions: [],
      });
    },
    <ResultDecisionRecovery
      reviewed={report}
      action="confirm"
      validation={validation}
      onUpdated={() => {}}
      onClose={() => {}}
      onGuardChange={() => {}}
      onAccessLost={() => {}}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Xác nhận kết quả chính thức' }));
  await screen.findByText('Chưa xác định kết quả quyết định. Giữ nguyên yêu cầu và xác minh lại.');
  expect(requests).toHaveLength(1);
  fireEvent.click(screen.getByRole('button', { name: 'Xác minh cùng quyết định' }));
  await waitFor(() => expect(requests).toHaveLength(2));
  expect(requests[0].key).toMatch(/^[0-9a-f-]{36}$/);
  expect(requests[1]).toEqual(requests[0]);
  await screen.findByText('Quyết định đã được ghi nhận.');
}, 20000);

function decisionFixture() {
  const report = reportFixture();
  report.state = 'PENDING';
  report.allowedActions = ['CONFIRM', 'RETURN', 'REJECT'];
  const validation: ReportValidation = {
    versionId: report.id,
    validatedRevision: report.revision,
    contentDigest: report.contentDigest,
    basisDigest: report.currentBasisDigest,
    totalFindings: 0,
    blockingCount: 0,
    countsByCategory: {},
    countsBySeverity: {},
    findings: [],
  };
  return { report, validation };
}
function failedResponse(status: number, code: string) {
  return new Response(JSON.stringify({ error: { code }, requestId: 'result-failure' }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

test('a 409 preserves reason and requires current-versus-reviewed comparison before starting another review', async () => {
  const { report } = decisionFixture();
  const requests: string[] = [];
  const updates: unknown[] = [];
  resultUi(
    async (_url, init) => {
      if (init?.method === 'POST') {
        requests.push(String(init.body));
        return failedResponse(409, 'BASIS_CHANGED');
      }
      return resultResponse({
        ...report,
        revision: '2',
        state: 'RETURNED',
        allowedActions: [],
        decisionReason: 'Một quyết định khác',
      });
    },
    <ResultDecisionRecovery
      reviewed={report}
      action="return"
      onUpdated={(detail) => updates.push(detail)}
      onClose={() => {}}
      onGuardChange={() => {}}
      onAccessLost={() => {}}
    />,
  );
  fireEvent.change(screen.getByRole('textbox', { name: 'Lý do quyết định' }), {
    target: { value: 'Giữ nguyên lý do đang nhập' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Trả lại bổ sung' }));
  await screen.findByText(
    'Căn cứ hiện tại đã thay đổi. So sánh và xem xét lại trước khi quyết định.',
  );
  fireEvent.click(screen.getByRole('button', { name: 'Tải bản hiện tại để so sánh' }));
  await screen.findByRole('table', { name: 'Đã xem và hiện tại' });
  expect(screen.getByRole('textbox', { name: 'Lý do quyết định' })).toHaveValue(
    'Giữ nguyên lý do đang nhập',
  );
  expect(requests).toHaveLength(1);
  expect(updates).toHaveLength(0);
  fireEvent.click(screen.getByRole('button', { name: 'Dùng bản hiện tại để xem xét lại' }));
  expect(updates).toHaveLength(1);
  expect(requests).toHaveLength(1);
}, 20000);

test('session loss clears protected decision presentation and ignores a late successful response', async () => {
  const { report, validation } = decisionFixture();
  let release!: (response: Response) => void;
  const updates: unknown[] = [];
  const pending = new Promise<Response>((resolve) => {
    release = resolve;
  });
  const h = resultUi(
    async () => pending,
    <ResultDecisionRecovery
      reviewed={report}
      action="confirm"
      validation={validation}
      onUpdated={(detail) => updates.push(detail)}
      onClose={() => {}}
      onGuardChange={() => {}}
      onAccessLost={() => {}}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Xác nhận kết quả chính thức' }));
  act(() => h.store.clear());
  expect(
    screen.getByText('Phiên đăng nhập đã thay đổi. Tải lại biên bản trong phiên hiện tại.'),
  ).toBeInTheDocument();
  expect(screen.queryByText(/Manchester United/)).not.toBeInTheDocument();
  await act(async () =>
    release(resultResponse({ id: report.id, revision: '2', relatedId: report.matchId })),
  );
  expect(updates).toHaveLength(0);
}, 20000);

test('changing props after an unknown outcome cannot replace the frozen target, payload or key', async () => {
  const { report, validation } = decisionFixture();
  const requests: { url: string; body: string; key: string | undefined }[] = [];
  const renderDecision = (detail: typeof report) => (
    <ResultDecisionRecovery
      reviewed={detail}
      action="confirm"
      validation={validation}
      onUpdated={() => {}}
      onClose={() => {}}
      onGuardChange={() => {}}
      onAccessLost={() => {}}
    />
  );
  const h = resultUi(async (url, init) => {
    if (init?.method === 'POST') {
      requests.push({
        url: String(url),
        body: String(init.body),
        key: (init.headers as Record<string, string>)['Idempotency-Key'],
      });
      if (requests.length === 1) throw new TypeError('Lost response');
      return resultResponse({ id: report.id, revision: '2', relatedId: report.matchId });
    }
    return resultResponse({ ...report, revision: '2', state: 'CONFIRMED' });
  }, renderDecision(report));
  fireEvent.click(screen.getByRole('button', { name: 'Xác nhận kết quả chính thức' }));
  await screen.findByRole('button', { name: 'Xác minh cùng quyết định' });
  h.rerender(
    renderDecision({ ...report, id: '20000000-0000-4000-8000-000000000099', revision: '9' }),
  );
  expect(requests).toHaveLength(1);
  fireEvent.click(screen.getByRole('button', { name: 'Xác minh cùng quyết định' }));
  await waitFor(() => expect(requests).toHaveLength(2));
  expect(requests[1]).toEqual(requests[0]);
}, 20000);

test('a committed decision with a failed read offers refresh alone and never sends another confirmation', async () => {
  const { report, validation } = decisionFixture();
  let writes = 0,
    reads = 0;
  resultUi(
    async (_url, init) => {
      if (init?.method === 'POST') {
        writes++;
        return resultResponse({ id: report.id, revision: '2', relatedId: report.matchId });
      }
      reads++;
      return reads === 1
        ? failedResponse(503, 'TRANSACTION_UNAVAILABLE')
        : resultResponse({ ...report, revision: '2', state: 'CONFIRMED' });
    },
    <ResultDecisionRecovery
      reviewed={report}
      action="confirm"
      validation={validation}
      onUpdated={() => {}}
      onClose={() => {}}
      onGuardChange={() => {}}
      onAccessLost={() => {}}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Xác nhận kết quả chính thức' }));
  const refresh = await screen.findByRole('button', { name: 'Tải lại kết quả đã ghi nhận' });
  expect(
    screen.queryByRole('button', { name: 'Xác nhận kết quả chính thức' }),
  ).not.toBeInTheDocument();
  fireEvent.click(refresh);
  await screen.findByText('Quyết định đã được ghi nhận.');
  expect(writes).toBe(1);
}, 20000);

test('a malformed acknowledgement stays uncertain and does not infer success from a detail read', async () => {
  const { report, validation } = decisionFixture();
  let reads = 0;
  resultUi(
    async (_url, init) => {
      if (init?.method === 'POST') return resultResponse({ id: report.matchId, revision: '2' });
      reads++;
      return resultResponse(report);
    },
    <ResultDecisionRecovery
      reviewed={report}
      action="confirm"
      validation={validation}
      onUpdated={() => {}}
      onClose={() => {}}
      onGuardChange={() => {}}
      onAccessLost={() => {}}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Xác nhận kết quả chính thức' }));
  await screen.findByRole('button', { name: 'Xác minh cùng quyết định' });
  expect(reads).toBe(0);
}, 20000);

test('a definitive conflict after unknown confirmation exposes comparison without another automatic replay', async () => {
  const { report, validation } = decisionFixture();
  let writes = 0;
  resultUi(
    async (_url, init) => {
      if (init?.method === 'POST') {
        writes++;
        if (writes === 1) throw new TypeError('Lost response');
        return failedResponse(409, 'BASIS_CHANGED');
      }
      return resultResponse({
        ...report,
        revision: '2',
        state: 'RETURNED',
        allowedActions: [],
        blockedReasons: ['PENDING_PROGRESSION_CORRECTION'],
      });
    },
    <ResultDecisionRecovery
      reviewed={report}
      action="confirm"
      validation={validation}
      onUpdated={() => {}}
      onClose={() => {}}
      onGuardChange={() => {}}
      onAccessLost={() => {}}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Xác nhận kết quả chính thức' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Xác minh cùng quyết định' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Tải bản hiện tại để so sánh' }));
  await screen.findByRole('table', { name: 'Đã xem và hiện tại' });
  expect(screen.getByText('Đang có đề nghị đảo tiến trình chờ xử lý.')).toBeInTheDocument();
  expect(writes).toBe(2);
}, 20000);

test('serializes committed decision reads and does not clear a successor editor guard after unmount', async () => {
  const { report, validation } = decisionFixture();
  let reads = 0;
  let release!: (response: Response) => void;
  const pending = new Promise<Response>((resolve) => {
    release = resolve;
  });
  const updated = vi.fn();
  const guarded = vi.fn();
  const view = resultUi(
    async (_url, init) => {
      if (init?.method === 'POST')
        return resultResponse({ id: report.id, revision: '2', relatedId: report.matchId });
      reads++;
      return reads === 1 ? failedResponse(503, 'DEPENDENCY_UNAVAILABLE') : pending;
    },
    <ResultDecisionRecovery
      reviewed={report}
      action="confirm"
      validation={validation}
      onUpdated={updated}
      onClose={() => {}}
      onGuardChange={guarded}
      onAccessLost={() => {}}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Xác nhận kết quả chính thức' }));
  const retry = await screen.findByRole('button', { name: 'Tải lại kết quả đã ghi nhận' });
  fireEvent.click(retry);
  fireEvent.click(retry);
  expect(reads).toBe(2);
  const guardCalls = guarded.mock.calls.length;
  view.unmount();
  await act(async () => {
    release(resultResponse({ ...report, revision: '2', state: 'CONFIRMED' }));
  });
  expect(updated).not.toHaveBeenCalled();
  expect(guarded).toHaveBeenCalledTimes(guardCalls);
}, 20000);

test('a rejected reconciliation renews CSRF on explicit retry and preserves the original decision', async () => {
  const { report, validation } = decisionFixture();
  const writes: { token: string; key: string; body: BodyInit | null | undefined }[] = [];
  const guard = vi.fn();
  const renew = vi.fn();
  resultUi(
    async (url, init) => {
      if (String(url).endsWith('/auth/session'))
        return resultResponse({ id: report.contributors[0].id, changeRequired: false });
      if (String(url).endsWith('/auth/csrf')) {
        renew();
        return resultResponse({ csrfToken: 'b'.repeat(43) });
      }
      if (init?.method === 'POST') {
        const headers = new Headers(init.headers);
        writes.push({
          token: headers.get('X-CSRF-Token')!,
          key: headers.get('Idempotency-Key')!,
          body: init.body,
        });
        if (writes.length === 1) throw new TypeError('Lost decision response');
        if (writes.length === 2) return failedResponse(403, 'CSRF_REJECTED');
        return resultResponse({ id: report.id, revision: '2', relatedId: report.matchId });
      }
      return resultResponse({ ...report, state: 'CONFIRMED', revision: '2' });
    },
    <ResultDecisionRecovery
      reviewed={report}
      action="confirm"
      validation={validation}
      onUpdated={vi.fn()}
      onClose={vi.fn()}
      onGuardChange={guard}
      onAccessLost={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Xác nhận kết quả chính thức' }));
  const verify = () => screen.findByRole('button', { name: 'Xác minh cùng quyết định' });
  fireEvent.click(await verify());
  await screen.findByText(/thông tin bảo vệ được làm mới/);
  expect(guard).toHaveBeenLastCalledWith({ dirty: true, locked: true });
  expect(screen.queryByRole('button', { name: 'Hủy' })).not.toBeInTheDocument();
  expect(writes).toHaveLength(2);
  fireEvent.click(await verify());
  await screen.findByText('Quyết định đã được ghi nhận.');
  expect(renew).toHaveBeenCalledOnce();
  expect(writes[1]).toEqual(writes[0]);
  expect(writes[2]).toEqual({ ...writes[0], token: 'b'.repeat(43) });
}, 20000);
