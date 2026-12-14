import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { setupPhase3HttpFixture, type Phase3AuthTokens } from './phase-3-fixtures';
import { preparePhase5Workflow } from '../fixtures/phase-5-workflow';

describe('US5 mistaken progression correction through protected HTTP and PostgreSQL (T041)', () => {
  const f = setupPhase3HttpFixture('2026-08-21T12:00:00.000Z');
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  let season: Awaited<ReturnType<typeof preparePhase5Workflow>>;
  let officer: Phase3AuthTokens;
  let officerB: Phase3AuthTokens;
  let managerA: Phase3AuthTokens;
  let managerB: Phase3AuthTokens;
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
          accountId: f.staff.registrationOfficerB,
          seasonId: season.seasonId,
          roleCode: 'RESULTS_OFFICER',
          grantedBy: f.staff.admin,
          grantedAt: await f.database.now(),
        },
        {
          accountId: f.staff.seasonManagerB,
          seasonId: season.seasonId,
          roleCode: 'SEASON_MANAGER',
          grantedBy: f.staff.admin,
          grantedAt: await f.database.now(),
        },
      ],
    });
    officer = await f.authenticate(f.staff.registrationOfficerA);
    officerB = await f.authenticate(f.staff.registrationOfficerB);
    managerA = await f.authenticate(f.staff.seasonManagerA);
    managerB = await f.authenticate(f.staff.seasonManagerB);
    outsider = await f.authenticate(f.staff.admin);
  });

  afterAll(async () => {
    await pool.end();
  });

  async function createCompletedDraftAndSubmit(matchIndex = 0, submit = true) {
    const match = season.matches[matchIndex];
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
    const reportPath = `/match-report-versions/${made.id}`;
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
    const homePlayer = season.clubs.find((c) => c.clubId === match.home.clubId)!;
    const awayPlayer = season.clubs.find((c) => c.clubId === match.away.clubId)!;
    await f
      .apiRequest(
        officer,
        'patch',
        reportPath,
        {
          expectedRevision: '2',
          expectedCaseRevision: '2',
          content: {
            enteredHomeScore: 1,
            enteredAwayScore: 0,
            refereeName: 'Trọng tài kiểm thử US5',
            originalReportReference: 'BM3-US5-V1',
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
            goals: [
              {
                appearancePlayerId: homePlayer.playerId,
                goalTypeId: season.goalType,
                mainMinute: 25,
                addedMinute: 0,
              },
            ],
          },
        },
        randomUUID(),
      )
      .expect(200);
    const draft = (await f.apiRequest(officer, 'get', reportPath).expect(200)).body.data;
    if (!submit) return { match, reportId: String(made.id), reportPath, detail: draft };
    const validation = (
      await f
        .apiRequest(officer, 'post', `${reportPath}/validate`, { expectedRevision: draft.revision })
        .expect(200)
    ).body.data;
    expect(validation.blockingCount).toBe(0);
    await f
      .apiRequest(officer, 'post', `${reportPath}/submit`, {
        expectedRevision: draft.revision,
        expectedCaseRevision: draft.expectedCaseRevision,
        expectedMatchRevision: draft.expectedMatchRevision,
        reviewedContentDigest: validation.contentDigest,
        reviewedBasisDigest: validation.basisDigest,
      })
      .expect(200);
    const pending = (await f.apiRequest(managerA, 'get', reportPath).expect(200)).body.data;
    return { match, reportId: String(made.id), reportPath, detail: pending };
  }

  async function matchReaderState(matchId: string, reportId?: string) {
    const matchRow = (
      await pool.query(
        `SELECT state, revision::text, actual_kickoff, actual_end, official_report_version_id::text AS official
         FROM match WHERE id=$1`,
        [matchId],
      )
    ).rows[0];
    const reportRow = reportId
      ? (
          await pool.query(
            `SELECT state, revision::text, decision_reason, entered_home_score, entered_away_score,
                    referee_name, original_report_reference,
                    (SELECT count(*)::int FROM appearance WHERE report_version_id=$1) AS appearances,
                    (SELECT count(*)::int FROM goal_event WHERE report_version_id=$1) AS goals
             FROM match_report_version WHERE id=$1`,
            [reportId],
          )
        ).rows[0]
      : null;
    const returns = (
      await pool.query(
        `SELECT report_version_id::text AS report_id, correction_version_id::text AS correction_id
         FROM match_report_progression_return WHERE match_id=$1`,
        [matchId],
      )
    ).rows;
    return { match: matchRow, report: reportRow, returns };
  }

  it('coexists in a separate pending slot, blocks UC18/submit/progression, atomically reverses Ended to In progress and returns pending report with immutable content', async () => {
    const {
      match,
      reportId,
      reportPath,
      detail: pendingReport,
    } = await createCompletedDraftAndSubmit(0, true);

    // 1. Draft reversal creates no gate and mutates no Match facts.
    const created = (
      await f
        .apiRequest(
          officer,
          'post',
          `/matches/${match.matchId}/progression-corrections`,
          {
            expectedMatchRevision: pendingReport.expectedMatchRevision,
            reviewedScheduleRevisionId: match.revisionId,
            reviewedReportVersionId: reportId,
            proposedState: 'IN_PROGRESS',
            correctionReason: 'Ghi nhầm giờ kết thúc khi trận đấu mới hết hiệp một',
            supportingBasis: 'Xác nhận trực tiếp từ giám sát trận đấu và trọng tài',
          },
          randomUUID(),
        )
        .expect(201)
    ).body.data;
    const proposalPath = `/progression-correction-versions/${created.id}`;

    // Verify list and detail projections.
    const listed = (
      await f
        .apiRequest(officer, 'get', `/matches/${match.matchId}/progression-corrections`)
        .expect(200)
    ).body;
    expect(listed.data).toHaveLength(1);
    expect(listed.data[0]).toMatchObject({
      id: created.id,
      versionNumber: 1,
      state: 'DRAFT',
      beforeState: 'ENDED',
      proposedState: 'IN_PROGRESS',
    });

    const draftProposal = (await f.apiRequest(officer, 'get', proposalPath).expect(200)).body.data;
    expect(draftProposal).toMatchObject({
      id: created.id,
      matchId: match.matchId,
      state: 'DRAFT',
      beforeState: 'ENDED',
      proposedState: 'IN_PROGRESS',
      reviewedReportVersionId: reportId,
    });
    expect(draftProposal.allowedActions).toEqual(expect.arrayContaining(['SAVE', 'SUBMIT']));

    // Match facts remain unchanged while Draft exists; report is not blocked by Draft reversal.
    const reportDuringDraft = (await f.apiRequest(managerA, 'get', reportPath).expect(200)).body
      .data;
    expect(reportDuringDraft.blockedReasons).not.toContain('PENDING_PROGRESSION_CORRECTION');

    // PATCH draft preserves Match facts and updates reason/basis.
    await f
      .apiRequest(officer, 'patch', proposalPath, {
        expectedRevision: draftProposal.revision,
        expectedCaseRevision: draftProposal.expectedCaseRevision,
        correctionReason: 'Ghi nhầm giờ kết thúc trận đấu (cập nhật biên bản giám sát)',
        supportingBasis: 'Báo cáo bổ sung của giám sát trận đấu số GS-01',
      })
      .expect(200);
    const revisedDraft = (await f.apiRequest(officer, 'get', proposalPath).expect(200)).body.data;
    expect(revisedDraft.revision).toBe('2');
    expect(revisedDraft.correctionReason).toBe(
      'Ghi nhầm giờ kết thúc trận đấu (cập nhật biên bản giám sát)',
    );
    expect(revisedDraft.supportingBasis).toBe('Báo cáo bổ sung của giám sát trận đấu số GS-01');

    // 2. Submit reversal into its own PENDING slot alongside PENDING initial report.
    await f
      .apiRequest(officer, 'post', `${proposalPath}/submit`, {
        expectedRevision: revisedDraft.revision,
        expectedCaseRevision: revisedDraft.expectedCaseRevision,
        expectedMatchRevision: revisedDraft.expectedMatchRevision,
        reviewedContentDigest: revisedDraft.contentDigest,
        reviewedBasisDigest: revisedDraft.currentBasisDigest,
      })
      .expect(200);

    const pendingProposal = (await f.apiRequest(managerA, 'get', proposalPath).expect(200)).body
      .data;
    expect(pendingProposal.state).toBe('PENDING');
    expect(pendingProposal.allowedActions).toEqual(
      expect.arrayContaining(['APPROVE', 'RETURN', 'REJECT']),
    );

    // Pending reversal blocks UC18 confirmation while keeping report PENDING.
    const reportDuringPending = (await f.apiRequest(managerA, 'get', reportPath).expect(200)).body
      .data;
    expect(reportDuringPending.blockedReasons).toContain('PENDING_PROGRESSION_CORRECTION');
    await f
      .apiRequest(
        managerA,
        'post',
        `${reportPath}/confirm`,
        {
          expectedRevision: reportDuringPending.revision,
          expectedCaseRevision: reportDuringPending.expectedCaseRevision,
          expectedMatchRevision: reportDuringPending.expectedMatchRevision,
          submittedVersionId: reportId,
          reviewedContentDigest: reportDuringPending.contentDigest,
          reviewedBasisDigest: reportDuringPending.currentBasisDigest,
        },
        randomUUID(),
      )
      .expect(409);

    // At most one pending reversal per Match.
    await f
      .apiRequest(
        officer,
        'post',
        `/matches/${match.matchId}/progression-corrections`,
        {
          expectedMatchRevision: pendingProposal.expectedMatchRevision,
          reviewedScheduleRevisionId: match.revisionId,
          reviewedReportVersionId: reportId,
          proposedState: 'NOT_STARTED',
          correctionReason: 'Đề nghị thứ hai bị chặn',
          supportingBasis: 'Căn cứ thử nghiệm',
        },
        randomUUID(),
      )
      .expect(409);

    // 3. Independent Manager approves reversal; Match facts & pending report return commit atomically.
    const approvalKey = randomUUID();
    const approved = (
      await f
        .apiRequest(
          managerA,
          'post',
          `${proposalPath}/approve`,
          {
            expectedRevision: pendingProposal.revision,
            expectedCaseRevision: pendingProposal.expectedCaseRevision,
            expectedMatchRevision: pendingProposal.expectedMatchRevision,
            submittedVersionId: created.id,
            reviewedContentDigest: pendingProposal.contentDigest,
            reviewedBasisDigest: pendingProposal.currentBasisDigest,
          },
          approvalKey,
        )
        .expect(200)
    ).body.data;
    expect(approved).toMatchObject({ id: created.id, relatedId: match.matchId });

    // Exact same-key replay returns identical bounded acknowledgement without double mutation.
    const replayed = (
      await f
        .apiRequest(
          managerA,
          'post',
          `${proposalPath}/approve`,
          {
            expectedRevision: pendingProposal.revision,
            expectedCaseRevision: pendingProposal.expectedCaseRevision,
            expectedMatchRevision: pendingProposal.expectedMatchRevision,
            submittedVersionId: created.id,
            reviewedContentDigest: pendingProposal.contentDigest,
            reviewedBasisDigest: pendingProposal.currentBasisDigest,
          },
          approvalKey,
        )
        .expect(200)
    ).body.data;
    expect(replayed).toEqual(approved);

    // Independent PostgreSQL reader verifies atomic fact reversal + report return + immutable V1 content.
    const stateAfter = await matchReaderState(match.matchId, reportId);
    expect(stateAfter.match).toMatchObject({
      state: 'IN_PROGRESS',
      official: null,
    });
    expect(new Date(stateAfter.match.actual_kickoff).toISOString()).toBe(
      '2026-08-20T10:00:00.000Z',
    );
    expect(stateAfter.match.actual_end).toBeNull();
    expect(stateAfter.report).toMatchObject({
      state: 'RETURNED',
      decision_reason: revisedDraft.correctionReason,
      entered_home_score: 1,
      entered_away_score: 0,
      referee_name: 'Trọng tài kiểm thử US5',
      original_report_reference: 'BM3-US5-V1',
      appearances: 2,
      goals: 1,
    });
    expect(stateAfter.returns).toEqual([{ report_id: reportId, correction_id: created.id }]);

    // Result history contains all three linked audit records.
    const history = (
      await f.apiRequest(managerA, 'get', `/matches/${match.matchId}/result-history`).expect(200)
    ).body.data as { actionCode: string }[];
    const codes = history.map((row) => row.actionCode);
    expect(codes).toEqual(
      expect.arrayContaining([
        'MATCH_PROGRESSION_CORRECTION_APPROVED',
        'MATCH_ACTUAL_REVERSED',
        'MATCH_REPORT_RETURNED_BY_PROGRESSION',
      ]),
    );

    // 4. Officer creates validated successor report V2 retaining appearances/goals, records real END, submits, and Manager confirms.
    const summaryAfter = (
      await f.apiRequest(officer, 'get', `/matches/${match.matchId}/report`).expect(200)
    ).body.data;
    const v2 = (
      await f
        .apiRequest(
          officer,
          'post',
          `/matches/${match.matchId}/report-versions`,
          {
            expectedMatchRevision: summaryAfter.match.revision,
            expectedCaseRevision: summaryAfter.reportCase.revision,
            predecessorVersionId: reportId,
          },
          randomUUID(),
        )
        .expect(201)
    ).body.data;
    const v2Detail = (
      await f.apiRequest(officer, 'get', `/match-report-versions/${v2.id}`).expect(200)
    ).body.data;
    expect(v2Detail.appearances).toHaveLength(2);
    expect(v2Detail.goals).toHaveLength(1);

    await f
      .apiRequest(
        officer,
        'post',
        `/matches/${match.matchId}/progression/end`,
        {
          reportVersionId: v2.id,
          expectedReportRevision: v2Detail.revision,
          expectedMatchRevision: v2Detail.expectedMatchRevision,
          reviewedScheduleRevisionId: match.revisionId,
          actualEnd: '2026-08-20T12:15:00Z',
        },
        randomUUID(),
      )
      .expect(200);
    const v2Ended = (
      await f.apiRequest(officer, 'get', `/match-report-versions/${v2.id}`).expect(200)
    ).body.data;
    const v2Validated = (
      await f
        .apiRequest(officer, 'post', `/match-report-versions/${v2.id}/validate`, {
          expectedRevision: v2Ended.revision,
        })
        .expect(200)
    ).body.data;
    expect(v2Validated.blockingCount).toBe(0);
    await f
      .apiRequest(officer, 'post', `/match-report-versions/${v2.id}/submit`, {
        expectedRevision: v2Ended.revision,
        expectedCaseRevision: v2Ended.expectedCaseRevision,
        expectedMatchRevision: v2Ended.expectedMatchRevision,
        reviewedContentDigest: v2Validated.contentDigest,
        reviewedBasisDigest: v2Validated.basisDigest,
      })
      .expect(200);
    const v2Pending = (
      await f.apiRequest(managerA, 'get', `/match-report-versions/${v2.id}`).expect(200)
    ).body.data;
    await f
      .apiRequest(
        managerA,
        'post',
        `/match-report-versions/${v2.id}/confirm`,
        {
          expectedRevision: v2Pending.revision,
          expectedCaseRevision: v2Pending.expectedCaseRevision,
          expectedMatchRevision: v2Pending.expectedMatchRevision,
          submittedVersionId: v2.id,
          reviewedContentDigest: v2Pending.contentDigest,
          reviewedBasisDigest: v2Pending.currentBasisDigest,
        },
        randomUUID(),
      )
      .expect(200);
    const finalState = await matchReaderState(match.matchId);
    expect(finalState.match.official).toBe(v2.id);
    expect(finalState.match.state).toBe('ENDED');
  });

  it('reverses false started Match back to NOT_STARTED and rejects invalid targets, forged fields and draft-event mutation during pending reversal', async () => {
    const match = season.matches[0];
    const draft = (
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

    // Cannot reverse NOT_STARTED Match.
    await f
      .apiRequest(
        officer,
        'post',
        `/matches/${match.matchId}/progression-corrections`,
        {
          expectedMatchRevision: '1',
          reviewedScheduleRevisionId: match.revisionId,
          proposedState: 'NOT_STARTED',
          correctionReason: 'Thử đảo trận chưa bắt đầu',
          supportingBasis: 'Không hợp lệ',
        },
        randomUUID(),
      )
      .expect(409);

    // Start Match -> IN_PROGRESS.
    await f
      .apiRequest(
        officer,
        'post',
        `/matches/${match.matchId}/progression/start`,
        {
          reportVersionId: draft.id,
          expectedReportRevision: '1',
          expectedMatchRevision: '1',
          reviewedScheduleRevisionId: match.revisionId,
          actualKickoff: '2026-08-20T10:00:00Z',
        },
        randomUUID(),
      )
      .expect(200);

    // Reject unsupported target IN_PROGRESS -> IN_PROGRESS, forged field, or non-null proposedEnd.
    await f
      .apiRequest(
        officer,
        'post',
        `/matches/${match.matchId}/progression-corrections`,
        {
          expectedMatchRevision: '2',
          reviewedScheduleRevisionId: match.revisionId,
          proposedState: 'IN_PROGRESS',
          correctionReason: 'Giữ nguyên trạng thái',
          supportingBasis: 'Không phải đảo tiến trình',
        },
        randomUUID(),
      )
      .expect(409);
    await f
      .apiRequest(
        officer,
        'post',
        `/matches/${match.matchId}/progression-corrections`,
        {
          expectedMatchRevision: '2',
          reviewedScheduleRevisionId: match.revisionId,
          proposedState: 'NOT_STARTED',
          proposedKickoff: '2026-08-20T10:00:00Z',
          correctionReason: 'Gửi sai kickoff khi đảo về chưa bắt đầu',
          supportingBasis: 'Căn cứ',
        },
        randomUUID(),
      )
      .expect(400);
    await f
      .apiRequest(
        officer,
        'post',
        `/matches/${match.matchId}/progression-corrections`,
        {
          expectedMatchRevision: '2',
          reviewedScheduleRevisionId: match.revisionId,
          proposedState: 'NOT_STARTED',
          correctionReason: 'Gửi trường lạ',
          supportingBasis: 'Căn cứ',
          decidedBy: managerA.accountId,
        },
        randomUUID(),
      )
      .expect(400);

    // Valid reversal IN_PROGRESS -> NOT_STARTED.
    const created = (
      await f
        .apiRequest(
          officer,
          'post',
          `/matches/${match.matchId}/progression-corrections`,
          {
            expectedMatchRevision: '2',
            reviewedScheduleRevisionId: match.revisionId,
            proposedState: 'NOT_STARTED',
            correctionReason: 'Ghi nhầm trận đã bắt đầu do chọn nhầm cặp đấu',
            supportingBasis: 'Xác minh lịch và giám sát sân vận động',
          },
          randomUUID(),
        )
        .expect(201)
    ).body.data;
    const pDetail = (
      await f
        .apiRequest(officer, 'get', `/progression-correction-versions/${created.id}`)
        .expect(200)
    ).body.data;
    await f
      .apiRequest(officer, 'post', `/progression-correction-versions/${created.id}/submit`, {
        expectedRevision: pDetail.revision,
        expectedCaseRevision: pDetail.expectedCaseRevision,
        expectedMatchRevision: pDetail.expectedMatchRevision,
        reviewedContentDigest: pDetail.contentDigest,
        reviewedBasisDigest: pDetail.currentBasisDigest,
      })
      .expect(200);

    // Pending reversal blocks explicit progression commands (END / CORRECT_TIMES).
    const reportDetail = (
      await f.apiRequest(officer, 'get', `/match-report-versions/${draft.id}`).expect(200)
    ).body.data;
    await f
      .apiRequest(
        officer,
        'post',
        `/matches/${match.matchId}/progression/end`,
        {
          reportVersionId: draft.id,
          expectedReportRevision: reportDetail.revision,
          expectedMatchRevision: reportDetail.expectedMatchRevision,
          reviewedScheduleRevisionId: match.revisionId,
          actualEnd: '2026-08-20T12:00:00Z',
        },
        randomUUID(),
      )
      .expect(409);

    const pendingP = (
      await f
        .apiRequest(managerA, 'get', `/progression-correction-versions/${created.id}`)
        .expect(200)
    ).body.data;
    await f
      .apiRequest(
        managerA,
        'post',
        `/progression-correction-versions/${created.id}/approve`,
        {
          expectedRevision: pendingP.revision,
          expectedCaseRevision: pendingP.expectedCaseRevision,
          expectedMatchRevision: pendingP.expectedMatchRevision,
          submittedVersionId: created.id,
          reviewedContentDigest: pendingP.contentDigest,
          reviewedBasisDigest: pendingP.currentBasisDigest,
        },
        randomUUID(),
      )
      .expect(200);

    const state = await matchReaderState(match.matchId);
    expect(state.match).toMatchObject({
      state: 'NOT_STARTED',
      actual_kickoff: null,
      actual_end: null,
      official: null,
    });
  });

  it('enforces withdraw, return, reject, successor ancestry and excludes every actual and inherited editor from approval', async () => {
    const { match, reportId, detail: pendingReport } = await createCompletedDraftAndSubmit(0, true);
    // Grant managerB RESULTS_OFFICER temporarily so managerB co-edits predecessor version 2.
    await f.database.client.seasonRoleAssignment.create({
      data: {
        accountId: managerB.accountId,
        seasonId: season.seasonId,
        roleCode: 'RESULTS_OFFICER',
        grantedBy: f.staff.admin,
        grantedAt: await f.database.now(),
      },
    });
    // Grant officer SEASON_MANAGER so we prove self-approval is still denied despite Manager role.
    await f.database.client.seasonRoleAssignment.create({
      data: {
        accountId: officer.accountId,
        seasonId: season.seasonId,
        roleCode: 'SEASON_MANAGER',
        grantedBy: f.staff.admin,
        grantedAt: await f.database.now(),
      },
    });

    // Version 1: officer creates, submits, then withdraws (no fact or report change).
    const v1 = (
      await f
        .apiRequest(
          officer,
          'post',
          `/matches/${match.matchId}/progression-corrections`,
          {
            expectedMatchRevision: pendingReport.expectedMatchRevision,
            reviewedScheduleRevisionId: match.revisionId,
            reviewedReportVersionId: reportId,
            proposedState: 'IN_PROGRESS',
            correctionReason: 'Lý do bản 1',
            supportingBasis: 'Căn cứ bản 1',
          },
          randomUUID(),
        )
        .expect(201)
    ).body.data;
    const v1Draft = (
      await f.apiRequest(officer, 'get', `/progression-correction-versions/${v1.id}`).expect(200)
    ).body.data;
    await f
      .apiRequest(officer, 'post', `/progression-correction-versions/${v1.id}/submit`, {
        expectedRevision: v1Draft.revision,
        expectedCaseRevision: v1Draft.expectedCaseRevision,
        expectedMatchRevision: v1Draft.expectedMatchRevision,
        reviewedContentDigest: v1Draft.contentDigest,
        reviewedBasisDigest: v1Draft.currentBasisDigest,
      })
      .expect(200);
    const v1Pending = (
      await f.apiRequest(officer, 'get', `/progression-correction-versions/${v1.id}`).expect(200)
    ).body.data;
    // Different officer cannot withdraw officer's proposal.
    await f
      .apiRequest(officerB, 'post', `/progression-correction-versions/${v1.id}/withdraw`, {
        expectedRevision: v1Pending.revision,
        expectedCaseRevision: v1Pending.expectedCaseRevision,
        submittedVersionId: v1.id,
        reason: 'Người khác rút',
      })
      .expect(403);
    await f
      .apiRequest(officer, 'post', `/progression-correction-versions/${v1.id}/withdraw`, {
        expectedRevision: v1Pending.revision,
        expectedCaseRevision: v1Pending.expectedCaseRevision,
        submittedVersionId: v1.id,
        reason: 'Rút để bổ sung biên bản giám sát',
      })
      .expect(200);
    expect((await matchReaderState(match.matchId, reportId)).match.state).toBe('ENDED');

    // Version 2 successor: officer creates, managerB co-edits via PATCH, officer submits, managerA returns.
    const v1Withdrawn = (
      await f.apiRequest(officer, 'get', `/progression-correction-versions/${v1.id}`).expect(200)
    ).body.data;
    const v2 = (
      await f
        .apiRequest(
          officer,
          'post',
          `/progression-correction-versions/${v1.id}/versions`,
          {
            expectedCaseRevision: v1Withdrawn.expectedCaseRevision,
            predecessorVersionId: v1.id,
            expectedMatchRevision: pendingReport.expectedMatchRevision,
            reviewedScheduleRevisionId: match.revisionId,
            reviewedReportVersionId: reportId,
            proposedState: 'IN_PROGRESS',
            correctionReason: 'Lý do bản 2',
            supportingBasis: 'Căn cứ bản 2',
          },
          randomUUID(),
        )
        .expect(201)
    ).body.data;
    const v2Draft = (
      await f.apiRequest(managerB, 'get', `/progression-correction-versions/${v2.id}`).expect(200)
    ).body.data;
    await f
      .apiRequest(managerB, 'patch', `/progression-correction-versions/${v2.id}`, {
        expectedRevision: v2Draft.revision,
        expectedCaseRevision: v2Draft.expectedCaseRevision,
        correctionReason: 'Lý do bản 2 do managerB đồng biên tập',
        supportingBasis: 'Căn cứ bản 2 bổ sung',
      })
      .expect(200);
    const v2Edited = (
      await f.apiRequest(officer, 'get', `/progression-correction-versions/${v2.id}`).expect(200)
    ).body.data;
    await f
      .apiRequest(officer, 'post', `/progression-correction-versions/${v2.id}/submit`, {
        expectedRevision: v2Edited.revision,
        expectedCaseRevision: v2Edited.expectedCaseRevision,
        expectedMatchRevision: v2Edited.expectedMatchRevision,
        reviewedContentDigest: v2Edited.contentDigest,
        reviewedBasisDigest: v2Edited.currentBasisDigest,
      })
      .expect(200);
    const v2Pending = (
      await f.apiRequest(managerA, 'get', `/progression-correction-versions/${v2.id}`).expect(200)
    ).body.data;
    await f
      .apiRequest(managerA, 'post', `/progression-correction-versions/${v2.id}/return`, {
        expectedRevision: v2Pending.revision,
        expectedCaseRevision: v2Pending.expectedCaseRevision,
        submittedVersionId: v2.id,
        reason: 'Cần nêu rõ mốc thời gian ghi nhầm',
      })
      .expect(200);

    // Version 3 successor created by officerB (managerB does NOT edit V3 directly, only inherited from V2!).
    const v2Returned = (
      await f.apiRequest(officerB, 'get', `/progression-correction-versions/${v2.id}`).expect(200)
    ).body.data;
    const v3 = (
      await f
        .apiRequest(
          officerB,
          'post',
          `/progression-correction-versions/${v2.id}/versions`,
          {
            expectedCaseRevision: v2Returned.expectedCaseRevision,
            predecessorVersionId: v2.id,
            expectedMatchRevision: pendingReport.expectedMatchRevision,
            reviewedScheduleRevisionId: match.revisionId,
            reviewedReportVersionId: reportId,
            proposedState: 'IN_PROGRESS',
            correctionReason: 'Lý do bản 3 đầy đủ mốc thời gian',
            supportingBasis: 'Căn cứ bản 3 đầy đủ',
          },
          randomUUID(),
        )
        .expect(201)
    ).body.data;
    const v3Draft = (
      await f.apiRequest(officerB, 'get', `/progression-correction-versions/${v3.id}`).expect(200)
    ).body.data;
    await f
      .apiRequest(officerB, 'post', `/progression-correction-versions/${v3.id}/submit`, {
        expectedRevision: v3Draft.revision,
        expectedCaseRevision: v3Draft.expectedCaseRevision,
        expectedMatchRevision: v3Draft.expectedMatchRevision,
        reviewedContentDigest: v3Draft.contentDigest,
        reviewedBasisDigest: v3Draft.currentBasisDigest,
      })
      .expect(200);
    const v3Pending = (
      await f.apiRequest(managerA, 'get', `/progression-correction-versions/${v3.id}`).expect(200)
    ).body.data;

    // Both inherited preparer (officer) and inherited co-editor (managerB) are excluded from approval (403)!
    const approveBody = {
      expectedRevision: v3Pending.revision,
      expectedCaseRevision: v3Pending.expectedCaseRevision,
      expectedMatchRevision: v3Pending.expectedMatchRevision,
      submittedVersionId: v3.id,
      reviewedContentDigest: v3Pending.contentDigest,
      reviewedBasisDigest: v3Pending.currentBasisDigest,
    };
    await f
      .apiRequest(
        officer,
        'post',
        `/progression-correction-versions/${v3.id}/approve`,
        approveBody,
        randomUUID(),
      )
      .expect(403);
    await f
      .apiRequest(
        managerB,
        'post',
        `/progression-correction-versions/${v3.id}/approve`,
        approveBody,
        randomUUID(),
      )
      .expect(403);

    // Independent managerA can reject V3 without altering Match or report.
    await f
      .apiRequest(managerA, 'post', `/progression-correction-versions/${v3.id}/reject`, {
        expectedRevision: v3Pending.revision,
        expectedCaseRevision: v3Pending.expectedCaseRevision,
        submittedVersionId: v3.id,
        reason: 'Chưa đủ căn cứ đối chiếu tại sân',
      })
      .expect(200);
    const afterReject = await matchReaderState(match.matchId, reportId);
    expect(afterReject.match.state).toBe('ENDED');
    expect(afterReject.report?.state).toBe('PENDING');
  });

  it('rejects post-official, Closed-season and unauthorized requests with concealment for outsiders and 403 for wrong seasonal role', async () => {
    const {
      match,
      reportId,
      reportPath,
      detail: pendingReport,
    } = await createCompletedDraftAndSubmit(0, true);

    // Outsider (System Admin without seasonal business role) receives 404 concealment.
    await f
      .apiRequest(outsider, 'get', `/matches/${match.matchId}/progression-corrections`)
      .expect(404);
    await f
      .apiRequest(
        outsider,
        'post',
        `/matches/${match.matchId}/progression-corrections`,
        {
          expectedMatchRevision: pendingReport.expectedMatchRevision,
          reviewedScheduleRevisionId: match.revisionId,
          reviewedReportVersionId: reportId,
          proposedState: 'IN_PROGRESS',
          correctionReason: 'Quản trị viên thử tạo',
          supportingBasis: 'Không thuộc mùa giải',
        },
        randomUUID(),
      )
      .expect(404);

    // Season Manager cannot prepare a progression correction (403).
    await f
      .apiRequest(
        managerA,
        'post',
        `/matches/${match.matchId}/progression-corrections`,
        {
          expectedMatchRevision: pendingReport.expectedMatchRevision,
          reviewedScheduleRevisionId: match.revisionId,
          reviewedReportVersionId: reportId,
          proposedState: 'IN_PROGRESS',
          correctionReason: 'Quản lý thử tạo',
          supportingBasis: 'Sai vai trò',
        },
        randomUUID(),
      )
      .expect(403);

    // Closed season blocks creation.
    await f.database.client.season.update({
      where: { id: season.seasonId },
      data: { state: 'CLOSED', revision: { increment: 1 } },
    });
    await f
      .apiRequest(
        officer,
        'post',
        `/matches/${match.matchId}/progression-corrections`,
        {
          expectedMatchRevision: pendingReport.expectedMatchRevision,
          reviewedScheduleRevisionId: match.revisionId,
          reviewedReportVersionId: reportId,
          proposedState: 'IN_PROGRESS',
          correctionReason: 'Mùa giải đã đóng',
          supportingBasis: 'Bị chặn',
        },
        randomUUID(),
      )
      .expect(409);

    // Reopen season, confirm Official Result, then verify post-official reversal is rejected (409).
    await f.database.client.season.update({
      where: { id: season.seasonId },
      data: { state: 'OPEN', revision: { increment: 1 } },
    });
    await f
      .apiRequest(
        managerA,
        'post',
        `${reportPath}/confirm`,
        {
          expectedRevision: pendingReport.revision,
          expectedCaseRevision: pendingReport.expectedCaseRevision,
          expectedMatchRevision: pendingReport.expectedMatchRevision,
          submittedVersionId: reportId,
          reviewedContentDigest: pendingReport.contentDigest,
          reviewedBasisDigest: pendingReport.currentBasisDigest,
        },
        randomUUID(),
      )
      .expect(200);
    const officialMatch = await f.database.client.match.findUniqueOrThrow({
      where: { id: match.matchId },
    });
    await f
      .apiRequest(
        officer,
        'post',
        `/matches/${match.matchId}/progression-corrections`,
        {
          expectedMatchRevision: officialMatch.revision.toString(),
          reviewedScheduleRevisionId: match.revisionId,
          proposedState: 'IN_PROGRESS',
          correctionReason: 'Thử đảo sau khi đã có kết quả chính thức',
          supportingBasis: 'Phải dùng UC19',
        },
        randomUUID(),
      )
      .expect(409);
  });

  it('allows pending report withdrawal during a pending reversal and requires fresh basis before approval', async () => {
    const {
      match,
      reportId,
      reportPath,
      detail: pendingReport,
    } = await createCompletedDraftAndSubmit(0, true);
    const created = (
      await f
        .apiRequest(
          officer,
          'post',
          `/matches/${match.matchId}/progression-corrections`,
          {
            expectedMatchRevision: pendingReport.expectedMatchRevision,
            reviewedScheduleRevisionId: match.revisionId,
            reviewedReportVersionId: reportId,
            proposedState: 'IN_PROGRESS',
            correctionReason: 'Ghi nhầm kết thúc',
            supportingBasis: 'Xác minh sân',
          },
          randomUUID(),
        )
        .expect(201)
    ).body.data;
    const draft = (
      await f
        .apiRequest(officer, 'get', `/progression-correction-versions/${created.id}`)
        .expect(200)
    ).body.data;
    await f
      .apiRequest(officer, 'post', `/progression-correction-versions/${created.id}/submit`, {
        expectedRevision: draft.revision,
        expectedCaseRevision: draft.expectedCaseRevision,
        expectedMatchRevision: draft.expectedMatchRevision,
        reviewedContentDigest: draft.contentDigest,
        reviewedBasisDigest: draft.currentBasisDigest,
      })
      .expect(200);
    const pendingP = (
      await f
        .apiRequest(managerA, 'get', `/progression-correction-versions/${created.id}`)
        .expect(200)
    ).body.data;

    // Allowed withdrawal of pending report succeeds even while reversal is pending.
    await f
      .apiRequest(officer, 'post', `${reportPath}/withdraw`, {
        expectedRevision: pendingReport.revision,
        expectedCaseRevision: pendingReport.expectedCaseRevision,
        submittedVersionId: reportId,
        reason: 'Rút biên bản trong lúc chờ đảo tiến trình',
      })
      .expect(200);

    // Approving stale reversal bound to the withdrawn report fails with 409 BASIS_CHANGED.
    const stale = await f
      .apiRequest(
        managerA,
        'post',
        `/progression-correction-versions/${created.id}/approve`,
        {
          expectedRevision: pendingP.revision,
          expectedCaseRevision: pendingP.expectedCaseRevision,
          expectedMatchRevision: pendingP.expectedMatchRevision,
          submittedVersionId: created.id,
          reviewedContentDigest: pendingP.contentDigest,
          reviewedBasisDigest: pendingP.currentBasisDigest,
        },
        randomUUID(),
      )
      .expect(409);
    expect(stale.body.error.code).toBe('BASIS_CHANGED');
    expect((await matchReaderState(match.matchId)).match.state).toBe('ENDED');
  });

  for (const probe of [
    {
      name: 'report-return link insert',
      table: 'match_report_progression_return',
      trigger: 't045_return_link_fault',
      event: 'BEFORE INSERT',
      condition: 'TRUE',
    },
    {
      name: 'match actual-fact update',
      table: 'match',
      trigger: 't045_match_reverse_fault',
      event: 'BEFORE UPDATE',
      condition: "NEW.state = 'IN_PROGRESS'",
    },
    {
      name: 'reversal audit append',
      table: 'audit_record',
      trigger: 't045_reverse_audit_fault',
      event: 'BEFORE INSERT',
      condition: "NEW.action_code = 'MATCH_ACTUAL_REVERSED'",
    },
    {
      name: 'receipt completion update',
      table: 'command_receipt',
      trigger: 't045_reverse_receipt_fault',
      event: 'BEFORE UPDATE',
      condition:
        "NEW.action_code = 'MATCH_PROGRESSION_CORRECTION_APPROVED' AND NEW.outcome_state = 'COMPLETED'",
    },
  ] as const) {
    it(`rolls back reversal approval and pending report return atomically on ${probe.name} failure and succeeds on same-key retry (T045)`, async () => {
      const {
        match,
        reportId,
        detail: pendingReport,
      } = await createCompletedDraftAndSubmit(0, true);
      const created = (
        await f
          .apiRequest(
            officer,
            'post',
            `/matches/${match.matchId}/progression-corrections`,
            {
              expectedMatchRevision: pendingReport.expectedMatchRevision,
              reviewedScheduleRevisionId: match.revisionId,
              reviewedReportVersionId: reportId,
              proposedState: 'IN_PROGRESS',
              correctionReason: 'Kiểm thử rollback nguyên tử',
              supportingBasis: 'Xác minh sân',
            },
            randomUUID(),
          )
          .expect(201)
      ).body.data;
      const draft = (
        await f
          .apiRequest(officer, 'get', `/progression-correction-versions/${created.id}`)
          .expect(200)
      ).body.data;
      await f
        .apiRequest(officer, 'post', `/progression-correction-versions/${created.id}/submit`, {
          expectedRevision: draft.revision,
          expectedCaseRevision: draft.expectedCaseRevision,
          expectedMatchRevision: draft.expectedMatchRevision,
          reviewedContentDigest: draft.contentDigest,
          reviewedBasisDigest: draft.currentBasisDigest,
        })
        .expect(200);
      const pendingP = (
        await f
          .apiRequest(managerA, 'get', `/progression-correction-versions/${created.id}`)
          .expect(200)
      ).body.data;
      const approveBody = {
        expectedRevision: pendingP.revision,
        expectedCaseRevision: pendingP.expectedCaseRevision,
        expectedMatchRevision: pendingP.expectedMatchRevision,
        submittedVersionId: created.id,
        reviewedContentDigest: pendingP.contentDigest,
        reviewedBasisDigest: pendingP.currentBasisDigest,
      };
      const key = randomUUID();
      const before = await matchReaderState(match.matchId, reportId);
      const approvalAuditActions = [
        'MATCH_REPORT_RETURNED_BY_PROGRESSION',
        'MATCH_PROGRESSION_CORRECTION_APPROVED',
        'MATCH_ACTUAL_REVERSED',
      ];
      const readApprovalAudits = async () =>
        (
          await pool.query<{ action_code: string; count: number }>(
            `SELECT action_code, count(*)::int AS count FROM audit_record
             WHERE season_id=$1 AND action_code = ANY($2::text[])
             GROUP BY action_code ORDER BY action_code`,
            [season.seasonId, approvalAuditActions],
          )
        ).rows;
      const auditsBefore = await readApprovalAudits();
      await pool.query(
        `CREATE FUNCTION ${probe.trigger}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF ${probe.condition} THEN RAISE EXCEPTION 'PRIVATE_T045_${probe.trigger}'; END IF; RETURN NEW; END; $$;
         CREATE TRIGGER ${probe.trigger} ${probe.event} ON ${probe.table} FOR EACH ROW EXECUTE FUNCTION ${probe.trigger}()`,
      );
      try {
        const failed = await f
          .apiRequest(
            managerA,
            'post',
            `/progression-correction-versions/${created.id}/approve`,
            approveBody,
            key,
          )
          .expect(500);
        expect(JSON.stringify(failed.body)).not.toMatch(/PRIVATE_T045_|Prisma|INSERT|UPDATE|stack/);
        expect(await matchReaderState(match.matchId, reportId)).toEqual(before);
        expect(await readApprovalAudits()).toEqual(auditsBefore);
        expect(
          (
            await pool.query('SELECT state FROM match_progression_correction_version WHERE id=$1', [
              created.id,
            ])
          ).rows[0].state,
        ).toBe('PENDING');
        expect(
          (
            await pool.query(
              'SELECT count(*)::int AS n FROM command_receipt WHERE request_key=$1',
              [key],
            )
          ).rows[0].n,
        ).toBe(0);
      } finally {
        await pool.query(
          `DROP TRIGGER IF EXISTS ${probe.trigger} ON ${probe.table}; DROP FUNCTION IF EXISTS ${probe.trigger}()`,
        );
      }
      // Same-key retry succeeds cleanly once the fault clears.
      await f
        .apiRequest(
          managerA,
          'post',
          `/progression-correction-versions/${created.id}/approve`,
          approveBody,
          key,
        )
        .expect(200);
      expect(await readApprovalAudits()).toEqual([
        { action_code: 'MATCH_ACTUAL_REVERSED', count: 1 },
        { action_code: 'MATCH_PROGRESSION_CORRECTION_APPROVED', count: 1 },
        { action_code: 'MATCH_REPORT_RETURNED_BY_PROGRESSION', count: 1 },
      ]);
      const after = await matchReaderState(match.matchId, reportId);
      expect(after.match.state).toBe('IN_PROGRESS');
      expect(after.report?.state).toBe('RETURNED');
      expect(after.returns).toEqual([{ report_id: reportId, correction_id: created.id }]);
    });
  }

  it('denies receipt replay after deciding Manager loses seasonal role and rejects key reuse with altered intent (T045)', async () => {
    const { match, reportId, detail: pendingReport } = await createCompletedDraftAndSubmit(0, true);
    const created = (
      await f
        .apiRequest(
          officer,
          'post',
          `/matches/${match.matchId}/progression-corrections`,
          {
            expectedMatchRevision: pendingReport.expectedMatchRevision,
            reviewedScheduleRevisionId: match.revisionId,
            reviewedReportVersionId: reportId,
            proposedState: 'IN_PROGRESS',
            correctionReason: 'Kiểm thử replay biên lai',
            supportingBasis: 'Xác minh trọng tài',
          },
          randomUUID(),
        )
        .expect(201)
    ).body.data;
    const draft = (
      await f
        .apiRequest(officer, 'get', `/progression-correction-versions/${created.id}`)
        .expect(200)
    ).body.data;
    await f
      .apiRequest(officer, 'post', `/progression-correction-versions/${created.id}/submit`, {
        expectedRevision: draft.revision,
        expectedCaseRevision: draft.expectedCaseRevision,
        expectedMatchRevision: draft.expectedMatchRevision,
        reviewedContentDigest: draft.contentDigest,
        reviewedBasisDigest: draft.currentBasisDigest,
      })
      .expect(200);
    const pendingP = (
      await f
        .apiRequest(managerA, 'get', `/progression-correction-versions/${created.id}`)
        .expect(200)
    ).body.data;
    const approveBody = {
      expectedRevision: pendingP.revision,
      expectedCaseRevision: pendingP.expectedCaseRevision,
      expectedMatchRevision: pendingP.expectedMatchRevision,
      submittedVersionId: created.id,
      reviewedContentDigest: pendingP.contentDigest,
      reviewedBasisDigest: pendingP.currentBasisDigest,
    };
    const key = randomUUID();
    await f
      .apiRequest(
        managerA,
        'post',
        `/progression-correction-versions/${created.id}/approve`,
        approveBody,
        key,
      )
      .expect(200);

    // Changed intent with same key yields 409 IDEMPOTENCY_KEY_REUSED.
    const reused = await f
      .apiRequest(
        managerA,
        'post',
        `/progression-correction-versions/${created.id}/approve`,
        { ...approveBody, reviewedContentDigest: 'f'.repeat(64) },
        key,
      )
      .expect(409);
    expect(reused.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED');

    // Revoking Manager role denies receipt replay without disclosing committed id.
    await f.database.client.seasonRoleAssignment.updateMany({
      where: { accountId: managerA.accountId, seasonId: season.seasonId, revokedAt: null },
      data: { revokedAt: await f.database.now() },
    });
    const deniedReplay = await f
      .apiRequest(
        managerA,
        'post',
        `/progression-correction-versions/${created.id}/approve`,
        approveBody,
        key,
      )
      .expect(404);
    expect(deniedReplay.body.data).toBeUndefined();
    expect(JSON.stringify(deniedReplay.body)).not.toContain(created.id);
  });
});
