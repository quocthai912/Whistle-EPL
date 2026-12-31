import { expect as baseExpect, test, type Locator, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import { login } from './login';

const expect = baseExpect.configure({ timeout: 20000 });
const button = (page: Page | Locator, name: string) =>
  page.getByRole('button', { name, exact: true });

async function selectSummaryForm(page: Page) {
  await page.getByRole('combobox', { name: 'Loại báo cáo' }).click();
  await page.getByRole('option', { name: 'Tổng kết mùa giải', exact: true }).click();
}

async function readSummaryWorkbook(page: Page, expectedVersion: number, expectedGoals: number) {
  const start = Date.now();
  await button(page, 'Xuất XLSX').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText(`Phiên bản ${expectedVersion}`);
  const pending = page.waitForEvent('download');
  await button(dialog, 'Tải xuống').click();
  const file = await pending;
  const path = await file.path();
  const size = (await stat(path)).size;
  console.log('BM5.3 V' + expectedVersion, Date.now() - start, 'ms', size, 'bytes');
  const book = JSON.parse(
    execFileSync('python', [join(__dirname, 'phase-7-workbook.py'), path], { encoding: 'utf8' }),
  ) as { name: string; rows: (string | number | null)[][] };
  expect(book.name).toBe('BM5.3');
  expect(book.rows[0]).toEqual(['Tổng kết mùa giải']);
  expect(book.rows[4]).toEqual(['Hạng mục', 'Số lượng', 'Câu lạc bộ', 'Ghi chú']);
  expect(book.rows.slice(5, 8).map((row) => row[0])).toEqual(['Vô địch', 'Á quân', 'Hạng ba']);
  const absent = book.rows.filter((row) => row.includes('Không có'));
  expect(absent.length).toBeGreaterThan(0);
  for (const row of absent) {
    expect(row[2]).toBe('Không có');
    if (row[0] === null) expect(row[1]).toBeNull();
  }
  expect(book.rows[book.rows.length - 1]).toEqual(['Tổng số bàn thắng toàn giải', expectedGoals]);
  // No internal UUIDs may leak into the exported workbook.
  expect(JSON.stringify(book)).not.toMatch(
    /[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/i,
  );
  return book;
}

async function correctMatchGoal(writer: Page, reviewer: Page, url: string) {
  await writer.goto(url);
  await button(writer, 'Tạo đề nghị điều chỉnh').click();
  const dialog = writer.getByRole('dialog');
  await dialog.getByLabel('Lý do điều chỉnh').fill('Điều chỉnh tỷ số trận mở màn từ 3-0 thành 2-0');
  await button(dialog, 'Tạo đề nghị điều chỉnh').click();
  await expect(writer.getByRole('heading', { name: 'Bản nháp · Phiên bản 2' })).toBeVisible();
  await button(writer, 'Bỏ bàn thắng 1').click();
  await writer.getByRole('spinbutton', { name: 'Tỷ số chủ nhà' }).fill('2');
  await button(writer, 'Lưu bản nháp').click();
  await expect(writer.getByText('Đã lưu bản nháp.', { exact: true })).toBeVisible();
  await button(writer, 'Kiểm tra bản đã lưu').click();
  await expect(
    writer.getByText('Biên bản đã lưu không còn phát hiện chặn.', { exact: true }),
  ).toBeVisible();
  await button(writer, 'Nộp biên bản').click();
  await button(writer, 'Xác nhận nộp biên bản').click();
  await expect(writer.getByRole('heading', { name: 'Chờ xác nhận · Phiên bản 2' })).toBeVisible();
  await reviewer.goto(writer.url());
  await button(reviewer, 'Xem xét phê duyệt điều chỉnh').click();
  await button(reviewer.getByRole('dialog'), 'Phê duyệt điều chỉnh kết quả chính thức').click();
  await expect(reviewer.getByRole('heading', { name: 'Đã xác nhận · Phiên bản 2' })).toBeVisible({
    timeout: 15000,
  });
}

async function runLifecycle(
  preparer: Page,
  reviewer: Page,
  seasonCode: string,
  action: 'CLOSE' | 'REOPEN',
) {
  const actionLabel = action === 'CLOSE' ? 'Đóng mùa giải' : 'Mở lại mùa giải';
  await preparer.goto('/workspace/seasons');
  await preparer.getByRole('tab', { name: 'Đề xuất đóng/mở mùa giải' }).click();
  await preparer.getByRole('combobox', { name: 'Mùa giải của đề xuất' }).click();
  await preparer.getByRole('option', { name: new RegExp(seasonCode) }).click();
  await button(preparer, 'Tạo đề xuất').click();
  const createDialog = preparer.getByRole('dialog');
  await createDialog.getByLabel('Lý do đề xuất').fill(`Đề xuất ${actionLabel.toLowerCase()} mùa`);
  await button(createDialog, 'Lưu bản nháp').click();
  await expect(preparer.getByText('Đã lưu bản nháp đề xuất.')).toBeVisible();
  await preparer
    .getByRole('row')
    .filter({ hasText: actionLabel })
    .filter({ hasText: 'Bản nháp' })
    .getByRole('button', { name: /Chi tiết đề xuất/ })
    .click();
  await button(preparer, 'Gửi phê duyệt').click();
  const submitDialog = preparer.getByRole('dialog');
  await submitDialog.getByLabel('Lý do xử lý').fill(`Gửi duyệt ${actionLabel.toLowerCase()}`);
  await button(submitDialog, 'Xác nhận').click();
  await expect(preparer.getByText('Đã ghi nhận thao tác.')).toBeVisible();

  await reviewer.goto('/workspace/seasons');
  await reviewer.getByRole('tab', { name: 'Đề xuất đóng/mở mùa giải' }).click();
  await reviewer.getByRole('combobox', { name: 'Mùa giải của đề xuất' }).click();
  await reviewer.getByRole('option', { name: new RegExp(seasonCode) }).click();
  await reviewer
    .getByRole('row')
    .filter({ hasText: actionLabel })
    .filter({ hasText: 'Chờ phê duyệt' })
    .getByRole('button', { name: /Chi tiết đề xuất/ })
    .click();
  await button(reviewer, 'Phê duyệt').click();
  const approveDialog = reviewer.getByRole('dialog');
  await approveDialog.getByLabel('Lý do xử lý').fill(`Phê duyệt ${actionLabel.toLowerCase()}`);
  await button(approveDialog, 'Xác nhận').click();
  await expect(reviewer.getByText('Đã ghi nhận thao tác.')).toBeVisible();
}

test('BM5.3 summary confirmation, closure, reopen, stale review rejection and replacement download', async ({
  page,
  browser,
}, info) => {
  test.setTimeout(300000);
  page.setDefaultTimeout(25000);
  const { seasonId, matchId, code } = JSON.parse(process.env.PHASE7_SUMMARY!)[
    info.project.name === 'chrome' ? 0 : 1
  ];
  const reports = '/workspace/seasons/' + seasonId + '/reports';
  const results = '/workspace/seasons/' + seasonId + '/results?match=' + matchId;
  const reviewerContext = await browser.newContext({
    baseURL: process.env.E2E_BASE_URL,
    viewport: { width: 1600, height: 1000 },
  });
  const reviewer = await reviewerContext.newPage();
  const uc19Reviewer = await reviewerContext.newPage();
  reviewer.setDefaultTimeout(25000);
  uc19Reviewer.setDefaultTimeout(25000);
  try {
    const password = process.env.PHASE7_BROWSER_PASSWORD!;
    await page.setViewportSize({ width: 1366, height: 768 });
    await login(page, { username: 'phase7.manager', password });
    await login(reviewer, { username: 'phase7.reviewer', password });

    // 1. Manager inspects readiness (12 / 12), creates V1, verifies content and submits.
    await page.goto(reports);
    await selectSummaryForm(page);
    await expect(page.getByText('12 / 12')).toBeVisible();
    await button(page, 'Tổng kết').click();
    await button(page, 'Tạo bản nháp tổng kết').click();
    await expect(
      page.getByRole('heading', { name: 'Phiên bản 1 · Bản nháp đang soạn' }),
    ).toBeVisible();
    await expect(
      page
        .getByRole('region', { name: 'Tổng số bàn thắng toàn giải' })
        .getByText('14', { exact: true }),
    ).toBeVisible();
    await expect(
      page
        .getByRole('region', { name: 'Danh hiệu đội bóng' })
        .getByText('Không có', { exact: true }),
    ).toBeVisible();
    await page.screenshot({
      path: info.outputPath('summary-draft.png'),
      fullPage: true,
      animations: 'disabled',
    });
    await button(page, 'Gửi xác nhận').click();
    await button(page.getByRole('dialog'), 'Xác nhận').click();
    await expect(
      page
        .getByRole('region', { name: 'Chi tiết phiên bản tổng kết' })
        .getByText('Chờ xác nhận', { exact: true }),
    ).toBeVisible();
    await expect(button(page, 'Xác nhận tổng kết')).toHaveCount(0);

    // 2. Reviewer cancels confirmation once, then confirms V1 and downloads BM5.3 V1.
    await reviewer.goto(reports);
    await selectSummaryForm(reviewer);
    await button(reviewer, 'Tổng kết').click();
    await expect(
      reviewer.getByRole('heading', { name: 'Phiên bản 1 · Bản đang chờ xác nhận' }),
    ).toBeVisible();
    await reviewer.screenshot({
      path: info.outputPath('summary-review.png'),
      fullPage: true,
      animations: 'disabled',
    });
    await button(reviewer, 'Xác nhận tổng kết').click();
    await button(reviewer.getByRole('dialog'), 'Hủy').click();
    await expect(reviewer.getByRole('dialog')).toBeHidden();
    await expect(button(reviewer, 'Xác nhận tổng kết')).toBeFocused();
    await button(reviewer, 'Xác nhận tổng kết').click();
    await button(reviewer.getByRole('dialog'), 'Xác nhận').click();
    await expect(button(reviewer, 'Xuất XLSX')).toBeVisible();
    await reviewer.screenshot({
      path: info.outputPath('summary-confirmed-v1.png'),
      fullPage: true,
      animations: 'disabled',
    });
    await readSummaryWorkbook(reviewer, 1, 14);

    // 3. Close season through real UC05/06 flow; verify V1 remains downloadable while CLOSED.
    await runLifecycle(page, reviewer, code, 'CLOSE');
    await reviewer.goto(reports);
    await selectSummaryForm(reviewer);
    await expect(reviewer.getByText('Mùa giải đã đóng', { exact: true })).toBeVisible();
    await expect(button(reviewer, 'Xuất XLSX')).toBeEnabled();
    await readSummaryWorkbook(reviewer, 1, 14);

    // 4. Reopen season through real UC05/06 flow; V1 remains intact.
    await runLifecycle(page, reviewer, code, 'REOPEN');
    await page.goto(reports);
    await selectSummaryForm(page);
    await button(page, 'Tổng kết').click();
    await expect(
      page.getByRole('heading', { name: 'Phiên bản 1 · Bản đã xác nhận hiện hành' }),
    ).toBeVisible();

    // 5. Manager creates and submits successor Draft V2; Reviewer opens V2 review.
    await page.getByLabel('Lý do lập phiên bản mới').fill('Rà soát lại trước khi chốt mùa giải');
    await button(page, 'Tạo bản nháp tổng kết').click();
    await expect(
      page.getByRole('heading', { name: 'Phiên bản 2 · Bản kế tiếp đang xử lý' }),
    ).toBeVisible();
    await button(page, 'Gửi xác nhận').click();
    await button(page.getByRole('dialog'), 'Xác nhận').click();
    await expect(
      page
        .getByRole('region', { name: 'Chi tiết phiên bản tổng kết' })
        .getByText('Chờ xác nhận', { exact: true }),
    ).toBeVisible();

    await reviewer.goto(reports);
    await selectSummaryForm(reviewer);
    await button(reviewer, 'Tổng kết').click();
    await expect(
      reviewer.getByRole('heading', { name: 'Phiên bản 2 · Bản kế tiếp đang xử lý' }),
    ).toBeVisible();
    await expect(button(reviewer, 'Xác nhận tổng kết')).toBeVisible();

    // 6. Real UC19 correction lowers match 0 from 3-0 to 2-0 (total goals 14 -> 13).
    await correctMatchGoal(page, uc19Reviewer, results);

    // 7. Reviewer attempts to confirm stale V2 -> rejected with BASIS_CHANGED and actions cleared.
    await button(reviewer, 'Xác nhận tổng kết').click();
    await button(reviewer.getByRole('dialog'), 'Xác nhận').click();
    await expect(reviewer.getByRole('alert')).toContainText(/Căn cứ xét duyệt đã thay đổi/);
    await expect(button(reviewer, 'Xác nhận tổng kết')).toHaveCount(0);

    // 8. Withdraw stale V2, create replacement V3, confirm and download replacement BM5.3 V3.
    await page.goto(reports);
    await selectSummaryForm(page);
    await button(page, 'Tổng kết').click();
    await button(page, 'Rút đề xuất').click();
    const withdrawDialog = page.getByRole('dialog');
    await withdrawDialog.getByLabel('Lý do').fill('Rút bản lỗi thời sau điều chỉnh UC19');
    await button(withdrawDialog, 'Xác nhận').click();
    await expect(page.getByRole('status').filter({ hasText: 'Đã rút' })).toBeVisible();

    await page.getByLabel('Lý do lập phiên bản mới').fill('Cập nhật tổng kết sau điều chỉnh UC19');
    await button(page, 'Tạo bản nháp tổng kết').click();
    await expect(
      page.getByRole('heading', { name: 'Phiên bản 3 · Bản kế tiếp đang xử lý' }),
    ).toBeVisible();
    await button(page, 'Gửi xác nhận').click();
    await button(page.getByRole('dialog'), 'Xác nhận').click();

    await reviewer.goto(reports);
    await selectSummaryForm(reviewer);
    await button(reviewer, 'Tổng kết').click();
    await button(reviewer, 'Xác nhận tổng kết').click();
    await button(reviewer.getByRole('dialog'), 'Xác nhận').click();
    await expect(button(reviewer, 'Xuất XLSX')).toBeVisible();
    await readSummaryWorkbook(reviewer, 3, 13);

    // Check history tab disables historical download.
    await button(reviewer, 'Lịch sử').click();
    await reviewer.getByRole('button', { name: /Phiên bản 1/ }).click();
    await expect(button(reviewer, 'Xuất XLSX')).toBeDisabled();
    await reviewer.screenshot({
      path: info.outputPath('summary-history.png'),
      fullPage: true,
      animations: 'disabled',
    });
  } finally {
    await reviewerContext.close();
  }
});
