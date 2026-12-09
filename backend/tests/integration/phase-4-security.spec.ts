import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { SESSION_COOKIE } from '../../src/identity-access/csrf.service';
import { readPublicSeasonSchedule } from '../../src/scheduling/schedule-projection';
import { RegulationActivationService } from '../../src/season-regulations/regulation-activation.service';
import { prepareInitialSchedule } from '../fixtures/phase-4-initial-schedule';
import { setupPhase4SchedulingFixture } from '../fixtures/phase-4-scheduling';

type PublishedMatch = {
  id: string;
  revision: string;
  roundNumber: number;
  state: string;
  scheduleRevisionId: string;
  scheduledAt: string | null;
  stadium: { id: string; code: string; name: string };
};

const FORBIDDEN_DIAGNOSTIC_PATTERNS = [
  /\bSELECT\b.+\bFROM\b/i,
  /\bINSERT\s+INTO\b/i,
  /\bUPDATE\s+\w+\s+SET\b/i,
  /\bDELETE\s+FROM\b/i,
  /\bprisma\b/i,
  /\bpg_\w+/i,
  /\bDATABASE_URL\b/i,
  /node_modules/i,
  /\bat\s+\S+\s+\([^)]+:\d+:\d+\)/,
];

function expectNoDiagnosticLeak(payload: unknown) {
  const serialized = typeof payload === 'string' ? payload : JSON.stringify(payload);
  for (const pattern of FORBIDDEN_DIAGNOSTIC_PATTERNS) {
    expect(serialized).not.toMatch(pattern);
  }
}

describe('PHASE 4 real HTTP security, races, replay and protected audit (T034)', () => {
  const fixture = setupPhase4SchedulingFixture();
  type AuthActor = Awaited<ReturnType<typeof fixture.authenticate>>;

  async function grantSeasonRole(
    accountId: string,
    seasonId: string,
    roleCode: 'SCHEDULING_OFFICER' | 'SEASON_MANAGER',
  ) {
    const existing = await fixture.database.client.seasonRoleAssignment.findFirst({
      where: { accountId, seasonId, roleCode, revokedAt: null },
    });
    if (!existing) {
      await fixture.database.client.seasonRoleAssignment.create({
        data: {
          accountId,
          seasonId,
          roleCode,
          grantedBy: fixture.staff.admin,
          grantedAt: await fixture.database.now(),
        },
      });
    }
  }

  async function revokeSeasonRoles(
    accountId: string,
    seasonId: string,
    roleCode?: 'SCHEDULING_OFFICER' | 'SEASON_MANAGER',
  ) {
    await fixture.database.client.seasonRoleAssignment.updateMany({
      where: {
        accountId,
        seasonId,
        ...(roleCode ? { roleCode } : {}),
        revokedAt: null,
      },
      data: { revokedAt: await fixture.database.now() },
    });
  }

  async function revokeSessions(accountId?: string, reason = 'LOGOUT') {
    await fixture.database.client.session.updateMany({
      where: { ...(accountId ? { accountId } : {}), revokedAt: null },
      data: { revokedAt: await fixture.database.now(), revocationReason: reason },
    });
  }

  async function grantDelegatedUc14(
    seasonId: string,
    manager: AuthActor,
    recipientId: string,
    endsAt = '2026-08-12T10:00:00Z',
  ) {
    await grantSeasonRole(recipientId, seasonId, 'SCHEDULING_OFFICER');
    const draft = (
      await fixture
        .apiRequest(manager, 'post', '/delegation-proposals', {
          seasonId,
          recipientId,
          actionCode: 'APPROVE_SCHEDULE_ADJUSTMENT',
          startMode: 'IMMEDIATE',
          endsAt,
          reason: 'Ủy quyền duyệt điều chỉnh lịch cho kiểm thử bảo mật T034.',
        })
        .expect(201)
    ).body.data;
    const pending = (
      await fixture
        .apiRequest(manager, 'post', `/delegation-proposals/${draft.id}/submit`, {
          versionId: draft.versionId,
          expectedRevision: draft.revision,
        })
        .expect(200)
    ).body.data;
    const admin = await fixture.authenticate(fixture.staff.admin);
    const granted = (
      await fixture
        .apiRequest(
          admin,
          'post',
          `/delegation-proposals/${draft.id}/grant`,
          { versionId: pending.versionId, expectedRevision: pending.revision },
          randomUUID(),
        )
        .expect(201)
    ).body.data;
    const grantRow = await fixture.database.client.delegationGrant.findFirstOrThrow({
      where: {
        recipientId,
        seasonId,
        actionCode: 'APPROVE_SCHEDULE_ADJUSTMENT',
        revokedAt: null,
      },
      orderBy: { grantedAt: 'desc' },
    });
    return {
      delegationId: (granted.relatedId as string | undefined) ?? grantRow.id,
      actor: await fixture.authenticate(recipientId),
    };
  }

  async function submitInitial(f: Awaited<ReturnType<typeof prepareInitialSchedule>>) {
    await fixture
      .apiRequest(f.officer, 'post', `${f.path}/submit`, { expectedRevision: f.revision })
      .expect(200);
    const review = (await fixture.apiRequest(f.manager, 'get', f.path).expect(200)).body.data;
    return {
      review,
      approveBody: {
        expectedRevision: review.revision as string,
        submittedVersionId: f.id,
        reviewedContentDigest: review.reviewedContentDigest as string,
        reviewedBasisDigest: review.currentBasisDigest as string,
        acknowledgedOutsideSeasonItemIds: [] as string[],
      },
    };
  }

  async function publishInitial(clubCount = 4) {
    const f = await prepareInitialSchedule(fixture, clubCount);
    const submitted = await submitInitial(f);
    const approvalKey = randomUUID();
    const approved = await fixture
      .apiRequest(f.manager, 'post', `${f.path}/approve`, submitted.approveBody, approvalKey)
      .expect(200);
    const matches = (
      await fixture
        .apiRequest(f.officer, 'get', `/seasons/${f.seasonId}/schedule?pageSize=100`)
        .expect(200)
    ).body.data as PublishedMatch[];
    return {
      ...f,
      approvalKey,
      approveBody: submitted.approveBody,
      approved: approved.body.data,
      matches,
    };
  }

  async function submitAdjustment(
    f: { seasonId: string; officer: AuthActor; manager: AuthActor },
    match: PublishedMatch,
    overrides: Partial<{
      reason: string;
      supportingBasis: string | null;
      proposedAt: string;
      proposedStadiumId: string;
    }> = {},
  ) {
    const created = (
      await fixture
        .apiRequest(f.officer, 'post', `/seasons/${f.seasonId}/schedule-adjustment-requests`, {
          action: 'ALLOCATE',
          reason: overrides.reason ?? 'Điều chỉnh giờ thi đấu phục vụ kiểm thử bảo mật.',
          supportingBasis: overrides.supportingBasis ?? 'Công văn đề nghị điều chỉnh T034.',
          items: [
            {
              matchId: match.id,
              expectedMatchRevision: match.revision,
              expectedScheduleRevisionId: match.scheduleRevisionId,
              proposedAt: overrides.proposedAt ?? '2026-09-10T10:00:00.000Z',
              proposedStadiumId: overrides.proposedStadiumId ?? match.stadium.id,
            },
          ],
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
      id: created.id as string,
      versionId: created.relatedId as string,
      path,
      review,
      approveBody: {
        submittedVersionId: review.id as string,
        expectedRevision: review.revision as string,
        reviewedContentDigest: review.reviewedContentDigest as string,
        reviewedBasisDigest: review.currentBasisDigest as string,
        acknowledgedOutsideSeasonItemIds: [] as string[],
        noPlayEvidence: [] as { matchId: string; summary: string; reference?: string }[],
      },
    };
  }

  it.each([
    ['missing session (anonymous)', 'anonymous', 401],
    ['revoked session', 'revoked-session', 401],
    ['expired session', 'expired-session', 401],
    ['missing Origin header', 'missing-origin', 403],
    ['forged foreign Origin header', 'forged-origin', 403],
    ['missing X-CSRF-Token header', 'missing-csrf', 403],
    ['wrong X-CSRF-Token header', 'wrong-csrf', 403],
    ['administrator without seasonal role', 'admin-no-role', 403],
    ['registration officer (wrong seasonal role)', 'wrong-role', 403],
    ['other-season scheduling officer', 'other-season', 403],
    ['season manager without scheduling officer preparation role', 'manager-prepare', 403],
  ] as const)(
    'rejects unauthorized initial schedule creation: %s',
    async (_label, scenario, expectedStatus) => {
      const season = await fixture.prepareSeason(4);
      const selectedClubIds = season.participations.map((p) => p.clubId);

      let actor: AuthActor | null = null;
      if (scenario === 'admin-no-role') {
        actor = await fixture.authenticate(fixture.staff.admin);
      } else if (scenario === 'wrong-role') {
        actor = await fixture.authenticate(fixture.staff.registrationOfficerA);
      } else if (scenario === 'other-season') {
        await fixture.database.client.seasonRoleAssignment.create({
          data: {
            accountId: fixture.staff.registrationOfficerB,
            seasonId: fixture.seasons[1].id,
            roleCode: 'SCHEDULING_OFFICER',
            grantedBy: fixture.staff.admin,
            grantedAt: await fixture.database.now(),
          },
        });
        actor = await fixture.authenticate(fixture.staff.registrationOfficerB);
      } else if (scenario === 'manager-prepare') {
        actor = await fixture.authenticate(fixture.staff.seasonManagerB);
      } else if (scenario !== 'anonymous') {
        actor = await fixture.authenticate(fixture.staff.stadiumMasterGrantee);
      }

      if (scenario === 'revoked-session') {
        await revokeSessions();
      }
      if (scenario === 'expired-session') {
        const stale = new Date((await fixture.database.now()).getTime() - 1_900_000);
        await fixture.database.client.session.updateMany({
          data: {
            createdAt: stale,
            lastActivityAt: stale,
            absoluteExpiresAt: new Date(stale.getTime() + 28_800_000),
          },
        });
      }

      const req = request(fixture.app.getHttpServer()).post(
        `/api/v1/seasons/${season.seasonId}/schedule-versions`,
      );
      if (actor) req.set('Cookie', `${SESSION_COOKIE}=${actor.token}`);
      if (scenario !== 'missing-origin') {
        req.set(
          'Origin',
          scenario === 'forged-origin' ? 'https://attacker.invalid' : fixture.origin,
        );
      }
      if (scenario !== 'missing-csrf' && actor) {
        req.set('X-CSRF-Token', scenario === 'wrong-csrf' ? 'forged-csrf-token' : actor.csrfToken);
      }

      const res = await req.send({ selectedClubIds }).expect(expectedStatus);
      expectNoDiagnosticLeak(res.body);
      expect(await fixture.database.client.scheduleVersion.count()).toBe(0);
      expect(
        await fixture.database.client.auditRecord.count({
          where: { actionCode: 'SCHEDULE_VERSION_CREATED' },
        }),
      ).toBe(0);
    },
  );

  it('enforces Origin/CSRF on read-only POST /validate and blocks nondelegable/self-editor approvals', async () => {
    const f = await prepareInitialSchedule(fixture, 4);

    // Forged Origin on POST /validate must fail with 403
    const forgedValidate = await request(fixture.app.getHttpServer())
      .post(`/api/v1${f.path}/validate`)
      .set('Cookie', `${SESSION_COOKIE}=${f.officer.token}`)
      .set('Origin', 'https://forged.invalid')
      .set('X-CSRF-Token', f.officer.csrfToken)
      .send({ expectedRevision: f.revision })
      .expect(403);
    expectNoDiagnosticLeak(forgedValidate.body);

    // Wrong CSRF on POST /validate must fail with 403
    const badCsrfValidate = await request(fixture.app.getHttpServer())
      .post(`/api/v1${f.path}/validate`)
      .set('Cookie', `${SESSION_COOKIE}=${f.officer.token}`)
      .set('Origin', fixture.origin)
      .set('X-CSRF-Token', 'bad-csrf')
      .send({ expectedRevision: f.revision })
      .expect(403);
    expectNoDiagnosticLeak(badCsrfValidate.body);

    const submitted = await submitInitial(f);

    // Case 12: Delegated UC14 officer cannot approve initial schedule (nondelegable authority)
    const delegated = await grantDelegatedUc14(
      f.seasonId,
      f.manager,
      fixture.staff.registrationOfficerB,
    );
    const delInitialRes = await fixture
      .apiRequest(delegated.actor, 'post', `${f.path}/approve`, submitted.approveBody, randomUUID())
      .expect(403);
    expectNoDiagnosticLeak(delInitialRes.body);

    // Case 13: Self-approving preparer/editor even if granted SEASON_MANAGER is excluded
    await grantSeasonRole(f.officer.accountId, f.seasonId, 'SEASON_MANAGER');
    const selfApproveRes = await fixture
      .apiRequest(f.officer, 'post', `${f.path}/approve`, submitted.approveBody, randomUUID())
      .expect(403);
    expectNoDiagnosticLeak(selfApproveRes.body);

    // Zero official matches created after all unauthorized approval attempts
    expect(await fixture.database.client.match.count()).toBe(0);
  });

  it('rejects session, role-grant, and Closed-season races at the final initial approval decision point', async () => {
    const f = await prepareInitialSchedule(fixture, 4);
    const submitted = await submitInitial(f);

    // Race 1: Session revoked after review read, before approve
    await revokeSessions(f.manager.accountId, 'ADMIN_REVOKED');
    const revokedSessionRes = await fixture
      .apiRequest(f.manager, 'post', `${f.path}/approve`, submitted.approveBody, randomUUID())
      .expect(401);
    expectNoDiagnosticLeak(revokedSessionRes.body);
    expect(await fixture.database.client.match.count()).toBe(0);

    // Re-authenticate manager, then race 2: SEASON_MANAGER role ended before approve
    const managerFresh = await fixture.authenticate(f.manager.accountId);
    await revokeSeasonRoles(f.manager.accountId, f.seasonId, 'SEASON_MANAGER');
    const revokedRoleRes = await fixture
      .apiRequest(managerFresh, 'post', `${f.path}/approve`, submitted.approveBody, randomUUID())
      .expect(403);
    expectNoDiagnosticLeak(revokedRoleRes.body);
    expect(await fixture.database.client.match.count()).toBe(0);

    // Race 3: Season transitions to CLOSED before approve
    await grantSeasonRole(f.manager.accountId, f.seasonId, 'SEASON_MANAGER');
    await fixture.database.client.season.update({
      where: { id: f.seasonId },
      data: { state: 'CLOSED' },
    });
    const closedSeasonRes = await fixture
      .apiRequest(managerFresh, 'post', `${f.path}/approve`, submitted.approveBody, randomUUID())
      .expect(409);
    expectNoDiagnosticLeak(closedSeasonRes.body);
    expect(await fixture.database.client.match.count()).toBe(0);
  });

  it.each([
    ['in-flight session revocation -> 401 and zero official matches', 'session-revoked', 401, 0],
    [
      'in-flight SEASON_MANAGER role revocation -> 403 and zero official matches',
      'role-revoked',
      403,
      0,
    ],
    ['in-flight season closure -> 409 and zero official matches', 'season-closed', 409, 0],
    [
      'control case without intervening change -> 200 and 12 official matches',
      'control-success',
      200,
      12,
    ],
  ] as const)(
    'deterministically handles paused initial approval: %s',
    async (_label, scenario, expectedStatus, expectedMatches) => {
      const f = await prepareInitialSchedule(fixture, 4);
      const submitted = await submitInitial(f);
      let unlock!: () => void;
      let locked!: () => void;
      const ready = new Promise<void>((resolve) => {
        locked = resolve;
      });
      const release = new Promise<void>((resolve) => {
        unlock = resolve;
      });
      const now = await fixture.database.now();
      const blocker = fixture.database.client.$transaction(
        async (db) => {
          await db.$queryRaw`SELECT id FROM season WHERE id=${f.seasonId}::uuid FOR UPDATE`;
          locked();
          await release;
          if (scenario === 'session-revoked') {
            await db.session.updateMany({
              where: { accountId: f.manager.accountId, revokedAt: null },
              data: { revokedAt: now, revocationReason: 'IN_FLIGHT_REVOKED' },
            });
          } else if (scenario === 'role-revoked') {
            await db.seasonRoleAssignment.updateMany({
              where: {
                accountId: f.manager.accountId,
                seasonId: f.seasonId,
                roleCode: 'SEASON_MANAGER',
                revokedAt: null,
              },
              data: { revokedAt: now },
            });
          } else if (scenario === 'season-closed') {
            await db.season.update({
              where: { id: f.seasonId },
              data: { state: 'CLOSED' },
            });
          }
        },
        { timeout: 15_000 },
      );
      await ready;
      const approval = fixture
        .apiRequest(f.manager, 'post', `${f.path}/approve`, submitted.approveBody, randomUUID())
        .then((r) => r);
      try {
        let waiting = false;
        const deadline = Date.now() + 5_000;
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
      } finally {
        unlock();
        await blocker;
      }
      const res = await approval;
      expect(res.status).toBe(expectedStatus);
      if (expectedStatus !== 200) expectNoDiagnosticLeak(res.body);
      expect(await fixture.database.client.match.count({ where: { seasonId: f.seasonId } })).toBe(
        expectedMatches,
      );
    },
    30_000,
  );

  it('rejects UC14 delegation expiry occurring DURING post-basis approval validation, while succeeding without clock advance', async () => {
    const f = await publishInitial(4);
    const match = f.matches[0];
    const adj = await submitAdjustment(f, match);
    const expirableEnd = new Date(
      (await fixture.clock.now()).getTime() + 10 * 60_000,
    ).toISOString();
    const delegated = await grantDelegatedUc14(
      f.seasonId,
      f.manager,
      fixture.staff.registrationOfficerB,
      expirableEnd,
    );

    // Pause during requireResolvedBasis (after first recheckAuthority, right before post-basis recheck)
    // and advance clock to endsAt so the post-basis authority recheck must reject with 403.
    const original = RegulationActivationService.prototype.requireResolvedBasis;
    let calls = 0;
    const spy = jest
      .spyOn(RegulationActivationService.prototype, 'requireResolvedBasis')
      .mockImplementation(async function (this: RegulationActivationService, ...args) {
        calls++;
        const result = await original.apply(this, args);
        if (calls === 1) {
          fixture.clock.set(new Date(Date.parse(expirableEnd)));
        }
        return result;
      });
    try {
      // Crossing endsAt during an active session triggers D080 delegation-boundary invalidation
      // inside the post-basis context.recheckAuthority() -> 401 PERMISSION_CHANGED before any write.
      const expiredDuringVal = await fixture
        .apiRequest(delegated.actor, 'post', `${adj.path}/approve`, adj.approveBody, randomUUID())
        .expect(401);
      expect(expiredDuringVal.body.error.code).toBe('PERMISSION_CHANGED');
      expectNoDiagnosticLeak(expiredDuringVal.body);
      expect(calls).toBe(1);
    } finally {
      spy.mockRestore();
    }

    const matchAfterReject = await fixture.database.client.match.findUniqueOrThrow({
      where: { id: match.id },
    });
    expect(String(matchAfterReject.revision)).toBe(match.revision);

    // Control case: same independent delegated reviewer without clock advance approves with 200
    fixture.clock.set(new Date(Date.parse(expirableEnd) - 5 * 60_000));
    const delegatedControl = await fixture.authenticate(fixture.staff.registrationOfficerB);
    await fixture
      .apiRequest(delegatedControl, 'post', `${adj.path}/approve`, adj.approveBody, randomUUID())
      .expect(200);
    const matchAfterApprove = await fixture.database.client.match.findUniqueOrThrow({
      where: { id: match.id },
    });
    expect(Number(matchAfterApprove.revision)).toBeGreaterThan(Number(match.revision));
  });

  it('redacts unexpected 500 database fault diagnostics, rolls back completely, and succeeds on same-key retry', async () => {
    const f = await prepareInitialSchedule(fixture, 4);
    const submitted = await submitInitial(f);
    const key = randomUUID();
    const injectedSecret = 'INJECTED_SQL_SECRET_9941: SELECT * FROM pg_shadow';

    await fixture.database.client.$executeRawUnsafe(
      `CREATE FUNCTION phase4_security_fault() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION '${injectedSecret}'; END $$`,
    );
    try {
      await fixture.database.client.$executeRawUnsafe(
        `CREATE TRIGGER phase4_security_fault BEFORE INSERT ON match FOR EACH ROW EXECUTE FUNCTION phase4_security_fault()`,
      );
      const failed = await fixture
        .apiRequest(f.manager, 'post', `${f.path}/approve`, submitted.approveBody, key)
        .expect(500);
      expectNoDiagnosticLeak(failed.body);
      expect(JSON.stringify(failed.body)).not.toContain('INJECTED_SQL_SECRET_9941');
      expect(await fixture.database.client.match.count()).toBe(0);
      expect(
        (await fixture.apiRequest(f.manager, 'get', f.path).expect(200)).body.data,
      ).toMatchObject({
        state: 'PENDING',
        revision: submitted.approveBody.expectedRevision,
      });
    } finally {
      await fixture.database.client.$executeRawUnsafe(
        `DROP TRIGGER IF EXISTS phase4_security_fault ON match`,
      );
      await fixture.database.client.$executeRawUnsafe(
        `DROP FUNCTION IF EXISTS phase4_security_fault()`,
      );
    }

    // Exact same Idempotency-Key succeeds cleanly after fault clears
    await fixture
      .apiRequest(f.manager, 'post', `${f.path}/approve`, submitted.approveBody, key)
      .expect(200);
    expect(await fixture.database.client.match.count()).toBe(12);
  });

  it('rejects delegation-revocation, inherited-editor, and Closed-season races on UC14 adjustments', async () => {
    const f = await publishInitial(4);
    const match = f.matches[0];
    const adj = await submitAdjustment(f, match);

    // Race 1: Delegated UC14 approval revoked after review read, before approve
    const delegated = await grantDelegatedUc14(
      f.seasonId,
      f.manager,
      fixture.staff.registrationOfficerB,
    );
    await fixture.apiRequest(delegated.actor, 'get', adj.path).expect(200);
    await fixture.database.client.delegationGrant.update({
      where: { id: delegated.delegationId },
      data: { revokedAt: await fixture.database.now(), reason: 'Revoked before approve' },
    });
    const revokedDelRes = await fixture
      .apiRequest(delegated.actor, 'post', `${adj.path}/approve`, adj.approveBody, randomUUID())
      .expect(403);
    expectNoDiagnosticLeak(revokedDelRes.body);

    // Race 1b: Delegated UC14 expiry (endsAt elapsed via clock advance between review and approve)
    const expirableEnd = new Date(
      (await fixture.clock.now()).getTime() + 10 * 60_000,
    ).toISOString();
    const expirableDel = await grantDelegatedUc14(
      f.seasonId,
      f.manager,
      fixture.staff.registrationOfficerB,
      expirableEnd,
    );
    await fixture.apiRequest(expirableDel.actor, 'get', adj.path).expect(200);
    fixture.clock.set(new Date(Date.parse(expirableEnd) + 60_000));
    const expiredDelFreshSession = await fixture.authenticate(fixture.staff.registrationOfficerB);
    const expiredDelRes = await fixture
      .apiRequest(
        expiredDelFreshSession,
        'post',
        `${adj.path}/approve`,
        adj.approveBody,
        randomUUID(),
      )
      .expect(403);
    expectNoDiagnosticLeak(expiredDelRes.body);
    const managerAfterExpiry = await fixture.authenticate(f.manager.accountId);

    // Race 2: Inherited predecessor editor cannot approve successor UC14 version even with valid delegation
    const returned = (
      await fixture
        .apiRequest(managerAfterExpiry, 'post', `${adj.path}/return`, {
          submittedVersionId: adj.versionId,
          expectedRevision: adj.review.revision,
          reason: 'Yêu cầu bổ sung trước khi kiểm tra kế thừa biên soạn.',
        })
        .expect(200)
    ).body.data;
    const secondOfficerId = fixture.staff.registrationOfficerB;
    const secondOfficer = await fixture.authenticate(secondOfficerId);
    const successor = (
      await fixture
        .apiRequest(secondOfficer, 'post', `${adj.path}/versions`, {
          predecessorVersionId: adj.versionId,
          expectedRevision: returned.revision,
          action: 'ALLOCATE',
          reason: 'Phiên bản kế thừa cho kiểm tra loại trừ biên soạn.',
          supportingBasis: 'Công văn kế thừa.',
          items: [
            {
              matchId: match.id,
              expectedMatchRevision: match.revision,
              expectedScheduleRevisionId: match.scheduleRevisionId,
              proposedAt: '2026-09-12T10:00:00.000Z',
              proposedStadiumId: match.stadium.id,
            },
          ],
        })
        .expect(201)
    ).body.data;
    await fixture
      .apiRequest(secondOfficer, 'post', `${adj.path}/submit`, {
        versionId: successor.relatedId,
        expectedRevision: successor.revision,
      })
      .expect(200);
    const succReview = (await fixture.apiRequest(managerAfterExpiry, 'get', adj.path).expect(200))
      .body.data.version;
    const succApproveBody = {
      submittedVersionId: succReview.id as string,
      expectedRevision: succReview.revision as string,
      reviewedContentDigest: succReview.reviewedContentDigest as string,
      reviewedBasisDigest: succReview.currentBasisDigest as string,
      acknowledgedOutsideSeasonItemIds: [] as string[],
      noPlayEvidence: [] as { matchId: string; summary: string; reference?: string }[],
    };
    // Original v1 author (f.officer) is granted SEASON_MANAGER -> still excluded as inherited editor
    await grantSeasonRole(f.officer.accountId, f.seasonId, 'SEASON_MANAGER');
    const officerAfterExpiry = await fixture.authenticate(f.officer.accountId);
    const inheritedEditorRes = await fixture
      .apiRequest(officerAfterExpiry, 'post', `${adj.path}/approve`, succApproveBody, randomUUID())
      .expect(403);
    expectNoDiagnosticLeak(inheritedEditorRes.body);

    // Race 3: Season closed before UC14 approval
    await fixture.database.client.season.update({
      where: { id: f.seasonId },
      data: { state: 'CLOSED' },
    });
    const closedAdjRes = await fixture
      .apiRequest(managerAfterExpiry, 'post', `${adj.path}/approve`, succApproveBody, randomUUID())
      .expect(409);
    expectNoDiagnosticLeak(closedAdjRes.body);

    // Match revision remained unchanged across all rejected attempts
    const matchAfter = await fixture.database.client.match.findUniqueOrThrow({
      where: { id: match.id },
    });
    expect(String(matchAfter.revision)).toBe(match.revision);
  });

  it('enforces current access BEFORE 24-hour Idempotency-Key replay and rejects changed-intent key reuse', async () => {
    const f = await publishInitial(4);

    // 1. Authorized same-key replay succeeds with identical cached receipt even after version is APPROVED
    const replayOk = await fixture
      .apiRequest(f.manager, 'post', `${f.path}/approve`, f.approveBody, f.approvalKey)
      .expect(200);
    expect(replayOk.body.data).toEqual(f.approved);

    // 2. Changed intent with same key -> 409 IDEMPOTENCY_KEY_REUSED
    const changedIntent = await fixture
      .apiRequest(
        f.manager,
        'post',
        `${f.path}/approve`,
        { ...f.approveBody, acknowledgedOutsideSeasonItemIds: [randomUUID()] },
        f.approvalKey,
      )
      .expect(409);
    expect(changedIntent.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED');
    expectNoDiagnosticLeak(changedIntent.body);

    // 3. Revoke manager's SEASON_MANAGER role -> same-key replay MUST fail with 403 (never return cached 200)
    await revokeSeasonRoles(f.manager.accountId, f.seasonId, 'SEASON_MANAGER');
    const replayAfterRoleLoss = await fixture
      .apiRequest(f.manager, 'post', `${f.path}/approve`, f.approveBody, f.approvalKey)
      .expect(403);
    expectNoDiagnosticLeak(replayAfterRoleLoss.body);

    // Restore role, revoke session -> same-key replay MUST fail with 401
    await grantSeasonRole(f.manager.accountId, f.seasonId, 'SEASON_MANAGER');
    await revokeSessions(f.manager.accountId, 'LOGOUT');
    const replayAfterSessionLoss = await fixture
      .apiRequest(f.manager, 'post', `${f.path}/approve`, f.approveBody, f.approvalKey)
      .expect(401);
    expectNoDiagnosticLeak(replayAfterSessionLoss.body);

    // 4. Delegated UC14 approval replay blocked after delegation revocation
    const managerFresh = await fixture.authenticate(f.manager.accountId);
    const delegated = await grantDelegatedUc14(
      f.seasonId,
      managerFresh,
      fixture.staff.registrationOfficerB,
    );
    const adj = await submitAdjustment({ ...f, manager: managerFresh }, f.matches[0]);
    const uc14Key = randomUUID();
    const uc14First = await fixture
      .apiRequest(delegated.actor, 'post', `${adj.path}/approve`, adj.approveBody, uc14Key)
      .expect(200);
    const uc14ReplayOk = await fixture
      .apiRequest(delegated.actor, 'post', `${adj.path}/approve`, adj.approveBody, uc14Key)
      .expect(200);
    expect(uc14ReplayOk.body.data).toEqual(uc14First.body.data);

    await fixture.database.client.delegationGrant.update({
      where: { id: delegated.delegationId },
      data: { revokedAt: await fixture.database.now(), reason: 'Delegation ended' },
    });
    const uc14ReplayRevoked = await fixture
      .apiRequest(delegated.actor, 'post', `${adj.path}/approve`, adj.approveBody, uc14Key)
      .expect(403);
    expectNoDiagnosticLeak(uc14ReplayRevoked.body);
  });

  it('prevents SQL/markup execution, unknown-field injection, diagnostic disclosure, and protects audit/history boundaries', async () => {
    const f = await publishInitial(4);
    const match = f.matches[0];
    const literalAttackText = `' OR 1=1 -- <script>alert("xss")</script> %_ Đấu bù`;

    // 1. Literal SQL/markup text persists safely without execution
    const adj = await submitAdjustment(f, match, {
      reason: literalAttackText,
      supportingBasis: literalAttackText,
    });
    const detail = (await fixture.apiRequest(f.manager, 'get', adj.path).expect(200)).body.data;
    expect(detail.version.reason).toBe(literalAttackText);
    expect(detail.version.supportingBasis).toBe(literalAttackText);

    // 2. Malformed UUIDs and each prohibited client field tested separately from a valid base payload
    const validBaseChangeBody = {
      action: 'ALLOCATE',
      reason: 'Thử chèn trường cấm tách riêng',
      items: [
        {
          matchId: match.id,
          expectedMatchRevision: match.revision,
          expectedScheduleRevisionId: match.scheduleRevisionId,
          proposedAt: '2026-09-15T10:00:00.000Z',
          proposedStadiumId: match.stadium.id,
        },
      ],
    };
    for (const bad of [
      await fixture.apiRequest(f.officer, 'get', '/schedule-versions/not-a-uuid').expect(400),
      await fixture
        .apiRequest(f.officer, 'get', `/seasons/${f.seasonId}/schedule?unknownFilter=1`)
        .expect(400),
      await fixture
        .apiRequest(f.officer, 'post', `/seasons/${f.seasonId}/schedule-adjustment-requests`, {
          ...validBaseChangeBody,
          state: 'APPROVED',
        })
        .expect(400),
      await fixture
        .apiRequest(f.officer, 'post', `/seasons/${f.seasonId}/schedule-adjustment-requests`, {
          ...validBaseChangeBody,
          preparedBy: f.manager.accountId,
        })
        .expect(400),
    ]) {
      expectNoDiagnosticLeak(bad.body);
    }
    // Control: the exact base payload without prohibited fields succeeds (201)
    await fixture
      .apiRequest(
        f.officer,
        'post',
        `/seasons/${f.seasonId}/schedule-adjustment-requests`,
        validBaseChangeBody,
      )
      .expect(201);

    // 3. Approve adjustment with private overdue noPlayEvidence -> retained for authorized readers, private from outsiders & public projection
    const kickoffTime = new Date(match.scheduledAt!);
    const checkedAt = new Date(kickoffTime.getTime() + 15 * 60_000);
    fixture.clock.set(checkedAt);
    const managerAfterClock = await fixture.authenticate(f.manager.accountId);
    const officerAfterClock = await fixture.authenticate(f.officer.accountId);
    const secretEvidenceSummary = 'Biên bản mật T034: sân ngập nước trước giờ bóng lăn.';
    const secretEvidenceRef = 'SECRET-REF-T034-9981';
    await fixture
      .apiRequest(
        managerAfterClock,
        'post',
        `${adj.path}/approve`,
        {
          ...adj.approveBody,
          noPlayEvidence: [
            {
              matchId: match.id,
              summary: secretEvidenceSummary,
              reference: secretEvidenceRef,
            },
          ],
        },
        randomUUID(),
      )
      .expect(200);

    // Authorized officer read confirms immutable noPlayEvidence retention in protected history
    const authorizedAdjHistory = (
      await fixture
        .apiRequest(officerAfterClock, 'get', `${adj.path}/history?pageSize=20`)
        .expect(200)
    ).body.data as {
      actionCode: string;
      allocations?: { matchId: string; noPlayEvidence: unknown }[];
    }[];
    const approvedHistoryEntry = authorizedAdjHistory.find(
      (e) => e.actionCode === 'SCHEDULE_CHANGE_APPROVED',
    );
    const allocation = approvedHistoryEntry?.allocations?.find((item) => item.matchId === match.id);
    expect(allocation?.noPlayEvidence).toEqual({
      summary: secretEvidenceSummary,
      reference: secretEvidenceRef,
      approverId: managerAfterClock.accountId,
      checkedAt: checkedAt.toISOString(),
    });

    // Public projection MUST include the adjusted match with updated scheduledAt, and never leak internal/evidence fields
    const publicSchedule = await readPublicSeasonSchedule(fixture.database.client, f.seasonId);
    const publicAdjustedMatch = publicSchedule.find((m) => m.id === match.id);
    expect(publicAdjustedMatch).toBeDefined();
    expect(publicAdjustedMatch!.scheduledAt).toBe('2026-09-10T10:00:00.000Z');
    const serializedPublic = JSON.stringify(publicSchedule);
    expect(serializedPublic).not.toContain(literalAttackText);
    expect(serializedPublic).not.toContain(secretEvidenceSummary);
    expect(serializedPublic).not.toContain(secretEvidenceRef);

    // 4. Protected global /audit and object-scoped /history boundaries
    const admin = await fixture.authenticate(fixture.staff.admin);
    const regOfficer = await fixture.authenticate(fixture.staff.registrationOfficerA);

    // Non-admin scheduling staff cannot read global /api/v1/audit-logs
    await fixture.apiRequest(officerAfterClock, 'get', '/audit-logs').expect(403);
    await fixture.apiRequest(managerAfterClock, 'get', '/audit-logs').expect(403);

    // Admin can read global /api/v1/audit-logs with scheduling actions, without private decision evidence leakage
    const adminAudit = await fixture
      .apiRequest(admin, 'get', '/audit-logs?actionCode=SCHEDULE_CHANGE_APPROVED&pageSize=20')
      .expect(200);
    expect(adminAudit.body.data.items.length).toBeGreaterThanOrEqual(1);
    expect(JSON.stringify(adminAudit.body.data.items)).not.toContain(secretEvidenceSummary);
    expect(JSON.stringify(adminAudit.body.data.items)).not.toContain(secretEvidenceRef);

    // Admin without seasonal role & unrelated registration officer cannot discover object history (404)
    for (const outsider of [admin, regOfficer]) {
      const verHist = await fixture.apiRequest(outsider, 'get', `${f.path}/history`).expect(404);
      expectNoDiagnosticLeak(verHist.body);
      const adjHist = await fixture.apiRequest(outsider, 'get', `${adj.path}/history`).expect(404);
      expectNoDiagnosticLeak(adjHist.body);
    }

    // Anonymous cannot read history (401)
    await request(fixture.app.getHttpServer()).get(`/api/v1${f.path}/history`).expect(401);
    await request(fixture.app.getHttpServer()).get(`/api/v1${adj.path}/history`).expect(401);

    // Audit logs and schedule histories are strictly read-only (no write/delete endpoints)
    for (const [method, path] of [
      ['post', '/audit-logs'],
      ['delete', '/audit-logs'],
      ['post', `${f.path}/history`],
      ['delete', `${f.path}/history`],
      ['post', `${adj.path}/history`],
      ['delete', `${adj.path}/history`],
    ] as const) {
      const client = request(fixture.app.getHttpServer());
      const req =
        method === 'post' ? client.post(`/api/v1${path}`) : client.delete(`/api/v1${path}`);
      const writeRes = await req
        .set('Cookie', `${SESSION_COOKIE}=${admin.token}`)
        .set('Origin', fixture.origin)
        .set('X-CSRF-Token', admin.csrfToken)
        .send({ reason: 'attempt-mutate-audit' });
      expect([404, 405]).toContain(writeRes.status);
      expectNoDiagnosticLeak(writeRes.body);
    }

    // Responsible officer CAN read history, then loses access immediately when seasonal role is revoked
    await fixture.apiRequest(officerAfterClock, 'get', `${f.path}/history`).expect(200);
    await fixture.apiRequest(officerAfterClock, 'get', `${adj.path}/history`).expect(200);
    await revokeSeasonRoles(f.officer.accountId, f.seasonId);
    await fixture.apiRequest(officerAfterClock, 'get', `${f.path}/history`).expect(404);
    await fixture.apiRequest(officerAfterClock, 'get', `${adj.path}/history`).expect(404);
  });
});
