import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { ConfigProvider } from 'antd';
import { afterEach, beforeAll, expect, test, vi } from 'vitest';
import { App } from '../src/app/App';
import { SessionProvider } from '../src/shared/http/session-context';
import { ScheduleHistory } from '../src/features/scheduling/ScheduleHistory';

vi.setConfig({ testTimeout: 20000 });

// Resolve the real lazy route before UI-query deadlines start, as in list-state tests.
beforeAll(async () => {
  await import('../src/features/accounts/AdministrationLayout');
});

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const seasonA = id(101);
const versionId = id(201);
const requestId = id(301);
const changeVersionId = id(302);
const homeClub = { id: id(401), code: 'MUN', name: 'Manchester United', abbreviation: 'MUN' };
const awayClub = { id: id(402), code: 'ARS', name: 'Arsenal', abbreviation: 'ARS' };
const otfStadium = { id: id(501), code: 'OTF', name: 'Old Trafford' };
const emrStadium = { id: id(502), code: 'EMR', name: 'Emirates' };

const envelope = (data: unknown, meta?: Record<string, unknown>) =>
  Response.json({ data, ...(meta ? { meta } : {}), requestId: 'req-t032' });

const makeSession = (overrides: Record<string, unknown> = {}) => ({
  id: id(1),
  personnelCode: 'NV010',
  fullName: 'Nguyễn Minh',
  username: 'minh',
  csrfToken: 'csrf-t032',
  changeRequired: false,
  systemRoles: [],
  seasonRoles: [{ seasonId: seasonA, roleCode: 'SCHEDULING_OFFICER' }],
  ...overrides,
});

const makeSeason = (
  capabilities = { canPrepare: true, canReviewInitial: false, canPrepareChanges: true },
) => ({
  id: seasonA,
  code: 'EPL-2026',
  name: 'Giải 2026-2027',
  state: 'OPEN' as const,
  capabilities,
});

const makeVersionSummary = (
  state: string,
  revision: string,
  totalFixtures = 1,
  overrides: Record<string, unknown> = {},
) => ({
  id: versionId,
  seasonId: seasonA,
  caseId: id(200),
  versionNumber: 1,
  revision,
  state,
  totalFixtures,
  currentDraftVersionId: ['DRAFT', 'PENDING'].includes(state) ? versionId : null,
  currentApprovedVersionId: state === 'APPROVED' ? versionId : null,
  replacementReason: null,
  predecessorVersionId: null,
  createdAt: '2026-08-10T08:00:00.000Z',
  preparedBy: id(1),
  ...overrides,
});

const makeVersionDetail = (
  state: string,
  revision: string,
  capabilities: Record<string, boolean>,
  totalFixtures = 1,
) => ({
  ...makeVersionSummary(state, revision, totalFixtures),
  reviewedContentDigest: 'a'.repeat(64),
  currentBasisDigest: 'b'.repeat(64),
  participationBasis: [
    {
      clubId: homeClub.id,
      club: { id: homeClub.id, code: homeClub.code, name: homeClub.name },
      homeStadiumId: otfStadium.id,
      homeStadium: otfStadium,
    },
    {
      clubId: awayClub.id,
      club: { id: awayClub.id, code: awayClub.code, name: awayClub.name },
      homeStadiumId: emrStadium.id,
      homeStadium: emrStadium,
    },
  ],
  sourceDriftFindings: [],
  capabilities,
});

const makeFixtureItem = (index = 0) => ({
  id: id(1000 + index),
  label: `Vòng ${index + 1}: Manchester United – Arsenal`,
  roundNumber: index + 1,
  homeClubId: homeClub.id,
  awayClubId: awayClub.id,
  homeClubCode: homeClub.code,
  homeClubName: homeClub.name,
  awayClubCode: awayClub.code,
  awayClubName: awayClub.name,
  scheduledAt: '2027-08-22T14:00:00.000Z',
  stadiumId: otfStadium.id,
  stadium: otfStadium,
});

const makePublishedMatch = (index = 0) => ({
  id: id(700 + index),
  revision: '1',
  roundNumber: Math.floor(index / 2) + 1,
  state: 'NOT_STARTED' as const,
  scheduledAt: `2026-09-${String((index % 20) + 1).padStart(2, '0')}T14:00:00.000Z`,
  stadium: otfStadium,
  homeClub: { id: homeClub.id, name: `Club Home ${index + 1}`, abbreviation: `H${index + 1}` },
  awayClub: { id: awayClub.id, name: `Club Away ${index + 1}`, abbreviation: `A${index + 1}` },
  scheduleRevisionId: id(800 + index),
  allocationState: 'ALLOCATED',
});

const makeChangeDetail = (
  state: string,
  revision: string,
  capabilities: Record<string, boolean>,
) => {
  const match = {
    id: id(601),
    revision: '1',
    roundNumber: 1,
    state: 'NOT_STARTED',
    scheduledAt: '2027-08-22T14:00:00.000Z',
    stadium: otfStadium,
    homeClub: { id: homeClub.id, name: homeClub.name, abbreviation: homeClub.abbreviation },
    awayClub: { id: awayClub.id, name: awayClub.name, abbreviation: awayClub.abbreviation },
    scheduleRevisionId: id(610),
    allocationState: 'ALLOCATED',
  };
  const version = {
    id: changeVersionId,
    revision,
    versionNumber: 1,
    state,
    action: 'ALLOCATE',
    reason: 'Điều chỉnh khung giờ truyền hình.',
    supportingBasis: null,
    preparedBy: id(1),
    editorIds: [id(1)],
    predecessorVersionId: null,
    submittedAt: state === 'DRAFT' ? null : '2026-08-12T08:05:00.000Z',
    decidedAt: state === 'APPROVED' ? '2026-08-13T08:05:00.000Z' : null,
    decisionReason: null,
    noPlayEvidence: [],
    reviewedContentDigest: 'c'.repeat(64),
    currentBasisDigest: 'd'.repeat(64),
    items: [
      {
        id: id(601),
        matchId: id(601),
        expectedScheduleRevisionId: id(610),
        expectedMatchRevision: '1',
        proposedAt: '2027-09-10T14:00:00.000Z',
        proposedStadiumId: otfStadium.id,
        proposedStadium: otfStadium,
        label: 'Vòng 1: Manchester United – Arsenal',
        roundNumber: 1,
        current: match,
        before: {
          scheduledAt: match.scheduledAt,
          stadiumId: otfStadium.id,
          allocationState: 'ALLOCATED',
          snapshot: {
            homeClub: match.homeClub,
            awayClub: match.awayClub,
            stadium: match.stadium,
          },
        },
      },
    ],
    capabilities,
  };
  return {
    id: requestId,
    seasonId: seasonA,
    revision,
    currentDraftVersionId: state === 'DRAFT' ? changeVersionId : null,
    currentAcceptedVersionId: state === 'APPROVED' ? changeVersionId : null,
    versions: [version],
    version,
  };
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderInSession(ui: React.ReactElement) {
  const router = createMemoryRouter(
    [
      {
        path: '*',
        element: (
          <ConfigProvider>
            <SessionProvider>{ui}</SessionProvider>
          </ConfigProvider>
        ),
      },
    ],
    { initialEntries: ['/'] },
  );
  return render(<RouterProvider router={router} />);
}

async function openWorkspace(path: string) {
  const router = createMemoryRouter([{ path: '*', element: <App /> }], { initialEntries: [path] });
  let view!: ReturnType<typeof render>;
  await act(async () => {
    view = render(
      <ConfigProvider>
        <RouterProvider router={router} />
      </ConfigProvider>,
    );
  });
  await screen.findByText('Lập lịch thi đấu', { selector: 'h1' });
  return { router, ...view };
}

test('Slice 1a: ScheduleHistory version mode covers loading, empty, error retry, Vietnamese outcomes, HCM time and pagination', async () => {
  let mode: 'pending' | 'empty' | 'error' | 'populated' = 'pending';
  let releasePending!: () => void;
  const pendingPromise = new Promise<void>((resolve) => {
    releasePending = resolve;
  });
  const onAccessLost = vi.fn();
  const fetcher = vi.fn(async (input: string) => {
    if (input.includes('/auth/session')) return envelope(makeSession({ seasonRoles: [] }));
    if (input.includes('/schedule-versions/') && input.includes('page=1')) {
      if (mode === 'pending') {
        await pendingPromise;
        return envelope([], { page: 1, pageSize: 20, total: 0 });
      }
      if (mode === 'empty') return envelope([], { page: 1, pageSize: 20, total: 0 });
      if (mode === 'error') {
        return Response.json(
          { error: { code: 'INTERNAL_ERROR', message: 'internal detail' } },
          { status: 500 },
        );
      }
      return envelope(
        [
          {
            id: id(501),
            objectId: id(10),
            actorId: id(1),
            actionCode: 'SCHEDULE_INITIAL_APPROVED',
            occurredAt: '2026-08-20T13:00:00.000Z',
            actorName: 'Trần Quản Lý',
            outcome: 'SUCCESS',
            reason: null,
            before: { state: 'PENDING', revision: '2' },
            after: { state: 'APPROVED', revision: '3', totalFixtures: 12 },
          },
          {
            id: id(502),
            objectId: id(10),
            actorId: id(2),
            actionCode: 'SCHEDULE_SUBMITTED',
            occurredAt: '2026-08-19T02:30:00.000Z',
            actorName: 'Lê Lập Lịch',
            outcome: 'DENIED',
            reason: 'Chưa đủ sân thi đấu.',
            before: { state: 'DRAFT', revision: '1' },
            after: { state: 'DRAFT', revision: '1' },
          },
          {
            id: id(503),
            objectId: id(10),
            actorId: id(2),
            actionCode: 'SCHEDULE_OUTSIDE_SEASON_ACKNOWLEDGED',
            occurredAt: '2026-08-20T12:59:00.000Z',
            actorName: 'Trần Quản Lý',
            outcome: 'FAILURE',
            reason: null,
            before: null,
            after: { startDate: '2026-08-15', endDate: '2027-05-20' },
          },
        ],
        { page: 1, pageSize: 20, total: 21 },
      );
    }
    if (input.includes('/schedule-versions/') && input.includes('page=2')) {
      return envelope(
        [
          {
            id: id(521),
            objectId: id(10),
            actorId: id(2),
            actionCode: 'SCHEDULE_DRAFT_ITEM_UPDATED',
            occurredAt: '2026-08-18T05:00:00.000Z',
            actorName: 'Lê Lập Lịch',
            outcome: 'SUCCESS',
            reason: null,
            fixture: { id: id(600), label: 'Vòng 1: Manchester United – Arsenal' },
            before: { scheduledAt: null, stadiumId: null, stadium: null },
            after: {
              scheduledAt: '2026-08-22T14:00:00.000Z',
              stadiumId: otfStadium.id,
              stadium: otfStadium,
            },
          },
        ],
        { page: 2, pageSize: 20, total: 21 },
      );
    }
    return envelope([]);
  });
  vi.stubGlobal('fetch', fetcher);

  const { unmount } = renderInSession(
    <ScheduleHistory kind="version" targetId={id(10)} onAccessLost={onAccessLost} />,
  );

  // Explicit loading state while request is in flight, then explicit empty state
  expect(screen.getByText('Đang tải dữ liệu…')).toBeVisible();
  mode = 'empty';
  releasePending();
  expect(await screen.findByText('Chưa có dữ liệu phù hợp.')).toBeVisible();
  unmount();

  // Error state -> safe sanitized alert + retry -> populated Vietnamese history & pagination
  mode = 'error';
  renderInSession(<ScheduleHistory kind="version" targetId={id(10)} onAccessLost={onAccessLost} />);
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Không thể hoàn tất yêu cầu. Vui lòng thử lại sau.',
  );
  mode = 'populated';
  fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));

  expect(await screen.findByText('Duyệt và công bố lịch ban đầu')).toBeVisible();
  expect(screen.getByText('20/08/2026 20:00')).toBeVisible();
  expect(screen.getByText(/Trần Quản Lý · Thành công/)).toBeVisible();
  expect(screen.getByText(/Lê Lập Lịch · Bị từ chối/)).toBeVisible();
  expect(screen.getByText(/Trần Quản Lý · Thất bại/)).toBeVisible();
  expect(screen.getByText('Chờ duyệt → Đã duyệt')).toBeVisible();
  expect(screen.getByText(/Lần sửa 2 → 3/)).toBeVisible();
  expect(screen.getByText(/Chấp nhận lịch ngoài thời gian mùa giải/)).toBeVisible();

  fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }));
  expect(await screen.findByText('Cập nhật phân bổ trận đấu')).toBeVisible();
  expect(screen.getByText('Vòng 1: Manchester United – Arsenal')).toBeVisible();
  expect(screen.getByText(/Chưa phân bổ sân → OTF · Old Trafford/)).toBeVisible();
  expect(screen.getByText(/— → 22\/08\/2026 21:00/)).toBeVisible();
  expect(onAccessLost).not.toHaveBeenCalled();
});

test('Slice 1b: ScheduleHistory change mode renders Vietnamese labels, version context, allocation diffs, evidence and triggers access loss on 403', async () => {
  const onAccessLost = vi.fn();
  const fetcher = vi.fn(async (input: string) => {
    if (input.includes('/auth/session')) return envelope(makeSession({ seasonRoles: [] }));
    if (input.includes(`/schedule-adjustment-requests/${id(30)}/history`)) {
      return envelope(
        [
          {
            id: id(801),
            objectId: id(30),
            actorId: id(9),
            actionCode: 'SCHEDULE_CHANGE_APPROVED',
            occurredAt: '2026-09-01T11:15:00.000Z',
            actorName: 'Phạm Duyệt',
            outcome: 'SUCCESS',
            reason: 'Mưa bão kéo dài.',
            before: { state: 'PENDING', revision: '2', versionId: changeVersionId },
            after: { state: 'APPROVED', revision: '3', versionId: changeVersionId },
            allocations: [
              {
                matchId: id(901),
                before: {
                  scheduleRevisionId: id(910),
                  scheduledAt: '2026-09-01T10:00:00.000Z',
                  stadiumId: otfStadium.id,
                  allocationState: 'ALLOCATED',
                  officialSnapshot: { homeClub, awayClub, stadium: otfStadium },
                },
                after: {
                  scheduleRevisionId: id(911),
                  scheduledAt: '2026-09-01T10:00:00.000Z',
                  stadiumId: otfStadium.id,
                  allocationState: 'RELEASED',
                  officialSnapshot: { homeClub, awayClub, stadium: otfStadium },
                },
                noPlayEvidence: {
                  summary: 'Trọng tài xác nhận sân ngập không thể thi đấu.',
                  reference: 'BB-01/2026',
                  approverId: id(9),
                  checkedAt: '2026-09-01T11:15:00.000Z',
                },
              },
            ],
          },
        ],
        { page: 1, pageSize: 20, total: 1 },
      );
    }
    return Response.json(
      { error: { code: 'FORBIDDEN', message: 'Không có quyền xem lịch sử.' } },
      { status: 403 },
    );
  });
  vi.stubGlobal('fetch', fetcher);

  const { rerender } = renderInSession(
    <ScheduleHistory
      kind="change"
      targetId={id(30)}
      versions={[{ id: changeVersionId, versionNumber: 1, action: 'POSTPONE' }]}
      onAccessLost={onAccessLost}
    />,
  );

  expect(await screen.findByText('Phê duyệt điều chỉnh lịch')).toBeVisible();
  expect(screen.getByText('01/09/2026 18:15')).toBeVisible();
  expect(screen.getByText('Phiên bản 1 (Hoãn trận) · Lần sửa 2 → 3')).toBeVisible();
  expect(screen.getByText('Manchester United – Arsenal')).toBeVisible();
  expect(screen.getByText(/Đã hoãn · Chưa xác định lịch mới/)).toBeVisible();
  expect(
    screen.getByText(
      /Căn cứ xác nhận chưa thi đấu: Trọng tài xác nhận sân ngập không thể thi đấu\. \(Tham chiếu: BB-01\/2026\)/,
    ),
  ).toBeVisible();
  expect(onAccessLost).not.toHaveBeenCalled();

  rerender(
    <RouterProvider
      router={createMemoryRouter(
        [
          {
            path: '*',
            element: (
              <ConfigProvider>
                <SessionProvider>
                  <ScheduleHistory kind="change" targetId={id(31)} onAccessLost={onAccessLost} />
                </SessionProvider>
              </ConfigProvider>
            ),
          },
        ],
        { initialEntries: ['/'] },
      )}
    />,
  );
  await waitFor(() => expect(onAccessLost).toHaveBeenCalledTimes(1));
});

test('Slice 2a: workspace chooser shows explicit empty state for zero seasons and unassigned season shows no-access with return link', async () => {
  const seasonUnassigned = id(102);
  let seasons: unknown[] = [];
  const fetcher = vi.fn(async (input: string) => {
    if (input.includes('/auth/session')) {
      return envelope(
        makeSession({
          seasonRoles: [
            { seasonId: seasonA, roleCode: 'SCHEDULING_OFFICER' },
            { seasonId: seasonUnassigned, roleCode: 'SCHEDULING_OFFICER' },
          ],
        }),
      );
    }
    if (input.includes('/schedule-seasons')) {
      return envelope(seasons, { page: 1, pageSize: 100, total: seasons.length });
    }
    return envelope([], { page: 1, pageSize: 20, total: 0 });
  });
  vi.stubGlobal('fetch', fetcher);

  await openWorkspace('/workspace/seasons/schedules');
  expect(
    await screen.findByText('Chưa có mùa giải nào thuộc phạm vi lập lịch của bạn.', undefined, {
      timeout: 5000,
    }),
  ).toBeVisible();

  cleanup();
  seasons = [makeSeason()];
  await openWorkspace(`/workspace/seasons/${seasonUnassigned}/schedules`);
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Bạn chưa có quyền lập lịch cho mùa giải này.',
  );
  expect(screen.getByRole('link', { name: 'Chọn mùa giải khác' })).toHaveAttribute(
    'href',
    '/workspace/seasons/schedules',
  );
});

test('Slice 2b: 403 on schedule-seasons and official schedule access loss render no-access state with return navigation', async () => {
  let seasonsForbidden = true;
  const fetcher = vi.fn(async (input: string) => {
    if (input.includes('/auth/session')) return envelope(makeSession());
    if (input.includes('/schedule-seasons')) {
      if (seasonsForbidden) {
        return Response.json(
          { error: { code: 'FORBIDDEN', message: 'Không có quyền truy cập lập lịch.' } },
          { status: 403 },
        );
      }
      return envelope([makeSeason()], { page: 1, pageSize: 100, total: 1 });
    }
    if (input.includes(`/seasons/${seasonA}/schedule?`)) {
      return Response.json(
        { error: { code: 'FORBIDDEN', message: 'Không có quyền xem lịch mùa giải.' } },
        { status: 403 },
      );
    }
    return envelope([], { page: 1, pageSize: 20, total: 0 });
  });
  vi.stubGlobal('fetch', fetcher);

  await openWorkspace('/workspace/seasons/schedules');
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Bạn không có quyền truy cập chức năng lập lịch thi đấu.',
  );
  expect(screen.getByRole('link', { name: 'Quay lại không gian làm việc' })).toHaveAttribute(
    'href',
    '/workspace',
  );

  cleanup();
  seasonsForbidden = false;
  await openWorkspace(`/workspace/seasons/${seasonA}/schedules`);
  fireEvent.click(await screen.findByRole('button', { name: 'Lịch chính thức' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Bạn không còn quyền xem lịch của mùa giải này.',
  );
  expect(screen.getByRole('link', { name: 'Chọn mùa giải khác' })).toHaveAttribute(
    'href',
    '/workspace/seasons/schedules',
  );
});

test('Slice 2c: scrollable schedule tables expose keyboard-focusable regions, unsaved status and official schedule empty-filter feedback', async () => {
  const fetcher = vi.fn(async (input: string) => {
    if (input.includes('/auth/session')) return envelope(makeSession());
    if (input.includes('/schedule-seasons')) {
      return envelope([makeSeason()], { page: 1, pageSize: 100, total: 1 });
    }
    if (input.includes(`/seasons/${seasonA}/schedule-versions`)) {
      return envelope([makeVersionSummary('DRAFT', '1')], { page: 1, pageSize: 20, total: 1 });
    }
    if (input.includes(`/schedule-versions/${versionId}/items`)) {
      return envelope([makeFixtureItem(0)], { page: 1, pageSize: 20, total: 1 });
    }
    if (input.includes(`/schedule-versions/${versionId}`)) {
      return envelope(
        makeVersionDetail('DRAFT', '1', {
          canEdit: false,
          canRegenerate: false,
          canValidate: true,
        }),
      );
    }
    if (input.includes(`/seasons/${seasonA}/schedule?`)) {
      return envelope([makePublishedMatch(0)], { page: 1, pageSize: 100, total: 1 });
    }
    if (input.includes(`/seasons/${seasonA}/schedule-adjustment-requests`)) {
      return envelope(
        [
          {
            id: requestId,
            createdAt: '2026-08-12T08:00:00.000Z',
            version: {
              id: changeVersionId,
              revision: '1',
              state: 'DRAFT',
              action: 'ALLOCATE',
              reason: 'Điều chỉnh khung giờ truyền hình.',
            },
          },
        ],
        { page: 1, pageSize: 20, total: 1 },
      );
    }
    if (input.includes(`/schedule-adjustment-requests/${requestId}`)) {
      return envelope(
        makeChangeDetail('DRAFT', '1', {
          canEdit: true,
          canSubmit: true,
          canWithdraw: false,
          canApprove: false,
        }),
      );
    }
    if (input.includes('/stadiums')) {
      return envelope({ items: [otfStadium, emrStadium] }, { page: 1, pageSize: 100, total: 2 });
    }
    return envelope([], { page: 1, pageSize: 20, total: 0 });
  });
  vi.stubGlobal('fetch', fetcher);

  await openWorkspace(`/workspace/seasons/${seasonA}/schedules`);
  const draftRegion = await screen.findByRole('region', { name: 'Bảng phân bổ trận đấu' });
  expect(draftRegion).toHaveAttribute('tabindex', '0');

  fireEvent.click(screen.getByRole('button', { name: 'Lịch chính thức' }));
  const currentRegion = await screen.findByRole('region', { name: 'Bảng lịch chính thức' });
  expect(currentRegion).toHaveAttribute('tabindex', '0');

  fireEvent.change(screen.getByLabelText('Ngày thi đấu'), { target: { value: '01/01/2027' } });
  expect(await screen.findByText('Không có trận đấu phù hợp bộ lọc.')).toBeVisible();

  // UC14 draft editor exposes keyboard-focusable comparison region and explicit unsaved indicator
  fireEvent.click(screen.getByRole('button', { name: 'Đề nghị điều chỉnh' }));
  const changeRegion = await screen.findByRole('region', { name: 'Bảng nhóm điều chỉnh' });
  expect(changeRegion).toHaveAttribute('tabindex', '0');
  fireEvent.change(screen.getByLabelText('Lý do điều chỉnh'), {
    target: { value: 'Điều chỉnh theo yêu cầu phát sóng mới.' },
  });
  expect(screen.getByText('Có thay đổi chưa lưu trong đề nghị này.')).toBeVisible();
});

test('Slice 3a: eligible read-only initial reviewer and delegated UC14 reviewer execute full validation without edit rights', async () => {
  let initialValidateCalls = 0;
  let changeValidateCalls = 0;
  const initialFixtures = Array.from({ length: 22 }, (_, i) => ({
    ...makeFixtureItem(i),
    findings: [
      {
        field: 'scheduledAt',
        code: 'OUTSIDE_SEASON',
        severity: 'WARNING',
        message: `Cảnh báo ngoài mùa giải trận ${i + 1}.`,
      },
    ],
  }));

  let delegatedOnly = false;
  const fetcher = vi.fn(async (input: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    if (input.includes('/auth/csrf')) return envelope({ csrfToken: 'a'.repeat(43) });
    if (input.includes('/auth/session')) {
      return envelope(
        delegatedOnly
          ? makeSession({
              id: id(12),
              personnelCode: 'NV012',
              fullName: 'Lê Ủy Quyền',
              username: 'delegate',
              seasonRoles: [{ seasonId: seasonA, roleCode: 'SCHEDULING_OFFICER' }],
            })
          : makeSession({
              id: id(9),
              personnelCode: 'NV099',
              fullName: 'Phạm Thẩm Định',
              username: 'reviewer',
              seasonRoles: [{ seasonId: seasonA, roleCode: 'SEASON_MANAGER' }],
            }),
      );
    }
    if (input.includes('/schedule-seasons')) {
      return envelope(
        [
          makeSeason({
            canPrepare: false,
            canReviewInitial: !delegatedOnly,
            canPrepareChanges: false,
          }),
        ],
        { page: 1, pageSize: 100, total: 1 },
      );
    }
    if (input.includes(`/seasons/${seasonA}/schedule-versions`)) {
      return envelope([makeVersionSummary('PENDING', '3', 22)], {
        page: 1,
        pageSize: 20,
        total: 1,
      });
    }
    if (input.includes(`/schedule-versions/${versionId}/validate`) && method === 'POST') {
      initialValidateCalls += 1;
      return envelope({
        versionId,
        revision: '3',
        currentBasisDigest: 'b'.repeat(64),
        totalFixtures: 22,
        errorCount: 0,
        warningCount: 22,
        isComplete: true,
        isValid: true,
        generalFindings: [],
        fixtures: initialFixtures,
      });
    }
    if (input.includes(`/schedule-versions/${versionId}/items`)) {
      return envelope(initialFixtures.slice(0, 20), { page: 1, pageSize: 20, total: 22 });
    }
    if (input.includes(`/schedule-versions/${versionId}`)) {
      return envelope(
        makeVersionDetail(
          'PENDING',
          '3',
          {
            canEdit: false,
            canRegenerate: false,
            canValidate: true,
            canApprove: !delegatedOnly,
            canReturn: !delegatedOnly,
            canReject: !delegatedOnly,
          },
          22,
        ),
      );
    }
    if (input.includes(`/seasons/${seasonA}/schedule-adjustment-requests`)) {
      return envelope(
        [
          {
            id: requestId,
            createdAt: '2026-08-12T08:00:00.000Z',
            version: {
              id: changeVersionId,
              revision: '2',
              state: 'PENDING',
              action: 'ALLOCATE',
              reason: 'Điều chỉnh khung giờ truyền hình.',
            },
          },
        ],
        { page: 1, pageSize: 20, total: 1 },
      );
    }
    if (
      input.includes(`/schedule-adjustment-requests/${requestId}/validate`) &&
      method === 'POST'
    ) {
      changeValidateCalls += 1;
      return envelope({
        versionId: changeVersionId,
        revision: '2',
        currentBasisDigest: 'd'.repeat(64),
        totalFixtures: 1,
        errorCount: 0,
        warningCount: 1,
        isComplete: true,
        isValid: true,
        generalFindings: [],
        fixtures: [
          {
            id: id(601),
            label: 'Vòng 1: Manchester United – Arsenal',
            roundNumber: 1,
            scheduledAt: '2027-09-10T14:00:00.000Z',
            findings: [
              {
                field: 'proposedAt',
                code: 'OUTSIDE_SEASON',
                severity: 'WARNING',
                message: 'Giờ đề xuất ngoài ngày mùa giải.',
              },
            ],
          },
        ],
      });
    }
    if (input.includes(`/schedule-adjustment-requests/${requestId}`)) {
      return envelope(
        makeChangeDetail('PENDING', '2', {
          canEdit: false,
          canSubmit: false,
          canWithdraw: false,
          canApprove: true,
        }),
      );
    }
    return envelope([], { page: 1, pageSize: 100, total: 0 });
  });
  vi.stubGlobal('fetch', fetcher);

  // 1) Read-only Season Manager runs full validation on Pending initial version
  await openWorkspace(`/workspace/seasons/${seasonA}/schedules`);
  const validateBtn = await screen.findByRole('button', { name: 'Kiểm tra toàn bộ lịch' });
  expect(screen.queryByRole('button', { name: 'Lưu bản nháp' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Sinh lại lịch' })).toBeNull();

  fireEvent.click(validateBtn);
  const findingsRegion = await screen.findByRole('region', { name: 'Bảng kết quả kiểm tra' });
  expect(findingsRegion).toHaveAttribute('tabindex', '0');
  expect(screen.getByText('22 cảnh báo')).toBeVisible();
  expect(initialValidateCalls).toBe(1);

  const pager = screen.getByRole('group', { name: 'Phân trang kết quả kiểm tra' });
  fireEvent.click(pager.querySelector('button[aria-label="Trang sau"]')!);
  expect(await screen.findByText('Cảnh báo ngoài mùa giải trận 22.')).toBeVisible();

  // 2) Delegated UC14 reviewer (no initial approval right, no edit right) runs full UC14 validation
  cleanup();
  delegatedOnly = true;
  await openWorkspace(`/workspace/seasons/${seasonA}/schedules`);
  fireEvent.click(await screen.findByRole('button', { name: 'Đề nghị điều chỉnh' }));
  const validateChangeBtn = await screen.findByRole('button', {
    name: 'Kiểm tra toàn bộ bản đã lưu',
  });
  expect(screen.queryByRole('button', { name: 'Lưu bản nháp' })).toBeNull();
  fireEvent.click(validateChangeBtn);
  expect(await screen.findByText(/Giờ đề xuất ngoài ngày mùa giải\./)).toBeVisible();
  expect(changeValidateCalls).toBe(1);
});

test('Slice 3b: post-success lost approval response recovers via exact same Idempotency-Key for both initial and UC14 approval', async () => {
  const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  let initialState: 'PENDING' | 'APPROVED' = 'PENDING';
  let initialRevision = '4';
  let initialApplyCount = 0;
  const initialKeys: string[] = [];
  const initialBodies: string[] = [];
  const initialReceipts = new Map<string, { id: string; revision: string }>();

  let changeState: 'PENDING' | 'APPROVED' = 'PENDING';
  let changeRevision = '2';
  let changeApplyCount = 0;
  const changeKeys: string[] = [];
  const changeBodies: string[] = [];
  const changeReceipts = new Map<string, { id: string; revision: string }>();

  const fetcher = vi.fn(async (input: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    if (input.includes('/auth/csrf')) return envelope({ csrfToken: 'a'.repeat(43) });
    if (input.includes('/auth/session')) {
      return envelope(
        makeSession({
          id: id(9),
          personnelCode: 'NV099',
          fullName: 'Phạm Duyệt',
          username: 'manager',
          seasonRoles: [{ seasonId: seasonA, roleCode: 'SEASON_MANAGER' }],
        }),
      );
    }
    if (input.includes('/schedule-seasons')) {
      return envelope(
        [makeSeason({ canPrepare: false, canReviewInitial: true, canPrepareChanges: false })],
        { page: 1, pageSize: 100, total: 1 },
      );
    }
    if (input.includes(`/seasons/${seasonA}/schedule-versions`)) {
      return envelope([makeVersionSummary(initialState, initialRevision)], {
        page: 1,
        pageSize: 20,
        total: 1,
      });
    }
    if (input.includes(`/schedule-versions/${versionId}/validate`) && method === 'POST') {
      return envelope({
        versionId,
        revision: initialRevision,
        currentBasisDigest: 'b'.repeat(64),
        totalFixtures: 1,
        errorCount: 0,
        warningCount: 0,
        isComplete: true,
        isValid: true,
        generalFindings: [],
        fixtures: [{ ...makeFixtureItem(0), findings: [] }],
      });
    }
    if (input.includes(`/schedule-versions/${versionId}/approve`) && method === 'POST') {
      const key = new Headers(init?.headers).get('Idempotency-Key');
      if (!key) {
        return Response.json(
          { error: { code: 'INVALID_INPUT', message: 'Idempotency-Key is required' } },
          { status: 400 },
        );
      }
      initialKeys.push(key);
      initialBodies.push(String(init?.body ?? ''));
      if (!initialReceipts.has(key)) {
        initialApplyCount += 1;
        initialState = 'APPROVED';
        initialRevision = '5';
        initialReceipts.set(key, { id: versionId, revision: initialRevision });
        throw new TypeError('Failed to fetch');
      }
      return envelope(initialReceipts.get(key));
    }
    if (input.includes(`/schedule-versions/${versionId}/items`)) {
      return envelope([makeFixtureItem(0)], { page: 1, pageSize: 20, total: 1 });
    }
    if (input.includes(`/schedule-versions/${versionId}`)) {
      return envelope(
        makeVersionDetail(initialState, initialRevision, {
          canEdit: false,
          canRegenerate: false,
          canValidate: true,
          canApprove: initialState === 'PENDING',
        }),
      );
    }
    if (input.includes(`/seasons/${seasonA}/schedule-adjustment-requests`)) {
      return envelope(
        [
          {
            id: requestId,
            createdAt: '2026-08-12T08:00:00.000Z',
            version: {
              id: changeVersionId,
              revision: changeRevision,
              state: changeState,
              action: 'ALLOCATE',
              reason: 'Điều chỉnh khung giờ truyền hình.',
            },
          },
        ],
        { page: 1, pageSize: 20, total: 1 },
      );
    }
    if (
      input.includes(`/schedule-adjustment-requests/${requestId}/validate`) &&
      method === 'POST'
    ) {
      return envelope({
        versionId: changeVersionId,
        revision: changeRevision,
        currentBasisDigest: 'd'.repeat(64),
        totalFixtures: 1,
        errorCount: 0,
        warningCount: 0,
        isComplete: true,
        isValid: true,
        generalFindings: [],
        fixtures: [
          {
            id: id(601),
            label: 'Vòng 1: Manchester United – Arsenal',
            roundNumber: 1,
            scheduledAt: '2027-09-10T14:00:00.000Z',
            findings: [],
          },
        ],
      });
    }
    if (input.includes(`/schedule-adjustment-requests/${requestId}/approve`) && method === 'POST') {
      const key = new Headers(init?.headers).get('Idempotency-Key');
      if (!key) {
        return Response.json(
          { error: { code: 'INVALID_INPUT', message: 'Idempotency-Key is required' } },
          { status: 400 },
        );
      }
      changeKeys.push(key);
      changeBodies.push(String(init?.body ?? ''));
      if (!changeReceipts.has(key)) {
        changeApplyCount += 1;
        changeState = 'APPROVED';
        changeRevision = '3';
        changeReceipts.set(key, { id: requestId, revision: changeRevision });
        throw new TypeError('Failed to fetch');
      }
      return envelope(changeReceipts.get(key));
    }
    if (input.includes(`/schedule-adjustment-requests/${requestId}`)) {
      return envelope(
        makeChangeDetail(changeState, changeRevision, {
          canEdit: false,
          canSubmit: false,
          canWithdraw: false,
          canApprove: changeState === 'PENDING',
        }),
      );
    }
    return envelope([], { page: 1, pageSize: 100, total: 0 });
  });
  vi.stubGlobal('fetch', fetcher);

  await openWorkspace(`/workspace/seasons/${seasonA}/schedules`);
  await screen.findByText('Phiên bản 1', { selector: 'button' });
  fireEvent.click(await screen.findByRole('button', { name: 'Duyệt và công bố' }));

  // Cancel first -> zero mutations fired
  const firstDialog = await screen.findByRole('dialog');
  await waitFor(() =>
    expect(within(firstDialog).getByRole('button', { name: 'Duyệt và công bố' })).toBeEnabled(),
  );
  fireEvent.click(within(firstDialog).getByRole('button', { name: 'Hủy' }));
  expect(initialKeys).toHaveLength(0);

  // Initial approval lost response -> same-key recovery
  fireEvent.click(screen.getAllByRole('button', { name: 'Duyệt và công bố' })[0]);
  const dialog = await screen.findByRole('dialog');
  const confirmBtn = within(dialog).getByRole('button', { name: 'Duyệt và công bố' });
  await waitFor(() => expect(confirmBtn).toBeEnabled());
  fireEvent.click(confirmBtn);

  expect(
    await within(dialog).findByText('Chưa xác định được kết quả phê duyệt'),
  ).toBeInTheDocument();
  expect(within(dialog).getByRole('button', { name: 'Hủy' })).toBeDisabled();

  fireEvent.click(within(dialog).getByRole('button', { name: 'Xác minh lại kết quả' }));
  expect(await screen.findByText('Lịch ban đầu chính thức')).toBeVisible();
  expect(initialApplyCount).toBe(1);
  expect(initialKeys).toHaveLength(2);
  for (const key of initialKeys) expect(key).toMatch(uuidV4);
  expect(initialKeys[1]).toBe(initialKeys[0]);
  expect(initialBodies[1]).toBe(initialBodies[0]);

  // UC14 approval lost response -> same-key recovery
  // The approved detail renders before recovery releases the workspace guard.
  const changesTab = screen.getByRole('button', { name: 'Đề nghị điều chỉnh' });
  await waitFor(() => expect(changesTab).toBeEnabled());
  await act(async () => {
    fireEvent.click(changesTab);
  });
  fireEvent.click(await screen.findByRole('button', { name: 'Phê duyệt toàn bộ nhóm' }));
  const uc14Dialog = await screen.findByRole('dialog');
  const uc14Confirm = within(uc14Dialog).getByRole('button', { name: 'Xác nhận phê duyệt' });
  await waitFor(() => expect(uc14Confirm).toBeEnabled());
  fireEvent.click(uc14Confirm);

  expect(
    await within(uc14Dialog).findByText('Chưa xác định được kết quả phê duyệt'),
  ).toBeInTheDocument();
  expect(within(uc14Dialog).getByRole('button', { name: 'Hủy' })).toBeDisabled();

  fireEvent.click(within(uc14Dialog).getByRole('button', { name: 'Xác minh lại kết quả' }));
  await waitFor(() => expect(changeApplyCount).toBe(1));
  expect(changeKeys).toHaveLength(2);
  for (const key of changeKeys) expect(key).toMatch(uuidV4);
  expect(changeKeys[1]).toBe(changeKeys[0]);
  expect(changeBodies[1]).toBe(changeBodies[0]);
});

test('Slice 3c: 409 conflict comparison prevents silent retarget and 401 session loss redirects to login', async () => {
  let revision = '4';
  let state: 'PENDING' | 'RETURNED' = 'PENDING';
  let expireSession = false;

  const fetcher = vi.fn(async (input: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    if (input.includes('/auth/csrf')) return envelope({ csrfToken: 'a'.repeat(43) });
    if (input.includes('/auth/session')) {
      if (expireSession) {
        return Response.json(
          { error: { code: 'UNAUTHORIZED', message: 'Phiên đăng nhập đã hết hạn.' } },
          { status: 401 },
        );
      }
      return envelope(
        makeSession({
          id: id(9),
          personnelCode: 'NV099',
          fullName: 'Phạm Duyệt',
          username: 'manager',
          seasonRoles: [{ seasonId: seasonA, roleCode: 'SEASON_MANAGER' }],
        }),
      );
    }
    if (input.includes('/schedule-seasons')) {
      return envelope(
        [makeSeason({ canPrepare: false, canReviewInitial: true, canPrepareChanges: false })],
        { page: 1, pageSize: 100, total: 1 },
      );
    }
    if (input.includes(`/seasons/${seasonA}/schedule-versions`)) {
      return envelope([makeVersionSummary(state, revision)], { page: 1, pageSize: 20, total: 1 });
    }
    if (input.includes(`/schedule-versions/${versionId}/validate`) && method === 'POST') {
      if (expireSession) {
        return Response.json(
          { error: { code: 'UNAUTHORIZED', message: 'Phiên đăng nhập đã hết hạn.' } },
          { status: 401 },
        );
      }
      return envelope({
        versionId,
        revision,
        currentBasisDigest: 'b'.repeat(64),
        totalFixtures: 1,
        errorCount: 0,
        warningCount: 0,
        isComplete: true,
        isValid: true,
        generalFindings: [],
        fixtures: [{ ...makeFixtureItem(0), findings: [] }],
      });
    }
    if (input.includes(`/schedule-versions/${versionId}/approve`) && method === 'POST') {
      revision = '5';
      state = 'RETURNED';
      return Response.json(
        { error: { code: 'STATE_CONFLICT', message: 'Phiên bản đã được xử lý trước đó.' } },
        { status: 409 },
      );
    }
    if (input.includes(`/schedule-versions/${versionId}/items`)) {
      return envelope([makeFixtureItem(0)], { page: 1, pageSize: 20, total: 1 });
    }
    if (input.includes(`/schedule-versions/${versionId}`)) {
      return envelope(
        makeVersionDetail(state, revision, {
          canEdit: false,
          canRegenerate: false,
          canValidate: true,
          canApprove: state === 'PENDING',
        }),
      );
    }
    return envelope([], { page: 1, pageSize: 20, total: 0 });
  });
  vi.stubGlobal('fetch', fetcher);

  const { router } = await openWorkspace(`/workspace/seasons/${seasonA}/schedules`);
  fireEvent.click(await screen.findByRole('button', { name: 'Duyệt và công bố' }));
  const dialog = await screen.findByRole('dialog');
  const confirmBtn = within(dialog).getByRole('button', { name: 'Duyệt và công bố' });
  await waitFor(() => expect(confirmBtn).toBeEnabled());
  fireEvent.click(confirmBtn);

  expect(await within(dialog).findByText('Căn cứ hiện tại đã thay đổi')).toBeInTheDocument();
  fireEvent.click(within(dialog).getByRole('button', { name: 'Tải lại để xem xét' }));
  const comparisonRegion = await within(dialog).findByRole('region', {
    name: 'Bảng so sánh đã xem và hiện tại',
  });
  expect(comparisonRegion).toHaveAttribute('tabindex', '0');
  expect(comparisonRegion).toHaveTextContent('Chờ duyệt');
  expect(comparisonRegion).toHaveTextContent('Trả lại bổ sung');

  fireEvent.click(within(dialog).getByRole('button', { name: 'Dùng bản hiện tại để xem xét' }));
  expect(
    await screen.findByRole('heading', { name: 'Trả lại bổ sung · Phiên bản 1' }),
  ).toBeVisible();

  expireSession = true;
  fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra toàn bộ lịch' }));
  await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
});

test('Slice 3d: stable >20 pagination traverses official matches without omissions or duplicates and preserves cross-page selection', async () => {
  const allMatches = Array.from({ length: 25 }, (_, i) => makePublishedMatch(i));
  const fetcher = vi.fn(async (input: string) => {
    if (input.includes('/auth/session')) return envelope(makeSession());
    if (input.includes('/schedule-seasons')) {
      return envelope([makeSeason()], { page: 1, pageSize: 100, total: 1 });
    }
    if (input.includes(`/seasons/${seasonA}/schedule?`)) {
      return envelope(allMatches, { page: 1, pageSize: 100, total: 25 });
    }
    return envelope([], { page: 1, pageSize: 20, total: 0 });
  });
  vi.stubGlobal('fetch', fetcher);

  await openWorkspace(`/workspace/seasons/${seasonA}/schedules`);
  fireEvent.click(await screen.findByRole('button', { name: 'Lịch chính thức' }));

  const table = await screen.findByRole('table', { name: 'Lịch chính thức' });
  const page1Labels = Array.from(table.querySelectorAll<HTMLTableRowElement>('tbody tr')).map(
    (row) => row.querySelectorAll('td')[1]?.textContent ?? '',
  );
  expect(page1Labels).toHaveLength(20);

  fireEvent.click(screen.getByLabelText('Chọn Vòng 1: Club Home 1 – Club Away 1'));
  expect(screen.getByText('Đã chọn 1 trận trên mọi trang')).toBeVisible();

  fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }));
  const page2Labels = Array.from(table.querySelectorAll<HTMLTableRowElement>('tbody tr')).map(
    (row) => row.querySelectorAll('td')[1]?.textContent ?? '',
  );
  expect(page2Labels).toHaveLength(5);
  expect(new Set([...page1Labels, ...page2Labels]).size).toBe(25);

  fireEvent.click(screen.getByLabelText('Chọn Vòng 13: Club Home 25 – Club Away 25'));
  expect(screen.getByText('Đã chọn 2 trận trên mọi trang')).toBeVisible();
});
