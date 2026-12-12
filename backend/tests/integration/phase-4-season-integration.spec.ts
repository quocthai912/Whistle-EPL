import { randomUUID } from 'node:crypto';
import { setupPhase4SchedulingFixture } from '../fixtures/phase-4-scheduling';
import { prepareInitialSchedule } from '../fixtures/phase-4-initial-schedule';
import { SeasonDependenciesService } from '../../src/season-regulations/season-dependencies.service';
import { phase3Workflows } from '../fixtures/phase-3-workflows';
import { RegulationJobsService } from '../../src/season-regulations/regulation-jobs.service';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../src/app.module';
import { DatabaseService } from '../../src/platform/database.service';
import { LocalMediaStore } from '../../src/media/local-media.store';
import { SafeValidationPipe } from '../../src/platform/validation.pipe';
import { SafeErrorFilter } from '../../src/platform/error.filter';
import { ResponseEnvelopeInterceptor } from '../../src/platform/response-envelope.interceptor';
import { SESSION_COOKIE } from '../../src/identity-access/csrf.service';
import { assertIsolatedTarget } from '../fixtures/isolated-target.guard';

describe('PHASE 4 real ScheduleFreeze and Season integration', () => {
  const fixture = setupPhase4SchedulingFixture();
  let readerApp: INestApplication | undefined;
  let readerDatabase: DatabaseService | undefined;
  afterEach(async () => {
    await readerApp?.close();
    await readerDatabase?.close();
    readerApp = undefined;
    readerDatabase = undefined;
  });
  async function freeze(seasonId: string, candidateVersionId: string) {
    const dependencies = fixture.app.get(SeasonDependenciesService);
    const input = { seasonId, candidateVersionId };
    return fixture.database.write(
      [],
      async () => {},
      (context) => dependencies.read('scheduleFreeze', context, input),
      async (db) => [...(await dependencies.discover('scheduleFreeze', db, input)).locks],
    );
  }
  it('reports real unfrozen Draft/Pending facts and freezes exact structure and all three planning parameters only with full publication', async () => {
    const f = await prepareInitialSchedule(fixture);
    const empty = {
      status: 'KNOWN',
      facts: {
        initialApprovalVersionId: null,
        frozenAt: null,
        structure: null,
        planning: null,
        affectedScheduleVersionIds: [],
      },
    };
    expect(await freeze(f.seasonId, f.regulationVersionId)).toMatchObject(empty);
    await fixture
      .apiRequest(f.officer, 'post', `${f.path}/submit`, { expectedRevision: f.revision })
      .expect(200);
    expect(await freeze(f.seasonId, f.regulationVersionId)).toMatchObject(empty);
    const detail = (await fixture.apiRequest(f.manager, 'get', f.path)).body.data;
    await fixture
      .apiRequest(
        f.manager,
        'post',
        `${f.path}/approve`,
        {
          expectedRevision: detail.revision,
          submittedVersionId: f.id,
          reviewedContentDigest: detail.reviewedContentDigest,
          reviewedBasisDigest: detail.currentBasisDigest,
          acknowledgedOutsideSeasonItemIds: [],
        },
        randomUUID(),
      )
      .expect(200);
    expect(await freeze(f.seasonId, f.regulationVersionId)).toMatchObject({
      status: 'KNOWN',
      facts: {
        initialApprovalVersionId: f.id,
        frozenAt: '2026-08-10T10:00:00.000Z',
        structure: { clubCount: 4, formatCode: 'DOUBLE_ROUND_ROBIN', legs: 2 },
        planning: { plannedMinutes: 90, preparationMinutes: 30, releaseMinutes: 30 },
        affectedScheduleVersionIds: [f.id],
      },
    });
    const reader = await fixture.authenticate(fixture.staff.seasonManagerA);
    const published = await fixture
      .apiRequest(reader, 'get', `/seasons/${f.seasonId}/schedule`)
      .expect(200);
    expect(published.body.meta.total).toBe(12);
    const dependencies = fixture.app.get(SeasonDependenciesService);
    expect(
      await fixture.database.client.$transaction((db) =>
        dependencies.discover('officialResultFreeze', db, {
          seasonId: f.seasonId,
          candidateVersionId: f.regulationVersionId,
        }),
      ),
    ).toMatchObject({ status: 'KNOWN', basis: { registeredWriters: ['match-results'] } });
  }, 90000);

  it('resolves real due rules before commitment and requires a successor to review the new approved planning basis', async () => {
    const f = await prepareInitialSchedule(fixture);
    await fixture
      .apiRequest(f.officer, 'post', `${f.path}/submit`, { expectedRevision: f.revision })
      .expect(200);
    const reviewed = (await fixture.apiRequest(f.manager, 'get', f.path)).body.data;
    const waiting = await phase3Workflows(fixture).rule(
      f.seasonId,
      {
        clubCount: 4,
        qualificationCount: 1,
        relegationCount: 1,
        plannedMinutes: 120,
        preparationMinutes: 0,
        releaseMinutes: 15,
        effectiveMode: 'SCHEDULED',
        proposedEffectiveAt: '2026-08-10T10:05:00.000Z',
      },
      f.regulationVersionId,
    );
    expect(waiting.approved.status).toBe(200);
    fixture.clock.set(new Date('2026-08-10T10:05:00.000Z'));
    const input = {
      expectedRevision: reviewed.revision,
      submittedVersionId: f.id,
      reviewedContentDigest: reviewed.reviewedContentDigest,
      reviewedBasisDigest: reviewed.currentBasisDigest,
      acknowledgedOutsideSeasonItemIds: [],
    };
    await fixture
      .apiRequest(f.manager, 'post', `${f.path}/approve`, input, randomUUID())
      .expect(409);
    expect(
      (await fixture.apiRequest(f.manager, 'get', `/seasons/${f.seasonId}/schedule`)).body.data,
    ).toEqual([]);
    expect(await freeze(f.seasonId, f.regulationVersionId)).toMatchObject({
      facts: { initialApprovalVersionId: null, planning: null },
    });
    expect(await fixture.app.get(RegulationJobsService).processDue()).toMatchObject({
      activated: 1,
      blocked: 0,
      failed: 0,
    });
    await fixture
      .apiRequest(f.officer, 'post', `${f.path}/withdraw`, {
        expectedRevision: reviewed.revision,
        submittedVersionId: f.id,
      })
      .expect(200);
    const successor = (
      await fixture
        .apiRequest(f.officer, 'post', `/seasons/${f.seasonId}/schedule-versions`, {
          predecessorVersionId: f.id,
          replacementReason: 'Xem xét cơ sở quy định mới',
        })
        .expect(201)
    ).body.data;
    const path = `/schedule-versions/${successor.id}`;
    await fixture
      .apiRequest(f.officer, 'post', `${path}/submit`, { expectedRevision: successor.revision })
      .expect(200);
    const fresh = (await fixture.apiRequest(f.manager, 'get', path)).body.data;
    await fixture
      .apiRequest(
        f.manager,
        'post',
        `${path}/approve`,
        {
          ...input,
          expectedRevision: fresh.revision,
          submittedVersionId: fresh.id,
          reviewedContentDigest: fresh.reviewedContentDigest,
          reviewedBasisDigest: fresh.currentBasisDigest,
        },
        randomUUID(),
      )
      .expect(200);
    expect(await freeze(f.seasonId, waiting.versionId)).toMatchObject({
      status: 'KNOWN',
      facts: {
        initialApprovalVersionId: fresh.id,
        planning: { plannedMinutes: 120, preparationMinutes: 0, releaseMinutes: 15 },
      },
    });
  }, 90000);

  it('preserves frozen planning across compatible rule changes and real reopening, rejecting changes to each frozen parameter', async () => {
    const f = await prepareInitialSchedule(fixture);
    await fixture
      .apiRequest(f.officer, 'post', `${f.path}/submit`, { expectedRevision: f.revision })
      .expect(200);
    const detail = (await fixture.apiRequest(f.manager, 'get', f.path)).body.data;
    const input = {
      expectedRevision: detail.revision,
      submittedVersionId: f.id,
      reviewedContentDigest: detail.reviewedContentDigest,
      reviewedBasisDigest: detail.currentBasisDigest,
      acknowledgedOutsideSeasonItemIds: [],
    };
    await fixture
      .apiRequest(f.manager, 'post', `${f.path}/approve`, input, randomUUID())
      .expect(200);
    const frozen = (await freeze(f.seasonId, f.regulationVersionId)).facts;
    const published = (
      await fixture.apiRequest(f.manager, 'get', `/seasons/${f.seasonId}/schedule`)
    ).body.data;
    const workflows = phase3Workflows(fixture);
    fixture.clock.set(new Date('2026-08-10T10:01:00.000Z'));
    const updated = await workflows.rule(
      f.seasonId,
      { clubCount: 4, qualificationCount: 1, relegationCount: 1, winPoints: 4 },
      f.regulationVersionId,
    );
    expect(updated.approved.status).toBe(200);
    expect((await freeze(f.seasonId, updated.versionId)).facts).toEqual(frozen);
    fixture.clock.set(new Date('2026-08-10T10:02:00.000Z'));
    for (const changed of [
      { plannedMinutes: 120 },
      { preparationMinutes: 0 },
      { releaseMinutes: 0 },
    ]) {
      const incompatible = await workflows.rule(
        f.seasonId,
        { clubCount: 4, qualificationCount: 1, relegationCount: 1, ...changed },
        updated.versionId,
      );
      expect(incompatible.approved.status).toBe(409);
      const rejected = (
        await fixture.apiRequest(f.manager, 'get', `/regulation-versions/${incompatible.versionId}`)
      ).body.data;
      await fixture
        .apiRequest(f.manager, 'post', `/regulation-versions/${incompatible.versionId}/reject`, {
          expectedRevision: rejected.revision,
          submittedVersionId: incompatible.versionId,
          reason: 'Giữ tham số lập lịch đã đóng băng',
        })
        .expect(200);
    }
    // Explicit isolated closed-state preparation; this does not claim the deferred full closing-readiness workflow.
    await fixture.database.client.season.update({
      where: { id: f.seasonId },
      data: { state: 'CLOSED', revision: { increment: 1 } },
    });
    const preparer = await fixture.authenticate(fixture.staff.seasonManagerA);
    const reopening = (
      await fixture
        .apiRequest(preparer, 'post', `/seasons/${f.seasonId}/lifecycle-requests`, {
          action: 'REOPEN',
          reason: 'Mở lại trong kiểm thử cô lập',
        })
        .expect(201)
    ).body.data;
    const submitted = (
      await fixture
        .apiRequest(preparer, 'post', `/season-lifecycle-requests/${reopening.id}/submit`, {
          expectedRevision: reopening.revision,
          submittedVersionId: reopening.relatedId,
          reason: 'Đề nghị mở lại',
        })
        .expect(200)
    ).body.data;
    await fixture
      .apiRequest(
        f.manager,
        'post',
        `/season-lifecycle-requests/${reopening.id}/approve`,
        {
          expectedRevision: submitted.revision,
          submittedVersionId: submitted.relatedId,
          reason: 'Phê duyệt độc lập mở lại',
        },
        randomUUID(),
      )
      .expect(200);
    expect(
      (await fixture.apiRequest(f.manager, 'get', `/seasons/${f.seasonId}`)).body.data.state,
    ).toBe('OPEN');
    expect((await freeze(f.seasonId, updated.versionId)).facts).toEqual(frozen);
    expect(
      (await fixture.apiRequest(f.manager, 'get', `/seasons/${f.seasonId}/schedule`)).body.data,
    ).toEqual(published);
    await fixture
      .apiRequest(f.officer, 'post', `${f.path}/regenerate`, {
        expectedRevision: detail.revision,
        selectedClubIds: f.participations.map((p) => p.clubId),
        replacementConfirmed: true,
        reason: 'Không được sinh lại lịch đã duyệt',
      })
      .expect(409);
  }, 90000);

  it('rejects an otherwise approvable Pending schedule specifically because the Season is Closed', async () => {
    const f = await prepareInitialSchedule(fixture);
    await fixture
      .apiRequest(f.officer, 'post', `${f.path}/submit`, { expectedRevision: f.revision })
      .expect(200);
    const reviewed = (await fixture.apiRequest(f.manager, 'get', f.path).expect(200)).body.data;
    expect(reviewed.capabilities.canApprove).toBe(true);
    expect(
      (
        await fixture
          .apiRequest(f.manager, 'post', `${f.path}/validate`, {
            expectedRevision: reviewed.revision,
          })
          .expect(200)
      ).body.data.isValid,
    ).toBe(true);
    await fixture.database.client.season.update({
      where: { id: f.seasonId },
      data: { state: 'CLOSED', revision: { increment: 1 } },
    });
    const rejected = await fixture
      .apiRequest(
        f.manager,
        'post',
        `${f.path}/approve`,
        {
          expectedRevision: reviewed.revision,
          submittedVersionId: f.id,
          reviewedContentDigest: reviewed.reviewedContentDigest,
          reviewedBasisDigest: reviewed.currentBasisDigest,
          acknowledgedOutsideSeasonItemIds: [],
        },
        randomUUID(),
      )
      .expect(409);
    expect(rejected.body.error).toMatchObject({
      code: 'STATE_CONFLICT',
      message: 'Mùa giải đã đóng và không thể thực hiện thao tác này.',
    });
    expect(
      (await fixture.apiRequest(f.manager, 'get', f.path).expect(200)).body.data,
    ).toMatchObject({
      state: 'PENDING',
      revision: reviewed.revision,
      currentApprovedVersionId: null,
    });
    expect(
      (await fixture.apiRequest(f.manager, 'get', `/seasons/${f.seasonId}/schedule`).expect(200))
        .body.data,
    ).toEqual([]);
    expect(
      (await freeze(f.seasonId, f.regulationVersionId)).facts?.initialApprovalVersionId,
    ).toBeNull();
  }, 90000);

  it('publishes all 380 Matches atomically to an independent HTTP reader waiting during the final approval transaction', async () => {
    const f = await prepareInitialSchedule(fixture, 20);
    await fixture
      .apiRequest(f.officer, 'post', `${f.path}/submit`, { expectedRevision: f.revision })
      .expect(200);
    const reviewed = (await fixture.apiRequest(f.manager, 'get', f.path)).body.data;
    const observer = await fixture.authenticate(fixture.staff.seasonManagerA);
    expect(
      (await fixture.apiRequest(observer, 'get', `/seasons/${f.seasonId}/schedule`)).body.data,
    ).toEqual([]);
    // A separate real pool tags every reader backend with a key owned by this test.
    const readerKey = `phase4-reader-${randomUUID()}`;
    const readerUrl = new URL(assertIsolatedTarget(process.env.TEST_DATABASE_URL!));
    readerUrl.searchParams.set('application_name', readerKey);
    readerDatabase = new DatabaseService(readerUrl.href, fixture.clock);
    const readerModule = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DatabaseService)
      .useValue(readerDatabase)
      .overrideProvider(LocalMediaStore)
      .useValue(fixture.storage)
      .compile();
    readerApp = readerModule.createNestApplication();
    readerApp.useGlobalPipes(new SafeValidationPipe());
    readerApp.useGlobalFilters(new SafeErrorFilter());
    readerApp.useGlobalInterceptors(new ResponseEnvelopeInterceptor());
    await readerApp.init();
    await fixture.database.client.$executeRawUnsafe(
      `CREATE FUNCTION phase4_publication_pause() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action_code='SCHEDULE_INITIAL_APPROVED' THEN PERFORM pg_advisory_xact_lock(417021); END IF; RETURN NEW; END $$`,
    );
    await fixture.database.client.$executeRawUnsafe(
      'CREATE TRIGGER phase4_publication_pause BEFORE INSERT ON audit_record FOR EACH ROW EXECUTE FUNCTION phase4_publication_pause()',
    );
    let unlock!: () => void, locked!: () => void;
    const ready = new Promise<void>((resolve) => {
      locked = resolve;
    });
    const release = new Promise<void>((resolve) => {
      unlock = resolve;
    });
    const blocker = fixture.database.client.$transaction(
      async (db) => {
        await db.$queryRaw`SELECT pg_advisory_xact_lock(417021)::text`;
        locked();
        await release;
      },
      { timeout: 20000 },
    );
    await ready;
    const approval = fixture
      .apiRequest(
        f.manager,
        'post',
        `${f.path}/approve`,
        {
          expectedRevision: reviewed.revision,
          submittedVersionId: f.id,
          reviewedContentDigest: reviewed.reviewedContentDigest,
          reviewedBasisDigest: reviewed.currentBasisDigest,
          acknowledgedOutsideSeasonItemIds: [],
        },
        randomUUID(),
      )
      .then((r) => r);
    async function waitForApproval() {
      const deadline = Date.now() + 10000;
      while (Date.now() < deadline) {
        const rows = await fixture.database.client.$queryRaw<
          { pid: number }[]
        >`SELECT pid FROM pg_locks WHERE locktype='advisory' AND objid=417021 AND NOT granted`;
        if (rows.length === 1) return rows[0].pid;
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      throw new Error('Expected approval to wait on the isolated publication lock.');
    }
    async function readerWaiters(approvalPid: number) {
      return fixture.database.client.$queryRaw<
        { pid: number; blockers: number[] }[]
      >`SELECT pid, pg_blocking_pids(pid) AS blockers FROM pg_stat_activity WHERE datname=current_database() AND application_name=${readerKey} AND wait_event_type='Lock' AND ${approvalPid}::int = ANY(pg_blocking_pids(pid))`;
    }
    async function waitForReader(approvalPid: number) {
      const deadline = Date.now() + 10000;
      while (Date.now() < deadline) {
        const rows = await readerWaiters(approvalPid);
        if (rows.length === 1) return rows[0];
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      throw new Error('Expected the tagged reader backend to be blocked by the approval backend.');
    }
    try {
      const approvalPid = await waitForApproval();
      // The paused approval alone must never satisfy the reader condition.
      expect(await readerWaiters(approvalPid)).toEqual([]);
      let completed = false;
      const reading = request(readerApp.getHttpServer())
        .get(`/api/v1/seasons/${f.seasonId}/schedule?pageSize=100`)
        .set('Cookie', `${SESSION_COOKIE}=${observer.token}`)
        .then((r) => {
          completed = true;
          return r;
        });
      const readerWait = await waitForReader(approvalPid);
      expect(readerWait.pid).not.toBe(approvalPid);
      expect(readerWait.blockers).toContain(approvalPid);
      expect(completed).toBe(false);
      unlock();
      await blocker;
      expect((await approval).status).toBe(200);
      const firstPage = await reading;
      expect(firstPage.status).toBe(200);
      expect(firstPage.body.meta.total).toBe(380);
      const matches = [...firstPage.body.data];
      for (let page = 2; page <= 4; page++)
        matches.push(
          ...(
            await fixture
              .apiRequest(
                observer,
                'get',
                `/seasons/${f.seasonId}/schedule?pageSize=100&page=${page}`,
              )
              .expect(200)
          ).body.data,
        );
      expect(matches).toHaveLength(380);
      expect(new Set(matches.map((m) => m.id)).size).toBe(380);
      expect(new Set(matches.map((m) => m.roundNumber)).size).toBe(38);
      expect(matches.every((m) => m.scheduleRevisionId && m.scheduledAt && m.stadium)).toBe(true);
      expect((await freeze(f.seasonId, f.regulationVersionId)).facts?.structure).toEqual({
        clubCount: 20,
        formatCode: 'DOUBLE_ROUND_ROBIN',
        legs: 2,
      });
    } finally {
      unlock();
      await blocker;
      await approval;
      await fixture.database.client.$executeRawUnsafe(
        'DROP TRIGGER IF EXISTS phase4_publication_pause ON audit_record',
      );
      await fixture.database.client.$executeRawUnsafe('DROP FUNCTION phase4_publication_pause()');
    }
  }, 180000);

  it.each(['submit', 'approve'] as const)(
    'rechecks a regulation becoming due while %s waits inside whole-set validation',
    async (action) => {
      const f = await prepareInitialSchedule(fixture);
      if (action === 'approve')
        await fixture
          .apiRequest(f.officer, 'post', `${f.path}/submit`, { expectedRevision: f.revision })
          .expect(200);
      const waiting = await phase3Workflows(fixture).rule(
        f.seasonId,
        {
          clubCount: 4,
          qualificationCount: 1,
          relegationCount: 1,
          plannedMinutes: 120,
          effectiveMode: 'SCHEDULED',
          proposedEffectiveAt: '2026-08-10T10:05:00.000Z',
        },
        f.regulationVersionId,
      );
      expect(waiting.approved.status).toBe(200);
      fixture.clock.set(new Date('2026-08-10T10:04:00.000Z'));
      const reviewed = (await fixture.apiRequest(f.manager, 'get', f.path)).body.data;
      let unlock!: () => void, locked!: () => void;
      const ready = new Promise<void>((resolve) => {
        locked = resolve;
      });
      const release = new Promise<void>((resolve) => {
        unlock = resolve;
      });
      const blocker = fixture.database.client.$transaction(
        async (db) => {
          await db.$executeRawUnsafe('LOCK TABLE match IN ACCESS EXCLUSIVE MODE');
          locked();
          await release;
        },
        { timeout: 15000 },
      );
      await ready;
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
      const command = fixture
        .apiRequest(
          action === 'submit' ? f.officer : f.manager,
          'post',
          `${f.path}/${action}`,
          input,
          action === 'approve' ? randomUUID() : undefined,
        )
        .then((r) => r);
      try {
        let blocked = false;
        const deadline = Date.now() + 5000;
        while (Date.now() < deadline) {
          const rows = await fixture.database.client.$queryRaw<
            { waiting: boolean }[]
          >`SELECT EXISTS(SELECT 1 FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock' AND query LIKE '%match%') AS waiting`;
          if (rows[0].waiting) {
            blocked = true;
            break;
          }
          await new Promise((resolve) => setTimeout(resolve, 20));
        }
        expect(blocked).toBe(true);
        fixture.clock.set(new Date('2026-08-10T10:05:00.000Z'));
      } finally {
        unlock();
        await blocker;
      }
      expect((await command).status).toBe(409);
      expect(
        (await fixture.apiRequest(f.manager, 'get', `/seasons/${f.seasonId}/schedule`)).body.data,
      ).toEqual([]);
      expect(
        (await freeze(f.seasonId, f.regulationVersionId)).facts?.initialApprovalVersionId,
      ).toBeNull();
      expect(await fixture.app.get(RegulationJobsService).processDue()).toMatchObject({
        activated: 1,
        failed: 0,
      });
      const unchanged = (await fixture.apiRequest(f.manager, 'get', f.path)).body.data;
      expect(unchanged).toMatchObject({
        state: action === 'submit' ? 'DRAFT' : 'PENDING',
        revision: reviewed.revision,
        reviewedContentDigest: reviewed.reviewedContentDigest,
        regulationVersionId: f.regulationVersionId,
      });
    },
    90000,
  );
});
