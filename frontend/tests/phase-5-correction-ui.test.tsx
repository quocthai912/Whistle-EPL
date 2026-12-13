import { expect, test } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import {
  CreateOfficialCorrectionDialog,
  OfficialCorrectionEditor,
} from '../src/features/results/OfficialCorrectionEditor';
import { OfficialCorrectionReview } from '../src/features/results/OfficialCorrectionReview';
import { reportFixture, resultIds, resultResponse, resultUi } from './phase-5-ui.fixture';
import type { ReportDetail, ReportSummary } from '../src/features/results/results-model';

function correctionFixture(): ReportDetail {
  const base = reportFixture();
  return {
    ...base,
    id: resultIds[9],
    versionNumber: 2,
    state: 'PENDING',
    baseOfficialReportVersionId: resultIds[0],
    officialVersionId: resultIds[0],
    pendingVersionId: resultIds[9],
    correctionReason: 'Đối chiếu biên bản gốc: bàn phút 60 hợp lệ cho đội khách',
    actualKickoff: '2026-08-20T10:00:00Z',
    actualEnd: '2026-08-20T12:00:00Z',
    enteredHomeScore: 1,
    enteredAwayScore: 1,
    refereeName: 'Trọng tài hiệu đính',
    originalReportReference: 'BM3-V2',
    allowedActions: ['VALIDATE', 'APPROVE', 'RETURN', 'REJECT'],
    baseline: {
      id: resultIds[0],
      versionNumber: 1,
      state: 'CONFIRMED',
      actualKickoff: '2026-08-20T10:00:00Z',
      actualEnd: '2026-08-20T12:00:00Z',
      enteredHomeScore: 2,
      enteredAwayScore: 0,
      refereeName: 'Trọng tài ban đầu',
      originalReportReference: 'BM3-V1',
      appearancesCount: 2,
      goalsCount: 2,
      cardsCount: 0,
      discrepancyReason: null,
    },
  };
}

test('retains old official display above before/after comparison and distinguishes stale baseline without rebasing', () => {
  const detail = correctionFixture();
  detail.officialVersionId = resultIds[7];
  const summary: ReportSummary = {
    match: detail.match,
    reportCase: { id: detail.caseId, revision: '5', currentDraftVersionId: null },
    pendingVersionId: detail.id,
    officialVersionId: resultIds[7],
    officialScore: { home: 3, away: 0 },
    allowedActions: [],
    blockedReasons: ['BASIS_CHANGED'],
  };
  const { store } = resultUi(
    async () => resultResponse(detail),
    <OfficialCorrectionEditor detail={detail} summary={summary} />,
  );
  store.acceptSession({
    account: {
      id: resultIds[8],
      personnelCode: 'KQ01',
      username: 'officer',
      fullName: 'Cán bộ kết quả',
    },
    changeRequired: false,
    seasonRoles: [{ seasonId: detail.seasonId, roleCode: 'RESULTS_OFFICER' }],
    preparationCapabilities: {
      direct: [],
      delegated: [
        {
          seasonId: detail.seasonId,
          actionCode: 'PREPARE_OFFICIAL_RESULT_CORRECTION',
        },
      ],
    },
  });
  expect(screen.getByText(/Đang chính thức: 3 – 0/)).toBeInTheDocument();
  expect(screen.queryByText(/3 – 0 · Phiên bản 1/)).not.toBeInTheDocument();
  expect(screen.getByText(/Kết quả chính thức làm căn cứ đã thay đổi/)).toBeInTheDocument();
  expect(
    screen.getByText(/Đối chiếu biên bản gốc: bàn phút 60 hợp lệ cho đội khách/),
  ).toBeInTheDocument();
  const table = screen.getByRole('table', {
    name: 'So sánh kết quả chính thức và đề xuất điều chỉnh',
  });
  expect(within(table).getByText('Bản gốc làm căn cứ (đã bị thay)')).toBeInTheDocument();
  expect(within(table).getByText('Đề xuất')).toBeInTheDocument();
  expect(within(table).getByText('2 – 0')).toBeInTheDocument();
  expect(within(table).getByText('1 – 1')).toBeInTheDocument();
});

test('never exposes approval actions to a delegated preparer or contributor in OfficialCorrectionReview', () => {
  const detail = correctionFixture();
  detail.allowedActions = ['VALIDATE', 'WITHDRAW'];
  resultUi(
    async () => resultResponse(detail),
    <OfficialCorrectionReview
      detail={detail}
      onUpdated={() => {}}
      onGuardChange={() => {}}
      onAccessLost={() => {}}
    />,
  );
  expect(
    screen.queryByRole('button', { name: 'Xem xét phê duyệt điều chỉnh' }),
  ).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Trả lại bổ sung' })).not.toBeInTheDocument();
  expect(screen.getByText(/Không có quyền quyết định độc lập khả dụng/)).toBeInTheDocument();
});

test('reviews exact pending correction, recovers lost approve response with identical key and payload', async () => {
  const detail = correctionFixture();
  const approveCalls: { url: string; body: Record<string, unknown>; key: string | null }[] = [];
  let failOnce = true;
  let updated: ReportDetail | undefined;
  resultUi(
    async (url, init) => {
      const target = String(url);
      if (target.endsWith(`/result-corrections/${detail.id}/validate`))
        return resultResponse({
          versionId: detail.id,
          validatedRevision: detail.revision,
          contentDigest: detail.contentDigest,
          basisDigest: detail.currentBasisDigest,
          totalFindings: 0,
          blockingCount: 0,
          findings: [],
          countsByCategory: {},
          countsBySeverity: {},
        });
      if (target.endsWith(`/result-corrections/${detail.id}/approve`)) {
        const headers = new Headers(init?.headers);
        approveCalls.push({
          url: target,
          body: JSON.parse(String(init?.body)),
          key: headers.get('Idempotency-Key'),
        });
        if (failOnce) {
          failOnce = false;
          throw new TypeError('Network lost');
        }
        return resultResponse({ id: detail.id, revision: '2', relatedId: detail.matchId });
      }
      return resultResponse(
        approveCalls.length >= 2
          ? {
              ...detail,
              revision: '2',
              state: 'CONFIRMED',
              officialVersionId: detail.id,
              allowedActions: ['VALIDATE'],
            }
          : detail,
      );
    },
    <OfficialCorrectionReview
      detail={detail}
      onUpdated={(next) => {
        updated = next;
      }}
      onGuardChange={() => {}}
      onAccessLost={() => {}}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Xem xét phê duyệt điều chỉnh' }));
  const dialog = await screen.findByRole('dialog', { name: 'Xem xét điều chỉnh · Phiên bản 2' });
  const approveBtn = await within(dialog).findByRole('button', {
    name: 'Phê duyệt điều chỉnh kết quả chính thức',
  });
  await waitFor(() => expect(approveBtn).toBeEnabled());
  fireEvent.click(approveBtn);
  await within(dialog).findByText(
    'Chưa xác định kết quả quyết định. Giữ nguyên yêu cầu và xác minh lại.',
  );
  fireEvent.click(within(dialog).getByRole('button', { name: 'Xác minh cùng quyết định' }));
  await waitFor(() => expect(updated?.state).toBe('CONFIRMED'));
  expect(approveCalls).toHaveLength(2);
  expect(approveCalls[1]).toEqual(approveCalls[0]);
  expect(approveCalls[0].body).toEqual({
    expectedRevision: detail.revision,
    expectedCaseRevision: detail.expectedCaseRevision,
    expectedMatchRevision: detail.expectedMatchRevision,
    submittedVersionId: detail.id,
    baseOfficialReportVersionId: detail.baseOfficialReportVersionId,
    reviewedContentDigest: detail.contentDigest,
    reviewedBasisDigest: detail.currentBasisDigest,
  });
}, 20000);

test('creates an official correction draft with mandatory reason and exact idempotency retry', async () => {
  const detail = correctionFixture();
  const summary: ReportSummary = {
    match: detail.match,
    reportCase: { id: detail.caseId, revision: '4', currentDraftVersionId: null },
    pendingVersionId: null,
    officialVersionId: resultIds[0],
    officialScore: { home: 2, away: 0 },
    allowedActions: ['CREATE_CORRECTION'],
    blockedReasons: [],
  };
  const calls: { body: Record<string, unknown>; key: string | null }[] = [];
  let failOnce = true;
  let created: ReportDetail | undefined;
  resultUi(
    async (url, init) => {
      if (String(url).endsWith('/result-corrections') && init?.method === 'POST') {
        const headers = new Headers(init.headers);
        calls.push({
          body: JSON.parse(String(init.body)),
          key: headers.get('Idempotency-Key'),
        });
        if (failOnce) {
          failOnce = false;
          throw new TypeError('Lost create response');
        }
        return resultResponse({ id: detail.id, revision: '1', relatedId: detail.matchId }, 201);
      }
      return resultResponse({ ...detail, state: 'DRAFT' });
    },
    <CreateOfficialCorrectionDialog
      open={true}
      mode="create"
      summary={summary}
      onCreated={(next) => {
        created = next;
      }}
      onClose={() => {}}
      onGuardChange={() => {}}
      onAccessLost={() => {}}
    />,
  );
  const dialog = screen.getByRole('dialog', {
    name: 'Tạo đề nghị điều chỉnh kết quả chính thức',
  });
  const submitBtn = within(dialog).getByRole('button', { name: 'Tạo đề nghị điều chỉnh' });
  expect(submitBtn).toBeDisabled();
  fireEvent.change(within(dialog).getByRole('textbox', { name: 'Lý do điều chỉnh' }), {
    target: { value: '  Hiệu đính tỷ số theo biên bản gốc  ' },
  });
  expect(submitBtn).toBeEnabled();
  fireEvent.click(submitBtn);
  await within(dialog).findByText(
    'Chưa xác định kết quả tạo đề nghị điều chỉnh. Giữ nguyên lý do và xác minh lại.',
  );
  fireEvent.click(within(dialog).getByRole('button', { name: 'Xác minh tạo đề nghị điều chỉnh' }));
  await waitFor(() => expect(created?.id).toBe(detail.id));
  expect(calls).toHaveLength(2);
  expect(calls[1]).toEqual(calls[0]);
  expect(calls[0].body).toEqual({
    expectedMatchRevision: detail.match.revision,
    expectedCaseRevision: '4',
    baseOfficialReportVersionId: resultIds[0],
    correctionReason: 'Hiệu đính tỷ số theo biên bản gốc',
  });
}, 20000);

test('reloads fresh workspace state when creating a correction hits 409 conflict', async () => {
  const detail = correctionFixture();
  const summary: ReportSummary = {
    match: detail.match,
    reportCase: { id: detail.caseId, revision: '4', currentDraftVersionId: null },
    pendingVersionId: null,
    officialVersionId: resultIds[0],
    officialScore: { home: 2, away: 0 },
    allowedActions: ['CREATE_CORRECTION'],
    blockedReasons: [],
  };
  let reloaded = false;
  resultUi(
    async () =>
      new Response(JSON.stringify({ code: 'BASIS_CHANGED', message: 'Căn cứ đã thay đổi' }), {
        status: 409,
        headers: { 'content-type': 'application/json' },
      }),
    <CreateOfficialCorrectionDialog
      open={true}
      mode="create"
      summary={summary}
      onCreated={() => {}}
      onReload={() => {
        reloaded = true;
      }}
      onClose={() => {}}
      onGuardChange={() => {}}
      onAccessLost={() => {}}
    />,
  );
  const dialog = screen.getByRole('dialog', {
    name: 'Tạo đề nghị điều chỉnh kết quả chính thức',
  });
  fireEvent.change(within(dialog).getByRole('textbox', { name: 'Lý do điều chỉnh' }), {
    target: { value: 'Căn cứ đã đổi' },
  });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Tạo đề nghị điều chỉnh' }));
  const reloadBtn = await within(dialog).findByRole('button', { name: 'Đóng và tải lại' });
  fireEvent.click(reloadBtn);
  expect(reloaded).toBe(true);
});

test('recovers a stale correction draft via explicit review-baseline action and ignores mismatched summary score', async () => {
  const detail = correctionFixture();
  detail.state = 'DRAFT';
  detail.officialVersionId = resultIds[7];
  detail.allowedActions = ['VALIDATE', 'REVIEW_BASELINE'];
  const staleSummary: ReportSummary = {
    match: detail.match,
    reportCase: { id: detail.caseId, revision: '5', currentDraftVersionId: detail.id },
    pendingVersionId: null,
    officialVersionId: resultIds[0], // stale summary not yet matching detail.officialVersionId
    officialScore: { home: 2, away: 0 },
    allowedActions: [],
    blockedReasons: [],
  };
  const calls: Record<string, unknown>[] = [];
  let updated: ReportDetail | undefined;
  resultUi(
    async (url, init) => {
      if (String(url).endsWith(`/result-corrections/${detail.id}/review-baseline`)) {
        calls.push(JSON.parse(String(init?.body)));
        return resultResponse({ id: detail.id, revision: '2' });
      }
      return resultResponse(
        calls.length > 0
          ? {
              ...detail,
              revision: '2',
              baseOfficialReportVersionId: resultIds[7],
              allowedActions: ['VALIDATE', 'SAVE', 'SUBMIT'],
            }
          : detail,
      );
    },
    <OfficialCorrectionEditor
      detail={detail}
      summary={staleSummary}
      onUpdated={(next) => {
        updated = next;
      }}
      onGuardChange={() => {}}
      onAccessLost={() => {}}
    />,
  );
  // Mismatched summary.officialVersionId must NOT display stale 2 - 0 as current official score.
  expect(screen.getByText(/Đang chính thức: —/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Rà soát trên căn cứ chính thức mới' }));
  const dialog = await screen.findByRole('dialog', {
    name: 'Rà soát đề nghị trên căn cứ chính thức mới',
  });
  fireEvent.change(
    within(dialog).getByRole('textbox', { name: 'Lý do điều chỉnh trên căn cứ mới' }),
    { target: { value: 'Rà soát lại trên kết quả chính thức mới' } },
  );
  fireEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận rà soát căn cứ mới' }));
  await waitFor(() => expect(updated?.baseOfficialReportVersionId).toBe(resultIds[7]));
  expect(calls).toHaveLength(1);
  expect(calls[0]).toEqual({
    expectedRevision: detail.revision,
    expectedCaseRevision: detail.expectedCaseRevision,
    expectedMatchRevision: detail.expectedMatchRevision,
    baseOfficialReportVersionId: resultIds[7],
    reviewedContentDigest: detail.contentDigest,
    reviewedBasisDigest: detail.currentBasisDigest,
    correctionReason: 'Rà soát lại trên kết quả chính thức mới',
  });
});
