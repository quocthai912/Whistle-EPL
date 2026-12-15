import { randomUUID } from 'node:crypto';
import { BusinessExecutionService } from '../../src/platform/business-execution';
import { readPublicSeasonSchedule } from '../../src/scheduling/schedule-projection';
import { RegulationActivationService } from '../../src/season-regulations/regulation-activation.service';
import { SeasonDependenciesService } from '../../src/season-regulations/season-dependencies.service';
import { phase3Workflows } from '../fixtures/phase-3-workflows';
import { setupPhase4SchedulingFixture } from '../fixtures/phase-4-scheduling';

type PublishedMatch = {
  id: string;
  revision: string;
  roundNumber: number;
  state: string;
  scheduleRevisionId: string;
  scheduleRevisionNumber: number;
  allocationState: string;
  scheduledAt: string | null;
  stadium: { id: string; code: string; name: string };
  homeClub: { id: string; name: string; abbreviation: string };
  awayClub: { id: string; name: string; abbreviation: string };
};

describe('PHASE 4 T036 — Real upstream BM1/D100-to-schedule integration and races', () => {
  const fixture = setupPhase4SchedulingFixture();
  const workflows = phase3Workflows(fixture);
  type AuthActor = Awaited<ReturnType<typeof fixture.authenticate>>;

  async function createStadium(suffix: string, name: string) {
    const stadiumManager = await fixture.authenticate(fixture.staff.stadiumMasterGrantee);
    const created = await fixture
      .apiRequest(stadiumManager, 'post', '/stadiums', {
        code: `S_${suffix}`,
        name,
        location: 'London',
      })
      .expect(201);
    return created.body.data as { id: string; code: string; name: string; revision: string };
  }

  async function approveD100HomeStadiumCorrection(
    caseId: string,
    baseAcceptedVersionId: string,
    newStadiumId: string,
    reason: string,
  ) {
    const officer = await fixture.authenticate(fixture.staff.registrationOfficerA);
    const manager = await fixture.authenticate(fixture.staff.seasonManagerA);
    const draft = await fixture
      .apiRequest(officer, 'post', `/club-applications/${caseId}/corrections`, {
        baseAcceptedVersionId,
        correctionKind: 'ORIGINAL_RECORDING_ERROR',
        homeStadiumId: newStadiumId,
        correctionReason: reason,
        correctionEvidence: 'Công văn đính chính sân nhà hợp lệ kèm biên bản đối chiếu BM1.',
        affectedReferences: [
          {
            kind: 'SCHEDULED_MATCH',
            referenceId: null,
            note: 'Rà soát lịch thi đấu sân nhà qua UC14 nếu cần điều chỉnh.',
          },
        ],
      })
      .expect(201);
    const versionId = draft.body.data.versionId as string;
    const submitted = await fixture
      .apiRequest(officer, 'post', `/club-applications/${caseId}/corrections/${versionId}/submit`, {
        expectedRevision: draft.body.data.revision,
      })
      .expect(200);
    const approved = await fixture
      .apiRequest(
        manager,
        'post',
        `/club-applications/${caseId}/corrections/${versionId}/approve`,
        {
          expectedRevision: submitted.body.data.revision,
          baseAcceptedVersionId,
          reason: `Phê duyệt đính chính D100: ${reason}`,
        },
        randomUUID(),
      )
      .expect(200);
    return { versionId, revision: approved.body.data.revision as string };
  }

  async function approveInitialSchedule(seasonId: string, clubIds: string[]) {
    const officer = await fixture.authenticate(fixture.staff.stadiumMasterGrantee);
    const manager = await fixture.authenticate(fixture.staff.seasonManagerB);
    const created = await fixture
      .apiRequest(officer, 'post', `/seasons/${seasonId}/schedule-versions`, {
        selectedClubIds: clubIds,
      })
      .expect(201);
    const versionId = created.body.data.id as string;
    const path = `/schedule-versions/${versionId}`;
    const itemsResponse = await fixture
      .apiRequest(officer, 'get', `${path}/items?pageSize=100&page=1`)
      .expect(200);
    const items = itemsResponse.body.data as {
      id: string;
      roundNumber: number;
      homeClub: { id: string };
      stadium: { id: string; name: string };
    }[];
    const saved = await fixture
      .apiRequest(officer, 'patch', path, {
        expectedRevision: created.body.data.revision,
        items: items.map((item) => ({
          itemId: item.id,
          scheduledAt: new Date(Date.UTC(2026, 7, 15 + item.roundNumber, 10)).toISOString(),
        })),
      })
      .expect(200);
    await fixture
      .apiRequest(officer, 'post', `${path}/submit`, { expectedRevision: saved.body.data.revision })
      .expect(200);
    const review = (await fixture.apiRequest(manager, 'get', path).expect(200)).body.data;
    await fixture
      .apiRequest(
        manager,
        'post',
        `${path}/approve`,
        {
          expectedRevision: review.revision,
          submittedVersionId: versionId,
          reviewedContentDigest: review.reviewedContentDigest,
          reviewedBasisDigest: review.currentBasisDigest,
          acknowledgedOutsideSeasonItemIds: [],
        },
        randomUUID(),
      )
      .expect(200);
    const matches = (
      await fixture
        .apiRequest(officer, 'get', `/seasons/${seasonId}/schedule?pageSize=100`)
        .expect(200)
    ).body.data as PublishedMatch[];
    return { officer, manager, versionId, path, draftItems: items, matches };
  }

  async function submitAdjustment(
    actor: AuthActor,
    seasonId: string,
    body: Record<string, unknown>,
  ) {
    const created = (
      await fixture
        .apiRequest(actor, 'post', `/seasons/${seasonId}/schedule-adjustment-requests`, body)
        .expect(201)
    ).body.data;
    const path = `/schedule-adjustment-requests/${created.id}`;
    await fixture
      .apiRequest(actor, 'post', `${path}/submit`, {
        versionId: created.relatedId,
        expectedRevision: created.revision,
      })
      .expect(200);
    const review = (await fixture.apiRequest(actor, 'get', path).expect(200)).body.data.version;
    return {
      id: created.id as string,
      versionId: review.id as string,
      path,
      approveBody: {
        expectedRevision: review.revision as string,
        submittedVersionId: review.id as string,
        reviewedContentDigest: review.reviewedContentDigest as string,
        reviewedBasisDigest: review.currentBasisDigest as string,
        acknowledgedOutsideSeasonItemIds: [],
        noPlayEvidence: [],
      },
    };
  }

  it('integrates real UC06/BM1/D100 ground corrections before and after approval, freezes schedule parameters and keeps PHASE 5 results unintroduced', async () => {
    const season = await fixture.prepareSeason(4);
    const [club1, club2, club3, club4] = season.participations;

    // Verify BM1 eligibility enforcement: reject duplicate and unapproved club selection (FR-003).
    const schedulingOfficer = await fixture.authenticate(fixture.staff.stadiumMasterGrantee);
    const extraPlayer = await workflows.player('UNAPPROVED_BM1');
    const regOfficer = await fixture.authenticate(fixture.staff.registrationOfficerA);
    const clubMaster = await fixture.authenticate(fixture.staff.seasonManagerA);
    const unapprovedClub = (
      await fixture
        .apiRequest(clubMaster, 'post', '/clubs', {
          code: 'C_UNAPP',
          name: 'Câu lạc bộ Chưa Duyệt',
          abbreviation: 'UNA',
        })
        .expect(201)
    ).body.data as { id: string };
    const extraStadium = await createStadium('UNAPP', 'Sân Chưa Duyệt');
    await fixture
      .apiRequest(regOfficer, 'post', `/seasons/${season.seasonId}/club-applications`, {
        clubId: unapprovedClub.id,
        homeStadiumId: extraStadium.id,
        coachName: 'HLV Chưa Duyệt',
        representativeName: 'Đại diện Chưa Duyệt',
        representativePhone: '0901112222',
        contactAddress: '1 Unapproved Street',
        proposedPlayers: [{ playerId: extraPlayer.id, shirtNumber: 10 }],
      })
      .expect(201);

    await fixture
      .apiRequest(schedulingOfficer, 'post', `/seasons/${season.seasonId}/schedule-versions`, {
        selectedClubIds: [club1.clubId, club2.clubId, club3.clubId, unapprovedClub.id],
      })
      .expect(400);
    await fixture
      .apiRequest(schedulingOfficer, 'post', `/seasons/${season.seasonId}/schedule-versions`, {
        selectedClubIds: [club1.clubId, club1.clubId, club2.clubId, club3.clubId],
      })
      .expect(400);

    // D100 correction BEFORE initial schedule creation: Club 1 changes home stadium to preD100Stadium.
    const preD100Stadium = await createStadium('D100_PRE', 'Sân Đính Chính Trước Duyệt Lịch');
    const preCorrection = await approveD100HomeStadiumCorrection(
      club1.caseId,
      club1.versionId,
      preD100Stadium.id,
      'Đính chính sân nhà trước khi lập lịch ban đầu.',
    );

    // Approve initial schedule with 0 seasonal player registrations (no invented intake gate, FR-003).
    const published = await approveInitialSchedule(
      season.seasonId,
      [club1, club2, club3, club4].map((p) => p.clubId),
    );
    expect(published.matches).toHaveLength(12);

    // Club 1's home fixtures MUST inherit the D100-corrected home stadium from before generation.
    const club1HomeMatchesBefore = published.matches.filter((m) => m.homeClub.id === club1.clubId);
    expect(club1HomeMatchesBefore).toHaveLength(3);
    for (const match of club1HomeMatchesBefore) {
      expect(match.stadium.id).toBe(preD100Stadium.id);
      expect(match.stadium.name).toBe('Sân Đính Chính Trước Duyệt Lịch');
    }

    // Scheduling retains its exact frozen basis; installed Results is a real known source (FR-012, FR-034).
    const dependencies = fixture.app.get(SeasonDependenciesService);
    const freezeResult = await fixture.database.write(
      [],
      async () => {},
      (context) =>
        dependencies.read('scheduleFreeze', context, {
          seasonId: season.seasonId,
          candidateVersionId: season.regulationVersionId,
        }),
      async (db) => [
        ...(
          await dependencies.discover('scheduleFreeze', db, {
            seasonId: season.seasonId,
            candidateVersionId: season.regulationVersionId,
          })
        ).locks,
      ],
    );
    expect(freezeResult).toMatchObject({
      status: 'KNOWN',
      facts: {
        initialApprovalVersionId: published.versionId,
        structure: { clubCount: 4, formatCode: 'DOUBLE_ROUND_ROBIN', legs: 2 },
        planning: { plannedMinutes: 90, preparationMinutes: 30, releaseMinutes: 30 },
        affectedScheduleVersionIds: [published.versionId],
      },
    });
    const resultsSource = await fixture.database.client.$transaction((db) =>
      dependencies.discover('officialResultFreeze', db, {
        seasonId: season.seasonId,
        candidateVersionId: season.regulationVersionId,
      }),
    );
    expect(resultsSource).toMatchObject({
      status: 'KNOWN',
      basis: { registeredWriters: ['match-results'] },
    });

    // D100 correction AFTER initial schedule approval: Club 1 changes home stadium again (FR-028).
    const postD100Stadium = await createStadium('D100_POST', 'Sân Đính Chính Sau Công Bố');
    await approveD100HomeStadiumCorrection(
      club1.caseId,
      preCorrection.versionId,
      postD100Stadium.id,
      'Đính chính sân nhà sau khi lịch thi đấu đã được phê duyệt.',
    );

    // Existing approved Matches MUST NOT relocate automatically (FR-028).
    const afterPostD100 = (
      await fixture
        .apiRequest(published.officer, 'get', `/seasons/${season.seasonId}/schedule?pageSize=100`)
        .expect(200)
    ).body.data as PublishedMatch[];
    const club1HomeAfterD100 = afterPostD100.filter((m) => m.homeClub.id === club1.clubId);
    expect(
      club1HomeAfterD100.map((m) => [m.id, m.scheduleRevisionId, m.stadium.id, m.stadium.name]),
    ).toEqual(
      club1HomeMatchesBefore.map((m) => [
        m.id,
        m.scheduleRevisionId,
        preD100Stadium.id,
        'Sân Đính Chính Trước Duyệt Lịch',
      ]),
    );

    // Explicit UC14 adjustment can move a match to postD100Stadium while preserving Match.id and history.
    const targetMatch = club1HomeAfterD100[0];
    const proposal = await submitAdjustment(published.officer, season.seasonId, {
      action: 'ALLOCATE',
      reason: 'Chuyển sân theo hồ sơ BM1 đã đính chính sau công bố.',
      items: [
        {
          matchId: targetMatch.id,
          expectedMatchRevision: targetMatch.revision,
          expectedScheduleRevisionId: targetMatch.scheduleRevisionId,
          proposedAt: '2026-09-20T12:00:00.000Z',
          proposedStadiumId: postD100Stadium.id,
        },
      ],
    });
    await fixture
      .apiRequest(
        published.manager,
        'post',
        `${proposal.path}/approve`,
        proposal.approveBody,
        randomUUID(),
      )
      .expect(200);

    const afterAdjust = (
      await fixture
        .apiRequest(published.officer, 'get', `/seasons/${season.seasonId}/schedule?pageSize=100`)
        .expect(200)
    ).body.data as PublishedMatch[];
    const movedMatch = afterAdjust.find((m) => m.id === targetMatch.id)!;
    expect(movedMatch.id).toBe(targetMatch.id);
    expect(movedMatch.scheduleRevisionNumber).toBe(2);
    expect(movedMatch.stadium.id).toBe(postD100Stadium.id);
    expect(movedMatch.stadium.name).toBe('Sân Đính Chính Sau Công Bố');

    // Verify schedule version and adjustment history preserve complete timeline and descriptors.
    const initHistory = await fixture
      .apiRequest(published.manager, 'get', `${published.path}/history`)
      .expect(200);
    const initApprovalEvent = (
      initHistory.body.data as { actionCode: string; objectId: string; outcome: string }[]
    ).find((event) => event.actionCode === 'SCHEDULE_INITIAL_APPROVED');
    expect(initApprovalEvent).toMatchObject({
      actionCode: 'SCHEDULE_INITIAL_APPROVED',
      objectId: published.versionId,
      outcome: 'SUCCESS',
    });
    const adjHistory = await fixture
      .apiRequest(published.manager, 'get', `${proposal.path}/history`)
      .expect(200);
    const adjApprovalEvent = (
      adjHistory.body.data as {
        actionCode: string;
        outcome: string;
        allocations?: {
          matchId: string;
          before: { officialSnapshot: { stadium: { id: string; name: string } | null } };
          after: { officialSnapshot: { stadium: { id: string; name: string } | null } };
        }[];
      }[]
    ).find((event) => event.actionCode === 'SCHEDULE_CHANGE_APPROVED');
    expect(adjApprovalEvent).toMatchObject({
      actionCode: 'SCHEDULE_CHANGE_APPROVED',
      outcome: 'SUCCESS',
    });
    const targetAllocation = adjApprovalEvent?.allocations?.find(
      (a) => a.matchId === targetMatch.id,
    );
    expect(targetAllocation?.before.officialSnapshot.stadium).toMatchObject({
      id: preD100Stadium.id,
      name: 'Sân Đính Chính Trước Duyệt Lịch',
    });
    expect(targetAllocation?.after.officialSnapshot.stadium).toMatchObject({
      id: postD100Stadium.id,
      name: 'Sân Đính Chính Sau Công Bố',
    });

    // Public projection contains only safe fields and reflects current revision truth.
    const publicSchedule = await readPublicSeasonSchedule(fixture.database.client, season.seasonId);
    const publicMoved = publicSchedule.find((m) => m.id === targetMatch.id)!;
    expect(publicMoved).toMatchObject({
      id: targetMatch.id,
      stadium: { id: postD100Stadium.id, name: 'Sân Đính Chính Sau Công Bố' },
      state: 'NOT_STARTED',
    });
    expect('noPlayEvidence' in publicMoved).toBe(false);
    expect('preparedBy' in publicMoved).toBe(false);
  }, 120000);

  it('enforces delegation, role, and D103 stadium discontinuation races while keeping PHASE 1-3 upstream endpoints intact', async () => {
    const season = await fixture.prepareSeason(4);
    const published = await approveInitialSchedule(
      season.seasonId,
      season.participations.map((p) => p.clubId),
    );
    const targetMatch = published.matches[0];
    const admin = await fixture.authenticate(fixture.staff.admin);
    const managerA = await fixture.authenticate(fixture.staff.seasonManagerA);
    const delegate = await fixture.authenticate(fixture.staff.registrationOfficerA);
    const stadiumManager = await fixture.authenticate(fixture.staff.stadiumMasterGrantee);

    // 1. Delegation revocation race on UC14 approval (FR-001, FR-038).
    const existingDelegateRole = await fixture.database.client.seasonRoleAssignment.findFirst({
      where: {
        accountId: delegate.accountId,
        seasonId: season.seasonId,
        roleCode: 'SCHEDULING_OFFICER',
        revokedAt: null,
      },
    });
    if (!existingDelegateRole) {
      await fixture.database.client.seasonRoleAssignment.create({
        data: {
          accountId: delegate.accountId,
          seasonId: season.seasonId,
          roleCode: 'SCHEDULING_OFFICER',
          grantedBy: fixture.staff.admin,
          grantedAt: await fixture.database.now(),
        },
      });
    }
    const delegationCreated = (
      await fixture
        .apiRequest(managerA, 'post', '/delegation-proposals', {
          seasonId: season.seasonId,
          recipientId: delegate.accountId,
          actionCode: 'APPROVE_SCHEDULE_ADJUSTMENT',
          startMode: 'IMMEDIATE',
          endsAt: '2026-08-20T09:00:00.000Z',
          reason: 'Ủy quyền phê duyệt điều chỉnh lịch thi đấu cho kiểm thử tích hợp.',
        })
        .expect(201)
    ).body.data;
    const delegationProposalId = delegationCreated.id as string;
    const delSubmitted = (
      await fixture
        .apiRequest(managerA, 'post', `/delegation-proposals/${delegationProposalId}/submit`, {
          versionId: delegationCreated.versionId,
          expectedRevision: delegationCreated.revision,
        })
        .expect(200)
    ).body.data;
    const delGranted = (
      await fixture
        .apiRequest(
          admin,
          'post',
          `/delegation-proposals/${delegationProposalId}/grant`,
          {
            versionId: delSubmitted.versionId,
            expectedRevision: delSubmitted.revision,
          },
          randomUUID(),
        )
        .expect(201)
    ).body.data;
    const grantRow = await fixture.database.client.delegationGrant.findFirstOrThrow({
      where: {
        recipientId: delegate.accountId,
        seasonId: season.seasonId,
        actionCode: 'APPROVE_SCHEDULE_ADJUSTMENT',
        revokedAt: null,
      },
      orderBy: { grantedAt: 'desc' },
    });
    const delegationGrantId = (delGranted.relatedId as string | undefined) ?? grantRow.id;
    const delegateAuth = await fixture.authenticate(delegate.accountId);

    const raceProposal = await submitAdjustment(published.officer, season.seasonId, {
      action: 'ALLOCATE',
      reason: 'Điều chỉnh giờ đấu để kiểm tra thu hồi ủy quyền.',
      items: [
        {
          matchId: targetMatch.id,
          expectedMatchRevision: targetMatch.revision,
          expectedScheduleRevisionId: targetMatch.scheduleRevisionId,
          proposedAt: '2026-09-21T12:00:00.000Z',
          proposedStadiumId: targetMatch.stadium.id,
        },
      ],
    });

    // Deterministic in-flight delegation revocation race (M02):
    // Pause delegated approval after its initial HTTP session/CSRF check (HttpBusinessExecutionService.resolve)
    // and right before BusinessExecutionService.executeCritical acquires locks, commit revocation via real HTTP,
    // release the paused approval, and verify rejection + no new match revision.
    let unlockRace!: () => void;
    let pausedRace!: () => void;
    const racePaused = new Promise<void>((resolve) => {
      pausedRace = resolve;
    });
    const raceRelease = new Promise<void>((resolve) => {
      unlockRace = resolve;
    });
    const originalExecuteCritical = BusinessExecutionService.prototype.executeCritical;
    let pausedCalls = 0;
    const executeSpy = jest
      .spyOn(BusinessExecutionService.prototype, 'executeCritical')
      .mockImplementation(async function (this: BusinessExecutionService, ...args) {
        const commandArg = args[1];
        if (
          pausedCalls === 0 &&
          typeof commandArg === 'object' &&
          commandArg !== null &&
          'action' in commandArg &&
          commandArg.action === 'SCHEDULE_CHANGE_APPROVED'
        ) {
          pausedCalls += 1;
          pausedRace();
          await raceRelease;
        }
        return originalExecuteCritical.apply(this, args);
      });
    const inFlightApproval = fixture
      .apiRequest(
        delegateAuth,
        'post',
        `${raceProposal.path}/approve`,
        raceProposal.approveBody,
        randomUUID(),
      )
      .then((r) => r);
    try {
      await Promise.race([
        racePaused,
        new Promise<never>((_, reject) =>
          setTimeout(
            () => reject(new Error('Timed out waiting for in-flight approval pause')),
            5_000,
          ),
        ),
      ]);
      expect(pausedCalls).toBe(1);

      // Commit delegation revocation via real HTTP while delegated approval is paused in-flight.
      await fixture
        .apiRequest(
          admin,
          'post',
          `/delegation-grants/${delegationGrantId}/revoke`,
          {
            expectedRevision: delGranted.revision,
            reason: 'Thu hồi ủy quyền trong lúc yêu cầu phê duyệt đang xử lý.',
          },
          randomUUID(),
        )
        .expect(200);
    } finally {
      unlockRace();
      executeSpy.mockRestore();
    }

    const inFlightRes = await inFlightApproval;
    expect([401, 403]).toContain(inFlightRes.status);
    expect(
      await fixture.database.client.matchScheduleRevision.count({
        where: { matchId: targetMatch.id },
      }),
    ).toBe(1);

    // Post-revocation denial checks: existing session invalidated (D080 -> 401),
    // and a fresh session still lacks approval authority (403).
    await fixture
      .apiRequest(
        delegateAuth,
        'post',
        `${raceProposal.path}/approve`,
        raceProposal.approveBody,
        randomUUID(),
      )
      .expect(401);
    const delegateReauthed = await fixture.authenticate(delegate.accountId);
    await fixture
      .apiRequest(
        delegateReauthed,
        'post',
        `${raceProposal.path}/approve`,
        raceProposal.approveBody,
        randomUUID(),
      )
      .expect(403);

    // Match remains unchanged until independent Season Manager approves.
    const unchanged = (
      await fixture
        .apiRequest(published.officer, 'get', `/seasons/${season.seasonId}/schedule?pageSize=100`)
        .expect(200)
    ).body.data as PublishedMatch[];
    expect(unchanged.find((m) => m.id === targetMatch.id)!.scheduleRevisionNumber).toBe(1);

    await fixture
      .apiRequest(
        published.manager,
        'post',
        `${raceProposal.path}/approve`,
        raceProposal.approveBody,
        randomUUID(),
      )
      .expect(200);

    // 2. D103 stadium discontinuation -> continuous time-only adjustment allowed -> postpone releases -> return to discontinued blocked -> resume does NOT auto-restore.
    const updatedMatches = (
      await fixture
        .apiRequest(published.officer, 'get', `/seasons/${season.seasonId}/schedule?pageSize=100`)
        .expect(200)
    ).body.data as PublishedMatch[];
    const venueMatch = updatedMatches.find((m) => m.id === targetMatch.id)!;
    const stadiumDetail = (
      await fixture
        .apiRequest(stadiumManager, 'get', `/stadiums/${venueMatch.stadium.id}`)
        .expect(200)
    ).body.data as { id: string; revision: string };
    const discontinued = (
      await fixture
        .apiRequest(
          stadiumManager,
          'post',
          `/stadiums/${venueMatch.stadium.id}/discontinue`,
          {
            expectedRevision: stadiumDetail.revision,
            reason: 'Tạm ngưng vận hành sân để bảo trì mặt cỏ.',
          },
          randomUUID(),
        )
        .expect(200)
    ).body.data as { revision: string };

    // Time-only adjustment keeping the same continuous unreleased stadium MUST succeed (D103).
    const timeOnlyProposal = await submitAdjustment(published.officer, season.seasonId, {
      action: 'ALLOCATE',
      reason: 'Đổi giờ thi đấu giữ nguyên sân đang sử dụng liên tục.',
      items: [
        {
          matchId: venueMatch.id,
          expectedMatchRevision: venueMatch.revision,
          expectedScheduleRevisionId: venueMatch.scheduleRevisionId,
          proposedAt: '2026-09-22T12:00:00.000Z',
          proposedStadiumId: venueMatch.stadium.id,
        },
      ],
    });
    await fixture
      .apiRequest(
        published.manager,
        'post',
        `${timeOnlyProposal.path}/approve`,
        timeOnlyProposal.approveBody,
        randomUUID(),
      )
      .expect(200);

    // Postpone releases the discontinued stadium.
    const afterTimeOnly = (
      (
        await fixture
          .apiRequest(published.officer, 'get', `/seasons/${season.seasonId}/schedule?pageSize=100`)
          .expect(200)
      ).body.data as PublishedMatch[]
    ).find((m) => m.id === venueMatch.id)!;
    expect(afterTimeOnly.scheduledAt).toBe('2026-09-22T12:00:00.000Z');
    expect(afterTimeOnly.stadium.id).toBe(venueMatch.stadium.id);
    expect(afterTimeOnly.allocationState).toBe('ALLOCATED');
    const postponeProposal = await submitAdjustment(published.officer, season.seasonId, {
      action: 'POSTPONE',
      reason: 'Hoãn trận do điều kiện thời tiết.',
      items: [
        {
          matchId: afterTimeOnly.id,
          expectedMatchRevision: afterTimeOnly.revision,
          expectedScheduleRevisionId: afterTimeOnly.scheduleRevisionId,
        },
      ],
    });
    await fixture
      .apiRequest(
        published.manager,
        'post',
        `${postponeProposal.path}/approve`,
        postponeProposal.approveBody,
        randomUUID(),
      )
      .expect(200);

    const postponedMatch = (
      (
        await fixture
          .apiRequest(published.officer, 'get', `/seasons/${season.seasonId}/schedule?pageSize=100`)
          .expect(200)
      ).body.data as PublishedMatch[]
    ).find((m) => m.id === venueMatch.id)!;
    expect(postponedMatch.state).toBe('POSTPONED');
    expect(postponedMatch.allocationState).toBe('RELEASED');

    // Returning to the same discontinued stadium UUID after release MUST be rejected on submit (D103).
    const invalidReturnDraft = (
      await fixture
        .apiRequest(
          published.officer,
          'post',
          `/seasons/${season.seasonId}/schedule-adjustment-requests`,
          {
            action: 'ALLOCATE',
            reason: 'Thử trả lịch về sân đã ngưng sau khi giải phóng.',
            items: [
              {
                matchId: postponedMatch.id,
                expectedMatchRevision: postponedMatch.revision,
                expectedScheduleRevisionId: postponedMatch.scheduleRevisionId,
                proposedAt: '2026-09-25T12:00:00.000Z',
                proposedStadiumId: venueMatch.stadium.id,
              },
            ],
          },
        )
        .expect(201)
    ).body.data;
    const invalidValidation = (
      await fixture
        .apiRequest(
          published.officer,
          'post',
          `/schedule-adjustment-requests/${invalidReturnDraft.id}/validate`,
          {
            versionId: invalidReturnDraft.relatedId,
            expectedRevision: invalidReturnDraft.revision,
          },
        )
        .expect(200)
    ).body.data as {
      isValid: boolean;
      fixtures: { matchId: string; findings: { code: string }[] }[];
    };
    expect(invalidValidation.isValid).toBe(false);
    const targetFindingCodes =
      invalidValidation.fixtures
        .find((f) => f.matchId === postponedMatch.id)
        ?.findings.map((f) => f.code) ?? [];
    expect(targetFindingCodes).toContain('MASTER_DISCONTINUED');

    const invalidSubmit = await fixture.apiRequest(
      published.officer,
      'post',
      `/schedule-adjustment-requests/${invalidReturnDraft.id}/submit`,
      {
        versionId: invalidReturnDraft.relatedId,
        expectedRevision: invalidReturnDraft.revision,
      },
    );
    expect([400, 409, 422]).toContain(invalidSubmit.status);

    // Resuming the stadium does NOT auto-restore the postponed match.
    await fixture
      .apiRequest(
        stadiumManager,
        'post',
        `/stadiums/${venueMatch.stadium.id}/resume`,
        {
          expectedRevision: discontinued.revision,
          reason: 'Hoàn tất bảo trì mặt cỏ, mở lại sân.',
        },
        randomUUID(),
      )
      .expect(200);
    const stillPostponed = (
      (
        await fixture
          .apiRequest(published.officer, 'get', `/seasons/${season.seasonId}/schedule?pageSize=100`)
          .expect(200)
      ).body.data as PublishedMatch[]
    ).find((m) => m.id === venueMatch.id)!;
    expect(stillPostponed.state).toBe('POSTPONED');
    expect(stillPostponed.allocationState).toBe('RELEASED');
    expect(stillPostponed.scheduleRevisionId).toBe(postponedMatch.scheduleRevisionId);

    // Positive control: the exact same draft submits cleanly once the stadium is resumed.
    await fixture
      .apiRequest(
        published.officer,
        'post',
        `/schedule-adjustment-requests/${invalidReturnDraft.id}/submit`,
        {
          versionId: invalidReturnDraft.relatedId,
          expectedRevision: invalidReturnDraft.revision,
        },
      )
      .expect(200);

    // 3. Role revocation race: revoke SCHEDULING_OFFICER role -> officer loses preparation authority.
    const roleAssignment = await fixture.database.client.seasonRoleAssignment.findFirstOrThrow({
      where: {
        accountId: published.officer.accountId,
        seasonId: season.seasonId,
        roleCode: 'SCHEDULING_OFFICER',
        revokedAt: null,
      },
    });
    const officerAccount = await fixture.database.client.account.findUniqueOrThrow({
      where: { id: published.officer.accountId },
    });
    await fixture
      .apiRequest(
        admin,
        'post',
        `/accounts/${published.officer.accountId}/role-assignments/${roleAssignment.id}/revoke`,
        {
          expectedRevision: officerAccount.revision.toString(),
        },
        randomUUID(),
      )
      .expect(200);

    // Existing session is immediately invalidated on role revocation (D080 -> 401),
    // and a fresh session lacks preparation authority (403).
    await fixture
      .apiRequest(
        published.officer,
        'post',
        `/seasons/${season.seasonId}/schedule-adjustment-requests`,
        {
          action: 'ALLOCATE',
          reason: 'Thử tạo đề xuất với phiên cũ sau khi bị thu hồi vai trò.',
          items: [
            {
              matchId: stillPostponed.id,
              expectedMatchRevision: stillPostponed.revision,
              expectedScheduleRevisionId: stillPostponed.scheduleRevisionId,
              proposedAt: '2026-09-26T12:00:00.000Z',
              proposedStadiumId: venueMatch.stadium.id,
            },
          ],
        },
      )
      .expect(401);
    const officerReauthed = await fixture.authenticate(published.officer.accountId);
    await fixture
      .apiRequest(
        officerReauthed,
        'post',
        `/seasons/${season.seasonId}/schedule-adjustment-requests`,
        {
          action: 'ALLOCATE',
          reason: 'Thử tạo đề xuất sau khi bị thu hồi vai trò.',
          items: [
            {
              matchId: stillPostponed.id,
              expectedMatchRevision: stillPostponed.revision,
              expectedScheduleRevisionId: stillPostponed.scheduleRevisionId,
              proposedAt: '2026-09-26T12:00:00.000Z',
              proposedStadiumId: venueMatch.stadium.id,
            },
          ],
        },
      )
      .expect(403);

    // 4. Upstream PHASE 1-3 regression endpoints remain healthy and consistent.
    const clubsRes = await fixture.apiRequest(managerA, 'get', '/clubs?pageSize=20').expect(200);
    expect(clubsRes.body.meta.total).toBeGreaterThanOrEqual(4);
    const stadiumsRes = await fixture
      .apiRequest(delegateReauthed, 'get', '/stadiums?pageSize=20')
      .expect(200);
    expect(stadiumsRes.body.meta.total).toBeGreaterThanOrEqual(4);
    const bm1Res = await fixture
      .apiRequest(
        delegateReauthed,
        'get',
        `/seasons/${season.seasonId}/club-applications?pageSize=20`,
      )
      .expect(200);
    expect(bm1Res.body.meta.total).toBe(4);
    const regsRes = await fixture
      .apiRequest(managerA, 'get', `/seasons/${season.seasonId}/regulation-versions?pageSize=20`)
      .expect(200);
    expect(regsRes.body.meta.total).toBeGreaterThanOrEqual(1);
    const auditRes = await fixture.apiRequest(admin, 'get', '/audit-logs?pageSize=20').expect(200);
    expect(auditRes.body.data.items.length).toBeGreaterThan(0);
  }, 120000);

  it('isolates the final post-basis delegation recheck while the delegate session remains valid, with positive control', async () => {
    const season = await fixture.prepareSeason(4);
    const published = await approveInitialSchedule(
      season.seasonId,
      season.participations.map((p) => p.clubId),
    );
    const targetMatch = published.matches[0];
    const admin = await fixture.authenticate(fixture.staff.admin);
    const managerA = await fixture.authenticate(fixture.staff.seasonManagerA);
    const delegate = await fixture.authenticate(fixture.staff.registrationOfficerA);

    const existingDelegateRole = await fixture.database.client.seasonRoleAssignment.findFirst({
      where: {
        accountId: delegate.accountId,
        seasonId: season.seasonId,
        roleCode: 'SCHEDULING_OFFICER',
        revokedAt: null,
      },
    });
    if (!existingDelegateRole) {
      await fixture.database.client.seasonRoleAssignment.create({
        data: {
          accountId: delegate.accountId,
          seasonId: season.seasonId,
          roleCode: 'SCHEDULING_OFFICER',
          grantedBy: fixture.staff.admin,
          grantedAt: await fixture.database.now(),
        },
      });
    }
    const delegationCreated = (
      await fixture
        .apiRequest(managerA, 'post', '/delegation-proposals', {
          seasonId: season.seasonId,
          recipientId: delegate.accountId,
          actionCode: 'APPROVE_SCHEDULE_ADJUSTMENT',
          startMode: 'IMMEDIATE',
          endsAt: '2026-08-20T09:00:00.000Z',
          reason: 'Ủy quyền kiểm thử recheck cuối khi phiên vẫn hợp lệ.',
        })
        .expect(201)
    ).body.data;
    const delSubmitted = (
      await fixture
        .apiRequest(managerA, 'post', `/delegation-proposals/${delegationCreated.id}/submit`, {
          versionId: delegationCreated.versionId,
          expectedRevision: delegationCreated.revision,
        })
        .expect(200)
    ).body.data;
    await fixture
      .apiRequest(
        admin,
        'post',
        `/delegation-proposals/${delegationCreated.id}/grant`,
        {
          versionId: delSubmitted.versionId,
          expectedRevision: delSubmitted.revision,
        },
        randomUUID(),
      )
      .expect(201);
    const grantRow = await fixture.database.client.delegationGrant.findFirstOrThrow({
      where: {
        recipientId: delegate.accountId,
        seasonId: season.seasonId,
        actionCode: 'APPROVE_SCHEDULE_ADJUSTMENT',
        revokedAt: null,
      },
      orderBy: { grantedAt: 'desc' },
    });
    const delegateValidSession = await fixture.authenticate(delegate.accountId);

    const proposal = await submitAdjustment(published.officer, season.seasonId, {
      action: 'ALLOCATE',
      reason: 'Kiểm thử recheck ủy quyền cuối cùng với phiên còn hiệu lực.',
      items: [
        {
          matchId: targetMatch.id,
          expectedMatchRevision: targetMatch.revision,
          expectedScheduleRevisionId: targetMatch.scheduleRevisionId,
          proposedAt: '2026-09-23T12:00:00.000Z',
          proposedStadiumId: targetMatch.stadium.id,
        },
      ],
    });

    // Controlled isolation: revoke only the delegationGrant row during requireResolvedBasis
    // (after initial transactional recheckAuthority, right before post-basis recheckAuthority)
    // while leaving delegateValidSession untouched and valid -> MUST deny (403) with no revision created.
    const originalBasis = RegulationActivationService.prototype.requireResolvedBasis;
    let basisCalls = 0;
    const now = await fixture.database.now();
    const basisSpy = jest
      .spyOn(RegulationActivationService.prototype, 'requireResolvedBasis')
      .mockImplementation(async function (this: RegulationActivationService, ...args) {
        basisCalls += 1;
        const result = await originalBasis.apply(this, args);
        if (basisCalls === 1) {
          await fixture.database.client.delegationGrant.update({
            where: { id: grantRow.id },
            data: { revokedAt: now, revokedBy: admin.accountId },
          });
        }
        return result;
      });
    try {
      await fixture
        .apiRequest(
          delegateValidSession,
          'post',
          `${proposal.path}/approve`,
          proposal.approveBody,
          randomUUID(),
        )
        .expect(403);
      expect(basisCalls).toBe(1);
    } finally {
      basisSpy.mockRestore();
    }

    expect(
      await fixture.database.client.matchScheduleRevision.count({
        where: { matchId: targetMatch.id },
      }),
    ).toBe(1);

    // Positive control: grant a fresh active delegation via real HTTP (delegation history is immutable),
    // then approve the same proposal with a new session for the same delegate and no mid-flight revocation -> 200.
    const controlCreated = (
      await fixture
        .apiRequest(managerA, 'post', '/delegation-proposals', {
          seasonId: season.seasonId,
          recipientId: delegate.accountId,
          actionCode: 'APPROVE_SCHEDULE_ADJUSTMENT',
          startMode: 'IMMEDIATE',
          endsAt: '2026-08-20T09:00:00.000Z',
          reason: 'Ủy quyền đối chứng dương cho recheck cuối.',
        })
        .expect(201)
    ).body.data;
    const controlSubmitted = (
      await fixture
        .apiRequest(managerA, 'post', `/delegation-proposals/${controlCreated.id}/submit`, {
          versionId: controlCreated.versionId,
          expectedRevision: controlCreated.revision,
        })
        .expect(200)
    ).body.data;
    await fixture
      .apiRequest(
        admin,
        'post',
        `/delegation-proposals/${controlCreated.id}/grant`,
        {
          versionId: controlSubmitted.versionId,
          expectedRevision: controlSubmitted.revision,
        },
        randomUUID(),
      )
      .expect(201);
    const delegateControlSession = await fixture.authenticate(delegate.accountId);
    await fixture
      .apiRequest(
        delegateControlSession,
        'post',
        `${proposal.path}/approve`,
        proposal.approveBody,
        randomUUID(),
      )
      .expect(200);
    expect(
      await fixture.database.client.matchScheduleRevision.count({
        where: { matchId: targetMatch.id },
      }),
    ).toBe(2);
  }, 120000);
});
