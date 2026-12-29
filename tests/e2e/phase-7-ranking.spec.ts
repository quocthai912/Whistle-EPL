import { expect as baseExpect, test, type Page, type Locator } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { login } from './login';

const expect = baseExpect.configure({ timeout: 20000 });
const reference = 'BB-PL-736';
const summary = 'Đội khách thắng sau loạt sút luân lưu';
const button = (page: Page | Locator, name: string) =>
  page.getByRole('button', { name, exact: true });
async function rows(table: Locator) {
  const body = table.locator('tbody tr');
  // UC20 can remount the table between a count check and a separate read.
  // Assert and return the very same DOM snapshot.
  let snapshot: string[][] = [];
  await expect
    .poll(async () => {
      snapshot = await body.evaluateAll((trs) =>
        trs.map((tr) =>
          Array.from(tr.querySelectorAll('td'), (cell) => cell.textContent?.trim() ?? ''),
        ),
      );
      return snapshot.length;
    })
    .toBe(4);
  return snapshot;
}
async function workbook(page: Page, form: string) {
  const start = Date.now();
  await button(page, 'Xuất XLSX').click();
  const download = page.waitForEvent('download');
  await button(page.getByRole('dialog'), 'Tải xuống').click();
  const file = await download;
  const path = await file.path();
  console.log(
    form,
    Date.now() - start,
    'ms',
    (await (await import('node:fs/promises')).stat(path)).size,
    'bytes',
  );
  const book = JSON.parse(
    execFileSync('python', [join(__dirname, 'phase-7-workbook.py'), path], { encoding: 'utf8' }),
  );
  expect(book.name).toBe(form);
  expect(JSON.stringify(book)).not.toContain(reference);
  expect(JSON.stringify(book)).not.toContain(summary);
  return book.rows as (string | number)[][];
}
async function correct(writer: Page, reviewer: Page, url: string) {
  await writer.goto(url);
  await button(writer, 'Tạo đề nghị điều chỉnh').click();
  const dialog = writer.getByRole('dialog');
  await dialog.getByLabel('Lý do điều chỉnh').fill('Bàn thắng bị hủy sau khi xem lại biên bản');
  await button(dialog, 'Tạo đề nghị điều chỉnh').click();
  await expect(writer.getByRole('heading', { name: 'Bản nháp · Phiên bản 2' })).toBeVisible();
  await button(writer, 'Bỏ bàn thắng 1').click();
  await writer.getByRole('spinbutton', { name: 'Tỷ số chủ nhà' }).fill('0');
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

test('independent playoff approval, UC19 and no longer required agree across official and public views', async ({
  page,
  browser,
}, info) => {
  test.setTimeout(300000);
  const { seasonId, matchId } = JSON.parse(process.env.PHASE7_RANKING!)[
    info.project.name === 'chrome' ? 0 : 1
  ];
  const home = '/seasons/' + seasonId,
    reports = '/workspace' + home + '/reports',
    results = '/workspace' + home + '/results?match=' + matchId;
  const reader = await browser.newPage({
    baseURL: process.env.E2E_BASE_URL,
    viewport: { width: 1600, height: 1000 },
  });
  const fan = await browser.newPage({ baseURL: process.env.E2E_BASE_URL });
  try {
    const password = process.env.PHASE7_BROWSER_PASSWORD!;
    console.log(info.project.name, browser.version());
    await page.setViewportSize({ width: 1366, height: 768 });
    await login(page, { username: 'phase7.manager', password });
    await login(reader, { username: 'phase7.reviewer', password });
    await page.goto(reports);
    await expect(page.getByText(/Chờ phân hạng.*1–4/)).toBeVisible();
    const clubs = (await rows(page.getByRole('table'))).map((row) => row[1]).reverse();
    await button(page, 'Phân hạng').click();
    for (const club of clubs) await button(page, club).click();
    await page.getByLabel('Ngày thi đấu', { exact: true }).fill('20/12/2026');
    await page.getByLabel('Ngày thi đấu', { exact: true }).press('Enter');
    await page.getByLabel('Biên bản gốc').fill(reference);
    await page.getByLabel('Tóm tắt kết quả').fill(summary);
    await expect(page.getByRole('alert')).toHaveCount(0);
    await page.screenshot({
      path: info.outputPath('draft.png'),
      fullPage: true,
      animations: 'disabled',
    });
    await button(page, 'Tạo bản nháp').click();
    await button(page, 'Gửi xét duyệt').click();
    await expect(page.getByText('Chờ phê duyệt', { exact: true })).toBeVisible();
    await expect(button(page, 'Phê duyệt')).toHaveCount(0);
    async function approve() {
      await reader.goto(reports);
      await button(reader, 'Xem xét phân hạng').click();
      await expect(reader.getByText('Synthetic manager', { exact: true })).toBeVisible();
      await reader.screenshot({
        path: info.outputPath(
          'review-' + (await reader.getByText(reference, { exact: true }).count()) + '.png',
        ),
        fullPage: true,
      });
      await button(reader, 'Phê duyệt').click();
      await expect(button(reader, 'Xuất XLSX')).toBeVisible();
    }
    await approve();
    async function reconcile(approved: boolean) {
      const preview = await rows(reader.getByRole('table'));
      if (approved) expect(preview.map((r) => r[1])).toEqual(clubs);
      expect(preview.map((r) => r[0])).toEqual(
        approved ? ['1', '2', '3', '4'] : ['1', '2', '2', '4'],
      );
      await expect(reader.getByText(/Chờ phân hạng/)).toHaveCount(approved ? 0 : 1);
      const sheet = await workbook(reader, 'BM5.1');
      expect(sheet.slice(-4).map((row) => row.map(String))).toEqual(preview);
      expect(sheet.some((r) => String(r[0]).includes('Chờ phân hạng'))).toBe(!approved);
      await reader.getByRole('combobox', { name: 'Loại báo cáo' }).click();
      await reader.getByRole('option', { name: 'Danh sách cầu thủ ghi bàn' }).click();
      const scorers = await workbook(reader, 'BM5.2');
      expect(scorers.slice(4).reduce((n, r) => n + Number(r[4]), 0)).toBe(approved ? 12 : 11);
      await page.goto(results + '&view=statistics');
      expect(await rows(page.getByRole('table', { name: 'Bảng xếp hạng chính thức' }))).toEqual(
        preview,
      );
      await expect(page.locator('body')).not.toContainText(reference);
      await expect(page.locator('body')).not.toContainText(summary);
      await expect(page.getByText(/Các nhóm đồng hạng đang chờ phân hạng/)).toHaveCount(
        approved ? 0 : 1,
      );
      if (!approved) {
        const warning = page.getByRole('alert').filter({ hasText: 'chờ phân hạng' });
        for (const row of preview.filter((r) => r[0] === '2'))
          await expect(warning).toContainText(row[1]);
      }
      for (const [path, label] of [
        ['', 'Bảng xếp hạng tóm tắt'],
        ['/standings', 'Bảng xếp hạng'],
      ]) {
        const response = fan.waitForResponse(
          (r) =>
            r.url().includes('/api/v1/public' + home + (path || '/dashboard')) &&
            r.status() === 200,
        );
        await fan.goto(home + path);
        const payload = await (await response).text();
        for (const secret of [
          reference,
          summary,
          'originalReference',
          'playoffSummary',
          'sourceKey',
          'Synthetic manager',
        ])
          expect(payload).not.toContain(secret);
        const table = fan.getByRole('table', { name: label, exact: true });
        const publicRows = await rows(table);
        expect(publicRows.map((r) => r.slice(0, 2))).toEqual(
          preview.map(([rank, club]) => [!approved && rank === '2' ? 'Đồng hạng 2' : rank, club]),
        );
        for (const [width, height] of [
          [360, 800],
          [768, 1024],
          [1366, 768],
        ]) {
          await fan.setViewportSize({ width, height });
          await expect(table).toBeVisible();
          expect(
            await fan.evaluate(() => document.documentElement.scrollWidth),
          ).toBeLessThanOrEqual(width);
        }
      }
    }
    await reconcile(true);
    await correct(page, reader, results);
    await reader.goto(reports);
    await reconcile(false);
    await page.goto(reports);
    await button(page, 'Phân hạng').click();
    await page.getByRole('button', { name: /Vị trí 1–4.*Không còn cần phân hạng/ }).click();
    await page.getByLabel('Lý do đề xuất').fill('Nhóm bốn đội không còn đồng hạng sau điều chỉnh');
    await button(page, 'Tạo bản nháp').click();
    await button(page, 'Gửi xét duyệt').click();
    await expect(page.getByText('Chờ phê duyệt', { exact: true })).toBeVisible();
    await approve();
    await expect(reader.getByText(/Chờ phân hạng.*2–3/)).toBeVisible();
    await button(reader, 'Lịch sử phân hạng').click();
    await reader.getByRole('combobox', { name: 'Lọc thao tác' }).click();
    await reader.getByRole('option', { name: 'Duyệt hồ sơ', exact: true }).click();
    const log = reader.getByRole('region', { name: 'Nhật ký phân hạng' });
    await expect(log.getByRole('listitem')).toHaveCount(2);
    await expect(log.getByRole('listitem').first()).toContainText('Synthetic reviewer');
    await reader.getByRole('button', { name: /Phiên bản 1/ }).click();
    await expect(reader.getByText(reference, { exact: true })).toBeVisible();
    await expect(button(reader, 'Phê duyệt')).toHaveCount(0);
    await reader.screenshot({ path: info.outputPath('history.png'), fullPage: true });
  } finally {
    await reader.close();
    await fan.close();
  }
});
