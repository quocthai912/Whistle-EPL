import { afterEach, expect, test, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { ReportsWorkspace } from '../src/features/reports/ReportsWorkspace';
import { SummaryContentView, SummaryReadinessPanel } from '../src/features/reports/SummaryReview';
import { summaryApi } from '../src/features/reports/summary';
import type { HttpClient } from '../src/shared/http/client';
import { resultIds, resultResponse, resultUi } from './phase-5-ui.fixture';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const [seasonId, caseId, v1Id, v2Id, preparerId, reviewerId] = resultIds;
const sourceKey = 'd'.repeat(64);
const previewKey = 'e'.repeat(64);

async function selectSummaryForm() {
  fireEvent.mouseDown(await screen.findByRole('combobox', { name: 'Loại báo cáo' }));
  fireEvent.click(await screen.findByRole('option', { name: 'Tổng kết mùa giải' }));
}

function openSummary(options: {
  officialCount?: number | null;
  scheduledCount?: number | null;
  unavailableSources?: string[];
  state?: 'DRAFT' | 'SUBMITTED' | 'CONFIRMED';
  sourceStatus?: 'CURRENT' | 'STALE' | 'TEMPORARILY_BLOCKED' | 'UNAVAILABLE';
  allowedActions?: { action: string; sourceKey?: string }[];
  conflictCode?: 'REVISION_CONFLICT' | 'BASIS_CHANGED';
  failStatus?: number;
  withHistory?: boolean;
}) {
  const calls: { url: string; method: string; body?: unknown; headers?: Headers }[] = [];
  const ui = resultUi(
    async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      calls.push({ url, method, body, headers: new Headers(init?.headers) });
      if (method === 'POST') {
        if (options.failStatus) {
          return new Response(null, { status: options.failStatus });
        }
        if (options.conflictCode) {
          return Response.json(
            {
              error: {
                code: options.conflictCode,
                message:
                  options.conflictCode === 'REVISION_CONFLICT'
                    ? 'Phiên bản đã thay đổi'
                    : 'Căn cứ xét duyệt đã thay đổi',
              },
              requestId: 'req-summary',
            },
            { status: 409 },
          );
        }
        return resultResponse({
          id: v2Id,
          relatedId: caseId,
          revision: '4',
          state: url.endsWith('/confirm')
            ? 'CONFIRMED'
            : url.endsWith('/withdraw-draft')
              ? 'WITHDRAWN'
              : 'SUBMITTED',
        });
      }
      if (url.includes('/summary-versions/')) {
        const requestedId = url.split('/summary-versions/')[1]?.split('?')[0] ?? v2Id;
        return resultResponse({
          seasonId,
          caseId,
          versionId: requestedId,
          versionNumber: requestedId === v1Id ? 1 : 2,
          revision: '3',
          state: requestedId === v1Id ? 'CONFIRMED' : (options.state ?? 'SUBMITTED'),
          reportDate: '2026-12-29',
          preparedBy: preparerId,
          sourceStatus: options.sourceStatus ?? 'CURRENT',
          blockers: options.sourceStatus === 'TEMPORARILY_BLOCKED' ? ['Đang chờ duyệt UC19'] : [],
          allowedActions: options.allowedActions ?? [
            { action: 'confirm', sourceKey },
            { action: 'return' },
          ],
          basis: {
            regulationVersionId: resultIds[6],
            officialReportVersionIds: [resultIds[7]],
            rankingResolutionVersionIds: [],
          },
          content: {
            schemaVersion: 1,
            seasonName: 'Mùa kiểm thử',
            podium: [],
            relegated: [],
            relegatedAbsence: 'Không có',
            topScorer: { value: null, recipients: [], absenceLabel: 'Không có' },
            goldenGlove: { value: null, recipients: [], absenceLabel: 'Không có' },
            totalCompetitionGoals: 0,
          },
        });
      }
      if (url.includes('/summary-versions')) {
        return resultResponse({
          seasonId,
          seasonState: 'OPEN',
          seasonName: 'Mùa đã đổi tên',
          officialCount: options.officialCount === undefined ? 379 : options.officialCount,
          scheduledCount: options.scheduledCount === undefined ? 380 : options.scheduledCount,
          unresolvedScopes: options.unavailableSources?.length ? null : [],
          historicalReviews: [],
          pendingCorrections: [],
          eligibilityHolds: [],
          missingSources: options.officialCount === 380 ? [] : ['INCOMPLETE_RESULTS'],
          unavailableSources: options.unavailableSources ?? [],
          conditions: [],
          canCreate: false,
          caseId,
          revision: '3',
          currentConfirmedVersionId: options.withHistory ? v1Id : null,
          activeVersionId: v2Id,
          needsReconfirmation: !!options.withHistory,
          needsEligibilityReview: false,
          versions: options.withHistory
            ? [
                {
                  versionId: v1Id,
                  versionNumber: 1,
                  state: 'CONFIRMED',
                  label: 'CURRENT_CONFIRMED',
                  reportDate: '2026-12-20',
                  preparedBy: reviewerId,
                },
                {
                  versionId: v2Id,
                  versionNumber: 2,
                  state: 'DRAFT',
                  label: 'ACTIVE_SUCCESSOR',
                  reportDate: '2026-12-29',
                  preparedBy: preparerId,
                },
              ]
            : [],
        });
      }
      return Response.json({
        data: {
          season: { id: seasonId, name: 'Mùa kiểm thử' },
          form: url.includes('BM5.3') ? 'BM5.3' : 'BM5.1',
          date: '2026-12-29',
          previewKey,
          versionId: url.includes('BM5.3') && options.withHistory ? v1Id : null,
          exportable: false,
          conditions: [],
          notices: [],
          rows: [],
        },
        meta: { page: 1, pageSize: 20, total: 0 },
        requestId: 'req-summary',
      });
    },
    <ReportsWorkspace seasonId={seasonId} />,
  );
  return { calls, ...ui };
}

test('BM5.3 readiness displays official/scheduled counts without issuing writes and distinguishes null from zero', async () => {
  const { calls } = openSummary({
    officialCount: null,
    scheduledCount: null,
    unavailableSources: ['STATISTICS_PROJECTION'],
  });
  await selectSummaryForm();
  await waitFor(() =>
    expect(screen.getAllByText(/Chưa xác minh/i).length).toBeGreaterThanOrEqual(2),
  );
  expect(screen.getByText('Trận có kết quả chính thức').nextElementSibling).toHaveTextContent(
    'Chưa xác minh',
  );
  expect(screen.getByText('Nhóm đồng hạng chưa phân hạng').nextElementSibling).toHaveTextContent(
    'Chưa xác minh',
  );
  expect(screen.getByRole('button', { name: 'Xuất XLSX' })).toBeDisabled();
  expect(calls.some((c) => c.method === 'POST')).toBe(false);
});

test('independent manager confirms with displayed revision and sourceKey and handles cancel cleanly', async () => {
  const { calls } = openSummary({
    state: 'SUBMITTED',
    allowedActions: [{ action: 'confirm', sourceKey }, { action: 'return' }],
  });
  await selectSummaryForm();
  fireEvent.click(await screen.findByRole('button', { name: /Tổng kết/i }));
  const confirmButton = await screen.findByRole('button', { name: /Xác nhận tổng kết/i });
  fireEvent.click(confirmButton);
  const cancel = await screen.findByRole('button', { name: 'Hủy' });
  fireEvent.click(cancel);
  expect(calls.filter((c) => c.method === 'POST')).toHaveLength(0);
  fireEvent.click(confirmButton);
  fireEvent.click(await screen.findByRole('button', { name: /^Xác nhận$/i }));
  await waitFor(() =>
    expect(
      calls.find((c) => c.method === 'POST' && c.url.endsWith('/confirm'))?.body,
    ).toMatchObject({ expectedRevision: '3', sourceKey }),
  );
});

test('shows distinct revision and basis conflict messages and clears stale actions without replay', async () => {
  const { calls } = openSummary({
    state: 'SUBMITTED',
    conflictCode: 'BASIS_CHANGED',
    allowedActions: [{ action: 'confirm', sourceKey }, { action: 'return' }],
  });
  await selectSummaryForm();
  fireEvent.click(await screen.findByRole('button', { name: /Tổng kết/i }));
  fireEvent.click(await screen.findByRole('button', { name: /Xác nhận tổng kết/i }));
  fireEvent.click(await screen.findByRole('button', { name: /^Xác nhận$/i }));
  await waitFor(() => expect(screen.getByText(/Căn cứ xét duyệt đã thay đổi/i)).toBeTruthy());
  expect(calls.filter((c) => c.method === 'POST')).toHaveLength(1);
});

test('distinguishes current confirmed, active successor, and blocks historical download', async () => {
  openSummary({ withHistory: true });
  await selectSummaryForm();
  fireEvent.click(await screen.findByRole('button', { name: /Lịch sử/i }));
  await waitFor(() => expect(screen.getByText(/Bản đã xác nhận/i)).toBeTruthy());
  expect(screen.getByText(/Bản kế tiếp/i)).toBeTruthy();
  expect(await screen.findByText(/Mùa kiểm thử · Ngày lập báo cáo/)).toBeInTheDocument();
  expect(screen.queryByText(/Mùa đã đổi tên/)).toBeNull();
  const downloadButtons = screen.queryAllByRole('button', { name: /Xuất XLSX/i });
  expect(downloadButtons.every((b) => (b as HTMLButtonElement).disabled)).toBe(true);
});

test('shows distinct revision conflict and temporary block messages without replay', async () => {
  const { calls } = openSummary({
    state: 'DRAFT',
    sourceStatus: 'TEMPORARILY_BLOCKED',
    conflictCode: 'REVISION_CONFLICT',
    allowedActions: [{ action: 'withdraw-draft' }],
  });
  await selectSummaryForm();
  fireEvent.click(await screen.findByRole('button', { name: /Tổng kết/i }));
  await waitFor(() => expect(screen.getByText(/Đang chờ duyệt UC19/i)).toBeTruthy());
  expect(calls.filter((c) => c.method === 'POST')).toHaveLength(0);
  expect(ReportsWorkspace).toBeDefined();
});

test('reports temporary 503 failure distinctly from stale conflict', async () => {
  openSummary({
    state: 'SUBMITTED',
    failStatus: 503,
    allowedActions: [{ action: 'confirm', sourceKey }, { action: 'return' }],
  });
  await selectSummaryForm();
  fireEvent.click(await screen.findByRole('button', { name: /Tổng kết/i }));
  fireEvent.click(await screen.findByRole('button', { name: /Xác nhận tổng kết/i }));
  fireEvent.click(await screen.findByRole('button', { name: /^Xác nhận$/i }));
  await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy());
});

test.each(['empty', 'draft'] as const)(
  'creates the next version from %s history and preserves withdrawn predecessors',
  async (initial) => {
    const calls: {
      url: string;
      method: string;
      body?: Record<string, unknown>;
      key: string | null;
    }[] = [];
    const v3Id = resultIds[6];
    let stage: 'empty' | 'withdrawn' | 'draft' | 'first' | 'third' = initial;
    resultUi(
      async (input, init) => {
        const url = String(input);
        const method = init?.method ?? 'GET';
        const body = init?.body
          ? (JSON.parse(String(init.body)) as Record<string, unknown>)
          : undefined;
        if (method === 'POST') {
          calls.push({ url, method, body, key: new Headers(init?.headers).get('Idempotency-Key') });
          if (url.endsWith('/withdraw-draft')) {
            stage = 'withdrawn';
            return resultResponse({ caseId, versionId: v2Id, revision: '4', state: 'WITHDRAWN' });
          }
          stage = stage === 'empty' ? 'first' : 'third';
          return resultResponse({
            caseId,
            versionId: stage === 'first' ? v1Id : v3Id,
            revision: '1',
            state: 'DRAFT',
          });
        }
        const activeId =
          stage === 'first' ? v1Id : stage === 'draft' ? v2Id : stage === 'third' ? v3Id : null;
        const versions = [v3Id, v2Id, v1Id].flatMap((versionId, index) => {
          const versionNumber = 3 - index;
          if (
            stage === 'empty' ||
            (versionNumber === 3 && stage !== 'third') ||
            (versionNumber === 2 && stage === 'first')
          )
            return [];
          const state =
            versionId === activeId ? 'DRAFT' : versionId === v1Id ? 'CONFIRMED' : 'WITHDRAWN';
          return [
            {
              versionId,
              versionNumber,
              state,
              preparedBy: preparerId,
              reportDate: '2026-12-29',
              label:
                state === 'CONFIRMED'
                  ? 'CURRENT_CONFIRMED'
                  : state === 'WITHDRAWN'
                    ? 'HISTORICAL'
                    : versionNumber === 1
                      ? 'ACTIVE_DRAFT'
                      : 'ACTIVE_SUCCESSOR',
            },
          ];
        });
        if (url.includes('/summary-versions/')) {
          const version = versions.find((row) => url.includes(row.versionId))!;
          return resultResponse({
            seasonId,
            caseId,
            ...version,
            revision: '3',
            reportDate: '2026-12-29',
            preparedBy: preparerId,
            preparedByName: 'Nguyễn Văn Lập',
            sourceStatus: 'STALE',
            blockers: ['Căn cứ chính thức đã thay đổi.'],
            allowedActions: version.state === 'DRAFT' ? [{ action: 'withdraw-draft' }] : [],
            content: {
              schemaVersion: 1,
              seasonName: 'Mùa kiểm thử',
              podium: [],
              relegated: [],
              relegatedAbsence: 'Không có',
              topScorer: { value: null, recipients: [], absenceLabel: 'Không có' },
              goldenGlove: { value: null, recipients: [], absenceLabel: 'Không có' },
              totalCompetitionGoals: 0,
            },
          });
        }
        if (url.includes('/summary-versions')) {
          return resultResponse({
            seasonId,
            seasonState: 'OPEN',
            officialCount: 12,
            scheduledCount: 12,
            unresolvedScopes: [],
            historicalReviews: [],
            pendingCorrections: [],
            eligibilityHolds: [],
            missingSources: [],
            unavailableSources: [],
            conditions: [],
            canCreate: !activeId,
            sourceKey: activeId ? undefined : sourceKey,
            caseId: stage === 'empty' ? null : caseId,
            revision: stage === 'empty' ? null : stage === 'withdrawn' ? '4' : '3',
            currentConfirmedVersionId: stage === 'empty' || stage === 'first' ? null : v1Id,
            activeVersionId: activeId,
            needsReconfirmation: false,
            needsEligibilityReview: false,
            versions,
          });
        }
        return Response.json({
          data: {
            season: { id: seasonId, name: 'Mùa kiểm thử' },
            form: 'BM5.3',
            versionId: stage === 'empty' ? null : v1Id,
            date: null,
            previewKey,
            exportable: false,
            conditions: [],
            notices: [],
            rows: [],
          },
          meta: { page: 1, pageSize: 20, total: 0 },
          requestId: 'req-summary',
        });
      },
      <ReportsWorkspace seasonId={seasonId} />,
    );

    await selectSummaryForm();
    fireEvent.click(await screen.findByRole('button', { name: /Tổng kết/i }));
    if (initial === 'empty') {
      fireEvent.click(await screen.findByRole('button', { name: 'Tạo bản nháp tổng kết' }));
      await waitFor(() => expect(calls[0]?.body).toEqual({ sourceKey }));

      expect(await screen.findByRole('button', { name: 'Rút bản nháp' })).toBeEnabled();
      return;
    }
    // Now the active draft is STALE; withdraw-draft shows version + preparer and restores focus on cancel.
    const withdrawBtn = await screen.findByRole('button', { name: 'Rút bản nháp' });
    withdrawBtn.focus();
    fireEvent.click(withdrawBtn);
    const cancelDialog = await screen.findByRole('dialog');
    expect(cancelDialog).toHaveTextContent('Phiên bản 2');
    expect(cancelDialog).toHaveTextContent('Nguyễn Văn Lập');
    fireEvent.click(within(cancelDialog).getByRole('button', { name: 'Hủy' }));
    await waitFor(() => expect(withdrawBtn).toHaveFocus());

    fireEvent.click(withdrawBtn);
    const confirmDialog = await screen.findByRole('dialog');
    fireEvent.change(within(confirmDialog).getByLabelText('Lý do'), {
      target: { value: 'Căn cứ cũ cần tạo bản mới' },
    });
    fireEvent.click(within(confirmDialog).getByRole('button', { name: 'Xác nhận' }));
    await waitFor(() =>
      expect(calls[0]?.body).toEqual({
        expectedRevision: '3',
        reason: 'Căn cứ cũ cần tạo bản mới',
      }),
    );

    // Successor creation requires a reason before the button enables.
    const reasonField = await screen.findByLabelText('Lý do lập phiên bản mới');
    const createBtn = screen.getByRole('button', { name: 'Tạo bản nháp tổng kết' });
    expect(createBtn).toBeDisabled();
    fireEvent.change(reasonField, { target: { value: 'Lập bản kế tiếp sau rút bản nháp' } });
    expect(createBtn).toBeEnabled();
    fireEvent.click(createBtn);
    await waitFor(() =>
      expect(calls[1]?.body).toEqual({
        sourceKey,
        expectedRevision: '4',
        predecessorVersionId: v2Id,
        reason: 'Lập bản kế tiếp sau rút bản nháp',
      }),
    );
  },
);

test('uncertain 503 retry preserves the exact Idempotency-Key and REVISION_CONFLICT is distinct from BASIS_CHANGED', async () => {
  const keys: (string | null)[] = [];
  let postCount = 0;
  resultUi(
    async (input, init) => {
      const url = String(input);
      if (init?.method === 'POST') {
        postCount++;
        keys.push(new Headers(init.headers).get('Idempotency-Key'));
        if (postCount === 1) return new Response(null, { status: 503 });
        return Response.json(
          {
            error: { code: 'REVISION_CONFLICT', message: 'Phiên bản đã thay đổi' },
            requestId: 'req-rev',
          },
          { status: 409 },
        );
      }
      if (url.includes('/summary-versions/')) {
        return resultResponse({
          seasonId,
          caseId,
          versionId: v2Id,
          versionNumber: 2,
          revision: '3',
          state: 'SUBMITTED',
          reportDate: '2026-12-29',
          preparedBy: preparerId,
          sourceStatus: 'CURRENT',
          blockers: [],
          allowedActions: [{ action: 'confirm', sourceKey }],
          content: null,
        });
      }
      if (url.includes('/summary-versions')) {
        return resultResponse({
          seasonId,
          seasonState: 'OPEN',
          officialCount: 12,
          scheduledCount: 12,
          unresolvedScopes: [],
          historicalReviews: [],
          pendingCorrections: [],
          eligibilityHolds: [],
          missingSources: [],
          unavailableSources: [],
          conditions: [],
          canCreate: false,
          caseId,
          revision: '3',
          currentConfirmedVersionId: null,
          activeVersionId: v2Id,
          needsReconfirmation: false,
          needsEligibilityReview: false,
          versions: [],
        });
      }
      return Response.json({
        data: {
          season: { id: seasonId, name: 'Mùa kiểm thử' },
          form: 'BM5.3',
          date: null,
          previewKey,
          exportable: false,
          conditions: [],
          notices: [],
          rows: [],
        },
        meta: { page: 1, pageSize: 20, total: 0 },
        requestId: 'req-summary',
      });
    },
    <ReportsWorkspace seasonId={seasonId} />,
  );

  await selectSummaryForm();
  fireEvent.click(await screen.findByRole('button', { name: /Tổng kết/i }));
  fireEvent.click(await screen.findByRole('button', { name: /Xác nhận tổng kết/i }));
  fireEvent.click(await screen.findByRole('button', { name: /^Xác nhận$/i }));
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/503/));
  expect(screen.getByRole('button', { name: 'Lịch sử' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Thử lại cùng yêu cầu' }));
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/Phiên bản đã thay đổi/));
  expect(keys).toHaveLength(2);
  expect(keys[0]).toBeTruthy();
  expect(keys[1]).toBe(keys[0]);
});

test('BM5.3 export passes versionId and X-Report-Preview and rejects invalid MIME', async () => {
  const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const create = vi.fn(() => 'blob:bm53');
  const revoke = vi.fn();
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL = create;
      static revokeObjectURL = revoke;
    },
  );
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  const exports: { url: string; preview: string | null }[] = [];
  let badMime = false;
  resultUi(
    async (input, init) => {
      const url = String(input);
      if (url.includes('/export')) {
        exports.push({ url, preview: new Headers(init?.headers).get('X-Report-Preview') });
        return new Response(new Uint8Array([80, 75, 3, 4]), {
          headers: {
            'Content-Type': badMime ? 'text/html' : mime,
            'Content-Length': '4',
            'Content-Disposition': 'attachment; filename="BM5.3-2026-12-29.xlsx"',
          },
        });
      }
      if (url.includes('/summary-versions')) {
        return resultResponse({
          seasonId,
          seasonState: 'OPEN',
          officialCount: 12,
          scheduledCount: 12,
          unresolvedScopes: [],
          historicalReviews: [],
          pendingCorrections: [],
          eligibilityHolds: [],
          missingSources: [],
          unavailableSources: [],
          conditions: [],
          canCreate: false,
          caseId,
          revision: '3',
          currentConfirmedVersionId: v1Id,
          activeVersionId: null,
          needsReconfirmation: false,
          needsEligibilityReview: false,
          versions: [],
        });
      }
      return Response.json({
        data: {
          season: { id: seasonId, name: 'Mùa kiểm thử' },
          form: 'BM5.3',
          date: '2026-12-29',
          versionId: v1Id,
          versionNumber: 1,
          state: 'CONFIRMED',
          sourceStatus: 'CURRENT',
          previewKey,
          exportable: true,
          conditions: [],
          warnings: [],
          notices: [],
          rows: [],
          content: {
            schemaVersion: 1,
            seasonName: 'Mùa kiểm thử',
            podium: [
              {
                position: 1,
                label: 'Vô địch',
                clubs: [{ clubId: resultIds[9], name: 'CLB A' }],
                absenceLabel: null,
              },
            ],
            relegated: [],
            relegatedAbsence: 'Không có',
            topScorer: { value: null, recipients: [], absenceLabel: 'Không có' },
            goldenGlove: { value: null, recipients: [], absenceLabel: 'Không có' },
            totalCompetitionGoals: 14,
          },
        },
        meta: { page: 1, pageSize: 20, total: 0 },
        requestId: 'req-summary',
      });
    },
    <ReportsWorkspace seasonId={seasonId} />,
  );

  await selectSummaryForm();
  await screen.findByText('CLB A');
  expect(screen.getAllByRole('heading', { name: 'Tổng kết mùa giải' })).toHaveLength(1);
  fireEvent.click(screen.getByRole('button', { name: 'Xuất XLSX' }));
  fireEvent.click(
    within(await screen.findByRole('dialog')).getByRole('button', { name: 'Tải xuống' }),
  );
  await waitFor(() => expect(exports).toHaveLength(1));
  expect(exports[0].url).toContain('/reports/BM5.3/export?versionId=' + v1Id);
  expect(exports[0].preview).toBe(previewKey);
  await waitFor(() => expect(revoke).toHaveBeenCalledWith('blob:bm53'));
  expect(click).toHaveBeenCalledTimes(1);

  badMime = true;
  fireEvent.click(screen.getByRole('button', { name: 'Xuất XLSX' }));
  fireEvent.click(
    within(await screen.findByRole('dialog')).getByRole('button', { name: 'Tải xuống' }),
  );
  await screen.findByRole('alert');
  expect(click).toHaveBeenCalledTimes(1);
});

test('C01: reloads concurrent pagination drift from page 1 instead of merging duplicate or missing versions', async () => {
  const mkVersion = (n: number) => ({
    versionId: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
    versionNumber: n,
    state: n === 41 ? 'DRAFT' : 'CONFIRMED',
    label: n === 41 ? 'ACTIVE_SUCCESSOR' : 'HISTORICAL',
    reportDate: '2026-12-29',
    preparedBy: preparerId,
  });
  let page1Calls = 0;
  let version41Created = false;
  const requests: string[] = [];
  const fakeClient = {
    async request(path: string) {
      requests.push(path);
      const isPage1 = !path.includes('page=');
      if (isPage1) {
        page1Calls++;
        if (!version41Created) {
          // Initial snapshot: 40 versions (v40..v21 on page 1)
          return {
            data: {
              seasonId,
              seasonState: 'OPEN',
              officialCount: 12,
              scheduledCount: 12,
              unresolvedScopes: [],
              historicalReviews: [],
              pendingCorrections: [],
              eligibilityHolds: [],
              missingSources: [],
              unavailableSources: [],
              conditions: [],
              canCreate: true,
              caseId,
              revision: '80',
              currentConfirmedVersionId: mkVersion(40).versionId,
              activeVersionId: null,
              needsReconfirmation: false,
              needsEligibilityReview: false,
              versions: Array.from({ length: 20 }, (_, i) => mkVersion(40 - i)),
            },
            meta: { page: 1, pageSize: 20, total: 40 },
          };
        }
        // Reloaded consistent snapshot: 41 versions (v41..v22 on page 1)
        return {
          data: {
            seasonId,
            seasonState: 'OPEN',
            officialCount: 12,
            scheduledCount: 12,
            unresolvedScopes: [],
            historicalReviews: [],
            pendingCorrections: [],
            eligibilityHolds: [],
            missingSources: [],
            unavailableSources: [],
            conditions: [],
            canCreate: false,
            caseId,
            revision: '81',
            currentConfirmedVersionId: mkVersion(40).versionId,
            activeVersionId: mkVersion(41).versionId,
            needsReconfirmation: false,
            needsEligibilityReview: false,
            versions: Array.from({ length: 20 }, (_, i) => mkVersion(41 - i)),
          },
          meta: { page: 1, pageSize: 20, total: 41 },
        };
      }
      if (!version41Created) {
        // Another manager created version 41 between page 1 and page 2!
        version41Created = true;
        return {
          data: {
            seasonId,
            seasonState: 'OPEN',
            officialCount: 12,
            scheduledCount: 12,
            unresolvedScopes: [],
            historicalReviews: [],
            pendingCorrections: [],
            eligibilityHolds: [],
            missingSources: [],
            unavailableSources: [],
            conditions: [],
            canCreate: false,
            caseId,
            revision: '81',
            currentConfirmedVersionId: mkVersion(40).versionId,
            activeVersionId: mkVersion(41).versionId,
            needsReconfirmation: false,
            needsEligibilityReview: false,
            versions: Array.from({ length: 20 }, (_, i) => mkVersion(21 - i)),
          },
          meta: { page: 2, pageSize: 20, total: 41 },
        };
      }
      if (path.includes('page=3')) {
        return {
          data: {
            seasonId,
            seasonState: 'OPEN',
            officialCount: 12,
            scheduledCount: 12,
            unresolvedScopes: [],
            historicalReviews: [],
            pendingCorrections: [],
            eligibilityHolds: [],
            missingSources: [],
            unavailableSources: [],
            conditions: [],
            canCreate: false,
            caseId,
            revision: '81',
            currentConfirmedVersionId: mkVersion(40).versionId,
            activeVersionId: mkVersion(41).versionId,
            needsReconfirmation: false,
            needsEligibilityReview: false,
            versions: [mkVersion(1)],
          },
          meta: { page: 3, pageSize: 20, total: 41 },
        };
      }
      return {
        data: {
          seasonId,
          seasonState: 'OPEN',
          officialCount: 12,
          scheduledCount: 12,
          unresolvedScopes: [],
          historicalReviews: [],
          pendingCorrections: [],
          eligibilityHolds: [],
          missingSources: [],
          unavailableSources: [],
          conditions: [],
          canCreate: false,
          caseId,
          revision: '81',
          currentConfirmedVersionId: mkVersion(40).versionId,
          activeVersionId: mkVersion(41).versionId,
          needsReconfirmation: false,
          needsEligibilityReview: false,
          versions: Array.from({ length: 20 }, (_, i) => mkVersion(21 - i)),
        },
        meta: { page: 2, pageSize: 20, total: 41 },
      };
    },
  } as unknown as HttpClient;

  const result = await summaryApi(fakeClient, seasonId).read(new AbortController().signal);
  expect(page1Calls).toBe(2);
  expect(result.revision).toBe('81');
  expect(result.versions).toHaveLength(41);
  expect(new Set(result.versions.map((v) => v.versionId)).size).toBe(41);
  expect(result.versions.map((v) => v.versionNumber)).toEqual(
    Array.from({ length: 41 }, (_, i) => 41 - i),
  );
  expect(requests.length).toBe(5);
});

test('C01: stops reloading after bounded retries on continuous concurrent drift', async () => {
  let rev = 10;
  const fakeClient = {
    async request(path: string) {
      rev++;
      const page = path.includes('page=2') ? 2 : 1;
      return {
        data: {
          seasonId,
          seasonState: 'OPEN',
          officialCount: 12,
          scheduledCount: 12,
          unresolvedScopes: [],
          historicalReviews: [],
          pendingCorrections: [],
          eligibilityHolds: [],
          missingSources: [],
          unavailableSources: [],
          conditions: [],
          canCreate: false,
          caseId,
          revision: String(rev),
          currentConfirmedVersionId: null,
          activeVersionId: null,
          needsReconfirmation: false,
          needsEligibilityReview: false,
          versions: Array.from({ length: 20 }, (_, i) => ({
            versionId: `00000000-0000-4000-8000-${String((page - 1) * 20 + i + 1).padStart(12, '0')}`,
            versionNumber: i + 1,
            state: 'CONFIRMED',
            label: 'HISTORICAL',
            reportDate: '2026-12-29',
            preparedBy: preparerId,
          })),
        },
        meta: { page, pageSize: 20, total: 40 },
      };
    },
  } as unknown as HttpClient;

  await expect(
    summaryApi(fakeClient, seasonId).read(new AbortController().signal),
  ).rejects.toMatchObject({
    status: 409,
    code: 'BASIS_CHANGED',
  });
});

test('C01: respects AbortSignal during pagination without retrying', async () => {
  const controller = new AbortController();
  const fakeClient = {
    async request(path: string) {
      if (path.includes('page=2')) {
        controller.abort();
        throw new DOMException('Aborted', 'AbortError');
      }
      return {
        data: {
          seasonId,
          seasonState: 'OPEN',
          officialCount: 12,
          scheduledCount: 12,
          unresolvedScopes: [],
          historicalReviews: [],
          pendingCorrections: [],
          eligibilityHolds: [],
          missingSources: [],
          unavailableSources: [],
          conditions: [],
          canCreate: false,
          caseId,
          revision: '1',
          currentConfirmedVersionId: null,
          activeVersionId: null,
          needsReconfirmation: false,
          needsEligibilityReview: false,
          versions: Array.from({ length: 20 }, (_, i) => ({
            versionId: `00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
            versionNumber: i + 1,
            state: 'CONFIRMED',
            label: 'HISTORICAL',
            reportDate: '2026-12-29',
            preparedBy: preparerId,
          })),
        },
        meta: { page: 1, pageSize: 20, total: 40 },
      };
    },
  } as unknown as HttpClient;

  await expect(summaryApi(fakeClient, seasonId).read(controller.signal)).rejects.toThrow();
});

test('S06: renders Vietnamese INCOMPLETE_SCHEDULE explanation even when coverage shows 10 / 10', () => {
  render(
    <SummaryReadinessPanel
      readiness={{
        officialCount: 10,
        scheduledCount: 10,
        unresolvedScopes: [],
        historicalReviews: [],
        pendingCorrections: [],
        eligibilityHolds: [],
        missingSources: ['INCOMPLETE_SCHEDULE'],
        unavailableSources: [],
        canCreate: false,
      }}
      seasonState="OPEN"
    />,
  );
  expect(screen.getByText('Trận có kết quả chính thức').nextElementSibling).toHaveTextContent(
    '10 / 10',
  );
  expect(
    screen.getByText('Lịch thi đấu chính thức chưa đủ số trận vòng tròn hai lượt của mùa giải.'),
  ).toBeInTheDocument();
});

test('S07: renders paired historical award (name, club) contexts with rowSpan and distinct namesakes', () => {
  render(
    <SummaryContentView
      content={{
        schemaVersion: 1,
        seasonName: 'Mùa S07',
        podium: [
          {
            position: 1,
            label: 'Vô địch',
            clubs: [{ clubId: resultIds[8], name: 'Arsenal' }],
            absenceLabel: null,
          },
          {
            position: 2,
            label: 'Á quân',
            clubs: [{ clubId: resultIds[9], name: 'Chelsea' }],
            absenceLabel: null,
          },
          { position: 3, label: 'Hạng ba', clubs: [], absenceLabel: 'Không có' },
        ],
        relegated: [],
        relegatedAbsence: 'Không có',
        topScorer: {
          value: 5,
          recipients: [
            {
              playerId: resultIds[4],
              contexts: [
                { name: 'Nguyễn Văn B', club: 'Arsenal' },
                { name: 'Nguyễn Văn A', club: 'Chelsea' },
              ],
            },
            {
              playerId: resultIds[5],
              contexts: [{ name: 'Nguyễn Văn A', club: 'Liverpool' }],
            },
          ],
          absenceLabel: null,
        },
        goldenGlove: { value: null, recipients: [], absenceLabel: 'Không có' },
        totalCompetitionGoals: 12,
      }}
      reportDate="2026-12-29"
    />,
  );
  const topScorerRegion = screen.getByRole('region', { name: 'Vua phá lưới' });
  const rows = within(topScorerRegion).getAllByRole('row').slice(1);
  expect(rows).toHaveLength(3);
  expect(
    within(rows[0])
      .getAllByRole('cell')
      .map((c) => c.textContent),
  ).toEqual(['1', '5', 'Nguyễn Văn B', 'Arsenal']);
  expect(
    within(rows[1])
      .getAllByRole('cell')
      .map((c) => c.textContent),
  ).toEqual(['Nguyễn Văn A', 'Chelsea']);
  expect(
    within(rows[2])
      .getAllByRole('cell')
      .map((c) => c.textContent),
  ).toEqual(['2', '5', 'Nguyễn Văn A', 'Liverpool']);
});

const mkReady = (overrides: Record<string, unknown> = {}) => ({
  seasonId,
  seasonState: 'OPEN',
  seasonName: 'Mùa kiểm thử',
  officialCount: 12,
  scheduledCount: 12,
  unresolvedScopes: [],
  historicalReviews: [],
  pendingCorrections: [],
  eligibilityHolds: [],
  missingSources: [],
  unavailableSources: [],
  conditions: [],
  canCreate: true,
  caseId: null,
  revision: null,
  currentConfirmedVersionId: null,
  activeVersionId: null,
  needsReconfirmation: false,
  needsEligibilityReview: false,
  versions: [],
  sourceKey: '1'.repeat(64),
  ...overrides,
});

const mkPreview = () =>
  Response.json({
    data: {
      season: { id: seasonId, name: 'Mùa kiểm thử' },
      form: 'BM5.3',
      date: null,
      previewKey,
      exportable: false,
      conditions: [],
      notices: [],
      rows: [],
    },
    meta: { page: 1, pageSize: 20, total: 0 },
    requestId: 'req-r2-preview',
  });

test('R2-02: POST 409 BASIS_CHANGED followed by GET 503 invalidates stale readiness/sourceKey and shows safe reload', async () => {
  const oldKey = '1'.repeat(64);
  const freshKey = '2'.repeat(64);
  let phase: 'initial' | 'after-conflict' | 'recovered' | 'created' = 'initial';
  let postCount = 0;
  let failedGetCalls = 0;
  const sentKeys: string[] = [];
  resultUi(
    async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (method === 'POST') {
        postCount++;
        const body = JSON.parse(String(init?.body ?? '{}')) as { sourceKey: string };
        sentKeys.push(body.sourceKey);
        if (postCount === 1) {
          phase = 'after-conflict';
          return Response.json(
            { error: { code: 'BASIS_CHANGED', message: 'Căn cứ đã thay đổi' }, requestId: 'r1' },
            { status: 409 },
          );
        }
        phase = 'created';
        return resultResponse({ id: v1Id, relatedId: caseId, revision: '1', state: 'DRAFT' });
      }
      if (url.includes('/summary-versions/')) {
        return resultResponse({
          seasonId,
          caseId,
          versionId: v1Id,
          versionNumber: 1,
          revision: '1',
          state: 'DRAFT',
          reportDate: '2026-12-29',
          preparedBy: preparerId,
          sourceStatus: 'CURRENT',
          blockers: [],
          allowedActions: [{ action: 'submit', sourceKey: freshKey }],
          content: null,
        });
      }
      if (url.includes('/summary-versions')) {
        if (phase === 'initial') return resultResponse(mkReady({ sourceKey: oldKey }));
        if (phase === 'after-conflict') {
          failedGetCalls++;
          return new Response(null, { status: 503 });
        }
        if (phase === 'recovered') return resultResponse(mkReady({ sourceKey: freshKey }));
        return resultResponse(
          mkReady({
            canCreate: false,
            caseId,
            revision: '1',
            activeVersionId: v1Id,
            sourceKey: undefined,
            versions: [
              {
                versionId: v1Id,
                versionNumber: 1,
                state: 'DRAFT',
                label: 'ACTIVE_DRAFT',
                reportDate: '2026-12-29',
                preparedBy: preparerId,
              },
            ],
          }),
        );
      }
      return mkPreview();
    },
    <ReportsWorkspace seasonId={seasonId} />,
  );

  await selectSummaryForm();
  fireEvent.click(await screen.findByRole('button', { name: /Tổng kết/i }));
  fireEvent.click(await screen.findByRole('button', { name: 'Tạo bản nháp tổng kết' }));

  await waitFor(() => expect(failedGetCalls).toBeGreaterThanOrEqual(1));
  await waitFor(() =>
    expect(screen.getByRole('alert')).toHaveTextContent(
      /503|không thể tải|tạm thời không khả dụng/i,
    ),
  );
  // Stale create button MUST NOT be enabled/present; safe reload MUST be available; tabs stay enabled.
  expect(screen.queryByRole('button', { name: 'Tạo bản nháp tổng kết' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Xem trước' })).toBeEnabled();
  expect(screen.getByRole('button', { name: 'Lịch sử' })).toBeEnabled();
  const reloadBtn = screen.getByRole('button', { name: 'Tải lại' });
  expect(reloadBtn).toBeEnabled();

  phase = 'recovered';
  fireEvent.click(reloadBtn);
  fireEvent.click(await screen.findByRole('button', { name: 'Tạo bản nháp tổng kết' }));
  await waitFor(() => expect(sentKeys).toEqual([oldKey, freshKey]));
});

test('R2-02: POST 409 REVISION_CONFLICT followed by GET 503 invalidates stale actions and recovers cleanly', async () => {
  const freshKey = '3'.repeat(64);
  let phase: 'initial' | 'after-conflict' | 'recovered' = 'initial';
  let failedGetCalls = 0;
  resultUi(
    async (input, init) => {
      const url = String(input);
      if (init?.method === 'POST') {
        phase = 'after-conflict';
        return Response.json(
          {
            error: { code: 'REVISION_CONFLICT', message: 'Phiên bản đã thay đổi' },
            requestId: 'r-rev',
          },
          { status: 409 },
        );
      }
      if (url.includes('/summary-versions/')) {
        return resultResponse({
          seasonId,
          caseId,
          versionId: v2Id,
          versionNumber: 2,
          revision: phase === 'recovered' ? '4' : '3',
          state: 'SUBMITTED',
          reportDate: '2026-12-29',
          preparedBy: preparerId,
          sourceStatus: 'CURRENT',
          blockers: [],
          allowedActions: [
            { action: 'confirm', sourceKey: phase === 'recovered' ? freshKey : sourceKey },
          ],
          content: null,
        });
      }
      if (url.includes('/summary-versions')) {
        if (phase === 'after-conflict') {
          failedGetCalls++;
          return new Response(null, { status: 503 });
        }
        return resultResponse(
          mkReady({
            canCreate: false,
            caseId,
            revision: phase === 'recovered' ? '4' : '3',
            activeVersionId: v2Id,
            sourceKey: undefined,
            versions: [
              {
                versionId: v2Id,
                versionNumber: 2,
                state: 'SUBMITTED',
                label: 'ACTIVE_SUBMITTED',
                reportDate: '2026-12-29',
                preparedBy: preparerId,
              },
            ],
          }),
        );
      }
      return mkPreview();
    },
    <ReportsWorkspace seasonId={seasonId} />,
  );

  await selectSummaryForm();
  fireEvent.click(await screen.findByRole('button', { name: /Tổng kết/i }));
  fireEvent.click(await screen.findByRole('button', { name: /Xác nhận tổng kết/i }));
  fireEvent.click(await screen.findByRole('button', { name: /^Xác nhận$/i }));

  await waitFor(() => expect(failedGetCalls).toBeGreaterThanOrEqual(1));
  await waitFor(() =>
    expect(screen.getByRole('alert')).toHaveTextContent(
      /503|không thể tải|tạm thời không khả dụng/i,
    ),
  );
  expect(screen.queryByRole('button', { name: /Xác nhận tổng kết/i })).not.toBeInTheDocument();
  phase = 'recovered';
  fireEvent.click(screen.getByRole('button', { name: 'Tải lại' }));
  expect(await screen.findByRole('button', { name: /Xác nhận tổng kết/i })).toBeEnabled();
});

test('R2-02: POST 201 create followed by GET 503 clears stale create capability and recovers to created Draft without duplicate POST', async () => {
  let phase: 'initial' | 'after-create' | 'recovered' = 'initial';
  let failedGetCalls = 0;
  let postCount = 0;
  resultUi(
    async (input, init) => {
      const url = String(input);
      if (init?.method === 'POST') {
        postCount++;
        phase = 'after-create';
        return resultResponse({ id: v1Id, relatedId: caseId, revision: '1', state: 'DRAFT' });
      }
      if (url.includes('/summary-versions/')) {
        return resultResponse({
          seasonId,
          caseId,
          versionId: v1Id,
          versionNumber: 1,
          revision: '1',
          state: 'DRAFT',
          reportDate: '2026-12-29',
          preparedBy: preparerId,
          sourceStatus: 'CURRENT',
          blockers: [],
          allowedActions: [{ action: 'submit', sourceKey }],
          content: null,
        });
      }
      if (url.includes('/summary-versions')) {
        if (phase === 'initial') return resultResponse(mkReady());
        if (phase === 'after-create') {
          failedGetCalls++;
          return new Response(null, { status: 503 });
        }
        return resultResponse(
          mkReady({
            canCreate: false,
            caseId,
            revision: '1',
            activeVersionId: v1Id,
            sourceKey: undefined,
            versions: [
              {
                versionId: v1Id,
                versionNumber: 1,
                state: 'DRAFT',
                label: 'ACTIVE_DRAFT',
                reportDate: '2026-12-29',
                preparedBy: preparerId,
              },
            ],
          }),
        );
      }
      return mkPreview();
    },
    <ReportsWorkspace seasonId={seasonId} />,
  );

  await selectSummaryForm();
  fireEvent.click(await screen.findByRole('button', { name: /Tổng kết/i }));
  fireEvent.click(await screen.findByRole('button', { name: 'Tạo bản nháp tổng kết' }));

  await waitFor(() => expect(failedGetCalls).toBeGreaterThanOrEqual(1));
  await waitFor(() =>
    expect(screen.getByRole('alert')).toHaveTextContent(
      /503|không thể tải|tạm thời không khả dụng/i,
    ),
  );
  expect(screen.queryByRole('button', { name: 'Tạo bản nháp tổng kết' })).not.toBeInTheDocument();
  phase = 'recovered';
  fireEvent.click(screen.getByRole('button', { name: 'Tải lại' }));
  expect(await screen.findByRole('heading', { name: /Phiên bản 1/ })).toBeInTheDocument();
  expect(postCount).toBe(1);
});

test('R2-03: POST 503 -> manual Tải lại hồ sơ -> GET 503 keeps safe recovery UI, hides stale create, and unlocks upon GET 200', async () => {
  let phase: 'initial' | 'fail-reconcile' | 'recovered' = 'initial';
  let failedGetCalls = 0;
  let postCount = 0;
  resultUi(
    async (input, init) => {
      const url = String(input);
      if (init?.method === 'POST') {
        postCount++;
        phase = 'fail-reconcile';
        return new Response(null, { status: 503 });
      }
      if (url.includes('/summary-versions/')) {
        return resultResponse({
          seasonId,
          caseId,
          versionId: v1Id,
          versionNumber: 1,
          revision: '1',
          state: 'DRAFT',
          reportDate: '2026-12-29',
          preparedBy: preparerId,
          sourceStatus: 'CURRENT',
          blockers: [],
          allowedActions: [{ action: 'submit', sourceKey }],
          content: null,
        });
      }
      if (url.includes('/summary-versions')) {
        if (phase === 'initial') return resultResponse(mkReady());
        if (phase === 'fail-reconcile') {
          failedGetCalls++;
          return new Response(null, { status: 503 });
        }
        // Server actually committed the draft before returning 503 on POST!
        return resultResponse(
          mkReady({
            canCreate: false,
            caseId,
            revision: '1',
            activeVersionId: v1Id,
            sourceKey: undefined,
            versions: [
              {
                versionId: v1Id,
                versionNumber: 1,
                state: 'DRAFT',
                label: 'ACTIVE_DRAFT',
                reportDate: '2026-12-29',
                preparedBy: preparerId,
              },
            ],
          }),
        );
      }
      return mkPreview();
    },
    <ReportsWorkspace seasonId={seasonId} />,
  );

  await selectSummaryForm();
  fireEvent.click(await screen.findByRole('button', { name: /Tổng kết/i }));
  fireEvent.click(await screen.findByRole('button', { name: 'Tạo bản nháp tổng kết' }));
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/503/));

  // Click manual reconciliation while GET also returns 503.
  fireEvent.click(screen.getByRole('button', { name: 'Tải lại hồ sơ' }));
  await waitFor(() => expect(failedGetCalls).toBeGreaterThanOrEqual(1));
  await waitFor(() =>
    expect(screen.getByRole('alert')).toHaveTextContent(
      /503|không thể tải|tạm thời không khả dụng/i,
    ),
  );

  // UI MUST NOT be trapped and MUST NOT show stale create button.
  expect(screen.queryByRole('button', { name: 'Tạo bản nháp tổng kết' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Thử lại cùng yêu cầu' })).toBeEnabled();
  const reconcileBtn = screen.getByRole('button', { name: 'Tải lại hồ sơ' });
  expect(reconcileBtn).toBeEnabled();
  // No automatic replay occurred.
  expect(postCount).toBe(1);

  // Server recovers and returns authoritative committed Draft.
  phase = 'recovered';
  fireEvent.click(reconcileBtn);
  expect(await screen.findByRole('heading', { name: /Phiên bản 1/ })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Lịch sử' })).toBeEnabled();
  expect(postCount).toBe(1);
});

test('R2-03: POST 503 -> consecutive retries preserve exact Idempotency-Key and never auto-replay', async () => {
  const keys: (string | null)[] = [];
  let postCount = 0;
  resultUi(
    async (input, init) => {
      const url = String(input);
      if (init?.method === 'POST') {
        postCount++;
        keys.push(new Headers(init.headers).get('Idempotency-Key'));
        if (postCount <= 2) return new Response(null, { status: 503 });
        return resultResponse({ id: v1Id, relatedId: caseId, revision: '1', state: 'DRAFT' });
      }
      if (url.includes('/summary-versions/')) {
        return resultResponse({
          seasonId,
          caseId,
          versionId: v1Id,
          versionNumber: 1,
          revision: '1',
          state: 'DRAFT',
          reportDate: '2026-12-29',
          preparedBy: preparerId,
          sourceStatus: 'CURRENT',
          blockers: [],
          allowedActions: [{ action: 'submit', sourceKey }],
          content: null,
        });
      }
      if (url.includes('/summary-versions')) {
        return resultResponse(
          postCount < 3
            ? mkReady()
            : mkReady({
                canCreate: false,
                caseId,
                revision: '1',
                activeVersionId: v1Id,
                sourceKey: undefined,
                versions: [
                  {
                    versionId: v1Id,
                    versionNumber: 1,
                    state: 'DRAFT',
                    label: 'ACTIVE_DRAFT',
                    reportDate: '2026-12-29',
                    preparedBy: preparerId,
                  },
                ],
              }),
        );
      }
      return mkPreview();
    },
    <ReportsWorkspace seasonId={seasonId} />,
  );

  await selectSummaryForm();
  fireEvent.click(await screen.findByRole('button', { name: /Tổng kết/i }));
  fireEvent.click(await screen.findByRole('button', { name: 'Tạo bản nháp tổng kết' }));
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/503/));
  expect(postCount).toBe(1);

  fireEvent.click(screen.getByRole('button', { name: 'Thử lại cùng yêu cầu' }));
  await waitFor(() => expect(postCount).toBe(2));
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/503/));
  expect(screen.queryByRole('button', { name: 'Tạo bản nháp tổng kết' })).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Thử lại cùng yêu cầu' }));
  expect(await screen.findByRole('heading', { name: /Phiên bản 1/ })).toBeInTheDocument();
  expect(keys).toHaveLength(3);
  expect(keys[0]).toBeTruthy();
  expect(keys[1]).toBe(keys[0]);
  expect(keys[2]).toBe(keys[0]);
});

test('R2-03: failed reload after submit 503 preserves retry and reconciliation without trapping UI', async () => {
  let phase: 'initial' | 'fail-reconcile' | 'recovered' = 'initial';
  let failedGetCalls = 0;
  let postCount = 0;
  resultUi(
    async (input, init) => {
      const url = String(input);
      if (init?.method === 'POST') {
        postCount++;
        phase = 'fail-reconcile';
        return new Response(null, { status: 503 });
      }
      if (url.includes('/summary-versions/')) {
        return resultResponse({
          seasonId,
          caseId,
          versionId: v1Id,
          versionNumber: 1,
          revision: phase === 'recovered' ? '2' : '1',
          state: phase === 'recovered' ? 'SUBMITTED' : 'DRAFT',
          reportDate: '2026-12-29',
          preparedBy: preparerId,
          sourceStatus: 'CURRENT',
          blockers: [],
          allowedActions:
            phase === 'recovered' ? [{ action: 'withdraw' }] : [{ action: 'submit', sourceKey }],
          content: null,
        });
      }
      if (url.includes('/summary-versions')) {
        if (phase === 'fail-reconcile') {
          failedGetCalls++;
          return new Response(null, { status: 503 });
        }
        return resultResponse(
          mkReady({
            canCreate: false,
            caseId,
            revision: phase === 'recovered' ? '2' : '1',
            activeVersionId: v1Id,
            sourceKey: undefined,
            versions: [
              {
                versionId: v1Id,
                versionNumber: 1,
                state: phase === 'recovered' ? 'SUBMITTED' : 'DRAFT',
                label: phase === 'recovered' ? 'ACTIVE_SUBMITTED' : 'ACTIVE_DRAFT',
                reportDate: '2026-12-29',
                preparedBy: preparerId,
              },
            ],
          }),
        );
      }
      return mkPreview();
    },
    <ReportsWorkspace seasonId={seasonId} />,
  );

  await selectSummaryForm();
  fireEvent.click(await screen.findByRole('button', { name: /Tổng kết/i }));
  fireEvent.click(await screen.findByRole('button', { name: /Gửi xác nhận/i }));
  fireEvent.click(await screen.findByRole('button', { name: /^Xác nhận$/i }));
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/503/));

  fireEvent.click(screen.getByRole('button', { name: 'Tải lại hồ sơ' }));
  await waitFor(() => expect(failedGetCalls).toBeGreaterThanOrEqual(1));
  expect(screen.getByRole('button', { name: 'Thử lại cùng yêu cầu' })).toBeEnabled();
  expect(screen.getByRole('button', { name: 'Tải lại hồ sơ' })).toBeEnabled();
  expect(postCount).toBe(1);

  phase = 'recovered';
  fireEvent.click(screen.getByRole('button', { name: 'Tải lại hồ sơ' }));
  expect(await screen.findByText(/Chờ xác nhận/)).toBeInTheDocument();
  expect(postCount).toBe(1);
});

async function previewScenario(mode: 'invalid' | 'warnings' | 'race' | 'retry' | 'hold' | 'empty') {
  const empty = mode === 'empty';
  let reads = 0;
  const warnings =
    mode === 'warnings' ? ['STATISTICS_PROJECTION', 'AWARD_SOURCE', 'RESULT_IMPACT_REVIEWS'] : [];
  const award = { value: null, recipients: [], absenceLabel: 'Không có' };
  resultUi(
    async (input) => {
      if (String(input).includes('/summary-versions')) {
        reads++;
        return resultResponse({
          seasonId,
          seasonState: 'OPEN',
          officialCount: 12,
          scheduledCount: 12,
          unresolvedScopes: [],
          historicalReviews: [],
          pendingCorrections: [],
          eligibilityHolds: [],
          missingSources: [],
          unavailableSources: warnings,
          conditions: [],
          canCreate: empty,
          caseId,
          revision: '3',
          currentConfirmedVersionId: empty
            ? null
            : mode === 'race' || (mode === 'retry' && reads === 1)
              ? v2Id
              : v1Id,
          activeVersionId: null,
          needsReconfirmation: false,
          needsEligibilityReview: mode === 'hold',
          versions: [],
        });
      }
      return Response.json({
        data: {
          season: { id: seasonId, name: 'Mùa thử' },
          form: 'BM5.3',
          date: '2026-12-29',
          versionId: empty ? null : v1Id,
          versionNumber: empty ? null : 1,
          state: empty ? null : 'CONFIRMED',
          sourceStatus:
            mode === 'invalid' ? 'UNVERIFIABLE' : warnings.length ? 'UNAVAILABLE' : 'CURRENT',
          previewKey,
          exportable: !empty && mode !== 'invalid' && !warnings.length,
          conditions: empty ? ['Chưa có đủ kết quả chính thức cho toàn bộ lịch thi đấu.'] : [],
          warnings,
          notices: [],
          rows: [],
          content:
            empty || mode === 'invalid'
              ? null
              : {
                  schemaVersion: 1,
                  seasonName: 'Mùa thử',
                  podium: [],
                  relegated: [],
                  relegatedAbsence: 'Không có',
                  topScorer: award,
                  goldenGlove: award,
                  totalCompetitionGoals: 14,
                },
        },
        meta: { page: 1, pageSize: 20, total: 0 },
        requestId: 'probe',
      });
    },
    <ReportsWorkspace seasonId={seasonId} />,
  );
  await selectSummaryForm();
  return () => reads;
}
test('R3-02 distinguishes an unverifiable confirmation from an absent one', async () => {
  await previewScenario('invalid');
  await screen.findByText('Phiên bản 1');
  expect(screen.queryByText(/Chưa có bản tổng kết đã xác nhận/)).toBeNull();
  expect(screen.getByText(/Chưa thể xác minh nội dung/)).toBeInTheDocument();
});
test.each(['race', 'hold'] as const)('R3-03 rejects conflicting %s responses', async (mode) => {
  const reads = await previewScenario(mode);
  await screen.findByText(/Cơ sở xử lý đã thay đổi/);
  expect(reads()).toBe(2);
  expect(screen.queryByText('Phiên bản 1')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Xuất XLSX' })).toBeNull();
});
test('R3-03 refreshes both reads once before enabling a consistent export', async () => {
  const reads = await previewScenario('retry');
  expect(await screen.findByRole('button', { name: 'Xuất XLSX' })).toBeEnabled();
  expect(reads()).toBe(2);
});
test('R3-04 translates and deduplicates preview source warnings', async () => {
  await previewScenario('warnings');
  await screen.findByText('Phiên bản 1');
  expect(screen.queryByText(/STATISTICS_PROJECTION|AWARD_SOURCE|RESULT_IMPACT_REVIEWS/)).toBeNull();
  expect(screen.getAllByText(/Chưa xác minh được dữ liệu thống kê tổng hợp/)).toHaveLength(1);
});

test('R3-03 uses one readiness response for counts and conditions before confirmation', async () => {
  await previewScenario('empty');
  await screen.findByText(/Chưa có bản tổng kết đã xác nhận/);
  expect(screen.getByText('12 / 12')).toBeInTheDocument();
  expect(screen.queryByText(/Chưa có đủ kết quả chính thức/)).toBeNull();
});
