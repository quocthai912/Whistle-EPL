import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { SESSION_COOKIE } from '../../src/identity-access/csrf.service';
import { readPublicSeasonSchedule } from '../../src/scheduling/schedule-projection';
import { prepareInitialSchedule } from '../fixtures/phase-4-initial-schedule';
import { setupPhase4SchedulingFixture } from '../fixtures/phase-4-scheduling';
import { createAuthorizedTestImage } from './phase-3-fixtures';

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

describe('PHASE 4 scoped history, public projection and cross-season conflict privacy (T031)', () => {
  const fixture = setupPhase4SchedulingFixture();
  type AuthActor = Awaited<ReturnType<typeof fixture.authenticate>>;

  async function scheduleOf(actor: AuthActor, seasonId: string) {
    return (
      await fixture
        .apiRequest(actor, 'get', `/seasons/${seasonId}/schedule?pageSize=100`)
        .expect(200)
    ).body.data as PublishedMatch[];
  }

  async function approveInitial(f: {
    seasonId: string;
    id: string;
    path: string;
    revision: string;
    officer: AuthActor;
    manager: AuthActor;
  }) {
    await fixture
      .apiRequest(f.officer, 'post', `${f.path}/submit`, { expectedRevision: f.revision })
      .expect(200);
    const review = (await fixture.apiRequest(f.manager, 'get', f.path).expect(200)).body.data;
    await fixture
      .apiRequest(
        f.manager,
        'post',
        `${f.path}/approve`,
        {
          expectedRevision: review.revision,
          submittedVersionId: f.id,
          reviewedContentDigest: review.reviewedContentDigest,
          reviewedBasisDigest: review.currentBasisDigest,
          acknowledgedOutsideSeasonItemIds: [],
        },
        randomUUID(),
      )
      .expect(200);
    return scheduleOf(f.officer, f.seasonId);
  }

  async function renameClub(
    actor: AuthActor,
    clubId: string,
    patch: { name: string; abbreviation?: string },
  ) {
    const before = (await fixture.apiRequest(actor, 'get', `/clubs/${clubId}`).expect(200)).body
      .data;
    return (
      await fixture
        .apiRequest(actor, 'patch', `/clubs/${clubId}`, {
          expectedRevision: before.revision,
          ...patch,
        })
        .expect(200)
    ).body.data as { id: string; revision: string };
  }

  async function renameStadium(actor: AuthActor, stadiumId: string, name: string) {
    const before = (await fixture.apiRequest(actor, 'get', `/stadiums/${stadiumId}`).expect(200))
      .body.data;
    return (
      await fixture
        .apiRequest(actor, 'patch', `/stadiums/${stadiumId}`, {
          expectedRevision: before.revision,
          name,
        })
        .expect(200)
    ).body.data as { id: string; revision: string };
  }

  async function submitChange(
    f: { seasonId: string; officer: AuthActor; manager: AuthActor },
    body: Record<string, unknown>,
  ) {
    const created = (
      await fixture
        .apiRequest(f.officer, 'post', `/seasons/${f.seasonId}/schedule-adjustment-requests`, body)
        .expect(201)
    ).body.data;
    const path = `/schedule-adjustment-requests/${created.id}`;
    await fixture
      .apiRequest(f.officer, 'post', `${path}/submit`, {
        versionId: created.relatedId,
        expectedRevision: '1',
      })
      .expect(200);
    const review = (await fixture.apiRequest(f.manager, 'get', path).expect(200)).body.data.version;
    return {
      id: created.id as string,
      path,
      review,
      input: {
        submittedVersionId: review.id as string,
        expectedRevision: review.revision as string,
        reviewedContentDigest: review.reviewedContentDigest as string,
        reviewedBasisDigest: review.currentBasisDigest as string,
        acknowledgedOutsideSeasonItemIds: [] as string[],
        noPlayEvidence: [] as { matchId: string; summary: string; reference?: string }[],
      },
    };
  }

  async function uploadClubLogo(actor: AuthActor, clubId: string, expectedRevision: string) {
    const image = await createAuthorizedTestImage();
    const res = await request(fixture.app.getHttpServer())
      .post(`/api/v1/clubs/${clubId}/logo`)
      .set('Origin', fixture.origin)
      .set('Cookie', `${SESSION_COOKIE}=${actor.token}`)
      .set('X-CSRF-Token', actor.csrfToken)
      .field('expectedRevision', expectedRevision)
      .attach('file', image, { filename: 'club-logo.png', contentType: 'image/png' })
      .expect(200);
    return res.body.data as { id: string; revision: string; mediaAssetId: string };
  }

  it('enforces current revision truth, immutable selective descriptors/new venue, current logos/fallback and D100 non-relocation with zero private disclosure', async () => {
    const f = await prepareInitialSchedule(fixture, 4);

    // 1. Before approval (DRAFT and PENDING), public projection is empty.
    expect(await readPublicSeasonSchedule(fixture.database.client, f.seasonId)).toEqual([]);
    await fixture
      .apiRequest(f.officer, 'post', `${f.path}/submit`, { expectedRevision: f.revision })
      .expect(200);
    expect(await readPublicSeasonSchedule(fixture.database.client, f.seasonId)).toEqual([]);

    const review = (await fixture.apiRequest(f.manager, 'get', f.path).expect(200)).body.data;
    await fixture
      .apiRequest(
        f.manager,
        'post',
        `${f.path}/approve`,
        {
          expectedRevision: review.revision,
          submittedVersionId: f.id,
          reviewedContentDigest: review.reviewedContentDigest,
          reviewedBasisDigest: review.currentBasisDigest,
          acknowledgedOutsideSeasonItemIds: [],
        },
        randomUUID(),
      )
      .expect(200);

    const initialMatches = await scheduleOf(f.officer, f.seasonId);
    const target = initialMatches[0];
    const altVenue = initialMatches.find((m) => m.stadium.id !== target.stadium.id)!.stadium;
    const thirdVenue = initialMatches.find(
      (m) => m.stadium.id !== target.stadium.id && m.stadium.id !== altVenue.id,
    )!.stadium;

    // 2. Rename home Club and initial Stadium after initial approval via real HTTP master routes.
    const clubMasterManager = await fixture.authenticate(fixture.staff.seasonManagerA);
    const renamedClub = await renameClub(clubMasterManager, target.homeClub.id, {
      name: 'Câu lạc bộ Đã Đổi Tên Sau Duyệt',
      abbreviation: 'REN',
    });
    await renameStadium(f.officer, target.stadium.id, 'Sân Ban Đầu Đã Đổi Tên Sau Duyệt');

    // 3. Upload current club logo after approval -> public projection uses current logo while retaining historical club name/abbreviation.
    const uploadedLogo = await uploadClubLogo(
      clubMasterManager,
      target.homeClub.id,
      renamedClub.revision,
    );

    // 4. Perform real D100 BM1 correction changing homeStadiumId & sensitive contact fields -> approved Match is not relocated & contacts never leak.
    const homeParticipation = f.participations.find((p) => p.clubId === target.homeClub.id)!;
    const regOfficer = await fixture.authenticate(fixture.staff.registrationOfficerA);
    const correctionDraft = (
      await fixture
        .apiRequest(
          regOfficer,
          'post',
          `/club-applications/${homeParticipation.caseId}/corrections`,
          {
            baseAcceptedVersionId: homeParticipation.versionId,
            homeStadiumId: thirdVenue.id,
            coachName: 'HLV_RIENG_TU_D100',
            representativeName: 'DAI_DIEN_RIENG_TU_D100',
            representativePhone: '0988777666',
            contactAddress: '99 Secret Contact Alley',
            notes: 'GHI_CHU_BM1_NOI_BO',
            correctionEvidence: 'Biên bản đính chính BM1 kiểm thử T031.',
            correctionReason: 'Đính chính hồ sơ BM1 sau duyệt lịch.',
          },
        )
        .expect(201)
    ).body.data;
    const correctionSubmitted = (
      await fixture
        .apiRequest(
          regOfficer,
          'post',
          `/club-applications/${homeParticipation.caseId}/corrections/${correctionDraft.versionId}/submit`,
          {
            expectedRevision: correctionDraft.revision,
            baseAcceptedVersionId: homeParticipation.versionId,
          },
        )
        .expect(200)
    ).body.data;
    await fixture
      .apiRequest(
        f.manager,
        'post',
        `/club-applications/${homeParticipation.caseId}/corrections/${correctionDraft.versionId}/approve`,
        {
          expectedRevision: correctionSubmitted.revision,
          baseAcceptedVersionId: homeParticipation.versionId,
          reason: 'Phê duyệt đính chính BM1 độc lập.',
        },
        randomUUID(),
      )
      .expect(200);

    const publicAfterInitial = await readPublicSeasonSchedule(fixture.database.client, f.seasonId);
    const projectedTarget1 = publicAfterInitial.find((m) => m.id === target.id)!;
    expect(projectedTarget1).toEqual({
      id: target.id,
      roundNumber: target.roundNumber,
      state: 'NOT_STARTED',
      scheduledAt: target.scheduledAt,
      stadium: target.stadium,
      homeClub: {
        ...target.homeClub,
        logo: {
          id: uploadedLogo.mediaAssetId,
          url: `/api/v1/media/${uploadedLogo.mediaAssetId}`,
          width: expect.any(Number),
          height: expect.any(Number),
        },
      },
      awayClub: { ...target.awayClub, logo: null },
      scheduleStatusText: null,
      previousSchedule: null,
    });
    expect(JSON.stringify(publicAfterInitial)).not.toMatch(
      /Đã Đổi Tên|HLV_RIENG_TU_D100|DAI_DIEN_RIENG_TU_D100|0988777666|Secret Contact|GHI_CHU_BM1_NOI_BO|0901234567|10 London Road/,
    );

    // References & internal published schedule also exclude private BM1 contact fields and keep immutable descriptors.
    const internalSchedule = await scheduleOf(f.officer, f.seasonId);
    expect(internalSchedule.find((m) => m.id === target.id)).toMatchObject({
      homeClub: target.homeClub,
      stadium: target.stadium,
    });
    const references = (
      await fixture
        .apiRequest(f.officer, 'get', `/seasons/${f.seasonId}/schedule-references?pageSize=100`)
        .expect(200)
    ).body.data;
    expect(JSON.stringify(references)).not.toMatch(
      /HLV_RIENG_TU_D100|DAI_DIEN_RIENG_TU_D100|0988777666|Secret Contact|GHI_CHU_BM1_NOI_BO|0901234567|10 London Road/,
    );

    // Detach logo -> public projection falls back to null while retaining historical club name.
    await fixture
      .apiRequest(clubMasterManager, 'post', `/clubs/${target.homeClub.id}/logo/remove`, {
        expectedRevision: uploadedLogo.revision,
        mediaAssetId: uploadedLogo.mediaAssetId,
      })
      .expect(200);
    const publicAfterLogoDetach = await readPublicSeasonSchedule(
      fixture.database.client,
      f.seasonId,
    );
    expect(publicAfterLogoDetach.find((m) => m.id === target.id)!.homeClub).toEqual({
      ...target.homeClub,
      logo: null,
    });

    // 5. Pending UC14 ALLOCATE to a NEW stadium stays private until approved; once approved, revision 2 captures the NEW stadium's descriptors immutably.
    const changeToAlt = await submitChange(f, {
      action: 'ALLOCATE',
      reason: 'LY_DO_NOI_BO_DOI_SAN_T031',
      supportingBasis: 'CAN_CU_DE_NGHI_NOI_BO_T031',
      items: [
        {
          matchId: target.id,
          expectedScheduleRevisionId: target.scheduleRevisionId,
          expectedMatchRevision: target.revision,
          proposedAt: '2026-09-12T10:00:00.000Z',
          proposedStadiumId: altVenue.id,
        },
      ],
    });
    const publicWhilePending = await readPublicSeasonSchedule(fixture.database.client, f.seasonId);
    expect(publicWhilePending.find((m) => m.id === target.id)).toMatchObject({
      scheduledAt: target.scheduledAt,
      stadium: target.stadium,
    });

    await fixture
      .apiRequest(f.manager, 'post', `${changeToAlt.path}/approve`, changeToAlt.input, randomUUID())
      .expect(200);

    // Rename altVenue AFTER approval -> revision 2 & approved UC14 detail keep the descriptor captured at approval.
    await renameStadium(f.officer, altVenue.id, 'Sân Mới Đã Bị Đổi Tên Sau UC14');

    const approvedChangeDetail = (
      await fixture.apiRequest(f.manager, 'get', changeToAlt.path).expect(200)
    ).body.data;
    expect(approvedChangeDetail.version.items[0].proposedStadium).toEqual(altVenue);
    expect(approvedChangeDetail.version.items[0].current.stadium).toEqual(altVenue);
    expect(JSON.stringify(approvedChangeDetail)).not.toContain('Sân Mới Đã Bị Đổi Tên Sau UC14');

    const publicAfterAlt = await readPublicSeasonSchedule(fixture.database.client, f.seasonId);
    expect(publicAfterAlt.find((m) => m.id === target.id)).toMatchObject({
      id: target.id,
      state: 'NOT_STARTED',
      scheduledAt: '2026-09-12T10:00:00.000Z',
      stadium: altVenue,
      homeClub: { ...target.homeClub, logo: null },
    });
    expect(JSON.stringify(publicAfterAlt)).not.toMatch(
      /Sân Mới Đã Bị Đổi Tên|LY_DO_NOI_BO_DOI_SAN_T031|CAN_CU_DE_NGHI_NOI_BO_T031/,
    );

    // 6. Overdue UC14 POSTPONE with positive noPlayEvidence -> public projection marks POSTPONED & previousSchedule, excluding evidence & personnel.
    const matchRev2 = (await scheduleOf(f.officer, f.seasonId)).find((m) => m.id === target.id)!;
    const postponeReq = await submitChange(f, {
      action: 'POSTPONE',
      reason: 'LY_DO_HOAN_NOI_BO_T031',
      supportingBasis: 'CAN_CU_HOAN_NOI_BO_T031',
      items: [
        {
          matchId: matchRev2.id,
          expectedScheduleRevisionId: matchRev2.scheduleRevisionId,
          expectedMatchRevision: matchRev2.revision,
        },
      ],
    });
    fixture.clock.set(new Date('2026-09-12T10:05:00.000Z'));
    const managerOverdue = await fixture.authenticate(f.manager.accountId);
    const officerOverdue = await fixture.authenticate(f.officer.accountId);
    await fixture
      .apiRequest(
        managerOverdue,
        'post',
        `${postponeReq.path}/approve`,
        {
          ...postponeReq.input,
          noPlayEvidence: [
            {
              matchId: matchRev2.id,
              summary: 'CHUNG_CU_CHUA_THI_DAU_NOI_BO_T031',
              reference: 'BB-NOI-BO-T031',
            },
          ],
        },
        randomUUID(),
      )
      .expect(200);

    const publicPostponed = await readPublicSeasonSchedule(fixture.database.client, f.seasonId);
    expect(publicPostponed.find((m) => m.id === target.id)).toEqual({
      id: target.id,
      roundNumber: target.roundNumber,
      state: 'POSTPONED',
      scheduledAt: null,
      stadium: null,
      homeClub: { ...target.homeClub, logo: null },
      awayClub: { ...target.awayClub, logo: null },
      scheduleStatusText: 'Hoãn thi đấu — chưa xác định lịch mới',
      previousSchedule: {
        scheduledAt: '2026-09-12T10:00:00.000Z',
        stadium: altVenue,
      },
    });
    expect(JSON.stringify(publicPostponed)).not.toMatch(
      /CHUNG_CU_CHUA_THI_DAU_NOI_BO_T031|BB-NOI-BO-T031|LY_DO_HOAN_NOI_BO_T031|CAN_CU_HOAN_NOI_BO_T031/,
    );
    expect(JSON.stringify(publicPostponed)).not.toContain(f.manager.accountId);
    expect(JSON.stringify(publicPostponed)).not.toContain(f.officer.accountId);

    // 7. Approved return from POSTPONED restores NOT_STARTED with same Match identity and clears previousSchedule.
    const matchRev3 = (await scheduleOf(officerOverdue, f.seasonId)).find(
      (m) => m.id === target.id,
    )!;
    const returnReq = await submitChange(
      { seasonId: f.seasonId, officer: officerOverdue, manager: managerOverdue },
      {
        action: 'ALLOCATE',
        reason: 'Xếp lịch lại trận đã hoãn T031',
        items: [
          {
            matchId: matchRev3.id,
            expectedScheduleRevisionId: matchRev3.scheduleRevisionId,
            expectedMatchRevision: matchRev3.revision,
            proposedAt: '2026-09-25T10:00:00.000Z',
            proposedStadiumId: thirdVenue.id,
          },
        ],
      },
    );
    await fixture
      .apiRequest(
        managerOverdue,
        'post',
        `${returnReq.path}/approve`,
        {
          ...returnReq.input,
          noPlayEvidence: [
            {
              matchId: matchRev3.id,
              summary: 'Xác nhận trận hoãn vẫn chưa thi đấu trước khi xếp lịch lại.',
            },
          ],
        },
        randomUUID(),
      )
      .expect(200);
    const publicReturned = await readPublicSeasonSchedule(fixture.database.client, f.seasonId);
    expect(publicReturned.find((m) => m.id === target.id)).toEqual({
      id: target.id,
      roundNumber: target.roundNumber,
      state: 'NOT_STARTED',
      scheduledAt: '2026-09-25T10:00:00.000Z',
      stadium: thirdVenue,
      homeClub: { ...target.homeClub, logo: null },
      awayClub: { ...target.awayClub, logo: null },
      scheduleStatusText: null,
      previousSchedule: null,
    });
  }, 120000);

  it('freezes a registered home ground even when every fixture uses another venue', async () => {
    const f = await prepareInitialSchedule(fixture, 4);
    const [home] = f.participations;
    const alternative = (
      await fixture
        .apiRequest(f.officer, 'post', '/stadiums', {
          code: 'NEUTRAL_P4',
          name: 'Sân trung lập',
        })
        .expect(201)
    ).body.data;
    const items = (
      await fixture.apiRequest(f.officer, 'get', `${f.path}/items?pageSize=100`).expect(200)
    ).body.data as { id: string; stadiumId: string }[];
    const saved = (
      await fixture
        .apiRequest(f.officer, 'patch', f.path, {
          expectedRevision: f.revision,
          items: items
            .filter((item) => item.stadiumId === home.stadiumId)
            .map((item) => ({ itemId: item.id, stadiumId: alternative.id })),
        })
        .expect(200)
    ).body.data;

    const nameAtApproval = 'Sân nhà tại thời điểm duyệt lịch';
    await renameStadium(f.officer, home.stadiumId, nameAtApproval);
    const readDetail = async () =>
      (await fixture.apiRequest(f.manager, 'get', f.path).expect(200)).body.data;
    const expectedHome = expect.objectContaining({
      clubId: home.clubId,
      homeStadium: expect.objectContaining({ id: home.stadiumId, name: nameAtApproval }),
    });
    expect((await readDetail()).participationBasis).toContainEqual(expectedHome);

    const matches = await approveInitial({ ...f, revision: saved.revision });
    expect(matches.map((match) => match.stadium.id)).not.toContain(home.stadiumId);

    await renameStadium(f.officer, home.stadiumId, 'Sân nhà sau khi duyệt lịch');
    const approved = await readDetail();
    expect(approved.officialSnapshot.stadiums).toContainEqual(
      expect.objectContaining({ id: home.stadiumId, name: nameAtApproval }),
    );
    expect(approved.participationBasis).toContainEqual(expectedHome);
  });

  it('preserves immutable approved descriptors in version history, enforces scoped history access and redacts scheduling details on admin /audit-logs (D094)', async () => {
    const f = await prepareInitialSchedule(fixture, 4);
    const initialMatches = await approveInitial(f);
    const target = initialMatches[0];
    const altVenue = initialMatches.find((m) => m.stadium.id !== target.stadium.id)!.stadium;

    // Rename homeClub and target stadium after initial approval.
    const clubManager = await fixture.authenticate(fixture.staff.seasonManagerA);
    await renameClub(clubManager, target.homeClub.id, {
      name: 'CLB Đổi Tên Không Được Ghi Đè Lịch Sử',
      abbreviation: 'MUT',
    });
    await renameStadium(f.officer, target.stadium.id, 'Sân Đổi Tên Không Được Ghi Đè Lịch Sử');

    // Approved ScheduleVersion detail, items and history must all preserve immutable historical Club & Stadium names.
    const approvedDetail = (await fixture.apiRequest(f.manager, 'get', f.path).expect(200)).body
      .data;
    expect(approvedDetail.participationBasis).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          clubId: target.homeClub.id,
          club: expect.objectContaining({
            name: target.homeClub.name,
            abbreviation: target.homeClub.abbreviation,
          }),
          homeStadium: expect.objectContaining({ name: target.stadium.name }),
        }),
      ]),
    );
    expect(JSON.stringify(approvedDetail)).not.toContain('Không Được Ghi Đè Lịch Sử');

    const approvedItems = (
      await fixture.apiRequest(f.manager, 'get', `${f.path}/items?pageSize=100`).expect(200)
    ).body.data as {
      homeClubId: string;
      homeClubName: string;
      stadium: { id: string; code: string; name: string } | null;
    }[];
    expect(
      approvedItems.some(
        (item) =>
          item.homeClubId === target.homeClub.id &&
          item.homeClubName === target.homeClub.name &&
          item.stadium?.name === target.stadium.name,
      ),
    ).toBe(true);
    expect(JSON.stringify(approvedItems)).not.toContain('Không Được Ghi Đè Lịch Sử');

    const initialHistory = (
      await fixture.apiRequest(f.manager, 'get', `${f.path}/history?pageSize=100`).expect(200)
    ).body.data as {
      actionCode: string;
      fixture?: { id: string; label: string } | null;
      after?: { stadium?: { id: string; code: string; name: string } | null } | null;
    }[];
    const itemEditEvents = initialHistory.filter(
      (e) => e.actionCode === 'SCHEDULE_DRAFT_ITEM_UPDATED',
    );
    expect(itemEditEvents.length).toBeGreaterThan(0);
    expect(itemEditEvents.some((e) => e.fixture?.label.includes(target.homeClub.name))).toBe(true);
    expect(itemEditEvents.some((e) => e.after?.stadium?.name === target.stadium.name)).toBe(true);
    expect(JSON.stringify(initialHistory)).not.toContain('Không Được Ghi Đè Lịch Sử');

    // Execute an overdue UC14 change with private reason, supportingBasis and noPlayEvidence.
    const changeReq = await submitChange(f, {
      action: 'ALLOCATE',
      reason: 'PRIVATE_REASON_SENTINEL_T031',
      supportingBasis: 'PRIVATE_BASIS_SENTINEL_T031',
      items: [
        {
          matchId: target.id,
          expectedScheduleRevisionId: target.scheduleRevisionId,
          expectedMatchRevision: target.revision,
          proposedAt: '2026-09-20T10:00:00.000Z',
          proposedStadiumId: altVenue.id,
        },
      ],
    });
    fixture.clock.set(new Date(Date.parse(target.scheduledAt!) + 60_000));
    const managerLater = await fixture.authenticate(f.manager.accountId);
    await fixture
      .apiRequest(
        managerLater,
        'post',
        `${changeReq.path}/approve`,
        {
          ...changeReq.input,
          noPlayEvidence: [
            {
              matchId: target.id,
              summary: 'PRIVATE_NOPLAY_EVIDENCE_SENTINEL_T031',
              reference: 'PRIVATE-REF-T031',
            },
          ],
        },
        randomUUID(),
      )
      .expect(200);

    // Authorized seasonal reader receives full change history including noPlayEvidence and before/after descriptors.
    const changeHistory = (
      await fixture
        .apiRequest(managerLater, 'get', `${changeReq.path}/history?pageSize=100`)
        .expect(200)
    ).body.data;
    const approvedChangeEvent = changeHistory.find(
      (e: { actionCode: string }) => e.actionCode === 'SCHEDULE_CHANGE_APPROVED',
    );
    expect(approvedChangeEvent).toMatchObject({
      reason: 'PRIVATE_REASON_SENTINEL_T031',
      allocations: [
        expect.objectContaining({
          matchId: target.id,
          noPlayEvidence: expect.objectContaining({
            summary: 'PRIVATE_NOPLAY_EVIDENCE_SENTINEL_T031',
            reference: 'PRIVATE-REF-T031',
            approverId: f.manager.accountId,
          }),
        }),
      ],
    });

    // Unauthorized readers (Admin without seasonal role, Registration Officer, wrong-season officer, unprivileged user) get 404; anonymous gets 401.
    const admin = await fixture.authenticate(fixture.staff.admin);
    const regOfficer = await fixture.authenticate(fixture.staff.registrationOfficerA);
    const outsider = await fixture.authenticate(fixture.staff.unprivilegedUser);
    await fixture.database.client.seasonRoleAssignment.create({
      data: {
        accountId: fixture.staff.registrationOfficerB,
        seasonId: fixture.seasons[1].id,
        roleCode: 'SCHEDULING_OFFICER',
        grantedBy: fixture.staff.admin,
        grantedAt: await fixture.database.now(),
      },
    });
    const otherSeasonOfficer = await fixture.authenticate(fixture.staff.registrationOfficerB);

    for (const deniedActor of [admin, regOfficer, otherSeasonOfficer, outsider]) {
      await fixture.apiRequest(deniedActor, 'get', `${f.path}/history`).expect(404);
      await fixture.apiRequest(deniedActor, 'get', `${changeReq.path}/history`).expect(404);
      await fixture.apiRequest(deniedActor, 'get', `/seasons/${f.seasonId}/schedule`).expect(404);
    }
    await request(fixture.app.getHttpServer()).get(`/api/v1${changeReq.path}/history`).expect(401);

    // D094: System Administrator on /audit-logs sees traceability metadata for SCHEDULE_* actions,
    // with reason/before/after strictly null and no search matches on private content.
    const adminAuditInitial = (
      await fixture
        .apiRequest(admin, 'get', '/audit-logs?actionCode=SCHEDULE_INITIAL_APPROVED&pageSize=100')
        .expect(200)
    ).body.data;
    expect(adminAuditInitial.total).toBeGreaterThanOrEqual(1);
    for (const row of adminAuditInitial.items) {
      expect(row).toMatchObject({
        actionCode: 'SCHEDULE_INITIAL_APPROVED',
        objectKind: 'ScheduleVersion',
        seasonId: f.seasonId,
        outcome: 'SUCCESS',
        objectName: null,
        reason: null,
        before: null,
        after: null,
      });
    }

    const adminAuditChange = (
      await fixture
        .apiRequest(admin, 'get', '/audit-logs?actionCode=SCHEDULE_CHANGE_APPROVED&pageSize=100')
        .expect(200)
    ).body.data;
    expect(adminAuditChange.total).toBeGreaterThanOrEqual(1);
    for (const row of adminAuditChange.items) {
      expect(row).toMatchObject({
        actionCode: 'SCHEDULE_CHANGE_APPROVED',
        objectKind: 'ScheduleChangeCase',
        seasonId: f.seasonId,
        outcome: 'SUCCESS',
        objectName: null,
        reason: null,
        before: null,
        after: null,
      });
    }
    expect(JSON.stringify(adminAuditChange)).not.toMatch(
      /PRIVATE_REASON_SENTINEL_T031|PRIVATE_BASIS_SENTINEL_T031|PRIVATE_NOPLAY_EVIDENCE_SENTINEL_T031|PRIVATE-REF-T031/,
    );
    for (const sentinel of [
      'PRIVATE_REASON_SENTINEL_T031',
      'PRIVATE_BASIS_SENTINEL_T031',
      'PRIVATE_NOPLAY_EVIDENCE_SENTINEL_T031',
    ]) {
      const searchRes = (
        await fixture
          .apiRequest(admin, 'get', `/audit-logs?search=${encodeURIComponent(sentinel)}`)
          .expect(200)
      ).body.data;
      expect(searchRes.total).toBe(0);
    }
    // Business objectKinds remain non-filterable on /audit-logs.
    await fixture.apiRequest(admin, 'get', '/audit-logs?objectKind=ScheduleChangeCase').expect(400);
    await fixture.apiRequest(admin, 'get', '/audit-logs?objectKind=ScheduleVersion').expect(400);
  }, 120000);

  it('returns generic private cross-season conflicts for inaccessible seasons and detailed historical conflicts for authorized dual-season readers across initial and UC14 validation', async () => {
    // 1. Publish Season 1 with 4 clubs and 120/30/30 planning minutes.
    const season1 = await prepareInitialSchedule(fixture, 4);
    const season1Matches = await approveInitial(season1);
    const sharedClubParticipation = season1.participations[0];
    const conflictingSeason1Match = season1Matches.find(
      (m) => m.homeClub.id === sharedClubParticipation.clubId,
    )!;

    // Rename Season 1's conflicting homeClub after Season 1 approval to verify historical label in authorized conflict detail.
    const clubMaster = await fixture.authenticate(fixture.staff.seasonManagerA);
    await renameClub(clubMaster, sharedClubParticipation.clubId, {
      name: 'CLB Mùa 1 Đã Đổi Tên',
    });

    // 2. Prepare Season 2 overlapping dates with an exclusive Season 2 officer (NO role in Season 1).
    const season2Id = fixture.seasons[1].id;
    const season2OnlyOfficerId = fixture.staff.registrationOfficerB;
    await fixture.database.client.seasonRoleAssignment.createMany({
      data: [
        ...[fixture.staff.seasonManagerA, fixture.staff.seasonManagerB].map((accountId) => ({
          accountId,
          seasonId: season2Id,
          roleCode: 'SEASON_MANAGER',
          grantedBy: fixture.staff.admin,
          grantedAt: new Date('2026-08-10T10:00:00.000Z'),
        })),
        {
          accountId: fixture.staff.stadiumMasterGrantee,
          seasonId: season2Id,
          roleCode: 'SCHEDULING_OFFICER',
          grantedBy: fixture.staff.admin,
          grantedAt: new Date('2026-08-10T10:00:00.000Z'),
        },
        {
          accountId: season2OnlyOfficerId,
          seasonId: season2Id,
          roleCode: 'SCHEDULING_OFFICER',
          grantedBy: fixture.staff.admin,
          grantedAt: new Date('2026-08-10T10:00:00.000Z'),
        },
        {
          accountId: fixture.staff.registrationOfficerA,
          seasonId: season2Id,
          roleCode: 'REGISTRATION_OFFICER',
          grantedBy: fixture.staff.admin,
          grantedAt: new Date('2026-08-10T10:00:00.000Z'),
        },
      ],
    });
    await fixture.database.client.season.update({
      where: { id: season2Id },
      data: {
        startDate: new Date('2026-08-01T00:00:00.000Z'),
        endDate: new Date('2027-05-31T00:00:00.000Z'),
      },
    });

    // Prepare Season 2 with 4 clubs, replacing one participation with the SAME Club & Stadium from Season 1.
    const season2 = await fixture.prepareSeason(4, season2Id);
    const regOfficer = await fixture.authenticate(fixture.staff.registrationOfficerA);
    const managerA = await fixture.authenticate(fixture.staff.seasonManagerA);
    const extraPlayer = (
      await fixture
        .apiRequest(
          await fixture.authenticate(fixture.staff.playerMasterGrantee),
          'post',
          '/players',
          {
            code: 'P_S2_SHARED',
            fullName: 'Cầu thủ dùng chung liên mùa',
            birthDate: '2000-01-01',
            nationalityCode: 'ENG',
            positionCode: 'CM',
          },
        )
        .expect(201)
    ).body.data as { id: string };
    const sharedApp = (
      await fixture
        .apiRequest(regOfficer, 'post', `/seasons/${season2Id}/club-applications`, {
          clubId: sharedClubParticipation.clubId,
          homeStadiumId: conflictingSeason1Match.stadium.id,
          coachName: 'HLV Mùa 2',
          representativeName: 'Đại diện Mùa 2',
          representativePhone: '0911222333',
          contactAddress: '20 Season Two Road',
          proposedPlayers: [{ playerId: extraPlayer.id, shirtNumber: 10 }],
        })
        .expect(201)
    ).body.data as { caseId: string; versionId: string; revision: string };
    let rev = sharedApp.revision;
    for (const step of ['receive', 'submit', 'approve'] as const) {
      const r = await fixture
        .apiRequest(
          step === 'approve' ? managerA : regOfficer,
          'post',
          `/club-applications/${sharedApp.caseId}/${step}`,
          { versionId: sharedApp.versionId, expectedRevision: rev, reason: 'Hồ sơ mùa 2.' },
          step === 'approve' ? randomUUID() : undefined,
        )
        .expect(200);
      rev = r.body.data.revision as string;
    }

    const season2Clubs = [
      sharedClubParticipation.clubId,
      ...season2.participations.slice(0, 3).map((p) => p.clubId),
    ];
    const season2OnlyOfficer = await fixture.authenticate(season2OnlyOfficerId);
    const dualSeasonOfficer = await fixture.authenticate(fixture.staff.stadiumMasterGrantee);

    // 3. Create Season 2 initial draft colliding with Season 1's Match on BOTH shared Club and shared Stadium.
    const draft = (
      await fixture
        .apiRequest(season2OnlyOfficer, 'post', `/seasons/${season2Id}/schedule-versions`, {
          selectedClubIds: season2Clubs,
        })
        .expect(201)
    ).body.data as { id: string; revision: string };
    const draftItems = (
      await fixture
        .apiRequest(season2OnlyOfficer, 'get', `/schedule-versions/${draft.id}/items?pageSize=100`)
        .expect(200)
    ).body.data as { id: string; roundNumber: number; homeClubId: string; awayClubId: string }[];

    const clubConflictItem = draftItems.find(
      (i) =>
        i.homeClubId === sharedClubParticipation.clubId ||
        i.awayClubId === sharedClubParticipation.clubId,
    )!;
    const stadiumOnlyConflictItem = draftItems.find(
      (i) =>
        i.homeClubId !== sharedClubParticipation.clubId &&
        i.awayClubId !== sharedClubParticipation.clubId,
    )!;
    const s2AltVenue = season2.participations[0].stadiumId;

    const patched = (
      await fixture
        .apiRequest(season2OnlyOfficer, 'patch', `/schedule-versions/${draft.id}`, {
          expectedRevision: draft.revision,
          items: draftItems.map((i, idx) => {
            if (i.id === clubConflictItem.id)
              return {
                itemId: i.id,
                scheduledAt: conflictingSeason1Match.scheduledAt,
                stadiumId: s2AltVenue,
              };
            if (i.id === stadiumOnlyConflictItem.id)
              return {
                itemId: i.id,
                scheduledAt: conflictingSeason1Match.scheduledAt,
                stadiumId: conflictingSeason1Match.stadium.id,
              };
            return {
              itemId: i.id,
              scheduledAt: new Date(Date.UTC(2026, 9, 1 + idx, 10)).toISOString(),
            };
          }),
        })
        .expect(200)
    ).body.data as { revision: string };

    // 3a. Season-2-only officer validates initial draft -> generic CLUB_CONFLICT and STADIUM_CONFLICT, ZERO Season 1 details!
    const restrictedInitialVal = (
      await fixture
        .apiRequest(season2OnlyOfficer, 'post', `/schedule-versions/${draft.id}/validate`, {
          expectedRevision: patched.revision,
        })
        .expect(200)
    ).body.data as {
      isValid: boolean;
      fixtures: { id: string; findings: Record<string, unknown>[] }[];
    };
    expect(restrictedInitialVal.isValid).toBe(false);
    const restrictedClubFinding = restrictedInitialVal.fixtures
      .find((x) => x.id === clubConflictItem.id)!
      .findings.find((x) => x.code === 'CLUB_CONFLICT');
    const restrictedStadiumFinding = restrictedInitialVal.fixtures
      .find((x) => x.id === stadiumOnlyConflictItem.id)!
      .findings.find((x) => x.code === 'STADIUM_CONFLICT');
    expect(restrictedClubFinding).toEqual({
      field: 'scheduledAt',
      code: 'CLUB_CONFLICT',
      severity: 'ERROR',
      message: 'Tài nguyên đã được sử dụng trong lịch đã duyệt.',
    });
    expect(restrictedStadiumFinding).toEqual({
      field: 'scheduledAt',
      code: 'STADIUM_CONFLICT',
      severity: 'ERROR',
      message: 'Tài nguyên đã được sử dụng trong lịch đã duyệt.',
    });
    expect(JSON.stringify(restrictedInitialVal)).not.toContain(conflictingSeason1Match.id);
    expect(JSON.stringify(restrictedInitialVal)).not.toContain(
      conflictingSeason1Match.awayClub.name,
    );

    // 3b. Dual-season officer validates the SAME draft -> sees exact Season 1 match ID, historical (pre-rename) label, and intervals!
    const authorizedInitialVal = (
      await fixture
        .apiRequest(dualSeasonOfficer, 'post', `/schedule-versions/${draft.id}/validate`, {
          expectedRevision: patched.revision,
        })
        .expect(200)
    ).body.data as {
      fixtures: { id: string; findings: Record<string, unknown>[] }[];
    };
    const authStadiumFinding = authorizedInitialVal.fixtures
      .find((x) => x.id === stadiumOnlyConflictItem.id)!
      .findings.find((x) => x.code === 'STADIUM_CONFLICT');
    expect(authStadiumFinding).toMatchObject({
      code: 'STADIUM_CONFLICT',
      relatedItemIds: [conflictingSeason1Match.id],
      conflicts: [
        expect.objectContaining({
          itemId: conflictingSeason1Match.id,
          label: `Vòng ${conflictingSeason1Match.roundNumber}: ${conflictingSeason1Match.homeClub.name} – ${conflictingSeason1Match.awayClub.name}`,
        }),
      ],
    });
    expect(JSON.stringify(authStadiumFinding)).not.toContain('CLB Mùa 1 Đã Đổi Tên');

    // 4. Fix Season 2 draft to non-conflicting slots, approve Season 2, then test UC14 cross-season conflict privacy.
    const cleanPatch = (
      await fixture
        .apiRequest(season2OnlyOfficer, 'patch', `/schedule-versions/${draft.id}`, {
          expectedRevision: patched.revision,
          items: draftItems.map((i, idx) => ({
            itemId: i.id,
            scheduledAt: new Date(Date.UTC(2026, 9, 1 + idx, 10)).toISOString(),
            stadiumId: s2AltVenue,
          })),
        })
        .expect(200)
    ).body.data as { revision: string };
    const s2Manager = await fixture.authenticate(fixture.staff.seasonManagerB);
    const s2Matches = await approveInitial({
      seasonId: season2Id,
      id: draft.id,
      path: `/schedule-versions/${draft.id}`,
      revision: cleanPatch.revision,
      officer: season2OnlyOfficer,
      manager: s2Manager,
    });
    const s2Match = s2Matches.find(
      (m) =>
        m.homeClub.id !== sharedClubParticipation.clubId &&
        m.awayClub.id !== sharedClubParticipation.clubId,
    )!;
    const uc14Draft = (
      await fixture
        .apiRequest(
          season2OnlyOfficer,
          'post',
          `/seasons/${season2Id}/schedule-adjustment-requests`,
          {
            action: 'ALLOCATE',
            reason: 'Kiểm tra xung đột liên mùa kín trong UC14',
            items: [
              {
                matchId: s2Match.id,
                expectedScheduleRevisionId: s2Match.scheduleRevisionId,
                expectedMatchRevision: s2Match.revision,
                proposedAt: conflictingSeason1Match.scheduledAt,
                proposedStadiumId: conflictingSeason1Match.stadium.id,
              },
            ],
          },
        )
        .expect(201)
    ).body.data as { id: string; relatedId: string };

    const restrictedUc14Val = (
      await fixture
        .apiRequest(
          season2OnlyOfficer,
          'post',
          `/schedule-adjustment-requests/${uc14Draft.id}/validate`,
          { versionId: uc14Draft.relatedId, expectedRevision: '1' },
        )
        .expect(200)
    ).body.data;
    expect(restrictedUc14Val.isValid).toBe(false);
    expect(restrictedUc14Val.fixtures[0].findings).toEqual([
      {
        field: 'scheduledAt',
        code: 'STADIUM_CONFLICT',
        severity: 'ERROR',
        message: 'Tài nguyên đã được sử dụng trong lịch đã duyệt.',
      },
    ]);
    expect(JSON.stringify(restrictedUc14Val)).not.toContain(conflictingSeason1Match.id);
    expect(JSON.stringify(restrictedUc14Val)).not.toContain(conflictingSeason1Match.awayClub.name);

    const authorizedUc14Val = (
      await fixture
        .apiRequest(
          dualSeasonOfficer,
          'post',
          `/schedule-adjustment-requests/${uc14Draft.id}/validate`,
          { versionId: uc14Draft.relatedId, expectedRevision: '1' },
        )
        .expect(200)
    ).body.data;
    expect(authorizedUc14Val.fixtures[0].findings).toEqual([
      expect.objectContaining({
        code: 'STADIUM_CONFLICT',
        relatedItemIds: [conflictingSeason1Match.id],
        conflicts: [
          expect.objectContaining({
            itemId: conflictingSeason1Match.id,
            label: `Vòng ${conflictingSeason1Match.roundNumber}: ${conflictingSeason1Match.homeClub.name} – ${conflictingSeason1Match.awayClub.name}`,
          }),
        ],
      }),
    ]);

    // 5. Once Season 1 postpones (releases) conflictingSeason1Match, Season 2 UC14 validation clears cleanly!
    const postponeS1 = await submitChange(season1, {
      action: 'POSTPONE',
      reason: 'Giải phóng sân ở mùa 1',
      items: [
        {
          matchId: conflictingSeason1Match.id,
          expectedScheduleRevisionId: conflictingSeason1Match.scheduleRevisionId,
          expectedMatchRevision: conflictingSeason1Match.revision,
        },
      ],
    });
    await fixture
      .apiRequest(
        season1.manager,
        'post',
        `${postponeS1.path}/approve`,
        postponeS1.input,
        randomUUID(),
      )
      .expect(200);
    const clearedUc14Val = (
      await fixture
        .apiRequest(
          season2OnlyOfficer,
          'post',
          `/schedule-adjustment-requests/${uc14Draft.id}/validate`,
          { versionId: uc14Draft.relatedId, expectedRevision: '1' },
        )
        .expect(200)
    ).body.data;
    expect(clearedUc14Val.isValid).toBe(true);
  }, 120000);
});
