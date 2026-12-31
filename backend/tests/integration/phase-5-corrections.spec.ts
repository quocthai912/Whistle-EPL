import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { setupPhase3HttpFixture, type Phase3AuthTokens } from './phase-3-fixtures';
import { preparePhase5Workflow } from '../fixtures/phase-5-workflow';
import { SeasonDependenciesService } from '../../src/season-regulations/season-dependencies.service';

async function waitForBlockedChain(observer: Pool, blockerPid: number, expected: number) {
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    const waited = await observer.query<{ blocked: number }>(
      `WITH RECURSIVE chain AS (
         SELECT $1::int AS pid
         UNION
         SELECT a.pid FROM pg_stat_activity a
         JOIN chain c ON c.pid = ANY(pg_blocking_pids(a.pid))
         WHERE a.datname = current_database()
       )
       SELECT (count(*) - 1)::int AS blocked FROM chain`,
      [blockerPid],
    );
    if (waited.rows[0].blocked >= expected) return;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error(`Expected ${expected} PostgreSQL sessions blocked by pid ${blockerPid}.`);
}

describe('US3 official result corrections through protected HTTP and independent PostgreSQL readers (T029)', () => {
  const f = setupPhase3HttpFixture('2026-08-21T12:00:00.000Z');
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  let season: Awaited<ReturnType<typeof preparePhase5Workflow>>;
  let officer: Phase3AuthTokens;
  let managerA: Phase3AuthTokens;
  let managerB: Phase3AuthTokens;
  let admin: Phase3AuthTokens;
  let ownGoalTypeId: string;

  beforeEach(async () => {
    f.clock.set(new Date('2026-08-21T12:00:00.000Z'));
    const sql = await pool.connect();
    try {
      season = await preparePhase5Workflow(
        sql,
        f.database,
        {
          officer: f.staff.registrationOfficerA,
          manager: f.staff.seasonManagerA,
          admin: f.staff.admin,
        },
        randomUUID().slice(0, 7).toUpperCase(),
      );
    } finally {
      sql.release();
    }
    await f.database.client.seasonRoleAssignment.create({
      data: {
        accountId: f.staff.seasonManagerB,
        seasonId: season.seasonId,
        roleCode: 'SEASON_MANAGER',
        grantedBy: f.staff.admin,
        grantedAt: await f.database.now(),
      },
    });
    const ownGoal = await f.database.client.goalType.findFirstOrThrow({
      where: { regulationVersionId: season.regulationId, isOwnGoal: true },
    });
    ownGoalTypeId = ownGoal.id;
    officer = await f.authenticate(f.staff.registrationOfficerA);
    managerA = await f.authenticate(f.staff.seasonManagerA);
    managerB = await f.authenticate(f.staff.seasonManagerB);
    admin = await f.authenticate(f.staff.admin);
  });

  afterAll(async () => {
    await pool.end();
  });

  async function confirmInitialTwoNil(matchIndex = 0) {
    const match = season.matches[matchIndex];
    const home = season.clubs.find((c) => c.clubId === match.home.clubId)!;
    const away = season.clubs.find((c) => c.clubId === match.away.clubId)!;
    const made = (
      await f
        .apiRequest(
          officer,
          'post',
          `/matches/${match.matchId}/report-versions`,
          { expectedMatchRevision: '1' },
          randomUUID(),
        )
        .expect(201)
    ).body.data;
    const path = `/match-report-versions/${made.id}`;
    await f
      .apiRequest(
        officer,
        'post',
        `/matches/${match.matchId}/progression/record-completed`,
        {
          reportVersionId: made.id,
          expectedReportRevision: '1',
          expectedMatchRevision: '1',
          reviewedScheduleRevisionId: match.revisionId,
          actualKickoff: '2026-08-20T10:00:00Z',
          actualEnd: '2026-08-20T12:00:00Z',
        },
        randomUUID(),
      )
      .expect(200);
    const initialSaveKey = randomUUID();
    const initialSaveBody = {
      expectedRevision: '2',
      expectedCaseRevision: '2',
      content: {
        enteredHomeScore: 2,
        enteredAwayScore: 0,
        refereeName: 'Trọng tài ban đầu',
        originalReportReference: 'BM3-V1-2-0',
        signatureCrossChecked: true,
        appearances: [
          {
            playerId: home.playerId,
            clubId: home.clubId,
            registrationVersionId: home.registrationVersionId,
            matchPositionCode: 'GK',
          },
          {
            playerId: away.playerId,
            clubId: away.clubId,
            registrationVersionId: away.registrationVersionId,
            matchPositionCode: 'GK',
          },
        ],
        goals: [
          {
            appearancePlayerId: home.playerId,
            goalTypeId: season.goalType,
            mainMinute: 25,
            addedMinute: 0,
          },
          {
            appearancePlayerId: away.playerId,
            goalTypeId: ownGoalTypeId,
            mainMinute: 60,
            addedMinute: 0,
          },
        ],
      },
    };
    await f.apiRequest(officer, 'patch', path, initialSaveBody, initialSaveKey).expect(200);
    const draft = (await f.apiRequest(officer, 'get', path).expect(200)).body.data;
    const val = (
      await f
        .apiRequest(officer, 'post', `${path}/validate`, { expectedRevision: draft.revision })
        .expect(200)
    ).body.data;
    expect(val.blockingCount).toBe(0);
    await f
      .apiRequest(officer, 'post', `${path}/submit`, {
        expectedRevision: draft.revision,
        expectedCaseRevision: draft.expectedCaseRevision,
        expectedMatchRevision: draft.expectedMatchRevision,
        reviewedContentDigest: val.contentDigest,
        reviewedBasisDigest: val.basisDigest,
      })
      .expect(200);
    const pending = (await f.apiRequest(managerA, 'get', path).expect(200)).body.data;
    await f
      .apiRequest(
        managerA,
        'post',
        `${path}/confirm`,
        {
          expectedRevision: pending.revision,
          expectedCaseRevision: pending.expectedCaseRevision,
          expectedMatchRevision: pending.expectedMatchRevision,
          submittedVersionId: pending.id,
          reviewedContentDigest: pending.contentDigest,
          reviewedBasisDigest: pending.currentBasisDigest,
        },
        randomUUID(),
      )
      .expect(200);
    const summary = (
      await f.apiRequest(managerA, 'get', `/matches/${match.matchId}/report`).expect(200)
    ).body.data;
    return {
      match,
      home,
      away,
      v1Id: String(made.id),
      summary,
      initialSaveKey,
      initialSaveBody,
    };
  }

  async function readProjection(matchId: string) {
    const match = (
      await pool.query(
        `SELECT official_report_version_id::text AS official, revision::text, actual_kickoff, actual_end
         FROM match WHERE id=$1`,
        [matchId],
      )
    ).rows[0];
    const statsRev = (
      await pool.query('SELECT statistics_revision::text AS rev FROM season WHERE id=$1', [
        season.seasonId,
      ])
    ).rows[0].rev;
    const freeze = (
      await pool.query(
        'SELECT first_official_report_version_id::text AS report, ranking_regulation_version_id::text AS reg FROM season_result_freeze WHERE season_id=$1',
        [season.seasonId],
      )
    ).rows[0];
    const clubs = (
      await pool.query(
        'SELECT club_id::text AS club, played, wins, draws, losses, goals_for, goals_against, goal_difference, points::text, source_revision::text FROM club_season_stats WHERE season_id=$1 ORDER BY club_id',
        [season.seasonId],
      )
    ).rows;
    const players = (
      await pool.query(
        'SELECT player_id::text AS player, goals, clean_sheets, source_revision::text FROM player_season_stats WHERE season_id=$1 ORDER BY player_id',
        [season.seasonId],
      )
    ).rows;
    return { match, statsRev, freeze, clubs, players };
  }

  it('keeps 2-0 official through correction draft/submit and replaces it with 1-1 only on independent approval while preserving first freeze', async () => {
    const { match, home, away, v1Id, summary } = await confirmInitialTwoNil();
    expect(summary.allowedActions).toContain('CREATE_CORRECTION');

    // Ordinary report creation and editing cannot bypass UC19 after official confirmation.
    await f
      .apiRequest(
        officer,
        'post',
        `/matches/${match.matchId}/report-versions`,
        { expectedMatchRevision: summary.match.revision },
        randomUUID(),
      )
      .expect(409);
    await f
      .apiRequest(
        officer,
        'patch',
        `/match-report-versions/${v1Id}`,
        {
          expectedRevision: '5',
          expectedCaseRevision: summary.reportCase.revision,
          content: { refereeName: 'Sửa trực tiếp' },
        },
        randomUUID(),
      )
      .expect(409);

    // Create UC19 correction draft over exact official baseline V1.
    const created = (
      await f
        .apiRequest(
          managerA,
          'post',
          `/matches/${match.matchId}/result-corrections`,
          {
            expectedMatchRevision: summary.match.revision,
            expectedCaseRevision: summary.reportCase.revision,
            baseOfficialReportVersionId: v1Id,
            correctionReason:
              'Đối chiếu biên bản gốc: bàn phút 60 là bàn thắng hợp lệ của đội khách',
          },
          randomUUID(),
        )
        .expect(201)
    ).body.data;
    const v2Id = String(created.id);
    const v2Detail = (
      await f.apiRequest(managerA, 'get', `/result-corrections/${v2Id}`).expect(200)
    ).body.data;
    expect(v2Detail).toMatchObject({
      id: v2Id,
      baseOfficialReportVersionId: v1Id,
      officialVersionId: v1Id,
      state: 'DRAFT',
      baseline: {
        id: v1Id,
        enteredHomeScore: 2,
        enteredAwayScore: 0,
      },
    });
    expect(v2Detail.allowedActions).toContain('SAVE');

    // Edit V2 to 1-1 via PATCH /result-corrections/:requestId.
    await f
      .apiRequest(
        managerA,
        'patch',
        `/result-corrections/${v2Id}`,
        {
          expectedRevision: v2Detail.revision,
          expectedCaseRevision: v2Detail.expectedCaseRevision,
          content: {
            enteredHomeScore: 1,
            enteredAwayScore: 1,
            goals: [
              {
                appearancePlayerId: home.playerId,
                goalTypeId: season.goalType,
                mainMinute: 25,
                addedMinute: 0,
              },
              {
                appearancePlayerId: away.playerId,
                goalTypeId: season.goalType,
                mainMinute: 60,
                addedMinute: 0,
              },
            ],
          },
        },
        randomUUID(),
      )
      .expect(200);

    const saved = (await f.apiRequest(managerA, 'get', `/result-corrections/${v2Id}`).expect(200))
      .body.data;
    const val = (
      await f
        .apiRequest(managerA, 'post', `/result-corrections/${v2Id}/validate`, {
          expectedRevision: saved.revision,
        })
        .expect(200)
    ).body.data;
    expect(val.blockingCount).toBe(0);

    // Submit V2.
    await f
      .apiRequest(managerA, 'post', `/result-corrections/${v2Id}/submit`, {
        expectedRevision: saved.revision,
        expectedCaseRevision: saved.expectedCaseRevision,
        expectedMatchRevision: saved.expectedMatchRevision,
        baseOfficialReportVersionId: v1Id,
        reviewedContentDigest: val.contentDigest,
        reviewedBasisDigest: val.basisDigest,
      })
      .expect(200);

    // While V2 is PENDING, V1 (2-0) MUST remain the sole effective official outcome and statistics!
    const whilePending = await readProjection(match.matchId);
    expect(whilePending.match.official).toBe(v1Id);
    expect(whilePending.statsRev).toBe('1');
    expect(whilePending.clubs.find((c) => c.club === home.clubId)).toMatchObject({
      played: 1,
      wins: 1,
      goals_for: 2,
      goals_against: 0,
      points: '3',
    });
    expect(whilePending.players.find((p) => p.player === home.playerId)).toMatchObject({
      goals: 1,
      clean_sheets: 1,
    });
    const listWhilePending = (
      await f.apiRequest(managerB, 'get', `/seasons/${season.seasonId}/result-matches`).expect(200)
    ).body.data;
    expect(listWhilePending.find((m: { id: string }) => m.id === match.matchId)).toMatchObject({
      officialVersionId: v1Id,
      pendingVersionId: v2Id,
      officialScore: { home: 2, away: 0 },
    });

    // Preparer cannot self-approve.
    const pendingForReview = (
      await f.apiRequest(managerB, 'get', `/result-corrections/${v2Id}`).expect(200)
    ).body.data;
    expect(pendingForReview.allowedActions).toEqual(
      expect.arrayContaining(['APPROVE', 'RETURN', 'REJECT']),
    );
    const approveBody = {
      expectedRevision: pendingForReview.revision,
      expectedCaseRevision: pendingForReview.expectedCaseRevision,
      expectedMatchRevision: pendingForReview.expectedMatchRevision,
      submittedVersionId: v2Id,
      baseOfficialReportVersionId: v1Id,
      reviewedContentDigest: pendingForReview.contentDigest,
      reviewedBasisDigest: pendingForReview.currentBasisDigest,
    };
    await f
      .apiRequest(
        managerA,
        'post',
        `/result-corrections/${v2Id}/approve`,
        approveBody,
        randomUUID(),
      )
      .expect(403);
    await f
      .apiRequest(
        managerB,
        'post',
        `/result-corrections/${v2Id}/approve`,
        { ...approveBody, baseOfficialReportVersionId: randomUUID() },
        randomUUID(),
      )
      .expect(409);

    // Independent managerB approves with receipt replay check.
    const approveKey = randomUUID();
    const approved = await f
      .apiRequest(managerB, 'post', `/result-corrections/${v2Id}/approve`, approveBody, approveKey)
      .expect(200);
    const replay = await f
      .apiRequest(managerB, 'post', `/result-corrections/${v2Id}/approve`, approveBody, approveKey)
      .expect(200);
    expect(replay.body.data).toEqual(approved.body.data);

    // Verify independent PostgreSQL reader: V2 official, 1-1 stats, first freeze STILL points to V1!
    const afterApproval = await readProjection(match.matchId);
    expect(afterApproval.match.official).toBe(v2Id);
    expect(afterApproval.statsRev).toBe('2');
    expect(afterApproval.freeze).toEqual({ report: v1Id, reg: season.regulationId });
    expect(afterApproval.clubs.find((c) => c.club === home.clubId)).toMatchObject({
      played: 1,
      wins: 0,
      draws: 1,
      losses: 0,
      goals_for: 1,
      goals_against: 1,
      goal_difference: 0,
      points: '1',
      source_revision: '2',
    });
    expect(afterApproval.clubs.find((c) => c.club === away.clubId)).toMatchObject({
      played: 1,
      wins: 0,
      draws: 1,
      losses: 0,
      goals_for: 1,
      goals_against: 1,
      goal_difference: 0,
      points: '1',
      source_revision: '2',
    });
    expect(afterApproval.players.find((p) => p.player === home.playerId)).toMatchObject({
      goals: 1,
      clean_sheets: 0,
      source_revision: '2',
    });
    expect(afterApproval.players.find((p) => p.player === away.playerId)).toMatchObject({
      goals: 1,
      clean_sheets: 0,
      source_revision: '2',
    });

    // Safe before/after history retains correction creation and approval with baseline and reason.
    const history = (
      await f.apiRequest(managerB, 'get', `/matches/${match.matchId}/result-history`).expect(200)
    ).body.data;
    const correctedHistory = history.find(
      (row: { actionCode: string }) => row.actionCode === 'OFFICIAL_RESULT_CORRECTED',
    );
    expect(correctedHistory).toMatchObject({
      before: { versionNumber: 1, homeScore: 2, awayScore: 0 },
      after: { versionNumber: 2, homeScore: 1, awayScore: 1 },
    });
    expect(history).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          actionCode: 'OFFICIAL_RESULT_CORRECTION_CREATED',
          reason: 'Đối chiếu biên bản gốc: bàn phút 60 là bàn thắng hợp lệ của đội khách',
          after: expect.objectContaining({
            reportVersionId: v2Id,
            baseOfficialReportVersionId: v1Id,
          }),
        }),
        expect.objectContaining({
          actionCode: 'OFFICIAL_RESULT_CORRECTED',
          reason: 'Đối chiếu biên bản gốc: bàn phút 60 là bàn thắng hợp lệ của đội khách',
          before: expect.objectContaining({
            reportVersionId: v2Id,
            baseOfficialReportVersionId: v1Id,
            statisticsRevision: '1',
          }),
          after: expect.objectContaining({
            reportVersionId: v2Id,
            baseOfficialReportVersionId: v1Id,
            statisticsRevision: '2',
          }),
        }),
      ]),
    );
  });

  it('enforces exact delegated correction preparation without ever granting approval, and rejects expired/revoked delegation or admin-only access', async () => {
    const { match, v1Id, summary } = await confirmInitialTwoNil();

    // Un-delegated officer and system administrator alone cannot create a correction.
    await f
      .apiRequest(
        officer,
        'post',
        `/matches/${match.matchId}/result-corrections`,
        {
          expectedMatchRevision: summary.match.revision,
          expectedCaseRevision: summary.reportCase.revision,
          baseOfficialReportVersionId: v1Id,
          correctionReason: 'Chưa có ủy quyền',
        },
        randomUUID(),
      )
      .expect(403);
    await f
      .apiRequest(
        admin,
        'post',
        `/matches/${match.matchId}/result-corrections`,
        {
          expectedMatchRevision: summary.match.revision,
          expectedCaseRevision: summary.reportCase.revision,
          baseOfficialReportVersionId: v1Id,
          correctionReason: 'Quản trị hệ thống không có quyền nghiệp vụ',
        },
        randomUUID(),
      )
      .expect(404);

    // Grant active PREPARE_OFFICIAL_RESULT_CORRECTION delegation to Results Officer.
    const delegationCase = await f.database.client.delegationCase.create({
      data: {
        seasonId: season.seasonId,
        proposerId: managerA.accountId,
        recipientId: officer.accountId,
      },
    });
    const delegationVersion = await f.database.client.delegationVersion.create({
      data: {
        caseId: delegationCase.id,
        versionNumber: 1,
        state: 'GRANTED',
        recipientId: officer.accountId,
        actionCode: 'PREPARE_OFFICIAL_RESULT_CORRECTION',
        reason: 'Ủy quyền soạn điều chỉnh kết quả chính thức',
        startMode: 'SCHEDULED',
        startsAt: new Date('2026-08-21T00:00:00Z'),
        endsAt: new Date('2026-08-21T12:00:30Z'),
        preparedBy: managerA.accountId,
        submittedAt: new Date('2026-08-21T00:00:00Z'),
        decidedBy: managerB.accountId,
        decidedAt: new Date('2026-08-21T00:00:00Z'),
      },
    });
    await f.database.client.delegationGrant.create({
      data: {
        approvedVersionId: delegationVersion.id,
        seasonId: season.seasonId,
        recipientId: officer.accountId,
        actionCode: 'PREPARE_OFFICIAL_RESULT_CORRECTION',
        startsAt: new Date('2026-08-21T00:00:00Z'),
        endsAt: new Date('2026-08-21T12:00:30Z'),
        grantedBy: managerB.accountId,
        grantedAt: new Date('2026-08-21T00:00:00Z'),
      },
    });

    // Delegated officer can create, edit, validate and submit correction.
    const created = (
      await f
        .apiRequest(
          officer,
          'post',
          `/matches/${match.matchId}/result-corrections`,
          {
            expectedMatchRevision: summary.match.revision,
            expectedCaseRevision: summary.reportCase.revision,
            baseOfficialReportVersionId: v1Id,
            correctionReason: 'Cán bộ được ủy quyền soạn đính chính trọng tài',
          },
          randomUUID(),
        )
        .expect(201)
    ).body.data;
    const v2Id = String(created.id);
    const detail = (await f.apiRequest(officer, 'get', `/result-corrections/${v2Id}`).expect(200))
      .body.data;
    expect(detail.allowedActions).toEqual(expect.arrayContaining(['SAVE', 'SUBMIT']));
    expect(detail.allowedActions).not.toContain('APPROVE');

    await f
      .apiRequest(
        officer,
        'patch',
        `/result-corrections/${v2Id}`,
        {
          expectedRevision: detail.revision,
          expectedCaseRevision: detail.expectedCaseRevision,
          content: { refereeName: 'Trọng tài đã hiệu đính' },
        },
        randomUUID(),
      )
      .expect(200);
    const saved = (await f.apiRequest(officer, 'get', `/result-corrections/${v2Id}`).expect(200))
      .body.data;
    const val = (
      await f
        .apiRequest(officer, 'post', `/result-corrections/${v2Id}/validate`, {
          expectedRevision: saved.revision,
        })
        .expect(200)
    ).body.data;
    await f
      .apiRequest(officer, 'post', `/result-corrections/${v2Id}/submit`, {
        expectedRevision: saved.revision,
        expectedCaseRevision: saved.expectedCaseRevision,
        expectedMatchRevision: saved.expectedMatchRevision,
        baseOfficialReportVersionId: v1Id,
        reviewedContentDigest: val.contentDigest,
        reviewedBasisDigest: val.basisDigest,
      })
      .expect(200);

    // Delegated officer can NEVER approve, return or reject.
    const pending = (await f.apiRequest(officer, 'get', `/result-corrections/${v2Id}`).expect(200))
      .body.data;
    expect(pending.allowedActions).toContain('WITHDRAW');
    expect(pending.allowedActions).not.toContain('APPROVE');
    expect(pending.allowedActions).not.toContain('RETURN');
    expect(pending.allowedActions).not.toContain('REJECT');
    await f
      .apiRequest(
        officer,
        'post',
        `/result-corrections/${v2Id}/approve`,
        {
          expectedRevision: pending.revision,
          expectedCaseRevision: pending.expectedCaseRevision,
          expectedMatchRevision: pending.expectedMatchRevision,
          submittedVersionId: v2Id,
          baseOfficialReportVersionId: v1Id,
          reviewedContentDigest: pending.contentDigest,
          reviewedBasisDigest: pending.currentBasisDigest,
        },
        randomUUID(),
      )
      .expect(403);

    // Expiring delegation at endsAt invalidates the pre-expiry session (401 PERMISSION_CHANGED)
    // and denies a freshly authenticated valid session at exact endsAt (403) without revocation.
    const expiryTime = new Date('2026-08-21T12:00:30.000Z');
    f.clock.set(expiryTime);
    await f
      .apiRequest(officer, 'post', `/result-corrections/${v2Id}/withdraw`, {
        expectedRevision: pending.revision,
        expectedCaseRevision: pending.expectedCaseRevision,
        submittedVersionId: v2Id,
        reason: 'Phiên cũ vượt ranh giới hết hạn ủy quyền',
      })
      .expect(401);
    const officerAtExpiry = await f.authenticate(f.staff.registrationOfficerA);
    await f
      .apiRequest(officerAtExpiry, 'post', `/result-corrections/${v2Id}/withdraw`, {
        expectedRevision: pending.revision,
        expectedCaseRevision: pending.expectedCaseRevision,
        submittedVersionId: v2Id,
        reason: 'Phiên hợp lệ thử rút đúng thời điểm hết hạn ủy quyền',
      })
      .expect(403);

    // Explicit revocation of an active grant also denies preparation/withdrawal (403).
    const delegationVersion2 = await f.database.client.delegationVersion.create({
      data: {
        caseId: delegationCase.id,
        versionNumber: 2,
        state: 'GRANTED',
        recipientId: officer.accountId,
        actionCode: 'PREPARE_OFFICIAL_RESULT_CORRECTION',
        reason: 'Ủy quyền đợt 2 để kiểm chứng thu hồi',
        startMode: 'SCHEDULED',
        startsAt: new Date('2026-08-21T12:00:30Z'),
        endsAt: new Date('2026-08-22T00:00:00Z'),
        preparedBy: managerA.accountId,
        submittedAt: new Date('2026-08-21T12:00:30Z'),
        decidedBy: managerB.accountId,
        decidedAt: new Date('2026-08-21T12:00:30Z'),
      },
    });
    const grant2 = await f.database.client.delegationGrant.create({
      data: {
        approvedVersionId: delegationVersion2.id,
        seasonId: season.seasonId,
        recipientId: officer.accountId,
        actionCode: 'PREPARE_OFFICIAL_RESULT_CORRECTION',
        startsAt: new Date('2026-08-21T12:00:30Z'),
        endsAt: new Date('2026-08-22T00:00:00Z'),
        grantedBy: managerB.accountId,
        grantedAt: new Date('2026-08-21T12:00:30Z'),
      },
    });
    await f.database.client.delegationGrant.update({
      where: { id: grant2.id },
      data: { revokedAt: await f.database.now() },
    });
    await f
      .apiRequest(officerAtExpiry, 'post', `/result-corrections/${v2Id}/withdraw`, {
        expectedRevision: pending.revision,
        expectedCaseRevision: pending.expectedCaseRevision,
        submittedVersionId: v2Id,
        reason: 'Thử rút sau khi bị thu hồi ủy quyền',
      })
      .expect(403);

    // Independent manager can still return; V1 remains official.
    await f
      .apiRequest(managerA, 'post', `/result-corrections/${v2Id}/return`, {
        expectedRevision: pending.revision,
        expectedCaseRevision: pending.expectedCaseRevision,
        submittedVersionId: v2Id,
        reason: 'Cần bổ sung căn cứ đối chiếu biên bản gốc',
      })
      .expect(200);
    expect((await readProjection(match.matchId)).match.official).toBe(v1Id);
  });

  it('preserves contributor ancestry through correction successor creation and excludes prior coeditors from approving', async () => {
    const { match, v1Id, summary } = await confirmInitialTwoNil();
    const created = (
      await f
        .apiRequest(
          managerA,
          'post',
          `/matches/${match.matchId}/result-corrections`,
          {
            expectedMatchRevision: summary.match.revision,
            expectedCaseRevision: summary.reportCase.revision,
            baseOfficialReportVersionId: v1Id,
            correctionReason: 'Lý do điều chỉnh ban đầu',
          },
          randomUUID(),
        )
        .expect(201)
    ).body.data;
    const v2Id = String(created.id);
    const v2 = (await f.apiRequest(managerA, 'get', `/result-corrections/${v2Id}`).expect(200)).body
      .data;
    // managerB co-edits V2 before submission, becoming an inherited contributor.
    await f
      .apiRequest(
        managerB,
        'patch',
        `/result-corrections/${v2Id}`,
        {
          expectedRevision: v2.revision,
          expectedCaseRevision: v2.expectedCaseRevision,
          content: { refereeName: 'Trọng tài có hai người sửa' },
        },
        randomUUID(),
      )
      .expect(200);
    const v2Saved = (await f.apiRequest(managerA, 'get', `/result-corrections/${v2Id}`).expect(200))
      .body.data;
    const val2 = (
      await f
        .apiRequest(managerA, 'post', `/result-corrections/${v2Id}/validate`, {
          expectedRevision: v2Saved.revision,
        })
        .expect(200)
    ).body.data;
    await f
      .apiRequest(managerA, 'post', `/result-corrections/${v2Id}/submit`, {
        expectedRevision: v2Saved.revision,
        expectedCaseRevision: v2Saved.expectedCaseRevision,
        expectedMatchRevision: v2Saved.expectedMatchRevision,
        baseOfficialReportVersionId: v1Id,
        reviewedContentDigest: val2.contentDigest,
        reviewedBasisDigest: val2.basisDigest,
      })
      .expect(200);
    const v2Pending = (
      await f.apiRequest(managerA, 'get', `/result-corrections/${v2Id}`).expect(200)
    ).body.data;
    // Originating preparer managerA withdraws V2.
    await f
      .apiRequest(managerA, 'post', `/result-corrections/${v2Id}/withdraw`, {
        expectedRevision: v2Pending.revision,
        expectedCaseRevision: v2Pending.expectedCaseRevision,
        submittedVersionId: v2Id,
        reason: 'Rút để bổ sung bản kế tiếp',
      })
      .expect(200);

    // Create successor V3 via POST /result-corrections/:v2/versions.
    const v2Withdrawn = (
      await f.apiRequest(managerA, 'get', `/result-corrections/${v2Id}`).expect(200)
    ).body.data;
    expect(v2Withdrawn.allowedActions).toContain('CREATE_CORRECTION_SUCCESSOR');
    const v3Created = (
      await f
        .apiRequest(
          managerA,
          'post',
          `/result-corrections/${v2Id}/versions`,
          {
            expectedCaseRevision: v2Withdrawn.expectedCaseRevision,
            predecessorVersionId: v2Id,
            baseOfficialReportVersionId: v1Id,
            correctionReason: 'Bản kế tiếp sau khi rút đề nghị điều chỉnh',
          },
          randomUUID(),
        )
        .expect(201)
    ).body.data;
    const v3Id = String(v3Created.id);
    const v3 = (await f.apiRequest(managerA, 'get', `/result-corrections/${v3Id}`).expect(200)).body
      .data;
    expect(v3.predecessorVersionId).toBe(v2Id);
    expect(v3.contributors.map((c: { id: string }) => c.id)).toEqual(
      expect.arrayContaining([managerA.accountId, managerB.accountId]),
    );
    const val3 = (
      await f
        .apiRequest(managerA, 'post', `/result-corrections/${v3Id}/validate`, {
          expectedRevision: v3.revision,
        })
        .expect(200)
    ).body.data;
    await f
      .apiRequest(managerA, 'post', `/result-corrections/${v3Id}/submit`, {
        expectedRevision: v3.revision,
        expectedCaseRevision: v3.expectedCaseRevision,
        expectedMatchRevision: v3.expectedMatchRevision,
        baseOfficialReportVersionId: v1Id,
        reviewedContentDigest: val3.contentDigest,
        reviewedBasisDigest: val3.basisDigest,
      })
      .expect(200);

    // Inherited contributor managerB is STILL excluded from approving V3!
    const v3Pending = (
      await f.apiRequest(managerB, 'get', `/result-corrections/${v3Id}`).expect(200)
    ).body.data;
    expect(v3Pending.allowedActions).not.toContain('APPROVE');
    await f
      .apiRequest(
        managerB,
        'post',
        `/result-corrections/${v3Id}/approve`,
        {
          expectedRevision: v3Pending.revision,
          expectedCaseRevision: v3Pending.expectedCaseRevision,
          expectedMatchRevision: v3Pending.expectedMatchRevision,
          submittedVersionId: v3Id,
          baseOfficialReportVersionId: v1Id,
          reviewedContentDigest: v3Pending.contentDigest,
          reviewedBasisDigest: v3Pending.currentBasisDigest,
        },
        randomUUID(),
      )
      .expect(403);
  });

  it('revalidates corrected kickoff across regulation catalog and registration boundaries without automatic remapping, and updates Match actual facts only on approval', async () => {
    const { match, home, away, v1Id, summary } = await confirmInitialTwoNil();
    // Create a second approved regulation effective at 2026-08-20T15:00:00Z with distinct goalTypeId.
    const boundary = new Date('2026-08-20T15:00:00.000Z');
    const reg1 = await f.database.client.regulationVersion.findUniqueOrThrow({
      where: { id: season.regulationId },
    });
    const reg2Id = randomUUID();
    const reg2GoalId = randomUUID();
    const reg2OwnGoalId = randomUUID();
    await f.database.client.regulationVersion.update({
      where: { id: reg1.id },
      data: { state: 'SUPERSEDED', activeUntil: boundary },
    });
    await f.database.client.regulationVersion.create({
      data: {
        id: reg2Id,
        seasonId: season.seasonId,
        caseId: reg1.caseId,
        versionNumber: 3,
        preparedBy: officer.accountId,
        state: 'DRAFT',
        effectiveMode: 'SCHEDULED',
        proposedEffectiveAt: boundary,
        squadLimit: reg1.squadLimit,
        nonHomegrownLimit: reg1.nonHomegrownLimit,
        homegrownSeasons: reg1.homegrownSeasons,
        homegrownMonths: reg1.homegrownMonths,
        homegrownAgeStart: reg1.homegrownAgeStart,
        homegrownAgeEnd: reg1.homegrownAgeEnd,
        u21Cutoff: reg1.u21Cutoff,
        clubCount: reg1.clubCount,
        formatCode: reg1.formatCode,
        legs: reg1.legs,
        plannedMinutes: reg1.plannedMinutes,
        preparationMinutes: reg1.preparationMinutes,
        releaseMinutes: reg1.releaseMinutes,
        winPoints: reg1.winPoints,
        drawPoints: reg1.drawPoints,
        lossPoints: reg1.lossPoints,
        qualificationCount: reg1.qualificationCount,
        relegationCount: reg1.relegationCount,
      },
    });
    await f.database.client.rankingPriority.createMany({
      data: [
        { versionId: reg2Id, position: 1, criterionCode: 'POINTS' },
        { versionId: reg2Id, position: 2, criterionCode: 'GOAL_DIFFERENCE' },
        { versionId: reg2Id, position: 3, criterionCode: 'GOALS_FOR' },
      ],
    });
    await f.database.client.goalType.createMany({
      data: [
        {
          id: reg2GoalId,
          regulationVersionId: reg2Id,
          code: 'A',
          name: 'Ordinary goal v2',
          isOwnGoal: false,
          enabled: true,
        },
        {
          id: reg2OwnGoalId,
          regulationVersionId: reg2Id,
          code: 'C',
          name: 'Own goal v2',
          isOwnGoal: true,
          enabled: true,
        },
      ],
    });
    await f.database.client.cardType.create({
      data: {
        regulationVersionId: reg2Id,
        code: 'Y',
        name: 'Yellow card v2',
        meaning: 'YELLOW',
        enabled: true,
      },
    });
    await f.database.client.registrationWindow.createMany({
      data: [
        {
          regulationVersionId: reg2Id,
          intakeKind: 'CLUB_APPLICATION',
          opensAt: new Date('2026-06-01T00:00:00Z'),
          closesAt: new Date('2026-07-31T00:00:00Z'),
        },
        {
          regulationVersionId: reg2Id,
          intakeKind: 'PLAYER_CHANGE',
          opensAt: new Date('2026-06-01T00:00:00Z'),
          closesAt: new Date('2026-07-31T00:00:00Z'),
        },
      ],
    });
    await f.database.client.regulationVersion.update({
      where: { id: reg2Id },
      data: {
        state: 'EFFECTIVE',
        submittedAt: new Date('2026-08-19T00:00:00Z'),
        approvedAt: new Date('2026-08-19T01:00:00Z'),
        decidedAt: new Date('2026-08-19T01:00:00Z'),
        decidedBy: managerA.accountId,
        decisionReason: 'Danh mục giai đoạn hai',
        activeFrom: boundary,
        activationProcessedAt: boundary,
      },
    });
    await f.database.client.season.update({
      where: { id: season.seasonId },
      data: { currentRegulationVersionId: reg2Id },
    });

    const created = (
      await f
        .apiRequest(
          managerA,
          'post',
          `/matches/${match.matchId}/result-corrections`,
          {
            expectedMatchRevision: summary.match.revision,
            expectedCaseRevision: summary.reportCase.revision,
            baseOfficialReportVersionId: v1Id,
            correctionReason: 'Đính chính giờ bắt đầu thực tế sang khung giờ 16:00 UTC',
          },
          randomUUID(),
        )
        .expect(201)
    ).body.data;
    const v2Id = String(created.id);
    const v2 = (await f.apiRequest(managerA, 'get', `/result-corrections/${v2Id}`).expect(200)).body
      .data;

    // Moving kickoff into reg2 while keeping reg1 goals MUST fail with 400 (no silent remapping/deletion).
    await f
      .apiRequest(
        managerA,
        'patch',
        `/result-corrections/${v2Id}`,
        {
          expectedRevision: v2.revision,
          expectedCaseRevision: v2.expectedCaseRevision,
          content: {
            actualKickoff: '2026-08-20T16:00:00Z',
            actualEnd: '2026-08-20T18:00:00Z',
          },
        },
        randomUUID(),
      )
      .expect(400);

    // Updating kickoff together with explicit reg2 goal types succeeds in Draft without mutating Match actual facts yet.
    await f
      .apiRequest(
        managerA,
        'patch',
        `/result-corrections/${v2Id}`,
        {
          expectedRevision: v2.revision,
          expectedCaseRevision: v2.expectedCaseRevision,
          content: {
            actualKickoff: '2026-08-20T16:00:00Z',
            actualEnd: '2026-08-20T18:00:00Z',
            goals: [
              {
                appearancePlayerId: home.playerId,
                goalTypeId: reg2GoalId,
                mainMinute: 25,
                addedMinute: 0,
              },
              {
                appearancePlayerId: away.playerId,
                goalTypeId: reg2OwnGoalId,
                mainMinute: 60,
                addedMinute: 0,
              },
            ],
          },
        },
        randomUUID(),
      )
      .expect(200);
    // Match actual facts are still the original 10:00–12:00 UTC before approval!
    const beforeApprove = await readProjection(match.matchId);
    expect(new Date(beforeApprove.match.actual_kickoff).toISOString()).toBe(
      '2026-08-20T10:00:00.000Z',
    );
    expect(new Date(beforeApprove.match.actual_end).toISOString()).toBe('2026-08-20T12:00:00.000Z');

    const saved = (await f.apiRequest(managerA, 'get', `/result-corrections/${v2Id}`).expect(200))
      .body.data;
    const val = (
      await f
        .apiRequest(managerA, 'post', `/result-corrections/${v2Id}/validate`, {
          expectedRevision: saved.revision,
        })
        .expect(200)
    ).body.data;
    expect(val.blockingCount).toBe(0);
    await f
      .apiRequest(managerA, 'post', `/result-corrections/${v2Id}/submit`, {
        expectedRevision: saved.revision,
        expectedCaseRevision: saved.expectedCaseRevision,
        expectedMatchRevision: saved.expectedMatchRevision,
        baseOfficialReportVersionId: v1Id,
        reviewedContentDigest: val.contentDigest,
        reviewedBasisDigest: val.basisDigest,
      })
      .expect(200);
    const pending = (await f.apiRequest(managerB, 'get', `/result-corrections/${v2Id}`).expect(200))
      .body.data;
    await f
      .apiRequest(
        managerB,
        'post',
        `/result-corrections/${v2Id}/approve`,
        {
          expectedRevision: pending.revision,
          expectedCaseRevision: pending.expectedCaseRevision,
          expectedMatchRevision: pending.expectedMatchRevision,
          submittedVersionId: v2Id,
          baseOfficialReportVersionId: v1Id,
          reviewedContentDigest: pending.contentDigest,
          reviewedBasisDigest: pending.currentBasisDigest,
        },
        randomUUID(),
      )
      .expect(200);

    // After approval, Match actual times reflect 16:00–18:00 UTC and audit records before/after change.
    const afterApprove = await readProjection(match.matchId);
    expect(new Date(afterApprove.match.actual_kickoff).toISOString()).toBe(
      '2026-08-20T16:00:00.000Z',
    );
    expect(new Date(afterApprove.match.actual_end).toISOString()).toBe('2026-08-20T18:00:00.000Z');
    // Freeze ranking regulation remains reg1 (first confirmation basis), separate from kickoff catalog reg2.
    expect(afterApprove.freeze).toEqual({ report: v1Id, reg: reg1.id });
    const history = (
      await f.apiRequest(managerB, 'get', `/matches/${match.matchId}/result-history`).expect(200)
    ).body.data;
    expect(history).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          actionCode: 'MATCH_ACTUAL_CORRECTED_BY_RESULT',
          before: expect.objectContaining({ actualKickoff: '2026-08-20T10:00:00.000Z' }),
          after: expect.objectContaining({ actualKickoff: '2026-08-20T16:00:00.000Z' }),
        }),
      ]),
    );
  });

  it('marks stored summary source-change on equal-total replacement, keeps historical snapshots intact and keeps UC22 deferred (T031)', async () => {
    const { match, home, v1Id, summary } = await confirmInitialTwoNil();
    const summaryCaseId = randomUUID();
    const summaryVersionId = randomUUID();
    const now = await f.database.now();
    const originalSnapshot = {
      basis: {
        regulationVersionId: season.regulationId,
        officialReportVersionIds: [v1Id],
        rankingResolutionVersionIds: [],
      },
      content: {
        schemaVersion: 1,
        seasonName: 'Correction Fixture',
        podium: [
          { position: 1, label: 'Vô địch', clubs: [], absenceLabel: 'Không có' },
          { position: 2, label: 'Á quân', clubs: [], absenceLabel: 'Không có' },
          { position: 3, label: 'Hạng ba', clubs: [], absenceLabel: 'Không có' },
        ],
        relegated: [],
        relegatedAbsence: 'Không có',
        topScorer: { value: null, recipients: [], absenceLabel: 'Không có' },
        goldenGlove: { value: null, recipients: [], absenceLabel: 'Không có' },
        totalCompetitionGoals: 0,
      },
    };
    await f.database.client.seasonSummaryCase.create({
      data: { id: summaryCaseId, seasonId: season.seasonId, needsReconfirmation: false },
    });
    await f.database.client.seasonSummaryVersion.create({
      data: {
        id: summaryVersionId,
        caseId: summaryCaseId,
        seasonId: season.seasonId,
        versionNumber: 1,
        state: 'DRAFT',
        preparedBy: officer.accountId,
        basisStatisticsRevision: 1n,
        reportDate: new Date('2026-12-11T00:00:00.000Z'),
        sourceSnapshot: originalSnapshot,
      },
    });
    await f.database.client.seasonSummaryVersion.update({
      where: { id: summaryVersionId },
      data: { state: 'SUBMITTED', submittedAt: now },
    });
    await f.database.client.seasonSummaryVersion.update({
      where: { id: summaryVersionId },
      data: { state: 'CONFIRMED', decidedBy: managerA.accountId, decidedAt: now },
    });
    await f.database.client.seasonSummaryCase.update({
      where: { id: summaryCaseId },
      data: { currentConfirmedVersionId: summaryVersionId },
    });

    // Capture original recorded player name on V1 BEFORE master rename.
    const v1BeforeRename = (
      await f.apiRequest(managerB, 'get', `/match-report-versions/${v1Id}`).expect(200)
    ).body.data;
    const originalRecordedName = String(
      v1BeforeRename.appearances.find((a: { playerId: string }) => a.playerId === home.playerId)
        ?.recordedName ?? '',
    );
    expect(originalRecordedName.length).toBeGreaterThan(0);

    // Rename player master AFTER V1 confirmation to verify V1 preserves historical descriptors.
    await f.database.client.player.update({
      where: { id: home.playerId },
      data: { fullName: 'Tên Cầu Thủ Mới Sau Xác Nhận' },
    });

    // Approve equal-total correction V2 (only referee reference changed).
    const created = (
      await f
        .apiRequest(
          managerA,
          'post',
          `/matches/${match.matchId}/result-corrections`,
          {
            expectedMatchRevision: summary.match.revision,
            expectedCaseRevision: summary.reportCase.revision,
            baseOfficialReportVersionId: v1Id,
            correctionReason: 'Hiệu đính mã tham chiếu biên bản gốc (tỷ số không đổi)',
          },
          randomUUID(),
        )
        .expect(201)
    ).body.data;
    const v2Id = String(created.id);
    const v2 = (await f.apiRequest(managerA, 'get', `/result-corrections/${v2Id}`).expect(200)).body
      .data;
    await f
      .apiRequest(
        managerA,
        'patch',
        `/result-corrections/${v2Id}`,
        {
          expectedRevision: v2.revision,
          expectedCaseRevision: v2.expectedCaseRevision,
          content: {
            originalReportReference: 'BM3-V2-UPDATED',
            signatureCrossChecked: true,
          },
        },
        randomUUID(),
      )
      .expect(200);
    const saved = (await f.apiRequest(managerA, 'get', `/result-corrections/${v2Id}`).expect(200))
      .body.data;
    const val = (
      await f
        .apiRequest(managerA, 'post', `/result-corrections/${v2Id}/validate`, {
          expectedRevision: saved.revision,
        })
        .expect(200)
    ).body.data;
    await f
      .apiRequest(managerA, 'post', `/result-corrections/${v2Id}/submit`, {
        expectedRevision: saved.revision,
        expectedCaseRevision: saved.expectedCaseRevision,
        expectedMatchRevision: saved.expectedMatchRevision,
        baseOfficialReportVersionId: v1Id,
        reviewedContentDigest: val.contentDigest,
        reviewedBasisDigest: val.basisDigest,
      })
      .expect(200);
    const pending = (await f.apiRequest(managerB, 'get', `/result-corrections/${v2Id}`).expect(200))
      .body.data;
    await f
      .apiRequest(
        managerB,
        'post',
        `/result-corrections/${v2Id}/approve`,
        {
          expectedRevision: pending.revision,
          expectedCaseRevision: pending.expectedCaseRevision,
          expectedMatchRevision: pending.expectedMatchRevision,
          submittedVersionId: v2Id,
          baseOfficialReportVersionId: v1Id,
          reviewedContentDigest: pending.contentDigest,
          reviewedBasisDigest: pending.currentBasisDigest,
        },
        randomUUID(),
      )
      .expect(200);

    // Summary source-change marked needsReconfirmation=true, historical summary snapshot preserved verbatim, closing readiness active.
    const deps = f.app.get(SeasonDependenciesService);
    const closingDiscovery = await deps.discover('seasonClosingReadiness', f.database.client, {
      seasonId: season.seasonId,
    });
    const checked = await f.database.write(
      [
        { kind: 'season', key: season.seasonId, mode: 'shared' },
        { kind: 'seasonSummaryCase', key: summaryCaseId, mode: 'shared' },
        { kind: 'seasonSummaryVersion', key: summaryVersionId, mode: 'shared' },
        ...closingDiscovery.locks,
      ],
      async () => {},
      async (context) => ({
        summary: await deps.read('seasonSummary', context, { seasonId: season.seasonId }),
        projections: await deps.read('seasonProjections', context, { seasonId: season.seasonId }),
        closure: await deps.read('seasonClosingReadiness', context, { seasonId: season.seasonId }),
      }),
    );
    expect(checked.summary).toMatchObject({
      status: 'KNOWN',
      facts: {
        currentConfirmedVersionId: summaryVersionId,
        needsReconfirmation: true,
        currentStatisticsRevision: '2',
        basisStatisticsRevision: '1',
        sourceSnapshot: originalSnapshot,
      },
    });
    expect(checked.projections).toMatchObject({
      status: 'KNOWN',
      facts: { statisticsRevision: '2', reportVersionIds: [v2Id], complete: true },
    });
    expect(checked.closure).toMatchObject({
      status: 'KNOWN',
      facts: {
        summary: {
          currentConfirmedVersionId: summaryVersionId,
          needsReconfirmation: true,
          currentStatisticsRevision: '2',
          basisStatisticsRevision: '1',
        },
      },
    });

    // Historical V1 report detail preserves original recorded player name and historical snapshot.
    const v1Read = (
      await f.apiRequest(managerB, 'get', `/match-report-versions/${v1Id}`).expect(200)
    ).body.data;
    const v1HomeAppearance = v1Read.appearances.find(
      (a: { playerId: string }) => a.playerId === home.playerId,
    );
    expect(v1HomeAppearance.recordedName).toBe(originalRecordedName);
    expect(v1HomeAppearance.recordedName).not.toBe('Tên Cầu Thủ Mới Sau Xác Nhận');
    expect(v1Read.historicalSnapshot).toMatchObject({
      schemaVersion: 1,
      referee: { name: 'Trọng tài ban đầu', reference: 'BM3-V1-2-0' },
    });
  });

  it('rejects competing stale-baseline correction without rebasing after another correction replaces V1 (T033)', async () => {
    const { match, home, away, v1Id, summary } = await confirmInitialTwoNil();
    // Manager A creates and submits C1 (1-1) over V1.
    const c1Id = String(
      (
        await f
          .apiRequest(
            managerA,
            'post',
            `/matches/${match.matchId}/result-corrections`,
            {
              expectedMatchRevision: summary.match.revision,
              expectedCaseRevision: summary.reportCase.revision,
              baseOfficialReportVersionId: v1Id,
              correctionReason: 'Đề nghị điều chỉnh thứ nhất (1-1)',
            },
            randomUUID(),
          )
          .expect(201)
      ).body.data.id,
    );
    const c1Draft = (await f.apiRequest(managerA, 'get', `/result-corrections/${c1Id}`).expect(200))
      .body.data;
    await f
      .apiRequest(
        managerA,
        'patch',
        `/result-corrections/${c1Id}`,
        {
          expectedRevision: c1Draft.revision,
          expectedCaseRevision: c1Draft.expectedCaseRevision,
          content: {
            enteredHomeScore: 1,
            enteredAwayScore: 1,
            goals: [
              {
                appearancePlayerId: home.playerId,
                goalTypeId: season.goalType,
                mainMinute: 25,
                addedMinute: 0,
              },
              {
                appearancePlayerId: away.playerId,
                goalTypeId: season.goalType,
                mainMinute: 60,
                addedMinute: 0,
              },
            ],
          },
        },
        randomUUID(),
      )
      .expect(200);
    const c1Saved = (await f.apiRequest(managerA, 'get', `/result-corrections/${c1Id}`).expect(200))
      .body.data;
    const c1Val = (
      await f
        .apiRequest(managerA, 'post', `/result-corrections/${c1Id}/validate`, {
          expectedRevision: c1Saved.revision,
        })
        .expect(200)
    ).body.data;
    await f
      .apiRequest(managerA, 'post', `/result-corrections/${c1Id}/submit`, {
        expectedRevision: c1Saved.revision,
        expectedCaseRevision: c1Saved.expectedCaseRevision,
        expectedMatchRevision: c1Saved.expectedMatchRevision,
        baseOfficialReportVersionId: v1Id,
        reviewedContentDigest: c1Val.contentDigest,
        reviewedBasisDigest: c1Val.basisDigest,
      })
      .expect(200);

    // Manager B creates competing Draft C2 over the SAME baseline V1 while C1 is pending.
    const summaryAfterSubmit = (
      await f.apiRequest(managerB, 'get', `/matches/${match.matchId}/report`).expect(200)
    ).body.data;
    const c2Id = String(
      (
        await f
          .apiRequest(
            managerB,
            'post',
            `/matches/${match.matchId}/result-corrections`,
            {
              expectedMatchRevision: summaryAfterSubmit.match.revision,
              expectedCaseRevision: summaryAfterSubmit.reportCase.revision,
              baseOfficialReportVersionId: v1Id,
              correctionReason: 'Đề nghị cạnh tranh trên cùng căn cứ V1',
            },
            randomUUID(),
          )
          .expect(201)
      ).body.data.id,
    );
    const c2Draft = (await f.apiRequest(managerB, 'get', `/result-corrections/${c2Id}`).expect(200))
      .body.data;
    const c2Val = (
      await f
        .apiRequest(managerB, 'post', `/result-corrections/${c2Id}/validate`, {
          expectedRevision: c2Draft.revision,
        })
        .expect(200)
    ).body.data;
    // Submitting C2 while C1 is pending rejects with STATE_CONFLICT.
    await f
      .apiRequest(managerB, 'post', `/result-corrections/${c2Id}/submit`, {
        expectedRevision: c2Draft.revision,
        expectedCaseRevision: c2Draft.expectedCaseRevision,
        expectedMatchRevision: c2Draft.expectedMatchRevision,
        baseOfficialReportVersionId: v1Id,
        reviewedContentDigest: c2Val.contentDigest,
        reviewedBasisDigest: c2Val.basisDigest,
      })
      .expect(409);

    // Independent Manager B approves C1 -> V1 is replaced by C1 (1-1).
    const c1Pending = (
      await f.apiRequest(managerB, 'get', `/result-corrections/${c1Id}`).expect(200)
    ).body.data;
    await f
      .apiRequest(
        managerB,
        'post',
        `/result-corrections/${c1Id}/approve`,
        {
          expectedRevision: c1Pending.revision,
          expectedCaseRevision: c1Pending.expectedCaseRevision,
          expectedMatchRevision: c1Pending.expectedMatchRevision,
          submittedVersionId: c1Id,
          baseOfficialReportVersionId: v1Id,
          reviewedContentDigest: c1Pending.contentDigest,
          reviewedBasisDigest: c1Pending.currentBasisDigest,
        },
        randomUUID(),
      )
      .expect(200);

    // Now C2's baseline V1 is stale: save and submit reject with 409 BASIS_CHANGED without rebasing.
    const c2SaveAttempt = await f
      .apiRequest(
        managerB,
        'patch',
        `/result-corrections/${c2Id}`,
        {
          expectedRevision: c2Draft.revision,
          expectedCaseRevision: c2Draft.expectedCaseRevision,
          content: { refereeName: 'Thử sửa bản cũ' },
        },
        randomUUID(),
      )
      .expect(409);
    expect(c2SaveAttempt.body.error.code).toBe('BASIS_CHANGED');
    const c2StaleView = (
      await f.apiRequest(managerB, 'get', `/result-corrections/${c2Id}`).expect(200)
    ).body.data;
    expect(c2StaleView.blockedReasons).toContain('BASIS_CHANGED');
    expect(c2StaleView.allowedActions).toContain('REVIEW_BASELINE');
    expect(c2StaleView.baseOfficialReportVersionId).toBe(v1Id);
    expect(c2StaleView.officialVersionId).toBe(c1Id);

    // Submitting C2 while still referencing stale baseline V1 also rejects with 409 BASIS_CHANGED.
    const c2StaleSubmit = await f
      .apiRequest(managerB, 'post', `/result-corrections/${c2Id}/submit`, {
        expectedRevision: c2StaleView.revision,
        expectedCaseRevision: c2StaleView.expectedCaseRevision,
        expectedMatchRevision: c2StaleView.expectedMatchRevision,
        baseOfficialReportVersionId: v1Id,
        reviewedContentDigest: c2StaleView.contentDigest,
        reviewedBasisDigest: c2StaleView.currentBasisDigest,
      })
      .expect(409);
    expect(c2StaleSubmit.body.error.code).toBe('BASIS_CHANGED');

    const proj = await readProjection(match.matchId);
    expect(proj.match.official).toBe(c1Id);
    expect(proj.statsRev).toBe('2');
    expect(proj.clubs.find((c) => c.club === home.clubId)).toMatchObject({
      draws: 1,
      points: '1',
      source_revision: '2',
    });

    // Public recovery for stale correction draft C2 via explicit review-baseline against new official C1,
    // followed by submitting & withdrawing C2 so no direct database pointer clearing is ever needed.
    await f
      .apiRequest(managerB, 'post', `/result-corrections/${c2Id}/review-baseline`, {
        expectedRevision: c2StaleView.revision,
        expectedCaseRevision: c2StaleView.expectedCaseRevision,
        expectedMatchRevision: c2StaleView.expectedMatchRevision,
        baseOfficialReportVersionId: c1Id,
        reviewedContentDigest: c2StaleView.contentDigest,
        reviewedBasisDigest: c2StaleView.currentBasisDigest,
        correctionReason: 'Rà soát lại đề nghị C2 trên căn cứ chính thức mới C1',
      })
      .expect(200);
    const c2Rebased = (
      await f.apiRequest(managerB, 'get', `/result-corrections/${c2Id}`).expect(200)
    ).body.data;
    expect(c2Rebased.baseOfficialReportVersionId).toBe(c1Id);
    const c2RebasedVal = (
      await f
        .apiRequest(managerB, 'post', `/result-corrections/${c2Id}/validate`, {
          expectedRevision: c2Rebased.revision,
        })
        .expect(200)
    ).body.data;
    await f
      .apiRequest(managerB, 'post', `/result-corrections/${c2Id}/submit`, {
        expectedRevision: c2Rebased.revision,
        expectedCaseRevision: c2Rebased.expectedCaseRevision,
        expectedMatchRevision: c2Rebased.expectedMatchRevision,
        baseOfficialReportVersionId: c1Id,
        reviewedContentDigest: c2RebasedVal.contentDigest,
        reviewedBasisDigest: c2RebasedVal.basisDigest,
      })
      .expect(200);
    const c2Pending = (
      await f.apiRequest(managerB, 'get', `/result-corrections/${c2Id}`).expect(200)
    ).body.data;
    await f
      .apiRequest(managerB, 'post', `/result-corrections/${c2Id}/withdraw`, {
        expectedRevision: c2Pending.revision,
        expectedCaseRevision: c2Pending.expectedCaseRevision,
        submittedVersionId: c2Id,
        reason: 'Rút đề nghị sau khi rà soát để chuẩn bị đề nghị mới',
      })
      .expect(200);

    // Concurrent PostgreSQL lock-wait race: two competing correction creations against the same baseline C1
    // -> exactly one succeeds (201) and the loser rejects (409).
    const summaryC1 = (
      await f.apiRequest(managerA, 'get', `/matches/${match.matchId}/report`).expect(200)
    ).body.data;
    const blocker = await pool.connect();
    await blocker.query('BEGIN');
    const blockerPid = (await blocker.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
    await blocker.query('SELECT id FROM season WHERE id=$1 FOR UPDATE', [season.seasonId]);
    const raceBody = {
      expectedMatchRevision: summaryC1.match.revision,
      expectedCaseRevision: summaryC1.reportCase.revision,
      baseOfficialReportVersionId: c1Id,
      correctionReason: 'Đua tạo bản điều chỉnh trên cùng kết quả C1',
    };
    const r1 = f
      .apiRequest(
        managerA,
        'post',
        `/matches/${match.matchId}/result-corrections`,
        raceBody,
        randomUUID(),
      )
      .then((res) => res);
    const r2 = f
      .apiRequest(
        managerB,
        'post',
        `/matches/${match.matchId}/result-corrections`,
        raceBody,
        randomUUID(),
      )
      .then((res) => res);
    try {
      await waitForBlockedChain(pool, blockerPid, 2);
      await blocker.query('COMMIT');
    } catch (error) {
      await blocker.query('ROLLBACK').catch(() => undefined);
      blocker.release();
      await Promise.allSettled([r1, r2]);
      throw error;
    }
    blocker.release();
    const [res1, res2] = await Promise.all([r1, r2]);
    expect([res1.status, res2.status].sort((a, b) => a - b)).toEqual([201, 409]);
    const afterRaceProj = await readProjection(match.matchId);
    expect(afterRaceProj.match.official).toBe(c1Id);
    expect(afterRaceProj.statsRev).toBe('2');
  });

  it('enforces exact-key replay and rejects changed-intent key reuse across UC19 create, save and approve (T033)', async () => {
    const { match, v1Id, summary, initialSaveKey, initialSaveBody } = await confirmInitialTwoNil();
    const createKey = randomUUID();
    const createBody = {
      expectedMatchRevision: summary.match.revision,
      expectedCaseRevision: summary.reportCase.revision,
      baseOfficialReportVersionId: v1Id,
      correctionReason: 'Kiểm tra phát lại nguyên vẹn khi tạo điều chỉnh',
    };
    const created1 = await f
      .apiRequest(
        managerA,
        'post',
        `/matches/${match.matchId}/result-corrections`,
        createBody,
        createKey,
      )
      .expect(201);
    const created2 = await f
      .apiRequest(
        managerA,
        'post',
        `/matches/${match.matchId}/result-corrections`,
        createBody,
        createKey,
      )
      .expect(201);
    expect(created2.body.data).toEqual(created1.body.data);
    const createReuse = await f
      .apiRequest(
        managerA,
        'post',
        `/matches/${match.matchId}/result-corrections`,
        { ...createBody, correctionReason: 'Lý do khác trên cùng khóa' },
        createKey,
      )
      .expect(409);
    expect(createReuse.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED');

    const v2Id = String(created1.body.data.id);
    const draft = (await f.apiRequest(managerA, 'get', `/result-corrections/${v2Id}`).expect(200))
      .body.data;
    const saveKey = randomUUID();
    const saveBody = {
      expectedRevision: draft.revision,
      expectedCaseRevision: draft.expectedCaseRevision,
      content: { refereeName: 'Trọng tài kiểm thử replay' },
    };
    const saved1 = await f
      .apiRequest(managerA, 'patch', `/result-corrections/${v2Id}`, saveBody, saveKey)
      .expect(200);
    const saved2 = await f
      .apiRequest(managerA, 'patch', `/result-corrections/${v2Id}`, saveBody, saveKey)
      .expect(200);
    expect(saved2.body.data).toEqual(saved1.body.data);
    const saveReuse = await f
      .apiRequest(
        managerA,
        'patch',
        `/result-corrections/${v2Id}`,
        { ...saveBody, content: { refereeName: 'Trọng tài khác trên cùng khóa' } },
        saveKey,
      )
      .expect(409);
    expect(saveReuse.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED');

    // Exact initial-report save receipt replays on /match-report-versions/:id (200)
    // but cannot replay through /result-corrections/:id (400).
    await f
      .apiRequest(
        officer,
        'patch',
        `/match-report-versions/${v1Id}`,
        initialSaveBody,
        initialSaveKey,
      )
      .expect(200);
    await f
      .apiRequest(officer, 'patch', `/result-corrections/${v1Id}`, initialSaveBody, initialSaveKey)
      .expect(400);

    // Submit and verify exact replay + changed-intent 409 on approve.
    const savedDetail = (
      await f.apiRequest(managerA, 'get', `/result-corrections/${v2Id}`).expect(200)
    ).body.data;
    const val = (
      await f
        .apiRequest(managerA, 'post', `/result-corrections/${v2Id}/validate`, {
          expectedRevision: savedDetail.revision,
        })
        .expect(200)
    ).body.data;
    await f
      .apiRequest(managerA, 'post', `/result-corrections/${v2Id}/submit`, {
        expectedRevision: savedDetail.revision,
        expectedCaseRevision: savedDetail.expectedCaseRevision,
        expectedMatchRevision: savedDetail.expectedMatchRevision,
        baseOfficialReportVersionId: v1Id,
        reviewedContentDigest: val.contentDigest,
        reviewedBasisDigest: val.basisDigest,
      })
      .expect(200);
    const pending = (await f.apiRequest(managerB, 'get', `/result-corrections/${v2Id}`).expect(200))
      .body.data;
    const approveKey = randomUUID();
    const approveBody = {
      expectedRevision: pending.revision,
      expectedCaseRevision: pending.expectedCaseRevision,
      expectedMatchRevision: pending.expectedMatchRevision,
      submittedVersionId: v2Id,
      baseOfficialReportVersionId: v1Id,
      reviewedContentDigest: pending.contentDigest,
      reviewedBasisDigest: pending.currentBasisDigest,
    };
    const approved1 = await f
      .apiRequest(managerB, 'post', `/result-corrections/${v2Id}/approve`, approveBody, approveKey)
      .expect(200);
    const approved2 = await f
      .apiRequest(managerB, 'post', `/result-corrections/${v2Id}/approve`, approveBody, approveKey)
      .expect(200);
    expect(approved2.body.data).toEqual(approved1.body.data);
    const approveReuse = await f
      .apiRequest(
        managerB,
        'post',
        `/result-corrections/${v2Id}/approve`,
        { ...approveBody, expectedRevision: '99' },
        approveKey,
      )
      .expect(409);
    expect(approveReuse.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED');
  });

  it('rolls back correction save and approval faults completely and preserves both projections and history (T033)', async () => {
    const { match, home, away, v1Id, summary } = await confirmInitialTwoNil();
    const v2Id = String(
      (
        await f
          .apiRequest(
            managerA,
            'post',
            `/matches/${match.matchId}/result-corrections`,
            {
              expectedMatchRevision: summary.match.revision,
              expectedCaseRevision: summary.reportCase.revision,
              baseOfficialReportVersionId: v1Id,
              correctionReason: 'Kiểm tra hoàn tác khi lỗi lưu và lỗi duyệt',
            },
            randomUUID(),
          )
          .expect(201)
      ).body.data.id,
    );
    const draft = (await f.apiRequest(managerA, 'get', `/result-corrections/${v2Id}`).expect(200))
      .body.data;
    const saveKey = randomUUID();
    const saveBody = {
      expectedRevision: draft.revision,
      expectedCaseRevision: draft.expectedCaseRevision,
      content: {
        enteredHomeScore: 1,
        enteredAwayScore: 1,
        goals: [
          {
            appearancePlayerId: home.playerId,
            goalTypeId: season.goalType,
            mainMinute: 25,
            addedMinute: 0,
          },
          {
            appearancePlayerId: away.playerId,
            goalTypeId: season.goalType,
            mainMinute: 60,
            addedMinute: 0,
          },
        ],
      },
    };
    // Fault probe 1: fail inside goal_event insert during correction Save.
    const beforeSaveProj = await readProjection(match.matchId);
    const beforeSaveHistory = (
      await f.apiRequest(managerA, 'get', `/matches/${match.matchId}/result-history`).expect(200)
    ).body.data;
    await pool.query(
      `CREATE FUNCTION t033_save_goal_fault() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'PRIVATE_T033_SAVE'; END; $$;
       CREATE TRIGGER t033_save_goal_fault BEFORE INSERT ON goal_event FOR EACH ROW EXECUTE FUNCTION t033_save_goal_fault()`,
    );
    try {
      const failSave = await f
        .apiRequest(managerA, 'patch', `/result-corrections/${v2Id}`, saveBody, saveKey)
        .expect(500);
      expect(JSON.stringify(failSave.body)).not.toMatch(/PRIVATE_T033_SAVE|Prisma|INSERT/);
      const afterFail = (
        await f.apiRequest(managerA, 'get', `/result-corrections/${v2Id}`).expect(200)
      ).body.data;
      expect(afterFail.revision).toBe(draft.revision);
      expect(afterFail.enteredHomeScore).toBe(2);
      expect(afterFail.enteredAwayScore).toBe(0);
      expect(afterFail.goals).toEqual(draft.goals);
      expect(await readProjection(match.matchId)).toEqual(beforeSaveProj);
      const afterSaveFailHistory = (
        await f.apiRequest(managerA, 'get', `/matches/${match.matchId}/result-history`).expect(200)
      ).body.data;
      expect(afterSaveFailHistory).toEqual(beforeSaveHistory);
    } finally {
      await pool.query(
        'DROP TRIGGER IF EXISTS t033_save_goal_fault ON goal_event; DROP FUNCTION IF EXISTS t033_save_goal_fault()',
      );
    }
    // Same-key retry succeeds cleanly after save fault clears.
    await f
      .apiRequest(managerA, 'patch', `/result-corrections/${v2Id}`, saveBody, saveKey)
      .expect(200);
    const saved = (await f.apiRequest(managerA, 'get', `/result-corrections/${v2Id}`).expect(200))
      .body.data;
    const val = (
      await f
        .apiRequest(managerA, 'post', `/result-corrections/${v2Id}/validate`, {
          expectedRevision: saved.revision,
        })
        .expect(200)
    ).body.data;
    await f
      .apiRequest(managerA, 'post', `/result-corrections/${v2Id}/submit`, {
        expectedRevision: saved.revision,
        expectedCaseRevision: saved.expectedCaseRevision,
        expectedMatchRevision: saved.expectedMatchRevision,
        baseOfficialReportVersionId: v1Id,
        reviewedContentDigest: val.contentDigest,
        reviewedBasisDigest: val.basisDigest,
      })
      .expect(200);

    // Fault probe 2: fail inside club_season_stats insert during UC19 approve.
    const pending = (await f.apiRequest(managerB, 'get', `/result-corrections/${v2Id}`).expect(200))
      .body.data;
    const beforeProj = await readProjection(match.matchId);
    const beforeHistory = (
      await f.apiRequest(managerB, 'get', `/matches/${match.matchId}/result-history`).expect(200)
    ).body.data;
    const approveKey = randomUUID();
    const approveBody = {
      expectedRevision: pending.revision,
      expectedCaseRevision: pending.expectedCaseRevision,
      expectedMatchRevision: pending.expectedMatchRevision,
      submittedVersionId: v2Id,
      baseOfficialReportVersionId: v1Id,
      reviewedContentDigest: pending.contentDigest,
      reviewedBasisDigest: pending.currentBasisDigest,
    };
    await pool.query(
      `CREATE FUNCTION t033_approve_stats_fault() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'PRIVATE_T033_APPROVE'; END; $$;
       CREATE TRIGGER t033_approve_stats_fault BEFORE INSERT ON club_season_stats FOR EACH ROW EXECUTE FUNCTION t033_approve_stats_fault()`,
    );
    try {
      const failApprove = await f
        .apiRequest(
          managerB,
          'post',
          `/result-corrections/${v2Id}/approve`,
          approveBody,
          approveKey,
        )
        .expect(500);
      expect(JSON.stringify(failApprove.body)).not.toMatch(/PRIVATE_T033_APPROVE|Prisma|INSERT/);
      expect(await readProjection(match.matchId)).toEqual(beforeProj);
      const afterFailHistory = (
        await f.apiRequest(managerB, 'get', `/matches/${match.matchId}/result-history`).expect(200)
      ).body.data;
      expect(afterFailHistory).toEqual(beforeHistory);
    } finally {
      await pool.query(
        'DROP TRIGGER IF EXISTS t033_approve_stats_fault ON club_season_stats; DROP FUNCTION IF EXISTS t033_approve_stats_fault()',
      );
    }
    // Same-key retry succeeds cleanly and updates both projections and history atomically.
    await f
      .apiRequest(managerB, 'post', `/result-corrections/${v2Id}/approve`, approveBody, approveKey)
      .expect(200);
    const afterProj = await readProjection(match.matchId);
    expect(afterProj.match.official).toBe(v2Id);
    expect(afterProj.statsRev).toBe('2');
    expect(afterProj.clubs.find((c) => c.club === home.clubId)).toMatchObject({
      draws: 1,
      goals_for: 1,
      goals_against: 1,
      points: '1',
      source_revision: '2',
    });
    expect(afterProj.players.find((p) => p.player === home.playerId)).toMatchObject({
      goals: 1,
      clean_sheets: 0,
      source_revision: '2',
    });
    const afterHistory = (
      await f.apiRequest(managerB, 'get', `/matches/${match.matchId}/result-history`).expect(200)
    ).body.data;
    expect(
      afterHistory.filter(
        (row: { actionCode: string }) => row.actionCode === 'OFFICIAL_RESULT_CORRECTED',
      ),
    ).toHaveLength(1);
  });

  it('enforces half-open transfer interval [start, T) vs [T, end) on corrected kickoff without reattributing V1 history or leaking across seasons (T033)', async () => {
    const { match, home, away, v1Id, summary } = await confirmInitialTwoNil();
    // Create a half-open transfer for home.playerId at T = 2026-08-20T15:00:00Z:
    // Old registration at home club gets a new validated version ending at T (exclusive);
    // new registration at away club starts at T (inclusive) with shirt 18.
    const transferT = new Date('2026-08-20T15:00:00.000Z');
    const prevReg = await f.database.client.registrationVersion.findUniqueOrThrow({
      where: { id: home.registrationVersionId },
    });
    const endedRegVer = await f.database.client.registrationVersion.create({
      data: {
        id: randomUUID(),
        seasonId: season.seasonId,
        caseId: prevReg.caseId,
        versionNumber: prevReg.versionNumber + 1,
        predecessorVersionId: prevReg.id,
        preparedBy: officer.accountId,
        state: 'VALID',
        shirtNumber: prevReg.shirtNumber,
        playingStart: prevReg.playingStart,
        playingEnd: transferT,
        receivedAt: prevReg.receivedAt,
        receiptTimingStatus: prevReg.receiptTimingStatus,
        receiptRegulationVersionId: prevReg.receiptRegulationVersionId,
        decisionRegulationVersionId: prevReg.decisionRegulationVersionId,
        u21Finding: prevReg.u21Finding,
        homegrownFinding: prevReg.homegrownFinding,
        evidenceBranch: prevReg.evidenceBranch,
        qualifyingValue: prevReg.qualifyingValue,
        evidenceSummary: prevReg.evidenceSummary,
        evidenceReference: prevReg.evidenceReference,
        affiliatedAssociationBasis: prevReg.affiliatedAssociationBasis,
        verifiedBy: prevReg.verifiedBy,
        verifiedAt: prevReg.verifiedAt,
        officialSnapshot: { basis: { verifiedRegulationVersionId: season.regulationId } },
      },
    });
    await f.database.client.playerRegistration.update({
      where: { id: prevReg.caseId },
      data: { currentValidatedVersionId: endedRegVer.id },
    });
    // Also add a second GK for home club valid after transferT so home still has a valid GK when kickoff moves to T.
    const existingPlayer = await f.database.client.player.findUniqueOrThrow({
      where: { id: home.playerId },
      select: { nationalityCode: true },
    });
    const homeBackupPlayer = await f.database.client.player.create({
      data: {
        id: randomUUID(),
        code: `P5_BK_${randomUUID().slice(0, 6).toUpperCase()}`,
        fullName: 'Thủ môn dự bị đội nhà',
        birthDate: new Date('1998-05-05'),
        nationalityCode: existingPlayer.nationalityCode,
        positionCode: 'GK',
      },
    });
    const homeBackupReg = await f.database.client.playerRegistration.create({
      data: {
        id: randomUUID(),
        seasonId: season.seasonId,
        clubId: home.clubId,
        playerId: homeBackupPlayer.id,
      },
    });
    const homeBackupRegVer = await f.database.client.registrationVersion.create({
      data: {
        id: randomUUID(),
        seasonId: season.seasonId,
        caseId: homeBackupReg.id,
        versionNumber: 1,
        preparedBy: officer.accountId,
        state: 'VALID',
        shirtNumber: 12,
        playingStart: new Date('2026-08-01T00:00:00Z'),
        playingEnd: new Date('2027-06-01T00:00:00Z'),
        receivedAt: new Date('2026-07-25T00:00:00Z'),
        receiptTimingStatus: 'ON_TIME',
        receiptRegulationVersionId: season.regulationId,
        decisionRegulationVersionId: season.regulationId,
        u21Finding: false,
        homegrownFinding: true,
        evidenceBranch: 'SEASONS',
        qualifyingValue: 3,
        evidenceSummary: 'Verified training seasons',
        evidenceReference: 'Synthetic registry evidence',
        affiliatedAssociationBasis: true,
        verifiedBy: officer.accountId,
        verifiedAt: new Date('2026-07-26T00:00:00Z'),
        officialSnapshot: { basis: { verifiedRegulationVersionId: season.regulationId } },
      },
    });
    await f.database.client.playerRegistration.update({
      where: { id: homeBackupReg.id },
      data: { currentValidatedVersionId: homeBackupRegVer.id },
    });

    const transferredReg = await f.database.client.playerRegistration.create({
      data: {
        id: randomUUID(),
        seasonId: season.seasonId,
        clubId: away.clubId,
        playerId: home.playerId,
      },
    });
    const transferredRegVer = await f.database.client.registrationVersion.create({
      data: {
        id: randomUUID(),
        seasonId: season.seasonId,
        caseId: transferredReg.id,
        versionNumber: 1,
        preparedBy: officer.accountId,
        state: 'VALID',
        shirtNumber: 18,
        playingStart: transferT,
        playingEnd: new Date('2027-06-01T00:00:00Z'),
        receivedAt: new Date('2026-07-25T00:00:00Z'),
        receiptTimingStatus: 'ON_TIME',
        receiptRegulationVersionId: season.regulationId,
        decisionRegulationVersionId: season.regulationId,
        u21Finding: false,
        homegrownFinding: true,
        evidenceBranch: 'SEASONS',
        qualifyingValue: 3,
        evidenceSummary: 'Verified training seasons',
        evidenceReference: 'Synthetic transfer evidence',
        affiliatedAssociationBasis: true,
        verifiedBy: officer.accountId,
        verifiedAt: new Date('2026-07-26T00:00:00Z'),
        officialSnapshot: { basis: { verifiedRegulationVersionId: season.regulationId } },
      },
    });
    await f.database.client.playerRegistration.update({
      where: { id: transferredReg.id },
      data: { currentValidatedVersionId: transferredRegVer.id },
    });

    // Historical V1 (kickoff 10:00 < T) MUST still retain home.playerId under Home Club with shirt 1.
    const v1Historical = (
      await f.apiRequest(managerA, 'get', `/match-report-versions/${v1Id}`).expect(200)
    ).body.data;
    expect(
      v1Historical.appearances.find((a: { playerId: string }) => a.playerId === home.playerId),
    ).toMatchObject({ clubId: home.clubId, shirtNumber: 1 });

    // Create UC19 correction moving kickoff to exact transfer boundary T = 15:00Z.
    const v2Id = String(
      (
        await f
          .apiRequest(
            managerA,
            'post',
            `/matches/${match.matchId}/result-corrections`,
            {
              expectedMatchRevision: summary.match.revision,
              expectedCaseRevision: summary.reportCase.revision,
              baseOfficialReportVersionId: v1Id,
              correctionReason: 'Đính chính giờ bắt đầu trùng thời điểm chuyển nhượng T',
            },
            randomUUID(),
          )
          .expect(201)
      ).body.data.id,
    );
    const v2Draft = (await f.apiRequest(managerA, 'get', `/result-corrections/${v2Id}`).expect(200))
      .body.data;
    await f
      .apiRequest(
        managerA,
        'patch',
        `/result-corrections/${v2Id}`,
        {
          expectedRevision: v2Draft.revision,
          expectedCaseRevision: v2Draft.expectedCaseRevision,
          content: {
            actualKickoff: transferT.toISOString(),
            actualEnd: '2026-08-20T17:00:00Z',
          },
        },
        randomUUID(),
      )
      .expect(200);
    const v2AfterKickoff = (
      await f.apiRequest(managerA, 'get', `/result-corrections/${v2Id}`).expect(200)
    ).body.data;
    // Half-open interval [start, T) EXCLUDES T -> old home registration MUST fail validation!
    const invalidVal = (
      await f
        .apiRequest(managerA, 'post', `/result-corrections/${v2Id}/validate`, {
          expectedRevision: v2AfterKickoff.revision,
        })
        .expect(200)
    ).body.data;
    expect(invalidVal.blockingCount).toBeGreaterThan(0);
    expect(invalidVal.findings.map((row: { code: string }) => row.code)).toContain(
      'REGISTRATION_INELIGIBLE',
    );

    // Update appearances to use the valid post-transfer registrations (shirt 18 at Away Club + Home backup GK shirt 12).
    await f
      .apiRequest(
        managerA,
        'patch',
        `/result-corrections/${v2Id}`,
        {
          expectedRevision: v2AfterKickoff.revision,
          expectedCaseRevision: v2AfterKickoff.expectedCaseRevision,
          content: {
            enteredHomeScore: 0,
            enteredAwayScore: 1,
            appearances: [
              {
                playerId: homeBackupPlayer.id,
                clubId: home.clubId,
                registrationVersionId: homeBackupRegVer.id,
                matchPositionCode: 'GK',
              },
              {
                playerId: away.playerId,
                clubId: away.clubId,
                registrationVersionId: away.registrationVersionId,
                matchPositionCode: 'GK',
              },
              {
                playerId: home.playerId,
                clubId: away.clubId,
                registrationVersionId: transferredRegVer.id,
                matchPositionCode: 'CB',
              },
            ],
            goals: [
              {
                appearancePlayerId: home.playerId,
                goalTypeId: season.goalType,
                mainMinute: 45,
                addedMinute: 2,
              },
            ],
          },
        },
        randomUUID(),
      )
      .expect(200);
    const v2Fixed = (await f.apiRequest(managerA, 'get', `/result-corrections/${v2Id}`).expect(200))
      .body.data;
    const validVal = (
      await f
        .apiRequest(managerA, 'post', `/result-corrections/${v2Id}/validate`, {
          expectedRevision: v2Fixed.revision,
        })
        .expect(200)
    ).body.data;
    expect(validVal.blockingCount).toBe(0);
    await f
      .apiRequest(managerA, 'post', `/result-corrections/${v2Id}/submit`, {
        expectedRevision: v2Fixed.revision,
        expectedCaseRevision: v2Fixed.expectedCaseRevision,
        expectedMatchRevision: v2Fixed.expectedMatchRevision,
        baseOfficialReportVersionId: v1Id,
        reviewedContentDigest: validVal.contentDigest,
        reviewedBasisDigest: validVal.basisDigest,
      })
      .expect(200);
    const v2Pending = (
      await f.apiRequest(managerB, 'get', `/result-corrections/${v2Id}`).expect(200)
    ).body.data;
    // Concurrent PostgreSQL lock-wait transfer-eligibility race: while approval waits on the Season lock,
    // away player's registration ends BEFORE the proposed kickoff (2026-08-20T14:00:00Z < 15:00:00Z)
    // without changing match.revision -> approval rejects with 409 BASIS_CHANGED and V1 stays official,
    // and re-validation reports a blocking eligibility finding.
    const ineligibleAwayRegVerId = randomUUID();
    const sourceBlocker = await pool.connect();
    await sourceBlocker.query('BEGIN');
    const sourcePid = (await sourceBlocker.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
    await sourceBlocker.query('SELECT id FROM season WHERE id=$1 FOR UPDATE', [season.seasonId]);
    const racedApprove = f
      .apiRequest(
        managerB,
        'post',
        `/result-corrections/${v2Id}/approve`,
        {
          expectedRevision: v2Pending.revision,
          expectedCaseRevision: v2Pending.expectedCaseRevision,
          expectedMatchRevision: v2Pending.expectedMatchRevision,
          submittedVersionId: v2Id,
          baseOfficialReportVersionId: v1Id,
          reviewedContentDigest: v2Pending.contentDigest,
          reviewedBasisDigest: v2Pending.currentBasisDigest,
        },
        randomUUID(),
      )
      .then((res) => res);
    try {
      await waitForBlockedChain(pool, sourcePid, 1);
      await sourceBlocker.query(
        `INSERT INTO registration_version (
           id, season_id, case_id, version_number, predecessor_version_id, prepared_by, state,
           shirt_number, playing_start, playing_end, received_at, receipt_timing_status,
           receipt_regulation_version_id, decision_regulation_version_id, u21_finding,
           homegrown_finding, evidence_branch, qualifying_value, evidence_summary,
           evidence_reference, affiliated_association_basis, verified_by, verified_at, official_snapshot
         )
         SELECT $1, season_id, case_id, version_number + 1, id, prepared_by, 'VALID',
                shirt_number, playing_start, '2026-08-20T14:00:00Z'::timestamptz, received_at,
                receipt_timing_status, receipt_regulation_version_id, decision_regulation_version_id,
                u21_finding, homegrown_finding, evidence_branch, qualifying_value, evidence_summary,
                evidence_reference, affiliated_association_basis, verified_by, verified_at, official_snapshot
         FROM registration_version WHERE id = $2`,
        [ineligibleAwayRegVerId, away.registrationVersionId],
      );
      await sourceBlocker.query(
        `UPDATE player_registration SET current_validated_version_id = $1 WHERE id = $2`,
        [ineligibleAwayRegVerId, away.registrationId],
      );
      await sourceBlocker.query('COMMIT');
    } catch (error) {
      await sourceBlocker.query('ROLLBACK').catch(() => undefined);
      sourceBlocker.release();
      await Promise.allSettled([racedApprove]);
      throw error;
    }
    sourceBlocker.release();
    const racedRes = await racedApprove;
    expect(racedRes.status).toBe(409);
    expect(racedRes.body.error.code).toBe('BASIS_CHANGED');
    expect((await readProjection(match.matchId)).match.official).toBe(v1Id);

    // Re-validating now surfaces the eligibility blocker caused by the mid-wait transfer end.
    const invalidatedVal = (
      await f
        .apiRequest(managerB, 'post', `/result-corrections/${v2Id}/validate`, {
          expectedRevision: v2Pending.revision,
        })
        .expect(200)
    ).body.data;
    expect(invalidatedVal.blockingCount).toBeGreaterThan(0);

    // Restore valid registration window for the positive approval control (still same match revision).
    const restoredAwayRegVerId = randomUUID();
    await pool.query(
      `INSERT INTO registration_version (
         id, season_id, case_id, version_number, predecessor_version_id, prepared_by, state,
         shirt_number, playing_start, playing_end, received_at, receipt_timing_status,
         receipt_regulation_version_id, decision_regulation_version_id, u21_finding,
         homegrown_finding, evidence_branch, qualifying_value, evidence_summary,
         evidence_reference, affiliated_association_basis, verified_by, verified_at, official_snapshot
       )
       SELECT $1, season_id, case_id, version_number + 1, id, prepared_by, 'VALID',
              shirt_number, playing_start, '2027-05-01T00:00:00Z'::timestamptz, received_at,
              receipt_timing_status, receipt_regulation_version_id, decision_regulation_version_id,
              u21_finding, homegrown_finding, evidence_branch, qualifying_value, evidence_summary,
              evidence_reference, affiliated_association_basis, verified_by, verified_at, official_snapshot
       FROM registration_version WHERE id = $2`,
      [restoredAwayRegVerId, ineligibleAwayRegVerId],
    );
    await pool.query(
      `UPDATE player_registration SET current_validated_version_id = $1 WHERE id = $2`,
      [restoredAwayRegVerId, away.registrationId],
    );

    // Reload fresh basis digest (same match revision) and approve cleanly.
    const v2FreshPending = (
      await f.apiRequest(managerB, 'get', `/result-corrections/${v2Id}`).expect(200)
    ).body.data;
    expect(v2FreshPending.expectedMatchRevision).toBe(v2Pending.expectedMatchRevision);
    expect(v2FreshPending.currentBasisDigest).not.toBe(v2Pending.currentBasisDigest);
    await f
      .apiRequest(
        managerB,
        'post',
        `/result-corrections/${v2Id}/approve`,
        {
          expectedRevision: v2FreshPending.revision,
          expectedCaseRevision: v2FreshPending.expectedCaseRevision,
          expectedMatchRevision: v2FreshPending.expectedMatchRevision,
          submittedVersionId: v2Id,
          baseOfficialReportVersionId: v1Id,
          reviewedContentDigest: v2FreshPending.contentDigest,
          reviewedBasisDigest: v2FreshPending.currentBasisDigest,
        },
        randomUUID(),
      )
      .expect(200);

    const finalProj = await readProjection(match.matchId);
    expect(finalProj.match.official).toBe(v2Id);
    expect(finalProj.clubs.find((c) => c.club === away.clubId)).toMatchObject({
      wins: 1,
      goals_for: 1,
      goals_against: 0,
      points: '3',
      source_revision: '2',
    });
    expect(finalProj.players.find((p) => p.player === home.playerId)).toMatchObject({
      goals: 1,
      clean_sheets: 0,
      source_revision: '2',
    });
    // Unrelated season statistics remain completely untouched (SC-009).
    const otherSeason = await pool.query(
      'SELECT statistics_revision::text AS rev FROM season WHERE id=$1',
      [f.seasons[0].id],
    );
    expect(otherSeason.rows[0].rev).toBe('0');
  });
});
