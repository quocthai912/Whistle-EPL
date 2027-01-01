import { expect as baseExpect, test, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { stat, writeFile } from 'node:fs/promises';
import { login } from './login';

const expect = baseExpect.configure({ timeout: 30000 });
test.skip(process.env.PHASE7_TIMING !== '1', 'Dedicated HQ-04 fixture only');

async function summary(page: Page, url: string) {
  await page.goto(url);
  await page.getByRole('combobox', { name: 'Loại báo cáo' }).click();
  await page.getByRole('option', { name: 'Tổng kết mùa giải', exact: true }).click();
  await expect(page.getByText('380 / 380')).toBeVisible();
  await page.getByRole('button', { name: 'Tổng kết', exact: true }).click();
}

const prepareOnly = process.env.PHASE7_K6 === '1';
test(
  prepareOnly
    ? 'HQ-04 prepares confirmed V1 without exporting'
    : 'HQ-04 delivers all three confirmed 380-match reports',
  async ({ page, browser }, info) => {
    test.skip(prepareOnly && info.project.name !== 'chrome', 'Only Chrome creates the handoff');
    test.setTimeout(300000);
    page.setDefaultTimeout(30000);
    const url = '/workspace/seasons/' + process.env.PHASE7_SEASON_ID + '/reports';
    const password = process.env.PHASE7_BROWSER_PASSWORD!;
    await login(page, { username: 'phase7.manager', password });
    await summary(page, url);
    const create = page.getByRole('button', { name: 'Tạo bản nháp tổng kết', disabled: false });
    const confirmed = page.getByRole('heading', {
      name: 'Phiên bản 1 · Bản đã xác nhận hiện hành',
    });
    await expect(create.or(confirmed).first()).toBeVisible();
    if (await create.isVisible()) {
      await create.click();
      await page.getByRole('button', { name: 'Gửi xác nhận' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Xác nhận' }).click();
      await expect(page.getByRole('heading', { name: /Bản đang chờ xác nhận/ })).toBeVisible();
      const reviewer = await browser.newPage({ baseURL: process.env.E2E_BASE_URL });
      try {
        await login(reviewer, { username: 'phase7.reviewer', password });
        await summary(reviewer, url);
        await reviewer.getByRole('button', { name: 'Xác nhận tổng kết' }).click();
        await reviewer.getByRole('dialog').getByRole('button', { name: 'Xác nhận' }).click();
        await expect(reviewer.getByRole('button', { name: 'Xuất XLSX' })).toBeEnabled();
      } finally {
        await reviewer.close();
      }
    }
    // Pin the confirmed draft date independently of subsequent previews and offline replay.
    const response = await page.request.get(
      '/api/v1/seasons/' + process.env.PHASE7_SEASON_ID + '/summary-versions',
    );
    expect(response.ok()).toBe(true);
    const { data } = await response.json();
    const summaryVersion = data.versions.find(
      (v: { versionId: string }) => v.versionId === data.currentConfirmedVersionId,
    );
    expect(summaryVersion?.versionNumber).toBe(1);
    expect(summaryVersion.reportDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    if (prepareOnly) {
      await writeFile(
        '.verification/phase-7-k6.json',
        JSON.stringify({
          origin: process.env.E2E_BASE_URL,
          kind: 'ISOLATED_PHASE7_REPORTS',
          seasonId: process.env.PHASE7_SEASON_ID,
          summaryDate: summaryVersion.reportDate,
          summaryId: summaryVersion.versionId,
          digest: process.env.PHASE7_DIGEST,
          matches: 380,
          clubs: 20,
          q: 4,
          r: 3,
          password,
        }),
        { flag: 'wx', mode: 0o600 },
      );
      return;
    }
    await page.goto(url);
    await expect(page.getByRole('columnheader', { name: 'Hạng', exact: true })).toBeVisible();
    for (const [form, label] of [
      ['BM5.2', 'Danh sách cầu thủ ghi bàn'],
      ['BM5.3', 'Tổng kết mùa giải'],
      ['BM5.1', 'Bảng xếp hạng'],
    ]) {
      await test.step(form, async () => {
        await page.getByRole('combobox', { name: 'Loại báo cáo' }).click();
        const ready = page.waitForResponse((r) =>
          r
            .url()
            .split('?')[0]
            .endsWith('/reports/' + form),
        );
        const start = performance.now();
        await page.getByRole('option', { name: label, exact: true }).click();
        const read = await ready;
        expect(read.status()).toBe(200);
        const button = page.getByRole('button', { name: 'Xuất XLSX' });
        await expect(button).toBeEnabled({ timeout: 30000 });
        const preview = performance.now();
        await button.click();
        const confirm = page.getByRole('dialog').getByRole('button', { name: 'Tải xuống' });
        await expect(confirm).toBeEnabled();
        const prompt = performance.now();
        const delivery = page.waitForResponse(
          (r) =>
            r
              .url()
              .split('?')[0]
              .endsWith('/reports/' + form + '/export'),
          { timeout: 90000 },
        );
        const pending = page.waitForEvent('download', { timeout: 95000 });
        // A safe refusal has no download event. Observe it without waiting for the timeout.
        const received = Promise.race([
          pending,
          delivery.then((response) => {
            if (!response.ok()) throw Error(form + ' export returned ' + response.status());
            return pending;
          }),
        ]);
        const release = performance.now();
        await confirm.click();
        const file = await received;
        const path = await file.path();
        const delivered = performance.now();
        const totalMs = prompt - start + delivered - release;
        const { data: report } = await read.json();
        expect(report.form).toBe(form);
        if (form === 'BM5.3') {
          expect(report.versionId).toBe(summaryVersion.versionId);
          expect(report.date).toBe(summaryVersion.reportDate);
        }
        console.log(
          JSON.stringify({
            form,
            reportDate: report.date,
            browser: info.project.name,
            version: browser.version(),
            previewMs: preview - start,
            dialogMs: prompt - preview,
            humanWaitMs: release - prompt,
            deliveryMs: delivered - release,
            totalMs,
            bytes: (await stat(path)).size,
          }),
        );
        expect.soft(totalMs, form).toBeLessThanOrEqual(5000);
        await file.saveAs(info.outputPath(form + '.xlsx'));
        if (form !== 'BM5.3') {
          const visible = await page
            .locator('tbody tr')
            .evaluateAll((rows) =>
              rows.map((row) => Array.from(row.querySelectorAll('td'), (cell) => cell.textContent)),
            );
          const book = JSON.parse(
            execFileSync('python', [join(__dirname, 'phase-7-workbook.py'), path], {
              encoding: 'utf8',
            }),
          ) as { rows: (string | number)[][] };
          expect.soft(visible).toEqual(book.rows.slice(4).map((row) => row.map(String)));
        } else {
          await expect
            .soft(page.getByRole('region', { name: 'Tổng số bàn thắng toàn giải' }))
            .toContainText('570');
        }
        execFileSync('python', [join(__dirname, 'phase-7-timing.py'), form, path, report.date], {
          stdio: 'inherit',
        });
      });
    }
  },
);
