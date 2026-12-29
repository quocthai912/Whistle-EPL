import { expect, test } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { ReportsWorkspace } from '../src/features/reports/ReportsWorkspace';
import { resultIds, resultUi, resultResponse } from './phase-5-ui.fixture';

const [seasonId, caseId, versionId, a, b, preparer] = resultIds;
const sourceKey = 'b'.repeat(64);
const notice = { first: 1, last: 2, teams: ['Sông Lam', 'Hà Nội'], stakes: ['CHAMPION'] };
const other = { first: 3, last: 4, teams: ['Đà Nẵng', 'Huế'], stakes: ['RELEGATION'] };
function open(
  mode:
    | 'review'
    | 'editor'
    | 'conflict'
    | 'history'
    | 'prepare'
    | 'blocked'
    | 'unknown'
    | 'draft'
    | 'return',
) {
  const commands: { url: string; body: unknown }[] = [];
  const keys: (string | null)[] = [];
  let approved = false,
    changed = false;
  const ui = resultUi(
    async (input, init) => {
      const url = String(input);
      if (init?.method === 'POST') {
        keys.push(new Headers(init.headers).get('Idempotency-Key'));
        commands.push({ url, body: JSON.parse(String(init.body)) });
        if (mode === 'unknown' && commands.length === 1) return new Response(null, { status: 503 });
        if (mode === 'conflict') {
          changed = true;
          return Response.json(
            { error: { code: 'BASIS_CHANGED', message: 'Căn cứ đã thay đổi' }, requestId: 'test' },
            { status: 409 },
          );
        }
        approved = true;
        if (mode === 'return')
          return resultResponse({ caseId, versionId, state: 'RETURNED', revision: '8' });
        if (mode === 'draft')
          return resultResponse({ caseId, versionId, state: 'WITHDRAWN', revision: '8' });
        return resultResponse({ caseId, versionId, state: 'APPROVED', revision: '8' });
      }
      if (url.includes('ranking-resolutions')) {
        if (mode === 'unknown' && commands.length === 1) return new Response(null, { status: 503 });
        const version = {
          seasonId,
          caseId,
          versionId,
          revision: approved ? '8' : '7',
          kind: 'ORDER',
          state:
            mode === 'draft'
              ? approved
                ? 'WITHDRAWN'
                : 'DRAFT'
              : approved || mode === 'history'
                ? 'APPROVED'
                : 'SUBMITTED',
          preparedBy: mode === 'editor' ? resultIds[8] : preparer,
          scope: { clubIds: [a, b], positions: [1, 2], stakes: ['CHAMPION'] },
          content: {
            ...(mode === 'history' && { originalEvidenceVersionId: a, predecessorVersionId: b }),
            orderedClubIds: [a, b],
            playedOn: '2026-12-15',
            originalReference: 'BB-01',
            playoffSummary: 'Sông Lam thắng',
            basisDifferences: ['Thay đổi tỷ số trận đối đầu'],
          },
          basisStatus: changed ? 'STALE' : 'CURRENT',
          blockers: changed ? ['Biên bản gốc đã bị hủy'] : [],
          allowedActions:
            approved || changed || mode === 'editor' || mode === 'history'
              ? []
              : mode === 'draft'
                ? [{ action: 'edit', sourceKey }, { action: 'withdraw' }]
                : [{ action: 'approve', sourceKey }, { action: 'return' }],
        };
        if (url.includes('versionId='))
          return resultResponse(
            mode === 'return' && approved ? { ...version, state: 'RETURNED' } : version,
          );
        if (url.includes(caseId))
          return resultResponse({
            caseId,
            versions: [
              { ...version, versionNumber: 3 },
              ...(mode === 'history'
                ? [
                    { ...version, versionId: b, versionNumber: 2 },
                    { ...version, versionId: a, versionNumber: 1 },
                  ]
                : []),
            ],
          });
        if (mode === 'prepare' || mode === 'blocked')
          return resultResponse({
            clubs: [
              { id: a, name: 'Sông Lam' },
              { id: b, name: 'Hà Nội' },
            ],
            items: [
              {
                kind: 'ORDER',
                scope: version.scope,
                sourceKey: mode === 'blocked' ? undefined : sourceKey,
              },
            ],
          });
        return resultResponse({
          items: [
            {
              caseId,
              versionId,
              scope: version.scope,
              state: version.state,
              kind: 'ORDER',
              ...(mode === 'draft' &&
                approved && {
                  sourceKey,
                  versionId: undefined,
                  predecessorVersionId: versionId,
                  revision: '8',
                }),
            },
          ],
          historicalReviews: [],
          ...(mode === 'return' &&
            approved && {
              items: [
                {
                  caseId: a,
                  versionId: b,
                  scope: { clubIds: [a, b], positions: [3, 4], stakes: ['RELEGATION'] },
                  state: 'SUBMITTED',
                  kind: 'ORDER',
                },
              ],
            }),
        });
      }
      return Response.json({
        data: {
          season: { id: seasonId, name: 'Mùa thử' },
          form: 'BM5.1',
          date: '2026-12-29',
          previewKey: (approved ? 'c' : 'a').repeat(64),
          exportable: true,
          conditions: [],
          notices: approved ? [other] : [notice, other],
          rows: [],
        },
        meta: { page: 1, pageSize: 20, total: 0 },
        requestId: 'test',
      });
    },
    <ReportsWorkspace seasonId={seasonId} />,
  );
  return { ...ui, commands, keys };
}
async function click(name: RegExp) {
  fireEvent.click(await screen.findByRole('button', { name }));
}
test('returning a submission keeps the remaining review accessible', async () => {
  open('return');
  await click(/Xem xét phân hạng/);
  await click(/^Trả lại$/);
  fireEvent.change(await screen.findByLabelText('Lý do'), { target: { value: 'Cần bổ sung' } });
  await click(/^Xác nhận$/);
  expect(
    await screen.findByRole('button', { name: /Vị trí 3–4/ }, { timeout: 8000 }),
  ).toBeVisible();
});
test('canceling a draft edit returns keyboard focus to Edit', async () => {
  open('draft');
  await click(/^Phân hạng$/);
  await click(/^Chỉnh sửa$/);
  await click(/^Hủy$/);
  expect(await screen.findByRole('button', { name: 'Chỉnh sửa' })).toHaveFocus();
});
test('withdrawal offers a replacement in the same single group', async () => {
  open('draft');
  await click(/^Phân hạng$/);
  await click(/^Rút hồ sơ$/);
  fireEvent.change(await screen.findByLabelText('Lý do'), { target: { value: 'Thay biên bản' } });
  await click(/^Xác nhận$/);
  expect(
    await screen.findByRole('button', { name: 'Tạo bản nháp' }, { timeout: 8000 }),
  ).toBeVisible();
});
test('preparation shows readable clubs and never infers a playoff result from display order', async () => {
  const { commands } = open('prepare');
  await click(/^Phân hạng$/);
  expect(await screen.findByText('Sông Lam')).toBeVisible();
  expect(screen.getByText('Hà Nội')).toBeVisible();
  await click(/Tạo bản nháp/);
  expect(await screen.findByRole('alert')).toHaveTextContent(/thứ tự/);
  expect(commands).toHaveLength(0);
});
test('independent approval sends the reviewed identity and removes only the resolved warning', async () => {
  const { commands } = open('review');
  await screen.findByText(/Chờ phân hạng.*1–2/);
  await click(/Xem xét phân hạng/i);
  await screen.findByText(/BB-01/);
  await click(/Phê duyệt/i);
  await waitFor(() =>
    expect(commands).toEqual([
      {
        url: expect.stringContaining(
          '/ranking-resolutions/' + caseId + '/versions/' + versionId + '/approve',
        ),
        body: { expectedRevision: '7', sourceKey },
      },
    ]),
  );
  await waitFor(() => expect(screen.queryByText(/Chờ phân hạng.*1–2/)).toBeNull());
  expect(await screen.findByText(/Chờ phân hạng.*3–4/)).toBeVisible();
});
test('an editor can inspect the evidence but cannot approve', async () => {
  open('editor');
  await click(/Xem xét phân hạng/i);
  await screen.findByText(/BB-01/);
  expect(screen.queryByRole('button', { name: /Phê duyệt/i })).toBeNull();
});
test('a conflict reloads changed evidence and discards stale approval without replay', async () => {
  const { commands } = open('conflict');
  await click(/Xem xét phân hạng/i);
  await screen.findByText(/BB-01/);
  await click(/Phê duyệt/i);
  expect(await screen.findByRole('alert')).toHaveTextContent(/thay đổi/i);
  await screen.findByText(/Biên bản gốc đã bị hủy/);
  expect(screen.getByText(/BB-01/)).toBeVisible();
  expect(screen.queryByRole('button', { name: /Phê duyệt/i })).toBeNull();
  expect(commands).toHaveLength(1);
});
test('history keeps the original reference and differences read-only', async () => {
  const { commands } = open('history');
  await click(/Lịch sử phân hạng/i);
  await click(/Phiên bản 3/i);
  expect(await screen.findByText(/Chứng cứ gốc · Phiên bản 1/)).toBeVisible();
  expect(screen.getByText(/Liền trước · Phiên bản 2/)).toBeVisible();
  await screen.findByText(/BB-01/);
  await screen.findByText(/Thay đổi tỷ số trận đối đầu/);
  expect(screen.queryByRole('button', { name: /Phê duyệt/i })).toBeNull();
  expect(commands).toHaveLength(0);
});
test('blocked obligation still identifies its clubs without a create action', async () => {
  open('blocked');
  await click(/^Phân hạng$/);
  expect(await screen.findByText(/Sông Lam, Hà Nội.*chưa thể lập/)).toBeVisible();
  expect(screen.queryByRole('button', { name: /Tạo bản nháp/ })).toBeNull();
});
test('unknown approval survives failed verification and prevents tab changes', async () => {
  const { commands, keys } = open('unknown');
  await click(/Xem xét phân hạng/);
  await click(/Phê duyệt/);
  await click(/Tải lại hồ sơ/);
  await screen.findByText(/Không thể kiểm tra/);
  expect(screen.getByRole('button', { name: /Lịch sử phân hạng/ })).toBeDisabled();
  await click(/Thử lại cùng yêu cầu/);
  await waitFor(() => expect(commands).toHaveLength(2));
  expect(commands[1]).toEqual(commands[0]);
  expect(keys[0]).toBeTruthy();
  expect(keys[1]).toBe(keys[0]);
});
test('toggling evidence reuse off restores the previously entered date in the picker', async () => {
  const commands: { url: string; body: { playedOn?: string } }[] = [];
  const scope = { clubIds: [a, b], positions: [1, 2], stakes: ['CHAMPION'] };
  const prior = {
    seasonId,
    caseId,
    versionId,
    revision: '7',
    kind: 'ORDER',
    state: 'RETURNED',
    preparedBy: preparer,
    scope,
    content: {
      orderedClubIds: [a, b],
      playedOn: '2026-12-10',
      originalReference: 'BB-OLD',
      playoffSummary: 'Biên bản cũ',
    },
    basisStatus: 'CURRENT',
    blockers: [],
    allowedActions: [],
  };
  resultUi(
    async (input, init) => {
      const url = String(input);
      if (init?.method === 'POST') {
        commands.push({ url, body: JSON.parse(String(init.body)) });
        return resultResponse({ caseId, versionId: b, state: 'DRAFT', revision: '8' });
      }
      if (url.includes('ranking-resolutions')) {
        if (url.includes('versionId=')) return resultResponse(prior);
        if (url.includes(caseId))
          return resultResponse({ caseId, versions: [{ ...prior, versionNumber: 1 }] });
        return resultResponse({
          clubs: [
            { id: a, name: 'Sông Lam' },
            { id: b, name: 'Hà Nội' },
          ],
          items: [
            {
              kind: 'ORDER',
              caseId,
              revision: '7',
              predecessorVersionId: versionId,
              priorDecisionVersionId: versionId,
              reusable: true,
              scope,
              sourceKey,
            },
          ],
        });
      }
      return Response.json({
        data: {
          season: { id: seasonId, name: 'Mùa thử' },
          form: 'BM5.1',
          date: '2026-12-29',
          previewKey: 'a'.repeat(64),
          exportable: true,
          conditions: [],
          notices: [],
          rows: [],
        },
        meta: { page: 1, pageSize: 20, total: 0 },
        requestId: 'test',
      });
    },
    <ReportsWorkspace seasonId={seasonId} />,
  );
  await click(/^Phân hạng$/);
  const dateInput = (await screen.findByLabelText('Ngày thi đấu')) as HTMLInputElement;
  fireEvent.change(dateInput, { target: { value: '15/12/2026' } });
  const toggle = screen.getByRole('checkbox', { name: /Dùng lại biên bản gốc/ });
  fireEvent.click(toggle);
  fireEvent.click(toggle);
  expect(((await screen.findByLabelText('Ngày thi đấu')) as HTMLInputElement).value).toBe(
    '15/12/2026',
  );
  fireEvent.click(screen.getByRole('button', { name: 'Sông Lam' }));
  fireEvent.click(screen.getByRole('button', { name: 'Hà Nội' }));
  fireEvent.change(screen.getByLabelText(/Biên bản gốc/), { target: { value: 'BB-NEW' } });
  fireEvent.change(screen.getByLabelText(/Tóm tắt kết quả/), {
    target: { value: 'Sông Lam thắng' },
  });
  fireEvent.change(screen.getByLabelText(/Lý do đề xuất/), { target: { value: 'Thay thế' } });
  await click(/^Tạo bản nháp$/);
  await waitFor(() => expect(commands).toHaveLength(1));
  expect(commands[0].body.playedOn).toBe('2026-12-15');
});
test('reloading after an unknown first creation reconciles the persisted case by scope', async () => {
  const scope = { clubIds: [a, b], positions: [1, 2], stakes: ['CHAMPION'] };
  let persisted = false;
  const createdVersion = {
    seasonId,
    caseId,
    versionId,
    revision: '2',
    kind: 'ORDER',
    state: 'DRAFT',
    preparedBy: preparer,
    scope,
    content: {
      orderedClubIds: [a, b],
      playedOn: '2026-12-15',
      originalReference: 'BB-CREATED',
      playoffSummary: 'Sông Lam thắng',
    },
    basisStatus: 'CURRENT',
    blockers: [],
    allowedActions: [{ action: 'edit', sourceKey }, { action: 'withdraw' }],
  };
  resultUi(
    async (input, init) => {
      const url = String(input);
      if (init?.method === 'POST') {
        persisted = true;
        return new Response(null, { status: 503 });
      }
      if (url.includes('ranking-resolutions')) {
        if (url.includes('versionId=')) return resultResponse(createdVersion);
        if (url.includes(caseId))
          return resultResponse({ caseId, versions: [{ ...createdVersion, versionNumber: 1 }] });
        return resultResponse({
          clubs: [
            { id: a, name: 'Sông Lam' },
            { id: b, name: 'Hà Nội' },
          ],
          items: [
            persisted
              ? { kind: 'ORDER', caseId, versionId, scope, state: 'DRAFT' }
              : { kind: 'ORDER', scope, sourceKey },
          ],
        });
      }
      return Response.json({
        data: {
          season: { id: seasonId, name: 'Mùa thử' },
          form: 'BM5.1',
          date: '2026-12-29',
          previewKey: 'a'.repeat(64),
          exportable: true,
          conditions: [],
          notices: [],
          rows: [],
        },
        meta: { page: 1, pageSize: 20, total: 0 },
        requestId: 'test',
      });
    },
    <ReportsWorkspace seasonId={seasonId} />,
  );
  await click(/^Phân hạng$/);
  await click(/^Sông Lam$/);
  await click(/^Hà Nội$/);
  fireEvent.change(await screen.findByLabelText('Ngày thi đấu'), {
    target: { value: '15/12/2026' },
  });
  fireEvent.change(screen.getByLabelText(/Biên bản gốc/), { target: { value: 'BB-CREATED' } });
  fireEvent.change(screen.getByLabelText(/Tóm tắt kết quả/), {
    target: { value: 'Sông Lam thắng' },
  });
  await click(/^Tạo bản nháp$/);
  expect(await screen.findByRole('alert')).toHaveTextContent(/Chưa xác định được kết quả/);
  await click(/Tải lại hồ sơ/);
  await screen.findByText(/BB-CREATED/);
  await waitFor(() =>
    expect(screen.getByRole('button', { name: /Lịch sử phân hạng/ })).toBeEnabled(),
  );
}, 15000);
test('reloading after an uncertain successor creation opens the new draft instead of the approved version', async () => {
  const scope = { clubIds: [a, b], positions: [1, 2], stakes: ['CHAMPION'] };
  const successorId = b;
  let persisted = false;
  const approvedVersion = {
    seasonId,
    caseId,
    versionId,
    revision: '7',
    kind: 'ORDER',
    state: 'APPROVED',
    preparedBy: preparer,
    scope,
    content: {
      orderedClubIds: [a, b],
      playedOn: '2026-12-10',
      originalReference: 'BB-APPROVED',
      playoffSummary: 'Bản đã duyệt',
    },
    basisStatus: 'CURRENT',
    blockers: [],
    allowedActions: [],
  };
  const draftVersion = {
    seasonId,
    caseId,
    versionId: successorId,
    revision: '8',
    kind: 'ORDER',
    state: 'DRAFT',
    preparedBy: preparer,
    scope,
    content: {
      predecessorVersionId: versionId,
      orderedClubIds: [b, a],
      playedOn: '2026-12-18',
      originalReference: 'BB-SUCCESSOR',
      playoffSummary: 'Bản kế nhiệm',
      reason: 'Sửa biên bản',
    },
    basisStatus: 'CURRENT',
    blockers: [],
    allowedActions: [{ action: 'edit', sourceKey }, { action: 'withdraw' }],
  };
  resultUi(
    async (input, init) => {
      const url = String(input);
      if (init?.method === 'POST') {
        persisted = true;
        return new Response(null, { status: 503 });
      }
      if (url.includes('ranking-resolutions')) {
        if (url.includes('versionId=' + successorId)) return resultResponse(draftVersion);
        if (url.includes('versionId=' + versionId)) return resultResponse(approvedVersion);
        if (url.includes(caseId))
          return resultResponse({
            caseId,
            versions: persisted
              ? [
                  { ...draftVersion, versionNumber: 2 },
                  { ...approvedVersion, versionNumber: 1 },
                ]
              : [{ ...approvedVersion, versionNumber: 1 }],
          });
        return resultResponse({
          clubs: [
            { id: a, name: 'Sông Lam' },
            { id: b, name: 'Hà Nội' },
          ],
          items: [
            persisted
              ? { kind: 'ORDER', caseId, versionId: successorId, scope, state: 'DRAFT' }
              : {
                  kind: 'ORDER',
                  caseId,
                  versionId,
                  revision: '7',
                  predecessorVersionId: versionId,
                  scope,
                  state: 'APPROVED',
                  sourceKey,
                },
          ],
        });
      }
      return Response.json({
        data: {
          season: { id: seasonId, name: 'Mùa thử' },
          form: 'BM5.1',
          date: '2026-12-29',
          previewKey: 'a'.repeat(64),
          exportable: true,
          conditions: [],
          notices: [],
          rows: [],
        },
        meta: { page: 1, pageSize: 20, total: 0 },
        requestId: 'test',
      });
    },
    <ReportsWorkspace seasonId={seasonId} />,
  );
  await click(/^Phân hạng$/);
  await screen.findByText(/BB-APPROVED/);
  await click(/^Sông Lam$/);
  await click(/^Hà Nội$/);
  fireEvent.change(await screen.findByLabelText('Ngày thi đấu'), {
    target: { value: '18/12/2026' },
  });
  fireEvent.change(screen.getByLabelText(/Biên bản gốc/), { target: { value: 'BB-SUCCESSOR' } });
  fireEvent.change(screen.getByLabelText(/Tóm tắt kết quả/), {
    target: { value: 'Bản kế nhiệm' },
  });
  fireEvent.change(screen.getByLabelText(/Lý do đề xuất/), { target: { value: 'Sửa biên bản' } });
  await click(/^Tạo bản nháp$/);
  expect(await screen.findByRole('alert')).toHaveTextContent(/Chưa xác định được kết quả/);
  await click(/Tải lại hồ sơ/);
  await screen.findByText(/BB-SUCCESSOR/);
  expect(screen.queryByText(/BB-APPROVED/)).toBeNull();
  expect(await screen.findByRole('button', { name: 'Chỉnh sửa' })).toBeVisible();
  await waitFor(() =>
    expect(screen.getByRole('button', { name: /Lịch sử phân hạng/ })).toBeEnabled(),
  );
}, 15000);
