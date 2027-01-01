import { expect, test, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import { login } from './login';

type Row = (string | number)[];
function expectedScorers(): Row[] {
  const players: { id: string; code: string; club: string; shirt: number }[] = JSON.parse(
    process.env.PHASE7_SCORERS!,
  );
  expect(players).toHaveLength(40);
  // Every host wins 19 times. Shirt 3 scores once, shirt 2 scores the other 18.
  return players
    .sort((a, b) => a.shirt - b.shirt || a.id.localeCompare(b.id))
    .map((p, i) => [
      i + 1,
      p.shirt === 3 ? '=Nguyễn ' + p.code : p.code,
      'Club ' + p.club.slice(3),
      'Không thuộc U21',
      p.shirt === 3 ? 1 : 18,
    ]);
}
async function checkPreview(page: Page, expected: Row[]) {
  const body = page.locator('tbody tr');
  await expect(body).toHaveCount(expected.length);
  await expect(page.getByText(/Ngày tổng hợp/)).not.toContainText(/\d+ dòng/);
  expect(
    await page
      .getByRole('table')
      .locator('th, td')
      .evaluateAll((cells) => cells.every((cell) => getComputedStyle(cell).textAlign === 'center')),
  ).toBe(true);
  expect(
    await body.evaluateAll((rows) =>
      rows.map((row) => Array.from(row.querySelectorAll('td'), (c) => c.textContent)),
    ),
  ).toEqual(expected.map((row) => row.map(String)));
}
async function checkDownload(page: Page, form: string, rows: Row[]) {
  const start = Date.now();
  await page.getByRole('button', { name: 'Xuất XLSX' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('P7_0');
  await expect(dialog).toContainText(String(rows[0][0]));
  await expect(dialog).not.toContainText(form);
  const pending = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Tải xuống' }).click();
  const file = await pending;
  const path = await file.path();
  const date = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh' }).format(
    new Date(),
  );
  expect(file.suggestedFilename()).toBe(form + '-' + date.split('/').reverse().join('-') + '.xlsx');
  console.log(form, Date.now() - start, 'ms including dialog,', (await stat(path)).size, 'bytes');
  const actual = JSON.parse(
    execFileSync('python', [join(__dirname, 'phase-7-workbook.py'), path], { encoding: 'utf8' }),
  );
  expect(actual).toEqual({
    name: form,
    rows: [rows[0], ['Mùa giải', 'P7_0'], ['Ngày', date], ...rows.slice(1)],
  });
}
test('manager reviews both forms and downloads all rows from the second scorer page', async ({
  page,
  browser,
}, info) => {
  test.setTimeout(120000);
  console.log(info.project.name, browser.version());
  await login(page, { username: 'phase7.manager', password: process.env.PHASE7_BROWSER_PASSWORD! });
  await page.goto('/workspace/seasons/' + process.env.PHASE7_EMPTY_ID!.toUpperCase() + '/reports');
  await expect(page.getByText(/Chưa có kết quả chính thức/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Xuất XLSX' })).toHaveCount(0);
  await page.getByRole('combobox', { name: 'Mùa giải' }).click();
  await page.getByRole('option', { name: /P7_0/ }).click();
  await expect(page).toHaveURL('/workspace/seasons/' + process.env.PHASE7_SEASON_ID + '/reports');
  const clubs = Array.from({ length: 20 }, (_, i) => 'Club R0' + i).sort();
  await expect(page.getByText(/Chờ phân hạng/)).toContainText('Vô địch, Dự cúp, Xuống hạng');
  await expect(page.getByText(clubs.join(', '), { exact: true })).toBeVisible();
  const standings = clubs.map((c) => [1, c, 38, 19, 0, 19, 19, 19, 0, 57]);
  await checkPreview(page, standings);
  await page.screenshot({ path: info.outputPath('standings.png'), fullPage: true });
  await page.getByRole('button', { name: 'Xuất XLSX' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Hủy' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Xuất XLSX' })).toBeFocused();
  await checkDownload(page, 'BM5.1', [
    ['Bảng xếp hạng'],
    ['Chờ phân hạng · Vị trí 1–20 · ' + clubs.join(', ') + ' · Vô địch, Dự cúp, Xuống hạng'],
    ['Hạng', 'Đội', 'Trận', 'Thắng', 'Hòa', 'Thua', 'BT', 'BB', 'HS', 'Điểm'],
    ...standings,
  ]);
  await page.getByRole('combobox', { name: 'Loại báo cáo' }).click();
  await page.getByRole('option', { name: 'Danh sách cầu thủ ghi bàn', exact: true }).click();
  const scorers = expectedScorers();
  const body = page.locator('tbody tr');
  for (const offset of [0, 20]) {
    if (offset) await page.getByRole('button', { name: 'Trang sau' }).click();
    await expect(body.first().locator('td').first()).toHaveText(String(offset + 1));
    await checkPreview(page, scorers.slice(offset, offset + 20));
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: info.outputPath('scorers.png'), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await checkDownload(page, 'BM5.2', [
    ['Danh sách cầu thủ ghi bàn'],
    ['STT', 'Tên cầu thủ', 'Tên đội', 'Loại đăng ký', 'Tổng số bàn thắng'],
    ...scorers,
  ]);
});
