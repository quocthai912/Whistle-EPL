import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { setupPhase3HttpFixture, type Phase3AuthTokens } from './phase-3-fixtures';
import { preparePhase5Workflow } from '../fixtures/phase-5-workflow';
import { readPublicSeasonSchedule } from '../../src/scheduling/schedule-projection';

describe('US6 schedule anomaly reconciliation contract, lineage, occupancy and rollback tests (T047)', () => {
  const f = setupPhase3HttpFixture('2026-08-21T12:00:00.000Z');
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  let season: Awaited<ReturnType<typeof preparePhase5Workflow>>;
  let officer: Phase3AuthTokens;
  let manager: Phase3AuthTokens;
  let outsider: Phase3AuthTokens;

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
    await f.database.client.seasonRoleAssignment.createMany({
      data: [
        {
          accountId: f.staff.registrationOfficerA,
          seasonId: season.seasonId,
          roleCode: 'SCHEDULING_OFFICER',
          grantedBy: f.staff.admin,
          grantedAt: await f.database.now(),
        },
      ],
    });
    const initial = await f.database.client.scheduleVersion.findUniqueOrThrow({
      where: { id: season.scheduleId },
    });
    await f.database.client.scheduleCase.update({
      where: { id: initial.caseId },
      data: { currentApprovedVersionId: initial.id },
    });
    officer = await f.authenticate(f.staff.registrationOfficerA);
    manager = await f.authenticate(f.staff.seasonManagerA);
    outsider = await f.authenticate(f.staff.admin);
  });

  afterAll(async () => {
    await pool.end();
  });

  /** Creates an approved UC14 revision R2 moving Match 0 to a future slot with no-play evidence. */
  async function createErroneousScheduleR2(
    matchIndex = 0,
    futureAt = '2026-09-15T10:00:00.000Z',
    options: { action?: 'ALLOCATE' | 'POSTPONE' } = {},
  ) {
    const match = season.matches[matchIndex];
    const r1 = await f.database.client.matchScheduleRevision.findUniqueOrThrow({
      where: { id: match.revisionId },
    });
    const action = options.action ?? 'ALLOCATE';
    const created = (
      await f
        .apiRequest(
          officer,
          'post',
          `/seasons/${season.seasonId}/schedule-adjustment-requests`,
          {
            action,
            reason:
              action === 'POSTPONE'
                ? 'Hoãn trận đấu thử nghiệm'
                : 'Điều chỉnh nhầm trận sang tương lai dù trận đã diễn ra',
            items: [
              {
                matchId: match.matchId,
                expectedMatchRevision: '1',
                expectedScheduleRevisionId: r1.id,
                ...(action === 'ALLOCATE'
                  ? { proposedAt: futureAt, proposedStadiumId: r1.stadiumId }
                  : {}),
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
    const detail = (
      await f.apiRequest(manager, 'get', `/schedule-adjustment-requests/${created.id}`).expect(200)
    ).body.data;
    const version = detail.version;
    await f
      .apiRequest(
        manager,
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
              summary: 'Xác minh nhầm từ phòng điều hành cho rằng trận chưa diễn ra',
              reference: 'EV-NOPLAY-R2',
            },
          ],
        },
        randomUUID(),
      )
      .expect(200);
    const updatedMatch = await f.database.client.match.findUniqueOrThrow({
      where: { id: match.matchId },
    });
    return {
      match: updatedMatch,
      r1Id: r1.id,
      r2Id: updatedMatch.currentScheduleRevisionId!,
      stadiumId: r1.stadiumId!,
      futureAt,
    };
  }

  async function prepareReportDraft(
    matchId: string,
    matchRevision: string,
    reviewedScheduleId: string,
    options: {
      kickoff: string;
      end: string;
      homeGoals?: number;
      awayGoals?: number;
      discrepancyReason?: string;
      historicalScheduleRevisionId?: string;
      reconciliationRequested?: boolean;
      recordProgression?: boolean;
    },
  ) {
    const match = season.matches.find((m) => m.matchId === matchId)!;
    const created = (
      await f
        .apiRequest(
          officer,
          'post',
          `/matches/${matchId}/report-versions`,
          { expectedMatchRevision: matchRevision },
          randomUUID(),
        )
        .expect(201)
    ).body.data;
    const reportPath = `/match-report-versions/${created.id}`;
    if (options.recordProgression !== false) {
      await f
        .apiRequest(
          officer,
          'post',
          `/matches/${matchId}/progression/record-completed`,
          {
            reportVersionId: created.id,
            expectedReportRevision: '1',
            expectedMatchRevision: matchRevision,
            reviewedScheduleRevisionId: reviewedScheduleId,
            actualKickoff: options.kickoff,
            actualEnd: options.end,
          },
          randomUUID(),
        )
        .expect(200);
    }
    const homePlayer = season.clubs.find((c) => c.clubId === match.home.clubId)!;
    const awayPlayer = season.clubs.find((c) => c.clubId === match.away.clubId)!;
    const homeGoals = options.homeGoals ?? 1;
    const awayGoals = options.awayGoals ?? 0;
    const current = (await f.apiRequest(officer, 'get', reportPath).expect(200)).body.data;
    await f
      .apiRequest(
        officer,
        'patch',
        reportPath,
        {
          expectedRevision: current.revision,
          expectedCaseRevision: current.expectedCaseRevision,
          ...(options.discrepancyReason !== undefined ||
          options.historicalScheduleRevisionId !== undefined ||
          options.reconciliationRequested !== undefined
            ? { reviewedScheduleRevisionId: reviewedScheduleId }
            : {}),
          content: {
            enteredHomeScore: homeGoals,
            enteredAwayScore: awayGoals,
            refereeName: 'Trọng tài đối soát lịch',
            originalReportReference: 'BM3-RECON-01',
            signatureCrossChecked: true,
            ...(options.discrepancyReason !== undefined
              ? { discrepancyReason: options.discrepancyReason }
              : {}),
            ...(options.historicalScheduleRevisionId !== undefined
              ? { historicalScheduleRevisionId: options.historicalScheduleRevisionId }
              : {}),
            ...(options.reconciliationRequested !== undefined
              ? { reconciliationRequested: options.reconciliationRequested }
              : {}),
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
            goals: [
              ...Array.from({ length: homeGoals }, (_, i) => ({
                appearancePlayerId: homePlayer.playerId,
                goalTypeId: season.goalType,
                mainMinute: 15 + i * 5,
                addedMinute: 0,
              })),
              ...Array.from({ length: awayGoals }, (_, i) => ({
                appearancePlayerId: awayPlayer.playerId,
                goalTypeId: season.goalType,
                mainMinute: 65 + i * 5,
                addedMinute: 0,
              })),
            ],
          },
        },
        randomUUID(),
      )
      .expect(200);
    return { id: String(created.id), path: reportPath };
  }

  it('reconciles R1 -> erroneous R2 -> current-time RELEASED R3 on UC18, frees occupancy for another Match, preserves V1 provenance on later UC19 V2 and exposes safe history/public projection', async () => {
    const r2 = await createErroneousScheduleR2(0, '2026-09-15T10:00:00.000Z');
    const report = await prepareReportDraft(r2.match.id, r2.match.revision.toString(), r2.r2Id, {
      kickoff: '2026-08-20T10:00:00.000Z',
      end: '2026-08-20T12:00:00.000Z',
      homeGoals: 1,
      awayGoals: 0,
      discrepancyReason: 'Trận đã diễn ra theo R1; R2 ghi nhận nhầm sau khi trận đã đá',
      historicalScheduleRevisionId: r2.r1Id,
      reconciliationRequested: true,
    });

    const draft = (await f.apiRequest(officer, 'get', report.path).expect(200)).body.data;
    const validated = (
      await f
        .apiRequest(officer, 'post', `${report.path}/validate`, {
          expectedRevision: draft.revision,
        })
        .expect(200)
    ).body.data;
    expect(validated.blockingCount).toBe(0);
    await f
      .apiRequest(officer, 'post', `${report.path}/submit`, {
        expectedRevision: draft.revision,
        expectedCaseRevision: draft.expectedCaseRevision,
        expectedMatchRevision: draft.expectedMatchRevision,
        reviewedContentDigest: validated.contentDigest,
        reviewedBasisDigest: validated.basisDigest,
      })
      .expect(200);

    // Outsider cannot read reconciliation details (404 concealment).
    await f.apiRequest(outsider, 'get', report.path).expect(404);

    // Independent Manager reviews reconciliation evidence on V1 and confirms V1.
    const pendingV1 = (await f.apiRequest(manager, 'get', report.path).expect(200)).body.data;
    expect(pendingV1.scheduleBasis).toMatchObject({
      reviewedScheduleRevisionId: r2.r2Id,
      historicalScheduleRevisionId: r2.r1Id,
      reconciliationRequested: true,
    });
    // Reviewer detail should expose structured reconciliation evidence (T048/T049 contract target).
    expect(pendingV1.reconciliationReview).toMatchObject({
      historicalScheduleRevisionId: r2.r1Id,
      erroneousScheduleRevisionId: r2.r2Id,
      noPlayEvidenceSummary: expect.stringContaining('chưa diễn ra'),
    });

    await f
      .apiRequest(
        manager,
        'post',
        `${report.path}/confirm`,
        {
          expectedRevision: pendingV1.revision,
          expectedCaseRevision: pendingV1.expectedCaseRevision,
          expectedMatchRevision: pendingV1.expectedMatchRevision,
          submittedVersionId: report.id,
          reviewedContentDigest: pendingV1.contentDigest,
          reviewedBasisDigest: pendingV1.currentBasisDigest,
        },
        randomUUID(),
      )
      .expect(200);

    // Verify R1, R2 immutable and R3 created with third origin (reconciliation_id) & RELEASED state.
    const revisions = (
      await pool.query(
        `SELECT id::text, number, allocation_state, initial_version_id::text, change_version_id::text, reconciliation_id::text, created_at
         FROM match_schedule_revision WHERE match_id=$1 ORDER BY number ASC`,
        [r2.match.id],
      )
    ).rows;
    expect(revisions).toHaveLength(3);
    expect(revisions[0]).toMatchObject({ id: r2.r1Id, number: 1, allocation_state: 'ALLOCATED' });
    expect(revisions[1]).toMatchObject({ id: r2.r2Id, number: 2, allocation_state: 'ALLOCATED' });
    expect(revisions[2]).toMatchObject({
      number: 3,
      allocation_state: 'RELEASED',
      initial_version_id: null,
      change_version_id: null,
    });
    expect(revisions[2].reconciliation_id).toBeTruthy();
    const r3Id = revisions[2].id as string;
    const matchAfter = await f.database.client.match.findUniqueOrThrow({
      where: { id: r2.match.id },
    });
    expect(matchAfter.currentScheduleRevisionId).toBe(r3Id);
    expect(matchAfter.officialReportVersionId).toBe(report.id);

    // Freed occupancy: unstarted Match 1 can now be scheduled into R2's exact future slot & stadium!
    const match1 = season.matches[1];
    const adj1 = (
      await f
        .apiRequest(
          officer,
          'post',
          `/seasons/${season.seasonId}/schedule-adjustment-requests`,
          {
            action: 'ALLOCATE',
            reason: 'Sử dụng lại khung giờ và sân vừa giải phóng từ R2',
            items: [
              {
                matchId: match1.matchId,
                expectedMatchRevision: '1',
                expectedScheduleRevisionId: match1.revisionId,
                proposedAt: r2.futureAt,
                proposedStadiumId: r2.stadiumId,
              },
            ],
          },
          randomUUID(),
        )
        .expect(201)
    ).body.data;
    const adjValidation = (
      await f
        .apiRequest(officer, 'post', `/schedule-adjustment-requests/${adj1.id}/validate`, {
          versionId: adj1.relatedId,
          expectedRevision: adj1.revision,
        })
        .expect(200)
    ).body.data;
    expect(adjValidation.isValid).toBe(true);

    // Public schedule projection shows R3 reconciled status without leaking private evidence.
    const publicSchedule = await readPublicSeasonSchedule(f.database.client, season.seasonId);
    const pubMatch0 = publicSchedule.find((m) => m.id === r2.match.id)!;
    expect(pubMatch0.scheduleStatusText).toContain('đối soát');
    expect(JSON.stringify(pubMatch0)).not.toContain('EV-NOPLAY-R2');

    // History includes MATCH_SCHEDULE_RECONCILED.
    const history = (
      await f.apiRequest(manager, 'get', `/matches/${r2.match.id}/result-history`).expect(200)
    ).body.data as { actionCode: string }[];
    expect(history.map((h) => h.actionCode)).toContain('MATCH_SCHEDULE_RECONCILED');

    // Later ordinary UC19 V2 reviews current R3, preserves V1 as reconciliation authorizer, counts ONLY V2.
    const summaryAfter = (
      await f.apiRequest(manager, 'get', `/matches/${r2.match.id}/report`).expect(200)
    ).body.data;
    const v2 = (
      await f
        .apiRequest(
          manager,
          'post',
          `/matches/${r2.match.id}/result-corrections`,
          {
            expectedMatchRevision: summaryAfter.match.revision,
            expectedCaseRevision: summaryAfter.reportCase.revision,
            baseOfficialReportVersionId: report.id,
            correctionReason: 'Điều chỉnh tỷ số thường sau đối soát lịch',
          },
          randomUUID(),
        )
        .expect(201)
    ).body.data;
    const v2Draft = (await f.apiRequest(manager, 'get', `/result-corrections/${v2.id}`).expect(200))
      .body.data;
    expect(v2Draft.scheduleBasis.reviewedScheduleRevisionId).toBe(r3Id);
    expect(v2Draft.scheduleBasis.reconciliationRequested).toBe(false);
    await f
      .apiRequest(
        manager,
        'patch',
        `/result-corrections/${v2.id}`,
        {
          expectedRevision: v2Draft.revision,
          expectedCaseRevision: v2Draft.expectedCaseRevision,
          content: { enteredHomeScore: 0, enteredAwayScore: 0, goals: [] },
        },
        randomUUID(),
      )
      .expect(200);
    const v2Saved = (await f.apiRequest(manager, 'get', `/result-corrections/${v2.id}`).expect(200))
      .body.data;
    const v2Val = (
      await f
        .apiRequest(manager, 'post', `/result-corrections/${v2.id}/validate`, {
          expectedRevision: v2Saved.revision,
        })
        .expect(200)
    ).body.data;
    expect(v2Val.blockingCount).toBe(0);
    await f
      .apiRequest(manager, 'post', `/result-corrections/${v2.id}/submit`, {
        expectedRevision: v2Saved.revision,
        expectedCaseRevision: v2Saved.expectedCaseRevision,
        expectedMatchRevision: v2Saved.expectedMatchRevision,
        baseOfficialReportVersionId: report.id,
        reviewedContentDigest: v2Val.contentDigest,
        reviewedBasisDigest: v2Val.basisDigest,
      })
      .expect(200);

    // Second independent manager approves V2.
    await f.database.client.seasonRoleAssignment.create({
      data: {
        accountId: f.staff.seasonManagerB,
        seasonId: season.seasonId,
        roleCode: 'SEASON_MANAGER',
        grantedBy: f.staff.admin,
        grantedAt: await f.database.now(),
      },
    });
    const managerB = await f.authenticate(f.staff.seasonManagerB);
    const v2Pending = (
      await f.apiRequest(managerB, 'get', `/result-corrections/${v2.id}`).expect(200)
    ).body.data;
    await f
      .apiRequest(
        managerB,
        'post',
        `/result-corrections/${v2.id}/approve`,
        {
          expectedRevision: v2Pending.revision,
          expectedCaseRevision: v2Pending.expectedCaseRevision,
          expectedMatchRevision: v2Pending.expectedMatchRevision,
          submittedVersionId: v2.id,
          baseOfficialReportVersionId: report.id,
          reviewedContentDigest: v2Pending.contentDigest,
          reviewedBasisDigest: v2Pending.currentBasisDigest,
        },
        randomUUID(),
      )
      .expect(200);

    // Reconciliation provenance STILL points to original V1; statistics reflect ONLY V2 (0-0 draw -> 1 pt each).
    const recon = (
      await pool.query(
        'SELECT authorizing_report_version_id::text AS auth_id FROM match_schedule_reconciliation WHERE match_id=$1',
        [r2.match.id],
      )
    ).rows;
    expect(recon).toEqual([{ auth_id: report.id }]);
    const stats = (
      await pool.query(
        'SELECT played, wins, draws, points::text FROM club_season_stats WHERE season_id=$1 ORDER BY club_id',
        [season.seasonId],
      )
    ).rows;
    expect(stats).toEqual([
      { played: 1, wins: 0, draws: 1, points: '1' },
      { played: 1, wins: 0, draws: 1, points: '1' },
    ]);
  });

  it('rolls back both reconciliation release and official result when reconciliation persistence fails', async () => {
    const r2 = await createErroneousScheduleR2(0, '2026-09-16T10:00:00.000Z');
    const report = await prepareReportDraft(r2.match.id, r2.match.revision.toString(), r2.r2Id, {
      kickoff: '2026-08-20T10:00:00.000Z',
      end: '2026-08-20T12:00:00.000Z',
      discrepancyReason: 'Kiểm thử rollback đối soát',
      historicalScheduleRevisionId: r2.r1Id,
      reconciliationRequested: true,
    });
    const draft = (await f.apiRequest(officer, 'get', report.path).expect(200)).body.data;
    const validated = (
      await f
        .apiRequest(officer, 'post', `${report.path}/validate`, {
          expectedRevision: draft.revision,
        })
        .expect(200)
    ).body.data;
    await f
      .apiRequest(officer, 'post', `${report.path}/submit`, {
        expectedRevision: draft.revision,
        expectedCaseRevision: draft.expectedCaseRevision,
        expectedMatchRevision: draft.expectedMatchRevision,
        reviewedContentDigest: validated.contentDigest,
        reviewedBasisDigest: validated.basisDigest,
      })
      .expect(200);
    const pendingV1 = (await f.apiRequest(manager, 'get', report.path).expect(200)).body.data;

    await pool.query(
      `CREATE FUNCTION t047_recon_fault() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'PRIVATE_T047_RECON'; END; $$;
       CREATE TRIGGER t047_recon_fault BEFORE INSERT ON match_schedule_reconciliation FOR EACH ROW EXECUTE FUNCTION t047_recon_fault()`,
    );
    try {
      const faultRes = await f
        .apiRequest(
          manager,
          'post',
          `${report.path}/confirm`,
          {
            expectedRevision: pendingV1.revision,
            expectedCaseRevision: pendingV1.expectedCaseRevision,
            expectedMatchRevision: pendingV1.expectedMatchRevision,
            submittedVersionId: report.id,
            reviewedContentDigest: pendingV1.contentDigest,
            reviewedBasisDigest: pendingV1.currentBasisDigest,
          },
          randomUUID(),
        )
        .expect(500);
      expect(JSON.stringify(faultRes.body)).not.toContain('PRIVATE_T047_RECON');
      const matchAfter = await f.database.client.match.findUniqueOrThrow({
        where: { id: r2.match.id },
      });
      expect(matchAfter.officialReportVersionId).toBeNull();
      expect(matchAfter.currentScheduleRevisionId).toBe(r2.r2Id);
      expect(
        await f.database.client.clubSeasonStats.count({ where: { seasonId: season.seasonId } }),
      ).toBe(0);
    } finally {
      await pool.query(
        'DROP TRIGGER IF EXISTS t047_recon_fault ON match_schedule_reconciliation; DROP FUNCTION IF EXISTS t047_recon_fault()',
      );
    }
  });

  it('rejects invalid historical schedule, Postponed bypass, and keeps ordinary same-day delay without allocation release', async () => {
    // 1. Invalid historical schedule (from another Match) -> rejected on save.
    const r2 = await createErroneousScheduleR2(0, '2026-09-17T10:00:00.000Z');
    const draft0 = (
      await f
        .apiRequest(
          officer,
          'post',
          `/matches/${r2.match.id}/report-versions`,
          { expectedMatchRevision: r2.match.revision.toString() },
          randomUUID(),
        )
        .expect(201)
    ).body.data;
    await f
      .apiRequest(
        officer,
        'patch',
        `/match-report-versions/${draft0.id}`,
        {
          expectedRevision: '1',
          expectedCaseRevision: '1',
          reviewedScheduleRevisionId: r2.r2Id,
          content: {
            discrepancyReason: 'Thử gắn lịch của trận khác',
            historicalScheduleRevisionId: season.matches[1].revisionId,
            reconciliationRequested: true,
          },
        },
        randomUUID(),
      )
      .expect(400);

    // 1b. Same-Match invalid historical schedule (citing erroneous R2 itself) -> rejected.
    await f
      .apiRequest(
        officer,
        'patch',
        `/match-report-versions/${draft0.id}`,
        {
          expectedRevision: '1',
          expectedCaseRevision: '1',
          reviewedScheduleRevisionId: r2.r2Id,
          content: {
            discrepancyReason: 'Thử gắn chính R2 làm lịch lịch sử',
            historicalScheduleRevisionId: r2.r2Id,
            reconciliationRequested: true,
          },
        },
        randomUUID(),
      )
      .expect(400);

    // 2. Postponed Match cannot bypass postponement via reconciliation or progression.
    const postponed = await createErroneousScheduleR2(1, '2026-09-18T10:00:00.000Z', {
      action: 'POSTPONE',
    });
    expect(postponed.match.state).toBe('POSTPONED');
    await f
      .apiRequest(
        officer,
        'post',
        `/matches/${postponed.match.id}/report-versions`,
        { expectedMatchRevision: postponed.match.revision.toString() },
        randomUUID(),
      )
      .expect(409);

    // 3. Ordinary same-day delay on R1 needs no discrepancy reason and creates NO reconciliation/release.
    const sql = await pool.connect();
    let freshSeason: Awaited<ReturnType<typeof preparePhase5Workflow>>;
    try {
      freshSeason = await preparePhase5Workflow(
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
    const m = freshSeason.matches[0];
    const delayDraft = (
      await f
        .apiRequest(
          officer,
          'post',
          `/matches/${m.matchId}/report-versions`,
          { expectedMatchRevision: '1' },
          randomUUID(),
        )
        .expect(201)
    ).body.data;
    // 30-minute same-day delay (10:30 instead of 10:00 UTC, same Vietnam local date 20/08/2026).
    await f
      .apiRequest(
        officer,
        'post',
        `/matches/${m.matchId}/progression/record-completed`,
        {
          reportVersionId: delayDraft.id,
          expectedReportRevision: '1',
          expectedMatchRevision: '1',
          reviewedScheduleRevisionId: m.revisionId,
          actualKickoff: '2026-08-20T10:30:00Z',
          actualEnd: '2026-08-20T12:30:00Z',
        },
        randomUUID(),
      )
      .expect(200);
    await f
      .apiRequest(
        officer,
        'patch',
        `/match-report-versions/${delayDraft.id}`,
        {
          expectedRevision: '2',
          expectedCaseRevision: '2',
          content: {
            enteredHomeScore: 0,
            enteredAwayScore: 0,
            refereeName: 'Trọng tài hoãn nhẹ trong ngày',
            originalReportReference: 'BM3-DELAY-01',
            signatureCrossChecked: true,
            appearances: freshSeason.clubs.map((c) => ({
              playerId: c.playerId,
              clubId: c.clubId,
              registrationVersionId: c.registrationVersionId,
              matchPositionCode: 'GK',
            })),
          },
        },
        randomUUID(),
      )
      .expect(200);
    const delayDetail = (
      await f.apiRequest(officer, 'get', `/match-report-versions/${delayDraft.id}`).expect(200)
    ).body.data;
    const delayVal = (
      await f
        .apiRequest(officer, 'post', `/match-report-versions/${delayDraft.id}/validate`, {
          expectedRevision: delayDetail.revision,
        })
        .expect(200)
    ).body.data;
    expect(delayVal.blockingCount).toBe(0);
    await f
      .apiRequest(officer, 'post', `/match-report-versions/${delayDraft.id}/submit`, {
        expectedRevision: delayDetail.revision,
        expectedCaseRevision: delayDetail.expectedCaseRevision,
        expectedMatchRevision: delayDetail.expectedMatchRevision,
        reviewedContentDigest: delayVal.contentDigest,
        reviewedBasisDigest: delayVal.basisDigest,
      })
      .expect(200);
    const delayPending = (
      await f.apiRequest(manager, 'get', `/match-report-versions/${delayDraft.id}`).expect(200)
    ).body.data;
    await f
      .apiRequest(
        manager,
        'post',
        `/match-report-versions/${delayDraft.id}/confirm`,
        {
          expectedRevision: delayPending.revision,
          expectedCaseRevision: delayPending.expectedCaseRevision,
          expectedMatchRevision: delayPending.expectedMatchRevision,
          submittedVersionId: delayDraft.id,
          reviewedContentDigest: delayPending.contentDigest,
          reviewedBasisDigest: delayPending.currentBasisDigest,
        },
        randomUUID(),
      )
      .expect(200);
    const revsAfterDelay = (
      await pool.query(
        'SELECT id::text, allocation_state FROM match_schedule_revision WHERE match_id=$1',
        [m.matchId],
      )
    ).rows;
    expect(revsAfterDelay).toEqual([{ id: m.revisionId, allocation_state: 'ALLOCATED' }]);
  });

  it('rejects stale reconciliation confirmation (409 BASIS_CHANGED) when reviewed basis digest does not match current PENDING basis (SC-005)', async () => {
    const r2 = await createErroneousScheduleR2(0, '2026-09-19T10:00:00.000Z');
    const report = await prepareReportDraft(r2.match.id, r2.match.revision.toString(), r2.r2Id, {
      kickoff: '2026-08-20T10:00:00Z',
      end: '2026-08-20T12:00:00Z',
      discrepancyReason:
        'Biên bản nộp với căn cứ R2 để kiểm chứng BASIS_CHANGED khi căn cứ thay đổi',
      historicalScheduleRevisionId: r2.r1Id,
      reconciliationRequested: true,
    });
    const draftDetail = (await f.apiRequest(officer, 'get', report.path).expect(200)).body.data;
    const validation = (
      await f
        .apiRequest(officer, 'post', `${report.path}/validate`, {
          expectedRevision: draftDetail.revision,
        })
        .expect(200)
    ).body.data;
    expect(validation.blockingCount).toBe(0);
    await f
      .apiRequest(officer, 'post', `${report.path}/submit`, {
        expectedRevision: draftDetail.revision,
        expectedCaseRevision: draftDetail.expectedCaseRevision,
        expectedMatchRevision: draftDetail.expectedMatchRevision,
        reviewedContentDigest: validation.contentDigest,
        reviewedBasisDigest: validation.basisDigest,
      })
      .expect(200);
    const pendingBefore = (await f.apiRequest(manager, 'get', report.path).expect(200)).body.data;
    expect(pendingBefore.state).toBe('PENDING');
    // Confirming a PENDING reconciliation report against an outdated reviewedBasisDigest must fail with 409 BASIS_CHANGED.
    const staleRes = await f
      .apiRequest(
        manager,
        'post',
        `${report.path}/confirm`,
        {
          expectedRevision: pendingBefore.revision,
          expectedCaseRevision: pendingBefore.expectedCaseRevision,
          expectedMatchRevision: pendingBefore.expectedMatchRevision,
          submittedVersionId: report.id,
          reviewedContentDigest: pendingBefore.contentDigest,
          reviewedBasisDigest: '0'.repeat(64),
        },
        randomUUID(),
      )
      .expect(409);
    expect(staleRes.body.error?.code).toBe('BASIS_CHANGED');
  });
});
