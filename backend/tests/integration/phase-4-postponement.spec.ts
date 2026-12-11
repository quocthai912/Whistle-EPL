import { randomUUID } from 'node:crypto';
import type { Prisma } from '../../src/generated/prisma/client';
import {
  PostgresRelationCatalog,
  SeasonDependenciesService,
} from '../../src/season-regulations/season-dependencies.service';
import { prepareInitialSchedule } from '../fixtures/phase-4-initial-schedule';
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

describe('PHASE 4 match postponement, return and D103 continuity through HTTP', () => {
  const fixture = setupPhase4SchedulingFixture();
  type AuthActor = Awaited<ReturnType<typeof fixture.authenticate>>;

  beforeAll(async () => {
    // An interrupted run can leave these objects behind after the fixture reset.
    await fixture.database.client.$executeRawUnsafe(
      'DROP TRIGGER IF EXISTS phase4_postpone_fault ON audit_record',
    );
    await fixture.database.client.$executeRawUnsafe(
      'DROP TRIGGER IF EXISTS phase4_return_fault ON match',
    );
    await fixture.database.client.$executeRawUnsafe(
      'DROP FUNCTION IF EXISTS phase4_postpone_fault()',
    );
    await fixture.database.client.$executeRawUnsafe(
      'DROP FUNCTION IF EXISTS phase4_return_fault()',
    );
  });

  async function published(
    options: { seasonId?: string; allocationStartDay?: number; preparationMinutes?: number } = {},
  ) {
    const f = await prepareInitialSchedule(fixture, 4, options);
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
    const matches = await scheduleOf(f.officer, f.seasonId);
    return { ...f, matches };
  }

  async function scheduleOf(actor: AuthActor, seasonId: string) {
    return (
      await fixture
        .apiRequest(actor, 'get', `/seasons/${seasonId}/schedule?pageSize=100`)
        .expect(200)
    ).body.data as PublishedMatch[];
  }

  async function submitChangeProposal(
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

  function postponeProposal(
    f: { seasonId: string; officer: AuthActor; manager: AuthActor },
    items: PublishedMatch[],
    reason = 'Hoãn trận do thời tiết xấu',
    supportingBasis?: string,
  ) {
    return submitChangeProposal(f, {
      action: 'POSTPONE',
      reason,
      ...(supportingBasis === undefined ? {} : { supportingBasis }),
      items: items.map((m) => ({
        matchId: m.id,
        expectedScheduleRevisionId: m.scheduleRevisionId,
        expectedMatchRevision: m.revision,
      })),
    });
  }

  function allocateProposal(
    f: { seasonId: string; officer: AuthActor; manager: AuthActor },
    items: { match: PublishedMatch; proposedAt: string; proposedStadiumId: string }[],
    reason = 'Xếp lịch lại trận đấu',
  ) {
    return submitChangeProposal(f, {
      action: 'ALLOCATE',
      reason,
      items: items.map(({ match, proposedAt, proposedStadiumId }) => ({
        matchId: match.id,
        expectedScheduleRevisionId: match.scheduleRevisionId,
        expectedMatchRevision: match.revision,
        proposedAt,
        proposedStadiumId,
      })),
    });
  }

  async function expectInvalidDraft(
    actor: AuthActor,
    seasonId: string,
    body: Record<string, unknown>,
    expectedCode: string,
  ) {
    const draft = (
      await fixture
        .apiRequest(actor, 'post', `/seasons/${seasonId}/schedule-adjustment-requests`, body)
        .expect(201)
    ).body.data;
    const path = `/schedule-adjustment-requests/${draft.id}`;
    const validation = (
      await fixture
        .apiRequest(actor, 'post', `${path}/validate`, {
          versionId: draft.relatedId,
          expectedRevision: '1',
        })
        .expect(200)
    ).body.data;
    expect(validation.isValid).toBe(false);
    expect(validation.fixtures[0].findings).toEqual(
      expect.arrayContaining([expect.objectContaining({ code: expectedCode })]),
    );
    await fixture
      .apiRequest(actor, 'post', `${path}/submit`, {
        versionId: draft.relatedId,
        expectedRevision: '1',
      })
      .expect(409);
    return { id: draft.id as string, path, versionId: draft.relatedId as string };
  }

  async function holdLockWhileApproving(
    table: 'season' | 'stadium',
    rowId: string,
    approveRequest: () => Promise<{ status: number }>,
    mutateBeforeCommit: (db: Prisma.TransactionClient) => Promise<void>,
  ) {
    let locked!: () => void;
    let unlock!: () => void;
    const ready = new Promise<void>((resolve) => {
      locked = resolve;
    });
    const release = new Promise<void>((resolve) => {
      unlock = resolve;
    });
    const blocker = fixture.database.client.$transaction(
      async (db) => {
        if (table === 'season')
          await db.$queryRaw`SELECT id FROM season WHERE id=${rowId}::uuid FOR UPDATE`;
        else await db.$queryRaw`SELECT id FROM stadium WHERE id=${rowId}::uuid FOR UPDATE`;
        locked();
        await release;
        await mutateBeforeCommit(db);
      },
      { timeout: 15000 },
    );
    await ready;
    const approval = approveRequest();
    try {
      const deadline = Date.now() + 5000;
      const pattern = `%${table}%`;
      let waiting = false;
      while (Date.now() < deadline) {
        const rows = await fixture.database.client.$queryRaw<
          { waiting: boolean }[]
        >`SELECT EXISTS(SELECT 1 FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock' AND query LIKE ${pattern}) AS waiting`;
        if (rows[0].waiting) {
          waiting = true;
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      expect(waiting).toBe(true);
    } finally {
      unlock();
      await blocker;
    }
    return approval;
  }

  it('keeps pending postponement private/unreleased, releases allocation only on approval, preserves historical descriptors/identity and has no statistical effect', async () => {
    const f = await published();
    const target = f.matches[0];
    const other = f.matches.find(
      (m) =>
        m.id !== target.id &&
        m.homeClub.id !== target.homeClub.id &&
        m.awayClub.id !== target.homeClub.id &&
        m.homeClub.id !== target.awayClub.id &&
        m.awayClub.id !== target.awayClub.id,
    )!;

    // Reject replacement fields on POSTPONE.
    await fixture
      .apiRequest(f.officer, 'post', `/seasons/${f.seasonId}/schedule-adjustment-requests`, {
        action: 'POSTPONE',
        reason: 'Không cho phép kèm lịch thay thế',
        items: [
          {
            matchId: target.id,
            expectedScheduleRevisionId: target.scheduleRevisionId,
            expectedMatchRevision: target.revision,
            proposedAt: '2026-09-10T10:00:00.000Z',
            proposedStadiumId: target.stadium.id,
          },
        ],
      })
      .expect(400);

    const p = await postponeProposal(f, [target]);

    // While PENDING, Match remains NOT_STARTED/ALLOCATED and the slot is NOT released.
    const pendingMatch = (await scheduleOf(f.officer, f.seasonId)).find((m) => m.id === target.id)!;
    expect(pendingMatch).toMatchObject({
      id: target.id,
      state: 'NOT_STARTED',
      allocationState: 'ALLOCATED',
      scheduledAt: target.scheduledAt,
      scheduleRevisionId: target.scheduleRevisionId,
      scheduleRevisionNumber: 1,
    });

    const reuseDraft = await expectInvalidDraft(
      f.officer,
      f.seasonId,
      {
        action: 'ALLOCATE',
        reason: 'Thử dùng sân của trận đang chờ hoãn',
        items: [
          {
            matchId: other.id,
            expectedScheduleRevisionId: other.scheduleRevisionId,
            expectedMatchRevision: other.revision,
            proposedAt: target.scheduledAt!,
            proposedStadiumId: target.stadium.id,
          },
        ],
      },
      'STADIUM_CONFLICT',
    );

    // Rename the stadium through HTTP before postponement approval; RELEASED revision preserves prior descriptor.
    const stadiumDetail = (
      await fixture.apiRequest(f.officer, 'get', `/stadiums/${target.stadium.id}`).expect(200)
    ).body.data;
    await fixture
      .apiRequest(f.officer, 'patch', `/stadiums/${target.stadium.id}`, {
        expectedRevision: stadiumDetail.revision,
        name: 'Tên sân đã đổi trước khi hoãn',
      })
      .expect(200);

    // Preparer cannot approve own postponement.
    await fixture
      .apiRequest(f.officer, 'post', `${p.path}/approve`, p.input, randomUUID())
      .expect(403);

    const beforeSeason = await fixture.database.client.season.findUniqueOrThrow({
      where: { id: f.seasonId },
      select: { statisticsRevision: true },
    });

    await fixture
      .apiRequest(f.manager, 'post', `${p.path}/approve`, p.input, randomUUID())
      .expect(200);

    const afterMatch = (await scheduleOf(f.officer, f.seasonId)).find((m) => m.id === target.id)!;
    expect(afterMatch).toMatchObject({
      id: target.id,
      roundNumber: target.roundNumber,
      homeClub: target.homeClub,
      awayClub: target.awayClub,
      state: 'POSTPONED',
      allocationState: 'RELEASED',
      scheduledAt: target.scheduledAt,
      stadium: target.stadium,
      scheduleRevisionNumber: 2,
      revision: '2',
    });

    const afterSeason = await fixture.database.client.season.findUniqueOrThrow({
      where: { id: f.seasonId },
      select: { statisticsRevision: true },
    });
    expect(afterSeason.statisticsRevision).toBe(beforeSeason.statisticsRevision);

    // Released slot can now be validly allocated to another Match.
    const afterValidation = (
      await fixture
        .apiRequest(f.officer, 'post', `${reuseDraft.path}/validate`, {
          versionId: reuseDraft.versionId,
          expectedRevision: '1',
        })
        .expect(200)
    ).body.data;
    expect(afterValidation.isValid).toBe(true);
    const reuse = await allocateProposal(
      f,
      [{ match: other, proposedAt: target.scheduledAt!, proposedStadiumId: target.stadium.id }],
      'Tận dụng khung giờ và sân vừa giải phóng',
    );
    await fixture
      .apiRequest(f.manager, 'post', `${reuse.path}/approve`, reuse.input, randomUUID())
      .expect(200);

    // Cannot postpone an already-POSTPONED Match.
    await expectInvalidDraft(
      f.officer,
      f.seasonId,
      {
        action: 'POSTPONE',
        reason: 'Hoãn trùng trận đã hoãn',
        items: [
          {
            matchId: afterMatch.id,
            expectedScheduleRevisionId: afterMatch.scheduleRevisionId,
            expectedMatchRevision: afterMatch.revision,
          },
        ],
      },
      'STATE_CONFLICT',
    );

    // History retains immutable ALLOCATED -> RELEASED transition and descriptors.
    const history = (
      await fixture.apiRequest(f.manager, 'get', `${p.path}/history?pageSize=100`).expect(200)
    ).body.data;
    const approvedEvent = history.find(
      (e: { actionCode: string }) => e.actionCode === 'SCHEDULE_CHANGE_APPROVED',
    );
    expect(approvedEvent.allocations).toEqual([
      expect.objectContaining({
        matchId: target.id,
        before: expect.objectContaining({
          scheduleRevisionId: target.scheduleRevisionId,
          allocationState: 'ALLOCATED',
          scheduledAt: target.scheduledAt,
        }),
        after: expect.objectContaining({
          scheduleRevisionId: afterMatch.scheduleRevisionId,
          allocationState: 'RELEASED',
          scheduledAt: target.scheduledAt,
          officialSnapshot: expect.objectContaining({ stadium: target.stadium }),
        }),
      }),
    ]);
  }, 90000);

  it('returns a postponed Match only by approved future conflict-free allocation, rejects time equality at submit and approval, and allows mistaken-postponement restoration', async () => {
    const f = await published();
    const target = f.matches[0];
    const other = f.matches.find(
      (m) =>
        m.id !== target.id &&
        m.homeClub.id !== target.homeClub.id &&
        m.awayClub.id !== target.homeClub.id &&
        m.homeClub.id !== target.awayClub.id &&
        m.awayClub.id !== target.awayClub.id,
    )!;
    const altVenue = f.matches.find((m) => m.stadium.id !== target.stadium.id)!.stadium;

    // Postpone target first.
    const p = await postponeProposal(f, [target]);
    await fixture
      .apiRequest(f.manager, 'post', `${p.path}/approve`, p.input, randomUUID())
      .expect(200);
    const postponed = (await scheduleOf(f.officer, f.seasonId)).find((m) => m.id === target.id)!;
    expect(postponed.state).toBe('POSTPONED');

    // No direct state bypass or undo route.
    await fixture
      .apiRequest(f.officer, 'post', `/seasons/${f.seasonId}/schedule-adjustment-requests`, {
        action: 'ALLOCATE',
        reason: 'Không cho phép gán trạng thái trực tiếp',
        state: 'IN_PROGRESS',
        items: [
          {
            matchId: postponed.id,
            expectedScheduleRevisionId: postponed.scheduleRevisionId,
            expectedMatchRevision: postponed.revision,
            proposedAt: '2026-09-10T10:00:00.000Z',
            proposedStadiumId: altVenue.id,
          },
        ],
      })
      .expect(400);
    await fixture.apiRequest(f.manager, 'post', `${p.path}/undo`, {}).expect(404);

    // Return kickoff equal to trusted now at submit must fail.
    const nowInstant = (await fixture.database.now()).toISOString();
    await expectInvalidDraft(
      f.officer,
      f.seasonId,
      {
        action: 'ALLOCATE',
        reason: 'Kiểm tra giờ mới bằng hiện tại lúc gửi duyệt',
        items: [
          {
            matchId: postponed.id,
            expectedScheduleRevisionId: postponed.scheduleRevisionId,
            expectedMatchRevision: postponed.revision,
            proposedAt: nowInstant,
            proposedStadiumId: altVenue.id,
          },
        ],
      },
      'KICKOFF_NOT_FUTURE',
    );

    // Return kickoff crossing equality with now while PENDING must fail at final approval.
    const expiringKickoff = '2026-08-11T10:00:00.000Z';
    const expiringReturn = await allocateProposal(
      f,
      [{ match: postponed, proposedAt: expiringKickoff, proposedStadiumId: altVenue.id }],
      'Kiểm tra giờ xếp lịch lại hết hạn lúc duyệt',
    );
    fixture.clock.set(new Date(expiringKickoff));
    const managerAtBoundary = await fixture.authenticate(f.manager.accountId);
    const officerAtBoundary = await fixture.authenticate(f.officer.accountId);
    await fixture
      .apiRequest(
        managerAtBoundary,
        'post',
        `${expiringReturn.path}/approve`,
        expiringReturn.input,
        randomUUID(),
      )
      .expect(409);
    const stillPostponedAfterExpiry = (await scheduleOf(officerAtBoundary, f.seasonId)).find(
      (m) => m.id === target.id,
    )!;
    expect(stillPostponedAfterExpiry).toMatchObject({
      state: 'POSTPONED',
      allocationState: 'RELEASED',
      scheduleRevisionId: postponed.scheduleRevisionId,
    });

    // Mistaken postponement restoration: returning to the exact same future time and available stadium succeeds.
    const restore = await allocateProposal(
      { ...f, officer: officerAtBoundary, manager: managerAtBoundary },
      [
        {
          match: postponed,
          proposedAt: target.scheduledAt!,
          proposedStadiumId: target.stadium.id,
        },
      ],
      'Khôi phục trận do hoãn nhầm qua phê duyệt UC14',
    );
    await fixture
      .apiRequest(managerAtBoundary, 'post', `${restore.path}/approve`, restore.input, randomUUID())
      .expect(200);
    const restored = (await scheduleOf(officerAtBoundary, f.seasonId)).find(
      (m) => m.id === target.id,
    )!;
    expect(restored).toMatchObject({
      id: target.id,
      roundNumber: target.roundNumber,
      homeClub: target.homeClub,
      awayClub: target.awayClub,
      state: 'NOT_STARTED',
      allocationState: 'ALLOCATED',
      scheduledAt: target.scheduledAt,
      scheduleRevisionNumber: 3,
      revision: '3',
    });

    // Postpone again, reuse the released slot, reject conflicting return, then return to a new venue/time.
    const p2 = await postponeProposal(
      { ...f, officer: officerAtBoundary, manager: managerAtBoundary },
      [restored],
      'Hoãn lần hai để kiểm tra lịch mới',
    );
    await fixture
      .apiRequest(managerAtBoundary, 'post', `${p2.path}/approve`, p2.input, randomUUID())
      .expect(200);
    const postponed2 = (await scheduleOf(officerAtBoundary, f.seasonId)).find(
      (m) => m.id === target.id,
    )!;

    const reuse = await allocateProposal(
      { ...f, officer: officerAtBoundary, manager: managerAtBoundary },
      [{ match: other, proposedAt: target.scheduledAt!, proposedStadiumId: target.stadium.id }],
      'Chiếm chỗ đã giải phóng',
    );
    await fixture
      .apiRequest(managerAtBoundary, 'post', `${reuse.path}/approve`, reuse.input, randomUUID())
      .expect(200);

    await expectInvalidDraft(
      officerAtBoundary,
      f.seasonId,
      {
        action: 'ALLOCATE',
        reason: 'Thử quay lại khung giờ đã bị chiếm',
        items: [
          {
            matchId: postponed2.id,
            expectedScheduleRevisionId: postponed2.scheduleRevisionId,
            expectedMatchRevision: postponed2.revision,
            proposedAt: target.scheduledAt!,
            proposedStadiumId: target.stadium.id,
          },
        ],
      },
      'STADIUM_CONFLICT',
    );

    const validReturn = await allocateProposal(
      { ...f, officer: officerAtBoundary, manager: managerAtBoundary },
      [
        {
          match: postponed2,
          proposedAt: '2026-09-15T10:00:00.000Z',
          proposedStadiumId: altVenue.id,
        },
      ],
      'Xếp lịch lại tại sân khả dụng mới',
    );
    await fixture
      .apiRequest(
        managerAtBoundary,
        'post',
        `${validReturn.path}/approve`,
        validReturn.input,
        randomUUID(),
      )
      .expect(200);
    const finalMatch = (await scheduleOf(officerAtBoundary, f.seasonId)).find(
      (m) => m.id === target.id,
    )!;
    expect(finalMatch).toMatchObject({
      id: target.id,
      roundNumber: target.roundNumber,
      homeClub: target.homeClub,
      awayClub: target.awayClub,
      state: 'NOT_STARTED',
      allocationState: 'ALLOCATED',
      scheduledAt: '2026-09-15T10:00:00.000Z',
      stadium: altVenue,
      scheduleRevisionNumber: 5,
      revision: '5',
    });
    const seasonRow = await fixture.database.client.season.findUniqueOrThrow({
      where: { id: f.seasonId },
      select: { statisticsRevision: true },
    });
    expect(seasonRow.statisticsRevision).toBe(0n);
  }, 90000);

  it('rejects postponement and adjustment for started or ended Matches, and gates pending postponement and return on official results', async () => {
    const f = await published();
    const [startedMatch, endedMatch, racedMatch, returnMatch] = f.matches;
    const altVenue = f.matches.find((m) => m.stadium.id !== returnMatch.stadium.id)!.stadium;

    // Controlled Match states representing PHASE 5 progression (not UC14-writable).
    await fixture.database.client.match.update({
      where: { id: startedMatch.id },
      data: { state: 'IN_PROGRESS', actualKickoff: new Date('2026-08-10T09:00:00Z') },
    });
    await fixture.database.client.match.update({
      where: { id: endedMatch.id },
      data: {
        state: 'ENDED',
        actualKickoff: new Date('2026-08-10T09:00:00Z'),
        actualEnd: new Date('2026-08-10T09:01:00Z'),
      },
    });

    for (const ineligible of [startedMatch, endedMatch]) {
      await expectInvalidDraft(
        f.officer,
        f.seasonId,
        {
          action: 'POSTPONE',
          reason: 'Thử hoãn trận đã bắt đầu hoặc kết thúc',
          items: [
            {
              matchId: ineligible.id,
              expectedScheduleRevisionId: ineligible.scheduleRevisionId,
              expectedMatchRevision: ineligible.revision,
            },
          ],
        },
        'STATE_CONFLICT',
      );
      await expectInvalidDraft(
        f.officer,
        f.seasonId,
        {
          action: 'ALLOCATE',
          reason: 'Thử điều chỉnh trận đã bắt đầu hoặc kết thúc',
          items: [
            {
              matchId: ineligible.id,
              expectedScheduleRevisionId: ineligible.scheduleRevisionId,
              expectedMatchRevision: ineligible.revision,
              proposedAt: '2026-09-22T10:00:00.000Z',
              proposedStadiumId: ineligible.stadium.id,
            },
          ],
        },
        'STATE_CONFLICT',
      );
    }

    // Prepare both a pending postponement and a pending return from POSTPONED for official-result gates.
    const p = await postponeProposal(f, [racedMatch]);
    const prepPostpone = await postponeProposal(f, [returnMatch]);
    await fixture
      .apiRequest(
        f.manager,
        'post',
        `${prepPostpone.path}/approve`,
        prepPostpone.input,
        randomUUID(),
      )
      .expect(200);
    const postponedForReturn = (await scheduleOf(f.officer, f.seasonId)).find(
      (m) => m.id === returnMatch.id,
    )!;
    const pendingReturn = await allocateProposal(
      f,
      [
        {
          match: postponedForReturn,
          proposedAt: '2026-09-23T10:00:00.000Z',
          proposedStadiumId: altVenue.id,
        },
      ],
      'Xếp lịch lại kiểm tra cổng kết quả chính thức',
    );

    const catalogFailure = jest
      .spyOn(PostgresRelationCatalog.prototype, 'existing')
      .mockRejectedValue(new Error('Isolated catalog failure'));
    try {
      await fixture
        .apiRequest(f.manager, 'post', `${p.path}/approve`, p.input, randomUUID())
        .expect(503);
      await fixture
        .apiRequest(
          f.manager,
          'post',
          `${pendingReturn.path}/approve`,
          pendingReturn.input,
          randomUUID(),
        )
        .expect(503);
    } finally {
      catalogFailure.mockRestore();
    }

    const originalRead = SeasonDependenciesService.prototype.read;
    const confirmedResultSpy = jest
      .spyOn(SeasonDependenciesService.prototype, 'read')
      .mockImplementation(function (this: SeasonDependenciesService, kind, context, request) {
        if (kind === 'officialResultFreeze') {
          const reportId = randomUUID();
          return Promise.resolve({
            status: 'KNOWN',
            facts: {
              firstOfficialReportVersionId: reportId,
              firstConfirmedAt: '2026-08-10T10:00:00.000Z',
              basisRegulationVersionId: f.regulationVersionId,
              frozenRules: {
                clubCount: 4,
                winPoints: 3,
                drawPoints: 1,
                lossPoints: 0,
                rankingPriority: ['POINTS', 'GOAL_DIFFERENCE', 'GOALS_FOR'],
                qualificationCount: 1,
                relegationCount: 1,
              },
              confirmedReportVersionIds: [reportId],
            },
            basis: {
              owner: 'match-results',
              sourceRevision: '1',
              references: [reportId, f.regulationVersionId],
            },
            locks: [],
          }) as ReturnType<SeasonDependenciesService['read']>;
        }
        return originalRead.call(this, kind, context, request);
      });
    try {
      await fixture
        .apiRequest(f.manager, 'post', `${p.path}/approve`, p.input, randomUUID())
        .expect(503);
      await fixture
        .apiRequest(
          f.manager,
          'post',
          `${pendingReturn.path}/approve`,
          pendingReturn.input,
          randomUUID(),
        )
        .expect(503);
    } finally {
      confirmedResultSpy.mockRestore();
    }

    // Recheck Match state after a real Season lock wait when Match transitions to IN_PROGRESS.
    const approval = await holdLockWhileApproving(
      'season',
      f.seasonId,
      () =>
        fixture
          .apiRequest(f.manager, 'post', `${p.path}/approve`, p.input, randomUUID())
          .then((r) => r),
      async (db) => {
        await db.match.update({
          where: { id: racedMatch.id },
          data: {
            state: 'IN_PROGRESS',
            actualKickoff: new Date('2026-08-10T09:00:00Z'),
            revision: { increment: 1 },
          },
        });
      },
    );
    expect(approval.status).toBe(409);
    const current = (await scheduleOf(f.manager, f.seasonId)).find((m) => m.id === racedMatch.id)!;
    expect(current.state).toBe('IN_PROGRESS');
    expect(current.allocationState).toBe('ALLOCATED');
  }, 90000);

  it('requires fresh positive no-play decision evidence for both overdue postponement and overdue return while keeping proposal content immutable', async () => {
    const f = await published();
    const target = f.matches[0];
    const altVenue = f.matches.find((m) => m.stadium.id !== target.stadium.id)!.stadium;

    // 1. Overdue postponement: current kickoff passes before approval.
    const p = await postponeProposal(
      f,
      [target],
      'Hoãn do sự cố sân bãi',
      'Cơ sở đề xuất ban đầu của cán bộ xếp lịch',
    );
    const overdueInstant = new Date(Date.parse(target.scheduledAt!) + 60_000);
    fixture.clock.set(overdueInstant);
    const manager = await fixture.authenticate(f.manager.accountId);
    const officer = await fixture.authenticate(f.officer.accountId);

    // Missing evidence fails (409); blank evidence fails (400).
    await fixture
      .apiRequest(manager, 'post', `${p.path}/approve`, p.input, randomUUID())
      .expect(409);
    await fixture
      .apiRequest(
        manager,
        'post',
        `${p.path}/approve`,
        { ...p.input, noPlayEvidence: [{ matchId: target.id, summary: '   ' }] },
        randomUUID(),
      )
      .expect(400);

    // Positive current evidence succeeds and stays separate from immutable supportingBasis.
    p.input.noPlayEvidence = [
      {
        matchId: target.id,
        summary: 'Giám sát trận đấu và tổ trọng tài xác nhận trận chưa khai cuộc.',
        reference: 'BB-HOAN-01',
      },
    ];
    await fixture
      .apiRequest(manager, 'post', `${p.path}/approve`, p.input, randomUUID())
      .expect(200);

    const detail = (await fixture.apiRequest(manager, 'get', p.path).expect(200)).body.data.version;
    expect(detail.supportingBasis).toBe('Cơ sở đề xuất ban đầu của cán bộ xếp lịch');
    expect(detail.noPlayEvidence).toEqual([
      expect.objectContaining({
        matchId: target.id,
        summary: p.input.noPlayEvidence[0].summary,
        reference: 'BB-HOAN-01',
        approverId: manager.accountId,
      }),
    ]);

    // 2. Overdue return: last approved pre-postponement kickoff has passed.
    const postponed = (await scheduleOf(officer, f.seasonId)).find((m) => m.id === target.id)!;
    // Returning to the same historical (now-past) kickoff MUST still fail.
    await expectInvalidDraft(
      officer,
      f.seasonId,
      {
        action: 'ALLOCATE',
        reason: 'Thử trả về giờ cũ đã qua',
        items: [
          {
            matchId: postponed.id,
            expectedScheduleRevisionId: postponed.scheduleRevisionId,
            expectedMatchRevision: postponed.revision,
            proposedAt: target.scheduledAt!,
            proposedStadiumId: altVenue.id,
          },
        ],
      },
      'KICKOFF_NOT_FUTURE',
    );

    // Valid future return still requires positive current noPlayEvidence because pre-postponement kickoff passed.
    const returnReq = await allocateProposal(
      { ...f, officer, manager },
      [
        {
          match: postponed,
          proposedAt: '2026-09-20T10:00:00.000Z',
          proposedStadiumId: altVenue.id,
        },
      ],
      'Xếp lịch lại sau khi quá giờ cũ',
    );
    await fixture
      .apiRequest(manager, 'post', `${returnReq.path}/approve`, returnReq.input, randomUUID())
      .expect(409);
    returnReq.input.noPlayEvidence = [
      {
        matchId: postponed.id,
        summary: 'Xác nhận trực tiếp trước khi xếp lịch lại rằng trận chưa từng diễn ra.',
      },
    ];
    await fixture
      .apiRequest(manager, 'post', `${returnReq.path}/approve`, returnReq.input, randomUUID())
      .expect(200);
    const returnedMatch = (await scheduleOf(officer, f.seasonId)).find((m) => m.id === target.id)!;
    expect(returnedMatch).toMatchObject({
      id: target.id,
      state: 'NOT_STARTED',
      allocationState: 'ALLOCATED',
      scheduledAt: '2026-09-20T10:00:00.000Z',
    });

    // Evidence remains private from unauthorized users.
    const outsider = await fixture.authenticate(fixture.staff.unprivilegedUser);
    await fixture.apiRequest(outsider, 'get', p.path).expect(404);
    await fixture.apiRequest(outsider, 'get', `${p.path}/history`).expect(404);
  }, 90000);

  it('supports idempotent POSTPONE draft edits/successors, inherited editor exclusion and delegated UC14 approval while rejecting mixed batches', async () => {
    const f = await published();
    const [m1, m2] = f.matches;

    const createKey = randomUUID();
    const created = (
      await fixture
        .apiRequest(
          f.officer,
          'post',
          `/seasons/${f.seasonId}/schedule-adjustment-requests`,
          {
            action: 'POSTPONE',
            reason: 'Đề nghị hoãn ban đầu',
            items: [
              {
                matchId: m1.id,
                expectedScheduleRevisionId: m1.scheduleRevisionId,
                expectedMatchRevision: m1.revision,
              },
            ],
          },
          createKey,
        )
        .expect(201)
    ).body.data;
    const path = `/schedule-adjustment-requests/${created.id}`;

    // Reject switching action family or sending mixed allocation fields on PATCH.
    await fixture
      .apiRequest(f.officer, 'patch', `${path}/draft`, {
        versionId: created.relatedId,
        expectedRevision: '1',
        action: 'ALLOCATE',
        reason: 'Không cho đổi loại hành động',
      })
      .expect(400);
    await fixture
      .apiRequest(
        f.officer,
        'patch',
        `${path}/draft`,
        {
          versionId: created.relatedId,
          expectedRevision: '1',
          items: [
            {
              matchId: m1.id,
              expectedScheduleRevisionId: m1.scheduleRevisionId,
              expectedMatchRevision: m1.revision,
            },
            {
              matchId: m2.id,
              expectedScheduleRevisionId: m2.scheduleRevisionId,
              expectedMatchRevision: m2.revision,
              proposedAt: '2026-09-12T10:00:00.000Z',
              proposedStadiumId: m2.stadium.id,
            },
          ],
        },
        randomUUID(),
      )
      .expect(400);

    // Valid idempotent PATCH on POSTPONE draft with omitted action replays cleanly.
    const patchKey = randomUUID();
    const patchBody = {
      versionId: created.relatedId,
      expectedRevision: '1',
      reason: 'Cập nhật lý do hoãn hai trận',
      items: [m1, m2].map((m) => ({
        matchId: m.id,
        expectedScheduleRevisionId: m.scheduleRevisionId,
        expectedMatchRevision: m.revision,
      })),
    };
    const patched = (
      await fixture.apiRequest(f.officer, 'patch', `${path}/draft`, patchBody, patchKey).expect(200)
    ).body.data;
    expect(
      (
        await fixture
          .apiRequest(f.officer, 'patch', `${path}/draft`, patchBody, patchKey)
          .expect(200)
      ).body.data,
    ).toEqual(patched);

    // Submit v1, return it, and create an idempotent POSTPONE successor v2 by a second officer.
    await fixture
      .apiRequest(f.officer, 'post', `${path}/submit`, {
        versionId: created.relatedId,
        expectedRevision: patched.revision,
      })
      .expect(200);
    const v1Pending = (await fixture.apiRequest(f.manager, 'get', path).expect(200)).body.data
      .version;
    await fixture
      .apiRequest(f.manager, 'post', `${path}/return`, {
        submittedVersionId: v1Pending.id,
        expectedRevision: v1Pending.revision,
        reason: 'Cần bổ sung chi tiết lý do hoãn',
      })
      .expect(200);
    const v1Returned = (await fixture.apiRequest(f.officer, 'get', path).expect(200)).body.data
      .version;

    await fixture.database.client.seasonRoleAssignment.createMany({
      data: [
        {
          accountId: fixture.staff.registrationOfficerA,
          seasonId: f.seasonId,
          roleCode: 'SCHEDULING_OFFICER',
          grantedBy: fixture.staff.admin,
          grantedAt: await fixture.database.now(),
        },
        {
          accountId: f.officer.accountId,
          seasonId: f.seasonId,
          roleCode: 'SEASON_MANAGER',
          grantedBy: fixture.staff.admin,
          grantedAt: await fixture.database.now(),
        },
      ],
    });
    const successorOfficer = await fixture.authenticate(fixture.staff.registrationOfficerA);
    const successorKey = randomUUID();
    const successorBody = {
      predecessorVersionId: v1Returned.id,
      expectedRevision: v1Returned.revision,
      action: 'POSTPONE',
      reason: 'Phiên bản kế tiếp đã bổ sung lý do hoãn',
      items: [m1, m2].map((m) => ({
        matchId: m.id,
        expectedScheduleRevisionId: m.scheduleRevisionId,
        expectedMatchRevision: m.revision,
      })),
    };
    const copied = (
      await fixture
        .apiRequest(successorOfficer, 'post', `${path}/versions`, successorBody, successorKey)
        .expect(201)
    ).body.data;
    expect(
      (
        await fixture
          .apiRequest(successorOfficer, 'post', `${path}/versions`, successorBody, successorKey)
          .expect(201)
      ).body.data,
    ).toEqual(copied);

    await fixture
      .apiRequest(successorOfficer, 'post', `${path}/submit`, {
        versionId: copied.relatedId,
        expectedRevision: copied.revision,
      })
      .expect(200);

    // Original preparer (inherited editor) cannot approve v2 even after receiving SEASON_MANAGER.
    const inheritedView = (await fixture.apiRequest(f.officer, 'get', path).expect(200)).body.data
      .version;
    expect(inheritedView.capabilities.canApprove).toBe(false);
    expect(inheritedView.editorIds).toEqual(
      expect.arrayContaining([f.officer.accountId, successorOfficer.accountId]),
    );
    await fixture
      .apiRequest(
        f.officer,
        'post',
        `${path}/approve`,
        {
          submittedVersionId: inheritedView.id,
          expectedRevision: inheritedView.revision,
          reviewedContentDigest: inheritedView.reviewedContentDigest,
          reviewedBasisDigest: inheritedView.currentBasisDigest,
          acknowledgedOutsideSeasonItemIds: [],
          noPlayEvidence: [],
        },
        randomUUID(),
      )
      .expect(403);

    // Grant valid D019 delegated UC14 approval to an independent Scheduling Officer.
    const recipientId = fixture.staff.registrationOfficerB;
    await fixture.database.client.seasonRoleAssignment.create({
      data: {
        accountId: recipientId,
        seasonId: f.seasonId,
        roleCode: 'SCHEDULING_OFFICER',
        grantedBy: fixture.staff.admin,
        grantedAt: await fixture.database.now(),
      },
    });
    const delDraft = (
      await fixture
        .apiRequest(f.manager, 'post', '/delegation-proposals', {
          seasonId: f.seasonId,
          recipientId,
          actionCode: 'APPROVE_SCHEDULE_ADJUSTMENT',
          startMode: 'IMMEDIATE',
          endsAt: '2026-08-12T10:00:00Z',
          reason: 'Ủy quyền duyệt hoãn trận UC14',
        })
        .expect(201)
    ).body.data;
    const delPending = (
      await fixture
        .apiRequest(f.manager, 'post', `/delegation-proposals/${delDraft.id}/submit`, {
          versionId: delDraft.versionId,
          expectedRevision: delDraft.revision,
        })
        .expect(200)
    ).body.data;
    const admin = await fixture.authenticate(fixture.staff.admin);
    await fixture
      .apiRequest(
        admin,
        'post',
        `/delegation-proposals/${delDraft.id}/grant`,
        { versionId: delPending.versionId, expectedRevision: delPending.revision },
        randomUUID(),
      )
      .expect(201);
    const delegate = await fixture.authenticate(recipientId);

    const review = (await fixture.apiRequest(delegate, 'get', path).expect(200)).body.data.version;
    expect(review.capabilities.canApprove).toBe(true);
    await fixture
      .apiRequest(
        delegate,
        'post',
        `${path}/approve`,
        {
          submittedVersionId: review.id,
          expectedRevision: review.revision,
          reviewedContentDigest: review.reviewedContentDigest,
          reviewedBasisDigest: review.currentBasisDigest,
          acknowledgedOutsideSeasonItemIds: [],
          noPlayEvidence: [],
        },
        randomUUID(),
      )
      .expect(200);
    const after = await scheduleOf(delegate, f.seasonId);
    expect(after.filter((m) => m.state === 'POSTPONED')).toHaveLength(2);
  }, 90000);

  it('preserves discontinued Club identity and allows continuous time-only commitment at discontinued Stadium while rejecting different discontinued Stadium or conflicts', async () => {
    const f = await published();
    const target = f.matches[0];
    const otherStadium = f.matches.find((m) => m.stadium.id !== target.stadium.id)!.stadium;
    const conflictingMatch = f.matches.find(
      (m) => m.id !== target.id && m.stadium.id === target.stadium.id,
    )!;

    const clubMaster = await fixture.authenticate(fixture.staff.clubMasterGrantee);
    const homeClubDetail = (
      await fixture.apiRequest(clubMaster, 'get', `/clubs/${target.homeClub.id}`).expect(200)
    ).body.data;
    await fixture
      .apiRequest(clubMaster, 'post', `/clubs/${target.homeClub.id}/discontinue`, {
        expectedRevision: homeClubDetail.revision,
        reason: 'Ngừng sử dụng CLB sau khi đã công bố lịch',
      })
      .expect(200);

    for (const stadiumId of [target.stadium.id, otherStadium.id]) {
      const detail = (
        await fixture.apiRequest(f.officer, 'get', `/stadiums/${stadiumId}`).expect(200)
      ).body.data;
      await fixture
        .apiRequest(f.officer, 'post', `/stadiums/${stadiumId}/discontinue`, {
          expectedRevision: detail.revision,
          reason: 'Ngừng sử dụng sân để kiểm tra D103',
        })
        .expect(200);
    }

    // Discontinued Club retains identity and NOT_STARTED status in approved Match.
    const unchanged = (await scheduleOf(f.officer, f.seasonId)).find((m) => m.id === target.id)!;
    expect(unchanged).toMatchObject({
      id: target.id,
      state: 'NOT_STARTED',
      homeClub: target.homeClub,
      stadium: target.stadium,
    });

    // Selecting a DIFFERENT discontinued stadium S2 must reject with MASTER_DISCONTINUED.
    await expectInvalidDraft(
      f.officer,
      f.seasonId,
      {
        action: 'ALLOCATE',
        reason: 'Thử chuyển sang sân khác đã ngừng sử dụng',
        items: [
          {
            matchId: target.id,
            expectedScheduleRevisionId: target.scheduleRevisionId,
            expectedMatchRevision: target.revision,
            proposedAt: '2026-09-12T10:00:00.000Z',
            proposedStadiumId: otherStadium.id,
          },
        ],
      },
      'MASTER_DISCONTINUED',
    );

    // Time-only continuation at S1 STILL rejects if it has a D061 conflict.
    await expectInvalidDraft(
      f.officer,
      f.seasonId,
      {
        action: 'ALLOCATE',
        reason: 'Chỉnh giờ giữ sân ngừng sử dụng nhưng trùng lịch',
        items: [
          {
            matchId: target.id,
            expectedScheduleRevisionId: target.scheduleRevisionId,
            expectedMatchRevision: target.revision,
            proposedAt: conflictingMatch.scheduledAt!,
            proposedStadiumId: target.stadium.id,
          },
        ],
      },
      'STADIUM_CONFLICT',
    );

    // Valid conflict-free time-only continuation at discontinued S1 (with discontinued Club) SUCCEEDS.
    const continuous = await allocateProposal(
      f,
      [
        {
          match: target,
          proposedAt: '2026-09-14T10:00:00.000Z',
          proposedStadiumId: target.stadium.id,
        },
      ],
      'Chỉnh giờ giữ nguyên sân cam kết liên tục theo D103',
    );
    await fixture
      .apiRequest(f.manager, 'post', `${continuous.path}/approve`, continuous.input, randomUUID())
      .expect(200);
    const updated = (await scheduleOf(f.officer, f.seasonId)).find((m) => m.id === target.id)!;
    expect(updated).toMatchObject({
      id: target.id,
      state: 'NOT_STARTED',
      allocationState: 'ALLOCATED',
      scheduledAt: '2026-09-14T10:00:00.000Z',
      stadium: target.stadium,
      homeClub: target.homeClub,
      scheduleRevisionNumber: 2,
    });
  }, 90000);

  it('rejects returning to the same discontinued Stadium UUID after release and requires UC14 approval after master resumption', async () => {
    const f = await published();
    const target = f.matches[0];

    const p = await postponeProposal(f, [target]);
    await fixture
      .apiRequest(f.manager, 'post', `${p.path}/approve`, p.input, randomUUID())
      .expect(200);
    const postponed = (await scheduleOf(f.officer, f.seasonId)).find((m) => m.id === target.id)!;
    expect(postponed).toMatchObject({ state: 'POSTPONED', allocationState: 'RELEASED' });

    const s1Before = (
      await fixture.apiRequest(f.officer, 'get', `/stadiums/${target.stadium.id}`).expect(200)
    ).body.data;
    const s1Disc = (
      await fixture
        .apiRequest(f.officer, 'post', `/stadiums/${target.stadium.id}/discontinue`, {
          expectedRevision: s1Before.revision,
          reason: 'Ngừng sử dụng sân sau khi trận đã hoãn',
        })
        .expect(200)
    ).body.data;

    // Returning to the SAME historical stadium UUID rejects with MASTER_DISCONTINUED.
    const returnDraft = await expectInvalidDraft(
      f.officer,
      f.seasonId,
      {
        action: 'ALLOCATE',
        reason: 'Thử quay lại đúng UUID sân lịch sử đã ngừng sử dụng',
        items: [
          {
            matchId: postponed.id,
            expectedScheduleRevisionId: postponed.scheduleRevisionId,
            expectedMatchRevision: postponed.revision,
            proposedAt: '2026-09-16T10:00:00.000Z',
            proposedStadiumId: target.stadium.id,
          },
        ],
      },
      'MASTER_DISCONTINUED',
    );

    // Resume stadium S1 -> must NOT automatically restore the released Match or approve the Draft.
    await fixture
      .apiRequest(f.officer, 'post', `/stadiums/${target.stadium.id}/resume`, {
        expectedRevision: s1Disc.revision,
        reason: 'Mở lại sân vận động cho phân bổ mới',
      })
      .expect(200);
    const stillPostponed = (await scheduleOf(f.officer, f.seasonId)).find(
      (m) => m.id === target.id,
    )!;
    expect(stillPostponed).toMatchObject({
      state: 'POSTPONED',
      allocationState: 'RELEASED',
      scheduleRevisionId: postponed.scheduleRevisionId,
      revision: postponed.revision,
    });
    expect(
      (await fixture.apiRequest(f.manager, 'get', returnDraft.path).expect(200)).body.data.version
        .state,
    ).toBe('DRAFT');

    // Explicit UC14 submit & independent approval to resumed S1 SUCCEEDS.
    await fixture
      .apiRequest(f.officer, 'post', `${returnDraft.path}/submit`, {
        versionId: returnDraft.versionId,
        expectedRevision: '1',
      })
      .expect(200);
    const review = (await fixture.apiRequest(f.manager, 'get', returnDraft.path).expect(200)).body
      .data.version;
    await fixture
      .apiRequest(
        f.manager,
        'post',
        `${returnDraft.path}/approve`,
        {
          submittedVersionId: review.id,
          expectedRevision: review.revision,
          reviewedContentDigest: review.reviewedContentDigest,
          reviewedBasisDigest: review.currentBasisDigest,
          acknowledgedOutsideSeasonItemIds: [],
          noPlayEvidence: [],
        },
        randomUUID(),
      )
      .expect(200);
    const returned = (await scheduleOf(f.officer, f.seasonId)).find((m) => m.id === target.id)!;
    expect(returned).toMatchObject({
      id: target.id,
      state: 'NOT_STARTED',
      allocationState: 'ALLOCATED',
      scheduledAt: '2026-09-16T10:00:00.000Z',
      stadium: target.stadium,
      scheduleRevisionNumber: 3,
    });
  }, 90000);

  it('serializes stadium discontinuation races and competing postpone-versus-adjust proposals on the same Match', async () => {
    const f = await published();
    const [m1, m2] = f.matches;

    // 1. Competing POSTPONE vs ALLOCATE proposals on m1.
    const postpone = await postponeProposal(f, [m1]);
    const adjust = await allocateProposal(
      f,
      [{ match: m1, proposedAt: '2026-09-18T10:00:00.000Z', proposedStadiumId: m1.stadium.id }],
      'Đề nghị đổi giờ cạnh tranh với hoãn trận',
    );
    const raceStatuses = await Promise.all([
      fixture
        .apiRequest(f.manager, 'post', `${postpone.path}/approve`, postpone.input, randomUUID())
        .then((r) => r.status),
      fixture
        .apiRequest(f.manager, 'post', `${adjust.path}/approve`, adjust.input, randomUUID())
        .then((r) => r.status),
    ]);
    expect([...raceStatuses].sort()).toEqual([200, 409]);
    const loser = raceStatuses[0] === 409 ? postpone : adjust;
    expect(
      (await fixture.apiRequest(f.manager, 'get', loser.path).expect(200)).body.data.version.state,
    ).toBe('PENDING');
    const m1After = (await scheduleOf(f.officer, f.seasonId)).find((m) => m.id === m1.id)!;
    expect(m1After.scheduleRevisionNumber).toBe(2);

    // 2. Postpone m2, submit return targeting active stadium, then discontinue stadium during a real lock wait.
    const p2 = await postponeProposal(f, [m2]);
    await fixture
      .apiRequest(f.manager, 'post', `${p2.path}/approve`, p2.input, randomUUID())
      .expect(200);
    const m2Postponed = (await scheduleOf(f.officer, f.seasonId)).find((m) => m.id === m2.id)!;
    const ret = await allocateProposal(
      f,
      [
        {
          match: m2Postponed,
          proposedAt: '2026-09-19T10:00:00.000Z',
          proposedStadiumId: m2.stadium.id,
        },
      ],
      'Xếp lịch lại cạnh tranh với ngừng sử dụng sân',
    );

    const returnApproval = await holdLockWhileApproving(
      'stadium',
      m2.stadium.id,
      () =>
        fixture
          .apiRequest(f.manager, 'post', `${ret.path}/approve`, ret.input, randomUUID())
          .then((r) => r),
      async (db) => {
        await db.stadium.update({
          where: { id: m2.stadium.id },
          data: { discontinuedAt: await fixture.database.now(), revision: { increment: 1 } },
        });
      },
    );
    expect(returnApproval.status).toBe(409);
    const m2StillPostponed = (await scheduleOf(f.officer, f.seasonId)).find((m) => m.id === m2.id)!;
    expect(m2StillPostponed).toMatchObject({
      state: 'POSTPONED',
      allocationState: 'RELEASED',
      scheduleRevisionId: m2Postponed.scheduleRevisionId,
    });
  }, 90000);

  it('rolls back postponement and return atomically on mid-transaction faults and replays the exact same-key receipt after state/time advance', async () => {
    const f = await published();
    const target = f.matches[0];
    const altVenue = f.matches.find((m) => m.stadium.id !== target.stadium.id)!.stadium;

    const p = await postponeProposal(f, [target]);
    const postponeKey = randomUUID();
    p.input.noPlayEvidence = [
      { matchId: target.id, summary: 'Xác nhận trận chưa bắt đầu trước khi hoãn.' },
    ];
    const beforeHistory = (
      await fixture.apiRequest(f.manager, 'get', `${p.path}/history?pageSize=100`).expect(200)
    ).body.data;

    await fixture.database.client.$executeRawUnsafe(
      `CREATE FUNCTION phase4_postpone_fault() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action_code='SCHEDULE_CHANGE_APPROVED' THEN RAISE EXCEPTION 'Isolated postpone fault'; END IF; RETURN NEW; END $$`,
    );
    try {
      await fixture.database.client.$executeRawUnsafe(
        'CREATE TRIGGER phase4_postpone_fault BEFORE INSERT ON audit_record FOR EACH ROW EXECUTE FUNCTION phase4_postpone_fault()',
      );
      await fixture
        .apiRequest(f.manager, 'post', `${p.path}/approve`, p.input, postponeKey)
        .expect(500);

      const independent = await fixture.authenticate(fixture.staff.seasonManagerA);
      const unchanged = (await scheduleOf(independent, f.seasonId)).find(
        (m) => m.id === target.id,
      )!;
      expect(unchanged).toMatchObject({
        state: 'NOT_STARTED',
        allocationState: 'ALLOCATED',
        scheduleRevisionId: target.scheduleRevisionId,
      });
      expect(
        (await fixture.apiRequest(independent, 'get', p.path).expect(200)).body.data.version,
      ).toMatchObject({ state: 'PENDING', revision: p.review.revision, noPlayEvidence: [] });
      expect(
        (await fixture.apiRequest(independent, 'get', `${p.path}/history?pageSize=100`).expect(200))
          .body.data,
      ).toEqual(beforeHistory);
    } finally {
      await fixture.database.client.$executeRawUnsafe(
        'DROP TRIGGER IF EXISTS phase4_postpone_fault ON audit_record',
      );
      await fixture.database.client.$executeRawUnsafe('DROP FUNCTION phase4_postpone_fault()');
    }

    const approved = (
      await fixture
        .apiRequest(f.manager, 'post', `${p.path}/approve`, p.input, postponeKey)
        .expect(200)
    ).body.data;
    fixture.clock.set(new Date('2026-08-10T11:00:00.000Z'));
    const managerLater = await fixture.authenticate(f.manager.accountId);
    const replayed = (
      await fixture
        .apiRequest(managerLater, 'post', `${p.path}/approve`, p.input, postponeKey)
        .expect(200)
    ).body.data;
    expect(replayed).toEqual(approved);

    const officerLater = await fixture.authenticate(f.officer.accountId);
    const postponed = (await scheduleOf(officerLater, f.seasonId)).find((m) => m.id === target.id)!;
    const ret = await allocateProposal(
      { ...f, officer: officerLater, manager: managerLater },
      [
        {
          match: postponed,
          proposedAt: '2026-09-21T10:00:00.000Z',
          proposedStadiumId: altVenue.id,
        },
      ],
      'Xếp lịch lại kiểm tra rollback nguyên tử',
    );
    const returnKey = randomUUID();
    await fixture.database.client.$executeRawUnsafe(
      `CREATE FUNCTION phase4_return_fault() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.state='NOT_STARTED' AND OLD.state='POSTPONED' THEN RAISE EXCEPTION 'Isolated return fault'; END IF; RETURN NEW; END $$`,
    );
    try {
      await fixture.database.client.$executeRawUnsafe(
        'CREATE TRIGGER phase4_return_fault BEFORE UPDATE ON match FOR EACH ROW EXECUTE FUNCTION phase4_return_fault()',
      );
      await fixture
        .apiRequest(managerLater, 'post', `${ret.path}/approve`, ret.input, returnKey)
        .expect(500);
      const stillPostponed = (await scheduleOf(managerLater, f.seasonId)).find(
        (m) => m.id === target.id,
      )!;
      expect(stillPostponed).toMatchObject({
        state: 'POSTPONED',
        allocationState: 'RELEASED',
        scheduleRevisionId: postponed.scheduleRevisionId,
      });
    } finally {
      await fixture.database.client.$executeRawUnsafe(
        'DROP TRIGGER IF EXISTS phase4_return_fault ON match',
      );
      await fixture.database.client.$executeRawUnsafe('DROP FUNCTION phase4_return_fault()');
    }

    const retApproved = (
      await fixture
        .apiRequest(managerLater, 'post', `${ret.path}/approve`, ret.input, returnKey)
        .expect(200)
    ).body.data;
    expect(
      (
        await fixture
          .apiRequest(managerLater, 'post', `${ret.path}/approve`, ret.input, returnKey)
          .expect(200)
      ).body.data,
    ).toEqual(retApproved);
    const returned = (await scheduleOf(managerLater, f.seasonId)).find((m) => m.id === target.id)!;
    expect(returned).toMatchObject({
      state: 'NOT_STARTED',
      allocationState: 'ALLOCATED',
      scheduleRevisionNumber: 3,
    });
  }, 90000);
});
