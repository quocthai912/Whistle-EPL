import { createHash } from 'node:crypto';
import { afterEach, expect, test, vi } from 'vitest';
import { act, fireEvent, screen, within, waitFor } from '@testing-library/react';
import { adjustmentFixture, id, requestId } from './phase-4-adjustment-review.fixture';
import { savedContentDigest } from '../src/features/scheduling/schedule-change-model';
afterEach(() => vi.unstubAllGlobals());
vi.setConfig({ testTimeout: 20000 });

test.each([
  { code: 'BASIS_CHANGED', status: 409, unlock: true },
  { code: 'VALIDATION_FAILED', status: 400, unlock: true },
  { code: 'STATE_CONFLICT', status: 409, unlock: false },
])(
  'same-key definitive rejection controls unknown approval recovery: $code',
  async ({ code, status, unlock }) => {
    const h = adjustmentFixture({ unknownBeforeWrite: true });
    await openChanges();
    fireEvent.click(screen.getByRole('button', { name: 'Phê duyệt toàn bộ nhóm' }));
    const dialog = await screen.findByRole('dialog', { name: 'Phê duyệt toàn bộ nhóm?' });
    const confirm = within(dialog).getByRole('button', { name: 'Xác nhận phê duyệt' });
    await waitFor(() => expect(confirm).toBeEnabled());
    fireEvent.click(confirm);
    await within(dialog).findByRole('button', { name: 'Xác minh lại kết quả' });
    h.options.fail = status;
    h.options.failureCode = code;
    fireEvent.click(within(dialog).getByRole('button', { name: 'Xác minh lại kết quả' }));
    await waitFor(() => expect(h.commands).toHaveLength(2));
    if (unlock)
      await waitFor(() =>
        expect(within(dialog).getByRole('button', { name: 'Hủy' })).toBeEnabled(),
      );
    else {
      await waitFor(() =>
        expect(within(dialog).getByRole('button', { name: 'Xác minh lại kết quả' })).toBeEnabled(),
      );
      expect(within(dialog).getByRole('button', { name: 'Hủy' })).toBeDisabled();
    }
    expect(h.commands[1].key).toBe(h.commands[0].key);
    expect(h.detail().version.state).toBe('PENDING');
    if (unlock) {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Hủy' }));
      h.options.fail = undefined;
      fireEvent.click(screen.getByRole('button', { name: 'Phê duyệt toàn bộ nhóm' }));
      const next = await screen.findByRole('dialog', { name: 'Phê duyệt toàn bộ nhóm?' });
      const nextConfirm = within(next).getByRole('button', { name: 'Xác nhận phê duyệt' });
      await waitFor(() => expect(nextConfirm).toBeEnabled());
      fireEvent.click(nextConfirm);
      await screen.findByRole('heading', { name: 'Đã duyệt · Phiên bản 2' });
      expect(h.commands[2].key).not.toBe(h.commands[0].key);
    }
  },
);

test.each([false, true])(
  'active tabs preserve guards and confirmed navigation discards editors: creating=%s',
  async (creating) => {
    adjustmentFixture({ actor: 'officer', state: 'DRAFT' });
    if (creating) {
      fireEvent.click(
        await screen.findByRole('button', { name: 'Lịch chính thức' }, { timeout: 10000 }),
      );
      const table = await screen.findByRole('table', { name: 'Lịch chính thức' });
      fireEvent.click(within(table).getAllByRole('checkbox')[0]);
      fireEvent.click(screen.getByRole('button', { name: 'Đề nghị điều chỉnh 1 trận' }));
    } else await openChanges();
    const reason = await screen.findByRole('textbox', { name: 'Lý do điều chỉnh' });
    fireEvent.change(reason, { target: { value: 'Thay đổi cần bảo vệ.' } });
    fireEvent.click(
      screen.getByRole('button', {
        name: creating ? 'Lịch chính thức' : 'Đề nghị điều chỉnh',
      }),
    );
    expect(screen.queryByRole('dialog', { name: 'Bỏ thay đổi chưa lưu?' })).not.toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', {
        name: creating ? 'Đề nghị điều chỉnh' : 'Lịch chính thức',
      }),
    );
    const cancel = await screen.findByRole('dialog', { name: 'Bỏ thay đổi chưa lưu?' });
    fireEvent.click(within(cancel).getByRole('button', { name: 'Tiếp tục chỉnh sửa' }));
    expect(reason).toHaveValue('Thay đổi cần bảo vệ.');
    fireEvent.click(
      screen.getByRole('button', {
        name: creating ? 'Đề nghị điều chỉnh' : 'Lịch chính thức',
      }),
    );
    const discard = await screen.findByRole('dialog', { name: 'Bỏ thay đổi chưa lưu?' });
    fireEvent.click(within(discard).getByRole('button', { name: 'Bỏ thay đổi và tiếp tục' }));
    if (creating) {
      expect(
        screen.queryByRole('heading', { name: 'Đề nghị điều chỉnh mới' }),
      ).not.toBeInTheDocument();
    } else fireEvent.click(screen.getByRole('button', { name: 'Đề nghị điều chỉnh' }));
    const fresh = await screen.findByRole('textbox', { name: 'Lý do điều chỉnh' });
    expect(fresh).toHaveValue('Điều chỉnh lịch tổ chức.');
    fireEvent.change(fresh, { target: { value: 'Chỉnh sửa mới.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Bản lịch ban đầu' }));
    expect(
      await screen.findByRole('dialog', { name: 'Bỏ thay đổi chưa lưu?' }),
    ).toBeInTheDocument();
  },
);

test('revalidation with fewer findings keeps the remaining finding reachable', async () => {
  const options = {
    actor: 'officer' as const,
    state: 'DRAFT' as const,
    allSelected: true,
    outsideAll: true,
    outside: true,
  };
  adjustmentFixture(options);
  await openChanges();
  const validate = screen.getByRole('button', { name: 'Kiểm tra toàn bộ bản đã lưu' });
  fireEvent.click(validate);
  const findings = await screen.findByRole('region', { name: 'Kết quả kiểm tra đề nghị' });
  fireEvent.click(within(findings).getByRole('button', { name: 'Trang sau' }));
  options.outsideAll = false;
  fireEvent.click(validate);
  await waitFor(() =>
    expect(within(findings).queryByRole('button', { name: 'Trang sau' })).not.toBeInTheDocument(),
  );
  expect(within(findings).getByRole('button', { name: 'Đến trận đấu' })).toBeInTheDocument();
});

test.each(['officer', 'delegate'] as const)(
  'basis drift retains complete findings and blocks decisions: %s',
  async (actor) => {
    const h = adjustmentFixture({
      actor,
      state: actor === 'officer' ? 'DRAFT' : 'PENDING',
      basisDrift: true,
    });
    await openChanges();
    fireEvent.click(
      screen.getByRole('button', {
        name: actor === 'officer' ? 'Kiểm tra toàn bộ bản đã lưu' : 'Phê duyệt toàn bộ nhóm',
      }),
    );
    expect(await screen.findByText(/Cơ sở trận đấu đã thay đổi sau khi mở/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tải lại để xem xét' })).toBeEnabled();
    if (actor === 'delegate')
      expect(screen.getByRole('button', { name: 'Xác nhận phê duyệt' })).toBeDisabled();
    expect(h.commands).toEqual([]);
  },
);

test('validation pagination never submits an acknowledged approval', async () => {
  const h = adjustmentFixture({ allSelected: true, outsideAll: true });
  await openChanges();
  fireEvent.click(screen.getByRole('button', { name: 'Phê duyệt toàn bộ nhóm' }));
  const dialog = await screen.findByRole('dialog', { name: 'Phê duyệt toàn bộ nhóm?' });
  fireEvent.click(await within(dialog).findByRole('checkbox'));
  await waitFor(() =>
    expect(within(dialog).getByRole('button', { name: 'Xác nhận phê duyệt' })).toBeEnabled(),
  );
  fireEvent.click(within(dialog).getByRole('button', { name: 'Trang sau' }));
  expect(within(dialog).getByRole('button', { name: 'Xác nhận phê duyệt' })).toBeEnabled();
  expect(h.commands).toEqual([]);
});

test('selecting the active adjustment case retains its loaded editor', async () => {
  adjustmentFixture({ actor: 'officer', state: 'DRAFT' });
  await openChanges();
  fireEvent.click(screen.getByRole('button', { name: /^Đề nghị 1/ }));
  expect(screen.getByRole('heading', { name: 'Bản nháp · Phiên bản 2' })).toBeInTheDocument();
});

test.each(['31/02/2099 20:00', '14/01/2099 99:99'])(
  'an invalid proposed kickoff remains available for correction after blur and failed save: %s',
  async (invalidText) => {
    const h = adjustmentFixture({ actor: 'officer', state: 'DRAFT' });
    await openChanges();
    const input = screen.getByRole('textbox', {
      name: 'Giờ đề xuất · Vòng 1: Manchester United – Chelsea',
    });
    fireEvent.change(input, { target: { value: invalidText } });
    fireEvent.blur(input);
    fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
    await screen.findByRole('alert');
    expect(input).toHaveValue(invalidText);
    expect(h.commands).toEqual([]);
    fireEvent.click(
      within(input.closest('.ant-picker') as HTMLElement).getByRole('button', { name: 'Xóa' }),
    );
    expect(input).toHaveValue('');
  },
);

test('Draft conflict comparison exposes proposed venue/time/basis and added or removed Matches', async () => {
  adjustmentFixture({ actor: 'officer', state: 'DRAFT', fail: 409, draftDrift: true });
  await openChanges();
  fireEvent.change(screen.getByRole('textbox', { name: 'Lý do điều chỉnh' }), {
    target: { value: 'Chỉnh sửa đang giữ.' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
  await screen.findByRole('alert');
  fireEvent.click(screen.getByRole('button', { name: 'Tải lại để xem xét' }));
  const table = await screen.findByRole('table', { name: 'Đã xem và hiện tại' });
  expect(within(table).getByText('Căn cứ mới của người sửa khác.')).toBeInTheDocument();
  expect(within(table).getByText(/WEM · Wembley Stadium/)).toBeInTheDocument();
  expect(within(table).getByText(/04\/01\/2099 20:00/)).toBeInTheDocument();
  expect(within(table).getByText('Không có trong bản đã xem')).toBeInTheDocument();
  expect(within(table).getByText('Đã loại khỏi đề nghị')).toBeInTheDocument();
});

test('current schedule filters by HCM date, restores date on tab return, and labels club options without undefined', async () => {
  adjustmentFixture();
  await openChanges();
  expect(screen.getByText('Người tham gia chỉnh sửa')).toBeInTheDocument();
  expect(screen.getByText('05/12/2026 09:15')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Lịch chính thức' }));
  const table = await screen.findByRole('table', { name: 'Lịch chính thức' });
  const clubSelect = screen.getByRole('combobox', { name: 'Câu lạc bộ' });
  fireEvent.mouseDown(clubSelect);
  expect(await screen.findByRole('option', { name: 'Manchester United' })).toBeInTheDocument();
  expect(screen.queryByRole('option', { name: /undefined/i })).not.toBeInTheDocument();
  fireEvent.keyDown(clubSelect, { key: 'Escape' });
  fireEvent.change(screen.getByRole('textbox', { name: 'Ngày thi đấu' }), {
    target: { value: '02/01/2099' },
  });
  expect(within(table).getAllByRole('row')).toHaveLength(1);
  fireEvent.click(screen.getByRole('button', { name: 'Đề nghị điều chỉnh' }));
  await screen.findByRole('region', { name: 'Soạn đề nghị điều chỉnh' });
  fireEvent.click(screen.getByRole('button', { name: 'Lịch chính thức' }));
  const restoredTable = await screen.findByRole('table', { name: 'Lịch chính thức' });
  expect(screen.getByRole('textbox', { name: 'Ngày thi đấu' })).toHaveValue('02/01/2099');
  expect(within(restoredTable).getAllByRole('row')).toHaveLength(1);
});

test('a stale Draft save preserves edits until explicit current-version adoption', async () => {
  const h = adjustmentFixture({ actor: 'officer', state: 'DRAFT', fail: 409 });
  await openChanges();
  fireEvent.change(screen.getByRole('textbox', { name: 'Lý do điều chỉnh' }), {
    target: { value: 'Nội dung chưa được lưu.' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
  await screen.findByRole('alert');
  fireEvent.click(screen.getByRole('button', { name: 'Tải lại để xem xét' }));
  await screen.findByRole('table', { name: 'Đã xem và hiện tại' });
  expect(screen.getByRole('textbox', { name: 'Lý do điều chỉnh' })).toHaveValue(
    'Nội dung chưa được lưu.',
  );
  fireEvent.click(screen.getByRole('button', { name: 'Dùng bản hiện tại để xem xét' }));
  await waitFor(() =>
    expect(screen.getByRole('textbox', { name: 'Lý do điều chỉnh' })).toHaveValue(
      'Điều chỉnh lịch tổ chức.',
    ),
  );
  expect(h.commands).toHaveLength(1);
});
// Wait for the requested detail read before looking for its commands; the 20s test budget stays unchanged.
async function openChanges() {
  fireEvent.click(
    await screen.findByRole('button', { name: 'Đề nghị điều chỉnh' }, { timeout: 10000 }),
  );
  await screen.findByRole('region', { name: 'Soạn đề nghị điều chỉnh' }, { timeout: 10000 });
}

test('clearing optional supporting basis sends an explicit clear', async () => {
  const h = adjustmentFixture({ actor: 'officer', state: 'DRAFT' });
  await openChanges();
  fireEvent.change(
    await screen.findByRole('textbox', { name: 'Căn cứ đề nghị (không bắt buộc)' }),
    { target: { value: '' } },
  );
  fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
  await screen.findByRole('heading', { name: 'Bản nháp · Phiên bản 2' });
  await waitFor(() => expect(h.commands).toHaveLength(1));
  expect(h.commands[0].body.supportingBasis).toBeNull();
});

test('another authorized officer can reconcile a lost save of a Draft they did not prepare', async () => {
  const h = adjustmentFixture({ actor: 'otherOfficer', state: 'DRAFT', unknown: true });
  await openChanges();
  fireEvent.change(await screen.findByRole('textbox', { name: 'Lý do điều chỉnh' }), {
    target: { value: 'Lưu bởi người sửa được phân công.' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
  await screen.findByText('Chưa xác định được kết quả lưu');
  fireEvent.click(screen.getByRole('button', { name: 'Đối chiếu bản đã gửi' }));
  await waitFor(() =>
    expect(screen.queryByText('Chưa xác định được kết quả lưu')).not.toBeInTheDocument(),
  );
  expect(h.commands).toHaveLength(1);
});
test.each(['exact match only', 'newer unkeyed copy first'])(
  'a lost successor creation can reconcile a new version starting at revision one (%s)',
  async (historyOrder) => {
    const h = adjustmentFixture({
      actor: 'officer',
      state: 'RETURNED',
      unknown: true,
    });
    await openChanges();
    fireEvent.click(await screen.findByRole('button', { name: 'Tạo bản nháp kế tiếp' }));
    fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
    await screen.findByText('Chưa xác định được kết quả lưu');
    if (historyOrder === 'newer unkeyed copy first') {
      h.history.unshift({
        ...h.history[0],
        id: id(801),
        occurredAt: '2026-12-05T03:16:00.000Z',
        after: { versionId: id(5), revision: '1' },
      });
    }
    fireEvent.click(screen.getByRole('button', { name: 'Đối chiếu bản đã gửi' }));
    await screen.findByRole('heading', { name: 'Bản nháp · Phiên bản 3' });
    expect(h.commands).toHaveLength(1);
  },
);
test('read authority lost immediately after save clears protected content', async () => {
  adjustmentFixture({ actor: 'officer', state: 'DRAFT', forbiddenRefresh: true });
  await openChanges();
  fireEvent.change(await screen.findByRole('textbox', { name: 'Lý do điều chỉnh' }), {
    target: { value: 'Lưu trước khi mất quyền.' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
  await screen.findByText('Bạn không còn quyền xem lịch của mùa giải này.');
  expect(screen.queryByText('Trần Khánh Linh · NV031')).not.toBeInTheDocument();
});

test('confirmed discard resets an existing saved Draft and restores its navigation guard', async () => {
  adjustmentFixture({ actor: 'officer', state: 'DRAFT' });
  await openChanges();
  const reason = await screen.findByRole('textbox', { name: 'Lý do điều chỉnh' });
  fireEvent.change(reason, { target: { value: 'Thay đổi chưa lưu.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Hủy chỉnh sửa' }));
  const dialog = await screen.findByRole('dialog', { name: 'Bỏ thay đổi chưa lưu?' });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Bỏ thay đổi và tiếp tục' }));
  await waitFor(() =>
    expect(screen.getByRole('textbox', { name: 'Lý do điều chỉnh' })).toHaveValue(
      'Điều chỉnh lịch tổ chức.',
    ),
  );
});

test('a known rejected no-play decision allows correction and retry without losing inputs', async () => {
  const h = adjustmentFixture({ overdue: true, fail: 400 });
  await openChanges();
  fireEvent.click(await screen.findByRole('button', { name: 'Phê duyệt toàn bộ nhóm' }));
  const dialog = await screen.findByRole('dialog', { name: 'Phê duyệt toàn bộ nhóm?' });
  const inputs = await within(dialog).findAllByRole('textbox', {
    name: /Căn cứ xác nhận chưa thi đấu/,
  });
  inputs.forEach((i) => fireEvent.change(i, { target: { value: 'Căn cứ ban đầu.' } }));
  const confirm = within(dialog).getByRole('button', { name: 'Xác nhận phê duyệt' });
  await waitFor(() => expect(confirm).toBeEnabled());
  fireEvent.click(confirm);
  await within(dialog).findByRole('alert');
  h.options.fail = undefined;
  inputs.forEach((i) => fireEvent.change(i, { target: { value: 'Căn cứ đã bổ sung.' } }));
  await waitFor(() => expect(confirm).toBeEnabled());
  fireEvent.click(confirm);
  await screen.findByRole('heading', { name: 'Đã duyệt · Phiên bản 2' });
  expect((h.commands[1].body.noPlayEvidence as { summary: string }[])[0].summary).toBe(
    'Căn cứ đã bổ sung.',
  );
});

test('an uncertain submission resolves its exact history transition even when retry conflicts', async () => {
  const h = adjustmentFixture({ actor: 'officer', state: 'DRAFT', unknown: true });
  await openChanges();
  fireEvent.click(await screen.findByRole('button', { name: 'Nộp xét duyệt' }));
  const dialog = await screen.findByRole('dialog', { name: 'Nộp đề nghị điều chỉnh?' });
  const confirm = within(dialog).getByRole('button', { name: 'Xác nhận nộp xét duyệt' });
  await waitFor(() => expect(confirm).toBeEnabled());
  fireEvent.click(confirm);
  await within(dialog).findByText(/Chưa xác định được kết quả/);
  h.options.fail = 409;
  fireEvent.click(within(dialog).getByRole('button', { name: 'Xác minh lại kết quả' }));
  await within(dialog).findByText('Cơ sở xử lý đã thay đổi. Vui lòng tải lại.');
  expect(within(dialog).getByRole('button', { name: 'Hủy' })).toBeDisabled();
  fireEvent.click(within(dialog).getByRole('button', { name: 'Đối chiếu kết quả đã gửi' }));
  await screen.findByRole('heading', { name: 'Chờ duyệt · Phiên bản 2' });
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(h.commands[0]).toEqual(h.commands[1]);
});

test('historical versions retain their own saved reason and stay read-only', async () => {
  adjustmentFixture({ historicalVersion: true });
  await openChanges();
  fireEvent.click(await screen.findByRole('button', { name: 'Phiên bản 1 · Trả lại bổ sung' }));
  await screen.findByRole('heading', { name: 'Trả lại bổ sung · Phiên bản 1' });
  expect(screen.getByText('Lý do của phiên bản trước.')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Phê duyệt toàn bộ nhóm' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Phiên bản 2 · Chờ duyệt' }));
  await screen.findByRole('heading', { name: 'Chờ duyệt · Phiên bản 2' });
});

test('a competing Pending proposal is visible without treating it as a capacity reservation', async () => {
  const h = adjustmentFixture({ competing: true });
  await openChanges();
  expect(
    await screen.findByText(/Có đề nghị khác đang chờ duyệt cùng chọn 1 trận/),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Phê duyệt toàn bộ nhóm' }));
  const dialog = await screen.findByRole('dialog', { name: 'Phê duyệt toàn bộ nhóm?' });
  await waitFor(() =>
    expect(within(dialog).getByRole('button', { name: 'Xác nhận phê duyệt' })).toBeEnabled(),
  );
  expect(h.commands).toEqual([]);
});

test('a returned proposal creates an explicit successor with current Match basis and preserves its predecessor', async () => {
  const h = adjustmentFixture({ actor: 'officer', state: 'RETURNED' });
  const predecessor = h.detail().version.id;
  h.matches[0].revision = '2';
  h.matches[0].scheduleRevisionId = '00000000-0000-4000-8000-000000009998';
  await openChanges();
  fireEvent.click(await screen.findByRole('button', { name: 'Tạo bản nháp kế tiếp' }));
  expect(await screen.findByText(/Bản nháp kế tiếp dùng lịch hiện tại/)).toBeInTheDocument();
  expect(h.commands).toEqual([]);
  fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
  await screen.findByRole('heading', { name: 'Bản nháp · Phiên bản 3' });
  expect(h.commands[0].path).toMatch(/\/versions$/);
  expect(h.commands[0].body).toMatchObject({
    predecessorVersionId: predecessor,
    expectedRevision: '2',
    items: [
      {
        matchId: h.matches[0].id,
        expectedMatchRevision: '2',
        expectedScheduleRevisionId: h.matches[0].scheduleRevisionId,
      },
      { matchId: h.matches[20].id },
    ],
  });
  fireEvent.click(screen.getByRole('button', { name: 'Phiên bản 2 · Trả lại bổ sung' }));
  expect(
    await screen.findByRole('heading', { name: 'Trả lại bổ sung · Phiên bản 2' }),
  ).toBeInTheDocument();
  expect(screen.getByText('Lý do điều chỉnh:').parentElement).toHaveTextContent(
    'Điều chỉnh lịch tổ chức.',
  );
});

test.each([{ badValidation: true }, { incomplete: true }])(
  'a mismatched or truncated validation cannot authorize approval: %j',
  async (options) => {
    const h = adjustmentFixture(options);
    await openChanges();
    fireEvent.click(await screen.findByRole('button', { name: 'Phê duyệt toàn bộ nhóm' }));
    const dialog = await screen.findByRole('dialog', { name: 'Phê duyệt toàn bộ nhóm?' });
    await within(dialog).findByRole('alert');
    expect(within(dialog).getByRole('button', { name: 'Xác nhận phê duyệt' })).toBeDisabled();
    expect(h.commands).toEqual([]);
  },
);

test.each(['editor', 'reader', 'officer'] as const)(
  '%s has no independent decision commands',
  async (actor) => {
    adjustmentFixture({ actor });
    await openChanges();
    await screen.findByRole('heading', { name: 'Chờ duyệt · Phiên bản 2' });
    expect(
      screen.queryByRole('button', { name: 'Phê duyệt toàn bộ nhóm' }),
    ).not.toBeInTheDocument();
  },
);

test('cancel and a known successful decision refresh never repeat an approval', async () => {
  const h = adjustmentFixture({ failRefresh: true });
  await openChanges();
  fireEvent.click(await screen.findByRole('button', { name: 'Phê duyệt toàn bộ nhóm' }));
  let dialog = await screen.findByRole('dialog', { name: 'Phê duyệt toàn bộ nhóm?' });
  await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Hủy' })).toBeEnabled());
  fireEvent.click(within(dialog).getByRole('button', { name: 'Hủy' }));
  expect(h.commands).toEqual([]);
  fireEvent.click(screen.getByRole('button', { name: 'Phê duyệt toàn bộ nhóm' }));
  dialog = await screen.findByRole('dialog', { name: 'Phê duyệt toàn bộ nhóm?' });
  const confirm = within(dialog).getByRole('button', { name: 'Xác nhận phê duyệt' });
  await waitFor(() => expect(confirm).toBeEnabled());
  fireEvent.click(confirm);
  fireEvent.click(confirm);
  await within(dialog).findByText('Đã ghi nhận kết quả, cần tải lại đề nghị');
  expect(h.commands).toHaveLength(1);
  h.options.failRefresh = false;
  fireEvent.click(within(dialog).getByRole('button', { name: 'Tải lại để xem xét' }));
  await screen.findByRole('heading', { name: 'Đã duyệt · Phiên bản 2' });
  expect(h.commands).toHaveLength(1);
});

test('lost session removes protected proposal content and offers no replay', async () => {
  const h = adjustmentFixture({ fail: 401 });
  await openChanges();
  fireEvent.click(await screen.findByRole('button', { name: 'Phê duyệt toàn bộ nhóm' }));
  const dialog = await screen.findByRole('dialog', { name: 'Phê duyệt toàn bộ nhóm?' });
  const confirm = within(dialog).getByRole('button', { name: 'Xác nhận phê duyệt' });
  await waitFor(() => expect(confirm).toBeEnabled());
  fireEvent.click(confirm);
  await waitFor(() =>
    expect(screen.queryByText('Trần Khánh Linh · NV031')).not.toBeInTheDocument(),
  );
  expect(h.commands).toHaveLength(1);
});

test('an uncertain Draft save is resolved by exact saved content without repeating the write', async () => {
  const h = adjustmentFixture({ actor: 'officer', state: 'DRAFT', unknown: true });
  await openChanges();
  const reason = await screen.findByRole('textbox', { name: 'Lý do điều chỉnh' });
  fireEvent.change(reason, { target: { value: 'Lý do đã cập nhật.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
  await screen.findByText('Chưa xác định được kết quả lưu');
  expect(reason).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Đối chiếu bản đã gửi' }));
  await waitFor(() =>
    expect(screen.queryByText('Chưa xác định được kết quả lưu')).not.toBeInTheDocument(),
  );
  expect(screen.getByRole('textbox', { name: 'Lý do điều chỉnh' })).toHaveValue(
    'Lý do đã cập nhật.',
  );
  expect(h.commands).toHaveLength(1);
});

test('complete saved validation keeps fixture 380 reachable and navigates to its selected row', async () => {
  adjustmentFixture({ total: 380, allSelected: true, lastFinding: true });
  await openChanges();
  fireEvent.click(await screen.findByRole('button', { name: 'Kiểm tra toàn bộ bản đã lưu' }));
  const findings = await screen.findByRole('region', { name: 'Kết quả kiểm tra đề nghị' });
  expect(within(findings).getByText(/380 \/ 380/)).toBeInTheDocument();
  fireEvent.click(within(findings).getByRole('button', { name: 'Đến trận đấu' }));
  const table = screen.getByRole('table', { name: 'Toàn bộ nhóm điều chỉnh' });
  expect(within(table).getByText('Vòng 380: Manchester United – Chelsea')).toBeInTheDocument();
});

test('approval acknowledges every saved out-of-season Match before committing', async () => {
  const h = adjustmentFixture({ outside: true });
  await openChanges();
  fireEvent.click(await screen.findByRole('button', { name: 'Phê duyệt toàn bộ nhóm' }));
  const dialog = await screen.findByRole('dialog', { name: 'Phê duyệt toàn bộ nhóm?' });
  const confirm = within(dialog).getByRole('button', { name: 'Xác nhận phê duyệt' });
  const acknowledgement = await within(dialog).findByRole('checkbox', {
    name: /chấp nhận.*ngoài thời gian mùa giải/,
  });
  expect(confirm).toBeDisabled();
  fireEvent.click(acknowledgement);
  await waitFor(() => expect(confirm).toBeEnabled());
  fireEvent.click(confirm);
  await screen.findByRole('heading', { name: 'Đã duyệt · Phiên bản 2' });
  expect(h.commands[0].body.acknowledgedOutsideSeasonItemIds).toEqual([
    h.detail().version.items[0].id,
  ]);
});

test('a competing approval compares current allocation before explicit adoption and never retargets the command', async () => {
  const h = adjustmentFixture({ fail: 409 });
  await openChanges();
  fireEvent.click(await screen.findByRole('button', { name: 'Phê duyệt toàn bộ nhóm' }));
  const dialog = await screen.findByRole('dialog', { name: 'Phê duyệt toàn bộ nhóm?' });
  const confirm = within(dialog).getByRole('button', { name: 'Xác nhận phê duyệt' });
  await waitFor(() => expect(confirm).toBeEnabled());
  fireEvent.click(confirm);
  await within(dialog).findByText('Căn cứ hiện tại đã thay đổi');
  h.matches[0].revision = '2';
  h.matches[0].scheduleRevisionId = '00000000-0000-4000-8000-000000009999';
  h.matches[0].scheduledAt = '2099-01-03T13:00:00.000Z';
  fireEvent.click(within(dialog).getByRole('button', { name: 'Tải lại để xem xét' }));
  const comparison = await within(dialog).findByRole('table', { name: 'Đã xem và hiện tại' });
  expect(within(comparison).getByText('03/01/2099 20:00')).toBeInTheDocument();
  expect(h.commands).toHaveLength(1);
  expect(confirm).toBeDisabled();
  fireEvent.click(within(dialog).getByRole('button', { name: 'Dùng bản hiện tại để xem xét' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(h.commands).toHaveLength(1);
});

test('returning to the current schedule clears only selections with changed revisions', async () => {
  const h = adjustmentFixture({ actor: 'officer', create: true, total: 3 });
  fireEvent.click(
    await screen.findByRole('button', { name: 'Lịch chính thức' }, { timeout: 10000 }),
  );
  const table = await screen.findByRole('table', { name: 'Lịch chính thức' });
  within(table)
    .getAllByRole('checkbox')
    .forEach((checkbox) => fireEvent.click(checkbox));
  fireEvent.click(screen.getByRole('button', { name: 'Đề nghị điều chỉnh' }));

  h.matches[0].revision = '2';
  h.matches[1].scheduleRevisionId = id(9999);
  h.matches[1].scheduledAt = '2099-01-03T13:00:00.000Z';
  fireEvent.click(screen.getByRole('button', { name: 'Lịch chính thức' }));

  const refreshedTable = screen.getByRole('table', { name: 'Lịch chính thức' });
  await within(refreshedTable).findByText('03/01/2099 20:00');
  const [matchChanged, allocationChanged, unchanged] =
    within(refreshedTable).getAllByRole('checkbox');
  expect(matchChanged).not.toBeChecked();
  expect(allocationChanged).not.toBeChecked();
  expect(unchanged).toBeChecked();
  expect(screen.getByRole('button', { name: 'Đề nghị điều chỉnh 1 trận' })).toBeEnabled();
});

test('a denied request list does not obscure an authorized current schedule', async () => {
  adjustmentFixture({ actor: 'officer', denyRequests: true });
  fireEvent.click(
    await screen.findByRole('button', { name: 'Đề nghị điều chỉnh' }, { timeout: 10000 }),
  );
  await screen.findByText('Bạn không còn quyền xem lịch của mùa giải này.');
  fireEvent.click(screen.getByRole('button', { name: 'Lịch chính thức' }));
  await screen.findByRole('table', { name: 'Lịch chính thức' });
});

test('reopening an adjustment retries a failed venue lookup for the same match', async () => {
  const h = adjustmentFixture({ actor: 'officer', create: true, failVenues: true });
  fireEvent.click(
    await screen.findByRole('button', { name: 'Lịch chính thức' }, { timeout: 10000 }),
  );
  const table = await screen.findByRole('table', { name: 'Lịch chính thức' });
  fireEvent.click(within(table).getAllByRole('checkbox')[0]);
  const open = () =>
    fireEvent.click(screen.getByRole('button', { name: 'Đề nghị điều chỉnh 1 trận' }));
  open();
  const editor = await screen.findByRole('region', { name: 'Soạn đề nghị điều chỉnh' });
  await within(editor).findByRole('alert');
  h.options.failVenues = false;
  fireEvent.click(screen.getByRole('button', { name: 'Hủy chỉnh sửa' }));
  const discard = await screen.findByRole('dialog', { name: 'Bỏ thay đổi chưa lưu?' });
  fireEvent.click(within(discard).getByRole('button', { name: 'Bỏ thay đổi và tiếp tục' }));
  open();
  await waitFor(() => expect(screen.getByRole('combobox', { name: /Sân đề xuất/ })).toBeEnabled());
});

test('an officer selects Matches across pages and creates exactly the same-season whole set', async () => {
  const h = adjustmentFixture({ actor: 'officer', create: true });
  fireEvent.click(
    await screen.findByRole('button', { name: 'Lịch chính thức' }, { timeout: 10000 }),
  );
  const table = await screen.findByRole('table', { name: 'Lịch chính thức' });
  fireEvent.click(within(table).getAllByRole('checkbox')[0]);
  const venueReads = () =>
    h.fetcher.mock.calls.filter(([url]) =>
      new URL(String(url), 'https://whistle.test').pathname.endsWith('/stadiums'),
    ).length;
  expect(venueReads()).toBe(1);
  fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }));
  const last = await within(table).findByRole('checkbox');
  fireEvent.click(last);
  fireEvent.click(screen.getByRole('button', { name: 'Đề nghị điều chỉnh 2 trận' }));
  const editor = await screen.findByRole('region', { name: 'Soạn đề nghị điều chỉnh' });
  expect(venueReads()).toBe(1);
  const comparison = within(editor).getByRole('table', { name: 'Toàn bộ nhóm điều chỉnh' });
  expect(within(comparison).getAllByRole('row')).toHaveLength(3);
  fireEvent.change(within(editor).getByRole('textbox', { name: 'Lý do điều chỉnh' }), {
    target: { value: 'Điều chỉnh hai trận đã chọn.' },
  });
  fireEvent.click(within(editor).getByRole('button', { name: 'Lưu bản nháp' }));
  await screen.findByRole('heading', { name: 'Bản nháp · Phiên bản 1' });
  expect(
    h.fetcher.mock.calls.filter(
      ([url, init]) =>
        (init?.method ?? 'GET') === 'GET' &&
        new URL(String(url), 'https://whistle.test').pathname.endsWith(
          '/schedule-adjustment-requests/' + requestId,
        ),
    ),
  ).toHaveLength(1);
  expect(h.commands[0].body).toMatchObject({
    action: 'ALLOCATE',
    reason: 'Điều chỉnh hai trận đã chọn.',
    items: [
      {
        matchId: h.matches[0].id,
        expectedMatchRevision: '1',
        expectedScheduleRevisionId: h.matches[0].scheduleRevisionId,
      },
      {
        matchId: h.matches[20].id,
        expectedMatchRevision: '1',
        expectedScheduleRevisionId: h.matches[20].scheduleRevisionId,
      },
    ],
  });
});

test('unknown approval freezes evidence and navigation and recovers with the identical key and intent', async () => {
  const h = adjustmentFixture({ overdue: true, unknown: true });
  await openChanges();
  fireEvent.click(await screen.findByRole('button', { name: 'Phê duyệt toàn bộ nhóm' }));
  const dialog = await screen.findByRole('dialog', { name: 'Phê duyệt toàn bộ nhóm?' });
  const inputs = await within(dialog).findAllByRole('textbox', {
    name: /Căn cứ xác nhận chưa thi đấu/,
  });
  inputs.forEach((input) => fireEvent.change(input, { target: { value: 'Đã xác minh tại sân.' } }));
  const confirm = within(dialog).getByRole('button', { name: 'Xác nhận phê duyệt' });
  await waitFor(() => expect(confirm).toBeEnabled());
  fireEvent.click(confirm);
  await within(dialog).findByText('Chưa xác định được kết quả phê duyệt');
  expect(inputs[0]).toBeDisabled();
  expect(within(dialog).getByRole('button', { name: 'Hủy' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Lịch chính thức' })).toBeDisabled();
  h.options.unknown = false;
  fireEvent.click(within(dialog).getByRole('button', { name: 'Xác minh lại kết quả' }));
  await screen.findByRole('heading', { name: 'Đã duyệt · Phiên bản 2' });
  expect(h.commands).toHaveLength(2);
  expect(h.commands[0]).toEqual(h.commands[1]);
});

test('overdue Matches require separate positive no-play evidence without changing the saved proposal', async () => {
  const h = adjustmentFixture({ overdue: true });
  await openChanges();
  fireEvent.click(await screen.findByRole('button', { name: 'Phê duyệt toàn bộ nhóm' }));
  const dialog = await screen.findByRole('dialog', { name: 'Phê duyệt toàn bộ nhóm?' });
  const confirm = within(dialog).getByRole('button', { name: 'Xác nhận phê duyệt' });
  const evidence = await within(dialog).findAllByRole('textbox', {
    name: /Căn cứ xác nhận chưa thi đấu/,
  });
  expect(evidence).toHaveLength(2);
  expect(confirm).toBeDisabled();
  evidence.forEach((input) =>
    fireEvent.change(input, { target: { value: 'Giám sát xác nhận trận chưa bắt đầu.' } }),
  );
  await waitFor(() => expect(confirm).toBeEnabled());
  fireEvent.click(confirm);
  await screen.findByRole('heading', { name: 'Đã duyệt · Phiên bản 2' });
  expect(h.commands[0].body.noPlayEvidence).toEqual(
    h.detail().version.items.map((i) => ({
      matchId: i.matchId,
      summary: 'Giám sát xác nhận trận chưa bắt đầu.',
    })),
  );
  expect(h.detail().version.reason).toBe('Điều chỉnh lịch tổ chức.');
});

test('an independent delegated reviewer inspects all saved Matches and approves the exact version', async () => {
  const h = adjustmentFixture();
  await openChanges();
  const editor = await screen.findByRole('region', { name: 'Soạn đề nghị điều chỉnh' });
  expect(within(editor).getByText('Trần Khánh Linh · NV031')).toBeInTheDocument();
  expect(within(editor).queryByRole('textbox')).not.toBeInTheDocument();
  expect(within(editor).getByText('Vòng 21: Manchester United – Chelsea')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Phê duyệt toàn bộ nhóm' }));
  const dialog = await screen.findByRole('dialog', { name: 'Phê duyệt toàn bộ nhóm?' });
  const confirm = within(dialog).getByRole('button', { name: 'Xác nhận phê duyệt' });
  await waitFor(() => expect(confirm).toBeEnabled());
  fireEvent.click(confirm);
  await screen.findByRole('heading', { name: 'Đã duyệt · Phiên bản 2' });
  expect(h.commands[0].body).toEqual({
    submittedVersionId: h.detail().version.id,
    expectedRevision: '2',
    reviewedContentDigest: 'a'.repeat(64),
    reviewedBasisDigest: 'b'.repeat(64),
    acknowledgedOutsideSeasonItemIds: [],
    noPlayEvidence: [],
  });
  expect(h.commands[0].key).toMatch(/^[0-9a-f-]{36}$/);
});

test('savedContentDigest matches Node SHA-256 on Vietnamese UTF-8 payloads', () => {
  const item = {
    matchId: '00000000-0000-4000-8000-000000000100',
    expectedScheduleRevisionId: '00000000-0000-4000-8000-000000000200',
    expectedMatchRevision: '1',
    proposedAt: '2099-01-02T13:00:00.000Z',
    proposedStadiumId: '00000000-0000-4000-8000-000000000020',
  };
  const canonical = JSON.stringify({
    action: 'ALLOCATE',
    items: [
      [
        item.matchId,
        item.expectedScheduleRevisionId,
        item.expectedMatchRevision,
        item.proposedAt,
        item.proposedStadiumId,
      ],
    ],
    reason: 'Điều chỉnh lịch thi đấu mùa giải.',
    supportingBasis: 'Căn cứ phối hợp sân.',
  });
  expect(
    savedContentDigest({
      action: 'ALLOCATE',
      reason: 'Điều chỉnh lịch thi đấu mùa giải.',
      supportingBasis: 'Căn cứ phối hợp sân.',
      items: [item],
    }),
  ).toBe(createHash('sha256').update(canonical).digest('hex'));
});

test('an uncertain new proposal save that never reached the server exits unknown via same-key retry without duplication', async () => {
  const h = adjustmentFixture({ actor: 'officer', create: true, unknownBeforeWrite: true });
  fireEvent.click(
    await screen.findByRole('button', { name: 'Lịch chính thức' }, { timeout: 10000 }),
  );
  const table = await screen.findByRole('table', { name: 'Lịch chính thức' });
  fireEvent.click(within(table).getAllByRole('checkbox')[0]);
  fireEvent.click(screen.getByRole('button', { name: 'Đề nghị điều chỉnh 1 trận' }));
  const editor = await screen.findByRole('region', { name: 'Soạn đề nghị điều chỉnh' });
  fireEvent.change(within(editor).getByRole('textbox', { name: 'Lý do điều chỉnh' }), {
    target: { value: 'Đề nghị mới bị rớt kết nối trước khi đến máy chủ.' },
  });
  fireEvent.click(within(editor).getByRole('button', { name: 'Lưu bản nháp' }));
  await screen.findByText('Chưa xác định được kết quả lưu');
  expect(within(editor).getByRole('button', { name: 'Hủy chỉnh sửa' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Đối chiếu bản đã gửi' }));
  await screen.findByRole('alert');
  fireEvent.click(screen.getByRole('button', { name: 'Xác minh lại kết quả' }));
  await screen.findByRole('heading', { name: 'Bản nháp · Phiên bản 1' });
  expect(h.commands).toHaveLength(2);
  expect(h.commands[0].key).toMatch(/^[0-9a-f-]{36}$/);
  expect(h.commands[1].key).toBe(h.commands[0].key);
  expect(h.commands[1].body).toEqual(h.commands[0].body);
  expect(screen.getByRole('textbox', { name: 'Lý do điều chỉnh' })).toHaveValue(
    'Đề nghị mới bị rớt kết nối trước khi đến máy chủ.',
  );
  expect(screen.getByRole('button', { name: 'Hủy chỉnh sửa' })).toBeEnabled();
});

test('an uncertain Draft save rejected with 409 on same-key retry unlocks unknown into conflict review', async () => {
  const h = adjustmentFixture({
    actor: 'officer',
    state: 'DRAFT',
    unknownBeforeWrite: true,
  });
  await openChanges();
  fireEvent.change(await screen.findByRole('textbox', { name: 'Lý do điều chỉnh' }), {
    target: { value: 'Chỉnh sửa chưa tới máy chủ.' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
  await screen.findByText('Chưa xác định được kết quả lưu');
  h.options.fail = 409;
  h.options.failureCode = 'REVISION_CONFLICT';
  fireEvent.click(screen.getByRole('button', { name: 'Xác minh lại kết quả' }));
  await screen.findByText('Căn cứ hiện tại đã thay đổi');
  expect(screen.queryByText('Chưa xác định được kết quả lưu')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Hủy chỉnh sửa' })).toBeEnabled();
  expect(screen.getByRole('textbox', { name: 'Lý do điều chỉnh' })).toHaveValue(
    'Chỉnh sửa chưa tới máy chủ.',
  );
  expect(h.commands).toHaveLength(2);
  expect(h.commands[1].key).toBe(h.commands[0].key);
});

test('reconciling a committed revision after later edits exits unknown, compares later edits, and does not repeat the write', async () => {
  const h = adjustmentFixture({
    actor: 'officer',
    state: 'DRAFT',
    unknown: true,
    laterDraftEdit: true,
  });
  await openChanges();
  const reason = await screen.findByRole('textbox', { name: 'Lý do điều chỉnh' });
  fireEvent.change(reason, { target: { value: 'Bản lưu vòng 3 của tôi.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
  await screen.findByText('Chưa xác định được kết quả lưu');
  expect(screen.getByRole('button', { name: 'Lịch chính thức' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Đối chiếu bản đã gửi' }));
  await screen.findByText('Bản lưu của bạn đã hoàn tất, nhưng có chỉnh sửa mới hơn');
  expect(screen.queryByText('Chưa xác định được kết quả lưu')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Hủy chỉnh sửa' })).toBeEnabled();
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Lịch chính thức' })).toBeEnabled(),
  );
  expect(screen.getByRole('button', { name: 'Nộp xét duyệt' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Kiểm tra toàn bộ bản đã lưu' })).toBeDisabled();
  const comparison = screen.getByRole('table', { name: 'Đã xem và hiện tại' });
  expect(within(comparison).getByText('Bản lưu vòng 3 của tôi.')).toBeInTheDocument();
  expect(within(comparison).getByText('Chỉnh sửa sau đó của nhân viên khác.')).toBeInTheDocument();
  expect(within(comparison).getByText(/05\/01\/2099 20:00/)).toBeInTheDocument();
  expect(h.commands).toHaveLength(1);
  fireEvent.click(screen.getByRole('button', { name: 'Dùng bản hiện tại để xem xét' }));
  await waitFor(() =>
    expect(screen.getByRole('textbox', { name: 'Lý do điều chỉnh' })).toHaveValue(
      'Chỉnh sửa sau đó của nhân viên khác.',
    ),
  );
  expect(screen.getByRole('button', { name: 'Nộp xét duyệt' })).toBeEnabled();
  expect(h.commands).toHaveLength(1);
});

test('same-key retry after lost save with later edits replays committed revision and compares later edits before adoption', async () => {
  const h = adjustmentFixture({
    actor: 'officer',
    state: 'DRAFT',
    unknown: true,
    laterDraftEdit: true,
  });
  await openChanges();
  fireEvent.change(await screen.findByRole('textbox', { name: 'Lý do điều chỉnh' }), {
    target: { value: 'Bản lưu vòng 3 qua mã lệnh.' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
  await screen.findByText('Chưa xác định được kết quả lưu');
  h.options.unknown = false;
  fireEvent.click(screen.getByRole('button', { name: 'Xác minh lại kết quả' }));
  await screen.findByText('Bản lưu của bạn đã hoàn tất, nhưng có chỉnh sửa mới hơn');
  expect(h.commands).toHaveLength(2);
  expect(h.commands[1].key).toBe(h.commands[0].key);
  const comparison = screen.getByRole('table', { name: 'Đã xem và hiện tại' });
  expect(within(comparison).getByText('Bản lưu vòng 3 qua mã lệnh.')).toBeInTheDocument();
  expect(within(comparison).getByText('Chỉnh sửa sau đó của nhân viên khác.')).toBeInTheDocument();
  expect(h.detail().version.revision).toBe('4');
  expect(h.detail().version.reason).toBe('Chỉnh sửa sau đó của nhân viên khác.');
  fireEvent.click(screen.getByRole('button', { name: 'Dùng bản hiện tại để xem xét' }));
  await waitFor(() =>
    expect(screen.getByRole('textbox', { name: 'Lý do điều chỉnh' })).toHaveValue(
      'Chỉnh sửa sau đó của nhân viên khác.',
    ),
  );
});

test('create reconciliation does not adopt an identical proposal created under a different command key in another tab', async () => {
  const h = adjustmentFixture({ actor: 'officer', create: true, unknownBeforeWrite: true });
  fireEvent.click(
    await screen.findByRole('button', { name: 'Lịch chính thức' }, { timeout: 10000 }),
  );
  const table = await screen.findByRole('table', { name: 'Lịch chính thức' });
  fireEvent.click(within(table).getAllByRole('checkbox')[0]);
  fireEvent.click(screen.getByRole('button', { name: 'Đề nghị điều chỉnh 1 trận' }));
  const editor = await screen.findByRole('region', { name: 'Soạn đề nghị điều chỉnh' });
  fireEvent.change(within(editor).getByRole('textbox', { name: 'Lý do điều chỉnh' }), {
    target: { value: 'Đề nghị trùng nội dung ở tab khác.' },
  });
  fireEvent.click(within(editor).getByRole('button', { name: 'Lưu bản nháp' }));
  await screen.findByText('Chưa xác định được kết quả lưu');
  // Another tab creates an identical proposal under a different Idempotency-Key and another officer edits it.
  h.seedOtherTabCreate('Đề nghị trùng nội dung ở tab khác.', 0);
  fireEvent.click(screen.getByRole('button', { name: 'Đối chiếu bản đã gửi' }));
  await screen.findByRole('alert');
  expect(screen.getByText('Chưa xác định được kết quả lưu')).toBeInTheDocument();
  expect(screen.queryByText('Chỉnh sửa khác trên tab khác.')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Xác minh lại kết quả' })).toBeEnabled();
});

test('reconciliation does not adopt stale detail behind the verified history revision and allows retrying reconciliation', async () => {
  const h = adjustmentFixture({
    actor: 'officer',
    state: 'DRAFT',
    unknown: true,
    staleDetailOnce: true,
  });
  await openChanges();
  fireEvent.change(await screen.findByRole('textbox', { name: 'Lý do điều chỉnh' }), {
    target: { value: 'Bản lưu vòng 3 cần đọc lại mới.' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
  await screen.findByText('Chưa xác định được kết quả lưu');
  fireEvent.click(screen.getByRole('button', { name: 'Đối chiếu bản đã gửi' }));
  await screen.findByText(/chưa phản ánh lần lưu đã xác nhận/);
  expect(screen.getByText('Chưa xác định được kết quả lưu')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Đối chiếu bản đã gửi' }));
  await waitFor(() =>
    expect(screen.queryByText('Chưa xác định được kết quả lưu')).not.toBeInTheDocument(),
  );
  expect(screen.getByRole('textbox', { name: 'Lý do điều chỉnh' })).toHaveValue(
    'Bản lưu vòng 3 cần đọc lại mới.',
  );
  expect(h.commands).toHaveLength(1);
});

test('reloading a saved Draft disables the reload button while pending so duplicate overlapping reads cannot fire', async () => {
  const h = adjustmentFixture({ actor: 'officer', state: 'DRAFT', failRefresh: true });
  await openChanges();
  fireEvent.change(await screen.findByRole('textbox', { name: 'Lý do điều chỉnh' }), {
    target: { value: 'Lưu thành công nhưng lỗi tải lại.' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
  const reloadBtn = await screen.findByRole('button', { name: 'Tải lại bản đã lưu' });
  h.options.failRefresh = false;
  h.options.holdRefresh = true;
  fireEvent.click(reloadBtn);
  expect(reloadBtn).toBeDisabled();
  fireEvent.click(reloadBtn);
  expect(h.getRefreshReads()).toBe(1);
  h.releaseRefresh();
  await waitFor(() =>
    expect(screen.queryByRole('button', { name: 'Tải lại bản đã lưu' })).not.toBeInTheDocument(),
  );
  expect(screen.getByRole('textbox', { name: 'Lý do điều chỉnh' })).toHaveValue(
    'Lưu thành công nhưng lỗi tải lại.',
  );
});

test('entering the changes view refreshes adjustment proposals without reload or redundant requests', async () => {
  const h = adjustmentFixture({ actor: 'delegate', state: 'PENDING', create: true });
  fireEvent.click(
    await screen.findByRole('button', { name: 'Lịch chính thức' }, { timeout: 10000 }),
  );
  await screen.findByRole('table', { name: 'Lịch chính thức' });
  const listCalls = () =>
    h.fetcher.mock.calls.filter(([url, init]) => {
      const path = new URL(String(url), 'https://whistle.test').pathname;
      return path.endsWith('/schedule-adjustment-requests') && (init?.method ?? 'GET') === 'GET';
    }).length;
  expect(listCalls()).toBe(0);

  // Simulate another officer submitting a proposal while reviewer is on Lịch chính thức.
  h.options.create = false;
  fireEvent.click(screen.getByRole('button', { name: 'Đề nghị điều chỉnh' }));
  await screen.findByRole('heading', { name: 'Chờ duyệt · Phiên bản 2' });
  expect(listCalls()).toBe(1);

  // Switch back to current, then return when the list becomes empty.
  fireEvent.click(screen.getByRole('button', { name: 'Lịch chính thức' }));
  await screen.findByRole('table', { name: 'Lịch chính thức' });
  h.options.create = true;
  fireEvent.click(screen.getByRole('button', { name: 'Đề nghị điều chỉnh' }));
  await waitFor(() => expect(listCalls()).toBe(2));
  await waitFor(() =>
    expect(
      screen.queryByRole('heading', { name: 'Chờ duyệt · Phiên bản 2' }),
    ).not.toBeInTheDocument(),
  );
});

test('returning to the changes view refreshes the selected proposal state', async () => {
  const h = adjustmentFixture({ actor: 'delegate', state: 'PENDING' });
  await openChanges();
  await screen.findByRole('heading', { name: 'Chờ duyệt · Phiên bản 2' });
  const detailCalls = () =>
    h.fetcher.mock.calls.filter(([url, init]) => {
      const path = new URL(String(url), 'https://whistle.test').pathname;
      return (
        path === `/api/v1/schedule-adjustment-requests/${id(2)}` &&
        (init?.method ?? 'GET') === 'GET'
      );
    }).length;
  expect(detailCalls()).toBe(1);
  expect(
    h.fetcher.mock.calls.some(([url]) =>
      new URL(String(url), 'https://whistle.test').pathname.endsWith('/schedule'),
    ),
  ).toBe(false);

  // Switch away to Lịch chính thức, then simulate another actor updating the same proposal on the server.
  fireEvent.click(screen.getByRole('button', { name: 'Lịch chính thức' }));
  await screen.findByRole('table', { name: 'Lịch chính thức' });
  h.setState('APPROVED');

  // Returning to Đề nghị điều chỉnh refreshes both list and selected detail.
  fireEvent.click(screen.getByRole('button', { name: 'Đề nghị điều chỉnh' }));
  await screen.findByRole('heading', { name: 'Đã duyệt · Phiên bản 2' });
  expect(detailCalls()).toBe(2);
});

test('a pending entry refresh cannot replace the detail installed by approval', async () => {
  const h = adjustmentFixture({ actor: 'delegate', state: 'PENDING' });
  await openChanges();
  await screen.findByRole('heading', { name: 'Chờ duyệt · Phiên bản 2' });
  fireEvent.click(screen.getByRole('button', { name: 'Lịch chính thức' }));
  await screen.findByRole('table', { name: 'Lịch chính thức' });

  const release = h.holdNextDetail();
  const refreshCallIndex = h.fetcher.mock.calls.length;
  fireEvent.click(screen.getByRole('button', { name: 'Đề nghị điều chỉnh' }));
  await waitFor(() =>
    expect(
      h.fetcher.mock.calls
        .slice(refreshCallIndex)
        .some(
          ([url, init]) =>
            new URL(String(url), 'https://whistle.test').pathname ===
              `/api/v1/schedule-adjustment-requests/${id(2)}` && (init?.method ?? 'GET') === 'GET',
        ),
    ).toBe(true),
  );

  fireEvent.click(screen.getByRole('button', { name: 'Phê duyệt toàn bộ nhóm' }));
  const dialog = await screen.findByRole('dialog', { name: 'Phê duyệt toàn bộ nhóm?' });
  const confirm = within(dialog).getByRole('button', { name: 'Xác nhận phê duyệt' });
  await waitFor(() => expect(confirm).toBeEnabled());
  fireEvent.click(confirm);
  await screen.findByRole('heading', { name: 'Đã duyệt · Phiên bản 2' });

  await act(async () => release());
  expect(screen.getByRole('heading', { name: 'Đã duyệt · Phiên bản 2' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Phê duyệt toàn bộ nhóm' })).not.toBeInTheDocument();
});
