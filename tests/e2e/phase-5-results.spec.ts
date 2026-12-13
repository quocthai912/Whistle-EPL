import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import {
  browserAccount,
  browserAdministration,
} from '../../backend/tests/fixtures/browser-fixtures';
import { assertIsolatedTarget } from '../../backend/tests/fixtures/isolated-target.guard';
import { preparePhase5BrowserWorkflow } from '../../backend/tests/fixtures/phase-5-workflow';
import { login } from './login';
import { selectOption } from './select-option';

test('US1 prepares, explicitly records actual times, validates and submits an unofficial report across viewports (T021)', async ({
  browser,
}, testInfo) => {
  test.setTimeout(180000);
  testInfo.annotations.push({ type: 'browser-version', description: browser.version() });
  const url = assertIsolatedTarget(process.env.E2E_TEST_DATABASE_URL ?? '');
  const upstream = await browserAdministration();
  const officer = await browserAccount();
  const manager = await browserAccount();
  const season = await preparePhase5BrowserWorkflow(
    url,
    { officer: officer.id, manager: manager.id, admin: upstream.accounts[0].id },
    randomUUID().slice(0, 6).toUpperCase(),
  );
  const context = await browser.newContext({
    baseURL: process.env.E2E_BASE_URL,
    timezoneId: 'America/New_York',
    viewport: { width: 1366, height: 768 },
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.setDefaultNavigationTimeout(15000);
  const captureDir = process.env.E2E_RESULTS_CAPTURE_DIR;
  if (captureDir) await mkdir(captureDir, { recursive: true });
  try {
    await login(page, officer);
    console.info('US1: authenticated Results Officer');
    await page.getByRole('link', { name: 'Kết quả thi đấu', exact: true }).click();
    await page
      .getByRole('link', {
        name: `P5_${seasonLabel(season)} · P5_${seasonLabel(season)}`,
        exact: true,
      })
      .click();
    console.info('US1: selected scoped season');
    const match = season.matches[0];
    await page
      .getByRole('button', {
        name: `Mở biên bản ${match.home.abbreviation} – ${match.away.abbreviation}`,
      })
      .click();
    await page.getByRole('button', { name: 'Tạo bản nháp', exact: true }).click();
    console.info('US1: created report draft');
    await expect(page.getByRole('heading', { name: 'Bản nháp · Phiên bản 1' })).toBeVisible();
    await page.getByRole('textbox', { name: 'Họ tên trọng tài' }).fill('Trọng tài thử nghiệm');
    for (const button of [
      page.getByRole('button', { name: 'Lưu bản nháp', exact: true }),
      page.getByRole('button', { name: 'Phiên bản 1 · Bản nháp', exact: true }),
    ]) {
      await expect(button).toBeEnabled();
      await button.hover();
      await expect.poll(() => button.evaluate((element) => element.matches(':hover'))).toBe(true);
      await expect(button).toHaveCSS('color', 'rgb(255, 255, 255)');
      await expect(button).toHaveCSS('background-color', 'rgb(85, 44, 182)');
    }
    await page.getByRole('button', { name: 'Danh sách trận đấu', exact: true }).click();
    const dirty = page.getByRole('dialog', { name: 'Bỏ thay đổi chưa lưu?' });
    await expect(dirty).toBeVisible();
    await dirty.getByRole('button', { name: 'Tiếp tục chỉnh sửa' }).click();
    await expect(page.getByRole('textbox', { name: 'Họ tên trọng tài' })).toHaveValue(
      'Trọng tài thử nghiệm',
    );
    const savedRequests: { body: string | null; key: string | undefined }[] = [];
    let loseSaveResponse = true;
    await page.route('**/match-report-versions/*', async (route) => {
      if (route.request().method() !== 'PATCH') {
        await route.continue();
        return;
      }
      savedRequests.push({
        body: route.request().postData(),
        key: route.request().headers()['idempotency-key'],
      });
      if (loseSaveResponse) {
        loseSaveResponse = false;
        const response = await route.fetch();
        expect(response.status()).toBe(200);
        await route.abort('failed');
      } else await route.continue();
    });
    await page.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
    await expect(
      page.getByText('Chưa xác định kết quả lưu. Giữ nguyên nội dung và xác minh lại.', {
        exact: true,
      }),
    ).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Họ tên trọng tài' })).toBeDisabled();
    await page.getByRole('button', { name: 'Xác minh kết quả lưu', exact: true }).click();
    await expect(page.getByText('Đã lưu bản nháp.', { exact: true })).toBeVisible();
    expect(savedRequests).toHaveLength(2);
    expect(savedRequests[1]).toEqual(savedRequests[0]);
    await page.unroute('**/match-report-versions/*');
    await page.getByRole('button', { name: 'Ghi nhận trận đã kết thúc', exact: true }).click();
    const actual = page.getByRole('dialog', { name: 'Ghi nhận trận đã kết thúc', exact: true });
    await actual.getByRole('textbox', { name: 'Bắt đầu thực tế' }).fill('20/08/2026 17:00');
    await actual.getByRole('textbox', { name: 'Kết thúc thực tế' }).fill('20/08/2026 19:00');
    await actual.getByRole('textbox', { name: 'Kết thúc thực tế' }).press('Escape');
    await actual.getByRole('button', { name: 'Ghi nhận trận đã kết thúc', exact: true }).click();
    await expect(actual).toBeHidden();
    console.info('US1: recorded completed progression');
    await page.getByRole('button', { name: 'Kiểm tra bản đã lưu', exact: true }).click();
    await expect(page.getByText(/phát hiện chặn cần xử lý/)).toBeVisible();
    await page.getByRole('button', { name: 'Kiểm tra bản đã lưu', exact: true }).focus();
    await expect(
      page.getByRole('button', { name: 'Kiểm tra bản đã lưu', exact: true }),
    ).toBeFocused();
    for (const club of season.clubs)
      await selectOption(
        page,
        `Thêm cầu thủ ${club.abbreviation}`,
        `1 · P5_${seasonLabel(season)}${season.clubs.indexOf(club)} (P5_${seasonLabel(season)}${season.clubs.indexOf(club)})`,
      );
    await page.getByRole('spinbutton', { name: 'Tỷ số chủ nhà', exact: true }).fill('0');
    await page.getByRole('spinbutton', { name: 'Tỷ số đội khách', exact: true }).fill('0');
    await page
      .getByRole('textbox', { name: 'Tham chiếu biên bản gốc' })
      .fill('BM3 tổng hợp 20/08/2026');
    await page.getByRole('checkbox', { name: 'Đã đối chiếu chữ ký trên biên bản gốc' }).check();
    await page.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
    await expect(page.getByText('Có thay đổi chưa lưu', { exact: true })).toBeHidden();
    await expect(page.getByText('Đã lưu bản nháp.', { exact: true })).toBeVisible();
    for (const [width, height] of [
      [1366, 768],
      [768, 1024],
      [360, 800],
    ]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => window.scrollTo(0, 0));
      if (captureDir)
        await page.screenshot({
          path: join(captureDir, `report-${testInfo.project.name}-${width}.png`),
          fullPage: true,
        });
      const dimensions = await page.evaluate(() => ({
        viewport: window.innerWidth,
        document: document.documentElement.scrollWidth,
      }));
      if (dimensions.document > width)
        console.info(
          'US1 overflow',
          await page.evaluate(() =>
            [...document.querySelectorAll<HTMLElement>('body *')]
              .filter(
                (el) =>
                  el.getBoundingClientRect().right > innerWidth + 1 &&
                  !el.closest('[class*="tableScroll"]'),
              )
              .slice(-12)
              .map((el) => ({
                tag: el.tagName,
                cls: el.className,
                right: Math.round(el.getBoundingClientRect().right),
                width: Math.round(el.getBoundingClientRect().width),
              })),
          ),
        );
      expect(dimensions).toEqual({ viewport: width, document: width });
    }
    await page.getByRole('button', { name: 'Kiểm tra bản đã lưu', exact: true }).click();
    await expect(
      page.getByText('Biên bản đã lưu không còn phát hiện chặn.', { exact: true }),
    ).toBeVisible();
    let submissions = 0;
    await page.route('**/match-report-versions/*/submit', async (route) => {
      submissions++;
      const response = await route.fetch();
      expect(response.status()).toBe(200);
      await route.abort('failed');
    });
    await page.getByRole('button', { name: 'Nộp biên bản', exact: true }).click();
    await page.getByRole('button', { name: 'Xác nhận nộp biên bản', exact: true }).click();
    await page.getByRole('button', { name: 'Kiểm tra kết quả xử lý', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Chờ xác nhận · Phiên bản 1' })).toBeVisible();
    expect(submissions).toBe(1);
    await expect(page.getByText('Chưa phải kết quả chính thức', { exact: true })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Họ tên trọng tài' })).toBeDisabled();
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Chờ xác nhận · Phiên bản 1' })).toBeVisible();
    const submittedUrl = page.url();
    const reviewContext = await browser.newContext({
      baseURL: process.env.E2E_BASE_URL,
      viewport: { width: 1366, height: 768 },
      timezoneId: 'UTC',
    });
    const reviewPage = await reviewContext.newPage();
    reviewPage.setDefaultTimeout(15000);
    try {
      await login(reviewPage, manager);
      await reviewPage.goto(submittedUrl);
      await expect(reviewPage.getByRole('textbox', { name: 'Họ tên trọng tài' })).toBeDisabled();
      await reviewPage.getByRole('button', { name: 'Xem xét xác nhận', exact: true }).click();
      const review = reviewPage.getByRole('dialog', { name: 'Xem xét biên bản · Phiên bản 1' });
      await expect(
        review.getByText('Đã kiểm tra đầy đủ biên bản đã nộp.', { exact: true }),
      ).toBeVisible();
      const confirm = review.getByRole('button', {
        name: 'Xác nhận kết quả chính thức',
        exact: true,
      });
      await expect(confirm).toBeEnabled();
      for (const [width, height] of [
        [1366, 768],
        [768, 1024],
        [360, 800],
      ]) {
        await review.getByRole('button', { name: 'Hủy', exact: true }).click();
        await expect(review).toBeHidden();
        await reviewPage.setViewportSize({ width, height });
        await reviewPage.getByRole('button', { name: 'Xem xét xác nhận', exact: true }).click();
        await expect(
          review.getByText('Đã kiểm tra đầy đủ biên bản đã nộp.', { exact: true }),
        ).toBeVisible();
        await confirm.scrollIntoViewIfNeeded();
        await expect
          .poll(() => reviewPage.evaluate(() => document.documentElement.scrollWidth), {
            timeout: 5000,
          })
          .toBe(width);
        if (captureDir)
          await reviewPage.screenshot({
            path: join(captureDir, `review-${testInfo.project.name}-${width}.png`),
          });
        const reviewWidth = await reviewPage.evaluate(() => document.documentElement.scrollWidth);
        expect(reviewWidth).toBe(width);
      }
      const decisions: { body: string | null; key: string | undefined }[] = [];
      let loseConfirmation = true;
      await reviewPage.route('**/match-report-versions/*/confirm', async (route) => {
        decisions.push({
          body: route.request().postData(),
          key: route.request().headers()['idempotency-key'],
        });
        if (loseConfirmation) {
          loseConfirmation = false;
          const response = await route.fetch();
          expect(response.status()).toBe(200);
          await route.abort('failed');
        } else await route.continue();
      });
      await confirm.click();
      await expect(
        review.getByText('Chưa xác định kết quả quyết định. Giữ nguyên yêu cầu và xác minh lại.', {
          exact: true,
        }),
      ).toBeVisible();
      await review.getByRole('button', { name: 'Xác minh cùng quyết định', exact: true }).click();
      await expect(
        reviewPage.getByRole('heading', { name: 'Đã xác nhận · Phiên bản 1', exact: true }),
      ).toBeVisible();
      await expect(
        reviewPage.getByRole('button', { name: 'Phiên bản 1 · Đã xác nhận', exact: true }),
      ).toBeVisible();
      expect(decisions).toHaveLength(2);
      expect(decisions[1]).toEqual(decisions[0]);
      await expect(reviewPage.getByText('Kết quả chính thức', { exact: true })).toBeVisible();
    } finally {
      await reviewContext.close();
    }
  } finally {
    await context.close();
  }
});
function seasonLabel(season: Awaited<ReturnType<typeof preparePhase5BrowserWorkflow>>) {
  return season.clubs[0].name.slice(5, -1);
}
