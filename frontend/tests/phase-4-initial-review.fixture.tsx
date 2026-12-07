import { vi } from 'vitest';
import { render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { ConfigProvider } from 'antd';
import { App } from '../src/app/App';

export const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
export const seasonId = id(1),
  versionId = id(2);
export function reviewFixture(
  options: {
    actor?: 'manager' | 'editor' | 'delegate' | 'preparer';
    state?: string;
    outside?: boolean;
    fail?: number;
    unknown?: boolean;
    incomplete?: boolean;
    drift?: boolean;
    validationErrors?: boolean;
    badValidation?: boolean;
    failRefresh?: boolean;
    total?: number;
    afterSubmitDecision?: boolean;
    forbiddenRefresh?: boolean;
    conflictAdvance?: boolean;
    historyAllocation?: boolean;
    forbiddenAfterDeniedCommand?: boolean;
    nullBasisOnTerminal?: boolean;
  } = {},
) {
  let state = options.state ?? 'PENDING',
    revision = '4',
    applied = false;
  let digest = 'a'.repeat(64);
  const transitions: Record<string, unknown>[] = [];
  const receipts = new Map<
    string,
    { body: string; acknowledgement: { id: string; revision: string } }
  >();
  const actor = options.actor ?? 'manager';
  const clubs = ['Manchester United', 'Arsenal', 'Liverpool', 'Chelsea'].map((name, n) => ({
    id: id(100 + n),
    code: ['MUN', 'ARS', 'LIV', 'CHE'][n],
    name,
    homeStadium: {
      id: id(200 + n),
      code: ['OTF', 'EMR', 'ANF', 'STB'][n],
      name: ['Old Trafford', 'Emirates', 'Anfield', 'Stamford Bridge'][n],
    },
  }));
  const items = Array.from({ length: options.total ?? 12 }, (_, n) => ({
    id: id(1000 + n),
    label: `Vòng ${Math.floor(n / 2) + 1}: Manchester United – Arsenal`,
    roundNumber: Math.floor(n / 2) + 1,
    homeClubId: clubs[0].id,
    awayClubId: clubs[1].id,
    homeClubCode: 'MUN',
    homeClubName: 'Manchester United',
    awayClubCode: 'ARS',
    awayClubName: 'Arsenal',
    scheduledAt: '2027-08-07T11:30:00.000Z',
    stadiumId: clubs[0].homeStadium.id,
    stadium: clubs[0].homeStadium,
  }));
  const account = {
    id: id(actor === 'preparer' ? 3 : 4),
    personnelCode: 'NV021',
    fullName: 'Nguyễn Minh Anh',
    username: 'initial.review',
    changeRequired: false,
    systemRoles: [],
    seasonRoles: [
      {
        seasonId,
        roleCode:
          actor === 'manager' || actor === 'editor' ? 'SEASON_MANAGER' : 'SCHEDULING_OFFICER',
      },
    ],
  };
  const summary = () => ({
    id: versionId,
    seasonId,
    caseId: id(5),
    versionNumber: 2,
    revision,
    state,
    totalFixtures: items.length,
    currentDraftVersionId: ['DRAFT', 'PENDING'].includes(state) ? versionId : null,
    currentApprovedVersionId: state === 'APPROVED' ? versionId : null,
    preparedBy: id(3),
    predecessorVersionId: id(6),
    replacementReason: 'Bổ sung phân bổ sân.',
    createdAt: '2026-12-03T08:10:00.000Z',
    submittedAt: state === 'DRAFT' ? null : '2026-12-03T09:20:00.000Z',
    decidedAt: applied ? '2026-12-04T01:00:00.000Z' : null,
    decisionReason: null,
  });
  const validation = () => ({
    versionId: options.badValidation ? id(99) : versionId,
    revision,
    currentBasisDigest: (options.drift ? 'c' : 'b').repeat(64),
    totalFixtures: items.length,
    errorCount: options.validationErrors ? 1 : 0,
    warningCount: options.outside ? 1 : 0,
    isComplete: true,
    isValid: !options.validationErrors,
    generalFindings: [],
    fixtures: (options.incomplete ? items.slice(0, 1) : items).map((item, n) => ({
      ...item,
      findings:
        options.outside && n === items.length - 1
          ? [
              {
                field: 'scheduledAt',
                code: 'OUTSIDE_SEASON',
                severity: 'WARNING',
                message: 'Trận đấu nằm ngoài thời gian mùa giải.',
              },
            ]
          : [],
    })),
  });
  const detail = () => ({
    ...summary(),
    reviewedContentDigest: digest,
    currentBasisDigest:
      options.nullBasisOnTerminal && !['DRAFT', 'PENDING'].includes(state) ? null : 'b'.repeat(64),
    preparedByPerson: { id: id(3), fullName: 'Trần Quốc Bảo', personnelCode: 'NV020' },
    contributors: [
      { id: id(3), fullName: 'Trần Quốc Bảo', personnelCode: 'NV020' },
      { id: id(9), fullName: 'Lê Hoàng Nam', personnelCode: 'NV022' },
    ],
    participationBasis: clubs.map((c) => ({
      clubId: c.id,
      club: c,
      homeStadiumId: c.homeStadium.id,
      homeStadium: c.homeStadium,
    })),
    sourceDriftFindings: [],
    capabilities: {
      canEdit: state === 'DRAFT' && actor === 'preparer',
      canRegenerate: false,
      canValidate: true,
      canSubmit: state === 'DRAFT' && actor === 'preparer',
      canWithdraw: state === 'PENDING' && actor === 'preparer',
      canApprove: state === 'PENDING' && actor === 'manager',
      canReturn: state === 'PENDING' && actor === 'manager',
      canReject: state === 'PENDING' && actor === 'manager',
    },
  });
  const envelope = (data: unknown, meta?: unknown) =>
    Response.json({ data, meta, requestId: 'initial-review' });
  const failure = (status: number, code: string) =>
    Response.json({ error: { code }, requestId: 'initial-review' }, { status });
  const commands: { action: string; body: Record<string, unknown>; key: string | null }[] = [];
  const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'https://whistle.test'),
      path = url.pathname.replace('/api/v1', '');
    if (path === '/auth/session') return envelope(account);
    if (path === '/auth/csrf') return envelope({ csrfToken: 'a'.repeat(43) });
    if (path === '/schedule-seasons')
      return envelope(
        [
          {
            id: seasonId,
            code: 'EPL-2027',
            name: 'Ngoại hạng Anh 2027–2028',
            state: 'OPEN',
            capabilities: {
              canPrepare: actor === 'preparer',
              canReviewInitial: actor === 'manager',
            },
          },
        ],
        { page: 1, pageSize: 100, total: 1 },
      );
    if (path === '/stadiums')
      return envelope(
        { items: clubs.map((c) => c.homeStadium) },
        { page: 1, pageSize: 100, total: 4 },
      );
    if (path.endsWith('/schedule-versions'))
      return envelope([summary()], { page: 1, pageSize: 20, total: 1 });
    if (path.endsWith('/validate')) return envelope(validation());
    if (path.endsWith('/items')) {
      const page = Number(url.searchParams.get('page') ?? 1),
        pageSize = Number(url.searchParams.get('pageSize') ?? 20);
      return envelope(items.slice((page - 1) * pageSize, page * pageSize), {
        page,
        pageSize,
        total: items.length,
      });
    }
    if (path.endsWith('/history'))
      return envelope(
        options.historyAllocation
          ? [
              {
                id: id(750),
                objectId: versionId,
                actorId: id(3),
                actorName: 'Trần Quốc Bảo',
                actionCode: 'SCHEDULE_DRAFT_ITEM_UPDATED',
                occurredAt: '2026-12-03T09:00:00.000Z',
                outcome: 'SUCCESS',
                reason: null,
                fixture: { id: items[0].id, label: items[0].label },
                before: { stadiumId: null, stadium: null },
                after: { stadiumId: clubs[0].homeStadium.id, stadium: clubs[0].homeStadium },
              },
            ]
          : transitions.length
            ? transitions
            : [
                {
                  id: id(700),
                  actionCode: 'SCHEDULE_SUBMITTED',
                  actorName: 'Trần Quốc Bảo',
                  actorId: id(3),
                  objectId: versionId,
                  occurredAt: '2026-12-03T09:20:00.000Z',
                  outcome: 'SUCCESS',
                  reason: null,
                  before: { state: 'DRAFT', revision: '3' },
                  after: { state: 'PENDING', revision: '4' },
                },
              ],
        {
          page: 1,
          pageSize: Number(url.searchParams.get('pageSize') ?? 20),
          total: transitions.length || 1,
        },
      );
    const match = /^\/schedule-versions\/[^/]+\/(approve|submit|withdraw|return|reject)$/.exec(
      path,
    );
    if (match) {
      commands.push({
        action: match[1],
        body: JSON.parse(String(init?.body)),
        key: new Headers(init?.headers).get('Idempotency-Key'),
      });
      if (options.fail) {
        if (options.fail === 409 && options.conflictAdvance) {
          state = 'RETURNED';
          revision = '6';
        }
        return failure(
          options.fail,
          options.fail === 409
            ? 'BASIS_CHANGED'
            : options.fail === 401
              ? 'PERMISSION_CHANGED'
              : 'VALIDATION_FAILED',
        );
      }
      const command = commands.at(-1)!;
      const receiptId = command.key ? `${path}:${command.key}` : undefined;
      const receipt = receiptId ? receipts.get(receiptId) : undefined;
      if (receipt)
        return receipt.body === JSON.stringify(command.body)
          ? envelope(receipt.acknowledgement)
          : failure(409, 'IDEMPOTENCY_KEY_REUSED');
      if (
        command.body.expectedRevision !== revision ||
        (match[1] === 'submit' ? state !== 'DRAFT' : state !== 'PENDING')
      )
        return failure(409, 'STATE_CONFLICT');
      const beforeState = state,
        beforeRevision = revision;
      state = {
        approve: 'APPROVED',
        submit: 'PENDING',
        withdraw: 'WITHDRAWN',
        return: 'RETURNED',
        reject: 'REJECTED',
      }[match[1]]!;
      revision = String(Number(revision) + 1);
      const acknowledgement = { id: versionId, revision };
      if (receiptId)
        receipts.set(receiptId, { body: JSON.stringify(command.body), acknowledgement });
      transitions.unshift({
        id: id(710 + transitions.length),
        objectId: versionId,
        actorId: account.id,
        actorName: account.fullName,
        actionCode: (
          {
            submit: 'SCHEDULE_SUBMITTED',
            withdraw: 'SCHEDULE_WITHDRAWN',
            return: 'SCHEDULE_RETURNED',
            reject: 'SCHEDULE_REJECTED',
            approve: 'SCHEDULE_INITIAL_APPROVED',
          } as Record<string, string>
        )[match[1]],
        occurredAt: '2026-12-04T01:00:00.000Z',
        outcome: 'SUCCESS',
        reason: commands.at(-1)?.body.reason ?? null,
        before: { state: beforeState, revision: beforeRevision },
        after: { state, revision },
      });
      if (options.afterSubmitDecision && match[1] === 'submit') {
        state = 'APPROVED';
        revision = String(Number(revision) + 1);
      }
      applied = true;
      if (options.unknown) throw new TypeError('Lost approval response');
      return envelope({ id: versionId, revision });
    }
    if (path === `/schedule-versions/${versionId}`) {
      if (init?.method === 'PATCH') {
        revision = String(Number(revision) + 1);
        digest = 'd'.repeat(64);
        return envelope({ id: versionId, revision });
      }
      if (
        (applied && options.forbiddenRefresh) ||
        (commands.length && options.forbiddenAfterDeniedCommand)
      )
        return failure(403, 'ACCESS_DENIED');
      if (applied && options.failRefresh) return failure(503, 'DEPENDENCY_UNAVAILABLE');
      return envelope(detail());
    }
    return failure(404, 'NOT_FOUND');
  });
  vi.stubGlobal('fetch', fetcher);
  const router = createMemoryRouter([{ path: '*', element: <App /> }], {
    initialEntries: ['/workspace/seasons/schedules', `/workspace/seasons/${seasonId}/schedules`],
    initialIndex: 1,
  });
  render(
    <ConfigProvider theme={{ token: { motion: false } }}>
      <RouterProvider router={router} />
    </ConfigProvider>,
  );
  return { commands, options, router, items, fetcher };
}
