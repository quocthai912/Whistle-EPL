import { expect, test, vi } from 'vitest';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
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

test('serializes committed progression recovery and ignores a response after the dialog unmounts', async () => {
  const detail = reportFixture();
  detail.match.state = 'IN_PROGRESS';
  detail.match.actualKickoff = '2026-08-20T10:00:00Z';
  let reads = 0;
  let release!: (value: Response) => void;
  const pending = new Promise<Response>((resolve) => {
    release = resolve;
  });
  const updated = vi.fn();
  const guarded = vi.fn();
  const view = resultUi(
    async (_url, init) => {
      if (init?.method === 'POST')
        return resultResponse({ id: detail.matchId, revision: '2', relatedId: detail.id });
      reads++;
      return reads === 1 ? new Response('', { status: 503 }) : pending;
    },
    <ActualProgressionDialog
      detail={detail}
      action="end"
      onClose={() => {}}
      onUpdated={updated}
      onGuardChange={guarded}
      onAccessLost={() => {}}
    />,
  );
  fireEvent.change(screen.getByRole('textbox', { name: 'Kết thúc thực tế' }), {
    target: { value: '20/08/2026 19:00' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Ghi nhận kết thúc' }));
  const retry = await screen.findByRole('button', { name: 'Tải lại dữ liệu hiện tại' });
  fireEvent.click(retry);
  fireEvent.click(retry);
  expect(reads).toBe(2);
  const guardCalls = guarded.mock.calls.length;
  view.unmount();
  await act(async () => {
    release(resultResponse({ ...detail, revision: '2' }));
  });
  expect(updated).not.toHaveBeenCalled();
  expect(guarded).toHaveBeenCalledTimes(guardCalls);
}, 20000);

test('end-only recording exposes only the accepted end time and sends no discrepancy reason', async () => {
  const detail = reportFixture();
  detail.match.state = 'IN_PROGRESS';
  detail.match.actualKickoff = '2026-08-20T10:00:00Z';
  const bodies: Record<string, unknown>[] = [];
  resultUi(
    async (_url, init) => {
      if (init?.method === 'POST') {
        bodies.push(JSON.parse(String(init.body)));
        return resultResponse({ id: detail.matchId, revision: '2', relatedId: detail.id });
      }
      return resultResponse({ ...detail, revision: '2' });
    },
    <ActualProgressionDialog
      detail={detail}
      action="end"
      onClose={() => {}}
      onUpdated={() => {}}
      onGuardChange={() => {}}
      onAccessLost={() => {}}
    />,
  );
  expect(screen.queryByRole('textbox', { name: /Lý do/ })).not.toBeInTheDocument();
  fireEvent.change(screen.getByRole('textbox', { name: 'Kết thúc thực tế' }), {
    target: { value: '20/08/2026 19:00' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Ghi nhận kết thúc' }));
  await waitFor(() => expect(bodies).toHaveLength(1));
  expect(bodies[0]).toMatchObject({ actualEnd: '2026-08-20T12:00:00.000Z' });
  expect(bodies[0]).not.toHaveProperty('discrepancyReason');
}, 20000);
