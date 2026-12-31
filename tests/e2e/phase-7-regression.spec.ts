import {
  expect as baseExpect,
  test,
  type Locator,
  type Page,
  type Request,
} from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { DatabaseService } from '../../backend/src/platform/database.service';
import { browserAccount } from '../../backend/tests/fixtures/browser-fixtures';
import { assertIsolatedTarget } from '../../backend/tests/fixtures/isolated-target.guard';
import { login } from './login';
import { viewports } from './phase-6-viewports';

const expect = baseExpect.configure({ timeout: 20000 });
const button = (page: Page | Locator, name: string) =>
  page.getByRole('button', { name, exact: true });

const FORBIDDEN_PUBLIC_LEAK =
  /originalReference|playoffSummary|sourceKey|homegrown|passwordHash|csrfToken|tokenHash|Synthetic manager|Synthetic reviewer/i;

type SeasonRef = { seasonId: string; matchId: string; code: string };
type RegressionEntry = { primary: SeasonRef; unrelated: SeasonRef };
type Workbook = { name: string; rows: (string | number | null)[][] };

async function selectReportForm(
  page: Page,
  label: 'Bảng xếp hạng' | 'Danh sách cầu thủ ghi bàn' | 'Tổng kết mùa giải',
) {
  await page.getByRole('combobox', { name: 'Loại báo cáo' }).click();
  await page.getByRole('option', { name: label, exact: true }).click();
}

const FORM_TITLE: Record<'BM5.1' | 'BM5.2' | 'BM5.3', string> = {
  'BM5.1': 'Bảng xếp hạng',
  'BM5.2': 'Danh sách cầu thủ ghi bàn',
  'BM5.3': 'Phiên bản',
};

function stripVolatileMeta(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripVolatileMeta);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (
        k === 'requestId' ||
        k === 'asOf' ||
        k === 'loadedAt' ||
        k === 'generatedAt' ||
        k === 'observedAt' ||
        k === 'fetchedAt'
      ) {
        continue;
      }
      out[k] = stripVolatileMeta(v);
    }
    return out;
  }
  return value;
}

async function readWorkbook(page: Page, expectedForm: 'BM5.1' | 'BM5.2' | 'BM5.3') {
  await button(page, 'Xuất XLSX').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText(FORM_TITLE[expectedForm]);
  const pending = page.waitForEvent('download');
  await button(dialog, 'Tải xuống').click();
  const file = await pending;
  const path = await file.path();
  const book = JSON.parse(
    execFileSync('python', [join(__dirname, 'phase-7-workbook.py'), path], { encoding: 'utf8' }),
  ) as Workbook;
  expect(book.name).toBe(expectedForm);
  expect(JSON.stringify(book)).not.toMatch(
    /[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/i,
  );
  return book;
}

async function captureAllReports(page: Page, reportsUrl: string) {
  await page.goto(reportsUrl);
  await selectReportForm(page, 'Bảng xếp hạng');
  await expect(page.getByRole('columnheader', { name: 'Hạng', exact: true })).toBeVisible();
  await expect(button(page, 'Xuất XLSX')).toBeEnabled();
  const bm51 = await readWorkbook(page, 'BM5.1');

  await selectReportForm(page, 'Danh sách cầu thủ ghi bàn');
  await expect(page.getByRole('columnheader', { name: 'STT', exact: true })).toBeVisible();
  await expect(button(page, 'Xuất XLSX')).toBeEnabled();
  const bm52 = await readWorkbook(page, 'BM5.2');

  await selectReportForm(page, 'Tổng kết mùa giải');
  await expect(page.getByRole('region', { name: 'Tổng số bàn thắng toàn giải' })).toBeVisible();
  await expect(button(page, 'Xuất XLSX')).toBeEnabled();
  const bm53 = await readWorkbook(page, 'BM5.3');

  return { bm51, bm52, bm53 };
}

async function tableRows(table: Locator) {
  const body = table.locator('tbody tr');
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
    .toBeGreaterThan(0);
  return snapshot;
}

async function correctMatchGoal(writer: Page, reviewer: Page, url: string) {
  await writer.goto(url);
  await button(writer, 'Tạo đề nghị điều chỉnh').click();
  const dialog = writer.getByRole('dialog');
  await dialog.getByLabel('Lý do điều chỉnh').fill('Điều chỉnh tỷ số 3-0 thành 2-0 cho T053');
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

async function toggleAvailability(
  page: Page,
  kind: 'club' | 'stadium',
  code: string,
  name: string,
  action: 'discontinue' | 'resume',
  reason: string,
) {
  const club = kind === 'club';
  await page.goto(club ? '/workspace/clubs' : '/workspace/stadiums');
  await page.getByLabel(club ? 'Tìm câu lạc bộ' : 'Tìm sân vận động').fill(code);
  await page.getByRole('button', { name: `Chi tiết ${name}` }).click();
  const details = page
    .getByRole('dialog')
    .filter({ hasText: club ? 'Hồ sơ câu lạc bộ' : 'Hồ sơ sân vận động' });
  const actionLabel = action === 'discontinue' ? 'Ngừng sử dụng hồ sơ' : 'Sử dụng lại hồ sơ';
  await details.getByRole('button', { name: actionLabel }).click();
  const confirm = page.getByRole('dialog', { name: actionLabel });
  await expect(confirm.getByRole('button', { name: 'Xác nhận' })).toBeDisabled();
  await confirm.getByLabel('Lý do').fill(reason);
  await confirm.getByRole('button', { name: 'Xác nhận' }).click();
  await expect(confirm).toBeHidden();
  const flippedLabel = action === 'discontinue' ? 'Sử dụng lại hồ sơ' : 'Ngừng sử dụng hồ sơ';
  await expect(details.getByRole('button', { name: flippedLabel })).toBeVisible();
  if (action === 'resume') {
    await details.getByRole('button', { name: 'Lịch sử' }).click();
    await expect(details.getByText(reason, { exact: true })).toBeVisible();
  }
  await expect(details.getByText(code, { exact: true }).first()).toBeVisible();
}

async function runCloseLifecycle(preparer: Page, reviewer: Page, seasonCode: string) {
  await preparer.goto('/workspace/seasons');
  await preparer.getByRole('tab', { name: 'Đề xuất đóng/mở mùa giải' }).click();
  await preparer.getByRole('combobox', { name: 'Mùa giải của đề xuất' }).click();
  await preparer.getByRole('option', { name: new RegExp(seasonCode) }).click();
  await button(preparer, 'Tạo đề xuất').click();
  const createDialog = preparer.getByRole('dialog');
  await createDialog.getByLabel('Lý do đề xuất').fill('Đề xuất đóng mùa sau kiểm chứng D099');
  await button(createDialog, 'Lưu bản nháp').click();
  await expect(preparer.getByText('Đã lưu bản nháp đề xuất.')).toBeVisible();
  await preparer
    .getByRole('row')
    .filter({ hasText: 'Đóng mùa giải' })
    .filter({ hasText: 'Bản nháp' })
    .getByRole('button', { name: /Chi tiết đề xuất/ })
    .click();
  await button(preparer, 'Gửi phê duyệt').click();
  const submitDialog = preparer.getByRole('dialog');
  await submitDialog.getByLabel('Lý do xử lý').fill('Gửi duyệt đóng mùa sau D099');
  await button(submitDialog, 'Xác nhận').click();
  await expect(preparer.getByText('Đã ghi nhận thao tác.')).toBeVisible();

  await reviewer.goto('/workspace/seasons');
  await reviewer.getByRole('tab', { name: 'Đề xuất đóng/mở mùa giải' }).click();
  await reviewer.getByRole('combobox', { name: 'Mùa giải của đề xuất' }).click();
  await reviewer.getByRole('option', { name: new RegExp(seasonCode) }).click();
  await reviewer
    .getByRole('row')
    .filter({ hasText: 'Đóng mùa giải' })
    .filter({ hasText: 'Chờ phê duyệt' })
    .getByRole('button', { name: /Chi tiết đề xuất/ })
    .click();
  await button(reviewer, 'Phê duyệt').click();
  const approveDialog = reviewer.getByRole('dialog');
  await approveDialog.getByLabel('Lý do xử lý').fill('Phê duyệt đóng mùa sau D099');
  await button(approveDialog, 'Xác nhận').click();
  await expect(reviewer.getByText('Đã ghi nhận thao tác.')).toBeVisible();
}

async function readPublicSnapshot(page: Page, seasonId: string) {
  const fetchJson = async (suffix: string) => {
    const res = await page.request.get(`/api/v1/public/seasons/${seasonId}${suffix}`);
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(FORBIDDEN_PUBLIC_LEAK.test(JSON.stringify(body))).toBe(false);
    return stripVolatileMeta(body.data);
  };
  return {
    dashboard: await fetchJson('/dashboard'),
    standings: await fetchJson('/standings'),
    scorers: await fetchJson('/player-statistics?kind=scorers'),
  };
}

test('T053 D099 club/stadium discontinue-resume, corrected snapshots, unrelated season isolation and public viewport matrix', async ({
  page,
  browser,
}, info) => {
  test.setTimeout(360000);
  page.setDefaultTimeout(25000);
  const entry = (JSON.parse(process.env.PHASE7_REGRESSION!) as RegressionEntry[])[
    info.project.name === 'chrome' ? 0 : 1
  ];
  const { seasonId, matchId, code } = entry.primary;
  const unrelatedId = entry.unrelated.seasonId;
  const reportsUrl = `/workspace/seasons/${seasonId}/reports`;
  const resultsUrl = `/workspace/seasons/${seasonId}/results?match=${matchId}`;
  const publicHome = `/seasons/${seasonId}`;
  const password = process.env.PHASE7_BROWSER_PASSWORD!;

  const db = new DatabaseService(assertIsolatedTarget(process.env.E2E_TEST_DATABASE_URL ?? ''));
  const master = await browserAccount();
  let club!: { id: string; code: string; name: string };
  let stadium!: { id: string; code: string; name: string };
  let baselineClubApp!: { id: string; currentAcceptedVersionId: string | null };
  let baselineScheduleSnapshot!: unknown;

  try {
    const admin = await db.client.account.findUniqueOrThrow({
      where: { username: 'phase7.admin' },
    });
    const now = await db.now();
    await db.client.sharedMasterGrant.createMany({
      data: [
        { accountId: master.id, masterKind: 'CLUB_MASTER', grantedBy: admin.id, grantedAt: now },
        { accountId: master.id, masterKind: 'STADIUM_MASTER', grantedBy: admin.id, grantedAt: now },
      ],
    });
    const match = await db.client.match.findUniqueOrThrow({
      where: { id: matchId },
      include: { currentScheduleRevision: { include: { stadium: true } } },
    });
    club = await db.client.club.findUniqueOrThrow({
      where: { id: match.homeClubId },
      select: { id: true, code: true, name: true },
    });
    if (!match.currentScheduleRevision?.stadium) throw new Error('Expected stadium on fixture.');
    stadium = {
      id: match.currentScheduleRevision.stadium.id,
      code: match.currentScheduleRevision.stadium.code,
      name: match.currentScheduleRevision.stadium.name,
    };
    baselineClubApp = await db.client.clubApplication.findUniqueOrThrow({
      where: { seasonId_clubId: { seasonId, clubId: club.id } },
      select: { id: true, currentAcceptedVersionId: true },
    });
    baselineScheduleSnapshot = match.currentScheduleRevision.officialSnapshot;
  } finally {
    await db.close();
  }

  const reviewerContext = await browser.newContext({
    baseURL: process.env.E2E_BASE_URL,
    viewport: { width: 1440, height: 900 },
  });
  const masterContext = await browser.newContext({
    baseURL: process.env.E2E_BASE_URL,
    viewport: { width: 1440, height: 900 },
  });
  const fanContext = await browser.newContext({ baseURL: process.env.E2E_BASE_URL });
  const reviewer = await reviewerContext.newPage();
  const uc19Reviewer = await reviewerContext.newPage();
  const masterPage = await masterContext.newPage();
  const fan = await fanContext.newPage();
  reviewer.setDefaultTimeout(25000);
  uc19Reviewer.setDefaultTimeout(25000);
  masterPage.setDefaultTimeout(25000);
  fan.setDefaultTimeout(25000);

  try {
    await page.setViewportSize({ width: 1366, height: 768 });
    await login(page, { username: 'phase7.manager', password });
    await login(reviewer, { username: 'phase7.reviewer', password });
    await login(masterPage, master);

    // 1. Capture unrelated season baseline before any mutation.
    const unrelatedPublicBefore = await readPublicSnapshot(fan, unrelatedId);
    await page.goto(`/workspace/seasons/${unrelatedId}/reports`);
    await selectReportForm(page, 'Bảng xếp hạng');
    const unrelatedBm51Before = await tableRows(page.getByRole('table'));

    // 2. Confirm V1, execute real UC19 (3-0 -> 2-0, 14 -> 13 goals), confirm replacement V2.
    await page.goto(reportsUrl);
    await selectReportForm(page, 'Tổng kết mùa giải');
    await button(page, 'Tổng kết').click();
    await button(page, 'Tạo bản nháp tổng kết').click();
    await expect(
      page.getByRole('heading', { name: 'Phiên bản 1 · Bản nháp đang soạn' }),
    ).toBeVisible();
    await button(page, 'Gửi xác nhận').click();
    await button(page.getByRole('dialog'), 'Xác nhận').click();

    await reviewer.goto(reportsUrl);
    await selectReportForm(reviewer, 'Tổng kết mùa giải');
    await button(reviewer, 'Tổng kết').click();
    await button(reviewer, 'Xác nhận tổng kết').click();
    await button(reviewer.getByRole('dialog'), 'Xác nhận').click();
    await expect(button(reviewer, 'Xuất XLSX')).toBeVisible();

    await correctMatchGoal(page, uc19Reviewer, resultsUrl);

    await page.goto(reportsUrl);
    await selectReportForm(page, 'Tổng kết mùa giải');
    await button(page, 'Tổng kết').click();
    await page.getByLabel('Lý do lập phiên bản mới').fill('Cập nhật tổng kết sau UC19 T053');
    await button(page, 'Tạo bản nháp tổng kết').click();
    await button(page, 'Gửi xác nhận').click();
    await button(page.getByRole('dialog'), 'Xác nhận').click();

    await reviewer.goto(reportsUrl);
    await selectReportForm(reviewer, 'Tổng kết mùa giải');
    await button(reviewer, 'Tổng kết').click();
    await button(reviewer, 'Xác nhận tổng kết').click();
    await button(reviewer.getByRole('dialog'), 'Xác nhận').click();
    await expect(button(reviewer, 'Xuất XLSX')).toBeVisible();

    const baselineReports = await captureAllReports(reviewer, reportsUrl);
    expect(baselineReports.bm53.rows[baselineReports.bm53.rows.length - 1]).toEqual([
      'Tổng số bàn thắng toàn giải',
      13,
    ]);
    const baselinePublic = await readPublicSnapshot(fan, seasonId);
    await page.goto(`${resultsUrl}&view=statistics`);
    const baselineUc20 = await tableRows(
      page.getByRole('table', { name: 'Bảng xếp hạng chính thức' }),
    );

    const verifyUnchanged = async (phase: string) => {
      const checkDb = new DatabaseService(
        assertIsolatedTarget(process.env.E2E_TEST_DATABASE_URL ?? ''),
      );
      try {
        const clubState = await checkDb.client.club.findUniqueOrThrow({
          where: { id: club.id },
          select: { discontinuedAt: true },
        });
        const stadiumState = await checkDb.client.stadium.findUniqueOrThrow({
          where: { id: stadium.id },
          select: { discontinuedAt: true },
        });
        if (phase === 'discontinued') {
          expect(clubState.discontinuedAt, 'club should be discontinued').not.toBeNull();
          expect(stadiumState.discontinuedAt, 'stadium should be discontinued').not.toBeNull();
        } else {
          expect(clubState.discontinuedAt, 'club should be resumed').toBeNull();
          expect(stadiumState.discontinuedAt, 'stadium should be resumed').toBeNull();
        }
        const clubApp = await checkDb.client.clubApplication.findUniqueOrThrow({
          where: { seasonId_clubId: { seasonId, clubId: club.id } },
          select: { id: true, currentAcceptedVersionId: true },
        });
        expect(clubApp).toEqual(baselineClubApp);
        const matchNow = await checkDb.client.match.findUniqueOrThrow({
          where: { id: matchId },
          include: { currentScheduleRevision: true },
        });
        expect(matchNow.currentScheduleRevision?.officialSnapshot).toEqual(
          baselineScheduleSnapshot,
        );
      } finally {
        await checkDb.close();
      }

      const reportsNow = await captureAllReports(reviewer, reportsUrl);
      expect(reportsNow.bm51.rows, `${phase} BM5.1 mismatch`).toEqual(baselineReports.bm51.rows);
      expect(reportsNow.bm52.rows, `${phase} BM5.2 mismatch`).toEqual(baselineReports.bm52.rows);
      expect(reportsNow.bm53.rows, `${phase} BM5.3 mismatch`).toEqual(baselineReports.bm53.rows);

      const publicNow = await readPublicSnapshot(fan, seasonId);
      expect(publicNow, `${phase} public API mismatch`).toEqual(baselinePublic);

      await page.goto(`${resultsUrl}&view=statistics`);
      expect(
        await tableRows(page.getByRole('table', { name: 'Bảng xếp hạng chính thức' })),
        `${phase} UC20 mismatch`,
      ).toEqual(baselineUc20);

      await fan.goto(`${publicHome}/matches/${matchId}`);
      await expect(fan.getByText(stadium.name, { exact: true })).toBeVisible();
      await fan.goto(`${publicHome}/clubs`);
      await expect(fan.getByText(club.name, { exact: true }).first()).toBeVisible();
    };

    // 3. Discontinue BOTH club and stadium under D099 and verify full historical preservation.
    await toggleAvailability(
      masterPage,
      'club',
      club.code,
      club.name,
      'discontinue',
      'Tạm ngừng CLB để kiểm chứng bảo toàn báo cáo D099.',
    );
    await toggleAvailability(
      masterPage,
      'stadium',
      stadium.code,
      stadium.name,
      'discontinue',
      'Tạm ngừng sân vận động để kiểm chứng bảo toàn báo cáo D099.',
    );
    await verifyUnchanged('discontinued');

    // 4. Resume BOTH club and stadium and verify history + preservation.
    await toggleAvailability(
      masterPage,
      'club',
      club.code,
      club.name,
      'resume',
      'Khôi phục CLB sau kiểm chứng D099.',
    );
    await toggleAvailability(
      masterPage,
      'stadium',
      stadium.code,
      stadium.name,
      'resume',
      'Khôi phục sân vận động sau kiểm chứng D099.',
    );
    await verifyUnchanged('resumed');

    // 5. Real UC05/06 closure still succeeds after D099 cycle and BM5.3 V2 remains downloadable while CLOSED.
    await runCloseLifecycle(page, reviewer, code);
    await reviewer.goto(reportsUrl);
    await selectReportForm(reviewer, 'Tổng kết mùa giải');
    await expect(reviewer.getByText('Mùa giải đã đóng', { exact: true })).toBeVisible();
    const closedBm53 = await readWorkbook(reviewer, 'BM5.3');
    expect(closedBm53.rows).toEqual(baselineReports.bm53.rows);

    // 6. Public viewport matrix (360x800, 768x1024, 1366x768) with zero public errors or overflow.
    const errors: string[] = [];
    const pending = new Set<Request>();
    const viewportPage = await fanContext.newPage();
    viewportPage.setDefaultTimeout(25000);
    viewportPage.on('request', (req) => {
      if (new URL(req.url()).pathname.startsWith('/api/v1/public/')) pending.add(req);
    });
    viewportPage.on('requestfinished', (req) => pending.delete(req));
    viewportPage.on('requestfailed', (req) => {
      if (!pending.delete(req)) return;
      if (req.failure()?.errorText !== 'net::ERR_ABORTED') errors.push(req.url());
    });
    viewportPage.on('response', (res) => {
      if (res.status() >= 400 && new URL(res.url()).pathname.startsWith('/api/v1/public/')) {
        errors.push(`${res.status()} ${res.url()}`);
      }
    });

    try {
      const publicRoutes = [
        publicHome,
        `${publicHome}/standings`,
        `${publicHome}/statistics`,
        `${publicHome}/matches`,
        `${publicHome}/matches/${matchId}`,
        `${publicHome}/clubs`,
        `${publicHome}/players`,
      ];
      for (const viewport of viewports) {
        await viewportPage.setViewportSize(viewport);
        for (const route of publicRoutes) {
          await viewportPage.goto(route, { waitUntil: 'load' });
          await viewportPage.waitForLoadState('networkidle');
          await expect.poll(() => [...pending].map((r) => r.url()), { timeout: 15000 }).toEqual([]);
          if (route === `${publicHome}/standings` || route === `${publicHome}/statistics`) {
            await expect(viewportPage.getByRole('table').first()).toBeVisible();
          } else if (route === `${publicHome}/matches/${matchId}`) {
            await expect(viewportPage.getByText(stadium.name, { exact: true })).toBeVisible();
          } else if (route === `${publicHome}/players`) {
            await expect(viewportPage.getByRole('heading', { level: 1 })).toBeVisible();
            await expect(viewportPage.locator('main')).not.toBeEmpty();
          } else {
            await expect(viewportPage.getByText(club.name, { exact: true }).first()).toBeVisible();
          }
          await expect(viewportPage.getByText(/Không thể tải/)).toHaveCount(0);
          const overflow = await viewportPage.evaluate(() => document.documentElement.scrollWidth);
          expect(overflow, `${route} @ ${viewport.width}x${viewport.height}`).toBeLessThanOrEqual(
            viewport.width,
          );
          expect(await viewportPage.locator('img:not([alt])').count()).toBe(0);
          expect(FORBIDDEN_PUBLIC_LEAK.test(await viewportPage.locator('body').innerText())).toBe(
            false,
          );
          if (route === `${publicHome}/standings`) {
            await viewportPage.screenshot({
              path: info.outputPath(`standings-${viewport.width}x${viewport.height}.png`),
              fullPage: true,
              animations: 'disabled',
            });
          }
        }
      }
    } finally {
      await viewportPage.close();
    }
    expect(errors).toEqual([]);

    // 7. Unrelated season remains completely untouched.
    const unrelatedPublicAfter = await readPublicSnapshot(fan, unrelatedId);
    expect(unrelatedPublicAfter).toEqual(unrelatedPublicBefore);
    await page.goto(`/workspace/seasons/${unrelatedId}/reports`);
    await selectReportForm(page, 'Bảng xếp hạng');
    expect(await tableRows(page.getByRole('table'))).toEqual(unrelatedBm51Before);
  } finally {
    await reviewerContext.close();
    await masterContext.close();
    await fanContext.close();
  }
});
