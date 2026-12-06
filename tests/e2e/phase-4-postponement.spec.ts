import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { DatabaseService } from '../../backend/src/platform/database.service';
import { readPublicSeasonSchedule } from '../../backend/src/scheduling/schedule-projection';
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

  async function patch(path: string, data: Record<string, unknown>) {
    const res = await req.patch(path, {
      headers: { Origin: baseURL, 'X-CSRF-Token': csrfToken },
      data,
    });
    return { status: res.status(), body: await res.json() };
  }

  async function get(path: string) {
    const res = await req.get(path);
    return { status: res.status(), body: await res.json() };
  }

  return { context, get, post, patch };
}

function formatHcmDateTime(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? '';
  return `${get('day')}/${get('month')}/${get('year')} ${get('hour')}:${get('minute')}`;
}

async function maybeCapture(page: Page, name: string, browserName: string) {
  const dir = process.env.E2E_SCHEDULE_CAPTURE_DIR;
  if (!dir) return;
  await mkdir(dir, { recursive: true });
  await page.screenshot({ path: join(dir, `${name}-${browserName}.png`), fullPage: true });
}

test('postponement, cancelled decision, unavailable venue, valid return, and public projection', async ({
  browser,
}, testInfo) => {
  test.setTimeout(150_000);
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
        endDate: new Date(baseUtcDay + 180 * 86_400_000),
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
  const initialKickoffAt = (idx: number) =>
    new Date(baseUtcDay + (10 + idx) * 86_400_000 + 13 * 3_600_000);
  const targetKickoff = initialKickoffAt(0);
  const targetKickoffIso = targetKickoff.toISOString();
  const targetKickoffHcm = formatHcmDateTime(targetKickoff);
  const returnKickoff = new Date(baseUtcDay + 30 * 86_400_000 + 13 * 3_600_000);
  const returnKickoffIso = returnKickoff.toISOString();
  const returnKickoffHcm = formatHcmDateTime(returnKickoff);

  const suffix = randomUUID().slice(0, 6).toUpperCase();
  const masterApi = await loginApi(browser, baseURL, masterOwner);
  const regAuthorApi = await loginApi(browser, baseURL, regAuthor);
  const regOfficerApi = await loginApi(browser, baseURL, regOfficer);
  const officerApi = await loginApi(browser, baseURL, officer);
  const managerApi = await loginApi(browser, baseURL, manager);

  let returnStadium: { id: string; code: string; name: string };
  let seasonMatchCount = 0;
  const stadiumRevisionById = new Map<string, string>();

  try {
    // 1. Real UC06 regulation draft, submit, and independent approval
    const regCreated = await regAuthorApi.post(`/api/v1/seasons/${season.id}/regulation-versions`, {
      squadLimit: 25,
      nonHomegrownLimit: 17,
      homegrownSeasons: 3,
      homegrownMonths: 36,
      homegrownAgeStart: 15,
      homegrownAgeEnd: 21,
      u21Cutoff: '2005-01-01',
      clubCount: 4,
      formatCode: 'DOUBLE_ROUND_ROBIN',
      legs: 2,
      plannedMinutes: 90,
      preparationMinutes: 30,
      releaseMinutes: 30,
      winPoints: 3,
      drawPoints: 1,
      lossPoints: 0,
      qualificationCount: 1,
      relegationCount: 1,
      effectiveMode: 'IMMEDIATE',
      registrationWindows: [
        {
          intakeKind: 'CLUB_APPLICATION',
          opensAt: windowOpensAt,
          closesAt: windowClosesAt,
        },
        {
          intakeKind: 'PLAYER_CHANGE',
          opensAt: windowOpensAt,
          closesAt: windowClosesAt,
        },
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
      {
        expectedRevision: regCreated.body.data.revision,
        reason: 'Quy định kiểm thử E2E hoãn trận.',
      },
    );
    expect(regSub.status).toBe(200);
    const regApp = await managerApi.post(
      `/api/v1/regulation-versions/${regCreated.body.data.id}/approve`,
      {
        expectedRevision: regSub.body.data.revision,
        submittedVersionId: regCreated.body.data.id,
        expectedCurrentVersionId: null,
        reason: 'Phê duyệt quy định kiểm thử E2E.',
      },
      randomUUID(),
    );
    expect(regApp.status).toBe(200);

    // 2. Real clubs, stadiums, players, and BM1 approved applications (4 clubs + 1 extra return stadium)
    const clubIds: string[] = [];
    for (let i = 1; i <= 4; i++) {
      const clubRes = await masterApi.post('/api/v1/clubs', {
        code: `P4C_${suffix}_${i}`,
        name: `Câu lạc bộ ${suffix} ${i}`,
        abbreviation: `C${i}${suffix.slice(0, 2)}`,
      });
      expect(clubRes.status).toBe(201);
      const stadiumRes = await masterApi.post('/api/v1/stadiums', {
        code: `P4S_${suffix}_${i}`,
        name: `Sân ${suffix} ${i}`,
        location: 'London',
      });
      expect(stadiumRes.status).toBe(201);
      stadiumRevisionById.set(stadiumRes.body.data.id, stadiumRes.body.data.revision);
      const playerRes = await masterApi.post('/api/v1/players', {
        code: `P4P_${suffix}_${i}`,
        fullName: `Cầu thủ ${suffix} ${i}`,
        birthDate: '2000-05-05',
        nationalityCode: 'ENG',
        positionCode: 'CM',
      });
      expect(playerRes.status).toBe(201);
      const appDraft = await regOfficerApi.post(`/api/v1/seasons/${season.id}/club-applications`, {
        clubId: clubRes.body.data.id,
        homeStadiumId: stadiumRes.body.data.id,
        coachName: `HLV ${i}`,
        representativeName: `Đại diện ${i}`,
        representativePhone: '0901234567',
        contactAddress: '10 Stadium Way',
        proposedPlayers: [{ playerId: playerRes.body.data.id, shirtNumber: 10 }],
      });
      expect(appDraft.status).toBe(201);
      const appVersionId = appDraft.body.data.versionId as string;
      const appRecv = await regOfficerApi.post(
        `/api/v1/club-applications/${appDraft.body.data.id}/receive`,
        {
          expectedRevision: appDraft.body.data.revision,
          versionId: appVersionId,
        },
      );
      expect(appRecv.status).toBe(200);
      const appSub = await regOfficerApi.post(
        `/api/v1/club-applications/${appDraft.body.data.id}/submit`,
        {
          expectedRevision: appRecv.body.data.revision,
          versionId: appVersionId,
        },
      );
      expect(appSub.status).toBe(200);
      const appOk = await managerApi.post(
        `/api/v1/club-applications/${appDraft.body.data.id}/approve`,
        {
          expectedRevision: appSub.body.data.revision,
          versionId: appVersionId,
          reason: 'Phê duyệt hồ sơ CLB cho kiểm thử E2E.',
        },
        randomUUID(),
      );
      expect(appOk.status).toBe(200);
      clubIds.push(clubRes.body.data.id);
    }

    const extraCode = `P4R_${suffix}`;
    const extraName = `Sân Dự Phòng ${suffix}`;
    const extraRes = await masterApi.post('/api/v1/stadiums', {
      code: extraCode,
      name: extraName,
      location: 'Manchester',
    });
    expect(extraRes.status).toBe(201);
    returnStadium = { id: extraRes.body.data.id, code: extraCode, name: extraName };

    // 3. Real UC13 initial schedule generation, future allocation, submit, and independent approval
    const gen = await officerApi.post(`/api/v1/seasons/${season.id}/schedule-versions`, {
      selectedClubIds: clubIds,
    });
    expect(gen.status).toBe(201);
    const initVerId = gen.body.data.id as string;
    const initItems = (
      await officerApi.get(`/api/v1/schedule-versions/${initVerId}/items?pageSize=100`)
    ).body.data as { id: string; roundNumber: number }[];
    seasonMatchCount = initItems.length;
    const patchedInit = await officerApi.patch(`/api/v1/schedule-versions/${initVerId}`, {
      expectedRevision: gen.body.data.revision,
      items: initItems.map((item, idx) => ({
        itemId: item.id,
        scheduledAt: initialKickoffAt(idx).toISOString(),
      })),
    });
    expect(patchedInit.status).toBe(200);
    const subInit = await officerApi.post(`/api/v1/schedule-versions/${initVerId}/submit`, {
      expectedRevision: patchedInit.body.data.revision,
    });
    expect(subInit.status).toBe(200);
    const initDetail = (await managerApi.get(`/api/v1/schedule-versions/${initVerId}`)).body.data;
    const appInit = await managerApi.post(
      `/api/v1/schedule-versions/${initVerId}/approve`,
      {
        expectedRevision: initDetail.revision,
        submittedVersionId: initVerId,
        reviewedContentDigest: initDetail.reviewedContentDigest,
        reviewedBasisDigest: initDetail.currentBasisDigest,
        acknowledgedOutsideSeasonItemIds: [],
      },
      randomUUID(),
    );
    expect(appInit.status).toBe(200);
  } finally {
    await regAuthorApi.context.close();
    await regOfficerApi.context.close();
    await officerApi.context.close();
    await managerApi.context.close();
  }

  // Capture initial official match state from public projection
  const dbCheck = new DatabaseService(dbUrl);
  let targetMatch: Awaited<ReturnType<typeof readPublicSeasonSchedule>>[number];
  try {
    const initialPublic = await readPublicSeasonSchedule(dbCheck.client, season.id);
    expect(initialPublic).toHaveLength(seasonMatchCount);
    targetMatch = initialPublic[0];
    expect(targetMatch.state).toBe('NOT_STARTED');
    expect(targetMatch.scheduledAt).toBe(targetKickoffIso);
    expect(targetMatch.stadium).not.toBeNull();
    expect(targetMatch.previousSchedule).toBeNull();
  } finally {
    await dbCheck.close();
  }

  const targetRowLabel = `Vòng ${targetMatch.roundNumber}: ${targetMatch.homeClub.name} – ${targetMatch.awayClub.name}`;
  const internalReasonPostpone = 'Hoãn trận kiểm thử E2E do thời tiết';
  const internalBasisPostpone = 'Biên bản khảo sát thời tiết số 01';
  const browserChannel = testInfo.project.name;

  // 4. Officer browser context: create and submit POSTPONE request
  const officerCtx = await browser.newContext({ baseURL });
  const officerPage = await officerCtx.newPage();
  await officerPage.setViewportSize({ width: 1366, height: 768 });
  await login(officerPage, officer);
  await officerPage.goto(`/workspace/seasons/${season.id}/schedules`);
  await officerPage.getByRole('button', { name: 'Lịch chính thức', exact: true }).click();
  const officialTable = officerPage.getByRole('table', { name: 'Lịch chính thức' });
  await expect(officialTable).toBeVisible();
  await officialTable.getByRole('checkbox', { name: `Chọn ${targetRowLabel}` }).click();
  await officerPage.getByRole('button', { name: 'Đề nghị hoãn 1 trận' }).click();

  await expect(officerPage.getByRole('heading', { name: 'Đề nghị hoãn trận mới' })).toBeVisible();
  await expect(officerPage.getByLabel(/Giờ đề xuất/)).toHaveCount(0);
  await officerPage.getByRole('textbox', { name: 'Lý do điều chỉnh' }).fill(internalReasonPostpone);
  await officerPage
    .getByRole('textbox', { name: 'Căn cứ đề nghị (không bắt buộc)' })
    .fill(internalBasisPostpone);
  await officerPage.getByRole('button', { name: 'Lưu bản nháp' }).click();
  await expect(officerPage.getByRole('heading', { name: 'Bản nháp · Phiên bản 1' })).toBeVisible();

  await officerPage.getByRole('button', { name: 'Nộp xét duyệt' }).click();
  const submitDialog = officerPage.getByRole('dialog', { name: 'Nộp đề nghị hoãn trận?' });
  const confirmSubmit = submitDialog.getByRole('button', { name: 'Xác nhận nộp xét duyệt' });
  await expect(confirmSubmit).toBeEnabled();
  await confirmSubmit.click();
  await expect(officerPage.getByRole('heading', { name: 'Chờ duyệt · Phiên bản 1' })).toBeVisible();
  await expect(
    officerPage.getByText(/Trạng thái và lịch hiện tại vẫn có hiệu lực cho đến khi được duyệt/),
  ).toBeVisible();

  // Verify pending postponement did NOT mutate official schedule or public projection
  await officerPage.getByRole('button', { name: 'Lịch chính thức', exact: true }).click();
  const rowPending = officialTable.locator('tbody tr').first();
  await expect(rowPending).toContainText('Chưa bắt đầu');
  await expect(rowPending).toContainText(targetKickoffHcm);
  await expect(rowPending).not.toContainText('Chưa xác định lịch mới');

  const dbPending = new DatabaseService(dbUrl);
  try {
    const pendingPublic = await readPublicSeasonSchedule(dbPending.client, season.id);
    const m = pendingPublic.find((row) => row.id === targetMatch.id)!;
    expect(m.state).toBe('NOT_STARTED');
    expect(m.scheduledAt).toBe(targetMatch.scheduledAt);
    expect(m.stadium).toEqual(targetMatch.stadium);
    expect(m.previousSchedule).toBeNull();
    expect(JSON.stringify(pendingPublic)).not.toContain(internalReasonPostpone);
    expect(JSON.stringify(pendingPublic)).not.toContain(internalBasisPostpone);
  } finally {
    await dbPending.close();
  }

  // 5. Independent Manager: cancel first, then approve postponement + verify public projection
  const managerCtx = await browser.newContext({ baseURL });
  const managerPage = await managerCtx.newPage();
  await managerPage.setViewportSize({ width: 1366, height: 768 });
  await login(managerPage, manager);
  await managerPage.goto(`/workspace/seasons/${season.id}/schedules`);
  await managerPage.getByRole('button', { name: 'Đề nghị điều chỉnh', exact: true }).click();
  await expect(managerPage.getByRole('heading', { name: 'Chờ duyệt · Phiên bản 1' })).toBeVisible();

  // Cancel confirmation preserves PENDING state and public allocation
  await managerPage.getByRole('button', { name: 'Phê duyệt hoãn toàn bộ nhóm' }).click();
  const cancelDialog = managerPage.getByRole('dialog', { name: 'Phê duyệt hoãn toàn bộ nhóm?' });
  await expect(cancelDialog.getByRole('button', { name: 'Xác nhận phê duyệt' })).toBeEnabled();
  await cancelDialog.getByRole('button', { name: 'Hủy' }).click();
  await expect(managerPage.getByRole('heading', { name: 'Chờ duyệt · Phiên bản 1' })).toBeVisible();

  const dbCancelled = new DatabaseService(dbUrl);
  try {
    const cancelledPublic = await readPublicSeasonSchedule(dbCancelled.client, season.id);
    expect(cancelledPublic.find((r) => r.id === targetMatch.id)!.state).toBe('NOT_STARTED');
  } finally {
    await dbCancelled.close();
  }

  // Approve postponement
  await managerPage.getByRole('button', { name: 'Phê duyệt hoãn toàn bộ nhóm' }).click();
  const approveDialog = managerPage.getByRole('dialog', { name: 'Phê duyệt hoãn toàn bộ nhóm?' });
  const confirmApprove = approveDialog.getByRole('button', { name: 'Xác nhận phê duyệt' });
  await expect(confirmApprove).toBeEnabled();
  await confirmApprove.click();
  await expect(managerPage.getByRole('heading', { name: 'Đã duyệt · Phiên bản 1' })).toBeVisible();

  // Check history tab & capture optional visual review screenshot
  await managerPage.getByRole('button', { name: 'Lịch sử thao tác' }).click();
  const historyRegion = managerPage.getByRole('region', { name: 'Lịch sử thao tác đề nghị' });
  await expect(historyRegion.getByText('Phê duyệt điều chỉnh lịch')).toBeVisible();
  await expect(historyRegion.getByText(/Phiên bản 1 \(Hoãn trận\)/).first()).toBeVisible();
  await expect(historyRegion.getByText(/Đã hoãn · Chưa xác định lịch mới/)).toBeVisible();
  await expect(historyRegion.getByText(/Lịch cũ trước khi hoãn:/)).toBeVisible();
  await maybeCapture(managerPage, 'postponement-history-1366', browserChannel);

  // Check official schedule in manager UI
  await managerPage.getByRole('button', { name: 'Lịch chính thức', exact: true }).click();
  const managerRowPostponed = managerPage
    .getByRole('table', { name: 'Lịch chính thức' })
    .locator('tbody tr')
    .first();
  await expect(managerRowPostponed).toContainText('Đã hoãn');
  await expect(managerRowPostponed).toContainText('Chưa xác định lịch mới');
  await expect(managerRowPostponed).toContainText(`Lịch cũ trước khi hoãn: ${targetKickoffHcm}`);
  await maybeCapture(managerPage, 'official-postponed-1366', browserChannel);

  // Verify public projection after postponement
  const dbPostponed = new DatabaseService(dbUrl);
  try {
    const postponedPublic = await readPublicSeasonSchedule(dbPostponed.client, season.id);
    const m = postponedPublic.find((row) => row.id === targetMatch.id)!;
    expect(m.state).toBe('POSTPONED');
    expect(m.scheduledAt).toBeNull();
    expect(m.stadium).toBeNull();
    expect(m.scheduleStatusText).toBe('Hoãn thi đấu — chưa xác định lịch mới');
    expect(m.previousSchedule).toEqual({
      scheduledAt: targetMatch.scheduledAt,
      stadium: targetMatch.stadium,
    });
    const serialized = JSON.stringify(postponedPublic);
    expect(serialized).not.toContain(internalReasonPostpone);
    expect(serialized).not.toContain(internalBasisPostpone);
    expect(serialized).not.toContain(officer.id);
    expect(serialized).not.toContain(manager.id);
  } finally {
    await dbPostponed.close();
  }

  // 6. Discontinue Match 1's historical stadium (D103), attempt return with same discontinued UUID -> reject
  const discRes = await masterApi.post(`/api/v1/stadiums/${targetMatch.stadium!.id}/discontinue`, {
    expectedRevision: stadiumRevisionById.get(targetMatch.stadium!.id)!,
    reason: 'Sân bảo trì dài hạn trong kiểm thử E2E',
  });
  expect(discRes.status).toBe(200);
  await masterApi.context.close();

  await officerPage.reload();
  await officerPage.getByRole('button', { name: 'Lịch chính thức', exact: true }).click();
  const refreshedTable = officerPage.getByRole('table', { name: 'Lịch chính thức' });
  await refreshedTable.getByRole('checkbox', { name: `Chọn ${targetRowLabel}` }).click();
  await expect(officerPage.getByRole('button', { name: 'Đề nghị hoãn 1 trận' })).toBeDisabled();
  await officerPage.getByRole('button', { name: 'Đề nghị xếp lịch lại 1 trận' }).click();

  await expect(
    officerPage.getByRole('heading', { name: 'Đề nghị xếp lịch lại mới' }),
  ).toBeVisible();
  const returnTable = officerPage.getByRole('table', { name: 'Toàn bộ nhóm điều chỉnh' });
  await expect(returnTable).toContainText('Đã hoãn · Chưa xác định lịch mới');
  await expect(returnTable).toContainText(`Lịch cũ trước khi hoãn: ${targetKickoffHcm}`);

  await officerPage
    .getByRole('textbox', { name: 'Lý do điều chỉnh' })
    .fill('Xếp lịch đá bù vào giữa tháng 2');
  const timeInput = officerPage.getByLabel(`Giờ đề xuất · ${targetRowLabel}`);
  await expect(timeInput).toHaveValue('');
  await timeInput.fill(returnKickoffHcm);
  await timeInput.press('Tab');

  await selectOption(
    officerPage,
    `Sân đề xuất · ${targetRowLabel}`,
    `${targetMatch.stadium!.code} · ${targetMatch.stadium!.name} (Ngừng sử dụng)`,
  );
  await officerPage.getByRole('button', { name: 'Lưu bản nháp' }).click();
  await expect(officerPage.getByRole('heading', { name: 'Bản nháp · Phiên bản 1' })).toBeVisible();

  await officerPage.getByRole('button', { name: 'Kiểm tra toàn bộ bản đã lưu' }).click();
  await expect(officerPage.getByText('Sân đã ngừng sử dụng cho phân bổ mới.')).toBeVisible();
  await maybeCapture(officerPage, 'return-discontinued-error-1366', browserChannel);

  await officerPage.getByRole('button', { name: 'Nộp xét duyệt' }).click();
  const blockedSubmit = officerPage.getByRole('dialog', { name: 'Nộp đề nghị điều chỉnh?' });
  await expect(
    blockedSubmit.getByRole('button', { name: 'Xác nhận nộp xét duyệt' }),
  ).toBeDisabled();
  await blockedSubmit.getByRole('button', { name: 'Hủy' }).click();

  // 7. Switch to active available stadium, save, validate, submit, and approve return
  await selectOption(
    officerPage,
    `Sân đề xuất · ${targetRowLabel}`,
    `${returnStadium.code} · ${returnStadium.name}`,
  );
  await officerPage.getByRole('button', { name: 'Lưu bản nháp' }).click();
  await expect(officerPage.getByRole('button', { name: 'Nộp xét duyệt' })).toBeEnabled();
  await officerPage.getByRole('button', { name: 'Nộp xét duyệt' }).click();
  const submitReturn = officerPage.getByRole('dialog', { name: 'Nộp đề nghị điều chỉnh?' });
  const confirmReturnSubmit = submitReturn.getByRole('button', { name: 'Xác nhận nộp xét duyệt' });
  await expect(confirmReturnSubmit).toBeEnabled();
  await confirmReturnSubmit.click();
  await expect(officerPage.getByRole('heading', { name: 'Chờ duyệt · Phiên bản 1' })).toBeVisible();

  // Responsive overflow & visual captures on desktop/tablet/mobile
  for (const vp of [
    { width: 1600, height: 1000 },
    { width: 768, height: 1024 },
    { width: 360, height: 800 },
  ]) {
    await officerPage.setViewportSize(vp);
    const fits = await officerPage.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    );
    expect(fits).toBe(true);
    await maybeCapture(officerPage, `return-pending-${vp.width}`, browserChannel);
  }
  await officerPage.setViewportSize({ width: 1366, height: 768 });

  // Manager approves valid return
  await managerPage.reload();
  await managerPage.getByRole('button', { name: 'Đề nghị điều chỉnh', exact: true }).click();
  await managerPage
    .getByRole('navigation', { name: 'Đề nghị điều chỉnh' })
    .getByRole('button', { name: /Chờ duyệt/ })
    .first()
    .click();
  await expect(managerPage.getByRole('heading', { name: 'Chờ duyệt · Phiên bản 1' })).toBeVisible();
  await managerPage.getByRole('button', { name: 'Phê duyệt toàn bộ nhóm' }).click();
  const returnApproveDialog = managerPage.getByRole('dialog', { name: 'Phê duyệt toàn bộ nhóm?' });
  await expect(
    returnApproveDialog.getByText(
      /Xếp lịch lại toàn bộ nhóm trận đã hoãn về trạng thái Chưa bắt đầu/,
    ),
  ).toBeVisible();
  const confirmReturnApprove = returnApproveDialog.getByRole('button', {
    name: 'Xác nhận phê duyệt',
  });
  await expect(confirmReturnApprove).toBeEnabled();
  await confirmReturnApprove.click();
  await expect(managerPage.getByRole('heading', { name: 'Đã duyệt · Phiên bản 1' })).toBeVisible();

  // Official schedule restores NOT_STARTED with new time and returnStadium
  await managerPage.getByRole('button', { name: 'Lịch chính thức', exact: true }).click();
  const restoredRow = managerPage
    .getByRole('table', { name: 'Lịch chính thức' })
    .locator('tbody tr')
    .first();
  await expect(restoredRow).toContainText('Chưa bắt đầu');
  await expect(restoredRow).toContainText(returnKickoffHcm);
  await expect(restoredRow).toContainText(`${returnStadium.code} · ${returnStadium.name}`);

  // Public projection reflects restored NOT_STARTED match with same identity and zero internal fields
  const dbRestored = new DatabaseService(dbUrl);
  try {
    const restoredPublic = await readPublicSeasonSchedule(dbRestored.client, season.id);
    const m = restoredPublic.find((row) => row.id === targetMatch.id)!;
    expect(m.roundNumber).toBe(targetMatch.roundNumber);
    expect(m.homeClub.id).toBe(targetMatch.homeClub.id);
    expect(m.awayClub.id).toBe(targetMatch.awayClub.id);
    expect(m.state).toBe('NOT_STARTED');
    expect(m.scheduledAt).toBe(returnKickoffIso);
    expect(m.stadium).toEqual(returnStadium);
    expect(m.scheduleStatusText).toBeNull();
    expect(m.previousSchedule).toBeNull();
    expect(JSON.stringify(restoredPublic)).not.toContain('Xếp lịch đá bù vào giữa tháng 2');
  } finally {
    await dbRestored.close();
  }

  await officerCtx.close();
  await managerCtx.close();
});
