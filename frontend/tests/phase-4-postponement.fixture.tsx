import { createHash } from 'node:crypto';
import { render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { ConfigProvider } from 'antd';
import { vi } from 'vitest';
import { App } from '../src/app/App';
import { savedContentDigest } from '../src/features/scheduling/schedule-change-model';

export const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
export const seasonId = id(1),
  requestId = id(2),
  versionId = id(3);

export function postponementFixture(
  options: {
    actor?: 'officer' | 'otherOfficer' | 'delegate' | 'editor' | 'reader';
    initialPostponed?: boolean;
    overdue?: boolean;
    unknownBeforeWrite?: boolean;
    discontinuedVenue?: boolean;
    historyStatus?: number;
  } = {},
) {
  let actor = options.actor ?? 'officer';
  const isOfficer = () => actor === 'officer' || actor === 'otherOfficer';
  const otf = { id: id(20), code: 'OTF', name: 'Old Trafford', discontinuedAt: null };
  const emi = {
    id: id(21),
    code: 'EMI',
    name: 'Emirates Stadium',
    discontinuedAt: options.discontinuedVenue ? '2026-12-01T00:00:00.000Z' : null,
  };
  const stadiums = [otf, emi];

  type MatchRow = {
    id: string;
    revision: string;
    scheduleRevisionId: string;
    roundNumber: number;
    state: 'NOT_STARTED' | 'POSTPONED';
    allocationState: 'ALLOCATED' | 'RELEASED';
    scheduledAt: string | null;
    homeClub: { id: string; name: string; abbreviation: string };
    awayClub: { id: string; name: string; abbreviation: string };
    stadium: { id: string; code: string; name: string } | null;
  };

  const matches: MatchRow[] = [
    {
      id: id(101),
      revision: '1',
      scheduleRevisionId: id(201),
      roundNumber: 1,
      state: options.initialPostponed ? 'POSTPONED' : 'NOT_STARTED',
      allocationState: options.initialPostponed ? 'RELEASED' : 'ALLOCATED',
      scheduledAt: options.overdue ? '2020-01-01T13:00:00.000Z' : '2099-01-01T13:00:00.000Z',
      homeClub: { id: id(30), name: 'Manchester United', abbreviation: 'MUN' },
      awayClub: { id: id(31), name: 'Chelsea', abbreviation: 'CHE' },
      stadium: { id: emi.id, code: emi.code, name: emi.name },
    },
    {
      id: id(102),
      revision: '1',
      scheduleRevisionId: id(202),
      roundNumber: 2,
      state: 'NOT_STARTED',
      allocationState: 'ALLOCATED',
      scheduledAt: '2099-01-08T13:00:00.000Z',
      homeClub: { id: id(32), name: 'Arsenal', abbreviation: 'ARS' },
      awayClub: { id: id(33), name: 'Liverpool', abbreviation: 'LIV' },
      stadium: { id: otf.id, code: otf.code, name: otf.name },
    },
  ];

  type StoredVersion = {
    id: string;
    revision: string;
    versionNumber: number;
    state: string;
    action: 'ALLOCATE' | 'POSTPONE';
    reason: string;
    supportingBasis: string | null;
    preparedBy: string;
    editorIds: string[];
    predecessorVersionId: string | null;
    submittedAt: string | null;
    decidedAt: string | null;
    decisionReason: string | null;
    noPlayEvidence: {
      matchId: string;
      summary: string;
      reference: string | null;
      checkedAt: string;
      approverId: string;
    }[];
    items: {
      id: string;
      matchId: string;
      expectedMatchRevision: string;
      expectedScheduleRevisionId: string;
      proposedAt: string | null;
      proposedStadiumId: string | null;
      proposedStadium: { id: string; code: string; name: string } | null;
      before: {
        scheduledAt: string | null;
        stadiumId: string | null;
        allocationState: string;
        snapshot: {
          homeClub: { id: string; name: string; abbreviation: string };
          awayClub: { id: string; name: string; abbreviation: string };
          stadium: { id: string; code: string; name: string } | null;
        };
      };
    }[];
  };

  let activeCaseId: string | null = null;
  let currentDraftVersionId: string | null = null;
  let currentAcceptedVersionId: string | null = null;
  const caseRevision = '1';
  const versions: StoredVersion[] = [];
  const history: Record<string, unknown>[] = [];
  const commands: { path: string; body: Record<string, unknown>; key: string | null }[] = [];
  let failUnknownOnce = !!options.unknownBeforeWrite;
  let forceConflictOnce = false;

  const person = { id: id(9), fullName: 'Trần Khánh Linh', personnelCode: 'NV031' };
  const envelope = (data: unknown, meta?: Record<string, unknown>) =>
    new Response(JSON.stringify({ data, meta, requestId: 'req-p4' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  const fail = (status: number, code: string, message: string) =>
    new Response(JSON.stringify({ error: { code, message } }), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });

  const projectVersion = (v: StoredVersion) => ({
    id: v.id,
    revision: v.revision,
    versionNumber: v.versionNumber,
    state: v.state,
    action: v.action,
    reason: v.reason,
    supportingBasis: v.supportingBasis,
    preparedBy: v.preparedBy,
    preparedByPerson: person,
    contributors: [person],
    editorIds: v.editorIds,
    predecessorVersionId: v.predecessorVersionId,
    submittedAt: v.submittedAt,
    decidedAt: v.decidedAt,
    decisionReason: v.decisionReason,
    noPlayEvidence: v.noPlayEvidence,
    reviewedContentDigest: savedContentDigest({
      action: v.action,
      reason: v.reason,
      supportingBasis: v.supportingBasis,
      items: v.items,
    }),
    currentBasisDigest: 'c'.repeat(64),
    items: v.items.map((item) => {
      const m = matches.find((row) => row.id === item.matchId)!;
      return {
        ...item,
        label: `Vòng ${m.roundNumber}: ${m.homeClub.name} – ${m.awayClub.name}`,
        roundNumber: m.roundNumber,
        current: { ...m },
      };
    }),
    capabilities: {
      canEdit: v.state === 'DRAFT' && isOfficer(),
      canSubmit: v.state === 'DRAFT' && isOfficer(),
      canWithdraw: v.state === 'PENDING' && actor === 'officer',
      canApprove: v.state === 'PENDING' && actor === 'delegate',
      canCreateSuccessor:
        !currentDraftVersionId &&
        !currentAcceptedVersionId &&
        v.id === versions.at(-1)?.id &&
        ['RETURNED', 'WITHDRAWN', 'REJECTED'].includes(v.state) &&
        isOfficer(),
    },
  });

  const detail = () => ({
    id: activeCaseId!,
    seasonId,
    revision: caseRevision,
    currentDraftVersionId,
    currentAcceptedVersionId,
    versions: versions.map(projectVersion),
    version: projectVersion(versions.at(-1)!),
    competingMatchIds: [],
  });

  const validateVersion = (v: StoredVersion) => {
    const fixtures = v.items.map((item) => {
      const m = matches.find((row) => row.id === item.matchId)!;
      const findings: { field: string; code: string; message: string; severity: 'ERROR' }[] = [];
      if (
        m.scheduleRevisionId !== item.expectedScheduleRevisionId ||
        m.revision !== item.expectedMatchRevision
      ) {
        findings.push({
          field: 'basis',
          code: 'BASIS_CHANGED',
          message: 'Lịch hiện tại đã thay đổi; cần lập phiên bản mới.',
          severity: 'ERROR',
        });
      }
      if (v.action === 'POSTPONE') {
        if (m.state !== 'NOT_STARTED' || m.allocationState !== 'ALLOCATED') {
          findings.push({
            field: 'state',
            code: 'STATE_CONFLICT',
            message: 'Chỉ được hoãn trận chưa thi đấu đang có lịch phân bổ.',
            severity: 'ERROR',
          });
        }
      } else {
        const s = stadiums.find((st) => st.id === item.proposedStadiumId);
        if (
          s?.discontinuedAt &&
          (m.allocationState !== 'ALLOCATED' || m.stadium?.id !== item.proposedStadiumId)
        ) {
          findings.push({
            field: 'proposedStadiumId',
            code: 'MASTER_DISCONTINUED',
            message: 'Sân đã ngừng sử dụng cho phân bổ mới.',
            severity: 'ERROR',
          });
        }
      }
      return {
        id: item.id,
        label: `Vòng ${m.roundNumber}: ${m.homeClub.name} – ${m.awayClub.name}`,
        roundNumber: m.roundNumber,
        scheduledAt: v.action === 'POSTPONE' ? null : item.proposedAt,
        findings,
      };
    });
    const errorCount = fixtures.reduce((sum, f) => sum + f.findings.length, 0);
    return {
      versionId: v.id,
      revision: v.revision,
      currentBasisDigest: 'c'.repeat(64),
      totalFixtures: fixtures.length,
      errorCount,
      warningCount: 0,
      isComplete: true,
      isValid: errorCount === 0,
      generalFindings: [],
      fixtures,
    };
  };

  function seedCase(seed: {
    action: 'ALLOCATE' | 'POSTPONE';
    state: string;
    matchIndex?: number;
    reason?: string;
    proposedAt?: string | null;
    proposedStadiumId?: string | null;
  }) {
    const m = matches[seed.matchIndex ?? 0];
    const s = seed.proposedStadiumId
      ? (stadiums.find((st) => st.id === seed.proposedStadiumId) ?? null)
      : null;
    activeCaseId = requestId;
    const vId = versionId;
    currentDraftVersionId = ['DRAFT', 'PENDING'].includes(seed.state) ? vId : null;
    currentAcceptedVersionId = seed.state === 'APPROVED' ? vId : null;
    versions.length = 0;
    versions.push({
      id: vId,
      revision: '1',
      versionNumber: 1,
      state: seed.state,
      action: seed.action,
      reason:
        seed.reason ?? (seed.action === 'POSTPONE' ? 'Hoãn do thời tiết xấu' : 'Xếp lịch lại'),
      supportingBasis: 'Công văn ban tổ chức',
      preparedBy: id(9),
      editorIds: [id(9)],
      predecessorVersionId: null,
      submittedAt: seed.state === 'DRAFT' ? null : '2026-12-06T02:00:00.000Z',
      decidedAt: seed.state === 'APPROVED' ? '2026-12-06T03:00:00.000Z' : null,
      decisionReason: null,
      noPlayEvidence: [],
      items: [
        {
          id: id(401),
          matchId: m.id,
          expectedMatchRevision: m.revision,
          expectedScheduleRevisionId: m.scheduleRevisionId,
          proposedAt: seed.action === 'POSTPONE' ? null : (seed.proposedAt ?? null),
          proposedStadiumId: seed.action === 'POSTPONE' ? null : (seed.proposedStadiumId ?? null),
          proposedStadium: s ? { id: s.id, code: s.code, name: s.name } : null,
          before: {
            scheduledAt: m.scheduledAt,
            stadiumId: m.stadium?.id ?? null,
            allocationState: m.allocationState,
            snapshot: { homeClub: m.homeClub, awayClub: m.awayClub, stadium: m.stadium },
          },
        },
      ],
    });
  }

  const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'https://localhost');
    const path = url.pathname.replace(/^\/api\/v1/, '');
    const method = init?.method ?? 'GET';
    if (path === '/auth/session') {
      return envelope({
        id: id(actor === 'officer' ? 9 : actor === 'otherOfficer' ? 11 : 10),
        username: actor,
        fullName: actor === 'delegate' ? 'Người duyệt ủy quyền' : 'Trần Khánh Linh',
        personnelCode: 'NV031',
        changeRequired: false,
        systemRoles: [],
        seasonManagerIds: actor === 'delegate' ? [seasonId] : [],
        seasonRoles: [
          {
            seasonId,
            roleCode: actor === 'delegate' ? 'SEASON_MANAGER' : 'SCHEDULING_OFFICER',
          },
        ],
      });
    }
    if (path === '/auth/csrf') return envelope({ csrfToken: 'a'.repeat(43) });
    if (path === '/schedule-seasons') {
      return envelope(
        [
          {
            id: seasonId,
            code: 'EPL-2026',
            name: 'Ngoại hạng Anh 2026',
            state: 'OPEN',
            capabilities: {
              canPrepare: isOfficer(),
              canReviewInitial: actor === 'delegate',
              canPrepareChanges: isOfficer(),
            },
          },
        ],
        { page: 1, pageSize: 100, total: 1 },
      );
    }
    if (path === `/seasons/${seasonId}/schedule-versions`)
      return envelope([], { page: 1, pageSize: 20, total: 0 });
    if (path === `/seasons/${seasonId}/schedule`)
      return envelope(matches, { page: 1, pageSize: 100, total: matches.length });
    if (path === '/stadiums')
      return envelope({ items: stadiums }, { page: 1, pageSize: 100, total: stadiums.length });
    if (path === `/seasons/${seasonId}/schedule-adjustment-requests` && method === 'GET') {
      const pageSize = Number(url.searchParams.get('pageSize') ?? 20);
      const list = activeCaseId
        ? [
            {
              id: activeCaseId,
              createdAt: '2026-12-06T02:00:00.000Z',
              version: {
                id: versions.at(-1)!.id,
                revision: versions.at(-1)!.revision,
                state: versions.at(-1)!.state,
                action: versions.at(-1)!.action,
                reason: versions.at(-1)!.reason,
              },
            },
          ]
        : [];
      return envelope(list, { page: 1, pageSize, total: list.length });
    }
    if (
      activeCaseId &&
      path === `/schedule-adjustment-requests/${activeCaseId}` &&
      method === 'GET'
    )
      return envelope(detail());
    if (activeCaseId && path === `/schedule-adjustment-requests/${activeCaseId}/history`) {
      if (options.historyStatus === 403)
        return fail(403, 'FORBIDDEN', 'Không có quyền đọc lịch sử.');
      if (options.historyStatus === 404) return fail(404, 'NOT_FOUND', 'Không tìm thấy lịch sử.');
      const page = Math.max(1, Number(url.searchParams.get('page') ?? 1));
      const pageSize = Number(url.searchParams.get('pageSize') ?? 20);
      const start = (page - 1) * pageSize;
      return envelope(history.slice(start, start + pageSize), {
        page,
        pageSize,
        total: history.length,
      });
    }

    if (method !== 'GET') {
      const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      const key =
        (init?.headers as Record<string, string> | undefined)?.['Idempotency-Key'] ?? null;
      commands.push({ path, body, key });
      if (failUnknownOnce) {
        failUnknownOnce = false;
        throw new TypeError('network interrupted');
      }
      if (forceConflictOnce) {
        forceConflictOnce = false;
        return fail(409, 'REVISION_CONFLICT', 'Dữ liệu đã thay đổi trên hệ thống.');
      }

      if (path === `/seasons/${seasonId}/schedule-adjustment-requests` && method === 'POST') {
        const reqItems = (body.items as Record<string, unknown>[]) ?? [];
        const action = body.action as 'ALLOCATE' | 'POSTPONE';
        if (
          action === 'POSTPONE' &&
          reqItems.some((i) => i.proposedAt !== undefined || i.proposedStadiumId !== undefined)
        ) {
          return fail(400, 'INVALID_INPUT', 'Đề nghị hoãn không được gửi giờ/sân thay thế.');
        }
        activeCaseId = requestId;
        currentDraftVersionId = versionId;
        currentAcceptedVersionId = null;
        const created: StoredVersion = {
          id: versionId,
          revision: '1',
          versionNumber: 1,
          state: 'DRAFT',
          action,
          reason: String(body.reason),
          supportingBasis: (body.supportingBasis as string | null) ?? null,
          preparedBy: id(9),
          editorIds: [id(9)],
          predecessorVersionId: null,
          submittedAt: null,
          decidedAt: null,
          decisionReason: null,
          noPlayEvidence: [],
          items: reqItems.map((raw, idx) => {
            const m = matches.find((row) => row.id === raw.matchId)!;
            const st = raw.proposedStadiumId
              ? (stadiums.find((x) => x.id === raw.proposedStadiumId) ?? null)
              : null;
            return {
              id: id(400 + idx),
              matchId: m.id,
              expectedMatchRevision: String(raw.expectedMatchRevision),
              expectedScheduleRevisionId: String(raw.expectedScheduleRevisionId),
              proposedAt: (raw.proposedAt as string | null) ?? null,
              proposedStadiumId: (raw.proposedStadiumId as string | null) ?? null,
              proposedStadium: st ? { id: st.id, code: st.code, name: st.name } : null,
              before: {
                scheduledAt: m.scheduledAt,
                stadiumId: m.stadium?.id ?? null,
                allocationState: m.allocationState,
                snapshot: { homeClub: m.homeClub, awayClub: m.awayClub, stadium: m.stadium },
              },
            };
          }),
        };
        versions.length = 0;
        versions.push(created);
        history.unshift({
          id: id(800 + history.length),
          objectId: activeCaseId,
          actorId: id(9),
          actorName: 'Trần Khánh Linh',
          actionCode: 'SCHEDULE_CHANGE_CREATED',
          occurredAt: '2026-12-06T02:00:00.000Z',
          outcome: 'SUCCESS',
          reason: created.reason,
          before: null,
          after: {
            versionId: created.id,
            state: 'DRAFT',
            revision: '1',
            reason: created.reason,
            supportingBasis: created.supportingBasis,
            contentDigest: savedContentDigest({
              action: created.action,
              reason: created.reason,
              supportingBasis: created.supportingBasis,
              items: created.items,
            }),
            ...(key ? { commandKey: key } : {}),
          },
        });
        return new Response(
          JSON.stringify({
            data: { id: activeCaseId, revision: '1', relatedId: created.id },
            requestId: 'req-create',
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        );
      }

      const current = versions.at(-1)!;
      if (path.endsWith('/draft') && method === 'PATCH') {
        const reqItems = (body.items as Record<string, unknown>[]) ?? [];
        if (
          current.action === 'POSTPONE' &&
          reqItems.some((i) => i.proposedAt !== undefined || i.proposedStadiumId !== undefined)
        ) {
          return fail(400, 'INVALID_INPUT', 'Đề nghị hoãn không được gửi giờ/sân thay thế.');
        }
        const prevDigest = savedContentDigest({
          action: current.action,
          reason: current.reason,
          supportingBasis: current.supportingBasis,
          items: current.items,
        });
        const prevRev = current.revision;
        current.reason = String(body.reason);
        current.supportingBasis = (body.supportingBasis as string | null) ?? null;
        current.revision = String(Number(current.revision) + 1);
        current.items = reqItems.map((raw, idx) => {
          const m = matches.find((row) => row.id === raw.matchId)!;
          const st = raw.proposedStadiumId
            ? (stadiums.find((x) => x.id === raw.proposedStadiumId) ?? null)
            : null;
          return {
            id: current.items[idx]?.id ?? id(400 + idx),
            matchId: m.id,
            expectedMatchRevision: String(raw.expectedMatchRevision),
            expectedScheduleRevisionId: String(raw.expectedScheduleRevisionId),
            proposedAt: (raw.proposedAt as string | null) ?? null,
            proposedStadiumId: (raw.proposedStadiumId as string | null) ?? null,
            proposedStadium: st ? { id: st.id, code: st.code, name: st.name } : null,
            before: {
              scheduledAt: m.scheduledAt,
              stadiumId: m.stadium?.id ?? null,
              allocationState: m.allocationState,
              snapshot: { homeClub: m.homeClub, awayClub: m.awayClub, stadium: m.stadium },
            },
          };
        });
        history.unshift({
          id: id(800 + history.length),
          objectId: activeCaseId,
          actorId: id(9),
          actorName: 'Trần Khánh Linh',
          actionCode: 'SCHEDULE_CHANGE_EDITED',
          occurredAt: '2026-12-06T02:05:00.000Z',
          outcome: 'SUCCESS',
          reason: current.reason,
          before: {
            versionId: current.id,
            state: 'DRAFT',
            revision: prevRev,
            contentDigest: prevDigest,
          },
          after: {
            versionId: current.id,
            state: 'DRAFT',
            revision: current.revision,
            reason: current.reason,
            supportingBasis: current.supportingBasis,
            contentDigest: savedContentDigest({
              action: current.action,
              reason: current.reason,
              supportingBasis: current.supportingBasis,
              items: current.items,
            }),
            ...(key ? { commandKey: key } : {}),
          },
        });
        return envelope({ id: activeCaseId, revision: current.revision, relatedId: current.id });
      }

      if (path.endsWith('/versions') && method === 'POST') {
        const reqItems = (body.items as Record<string, unknown>[]) ?? [];
        const nextNum = current.versionNumber + 1;
        const nextVer: StoredVersion = {
          id: id(500 + nextNum),
          revision: '1',
          versionNumber: nextNum,
          state: 'DRAFT',
          action: body.action as 'ALLOCATE' | 'POSTPONE',
          reason: String(body.reason),
          supportingBasis: (body.supportingBasis as string | null) ?? null,
          preparedBy: id(9),
          editorIds: [id(9)],
          predecessorVersionId: current.id,
          submittedAt: null,
          decidedAt: null,
          decisionReason: null,
          noPlayEvidence: [],
          items: reqItems.map((raw, idx) => {
            const m = matches.find((row) => row.id === raw.matchId)!;
            const st = raw.proposedStadiumId
              ? (stadiums.find((x) => x.id === raw.proposedStadiumId) ?? null)
              : null;
            return {
              id: id(450 + idx),
              matchId: m.id,
              expectedMatchRevision: String(raw.expectedMatchRevision),
              expectedScheduleRevisionId: String(raw.expectedScheduleRevisionId),
              proposedAt: (raw.proposedAt as string | null) ?? null,
              proposedStadiumId: (raw.proposedStadiumId as string | null) ?? null,
              proposedStadium: st ? { id: st.id, code: st.code, name: st.name } : null,
              before: {
                scheduledAt: m.scheduledAt,
                stadiumId: m.stadium?.id ?? null,
                allocationState: m.allocationState,
                snapshot: { homeClub: m.homeClub, awayClub: m.awayClub, stadium: m.stadium },
              },
            };
          }),
        };
        currentDraftVersionId = nextVer.id;
        versions.push(nextVer);
        return new Response(
          JSON.stringify({
            data: { id: activeCaseId, revision: '1', relatedId: nextVer.id },
            requestId: 'req-copy',
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        );
      }

      if (path.endsWith('/validate')) return envelope(validateVersion(current));
      if (path.endsWith('/submit')) {
        const vResult = validateVersion(current);
        if (!vResult.isValid) return fail(409, 'BASIS_CHANGED', 'Đề nghị còn lỗi chưa hợp lệ.');
        const prevRev = current.revision;
        current.state = 'PENDING';
        current.submittedAt = '2026-12-06T02:15:00.000Z';
        current.revision = String(Number(current.revision) + 1);
        history.unshift({
          id: id(800 + history.length),
          objectId: activeCaseId,
          actorId: id(9),
          actorName: 'Trần Khánh Linh',
          actionCode: 'SCHEDULE_CHANGE_SUBMITTED',
          occurredAt: '2026-12-06T02:15:00.000Z',
          outcome: 'SUCCESS',
          reason: current.reason,
          before: { versionId: current.id, state: 'DRAFT', revision: prevRev },
          after: { versionId: current.id, state: 'PENDING', revision: current.revision },
        });
        return envelope({ id: activeCaseId, revision: current.revision, relatedId: current.id });
      }
      if (path.endsWith('/return') || path.endsWith('/reject') || path.endsWith('/withdraw')) {
        const nextState = path.endsWith('/return')
          ? 'RETURNED'
          : path.endsWith('/reject')
            ? 'REJECTED'
            : 'WITHDRAWN';
        current.state = nextState;
        currentDraftVersionId = null;
        current.decisionReason = (body.reason as string) ?? null;
        current.decidedAt = '2026-12-06T02:30:00.000Z';
        current.revision = String(Number(current.revision) + 1);
        return envelope({ id: activeCaseId, revision: current.revision, relatedId: current.id });
      }
      if (path.endsWith('/approve')) {
        const evidence =
          (body.noPlayEvidence as {
            matchId: string;
            summary: string;
            reference?: string;
          }[]) ?? [];
        for (const item of current.items) {
          if (
            item.before.scheduledAt &&
            Date.parse(item.before.scheduledAt) <= Date.now() &&
            !evidence.some((e) => e.matchId === item.matchId && e.summary.trim())
          ) {
            return fail(409, 'BASIS_CHANGED', 'Cần xác nhận hiện tại rằng trận chưa thi đấu.');
          }
        }
        const prevRev = current.revision;
        current.state = 'APPROVED';
        current.decidedAt = '2026-12-06T03:15:00.000Z';
        current.revision = String(Number(current.revision) + 1);
        currentDraftVersionId = null;
        currentAcceptedVersionId = current.id;
        current.noPlayEvidence = evidence.map((e) => ({
          matchId: e.matchId,
          summary: e.summary,
          reference: e.reference ?? null,
          checkedAt: '2026-12-06T03:15:00.000Z',
          approverId: id(10),
        }));
        const allocations = current.items.map((item, idx) => {
          const m = matches.find((row) => row.id === item.matchId)!;
          const oldRevId = m.scheduleRevisionId;
          const oldScheduledAt = m.scheduledAt;
          const oldStadium = m.stadium;
          const oldAlloc = m.allocationState;
          const newRevId = id(700 + idx);
          if (current.action === 'POSTPONE') {
            m.state = 'POSTPONED';
            m.allocationState = 'RELEASED';
            m.revision = String(Number(m.revision) + 1);
            m.scheduleRevisionId = newRevId;
          } else {
            const st = stadiums.find((s) => s.id === item.proposedStadiumId)!;
            m.state = 'NOT_STARTED';
            m.allocationState = 'ALLOCATED';
            m.scheduledAt = item.proposedAt;
            m.stadium = { id: st.id, code: st.code, name: st.name };
            m.revision = String(Number(m.revision) + 1);
            m.scheduleRevisionId = newRevId;
          }
          const ev = current.noPlayEvidence.find((e) => e.matchId === m.id) ?? null;
          return {
            matchId: m.id,
            before: {
              scheduleRevisionId: oldRevId,
              scheduledAt: oldScheduledAt,
              stadiumId: oldStadium?.id ?? null,
              allocationState: oldAlloc,
              officialSnapshot: { homeClub: m.homeClub, awayClub: m.awayClub, stadium: oldStadium },
            },
            after: {
              scheduleRevisionId: newRevId,
              scheduledAt: m.scheduledAt,
              stadiumId: m.stadium?.id ?? null,
              allocationState: m.allocationState,
              officialSnapshot: { homeClub: m.homeClub, awayClub: m.awayClub, stadium: m.stadium },
            },
            noPlayEvidence: ev,
          };
        });
        history.unshift({
          id: id(800 + history.length),
          objectId: activeCaseId,
          actorId: id(10),
          actorName: 'Người duyệt ủy quyền',
          actionCode: 'SCHEDULE_CHANGE_APPROVED',
          occurredAt: '2026-12-06T03:15:00.000Z',
          outcome: 'SUCCESS',
          reason: current.reason,
          before: { versionId: current.id, state: 'PENDING', revision: prevRev },
          after: {
            versionId: current.id,
            state: 'APPROVED',
            revision: current.revision,
            decisionEvidenceDigest: createHash('sha256').update('e').digest('hex'),
          },
          allocations,
        });
        return envelope({ id: activeCaseId, revision: current.revision, relatedId: current.id });
      }
    }
    return fail(404, 'NOT_FOUND', `Không hỗ trợ ${method} ${path}`);
  });

  vi.stubGlobal('fetch', fetcher);
  const router = createMemoryRouter([{ path: '*', element: <App /> }], {
    initialEntries: [`/workspace/seasons/${seasonId}/schedules`],
  });
  render(
    <ConfigProvider>
      <RouterProvider router={router} />
    </ConfigProvider>,
  );

  return {
    commands,
    matches,
    history,
    seedCase,
    seedHistoryEvents: (count: number) => {
      history.length = 0;
      for (let i = 1; i <= count; i++) {
        history.push({
          id: id(900 + i),
          objectId: activeCaseId ?? requestId,
          actorId: id(9),
          actorName: 'Trần Khánh Linh',
          actionCode: 'SCHEDULE_CHANGE_EDITED',
          occurredAt: new Date(Date.UTC(2026, 11, 6, 10, 0, count - i)).toISOString(),
          outcome: 'SUCCESS',
          reason: `Lịch sử chỉnh sửa #${i}`,
          before: { versionId, state: 'DRAFT', revision: String(i) },
          after: { versionId, state: 'DRAFT', revision: String(i + 1) },
        });
      }
    },
    setActor: (next: 'officer' | 'delegate' | 'reader') => {
      actor = next;
    },
    commitServerCreateBeforeDrop: (reasonText: string) => {
      const m = matches[0];
      activeCaseId = requestId;
      currentDraftVersionId = versionId;
      currentAcceptedVersionId = null;
      const created: StoredVersion = {
        id: versionId,
        revision: '1',
        versionNumber: 1,
        state: 'DRAFT',
        action: 'POSTPONE',
        reason: reasonText,
        supportingBasis: null,
        preparedBy: id(9),
        editorIds: [id(9)],
        predecessorVersionId: null,
        submittedAt: null,
        decidedAt: null,
        decisionReason: null,
        noPlayEvidence: [],
        items: [
          {
            id: id(400),
            matchId: m.id,
            expectedMatchRevision: m.revision,
            expectedScheduleRevisionId: m.scheduleRevisionId,
            proposedAt: null,
            proposedStadiumId: null,
            proposedStadium: null,
            before: {
              scheduledAt: m.scheduledAt,
              stadiumId: m.stadium?.id ?? null,
              allocationState: m.allocationState,
              snapshot: { homeClub: m.homeClub, awayClub: m.awayClub, stadium: m.stadium },
            },
          },
        ],
      };
      versions.length = 0;
      versions.push(created);
      const lastCmd = commands.at(-1);
      history.unshift({
        id: id(800 + history.length),
        objectId: activeCaseId,
        actorId: id(9),
        actorName: 'Trần Khánh Linh',
        actionCode: 'SCHEDULE_CHANGE_CREATED',
        occurredAt: '2026-12-06T02:00:00.000Z',
        outcome: 'SUCCESS',
        reason: reasonText,
        before: null,
        after: {
          versionId: created.id,
          state: 'DRAFT',
          revision: '1',
          reason: reasonText,
          supportingBasis: null,
          contentDigest: savedContentDigest({
            action: 'POSTPONE',
            reason: reasonText,
            supportingBasis: null,
            items: created.items.map((i) => ({
              matchId: i.matchId,
              expectedScheduleRevisionId: i.expectedScheduleRevisionId,
              expectedMatchRevision: i.expectedMatchRevision,
            })),
          }),
          ...(lastCmd?.key ? { commandKey: lastCmd.key } : {}),
        },
      });
    },
    triggerConflictOnce: () => {
      forceConflictOnce = true;
    },
    triggerUnknownOnce: () => {
      failUnknownOnce = true;
    },
  };
}
