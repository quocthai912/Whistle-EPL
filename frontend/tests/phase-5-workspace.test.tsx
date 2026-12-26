import { expect, test } from 'vitest';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { ResultsWorkspace } from '../src/features/results/ResultsWorkspace';
import { reportFixture, resultResponse, resultUi } from './phase-5-ui.fixture';

test.each(['Thống kê chính thức', 'Lịch sử'])(
  'clears cached report when %s loses seasonal access',
  async (label) => {
    const detail = reportFixture();
    const router = createMemoryRouter(
      [{ path: '/workspace/seasons/:seasonId/results', element: <ResultsWorkspace /> }],
      {
        initialEntries: [
          `/workspace/seasons/${detail.seasonId}/results?match=${detail.matchId}&version=${detail.id}&view=report`,
        ],
      },
    );
    resultUi(
      async (url) => {
        const path = String(url);
        if (path.includes('official-statistics') || path.includes('result-history'))
          return new Response(
            JSON.stringify({
              requestId: 'denied-read',
              error: { code: 'NOT_FOUND', message: 'Không tìm thấy' },
            }),
            { status: 404, headers: { 'Content-Type': 'application/json' } },
          );
        if (path.includes('results-seasons'))
          return resultResponse([
            {
              id: detail.seasonId,
              name: 'EPL 2026–2027',
              code: 'EPL26',
              state: 'OPEN',
              capabilities: { canRead: true, canPrepare: true, canDecide: false },
            },
          ]);
        if (path.includes('result-matches'))
          return resultResponse([
            {
              ...detail.match,
              resultState: 'UNOFFICIAL',
              officialVersionId: null,
              officialScore: null,
            },
          ]);
        if (path.includes('/report-versions')) return resultResponse([detail]);
        if (path.includes('/report'))
          return resultResponse({
            match: detail.match,
            reportCase: { id: detail.caseId, revision: '1' },
            officialVersionId: null,
            pendingVersionId: null,
            allowedActions: [],
            blockedReasons: [],
          });
        return resultResponse(detail);
      },
      <RouterProvider router={router} />,
    );
    await screen.findByRole('heading', { name: 'Bản nháp · Phiên bản 1' });
    fireEvent.click(screen.getByRole('button', { name: label }));
    await screen.findByText('Bạn không còn quyền xem dữ liệu kết quả này.');
    expect(screen.queryByRole('textbox', { name: 'Họ tên trọng tài' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Biên bản' })).toBeNull();
  },
  20000,
);

test.each([false, true])(
  'loads the exact deep-linked version and preserves its editing rules (historical=%s)',
  async (historical) => {
    let releaseSummary!: () => void;
    const summaryReady = new Promise<void>((resolve) => {
      releaseSummary = resolve;
    });
    let versionsRequested = false;
    let detailRequested = false;
    const detail = reportFixture();
    if (historical) {
      detail.state = 'RETURNED';
      detail.allowedActions = ['VALIDATE'];
      detail.refereeName = 'Trọng tài phiên bản lịch sử';
    }
    const currentDraft = historical
      ? {
          ...reportFixture(),
          id: '20000000-0000-4000-8000-000000000090',
          versionNumber: 2,
          refereeName: 'Bản nháp mặc định khác',
          predecessorVersionId: detail.id,
        }
      : detail;
    const router = createMemoryRouter(
      [{ path: '/workspace/seasons/:seasonId/results', element: <ResultsWorkspace /> }],
      {
        initialEntries: [
          `/workspace/seasons/${detail.seasonId}/results?match=${detail.matchId}&version=${detail.id}&view=report`,
        ],
      },
    );
    resultUi(
      async (url) => {
        const path = String(url);
        if (path.includes('results-seasons'))
          return resultResponse([
            {
              id: detail.seasonId,
              name: 'EPL 2026–2027',
              code: 'EPL26',
              state: 'OPEN',
              capabilities: { canRead: true, canPrepare: true, canDecide: false },
            },
          ]);
        if (path.includes('result-matches'))
          return resultResponse([
            {
              ...detail.match,
              resultState: 'UNOFFICIAL',
              officialVersionId: null,
              officialScore: null,
            },
          ]);
        if (path.includes('/report-versions')) {
          versionsRequested = true;
          return resultResponse([currentDraft, detail]);
        }
        if (path.includes('/report')) {
          await summaryReady;
          return resultResponse({
            match: detail.match,
            reportCase: {
              id: detail.caseId,
              revision: '1',
              currentDraftVersionId: currentDraft.id,
            },
            pendingVersionId: null,
            officialVersionId: null,
            allowedActions: [],
            blockedReasons: [],
          });
        }
        if (path.endsWith(`/${detail.id}`)) detailRequested = true;
        return resultResponse(path.endsWith(`/${detail.id}`) ? detail : currentDraft);
      },
      <RouterProvider router={router} />,
    );
    try {
      await waitFor(() => expect(versionsRequested && detailRequested).toBe(true));
      expect(screen.queryByRole('textbox', { name: 'Họ tên trọng tài' })).toBeNull();
    } finally {
      releaseSummary();
    }
    await screen.findByRole('heading', {
      name: `${historical ? 'Trả lại bổ sung' : 'Bản nháp'} · Phiên bản 1`,
    });
    if (historical) {
      expect(screen.getByRole('textbox', { name: 'Họ tên trọng tài' })).toHaveValue(
        'Trọng tài phiên bản lịch sử',
      );
      expect(screen.getByRole('textbox', { name: 'Họ tên trọng tài' })).toBeDisabled();
      return;
    }
    fireEvent.change(screen.getByRole('textbox', { name: 'Họ tên trọng tài' }), {
      target: { value: 'Nội dung đang nhập' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Danh sách trận đấu' }));
    await screen.findByRole('dialog', { name: 'Bỏ thay đổi chưa lưu?' });
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục chỉnh sửa' }));
    expect(screen.getByRole('textbox', { name: 'Họ tên trọng tài' })).toHaveValue(
      'Nội dung đang nhập',
    );
  },
  20000,
);

test('disables a conflicted create until an explicit reload restores current server capabilities', async () => {
  const report = reportFixture();
  let writes = 0;
  const router = createMemoryRouter(
    [{ path: '/workspace/seasons/:seasonId/results', element: <ResultsWorkspace /> }],
    { initialEntries: [`/workspace/seasons/${report.seasonId}/results?match=${report.matchId}`] },
  );
  resultUi(
    async (url, init) => {
      const path = String(url);
      if (init?.method === 'POST') {
        writes++;
        return new Response(
          JSON.stringify({ error: { code: 'BASIS_CHANGED' }, requestId: 'create-conflict' }),
          { status: 409, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (path.includes('results-seasons'))
        return resultResponse([
          {
            id: report.seasonId,
            code: 'EPL26',
            name: 'EPL 2026',
            state: 'OPEN',
            capabilities: { canRead: true, canPrepare: true, canDecide: false },
          },
        ]);
      if (path.includes('/report-versions')) return resultResponse([]);
      return resultResponse({
        match: report.match,
        reportCase: null,
        officialVersionId: null,
        pendingVersionId: null,
        allowedActions: ['CREATE_REPORT'],
        blockedReasons: [],
      });
    },
    <RouterProvider router={router} />,
  );
  const create = await screen.findByRole('button', { name: /^Tạo bản nháp$/ });
  fireEvent.click(create);
  await screen.findByText('Không thể tạo bản nháp. Tải lại để xem xét.');
  expect(create).toBeDisabled();
  expect(writes).toBe(1);
  fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
  await waitFor(() => expect(screen.getByRole('button', { name: /^Tạo bản nháp$/ })).toBeEnabled());
}, 20000);

test('retries failed round and club lookups together with the table without losing active filters', async () => {
  const report = reportFixture();
  let available = false;
  let choiceReads = 0;
  const requests: string[] = [];
  const router = createMemoryRouter(
    [{ path: '/workspace/seasons/:seasonId/results', element: <ResultsWorkspace /> }],
    { initialEntries: [`/workspace/seasons/${report.seasonId}/results`] },
  );
  resultUi(
    async (url) => {
      const path = String(url);
      requests.push(path);
      if (path.includes('results-seasons'))
        return resultResponse([
          {
            id: report.seasonId,
            code: 'EPL26',
            name: 'EPL 2026',
            state: 'OPEN',
            capabilities: { canRead: true, canPrepare: true, canDecide: false },
          },
        ]);
      if (path.includes('pageSize=100')) choiceReads++;
      if (!available) return new Response('', { status: 503 });
      return new Response(
        JSON.stringify({
          data: [
            { ...report.match, resultState: 'NONE', officialVersionId: null, officialScore: null },
          ],
          meta: { page: 1, pageSize: 20, total: 1 },
          requestId: 'chooser-retry',
        }),
        { headers: { 'Content-Type': 'application/json' } },
      );
    },
    <RouterProvider router={router} />,
  );
  await screen.findByRole('button', { name: 'Thử lại' });
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Trạng thái trận' }));
  fireEvent.click(await screen.findByRole('option', { name: 'Chưa bắt đầu' }));
  const retry = await screen.findByRole('button', { name: 'Thử lại' });
  available = true;
  fireEvent.click(retry);
  await screen.findByRole('button', { name: /Mở biên bản/ });
  await waitFor(() => expect(choiceReads).toBe(2));
  expect(requests.filter((path) => path.includes('pageSize=20')).at(-1)).toContain(
    'matchState=NOT_STARTED',
  );
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Vòng đấu' }));
  await screen.findByRole('option', { name: 'Vòng 1' });
}, 20000);

function workspaceFor(report: ReturnType<typeof reportFixture>) {
  return createMemoryRouter(
    [{ path: '/workspace/seasons/:seasonId/results', element: <ResultsWorkspace /> }],
    { initialEntries: [`/workspace/seasons/${report.seasonId}/results?match=${report.matchId}`] },
  );
}

function workspaceSeason(report: ReturnType<typeof reportFixture>) {
  return resultResponse([
    {
      id: report.seasonId,
      code: 'EPL26',
      name: 'EPL 2026',
      state: 'OPEN',
      capabilities: { canRead: true, canPrepare: true, canDecide: true },
    },
  ]);
}

test.each([false, true])(
  'reuses a recovered draft only if revisions still agree (changed=%s)',
  async (changed) => {
    const report = reportFixture();
    const router = workspaceFor(report);
    let created = false;
    let finishOriginalRead!: (response: Response) => void;
    let reads = 0;
    resultUi(
      async (url, init) => {
        const path = String(url);
        if (path.includes('results-seasons')) return workspaceSeason(report);
        if (path.includes('/result-matches'))
          return new Response(
            JSON.stringify({
              data: [
                {
                  ...report.match,
                  resultState: 'UNOFFICIAL',
                  officialVersionId: null,
                  officialScore: null,
                },
              ],
              meta: { page: 1, pageSize: path.includes('pageSize=100') ? 100 : 20, total: 1 },
              requestId: 'recovered-create-matches',
            }),
            { headers: { 'Content-Type': 'application/json' } },
          );
        if (init?.method === 'POST') {
          created = true;
          return resultResponse({ id: report.id, revision: '1' });
        }
        if (path.includes('/match-report-versions/')) {
          if (++reads === 1)
            return new Promise<Response>((resolve) => {
              finishOriginalRead = resolve;
            });
          return resultResponse(reads > 2 && changed ? { ...report, revision: '2' } : report);
        }
        if (path.includes('/report-versions'))
          return resultResponse(
            created ? [{ ...report, revision: changed ? '2' : report.revision }] : [],
          );
        return resultResponse({
          match: report.match,
          reportCase: created
            ? { id: report.caseId, revision: '1', currentDraftVersionId: report.id }
            : null,
          officialVersionId: null,
          pendingVersionId: null,
          allowedActions: created ? [] : ['CREATE_REPORT'],
          blockedReasons: [],
        });
      },
      <RouterProvider router={router} />,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Tạo bản nháp' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Tải bản nháp đã tạo' }));
    await waitFor(() =>
      expect(new URLSearchParams(router.state.location.search).get('version')).toBe(report.id),
    );
    // The router publishes its URL before the keyed report screen commits.
    await screen.findByRole('heading', { name: 'Bản nháp · Phiên bản 1' });
    expect(reads).toBe(changed ? 3 : 2);
    expect(await screen.findByRole('button', { name: 'Phiên bản 1 · Bản nháp' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Danh sách trận đấu' }));
    await waitFor(() => expect(router.state.location.search).toBe(''));
    await screen.findByRole('table', { name: 'Các trận đấu' });
    await act(async () => finishOriginalRead(resultResponse(report)));
    expect(router.state.location.search).toBe('');
    expect(screen.getByRole('table', { name: 'Các trận đấu' })).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'Bản nháp · Phiên bản 1' }),
    ).not.toBeInTheDocument();
  },
  20000,
);

test('a successful summary refresh clears the previous summary refresh error', async () => {
  const report = reportFixture();
  report.state = 'PENDING';
  report.allowedActions = ['CONFIRM'];
  const router = workspaceFor(report);
  let summaryReads = 0;
  let detailReads = 0;
  resultUi(
    async (url) => {
      const path = String(url);
      if (path.includes('results-seasons')) return workspaceSeason(report);
      if (path.includes('/match-report-versions/'))
        return resultResponse({ ...report, revision: String(++detailReads) });
      if (path.includes('/report-versions')) return resultResponse([report]);
      if (++summaryReads === 2) return new Response('', { status: 503 });
      return resultResponse({
        match: report.match,
        reportCase: null,
        officialVersionId: null,
        pendingVersionId: report.id,
        allowedActions: [],
        blockedReasons: [],
      });
    },
    <RouterProvider router={router} />,
  );
  const adopt = async () => {
    fireEvent.click(await screen.findByRole('button', { name: 'Xem xét xác nhận' }));
    fireEvent.click(
      await screen.findByRole('button', { name: 'Dùng bản hiện tại để xem xét lại' }),
    );
  };
  const error = 'Đã ghi nhận thao tác. Chưa tải lại được danh sách hành động hiện tại.';
  await adopt();
  await screen.findByText(error);
  await adopt();
  await waitFor(() => expect(screen.queryByText(error)).not.toBeInTheDocument());
  expect(summaryReads).toBe(3);
}, 20000);

test.each([false, true])(
  'refetches a direct version link only when parallel metadata shows a newer revision (stale=%s)',
  async (stale) => {
    const report = reportFixture();
    const router = createMemoryRouter(
      [{ path: '/workspace/seasons/:seasonId/results', element: <ResultsWorkspace /> }],
      {
        initialEntries: [
          `/workspace/seasons/${report.seasonId}/results?match=${report.matchId}&version=${report.id}&view=report`,
        ],
      },
    );
    let detailReads = 0;
    resultUi(
      async (url) => {
        const path = String(url);
        if (path.includes('results-seasons')) return workspaceSeason(report);
        if (path.includes('/match-report-versions/')) {
          return resultResponse(
            ++detailReads === 1
              ? { ...report, revision: '1', expectedCaseRevision: '1', refereeName: 'Trọng tài cũ' }
              : {
                  ...report,
                  revision: '2',
                  expectedCaseRevision: '2',
                  refereeName: 'Trọng tài mới',
                },
          );
        }
        if (path.includes('/report-versions'))
          return resultResponse([{ ...report, revision: stale ? '2' : '1' }]);
        return resultResponse({
          match: report.match,
          reportCase: {
            id: report.caseId,
            revision: stale ? '2' : '1',
            currentDraftVersionId: report.id,
          },
          officialVersionId: null,
          pendingVersionId: null,
          allowedActions: [],
          blockedReasons: [],
        });
      },
      <RouterProvider router={router} />,
    );
    await screen.findByDisplayValue(stale ? 'Trọng tài mới' : 'Trọng tài cũ');
    expect(detailReads).toBe(stale ? 2 : 1);
    if (stale) expect(screen.queryByDisplayValue('Trọng tài cũ')).not.toBeInTheDocument();
  },
  20000,
);
