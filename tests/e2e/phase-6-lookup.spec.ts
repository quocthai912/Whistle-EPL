import { expect, test, type Page, type Request, type TestInfo } from '@playwright/test';
import { browserLookup } from './phase-6-fixture';
import { publishAndCorrect } from './publish-and-correct';

import { viewports } from './phase-6-viewports';
import { openOptions } from './select-option';

function observePublicResponses(pages: Page[], info: TestInfo, browser: string) {
  const { season, media } = browserLookup().bindings;
  const damaged = new Set(
    [media.badSize, media.badChecksum].map(
      (id) => '/api/v1/public/seasons/' + season + '/media/' + id,
    ),
  );
  const errors: number[] = [];
  const pending = new Set<Request>();
  const failures: string[] = [];
  let cancelled = 0;
  let successes = 0;
  let damagedImages = 0;
  for (const page of pages) {
    page.on('request', (request) => {
      if (new URL(request.url()).pathname.startsWith('/api/v1/public/')) pending.add(request);
    });
    page.on('requestfinished', (request) => pending.delete(request));
    page.on('requestfailed', (request) => {
      if (!pending.delete(request)) return;
      const reason = request.failure()?.errorText ?? 'unknown';
      // Rapid navigation cancels superseded reads. HTTP errors are counted separately.
      if (reason === 'net::ERR_ABORTED') cancelled++;
      else failures.push(reason);
    });
    page.on('response', (response) => {
      const path = new URL(response.url()).pathname;
      if (!pending.has(response.request())) return;
      if (response.status() === 503 && damaged.has(path)) damagedImages++;
      else if (response.status() >= 400) errors.push(response.status());
      else if (response.ok()) successes++;
    });
  }
  const waitForRequests = async () => {
    await expect.poll(() => pending.size, { timeout: 15000 }).toBe(0);
  };
  const verifyResponses = async () => {
    await waitForRequests();
    info.annotations.push({
      type: 'local-demo',
      description: JSON.stringify({
        browser,
        successes,
        damagedImages,
        errors,
        failures,
        cancelled,
      }),
    });
    expect(successes).toBeGreaterThan(0);
    expect(errors).toEqual([]);
    expect(failures).toEqual([]);
  };
  return { waitForRequests, verifyResponses };
}

for (const viewport of viewports) {
  test('six public journeys and N1–N4 at ' + viewport.width, async ({ page, browser }, info) => {
    test.setTimeout(180000);
    await page.setViewportSize(viewport);
    const { waitForRequests, verifyResponses } = observePublicResponses(
      [page],
      info,
      browser.version(),
    );
    const {
      bindings: { season, clubs, matches, players },
    } = browserLookup();
    const home = '/seasons/' + season;
    const link = (name: string) => page.getByRole('link', { name, exact: true });
    const nav = page.getByRole('navigation', { name: 'Tra cứu mùa giải' });
    const checkWidth = async () => {
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        viewport.width,
      );
      expect(await page.locator('img:not([alt])').count()).toBe(0);
    };
    async function observe(
      id: string,
      journey: (act: (action: () => Promise<unknown>) => Promise<void>) => Promise<void>,
    ) {
      // Finish the previous journey before replacing its document with page.goto.
      await waitForRequests();
      const start = performance.now();
      await page.goto(home);
      await expect(page.getByRole('heading', { name: 'MAIN', exact: true })).toBeVisible();
      await expect(
        page.getByText(/Chức năng tin tức và thông báo hiện chưa được hỗ trợ/),
      ).toBeVisible();
      await expect(page.getByRole('table', { name: 'Bảng xếp hạng tóm tắt' })).toBeVisible();
      await checkWidth();
      const ready = performance.now();
      let actions = 0;
      try {
        await journey(async (action) => {
          actions++;
          await action();
        });
      } finally {
        const ms = Math.round(performance.now() - ready);
        info.annotations.push({
          type: id,
          description: JSON.stringify({
            browser: browser.version(),
            viewport,
            overviewMs: Math.round(ready - start),
            actions,
            ms,
          }),
        });
        expect(actions).toBeLessThanOrEqual(3);
        expect(ms).toBeLessThanOrEqual(30000);
      }
      await checkWidth();
    }
    await observe('N1', async (act) => {
      await act(() => openOptions(page, 'Mùa giải', true));
      await act(() => page.getByRole('option', { name: /^H100 / }).click());
      await expect(page.getByRole('heading', { name: 'H100', exact: true })).toBeVisible();
      await expect(page.getByText('Chưa có trận đấu được công bố.')).toBeVisible();
    });
    await observe('N2', async (act) => {
      await act(() => nav.getByText('Lịch thi đấu').press('Enter'));
      await expect(page.locator('a[href="' + home + '/matches/' + matches[0] + '"]')).toBeVisible();
      await expect(page.getByRole('combobox', { name: 'Câu lạc bộ', exact: true })).toBeVisible();
    });
    await observe('N3', async (act) => {
      await act(() => link('Câu lạc bộ').click());
      await act(() => link('Xem hồ sơ CLB A').click());
      await act(() => link('Xem danh sách cầu thủ đăng ký trong mùa').click());
      await expect(page).toHaveURL(new RegExp('clubId=' + clubs.A));
      await expect(page.getByPlaceholder('Nhập tên cầu thủ')).toBeEditable();
      await expect(page.getByRole('link', { name: /Xem hồ sơ/ }).first()).toBeVisible();
    });
    const search = page.getByPlaceholder('Nhập tên cầu thủ');
    await search.fill('%_');
    await search.press('Enter');
    const player = page.locator('a[href*="/players/' + players.P01 + '"]');
    await expect(player).toHaveCount(1);
    await player.click();
    await expect(page.getByText(/Minh %_ Tú/).first()).toBeVisible();
    await expect(page.getByText(/Trần An/).first()).toBeVisible();
    await checkWidth();
    await observe('N4', async (act) => {
      await act(() => link('Trận đấu').click());
      await act(() => page.locator('a[href="' + home + '/matches/' + matches[0] + '"]').click());
      await expect(page).toHaveURL(home + '/matches/' + matches[0]);
      await expect(page.getByText('Chính thức · 1 – 0')).toBeVisible();
    });
    await link('Bảng xếp hạng').click();
    const table = page.getByRole('table', { name: 'Bảng xếp hạng', exact: true });
    await expect(table.locator('tbody tr')).toHaveCount(8);
    const scroll = table.locator('..');
    await scroll.focus();
    await expect(scroll).toBeFocused();
    if (await scroll.evaluate((el) => el.scrollWidth > el.clientWidth)) {
      await page.keyboard.press('ArrowRight');
      await expect.poll(() => scroll.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
    }
    await checkWidth();
    await link('Thống kê').click();
    const statistics = page.getByRole('table', { name: 'Thành tích cầu thủ' });
    await expect(statistics).toContainText('Official P01');
    await checkWidth();
    await expect(statistics.locator('img[alt*="Official P01"]')).toBeVisible({ timeout: 15000 });
    await verifyResponses();
  });

  test(
    'loading, failure, retry, empty, changed basis and unavailable at ' + viewport.width,
    async ({ page }) => {
      test.setTimeout(60000);
      await page.setViewportSize(viewport);
      const home = '/seasons/' + browserLookup().bindings.season;
      const pattern = '**/api/v1/public' + home + '/players?*';
      let release!: () => void;
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      await page.route(pattern, async (route) => {
        await gate;
        await route.abort();
      });
      const filter = 'clubId=' + browserLookup().bindings.clubs.A;
      await page.goto(home + '/players?' + filter, { waitUntil: 'domcontentloaded' });
      try {
        await expect(page.getByText(/Đang tải danh sách cầu thủ/)).toBeVisible();
      } finally {
        release();
      }
      await expect(page.getByText(/Không thể tải danh sách cầu thủ/)).toBeVisible();
      await page.unroute(pattern);
      await page.getByRole('button', { name: 'Thử lại' }).click();
      await expect(page.getByRole('link', { name: /Xem hồ sơ/ }).first()).toBeVisible();
      const q = page.getByPlaceholder('Nhập tên cầu thủ');
      // Inject transport states only. The separate UC19 test uses real writer commands.
      const failure = (status: number, code: string) => ({
        status,
        json: {
          error: { code, message: 'Test' },
          requestId: '00000000-0000-4000-8000-000000000001',
        },
      });
      await page.route(pattern, (route) => route.fulfill(failure(409, 'BASIS_CHANGED')), {
        times: 1,
      });
      await page
        .locator('[aria-label="Phân trang"]')
        .getByRole('button', { name: 'Trang sau' })
        .click();
      await expect(page.getByText('Dữ liệu đã thay đổi. Đã trở về trang đầu.')).toBeVisible();
      await expect(page.locator('[aria-label="Phân trang"]')).toContainText('Trang 1');
      await expect(page).toHaveURL(new RegExp(filter));
      await q.fill('absent-player');
      await q.press('Enter');
      await expect(page.getByText('Không có cầu thủ phù hợp.')).toBeVisible();
      await page.route('**/api/v1/public' + home + '/standings?*', (route) =>
        route.fulfill(failure(503, 'STATISTICS_NOT_READY')),
      );
      await page.getByRole('link', { name: 'Bảng xếp hạng', exact: true }).click();
      await expect(page.getByText('Chưa đủ dữ liệu để tổng hợp thống kê.')).toBeVisible();
      await page.unroute('**/api/v1/public' + home + '/standings?*');
      await page.getByRole('link', { name: 'Tổng quan', exact: true }).click();
      const dashboard = page.getByRole('region', { name: 'Tổng quan mùa giải' });
      const preview = dashboard.getByRole('table', { name: 'Bảng xếp hạng tóm tắt' });
      await expect(preview).toBeVisible();
      await page.route('**/api/v1/public' + home + '/dashboard', (route) => route.abort(), {
        times: 1,
      });
      await dashboard.getByRole('button', { name: 'Làm mới', exact: true }).first().click();
      await expect(dashboard.getByText(/Không thể cập nhật dữ liệu mới/)).toBeVisible();
      await expect(preview).toBeVisible();
    },
  );
}

test('three local viewers navigate and paginate without unexpected public errors', async ({
  browser,
  baseURL,
}, info) => {
  test.setTimeout(180000);
  const { season, clubs, players } = browserLookup().bindings;
  const home = '/seasons/' + season;
  const pages = await Promise.all(
    viewports.map((viewport) => browser.newPage({ baseURL, viewport })),
  );
  const { verifyResponses } = observePublicResponses(pages, info, browser.version());
  try {
    await Promise.all(
      pages.map(async (page) => {
        page.setDefaultTimeout(15000);
        await page.goto(home);
        await expect(page.getByRole('table', { name: 'Bảng xếp hạng tóm tắt' })).toBeVisible({
          timeout: 15000,
        });
        const link = (name: string) => page.getByRole('link', { name, exact: true });
        await link('Câu lạc bộ').click();
        await link('Xem hồ sơ CLB A').click();
        await link('Xem danh sách cầu thủ đăng ký trong mùa').click();
        await expect(page).toHaveURL(new RegExp('clubId=' + clubs.A));
        const pagination = page.locator('[aria-label="Phân trang"]');
        await pagination.getByRole('button', { name: 'Trang sau' }).click();
        await expect(pagination).toContainText('Trang 2', { timeout: 15000 });
        await pagination.getByRole('button', { name: 'Trang trước' }).click();
        await expect(pagination).toContainText('Trang 1', { timeout: 15000 });
        const search = page.getByPlaceholder('Nhập tên cầu thủ');
        await search.fill('%_');
        await search.press('Enter');
        await expect(page).toHaveURL(/q=%25_/);
        await page.locator('a[href*="/players/' + players.P01 + '"]').click();
        await expect(page.getByText(/Minh %_ Tú/).first()).toBeVisible({ timeout: 15000 });
        await link('Trận đấu').click();
        await link('Bảng xếp hạng').click();
        await link('Thống kê').click();
        await expect(page.getByRole('table', { name: 'Thành tích cầu thủ' })).toContainText(
          'Official P01',
          { timeout: 15000 },
        );
        await link('Tổng quan').click();
        await openOptions(page, 'Mùa giải', true);
        await page.getByRole('option', { name: /^H100 / }).click();
        await expect(page.getByRole('heading', { name: 'H100', exact: true })).toBeVisible({
          timeout: 15000,
        });
        await expect(page.getByText('Chưa có trận đấu được công bố.')).toBeVisible({
          timeout: 15000,
        });
      }),
    );
    await verifyResponses();
  } finally {
    await Promise.all(pages.map((page) => page.close()));
  }
});

test('live publication and UC19 replace the public result only after approval', async ({
  browser,
  page,
}, info) => {
  browserLookup();
  await publishAndCorrect(browser, info, async (season, match, stage) => {
    const list = '/seasons/' + season + '/matches';
    if (stage === 'pending') {
      await page.goto(list);
    } else {
      await page.getByRole('link', { name: 'Trận đấu', exact: true }).click();
    }
    await page.locator('a[href="' + list + '/' + match + '"]').click();
    await expect(page.getByRole('heading', { name: 'Chi tiết trận đấu' })).toBeVisible();
    const summary = page.getByRole('region', { name: 'Tóm tắt trận đấu' });
    const score = summary.getByRole('strong').filter({ hasText: /^Chính thức ·/ });
    if (stage === 'pending') {
      await expect(summary.getByText('Chưa có kết quả chính thức', { exact: true })).toBeVisible();
      await expect(score).toHaveCount(0);
    } else {
      const corrected = stage === 'corrected';
      await expect(score).toHaveText(corrected ? 'Chính thức · 1 – 1' : 'Chính thức · 2 – 0');
      const base = '/api/v1/public/seasons/' + season;
      const read = async (path: string) => {
        const res = await page.request.get(base + path);
        expect(res.status()).toBe(200);
        return (await res.json()).data;
      };
      const standings = await read('/standings');
      expect(standings.filter((row: { played: number }) => row.played > 0)).toMatchObject(
        corrected
          ? [
              { rank: 1, played: 1, points: '1', goalsFor: 1 },
              { rank: 1, played: 1, points: '1', goalsFor: 1 },
            ]
          : [
              { rank: 1, played: 1, points: '3', goalsFor: 2 },
              { played: 1, points: '0', goalsFor: 0 },
            ],
      );
      expect(await read('/player-statistics?kind=scorers')).toHaveLength(corrected ? 2 : 1);
      expect(await read('/player-statistics?kind=cleanSheets')).toHaveLength(corrected ? 0 : 1);
    }
  });
});
