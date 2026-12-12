import { expect, test } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import { ReportSubmission } from '../src/features/results/ReportSubmission';
import { reportFixture, resultResponse, resultUi } from './phase-5-ui.fixture';
import type { ResultsGuard } from '../src/features/results/MatchReportEditor';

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
