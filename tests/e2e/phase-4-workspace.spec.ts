import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { DatabaseService } from '../../backend/src/platform/database.service';
import {
  browserAccount,
  browserAdministration,
} from '../../backend/tests/fixtures/browser-fixtures';
import { assertIsolatedTarget } from '../../backend/tests/fixtures/isolated-target.guard';
import { login } from './login';
import { selectOption } from './select-option';

type Actor = { id: string; username: string; password: string };

async function loginApi(browser: Browser, baseURL: string, account: Actor) {
  const context = await browser.newContext({ baseURL });
  const req = context.request;
  const preCsrf = await req.get('/api/v1/auth/csrf');
  expect(preCsrf.status()).toBe(200);
  const preToken = (await preCsrf.json()).data.csrfToken as string;
  const logged = await req.post('/api/v1/auth/login', {
    headers: { Origin: baseURL, 'X-CSRF-Token': preToken },
    data: { username: account.username, password: account.password },
  });
  expect(logged.status()).toBe(200);
  const postCsrf = await req.get('/api/v1/auth/csrf');
  expect(postCsrf.status()).toBe(200);
  const csrfToken = (await postCsrf.json()).data.csrfToken as string;

  async function post(path: string, data: Record<string, unknown>, idempotencyKey?: string) {
    const res = await req.post(path, {
      headers: {
        Origin: baseURL,
        'X-CSRF-Token': csrfToken,
        ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
      },
      data,
    });
    return { status: res.status(), body: await res.json() };
  }

  async function get(path: string) {
    const res = await req.get(path);
    return { status: res.status(), body: await res.json() };
  }

  return { context, get, post };
}

async function maybeCapture(page: Page, name: string, browserName: string) {
  const dir = process.env.E2E_SCHEDULE_CAPTURE_DIR;
  if (!dir) return;
  await mkdir(dir, { recursive: true });
  await page.screenshot({ path: join(dir, `${name}-${browserName}.png`), fullPage: true });
}

test('full 380-fixture workspace states, viewports, HCM timezone, stable pagination and dirty navigation (T035)', async ({
  browser,
}, testInfo) => {
  test.setTimeout(240_000);
  const baseURL = process.env.E2E_BASE_URL!;
  const dbUrl = assertIsolatedTarget(process.env.E2E_TEST_DATABASE_URL ?? '');
  const adminSetup = await browserAdministration();
  const season = adminSetup.seasons[0];
  const admin = adminSetup.accounts[0];
  const manager = adminSetup.accounts[2];
  const officer = adminSetup.accounts[3];
  const regOfficer = await browserAccount(false);
  const masterOwner = await browserAccount(false);
  const regAuthor = await browserAccount(false);

  const db = new DatabaseService(dbUrl);
  let dbNow: Date;
  try {
    dbNow = await db.now();
    const baseUtcDay = Date.UTC(dbNow.getUTCFullYear(), dbNow.getUTCMonth(), dbNow.getUTCDate());
    await db.client.season.update({
      where: { id: season.id },
      data: {
        startDate: new Date(baseUtcDay - 10 * 86_400_000),
        endDate: new Date(baseUtcDay + 300 * 86_400_000),
      },
    });
    await db.client.seasonRoleAssignment.createMany({
      data: [
        {
          accountId: regOfficer.id,
          seasonId: season.id,
          roleCode: 'REGISTRATION_OFFICER',
          grantedBy: admin.id,
          grantedAt: dbNow,
        },
        {
          accountId: regAuthor.id,
          seasonId: season.id,
          roleCode: 'SEASON_MANAGER',
          grantedBy: admin.id,
          grantedAt: dbNow,
        },
      ],
    });
    await db.client.sharedMasterGrant.createMany({
      data: [
        {
          accountId: masterOwner.id,
          masterKind: 'CLUB_MASTER',
          grantedBy: admin.id,
          grantedAt: dbNow,
        },
        {
          accountId: masterOwner.id,
          masterKind: 'STADIUM_MASTER',
          grantedBy: admin.id,
          grantedAt: dbNow,
        },
        {
          accountId: masterOwner.id,
          masterKind: 'PLAYER_MASTER',
          grantedBy: admin.id,
          grantedAt: dbNow,
        },
      ],
    });
  } finally {
    await db.close();
  }

  const baseUtcDay = Date.UTC(dbNow.getUTCFullYear(), dbNow.getUTCMonth(), dbNow.getUTCDate());
  const windowOpensAt = new Date(dbNow.getTime() - 24 * 3_600_000).toISOString();
  const windowClosesAt = new Date(dbNow.getTime() + 60 * 86_400_000).toISOString();

  // Target HCM wall-time: 20 days after dbNow at 19:30 Asia/Ho_Chi_Minh (= 12:30:00.000Z UTC)
  const targetDayUtc = new Date(baseUtcDay + 20 * 86_400_000);
  const dd = String(targetDayUtc.getUTCDate()).padStart(2, '0');
  const mm = String(targetDayUtc.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = String(targetDayUtc.getUTCFullYear());
  const hcmWallTime = `${dd}/${mm}/${yyyy} 19:30`;
  const expectedUtcIso = `${yyyy}-${mm}-${dd}T12:30:00.000Z`;

  const suffix = randomUUID().slice(0, 5).toUpperCase();
  const masterApi = await loginApi(browser, baseURL, masterOwner);
  const regAuthorApi = await loginApi(browser, baseURL, regAuthor);
  const regOfficerApi = await loginApi(browser, baseURL, regOfficer);
  const officerApi = await loginApi(browser, baseURL, officer);
  const managerApi = await loginApi(browser, baseURL, manager);

  let draftVersionId: string;
  let firstItemId: string;

  try {
    // 1. Real UC06 regulation (20 clubs -> 38 rounds / 380 fixtures)
    const regCreated = await regAuthorApi.post(`/api/v1/seasons/${season.id}/regulation-versions`, {
      squadLimit: 25,
      nonHomegrownLimit: 17,
      homegrownSeasons: 3,
      homegrownMonths: 36,
      homegrownAgeStart: 15,
      homegrownAgeEnd: 21,
      u21Cutoff: '2005-01-01',
      clubCount: 20,
      formatCode: 'DOUBLE_ROUND_ROBIN',
      legs: 2,
      plannedMinutes: 90,
      preparationMinutes: 30,
      releaseMinutes: 30,
      winPoints: 3,
      drawPoints: 1,
      lossPoints: 0,
      qualificationCount: 4,
      relegationCount: 3,
      effectiveMode: 'IMMEDIATE',
      registrationWindows: [
        { intakeKind: 'CLUB_APPLICATION', opensAt: windowOpensAt, closesAt: windowClosesAt },
        { intakeKind: 'PLAYER_CHANGE', opensAt: windowOpensAt, closesAt: windowClosesAt },
      ],
      rankingPriority: [
        { position: 1, criterionCode: 'POINTS' },
        { position: 2, criterionCode: 'GOAL_DIFFERENCE' },
        { position: 3, criterionCode: 'GOALS_FOR' },
      ],
      goalTypes: [
        { code: 'A', name: 'Bàn thường', isOwnGoal: false, enabled: true },
        { code: 'O', name: 'Phản lưới', isOwnGoal: true, enabled: true },
      ],
      cardTypes: [
        { code: 'Y', name: 'Thẻ vàng', meaning: 'YELLOW', enabled: true },
        { code: 'R', name: 'Thẻ đỏ', meaning: 'RED', enabled: true },
      ],
    });
    expect(regCreated.status).toBe(201);
    const regSub = await regAuthorApi.post(
      `/api/v1/regulation-versions/${regCreated.body.data.id}/submit`,
      { expectedRevision: regCreated.body.data.revision, reason: 'Quy định 20 CLB T035.' },
    );
    expect(regSub.status).toBe(200);
    const regApp = await managerApi.post(
      `/api/v1/regulation-versions/${regCreated.body.data.id}/approve`,
      {
        expectedRevision: regSub.body.data.revision,
        submittedVersionId: regCreated.body.data.id,
        expectedCurrentVersionId: null,
        reason: 'Phê duyệt quy định 20 CLB T035.',
      },
      randomUUID(),
    );
    expect(regApp.status).toBe(200);

    // 2. Real 20 clubs, stadiums, players, and approved BM1 applications
    const clubIds: string[] = [];
    for (let i = 1; i <= 20; i++) {
      const codeIdx = String(i).padStart(2, '0');
      const clubRes = await masterApi.post('/api/v1/clubs', {
        code: `W${suffix}_${codeIdx}`,
        name: `CLB ${suffix} ${codeIdx}`,
        abbreviation: `W${codeIdx}`,
      });
      expect(clubRes.status).toBe(201);
      const stadiumRes = await masterApi.post('/api/v1/stadiums', {
        code: `S${suffix}_${codeIdx}`,
        name: `Sân ${suffix} ${codeIdx}`,
        location: 'London',
      });
      expect(stadiumRes.status).toBe(201);
      const playerRes = await masterApi.post('/api/v1/players', {
        code: `P${suffix}_${codeIdx}`,
        fullName: `Cầu thủ ${suffix} ${codeIdx}`,
        birthDate: '2000-05-05',
        nationalityCode: 'ENG',
        positionCode: 'CM',
      });
      expect(playerRes.status).toBe(201);
      const appDraft = await regOfficerApi.post(`/api/v1/seasons/${season.id}/club-applications`, {
        clubId: clubRes.body.data.id,
        homeStadiumId: stadiumRes.body.data.id,
        coachName: `HLV ${codeIdx}`,
        representativeName: `Đại diện ${codeIdx}`,
        representativePhone: '0901234567',
        contactAddress: '10 Stadium Way',
        proposedPlayers: [{ playerId: playerRes.body.data.id, shirtNumber: 10 }],
      });
      expect(appDraft.status).toBe(201);
      const appVersionId = appDraft.body.data.versionId as string;
      const appRecv = await regOfficerApi.post(
        `/api/v1/club-applications/${appDraft.body.data.id}/receive`,
        { expectedRevision: appDraft.body.data.revision, versionId: appVersionId },
      );
      expect(appRecv.status).toBe(200);
      const appSub = await regOfficerApi.post(
        `/api/v1/club-applications/${appDraft.body.data.id}/submit`,
        { expectedRevision: appRecv.body.data.revision, versionId: appVersionId },
      );
      expect(appSub.status).toBe(200);
      const appOk = await managerApi.post(
        `/api/v1/club-applications/${appDraft.body.data.id}/approve`,
        {
          expectedRevision: appSub.body.data.revision,
          versionId: appVersionId,
          reason: 'Phê duyệt hồ sơ CLB T035.',
        },
        randomUUID(),
      );
      expect(appOk.status).toBe(200);
      clubIds.push(clubRes.body.data.id);
    }

    // 3. Generate 20-club initial Draft (380 fixtures, unallocated -> 380 missing-time findings)
    const gen = await officerApi.post(`/api/v1/seasons/${season.id}/schedule-versions`, {
      selectedClubIds: clubIds,
    });
    expect(gen.status).toBe(201);
    draftVersionId = gen.body.data.id as string;
    const firstPage = await officerApi.get(
      `/api/v1/schedule-versions/${draftVersionId}/items?page=1&pageSize=20`,
    );
    expect(firstPage.status).toBe(200);
    expect(firstPage.body.meta.total).toBe(380);
    firstItemId = firstPage.body.data[0].id as string;
  } finally {
    await masterApi.context.close();
    await regAuthorApi.context.close();
    await regOfficerApi.context.close();
    await officerApi.context.close();
    await managerApi.context.close();
  }

  const browserChannel = testInfo.project.name;

  // 4. Route-level no-access state for administrator without seasonal scheduling role
  const adminCtx = await browser.newContext({ baseURL });
  const adminPage = await adminCtx.newPage();
  await adminPage.setViewportSize({ width: 1366, height: 768 });
  await login(adminPage, admin);
  await adminPage.goto('/workspace/seasons/schedules');
  await expect(
    adminPage.getByRole('heading', { name: 'Bạn chưa có quyền truy cập' }),
  ).toBeVisible();
  await expect(adminPage.getByRole('link', { name: 'Về trang làm việc' })).toBeVisible();
  await adminCtx.close();

  // 5. Officer browser under non-HCM device timezone (America/Los_Angeles)
  const officerCtx = await browser.newContext({
    baseURL,
    timezoneId: 'America/Los_Angeles',
  });
  const page = await officerCtx.newPage();
  await page.setViewportSize({ width: 1366, height: 768 });
  await login(page, officer);

  // Season-scoped no-access state when visiting an unassigned season
  await page.goto(`/workspace/seasons/${randomUUID()}/schedules`);
  await expect(page.getByRole('heading', { name: 'Bạn chưa có quyền truy cập' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Về trang làm việc' })).toBeVisible();

  await page.goto(`/workspace/seasons/${season.id}/schedules`);
  await expect(page.getByText('Giờ thi đấu: Asia/Ho_Chi_Minh (UTC+07:00)')).toBeVisible();

  // 6. Verify ALL 380 reachable validation findings across all 19 pages (zero omissions/duplicates) & verify exact Round 38 jump target
  await page.getByRole('button', { name: 'Kiểm tra toàn bộ lịch' }).click();
  const validationSection = page.getByRole('region', { name: 'Kết quả kiểm tra toàn bộ lịch' });
  await expect(validationSection.getByText('380 lỗi')).toBeVisible();
  await expect(
    validationSection.getByText(/Kết quả của toàn bộ 380 trận trong bản đã lưu/),
  ).toBeVisible();
  await maybeCapture(page, 'workspace-380-findings-1366', browserChannel);

  const valPager = page.getByRole('group', { name: 'Phân trang kết quả kiểm tra' });
  const seenFindingKeys = new Set<string>();
  for (let vp = 1; vp <= 19; vp++) {
    await expect(valPager).toContainText(`${vp} / 19`);
    await expect(validationSection.locator('tbody tr')).toHaveCount(20);
    const pageKeys = await validationSection
      .locator('tbody tr')
      .evaluateAll((rows) =>
        rows.map((r) => (r.querySelector('td')?.textContent ?? '').replace(/\s+/g, ' ').trim()),
      );
    for (const key of pageKeys) {
      expect(seenFindingKeys.has(key)).toBe(false);
      seenFindingKeys.add(key);
    }
    if (vp < 19) await valPager.getByRole('button', { name: 'Trang sau' }).click();
  }
  expect(seenFindingKeys.size).toBe(380);

  // Jump directly from the 380th fixture on page 19 (Round 38) and verify the exact focused target row
  const lastFindingRow = validationSection.locator('tbody tr').last();
  const targetMatchPair = (await lastFindingRow.locator('td').first().locator('p').textContent())!
    .trim()
    .split('–')
    .map((s) => s.trim());
  expect(targetMatchPair).toHaveLength(2);
  await lastFindingRow.getByRole('button', { name: 'Đến trận đấu' }).click();
  await expect(page.getByRole('region', { name: 'Phân bổ trận đấu' })).toBeVisible();
  const round38Rows = page
    .getByRole('region', { name: 'Bảng phân bổ trận đấu' })
    .locator('tbody tr');
  await expect(round38Rows).toHaveCount(10);
  const focusedRow = await page.evaluate(() => ({
    id: document.activeElement?.id ?? '',
    text: (document.activeElement?.textContent ?? '').replace(/\s+/g, ' ').trim(),
  }));
  expect(focusedRow.id).toMatch(/^schedule-item-/);
  expect(focusedRow.text).toContain(targetMatchPair[0]);
  expect(focusedRow.text).toContain(targetMatchPair[1]);

  // Reset round filter to all rounds
  await selectOption(page, 'Vòng đấu', 'Tất cả vòng');
  const allocScroll = page.getByRole('region', { name: 'Bảng phân bổ trận đấu' });
  await expect(allocScroll).toHaveAttribute('tabindex', '0');
  await allocScroll.focus();
  await expect(allocScroll).toBeFocused();

  // 7. >20 stable pagination: traverse ALL 380 fixtures (4 pages x 100) with zero omissions/duplicates, plus page-1/page-2 at 20/page
  const allocTable = allocScroll.locator('table');
  await expect(allocTable.locator('tbody tr')).toHaveCount(20);
  const page1Ids = await allocTable
    .locator('tbody tr')
    .evaluateAll((rows) => rows.map((r) => r.id));
  expect(new Set(page1Ids).size).toBe(20);

  const allocPager = page.getByRole('group', { name: 'Phân trang trận đấu' });
  await allocPager.getByRole('button', { name: 'Trang sau' }).click();
  await expect(allocPager).toContainText('2 / 19');
  await expect(allocTable.locator('tbody tr')).toHaveCount(20);
  const page2Ids = await allocTable
    .locator('tbody tr')
    .evaluateAll((rows) => rows.map((r) => r.id));
  expect(new Set(page2Ids).size).toBe(20);
  expect(page1Ids.filter((id) => page2Ids.includes(id))).toHaveLength(0);

  // Switch page size to 100 and traverse ALL 4 pages -> exact 380 unique fixtures
  await page.getByText('Tùy chọn hiển thị').click();
  await selectOption(page, 'Số dòng mỗi trang', '100');
  await expect(allocPager).toContainText('1 / 4');
  const allSeenIds = new Set<string>();
  for (let p = 1; p <= 4; p++) {
    await expect(allocPager).toContainText(`${p} / 4`);
    const expectedCount = p < 4 ? 100 : 80;
    await expect(allocTable.locator('tbody tr')).toHaveCount(expectedCount);
    const ids = await allocTable.locator('tbody tr').evaluateAll((rows) => rows.map((r) => r.id));
    for (const id of ids) {
      expect(allSeenIds.has(id)).toBe(false);
      allSeenIds.add(id);
    }
    if (p < 4) await allocPager.getByRole('button', { name: 'Trang sau' }).click();
  }
  expect(allSeenIds.size).toBe(380);

  // Restore pageSize=20 on Page 1
  await selectOption(page, 'Số dòng mỗi trang', '20');
  await expect(allocPager).toContainText('1 / 19');

  // 8. Loading + Error + Retry recovery states on allocation list
  let releaseLoading!: () => void;
  const loadingGate = new Promise<void>((resolve) => {
    releaseLoading = resolve;
  });
  let mode: 'loading' | 'error' | 'pass' = 'loading';
  await page.route(`**/api/v1/schedule-versions/${draftVersionId}/items*`, async (route) => {
    if (mode === 'loading') {
      mode = 'error';
      await loadingGate;
      await route.continue();
      return;
    }
    if (mode === 'error') {
      mode = 'pass';
      await route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({
          error: { code: 'DEPENDENCY_UNAVAILABLE', message: 'Tạm thời không thể tải dữ liệu.' },
        }),
      });
      return;
    }
    await route.continue();
  });
  await allocPager.getByRole('button', { name: 'Trang sau' }).click();
  await expect(page.getByRole('status').filter({ hasText: /Đang tải/ })).toBeVisible();
  releaseLoading();
  await expect(allocTable.locator('tbody tr')).toHaveCount(20);

  await allocPager.getByRole('button', { name: 'Trang trước' }).click();
  await expect(
    page
      .getByRole('alert')
      .filter({ hasText: 'Không thể hoàn tất yêu cầu. Vui lòng thử lại sau.' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Thử lại' }).click();
  await expect(allocTable.locator('tbody tr')).toHaveCount(20);
  await page.unroute(`**/api/v1/schedule-versions/${draftVersionId}/items*`);
  await expect(allocPager).toContainText('1 / 19');

  // 9. Dirty navigation: cross-page edit preservation + cancel/confirm tab switch
  const firstTimeInput = page.locator(`#schedule-item-${firstItemId} input`).first();
  await firstTimeInput.fill(hcmWallTime);
  await firstTimeInput.press('Tab');
  await expect(page.getByText('1 trận có thay đổi chưa lưu')).toBeVisible();

  // Navigate to Page 2 and back -> dirty edit preserved across pages
  await allocPager.getByRole('button', { name: 'Trang sau' }).click();
  await expect(page.getByText('1 trận có thay đổi chưa lưu')).toBeVisible();
  await allocPager.getByRole('button', { name: 'Trang trước' }).click();
  await expect(firstTimeInput).toHaveValue(hcmWallTime);

  // Try switching to Official Schedule -> cancel preserves unsaved edit
  await page.getByRole('button', { name: 'Lịch chính thức', exact: true }).click();
  const dirtyDialog = page.getByRole('dialog', { name: 'Bỏ thay đổi chưa lưu?' });
  await expect(dirtyDialog).toBeVisible();
  await dirtyDialog.getByRole('button', { name: 'Tiếp tục chỉnh sửa' }).click();
  await expect(firstTimeInput).toHaveValue(hcmWallTime);

  // Confirm discard -> switches to Official Schedule (empty state before initial approval) without saving
  await page.getByRole('button', { name: 'Lịch chính thức', exact: true }).click();
  await page
    .getByRole('dialog', { name: 'Bỏ thay đổi chưa lưu?' })
    .getByRole('button', { name: 'Bỏ thay đổi và tiếp tục' })
    .click();
  await expect(page.getByRole('heading', { name: 'Lịch chính thức' })).toBeVisible();
  await expect(
    page.getByRole('status').filter({ hasText: 'Chưa có dữ liệu phù hợp.' }),
  ).toBeVisible();

  // 10. HCM wall-time save & reload under America/Los_Angeles device timezone + DB UTC verification
  await page.getByRole('button', { name: 'Bản lịch ban đầu', exact: true }).click();
  const reloadedFirstInput = page.locator(`#schedule-item-${firstItemId} input`).first();
  await expect(reloadedFirstInput).toHaveValue('');
  await reloadedFirstInput.fill(hcmWallTime);
  await reloadedFirstInput.press('Tab');
  await page.getByRole('button', { name: 'Lưu bản nháp' }).click();
  await expect(page.getByText('Đã lưu bản nháp.')).toBeVisible();

  await page.reload();
  await expect(page.locator(`#schedule-item-${firstItemId} input`).first()).toHaveValue(
    hcmWallTime,
  );

  const dbVerify = new DatabaseService(dbUrl);
  try {
    const savedRow = await dbVerify.client.scheduleDraftItem.findUniqueOrThrow({
      where: { id: firstItemId },
    });
    expect(savedRow.scheduledAt?.toISOString()).toBe(expectedUtcIso);
  } finally {
    await dbVerify.close();
  }

  // Verify unified ScheduleHistory tab in Vietnamese (with HCM wall-time diff)
  await page.getByRole('button', { name: 'Lịch sử thao tác' }).click();
  const historyRegion = page.getByRole('region', { name: 'Lịch sử thao tác của phiên bản' });
  await expect(historyRegion.getByText('Cập nhật phân bổ trận đấu')).toBeVisible();
  await expect(historyRegion.getByText(`Giờ thi đấu: — → ${hcmWallTime}`)).toBeVisible();
  await expect(historyRegion.getByText('Tạo lịch nháp')).toBeVisible();

  // 11. All three scoped viewports (1366x768, 768x1024, 360x800): zero page overflow, table-contained scroll & accessible operations
  await page.getByRole('button', { name: 'Phân bổ trận đấu' }).click();
  for (const vp of [
    { width: 1366, height: 768 },
    { width: 768, height: 1024 },
    { width: 360, height: 800 },
  ]) {
    await page.setViewportSize(vp);
    const fits = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    );
    expect(fits).toBe(true);
    const scrollRegion = page.getByRole('region', { name: 'Bảng phân bổ trận đấu' });
    await expect(scrollRegion).toBeVisible();
    await expect(scrollRegion).toHaveAttribute('tabindex', '0');
    const overflowX = await scrollRegion.evaluate((el) => getComputedStyle(el).overflowX);
    expect(['auto', 'scroll']).toContain(overflowX);
    await expect(page.getByRole('button', { name: 'Kiểm tra toàn bộ lịch' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Lưu bản nháp' })).toBeVisible();
    await maybeCapture(page, `workspace-allocation-${vp.width}`, browserChannel);
  }

  await officerCtx.close();
});
