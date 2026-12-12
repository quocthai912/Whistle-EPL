import { expect, test, vi } from 'vitest';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { ReportSubmission } from '../src/features/results/ReportSubmission';
import { reportFixture, resultResponse, resultUi } from './phase-5-ui.fixture';
import { MatchReportEditor, type ResultsGuard } from '../src/features/results/MatchReportEditor';

test('keeps acknowledged submission recovery read-only and ignores late reads after unmount', async () => {
  const report = reportFixture();
  report.allowedActions = ['SUBMIT'];
  let reads = 0;
  let writes = 0;
  let release!: (response: Response) => void;
  const pending = new Promise<Response>((resolve) => {
    release = resolve;
  });
  const updated = vi.fn();
  const guarded = vi.fn();
  const view = resultUi(
    async (url, init) => {
      if (String(url).endsWith('/validate'))
        return resultResponse({
          versionId: report.id,
          validatedRevision: '1',
          contentDigest: report.contentDigest,
          basisDigest: report.currentBasisDigest,
          totalFindings: 0,
          blockingCount: 0,
          findings: [],
          countsByCategory: {},
          countsBySeverity: {},
        });
      if (init?.method === 'POST') {
        writes++;
        return resultResponse({ id: report.id, revision: '2' });
      }
      reads++;
      return reads === 1 ? new Response('', { status: 503 }) : pending;
    },
    <ReportSubmission
      detail={report}
      guard={{ dirty: false, locked: false }}
      onUpdated={updated}
      onGuardChange={guarded}
      onAccessLost={() => {}}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra bản đã lưu' }));
  await screen.findByText('Biên bản đã lưu không còn phát hiện chặn.');
  fireEvent.click(screen.getByRole('button', { name: 'Nộp biên bản' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Xác nhận nộp biên bản' }));
  const retry = await screen.findByRole('button', { name: 'Kiểm tra kết quả xử lý' });
  fireEvent.click(retry);
  fireEvent.click(retry);
  expect(reads).toBe(2);
  expect(writes).toBe(1);
  expect(screen.queryByRole('button', { name: 'Thử lại đúng yêu cầu' })).not.toBeInTheDocument();
  const guardCalls = guarded.mock.calls.length;
  view.unmount();
  await act(async () => {
    release(resultResponse({ ...report, revision: '2', state: 'PENDING' }));
  });
  expect(updated).not.toHaveBeenCalled();
  expect(guarded).toHaveBeenCalledTimes(guardCalls);
}, 20000);

test('requires comparison when an unacknowledged submit changes basis and never retries that changed report automatically', async () => {
  const report = reportFixture();
  report.allowedActions = ['SUBMIT'];
  const updated = vi.fn();
  let writes = 0;
  resultUi(
    async (url, init) => {
      if (String(url).endsWith('/validate'))
        return resultResponse({
          versionId: report.id,
          validatedRevision: '1',
          contentDigest: report.contentDigest,
          basisDigest: report.currentBasisDigest,
          totalFindings: 0,
          blockingCount: 0,
          findings: [],
          countsByCategory: {},
          countsBySeverity: {},
        });
      if (init?.method === 'POST') {
        writes++;
        throw new TypeError('Lost request');
      }
      if (String(url).includes('/result-history')) return resultResponse([]);
      return resultResponse({ ...report, currentBasisDigest: 'c'.repeat(64) });
    },
    <ReportSubmission
      detail={report}
      guard={{ dirty: false, locked: false }}
      onUpdated={updated}
      onGuardChange={() => {}}
      onAccessLost={() => {}}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra bản đã lưu' }));
  await screen.findByText('Biên bản đã lưu không còn phát hiện chặn.');
  fireEvent.click(screen.getByRole('button', { name: 'Nộp biên bản' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Xác nhận nộp biên bản' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Kiểm tra kết quả xử lý' }));
  await screen.findByText('Đã xem và hiện tại');
  expect(screen.queryByRole('button', { name: 'Thử lại đúng yêu cầu' })).not.toBeInTheDocument();
  expect(updated).not.toHaveBeenCalled();
  expect(writes).toBe(1);
}, 20000);

test('recognizes a lost successful submit by its exact protected transition rather than the changed submitted-row digest', async () => {
  const report = reportFixture();
  report.allowedActions = ['SUBMIT'];
  const updated = vi.fn();
  const view = resultUi(
    async (url, init) => {
      if (String(url).endsWith('/validate'))
        return resultResponse({
          versionId: report.id,
          validatedRevision: '1',
          contentDigest: report.contentDigest,
          basisDigest: report.currentBasisDigest,
          totalFindings: 0,
          blockingCount: 0,
          findings: [],
          countsByCategory: {},
          countsBySeverity: {},
        });
      if (String(url).endsWith('/submit')) throw new TypeError('Successful submit response lost');
      if (String(url).includes('/result-history'))
        return resultResponse([
          {
            id: 'transition',
            occurredAt: '2026-08-20T12:01:00Z',
            actionCode: 'MATCH_REPORT_SUBMITTED',
            actorId: view.store.getSnapshot().session!.account.id,
            actorName: 'Cán bộ kết quả',
            objectKind: 'MatchReportCase',
            objectId: report.caseId,
            reason: null,
            before: {
              matchId: report.matchId,
              reportVersionId: report.id,
              revision: '1',
              state: 'DRAFT',
              reviewedContentDigest: report.contentDigest,
              reviewedBasisDigest: report.currentBasisDigest,
            },
            after: {
              matchId: report.matchId,
              reportVersionId: report.id,
              revision: '2',
              state: 'PENDING',
            },
          },
        ]);
      expect(init?.method ?? 'GET').toBe('GET');
      return resultResponse({
        ...report,
        revision: '2',
        state: 'PENDING',
        submittedAt: '2026-08-20T12:01:00Z',
        contentDigest: 'c'.repeat(64),
        allowedActions: ['WITHDRAW'],
      });
    },
    <ReportSubmission
      detail={report}
      guard={{ dirty: false, locked: false }}
      onUpdated={updated}
      onGuardChange={() => {}}
      onAccessLost={() => {}}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra bản đã lưu' }));
  await screen.findByText('Biên bản đã lưu không còn phát hiện chặn.');
  fireEvent.click(screen.getByRole('button', { name: 'Nộp biên bản' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Xác nhận nộp biên bản' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Kiểm tra kết quả xử lý' }));
  await waitFor(() =>
    expect(updated).toHaveBeenCalledWith(
      expect.objectContaining({ state: 'PENDING', contentDigest: 'c'.repeat(64) }),
    ),
  );
}, 20000);

test('recognizes a lost withdrawal using the exact actor and server-normalized Vietnamese reason', async () => {
  const report = reportFixture();
  report.state = 'PENDING';
  report.allowedActions = ['WITHDRAW'];
  const updated = vi.fn();
  const view = resultUi(
    async (_url, init) => {
      if (init?.method === 'POST') throw new TypeError('Withdrawal response lost');
      return resultResponse({
        ...report,
        revision: '2',
        state: 'WITHDRAWN',
        decidedBy: view.store.getSnapshot().session!.account.id,
        decisionReason: 'Lý do\nchính đáng',
      });
    },
    <ReportSubmission
      detail={report}
      guard={{ dirty: false, locked: false }}
      onUpdated={updated}
      onGuardChange={() => {}}
      onAccessLost={() => {}}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Rút biên bản đã nộp' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Lý do rút' }), {
    target: { value: ' Lý do\r\nchính đáng ' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Xác nhận rút biên bản' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Kiểm tra kết quả xử lý' }));
  await waitFor(() =>
    expect(updated).toHaveBeenCalledWith(expect.objectContaining({ state: 'WITHDRAWN' })),
  );
}, 20000);

test.each(['submit', 'withdraw'] as const)(
  'offers explicit frozen %s retry only after authoritative unchanged read-back',
  async (action) => {
    const report = reportFixture();
    report.state = action === 'submit' ? 'DRAFT' : 'PENDING';
    report.allowedActions = action === 'submit' ? ['SUBMIT'] : ['WITHDRAW'];
    const bodies: string[] = [];
    const updated = vi.fn();
    resultUi(
      async (url, init) => {
        if (String(url).endsWith('/validate'))
          return resultResponse({
            versionId: report.id,
            validatedRevision: '1',
            contentDigest: report.contentDigest,
            basisDigest: report.currentBasisDigest,
            totalFindings: 0,
            blockingCount: 0,
            findings: [],
            countsByCategory: {},
            countsBySeverity: {},
          });
        if (init?.method === 'POST') {
          bodies.push(String(init.body));
          if (bodies.length === 1) throw new TypeError('Request never reached server');
          return resultResponse({ id: report.id, revision: '2' });
        }
        if (String(url).includes('/result-history')) return resultResponse([]);
        return resultResponse(
          bodies.length > 1
            ? {
                ...report,
                revision: '2',
                state: action === 'submit' ? 'PENDING' : 'WITHDRAWN',
                contentDigest: 'c'.repeat(64),
              }
            : report,
        );
      },
      <ReportSubmission
        detail={report}
        guard={{ dirty: false, locked: false }}
        onUpdated={updated}
        onGuardChange={() => {}}
        onAccessLost={() => {}}
      />,
    );
    if (action === 'submit') {
      fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra bản đã lưu' }));
      await screen.findByText('Biên bản đã lưu không còn phát hiện chặn.');
      fireEvent.click(screen.getByRole('button', { name: 'Nộp biên bản' }));
    } else {
      fireEvent.click(screen.getByRole('button', { name: 'Rút biên bản đã nộp' }));
      fireEvent.change(screen.getByRole('textbox', { name: 'Lý do rút' }), {
        target: { value: 'Lý do giữ nguyên' },
      });
    }
    fireEvent.click(
      screen.getByRole('button', {
        name: `Xác nhận ${action === 'submit' ? 'nộp' : 'rút'} biên bản`,
      }),
    );
    const inspect = await screen.findByRole('button', { name: 'Kiểm tra kết quả xử lý' });
    expect(screen.queryByRole('button', { name: 'Thử lại đúng yêu cầu' })).not.toBeInTheDocument();
    fireEvent.click(inspect);
    const retry = await screen.findByRole('button', { name: 'Thử lại đúng yêu cầu' });
    expect(bodies).toHaveLength(1);
    fireEvent.click(retry);
    await waitFor(() => expect(updated).toHaveBeenCalled());
    expect(bodies).toHaveLength(2);
    expect(bodies[1]).toBe(bodies[0]);
  },
  20000,
);

test('withdraw conflict keeps reason dirty until explicit comparison and adoption', async () => {
  const report = reportFixture();
  report.state = 'PENDING';
  report.allowedActions = ['WITHDRAW'];
  const guards: ResultsGuard[] = [];
  resultUi(
    async (_url, init) =>
      init?.method === 'POST'
        ? new Response(
            JSON.stringify({ error: { code: 'BASIS_CHANGED' }, requestId: 'withdraw-conflict' }),
            { status: 409, headers: { 'Content-Type': 'application/json' } },
          )
        : resultResponse({ ...report, revision: '2', state: 'RETURNED' }),
    <ReportSubmission
      detail={report}
      guard={{ dirty: false, locked: false }}
      onUpdated={() => {}}
      onGuardChange={(guard) => guards.push(guard)}
      onAccessLost={() => {}}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Rút biên bản đã nộp' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Lý do rút' }), {
    target: { value: 'Lý do cần giữ lại' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Xác nhận rút biên bản' }));
  await screen.findByText('Căn cứ đã thay đổi. Tải lại biên bản để xem xét.');
  expect(guards.at(-1)?.dirty).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra kết quả xử lý' }));
  await screen.findByText('Đã xem và hiện tại');
  expect(screen.getByRole('textbox', { name: 'Lý do rút' })).toHaveValue('Lý do cần giữ lại');
}, 20000);

test('validation conflict offers comparison without discarding edits or repeating validation', async () => {
  const report = reportFixture();
  const current = { ...report, revision: '2', refereeName: 'Trọng tài hiện tại' };
  let completeValidation!: (response: Response) => void;
  const validation = vi.fn(
    () =>
      new Promise<Response>((resolve) => {
        completeValidation = resolve;
      }),
  );
  const updated = vi.fn();
  resultUi(
    async (url) => (String(url).endsWith('/validate') ? validation() : resultResponse(current)),
    <MatchReportEditor
      detail={report}
      onUpdated={updated}
      onGuardChange={vi.fn()}
      onAccessLost={vi.fn()}
    />,
  );
  const referee = screen.getByRole('textbox', { name: 'Họ tên trọng tài' });
  fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra bản đã lưu' }));
  await waitFor(() => expect(validation).toHaveBeenCalledOnce());
  fireEvent.change(referee, { target: { value: 'Nội dung đang nhập' } });
  await act(async () =>
    completeValidation(
      new Response(
        JSON.stringify({ error: { code: 'BASIS_CHANGED' }, requestId: 'validation-conflict' }),
        { status: 409, headers: { 'Content-Type': 'application/json' } },
      ),
    ),
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Tải bản hiện tại để so sánh' }));
  await screen.findByText(/Trọng tài hiện tại/);
  expect(referee).toHaveValue('Nội dung đang nhập');
  expect(updated).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Dùng bản hiện tại để xem xét lại' }));
  expect(updated).toHaveBeenCalledExactlyOnceWith(current);
  expect(validation).toHaveBeenCalledOnce();
}, 20000);
