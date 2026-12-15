import { expect, test } from 'vitest';
import { SessionStore } from '../src/shared/http/session-store';
import { ReportEditorModel } from '../src/features/results/results-model';
import { HttpClient, HttpFailure } from '../src/shared/http/client';
import { resultsAccess } from '../src/features/results/results-access';
import {
  formatResultInstant,
  reportStateLabels,
  ResultsClient,
} from '../src/features/results/results-model';

test('retains partial candidate values and dirty state after validation failure; clears them on session epoch change', () => {
  const store = new SessionStore();
  store.acceptSession({
    account: {
      id: 'officer',
      personnelCode: 'KQ',
      username: 'officer',
      fullName: 'Cán bộ kết quả',
    },
    changeRequired: false,
  });
  const editor = new ReportEditorModel(store);
  editor.connect();
  editor.load(
    {
      id: 'saved-report',
      revision: '1',
      expectedCaseRevision: '1',
      state: 'DRAFT',
      refereeName: null,
    },
    store.getSnapshot().epoch,
  );
  editor.edit({ refereeName: 'Trọng tài đang nhập', enteredHomeScore: 0 });
  editor.failed('VALIDATION_FAILED', store.getSnapshot().epoch);
  expect(editor.snapshot()).toMatchObject({
    dirty: true,
    locked: false,
    candidate: { refereeName: 'Trọng tài đang nhập', enteredHomeScore: 0 },
    error: 'VALIDATION_FAILED',
  });
  expect(editor.canLeave(false)).toBe(false);
  store.clear();
  expect(editor.snapshot()).toMatchObject({
    saved: null,
    candidate: null,
    dirty: false,
    locked: false,
  });
  editor.dispose();
});

test('accepts one successful receipt, blocks resubmission until refresh and ignores late receipt after session change', () => {
  const store = new SessionStore();
  store.acceptSession({
    account: { id: 'officer', personnelCode: 'P', username: 'user', fullName: 'Cán bộ' },
    changeRequired: false,
  });
  const epoch = store.getSnapshot().epoch;
  const editor = new ReportEditorModel(store);
  editor.connect();
  const report = {
    id: 'report',
    revision: '1',
    expectedCaseRevision: '1',
    state: 'DRAFT' as const,
  };
  editor.load(report, epoch);
  editor.edit({ refereeName: 'Trọng tài' });
  const intent = editor.beginSave()!;
  expect(editor.acknowledge({ id: 'report', revision: '2' }, intent.key, epoch)).toBe(true);
  expect(editor.snapshot()).toMatchObject({ dirty: false, locked: false, needsRefresh: true });
  expect(editor.beginSave()).toBeNull();
  editor.failed(new HttpFailure(503, 'REFRESH_FAILED'), epoch);
  editor.load(report, epoch);
  expect(editor.reload(report, epoch, false)).toBe(false);
  expect(editor.snapshot().needsRefresh).toBe(true);
  expect(editor.reload({ ...report, revision: '2', expectedCaseRevision: '2' }, epoch, false)).toBe(
    true,
  );
  editor.load(report, epoch);
  expect(editor.snapshot()).toMatchObject({ needsRefresh: false, saved: { revision: '2' } });
  store.clear();
  expect(editor.acknowledge({ id: 'report', revision: '2' }, intent.key, epoch)).toBe(false);
  editor.dispose();
});

test('freezes unknown save intent, requires explicit reconciliation and rejects late data from an old epoch', () => {
  const store = new SessionStore();
  store.acceptSession({
    account: { id: 'officer', personnelCode: 'KQ', username: 'officer', fullName: 'Cán bộ' },
    changeRequired: false,
  });
  const epoch = store.getSnapshot().epoch;
  const editor = new ReportEditorModel(store);
  editor.connect();
  const saved = {
    id: 'report',
    revision: '1',
    expectedCaseRevision: '1',
    state: 'DRAFT' as const,
    refereeName: null,
  };
  editor.load(saved, epoch);
  editor.edit({ refereeName: 'Nguyễn Văn A' });
  const intent = editor.beginSave();
  editor.failed(new HttpFailure(0, 'NETWORK_ERROR', undefined, true), epoch);
  editor.edit({ refereeName: 'Nội dung khác' });
  expect(editor.snapshot()).toMatchObject({
    locked: true,
    candidate: { refereeName: 'Nguyễn Văn A' },
  });
  expect(editor.canLeave(true)).toBe(false);
  expect(editor.reconcile()).toEqual(intent);
  expect(editor.reconcile()).toBeNull();
  store.acceptSession({
    account: { id: 'another', personnelCode: 'KQ2', username: 'second', fullName: 'Người khác' },
    changeRequired: false,
  });
  editor.load(saved, epoch);
  expect(editor.snapshot().saved).toBeNull();
  expect(editor.reconcile()).toBeNull();
  editor.dispose();
});

test('uses assigned seasonal roles/delegation only and supplies textual status and Vietnam dates', () => {
  const base = {
    account: { id: 'person', personnelCode: 'P', username: 'user', fullName: 'Người dùng' },
    changeRequired: false,
  };
  expect(resultsAccess({ ...base, systemAdministrator: true }, 'A')).toEqual({
    canRead: false,
    canPrepare: false,
    canPrepareCorrection: false,
    canDecide: false,
  });
  expect(
    resultsAccess(
      {
        ...base,
        seasonRoles: [{ seasonId: 'A', roleCode: 'RESULTS_OFFICER' }],
        preparationCapabilities: {
          direct: [],
          delegated: [{ seasonId: 'A', actionCode: 'PREPARE_OFFICIAL_RESULT_CORRECTION' }],
        },
      },
      'A',
    ),
  ).toEqual({ canRead: true, canPrepare: true, canPrepareCorrection: true, canDecide: false });
  expect(
    resultsAccess({ ...base, seasonRoles: [{ seasonId: 'B', roleCode: 'SEASON_MANAGER' }] }, 'A')
      .canRead,
  ).toBe(false);
  expect(formatResultInstant('2026-08-20T20:45:12.123Z')).toBe('21/08/2026 03:45:12.123');
  expect(Object.values(reportStateLabels)).toEqual([
    'Bản nháp',
    'Chờ xác nhận',
    'Đã xác nhận',
    'Trả lại bổ sung',
    'Đã rút',
    'Đã từ chối',
  ]);
});

test('sends manual Save through the shared transport with exact revision strings, CSRF and retained command key', async () => {
  const store = new SessionStore();
  store.acceptSession({
    account: { id: 'officer', personnelCode: 'P', username: 'user', fullName: 'Cán bộ' },
    changeRequired: false,
  });
  store.acceptCsrf('synchronized-token', store.getSnapshot().epoch);
  const attempts: { path: string; init?: RequestInit }[] = [];
  const http = new HttpClient(store, async (input, init) => {
    attempts.push({ path: String(input), init });
    return new Response(
      JSON.stringify({ data: { id: 'report', revision: '9007199254740994' }, requestId: 'trace' }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  });
  const client = new ResultsClient(http);
  const body = {
    expectedRevision: '9007199254740993',
    expectedCaseRevision: '1',
    content: { refereeName: 'Trọng tài' },
  };
  const key = '00000000-0000-4000-8000-000000000001';
  expect((await client.save('00000000-0000-4000-8000-000000000002', body, key)).data.revision).toBe(
    '9007199254740994',
  );
  expect(attempts[0].path).toBe(
    '/api/v1/match-report-versions/00000000-0000-4000-8000-000000000002',
  );
  expect(attempts[0].init).toMatchObject({
    method: 'PATCH',
    body: JSON.stringify(body),
    headers: { 'X-CSRF-Token': 'synchronized-token', 'Idempotency-Key': key },
  });
});

test('keeps unsaved values through late reads and conflicts, and strips historical child descriptors from a frozen Save', () => {
  const store = new SessionStore();
  store.acceptSession({
    account: { id: 'officer', personnelCode: 'P', username: 'user', fullName: 'Cán bộ' },
    changeRequired: false,
  });
  const epoch = store.getSnapshot().epoch;
  const editor = new ReportEditorModel(store);
  editor.connect();
  const saved = {
    id: 'report',
    revision: '1',
    expectedCaseRevision: '1',
    state: 'DRAFT' as const,
    refereeName: 'Tên đã lưu',
    appearances: [
      {
        id: 'appearance',
        playerId: 'player',
        clubId: 'club',
        registrationVersionId: 'registration',
        matchPositionCode: 'GK',
        shirtNumber: 1,
        recordedName: 'Tên lịch sử',
      },
    ],
  };
  editor.load(saved, epoch);
  editor.edit({ refereeName: 'Tên đang nhập' });
  editor.load(saved, epoch);
  expect(editor.snapshot().candidate?.refereeName).toBe('Tên đang nhập');
  const intent = editor.beginSave();
  expect(intent?.body.content.appearances?.[0]).toEqual({
    id: 'appearance',
    playerId: 'player',
    clubId: 'club',
    registrationVersionId: 'registration',
    matchPositionCode: 'GK',
  });
  editor.failed(new HttpFailure(409, 'REVISION_CONFLICT'), epoch);
  expect(editor.beginSave()).toBeNull();
  expect(editor.snapshot()).toMatchObject({
    dirty: true,
    candidate: { refereeName: 'Tên đang nhập' },
  });
  expect(editor.reload(saved, epoch, false)).toBe(false);
  expect(editor.reload(saved, epoch, true)).toBe(true);
  editor.dispose();
});
