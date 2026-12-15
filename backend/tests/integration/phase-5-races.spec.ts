import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { setupPhase3HttpFixture, type Phase3AuthTokens } from './phase-3-fixtures';
import { preparePhase5Workflow } from '../fixtures/phase-5-workflow';
import { waitForBlockedBy } from '../fixtures/test-clock';
import type { OfficialDecision } from '../../src/match-results/result-decisions.service';
import { createOfficialEligibilitySeasonFixture } from '../fixtures/phase-5-eligibility-fixture';
import {
  submitEligibilityReviewHttp,
  replaceOfficialReferenceHttp,
} from '../fixtures/phase-5-eligibility-http';

async function waitForBlockedCount(observer: Pool, blockerPid: number, expected: number) {
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    const result = await observer.query(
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
    if (result.rows[0].blocked >= expected) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error(`Expected ${expected} PostgreSQL sessions blocked by pid ${blockerPid}.`);
}

describe('US2 concurrency, activation, closure, security-wait and scheduling races on PostgreSQL (T027)', () => {
  const f = setupPhase3HttpFixture('2026-08-21T12:00:00.000Z');
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  let season: Awaited<ReturnType<typeof preparePhase5Workflow>>;
  let officer: Phase3AuthTokens;
  let managerA: Phase3AuthTokens;
  let managerB: Phase3AuthTokens;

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
    officer = await f.authenticate(f.staff.registrationOfficerA);
    managerA = await f.authenticate(f.staff.seasonManagerA);
    managerB = await f.authenticate(f.staff.seasonManagerB);
  });

  afterAll(async () => {
    await pool.end();
  });

  async function submitPendingMatch(
    matchIndex: number,
    options: { homeGoals?: number; awayGoals?: number; kickoff?: string; end?: string } = {},
  ) {
    const match = season.matches[matchIndex];
    const kickoff = options.kickoff ?? '2026-08-20T10:00:00Z';
    const end = options.end ?? '2026-08-20T12:00:00Z';
    const homeGoals = options.homeGoals ?? 0;
    const awayGoals = options.awayGoals ?? 0;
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
          actualKickoff: kickoff,
          actualEnd: end,
        },
        randomUUID(),
      )
      .expect(200);
    const homePlayer = season.clubs.find((c) => c.clubId === match.home.clubId)!;
    const awayPlayer = season.clubs.find((c) => c.clubId === match.away.clubId)!;
    const goals = [
      ...Array.from({ length: homeGoals }, (_, index) => ({
        appearancePlayerId: homePlayer.playerId,
        goalTypeId: season.goalType,
        mainMinute: 10 + index * 5,
        addedMinute: 0,
      })),
      ...Array.from({ length: awayGoals }, (_, index) => ({
        appearancePlayerId: awayPlayer.playerId,
        goalTypeId: season.goalType,
        mainMinute: 50 + index * 5,
        addedMinute: 0,
      })),
    ];
    await f
      .apiRequest(
        officer,
        'patch',
        path,
        {
          expectedRevision: '2',
          expectedCaseRevision: '2',
          content: {
            enteredHomeScore: homeGoals,
            enteredAwayScore: awayGoals,
            refereeName: `Trọng tài trận ${matchIndex + 1}`,
            originalReportReference: `BM3-RACE-${matchIndex + 1}`,
            signatureCrossChecked: true,
            appearances: [
              {
                playerId: homePlayer.playerId,
                clubId: homePlayer.clubId,
                registrationVersionId: homePlayer.registrationVersionId,
                matchPositionCode: 'GK',
              },
              {
                playerId: awayPlayer.playerId,
                clubId: awayPlayer.clubId,
                registrationVersionId: awayPlayer.registrationVersionId,
                matchPositionCode: 'GK',
              },
            ],
            goals,
          },
        },
        randomUUID(),
      )
      .expect(200);
    const draft = (await f.apiRequest(officer, 'get', path).expect(200)).body.data;
    const validation = (
      await f
        .apiRequest(officer, 'post', `${path}/validate`, { expectedRevision: draft.revision })
        .expect(200)
    ).body.data;
    expect(validation.blockingCount).toBe(0);
    await f
      .apiRequest(officer, 'post', `${path}/submit`, {
        expectedRevision: draft.revision,
        expectedCaseRevision: draft.expectedCaseRevision,
        expectedMatchRevision: draft.expectedMatchRevision,
        reviewedContentDigest: validation.contentDigest,
        reviewedBasisDigest: validation.basisDigest,
      })
      .expect(200);
    const reviewed = (await f.apiRequest(managerA, 'get', path).expect(200)).body.data;
    const input: OfficialDecision = {
      expectedRevision: reviewed.revision,
      expectedCaseRevision: reviewed.expectedCaseRevision,
      expectedMatchRevision: reviewed.expectedMatchRevision,
      submittedVersionId: reviewed.id,
      reviewedContentDigest: reviewed.contentDigest,
      reviewedBasisDigest: reviewed.currentBasisDigest,
    };
    return { id: String(made.id), matchId: match.matchId, path, reviewed, input };
  }

  async function seasonReaderState() {
    const seasonRow = await pool.query(
      `SELECT statistics_revision::text AS revision, current_regulation_version_id::text AS regulation, state
       FROM season WHERE id=$1`,
      [season.seasonId],
    );
    const matches = await pool.query(
      `SELECT id::text, official_report_version_id::text AS official, revision::text
       FROM match WHERE season_id=$1 ORDER BY id`,
      [season.seasonId],
    );
    const freezes = await pool.query(
      `SELECT first_official_report_version_id::text AS report, ranking_regulation_version_id::text AS regulation
       FROM season_result_freeze WHERE season_id=$1`,
      [season.seasonId],
    );
    const clubs = await pool.query(
      `SELECT club_id::text AS club, played, wins, draws, losses, goals_for, goals_against, goal_difference, points::text, source_revision::text
       FROM club_season_stats WHERE season_id=$1 ORDER BY club_id`,
      [season.seasonId],
    );
    const players = await pool.query(
      `SELECT player_id::text AS player, goals, clean_sheets, source_revision::text
       FROM player_season_stats WHERE season_id=$1 ORDER BY player_id`,
      [season.seasonId],
    );
    const audits = await pool.query(
      `SELECT count(*)::int AS confirmed_count FROM audit_record WHERE season_id=$1 AND action_code='OFFICIAL_RESULT_CONFIRMED'`,
      [season.seasonId],
    );
    return {
      season: seasonRow.rows[0],
      matches: matches.rows,
      freezes: freezes.rows,
      clubs: clubs.rows,
      players: players.rows,
      confirmedAudits: audits.rows[0].confirmed_count as number,
    };
  }

  it('serializes two competing Managers confirming the same Match: one 200 and one 409 with single contribution', async () => {
    const report = await submitPendingMatch(0, { homeGoals: 1, awayGoals: 0 });
    const blocker = await pool.connect();
    await blocker.query('BEGIN');
    const blockerPid = (await blocker.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
    await blocker.query('SELECT id FROM season WHERE id=$1 FOR UPDATE', [season.seasonId]);
    const p1 = f
      .apiRequest(managerA, 'post', `${report.path}/confirm`, report.input, randomUUID())
      .then((res) => res);
    const p2 = f
      .apiRequest(managerB, 'post', `${report.path}/confirm`, report.input, randomUUID())
      .then((res) => res);
    try {
      await waitForBlockedCount(pool, blockerPid, 2);
    } finally {
      await blocker.query('ROLLBACK');
      blocker.release();
    }
    const [r1, r2] = await Promise.all([p1, p2]);
    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);
    const state = await seasonReaderState();
    expect(state.season.revision).toBe('1');
    expect(state.freezes).toHaveLength(1);
    expect(state.freezes[0].report).toBe(report.id);
    expect(state.confirmedAudits).toBe(1);
    const homeStats = state.clubs.find((c) => c.club === season.matches[0].home.clubId)!;
    const awayStats = state.clubs.find((c) => c.club === season.matches[0].away.clubId)!;
    expect(homeStats).toMatchObject({
      played: 1,
      wins: 1,
      goals_for: 1,
      points: '3',
      source_revision: '1',
    });
    expect(awayStats).toMatchObject({
      played: 1,
      losses: 1,
      goals_against: 1,
      points: '0',
      source_revision: '1',
    });
  });

  it('settles same-account same-intent concurrent confirmation once with identical bounded acknowledgements', async () => {
    const report = await submitPendingMatch(0, { homeGoals: 0, awayGoals: 0 });
    const key = randomUUID();
    const blocker = await pool.connect();
    await blocker.query('BEGIN');
    const blockerPid = (await blocker.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
    await blocker.query('SELECT id FROM season WHERE id=$1 FOR UPDATE', [season.seasonId]);
    const p1 = f
      .apiRequest(managerA, 'post', `${report.path}/confirm`, report.input, key)
      .then((res) => res);
    const p2 = f
      .apiRequest(managerA, 'post', `${report.path}/confirm`, report.input, key)
      .then((res) => res);
    try {
      await waitForBlockedCount(pool, blockerPid, 2);
    } finally {
      await blocker.query('ROLLBACK');
      blocker.release();
    }
    const [r1, r2] = await Promise.all([p1, p2]);
    expect([r1.status, r2.status]).toEqual([200, 200]);
    expect(r1.body.data).toEqual(r2.body.data);
    const state = await seasonReaderState();
    expect(state.season.revision).toBe('1');
    expect(state.freezes).toHaveLength(1);
    expect(state.confirmedAudits).toBe(1);
  });

  it('serializes concurrent confirmations of two distinct Matches in one season without lost updates', async () => {
    // Match 0: Club 0 (home) beats Club 1 (away) 1-0. Match 1: Club 1 (home) draws Club 0 (away) 0-0.
    const report0 = await submitPendingMatch(0, { homeGoals: 1, awayGoals: 0 });
    const report1 = await submitPendingMatch(1, {
      homeGoals: 0,
      awayGoals: 0,
      kickoff: '2026-08-20T14:00:00Z',
      end: '2026-08-20T16:00:00Z',
    });
    const blocker = await pool.connect();
    await blocker.query('BEGIN');
    const blockerPid = (await blocker.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
    await blocker.query('SELECT id FROM season WHERE id=$1 FOR UPDATE', [season.seasonId]);
    const p0 = f
      .apiRequest(managerA, 'post', `${report0.path}/confirm`, report0.input, randomUUID())
      .then((res) => res);
    const p1 = f
      .apiRequest(managerB, 'post', `${report1.path}/confirm`, report1.input, randomUUID())
      .then((res) => res);
    try {
      await waitForBlockedCount(pool, blockerPid, 2);
    } finally {
      await blocker.query('ROLLBACK');
      blocker.release();
    }
    const [r0, r1] = await Promise.all([p0, p1]);
    expect([r0.status, r1.status]).toEqual([200, 200]);
    const state = await seasonReaderState();
    expect(state.season.revision).toBe('2');
    expect(state.freezes).toHaveLength(1);
    expect([report0.id, report1.id]).toContain(state.freezes[0].report);
    expect(state.confirmedAudits).toBe(2);
    expect(state.matches.find((m) => m.id === report0.matchId)?.official).toBe(report0.id);
    expect(state.matches.find((m) => m.id === report1.matchId)?.official).toBe(report1.id);
    const club0 = state.clubs.find((c) => c.club === season.matches[0].home.clubId)!;
    const club1 = state.clubs.find((c) => c.club === season.matches[0].away.clubId)!;
    // Club 0: 1 win (3pts, GF1/GA0) + 1 draw (1pt, GF0/GA0) = MP2 W1 D1 L0 GF1 GA0 GD1 4pts
    // Club 1: 1 loss (0pts, GF0/GA1) + 1 draw (1pt, GF0/GA0) = MP2 W0 D1 L1 GF0 GA1 GD-1 1pt
    expect(club0).toMatchObject({
      played: 2,
      wins: 1,
      draws: 1,
      losses: 0,
      goals_for: 1,
      goals_against: 0,
      goal_difference: 1,
      points: '4',
      source_revision: '2',
    });
    expect(club1).toMatchObject({
      played: 2,
      wins: 0,
      draws: 1,
      losses: 1,
      goals_for: 0,
      goals_against: 1,
      goal_difference: -1,
      points: '1',
      source_revision: '2',
    });
    const player0 = state.players.find((p) => p.player === season.clubs[0].playerId)!;
    const player1 = state.players.find((p) => p.player === season.clubs[1].playerId)!;
    expect(player0).toMatchObject({ goals: 1, clean_sheets: 2, source_revision: '2' });
    expect(player1).toMatchObject({ goals: 0, clean_sheets: 1, source_revision: '2' });
  });

  it('races confirmation against a regulation becoming due and approved while waiting on the Season lock', async () => {
    const report = await submitPendingMatch(0, { homeGoals: 1, awayGoals: 0 });
    const currentReg = await f.database.client.regulationVersion.findUniqueOrThrow({
      where: { id: season.regulationId },
    });
    const waitingId = randomUUID();
    const dueAt = new Date('2026-08-21T11:30:00.000Z');
    await f.database.client.regulationVersion.create({
      data: {
        id: waitingId,
        seasonId: season.seasonId,
        caseId: currentReg.caseId,
        versionNumber: 3,
        preparedBy: officer.accountId,
        state: 'DRAFT',
        effectiveMode: 'SCHEDULED',
        proposedEffectiveAt: dueAt,
        squadLimit: currentReg.squadLimit,
        nonHomegrownLimit: currentReg.nonHomegrownLimit,
        homegrownSeasons: currentReg.homegrownSeasons,
        homegrownMonths: currentReg.homegrownMonths,
        homegrownAgeStart: currentReg.homegrownAgeStart,
        homegrownAgeEnd: currentReg.homegrownAgeEnd,
        u21Cutoff: currentReg.u21Cutoff,
        clubCount: currentReg.clubCount,
        formatCode: currentReg.formatCode,
        legs: currentReg.legs,
        plannedMinutes: currentReg.plannedMinutes,
        preparationMinutes: currentReg.preparationMinutes,
        releaseMinutes: currentReg.releaseMinutes,
        winPoints: 4,
        drawPoints: 2,
        lossPoints: 0,
        qualificationCount: currentReg.qualificationCount,
        relegationCount: currentReg.relegationCount,
      },
    });
    await f.database.client.rankingPriority.createMany({
      data: [
        { versionId: waitingId, position: 1, criterionCode: 'POINTS' },
        { versionId: waitingId, position: 2, criterionCode: 'GOAL_DIFFERENCE' },
        { versionId: waitingId, position: 3, criterionCode: 'GOALS_FOR' },
      ],
    });
    await f.database.client.goalType.createMany({
      data: [
        {
          regulationVersionId: waitingId,
          code: 'A',
          name: 'Ordinary goal',
          isOwnGoal: false,
          enabled: true,
        },
        {
          regulationVersionId: waitingId,
          code: 'C',
          name: 'Own goal',
          isOwnGoal: true,
          enabled: true,
        },
      ],
    });
    await f.database.client.cardType.create({
      data: {
        regulationVersionId: waitingId,
        code: 'Y',
        name: 'Yellow card',
        meaning: 'YELLOW',
        enabled: true,
      },
    });
    await f.database.client.registrationWindow.createMany({
      data: [
        {
          regulationVersionId: waitingId,
          intakeKind: 'CLUB_APPLICATION',
          opensAt: new Date('2026-06-01T00:00:00Z'),
          closesAt: new Date('2026-07-31T00:00:00Z'),
        },
        {
          regulationVersionId: waitingId,
          intakeKind: 'PLAYER_CHANGE',
          opensAt: new Date('2026-06-01T00:00:00Z'),
          closesAt: new Date('2026-07-31T00:00:00Z'),
        },
      ],
    });
    // Hold the Season lock while confirmation queues, then commit APPROVED_WAITING inside the blocker
    // so confirmation must observe the newly committed due regulation after lock wait without stale reads.
    const blocker = await pool.connect();
    await blocker.query('BEGIN');
    const blockerPid = (await blocker.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
    await blocker.query('SELECT id FROM season WHERE id=$1 FOR UPDATE', [season.seasonId]);
    const confirmPromise = f
      .apiRequest(managerA, 'post', `${report.path}/confirm`, report.input, randomUUID())
      .then((res) => res);
    try {
      await waitForBlockedBy(pool, blockerPid);
      await blocker.query(
        `UPDATE regulation_version
            SET state = 'APPROVED_WAITING',
                submitted_at = '2026-08-21T10:00:00.000Z',
                approved_at = '2026-08-21T10:30:00.000Z',
                decided_at = '2026-08-21T10:30:00.000Z',
                decided_by = $2,
                decision_reason = 'Quy định mới có hiệu lực trước xác nhận đầu tiên.'
          WHERE id = $1`,
        [waitingId, managerA.accountId],
      );
      await blocker.query('COMMIT');
    } catch (error) {
      await blocker.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      blocker.release();
    }
    const res = await confirmPromise;
    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe(report.id);
    const state = await seasonReaderState();
    expect(state.season.regulation).toBe(waitingId);
    expect(state.freezes).toEqual([{ report: report.id, regulation: waitingId }]);
    const homeStats = state.clubs.find((c) => c.club === season.matches[0].home.clubId)!;
    // Frozen waiting regulation has winPoints = 4, while kickoff catalog stays on regulation 1.
    expect(homeStats).toMatchObject({ played: 1, wins: 1, points: '4', source_revision: '1' });
  });

  it('rejects confirmation when the season closes while waiting on the Season lock', async () => {
    const report = await submitPendingMatch(0);
    const blocker = await pool.connect();
    await blocker.query('BEGIN');
    const blockerPid = (await blocker.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
    await blocker.query('SELECT id FROM season WHERE id=$1 FOR UPDATE', [season.seasonId]);
    const response = f
      .apiRequest(managerA, 'post', `${report.path}/confirm`, report.input, randomUUID())
      .then((res) => res);
    try {
      await waitForBlockedBy(pool, blockerPid);
      await blocker.query("UPDATE season SET state='CLOSED', revision=revision+1 WHERE id=$1", [
        season.seasonId,
      ]);
      await blocker.query('COMMIT');
    } catch (error) {
      await blocker.query('ROLLBACK');
      throw error;
    } finally {
      blocker.release();
    }
    expect((await response).status).toBe(409);
    const state = await seasonReaderState();
    expect(state.season.state).toBe('CLOSED');
    expect(state.season.revision).toBe('0');
    expect(state.freezes).toEqual([]);
    expect(state.confirmedAudits).toBe(0);
  });

  it('rejects confirmation when the deciding account is locked and session invalidated during security-lock wait', async () => {
    const report = await submitPendingMatch(0);
    const blocker = await pool.connect();
    await blocker.query('BEGIN');
    const blockerPid = (await blocker.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
    await blocker.query('SELECT id FROM account WHERE id=$1 FOR UPDATE', [managerA.accountId]);
    const response = f
      .apiRequest(managerA, 'post', `${report.path}/confirm`, report.input, randomUUID())
      .then((res) => res);
    try {
      await waitForBlockedBy(pool, blockerPid);
      await blocker.query("UPDATE account SET state='LOCKED', revision=revision+1 WHERE id=$1", [
        managerA.accountId,
      ]);
      await blocker.query(
        'UPDATE "session" SET revoked_at=clock_timestamp() WHERE account_id=$1 AND revoked_at IS NULL',
        [managerA.accountId],
      );
      await blocker.query('COMMIT');
    } catch (error) {
      await blocker.query('ROLLBACK');
      throw error;
    } finally {
      blocker.release();
    }
    expect([401, 403]).toContain((await response).status);
    const state = await seasonReaderState();
    expect(state.season.revision).toBe('0');
    expect(state.freezes).toEqual([]);
    expect(state.confirmedAudits).toBe(0);
  });

  it('allows valid UC14 adjustment on unstarted Match B after Match A is official and blocks Match A (FR-059)', async () => {
    const reportA = await submitPendingMatch(0);
    await f
      .apiRequest(managerA, 'post', `${reportA.path}/confirm`, reportA.input, randomUUID())
      .expect(200);
    await f.database.client.seasonRoleAssignment.create({
      data: {
        accountId: officer.accountId,
        seasonId: season.seasonId,
        roleCode: 'SCHEDULING_OFFICER',
        grantedBy: f.staff.admin,
        grantedAt: await f.database.now(),
      },
    });
    const initial = await f.database.client.scheduleVersion.findUniqueOrThrow({
      where: { id: season.scheduleId },
    });
    await f.database.client.scheduleCase.update({
      where: { id: initial.caseId },
      data: { currentApprovedVersionId: initial.id },
    });
    const revB = await f.database.client.matchScheduleRevision.findUniqueOrThrow({
      where: { id: season.matches[1].revisionId },
    });
    const created = (
      await f
        .apiRequest(
          officer,
          'post',
          `/seasons/${season.seasonId}/schedule-adjustment-requests`,
          {
            action: 'ALLOCATE',
            reason: 'Điều chỉnh lịch trận B chưa bắt đầu sau khi trận A chính thức',
            items: [
              {
                matchId: season.matches[1].matchId,
                expectedMatchRevision: '1',
                expectedScheduleRevisionId: season.matches[1].revisionId,
                proposedAt: '2026-12-22T10:00:00Z',
                proposedStadiumId: revB.stadiumId,
              },
            ],
          },
          randomUUID(),
        )
        .expect(201)
    ).body.data;
    const validationB = (
      await f
        .apiRequest(officer, 'post', `/schedule-adjustment-requests/${created.id}/validate`, {
          versionId: created.relatedId,
          expectedRevision: created.revision,
        })
        .expect(200)
    ).body.data;
    expect(validationB.isValid).toBe(true);
    // Attempting UC14 targeting already-official Match A (with Match A's fresh revision) must fail.
    const matchARow = await f.database.client.match.findUniqueOrThrow({
      where: { id: season.matches[0].matchId },
    });
    const createdA = await f.apiRequest(
      officer,
      'post',
      `/seasons/${season.seasonId}/schedule-adjustment-requests`,
      {
        action: 'ALLOCATE',
        reason: 'Thử điều chỉnh trận A đã có kết quả chính thức',
        items: [
          {
            matchId: season.matches[0].matchId,
            expectedMatchRevision: matchARow.revision.toString(),
            expectedScheduleRevisionId: matchARow.currentScheduleRevisionId!,
            proposedAt: '2026-12-25T10:00:00Z',
            proposedStadiumId: revB.stadiumId,
          },
        ],
      },
      randomUUID(),
    );
    if (createdA.status === 201) {
      const validationA = (
        await f
          .apiRequest(
            officer,
            'post',
            `/schedule-adjustment-requests/${createdA.body.data.id}/validate`,
            {
              versionId: createdA.body.data.relatedId,
              expectedRevision: createdA.body.data.revision,
            },
          )
          .expect(200)
      ).body.data;
      expect(validationA.isValid).toBe(false);
    } else {
      expect([400, 409]).toContain(createdA.status);
    }
  });

  it('serializes reversal submission against UC18 confirmation: exactly one commits and loser reloads (T045)', async () => {
    const report = await submitPendingMatch(0, { homeGoals: 1, awayGoals: 0 });
    const match = season.matches[0];
    const reversal = (
      await f
        .apiRequest(
          officer,
          'post',
          `/matches/${match.matchId}/progression-corrections`,
          {
            expectedMatchRevision: report.input.expectedMatchRevision,
            reviewedScheduleRevisionId: match.revisionId,
            reviewedReportVersionId: report.id,
            proposedState: 'IN_PROGRESS',
            correctionReason: 'Đua tranh giữa nộp đảo tiến trình và xác nhận UC18',
            supportingBasis: 'Biên bản sân',
          },
          randomUUID(),
        )
        .expect(201)
    ).body.data;
    const draft = (
      await f
        .apiRequest(officer, 'get', `/progression-correction-versions/${reversal.id}`)
        .expect(200)
    ).body.data;
    const blocker = await pool.connect();
    await blocker.query('BEGIN');
    const blockerPid = (await blocker.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
    await blocker.query('SELECT id FROM season WHERE id=$1 FOR UPDATE', [season.seasonId]);
    const pSubmit = f
      .apiRequest(officer, 'post', `/progression-correction-versions/${reversal.id}/submit`, {
        expectedRevision: draft.revision,
        expectedCaseRevision: draft.expectedCaseRevision,
        expectedMatchRevision: draft.expectedMatchRevision,
        reviewedContentDigest: draft.contentDigest,
        reviewedBasisDigest: draft.currentBasisDigest,
      })
      .then((res) => res);
    const pConfirm = f
      .apiRequest(managerA, 'post', `${report.path}/confirm`, report.input, randomUUID())
      .then((res) => res);
    try {
      await waitForBlockedCount(pool, blockerPid, 2);
    } finally {
      await blocker.query('ROLLBACK');
      blocker.release();
    }
    const [rSubmit, rConfirm] = await Promise.all([pSubmit, pConfirm]);
    expect([rSubmit.status, rConfirm.status].sort((a, b) => a - b)).toEqual([200, 409]);
    const state = await seasonReaderState();
    const revRow = (
      await pool.query('SELECT state FROM match_progression_correction_version WHERE id=$1', [
        reversal.id,
      ])
    ).rows[0];
    if (rConfirm.status === 200) {
      expect(rSubmit.body.error?.code).toBeTruthy();
      expect(state.matches.find((m) => m.id === match.matchId)?.official).toBe(report.id);
      expect(revRow.state).toBe('DRAFT');
      // Losing Officer reloads proposal and sees official blocker with SUBMIT disabled.
      const reloadedProposal = (
        await f
          .apiRequest(officer, 'get', `/progression-correction-versions/${reversal.id}`)
          .expect(200)
      ).body.data;
      expect(reloadedProposal.state).toBe('DRAFT');
      expect(reloadedProposal.allowedActions).not.toContain('SUBMIT');
      expect(reloadedProposal.blockedReasons).toContain('OFFICIAL_RESULT_EXISTS');
    } else {
      expect(rConfirm.body.error?.code).toBeTruthy();
      expect(state.matches.find((m) => m.id === match.matchId)?.official).toBeNull();
      expect(revRow.state).toBe('PENDING');
      // Losing Manager reloads report and sees pending progression blocker with CONFIRM disabled.
      const reloadedReport = (await f.apiRequest(managerA, 'get', report.path).expect(200)).body
        .data;
      expect(reloadedReport.state).toBe('PENDING');
      expect(reloadedReport.allowedActions).not.toContain('CONFIRM');
      expect(reloadedReport.blockedReasons).toContain('PENDING_PROGRESSION_CORRECTION');
    }
  });

  it('serializes competing Managers approving the same progression reversal and settles same-account replay once (T045)', async () => {
    const report = await submitPendingMatch(0, { homeGoals: 0, awayGoals: 0 });
    const match = season.matches[0];
    const reversal = (
      await f
        .apiRequest(
          officer,
          'post',
          `/matches/${match.matchId}/progression-corrections`,
          {
            expectedMatchRevision: report.input.expectedMatchRevision,
            reviewedScheduleRevisionId: match.revisionId,
            reviewedReportVersionId: report.id,
            proposedState: 'IN_PROGRESS',
            correctionReason: 'Hai quản lý cùng phê duyệt đảo tiến trình',
            supportingBasis: 'Biên bản sân',
          },
          randomUUID(),
        )
        .expect(201)
    ).body.data;
    const draft = (
      await f
        .apiRequest(officer, 'get', `/progression-correction-versions/${reversal.id}`)
        .expect(200)
    ).body.data;
    await f
      .apiRequest(officer, 'post', `/progression-correction-versions/${reversal.id}/submit`, {
        expectedRevision: draft.revision,
        expectedCaseRevision: draft.expectedCaseRevision,
        expectedMatchRevision: draft.expectedMatchRevision,
        reviewedContentDigest: draft.contentDigest,
        reviewedBasisDigest: draft.currentBasisDigest,
      })
      .expect(200);
    const pending = (
      await f
        .apiRequest(managerA, 'get', `/progression-correction-versions/${reversal.id}`)
        .expect(200)
    ).body.data;
    const approveBody = {
      expectedRevision: pending.revision,
      expectedCaseRevision: pending.expectedCaseRevision,
      expectedMatchRevision: pending.expectedMatchRevision,
      submittedVersionId: reversal.id,
      reviewedContentDigest: pending.contentDigest,
      reviewedBasisDigest: pending.currentBasisDigest,
    };
    const blocker = await pool.connect();
    await blocker.query('BEGIN');
    const blockerPid = (await blocker.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
    await blocker.query('SELECT id FROM season WHERE id=$1 FOR UPDATE', [season.seasonId]);
    const keyA = randomUUID();
    const p1 = f
      .apiRequest(
        managerA,
        'post',
        `/progression-correction-versions/${reversal.id}/approve`,
        approveBody,
        keyA,
      )
      .then((res) => res);
    const p1Replay = f
      .apiRequest(
        managerA,
        'post',
        `/progression-correction-versions/${reversal.id}/approve`,
        approveBody,
        keyA,
      )
      .then((res) => res);
    const p2 = f
      .apiRequest(
        managerB,
        'post',
        `/progression-correction-versions/${reversal.id}/approve`,
        approveBody,
        randomUUID(),
      )
      .then((res) => res);
    try {
      await waitForBlockedCount(pool, blockerPid, 3);
    } finally {
      await blocker.query('ROLLBACK');
      blocker.release();
    }
    const [r1, r1Replay, r2] = await Promise.all([p1, p1Replay, p2]);
    if (r1.status === 200) {
      expect(r1Replay.status).toBe(200);
      expect(r1Replay.body.data).toEqual(r1.body.data);
      expect(r2.status).toBe(409);
      expect(r2.body.error?.code).toBeTruthy();
      // Losing Manager B reloads proposal and sees APPROVED state with no further decision actions.
      const reloaded = (
        await f
          .apiRequest(managerB, 'get', `/progression-correction-versions/${reversal.id}`)
          .expect(200)
      ).body.data;
      expect(reloaded.state).toBe('APPROVED');
      expect(reloaded.allowedActions).not.toContain('APPROVE');
    } else {
      expect(r2.status).toBe(200);
      expect([r1.status, r1Replay.status]).toEqual([409, 409]);
      expect(r1.body.error?.code).toBeTruthy();
      const reloaded = (
        await f
          .apiRequest(managerA, 'get', `/progression-correction-versions/${reversal.id}`)
          .expect(200)
      ).body.data;
      expect(reloaded.state).toBe('APPROVED');
      expect(reloaded.allowedActions).not.toContain('APPROVE');
    }
    const matchRow = (
      await pool.query('SELECT state, actual_end FROM match WHERE id=$1', [match.matchId])
    ).rows[0];
    expect(matchRow).toMatchObject({ state: 'IN_PROGRESS', actual_end: null });
    const returnCount = (
      await pool.query(
        'SELECT count(*)::int AS n FROM match_report_progression_return WHERE match_id=$1',
        [match.matchId],
      )
    ).rows[0].n;
    expect(returnCount).toBe(1);
    const reverseAudits = (
      await pool.query(
        "SELECT count(*)::int AS n FROM audit_record WHERE season_id=$1 AND action_code='MATCH_ACTUAL_REVERSED'",
        [season.seasonId],
      )
    ).rows[0].n;
    expect(reverseAudits).toBe(1);
  });

  it('serializes reversal approval to NOT_STARTED against explicit progression start/end without stale mutation (T045)', async () => {
    const match = season.matches[0];
    const draftReport = (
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
    await f
      .apiRequest(
        officer,
        'post',
        `/matches/${match.matchId}/progression/start`,
        {
          reportVersionId: draftReport.id,
          expectedReportRevision: '1',
          expectedMatchRevision: '1',
          reviewedScheduleRevisionId: match.revisionId,
          actualKickoff: '2026-08-20T10:00:00Z',
        },
        randomUUID(),
      )
      .expect(200);
    const reversal = (
      await f
        .apiRequest(
          officer,
          'post',
          `/matches/${match.matchId}/progression-corrections`,
          {
            expectedMatchRevision: '2',
            reviewedScheduleRevisionId: match.revisionId,
            proposedState: 'NOT_STARTED',
            correctionReason: 'Đua tranh đảo về chưa bắt đầu và ghi nhận kết thúc',
            supportingBasis: 'Biên bản sân',
          },
          randomUUID(),
        )
        .expect(201)
    ).body.data;
    const rDraft = (
      await f
        .apiRequest(officer, 'get', `/progression-correction-versions/${reversal.id}`)
        .expect(200)
    ).body.data;
    await f
      .apiRequest(officer, 'post', `/progression-correction-versions/${reversal.id}/submit`, {
        expectedRevision: rDraft.revision,
        expectedCaseRevision: rDraft.expectedCaseRevision,
        expectedMatchRevision: rDraft.expectedMatchRevision,
        reviewedContentDigest: rDraft.contentDigest,
        reviewedBasisDigest: rDraft.currentBasisDigest,
      })
      .expect(200);
    const pending = (
      await f
        .apiRequest(managerA, 'get', `/progression-correction-versions/${reversal.id}`)
        .expect(200)
    ).body.data;
    const reportDetail = (
      await f.apiRequest(officer, 'get', `/match-report-versions/${draftReport.id}`).expect(200)
    ).body.data;
    const blocker = await pool.connect();
    await blocker.query('BEGIN');
    const blockerPid = (await blocker.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
    await blocker.query('SELECT id FROM season WHERE id=$1 FOR UPDATE', [season.seasonId]);
    const pApprove = f
      .apiRequest(
        managerA,
        'post',
        `/progression-correction-versions/${reversal.id}/approve`,
        {
          expectedRevision: pending.revision,
          expectedCaseRevision: pending.expectedCaseRevision,
          expectedMatchRevision: pending.expectedMatchRevision,
          submittedVersionId: reversal.id,
          reviewedContentDigest: pending.contentDigest,
          reviewedBasisDigest: pending.currentBasisDigest,
        },
        randomUUID(),
      )
      .then((res) => res);
    const pEnd = f
      .apiRequest(
        officer,
        'post',
        `/matches/${match.matchId}/progression/end`,
        {
          reportVersionId: draftReport.id,
          expectedReportRevision: reportDetail.revision,
          expectedMatchRevision: reportDetail.expectedMatchRevision,
          reviewedScheduleRevisionId: match.revisionId,
          actualEnd: '2026-08-20T12:00:00Z',
        },
        randomUUID(),
      )
      .then((res) => res);
    try {
      await waitForBlockedCount(pool, blockerPid, 2);
    } finally {
      await blocker.query('ROLLBACK');
      blocker.release();
    }
    const [rApprove, rEnd] = await Promise.all([pApprove, pEnd]);
    expect(rApprove.status).toBe(200);
    expect(rEnd.status).toBe(409);
    expect(rEnd.body.error?.code).toBeTruthy();
    const matchRow = (
      await pool.query('SELECT state, actual_kickoff, actual_end FROM match WHERE id=$1', [
        match.matchId,
      ])
    ).rows[0];
    expect(matchRow).toEqual({ state: 'NOT_STARTED', actual_kickoff: null, actual_end: null });
    // Losing Officer reloads report and sees reverted NOT_STARTED state without END action.
    const reloadedReport = (
      await f.apiRequest(officer, 'get', `/match-report-versions/${draftReport.id}`).expect(200)
    ).body.data;
    expect(reloadedReport.match.state).toBe('NOT_STARTED');
    expect(reloadedReport.allowedActions).not.toContain('END');
  });

  it('serializes concurrent UC14 Postpone approval against progression/start on the same Match (T045)', async () => {
    const match = season.matches[0];
    await f.database.client.seasonRoleAssignment.create({
      data: {
        accountId: officer.accountId,
        seasonId: season.seasonId,
        roleCode: 'SCHEDULING_OFFICER',
        grantedBy: f.staff.admin,
        grantedAt: await f.database.now(),
      },
    });
    const initial = await f.database.client.scheduleVersion.findUniqueOrThrow({
      where: { id: season.scheduleId },
    });
    await f.database.client.scheduleCase.update({
      where: { id: initial.caseId },
      data: { currentApprovedVersionId: initial.id },
    });
    // Create report draft (Match stays NOT_STARTED, revision 1).
    const draftReport = (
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
    const reportDetail = (
      await f.apiRequest(officer, 'get', `/match-report-versions/${draftReport.id}`).expect(200)
    ).body.data;
    // Prepare and submit UC14 POSTPONE request on the same NOT_STARTED Match.
    const created = (
      await f
        .apiRequest(
          officer,
          'post',
          `/seasons/${season.seasonId}/schedule-adjustment-requests`,
          {
            action: 'POSTPONE',
            reason: 'Tranh chấp hoãn trận với ghi nhận bắt đầu thực tế',
            items: [
              {
                matchId: match.matchId,
                expectedMatchRevision: '1',
                expectedScheduleRevisionId: match.revisionId,
              },
            ],
          },
          randomUUID(),
        )
        .expect(201)
    ).body.data;
    await f
      .apiRequest(officer, 'post', `/schedule-adjustment-requests/${created.id}/submit`, {
        versionId: created.relatedId,
        expectedRevision: created.revision,
      })
      .expect(200);
    const reqDetail = (
      await f.apiRequest(managerA, 'get', `/schedule-adjustment-requests/${created.id}`).expect(200)
    ).body.data;
    const version = reqDetail.version;

    const blocker = await pool.connect();
    await blocker.query('BEGIN');
    const blockerPid = (await blocker.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
    await blocker.query('SELECT id FROM season WHERE id=$1 FOR UPDATE', [season.seasonId]);
    const pPostpone = f
      .apiRequest(
        managerA,
        'post',
        `/schedule-adjustment-requests/${created.id}/approve`,
        {
          submittedVersionId: version.id,
          expectedRevision: version.revision,
          reviewedContentDigest: version.reviewedContentDigest,
          reviewedBasisDigest: version.currentBasisDigest,
          acknowledgedOutsideSeasonItemIds: [],
          noPlayEvidence: [
            {
              matchId: match.matchId,
              summary: 'Xác nhận thời tiết xấu trước giờ thi đấu',
              reference: 'EV-RACE-POSTPONE',
            },
          ],
        },
        randomUUID(),
      )
      .then((res) => res);
    const pStart = f
      .apiRequest(
        officer,
        'post',
        `/matches/${match.matchId}/progression/start`,
        {
          reportVersionId: draftReport.id,
          expectedReportRevision: reportDetail.revision,
          expectedMatchRevision: '1',
          reviewedScheduleRevisionId: match.revisionId,
          actualKickoff: '2026-08-20T10:00:00Z',
        },
        randomUUID(),
      )
      .then((res) => res);
    try {
      await waitForBlockedCount(pool, blockerPid, 2);
    } finally {
      await blocker.query('ROLLBACK');
      blocker.release();
    }
    const [rPostpone, rStart] = await Promise.all([pPostpone, pStart]);
    expect([rPostpone.status, rStart.status].sort((a, b) => a - b)).toEqual([200, 409]);
    const matchRow = (
      await pool.query('SELECT state, actual_kickoff FROM match WHERE id=$1', [match.matchId])
    ).rows[0];
    if (rPostpone.status === 200) {
      expect(rStart.body.error?.code).toBeTruthy();
      expect(matchRow).toEqual({ state: 'POSTPONED', actual_kickoff: null });
      // Losing Officer reloads report summary and sees POSTPONED state blocking progression start.
      const reloaded = (
        await f.apiRequest(officer, 'get', `/match-report-versions/${draftReport.id}`).expect(200)
      ).body.data;
      expect(reloaded.match.state).toBe('POSTPONED');
      expect(reloaded.allowedActions).not.toContain('START');
    } else {
      expect(rPostpone.body.error?.code).toBeTruthy();
      expect(matchRow.state).toBe('IN_PROGRESS');
      expect(matchRow.actual_kickoff).toBeTruthy();
      // Losing Manager reloads schedule request and sees Match already IN_PROGRESS.
      const reloadedReq = (
        await f
          .apiRequest(managerA, 'get', `/schedule-adjustment-requests/${created.id}`)
          .expect(200)
      ).body.data;
      expect(reloadedReq.version.state).toBe('PENDING');
    }
  });
});

describe('T060 source and eligibility-review serialization on PostgreSQL', () => {
  const f = setupPhase3HttpFixture('2026-08-21T12:00:00.000Z');
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  afterAll(async () => {
    await pool.end();
  });
  async function pendingReview(now = '2026-08-21T12:00:00.000Z') {
    f.clock.set(new Date(now));
    const built = await createOfficialEligibilitySeasonFixture(f, pool, {
      withSummary: true,
      includeResultsRoles: true,
      withRegistrationWindows: true,
    });
    const grantee = await f.authenticate(f.staff.playerMasterGrantee);
    const playerId = built.season.clubs[0].playerId;
    await f
      .apiRequest(grantee, 'patch', `/players/${playerId}`, {
        expectedRevision: '1',
        fullName: 'Corrected source player name',
        correctionReason: 'Certified source correction',
        correctionBasis: 'Certified registry',
      })
      .expect(200);
    const officer = await f.authenticate(f.staff.registrationOfficerA);
    const list = (
      await f
        .apiRequest(officer, 'get', `/seasons/${built.season.seasonId}/result-eligibility-reviews`)
        .expect(200)
    ).body.data.items;
    return { ...built, grantee, playerId, ...(await submitEligibilityReviewHttp(f, list[0].id)) };
  }
  it('T060 serializes a new genuine source cause against no-impact approval without losing either cause', async () => {
    const p = await pendingReview();
    const blocker = await pool.connect();
    try {
      await blocker.query('BEGIN');
      const pid = (await blocker.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
      await blocker.query('SELECT id FROM season WHERE id=$1 FOR UPDATE', [p.season.seasonId]);
      const decide = f
        .apiRequest(p.manager, 'post', `${p.path}/decide`, p.intent, randomUUID())
        .then((r) => r);
      const source = f
        .apiRequest(p.grantee, 'patch', `/players/${p.playerId}`, {
          expectedRevision: '2',
          birthDate: '1998-01-01',
          correctionReason: 'Second independently retained cause',
          correctionBasis: 'New certified registry',
        })
        .then((r) => r);
      await waitForBlockedCount(pool, pid, 2);
      await blocker.query('COMMIT');
      const [decision, correction] = await Promise.all([decide, source]);
      expect(correction.status).toBe(200);
      expect([200, 409]).toContain(decision.status);
      const list = (
        await f
          .apiRequest(p.officer, 'get', `/seasons/${p.season.seasonId}/result-eligibility-reviews`)
          .expect(200)
      ).body.data.items;
      expect(list).toHaveLength(2);
      expect(list.every((row: { holdState: string }) => row.holdState === 'OPEN')).toBe(true);
    } finally {
      try {
        await blocker.query('ROLLBACK');
      } finally {
        blocker.release();
      }
    }
  });
  it('T060 refuses resolution if the season closes while the decision waits for its Season lock', async () => {
    const p = await pendingReview();
    const blocker = await pool.connect();
    try {
      await blocker.query('BEGIN');
      const pid = (await blocker.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
      await blocker.query('SELECT id FROM season WHERE id=$1 FOR UPDATE', [p.season.seasonId]);
      const response = f
        .apiRequest(p.manager, 'post', `${p.path}/decide`, p.intent, randomUUID())
        .then((r) => r);
      await waitForBlockedBy(pool, pid);
      await blocker.query("UPDATE season SET state='CLOSED',revision=revision+1 WHERE id=$1", [
        p.season.seasonId,
      ]);
      await blocker.query('COMMIT');
      expect((await response).status).toBe(409);
      const detail = (await f.apiRequest(p.manager, 'get', p.path).expect(200)).body.data;
      expect(detail).toMatchObject({ state: 'PENDING', holdState: 'OPEN', allowedActions: [] });
    } finally {
      try {
        await blocker.query('ROLLBACK');
      } finally {
        blocker.release();
      }
    }
  });
  it('T060 serializes historical review against a real paired transfer without reattributing the appearance', async () => {
    const p = await pendingReview('2026-08-21T12:00:00.000Z');
    await f.database.client.seasonRoleAssignment.createMany({
      data: [
        {
          accountId: f.staff.registrationOfficerA,
          seasonId: p.season.seasonId,
          roleCode: 'REGISTRATION_OFFICER',
          grantedBy: f.staff.admin,
          grantedAt: await f.database.now(),
        },
      ],
      skipDuplicates: true,
    });
    const officer = await f.authenticate(f.staff.registrationOfficerA);
    const blocker = await pool.connect();
    try {
      await blocker.query('BEGIN');
      const pid = (await blocker.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
      await blocker.query('SELECT id FROM season WHERE id=$1 FOR UPDATE', [p.season.seasonId]);
      const decide = f
        .apiRequest(p.manager, 'post', `${p.path}/decide`, p.intent, randomUUID())
        .then((r) => r);
      const transfer = f
        .apiRequest(
          officer,
          'post',
          `/player-registrations/${p.season.clubs[0].registrationId}/transfer`,
          {
            oldVersionId: p.season.clubs[0].registrationVersionId,
            expectedRevision: '1',
            effectiveMode: 'IMMEDIATE',
            destinationSeasonId: p.season.seasonId,
            destinationClubId: p.season.clubs[1].clubId,
            shirtNumber: 2,
            nonHomegrownOptIn: true,
            reason: 'Transfer after the retained historical kickoff',
          },
          randomUUID(),
        )
        .then((r) => r);
      await waitForBlockedCount(pool, pid, 2);
      await blocker.query('COMMIT');
      const [decision, moved] = await Promise.all([decide, transfer]);
      if (moved.status !== 200)
        throw new Error(`Transfer fixture failed: ${JSON.stringify(moved.body.error)}`);
      expect(moved.status).toBe(200);
      expect([200, 409]).toContain(decision.status);
      const list = (
        await f
          .apiRequest(officer, 'get', `/seasons/${p.season.seasonId}/result-eligibility-reviews`)
          .expect(200)
      ).body.data.items;
      expect(list).toEqual([
        expect.objectContaining({ affectedReportVersionId: p.report.versionId, holdState: 'OPEN' }),
      ]);
    } finally {
      try {
        await blocker.query('ROLLBACK');
      } finally {
        blocker.release();
      }
    }
  });
  it('T060 serializes UC19 replacement against a no-impact decision and keeps the original cause open', async () => {
    const p = await pendingReview();
    let prepared!: () => void,
      failed!: (error: unknown) => void,
      proceed!: (allowed: boolean) => void;
    const ready = new Promise<void>((resolve, reject) => {
      prepared = resolve;
      failed = reject;
    });
    const gate = new Promise<boolean>((resolve) => {
      proceed = resolve;
    });
    // Observe helper rejection immediately, including failure before the preparation callback.
    const replacement = replaceOfficialReferenceHttp(
      f,
      p.season.seasonId,
      p.report.matchId,
      p.report.versionId,
      async () => {
        prepared();
        if (!(await gate)) throw new Error('UC19 race setup cancelled');
      },
    );
    const observedReplacement = replacement.then(
      (value) => ({ value }),
      (error: unknown) => {
        failed(error);
        return { error };
      },
    );
    try {
      await ready;
      const blocker = await pool.connect();
      try {
        await blocker.query('BEGIN');
        const pid = (await blocker.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
        await blocker.query('SELECT id FROM season WHERE id=$1 FOR UPDATE', [p.season.seasonId]);
        const decision = f
          .apiRequest(p.manager, 'post', `${p.path}/decide`, p.intent, randomUUID())
          .then((r) => r);
        proceed(true);
        await waitForBlockedCount(pool, pid, 2);
        await blocker.query('COMMIT');
        const [result, successor] = await Promise.all([decision, replacement]);
        expect([200, 409]).toContain(result.status);
        const detail = (
          await f
            .apiRequest(p.officer, 'get', `/result-eligibility-reviews/${p.pending.caseId}`)
            .expect(200)
        ).body.data;
        expect(detail).toMatchObject({
          affectedReportVersionId: p.report.versionId,
          assessedReportVersionId: successor,
          holdState: 'OPEN',
        });
      } finally {
        try {
          await blocker.query('ROLLBACK');
        } finally {
          blocker.release();
        }
      }
    } finally {
      // A failed blocker acquisition cancels approval rather than leaving the helper suspended.
      proceed(false);
      await observedReplacement;
    }
  });
  it('T060 a concurrent summary reconfirmation requirement survives exact hold release', async () => {
    const p = await pendingReview();
    const blocker = await pool.connect();
    try {
      await blocker.query('BEGIN');
      const pid = (await blocker.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
      await blocker.query('SELECT id FROM season WHERE id=$1 FOR UPDATE', [p.season.seasonId]);
      const decision = f
        .apiRequest(p.manager, 'post', `${p.path}/decide`, p.intent, randomUUID())
        .then((r) => r);
      await waitForBlockedBy(pool, pid);
      await blocker.query(
        'UPDATE season_summary_case SET needs_reconfirmation=true,revision=revision+1 WHERE season_id=$1',
        [p.season.seasonId],
      );
      await blocker.query('COMMIT');
      const result = await decision;
      if (result.status !== 200)
        throw new Error(`Summary/activation decision failed: ${JSON.stringify(result.body.error)}`);
      expect(result.status).toBe(200);
      const lifecycle = (
        await f
          .apiRequest(p.manager, 'get', `/seasons/${p.season.seasonId}/lifecycle-requests`)
          .expect(200)
      ).body.data;
      expect(lifecycle.readiness).toBe('SUMMARY_REQUIRED');
    } finally {
      try {
        await blocker.query('ROLLBACK');
      } finally {
        blocker.release();
      }
    }
  });
  it('T060 rechecks newly due regulation activation after lock waiting without restoring the old summary basis', async () => {
    const p = await pendingReview();
    const current = await f.database.client.regulationVersion.findUniqueOrThrow({
      where: { id: p.season.regulationId },
    });
    const waitingId = randomUUID();
    const nextNumber =
      (
        await f.database.client.regulationVersion.aggregate({
          where: { caseId: current.caseId },
          _max: { versionNumber: true },
        })
      )._max.versionNumber! + 1;
    const due = new Date('2026-08-21T11:58:00Z');
    await f.database.client.regulationVersion.create({
      data: {
        ...current,
        id: waitingId,
        versionNumber: nextNumber,
        revision: 1n,
        state: 'DRAFT',
        submittedAt: null,
        decidedAt: null,
        decidedBy: null,
        decisionReason: null,
        approvedAt: null,
        activeFrom: null,
        activeUntil: null,
        effectiveMode: 'SCHEDULED',
        proposedEffectiveAt: due,
      },
    });
    const priorities = await f.database.client.rankingPriority.findMany({
      where: { versionId: current.id },
    });
    const goals = await f.database.client.goalType.findMany({
      where: { regulationVersionId: current.id },
    });
    const cards = await f.database.client.cardType.findMany({
      where: { regulationVersionId: current.id },
    });
    const windows = await f.database.client.registrationWindow.findMany({
      where: { regulationVersionId: current.id },
    });
    await f.database.client.rankingPriority.createMany({
      data: priorities.map((row) => ({ ...row, versionId: waitingId })),
    });
    await f.database.client.goalType.createMany({
      data: goals.map((row) => ({ ...row, id: randomUUID(), regulationVersionId: waitingId })),
    });
    await f.database.client.cardType.createMany({
      data: cards.map((row) => ({ ...row, id: randomUUID(), regulationVersionId: waitingId })),
    });
    await f.database.client.registrationWindow.createMany({
      data: windows.map((row) => ({ ...row, id: randomUUID(), regulationVersionId: waitingId })),
    });
    const blocker = await pool.connect();
    try {
      await blocker.query('BEGIN');
      const pid = (await blocker.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
      await blocker.query('SELECT id FROM season WHERE id=$1 FOR UPDATE', [p.season.seasonId]);
      const decision = f
        .apiRequest(p.manager, 'post', `${p.path}/decide`, p.intent, randomUUID())
        .then((r) => r);
      await waitForBlockedBy(pool, pid);
      await blocker.query(
        "UPDATE regulation_version SET state='APPROVED_WAITING',submitted_at=$2,approved_at=$2,decided_at=$2,decided_by=$3,decision_reason='Fixture due approval' WHERE id=$1",
        [waitingId, new Date('2026-08-21T11:57:00Z'), f.staff.seasonManagerA],
      );
      await blocker.query('COMMIT');
      const activationResult = await decision;
      if (activationResult.status !== 200)
        throw new Error(
          `Activation decision failed: ${JSON.stringify(activationResult.body.error)}`,
        );
      expect(activationResult.status).toBe(200);
      const lifecycle = (
        await f
          .apiRequest(p.manager, 'get', `/seasons/${p.season.seasonId}/lifecycle-requests`)
          .expect(200)
      ).body.data;
      expect(lifecycle.readiness).toBe('SUMMARY_REQUIRED');
    } finally {
      try {
        await blocker.query('ROLLBACK');
      } finally {
        blocker.release();
      }
    }
  });
});
