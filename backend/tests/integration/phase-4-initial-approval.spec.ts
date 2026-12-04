import { setupPhase4SchedulingFixture } from '../fixtures/phase-4-scheduling';
import { randomUUID } from 'node:crypto';
import { prepareInitialSchedule } from '../fixtures/phase-4-initial-schedule';
import { ClockService } from '../../src/platform/clock.service';

describe('PHASE 4 initial schedule decisions through HTTP', () => {
  const fixture = setupPhase4SchedulingFixture();

  const prepare = () => prepareInitialSchedule(fixture);
  it('projects readable participants and exact fixture/venue history within scheduling responsibility', async () => {
    const f = await prepare();
    const author = (await fixture.apiRequest(f.officer, 'get', '/auth/session').expect(200)).body
      .data;
    const detail = (await fixture.apiRequest(f.manager, 'get', f.path).expect(200)).body.data;
    expect(detail.preparedByPerson).toEqual({
      id: author.id,
      fullName: author.fullName,
      personnelCode: author.personnelCode,
    });
    expect(detail.contributors).toEqual([detail.preparedByPerson]);
    const items = (await fixture.apiRequest(f.officer, 'get', `${f.path}/items`).expect(200)).body
      .data as {
      id: string;
      label: string;
      stadiumId: string;
      stadium: { id: string; code: string; name: string };
    }[];
    const first = items[0],
      second = items.find((item) => item.stadiumId !== first.stadiumId)!;
    await fixture
      .apiRequest(f.officer, 'patch', f.path, {
        expectedRevision: f.revision,
        items: [{ itemId: first.id, stadiumId: second.stadiumId }],
      })
      .expect(200);
    const history = (
      await fixture
        .apiRequest(f.manager, 'get', `${f.path}/history?page=1&pageSize=100`)
        .expect(200)
    ).body.data as {
      actionCode: string;
      before: { itemId?: string; stadiumId?: string; stadium?: unknown };
      after: { stadiumId?: string; stadium?: unknown };
      fixture?: { id: string; label: string };
    }[];
    const changed = history.find(
      (event) =>
        event.actionCode === 'SCHEDULE_DRAFT_ITEM_UPDATED' &&
        event.before.itemId === first.id &&
        event.after.stadiumId === second.stadiumId,
    )!;
    expect(changed.fixture).toEqual({ id: first.id, label: first.label });
    expect(changed.before.stadium).toEqual(first.stadium);
    expect(changed.after.stadium).toEqual(second.stadium);
  });
  it('excludes an inherited preparer even when predecessor editor history omits that preparer', async () => {
    const season = await fixture.prepareSeason(4);
    const author = await fixture.authenticate(fixture.staff.stadiumMasterGrantee);
    const editorId = fixture.staff.registrationOfficerA;
    await fixture.database.client.seasonRoleAssignment.createMany({
      data: [
        {
          accountId: editorId,
          seasonId: season.seasonId,
          roleCode: 'SCHEDULING_OFFICER',
          grantedBy: fixture.staff.admin,
          grantedAt: await fixture.database.now(),
        },
        {
          accountId: author.accountId,
          seasonId: season.seasonId,
          roleCode: 'SEASON_MANAGER',
          grantedBy: fixture.staff.admin,
          grantedAt: await fixture.database.now(),
        },
      ],
    });
    const editor = await fixture.authenticate(editorId);
    const manager = await fixture.authenticate(fixture.staff.seasonManagerB);
    // Isolated legacy-history fixture: normal inserts already seed the preparer editor row.
    await fixture.database.client.$executeRawUnsafe(
      'ALTER TABLE schedule_version DISABLE TRIGGER schedule_version_seed_editor',
    );
    let id: string;
    try {
      id = (
        await fixture
          .apiRequest(author, 'post', `/seasons/${season.seasonId}/schedule-versions`, {
            selectedClubIds: season.participations.map((p) => p.clubId),
          })
          .expect(201)
      ).body.data.id;
    } finally {
      await fixture.database.client.$executeRawUnsafe(
        'ALTER TABLE schedule_version ENABLE TRIGGER schedule_version_seed_editor',
      );
    }
    const path = `/schedule-versions/${id}`;
    const items = (await fixture.apiRequest(editor, 'get', `${path}/items`)).body.data as {
      id: string;
      roundNumber: number;
    }[];
    const allocated = (
      await fixture
        .apiRequest(editor, 'patch', path, {
          expectedRevision: '1',
          items: items.map((i) => ({
            itemId: i.id,
            scheduledAt: new Date(Date.UTC(2026, 7, 15 + i.roundNumber, 10)).toISOString(),
          })),
        })
        .expect(200)
    ).body.data;
    const predecessor = (await fixture.apiRequest(manager, 'get', path)).body.data;
    expect(predecessor.editorIds).not.toContain(author.accountId);
    const pending = (
      await fixture
        .apiRequest(editor, 'post', `${path}/submit`, { expectedRevision: allocated.revision })
        .expect(200)
    ).body.data;
    await fixture
      .apiRequest(manager, 'post', `${path}/return`, {
        expectedRevision: pending.revision,
        submittedVersionId: id,
        reason: 'Bổ sung lịch đã soạn',
      })
      .expect(200);
    const copied = (
      await fixture
        .apiRequest(editor, 'post', `/seasons/${season.seasonId}/schedule-versions`, {
          predecessorVersionId: id,
          replacementReason: 'Giữ toàn bộ lịch đã soạn',
        })
        .expect(201)
    ).body.data;
    const nextPath = `/schedule-versions/${copied.id}`;
    await fixture
      .apiRequest(editor, 'post', `${nextPath}/submit`, { expectedRevision: copied.revision })
      .expect(200);
    const reviewed = (await fixture.apiRequest(author, 'get', nextPath)).body.data;
    expect(reviewed.editorIds).toContain(author.accountId);
    expect(reviewed.capabilities.canApprove).toBe(false);
    const input = {
      expectedRevision: reviewed.revision,
      submittedVersionId: copied.id,
      reviewedContentDigest: reviewed.reviewedContentDigest,
      reviewedBasisDigest: reviewed.currentBasisDigest,
      acknowledgedOutsideSeasonItemIds: [],
    };
    await fixture
      .apiRequest(author, 'post', `${nextPath}/approve`, input, randomUUID())
      .expect(403);
    const independent = (await fixture.apiRequest(manager, 'get', nextPath)).body.data;
    expect(independent.capabilities.canApprove).toBe(true);
    await fixture
      .apiRequest(manager, 'post', `${nextPath}/approve`, input, randomUUID())
      .expect(200);
  }, 90000);
  async function pending() {
    const f = await prepare();
    await fixture
      .apiRequest(f.officer, 'post', `${f.path}/submit`, { expectedRevision: f.revision })
      .expect(200);
    const reviewed = (await fixture.apiRequest(f.manager, 'get', f.path).expect(200)).body.data;
    return {
      ...f,
      input: {
        expectedRevision: reviewed.revision as string,
        submittedVersionId: f.id,
        reviewedContentDigest: reviewed.reviewedContentDigest as string,
        reviewedBasisDigest: reviewed.currentBasisDigest as string,
        acknowledgedOutsideSeasonItemIds: [] as string[],
      },
    };
  }

  it.each(['submit', 'approve'] as const)(
    'uses the post-wait kickoff instant for %s, rejecting equality while allowing a strictly future decision',
    async (action) => {
      const f = await prepare();
      if (action === 'approve')
        await fixture
          .apiRequest(f.officer, 'post', `${f.path}/submit`, { expectedRevision: f.revision })
          .expect(200);
      const reviewed = (await fixture.apiRequest(f.manager, 'get', f.path)).body.data;
      const kickoff = new Date('2026-08-16T10:00:00.000Z');
      const beforeKickoff = new Date('2026-08-16T09:59:59.999Z');
      fixture.clock.set(beforeKickoff);
      const actor = await fixture.authenticate(
        action === 'submit' ? f.officer.accountId : f.manager.accountId,
      );
      const originalState = action === 'submit' ? 'DRAFT' : 'PENDING';
      const input =
        action === 'submit'
          ? { expectedRevision: reviewed.revision }
          : {
              expectedRevision: reviewed.revision,
              submittedVersionId: f.id,
              reviewedContentDigest: reviewed.reviewedContentDigest,
              reviewedBasisDigest: reviewed.currentBasisDigest,
              acknowledgedOutsideSeasonItemIds: [],
            };
      let accepted = false;
      // Sweep time transitions at the external clock seam, without assuming a private call count.
      // The same transaction observes whether a deadline sample preceded the persisted decision.
      for (let transitionAfter = 0; transitionAfter < 64 && !accepted; transitionAfter++) {
        let samples = 0,
          expiredBeforeDecision = false;
        const sampling = jest
          .spyOn(fixture.clock as ClockService, 'now')
          .mockImplementation(async (db) => {
            const instant = ++samples > transitionAfter ? kickoff : beforeKickoff;
            if (instant === kickoff) {
              const version = await db.scheduleVersion.findUnique({
                where: { id: f.id },
                select: { state: true },
              });
              if (version?.state === originalState) expiredBeforeDecision = true;
            }
            return new Date(instant);
          });
        let status: number;
        try {
          status = (
            await fixture.apiRequest(
              actor,
              'post',
              `${f.path}/${action}`,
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
      const decided = (await fixture.apiRequest(actor, 'get', f.path).expect(200)).body.data;
      expect(action === 'submit' ? decided.submittedAt : decided.decidedAt).toBe(
        beforeKickoff.toISOString(),
      );
    },
    180000,
  );

  it('submits the complete saved schedule as immutable Pending without publishing Matches', async () => {
    const f = await prepare();
    const submitted = await fixture
      .apiRequest(f.officer, 'post', `${f.path}/submit`, { expectedRevision: f.revision })
      .expect(200);
    const detail = await fixture.apiRequest(f.manager, 'get', f.path).expect(200);
    expect(detail.body.data).toMatchObject({
      state: 'PENDING',
      revision: submitted.body.data.revision,
      currentApprovedVersionId: null,
    });
    const item = (await fixture.apiRequest(f.manager, 'get', `${f.path}/items`)).body.data[0];
    await fixture
      .apiRequest(f.officer, 'patch', f.path, {
        expectedRevision: submitted.body.data.revision,
        items: [{ itemId: item.id, scheduledAt: null }],
      })
      .expect(409);
    await fixture
      .apiRequest(f.officer, 'post', `${f.path}/submit`, { expectedRevision: f.revision })
      .expect(409);
  });

  it('withdraws, returns and rejects exact Pending versions, correcting only through successors with inherited contributors', async () => {
    const f = await prepare();
    let path = f.path,
      revision = f.revision;
    for (const [action, state] of [
      ['withdraw', 'WITHDRAWN'],
      ['return', 'RETURNED'],
      ['reject', 'REJECTED'],
    ]) {
      const submitted = await fixture
        .apiRequest(f.officer, 'post', `${path}/submit`, { expectedRevision: revision })
        .expect(200);
      const id = path.split('/').pop()!;
      await fixture
        .apiRequest(f.officer, 'post', `/seasons/${f.seasonId}/schedule-versions`, {
          predecessorVersionId: id,
          replacementReason: 'Sửa lịch',
        })
        .expect(409);
      if (action !== 'withdraw') {
        await fixture
          .apiRequest(f.manager, 'post', `${path}/${action}`, {
            expectedRevision: submitted.body.data.revision,
            submittedVersionId: id,
            reason: '   ',
          })
          .expect(400);
      }
      await fixture
        .apiRequest(action === 'withdraw' ? f.officer : f.manager, 'post', `${path}/${action}`, {
          expectedRevision: submitted.body.data.revision,
          submittedVersionId: id,
          ...(action !== 'withdraw' ? { reason: 'Cần chỉnh sửa lịch' } : {}),
        })
        .expect(200);
      const old = await fixture.apiRequest(f.manager, 'get', path).expect(200);
      expect(old.body.data.state).toBe(state);
      const successor = await fixture
        .apiRequest(f.officer, 'post', `/seasons/${f.seasonId}/schedule-versions`, {
          predecessorVersionId: id,
          replacementReason: 'Sửa lịch',
        })
        .expect(201);
      path = `/schedule-versions/${successor.body.data.id}`;
      revision = successor.body.data.revision;
      const detail = await fixture.apiRequest(f.manager, 'get', path).expect(200);
      expect(detail.body.data.editorIds).toContain(f.officer.accountId);
      expect(
        (await fixture.apiRequest(f.manager, 'get', `${path}/items`)).body.data.every(
          (i: { scheduledAt: string }) => !!i.scheduledAt,
        ),
      ).toBe(true);
    }
  }, 90000);

  it('independently approves the exact reviewed version and publishes all stable Match identities and allocation snapshots together', async () => {
    const f = await prepare();
    const submitted = await fixture
      .apiRequest(f.officer, 'post', `${f.path}/submit`, { expectedRevision: f.revision })
      .expect(200);
    const reviewed = (await fixture.apiRequest(f.manager, 'get', f.path).expect(200)).body.data;
    expect(reviewed.reviewedContentDigest).toMatch(/^[a-f0-9]{64}$/);
    const before = await fixture
      .apiRequest(f.manager, 'get', `/seasons/${f.seasonId}/schedule`)
      .expect(200);
    expect(before.body.data).toEqual([]);
    const approved = await fixture
      .apiRequest(
        f.manager,
        'post',
        `${f.path}/approve`,
        {
          expectedRevision: submitted.body.data.revision,
          submittedVersionId: f.id,
          reviewedContentDigest: reviewed.reviewedContentDigest,
          reviewedBasisDigest: reviewed.currentBasisDigest,
          acknowledgedOutsideSeasonItemIds: [],
        },
        randomUUID(),
      )
      .expect(200);
    const after = await fixture
      .apiRequest(f.manager, 'get', `/seasons/${f.seasonId}/schedule`)
      .expect(200);
    expect(after.body.data).toHaveLength(12);
    expect(after.body.meta.total).toBe(12);
    // Approved four-club example, sorted by round/home Club code as the REST contract requires.
    expect(
      after.body.data.map((m: { homeClub: { abbreviation: string } }) => m.homeClub.abbreviation),
    ).toEqual([
      'P4_01',
      'P4_03',
      'P4_03',
      'P4_04',
      'P4_01',
      'P4_04',
      'P4_02',
      'P4_04',
      'P4_01',
      'P4_02',
      'P4_02',
      'P4_03',
    ]);
    const itemIds = (await fixture.apiRequest(f.manager, 'get', `${f.path}/items`)).body.data.map(
      (i: { id: string }) => i.id,
    );
    expect(new Set(after.body.data.map((m: { id: string }) => m.id)).size).toBe(12);
    for (const match of after.body.data) {
      expect(itemIds).not.toContain(match.id);
      expect(match).toMatchObject({
        state: 'NOT_STARTED',
        revision: '1',
        allocationState: 'ALLOCATED',
        scheduleRevisionNumber: 1,
      });
      expect(match.scheduledAt).toMatch(/^2026-08-/);
      expect(Object.keys(match.stadium).sort()).toEqual(['code', 'id', 'name']);
    }
    const final = (await fixture.apiRequest(f.manager, 'get', f.path)).body.data;
    expect(final).toMatchObject({
      state: 'APPROVED',
      revision: approved.body.data.revision,
      currentApprovedVersionId: f.id,
      reviewedContentDigest: reviewed.reviewedContentDigest,
    });
    const history = (await fixture.apiRequest(f.manager, 'get', `${f.path}/history`)).body.data;
    expect(
      history.some((h: { actionCode: string }) => h.actionCode === 'SCHEDULE_INITIAL_APPROVED'),
    ).toBe(true);
    const validation = await fixture
      .apiRequest(f.manager, 'post', `${f.path}/validate`, {
        expectedRevision: approved.body.data.revision,
      })
      .expect(200);
    expect(validation.body.data).toMatchObject({ isValid: true, errorCount: 0 });
    expect(
      (await fixture.apiRequest(f.manager, 'get', `${f.path}/items?validationState=ERROR`)).body
        .data,
    ).toEqual([]);
  }, 90000);

  it('exposes exact reviewer capabilities and excludes every inherited editor from initial decisions even after gaining manager authority', async () => {
    const f = await prepare();
    const editorId = fixture.staff.seasonManagerA;
    await fixture.database.client.seasonRoleAssignment.create({
      data: {
        accountId: f.officer.accountId,
        seasonId: f.seasonId,
        roleCode: 'SEASON_MANAGER',
        grantedBy: fixture.staff.admin,
        grantedAt: await fixture.database.now(),
      },
    });
    await fixture.database.client.seasonRoleAssignment.create({
      data: {
        accountId: editorId,
        seasonId: f.seasonId,
        roleCode: 'SCHEDULING_OFFICER',
        grantedBy: fixture.staff.admin,
        grantedAt: await fixture.database.now(),
      },
    });
    const editor = await fixture.authenticate(editorId);
    const item = (await fixture.apiRequest(editor, 'get', `${f.path}/items`)).body.data[0];
    const edited = await fixture
      .apiRequest(editor, 'patch', f.path, {
        expectedRevision: f.revision,
        items: [{ itemId: item.id, stadiumId: item.stadiumId }],
      })
      .expect(200);
    await fixture
      .apiRequest(f.officer, 'post', `${f.path}/submit`, {
        expectedRevision: edited.body.data.revision,
      })
      .expect(200);
    const reviewed = (await fixture.apiRequest(f.manager, 'get', f.path)).body.data;
    expect(reviewed.capabilities).toMatchObject({
      canApprove: true,
      canReturn: true,
      canReject: true,
      canSubmit: false,
      canEdit: false,
    });
    const input = {
      expectedRevision: reviewed.revision,
      submittedVersionId: f.id,
      reviewedContentDigest: reviewed.reviewedContentDigest,
      reviewedBasisDigest: reviewed.currentBasisDigest,
      acknowledgedOutsideSeasonItemIds: [],
    };
    await fixture
      .apiRequest(f.manager, 'post', `${f.path}/return`, {
        expectedRevision: reviewed.revision,
        submittedVersionId: f.id,
        reason: 'Sửa bản kế tiếp',
      })
      .expect(200);
    const copied = await fixture
      .apiRequest(f.officer, 'post', `/seasons/${f.seasonId}/schedule-versions`, {
        predecessorVersionId: f.id,
        replacementReason: 'Sửa lịch',
      })
      .expect(201);
    const path = `/schedule-versions/${copied.body.data.id}`;
    await fixture
      .apiRequest(f.officer, 'post', `${path}/submit`, {
        expectedRevision: copied.body.data.revision,
      })
      .expect(200);
    const successor = (await fixture.apiRequest(f.manager, 'get', path)).body.data;
    const successorInput = {
      ...input,
      submittedVersionId: successor.id,
      expectedRevision: successor.revision,
      reviewedContentDigest: successor.reviewedContentDigest,
      reviewedBasisDigest: successor.currentBasisDigest,
    };
    expect((await fixture.apiRequest(editor, 'get', path)).body.data.capabilities.canApprove).toBe(
      false,
    );
    for (const actor of [
      editor,
      f.officer,
      await fixture.authenticate(fixture.staff.admin),
      await fixture.authenticate(fixture.staff.registrationOfficerSeason2),
    ]) {
      await fixture
        .apiRequest(actor, 'post', `${path}/approve`, successorInput, randomUUID())
        .expect(403);
      await fixture
        .apiRequest(actor, 'post', `${path}/reject`, {
          expectedRevision: successor.revision,
          submittedVersionId: successor.id,
          reason: 'Từ chối',
        })
        .expect(403);
    }
    await fixture
      .apiRequest(f.manager, 'post', `${path}/validate`, { expectedRevision: successor.revision })
      .expect(200);
    await fixture
      .apiRequest(f.manager, 'patch', path, {
        expectedRevision: successor.revision,
        items: [{ itemId: item.id, scheduledAt: null }],
      })
      .expect(403);
    await fixture
      .apiRequest(f.manager, 'post', `${path}/withdraw`, {
        expectedRevision: successor.revision,
        submittedVersionId: successor.id,
      })
      .expect(403);
  }, 90000);

  it('requires a fresh exact basis and explicit item acknowledgements after advisory Season dates change, retaining the reviewed dates in protected history', async () => {
    const f = await pending();
    const season = (
      await fixture.apiRequest(f.manager, 'get', `/seasons/${f.seasonId}`).expect(200)
    ).body.data;
    const changed = await fixture
      .apiRequest(f.manager, 'patch', `/seasons/${f.seasonId}`, {
        expectedRevision: season.revision,
        startDate: '2026-08-17',
      })
      .expect(200);
    await fixture
      .apiRequest(f.manager, 'post', `${f.path}/approve`, f.input, randomUUID())
      .expect(409);
    const reviewed = (await fixture.apiRequest(f.manager, 'get', f.path)).body.data;
    const validation = (
      await fixture
        .apiRequest(f.manager, 'post', `${f.path}/validate`, {
          expectedRevision: reviewed.revision,
        })
        .expect(200)
    ).body.data;
    const outsideIds = validation.fixtures
      .filter((i: { findings: { code: string }[] }) =>
        i.findings.some((x) => x.code === 'OUTSIDE_SEASON'),
      )
      .map((i: { id: string }) => i.id);
    expect(outsideIds).toHaveLength(2);
    const input = { ...f.input, reviewedBasisDigest: reviewed.currentBasisDigest };
    await fixture
      .apiRequest(f.manager, 'post', `${f.path}/approve`, input, randomUUID())
      .expect(409);
    await fixture
      .apiRequest(
        f.manager,
        'post',
        `${f.path}/approve`,
        { ...input, acknowledgedOutsideSeasonItemIds: outsideIds },
        randomUUID(),
      )
      .expect(200);
    const history = (await fixture.apiRequest(f.manager, 'get', `${f.path}/history?pageSize=100`))
      .body.data;
    const acknowledgements = history.filter(
      (h: { actionCode: string }) => h.actionCode === 'SCHEDULE_OUTSIDE_SEASON_ACKNOWLEDGED',
    );
    expect(
      acknowledgements.map((h: { after: { itemId: string } }) => h.after.itemId).sort(),
    ).toEqual(outsideIds.sort());
    for (const h of acknowledgements)
      expect(h.after).toMatchObject({
        seasonRevision: changed.body.data.revision,
        startDate: '2026-08-17',
        reviewedBasisDigest: reviewed.currentBasisDigest,
      });
  }, 90000);

  it('recovers a lost successful response with the same intent after state/time advance, rejecting changed intent, expired duplicates and revoked current access', async () => {
    const f = await pending();
    const key = randomUUID();
    fixture.clock.set(new Date('2026-08-16T09:59:00Z'));
    const initialManager = await fixture.authenticate(f.manager.accountId);
    const approved = await fixture
      .apiRequest(initialManager, 'post', `${f.path}/approve`, f.input, key)
      .expect(200);
    const before = (
      await fixture.apiRequest(initialManager, 'get', `/seasons/${f.seasonId}/schedule`)
    ).body.data;
    fixture.clock.set(new Date('2026-08-16T10:00:00Z'));
    const currentManager = await fixture.authenticate(f.manager.accountId);
    const replay = await fixture
      .apiRequest(currentManager, 'post', `${f.path}/approve`, f.input, key)
      .expect(200);
    expect(replay.body.data).toEqual(approved.body.data);
    expect(
      (await fixture.apiRequest(currentManager, 'get', `/seasons/${f.seasonId}/schedule`)).body
        .data,
    ).toEqual(before);
    await fixture
      .apiRequest(
        currentManager,
        'post',
        `${f.path}/approve`,
        { ...f.input, reviewedContentDigest: 'a'.repeat(64) },
        key,
      )
      .expect(409);
    fixture.clock.set(new Date('2026-08-17T10:00:00Z'));
    const afterRetention = await fixture.authenticate(f.manager.accountId);
    await fixture.apiRequest(afterRetention, 'post', `${f.path}/approve`, f.input, key).expect(409);
    await fixture.database.client.seasonRoleAssignment.updateMany({
      where: { accountId: f.manager.accountId, seasonId: f.seasonId, roleCode: 'SEASON_MANAGER' },
      data: { revokedAt: await fixture.database.now() },
    });
    await fixture.apiRequest(afterRetention, 'post', `${f.path}/approve`, f.input, key).expect(403);
    const otherManager = await fixture.authenticate(fixture.staff.seasonManagerA);
    const history = (
      await fixture.apiRequest(otherManager, 'get', `${f.path}/history?pageSize=100`)
    ).body.data;
    expect(
      history.filter((h: { actionCode: string }) => h.actionCode === 'SCHEDULE_INITIAL_APPROVED'),
    ).toHaveLength(1);
    await fixture
      .apiRequest(otherManager, 'post', `${f.path}/approve`, f.input, randomUUID())
      .expect(409);
  }, 90000);

  it.each([
    ['match', 'BEFORE INSERT', '(SELECT count(*) FROM match WHERE season_id=NEW.season_id)>1'],
    [
      'match_schedule_revision',
      'BEFORE INSERT',
      '(SELECT count(*) FROM match_schedule_revision WHERE season_id=NEW.season_id)>1',
    ],
    ['schedule_case', 'BEFORE UPDATE', 'NEW.current_approved_version_id IS NOT NULL'],
    ['audit_record', 'BEFORE INSERT', "NEW.action_code='SCHEDULE_INITIAL_APPROVED'"],
    [
      'command_receipt',
      'BEFORE UPDATE',
      "NEW.action_code='SCHEDULE_INITIAL_APPROVED' AND NEW.outcome_state='COMPLETED'",
    ],
  ])(
    'rolls back every sporting/history/receipt effect when %s fails mid-approval, then permits same-key recovery',
    async (table, timing, predicate) => {
      const f = await pending();
      const key = randomUUID();
      const beforeItems = (await fixture.apiRequest(f.manager, 'get', `${f.path}/items`)).body.data;
      const beforeHistory = (await fixture.apiRequest(f.manager, 'get', `${f.path}/history`)).body
        .data;
      await fixture.database.client.$executeRawUnsafe(
        `CREATE FUNCTION phase4_approval_fault() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF ${predicate} THEN RAISE EXCEPTION 'Isolated approval fault'; END IF; RETURN NEW; END $$`,
      );
      try {
        await fixture.database.client.$executeRawUnsafe(
          `CREATE TRIGGER phase4_approval_fault ${timing} ON ${table} FOR EACH ROW EXECUTE FUNCTION phase4_approval_fault()`,
        );
        await fixture.apiRequest(f.manager, 'post', `${f.path}/approve`, f.input, key).expect(500);
        expect(
          (await fixture.apiRequest(f.manager, 'get', `/seasons/${f.seasonId}/schedule`)).body.data,
        ).toEqual([]);
        expect((await fixture.apiRequest(f.manager, 'get', f.path)).body.data).toMatchObject({
          state: 'PENDING',
          revision: f.input.expectedRevision,
          currentApprovedVersionId: null,
          officialSnapshot: null,
        });
        expect((await fixture.apiRequest(f.manager, 'get', `${f.path}/items`)).body.data).toEqual(
          beforeItems,
        );
        expect((await fixture.apiRequest(f.manager, 'get', `${f.path}/history`)).body.data).toEqual(
          beforeHistory,
        );
      } finally {
        await fixture.database.client.$executeRawUnsafe(
          `DROP TRIGGER IF EXISTS phase4_approval_fault ON ${table}`,
        );
        await fixture.database.client.$executeRawUnsafe('DROP FUNCTION phase4_approval_fault()');
      }
      await fixture.apiRequest(f.manager, 'post', `${f.path}/approve`, f.input, key).expect(200);
      expect(
        (await fixture.apiRequest(f.manager, 'get', `/seasons/${f.seasonId}/schedule`)).body.meta
          .total,
      ).toBe(12);
    },
    90000,
  );

  it('rechecks future kickoff after waiting on the Season lock and preserves the exact Pending version at equality', async () => {
    const f = await pending();
    fixture.clock.set(new Date('2026-08-16T09:59:00Z'));
    const manager = await fixture.authenticate(f.manager.accountId);
    let unlock!: () => void, locked!: () => void;
    const ready = new Promise<void>((resolve) => {
      locked = resolve;
    });
    const release = new Promise<void>((resolve) => {
      unlock = resolve;
    });
    const blocker = fixture.database.client.$transaction(
      async (db) => {
        await db.$queryRaw`SELECT id FROM season WHERE id=${f.seasonId}::uuid FOR UPDATE`;
        locked();
        await release;
      },
      { timeout: 15000 },
    );
    await ready;
    const approval = fixture
      .apiRequest(manager, 'post', `${f.path}/approve`, f.input, randomUUID())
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
      fixture.clock.set(new Date('2026-08-16T10:00:00Z'));
    } finally {
      unlock();
      await blocker;
    }
    expect((await approval).status).toBe(409);
    expect((await fixture.apiRequest(manager, 'get', f.path)).body.data).toMatchObject({
      state: 'PENDING',
      revision: f.input.expectedRevision,
      reviewedContentDigest: f.input.reviewedContentDigest,
      currentApprovedVersionId: null,
    });
    expect(
      (await fixture.apiRequest(manager, 'get', `/seasons/${f.seasonId}/schedule`)).body.data,
    ).toEqual([]);
  }, 90000);

  it('rejects initial approval by a valid independently delegated UC14 officer', async () => {
    const f = await pending();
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
    const proposal = (
      await fixture
        .apiRequest(f.manager, 'post', '/delegation-proposals', {
          seasonId: f.seasonId,
          recipientId,
          actionCode: 'APPROVE_SCHEDULE_ADJUSTMENT',
          startMode: 'IMMEDIATE',
          endsAt: '2026-08-11T10:00:00Z',
          reason: 'Kiểm thử phạm vi ủy quyền UC14',
        })
        .expect(201)
    ).body.data;
    const submitted = (
      await fixture
        .apiRequest(f.manager, 'post', `/delegation-proposals/${proposal.id}/submit`, {
          versionId: proposal.versionId,
          expectedRevision: proposal.revision,
        })
        .expect(200)
    ).body.data;
    const admin = await fixture.authenticate(fixture.staff.admin);
    await fixture
      .apiRequest(
        admin,
        'post',
        `/delegation-proposals/${proposal.id}/grant`,
        { versionId: submitted.versionId, expectedRevision: submitted.revision },
        randomUUID(),
      )
      .expect(201);
    const delegated = await fixture.authenticate(recipientId);
    expect(
      (await fixture.apiRequest(delegated, 'get', f.path)).body.data.capabilities.canApprove,
    ).toBe(false);
    await fixture
      .apiRequest(delegated, 'post', `${f.path}/validate`, {
        expectedRevision: f.input.expectedRevision,
      })
      .expect(200);
    await fixture
      .apiRequest(delegated, 'post', `${f.path}/approve`, f.input, randomUUID())
      .expect(403);
    expect((await fixture.apiRequest(f.manager, 'get', f.path)).body.data.state).toBe('PENDING');
  }, 90000);
});
