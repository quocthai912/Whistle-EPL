import { randomUUID } from 'node:crypto';
import { expect, test, type Browser } from '@playwright/test';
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

function formatHcmDateTimeInput(date: Date): string {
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
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`;
}

test('real upstream BM1 and D100 ground corrections through initial approval, adjustment and history (T036)', async ({
  browser,
}) => {
  test.setTimeout(180_000);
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
  const suffix = randomUUID().slice(0, 6).toUpperCase();

  const masterApi = await loginApi(browser, baseURL, masterOwner);
  const regAuthorApi = await loginApi(browser, baseURL, regAuthor);
  const regOfficerApi = await loginApi(browser, baseURL, regOfficer);
  const officerApi = await loginApi(browser, baseURL, officer);
  const managerApi = await loginApi(browser, baseURL, manager);

  let club1Id = '';
  let club1CaseId = '';
  let club1PreD100VersionId = '';
  let preD100StadiumName = '';
  let postD100Stadium: { id: string; code: string; name: string };
  let initVerId = '';

  try {
    // 1. Real UC06 regulation creation, submission, and independent approval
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
      { expectedRevision: regCreated.body.data.revision, reason: 'Quy định T036 E2E.' },
    );
    expect(regSub.status).toBe(200);
    const regApp = await managerApi.post(
      `/api/v1/regulation-versions/${regCreated.body.data.id}/approve`,
      {
        expectedRevision: regSub.body.data.revision,
        submittedVersionId: regCreated.body.data.id,
        expectedCurrentVersionId: null,
        reason: 'Phê duyệt quy định T036 E2E.',
      },
      randomUUID(),
    );
    expect(regApp.status).toBe(200);

    // 2. Real 4 clubs, stadiums, players, and approved BM1 applications
    const clubIds: string[] = [];
    let club1V1Id = '';
    for (let i = 1; i <= 4; i++) {
      const clubRes = await masterApi.post('/api/v1/clubs', {
        code: `T36C_${suffix}_${i}`,
        name: `CLB T36 ${suffix} ${i}`,
        abbreviation: `T${i}${suffix.slice(0, 2)}`,
      });
      expect(clubRes.status).toBe(201);
      const stadiumRes = await masterApi.post('/api/v1/stadiums', {
        code: `T36S_${suffix}_${i}`,
        name: `Sân Gốc ${suffix} ${i}`,
        location: 'London',
      });
      expect(stadiumRes.status).toBe(201);
      const playerRes = await masterApi.post('/api/v1/players', {
        code: `T36P_${suffix}_${i}`,
        fullName: `Cầu thủ T36 ${suffix} ${i}`,
        birthDate: '2000-05-05',
        nationalityCode: 'ENG',
        positionCode: 'CM',
      });
      expect(playerRes.status).toBe(201);
      const bm1Draft = await regOfficerApi.post(`/api/v1/seasons/${season.id}/club-applications`, {
        clubId: clubRes.body.data.id,
        homeStadiumId: stadiumRes.body.data.id,
        coachName: `HLV ${i}`,
        representativeName: `Đại diện ${i}`,
        representativePhone: '0901234567',
        contactAddress: '10 London Road',
        proposedPlayers: [{ playerId: playerRes.body.data.id, shirtNumber: 9 }],
      });
      expect(bm1Draft.status).toBe(201);
      const caseId = bm1Draft.body.data.caseId as string;
      const versionId = bm1Draft.body.data.versionId as string;
      let rev = bm1Draft.body.data.revision as string;
      for (const action of ['receive', 'submit', 'approve'] as const) {
        const res = await (action === 'approve' ? managerApi : regOfficerApi).post(
          `/api/v1/club-applications/${caseId}/${action}`,
          { versionId, expectedRevision: rev, reason: 'Hồ sơ BM1 hợp lệ.' },
          action === 'approve' ? randomUUID() : undefined,
        );
        expect(res.status).toBe(200);
        rev = res.body.data.revision as string;
      }
      clubIds.push(clubRes.body.data.id as string);
      if (i === 1) {
        club1Id = clubRes.body.data.id as string;
        club1CaseId = caseId;
        club1V1Id = versionId;
      }
    }

    // 3. Real D100 correction BEFORE initial schedule creation: Club 1 moves to preD100Stadium
    preD100StadiumName = `Sân D100 Trước ${suffix}`;
    const preStadiumRes = await masterApi.post('/api/v1/stadiums', {
      code: `T36PRE_${suffix}`,
      name: preD100StadiumName,
      location: 'Manchester',
    });
    expect(preStadiumRes.status).toBe(201);

    const postD100Code = `T36POST_${suffix}`;
    const postD100Name = `Sân D100 Sau ${suffix}`;
    const postStadiumRes = await masterApi.post('/api/v1/stadiums', {
      code: postD100Code,
      name: postD100Name,
      location: 'Liverpool',
    });
    expect(postStadiumRes.status).toBe(201);
    postD100Stadium = {
      id: postStadiumRes.body.data.id as string,
      code: postD100Code,
      name: postD100Name,
    };

    const preCorrDraft = await regOfficerApi.post(
      `/api/v1/club-applications/${club1CaseId}/corrections`,
      {
        baseAcceptedVersionId: club1V1Id,
        correctionKind: 'ORIGINAL_RECORDING_ERROR',
        homeStadiumId: preStadiumRes.body.data.id,
        correctionReason: 'Đính chính sân nhà trước khi tạo lịch thi đấu.',
        correctionEvidence: 'Công văn đính chính BM1 trước lập lịch.',
        affectedReferences: [
          { kind: 'SCHEDULED_MATCH', referenceId: null, note: 'Áp dụng cho lịch sắp tạo.' },
        ],
      },
    );
    expect(preCorrDraft.status).toBe(201);
    club1PreD100VersionId = preCorrDraft.body.data.versionId as string;
    const preCorrSub = await regOfficerApi.post(
      `/api/v1/club-applications/${club1CaseId}/corrections/${club1PreD100VersionId}/submit`,
      {
        expectedRevision: preCorrDraft.body.data.revision,
      },
    );
    expect(preCorrSub.status).toBe(200);
    const preCorrApp = await managerApi.post(
      `/api/v1/club-applications/${club1CaseId}/corrections/${club1PreD100VersionId}/approve`,
      {
        expectedRevision: preCorrSub.body.data.revision,
        baseAcceptedVersionId: club1V1Id,
        reason: 'Phê duyệt đính chính D100 trước lập lịch.',
      },
      randomUUID(),
    );
    expect(preCorrApp.status).toBe(200);

    // 4. Generate initial 12-fixture schedule draft and allocate all kickoffs via API, then submit
    const createdInit = await officerApi.post(`/api/v1/seasons/${season.id}/schedule-versions`, {
      selectedClubIds: clubIds,
    });
    expect(createdInit.status).toBe(201);
    initVerId = createdInit.body.data.id as string;
    const itemsRes = await officerApi.get(
      `/api/v1/schedule-versions/${initVerId}/items?pageSize=100`,
    );
    expect(itemsRes.status).toBe(200);
    const draftItems = itemsRes.body.data as { id: string; roundNumber: number }[];
    expect(draftItems).toHaveLength(12);
    const patchedInit = await officerApi.patch(`/api/v1/schedule-versions/${initVerId}`, {
      expectedRevision: createdInit.body.data.revision,
      items: draftItems.map((item, idx) => ({
        itemId: item.id,
        scheduledAt: new Date(baseUtcDay + (12 + idx) * 86_400_000 + 13 * 3_600_000).toISOString(),
      })),
    });
    expect(patchedInit.status).toBe(200);
    const subInit = await officerApi.post(`/api/v1/schedule-versions/${initVerId}/submit`, {
      expectedRevision: patchedInit.body.data.revision,
    });
    expect(subInit.status).toBe(200);
  } finally {
    await regAuthorApi.context.close();
    await officerApi.context.close();
  }

  // 5. Real browser: Season Manager reviews & approves initial schedule in UI
  const managerCtx = await browser.newContext({ baseURL });
  const managerPage = await managerCtx.newPage();
  await managerPage.setViewportSize({ width: 1366, height: 768 });
  await login(managerPage, manager);
  await managerPage.goto(`/workspace/seasons/${season.id}/schedules`);
  await expect(managerPage.getByText(preD100StadiumName).first()).toBeVisible();
  await managerPage.getByRole('button', { name: 'Duyệt và công bố' }).click();
  const approveInitDialog = managerPage.getByRole('dialog');
  await approveInitDialog.getByRole('button', { name: 'Duyệt và công bố' }).click();
  await expect(
    managerPage.getByRole('button', { name: 'Lịch chính thức', exact: true }),
  ).toBeVisible();
  await managerPage.getByRole('button', { name: 'Lịch chính thức', exact: true }).click();
  const officialTable = managerPage.getByRole('table', { name: 'Lịch chính thức' });
  await expect(officialTable).toBeVisible();
  await expect(officialTable.getByText(preD100StadiumName).first()).toBeVisible();

  // 6. Real D100 correction AFTER initial schedule approval: Club 1 changes home stadium to postD100Stadium
  try {
    const postCorrDraft = await regOfficerApi.post(
      `/api/v1/club-applications/${club1CaseId}/corrections`,
      {
        baseAcceptedVersionId: club1PreD100VersionId,
        correctionKind: 'ORIGINAL_RECORDING_ERROR',
        homeStadiumId: postD100Stadium.id,
        correctionReason: 'Đính chính sân nhà sau khi lịch thi đấu đã công bố.',
        correctionEvidence: 'Công văn đính chính BM1 sau công bố.',
        affectedReferences: [
          { kind: 'SCHEDULED_MATCH', referenceId: null, note: 'Cần đề xuất UC14 riêng.' },
        ],
      },
    );
    expect(postCorrDraft.status).toBe(201);
    const postCorrVerId = postCorrDraft.body.data.versionId as string;
    const postCorrSub = await regOfficerApi.post(
      `/api/v1/club-applications/${club1CaseId}/corrections/${postCorrVerId}/submit`,
      {
        expectedRevision: postCorrDraft.body.data.revision,
      },
    );
    expect(postCorrSub.status).toBe(200);
    const postCorrApp = await managerApi.post(
      `/api/v1/club-applications/${club1CaseId}/corrections/${postCorrVerId}/approve`,
      {
        expectedRevision: postCorrSub.body.data.revision,
        baseAcceptedVersionId: club1PreD100VersionId,
        reason: 'Phê duyệt đính chính D100 sau công bố.',
      },
      randomUUID(),
    );
    expect(postCorrApp.status).toBe(200);
  } finally {
    await regOfficerApi.context.close();
    await managerApi.context.close();
    await masterApi.context.close();
  }

  // Reload Official Schedule tab: existing approved Club 1 home matches MUST still show preD100StadiumName
  await managerPage.reload();
  await managerPage.getByRole('button', { name: 'Lịch chính thức', exact: true }).click();
  await expect(officialTable.getByText(preD100StadiumName).first()).toBeVisible();
  await expect(officialTable.getByText(postD100Stadium.name)).toHaveCount(0);

  // Pick a Club 1 home match from public projection
  const dbBeforeAdjust = new DatabaseService(dbUrl);
  let targetMatch: Awaited<ReturnType<typeof readPublicSeasonSchedule>>[number];
  try {
    const pub = await readPublicSeasonSchedule(dbBeforeAdjust.client, season.id);
    expect(pub).toHaveLength(12);
    targetMatch = pub.find((m) => m.homeClub.id === club1Id)!;
    expect(targetMatch).toBeDefined();
    expect(targetMatch.stadium?.name).toBe(preD100StadiumName);
  } finally {
    await dbBeforeAdjust.close();
  }

  // 7. Real browser: Scheduling Officer submits UC14 ALLOCATE adjustment moving targetMatch to postD100Stadium
  const officerCtx = await browser.newContext({ baseURL });
  const officerPage = await officerCtx.newPage();
  await officerPage.setViewportSize({ width: 1366, height: 768 });
  await login(officerPage, officer);
  await officerPage.goto(`/workspace/seasons/${season.id}/schedules`);
  await officerPage.getByRole('button', { name: 'Lịch chính thức', exact: true }).click();
  const officerOfficialTable = officerPage.getByRole('table', { name: 'Lịch chính thức' });
  const targetRowLabel = `Vòng ${targetMatch.roundNumber}: ${targetMatch.homeClub.name} – ${targetMatch.awayClub.name}`;
  await officerOfficialTable.getByRole('checkbox', { name: `Chọn ${targetRowLabel}` }).click();
  await officerPage.getByRole('button', { name: 'Đề nghị điều chỉnh 1 trận' }).click();

  const newKickoff = new Date(baseUtcDay + 40 * 86_400_000 + 13 * 3_600_000);
  await officerPage
    .getByLabel(`Giờ đề xuất · ${targetRowLabel}`)
    .fill(formatHcmDateTimeInput(newKickoff));
  const venueLabel = `Sân đề xuất · ${targetRowLabel}`;
  await expect(officerPage.getByRole('combobox', { name: venueLabel })).toBeEnabled();
  await selectOption(officerPage, venueLabel, `${postD100Stadium.code} · ${postD100Stadium.name}`);
  await officerPage
    .getByRole('textbox', { name: 'Lý do điều chỉnh' })
    .fill('Điều chỉnh sân nhà theo hồ sơ BM1 đã đính chính sau công bố.');
  await officerPage.getByRole('button', { name: 'Lưu bản nháp' }).click();
  await expect(officerPage.getByRole('heading', { name: 'Bản nháp · Phiên bản 1' })).toBeVisible();

  await officerPage.getByRole('button', { name: 'Nộp xét duyệt' }).click();
  const submitDialog = officerPage.getByRole('dialog');
  await submitDialog.getByRole('button', { name: 'Xác nhận nộp xét duyệt' }).click();
  await expect(officerPage.getByRole('heading', { name: 'Chờ duyệt · Phiên bản 1' })).toBeVisible();

  // 8. Independent Season Manager approves the UC14 adjustment in UI and verifies History & public projection
  await managerPage.getByRole('button', { name: 'Đề nghị điều chỉnh', exact: true }).click();
  await expect(managerPage.getByRole('heading', { name: 'Chờ duyệt · Phiên bản 1' })).toBeVisible();
  await managerPage.getByRole('button', { name: 'Phê duyệt toàn bộ nhóm' }).click();
  const approveAdjDialog = managerPage.getByRole('dialog');
  await approveAdjDialog.getByRole('button', { name: /Xác nhận phê duyệt/ }).click();
  await expect(managerPage.getByRole('heading', { name: 'Đã duyệt · Phiên bản 1' })).toBeVisible();

  await managerPage.getByRole('button', { name: 'Lịch sử thao tác', exact: true }).click();
  const adjHistory = managerPage.getByRole('region', { name: 'Lịch sử thao tác đề nghị' });
  await expect(adjHistory).toBeVisible();
  await expect(adjHistory.getByText('Phê duyệt điều chỉnh lịch')).toBeVisible();

  await managerPage.getByRole('button', { name: 'Lịch chính thức', exact: true }).click();
  await expect(officialTable.getByText(postD100Stadium.name).first()).toBeVisible();

  const dbFinal = new DatabaseService(dbUrl);
  try {
    const finalPub = await readPublicSeasonSchedule(dbFinal.client, season.id);
    const updated = finalPub.find((m) => m.id === targetMatch.id)!;
    expect(updated.stadium?.id).toBe(postD100Stadium.id);
    expect(updated.stadium?.name).toBe(postD100Stadium.name);
    expect(updated.scheduledAt).toBe(newKickoff.toISOString());
    expect('noPlayEvidence' in updated).toBe(false);
  } finally {
    await dbFinal.close();
    await officerCtx.close();
    await managerCtx.close();
  }
});
