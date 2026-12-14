import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { setupPhase3HttpFixture, type Phase3AuthTokens } from './phase-3-fixtures';
import { preparePhase5Workflow } from '../fixtures/phase-5-workflow';
import { SeasonDependenciesService } from '../../src/season-regulations/season-dependencies.service';
import { projectScheduleRevisionHistory } from '../../src/scheduling/schedule-projection';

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

describe('T050 target-Match UC14 scheduling gate, unavailable-source rejection and races (FR-058, FR-059)', () => {
  const f = setupPhase3HttpFixture('2026-08-19T12:00:00.000Z');
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  let season: Awaited<ReturnType<typeof preparePhase5Workflow>>;
  let officer: Phase3AuthTokens;
  let manager: Phase3AuthTokens;

  beforeEach(async () => {
    f.clock.set(new Date('2026-08-19T12:00:00.000Z'));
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
        accountId: f.staff.registrationOfficerA,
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
    officer = await f.authenticate(f.staff.registrationOfficerA);
    manager = await f.authenticate(f.staff.seasonManagerA);
  });

  afterAll(async () => {
    await pool.end();
  });

  async function confirmMatchOfficial(matchIndex: number) {
    const match = season.matches[matchIndex];
    const kickoff = '2026-08-18T10:00:00.000Z';
    const end = '2026-08-18T12:00:00.000Z';
    const created = (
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
    const reportPath = `/match-report-versions/${created.id}`;
    await f
      .apiRequest(
        officer,
        'post',
        `/matches/${match.matchId}/progression/record-completed`,
        {
          reportVersionId: created.id,
          expectedReportRevision: '1',
          expectedMatchRevision: '1',
          reviewedScheduleRevisionId: match.revisionId,
          actualKickoff: kickoff,
          actualEnd: end,
          discrepancyReason: 'Trận diễn ra sớm hơn lịch dự kiến để kiểm thử T050',
        },
        randomUUID(),
      )
      .expect(200);
    const homePlayer = season.clubs.find((c) => c.clubId === match.home.clubId)!;
    const awayPlayer = season.clubs.find((c) => c.clubId === match.away.clubId)!;
    const current = (await f.apiRequest(officer, 'get', reportPath).expect(200)).body.data;
    await f
      .apiRequest(
        officer,
        'patch',
        reportPath,
        {
          expectedRevision: current.revision,
          expectedCaseRevision: current.expectedCaseRevision,
          content: {
            enteredHomeScore: 0,
            enteredAwayScore: 0,
            refereeName: 'Trọng tài kiểm thử T050',
            originalReportReference: 'BM3-T050-A',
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
          },
        },
        randomUUID(),
      )
      .expect(200);
    const saved = (await f.apiRequest(officer, 'get', reportPath).expect(200)).body.data;
    const validated = (
      await f
        .apiRequest(officer, 'post', `${reportPath}/validate`, { expectedRevision: saved.revision })
        .expect(200)
    ).body.data;
    expect(validated.blockingCount).toBe(0);
    await f
      .apiRequest(officer, 'post', `${reportPath}/submit`, {
        expectedRevision: saved.revision,
        expectedCaseRevision: saved.expectedCaseRevision,
        expectedMatchRevision: saved.expectedMatchRevision,
        reviewedContentDigest: validated.contentDigest,
        reviewedBasisDigest: validated.basisDigest,
      })
      .expect(200);
    const pending = (await f.apiRequest(manager, 'get', reportPath).expect(200)).body.data;
    await f
      .apiRequest(
        manager,
        'post',
        `${reportPath}/confirm`,
        {
          expectedRevision: pending.revision,
          expectedCaseRevision: pending.expectedCaseRevision,
          expectedMatchRevision: pending.expectedMatchRevision,
          submittedVersionId: created.id,
          reviewedContentDigest: pending.contentDigest,
          reviewedBasisDigest: pending.currentBasisDigest,
        },
        randomUUID(),
      )
      .expect(200);
    return f.database.client.match.findUniqueOrThrow({ where: { id: match.matchId } });
  }

  it('allows UC14 ALLOCATE and POSTPONE on unstarted Match B while Match A in the same season is official', async () => {
    const officialA = await confirmMatchOfficial(0);
    expect(officialA.officialReportVersionId).toBeTruthy();

    const matchB = season.matches[1];
    const rB = await f.database.client.matchScheduleRevision.findUniqueOrThrow({
      where: { id: matchB.revisionId },
    });
    const newSlot = '2026-09-22T11:00:00.000Z';

    // 1. ALLOCATE unstarted Match B succeeds despite Match A having an official result.
    const createdAlloc = (
      await f
        .apiRequest(
          officer,
          'post',
          `/seasons/${season.seasonId}/schedule-adjustment-requests`,
          {
            action: 'ALLOCATE',
            reason: 'Điều chỉnh lịch trận B chưa đá dù trận A đã có kết quả chính thức',
            items: [
              {
                matchId: matchB.matchId,
                expectedMatchRevision: '1',
                expectedScheduleRevisionId: rB.id,
                proposedAt: newSlot,
                proposedStadiumId: rB.stadiumId,
              },
            ],
          },
          randomUUID(),
        )
        .expect(201)
    ).body.data;

    const valAlloc = (
      await f
        .apiRequest(officer, 'post', `/schedule-adjustment-requests/${createdAlloc.id}/validate`, {
          versionId: createdAlloc.relatedId,
          expectedRevision: createdAlloc.revision,
        })
        .expect(200)
    ).body.data;
    expect(valAlloc.isValid).toBe(true);
    expect(valAlloc.errorCount).toBe(0);

    await f
      .apiRequest(officer, 'post', `/schedule-adjustment-requests/${createdAlloc.id}/submit`, {
        versionId: createdAlloc.relatedId,
        expectedRevision: createdAlloc.revision,
      })
      .expect(200);

    const detailAlloc = (
      await f
        .apiRequest(manager, 'get', `/schedule-adjustment-requests/${createdAlloc.id}`)
        .expect(200)
    ).body.data;
    await f
      .apiRequest(
        manager,
        'post',
        `/schedule-adjustment-requests/${createdAlloc.id}/approve`,
        {
          submittedVersionId: detailAlloc.version.id,
          expectedRevision: detailAlloc.version.revision,
          reviewedContentDigest: detailAlloc.version.reviewedContentDigest,
          reviewedBasisDigest: detailAlloc.version.currentBasisDigest,
          acknowledgedOutsideSeasonItemIds: [],
          noPlayEvidence: [],
        },
        randomUUID(),
      )
      .expect(200);

    const updatedB = await f.database.client.match.findUniqueOrThrow({
      where: { id: matchB.matchId },
      include: { currentScheduleRevision: true },
    });
    expect(updatedB.state).toBe('NOT_STARTED');
    expect(updatedB.currentScheduleRevision?.scheduledAt?.toISOString()).toBe(newSlot);

    // 2. POSTPONE unstarted Match B also succeeds while Match A remains official.
    const createdPostpone = (
      await f
        .apiRequest(
          officer,
          'post',
          `/seasons/${season.seasonId}/schedule-adjustment-requests`,
          {
            action: 'POSTPONE',
            reason: 'Hoãn trận B chưa thi đấu sau khi trận A đã chốt kết quả',
            items: [
              {
                matchId: matchB.matchId,
                expectedMatchRevision: updatedB.revision.toString(),
                expectedScheduleRevisionId: updatedB.currentScheduleRevisionId!,
              },
            ],
          },
          randomUUID(),
        )
        .expect(201)
    ).body.data;

    await f
      .apiRequest(officer, 'post', `/schedule-adjustment-requests/${createdPostpone.id}/submit`, {
        versionId: createdPostpone.relatedId,
        expectedRevision: createdPostpone.revision,
      })
      .expect(200);

    const detailPostpone = (
      await f
        .apiRequest(manager, 'get', `/schedule-adjustment-requests/${createdPostpone.id}`)
        .expect(200)
    ).body.data;
    await f
      .apiRequest(
        manager,
        'post',
        `/schedule-adjustment-requests/${createdPostpone.id}/approve`,
        {
          submittedVersionId: detailPostpone.version.id,
          expectedRevision: detailPostpone.version.revision,
          reviewedContentDigest: detailPostpone.version.reviewedContentDigest,
          reviewedBasisDigest: detailPostpone.version.currentBasisDigest,
          acknowledgedOutsideSeasonItemIds: [],
          noPlayEvidence: [],
        },
        randomUUID(),
      )
      .expect(200);

    const postponedB = await f.database.client.match.findUniqueOrThrow({
      where: { id: matchB.matchId },
    });
    expect(postponedB.state).toBe('POSTPONED');

    // Match A's official result and schedule identity are completely untouched.
    const untouchedA = await f.database.client.match.findUniqueOrThrow({
      where: { id: officialA.id },
    });
    expect(untouchedA.officialReportVersionId).toBe(officialA.officialReportVersionId);
    expect(untouchedA.revision).toBe(officialA.revision);
  });

  it('rejects UC14 targeting official Match A, mixed [A, B] batches, and started/ended pre-official Matches', async () => {
    const officialA = await confirmMatchOfficial(0);
    const rA = await f.database.client.matchScheduleRevision.findUniqueOrThrow({
      where: { id: officialA.currentScheduleRevisionId! },
    });
    const matchB = season.matches[1];
    const rB = await f.database.client.matchScheduleRevision.findUniqueOrThrow({
      where: { id: matchB.revisionId },
    });

    // 1. Official Match A alone is rejected with STATE_CONFLICT.
    const reqA = (
      await f
        .apiRequest(
          officer,
          'post',
          `/seasons/${season.seasonId}/schedule-adjustment-requests`,
          {
            action: 'ALLOCATE',
            reason: 'Thử điều chỉnh trận A đã có kết quả chính thức',
            items: [
              {
                matchId: officialA.id,
                expectedMatchRevision: officialA.revision.toString(),
                expectedScheduleRevisionId: rA.id,
                proposedAt: '2026-09-25T10:00:00.000Z',
                proposedStadiumId: rA.stadiumId,
              },
            ],
          },
          randomUUID(),
        )
        .expect(201)
    ).body.data;
    const valA = (
      await f
        .apiRequest(officer, 'post', `/schedule-adjustment-requests/${reqA.id}/validate`, {
          versionId: reqA.relatedId,
          expectedRevision: reqA.revision,
        })
        .expect(200)
    ).body.data;
    expect(valA.isValid).toBe(false);
    expect(
      valA.fixtures[0].findings.some(
        (finding: { code: string; message: string }) =>
          finding.code === 'STATE_CONFLICT' && finding.message.includes('kết quả chính thức'),
      ),
    ).toBe(true);
    await f
      .apiRequest(officer, 'post', `/schedule-adjustment-requests/${reqA.id}/submit`, {
        versionId: reqA.relatedId,
        expectedRevision: reqA.revision,
      })
      .expect(409);

    // 2. Mixed batch [official A, unstarted B] rejects cleanly without passing B through.
    const reqMixed = (
      await f
        .apiRequest(
          officer,
          'post',
          `/seasons/${season.seasonId}/schedule-adjustment-requests`,
          {
            action: 'POSTPONE',
            reason: 'Thử hoãn hỗn hợp trận A chính thức và trận B chưa đá',
            items: [
              {
                matchId: officialA.id,
                expectedMatchRevision: officialA.revision.toString(),
                expectedScheduleRevisionId: rA.id,
              },
              {
                matchId: matchB.matchId,
                expectedMatchRevision: '1',
                expectedScheduleRevisionId: rB.id,
              },
            ],
          },
          randomUUID(),
        )
        .expect(201)
    ).body.data;
    const valMixed = (
      await f
        .apiRequest(officer, 'post', `/schedule-adjustment-requests/${reqMixed.id}/validate`, {
          versionId: reqMixed.relatedId,
          expectedRevision: reqMixed.revision,
        })
        .expect(200)
    ).body.data;
    expect(valMixed.isValid).toBe(false);
    const fixtureA = valMixed.fixtures.find((x: { matchId: string }) => x.matchId === officialA.id);
    const fixtureB = valMixed.fixtures.find(
      (x: { matchId: string }) => x.matchId === matchB.matchId,
    );
    expect(fixtureA.findings.some((x: { code: string }) => x.code === 'STATE_CONFLICT')).toBe(true);
    expect(fixtureB.findings).toHaveLength(0);
    await f
      .apiRequest(officer, 'post', `/schedule-adjustment-requests/${reqMixed.id}/submit`, {
        versionId: reqMixed.relatedId,
        expectedRevision: reqMixed.revision,
      })
      .expect(409);

    // 3. Started (IN_PROGRESS, pre-official) Match B is also blocked by UC14.
    const draftB = (
      await f
        .apiRequest(
          officer,
          'post',
          `/matches/${matchB.matchId}/report-versions`,
          { expectedMatchRevision: '1' },
          randomUUID(),
        )
        .expect(201)
    ).body.data;
    await f
      .apiRequest(
        officer,
        'post',
        `/matches/${matchB.matchId}/progression/start`,
        {
          reportVersionId: draftB.id,
          expectedReportRevision: '1',
          expectedMatchRevision: '1',
          reviewedScheduleRevisionId: matchB.revisionId,
          actualKickoff: '2026-08-19T11:00:00.000Z',
          discrepancyReason: 'Bắt đầu sớm hơn lịch',
        },
        randomUUID(),
      )
      .expect(200);
    const startedB = await f.database.client.match.findUniqueOrThrow({
      where: { id: matchB.matchId },
    });
    const reqStarted = (
      await f
        .apiRequest(
          officer,
          'post',
          `/seasons/${season.seasonId}/schedule-adjustment-requests`,
          {
            action: 'POSTPONE',
            reason: 'Thử hoãn trận đang thi đấu',
            items: [
              {
                matchId: matchB.matchId,
                expectedMatchRevision: startedB.revision.toString(),
                expectedScheduleRevisionId: startedB.currentScheduleRevisionId!,
              },
            ],
          },
          randomUUID(),
        )
        .expect(201)
    ).body.data;
    const valStarted = (
      await f
        .apiRequest(officer, 'post', `/schedule-adjustment-requests/${reqStarted.id}/validate`, {
          versionId: reqStarted.relatedId,
          expectedRevision: reqStarted.revision,
        })
        .expect(200)
    ).body.data;
    expect(valStarted.isValid).toBe(false);
    expect(
      valStarted.fixtures[0].findings.some((x: { code: string }) => x.code === 'STATE_CONFLICT'),
    ).toBe(true);
  });

  it('preserves fail-closed 503 DEPENDENCY_UNAVAILABLE when targetMatchResults source is unavailable or incomplete', async () => {
    const matchB = season.matches[1];
    const rB = await f.database.client.matchScheduleRevision.findUniqueOrThrow({
      where: { id: matchB.revisionId },
    });
    const created = (
      await f
        .apiRequest(
          officer,
          'post',
          `/seasons/${season.seasonId}/schedule-adjustment-requests`,
          {
            action: 'ALLOCATE',
            reason: 'Kiểm thử từ chối khi nguồn kết quả trận đích không sẵn sàng',
            items: [
              {
                matchId: matchB.matchId,
                expectedMatchRevision: '1',
                expectedScheduleRevisionId: rB.id,
                proposedAt: '2026-09-24T10:00:00.000Z',
                proposedStadiumId: rB.stadiumId,
              },
            ],
          },
          randomUUID(),
        )
        .expect(201)
    ).body.data;

    const deps = f.app.get(SeasonDependenciesService);
    const originalRead = deps.read.bind(deps);
    const spy = jest.spyOn(deps, 'read').mockImplementation(((kind, ctx, req) => {
      if (kind === 'targetMatchResults') {
        return Promise.resolve({
          status: 'UNAVAILABLE',
          locks: [],
          facts: null,
          basis: {
            owner: 'match-results',
            cause: 'PROVIDER_FAILURE',
            presentRelations: [],
            registeredWriters: ['match-results'],
          },
        } as never);
      }
      return originalRead(kind as never, ctx, req as never);
    }) as typeof deps.read);
    try {
      const res = await f
        .apiRequest(officer, 'post', `/schedule-adjustment-requests/${created.id}/validate`, {
          versionId: created.relatedId,
          expectedRevision: created.revision,
        })
        .expect(503);
      expect(res.body.error.code).toBe('DEPENDENCY_UNAVAILABLE');

      const submitRes = await f
        .apiRequest(officer, 'post', `/schedule-adjustment-requests/${created.id}/submit`, {
          versionId: created.relatedId,
          expectedRevision: created.revision,
        })
        .expect(503);
      expect(submitRes.body.error.code).toBe('DEPENDENCY_UNAVAILABLE');

      // Incomplete KNOWN payload (missing requested match) must also fail closed with 503.
      spy.mockImplementation(((kind, ctx, req) => {
        if (kind === 'targetMatchResults') {
          return Promise.resolve({
            status: 'KNOWN',
            locks: [],
            facts: { matches: [] },
            basis: { owner: 'match-results', sourceRevision: '0', references: [] },
          } as never);
        }
        return originalRead(kind as never, ctx, req as never);
      }) as typeof deps.read);
      const incompleteRes = await f
        .apiRequest(officer, 'post', `/schedule-adjustment-requests/${created.id}/validate`, {
          versionId: created.relatedId,
          expectedRevision: created.revision,
        })
        .expect(503);
      expect(incompleteRes.body.error.code).toBe('DEPENDENCY_UNAVAILABLE');

      // Mismatched KNOWN state/revision must also fail closed with 503.
      spy.mockImplementation(((kind, ctx, req) => {
        if (kind === 'targetMatchResults') {
          return Promise.resolve({
            status: 'KNOWN',
            locks: [],
            facts: {
              matches: [
                {
                  matchId: matchB.matchId,
                  state: 'ENDED',
                  officialReportVersionId: null,
                  revision: '999',
                },
              ],
            },
            basis: { owner: 'match-results', sourceRevision: '999', references: [matchB.matchId] },
          } as never);
        }
        return originalRead(kind as never, ctx, req as never);
      }) as typeof deps.read);
      const mismatchedRes = await f
        .apiRequest(officer, 'post', `/schedule-adjustment-requests/${created.id}/validate`, {
          versionId: created.relatedId,
          expectedRevision: created.revision,
        })
        .expect(503);
      expect(mismatchedRes.body.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    } finally {
      spy.mockRestore();
    }
  });

  it('serializes concurrent UC14 approve vs progression/start on the same Match without silent overwrite (SC-005)', async () => {
    const matchB = season.matches[1];
    const rB = await f.database.client.matchScheduleRevision.findUniqueOrThrow({
      where: { id: matchB.revisionId },
    });

    // Prepare both a pending UC14 ALLOCATE and a Draft report on Match B at match revision 1.
    const adj = (
      await f
        .apiRequest(
          officer,
          'post',
          `/seasons/${season.seasonId}/schedule-adjustment-requests`,
          {
            action: 'ALLOCATE',
            reason: 'Tranh chấp UC14 với bắt đầu trận đấu',
            items: [
              {
                matchId: matchB.matchId,
                expectedMatchRevision: '1',
                expectedScheduleRevisionId: rB.id,
                proposedAt: '2026-09-26T10:00:00.000Z',
                proposedStadiumId: rB.stadiumId,
              },
            ],
          },
          randomUUID(),
        )
        .expect(201)
    ).body.data;
    await f
      .apiRequest(officer, 'post', `/schedule-adjustment-requests/${adj.id}/submit`, {
        versionId: adj.relatedId,
        expectedRevision: adj.revision,
      })
      .expect(200);
    const adjDetail = (
      await f.apiRequest(manager, 'get', `/schedule-adjustment-requests/${adj.id}`).expect(200)
    ).body.data;

    const draftB = (
      await f
        .apiRequest(
          officer,
          'post',
          `/matches/${matchB.matchId}/report-versions`,
          { expectedMatchRevision: '1' },
          randomUUID(),
        )
        .expect(201)
    ).body.data;

    // Hold exclusive season lock via raw SQL so both requests contend simultaneously on real PostgreSQL.
    const blocker = await pool.connect();
    try {
      await blocker.query('BEGIN');
      const pid = (await blocker.query('SELECT pg_backend_pid() AS pid')).rows[0].pid as number;
      await blocker.query('SELECT id FROM season WHERE id=$1 FOR UPDATE', [season.seasonId]);

      const approvePromise = f
        .apiRequest(
          manager,
          'post',
          `/schedule-adjustment-requests/${adj.id}/approve`,
          {
            submittedVersionId: adjDetail.version.id,
            expectedRevision: adjDetail.version.revision,
            reviewedContentDigest: adjDetail.version.reviewedContentDigest,
            reviewedBasisDigest: adjDetail.version.currentBasisDigest,
            acknowledgedOutsideSeasonItemIds: [],
            noPlayEvidence: [],
          },
          randomUUID(),
        )
        .then((res) => res);
      const startPromise = f
        .apiRequest(
          officer,
          'post',
          `/matches/${matchB.matchId}/progression/start`,
          {
            reportVersionId: draftB.id,
            expectedReportRevision: '1',
            expectedMatchRevision: '1',
            reviewedScheduleRevisionId: rB.id,
            actualKickoff: '2026-08-19T11:30:00.000Z',
            discrepancyReason: 'Bắt đầu sớm trong tranh chấp UC14',
          },
          randomUUID(),
        )
        .then((res) => res);

      await waitForBlockedCount(pool, pid, 2);
      await blocker.query('COMMIT');

      const [approveRes, startRes] = await Promise.all([approvePromise, startPromise]);
      const statuses = [approveRes.status, startRes.status].sort((a, b) => a - b);
      expect(statuses).toEqual([200, 409]);

      // Verify DB state matches ONLY the winner without corruption.
      const finalMatch = await f.database.client.match.findUniqueOrThrow({
        where: { id: matchB.matchId },
      });
      if (approveRes.status === 200) {
        expect(finalMatch.state).toBe('NOT_STARTED');
        expect(finalMatch.actualKickoff).toBeNull();
        expect(finalMatch.currentScheduleRevisionId).not.toBe(rB.id);
      } else {
        expect(finalMatch.state).toBe('IN_PROGRESS');
        expect(finalMatch.actualKickoff?.toISOString()).toBe('2026-08-19T11:30:00.000Z');
        expect(finalMatch.currentScheduleRevisionId).toBe(rB.id);
      }
    } finally {
      await blocker.query('ROLLBACK').catch(() => undefined);
      blocker.release();
    }
  });

  it('projects three-origin MatchScheduleRevision lineage cleanly without exposing private review evidence', async () => {
    const match0 = season.matches[0];
    const r1 = await f.database.client.matchScheduleRevision.findUniqueOrThrow({
      where: { id: match0.revisionId },
    });
    const r2Id = randomUUID();
    const r3Id = randomUUID();
    const reconId = randomUUID();
    const reportId = randomUUID();
    const r2 = {
      ...r1,
      id: r2Id,
      number: 2,
      initialVersionId: null,
      changeVersionId: randomUUID(),
      reconciliationId: null,
      scheduledAt: new Date('2026-09-25T10:00:00.000Z'),
      createdAt: new Date('2026-08-21T10:00:00.000Z'),
    };
    const r3 = {
      ...r1,
      id: r3Id,
      number: 3,
      initialVersionId: null,
      changeVersionId: null,
      reconciliationId: reconId,
      allocationState: 'RELEASED',
      scheduledAt: null,
      stadiumId: null,
      createdAt: new Date('2026-08-21T12:00:00.000Z'),
    };
    const history = projectScheduleRevisionHistory(
      [r1, r2, r3],
      [
        {
          id: reconId,
          historicalScheduleRevisionId: r1.id,
          erroneousScheduleRevisionId: r2Id,
          authorizingReportVersionId: reportId,
          createdAt: new Date('2026-08-21T12:00:00.000Z'),
        },
      ],
    );
    expect(history).toEqual([
      expect.objectContaining({
        id: r1.id,
        number: 1,
        origin: 'INITIAL',
        allocationState: 'ALLOCATED',
        reconciliation: null,
      }),
      expect.objectContaining({
        id: r2Id,
        number: 2,
        origin: 'CHANGE',
        allocationState: 'ALLOCATED',
        reconciliation: null,
      }),
      expect.objectContaining({
        id: r3Id,
        number: 3,
        origin: 'RECONCILIATION',
        allocationState: 'RELEASED',
        reconciliation: {
          id: reconId,
          historicalScheduleRevisionId: r1.id,
          erroneousScheduleRevisionId: r2Id,
          authorizingReportVersionId: reportId,
          reconciledAt: '2026-08-21T12:00:00.000Z',
        },
      }),
    ]);
    expect(JSON.stringify(history)).not.toContain('supportingBasis');
  });
});
