import { vi } from 'vitest';
import { render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { ConfigProvider } from 'antd';
import { App } from '../src/app/App';
import { itemInput, savedContentDigest } from '../src/features/scheduling/schedule-change-model';

export const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
export const seasonId = id(1),
  requestId = id(2),
  versionId = id(3);
export function adjustmentFixture(
  options: {
    actor?: 'officer' | 'otherOfficer' | 'delegate' | 'editor' | 'reader';
    state?: string;
    total?: number;
    overdue?: boolean;
    fail?: number;
    unknown?: boolean;
    badValidation?: boolean;
    incomplete?: boolean;
    outside?: boolean;
    failRefresh?: boolean;
    denied?: boolean;
    create?: boolean;
    allSelected?: boolean;
    lastFinding?: boolean;
    competing?: boolean;
    historicalVersion?: boolean;
    forbiddenRefresh?: boolean;
    denyRequests?: boolean;
    failVenues?: boolean;
    outsideAll?: boolean;
    basisDrift?: boolean;
    unknownBeforeWrite?: boolean;
    failureCode?: string;
    draftDrift?: boolean;
    laterDraftEdit?: boolean;
    staleDetailOnce?: boolean;
    holdRefresh?: boolean;
  } = {},
) {
  const actor = options.actor ?? 'delegate';
  const officer = actor === 'officer' || actor === 'otherOfficer';
  let currentVersionId = versionId,
    versionNumber = 2,
    predecessorVersionId: string | null = null;
  let state = options.state ?? 'PENDING',
    revision = '2',
    applied = false;
  const stadium = { id: id(20), code: 'OTF', name: 'Old Trafford' };
  const matches = Array.from({ length: options.total ?? 21 }, (_, n) => ({
    id: id(100 + n),
    revision: '1',
    scheduleRevisionId: id(200 + n),
    roundNumber: n + 1,
    state: 'NOT_STARTED' as const,
    allocationState: 'ALLOCATED',
    scheduledAt: options.overdue ? '2020-01-01T13:00:00.000Z' : '2099-01-01T13:00:00.000Z',
    homeClub: { id: id(30), name: 'Manchester United', abbreviation: 'MUN' },
    awayClub: { id: id(31), name: 'Chelsea', abbreviation: 'CHE' },
    stadium,
  }));
  let savedItems = matches
    .filter((_, n) => options.allSelected || n === 0 || n === 20)
    .map((m, n) => ({
      id: id(400 + n),
      matchId: m.id,
      expectedMatchRevision: m.revision,
      expectedScheduleRevisionId: m.scheduleRevisionId,
      proposedAt: options.overdue ? m.scheduledAt : '2099-01-02T13:00:00.000Z',
      proposedStadiumId: stadium.id,
      proposedStadium: stadium,
      label: `Vòng ${m.roundNumber}: Manchester United – Chelsea`,
      roundNumber: m.roundNumber,
      current: m,
      before: {
        scheduledAt: m.scheduledAt,
        stadiumId: stadium.id,
        snapshot: { schemaVersion: 1, homeClub: m.homeClub, awayClub: m.awayClub, stadium },
      },
    }));
  let reason = 'Điều chỉnh lịch tổ chức.',
    supportingBasis = 'Thông báo phối hợp sân.';
  const person = { id: id(9), fullName: 'Trần Khánh Linh', personnelCode: 'NV031' };
  const version = () => ({
    id: currentVersionId,
    revision,
    versionNumber,
    state,
    action: 'ALLOCATE',
    reason,
    supportingBasis,
    preparedBy: id(9),
    preparedByPerson: person,
    contributors: [person],
    editorIds: [id(9)],
    predecessorVersionId,
    submittedAt: state === 'DRAFT' ? null : '2026-12-05T02:15:00.000Z',
    decidedAt: applied ? '2026-12-05T03:15:00.000Z' : null,
    decisionReason: null,
    noPlayEvidence: [],
    reviewedContentDigest: 'a'.repeat(64),
    currentBasisDigest: 'b'.repeat(64),
    items: savedItems,
    capabilities: {
      canEdit: state === 'DRAFT' && officer,
      canSubmit: state === 'DRAFT' && officer,
      canWithdraw: state === 'PENDING' && actor === 'officer',
      canApprove: state === 'PENDING' && actor === 'delegate',
      canCreateSuccessor: ['RETURNED', 'WITHDRAWN', 'REJECTED'].includes(state) && officer,
    },
  });
  let predecessor: ReturnType<typeof version> | undefined;
  const detail = () => ({
    id: requestId,
    seasonId,
    revision,
    currentDraftVersionId: ['DRAFT', 'PENDING'].includes(state) ? currentVersionId : null,
    currentAcceptedVersionId: state === 'APPROVED' ? currentVersionId : null,
    versions: [
      ...(predecessor ? [predecessor] : []),
      ...(options.historicalVersion
        ? [
            {
              ...version(),
              id: id(7),
              versionNumber: 1,
              state: 'RETURNED',
              reason: 'Lý do của phiên bản trước.',
              capabilities: {
                canEdit: false,
                canSubmit: false,
                canWithdraw: false,
                canApprove: false,
                canCreateSuccessor: false,
              },
            },
          ]
        : []),
      version(),
    ],
    version: version(),
    competingMatchIds: options.competing ? [matches[0].id] : [],
  });
  const commands: { path: string; body: Record<string, unknown>; key: string | null }[] = [];
  const receipts = new Map<
    string,
    { path: string; body: string; data: { id: string; revision: string; relatedId: string } }
  >();
  const history: Record<string, unknown>[] = [];
  let releaseRefresh: (() => void) | undefined;
  let holdNextDetail: Promise<void> | undefined;
  let refreshReads = 0;
  let staleReturned = false;
  const extraCases: {
    id: string;
    detail: Record<string, unknown>;
    history: Record<string, unknown>[];
  }[] = [];
  function seedOtherTabCreate(otherReason: string, matchIndex = 0) {
    const otherCaseId = id(901),
      otherVersionId = id(902),
      m = matches[matchIndex];
    const item = {
      id: id(903),
      matchId: m.id,
      expectedMatchRevision: m.revision,
      expectedScheduleRevisionId: m.scheduleRevisionId,
      proposedAt: m.scheduledAt,
      proposedStadiumId: stadium.id,
      proposedStadium: stadium,
      label: `Vòng ${m.roundNumber}: Manchester United – Chelsea`,
      roundNumber: m.roundNumber,
      current: m,
      before: {
        scheduledAt: m.scheduledAt,
        stadiumId: stadium.id,
        snapshot: { schemaVersion: 1, homeClub: m.homeClub, awayClub: m.awayClub, stadium },
      },
    };
    const createdDigest = savedContentDigest({
      action: 'ALLOCATE',
      reason: otherReason,
      supportingBasis: null,
      items: [itemInput(item)],
    });
    const editedVersion = {
      id: otherVersionId,
      revision: '2',
      versionNumber: 1,
      state: 'DRAFT',
      action: 'ALLOCATE',
      reason: 'Chỉnh sửa khác trên tab khác.',
      supportingBasis: null,
      preparedBy: id(actor === 'officer' ? 9 : 10),
      preparedByPerson: person,
      contributors: [person],
      editorIds: [id(actor === 'officer' ? 9 : 10)],
      predecessorVersionId: null,
      submittedAt: null,
      decidedAt: null,
      decisionReason: null,
      noPlayEvidence: [],
      reviewedContentDigest: 'd'.repeat(64),
      currentBasisDigest: 'b'.repeat(64),
      items: [item],
      capabilities: {
        canEdit: true,
        canSubmit: true,
        canWithdraw: false,
        canApprove: false,
        canCreateSuccessor: false,
      },
    };
    extraCases.push({
      id: otherCaseId,
      detail: {
        id: otherCaseId,
        seasonId,
        revision: '2',
        currentDraftVersionId: otherVersionId,
        currentAcceptedVersionId: null,
        versions: [editedVersion],
        version: editedVersion,
        competingMatchIds: [],
      },
      history: [
        {
          id: id(904),
          objectId: otherCaseId,
          actorId: id(actor === 'officer' ? 9 : 10),
          actorName: 'Nhân viên thử nghiệm',
          actionCode: 'SCHEDULE_CHANGE_CREATED',
          occurredAt: '2026-12-05T03:15:00.000Z',
          outcome: 'SUCCESS',
          reason: otherReason,
          before: null,
          after: {
            state: 'DRAFT',
            revision: '1',
            versionId: otherVersionId,
            reason: otherReason,
            supportingBasis: null,
            contentDigest: createdDigest,
            commandKey: id(999),
          },
        },
      ],
    });
  }
  const envelope = (data: unknown, meta?: unknown) =>
    Response.json({ data, meta, requestId: 'adjustment-test' });
  const failure = (status: number) =>
    Response.json(
      {
        error: {
          code:
            options.failureCode ??
            (status === 409
              ? 'BASIS_CHANGED'
              : status === 401
                ? 'AUTH_REQUIRED'
                : status === 403
                  ? 'ACCESS_DENIED'
                  : 'VALIDATION_FAILED'),
        },
        requestId: 'adjustment-test',
      },
      { status },
    );
  const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'https://whistle.test'),
      path = url.pathname.replace('/api/v1', '');
    const method = init?.method ?? 'GET';
    if (path === '/auth/session')
      return envelope({
        id: id(actor === 'officer' ? 9 : 10),
        personnelCode: 'NV018',
        fullName: 'Nguyễn Hoàng Nam',
        username: 'adjustment',
        changeRequired: false,
        systemRoles: [],
        seasonRoles: [{ seasonId, roleCode: 'SCHEDULING_OFFICER' }],
      });
    if (path === '/auth/csrf') return envelope({ csrfToken: 'a'.repeat(43) });
    if (path === '/schedule-seasons')
      return envelope(
        [
          {
            id: seasonId,
            code: 'EPL-2099',
            name: 'Ngoại hạng Anh 2099',
            state: 'OPEN',
            capabilities: {
              canPrepare: false,
              canReviewInitial: false,
              canPrepareChanges: officer,
            },
          },
        ],
        { page: 1, pageSize: 100, total: 1 },
      );
    if (path.endsWith('/schedule-versions'))
      return envelope([], { page: 1, pageSize: 20, total: 0 });
    if (path === '/stadiums' && options.failVenues) return failure(503);
    if (path === '/stadiums')
      return envelope({ items: [stadium] }, { page: 1, pageSize: 100, total: 1 });
    if (path.endsWith('/schedule')) {
      const page = Number(url.searchParams.get('page') ?? 1),
        pageSize = Number(url.searchParams.get('pageSize') ?? 20);
      return envelope(matches.slice((page - 1) * pageSize, page * pageSize), {
        page,
        pageSize,
        total: matches.length,
      });
    }
    if (path.endsWith('/schedule-adjustment-requests') && method === 'GET') {
      if (options.denyRequests) return failure(403);
      const baseList = options.create
        ? []
        : [
            {
              id: requestId,
              revision,
              createdAt: '2026-12-05T02:00:00.000Z',
              currentDraftVersionId: versionId,
              currentAcceptedVersionId: null,
              version: { id: versionId, revision, state, action: 'ALLOCATE', reason },
            },
          ];
      const allCases = [
        ...baseList,
        ...extraCases.map((c) => ({
          id: c.id,
          revision: '2',
          createdAt: '2026-12-05T02:05:00.000Z',
          currentDraftVersionId: (c.detail.currentDraftVersionId as string) ?? null,
          currentAcceptedVersionId: null,
          version: c.detail.version,
        })),
      ];
      return options.denied
        ? failure(403)
        : envelope(allCases, {
            page: 1,
            pageSize: Number(url.searchParams.get('pageSize') ?? 20),
            total: allCases.length,
          });
    }
    if (path.endsWith('/validate'))
      return envelope({
        versionId: options.badValidation ? id(999) : currentVersionId,
        revision,
        currentBasisDigest: (options.basisDrift ? 'c' : 'b').repeat(64),
        totalFixtures: savedItems.length,
        errorCount: options.lastFinding ? 1 : 0,
        warningCount: options.outsideAll ? savedItems.length : options.outside ? 1 : 0,
        isComplete: true,
        isValid: !options.lastFinding,
        generalFindings: options.basisDrift
          ? [
              {
                code: 'BASIS_CHANGED',
                severity: 'ERROR',
                message: 'Cơ sở trận đấu đã thay đổi sau khi mở.',
              },
            ]
          : [],
        fixtures: (options.incomplete ? savedItems.slice(0, 1) : savedItems).map((i, n) => ({
          id: i.id,
          label: i.label,
          roundNumber: i.roundNumber,
          scheduledAt: i.proposedAt,
          findings:
            options.lastFinding && n === savedItems.length - 1
              ? [
                  {
                    code: 'RESOURCE_CONFLICT',
                    field: 'stadiumId',
                    severity: 'ERROR',
                    message: 'Sân đang được sử dụng.',
                  },
                ]
              : options.outsideAll || (options.outside && n === 0)
                ? [
                    {
                      code: 'OUTSIDE_SEASON',
                      field: 'scheduledAt',
                      severity: 'WARNING',
                      message: 'Trận nằm ngoài thời gian mùa giải.',
                    },
                  ]
                : [],
        })),
      });
    if (path.endsWith('/history')) {
      const extra = extraCases.find(
        (c) => path === `/schedule-adjustment-requests/${c.id}/history`,
      );
      const events = extra ? extra.history : history;
      return envelope(events, {
        page: 1,
        pageSize: Number(url.searchParams.get('pageSize') ?? 20),
        total: events.length,
      });
    }
    if (method !== 'GET') {
      const body = JSON.parse(String(init?.body));
      const key = new Headers(init?.headers).get('Idempotency-Key');
      commands.push({ path, body, key });
      if (options.unknownBeforeWrite && commands.length === 1) throw new TypeError('Not delivered');
      if (
        key &&
        (path.endsWith('/draft') ||
          path.endsWith('/schedule-adjustment-requests') ||
          path.endsWith('/versions'))
      ) {
        const stored = receipts.get(key);
        if (stored) {
          if (stored.path !== path || stored.body !== JSON.stringify(body))
            return Response.json(
              { error: { code: 'IDEMPOTENCY_KEY_REUSED' }, requestId: 'adjustment-test' },
              { status: 409 },
            );
          return envelope(stored.data);
        }
      }
      if (options.fail) return failure(options.fail);
      const priorState = state,
        priorRevision = revision;
      const priorReason = reason,
        priorSupportingBasis = supportingBasis,
        priorDigest = savedContentDigest({
          action: 'ALLOCATE',
          reason: priorReason,
          supportingBasis: priorSupportingBasis || null,
          items: savedItems.map(itemInput),
        });
      if (path.endsWith('/draft')) {
        reason = body.reason;
        supportingBasis = body.supportingBasis;
        savedItems = body.items.map((i: (typeof savedItems)[number]) => ({
          ...savedItems.find((s) => s.matchId === i.matchId),
          ...i,
        }));
      } else if (path.endsWith('/schedule-adjustment-requests')) {
        options.create = false;
        state = 'DRAFT';
        versionNumber = 1;
        revision = '0';
        savedItems = body.items.map((i: (typeof savedItems)[number], n: number) => ({
          ...i,
          id: id(400 + n),
          label: `Vòng ${matches.find((m) => m.id === i.matchId)!.roundNumber}: Manchester United – Chelsea`,
          roundNumber: matches.find((m) => m.id === i.matchId)!.roundNumber,
          current: matches.find((m) => m.id === i.matchId),
          proposedStadium: stadium,
          before: {
            scheduledAt: matches.find((m) => m.id === i.matchId)!.scheduledAt,
            stadiumId: stadium.id,
            snapshot: { homeClub: matches[0].homeClub, awayClub: matches[0].awayClub, stadium },
          },
        }));
        reason = body.reason;
        supportingBasis = body.supportingBasis ?? '';
      } else if (path.endsWith('/versions')) {
        predecessor = {
          ...version(),
          capabilities: {
            canEdit: false,
            canSubmit: false,
            canWithdraw: false,
            canApprove: false,
            canCreateSuccessor: false,
          },
        };
        state = 'DRAFT';
        currentVersionId = id(4);
        predecessorVersionId = versionId;
        versionNumber = 3;
        revision = '0';
        reason = body.reason;
        supportingBasis = body.supportingBasis ?? '';
        savedItems = body.items.map((item: (typeof savedItems)[number], n: number) => {
          const match = matches.find((m) => m.id === item.matchId)!;
          return {
            ...savedItems.find((saved) => saved.matchId === item.matchId),
            ...item,
            id: id(500 + n),
            current: match,
            before: {
              scheduledAt: match.scheduledAt,
              stadiumId: match.stadium.id,
              snapshot: {
                schemaVersion: 1,
                homeClub: match.homeClub,
                awayClub: match.awayClub,
                stadium: match.stadium,
              },
            },
          };
        });
      } else
        state = path.endsWith('/approve')
          ? 'APPROVED'
          : path.endsWith('/submit')
            ? 'PENDING'
            : path.endsWith('/return')
              ? 'RETURNED'
              : path.endsWith('/withdraw')
                ? 'WITHDRAWN'
                : 'REJECTED';
      if (!applied || !options.unknown) revision = String(Number(revision) + 1);
      applied = true;
      const code = path.endsWith('/submit')
        ? 'SUBMITTED'
        : path.endsWith('/return')
          ? 'RETURNED'
          : path.endsWith('/reject')
            ? 'REJECTED'
            : path.endsWith('/withdraw')
              ? 'WITHDRAWN'
              : path.endsWith('/approve')
                ? 'APPROVED'
                : path.endsWith('/schedule-adjustment-requests')
                  ? 'CREATED'
                  : path.endsWith('/versions')
                    ? 'COPIED'
                    : 'EDITED';
      const afterDigest = ['CREATED', 'COPIED', 'EDITED'].includes(code)
        ? savedContentDigest({
            action: 'ALLOCATE',
            reason,
            supportingBasis: supportingBasis || null,
            items: savedItems.map(itemInput),
          })
        : undefined;
      history.push({
        id: id(800 + history.length),
        objectId: requestId,
        actorId: id(actor === 'officer' ? 9 : 10),
        actorName: 'Nhân viên thử nghiệm',
        actionCode: `SCHEDULE_CHANGE_${code}`,
        occurredAt: '2026-12-05T03:15:00.000Z',
        outcome: 'SUCCESS',
        reason: body.reason ?? null,
        before: {
          state: priorState,
          revision: priorRevision,
          versionId,
          ...(code === 'EDITED'
            ? {
                reason: priorReason,
                supportingBasis: priorSupportingBasis || null,
                contentDigest: priorDigest,
              }
            : {}),
        },
        after: {
          state,
          revision,
          versionId: currentVersionId,
          ...(afterDigest
            ? {
                reason,
                supportingBasis: supportingBasis || null,
                contentDigest: afterDigest,
                ...(key ? { commandKey: key.toLowerCase() } : {}),
              }
            : {}),
        },
      });
      const responseData = { id: requestId, revision, relatedId: currentVersionId };
      if (
        key &&
        (path.endsWith('/draft') ||
          path.endsWith('/schedule-adjustment-requests') ||
          path.endsWith('/versions'))
      )
        receipts.set(key, { path, body: JSON.stringify(body), data: responseData });
      if (options.laterDraftEdit && code === 'EDITED') {
        const committedRev = revision;
        const committedReason = reason;
        const committedBasis = supportingBasis;
        revision = String(Number(revision) + 1);
        reason = 'Chỉnh sửa sau đó của nhân viên khác.';
        supportingBasis = 'Căn cứ cập nhật ở lần lưu tiếp theo.';
        savedItems = savedItems.map((item, idx) =>
          idx === 0 ? { ...item, proposedAt: '2099-01-05T13:00:00.000Z' } : item,
        );
        history.push({
          id: id(800 + history.length),
          objectId: requestId,
          actorId: id(11),
          actorName: 'Nhân viên lịch khác',
          actionCode: 'SCHEDULE_CHANGE_EDITED',
          occurredAt: '2026-12-05T03:16:00.000Z',
          outcome: 'SUCCESS',
          reason,
          before: {
            state,
            revision: committedRev,
            versionId: currentVersionId,
            reason: committedReason,
            supportingBasis: committedBasis || null,
            contentDigest: afterDigest,
          },
          after: {
            state,
            revision,
            versionId: currentVersionId,
            reason,
            supportingBasis: supportingBasis || null,
            contentDigest: savedContentDigest({
              action: 'ALLOCATE',
              reason,
              supportingBasis: supportingBasis || null,
              items: savedItems.map(itemInput),
            }),
          },
        });
      }
      if (options.unknown) throw new TypeError('Lost response');
      return envelope(responseData);
    }
    const extraDetail = extraCases.find((c) => path === `/schedule-adjustment-requests/${c.id}`);
    if (extraDetail) return envelope(extraDetail.detail);
    if (path === `/schedule-adjustment-requests/${requestId}`) {
      if (options.denied || (applied && options.forbiddenRefresh)) return failure(403);
      if (applied && options.failRefresh) return failure(503);
      if (holdNextDetail) {
        const snapshot = detail();
        const held = holdNextDetail;
        holdNextDetail = undefined;
        await held;
        return envelope(snapshot);
      }
      if (applied && options.holdRefresh) {
        refreshReads += 1;
        await new Promise<void>((resolve) => {
          releaseRefresh = resolve;
        });
      }
      if (applied && options.staleDetailOnce && !staleReturned) {
        staleReturned = true;
        const stale = detail(),
          v = { ...stale.version, revision: '2', reason: 'Điều chỉnh lịch tổ chức.' };
        return envelope({ ...stale, revision: '2', version: v, versions: [v] });
      }
      if (options.draftDrift && commands.length) {
        const before = detail(),
          v = before.version;
        const changed = {
          ...v,
          revision: '3',
          supportingBasis: 'Căn cứ mới của người sửa khác.',
          items: [
            {
              ...v.items[0],
              proposedAt: '2099-01-04T13:00:00.000Z',
              proposedStadium: { id: id(600), code: 'WEM', name: 'Wembley Stadium' },
            },
            {
              ...v.items[0],
              id: id(777),
              matchId: matches[1].id,
              label: 'Vòng 2: Manchester United – Chelsea',
              current: matches[1],
            },
          ],
        };
        return envelope({ ...before, version: changed, versions: [changed] });
      }
      return envelope(detail());
    }
    return failure(404);
  });
  vi.stubGlobal('fetch', fetcher);
  const router = createMemoryRouter([{ path: '*', element: <App /> }], {
    initialEntries: [`/workspace/seasons/${seasonId}/schedules`],
  });
  render(
    <ConfigProvider theme={{ token: { motion: false } }}>
      <RouterProvider router={router} />
    </ConfigProvider>,
  );
  return {
    commands,
    options,
    router,
    matches,
    detail,
    setState: (next: string) => {
      state = next;
      revision = String(Number(revision) + 1);
    },
    fetcher,
    history,
    seedOtherTabCreate,
    holdNextDetail: () => {
      let release!: () => void;
      holdNextDetail = new Promise<void>((resolve) => {
        release = resolve;
      });
      return release;
    },
    getRefreshReads: () => refreshReads,
    releaseRefresh: () => releaseRefresh?.(),
  };
}
