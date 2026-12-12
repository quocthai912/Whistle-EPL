import { expect, test } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { ActualProgressionDialog } from '../src/features/results/ActualProgressionDialog';
import { reportFixture, resultResponse, resultUi } from './phase-5-ui.fixture';

test('records both actual occurrences explicitly and retains planned schedule separately', async () => {
  const detail = reportFixture();
  const writes: { url: string; body: Record<string, unknown> }[] = [];
  resultUi(
    async (url, init) => {
      if (init?.method === 'POST') {
        writes.push({ url: String(url), body: JSON.parse(String(init.body)) });
        return resultResponse({ id: detail.matchId, revision: '2', relatedId: detail.id });
      }
      return resultResponse({ ...detail, revision: '2' });
    },
    <ActualProgressionDialog
      detail={detail}
      action="record-completed"
      onClose={() => {}}
      onUpdated={() => {}}
      onGuardChange={() => {}}
      onAccessLost={() => {}}
    />,
  );
  fireEvent.change(screen.getByRole('textbox', { name: 'Bắt đầu thực tế' }), {
    target: { value: '20/08/2026 17:05' },
  });
  fireEvent.change(screen.getByRole('textbox', { name: 'Kết thúc thực tế' }), {
    target: { value: '20/08/2026 19:01' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Ghi nhận trận đã kết thúc' }));
  await waitFor(() => expect(writes).toHaveLength(1));
  expect(writes[0].url).toContain('/progression/record-completed');
  expect(writes[0].body).toMatchObject({
    reportVersionId: detail.id,
    expectedReportRevision: '1',
    expectedMatchRevision: '1',
    reviewedScheduleRevisionId: detail.match.currentScheduleRevisionId,
    actualKickoff: '2026-08-20T10:05:00.000Z',
    actualEnd: '2026-08-20T12:01:00.000Z',
  });
}, 20000);
