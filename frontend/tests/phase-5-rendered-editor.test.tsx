import { expect, test } from 'vitest';
import { StrictMode } from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { MatchReportEditor } from '../src/features/results/MatchReportEditor';
import { reportFixture, resultResponse, resultUi } from './phase-5-ui.fixture';

test('explicitly saves partial report input without recording actual play', async () => {
  const writes: { url: string; body: Record<string, unknown> }[] = [];
  const detail = reportFixture();
  resultUi(
    async (url, init) => {
      if (init?.method === 'PATCH') {
        writes.push({ url: String(url), body: JSON.parse(String(init.body)) });
        return resultResponse({ id: detail.id, revision: '2' });
      }
      return resultResponse({
        ...detail,
        revision: '2',
        expectedCaseRevision: '2',
        refereeName: 'Nguyễn Văn An',
      });
    },
    <StrictMode>
      <MatchReportEditor
        detail={detail}
        onUpdated={() => {}}
        onGuardChange={() => {}}
        onAccessLost={() => {}}
      />
    </StrictMode>,
  );
  fireEvent.change(screen.getByRole('textbox', { name: 'Họ tên trọng tài' }), {
    target: { value: 'Nguyễn Văn An' },
  });
  expect(writes).toHaveLength(0);
  expect(screen.getByText('Có thay đổi chưa lưu')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
  await waitFor(() => expect(writes).toHaveLength(1));
  expect(writes[0].body).toMatchObject({
    expectedRevision: '1',
    content: { refereeName: 'Nguyễn Văn An' },
  });
  expect(writes[0].url).not.toContain('progression');
  await screen.findByText('Đã lưu bản nháp.');
});

test('keeps distinct equal-looking goal events and sends player references without client identities', async () => {
  const detail = reportFixture();
  const playerId = '20000000-0000-4000-8000-000000000020';
  const registrationVersionId = '20000000-0000-4000-8000-000000000021';
  const goalTypeId = '20000000-0000-4000-8000-000000000022';
  detail.appearances = [
    { playerId, registrationVersionId, clubId: detail.match.homeClub.id, matchPositionCode: 'GK' },
  ];
  detail.choices.players = [
    {
      playerId,
      registrationVersionId,
      clubId: detail.match.homeClub.id,
      name: 'Thủ môn chủ nhà',
      code: 'TM01',
      shirtNumber: 1,
    },
  ];
  detail.choices.goalTypes = [{ id: goalTypeId, code: 'C', name: 'Phản lưới nhà', enabled: true }];
  const bodies: Record<string, unknown>[] = [];
  resultUi(
    async (_url, init) => {
      if (init?.method === 'PATCH') {
        bodies.push(JSON.parse(String(init.body)));
        return resultResponse({ id: detail.id, revision: '2' });
      }
      return resultResponse({ ...detail, revision: '2' });
    },
    <MatchReportEditor
      detail={detail}
      onUpdated={() => {}}
      onGuardChange={() => {}}
      onAccessLost={() => {}}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Thêm bàn thắng' }));
  fireEvent.click(screen.getByRole('button', { name: 'Thêm bàn thắng' }));
  fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
  await waitFor(() => expect(bodies).toHaveLength(1));
  const content = bodies[0].content as { goals: unknown[] };
  expect(content.goals).toEqual([
    { appearancePlayerId: playerId, goalTypeId, mainMinute: 1, addedMinute: 0 },
    { appearancePlayerId: playerId, goalTypeId, mainMinute: 1, addedMinute: 0 },
  ]);
}, 20000);

test('clearing saved discrepancy evidence displays the same null value sent on Save', async () => {
  const detail = reportFixture();
  const bodies: { content: { discrepancyReason?: string | null } }[] = [];
  detail.scheduleBasis = {
    reviewedScheduleRevisionId: detail.match.currentScheduleRevisionId!,
    discrepancyReason: 'Căn cứ cũ',
    historicalScheduleRevisionId: null,
    reconciliationRequested: false,
  };
  resultUi(
    async (_url, init) => {
      if (init?.method === 'PATCH') {
        bodies.push(JSON.parse(String(init.body)));
        return resultResponse({ id: detail.id, revision: '2' });
      }
      return resultResponse({
        ...detail,
        revision: '2',
        scheduleBasis: { ...detail.scheduleBasis, discrepancyReason: null },
      });
    },
    <MatchReportEditor
      detail={detail}
      onUpdated={() => {}}
      onGuardChange={() => {}}
      onAccessLost={() => {}}
    />,
  );
  const reason = screen.getByRole('textbox', { name: 'Lý do chênh lệch lịch' });
  expect(reason).toHaveValue('Căn cứ cũ');
  fireEvent.change(reason, { target: { value: '' } });
  expect(reason).toHaveValue('');
  fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
  await waitFor(() => expect(bodies).toHaveLength(1));
  expect(bodies[0].content.discrepancyReason).toBeNull();
}, 20000);

test('review orders 45+2 before minute 46 regardless of stored event identity order', () => {
  const detail = reportFixture();
  detail.state = 'PENDING';
  detail.allowedActions = ['VALIDATE'];
  detail.goals = [
    {
      id: '20000000-0000-4000-8000-000000000040',
      appearancePlayerId: detail.match.homeClub.id,
      goalTypeId: '20000000-0000-4000-8000-000000000042',
      mainMinute: 46,
      addedMinute: 0,
    },
    {
      id: '20000000-0000-4000-8000-000000000041',
      appearancePlayerId: detail.match.homeClub.id,
      goalTypeId: '20000000-0000-4000-8000-000000000042',
      mainMinute: 45,
      addedMinute: 2,
    },
  ];
  resultUi(
    async () => resultResponse(detail),
    <MatchReportEditor
      detail={detail}
      onUpdated={() => {}}
      onGuardChange={() => {}}
      onAccessLost={() => {}}
    />,
  );
  expect(
    screen
      .getAllByRole('spinbutton', { name: /Phút bàn thắng/ })
      .map((input) => (input as HTMLInputElement).value),
  ).toEqual(['45', '46']);
}, 20000);

test('requires complete saved validation before explicit submission and retains unofficial distinction', async () => {
  const detail = reportFixture();
  detail.allowedActions.push('SUBMIT');
  const writes: { url: string; body: Record<string, unknown> }[] = [];
  resultUi(
    async (url, init) => {
      if (init?.method === 'POST') {
        writes.push({ url: String(url), body: JSON.parse(String(init.body)) });
        if (String(url).endsWith('/validate'))
          return resultResponse({
            versionId: detail.id,
            validatedRevision: '1',
            contentDigest: detail.contentDigest,
            basisDigest: detail.currentBasisDigest,
            totalFindings: 0,
            blockingCount: 0,
            countsByCategory: {},
            countsBySeverity: {},
            findings: [],
          });
        return resultResponse({ id: detail.id, revision: '2' });
      }
      return resultResponse({
        ...detail,
        revision: '2',
        state: 'PENDING',
        allowedActions: ['VALIDATE'],
      });
    },
    <MatchReportEditor
      detail={detail}
      onUpdated={() => {}}
      onGuardChange={() => {}}
      onAccessLost={() => {}}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra bản đã lưu' }));
  await screen.findByText('Biên bản đã lưu không còn phát hiện chặn.');
  fireEvent.click(screen.getByRole('button', { name: 'Nộp biên bản' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Xác nhận nộp biên bản' }));
  await waitFor(() => expect(writes.filter((w) => w.url.endsWith('/submit'))).toHaveLength(1));
  expect(writes.find((w) => w.url.endsWith('/submit'))?.body).toEqual({
    expectedRevision: '1',
    expectedCaseRevision: '1',
    expectedMatchRevision: '1',
    reviewedContentDigest: detail.contentDigest,
    reviewedBasisDigest: detail.currentBasisDigest,
  });
}, 20000);
