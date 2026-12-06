import { afterEach, expect, test, vi } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import { id, postponementFixture } from './phase-4-postponement.fixture';

afterEach(() => vi.unstubAllGlobals());
vi.setConfig({ testTimeout: 20000 });

test('Slice 1: published schedule distinguishes postponed historical time, creates and submits POSTPONE without replacement fields', async () => {
  const h = postponementFixture({ actor: 'officer', initialPostponed: true });

  fireEvent.click(
    await screen.findByRole('button', { name: 'Lịch chính thức' }, { timeout: 10000 }),
  );
  const table = await screen.findByRole('table', { name: 'Lịch chính thức' });
  const rows = within(table).getAllByRole('row');
  expect(within(rows[1]).getByText('Đã hoãn')).toBeInTheDocument();
  expect(within(rows[1]).getByText('Chưa xác định lịch mới')).toBeInTheDocument();
  expect(within(rows[1]).getByText(/Lịch cũ trước khi hoãn:/)).toBeInTheDocument();
  expect(
    within(rows[1]).getByText(/Sân cũ trước khi hoãn:.*EMI · Emirates Stadium/),
  ).toBeInTheDocument();

  // Date filter on historical date must not surface a postponed match as currently scheduled
  const dateInput = screen.getByLabelText('Ngày thi đấu');
  fireEvent.change(dateInput, { target: { value: '01/01/2099' } });
  expect(within(table).queryByText(/Manchester United – Chelsea/)).not.toBeInTheDocument();
  fireEvent.change(dateInput, { target: { value: '08/01/2099' } });
  expect(within(table).getByText(/Arsenal – Liverpool/)).toBeInTheDocument();
  fireEvent.change(dateInput, { target: { value: '' } });

  // Select NOT_STARTED match (Arsenal - Liverpool) and open postponement proposal
  const matchCheckboxes = within(table).getAllByRole('checkbox');
  fireEvent.click(matchCheckboxes[1]);
  const postponeButton = screen.getByRole('button', { name: 'Đề nghị hoãn 1 trận' });
  expect(postponeButton).toBeEnabled();
  fireEvent.click(postponeButton);

  expect(await screen.findByRole('heading', { name: 'Đề nghị hoãn trận mới' })).toBeInTheDocument();
  expect(
    screen.getByText(/Hoãn trận đấu · Giải phóng giờ và sân · Chưa xác định lịch mới/),
  ).toBeInTheDocument();
  expect(screen.queryByLabelText(/Giờ đề xuất/)).not.toBeInTheDocument();
  expect(screen.queryByLabelText(/Sân đề xuất/)).not.toBeInTheDocument();

  fireEvent.change(screen.getByRole('textbox', { name: 'Lý do điều chỉnh' }), {
    target: { value: 'Hoãn trận do thời tiết xấu' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));

  await screen.findByRole('heading', { name: 'Bản nháp · Phiên bản 1' });
  const createCmd = h.commands.find((c) => c.path.endsWith('/schedule-adjustment-requests'));
  expect(createCmd).toBeDefined();
  expect(createCmd!.body.action).toBe('POSTPONE');
  const sentItems = createCmd!.body.items as Record<string, unknown>[];
  expect(sentItems).toHaveLength(1);
  expect('proposedAt' in sentItems[0]).toBe(false);
  expect('proposedStadiumId' in sentItems[0]).toBe(false);

  // Submit and confirm pending postponement explicitly states current schedule remains effective
  fireEvent.click(screen.getByRole('button', { name: 'Nộp xét duyệt' }));
  const submitDialog = await screen.findByRole('dialog', { name: 'Nộp đề nghị hoãn trận?' });
  const confirmSubmit = within(submitDialog).getByRole('button', {
    name: 'Xác nhận nộp xét duyệt',
  });
  await vi.waitFor(() => expect(confirmSubmit).toBeEnabled(), { timeout: 5000 });
  fireEvent.click(confirmSubmit);

  await screen.findByRole('heading', { name: 'Chờ duyệt · Phiên bản 1' });
  expect(
    screen.getByText(/Trạng thái và lịch hiện tại vẫn có hiệu lực cho đến khi được duyệt/),
  ).toBeInTheDocument();
});

test('Slice 2: postponement approval, cancel preservation, overdue evidence, conflict comparison, and unknown-save recovery', async () => {
  const h = postponementFixture({ actor: 'delegate', overdue: true });
  h.seedCase({ action: 'POSTPONE', state: 'PENDING', matchIndex: 0 });

  fireEvent.click(
    await screen.findByRole('button', { name: 'Đề nghị điều chỉnh' }, { timeout: 10000 }),
  );
  await screen.findByRole('heading', { name: 'Chờ duyệt · Phiên bản 1' });

  // Cancel preserves PENDING state and sends no approval mutation
  fireEvent.click(screen.getByRole('button', { name: 'Phê duyệt hoãn toàn bộ nhóm' }));
  const cancelDialog = await screen.findByRole('dialog', { name: 'Phê duyệt hoãn toàn bộ nhóm?' });
  expect(
    within(cancelDialog).getByText(/Chuyển trạng thái sang Đã hoãn, giải phóng giờ và sân/),
  ).toBeInTheDocument();
  const evidenceInput = within(cancelDialog).getByRole('textbox', {
    name: /Căn cứ xác nhận chưa thi đấu/,
  });
  const confirmApprove = within(cancelDialog).getByRole('button', { name: 'Xác nhận phê duyệt' });
  await vi.waitFor(() => expect(confirmApprove).toBeDisabled(), { timeout: 5000 });
  fireEvent.click(within(cancelDialog).getByRole('button', { name: 'Hủy' }));
  expect(h.commands.filter((c) => c.path.endsWith('/approve'))).toHaveLength(0);
  expect(screen.getByRole('heading', { name: 'Chờ duyệt · Phiên bản 1' })).toBeInTheDocument();

  // Conflict during approval shows clean POSTPONE comparison (not "Chưa tải được tên sân")
  fireEvent.click(screen.getByRole('button', { name: 'Phê duyệt hoãn toàn bộ nhóm' }));
  const conflictDialog = await screen.findByRole('dialog', {
    name: 'Phê duyệt hoãn toàn bộ nhóm?',
  });
  fireEvent.change(
    within(conflictDialog).getByRole('textbox', { name: /Căn cứ xác nhận chưa thi đấu/ }),
    { target: { value: 'Trọng tài và giám sát xác nhận trận chưa diễn ra.' } },
  );
  const approveAfterConflict = within(conflictDialog).getByRole('button', {
    name: 'Xác nhận phê duyệt',
  });
  await vi.waitFor(() => expect(approveAfterConflict).toBeEnabled(), { timeout: 5000 });
  h.triggerConflictOnce();
  fireEvent.click(approveAfterConflict);
  const reloadBtn = await within(conflictDialog).findByRole('button', {
    name: 'Tải lại để xem xét',
  });
  fireEvent.click(reloadBtn);
  const comparisonTable = await within(conflictDialog).findByRole('table', {
    name: 'Đã xem và hiện tại',
  });
  expect(within(comparisonTable).queryByText('Chưa tải được tên sân')).not.toBeInTheDocument();
  expect(
    within(comparisonTable).getAllByText(/Hoãn trận · Chưa xác định lịch mới/).length,
  ).toBeGreaterThanOrEqual(1);
  fireEvent.click(
    within(conflictDialog).getByRole('button', { name: 'Dùng bản hiện tại để xem xét' }),
  );

  // Approve with positive overdue noPlayEvidence
  fireEvent.click(screen.getByRole('button', { name: 'Phê duyệt hoãn toàn bộ nhóm' }));
  const approveDialog = await screen.findByRole('dialog', { name: 'Phê duyệt hoãn toàn bộ nhóm?' });
  fireEvent.change(
    within(approveDialog).getByRole('textbox', { name: /Căn cứ xác nhận chưa thi đấu/ }),
    { target: { value: 'Biên bản hoãn khẩn cấp do bão.' } },
  );
  fireEvent.change(
    within(approveDialog).getByRole('textbox', { name: /Tham chiếu \(không bắt buộc\)/ }),
    { target: { value: 'BB-HOAN-01' } },
  );
  const confirmBtn = within(approveDialog).getByRole('button', { name: 'Xác nhận phê duyệt' });
  await vi.waitFor(() => expect(confirmBtn).toBeEnabled(), { timeout: 5000 });
  fireEvent.click(confirmBtn);

  await screen.findByRole('heading', { name: 'Đã duyệt · Phiên bản 1' });
  expect(screen.getByText(/Biên bản hoãn khẩn cấp do bão\./)).toBeInTheDocument();
  expect(screen.getByText(/BB-HOAN-01/)).toBeInTheDocument();

  // Official schedule refreshes to show Match 1 postponed with released slot and historical label
  fireEvent.click(screen.getByRole('button', { name: 'Lịch chính thức' }));
  const table = await screen.findByRole('table', { name: 'Lịch chính thức' });
  const row1 = within(table).getAllByRole('row')[1];
  expect(within(row1).getByText('Đã hoãn')).toBeInTheDocument();
  expect(within(row1).getByText('Chưa xác định lịch mới')).toBeInTheDocument();
  expect(within(row1).getByText(/Lịch cũ trước khi hoãn:/)).toBeInTheDocument();
  expect(evidenceInput).not.toBeInTheDocument();
});

test('Slice 2b: unknown save outcome reconciliation works for POSTPONE draft creation', async () => {
  const h = postponementFixture({ actor: 'officer', unknownBeforeWrite: true });
  fireEvent.click(
    await screen.findByRole('button', { name: 'Lịch chính thức' }, { timeout: 10000 }),
  );
  const table = await screen.findByRole('table', { name: 'Lịch chính thức' });
  fireEvent.click(within(table).getAllByRole('checkbox')[0]);
  fireEvent.click(screen.getByRole('button', { name: 'Đề nghị hoãn 1 trận' }));
  fireEvent.change(await screen.findByRole('textbox', { name: 'Lý do điều chỉnh' }), {
    target: { value: 'Hoãn trận khi mạng chập chờn' },
  });
  // First click fails with unknown network outcome before server writes; simulate server having written on retry
  fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
  const retryBtn = await screen.findByRole('button', { name: 'Xác minh lại kết quả' });
  const reconcileBtn = screen.getByRole('button', { name: 'Đối chiếu bản đã gửi' });
  expect(reconcileBtn).toBeEnabled();
  fireEvent.click(retryBtn);
  await screen.findByRole('heading', { name: 'Bản nháp · Phiên bản 1' });
  expect(h.commands.filter((c) => c.path.endsWith('/schedule-adjustment-requests'))).toHaveLength(
    2,
  );
  expect(h.commands[1].key).toBe(h.commands[0].key);
});

test('Slice 3: returning a postponed match requires complete future allocation, rejects discontinued stadium, and restores NOT_STARTED on approval', async () => {
  const h = postponementFixture({
    actor: 'officer',
    initialPostponed: true,
    discontinuedVenue: true,
  });

  fireEvent.click(
    await screen.findByRole('button', { name: 'Lịch chính thức' }, { timeout: 10000 }),
  );
  const table = await screen.findByRole('table', { name: 'Lịch chính thức' });
  fireEvent.click(within(table).getAllByRole('checkbox')[0]);

  expect(screen.getByRole('button', { name: 'Đề nghị hoãn 1 trận' })).toBeDisabled();
  expect(
    screen.getByText(/Trận đã hoãn chỉ có thể xếp lịch lại, không thể lập đề nghị hoãn mới/),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Đề nghị xếp lịch lại 1 trận' }));

  expect(
    await screen.findByRole('heading', { name: 'Đề nghị xếp lịch lại mới' }),
  ).toBeInTheDocument();
  const comparisonTable = screen.getByRole('table', { name: 'Toàn bộ nhóm điều chỉnh' });
  expect(within(comparisonTable).getByText('Đã hoãn · Chưa xác định lịch mới')).toBeInTheDocument();
  expect(within(comparisonTable).getByText(/Lịch cũ trước khi hoãn:/)).toBeInTheDocument();
  expect(
    within(comparisonTable).getByText(/Sân cũ trước khi hoãn:.*EMI · Emirates Stadium/),
  ).toBeInTheDocument();

  // Proposed time and stadium must start empty, never prefilled with historical values
  const timeInput = screen.getByLabelText(/Giờ đề xuất/);
  expect(timeInput).toHaveValue('');
  const stadiumCombo = screen.getByRole('combobox', { name: /Sân đề xuất/ });
  expect(stadiumCombo).toBeInTheDocument();

  fireEvent.change(screen.getByRole('textbox', { name: 'Lý do điều chỉnh' }), {
    target: { value: 'Xếp lịch đá bù vào tuần tới' },
  });
  fireEvent.change(timeInput, { target: { value: '15/01/2099 20:00' } });

  // Open stadium select and verify discontinued stadium is labelled and causes validation error
  fireEvent.mouseDown(stadiumCombo);
  const discontinuedOpt = await screen.findByText('EMI · Emirates Stadium (Ngừng sử dụng)');
  fireEvent.click(discontinuedOpt);

  fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
  await screen.findByRole('heading', { name: 'Bản nháp · Phiên bản 1' });

  fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra toàn bộ bản đã lưu' }));
  expect(await screen.findByText(/Sân đã ngừng sử dụng cho phân bổ mới\./)).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Nộp xét duyệt' }));
  const badSubmitDialog = await screen.findByRole('dialog', { name: 'Nộp đề nghị điều chỉnh?' });
  await within(badSubmitDialog).findByText(/1 lỗi · 0 cảnh báo/);
  expect(
    within(badSubmitDialog).getByRole('button', { name: 'Xác nhận nộp xét duyệt' }),
  ).toBeDisabled();
  fireEvent.click(within(badSubmitDialog).getByRole('button', { name: 'Hủy' }));

  // Switch to active stadium OTF, save, validate, submit
  const nextCombo = screen.getByRole('combobox', { name: /Sân đề xuất/ });
  fireEvent.mouseDown(nextCombo);
  fireEvent.click(await screen.findByText('OTF · Old Trafford'));
  fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
  await vi.waitFor(() =>
    expect(screen.getByRole('button', { name: 'Nộp xét duyệt' })).toBeEnabled(),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Nộp xét duyệt' }));
  const submitDialog = await screen.findByRole('dialog', { name: 'Nộp đề nghị điều chỉnh?' });
  const confirmSubmit = within(submitDialog).getByRole('button', {
    name: 'Xác nhận nộp xét duyệt',
  });
  await vi.waitFor(() => expect(confirmSubmit).toBeEnabled(), { timeout: 5000 });
  fireEvent.click(confirmSubmit);

  await screen.findByRole('heading', { name: 'Chờ duyệt · Phiên bản 1' });
  expect(h.matches[0].state).toBe('POSTPONED');

  // Switch to independent delegate approver, remount changes workspace to read approver capabilities, approve return, and confirm match returns to NOT_STARTED
  h.setActor('delegate');
  fireEvent.click(screen.getByRole('button', { name: 'Bản lịch ban đầu' }));
  fireEvent.click(screen.getByRole('button', { name: 'Đề nghị điều chỉnh' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Phê duyệt toàn bộ nhóm' }));
  const approveDialog = await screen.findByRole('dialog', { name: 'Phê duyệt toàn bộ nhóm?' });
  expect(
    within(approveDialog).getByText(
      /Xếp lịch lại toàn bộ nhóm trận đã hoãn về trạng thái Chưa bắt đầu/,
    ),
  ).toBeInTheDocument();
  const confirmApprove = within(approveDialog).getByRole('button', { name: 'Xác nhận phê duyệt' });
  await vi.waitFor(() => expect(confirmApprove).toBeEnabled(), { timeout: 5000 });
  fireEvent.click(confirmApprove);

  await screen.findByRole('heading', { name: 'Đã duyệt · Phiên bản 1' });
  expect(h.matches[0].state).toBe('NOT_STARTED');

  fireEvent.click(screen.getByRole('button', { name: 'Lịch chính thức' }));
  const refreshedTable = await screen.findByRole('table', { name: 'Lịch chính thức' });
  const restoredRow = within(refreshedTable).getAllByRole('row')[1];
  expect(within(restoredRow).getByText('Chưa bắt đầu')).toBeInTheDocument();
  expect(within(restoredRow).getByText('15/01/2099 20:00')).toBeInTheDocument();
  expect(within(restoredRow).getByText('OTF · Old Trafford')).toBeInTheDocument();
  expect(within(restoredRow).queryByText('Chưa xác định lịch mới')).not.toBeInTheDocument();
});

test('Slice 3b: returned POSTPONE successor preserves action and lost-response reconcile adopts committed POSTPONE draft', async () => {
  const h = postponementFixture({ actor: 'officer', unknownBeforeWrite: true });
  fireEvent.click(
    await screen.findByRole('button', { name: 'Lịch chính thức' }, { timeout: 10000 }),
  );
  const table = await screen.findByRole('table', { name: 'Lịch chính thức' });
  fireEvent.click(within(table).getAllByRole('checkbox')[0]);
  fireEvent.click(screen.getByRole('button', { name: 'Đề nghị hoãn 1 trận' }));
  fireEvent.change(await screen.findByRole('textbox', { name: 'Lý do điều chỉnh' }), {
    target: { value: 'Hoãn trận đã ghi nhận phía máy chủ' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
  const reconcileBtn = await screen.findByRole('button', { name: 'Đối chiếu bản đã gửi' });
  h.commitServerCreateBeforeDrop('Hoãn trận đã ghi nhận phía máy chủ');
  fireEvent.click(reconcileBtn);
  await screen.findByRole('heading', { name: 'Bản nháp · Phiên bản 1' });
  expect(h.commands.filter((c) => c.path.endsWith('/schedule-adjustment-requests'))).toHaveLength(
    1,
  );

  // Now simulate returned POSTPONE case and verify successor preserves POSTPONE without replacement fields
  h.seedCase({ action: 'POSTPONE', state: 'RETURNED', matchIndex: 1 });
  fireEvent.click(screen.getByRole('button', { name: 'Bản lịch ban đầu' }));
  fireEvent.click(screen.getByRole('button', { name: 'Đề nghị điều chỉnh' }));
  const nextDraftBtn = await screen.findByRole('button', { name: 'Tạo bản nháp kế tiếp' });
  fireEvent.click(nextDraftBtn);
  expect(screen.getByText(/Bản nháp kế tiếp dùng lịch hiện tại/)).toBeInTheDocument();
  expect(screen.queryByLabelText(/Giờ đề xuất/)).not.toBeInTheDocument();
  fireEvent.change(screen.getByRole('textbox', { name: 'Lý do điều chỉnh' }), {
    target: { value: 'Bổ sung lý do hoãn trận cho phiên bản 2' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
  await screen.findByRole('heading', { name: 'Bản nháp · Phiên bản 2' });
  const copyCmd = h.commands.find((c) => c.path.endsWith('/versions'));
  expect(copyCmd).toBeDefined();
  expect(copyCmd!.body.action).toBe('POSTPONE');
  const copyItems = copyCmd!.body.items as Record<string, unknown>[];
  expect('proposedAt' in copyItems[0]).toBe(false);
  expect('proposedStadiumId' in copyItems[0]).toBe(false);
});

test('Slice 4: change request history tab renders Vietnamese audit labels, allocation before/after, evidence, and clears on access loss', async () => {
  const h = postponementFixture({ actor: 'delegate', overdue: true });
  h.seedCase({ action: 'POSTPONE', state: 'PENDING', matchIndex: 0 });

  fireEvent.click(
    await screen.findByRole('button', { name: 'Đề nghị điều chỉnh' }, { timeout: 10000 }),
  );
  await screen.findByRole('heading', { name: 'Chờ duyệt · Phiên bản 1' });

  // Approve postponement with overdue evidence so history contains SCHEDULE_CHANGE_APPROVED with RELEASED allocation & evidence
  fireEvent.click(screen.getByRole('button', { name: 'Phê duyệt hoãn toàn bộ nhóm' }));
  const dialog = await screen.findByRole('dialog', { name: 'Phê duyệt hoãn toàn bộ nhóm?' });
  fireEvent.change(within(dialog).getByRole('textbox', { name: /Căn cứ xác nhận chưa thi đấu/ }), {
    target: { value: 'Trọng tài xác nhận sân ngập nước.' },
  });
  fireEvent.change(within(dialog).getByRole('textbox', { name: /Tham chiếu \(không bắt buộc\)/ }), {
    target: { value: 'BB-NGAP-02' },
  });
  const confirm = within(dialog).getByRole('button', { name: 'Xác nhận phê duyệt' });
  await vi.waitFor(() => expect(confirm).toBeEnabled(), { timeout: 5000 });
  fireEvent.click(confirm);
  await screen.findByRole('heading', { name: 'Đã duyệt · Phiên bản 1' });

  // Switch to Lịch sử thao tác tab
  fireEvent.click(screen.getByRole('button', { name: 'Lịch sử thao tác' }));
  const historyRegion = await screen.findByRole('region', { name: 'Lịch sử thao tác đề nghị' });
  expect(await within(historyRegion).findByText('Phê duyệt điều chỉnh lịch')).toBeInTheDocument();
  expect(within(historyRegion).queryByText('SCHEDULE_CHANGE_APPROVED')).not.toBeInTheDocument();
  expect(within(historyRegion).getAllByText(/Phiên bản 1 \(Hoãn trận\)/).length).toBeGreaterThan(0);
  expect(within(historyRegion).getByText(/Đã hoãn · Chưa xác định lịch mới/)).toBeInTheDocument();
  expect(within(historyRegion).getByText(/Lịch cũ trước khi hoãn:/)).toBeInTheDocument();
  expect(within(historyRegion).getByText(/Trọng tài xác nhận sân ngập nước\./)).toBeInTheDocument();
  expect(within(historyRegion).getByText(/BB-NGAP-02/)).toBeInTheDocument();
});

test('Slice 4b: history 403 triggers access loss and clears protected UI', async () => {
  const h = postponementFixture({ actor: 'officer', historyStatus: 403 });
  h.seedCase({ action: 'POSTPONE', state: 'DRAFT', matchIndex: 0 });

  fireEvent.click(
    await screen.findByRole('button', { name: 'Đề nghị điều chỉnh' }, { timeout: 10000 }),
  );
  await screen.findByRole('heading', { name: 'Bản nháp · Phiên bản 1' });
  fireEvent.click(screen.getByRole('button', { name: 'Lịch sử thao tác' }));
  expect(
    await screen.findByText('Bạn không còn quyền xem lịch của mùa giải này.'),
  ).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Bản nháp · Phiên bản 1' })).not.toBeInTheDocument();
});

test('Slice 4c: history pagination navigates to page 2 and renders older audit events', async () => {
  const h = postponementFixture({ actor: 'officer' });
  h.seedCase({ action: 'POSTPONE', state: 'DRAFT', matchIndex: 0 });
  h.seedHistoryEvents(22);

  fireEvent.click(
    await screen.findByRole('button', { name: 'Đề nghị điều chỉnh' }, { timeout: 10000 }),
  );
  await screen.findByRole('heading', { name: 'Bản nháp · Phiên bản 1' });
  fireEvent.click(screen.getByRole('button', { name: 'Lịch sử thao tác' }));

  const historyRegion = await screen.findByRole('region', { name: 'Lịch sử thao tác đề nghị' });
  expect(await within(historyRegion).findByText('Lý do: Lịch sử chỉnh sửa #1')).toBeInTheDocument();
  expect(within(historyRegion).queryByText('Lý do: Lịch sử chỉnh sửa #22')).not.toBeInTheDocument();

  const pagination = within(historyRegion).getByRole('group', {
    name: 'Phân trang lịch sử đề nghị',
  });
  fireEvent.click(within(pagination).getByRole('button', { name: 'Trang sau' }));

  expect(
    await within(historyRegion).findByText('Lý do: Lịch sử chỉnh sửa #22'),
  ).toBeInTheDocument();
  expect(within(historyRegion).queryByText('Lý do: Lịch sử chỉnh sửa #1')).not.toBeInTheDocument();
});

test('Slice 4d: history 404 triggers access loss and clears protected UI', async () => {
  const h = postponementFixture({ actor: 'officer', historyStatus: 404 });
  h.seedCase({ action: 'POSTPONE', state: 'DRAFT', matchIndex: 0 });

  fireEvent.click(
    await screen.findByRole('button', { name: 'Đề nghị điều chỉnh' }, { timeout: 10000 }),
  );
  await screen.findByRole('heading', { name: 'Bản nháp · Phiên bản 1' });
  fireEvent.click(screen.getByRole('button', { name: 'Lịch sử thao tác' }));
  expect(
    await screen.findByText('Bạn không còn quyền xem lịch của mùa giải này.'),
  ).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Bản nháp · Phiên bản 1' })).not.toBeInTheDocument();
});

test('FR-027: continuous ALLOCATE time-only edit retains same unreleased discontinued stadium and validates cleanly', async () => {
  const h = postponementFixture({
    actor: 'officer',
    initialPostponed: false,
    discontinuedVenue: true,
  });

  fireEvent.click(
    await screen.findByRole('button', { name: 'Lịch chính thức' }, { timeout: 10000 }),
  );
  const table = await screen.findByRole('table', { name: 'Lịch chính thức' });
  fireEvent.click(within(table).getAllByRole('checkbox')[0]);
  fireEvent.click(screen.getByRole('button', { name: 'Đề nghị điều chỉnh 1 trận' }));

  await screen.findByRole('heading', { name: 'Đề nghị điều chỉnh mới' });
  expect(await screen.findByText(/EMI · Emirates Stadium \(Ngừng sử dụng\)/)).toBeInTheDocument();
  fireEvent.change(screen.getByRole('textbox', { name: 'Lý do điều chỉnh' }), {
    target: { value: 'Dời giờ giữ nguyên sân đã phân bổ trước khi ngừng sử dụng' },
  });
  const timeInput = screen.getByLabelText(/Giờ đề xuất · Vòng 1: Manchester United – Chelsea/);
  fireEvent.change(timeInput, { target: { value: '12/01/2099 20:00' } });
  fireEvent.blur(timeInput);

  fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
  await screen.findByRole('heading', { name: 'Bản nháp · Phiên bản 1' });
  fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra toàn bộ bản đã lưu' }));
  expect(await screen.findByText(/0 lỗi · 0 cảnh báo/)).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Nộp xét duyệt' }));
  const dialog = await screen.findByRole('dialog', { name: 'Nộp đề nghị điều chỉnh?' });
  const confirm = within(dialog).getByRole('button', { name: 'Xác nhận nộp xét duyệt' });
  await vi.waitFor(() => expect(confirm).toBeEnabled(), { timeout: 5000 });
  fireEvent.click(confirm);
  await screen.findByRole('heading', { name: 'Chờ duyệt · Phiên bản 1' });
  const createCmd = h.commands.find((c) => c.path.endsWith('/schedule-adjustment-requests'));
  expect(createCmd).toBeDefined();
  const savedItems = createCmd!.body.items as {
    matchId: string;
    proposedAt: string | null;
    proposedStadiumId: string | null;
  }[];
  expect(savedItems).toHaveLength(1);
  expect(savedItems[0]).toMatchObject({
    matchId: h.matches[0].id,
    proposedAt: '2099-01-12T13:00:00.000Z',
    proposedStadiumId: id(21),
  });
  expect(h.matches[0].stadium?.code).toBe('EMI');
});
