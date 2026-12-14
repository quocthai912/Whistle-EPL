import { expect, test, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { ProgressionCorrectionReview } from '../src/features/results/ProgressionCorrectionReview';
import { reportFixture, resultIds, resultResponse, resultUi } from './phase-5-ui.fixture';
import type {
  ProgressionCorrectionDetail,
  ProgressionCorrectionRow,
  ReportSummary,
} from '../src/features/results/results-model';

function progressionFixture(
  overrides: Partial<ProgressionCorrectionDetail> = {},
): ProgressionCorrectionDetail {
  const report = reportFixture();
  return {
    id: resultIds[9],
    caseId: resultIds[1],
    matchId: report.matchId,
    seasonId: report.seasonId,
    versionNumber: 1,
    revision: '2',
    expectedCaseRevision: '2',
    expectedMatchRevision: '3',
    proposalExpectedMatchRevision: '3',
    state: 'PENDING',
    predecessorVersionId: null,
    beforeState: 'ENDED',
    beforeKickoff: '2026-08-20T10:00:00.000Z',
    beforeEnd: '2026-08-20T12:00:00.000Z',
    proposedState: 'IN_PROGRESS',
    proposedKickoff: '2026-08-20T10:00:00.000Z',
    proposedEnd: null,
    correctionReason: 'Ghi nhầm giờ kết thúc khi trận đấu mới hết hiệp một',
    supportingBasis: 'Biên bản xác nhận của giám sát trận đấu',
    reviewedScheduleRevisionId: resultIds[4],
    reviewedReportVersionId: report.id,
    reviewedReport: {
      id: report.id,
      versionNumber: 1,
      state: 'PENDING',
      enteredHomeScore: 1,
      enteredAwayScore: 0,
    },
    currentPendingReport: {
      id: report.id,
      versionNumber: 1,
      state: 'PENDING',
      enteredHomeScore: 1,
      enteredAwayScore: 0,
    },
    preparedBy: resultIds[8],
    contributors: [{ id: resultIds[8], fullName: 'Cán bộ kết quả', personnelCode: 'KQ01' }],
    submittedAt: '2026-08-20T12:10:00.000Z',
    decidedAt: null,
    decidedBy: null,
    decisionReason: null,
    match: {
      ...report.match,
      revision: '3',
      state: 'ENDED',
      actualKickoff: '2026-08-20T10:00:00.000Z',
      actualEnd: '2026-08-20T12:00:00.000Z',
    },
    contentDigest: 'a'.repeat(64),
    currentBasisDigest: 'b'.repeat(64),
    allowedActions: ['APPROVE', 'RETURN', 'REJECT'],
    blockedReasons: [],
    ...overrides,
  };
}

function summaryFixture(detail: ProgressionCorrectionDetail): ReportSummary {
  return {
    match: detail.match,
    reportCase: { id: resultIds[1], revision: '2', currentDraftVersionId: null },
    progressionCorrection: {
      caseId: detail.caseId,
      revision: detail.expectedCaseRevision,
      currentDraftVersionId: detail.state === 'DRAFT' ? detail.id : null,
      pendingVersionId: detail.state === 'PENDING' ? detail.id : null,
      latestVersionId: detail.id,
      latestState: detail.state,
    },
    pendingVersionId: detail.reviewedReportVersionId,
    officialVersionId: null,
    allowedActions: [],
    blockedReasons: detail.state === 'PENDING' ? ['PENDING_PROGRESSION_CORRECTION'] : [],
  };
}

function toRow(detail: ProgressionCorrectionDetail): ProgressionCorrectionRow {
  return {
    id: detail.id,
    caseId: detail.caseId,
    matchId: detail.matchId,
    versionNumber: detail.versionNumber,
    revision: detail.revision,
    state: detail.state,
    predecessorVersionId: detail.predecessorVersionId,
    beforeState: detail.beforeState,
    beforeKickoff: detail.beforeKickoff,
    beforeEnd: detail.beforeEnd,
    proposedState: detail.proposedState,
    proposedKickoff: detail.proposedKickoff,
    proposedEnd: detail.proposedEnd,
    correctionReason: detail.correctionReason,
    supportingBasis: detail.supportingBasis,
    reviewedScheduleRevisionId: detail.reviewedScheduleRevisionId,
    reviewedReportVersionId: detail.reviewedReportVersionId,
    preparedBy: detail.preparedBy,
    submittedAt: detail.submittedAt,
    decidedAt: detail.decidedAt,
    decidedBy: detail.decidedBy,
    decisionReason: detail.decisionReason,
  };
}

test('explains pending-report return consequence and reconciles an unknown approval with identical payload and Idempotency-Key', async () => {
  let detail = progressionFixture();
  const requests: { url: string; body: string; key: string | undefined }[] = [];
  const onMatchChanged = vi.fn();
  resultUi(
    async (url, init) => {
      const text = String(url);
      if (init?.method === 'POST' && text.endsWith('/approve')) {
        requests.push({
          url: text,
          body: String(init.body),
          key: (init.headers as Record<string, string>)['Idempotency-Key'],
        });
        if (requests.length === 1) throw new TypeError('Lost approval response');
        detail = {
          ...detail,
          revision: '3',
          state: 'APPROVED',
          allowedActions: [],
          match: { ...detail.match, state: 'IN_PROGRESS', actualEnd: null, revision: '4' },
        };
        return resultResponse({ id: detail.id, revision: '3', relatedId: detail.matchId });
      }
      if (text.includes('/progression-corrections')) return resultResponse([toRow(detail)]);
      return resultResponse(detail);
    },
    <ProgressionCorrectionReview
      matchId={detail.matchId}
      summary={summaryFixture(detail)}
      onMatchChanged={onMatchChanged}
      onGuardChange={() => {}}
      onAccessLost={() => {}}
    />,
  );

  await screen.findByText(/tự động chuyển sang Trả lại bổ sung với nội dung đã nộp giữ nguyên/);
  expect(
    screen.getByText(/cần tạo bản kế tiếp|tạo bản kế tiếp và kiểm tra lại/i),
  ).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Phê duyệt đảo tiến trình' }));
  const dialog = await screen.findByRole('dialog', {
    name: 'Phê duyệt đảo tiến trình · Đề nghị #1',
  });
  const confirm = within(dialog).getByRole('button', { name: 'Phê duyệt đảo tiến trình' });
  fireEvent.click(confirm);

  await screen.findByText('Chưa xác định kết quả quyết định. Giữ nguyên yêu cầu và xác minh lại.');
  expect(requests).toHaveLength(1);
  fireEvent.click(screen.getByRole('button', { name: 'Xác minh cùng quyết định' }));

  await waitFor(() => expect(requests).toHaveLength(2));
  expect(requests[0].key).toMatch(/^[0-9a-f-]{36}$/);
  expect(requests[1]).toEqual(requests[0]);
  await screen.findByText(/Đã phê duyệt đảo tiến trình/);
  expect(onMatchChanged).toHaveBeenCalled();
}, 20000);

test('requires mandatory reason for return/withdraw, shows 409 comparison and preserves entered reason', async () => {
  const detail = progressionFixture({
    allowedActions: ['RETURN', 'WITHDRAW'],
  });
  let detailCalls = 0;
  resultUi(
    async (url, init) => {
      const text = String(url);
      if (init?.method === 'POST' && text.endsWith('/return')) {
        return new Response(
          JSON.stringify({ error: { code: 'BASIS_CHANGED' }, requestId: 'req-409' }),
          { status: 409, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (text.includes('/progression-corrections')) return resultResponse([toRow(detail)]);
      if (++detailCalls === 1) return resultResponse(detail);
      return resultResponse({
        ...detail,
        revision: '3',
        state: 'WITHDRAWN',
        allowedActions: [],
      });
    },
    <ProgressionCorrectionReview
      matchId={detail.matchId}
      summary={summaryFixture(detail)}
      onMatchChanged={() => {}}
      onGuardChange={() => {}}
      onAccessLost={() => {}}
    />,
  );

  const returnBtn = await screen.findByRole('button', { name: 'Trả lại bổ sung' });
  expect(screen.getByRole('button', { name: 'Rút đề nghị đã nộp' })).toBeInTheDocument();
  fireEvent.click(returnBtn);
  const dialog = await screen.findByRole('dialog', { name: 'Trả lại bổ sung · Đề nghị #1' });
  const submit = within(dialog).getByRole('button', { name: 'Trả lại bổ sung' });
  expect(submit).toBeDisabled();
  fireEvent.change(screen.getByRole('textbox', { name: 'Lý do quyết định' }), {
    target: { value: 'Bổ sung biên bản xác nhận sân vận động' },
  });
  expect(submit).toBeEnabled();
  fireEvent.click(submit);

  await screen.findByText(
    'Căn cứ hiện tại đã thay đổi. Tải bản hiện tại để so sánh trước khi quyết định.',
  );
  fireEvent.click(screen.getByRole('button', { name: 'Tải bản hiện tại để so sánh' }));
  await screen.findByRole('table', { name: 'Đã xem và hiện tại' });
  expect(screen.getByRole('textbox', { name: 'Lý do quyết định' })).toHaveValue(
    'Bổ sung biên bản xác nhận sân vận động',
  );
}, 20000);

test('invokes onAccessLost on 403/404 and clears protected decision dialog on session loss', async () => {
  const detail = progressionFixture();
  const onAccessLost = vi.fn();
  let failAccess = false;
  const h = resultUi(
    async (url) => {
      if (failAccess) {
        return new Response(
          JSON.stringify({ error: { code: 'FORBIDDEN' }, requestId: 'req-403' }),
          { status: 403, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (String(url).includes('/progression-corrections')) return resultResponse([toRow(detail)]);
      return resultResponse(detail);
    },
    <ProgressionCorrectionReview
      matchId={detail.matchId}
      summary={summaryFixture(detail)}
      onMatchChanged={() => {}}
      onGuardChange={() => {}}
      onAccessLost={onAccessLost}
    />,
  );

  fireEvent.click(await screen.findByRole('button', { name: 'Phê duyệt đảo tiến trình' }));
  await screen.findByRole('dialog', { name: 'Phê duyệt đảo tiến trình · Đề nghị #1' });
  act(() => h.store.clear());
  expect(
    screen.getByText('Phiên đăng nhập đã thay đổi. Tải lại đề nghị trong phiên hiện tại.'),
  ).toBeInTheDocument();

  failAccess = true;
  fireEvent.click(screen.getByRole('button', { name: 'Tải lại' }));
  await waitFor(() => expect(onAccessLost).toHaveBeenCalledTimes(1));
}, 20000);

test('blocks silent rebasing of a stale draft until operator reviews current basis comparison', async () => {
  const staleDraft = progressionFixture({
    state: 'DRAFT',
    submittedAt: null,
    allowedActions: ['SAVE'],
    blockedReasons: ['BASIS_CHANGED'],
    expectedMatchRevision: '4',
    proposalExpectedMatchRevision: '3',
    beforeState: 'ENDED',
    beforeKickoff: '2026-08-20T10:00:00Z',
    beforeEnd: '2026-08-20T12:00:00Z',
    proposedState: 'IN_PROGRESS',
    proposedKickoff: '2026-08-20T10:00:00Z',
    match: {
      id: '20000000-0000-4000-8000-000000000001',
      revision: '4',
      roundNumber: 1,
      state: 'IN_PROGRESS',
      actualKickoff: '2026-08-20T10:00:00Z',
      actualEnd: null,
      currentScheduleRevisionId: '30000000-0000-4000-8000-000000000001',
      homeClub: { id: 'c1', name: 'CLB A', abbreviation: 'CLA' },
      awayClub: { id: 'c2', name: 'CLB B', abbreviation: 'CLB' },
      schedule: null,
    },
    currentPendingReport: null,
  });
  let savedBody: Record<string, unknown> | undefined;
  resultUi(
    async (url, init) => {
      const text = String(url);
      if (init?.method === 'PATCH' && text.includes(staleDraft.id)) {
        const parsed = JSON.parse(String(init.body)) as Record<string, unknown>;
        if (parsed.expectedMatchRevision !== '4') {
          return new Response(
            JSON.stringify({ error: { code: 'BASIS_CHANGED' }, requestId: 'req-stale-rev' }),
            { status: 409, headers: { 'Content-Type': 'application/json' } },
          );
        }
        savedBody = parsed;
        return resultResponse({
          id: staleDraft.id,
          revision: '3',
          state: 'DRAFT',
          contentDigest: 'd',
          basisDigest: 'b',
        });
      }
      if (text.includes('/progression-corrections')) return resultResponse([toRow(staleDraft)]);
      return resultResponse(staleDraft);
    },
    <ProgressionCorrectionReview
      matchId={staleDraft.matchId}
      summary={summaryFixture(staleDraft)}
      onMatchChanged={() => {}}
      onGuardChange={() => {}}
      onAccessLost={() => {}}
    />,
  );

  await screen.findByRole('table', { name: 'Căn cứ lúc lập nháp và hiện tại' });
  expect(screen.getByRole('button', { name: 'Lưu bản nháp đề nghị' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Áp dụng căn cứ hiện tại để xem xét lại' }));
  const saveBtn = screen.getByRole('button', { name: 'Lưu bản nháp đề nghị' });
  expect(saveBtn).toBeEnabled();
  fireEvent.click(saveBtn);
  await waitFor(() => expect(savedBody).toBeDefined());
  expect(savedBody).toMatchObject({
    expectedMatchRevision: '4',
    reviewedScheduleRevisionId: '30000000-0000-4000-8000-000000000001',
    proposedState: 'NOT_STARTED',
    reviewedReportVersionId: null,
  });
}, 20000);
