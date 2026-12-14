import { randomUUID } from 'node:crypto';
import { mkdir, writeFile, realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, dirname, relative, isAbsolute } from 'node:path';
import { expect, test } from '@playwright/test';
import {
  browserAccount,
  browserAdministration,
} from '../../backend/tests/fixtures/browser-fixtures';
import { assertIsolatedTarget } from '../../backend/tests/fixtures/isolated-target.guard';
import {
  preparePhase5BrowserWorkflow,
  readPhase5BrowserOfficialState,
  readPhase5BrowserProgressionState,
  readPhase5BrowserReconciliationState,
  enablePhase5BrowserScheduling,
  grantPhase5BrowserCorrection,
  preparePhase5BrowserEligibility,
  preparePhase5BrowserSummary,
} from '../../backend/tests/fixtures/phase-5-workflow';
import { login } from './login';
import { openOptions, selectOption } from './select-option';

test('US7 real Registry correction and independent no-impact / UC19-required / unresolved review (T062 T065)', async ({
  browser,
}, testInfo) => {
  test.setTimeout(240000);
  testInfo.annotations.push({ type: 'browser-version', description: browser.version() });
  const upstream = await browserAdministration();
  const officer = await browserAccount(),
    manager = await browserAccount();
  const { season, report } = await preparePhase5BrowserEligibility(
    process.env.E2E_TEST_DATABASE_URL ?? '',
    { officer: officer.id, manager: manager.id, admin: upstream.accounts[0].id },
    randomUUID().slice(0, 6).toUpperCase(),
  );
  const contexts = await Promise.all(
    [officer, manager].map(() =>
      browser.newContext({
        baseURL: process.env.E2E_BASE_URL,
        timezoneId: 'America/New_York',
        viewport: { width: 1366, height: 768 },
      }),
    ),
  );
  const [writer, reviewer] = await Promise.all(contexts.map((c) => c.newPage()));
  const base = `/workspace/seasons/${season.seasonId}/results?match=${report.matchId}`;
  try {
    await login(writer, officer);
    await login(reviewer, manager);
    await reviewer.goto(`${base}&version=${report.versionId}`);
    await reviewer.getByRole('button', { name: 'Xem xét xác nhận', exact: true }).click();
    await reviewer
      .getByRole('dialog')
      .getByRole('button', { name: 'Xác nhận kết quả chính thức', exact: true })
      .click();
    await expect(
      reviewer.getByRole('heading', { name: 'Đã xác nhận · Phiên bản 1', exact: true }),
    ).toBeVisible();
    await preparePhase5BrowserSummary(
      process.env.E2E_TEST_DATABASE_URL ?? '',
      season.seasonId,
      report.versionId,
      officer.id,
      manager.id,
    );
    const dispositions = [
      ['Đã xác minh không ảnh hưởng', 'RESOLVED'],
      ['Cần điều chỉnh kết quả chính thức (UC19)', 'OPEN'],
      ['Chưa giải quyết / ngoài phạm vi', 'OPEN'],
    ] as const;
    for (let index = 0; index < dispositions.length; index++) {
      const [label, holdState] = dispositions[index];
      // Authenticated Registry HTTP command, not fixture-created causes or intercepted transport.
      const changed = await writer.evaluate(
        async ({ playerId, index }) => {
          const csrf = (await (await fetch('/api/v1/auth/csrf')).json()).data.csrfToken;
          const before = (await (await fetch(`/api/v1/players/${playerId}`)).json()).data;
          const response = await fetch(`/api/v1/players/${playerId}`, {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              'X-CSRF-Token': csrf,
              'Idempotency-Key': crypto.randomUUID(),
            },
            body: JSON.stringify({
              expectedRevision: before.revision,
              birthDate: `1999-01-0${index + 1}`,
              correctionReason: `Đính chính giấy khai sinh ${index + 1}`,
              correctionBasis: 'Đối chiếu bản sao chứng thực',
            }),
          });
          return response.status;
        },
        { playerId: season.clubs[0].playerId, index },
      );
      expect(changed).toBe(200);
      await writer.goto(`${base}&view=eligibility`);
      await writer
        .getByRole('button', { name: /^Xem ảnh hưởng ·/ })
        .first()
        .click();
      await expect(
        writer.getByText(`Đính chính giấy khai sinh ${index + 1}`, { exact: true }),
      ).toBeVisible();
      await selectOption(writer, 'Kết luận đề xuất', label);
      const evidence = `Đã đối chiếu nguồn đăng ký tại giờ bắt đầu; hồ sơ số ${index + 1}. `.repeat(
        5,
      );
      await writer.getByRole('textbox', { name: 'Bằng chứng', exact: true }).fill(evidence);
      await writer
        .getByRole('textbox', { name: 'Nhận định thẩm định', exact: true })
        .fill(`Thẩm định độc lập: ${label}`);
      await writer.getByRole('button', { name: 'Lưu thẩm định', exact: true }).click();
      await expect(writer.getByText('Đã ghi nhận thẩm định.', { exact: true })).toBeVisible();
      await writer.getByRole('button', { name: 'Nộp thẩm định', exact: true }).click();
      await writer
        .getByRole('dialog')
        .getByRole('button', { name: 'Nộp thẩm định', exact: true })
        .click();
      await expect(
        writer.getByRole('button', { name: 'Rút thẩm định', exact: true }),
      ).toBeVisible();
      await expect(
        writer.getByRole('button', { name: 'Phê duyệt thẩm định', exact: true }),
      ).toHaveCount(0);
      const versionId = new URL(writer.url()).searchParams.get('eligibilityVersion')!;
      await reviewer.goto(writer.url());
      await expect(reviewer.getByText('Đang tải biên bản...', { exact: true })).toBeHidden();
      await expect(
        reviewer.getByRole('textbox', { name: 'Bằng chứng', exact: true }),
      ).toBeDisabled();
      for (const [width, height] of [
        [1366, 768],
        [768, 1024],
        [360, 800],
      ]) {
        await reviewer.setViewportSize({ width, height });
        const decide = reviewer.getByRole('button', { name: 'Phê duyệt thẩm định', exact: true });
        await decide.scrollIntoViewIfNeeded();
        await decide.focus();
        await expect(decide).toBeFocused();
        expect(await reviewer.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
        if (process.env.E2E_RESULTS_CAPTURE_DIR && index === 0)
          await reviewer.screenshot({
            path: join(
              process.env.E2E_RESULTS_CAPTURE_DIR,
              `us7-${testInfo.project.name}-${width}.png`,
            ),
            fullPage: false,
          });
      }
      await reviewer
        .getByRole('region', { name: 'Thẩm định ảnh hưởng tư cách' })
        .getByRole('button', { name: 'Phê duyệt thẩm định', exact: true })
        .click();
      const dialog = reviewer.getByRole('dialog', { name: 'Phê duyệt thẩm định', exact: true });
      await expect(dialog.getByText(evidence.trim(), { exact: true })).toBeVisible();
      await dialog.getByRole('button', { name: 'Hủy', exact: true }).click();
      await expect(dialog).toBeHidden();
      await reviewer
        .getByRole('region', { name: 'Thẩm định ảnh hưởng tư cách' })
        .getByRole('button', { name: 'Phê duyệt thẩm định', exact: true })
        .click();
      await dialog.getByRole('button', { name: 'Phê duyệt thẩm định', exact: true }).click();
      await expect(dialog).toBeHidden();
      const result = await reviewer.evaluate(
        async (id) =>
          (await (await fetch(`/api/v1/result-eligibility-review-versions/${id}`)).json()).data,
        versionId,
      );
      expect(result).toMatchObject({ state: 'APPROVED', holdState });
      await reviewer.getByRole('button', { name: 'Biên bản', exact: true }).click();
      await expect(reviewer.getByText('Kết quả chính thức', { exact: true })).toBeVisible();
    }
    if (process.env.E2E_RESULTS_RECOVERY_FIXTURE) {
      const filename = `${process.env.E2E_RESULTS_RECOVERY_FIXTURE}.${testInfo.project.name}.${randomUUID()}.json`;
      if (!isAbsolute(filename))
        throw new Error('Absolute protected recovery fixture path required.');
      const parent = await realpath(dirname(filename));
      const normalize = (value: string) =>
        process.platform === 'win32' ? value.toLowerCase() : value;
      if (normalize(parent) !== normalize(resolve(dirname(filename))))
        throw new Error('Canonical recovery fixture parent required.');
      const roots = [await realpath(tmpdir()), await realpath(resolve('.verification'))];
      if (
        !roots.some((root) => {
          const rel = relative(normalize(root), normalize(parent));
          return !rel.startsWith('..') && !isAbsolute(rel);
        })
      )
        throw new Error('Isolated recovery fixture parent required.');
      await writeFile(
        filename,
        JSON.stringify({
          evidenceKind: 'ISOLATED_PHASE5_RECOVERY',
          seasonId: season.seasonId,
          matchId: report.matchId,
          reportVersionId: report.versionId,
          managerLogin: manager,
          officerLogin: officer,
          oldCookie: (await contexts[1].cookies()).map((c) => `${c.name}=${c.value}`).join('; '),
        }),
        { mode: 0o600, flag: 'wx' },
      );
    }
  } finally {
    await Promise.all(contexts.map((c) => c.close()));
  }
});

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

test('US2/US3/US4 confirms, corrects with delegated preparation and reads coherent statistics/history (T028 T034 T040)', async ({
  browser,
}, testInfo) => {
  test.setTimeout(360000);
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
  const label = seasonLabel(season);
  const match = season.matches[0];
  const officerContext = await browser.newContext({
    baseURL: process.env.E2E_BASE_URL,
    timezoneId: 'America/New_York',
    viewport: { width: 1366, height: 768 },
  });
  const managerContext = await browser.newContext({
    baseURL: process.env.E2E_BASE_URL,
    timezoneId: 'UTC',
    viewport: { width: 1366, height: 768 },
  });
  const officerPage = await officerContext.newPage();
  const managerPage = await managerContext.newPage();
  officerPage.setDefaultTimeout(15000);
  managerPage.setDefaultTimeout(15000);
  const captureDir = process.env.E2E_RESULTS_CAPTURE_DIR;
  if (captureDir) await mkdir(captureDir, { recursive: true });
  try {
    // 1. Officer prepares and submits V1 with 1 Home ordinary goal + 1 Away own goal (2-0).
    await login(officerPage, officer);
    await officerPage.getByRole('link', { name: 'Kết quả thi đấu', exact: true }).click();
    await officerPage.getByRole('link', { name: `P5_${label} · P5_${label}`, exact: true }).click();
    await officerPage
      .getByRole('button', {
        name: `Mở biên bản ${match.home.abbreviation} – ${match.away.abbreviation}`,
      })
      .click();
    await officerPage.getByRole('button', { name: 'Tạo bản nháp', exact: true }).click();
    await expect(
      officerPage.getByRole('heading', { name: 'Bản nháp · Phiên bản 1' }),
    ).toBeVisible();
    await officerPage
      .getByRole('button', { name: 'Ghi nhận trận đã kết thúc', exact: true })
      .click();
    const actual = officerPage.getByRole('dialog', {
      name: 'Ghi nhận trận đã kết thúc',
      exact: true,
    });
    await actual.getByRole('textbox', { name: 'Bắt đầu thực tế' }).fill('20/08/2026 17:00');
    await actual.getByRole('textbox', { name: 'Kết thúc thực tế' }).fill('20/08/2026 19:00');
    await actual.getByRole('textbox', { name: 'Kết thúc thực tế' }).press('Escape');
    await actual.getByRole('button', { name: 'Ghi nhận trận đã kết thúc', exact: true }).click();
    await expect(actual).toBeHidden();

    for (const club of season.clubs) {
      const idx = season.clubs.indexOf(club);
      await selectOption(
        officerPage,
        `Thêm cầu thủ ${club.abbreviation}`,
        `1 · P5_${label}${idx} (P5_${label}${idx})`,
      );
    }
    const homeIdx = season.clubs.findIndex((c) => c.clubId === match.home.clubId);
    const awayIdx = season.clubs.findIndex((c) => c.clubId === match.away.clubId);
    await officerPage.getByRole('button', { name: 'Thêm bàn thắng', exact: true }).click();
    await selectOption(officerPage, 'Cầu thủ bàn thắng 1', `P5_${label}${homeIdx}`);
    await selectOption(officerPage, 'Loại bàn thắng 1', 'A · Ordinary goal');
    await officerPage.getByRole('spinbutton', { name: 'Phút bàn thắng 1', exact: true }).fill('25');

    await officerPage.getByRole('button', { name: 'Thêm bàn thắng', exact: true }).click();
    await selectOption(officerPage, 'Cầu thủ bàn thắng 2', `P5_${label}${awayIdx}`);
    await selectOption(officerPage, 'Loại bàn thắng 2', 'C · Own goal');
    await officerPage.getByRole('spinbutton', { name: 'Phút bàn thắng 2', exact: true }).fill('60');

    await officerPage.getByRole('spinbutton', { name: 'Tỷ số chủ nhà', exact: true }).fill('2');
    await officerPage.getByRole('spinbutton', { name: 'Tỷ số đội khách', exact: true }).fill('0');
    await officerPage
      .getByRole('textbox', { name: 'Họ tên trọng tài' })
      .fill('Trọng tài kiểm thử US2');
    await officerPage.getByRole('textbox', { name: 'Tham chiếu biên bản gốc' }).fill('BM3-US2-V1');
    await officerPage
      .getByRole('checkbox', { name: 'Đã đối chiếu chữ ký trên biên bản gốc' })
      .check();
    await officerPage.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
    await expect(officerPage.getByText('Đã lưu bản nháp.', { exact: true })).toBeVisible();
    await officerPage.getByRole('button', { name: 'Kiểm tra bản đã lưu', exact: true }).click();
    await expect(
      officerPage.getByText('Biên bản đã lưu không còn phát hiện chặn.', { exact: true }),
    ).toBeVisible();
    await officerPage.getByRole('button', { name: 'Nộp biên bản', exact: true }).click();
    await officerPage.getByRole('button', { name: 'Xác nhận nộp biên bản', exact: true }).click();
    await expect(
      officerPage.getByRole('heading', { name: 'Chờ xác nhận · Phiên bản 1' }),
    ).toBeVisible();
    await expect(
      officerPage.getByText('Chưa phải kết quả chính thức', { exact: true }),
    ).toBeVisible();
    const pendingV1Url = officerPage.url();

    // Verify Match list distinguishes unofficial pending report before confirmation.
    await officerPage.getByRole('button', { name: 'Danh sách trận đấu', exact: true }).click();
    const matchRowBefore = officerPage.locator('tr', {
      hasText: `${match.home.abbreviation} – ${match.away.abbreviation}`,
    });
    await expect(matchRowBefore.getByText('Chưa chính thức', { exact: true })).toBeVisible();
    await expect(matchRowBefore.getByText('Chờ xác nhận', { exact: true })).toBeVisible();

    // Independent PostgreSQL check: zero official/statistical contribution while pending.
    const beforeConfirm = await readPhase5BrowserOfficialState(url, season.seasonId, match.matchId);
    expect(beforeConfirm.summary).toEqual({
      official: null,
      firstOfficial: null,
      rev: '0',
      freezes: 0,
      clubs: 0,
      players: 0,
      confirmedAudits: 0,
    });

    // 2. Independent Manager returns V1 with mandatory reason; still unofficial.
    await login(managerPage, manager);
    await managerPage.goto(pendingV1Url);
    await managerPage.getByRole('button', { name: 'Trả lại bổ sung', exact: true }).click();
    const returnDialog = managerPage.getByRole('dialog', {
      name: 'Xem xét biên bản · Phiên bản 1',
    });
    await expect(
      returnDialog.getByText('Đã kiểm tra đầy đủ biên bản đã nộp.', { exact: true }),
    ).toBeVisible();
    await returnDialog
      .getByRole('textbox', { name: 'Lý do quyết định' })
      .fill('Cần cập nhật đúng mã tham chiếu biên bản gốc');
    await returnDialog.getByRole('button', { name: 'Trả lại bổ sung', exact: true }).click();
    await expect(
      managerPage.getByRole('heading', { name: 'Trả lại bổ sung · Phiên bản 1' }),
    ).toBeVisible();
    await expect(
      managerPage.getByText('Chưa phải kết quả chính thức', { exact: true }),
    ).toBeVisible();

    // 3. Officer creates successor V2, updates reference, validates and submits V2.
    await officerPage
      .getByRole('button', {
        name: `Mở biên bản ${match.home.abbreviation} – ${match.away.abbreviation}`,
      })
      .click();
    await officerPage.getByRole('button', { name: 'Tạo bản nháp kế tiếp', exact: true }).click();
    await expect(
      officerPage.getByRole('heading', { name: 'Bản nháp · Phiên bản 2' }),
    ).toBeVisible();
    await officerPage
      .getByRole('textbox', { name: 'Tham chiếu biên bản gốc' })
      .fill('BM3-US2-V2-FINAL');
    await officerPage
      .getByRole('checkbox', { name: 'Đã đối chiếu chữ ký trên biên bản gốc' })
      .check();
    await officerPage.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
    await expect(officerPage.getByText('Đã lưu bản nháp.', { exact: true })).toBeVisible();
    await officerPage.getByRole('button', { name: 'Kiểm tra bản đã lưu', exact: true }).click();
    await expect(
      officerPage.getByText('Biên bản đã lưu không còn phát hiện chặn.', { exact: true }),
    ).toBeVisible();
    await officerPage.getByRole('button', { name: 'Nộp biên bản', exact: true }).click();
    await officerPage.getByRole('button', { name: 'Xác nhận nộp biên bản', exact: true }).click();
    await expect(
      officerPage.getByRole('heading', { name: 'Chờ xác nhận · Phiên bản 2' }),
    ).toBeVisible();
    const pendingV2Url = officerPage.url();
    const submittedV2Id = new URL(pendingV2Url).searchParams.get('version');
    expect(submittedV2Id).toBeTruthy();

    // 4. Independent Manager confirms V2 across 3 viewports with lost-response recovery.
    await managerPage.goto(pendingV2Url);
    await managerPage.getByRole('button', { name: 'Xem xét xác nhận', exact: true }).click();
    const confirmDialog = managerPage.getByRole('dialog', {
      name: 'Xem xét biên bản · Phiên bản 2',
    });
    await expect(
      confirmDialog.getByText('Đã kiểm tra đầy đủ biên bản đã nộp.', { exact: true }),
    ).toBeVisible();
    const confirmButton = confirmDialog.getByRole('button', {
      name: 'Xác nhận kết quả chính thức',
      exact: true,
    });
    await expect(confirmButton).toBeEnabled();
    for (const [width, height] of [
      [1366, 768],
      [768, 1024],
      [360, 800],
    ]) {
      await managerPage.setViewportSize({ width, height });
      await confirmButton.scrollIntoViewIfNeeded();
      await confirmButton.click({ trial: true });
      await expect
        .poll(() => managerPage.evaluate(() => document.documentElement.scrollWidth), {
          timeout: 5000,
        })
        .toBe(width);
      if (captureDir)
        await managerPage.screenshot({
          path: join(captureDir, `us2-confirm-${testInfo.project.name}-${width}.png`),
        });
    }
    await managerPage.setViewportSize({ width: 1366, height: 768 });

    const confirmRequests: { body: string | null; key: string | undefined }[] = [];
    let abortFirst = true;
    await managerPage.route('**/match-report-versions/*/confirm', async (route) => {
      confirmRequests.push({
        body: route.request().postData(),
        key: route.request().headers()['idempotency-key'],
      });
      if (abortFirst) {
        abortFirst = false;
        const response = await route.fetch();
        expect(response.status()).toBe(200);
        await route.abort('failed');
      } else await route.continue();
    });
    await confirmButton.click();
    await expect(
      confirmDialog.getByText(
        'Chưa xác định kết quả quyết định. Giữ nguyên yêu cầu và xác minh lại.',
        { exact: true },
      ),
    ).toBeVisible();
    await confirmDialog
      .getByRole('button', { name: 'Xác minh cùng quyết định', exact: true })
      .click();
    await expect(
      managerPage.getByRole('heading', { name: 'Đã xác nhận · Phiên bản 2', exact: true }),
    ).toBeVisible();
    await expect(managerPage.getByText('Kết quả chính thức', { exact: true })).toBeVisible();
    expect(confirmRequests).toHaveLength(2);
    expect(confirmRequests[1]).toEqual(confirmRequests[0]);

    // Match list now displays official score 2 – 0 and no pending version.
    await managerPage.getByRole('button', { name: 'Danh sách trận đấu', exact: true }).click();
    const matchRowAfter = managerPage.locator('tr', {
      hasText: `${match.home.abbreviation} – ${match.away.abbreviation}`,
    });
    await expect(matchRowAfter.getByText('2 – 0', { exact: true })).toBeVisible();
    await expect(matchRowAfter.getByText('Không có', { exact: true })).toBeVisible();

    // 5. Independent PostgreSQL manual-oracle verification for 2-0 (1 ordinary + 1 own goal).
    const afterConfirm = await readPhase5BrowserOfficialState(url, season.seasonId, match.matchId);
    expect(afterConfirm.summary).toMatchObject({
      rev: '1',
      freezes: 1,
      clubs: 2,
      players: 2,
      confirmedAudits: 1,
    });
    expect(afterConfirm.summary.official).toBe(submittedV2Id);
    expect(afterConfirm.summary.firstOfficial).toBe(submittedV2Id);
    expect(afterConfirm.clubStats.find((c) => c.club === match.home.clubId)).toEqual({
      club: match.home.clubId,
      played: 1,
      wins: 1,
      draws: 0,
      losses: 0,
      goals_for: 2,
      goals_against: 0,
      goal_difference: 2,
      points: '3',
      source_revision: '1',
    });
    expect(afterConfirm.clubStats.find((c) => c.club === match.away.clubId)).toEqual({
      club: match.away.clubId,
      played: 1,
      wins: 0,
      draws: 0,
      losses: 1,
      goals_for: 0,
      goals_against: 2,
      goal_difference: -2,
      points: '0',
      source_revision: '1',
    });
    expect(
      afterConfirm.playerStats.find((p) => p.player === season.clubs[homeIdx].playerId),
    ).toEqual({
      player: season.clubs[homeIdx].playerId,
      goals: 1,
      clean_sheets: 1,
      source_revision: '1',
    });
    expect(
      afterConfirm.playerStats.find((p) => p.player === season.clubs[awayIdx].playerId),
    ).toEqual({
      player: season.clubs[awayIdx].playerId,
      goals: 0,
      clean_sheets: 0,
      source_revision: '1',
    });
    // US3: real delegated preparation; old 2-0 remains effective until independent approval.
    await grantPhase5BrowserCorrection(
      url,
      season.seasonId,
      officer.id,
      manager.id,
      upstream.accounts[0].id,
    );
    await officerPage.goto(pendingV2Url);
    await officerPage.getByRole('button', { name: 'Tạo đề nghị điều chỉnh', exact: true }).click();
    const createCorrection = officerPage.getByRole('dialog', {
      name: 'Tạo đề nghị điều chỉnh kết quả chính thức',
      exact: true,
    });
    await createCorrection
      .getByRole('textbox', { name: 'Lý do điều chỉnh', exact: true })
      .fill('Đối chiếu BM3: bàn phút 60 của đội khách hợp lệ');
    await createCorrection
      .getByRole('button', { name: 'Tạo đề nghị điều chỉnh', exact: true })
      .click();
    await expect(
      officerPage.getByRole('heading', { name: 'Bản nháp · Phiên bản 3', exact: true }),
    ).toBeVisible();
    await expect(
      officerPage.getByText(/Bạn đang chuẩn bị điều chỉnh theo ủy quyền hợp lệ/),
    ).toBeVisible();
    const ownGoalType = officerPage
      .getByRole('table', { name: 'Bàn thắng', exact: true })
      .getByRole('row')
      .filter({ hasText: 'C · Own goal' })
      .getByRole('combobox', { name: /^Loại bàn thắng \d+$/ });
    const ownGoalLabel = await ownGoalType.getAttribute('aria-label');
    expect(ownGoalLabel).toMatch(/^Loại bàn thắng \d+$/);
    await selectOption(officerPage, ownGoalLabel!, 'A · Ordinary goal');
    await officerPage.getByRole('spinbutton', { name: 'Tỷ số chủ nhà', exact: true }).fill('1');
    await officerPage.getByRole('spinbutton', { name: 'Tỷ số đội khách', exact: true }).fill('1');
    await officerPage.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
    await expect(officerPage.getByText('Đã lưu bản nháp.', { exact: true })).toBeVisible();
    await officerPage.getByRole('button', { name: 'Kiểm tra bản đã lưu', exact: true }).click();
    await expect(
      officerPage.getByText('Biên bản đã lưu không còn phát hiện chặn.', { exact: true }),
    ).toBeVisible();
    await officerPage.getByRole('button', { name: 'Nộp biên bản', exact: true }).click();
    await officerPage.getByRole('button', { name: 'Xác nhận nộp biên bản', exact: true }).click();
    await expect(
      officerPage.getByRole('heading', { name: 'Chờ xác nhận · Phiên bản 3', exact: true }),
    ).toBeVisible();
    const correctionUrl = officerPage.url();
    const correctionId = new URL(correctionUrl).searchParams.get('version')!;
    await expect(
      officerPage.getByRole('button', { name: 'Xem xét phê duyệt điều chỉnh', exact: true }),
    ).toHaveCount(0);
    const deniedApproval = await officerPage.evaluate(async (id) => {
      const csrf = (await (await fetch('/api/v1/auth/csrf')).json()).data.csrfToken;
      const detail = (await (await fetch(`/api/v1/result-corrections/${id}`)).json()).data;
      const response = await fetch(`/api/v1/result-corrections/${id}/approve`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': csrf,
          'Idempotency-Key': crypto.randomUUID(),
        },
        body: JSON.stringify({
          expectedRevision: detail.revision,
          expectedCaseRevision: detail.expectedCaseRevision,
          expectedMatchRevision: detail.expectedMatchRevision,
          submittedVersionId: id,
          baseOfficialReportVersionId: detail.baseOfficialReportVersionId,
          reviewedContentDigest: detail.contentDigest,
          reviewedBasisDigest: detail.currentBasisDigest,
        }),
      });
      return response.status;
    }, correctionId);
    expect(deniedApproval).toBe(403);
    await officerPage.getByRole('button', { name: 'Thống kê chính thức', exact: true }).click();
    const pendingStats = officerPage.getByRole('table', { name: 'Bảng xếp hạng chính thức' });
    await expect(
      pendingStats.getByRole('row', { name: new RegExp(match.home.name) }),
    ).toContainText('3');
    expect(
      (await readPhase5BrowserOfficialState(url, season.seasonId, match.matchId)).summary.official,
    ).toBe(submittedV2Id);
    await managerPage.goto(correctionUrl);
    await managerPage
      .getByRole('button', { name: 'Xem xét phê duyệt điều chỉnh', exact: true })
      .click();
    const correctionReview = managerPage.getByRole('dialog', {
      name: 'Xem xét điều chỉnh · Phiên bản 3',
      exact: true,
    });
    await expect(
      correctionReview.getByText('Đã kiểm tra đầy đủ đề nghị điều chỉnh.', { exact: true }),
    ).toBeVisible();
    await correctionReview
      .getByRole('button', { name: 'Phê duyệt điều chỉnh kết quả chính thức', exact: true })
      .click();
    await expect(
      managerPage.getByRole('heading', { name: 'Đã xác nhận · Phiên bản 3', exact: true }),
    ).toBeVisible();
    await managerPage.getByRole('button', { name: 'Thống kê chính thức', exact: true }).click();
    await expect(
      managerPage.getByRole('table', { name: 'Bảng xếp hạng chính thức' }),
    ).toBeVisible();
    const statsAfter = await managerPage.evaluate(
      async (id) => (await (await fetch(`/api/v1/seasons/${id}/official-statistics`)).json()).data,
      season.seasonId,
    );
    expect(statsAfter.statisticsRevision).toBe('2');
    expect(statsAfter.currentOfficialReportVersionIds).toEqual([correctionId]);
    expect(
      statsAfter.clubRows.map((r: { rank: number; points: string }) => [r.rank, r.points]),
    ).toEqual([
      [1, '1'],
      [1, '1'],
    ]);
    expect(statsAfter.positiveScoringLeaders).toHaveLength(2);
    expect(statsAfter.positiveCleanSheetLeaders).toEqual([]);
    for (const [width, height] of [
      [1366, 768],
      [1600, 1000],
    ]) {
      await managerPage.setViewportSize({ width, height });
      await managerPage.evaluate(() => window.scrollTo(0, 0));
      await expect
        .poll(() => managerPage.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width);
      if (captureDir)
        await managerPage.screenshot({
          path: join(captureDir, `us4-statistics-${testInfo.project.name}-${width}.png`),
          fullPage: true,
        });
    }
    await managerPage.getByRole('button', { name: 'Lịch sử', exact: true }).click();
    await expect(
      managerPage.getByRole('table', { name: 'Lịch sử thao tác kết quả' }),
    ).toBeVisible();
    await expect(
      managerPage.getByRole('cell', { name: /Phiên bản 2 · 2 – 0/ }).first(),
    ).toBeVisible();
    await expect(
      managerPage.getByRole('cell', { name: /Phiên bản 3 · 1 – 1/ }).first(),
    ).toBeVisible();
    if (captureDir) await managerPage.evaluate(() => window.scrollTo(0, 0));
    if (captureDir)
      await managerPage.screenshot({
        path: join(captureDir, `us4-history-${testInfo.project.name}.png`),
        fullPage: true,
      });
    const corrected = await readPhase5BrowserOfficialState(url, season.seasonId, match.matchId);
    expect(corrected.summary).toMatchObject({
      official: correctionId,
      firstOfficial: submittedV2Id,
      rev: '2',
      freezes: 1,
    });
  } finally {
    await officerContext.close();
    await managerContext.close();
  }
});

test('US5 reverses false ended progression, atomically returns pending report and confirms validated successor across viewports (T046)', async ({
  browser,
}, testInfo) => {
  test.setTimeout(300000);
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
  const label = seasonLabel(season);
  const match = season.matches[0];
  const officerContext = await browser.newContext({
    baseURL: process.env.E2E_BASE_URL,
    timezoneId: 'America/New_York',
    viewport: { width: 1366, height: 768 },
  });
  const managerContext = await browser.newContext({
    baseURL: process.env.E2E_BASE_URL,
    timezoneId: 'UTC',
    viewport: { width: 1366, height: 768 },
  });
  const officerPage = await officerContext.newPage();
  const managerPage = await managerContext.newPage();
  officerPage.setDefaultTimeout(15000);
  managerPage.setDefaultTimeout(15000);
  const captureDir = process.env.E2E_RESULTS_CAPTURE_DIR;
  if (captureDir) await mkdir(captureDir, { recursive: true });
  try {
    // 1. Officer prepares and submits V1 with 1 Home ordinary goal (1-0) and mistaken completion time.
    await login(officerPage, officer);
    await officerPage.getByRole('link', { name: 'Kết quả thi đấu', exact: true }).click();
    await officerPage.getByRole('link', { name: `P5_${label} · P5_${label}`, exact: true }).click();
    await officerPage
      .getByRole('button', {
        name: `Mở biên bản ${match.home.abbreviation} – ${match.away.abbreviation}`,
      })
      .click();
    await officerPage.getByRole('button', { name: 'Tạo bản nháp', exact: true }).click();
    await expect(
      officerPage.getByRole('heading', { name: 'Bản nháp · Phiên bản 1' }),
    ).toBeVisible();
    await officerPage
      .getByRole('button', { name: 'Ghi nhận trận đã kết thúc', exact: true })
      .click();
    const actual = officerPage.getByRole('dialog', {
      name: 'Ghi nhận trận đã kết thúc',
      exact: true,
    });
    await actual.getByRole('textbox', { name: 'Bắt đầu thực tế' }).fill('20/08/2026 17:00');
    await actual.getByRole('textbox', { name: 'Kết thúc thực tế' }).fill('20/08/2026 19:00');
    await actual.getByRole('textbox', { name: 'Kết thúc thực tế' }).press('Escape');
    await actual.getByRole('button', { name: 'Ghi nhận trận đã kết thúc', exact: true }).click();
    await expect(actual).toBeHidden();

    for (const club of season.clubs) {
      const idx = season.clubs.indexOf(club);
      await selectOption(
        officerPage,
        `Thêm cầu thủ ${club.abbreviation}`,
        `1 · P5_${label}${idx} (P5_${label}${idx})`,
      );
    }
    const homeIdx = season.clubs.findIndex((c) => c.clubId === match.home.clubId);
    await officerPage.getByRole('button', { name: 'Thêm bàn thắng', exact: true }).click();
    await selectOption(officerPage, 'Cầu thủ bàn thắng 1', `P5_${label}${homeIdx}`);
    await selectOption(officerPage, 'Loại bàn thắng 1', 'A · Ordinary goal');
    await officerPage.getByRole('spinbutton', { name: 'Phút bàn thắng 1', exact: true }).fill('35');
    await officerPage.getByRole('spinbutton', { name: 'Tỷ số chủ nhà', exact: true }).fill('1');
    await officerPage.getByRole('spinbutton', { name: 'Tỷ số đội khách', exact: true }).fill('0');
    await officerPage
      .getByRole('textbox', { name: 'Họ tên trọng tài' })
      .fill('Trọng tài kiểm thử US5');
    await officerPage.getByRole('textbox', { name: 'Tham chiếu biên bản gốc' }).fill('BM3-US5-V1');
    await officerPage
      .getByRole('checkbox', { name: 'Đã đối chiếu chữ ký trên biên bản gốc' })
      .check();
    await officerPage.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
    await expect(officerPage.getByText('Đã lưu bản nháp.', { exact: true })).toBeVisible();
    await officerPage.getByRole('button', { name: 'Kiểm tra bản đã lưu', exact: true }).click();
    await expect(
      officerPage.getByText('Biên bản đã lưu không còn phát hiện chặn.', { exact: true }),
    ).toBeVisible();
    await officerPage.getByRole('button', { name: 'Nộp biên bản', exact: true }).click();
    await officerPage.getByRole('button', { name: 'Xác nhận nộp biên bản', exact: true }).click();
    await expect(
      officerPage.getByRole('heading', { name: 'Chờ xác nhận · Phiên bản 1' }),
    ).toBeVisible();
    const matchUrl = officerPage.url();

    // 2. Officer proposes and submits a progression reversal ENDED -> IN_PROGRESS.
    await officerPage.getByRole('button', { name: 'Sửa diễn biến', exact: true }).click();
    await officerPage
      .getByRole('button', { name: 'Tạo đề nghị đảo tiến trình', exact: true })
      .click();
    const createDialog = officerPage.getByRole('dialog', {
      name: 'Tạo đề nghị đảo tiến trình trận đấu',
      exact: true,
    });
    await createDialog
      .getByRole('textbox', { name: 'Lý do đảo tiến trình' })
      .fill('Ghi nhầm kết thúc khi trận đấu mới hết hiệp một');
    await createDialog
      .getByRole('textbox', { name: 'Căn cứ / bằng chứng đối chiếu' })
      .fill('Biên bản xác nhận của giám sát trận đấu US5');
    await createDialog.getByRole('button', { name: 'Tạo đề nghị nháp', exact: true }).click();
    await expect(createDialog).toBeHidden();
    await expect(officerPage.getByRole('heading', { name: 'Đề nghị #1 · Bản nháp' })).toBeVisible();
    await officerPage
      .getByRole('button', { name: 'Nộp đề nghị đảo tiến trình', exact: true })
      .click();
    const submitDialog = officerPage.getByRole('dialog', {
      name: 'Xác nhận nộp đề nghị đảo tiến trình',
      exact: true,
    });
    await submitDialog.getByRole('button', { name: 'Xác nhận nộp đề nghị', exact: true }).click();
    await expect(submitDialog).toBeHidden();
    await expect(
      officerPage.getByText('Chờ phê duyệt độc lập · Đang chặn thao tác liên quan', {
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      officerPage.getByText(/tự động chuyển sang Trả lại bổ sung với nội dung đã nộp giữ nguyên/),
    ).toBeVisible();
    // Officer cannot approve own proposal.
    await expect(
      officerPage.getByRole('button', { name: 'Phê duyệt đảo tiến trình', exact: true }),
    ).toHaveCount(0);

    // 3. Independent Manager verifies report confirmation is blocked and reviews reversal across viewports.
    await login(managerPage, manager);
    await managerPage.goto(matchUrl);
    await expect(
      managerPage.getByText(/Đang có đề nghị đảo tiến trình chờ phê duyệt/),
    ).toBeVisible();
    await expect(
      managerPage.getByRole('button', { name: 'Xem xét xác nhận', exact: true }),
    ).toHaveCount(0);
    await managerPage
      .getByRole('button', { name: 'Xem đề nghị đảo tiến trình', exact: true })
      .click();
    await expect(
      managerPage.getByRole('heading', { name: 'Đã ghi nhận nhầm (căn cứ xem xét)' }),
    ).toBeVisible();
    await expect(managerPage.getByRole('heading', { name: 'Đề xuất khôi phục' })).toBeVisible();

    for (const [width, height] of [
      [1366, 768],
      [768, 1024],
      [360, 800],
    ]) {
      await managerPage.setViewportSize({ width, height });
      await managerPage.evaluate(() => window.scrollTo(0, 0));
      await expect
        .poll(() => managerPage.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width);
      if (captureDir)
        await managerPage.screenshot({
          path: join(captureDir, `us5-reversal-${testInfo.project.name}-${width}.png`),
        });
    }
    await managerPage.setViewportSize({ width: 1366, height: 768 });

    // 4. Independent Manager approves reversal with lost-response recovery and identical Idempotency-Key.
    const approvalRequests: { body: string | null; key: string | undefined }[] = [];
    let loseApproval = true;
    await managerPage.route('**/progression-correction-versions/*/approve', async (route) => {
      approvalRequests.push({
        body: route.request().postData(),
        key: route.request().headers()['idempotency-key'],
      });
      if (loseApproval) {
        loseApproval = false;
        const response = await route.fetch();
        expect(response.status()).toBe(200);
        await route.abort('failed');
      } else {
        await route.continue();
      }
    });
    await managerPage
      .getByRole('button', { name: 'Phê duyệt đảo tiến trình', exact: true })
      .click();
    const approveDialog = managerPage.getByRole('dialog', {
      name: 'Phê duyệt đảo tiến trình · Đề nghị #1',
      exact: true,
    });
    await approveDialog
      .getByRole('button', { name: 'Phê duyệt đảo tiến trình', exact: true })
      .click();
    await expect(
      approveDialog.getByText(
        'Chưa xác định kết quả quyết định. Giữ nguyên yêu cầu và xác minh lại.',
        { exact: true },
      ),
    ).toBeVisible();
    await approveDialog
      .getByRole('button', { name: 'Xác minh cùng quyết định', exact: true })
      .click();
    await expect(approveDialog).toBeHidden();
    expect(approvalRequests).toHaveLength(2);
    expect(approvalRequests[1]).toEqual(approvalRequests[0]);
    await managerPage.unroute('**/progression-correction-versions/*/approve');
    await expect(
      managerPage.getByRole('heading', { name: 'Đề nghị #1 · Đã phê duyệt' }),
    ).toBeVisible();

    // Verify V1 is now atomically RETURNED with immutable submitted content and progressionReturn notice.
    await managerPage.getByRole('button', { name: 'Biên bản', exact: true }).click();
    await expect(
      managerPage.getByRole('heading', { name: 'Trả lại bổ sung · Phiên bản 1' }),
    ).toBeVisible();
    await expect(
      managerPage.getByText(/Biên bản này đã được trả lại cùng phê duyệt đảo tiến trình trận đấu/),
    ).toBeVisible();
    await expect(managerPage.getByRole('textbox', { name: 'Họ tên trọng tài' })).toHaveValue(
      'Trọng tài kiểm thử US5',
    );
    await expect(managerPage.getByRole('textbox', { name: 'Họ tên trọng tài' })).toBeDisabled();
    if (captureDir) {
      await managerPage.evaluate(() => window.scrollTo(0, 0));
      await managerPage.screenshot({
        path: join(captureDir, `us5-returned-report-${testInfo.project.name}.png`),
      });
    }

    // 5. Officer creates successor V2 (retaining V1 events/content), records true end, validates and submits V2.
    await officerPage.goto(matchUrl);
    await expect(
      officerPage.getByRole('heading', { name: 'Trả lại bổ sung · Phiên bản 1' }),
    ).toBeVisible();
    await officerPage.getByRole('button', { name: 'Tạo bản nháp kế tiếp', exact: true }).click();
    await expect(
      officerPage.getByRole('heading', { name: 'Bản nháp · Phiên bản 2' }),
    ).toBeVisible();
    // Retained draft content & goal event from V1.
    await expect(officerPage.getByRole('textbox', { name: 'Họ tên trọng tài' })).toHaveValue(
      'Trọng tài kiểm thử US5',
    );
    await expect(officerPage.getByText('Tỷ số từ sự kiện đã lưu: 1 – 0')).toBeVisible();
    await officerPage.getByRole('button', { name: 'Ghi nhận kết thúc', exact: true }).click();
    const endDialog = officerPage.getByRole('dialog', {
      name: 'Ghi nhận kết thúc',
      exact: true,
    });
    await endDialog.getByRole('textbox', { name: 'Kết thúc thực tế' }).fill('20/08/2026 19:20');
    await endDialog.getByRole('textbox', { name: 'Kết thúc thực tế' }).press('Escape');
    await endDialog.getByRole('button', { name: 'Ghi nhận kết thúc', exact: true }).click();
    await expect(endDialog).toBeHidden();
    await officerPage.getByRole('button', { name: 'Kiểm tra bản đã lưu', exact: true }).click();
    await expect(
      officerPage.getByText('Biên bản đã lưu không còn phát hiện chặn.', { exact: true }),
    ).toBeVisible();
    await officerPage.getByRole('button', { name: 'Nộp biên bản', exact: true }).click();
    await officerPage.getByRole('button', { name: 'Xác nhận nộp biên bản', exact: true }).click();
    await expect(
      officerPage.getByRole('heading', { name: 'Chờ xác nhận · Phiên bản 2' }),
    ).toBeVisible();
    const v2Url = officerPage.url();

    // 6. Independent Manager confirms validated successor V2 as official result.
    await managerPage.goto(v2Url);
    await managerPage.getByRole('button', { name: 'Xem xét xác nhận', exact: true }).click();
    const confirmDialog = managerPage.getByRole('dialog', {
      name: 'Xem xét biên bản · Phiên bản 2',
      exact: true,
    });
    await confirmDialog
      .getByRole('button', { name: 'Xác nhận kết quả chính thức', exact: true })
      .click();
    await expect(
      managerPage.getByRole('heading', { name: 'Đã xác nhận · Phiên bản 2', exact: true }),
    ).toBeVisible();

    // 7. Independent PostgreSQL verification of reversal, atomic return linkage and final official result.
    const dbState = await readPhase5BrowserProgressionState(url, season.seasonId, match.matchId);
    expect(dbState.match.state).toBe('ENDED');
    expect(dbState.match.official_report_version_id).toBeTruthy();
    expect(dbState.corrections).toHaveLength(1);
    expect(dbState.corrections[0]).toMatchObject({
      version_number: 1,
      state: 'APPROVED',
      before_state: 'ENDED',
      proposed_state: 'IN_PROGRESS',
    });
    expect(dbState.returns).toEqual([
      expect.objectContaining({
        correction_version_id: dbState.corrections[0].id,
        report_state: 'RETURNED',
        report_version_number: 1,
      }),
    ]);
    expect(dbState.audits).toEqual(
      expect.arrayContaining([
        'MATCH_PROGRESSION_CORRECTION_APPROVED',
        'MATCH_ACTUAL_REVERSED',
        'OFFICIAL_RESULT_CONFIRMED',
      ]),
    );
  } finally {
    await officerContext.close();
    await managerContext.close();
  }
});

test('US6 reconciles R1 -> erroneous R2 -> released R3 on UC18, frees occupancy and preserves V1 provenance on later ordinary UC19 V2 across viewports (T052)', async ({
  browser,
}, testInfo) => {
  test.setTimeout(360000);
  testInfo.annotations.push({ type: 'browser-version', description: browser.version() });
  const url = assertIsolatedTarget(process.env.E2E_TEST_DATABASE_URL ?? '');
  const upstream = await browserAdministration();
  const officer = await browserAccount();
  const manager = await browserAccount();
  const managerB = await browserAccount();
  const season = await preparePhase5BrowserWorkflow(
    url,
    { officer: officer.id, manager: manager.id, admin: upstream.accounts[0].id },
    randomUUID().slice(0, 6).toUpperCase(),
  );
  const scheduling = await enablePhase5BrowserScheduling(
    url,
    season.seasonId,
    season.scheduleId,
    officer.id,
    managerB.id,
    upstream.accounts[0].id,
  );
  const label = seasonLabel(season);
  const match0 = season.matches[0];
  const match1 = season.matches[1];
  const futureSlot = '2027-01-15T10:00:00.000Z';

  const officerContext = await browser.newContext({
    baseURL: process.env.E2E_BASE_URL,
    timezoneId: 'America/New_York',
    viewport: { width: 1366, height: 768 },
  });
  const managerContext = await browser.newContext({
    baseURL: process.env.E2E_BASE_URL,
    timezoneId: 'UTC',
    viewport: { width: 1366, height: 768 },
  });
  const managerBContext = await browser.newContext({
    baseURL: process.env.E2E_BASE_URL,
    timezoneId: 'UTC',
    viewport: { width: 1366, height: 768 },
  });
  const officerPage = await officerContext.newPage();
  const managerPage = await managerContext.newPage();
  const managerBPage = await managerBContext.newPage();
  officerPage.setDefaultTimeout(15000);
  managerPage.setDefaultTimeout(15000);
  managerBPage.setDefaultTimeout(15000);
  const captureDir = process.env.E2E_RESULTS_CAPTURE_DIR;
  if (captureDir) await mkdir(captureDir, { recursive: true });

  try {
    // 1. Execute real UC14 flow creating erroneous future R2 with no-play evidence.
    await login(officerPage, officer);
    await login(managerPage, manager);
    const createdR2 = await officerPage.evaluate(
      async ({
        seasonId,
        matchId,
        r1Id,
        stadiumId,
        proposedAt,
      }: {
        seasonId: string;
        matchId: string;
        r1Id: string;
        stadiumId: string;
        proposedAt: string;
      }) => {
        const csrf = (await (await fetch('/api/v1/auth/csrf')).json()).data.csrfToken;
        const headers = {
          'Content-Type': 'application/json',
          'X-CSRF-Token': csrf,
        };
        const createRes = await fetch(`/api/v1/seasons/${seasonId}/schedule-adjustment-requests`, {
          method: 'POST',
          headers: { ...headers, 'Idempotency-Key': crypto.randomUUID() },
          body: JSON.stringify({
            action: 'ALLOCATE',
            reason: 'Điều chỉnh nhầm trận sang tương lai dù trận đã thi đấu theo R1',
            items: [
              {
                matchId,
                expectedMatchRevision: '1',
                expectedScheduleRevisionId: r1Id,
                proposedAt,
                proposedStadiumId: stadiumId,
              },
            ],
          }),
        });
        if (createRes.status !== 201) throw new Error(`UC14 create failed: ${createRes.status}`);
        const created = (await createRes.json()).data;
        const submitRes = await fetch(`/api/v1/schedule-adjustment-requests/${created.id}/submit`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            versionId: created.relatedId,
            expectedRevision: created.revision,
          }),
        });
        if (submitRes.status !== 200) throw new Error(`UC14 submit failed: ${submitRes.status}`);
        return created.id as string;
      },
      {
        seasonId: season.seasonId,
        matchId: match0.matchId,
        r1Id: match0.revisionId,
        stadiumId: scheduling.stadiumId,
        proposedAt: futureSlot,
      },
    );
    await managerPage.evaluate(
      async ({ requestId, matchId }: { requestId: string; matchId: string }) => {
        const csrf = (await (await fetch('/api/v1/auth/csrf')).json()).data.csrfToken;
        const detail = (
          await (await fetch(`/api/v1/schedule-adjustment-requests/${requestId}`)).json()
        ).data;
        const v = detail.version;
        const approveRes = await fetch(
          `/api/v1/schedule-adjustment-requests/${requestId}/approve`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-CSRF-Token': csrf,
              'Idempotency-Key': crypto.randomUUID(),
            },
            body: JSON.stringify({
              submittedVersionId: v.id,
              expectedRevision: v.revision,
              reviewedContentDigest: v.reviewedContentDigest,
              reviewedBasisDigest: v.currentBasisDigest,
              acknowledgedOutsideSeasonItemIds: [],
              noPlayEvidence: [
                {
                  matchId,
                  summary: 'Xác minh nhầm từ bộ phận điều hành cho rằng trận chưa diễn ra',
                  reference: 'EV-NOPLAY-US6-E2E',
                },
              ],
            }),
          },
        );
        if (approveRes.status !== 200) throw new Error(`UC14 approve failed: ${approveRes.status}`);
      },
      { requestId: createdR2, matchId: match0.matchId },
    );

    // 2. Officer prepares BM3 V1 with historical R1, discrepancy reason & reconciliation request.
    await officerPage.getByRole('link', { name: 'Kết quả thi đấu', exact: true }).click();
    await officerPage.getByRole('link', { name: `P5_${label} · P5_${label}`, exact: true }).click();
    await officerPage
      .getByRole('button', {
        name: `Mở biên bản ${match0.home.abbreviation} – ${match0.away.abbreviation}`,
      })
      .click();
    await officerPage.getByRole('button', { name: 'Tạo bản nháp', exact: true }).click();
    await expect(
      officerPage.getByRole('heading', { name: 'Bản nháp · Phiên bản 1' }),
    ).toBeVisible();

    await officerPage
      .getByRole('button', { name: 'Ghi nhận trận đã kết thúc', exact: true })
      .click();
    const actual = officerPage.getByRole('dialog', {
      name: 'Ghi nhận trận đã kết thúc',
      exact: true,
    });
    await actual.getByRole('textbox', { name: 'Bắt đầu thực tế' }).fill('20/08/2026 17:00');
    await actual.getByRole('textbox', { name: 'Kết thúc thực tế' }).fill('20/08/2026 19:00');
    await actual.getByRole('textbox', { name: 'Kết thúc thực tế' }).press('Escape');
    await actual.getByRole('button', { name: 'Ghi nhận trận đã kết thúc', exact: true }).click();
    await expect(actual).toBeHidden();

    await officerPage
      .getByRole('textbox', { name: 'Lý do chênh lệch lịch' })
      .fill('Trận đã thi đấu đúng theo Lịch 1; Lịch 2 điều chỉnh nhầm sau khi trận đã đá');
    const scheduleOptions = await openOptions(officerPage, 'Lịch lịch sử làm căn cứ');
    await scheduleOptions.getByRole('option', { name: /^Lịch 1 · 20\/08\/2026 17:00/ }).click();
    await officerPage
      .getByRole('checkbox', { name: 'Đề nghị đối soát cam kết lịch sau bị ghi sai' })
      .check();

    for (const club of season.clubs) {
      const idx = season.clubs.indexOf(club);
      await selectOption(
        officerPage,
        `Thêm cầu thủ ${club.abbreviation}`,
        `1 · P5_${label}${idx} (P5_${label}${idx})`,
      );
    }
    const homeIdx = season.clubs.findIndex((c) => c.clubId === match0.home.clubId);
    await officerPage.getByRole('button', { name: 'Thêm bàn thắng', exact: true }).click();
    await selectOption(officerPage, 'Cầu thủ bàn thắng 1', `P5_${label}${homeIdx}`);
    await selectOption(officerPage, 'Loại bàn thắng 1', 'A · Ordinary goal');
    await officerPage.getByRole('spinbutton', { name: 'Phút bàn thắng 1', exact: true }).fill('30');
    await officerPage.getByRole('spinbutton', { name: 'Tỷ số chủ nhà', exact: true }).fill('1');
    await officerPage.getByRole('spinbutton', { name: 'Tỷ số đội khách', exact: true }).fill('0');
    await officerPage
      .getByRole('textbox', { name: 'Họ tên trọng tài' })
      .fill('Trọng tài đối soát US6');
    await officerPage.getByRole('textbox', { name: 'Tham chiếu biên bản gốc' }).fill('BM3-US6-V1');
    await officerPage
      .getByRole('checkbox', { name: 'Đã đối chiếu chữ ký trên biên bản gốc' })
      .check();
    await officerPage.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
    await expect(officerPage.getByText('Đã lưu bản nháp.', { exact: true })).toBeVisible();
    await officerPage.getByRole('button', { name: 'Kiểm tra bản đã lưu', exact: true }).click();
    await expect(
      officerPage.getByText('Biên bản đã lưu không còn phát hiện chặn.', { exact: true }),
    ).toBeVisible();
    await officerPage.getByRole('button', { name: 'Nộp biên bản', exact: true }).click();
    await officerPage.getByRole('button', { name: 'Xác nhận nộp biên bản', exact: true }).click();
    await expect(
      officerPage.getByRole('heading', { name: 'Chờ xác nhận · Phiên bản 1' }),
    ).toBeVisible();
    const pendingV1Url = officerPage.url();
    const v1Id = new URL(pendingV1Url).searchParams.get('version')!;

    // 3. Independent Manager reviews reconciliation evidence & consequence across 3 viewports and confirms V1.
    await managerPage.goto(pendingV1Url);
    const reconPanel = managerPage.getByRole('region', { name: 'Căn cứ đối soát lịch thi đấu' });
    await expect(reconPanel).toBeVisible();
    await expect(reconPanel.getByText(/EV-NOPLAY-US6-E2E/)).toBeVisible();
    await expect(reconPanel.getByText(/Lịch 1 · 20\/08\/2026 17:00/)).toBeVisible();
    await expect(reconPanel.getByText(/Lịch 2 · 15\/01\/2027 17:00/)).toBeVisible();
    await expect(reconPanel.getByRole('button')).toHaveCount(0);

    await managerPage.getByRole('button', { name: 'Xem xét xác nhận', exact: true }).click();
    const confirmDialog = managerPage.getByRole('dialog', {
      name: 'Xem xét biên bản · Phiên bản 1',
      exact: true,
    });
    await expect(
      confirmDialog.getByRole('region', { name: 'Căn cứ đối soát lịch thi đấu' }),
    ).toBeVisible();
    await expect(
      confirmDialog.getByText('Đã kiểm tra đầy đủ biên bản đã nộp.', { exact: true }),
    ).toBeVisible();

    for (const [width, height] of [
      [1366, 768],
      [768, 1024],
      [360, 800],
    ]) {
      await managerPage.setViewportSize({ width, height });
      await managerPage.evaluate(() => window.scrollTo(0, 0));
      await expect
        .poll(() => managerPage.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width);
      if (captureDir)
        await managerPage.screenshot({
          path: join(captureDir, `us6-reconcile-${testInfo.project.name}-${width}.png`),
        });
    }
    await managerPage.setViewportSize({ width: 1366, height: 768 });
    await confirmDialog
      .getByRole('button', { name: 'Xác nhận kết quả chính thức', exact: true })
      .click();
    await expect(
      managerPage.getByRole('heading', { name: 'Đã xác nhận · Phiên bản 1', exact: true }),
    ).toBeVisible();

    // 4. Verify R1/R2/R3 lineage & freed occupancy for unstarted Match 1!
    const afterV1 = await readPhase5BrowserReconciliationState(
      url,
      season.seasonId,
      match0.matchId,
    );
    expect(afterV1.revisions).toHaveLength(3);
    expect(afterV1.revisions[0]).toMatchObject({ number: 1, allocation_state: 'ALLOCATED' });
    expect(afterV1.revisions[1]).toMatchObject({ number: 2, allocation_state: 'ALLOCATED' });
    expect(afterV1.revisions[2]).toMatchObject({
      number: 3,
      allocation_state: 'RELEASED',
      initial_version_id: null,
      change_version_id: null,
    });
    expect(afterV1.revisions[2].reconciliation_id).toBeTruthy();
    expect(afterV1.match.current_schedule_revision_id).toBe(afterV1.revisions[2].id);
    expect(afterV1.reconciliations).toEqual([
      expect.objectContaining({
        historical_schedule_revision_id: match0.revisionId,
        erroneous_schedule_revision_id: afterV1.revisions[1].id,
        authorizing_report_version_id: v1Id,
      }),
    ]);

    const match1FreedValid = await officerPage.evaluate(
      async ({
        seasonId,
        matchId,
        r1Id,
        stadiumId,
        proposedAt,
      }: {
        seasonId: string;
        matchId: string;
        r1Id: string;
        stadiumId: string;
        proposedAt: string;
      }) => {
        const csrf = (await (await fetch('/api/v1/auth/csrf')).json()).data.csrfToken;
        const headers = { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf };
        const createRes = await fetch(`/api/v1/seasons/${seasonId}/schedule-adjustment-requests`, {
          method: 'POST',
          headers: { ...headers, 'Idempotency-Key': crypto.randomUUID() },
          body: JSON.stringify({
            action: 'ALLOCATE',
            reason: 'Dùng lại khung giờ và sân vừa giải phóng từ R2',
            items: [
              {
                matchId,
                expectedMatchRevision: '1',
                expectedScheduleRevisionId: r1Id,
                proposedAt,
                proposedStadiumId: stadiumId,
              },
            ],
          }),
        });
        if (createRes.status !== 201) return false;
        const created = (await createRes.json()).data;
        const valRes = await fetch(`/api/v1/schedule-adjustment-requests/${created.id}/validate`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            versionId: created.relatedId,
            expectedRevision: created.revision,
          }),
        });
        return (await valRes.json()).data?.isValid === true;
      },
      {
        seasonId: season.seasonId,
        matchId: match1.matchId,
        r1Id: match1.revisionId,
        stadiumId: scheduling.stadiumId,
        proposedAt: futureSlot,
      },
    );
    expect(match1FreedValid).toBe(true);

    // 5. Later ordinary UC19 V2 reviews current R3, preserves V1 reconciliation provenance and counts ONLY V2.
    await managerPage.getByRole('button', { name: 'Tạo đề nghị điều chỉnh', exact: true }).click();
    const createCorr = managerPage.getByRole('dialog', {
      name: 'Tạo đề nghị điều chỉnh kết quả chính thức',
      exact: true,
    });
    await createCorr
      .getByRole('textbox', { name: 'Lý do điều chỉnh', exact: true })
      .fill('Điều chỉnh tỷ số thường sau khi đã đối soát lịch R3');
    await createCorr.getByRole('button', { name: 'Tạo đề nghị điều chỉnh', exact: true }).click();
    await expect(
      managerPage.getByRole('heading', { name: 'Bản nháp · Phiên bản 2', exact: true }),
    ).toBeVisible();
    await managerPage
      .getByRole('table', { name: 'Bàn thắng', exact: true })
      .getByRole('button', { name: 'Bỏ bàn thắng 1', exact: true })
      .click();
    await managerPage.getByRole('spinbutton', { name: 'Tỷ số chủ nhà', exact: true }).fill('0');
    await managerPage.getByRole('spinbutton', { name: 'Tỷ số đội khách', exact: true }).fill('0');
    await managerPage.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
    await expect(managerPage.getByText('Đã lưu bản nháp.', { exact: true })).toBeVisible();
    await managerPage.getByRole('button', { name: 'Kiểm tra bản đã lưu', exact: true }).click();
    await expect(
      managerPage.getByText('Biên bản đã lưu không còn phát hiện chặn.', { exact: true }),
    ).toBeVisible();
    await managerPage.getByRole('button', { name: 'Nộp biên bản', exact: true }).click();
    await managerPage.getByRole('button', { name: 'Xác nhận nộp biên bản', exact: true }).click();
    await expect(
      managerPage.getByRole('heading', { name: 'Chờ xác nhận · Phiên bản 2', exact: true }),
    ).toBeVisible();
    const pendingV2Url = managerPage.url();
    const v2Id = new URL(pendingV2Url).searchParams.get('version')!;

    await login(managerBPage, managerB);
    await managerBPage.goto(pendingV2Url);
    const provenancePanel = managerBPage.getByRole('region', {
      name: 'Nguồn gốc đối soát lịch đã ghi nhận',
    });
    await expect(provenancePanel).toBeVisible();
    await expect(provenancePanel.getByText(/Phiên bản 1/)).toBeVisible();
    await managerBPage
      .getByRole('button', { name: 'Xem xét phê duyệt điều chỉnh', exact: true })
      .click();
    const corrDialog = managerBPage.getByRole('dialog', {
      name: 'Xem xét điều chỉnh · Phiên bản 2',
      exact: true,
    });
    await expect(
      corrDialog.getByRole('region', { name: 'Nguồn gốc đối soát lịch đã ghi nhận' }),
    ).toBeVisible();
    await expect(
      corrDialog.getByText('Đã kiểm tra đầy đủ đề nghị điều chỉnh.', { exact: true }),
    ).toBeVisible();
    if (captureDir)
      await managerBPage.screenshot({
        path: join(captureDir, `us6-uc19-provenance-${testInfo.project.name}.png`),
      });
    await corrDialog
      .getByRole('button', { name: 'Phê duyệt điều chỉnh kết quả chính thức', exact: true })
      .click();
    await expect(
      managerBPage.getByRole('heading', { name: 'Đã xác nhận · Phiên bản 2', exact: true }),
    ).toBeVisible();

    // Verify History displays reconciliation lineage.
    await managerBPage.getByRole('button', { name: 'Lịch sử', exact: true }).click();
    await expect(
      managerBPage.getByRole('cell', {
        name: /Đối soát và giải phóng lịch trận đấu ghi nhầm/,
      }),
    ).toBeVisible();
    await expect(
      managerBPage.getByRole('cell', {
        name: 'Lịch 3 · Đã giải phóng cam kết lịch · Đối soát từ Lịch 1 / giải phóng Lịch 2 · Theo phiên bản 1',
        exact: true,
      }),
    ).toBeVisible();

    // Independent PostgreSQL check: provenance STILL points to V1 while stats reflect ONLY V2 (0-0 -> 1pt each).
    const afterV2 = await readPhase5BrowserReconciliationState(
      url,
      season.seasonId,
      match0.matchId,
    );
    expect(afterV2.match.official_report_version_id).toBe(v2Id);
    expect(afterV2.revisions).toHaveLength(3);
    expect(afterV2.reconciliations).toEqual([
      expect.objectContaining({ authorizing_report_version_id: v1Id }),
    ]);
    expect(afterV2.clubStats).toEqual([
      { played: 1, wins: 0, draws: 1, points: '1' },
      { played: 1, wins: 0, draws: 1, points: '1' },
    ]);
    expect(afterV2.audits).toEqual(
      expect.arrayContaining([
        'MATCH_SCHEDULE_RECONCILED',
        'OFFICIAL_RESULT_CONFIRMED',
        'OFFICIAL_RESULT_CORRECTED',
      ]),
    );
  } finally {
    await officerContext.close();
    await managerContext.close();
    await managerBContext.close();
  }
});
