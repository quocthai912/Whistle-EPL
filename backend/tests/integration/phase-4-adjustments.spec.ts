import { randomUUID } from 'node:crypto';
import { prepareInitialSchedule } from '../fixtures/phase-4-initial-schedule';
import { setupPhase4SchedulingFixture } from '../fixtures/phase-4-scheduling';
import {
  PostgresRelationCatalog,
  SeasonDependenciesService,
} from '../../src/season-regulations/season-dependencies.service';
import { phase3Workflows } from '../fixtures/phase-3-workflows';
import { savedContentDigest } from '../../src/scheduling/schedule-changes.service';
import { RegulationActivationService } from '../../src/season-regulations/regulation-activation.service';
import { ClockService } from '../../src/platform/clock.service';

describe('PHASE 4 exact-basis adjustments through HTTP', () => {
  const fixture = setupPhase4SchedulingFixture();
  it('normalizes UUID spelling across saved discovery, edits and successors while refusing duplicate submitted targets', async () => {
    const f = await published(),
      m = f.matches[0];
    const item = {
      matchId: m.id,
      expectedMatchRevision: m.revision,
      expectedScheduleRevisionId: m.scheduleRevisionId,
      proposedAt: '2026-09-10T10:00:00.000Z',
      proposedStadiumId: m.stadium.id,
    };
    const created = (
      await fixture
        .apiRequest(f.officer, 'post', `/seasons/${f.seasonId}/schedule-adjustment-requests`, {
          action: 'ALLOCATE',
          reason: 'Normalize exact Match identity',
          items: [item],
        })
        .expect(201)
    ).body.data;
    const path = `/schedule-adjustment-requests/${created.id}`;
    const upper = { ...item, matchId: m.id.toUpperCase() };
    await fixture
      .apiRequest(f.officer, 'patch', `${path}/draft`, {
        versionId: created.relatedId,
        expectedRevision: '1',
        items: [upper],
      })
      .expect(200);
    await fixture
      .apiRequest(f.officer, 'patch', `${path}/draft`, {
        versionId: created.relatedId,
        expectedRevision: '2',
        items: [item, upper],
      })
      .expect(400);
    await fixture
      .apiRequest(f.officer, 'post', `${path}/submit`, {
        versionId: created.relatedId,
        expectedRevision: '2',
      })
      .expect(200);
    const pending = (await fixture.apiRequest(f.manager, 'get', path).expect(200)).body.data
      .version;
    await fixture
      .apiRequest(f.manager, 'post', `${path}/return`, {
        submittedVersionId: pending.id,
        expectedRevision: pending.revision,
        reason: 'Retain proposal history for normalized successor',
      })
      .expect(200);
    const returned = (await fixture.apiRequest(f.officer, 'get', path).expect(200)).body.data
      .version;
    await fixture
      .apiRequest(f.officer, 'post', `${path}/versions`, {
        predecessorVersionId: returned.id,
        expectedRevision: returned.revision,
        action: 'ALLOCATE',
        reason: 'Explicit successor with same Match',
        items: [upper],
      })
      .expect(201);
  });
  it('clears optional supporting basis explicitly while preserving omitted values', async () => {
    const f = await published(),
      m = f.matches[0];
    const created = (
      await fixture
        .apiRequest(f.officer, 'post', `/seasons/${f.seasonId}/schedule-adjustment-requests`, {
          action: 'ALLOCATE',
          reason: 'Điều chỉnh sân.',
          supportingBasis: 'Căn cứ ban đầu.',
          items: [
            {
              matchId: m.id,
              expectedMatchRevision: m.revision,
              expectedScheduleRevisionId: m.scheduleRevisionId,
              proposedAt: '2026-09-10T10:00:00.000Z',
              proposedStadiumId: m.stadium.id,
            },
          ],
        })
        .expect(201)
    ).body.data;
    const path = `/schedule-adjustment-requests/${created.id}`;
    await fixture
      .apiRequest(f.officer, 'patch', `${path}/draft`, {
        versionId: created.relatedId,
        expectedRevision: '1',
        supportingBasis: null,
      })
      .expect(200);
    expect(
      (await fixture.apiRequest(f.manager, 'get', path).expect(200)).body.data.version
        .supportingBasis,
    ).toBeNull();
  });
  it('projects readable saved and current adjustment identities only to responsible readers', async () => {
    const f = await published(),
      p = await proposal(f),
      m = f.matches[0];
    await proposal(f, [m], '2026-09-12T10:00:00.000Z');
    const detail = (await fixture.apiRequest(f.manager, 'get', p.path).expect(200)).body.data;
    expect(detail.version.preparedByPerson).toMatchObject({
      id: f.officer.accountId,
      fullName: expect.any(String),
      personnelCode: expect.any(String),
    });
    expect(detail.version.contributors.length).toBeGreaterThan(0);
    expect(detail.competingMatchIds).toEqual([m.id]);
    expect(detail.version.items[0]).toMatchObject({
      label: expect.stringContaining(m.homeClub.name),
      roundNumber: expect.any(Number),
      proposedStadium: { id: m.stadium.id, name: expect.any(String), code: expect.any(String) },
      current: {
        id: m.id,
        revision: m.revision,
        scheduleRevisionId: m.scheduleRevisionId,
        state: 'NOT_STARTED',
      },
    });
    const choices = (
      await fixture.apiRequest(f.officer, 'get', '/schedule-seasons?pageSize=100').expect(200)
    ).body.data;
    expect(
      choices.find((s: { id: string }) => s.id === f.seasonId).capabilities.canPrepareChanges,
    ).toBe(true);
    const outsider = await fixture.authenticate(fixture.staff.admin);
    await fixture.apiRequest(outsider, 'get', p.path).expect(404);
  });
  it('preserves every saved Draft allocation and textual edit in bounded before/after audit history', async () => {
    const f = await published(),
      m = f.matches[0],
      item = {
        matchId: m.id,
        expectedScheduleRevisionId: m.scheduleRevisionId,
        expectedMatchRevision: m.revision,
        proposedAt: '2026-09-10T10:00:00.000Z',
        proposedStadiumId: m.stadium.id,
      };
    const created = (
        await fixture
          .apiRequest(f.officer, 'post', `/seasons/${f.seasonId}/schedule-adjustment-requests`, {
            action: 'ALLOCATE',
            reason: 'Lý do đã lưu trước',
            supportingBasis: 'Cơ sở đã lưu trước',
            items: [item],
          })
          .expect(201)
      ).body.data,
      path = `/schedule-adjustment-requests/${created.id}`;
    await fixture
      .apiRequest(f.officer, 'patch', `${path}/draft`, {
        versionId: created.relatedId,
        expectedRevision: '1',
        reason: 'Lý do chỉnh sửa',
        supportingBasis: 'Cơ sở chỉnh sửa',
        items: [{ ...item, proposedAt: '2026-09-11T10:00:00.000Z' }],
      })
      .expect(200);
    const history = (
      await fixture.apiRequest(f.manager, 'get', `${path}/history?pageSize=100`).expect(200)
    ).body.data;
    expect(
      history.find((e: { actionCode: string }) => e.actionCode === 'SCHEDULE_CHANGE_EDITED'),
    ).toMatchObject({
      before: { reason: 'Lý do đã lưu trước', supportingBasis: 'Cơ sở đã lưu trước' },
      after: { reason: 'Lý do chỉnh sửa', supportingBasis: 'Cơ sở chỉnh sửa' },
    });
    expect(
      history.find((e: { actionCode: string }) => e.actionCode === 'SCHEDULE_CHANGE_ITEM_UPDATED'),
    ).toMatchObject({
      before: { matchId: m.id, proposedAt: item.proposedAt },
      after: { matchId: m.id, proposedAt: '2026-09-11T10:00:00.000Z' },
    });
  });
  it('labels complete validation and records the exact normalized outside-season acknowledgement set', async () => {
    const f = await published(),
      m = f.matches[0],
      p = await proposal(f, [m], '2027-06-02T10:00:00.000Z');
    const validation = (
      await fixture
        .apiRequest(f.manager, 'post', `${p.path}/validate`, {
          versionId: p.review.id,
          expectedRevision: p.review.revision,
        })
        .expect(200)
    ).body.data;
    expect(validation.fixtures[0].label).toBe(
      `Vòng ${validation.fixtures[0].roundNumber}: ${m.homeClub.name} – ${m.awayClub.name}`,
    );
    expect(validation.fixtures[0].findings).toEqual(
      expect.arrayContaining([expect.objectContaining({ code: 'OUTSIDE_SEASON' })]),
    );
    p.input.acknowledgedOutsideSeasonItemIds = [validation.fixtures[0].id.toUpperCase()];
    await fixture
      .apiRequest(f.manager, 'post', `${p.path}/approve`, p.input, randomUUID())
      .expect(200);
    const history = (await fixture.apiRequest(f.manager, 'get', `${p.path}/history?pageSize=100`))
      .body.data;
    expect(
      history.find(
        (e: { actionCode: string }) =>
          e.actionCode === 'SCHEDULE_CHANGE_OUTSIDE_SEASON_ACKNOWLEDGED',
      ),
    ).toMatchObject({
      after: {
        versionId: p.review.id,
        itemId: validation.fixtures[0].id,
        seasonRevision: expect.any(String),
        startDate: '2026-08-01',
        endDate: '2027-05-31',
        reviewedBasisDigest: p.input.reviewedBasisDigest,
      },
    });
  });
  type PublishedMatch = {
    id: string;
    revision: string;
    scheduleRevisionId: string;
    scheduledAt: string;
    stadium: { id: string };
    homeClub: { id: string; name: string };
    awayClub: { id: string; name: string };
  };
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
    const matches = (
      await fixture
        .apiRequest(f.officer, 'get', `/seasons/${f.seasonId}/schedule?pageSize=100`)
        .expect(200)
    ).body.data as PublishedMatch[];
    return { ...f, matches };
  }
  async function proposal(
    f: Awaited<ReturnType<typeof published>>,
    items = [f.matches[0]],
    proposedAt = '2026-09-10T10:00:00.000Z',
    venue?: string,
  ) {
    const created = (
      await fixture
        .apiRequest(f.officer, 'post', `/seasons/${f.seasonId}/schedule-adjustment-requests`, {
          action: 'ALLOCATE',
          reason: 'Điều chỉnh lịch thi đấu đã công bố',
          items: items.map((m, index) => ({
            matchId: m.id,
            expectedScheduleRevisionId: m.scheduleRevisionId,
            expectedMatchRevision: m.revision,
            proposedAt: new Date(Date.parse(proposedAt) + index * 3 * 60 * 60 * 1000).toISOString(),
            proposedStadiumId: venue ?? m.stadium.id,
          })),
        })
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
  it.each([1, 2])(
    'allows only the first valid concurrent approval for %i overlapping Match items',
    async (count) => {
      const f = await published();
      const a = await proposal(f, f.matches.slice(0, count));
      const b = await proposal(f, f.matches.slice(0, count), '2026-09-12T10:00:00.000Z');
      const results = await Promise.all(
        [a, b].map((p) =>
          fixture
            .apiRequest(f.manager, 'post', `${p.path}/approve`, p.input, randomUUID())
            .then((r) => r.status),
        ),
      );
      expect([...results].sort()).toEqual([200, 409]);
      const current = (
        await fixture.apiRequest(f.officer, 'get', `/seasons/${f.seasonId}/schedule?pageSize=100`)
      ).body.data as (PublishedMatch & { scheduleRevisionNumber: number })[];
      for (const match of current)
        expect(match.scheduleRevisionNumber).toBe(
          f.matches.slice(0, count).some((m) => m.id === match.id) ? 2 : 1,
        );
      const loser = results[0] === 409 ? a : b;
      expect((await fixture.apiRequest(f.manager, 'get', loser.path)).body.data.version.state).toBe(
        'PENDING',
      );
    },
  );
  it('preserves the reviewed basis of disjoint proposals after an unrelated Match revision changes', async () => {
    const f = await published(),
      a = await proposal(f, [f.matches[0]]),
      b = await proposal(f, [f.matches[1]], '2026-09-12T10:00:00.000Z');
    await fixture
      .apiRequest(f.manager, 'post', `${a.path}/approve`, a.input, randomUUID())
      .expect(200);
    await fixture
      .apiRequest(f.manager, 'post', `${b.path}/approve`, b.input, randomUUID())
      .expect(200);
  });
  it('serializes competing cross-season allocations with a buffer-only Stadium conflict and hides the inaccessible season conflict', async () => {
    const first = await published();
    const seasonId2 = fixture.seasons[1].id;
    await fixture.database.client.seasonRoleAssignment.createMany({
      data: [
        ...[fixture.staff.seasonManagerA, fixture.staff.seasonManagerB].map((accountId) => ({
          accountId,
          seasonId: seasonId2,
          roleCode: 'SEASON_MANAGER',
          grantedBy: fixture.staff.admin,
          grantedAt: new Date('2026-08-10T10:00:00.000Z'),
        })),
        ...[
          fixture.staff.stadiumMasterGrantee,
          fixture.staff.playerMasterGrantee,
          fixture.staff.registrationOfficerA,
        ].map((accountId) => ({
          accountId,
          seasonId: seasonId2,
          roleCode:
            accountId === fixture.staff.stadiumMasterGrantee
              ? 'SCHEDULING_OFFICER'
              : 'REGISTRATION_OFFICER',
          grantedBy: fixture.staff.admin,
          grantedAt: new Date('2026-08-10T10:00:00.000Z'),
        })),
      ],
    });
    // Explicit isolated overlapping-season calendar; subsequent regulation/BM1/publication use real workflows.
    await fixture.database.client.season.update({
      where: { id: seasonId2 },
      data: {
        startDate: new Date('2026-08-01T00:00:00.000Z'),
        endDate: new Date('2027-05-31T00:00:00.000Z'),
      },
    });
    const second = await published({
      seasonId: seasonId2,
      allocationStartDay: 22,
      preparationMinutes: 90,
    });
    const venue = first.matches[0].stadium.id;
    const a = await proposal(first, [first.matches[0]], '2026-09-10T10:00:00.000Z', venue);
    // With the first season's 30-minute preparation buffer, these would not overlap.
    const b = await proposal(second, [second.matches[0]], '2026-09-10T13:00:00.000Z', venue);
    const results = await Promise.all(
      [a, b].map((p, index) =>
        fixture
          .apiRequest(
            index === 0 ? first.manager : second.manager,
            'post',
            `${p.path}/approve`,
            p.input,
            randomUUID(),
          )
          .then((r) => r.status),
      ),
    );
    expect([...results].sort()).toEqual([200, 409]);
    const losing = results[0] === 409 ? a : b,
      seasonId = results[0] === 409 ? first.seasonId : second.seasonId;
    const restrictedId = fixture.staff.registrationOfficerA;
    await fixture.database.client.seasonRoleAssignment.create({
      data: {
        accountId: restrictedId,
        seasonId,
        roleCode: 'SCHEDULING_OFFICER',
        grantedBy: fixture.staff.admin,
        grantedAt: await fixture.database.now(),
      },
    });
    const reader = await fixture.authenticate(restrictedId);
    const validation = (
      await fixture
        .apiRequest(reader, 'post', `${losing.path}/validate`, {
          versionId: losing.review.id,
          expectedRevision: losing.review.revision,
        })
        .expect(200)
    ).body.data;
    expect(validation.isValid).toBe(false);
    expect(validation.fixtures[0].findings).toEqual(
      expect.arrayContaining([expect.objectContaining({ code: 'STADIUM_CONFLICT' })]),
    );
    expect(JSON.stringify(validation)).not.toContain(
      results[0] === 409 ? second.matches[0].id : first.matches[0].id,
    );
  }, 90000);
  async function delegated(f: Awaited<ReturnType<typeof published>>) {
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
    const draft = (
      await fixture
        .apiRequest(f.manager, 'post', '/delegation-proposals', {
          seasonId: f.seasonId,
          recipientId,
          actionCode: 'APPROVE_SCHEDULE_ADJUSTMENT',
          startMode: 'IMMEDIATE',
          endsAt: '2026-08-11T10:00:00Z',
          reason: 'Phân công độc lập duyệt UC14',
        })
        .expect(201)
    ).body.data;
    const pending = (
      await fixture
        .apiRequest(f.manager, 'post', `/delegation-proposals/${draft.id}/submit`, {
          versionId: draft.versionId,
          expectedRevision: draft.revision,
        })
        .expect(200)
    ).body.data;
    const admin = await fixture.authenticate(fixture.staff.admin);
    await fixture
      .apiRequest(
        admin,
        'post',
        `/delegation-proposals/${draft.id}/grant`,
        { versionId: pending.versionId, expectedRevision: pending.revision },
        randomUUID(),
      )
      .expect(201);
    return fixture.authenticate(recipientId);
  }
  it.each([
    ['submit', 'validation'],
    ['submit', 'basis lookup'],
    ['approve', 'basis lookup'],
  ] as const)(
    'rejects %s when a waiting regulation becomes due during %s',
    async (action, boundary) => {
      const f = await published();
      const match = f.matches[0];
      const due = new Date('2026-08-11T10:00:00.000Z');
      const waiting = await phase3Workflows(fixture).rule(
        f.seasonId,
        {
          clubCount: 4,
          qualificationCount: 1,
          relegationCount: 1,
          effectiveMode: 'SCHEDULED',
          proposedEffectiveAt: due.toISOString(),
        },
        f.regulationVersionId,
      );
      expect(waiting.approved.status).toBe(200);
      const created = (
        await fixture
          .apiRequest(f.officer, 'post', `/seasons/${f.seasonId}/schedule-adjustment-requests`, {
            action: 'ALLOCATE',
            reason: 'Điều chỉnh lịch thi đấu đã công bố',
            items: [
              {
                matchId: match.id,
                expectedScheduleRevisionId: match.scheduleRevisionId,
                expectedMatchRevision: match.revision,
                proposedAt: '2026-09-10T10:00:00.000Z',
                proposedStadiumId: match.stadium.id,
              },
            ],
          })
          .expect(201)
      ).body.data;
      const path = `/schedule-adjustment-requests/${created.id}`;
      const submitInput = { versionId: created.relatedId, expectedRevision: '1' };
      if (action === 'approve')
        await fixture.apiRequest(f.officer, 'post', `${path}/submit`, submitInput).expect(200);
      const review = (await fixture.apiRequest(f.manager, 'get', path).expect(200)).body.data
        .version;
      const input =
        action === 'submit'
          ? submitInput
          : {
              submittedVersionId: review.id,
              expectedRevision: review.revision,
              reviewedContentDigest: review.reviewedContentDigest,
              reviewedBasisDigest: review.currentBasisDigest,
              acknowledgedOutsideSeasonItemIds: [],
              noPlayEvidence: [],
            };
      const beforeDue = new Date(due.getTime() - 1000);
      fixture.clock.set(beforeDue);
      const actor = await fixture.authenticate(
        action === 'submit' ? f.officer.accountId : f.manager.accountId,
      );
      const execute = () =>
        fixture.apiRequest(
          actor,
          'post',
          `${path}/${action}`,
          input,
          action === 'approve' ? randomUUID() : undefined,
        );

      const read = SeasonDependenciesService.prototype.read;
      const requireBasis = RegulationActivationService.prototype.requireResolvedBasis;
      const transition =
        boundary === 'validation'
          ? jest.spyOn(SeasonDependenciesService.prototype, 'read').mockImplementation(function (
              this: SeasonDependenciesService,
              kind,
              context,
              request,
            ) {
              if (kind === 'targetMatchResults') fixture.clock.set(due);
              return read.call(this, kind, context, request);
            })
          : jest
              .spyOn(RegulationActivationService.prototype, 'requireResolvedBasis')
              .mockImplementation(async function (this: RegulationActivationService, ...args) {
                const waitingEffectiveAt = await requireBasis.apply(this, args);
                fixture.clock.set(due);
                return waitingEffectiveAt;
              });
      try {
        const response = await execute().expect(503);
        expect(response.body.error.code).toBe('REGULATION_BASIS_UNRESOLVED');
      } finally {
        transition.mockRestore();
      }
      expect(
        await fixture.database.client.scheduleChangeVersion.findUnique({
          where: { id: review.id },
        }),
      ).toMatchObject({
        state: action === 'submit' ? 'DRAFT' : 'PENDING',
        revision: BigInt(review.revision),
      });
      expect(
        await fixture.database.client.regulationVersion.findUnique({
          where: { id: waiting.versionId },
        }),
      ).toMatchObject({ state: 'APPROVED_WAITING' });
      if (boundary === 'basis lookup') fixture.clock.set(beforeDue);
      await execute().expect(200);
    },
    90000,
  );
  it.each(['submit', 'approve'] as const)(
    'uses a fresh final decision instant for %s after validation work',
    async (action) => {
      const f = await published(),
        m = f.matches[0];
      const created = (
        await fixture
          .apiRequest(f.officer, 'post', `/seasons/${f.seasonId}/schedule-adjustment-requests`, {
            action: 'ALLOCATE',
            reason: 'Kiểm tra thời điểm quyết định',
            items: [
              {
                matchId: m.id,
                expectedScheduleRevisionId: m.scheduleRevisionId,
                expectedMatchRevision: m.revision,
                proposedAt: '2026-09-10T10:00:00.000Z',
                proposedStadiumId: m.stadium.id,
              },
            ],
          })
          .expect(201)
      ).body.data;
      const path = `/schedule-adjustment-requests/${created.id}`;
      if (action === 'approve')
        await fixture
          .apiRequest(f.officer, 'post', `${path}/submit`, {
            versionId: created.relatedId,
            expectedRevision: '1',
          })
          .expect(200);
      const review = (await fixture.apiRequest(f.manager, 'get', path)).body.data.version;
      const kickoff = new Date('2026-09-10T10:00:00.000Z'),
        before = new Date('2026-09-10T09:59:59.999Z');
      fixture.clock.set(before);
      const actor = await fixture.authenticate(
        action === 'submit' ? f.officer.accountId : f.manager.accountId,
      );
      const input =
        action === 'submit'
          ? { versionId: review.id, expectedRevision: review.revision }
          : {
              submittedVersionId: review.id,
              expectedRevision: review.revision,
              reviewedContentDigest: review.reviewedContentDigest,
              reviewedBasisDigest: review.currentBasisDigest,
              acknowledgedOutsideSeasonItemIds: [],
              noPlayEvidence: [
                { matchId: m.id, summary: 'Đã liên hệ giám sát và xác nhận trận chưa thi đấu.' },
              ],
            };
      const original = action === 'submit' ? 'DRAFT' : 'PENDING';
      let accepted = false;
      // Sweep the external clock transition; no private clock-call count is assumed.
      for (let transitionAfter = 0; transitionAfter < 64 && !accepted; transitionAfter++) {
        let samples = 0,
          expiredBeforeDecision = false;
        const sampling = jest
          .spyOn(fixture.clock as ClockService, 'now')
          .mockImplementation(async (db) => {
            const instant = ++samples > transitionAfter ? kickoff : before;
            if (instant === kickoff) {
              const v = await db.scheduleChangeVersion.findUnique({
                where: { id: review.id },
                select: { state: true },
              });
              if (v?.state === original) expiredBeforeDecision = true;
            }
            return new Date(instant);
          });
        let status: number;
        try {
          status = (
            await fixture.apiRequest(
              actor,
              'post',
              `${path}/${action}`,
              input,
              action === 'approve' ? randomUUID() : undefined,
            )
          ).status;
        } finally {
          sampling.mockRestore();
        }
        expect({ status, expiredBeforeDecision }).not.toEqual({
          status: 200,
          expiredBeforeDecision: true,
        });
        expect(status).toBe(expiredBeforeDecision ? 409 : 200);
        accepted = status === 200;
      }
      expect(accepted).toBe(true);
      const decided = (await fixture.apiRequest(actor, 'get', path)).body.data.version;
      expect(action === 'submit' ? decided.submittedAt : decided.decidedAt).toBe(
        before.toISOString(),
      );
    },
    180000,
  );
  it('rejects protected or malformed proposal fields and canonicalizes case-insensitive UUIDs', async () => {
    const f = await published(),
      m = f.matches[0],
      item = {
        matchId: m.id,
        expectedScheduleRevisionId: m.scheduleRevisionId,
        expectedMatchRevision: m.revision,
        proposedAt: '2026-09-10T10:00:00.000Z',
        proposedStadiumId: m.stadium.id,
      },
      body = { action: 'ALLOCATE', reason: 'Điều chỉnh giờ thi đấu', items: [item] },
      path = `/seasons/${f.seasonId}/schedule-adjustment-requests`;
    const invalidBodies = [
      { ...body, state: 'APPROVED' },
      { ...body, preparedBy: f.manager.accountId },
      { ...body, action: 'UNKNOWN' },
      { ...body, reason: ' ' },
      { ...body, items: [] },
      { ...body, items: [item, item] },
      { ...body, items: [{ ...item, roundNumber: 99 }] },
      { ...body, items: [{ ...item, expectedMatchRevision: '999999999999999999999999' }] },
      { ...body, items: [{ ...item, proposedAt: '2026-02-30T10:00:00.000Z' }] },
      { ...body, items: [{ ...item, proposedAt: '2026-09-10T17:00:00+07:00' }] },
      { ...body, items: [{ ...item, proposedStadiumId: null }] },
    ];
    for (const input of invalidBodies)
      await fixture.apiRequest(f.officer, 'post', path, input).expect(400);
    const upper = {
      ...body,
      items: [
        {
          ...item,
          matchId: item.matchId.toUpperCase(),
          expectedScheduleRevisionId: item.expectedScheduleRevisionId.toUpperCase(),
          proposedStadiumId: item.proposedStadiumId.toUpperCase(),
        },
      ],
    };
    await fixture.apiRequest(f.officer, 'post', path, upper).expect(201);
    expect(
      (await fixture.apiRequest(f.manager, 'get', `${path}?pageSize=100`)).body.meta.total,
    ).toBe(1);
  });
  it('binds receipt recovery to the exact case and rejects changed evidence intent without another effect', async () => {
    const f = await published(),
      a = await proposal(f, [f.matches[0]]),
      b = await proposal(f, [f.matches[1]], '2026-09-12T10:00:00.000Z'),
      key = randomUUID();
    await fixture.apiRequest(f.manager, 'post', `${a.path}/approve`, a.input, key).expect(200);
    await fixture.apiRequest(f.manager, 'post', `${b.path}/approve`, a.input, key).expect(404);
    await fixture
      .apiRequest(
        f.manager,
        'post',
        `${a.path}/approve`,
        {
          ...a.input,
          noPlayEvidence: [
            { matchId: f.matches[0].id, summary: 'Giám sát xác nhận chưa bắt đầu.' },
          ],
        },
        key,
      )
      .expect(409);
    expect((await fixture.apiRequest(f.manager, 'get', b.path)).body.data.version.state).toBe(
      'PENDING',
    );
  });
  it('retains immutable before/after allocation descriptors in scoped approval history after a venue is renamed', async () => {
    const f = await published(),
      match = f.matches[0],
      reverse = f.matches.find(
        (m) => m.homeClub.id === match.awayClub.id && m.awayClub.id === match.homeClub.id,
      )!;
    const p = await proposal(f, [match], '2026-09-10T10:00:00.000Z', reverse.stadium.id);
    const venue = await fixture.database.client.stadium.findUniqueOrThrow({
      where: { id: reverse.stadium.id },
    });
    await fixture
      .apiRequest(f.manager, 'post', `${p.path}/approve`, p.input, randomUUID())
      .expect(200);
    await fixture.database.client.stadium.update({
      where: { id: venue.id },
      data: { name: 'Tên sân mới sau quyết định', revision: { increment: 1 } },
    });
    const history = (
      await fixture.apiRequest(f.manager, 'get', `${p.path}/history?pageSize=100`).expect(200)
    ).body.data;
    const decision = history.find(
      (e: { actionCode: string }) => e.actionCode === 'SCHEDULE_CHANGE_APPROVED',
    );
    expect(decision.allocations).toEqual([
      expect.objectContaining({
        matchId: match.id,
        before: expect.objectContaining({ scheduleRevisionId: match.scheduleRevisionId }),
        after: expect.objectContaining({
          scheduledAt: '2026-09-10T10:00:00.000Z',
          officialSnapshot: expect.objectContaining({
            stadium: { id: venue.id, code: venue.code, name: venue.name },
          }),
        }),
      }),
    ]);
    const stranger = await fixture.authenticate(fixture.staff.unprivilegedUser);
    await fixture.apiRequest(stranger, 'get', `${p.path}/history`).expect(404);
  });
  it.each([
    [
      'match_schedule_revision',
      'BEFORE INSERT',
      'NEW.change_version_id IS NOT NULL AND EXISTS(SELECT 1 FROM match_schedule_revision WHERE change_version_id=NEW.change_version_id)',
    ],
    [
      'match',
      'BEFORE UPDATE',
      'NEW.revision=2 AND EXISTS(SELECT 1 FROM match WHERE season_id=NEW.season_id AND revision=2)',
    ],
    ['schedule_change_case', 'BEFORE UPDATE', 'NEW.current_accepted_version_id IS NOT NULL'],
    ['audit_record', 'BEFORE INSERT', "NEW.action_code='SCHEDULE_CHANGE_APPROVED'"],
    [
      'command_receipt',
      'BEFORE UPDATE',
      "NEW.action_code='SCHEDULE_CHANGE_APPROVED' AND NEW.outcome_state='COMPLETED'",
    ],
  ])(
    'rolls back the entire adjustment on a %s fault and safely retries the same command key',
    async (table, timing, predicate) => {
      const f = await published(),
        p = await proposal(f, f.matches.slice(0, 2)),
        key = randomUUID();
      p.input.noPlayEvidence = f.matches.slice(0, 2).map((m) => ({
        matchId: m.id,
        summary: 'Đã xác nhận trực tiếp với giám sát rằng trận chưa bắt đầu.',
      }));
      const before = (await fixture.apiRequest(f.manager, 'get', `${p.path}/history?pageSize=100`))
        .body.data;
      await fixture.database.client.$executeRawUnsafe(
        `CREATE FUNCTION phase4_adjustment_fault() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF ${predicate} THEN RAISE EXCEPTION 'Isolated adjustment fault'; END IF; RETURN NEW; END $$`,
      );
      try {
        await fixture.database.client.$executeRawUnsafe(
          `CREATE TRIGGER phase4_adjustment_fault ${timing} ON ${table} FOR EACH ROW EXECUTE FUNCTION phase4_adjustment_fault()`,
        );
        await fixture.apiRequest(f.manager, 'post', `${p.path}/approve`, p.input, key).expect(500);
        const independent = await fixture.authenticate(fixture.staff.seasonManagerA);
        expect(
          (
            await fixture.apiRequest(
              independent,
              'get',
              `/seasons/${f.seasonId}/schedule?pageSize=100`,
            )
          ).body.data,
        ).toEqual(f.matches);
        expect(
          (await fixture.apiRequest(independent, 'get', p.path)).body.data.version,
        ).toMatchObject({ state: 'PENDING', revision: p.review.revision, noPlayEvidence: [] });
        expect(
          (await fixture.apiRequest(independent, 'get', `${p.path}/history?pageSize=100`)).body
            .data,
        ).toEqual(before);
      } finally {
        await fixture.database.client.$executeRawUnsafe(
          `DROP TRIGGER IF EXISTS phase4_adjustment_fault ON ${table}`,
        );
        await fixture.database.client.$executeRawUnsafe('DROP FUNCTION phase4_adjustment_fault()');
      }
      await fixture.apiRequest(f.manager, 'post', `${p.path}/approve`, p.input, key).expect(200);
      const current = (
        await fixture.apiRequest(f.manager, 'get', `/seasons/${f.seasonId}/schedule?pageSize=100`)
      ).body.data;
      expect(current.filter((m: { revision: string }) => m.revision === '2')).toHaveLength(2);
    },
    90000,
  );
  it.each(['kickoff', 'state', 'authority'] as const)(
    'rechecks %s after a real Season lock wait without changing any item',
    async (gate) => {
      const f = await published(),
        p = await proposal(f, f.matches.slice(0, 2));
      if (gate === 'kickoff') fixture.clock.set(new Date('2026-09-10T09:59:00.000Z'));
      const manager = await fixture.authenticate(f.manager.accountId);
      let locked!: () => void, unlock!: () => void;
      const ready = new Promise<void>((resolve) => {
          locked = resolve;
        }),
        release = new Promise<void>((resolve) => {
          unlock = resolve;
        });
      const blocker = fixture.database.client.$transaction(
        async (db) => {
          await db.$queryRaw`SELECT id FROM season WHERE id=${f.seasonId}::uuid FOR UPDATE`;
          locked();
          await release;
          if (gate === 'state')
            await db.match.update({
              where: { id: f.matches[0].id },
              data: {
                state: 'IN_PROGRESS',
                actualKickoff: new Date('2026-08-10T09:00:00Z'),
                revision: { increment: 1 },
              },
            });
          if (gate === 'authority')
            await db.seasonRoleAssignment.updateMany({
              where: {
                accountId: f.manager.accountId,
                seasonId: f.seasonId,
                roleCode: 'SEASON_MANAGER',
              },
              data: { revokedAt: await fixture.database.now() },
            });
        },
        { timeout: 15000 },
      );
      await ready;
      const approval = fixture
        .apiRequest(manager, 'post', `${p.path}/approve`, p.input, randomUUID())
        .then((r) => r);
      try {
        let waiting = false;
        const deadline = Date.now() + 5000;
        while (Date.now() < deadline) {
          const rows = await fixture.database.client.$queryRaw<
            { waiting: boolean }[]
          >`SELECT EXISTS(SELECT 1 FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock' AND query LIKE '%season%') AS waiting`;
          if (rows[0].waiting) {
            waiting = true;
            break;
          }
          await new Promise((resolve) => setTimeout(resolve, 20));
        }
        expect(waiting).toBe(true);
        if (gate === 'kickoff') fixture.clock.set(new Date('2026-09-10T10:00:00.000Z'));
      } finally {
        unlock();
        await blocker;
      }
      expect((await approval).status).toBe(gate === 'authority' ? 403 : 409);
      const reader = await fixture.authenticate(fixture.staff.seasonManagerA);
      expect((await fixture.apiRequest(reader, 'get', p.path)).body.data.version).toMatchObject({
        state: 'PENDING',
        revision: p.review.revision,
      });
      const current = (
        await fixture.apiRequest(reader, 'get', `/seasons/${f.seasonId}/schedule?pageSize=100`)
      ).body.data as PublishedMatch[];
      expect(current.map((m) => m.scheduleRevisionId)).toEqual(
        f.matches.map((m) => m.scheduleRevisionId),
      );
    },
    90000,
  );
  it('fails closed when authoritative Results source discovery fails, while a completed receipt remains recoverable', async () => {
    const f = await published(),
      p = await proposal(f),
      key = randomUUID();
    const unavailable = jest
      .spyOn(PostgresRelationCatalog.prototype, 'existing')
      .mockRejectedValue(new Error('Isolated catalog failure'));
    try {
      await fixture.apiRequest(f.manager, 'post', `${p.path}/approve`, p.input, key).expect(503);
    } finally {
      unavailable.mockRestore();
    }
    await fixture.apiRequest(f.manager, 'post', `${p.path}/approve`, p.input, key).expect(200);
    const replay = jest
      .spyOn(PostgresRelationCatalog.prototype, 'existing')
      .mockRejectedValue(new Error('Isolated catalog failure after commit'));
    try {
      await fixture.apiRequest(f.manager, 'post', `${p.path}/approve`, p.input, key).expect(200);
    } finally {
      replay.mockRestore();
    }
  });
  it('allows an independent delegated UC14 reviewer but denies every editor and rechecks revocation on receipt replay', async () => {
    const f = await published(),
      reviewer = await delegated(f),
      p = await proposal(f);
    const reviewed = (await fixture.apiRequest(reviewer, 'get', p.path).expect(200)).body.data
      .version;
    expect(reviewed.capabilities.canApprove).toBe(true);
    await fixture
      .apiRequest(reviewer, 'post', `${p.path}/validate`, {
        versionId: reviewed.id,
        expectedRevision: reviewed.revision,
      })
      .expect(200);
    await fixture
      .apiRequest(f.officer, 'post', `${p.path}/approve`, p.input, randomUUID())
      .expect(403);
    const key = randomUUID();
    await fixture.apiRequest(reviewer, 'post', `${p.path}/approve`, p.input, key).expect(200);
    await fixture.database.client.delegationGrant.updateMany({
      where: { recipientId: reviewer.accountId, actionCode: 'APPROVE_SCHEDULE_ADJUSTMENT' },
      data: { revokedAt: await fixture.database.now(), revokedBy: fixture.staff.admin },
    });
    await fixture.apiRequest(reviewer, 'post', `${p.path}/approve`, p.input, key).expect(403);
  });
  it('requires fresh positive no-play decision evidence when the unchanged current kickoff passes while pending', async () => {
    const f = await published(),
      match = f.matches[0];
    const reverse = f.matches.find(
      (m) => m.homeClub.id === match.awayClub.id && m.awayClub.id === match.homeClub.id,
    )!;
    const p = await proposal(f, [match], match.scheduledAt, reverse.stadium.id);
    fixture.clock.set(new Date(new Date(match.scheduledAt).getTime() + 1));
    const manager = await fixture.authenticate(f.manager.accountId);
    await fixture
      .apiRequest(manager, 'post', `${p.path}/approve`, p.input, randomUUID())
      .expect(409);
    p.input.noPlayEvidence = [
      {
        matchId: match.id.toUpperCase(),
        summary: 'Đã liên hệ giám sát trận và đại diện hai đội, xác nhận trận chưa bắt đầu.',
        reference: 'Biên bản giám sát kiểm thử',
      },
    ];
    await fixture
      .apiRequest(manager, 'post', `${p.path}/approve`, p.input, randomUUID())
      .expect(200);
    const detail = (await fixture.apiRequest(manager, 'get', p.path).expect(200)).body.data.version;
    expect(detail.reason).toBe('Điều chỉnh lịch thi đấu đã công bố');
    expect(detail.noPlayEvidence).toEqual([
      expect.objectContaining({
        matchId: match.id,
        summary: p.input.noPlayEvidence[0].summary,
        approverId: manager.accountId,
      }),
    ]);
  });
  it('returns immutable submitted content, creates an explicit edited successor and exposes scoped full validation and history', async () => {
    const f = await published(),
      p = await proposal(f);
    await fixture
      .apiRequest(f.manager, 'post', `${p.path}/return`, {
        submittedVersionId: p.review.id,
        expectedRevision: p.review.revision,
        reason: 'Cần bổ sung cơ sở điều chỉnh',
      })
      .expect(200);
    const returned = (await fixture.apiRequest(f.officer, 'get', p.path).expect(200)).body.data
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
    const successorEditor = await fixture.authenticate(fixture.staff.registrationOfficerA);
    const next = (
      await fixture
        .apiRequest(successorEditor, 'post', `${p.path}/versions`, {
          predecessorVersionId: returned.id,
          expectedRevision: returned.revision,
          action: 'ALLOCATE',
          reason: 'Đã bổ sung cơ sở',
          items: returned.items.map(
            (i: {
              matchId: string;
              expectedScheduleRevisionId: string;
              expectedMatchRevision: string;
              proposedAt: string;
              proposedStadiumId: string;
            }) => ({
              matchId: i.matchId,
              expectedScheduleRevisionId: i.expectedScheduleRevisionId,
              expectedMatchRevision: i.expectedMatchRevision,
              proposedAt: i.proposedAt,
              proposedStadiumId: i.proposedStadiumId,
            }),
          ),
        })
        .expect(201)
    ).body.data;
    await fixture
      .apiRequest(successorEditor, 'patch', `${p.path}/draft`, {
        versionId: next.relatedId,
        expectedRevision: next.revision,
        reason: 'Cơ sở đã cập nhật',
        items: returned.items.map(
          (i: {
            matchId: string;
            expectedScheduleRevisionId: string;
            expectedMatchRevision: string;
            proposedStadiumId: string;
          }) => ({
            matchId: i.matchId,
            expectedScheduleRevisionId: i.expectedScheduleRevisionId,
            expectedMatchRevision: i.expectedMatchRevision,
            proposedAt: '2026-09-11T10:00:00.000Z',
            proposedStadiumId: i.proposedStadiumId,
          }),
        ),
      })
      .expect(200);
    const detail = (await fixture.apiRequest(f.manager, 'get', p.path).expect(200)).body.data;
    expect(detail.versions[0]).toMatchObject({ state: 'RETURNED', reason: p.review.reason });
    expect(detail.version).toMatchObject({
      state: 'DRAFT',
      reason: 'Cơ sở đã cập nhật',
      predecessorVersionId: returned.id,
      editorIds: expect.arrayContaining([f.officer.accountId, successorEditor.accountId]),
    });
    const validation = (
      await fixture
        .apiRequest(f.manager, 'post', `${p.path}/validate`, {
          versionId: detail.version.id,
          expectedRevision: detail.version.revision,
        })
        .expect(200)
    ).body.data;
    expect(validation).toMatchObject({
      isValid: true,
      totalFixtures: 1,
      versionId: detail.version.id,
    });
    const history = (
      await fixture.apiRequest(f.manager, 'get', `${p.path}/history?pageSize=100`).expect(200)
    ).body.data;
    expect(history.map((e: { actionCode: string }) => e.actionCode)).toEqual(
      expect.arrayContaining([
        'SCHEDULE_CHANGE_CREATED',
        'SCHEDULE_CHANGE_SUBMITTED',
        'SCHEDULE_CHANGE_RETURNED',
        'SCHEDULE_CHANGE_COPIED',
        'SCHEDULE_CHANGE_EDITED',
      ]),
    );
    await fixture
      .apiRequest(
        f.manager,
        'get',
        `/seasons/${f.seasonId}/schedule-adjustment-requests?pageSize=20`,
      )
      .expect(200)
      .expect((r) => expect(r.body.meta.total).toBe(1));
    await fixture
      .apiRequest(successorEditor, 'post', `${p.path}/submit`, {
        versionId: detail.version.id,
        expectedRevision: detail.version.revision,
      })
      .expect(200);
    const inherited = (await fixture.apiRequest(f.officer, 'get', p.path)).body.data.version;
    expect(inherited.capabilities.canApprove).toBe(false);
    await fixture
      .apiRequest(
        f.officer,
        'post',
        `${p.path}/approve`,
        {
          submittedVersionId: inherited.id,
          expectedRevision: inherited.revision,
          reviewedContentDigest: inherited.reviewedContentDigest,
          reviewedBasisDigest: inherited.currentBasisDigest,
          acknowledgedOutsideSeasonItemIds: [],
          noPlayEvidence: [],
        },
        randomUUID(),
      )
      .expect(403);
  });
  it('approves a whole two-match swap and recovers the same receipt without repeating effects', async () => {
    const f = await published();
    const a = f.matches[0],
      b = f.matches.find(
        (m: { homeClub: { id: string }; awayClub: { id: string } }) =>
          m.homeClub.id === a.awayClub.id && m.awayClub.id === a.homeClub.id,
      )!;
    const created = (
      await fixture
        .apiRequest(f.officer, 'post', `/seasons/${f.seasonId}/schedule-adjustment-requests`, {
          action: 'ALLOCATE',
          reason: 'Hoán đổi toàn bộ lịch của hai trận',
          items: [
            [a, b],
            [b, a],
          ].map(([m, other]) => ({
            matchId: m.id,
            expectedScheduleRevisionId: m.scheduleRevisionId,
            expectedMatchRevision: m.revision,
            proposedAt: other.scheduledAt,
            proposedStadiumId: m.stadium.id,
          })),
        })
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
    expect(review.state).toBe('PENDING');
    const input = {
      submittedVersionId: review.id,
      expectedRevision: review.revision,
      reviewedContentDigest: review.reviewedContentDigest,
      reviewedBasisDigest: review.currentBasisDigest,
      acknowledgedOutsideSeasonItemIds: [],
      noPlayEvidence: [],
    };
    const key = randomUUID();
    const result = await fixture
      .apiRequest(f.manager, 'post', `${path}/approve`, input, key)
      .expect(200);
    await fixture
      .apiRequest(f.manager, 'post', `${path}/approve`, input, key)
      .expect(200)
      .expect((r) => expect(r.body.data).toEqual(result.body.data));
    const current = (
      await fixture
        .apiRequest(f.officer, 'get', `/seasons/${f.seasonId}/schedule?pageSize=100`)
        .expect(200)
    ).body.data;
    expect(current.find((m: { id: string }) => m.id === a.id)).toMatchObject({
      revision: '2',
      scheduledAt: b.scheduledAt,
      scheduleRevisionNumber: 2,
    });
    expect(current.find((m: { id: string }) => m.id === b.id)).toMatchObject({
      revision: '2',
      scheduledAt: a.scheduledAt,
      scheduleRevisionNumber: 2,
    });
  });
  it('saves a private exact-basis proposal without changing the published allocation', async () => {
    const f = await published();
    const match = f.matches[0];
    const input = {
      action: 'ALLOCATE',
      reason: 'Điều chỉnh giờ thi đấu',
      items: [
        {
          matchId: match.id,
          expectedScheduleRevisionId: match.scheduleRevisionId,
          expectedMatchRevision: match.revision,
          proposedAt: '2026-09-10T10:00:00.000Z',
          proposedStadiumId: match.stadium.id,
        },
      ],
    };
    const created = (
      await fixture
        .apiRequest(f.officer, 'post', `/seasons/${f.seasonId}/schedule-adjustment-requests`, input)
        .expect(201)
    ).body.data;
    const detail = (
      await fixture
        .apiRequest(f.manager, 'get', `/schedule-adjustment-requests/${created.id}`)
        .expect(200)
    ).body.data;
    expect(detail.version.state).toBe('DRAFT');
    expect(detail.version.items[0]).toMatchObject(input.items[0]);
    const current = (
      await fixture
        .apiRequest(f.officer, 'get', `/seasons/${f.seasonId}/schedule?pageSize=100`)
        .expect(200)
    ).body.data;
    expect(current).toEqual(f.matches);
  });
  it('replays idempotent create/edit/successor saves without duplication and retains committed-revision contentDigest in history', async () => {
    const f = await published(),
      m = f.matches[0],
      baseItem = {
        matchId: m.id,
        expectedScheduleRevisionId: m.scheduleRevisionId,
        expectedMatchRevision: m.revision,
        proposedAt: '2026-09-10T10:00:00.000Z',
        proposedStadiumId: m.stadium.id,
      };
    const createBody = {
      action: 'ALLOCATE' as const,
      reason: 'Tạo đề nghị có mã lệnh',
      supportingBasis: null,
      items: [baseItem],
    };
    const createKey = randomUUID();
    await fixture
      .apiRequest(
        f.officer,
        'post',
        `/seasons/${f.seasonId}/schedule-adjustment-requests`,
        createBody,
        'not-a-uuid',
      )
      .expect(400);
    const created = (
      await fixture
        .apiRequest(
          f.officer,
          'post',
          `/seasons/${f.seasonId}/schedule-adjustment-requests`,
          createBody,
          createKey,
        )
        .expect(201)
    ).body.data;
    const replayedCreate = (
      await fixture
        .apiRequest(
          f.officer,
          'post',
          `/seasons/${f.seasonId}/schedule-adjustment-requests`,
          createBody,
          createKey,
        )
        .expect(201)
    ).body.data;
    expect(replayedCreate).toEqual(created);
    await fixture
      .apiRequest(
        f.officer,
        'post',
        `/seasons/${f.seasonId}/schedule-adjustment-requests`,
        { ...createBody, reason: 'Lý do khác cùng mã lệnh' },
        createKey,
      )
      .expect(409);
    expect(
      (
        await fixture
          .apiRequest(f.manager, 'get', `/seasons/${f.seasonId}/schedule-adjustment-requests`)
          .expect(200)
      ).body.meta.total,
    ).toBe(1);

    const path = `/schedule-adjustment-requests/${created.id}`;
    const rev2Items = [{ ...baseItem, proposedAt: '2026-09-11T10:00:00.000Z' }];
    const patchBody = {
      versionId: created.relatedId,
      expectedRevision: '1',
      action: 'ALLOCATE' as const,
      reason: 'Bản lưu vòng 2',
      supportingBasis: 'Căn cứ vòng 2',
      items: rev2Items,
    };
    const patchKey = randomUUID();
    const patched = (
      await fixture.apiRequest(f.officer, 'patch', `${path}/draft`, patchBody, patchKey).expect(200)
    ).body.data;
    expect(patched).toEqual({ id: created.id, revision: '2', relatedId: created.relatedId });

    // A later edit moves the draft to revision 3 with a different reason and items.
    await fixture
      .apiRequest(f.officer, 'patch', `${path}/draft`, {
        versionId: created.relatedId,
        expectedRevision: '2',
        action: 'ALLOCATE',
        reason: 'Bản lưu vòng 3 của người khác',
        supportingBasis: null,
        items: [{ ...baseItem, proposedAt: '2026-09-12T10:00:00.000Z' }],
      })
      .expect(200);

    // Same-key replay of revision 1->2 still returns revision 2 without conflicting or overwriting rev 3.
    const replayedPatch = (
      await fixture.apiRequest(f.officer, 'patch', `${path}/draft`, patchBody, patchKey).expect(200)
    ).body.data;
    expect(replayedPatch).toEqual(patched);
    const detail = (await fixture.apiRequest(f.manager, 'get', path).expect(200)).body.data;
    expect(detail.version.revision).toBe('3');
    expect(detail.version.reason).toBe('Bản lưu vòng 3 của người khác');

    // Committed-revision history preserves exact contentDigest for revision 2 despite revision 3 edits.
    const history = (
      await fixture.apiRequest(f.manager, 'get', `${path}/history?pageSize=100`).expect(200)
    ).body.data;
    const createdEvent = history.find(
      (e: { actionCode: string }) => e.actionCode === 'SCHEDULE_CHANGE_CREATED',
    );
    expect(createdEvent.after.commandKey).toBe(createKey.toLowerCase());
    const rev2Event = history.find(
      (e: { actionCode: string; before?: { revision?: string }; after?: { revision?: string } }) =>
        e.actionCode === 'SCHEDULE_CHANGE_EDITED' &&
        e.before?.revision === '1' &&
        e.after?.revision === '2',
    );
    expect(rev2Event.after.commandKey).toBe(patchKey.toLowerCase());
    expect(rev2Event.after.contentDigest).toBe(
      savedContentDigest({
        action: 'ALLOCATE',
        reason: 'Bản lưu vòng 2',
        supportingBasis: 'Căn cứ vòng 2',
        items: rev2Items,
      }),
    );

    // Submit, return, then verify idempotent successor creation.
    await fixture
      .apiRequest(f.officer, 'post', `${path}/submit`, {
        versionId: created.relatedId,
        expectedRevision: '3',
      })
      .expect(200);
    await fixture
      .apiRequest(f.manager, 'post', `${path}/return`, {
        submittedVersionId: created.relatedId,
        expectedRevision: '4',
        reason: 'Cần cập nhật thêm.',
      })
      .expect(200);
    const successorKey = randomUUID();
    const successorBody = {
      predecessorVersionId: created.relatedId,
      expectedRevision: '5',
      action: 'ALLOCATE' as const,
      reason: 'Phiên bản kế tiếp',
      supportingBasis: null,
      items: rev2Items,
    };
    const copied = (
      await fixture
        .apiRequest(f.officer, 'post', `${path}/versions`, successorBody, successorKey)
        .expect(201)
    ).body.data;
    const replayedCopy = (
      await fixture
        .apiRequest(f.officer, 'post', `${path}/versions`, successorBody, successorKey)
        .expect(201)
    ).body.data;
    expect(replayedCopy).toEqual(copied);
    const afterCopy = (await fixture.apiRequest(f.manager, 'get', path).expect(200)).body.data;
    expect(afterCopy.versions).toHaveLength(2);
  });
});
