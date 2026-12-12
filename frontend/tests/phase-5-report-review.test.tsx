import { expect, test, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { MatchReportReview } from '../src/features/results/MatchReportReview';
import { reportFixture, resultResponse, resultUi } from './phase-5-ui.fixture';

test('explains a new factual-reversal blocker even when the submitted content and score are unchanged', async () => {
  const report = reportFixture();
  report.state = 'PENDING';
  report.allowedActions = ['CONFIRM'];
  resultUi(
    async () =>
      resultResponse({
        ...report,
        allowedActions: [],
        blockedReasons: ['PENDING_PROGRESSION_CORRECTION'],
      }),
    <MatchReportReview
      detail={report}
      onUpdated={() => {}}
      onGuardChange={() => {}}
      onAccessLost={() => {}}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Xem xét xác nhận' }));
  await screen.findByText('Đang có đề nghị đảo tiến trình chờ xử lý.');
  expect(
    screen.queryByRole('button', { name: 'Xác nhận kết quả chính thức' }),
  ).not.toBeInTheDocument();
}, 20000);

test('reviews complete saved content and independently confirms the exact submitted version', async () => {
  const report = reportFixture();
  report.state = 'PENDING';
  report.allowedActions = ['CONFIRM', 'RETURN', 'REJECT'];
  const writes: { url: string; body: Record<string, unknown> }[] = [];
  resultUi(
    async (url, init) => {
      if (String(url).endsWith('/validate'))
        return resultResponse({
          versionId: report.id,
          validatedRevision: report.revision,
          contentDigest: report.contentDigest,
          basisDigest: report.currentBasisDigest,
          totalFindings: 0,
          blockingCount: 0,
          findings: [],
          countsByCategory: {},
          countsBySeverity: {},
        });
      if (init?.method === 'POST') {
        writes.push({ url: String(url), body: JSON.parse(String(init.body)) });
        return resultResponse({ id: report.id, revision: '2', relatedId: report.matchId });
      }
      return resultResponse(
        writes.length
          ? {
              ...report,
              revision: '2',
              state: 'CONFIRMED',
              officialVersionId: report.id,
              allowedActions: [],
            }
          : report,
      );
    },
    <MatchReportReview
      detail={report}
      onUpdated={() => {}}
      onGuardChange={() => {}}
      onAccessLost={() => {}}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Xem xét xác nhận' }));
  const dialog = await screen.findByRole('dialog', { name: 'Xem xét biên bản · Phiên bản 1' });
  const confirm = await within(dialog).findByRole('button', {
    name: 'Xác nhận kết quả chính thức',
  });
  await waitFor(() => expect(confirm).toBeEnabled());
  fireEvent.click(confirm);
  await waitFor(() => expect(writes).toHaveLength(1));
  expect(writes[0].body).toEqual({
    expectedRevision: '1',
    expectedCaseRevision: '1',
    expectedMatchRevision: '1',
    submittedVersionId: report.id,
    reviewedContentDigest: report.contentDigest,
    reviewedBasisDigest: report.currentBasisDigest,
  });
}, 20000);

test('traverses every saved finding page and blocks confirmation when any blocking finding remains', async () => {
  const report = reportFixture();
  report.state = 'PENDING';
  report.allowedActions = ['CONFIRM'];
  const pages: number[] = [];
  const findings = Array.from({ length: 101 }, (_, n) => ({
    findingId: `finding-${n + 1}`,
    category: 'APPEARANCE',
    severity: 'BLOCKING',
    field: 'appearances',
    code: 'INVALID',
    message: `Phát hiện ${n + 1}`,
  }));
  resultUi(
    async (url, init) => {
      if (String(url).endsWith('/validate')) {
        const body = JSON.parse(String(init?.body));
        pages.push(body.page);
        return resultResponse({
          versionId: report.id,
          validatedRevision: report.revision,
          contentDigest: report.contentDigest,
          basisDigest: report.currentBasisDigest,
          totalFindings: 101,
          blockingCount: 101,
          findings: findings.slice((body.page - 1) * 100, body.page * 100),
          countsByCategory: { APPEARANCE: 101 },
          countsBySeverity: { BLOCKING: 101 },
        });
      }
      return resultResponse(report);
    },
    <MatchReportReview
      detail={report}
      onUpdated={() => {}}
      onGuardChange={() => {}}
      onAccessLost={() => {}}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Xem xét xác nhận' }));
  const dialog = await screen.findByRole('dialog');
  await within(dialog).findByText('Phát hiện 101');
  expect(pages).toEqual([1, 2]);
  expect(
    within(dialog).getByRole('button', { name: 'Xác nhận kết quả chính thức' }),
  ).toBeDisabled();
  expect(dialog.textContent).not.toContain(report.contentDigest);
}, 20000);

test.each([
  { action: 'return', label: 'Trả lại bổ sung', state: 'RETURNED' },
  { action: 'reject', label: 'Từ chối biên bản', state: 'REJECTED' },
])(
  'requires a reason and exact pending target for $action',
  async ({ action, label, state }) => {
    const report = reportFixture();
    report.state = 'PENDING';
    report.allowedActions = ['RETURN', 'REJECT'];
    const writes: { url: string; body: Record<string, unknown> }[] = [];
    resultUi(
      async (url, init) => {
        if (String(url).endsWith('/validate'))
          return resultResponse({
            versionId: report.id,
            validatedRevision: report.revision,
            contentDigest: report.contentDigest,
            basisDigest: report.currentBasisDigest,
            totalFindings: 0,
            blockingCount: 0,
            findings: [],
            countsByCategory: {},
            countsBySeverity: {},
          });
        if (init?.method === 'POST') {
          writes.push({ url: String(url), body: JSON.parse(String(init.body)) });
          return resultResponse({ id: report.id, revision: '2' });
        }
        return resultResponse(
          writes.length ? { ...report, revision: '2', state, allowedActions: [] } : report,
        );
      },
      <MatchReportReview
        detail={report}
        onUpdated={() => {}}
        onGuardChange={() => {}}
        onAccessLost={() => {}}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: label }));
    const dialog = await screen.findByRole('dialog');
    const reason = await within(dialog).findByRole('textbox', { name: 'Lý do quyết định' });
    const decide = within(dialog).getByRole('button', { name: label });
    expect(decide).toBeDisabled();
    fireEvent.change(reason, { target: { value: ' Cần đối chiếu thêm biên bản gốc ' } });
    fireEvent.click(decide);
    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0].url).toContain(`/${action}`);
    expect(writes[0].body).toEqual({
      expectedRevision: '1',
      expectedCaseRevision: '1',
      submittedVersionId: report.id,
      reason: 'Cần đối chiếu thêm biên bản gốc',
    });
  },
  20000,
);

test('server capabilities withhold every decision for a read-only or contributing actor', () => {
  const report = reportFixture();
  report.state = 'PENDING';
  report.allowedActions = ['VALIDATE'];
  resultUi(
    async () => resultResponse(report),
    <MatchReportReview
      detail={report}
      onUpdated={() => {}}
      onGuardChange={() => {}}
      onAccessLost={() => {}}
    />,
  );
  expect(screen.queryByRole('button', { name: 'Xem xét xác nhận' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Trả lại bổ sung' })).not.toBeInTheDocument();
}, 20000);

function denied(status: number) {
  return new Response(JSON.stringify({ error: { code: 'NOT_FOUND' }, requestId: 'review-read' }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

test.each([403, 404])(
  'does not restore the dirty guard after review access loss (%s)',
  async (status) => {
    const report = {
      ...reportFixture(),
      state: 'PENDING' as const,
      allowedActions: ['CONFIRM'] as const,
    };
    const guard = vi.fn();
    const lost = vi.fn(() => guard({ dirty: false, locked: false }));
    resultUi(
      async () => denied(status),
      <MatchReportReview
        detail={{ ...report, allowedActions: [...report.allowedActions] }}
        onUpdated={vi.fn()}
        onGuardChange={guard}
        onAccessLost={lost}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Xem xét xác nhận' }));
    await waitFor(() => expect(lost).toHaveBeenCalledOnce());
    expect(guard).toHaveBeenLastCalledWith({ dirty: false, locked: false });
  },
);

test('only applies the latest comparison and ignores an old access loss after reopening', async () => {
  const report = reportFixture();
  report.state = 'PENDING';
  report.allowedActions = ['CONFIRM'];
  const requests: ((response: Response) => void)[] = [];
  const lost = vi.fn();
  const guard = vi.fn();
  const current = { ...report, revision: '2' };
  const view = resultUi(
    async () => new Promise<Response>((resolve) => requests.push(resolve)),
    <MatchReportReview
      detail={report}
      onUpdated={vi.fn()}
      onGuardChange={guard}
      onAccessLost={lost}
    />,
  );
  const open = () => fireEvent.click(screen.getByRole('button', { name: 'Xem xét xác nhận' }));
  const comparisonButton = () =>
    screen.findByRole('button', { name: 'Tải bản hiện tại để so sánh' });
  open();
  await waitFor(() => expect(requests).toHaveLength(1));
  await act(async () => requests[0](resultResponse(current)));
  expect(guard).toHaveBeenLastCalledWith({ dirty: true, locked: false });
  const compare = await comparisonButton();
  fireEvent.click(compare);
  fireEvent.click(compare);
  await waitFor(() => expect(requests).toHaveLength(3));
  await act(async () =>
    requests[2](resultResponse({ ...current, enteredHomeScore: 7, enteredAwayScore: 3 })),
  );
  await act(async () =>
    requests[1](resultResponse({ ...current, enteredHomeScore: 1, enteredAwayScore: 0 })),
  );
  expect(screen.getByText(/7 – 3/)).toBeInTheDocument();
  expect(screen.queryByText(/1 – 0/)).not.toBeInTheDocument();

  fireEvent.click(compare);
  fireEvent.click(screen.getByRole('button', { name: 'Đóng' }));
  open();
  await waitFor(() => expect(requests).toHaveLength(5));
  await act(async () => requests[4](resultResponse(current)));
  const reopenedCompare = await comparisonButton();
  await act(async () => requests[3](denied(404)));
  expect(lost).not.toHaveBeenCalled();
  expect(reopenedCompare).toBeEnabled();

  fireEvent.click(reopenedCompare);
  await waitFor(() => expect(requests).toHaveLength(6));
  view.unmount();
  await act(async () => requests[5](denied(403)));
  expect(lost).not.toHaveBeenCalled();
}, 20000);
