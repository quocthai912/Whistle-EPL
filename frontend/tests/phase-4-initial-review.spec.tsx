import { afterEach, expect, test, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { id, reviewFixture, versionId } from './phase-4-initial-review.fixture';

afterEach(() => vi.unstubAllGlobals());
// The first lazy route import and the 380-fixture portal workflow exceed the 5s default on Windows.
vi.setConfig({ testTimeout: 20000 });

test('allocation history identifies its fixture and readable before/after venues', async () => {
  const h = reviewFixture({ historyAllocation: true });
  await screen.findByRole('heading', { name: 'Chờ duyệt · Phiên bản 2' }, { timeout: 10000 });
  fireEvent.click(screen.getByRole('button', { name: 'Lịch sử thao tác' }));
  const history = await screen.findByRole('region', { name: 'Lịch sử thao tác của phiên bản' });
  expect(await within(history).findByText(h.items[0].label)).toBeInTheDocument();
  expect(
    within(history).getByText('Sân vận động: Chưa phân bổ sân → OTF · Old Trafford'),
  ).toBeInTheDocument();
});

test('a conflict compares current facts with the reviewed target and preserves the entered reason until explicit adoption', async () => {
  const h = reviewFixture({ fail: 409, conflictAdvance: true });
  await screen.findByRole('heading', { name: 'Chờ duyệt · Phiên bản 2' }, { timeout: 10000 });
  fireEvent.click(screen.getByRole('button', { name: 'Trả lại bổ sung' }));
  const dialog = await screen.findByRole('dialog', { name: 'Trả lại lịch để bổ sung?' });
  const reason = within(dialog).getByRole('textbox', { name: 'Lý do' });
  await waitFor(() => expect(reason).toBeEnabled());
  fireEvent.change(reason, { target: { value: 'Cần bổ sung căn cứ.' } });
  const confirm = within(dialog).getByRole('button', { name: 'Trả lại bổ sung' });
  await waitFor(() => expect(confirm).toBeEnabled());
  fireEvent.click(confirm);
  await within(dialog).findByText('Căn cứ hiện tại đã thay đổi');
  fireEvent.click(within(dialog).getByRole('button', { name: 'Tải lại để xem xét' }));
  const comparison = await within(dialog).findByRole('table', { name: 'Đã xem và hiện tại' });
  expect(within(comparison).getByText('Chờ duyệt')).toBeInTheDocument();
  expect(within(comparison).getByText('Trả lại bổ sung')).toBeInTheDocument();
  expect(reason).toHaveValue('Cần bổ sung căn cứ.');
  expect(h.commands).toHaveLength(1);
  fireEvent.click(within(dialog).getByRole('button', { name: 'Dùng bản hiện tại để xem xét' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(
    screen.getByRole('heading', { name: 'Trả lại bổ sung · Phiên bản 2' }),
  ).toBeInTheDocument();
  expect(h.commands).toHaveLength(1);
});

test.each([{ fail: 403, forbiddenAfterDeniedCommand: true }, { forbiddenRefresh: true }])(
  'lost object authority clears protected content for %j',
  async (options) => {
    const h = reviewFixture(options);
    await screen.findByRole('heading', { name: 'Chờ duyệt · Phiên bản 2' }, { timeout: 10000 });
    fireEvent.click(screen.getByRole('button', { name: 'Duyệt và công bố' }));
    const dialog = await screen.findByRole('dialog', { name: 'Duyệt và công bố lịch ban đầu?' });
    const approve = within(dialog).getByRole('button', { name: 'Duyệt và công bố' });
    await waitFor(() => expect(approve).toBeEnabled());
    fireEvent.click(approve);
    await screen.findByText('Bạn không còn quyền xem lịch của mùa giải này.');
    expect(screen.queryByText('Trần Quốc Bảo · NV020')).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Chọn mùa giải khác' })).toBeInTheDocument();
    expect(h.commands).toHaveLength(1);
  },
);

test('an uncertain submission can be verified from its exact history transition after another manager approves', async () => {
  const h = reviewFixture({
    actor: 'preparer',
    state: 'DRAFT',
    unknown: true,
    afterSubmitDecision: true,
  });
  await screen.findByRole('heading', { name: 'Bản nháp · Phiên bản 2' }, { timeout: 10000 });
  fireEvent.click(screen.getByRole('button', { name: 'Nộp duyệt lịch' }));
  const dialog = await screen.findByRole('dialog', { name: 'Nộp duyệt lịch ban đầu?' });
  const submit = within(dialog).getByRole('button', { name: 'Xác nhận nộp duyệt' });
  await waitFor(() => expect(submit).toBeEnabled());
  fireEvent.click(submit);
  await within(dialog).findByText(/Chưa xác định được kết quả/);
  fireEvent.click(within(dialog).getByRole('button', { name: 'Đối chiếu kết quả đã gửi' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(screen.getByRole('heading', { name: 'Đã duyệt · Phiên bản 2' })).toBeInTheDocument();
  expect(h.commands).toHaveLength(1);
});

test('saved edits bind the fresh saved digest before an uncertain submit is resolved', async () => {
  const h = reviewFixture({ actor: 'preparer', state: 'DRAFT', unknown: true });
  const [input] = await screen.findAllByRole(
    'textbox',
    { name: `Giờ thi đấu · ${h.items[0].label}` },
    { timeout: 10000 },
  );
  fireEvent.change(input, { target: { value: '15/08/2027 18:30' } });
  fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
  await screen.findByText('Đã lưu bản nháp.');
  const openSubmit = screen.getByRole('button', { name: 'Nộp duyệt lịch' });
  await waitFor(() => expect(openSubmit).toBeEnabled());
  fireEvent.click(openSubmit);
  const dialog = await screen.findByRole('dialog', { name: 'Nộp duyệt lịch ban đầu?' });
  const submit = within(dialog).getByRole('button', { name: 'Xác nhận nộp duyệt' });
  await waitFor(() => expect(submit).toBeEnabled());
  fireEvent.click(submit);
  await within(dialog).findByText(/Chưa xác định được kết quả/);
  fireEvent.click(within(dialog).getByRole('button', { name: 'Đối chiếu kết quả đã gửi' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(screen.getByRole('heading', { name: 'Chờ duyệt · Phiên bản 2' })).toBeInTheDocument();
  expect(h.commands[0].body.expectedRevision).toBe('5');
});

test.each(['editor', 'delegate', 'preparer'] as const)(
  '%s cannot see independent initial decision commands',
  async (actor) => {
    reviewFixture({ actor });
    await screen.findByRole('heading', { name: 'Chờ duyệt · Phiên bản 2' }, { timeout: 10000 });
    for (const name of ['Duyệt và công bố', 'Trả lại bổ sung', 'Từ chối'])
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
  },
);

test.each([{ incomplete: true }, { badValidation: true }, { validationErrors: true }])(
  'approval is blocked by incomplete, wrong-target or invalid full validation: %j',
  async (options) => {
    const h = reviewFixture(options);
    await screen.findByRole('heading', { name: 'Chờ duyệt · Phiên bản 2' }, { timeout: 10000 });
    fireEvent.click(screen.getByRole('button', { name: 'Duyệt và công bố' }));
    const dialog = await screen.findByRole('dialog', { name: 'Duyệt và công bố lịch ban đầu?' });
    if (options.validationErrors) await within(dialog).findByText('1 lỗi · 0 cảnh báo');
    else await within(dialog).findByRole('alert');
    expect(within(dialog).getByRole('button', { name: 'Duyệt và công bố' })).toBeDisabled();
    expect(h.commands).toEqual([]);
  },
);

test('unsaved allocation edits block submission until saved', async () => {
  const h = reviewFixture({ actor: 'preparer', state: 'DRAFT' });
  const [input] = await screen.findAllByRole(
    'textbox',
    { name: `Giờ thi đấu · ${h.items[0].label}` },
    { timeout: 10000 },
  );
  fireEvent.change(input, { target: { value: '15/08/2027 18:30' } });
  expect(screen.getByRole('button', { name: 'Nộp duyệt lịch' })).toBeDisabled();
  expect(h.commands).toEqual([]);
});

test('a known approval success with failed refresh retries reads without repeating the command', async () => {
  const h = reviewFixture({ failRefresh: true });
  await screen.findByRole('heading', { name: 'Chờ duyệt · Phiên bản 2' }, { timeout: 10000 });
  fireEvent.click(screen.getByRole('button', { name: 'Duyệt và công bố' }));
  const dialog = await screen.findByRole('dialog', { name: 'Duyệt và công bố lịch ban đầu?' });
  const approve = within(dialog).getByRole('button', { name: 'Duyệt và công bố' });
  await waitFor(() => expect(approve).toBeEnabled());
  fireEvent.click(approve);
  fireEvent.click(approve);
  await within(dialog).findByText('Đã ghi nhận kết quả, cần tải lại phiên bản');
  expect(within(dialog).getByRole('button', { name: 'Hủy' })).toBeDisabled();
  h.options.failRefresh = false;
  fireEvent.click(within(dialog).getByRole('button', { name: 'Tải lại để xem xét' }));
  await screen.findByRole('heading', { name: 'Đã duyệt · Phiên bản 2' });
  expect(h.commands).toHaveLength(1);
});

test('server conflict retains reviewed identity and demands explicit reload without a new command', async () => {
  const h = reviewFixture({ fail: 409 });
  await screen.findByRole('heading', { name: 'Chờ duyệt · Phiên bản 2' }, { timeout: 10000 });
  fireEvent.click(screen.getByRole('button', { name: 'Duyệt và công bố' }));
  const dialog = await screen.findByRole('dialog', { name: 'Duyệt và công bố lịch ban đầu?' });
  const approve = within(dialog).getByRole('button', { name: 'Duyệt và công bố' });
  await waitFor(() => expect(approve).toBeEnabled());
  fireEvent.click(approve);
  await within(dialog).findByText('Căn cứ hiện tại đã thay đổi');
  expect(approve).toBeDisabled();
  expect(within(dialog).getByText(/Phiên bản 2/)).toBeInTheDocument();
  expect(h.commands).toHaveLength(1);
  fireEvent.click(within(dialog).getByRole('button', { name: 'Tải lại để xem xét' }));
  fireEvent.click(
    await within(dialog).findByRole('button', { name: 'Dùng bản hiện tại để xem xét' }),
  );
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(h.commands).toHaveLength(1);
});

test('session loss during a decision clears protected review content without replay', async () => {
  const h = reviewFixture({ fail: 401 });
  await screen.findByRole('heading', { name: 'Chờ duyệt · Phiên bản 2' }, { timeout: 10000 });
  fireEvent.click(screen.getByRole('button', { name: 'Duyệt và công bố' }));
  const dialog = await screen.findByRole('dialog', { name: 'Duyệt và công bố lịch ban đầu?' });
  const approve = within(dialog).getByRole('button', { name: 'Duyệt và công bố' });
  await waitFor(() => expect(approve).toBeEnabled());
  fireEvent.click(approve);
  await waitFor(() => expect(screen.queryByText('Trần Quốc Bảo · NV020')).not.toBeInTheDocument());
  expect(h.commands).toHaveLength(1);
  expect(screen.queryByRole('button', { name: 'Xác minh lại kết quả' })).not.toBeInTheDocument();
});

test('a definite rejected return allows correcting the reason and sends the corrected input', async () => {
  const h = reviewFixture({ fail: 400 });
  await screen.findByRole('heading', { name: 'Chờ duyệt · Phiên bản 2' }, { timeout: 10000 });
  fireEvent.click(screen.getByRole('button', { name: 'Trả lại bổ sung' }));
  const dialog = await screen.findByRole('dialog', { name: 'Trả lại lịch để bổ sung?' });
  const reason = within(dialog).getByRole('textbox', { name: 'Lý do' });
  fireEvent.change(reason, { target: { value: 'Lý do ban đầu.' } });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Trả lại bổ sung' }));
  await within(dialog).findByRole('alert');
  expect(reason).toHaveValue('Lý do ban đầu.');
  h.options.fail = undefined;
  fireEvent.change(reason, { target: { value: 'Lý do đã sửa.' } });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Trả lại bổ sung' }));
  await screen.findByRole('heading', { name: 'Trả lại bổ sung · Phiên bản 2' });
  expect(h.commands[1].body.reason).toBe('Lý do đã sửa.');
});

test('a lost submit response is resolved by exact read-back even if its retry reports a state conflict', async () => {
  const h = reviewFixture({ actor: 'preparer', state: 'DRAFT', unknown: true });
  await screen.findByRole('heading', { name: 'Bản nháp · Phiên bản 2' }, { timeout: 10000 });
  fireEvent.click(screen.getByRole('button', { name: 'Nộp duyệt lịch' }));
  const dialog = await screen.findByRole('dialog', { name: 'Nộp duyệt lịch ban đầu?' });
  const submit = within(dialog).getByRole('button', { name: 'Xác nhận nộp duyệt' });
  await waitFor(() => expect(submit).toBeEnabled());
  fireEvent.click(submit);
  await within(dialog).findByText(/Chưa xác định được kết quả/);
  h.options.fail = 409;
  fireEvent.click(within(dialog).getByRole('button', { name: 'Xác minh lại kết quả' }));
  await within(dialog).findByText(/Cơ sở xử lý đã thay đổi/);
  expect(within(dialog).getByRole('button', { name: 'Hủy' })).toBeDisabled();
  fireEvent.click(within(dialog).getByRole('button', { name: 'Đối chiếu kết quả đã gửi' }));
  await screen.findByRole('heading', { name: 'Chờ duyệt · Phiên bản 2' });
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(h.commands[0]).toEqual(h.commands[1]);
});

test('changed validation basis requires explicit reload and review without sending the stale approval', async () => {
  const h = reviewFixture({ drift: true });
  await screen.findByRole('heading', { name: 'Chờ duyệt · Phiên bản 2' }, { timeout: 10000 });
  fireEvent.click(screen.getByRole('button', { name: 'Duyệt và công bố' }));
  const dialog = await screen.findByRole('dialog', { name: 'Duyệt và công bố lịch ban đầu?' });
  await within(dialog).findByText(/Kết quả kiểm tra chưa đầy đủ hoặc căn cứ đã thay đổi/);
  expect(within(dialog).getByRole('button', { name: 'Duyệt và công bố' })).toBeDisabled();
  expect(h.commands).toEqual([]);
  h.options.drift = false;
  fireEvent.click(within(dialog).getByRole('button', { name: 'Tải lại để xem xét' }));
  fireEvent.click(
    await within(dialog).findByRole('button', { name: 'Dùng bản hiện tại để xem xét' }),
  );
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  fireEvent.click(screen.getByRole('button', { name: 'Duyệt và công bố' }));
  const fresh = await screen.findByRole('dialog', { name: 'Duyệt và công bố lịch ban đầu?' });
  await waitFor(() =>
    expect(within(fresh).getByRole('button', { name: 'Duyệt và công bố' })).toBeEnabled(),
  );
  expect(h.commands).toEqual([]);
});

test('review shows readable contributors, the actual initial-approved marker and scoped history', async () => {
  reviewFixture({ state: 'APPROVED' });
  await screen.findByRole('heading', { name: 'Đã duyệt · Phiên bản 2' }, { timeout: 10000 });
  expect(screen.getByText('Lịch ban đầu chính thức')).toBeInTheDocument();
  expect(screen.getByText('Trần Quốc Bảo · NV020')).toBeInTheDocument();
  const contributors = screen.getByText('Người tham gia chỉnh sửa').parentElement!;
  expect(within(contributors).getByText(/Lê Hoàng Nam/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Lịch sử thao tác' }));
  const history = await screen.findByRole('region', { name: 'Lịch sử thao tác của phiên bản' });
  expect(await within(history).findByText('Nộp lịch thi đấu')).toBeInTheDocument();
  expect(within(history).getByText('Bản nháp → Chờ duyệt')).toBeInTheDocument();
  expect(within(history).getByText(/Trần Quốc Bảo/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Duyệt và công bố' })).not.toBeInTheDocument();
});

test.each([
  ['Trả lại bổ sung', 'return', 'Trả lại lịch để bổ sung?', 'Trả lại bổ sung'],
  ['Từ chối', 'reject', 'Từ chối lịch ban đầu?', 'Đã từ chối'],
])(
  '%s requires a reason and preserves the exact submitted target',
  async (label, action, title, state) => {
    const h = reviewFixture();
    await screen.findByRole('heading', { name: 'Chờ duyệt · Phiên bản 2' }, { timeout: 10000 });
    fireEvent.click(screen.getByRole('button', { name: label }));
    const dialog = await screen.findByRole('dialog', { name: title });
    const confirm = within(dialog).getByRole('button', { name: label });
    expect(confirm).toBeDisabled();
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Lý do' }), {
      target: { value: '  Bổ sung phân bổ sân.  ' },
    });
    fireEvent.click(confirm);
    await screen.findByRole('heading', { name: `${state} · Phiên bản 2` });
    expect(h.commands).toEqual([
      {
        action,
        key: null,
        body: {
          expectedRevision: '4',
          submittedVersionId: versionId,
          reason: 'Bổ sung phân bổ sân.',
        },
      },
    ]);
  },
);

test('independent manager reviews the saved pending version and can cancel approval without mutation', async () => {
  const h = reviewFixture();
  await screen.findByRole('heading', { name: 'Chờ duyệt · Phiên bản 2' }, { timeout: 10000 });
  fireEvent.click(await screen.findByRole('button', { name: 'Duyệt và công bố' }));
  const dialog = await screen.findByRole('dialog', { name: 'Duyệt và công bố lịch ban đầu?' });
  expect(within(dialog).getByText(/Phiên bản 2/)).toBeInTheDocument();
  await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Hủy' })).toBeEnabled());
  fireEvent.click(within(dialog).getByRole('button', { name: 'Hủy' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(h.commands).toEqual([]);
  expect(screen.getByRole('heading', { name: 'Chờ duyệt · Phiên bản 2' })).toBeInTheDocument();
});

test('the preparer submits only saved content then withdraws the exact pending version', async () => {
  const h = reviewFixture({ actor: 'preparer', state: 'DRAFT' });
  await screen.findByRole('heading', { name: 'Bản nháp · Phiên bản 2' }, { timeout: 10000 });
  fireEvent.click(screen.getByRole('button', { name: 'Nộp duyệt lịch' }));
  let dialog = await screen.findByRole('dialog', { name: 'Nộp duyệt lịch ban đầu?' });
  const submit = within(dialog).getByRole('button', { name: 'Xác nhận nộp duyệt' });
  await waitFor(() => expect(submit).toBeEnabled());
  fireEvent.click(submit);
  await screen.findByRole('heading', { name: 'Chờ duyệt · Phiên bản 2' });
  expect(h.commands[0]).toMatchObject({ action: 'submit', body: { expectedRevision: '4' } });
  expect(screen.queryByRole('textbox', { name: /Giờ thi đấu/ })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Rút lịch đã nộp' }));
  dialog = await screen.findByRole('dialog', { name: 'Rút lịch đã nộp?' });
  const withdraw = within(dialog).getByRole('button', { name: 'Xác nhận rút lịch' });
  await waitFor(() => expect(withdraw).toBeEnabled());
  fireEvent.click(withdraw);
  await screen.findByRole('heading', { name: 'Đã rút · Phiên bản 2' });
  expect(h.commands[1]).toMatchObject({
    action: 'withdraw',
    body: { expectedRevision: '5', submittedVersionId: versionId },
  });
});

test('approval acknowledges off-page current deviations and recovers the exact saved intent with the same key after a lost response', async () => {
  const h = reviewFixture({ outside: true, unknown: true, total: 380 });
  await screen.findByRole('heading', { name: 'Chờ duyệt · Phiên bản 2' }, { timeout: 10000 });
  fireEvent.click(screen.getByRole('button', { name: 'Duyệt và công bố' }));
  const dialog = await screen.findByRole('dialog', { name: 'Duyệt và công bố lịch ban đầu?' });
  const confirm = within(dialog).getByRole('button', { name: 'Duyệt và công bố' });
  const ack = await within(dialog).findByRole('checkbox', { name: /Tôi đã xem và chấp nhận/ });
  expect(confirm).toBeDisabled();
  fireEvent.click(ack);
  fireEvent.click(confirm);
  await within(dialog).findByText(/Chưa xác định được kết quả/);
  expect(within(dialog).getByRole('button', { name: 'Hủy' })).toBeDisabled();
  expect(screen.getByRole('combobox', { name: 'Mùa giải' })).toBeDisabled();
  await act(() => h.router.navigate(-1));
  // Ant Design assigns the same title ID to every modal in NODE_ENV=test.
  // Resolve this second dialog through its visible title; real-browser checks use its accessible name.
  const navigation = (await screen.findByText('Đang chờ xác minh kết quả')).closest(
    '[role="dialog"]',
  ) as HTMLElement;
  fireEvent.click(within(navigation).getByRole('button', { name: 'Tiếp tục xác minh' }));
  fireEvent.click(within(dialog).getByRole('button', { name: 'Xác minh lại kết quả' }));
  await screen.findByRole('heading', { name: 'Đã duyệt · Phiên bản 2' });
  expect(h.commands).toHaveLength(2);
  expect(h.commands[0].body).toEqual({
    expectedRevision: '4',
    submittedVersionId: versionId,
    reviewedContentDigest: 'a'.repeat(64),
    reviewedBasisDigest: 'b'.repeat(64),
    acknowledgedOutsideSeasonItemIds: [id(1379)],
  });
  expect(h.commands[0].key).toMatch(/^[0-9a-f-]{36}$/);
  expect(h.commands[1]).toEqual(h.commands[0]);
  await waitFor(() => expect(screen.getByRole('combobox', { name: 'Mùa giải' })).toBeEnabled());
});

test('conflict comparison shows explicit not-evaluated basis state when terminal version has null currentBasisDigest', async () => {
  reviewFixture({ fail: 409, conflictAdvance: true, nullBasisOnTerminal: true });
  await screen.findByRole('heading', { name: 'Chờ duyệt · Phiên bản 2' }, { timeout: 10000 });
  fireEvent.click(screen.getByRole('button', { name: 'Trả lại bổ sung' }));
  const dialog = await screen.findByRole('dialog', { name: 'Trả lại lịch để bổ sung?' });
  const reason = within(dialog).getByRole('textbox', { name: 'Lý do' });
  await waitFor(() => expect(reason).toBeEnabled());
  fireEvent.change(reason, { target: { value: 'Kiểm tra căn cứ null.' } });
  const confirm = within(dialog).getByRole('button', { name: 'Trả lại bổ sung' });
  await waitFor(() => expect(confirm).toBeEnabled());
  fireEvent.click(confirm);
  await within(dialog).findByText('Căn cứ hiện tại đã thay đổi');
  fireEvent.click(within(dialog).getByRole('button', { name: 'Tải lại để xem xét' }));
  const comparison = await within(dialog).findByRole('table', { name: 'Đã xem và hiện tại' });
  const basisRow = within(comparison).getByRole('row', { name: /Căn cứ/ });
  expect(within(basisRow).getByText('Chưa đối chiếu')).toBeInTheDocument();
});
