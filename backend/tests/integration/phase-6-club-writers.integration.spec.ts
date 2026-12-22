import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import request from 'supertest';
import { SESSION_COOKIE } from '../../src/identity-access/csrf.service';
import { phase3Workflows } from '../fixtures/phase-3-workflows';
import { createAuthorizedTestImage, setupPhase3HttpFixture } from './phase-3-fixtures';
import { lookupSuite } from './phase-6-integration-fixture';

type LockTable = 'club_application' | 'player_registration' | 'media_asset' | 'season' | 'club';
type LockMode = 'UPDATE' | 'SHARE';

// Hold a lower-level row lock in a blocker connection. Each real production writer must
// acquire its canonical higher-order lock (Season or Club) before blocking on that row,
// and the competing public GET must wait on that writer's canonical lock.
async function waitForLock(pool: Pool, blocker: number, table: LockTable, mode: LockMode) {
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    const { rows } = await pool.query<{ pid: number }>(
      `SELECT pid FROM pg_stat_activity
 WHERE datname=current_database() AND $1=ANY(pg_blocking_pids(pid)) AND query LIKE $2`,
      [blocker, '%FROM "' + table + '"%FOR ' + mode + '%'],
    );
    if (rows.length === 1) return rows[0].pid;
    await new Promise((resolve) => setTimeout(resolve, 15));
  }
  throw new Error(`Missing PostgreSQL lock wait on ${table} FOR ${mode}`);
}

async function runSerializedRace<W, R>(
  pool: Pool,
  blockerTable: LockTable,
  blockerId: string,
  startWriter: () => Promise<W>,
  writerWaitsOn: { table: LockTable; mode: LockMode },
  startReader: () => Promise<R>,
  readerWaitsOn: { table: LockTable; mode: LockMode },
): Promise<{ writer: W; reader: R }> {
  const blocker = await pool.connect();
  let writerPromise: Promise<W> | undefined;
  let readerPromise: Promise<R> | undefined;
  let writerPid: number | undefined;
  try {
    await blocker.query('BEGIN');
    const pid = (await blocker.query<{ pid: number }>('SELECT pg_backend_pid() AS pid')).rows[0]
      .pid;
    await blocker.query(`SELECT id FROM "${blockerTable}" WHERE id=$1 FOR SHARE`, [blockerId]);
    writerPromise = startWriter();
    writerPid = await waitForLock(pool, pid, writerWaitsOn.table, writerWaitsOn.mode);
    readerPromise = startReader();
    await waitForLock(pool, writerPid, readerWaitsOn.table, readerWaitsOn.mode);
  } finally {
    await blocker.query('ROLLBACK');
    blocker.release();
    await Promise.allSettled([writerPromise, readerPromise]);
  }
  return {
    writer: await writerPromise!,
    reader: await readerPromise!,
  };
}

lookupSuite('US3 public club detail during real production writers', () => {
  const f = setupPhase3HttpFixture('2026-08-19T12:00:00.000Z');
  const workflows = phase3Workflows(f);
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  afterAll(async () => {
    await pool.end();
  });

  function uploadClubLogo(
    auth: { token: string; csrfToken: string },
    clubId: string,
    expectedRevision: string,
    image: Buffer,
  ) {
    return request(f.app.getHttpServer())
      .post(`/api/v1/clubs/${clubId}/logo`)
      .set('Cookie', `${SESSION_COOKIE}=${auth.token}`)
      .set('Origin', f.origin)
      .set('X-CSRF-Token', auth.csrfToken)
      .field('expectedRevision', expectedRevision)
      .attach('file', image, {
        filename: 'logo.png',
        contentType: 'image/png',
      });
  }

  it('serializes club approval, D100 correction, registration validation, and club logo writes with public detail reads', async () => {
    const seasonId = f.seasons[0].id;
    const rule = await workflows.rule(seasonId);
    expect(rule.approved.status).toBe(200);

    const officer = await f.authenticate(f.staff.registrationOfficerA);
    const manager = await f.authenticate(f.staff.seasonManagerA);
    const stadiumManager = await f.authenticate(f.staff.stadiumMasterGrantee);
    const suffix = randomUUID().slice(0, 6).toUpperCase();
    const clubName = `Câu lạc bộ ${suffix}`;
    const clubAbbreviation = suffix;
    const stadium1Name = `Sân nhà ${suffix}`;
    const stadium2Name = `Sân mới ${suffix}`;

    const player = await workflows.player(suffix);
    const club = (
      await f
        .apiRequest(manager, 'post', '/clubs', {
          code: `C_${suffix}`,
          name: clubName,
          abbreviation: clubAbbreviation,
        })
        .expect(201)
    ).body.data as { id: string; revision: string };
    const stadium1 = (
      await f
        .apiRequest(stadiumManager, 'post', '/stadiums', {
          code: `S1_${suffix}`,
          name: stadium1Name,
          location: 'London',
        })
        .expect(201)
    ).body.data as { id: string };
    const stadium2 = (
      await f
        .apiRequest(stadiumManager, 'post', '/stadiums', {
          code: `S2_${suffix}`,
          name: stadium2Name,
          location: 'London',
        })
        .expect(201)
    ).body.data as { id: string };

    const readClub = () =>
      request(f.app.getHttpServer()).get(`/api/v1/public/seasons/${seasonId}/clubs/${club.id}`);

    // 1. Club application approval (ClubApplicationsService)
    const draft = (
      await f
        .apiRequest(officer, 'post', `/seasons/${seasonId}/club-applications`, {
          clubId: club.id,
          homeStadiumId: stadium1.id,
          coachName: 'HLV Ban Đầu',
          representativeName: 'Đại diện',
          representativePhone: '0901234567',
          contactAddress: '10 London Road',
          proposedPlayers: [{ playerId: player.id, shirtNumber: 9 }],
        })
        .expect(201)
    ).body.data as { caseId: string; versionId: string; revision: string };
    const received = (
      await f
        .apiRequest(officer, 'post', `/club-applications/${draft.caseId}/receive`, {
          versionId: draft.versionId,
          expectedRevision: draft.revision,
        })
        .expect(200)
    ).body.data as { revision: string };
    const submitted = (
      await f
        .apiRequest(officer, 'post', `/club-applications/${draft.caseId}/submit`, {
          versionId: draft.versionId,
          expectedRevision: received.revision,
        })
        .expect(200)
    ).body.data as { revision: string };

    await readClub().expect(404);

    const approvalRace = await runSerializedRace(
      pool,
      'club_application',
      draft.caseId,
      () =>
        f
          .apiRequest(
            manager,
            'post',
            `/club-applications/${draft.caseId}/approve`,
            {
              versionId: draft.versionId,
              expectedRevision: submitted.revision,
              reason: 'Phê duyệt hồ sơ CLB tham gia mùa giải.',
            },
            randomUUID(),
          )
          .then((r) => r),
      { table: 'club_application', mode: 'UPDATE' },
      () => readClub().then((r) => r),
      { table: 'season', mode: 'SHARE' },
    );
    expect(approvalRace.writer.status).toBe(200);
    expect(approvalRace.reader.status).toBe(200);
    expect(approvalRace.reader.body.data).toEqual({
      id: club.id,
      name: clubName,
      abbreviation: clubAbbreviation,
      coach: 'HLV Ban Đầu',
      homeGround: { id: stadium1.id, name: stadium1Name },
      seasonalRegisteredPlayerCount: 0,
      logo: null,
    });
    expect((await readClub().expect(200)).body.data).toEqual(approvalRace.reader.body.data);

    // 2. D100 descriptive club correction approval (ClubApplicationCorrectionsService)
    const corrDraft = (
      await f
        .apiRequest(officer, 'post', `/club-applications/${draft.caseId}/corrections`, {
          baseAcceptedVersionId: draft.versionId,
          correctionKind: 'ORIGINAL_RECORDING_ERROR',
          coachName: 'HLV Đính Chính',
          homeStadiumId: stadium2.id,
          correctionReason: 'Cập nhật HLV trưởng và sân nhà đăng ký.',
          correctionEvidence: 'Công văn đính chính thông tin mô tả BM1.',
          affectedReferences: [
            {
              kind: 'SCHEDULED_MATCH',
              referenceId: null,
              note: 'Rà soát sân nhà nếu có lịch thi đấu.',
            },
          ],
        })
        .expect(201)
    ).body.data as { versionId: string; revision: string };
    const corrSubmitted = (
      await f
        .apiRequest(
          officer,
          'post',
          `/club-applications/${draft.caseId}/corrections/${corrDraft.versionId}/submit`,
          {
            expectedRevision: corrDraft.revision,
          },
        )
        .expect(200)
    ).body.data as { revision: string };

    // Pending correction must leave public detail untouched
    expect((await readClub().expect(200)).body.data.coach).toBe('HLV Ban Đầu');

    const correctionRace = await runSerializedRace(
      pool,
      'club_application',
      draft.caseId,
      () =>
        f
          .apiRequest(
            manager,
            'post',
            `/club-applications/${draft.caseId}/corrections/${corrDraft.versionId}/approve`,
            {
              expectedRevision: corrSubmitted.revision,
              baseAcceptedVersionId: draft.versionId,
              reason: 'Phê duyệt đính chính D100.',
            },
            randomUUID(),
          )
          .then((r) => r),
      { table: 'club_application', mode: 'UPDATE' },
      () => readClub().then((r) => r),
      { table: 'season', mode: 'SHARE' },
    );
    expect(correctionRace.writer.status).toBe(200);
    expect(correctionRace.reader.status).toBe(200);
    expect(correctionRace.reader.body.data).toMatchObject({
      id: club.id,
      coach: 'HLV Đính Chính',
      homeGround: { id: stadium2.id, name: stadium2Name },
      seasonalRegisteredPlayerCount: 0,
      logo: null,
    });
    expect((await readClub().expect(200)).body.data).toEqual(correctionRace.reader.body.data);

    // 3. Player registration validation (PlayerRegistrationsService)
    const reg = await workflows.registration(
      seasonId,
      club.id,
      player.id,
      { playingStart: '2026-08-20T10:00:00.000Z' },
      false,
    );
    expect((await readClub().expect(200)).body.data.seasonalRegisteredPlayerCount).toBe(0);

    const registrationRace = await runSerializedRace(
      pool,
      'player_registration',
      reg.caseId,
      () =>
        f
          .apiRequest(
            officer,
            'post',
            `/player-registrations/${reg.caseId}/confirm-valid`,
            {
              versionId: reg.versionId,
              expectedRevision: reg.revision,
              reason: 'Xác nhận đăng ký đủ điều kiện.',
            },
            randomUUID(),
          )
          .then((r) => r),
      { table: 'player_registration', mode: 'UPDATE' },
      () => readClub().then((r) => r),
      { table: 'season', mode: 'SHARE' },
    );
    expect(registrationRace.writer.status).toBe(200);
    expect(registrationRace.reader.status).toBe(200);
    expect(registrationRace.reader.body.data.seasonalRegisteredPlayerCount).toBe(1);
    expect((await readClub().expect(200)).body.data.seasonalRegisteredPlayerCount).toBe(1);

    // 4. Club logo replacement (MediaService.upload)
    const logo1Upload = await uploadClubLogo(
      manager,
      club.id,
      club.revision,
      await createAuthorizedTestImage('png', 160, 160, { r: 20, g: 80, b: 180, alpha: 1 }),
    ).expect(200);
    const logo1Id = logo1Upload.body.data.mediaAssetId as string;
    const revAfterLogo1 = logo1Upload.body.data.revision as string;
    expect((await readClub().expect(200)).body.data.logo).toEqual({
      id: logo1Id,
      seasonId,
      url: `/api/v1/public/seasons/${seasonId}/media/${logo1Id}`,
      width: 160,
      height: 160,
    });

    const logo2Bytes = await createAuthorizedTestImage('png', 128, 128, {
      r: 200,
      g: 40,
      b: 60,
      alpha: 1,
    });
    const replaceRace = await runSerializedRace(
      pool,
      'media_asset',
      logo1Id,
      () => uploadClubLogo(manager, club.id, revAfterLogo1, logo2Bytes).then((r) => r),
      { table: 'media_asset', mode: 'UPDATE' },
      () => readClub().then((r) => r),
      { table: 'club', mode: 'SHARE' },
    );
    expect(replaceRace.writer.status).toBe(200);
    const logo2Id = replaceRace.writer.body.data.mediaAssetId as string;
    const revAfterLogo2 = replaceRace.writer.body.data.revision as string;
    expect(logo2Id).not.toBe(logo1Id);
    expect(replaceRace.reader.status).toBe(200);
    expect(replaceRace.reader.body.data.logo).toEqual({
      id: logo2Id,
      seasonId,
      url: `/api/v1/public/seasons/${seasonId}/media/${logo2Id}`,
      width: 128,
      height: 128,
    });
    expect((await readClub().expect(200)).body.data.logo).toEqual(
      replaceRace.reader.body.data.logo,
    );

    // 5. Club logo removal (MediaService.remove)
    const removeRace = await runSerializedRace(
      pool,
      'media_asset',
      logo2Id,
      () =>
        f
          .apiRequest(manager, 'post', `/clubs/${club.id}/logo/remove`, {
            expectedRevision: revAfterLogo2,
            mediaAssetId: logo2Id,
          })
          .then((r) => r),
      { table: 'media_asset', mode: 'UPDATE' },
      () => readClub().then((r) => r),
      { table: 'club', mode: 'SHARE' },
    );
    expect(removeRace.writer.status).toBe(200);
    expect(removeRace.reader.status).toBe(200);
    expect(removeRace.reader.body.data.logo).toBeNull();
    expect((await readClub().expect(200)).body.data.logo).toBeNull();
  }, 90000);
});
