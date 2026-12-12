import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { setupPhase3HttpFixture } from './phase-3-fixtures';
import { createPhase5SchemaSeason } from '../fixtures/phase-5-schema';

describe('US1 report preparation through protected HTTP', () => {
  const f = setupPhase3HttpFixture('2026-08-21T12:00:00.000Z');
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  let season: Awaited<ReturnType<typeof createPhase5SchemaSeason>>;
  let officer: Awaited<ReturnType<typeof f.authenticate>>;
  let manager: Awaited<ReturnType<typeof f.authenticate>>;

  beforeEach(async () => {
    const db = await pool.connect();
    try {
      season = await createPhase5SchemaSeason(
        db,
        f.staff.registrationOfficerA,
        f.staff.seasonManagerA,
        randomUUID().slice(0, 8).toUpperCase(),
        { includeOwnGoal: true },
      );
    } finally {
      db.release();
    }
    await f.database.client.season.update({
      where: { id: season.seasonId },
      data: { currentRegulationVersionId: season.regulationId },
    });
    for (const club of season.clubs) {
      // Upstream eligibility fixtures isolate UC16/17; they do not certify prior UC workflows.
      const accepted = await f.database.client.clubApplicationVersion.create({
        data: {
          seasonId: season.seasonId,
          caseId: club.applicationId,
          versionNumber: 2,
          preparedBy: f.staff.registrationOfficerA,
          state: 'APPROVED',
        },
      });
      await f.database.client.clubApplication.update({
        where: { id: club.applicationId },
        data: { currentAcceptedVersionId: accepted.id },
      });
      const registration = await f.database.client.registrationVersion.create({
        data: {
          seasonId: season.seasonId,
          caseId: club.registrationId,
          versionNumber: 2,
          preparedBy: f.staff.registrationOfficerA,
          state: 'VALID',
          shirtNumber: 1,
          playingStart: new Date('2026-08-01T00:00:00Z'),
          playingEnd: new Date('2027-06-01T00:00:00Z'),
          receivedAt: new Date('2026-07-25T00:00:00Z'),
          receiptTimingStatus: 'ON_TIME',
          receiptRegulationVersionId: season.regulationId,
          decisionRegulationVersionId: season.regulationId,
          u21Finding: false,
          homegrownFinding: true,
          evidenceBranch: 'SEASONS',
          qualifyingValue: 3,
          evidenceSummary: 'Verified three eligible training seasons',
          evidenceReference: 'Registry training evidence',
          affiliatedAssociationBasis: true,
          verifiedBy: f.staff.registrationOfficerA,
          verifiedAt: new Date('2026-07-26T00:00:00Z'),
          officialSnapshot: { basis: { verifiedRegulationVersionId: season.regulationId } },
        },
      });
      await f.database.client.playerRegistration.update({
        where: { id: club.registrationId },
        data: { currentValidatedVersionId: registration.id },
      });
      club.registrationVersionId = registration.id;
    }
    await f.database.client.seasonRoleAssignment.createMany({
      data: [
        {
          accountId: f.staff.registrationOfficerA,
          seasonId: season.seasonId,
          roleCode: 'RESULTS_OFFICER',
          grantedBy: f.staff.admin,
          grantedAt: await f.database.now(),
        },
        {
          accountId: f.staff.seasonManagerA,
          seasonId: season.seasonId,
          roleCode: 'SEASON_MANAGER',
          grantedBy: f.staff.admin,
          grantedAt: await f.database.now(),
        },
      ],
    });
    officer = await f.authenticate(f.staff.registrationOfficerA);
    manager = await f.authenticate(f.staff.seasonManagerA);
  });
  afterAll(async () => {
    await pool.end();
  });

  it('corrects recorded times with private evidence while retaining planned time and both real occurrences', async () => {
    const match = season.matches[0];
    const id = (
      await f
        .apiRequest(
          officer,
          'post',
          `/matches/${match.matchId}/report-versions`,
          { expectedMatchRevision: '1' },
          randomUUID(),
        )
        .expect(201)
    ).body.data.id;
    await f
      .apiRequest(
        officer,
        'post',
        `/matches/${match.matchId}/progression/record-completed`,
        {
          reportVersionId: id,
          expectedReportRevision: '1',
          expectedMatchRevision: '1',
          reviewedScheduleRevisionId: match.revisionId,
          actualKickoff: '2026-08-20T10:00:00Z',
          actualEnd: '2026-08-20T12:00:00Z',
        },
        randomUUID(),
      )
      .expect(200);
    const before = (await f.apiRequest(officer, 'get', `/match-report-versions/${id}`).expect(200))
      .body.data;
    expect(before.choices.players).toEqual(
      expect.arrayContaining(
        season.clubs.map((club) =>
          expect.objectContaining({
            playerId: club.playerId,
            clubId: club.clubId,
            registrationVersionId: club.registrationVersionId,
            shirtNumber: 1,
          }),
        ),
      ),
    );
    expect(before.choices.positions).toEqual(
      expect.arrayContaining([expect.objectContaining({ code: 'GK', name: expect.any(String) })]),
    );
    expect(before.choices.goalTypes).toEqual(
      expect.arrayContaining([expect.objectContaining({ code: 'C', enabled: true })]),
    );
    const body = {
      reportVersionId: id,
      expectedReportRevision: before.revision,
      expectedMatchRevision: before.expectedMatchRevision,
      reviewedScheduleRevisionId: match.revisionId,
      actualKickoff: '2026-08-20T10:05:00Z',
      actualEnd: '2026-08-20T12:05:00Z',
      correctionReason: 'Đối chiếu sai số đồng hồ',
      supportingBasis: 'PRIVATE_T013_TIME_EVIDENCE',
    };
    await f
      .apiRequest(
        officer,
        'post',
        `/matches/${match.matchId}/progression/correct-times`,
        body,
        randomUUID(),
      )
      .expect(200);
    const after = (await f.apiRequest(officer, 'get', `/match-report-versions/${id}`).expect(200))
      .body.data;
    expect(after.match).toMatchObject({
      state: 'ENDED',
      actualKickoff: '2026-08-20T10:05:00.000Z',
      actualEnd: '2026-08-20T12:05:00.000Z',
      schedule: { scheduledAt: '2026-08-20T10:00:00.000Z' },
    });
    expect(after.actualKickoff).toBe(after.match.actualKickoff);
    const history = (
      await f.apiRequest(officer, 'get', `/matches/${match.matchId}/result-history`).expect(200)
    ).body;
    expect(history.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          actionCode: 'MATCH_ACTUAL_TIMES_CORRECTED',
          before: expect.objectContaining({ actualKickoff: '2026-08-20T10:00:00.000Z' }),
          after: expect.objectContaining({ actualKickoff: '2026-08-20T10:05:00.000Z' }),
        }),
      ]),
    );
    expect(JSON.stringify(history)).not.toContain('PRIVATE_T013_TIME_EVIDENCE');
    expect(JSON.stringify(after)).not.toContain('PRIVATE_T013_TIME_EVIDENCE');
  });

  it('conceals every direct read and validation path; rejects spoofed fields, filters, integrity and mismatched targets', async () => {
    const match = season.matches[0];
    const id = (
      await f
        .apiRequest(
          officer,
          'post',
          `/matches/${match.matchId}/report-versions`,
          { expectedMatchRevision: '1' },
          randomUUID(),
        )
        .expect(201)
    ).body.data.id;
    const outsider = await f.authenticate(f.staff.unprivilegedUser);
    for (const path of [
      `/matches/${match.matchId}/report`,
      `/match-report-versions/${id}`,
      `/matches/${match.matchId}/report-versions`,
      `/matches/${match.matchId}/result-history`,
      `/seasons/${season.seasonId}/result-matches`,
    ]) {
      await f.apiRequest(outsider, 'get', path).expect(404);
    }
    await f
      .apiRequest(outsider, 'post', `/match-report-versions/${id}/validate`, {
        expectedRevision: '1',
      })
      .expect(404);
    await f
      .apiRequest(officer, 'get', `/matches/${match.matchId}/result-history?evidence=secret`)
      .expect(400);
    await f
      .apiRequest(officer, 'get', `/seasons/${season.seasonId}/result-matches?pageSize=101`)
      .expect(400);
    await f
      .apiRequest(officer, 'post', `/match-report-versions/${id}/validate`, {
        expectedRevision: '1',
      })
      .set('X-CSRF-Token', 'wrong')
      .expect(403);
    await f
      .apiRequest(
        officer,
        'patch',
        `/match-report-versions/${id}`,
        {
          expectedRevision: '1',
          expectedCaseRevision: '1',
          content: { signatureCheckedBy: manager.accountId },
        },
        randomUUID(),
      )
      .expect(400);
    await f
      .apiRequest(
        officer,
        'post',
        `/matches/${season.matches[1].matchId}/progression/start`,
        {
          reportVersionId: id,
          expectedReportRevision: '1',
          expectedMatchRevision: '1',
          reviewedScheduleRevisionId: match.revisionId,
          actualKickoff: '2026-08-20T10:00:00Z',
        },
        randomUUID(),
      )
      .expect(400);
    await f
      .apiRequest(
        officer,
        'patch',
        `/match-report-versions/${id}`,
        {
          expectedRevision: '1',
          expectedCaseRevision: '1',
          expectedMatchRevision: '1',
          content: {},
        },
        randomUUID(),
      )
      .expect(400);
    const unchanged = (
      await f.apiRequest(officer, 'get', `/match-report-versions/${id}`).expect(200)
    ).body.data;
    expect(unchanged).toMatchObject({
      revision: '1',
      refereeName: null,
      match: { state: 'NOT_STARTED', actualKickoff: null },
    });
  });

  it('rolls back a failed save with its receipt and permits an exact explicit retry', async () => {
    const matchId = season.matches[0].matchId;
    const id = (
      await f
        .apiRequest(
          officer,
          'post',
          `/matches/${matchId}/report-versions`,
          { expectedMatchRevision: '1' },
          randomUUID(),
        )
        .expect(201)
    ).body.data.id;
    const path = `/match-report-versions/${id}`;
    const report = (await f.apiRequest(officer, 'get', path).expect(200)).body.data;
    const key = randomUUID();
    const body = {
      expectedRevision: '1',
      expectedCaseRevision: '1',
      content: { refereeName: 'Tên mới' },
    };
    await pool.query(
      `CREATE FUNCTION t013_save_fault() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action_code='MATCH_REPORT_DRAFT_SAVED' AND NEW.object_id='${report.caseId}'::uuid THEN RAISE EXCEPTION 'isolated fixture fault'; END IF; RETURN NEW; END; $$`,
    );
    await pool.query(
      'CREATE TRIGGER t013_save_fault AFTER INSERT ON audit_record FOR EACH ROW EXECUTE FUNCTION t013_save_fault()',
    );
    try {
      const failed = await f.apiRequest(officer, 'patch', path, body, key).expect(500);
      expect(JSON.stringify(failed.body)).not.toMatch(/fixture fault|INSERT|UPDATE|Prisma|stack/);
      const original = (await f.apiRequest(officer, 'get', path).expect(200)).body.data;
      expect(original).toMatchObject({
        revision: '1',
        expectedCaseRevision: '1',
        refereeName: null,
      });
    } finally {
      await pool.query('DROP TRIGGER t013_save_fault ON audit_record');
      await pool.query('DROP FUNCTION t013_save_fault()');
    }
    await f.apiRequest(officer, 'patch', path, body, key).expect(200);
    expect((await f.apiRequest(officer, 'get', path).expect(200)).body.data).toMatchObject({
      revision: '2',
      refereeName: 'Tên mới',
      match: { state: 'NOT_STARTED' },
    });
  });

  it('serializes concurrent creation and rejects future progression without changing current facts', async () => {
    const match = season.matches[0];
    const responses = await Promise.all(
      [1, 2].map(() =>
        f.apiRequest(
          officer,
          'post',
          `/matches/${match.matchId}/report-versions`,
          { expectedMatchRevision: '1' },
          randomUUID(),
        ),
      ),
    );
    expect(responses.map((r) => r.status).sort()).toEqual([201, 409]);
    const versions = (
      await f.apiRequest(officer, 'get', `/matches/${match.matchId}/report-versions`).expect(200)
    ).body;
    expect(versions.meta.total).toBe(1);
    const id = versions.data[0].id;
    await f
      .apiRequest(
        officer,
        'post',
        `/matches/${match.matchId}/progression/start`,
        {
          reportVersionId: id,
          expectedReportRevision: '1',
          expectedMatchRevision: '1',
          reviewedScheduleRevisionId: match.revisionId,
          actualKickoff: '2026-08-22T10:00:00Z',
        },
        randomUUID(),
      )
      .expect(400);
    const report = (await f.apiRequest(officer, 'get', `/match-report-versions/${id}`).expect(200))
      .body.data;
    expect(report).toMatchObject({
      revision: '1',
      match: { state: 'NOT_STARTED', revision: '1', actualKickoff: null, actualEnd: null },
    });
  });

  it('returns all milestone findings across pages and invalidates a reviewed basis after corrected historical eligibility', async () => {
    const match = season.matches[0];
    const id = (
      await f
        .apiRequest(
          officer,
          'post',
          `/matches/${match.matchId}/report-versions`,
          { expectedMatchRevision: '1' },
          randomUUID(),
        )
        .expect(201)
    ).body.data.id;
    const path = `/match-report-versions/${id}`;
    await f
      .apiRequest(
        officer,
        'patch',
        path,
        {
          expectedRevision: '1',
          expectedCaseRevision: '1',
          content: {
            actualKickoff: '2026-08-20T10:00:00.000Z',
            actualEnd: '2026-08-20T12:00:00.000Z',
            appearances: [
              {
                playerId: match.home.playerId,
                clubId: match.home.clubId,
                registrationVersionId: match.home.registrationVersionId,
                matchPositionCode: 'CM',
              },
            ],
          },
        },
        randomUUID(),
      )
      .expect(200);
    const first = (
      await f
        .apiRequest(officer, 'post', `${path}/validate`, { expectedRevision: '2', pageSize: 1 })
        .expect(200)
    ).body;
    const findings = [...first.data.findings];
    await f
      .apiRequest(officer, 'post', `${path}/validate`, {
        expectedRevision: '2',
        pageSize: 1,
        page: 2,
      })
      .expect(400);
    for (let page = 2; page <= first.meta.total; page++) {
      const next = (
        await f
          .apiRequest(officer, 'post', `${path}/validate`, {
            expectedRevision: '2',
            pageSize: 1,
            page,
            reviewedContentDigest: first.data.contentDigest,
            reviewedBasisDigest: first.data.basisDigest,
          })
          .expect(200)
      ).body;
      expect(next.data.basisDigest).toBe(first.data.basisDigest);
      findings.push(...next.data.findings);
    }
    expect(findings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'MATCH_NOT_ENDED' }),
        expect.objectContaining({ code: 'GOALKEEPER_REQUIRED' }),
        expect.objectContaining({ code: 'SCORE_REQUIRED' }),
        expect.objectContaining({ code: 'REFEREE_REQUIRED' }),
      ]),
    );
    expect(new Set(findings.map((finding) => finding.findingId)).size).toBe(
      first.data.blockingCount,
    );
    const retained = await f.database.client.registrationVersion.findUniqueOrThrow({
      where: { id: match.home.registrationVersionId },
    });
    const corrected = await f.database.client.registrationVersion.create({
      data: {
        ...retained,
        officialSnapshot: { basis: { verifiedRegulationVersionId: season.regulationId } },
        id: randomUUID(),
        versionNumber: 3,
        // Exact kickoff equals the exclusive end: it is no longer an eligible appearance.
        playingEnd: new Date('2026-08-20T10:00:00Z'),
      },
    });
    await f.database.client.playerRegistration.update({
      where: { id: match.home.registrationId },
      data: { currentValidatedVersionId: corrected.id },
    });
    await f
      .apiRequest(officer, 'post', `${path}/validate`, {
        expectedRevision: '2',
        reviewedBasisDigest: first.data.basisDigest,
      })
      .expect(409);
    const changed = (
      await f
        .apiRequest(officer, 'post', `${path}/validate`, {
          expectedRevision: '2',
          category: 'REGISTRATION',
        })
        .expect(200)
    ).body;
    expect(changed.data.findings).toEqual(
      expect.arrayContaining([expect.objectContaining({ code: 'REGISTRATION_INELIGIBLE' })]),
    );
    expect(changed.data.blockingCount).toBeGreaterThan(changed.data.findings.length);
    expect(changed.data.totalFindings).toBe(changed.data.blockingCount);
  });

  it('creates and manually saves partial candidates with exact receipt replay and no implied play', async () => {
    const matchId = season.matches[0].matchId;
    const creation = { expectedMatchRevision: '1' };
    const key = randomUUID();
    const made = await f
      .apiRequest(officer, 'post', `/matches/${matchId}/report-versions`, creation, key)
      .expect(201);
    const replay = await f
      .apiRequest(officer, 'post', `/matches/${matchId}/report-versions`, creation, key)
      .expect(201);
    expect(replay.body.data).toEqual(made.body.data);
    const path = `/match-report-versions/${made.body.data.id}`;
    const save = {
      expectedRevision: '1',
      expectedCaseRevision: '1',
      content: {
        actualKickoff: '2026-08-20T10:00:00.000Z',
        actualEnd: '2026-08-20T12:00:00.000Z',
        refereeName: '  Trọng tài   Kiểm thử  ',
        enteredHomeScore: 0,
      },
    };
    const saved = await f.apiRequest(officer, 'patch', path, save, randomUUID()).expect(200);
    expect(saved.body.data.revision).toBe('2');
    const detail = (await f.apiRequest(officer, 'get', path).expect(200)).body.data;
    expect(detail).toMatchObject({
      revision: '2',
      expectedCaseRevision: '2',
      refereeName: 'Trọng tài Kiểm thử',
      enteredHomeScore: 0,
    });
    expect(detail.match).toMatchObject({
      state: 'NOT_STARTED',
      actualKickoff: null,
      actualEnd: null,
    });
    const validation = await f
      .apiRequest(officer, 'post', `${path}/validate`, { expectedRevision: '2', pageSize: 1 })
      .expect(200);
    expect(validation.body.data.blockingCount).toBeGreaterThan(1);
    expect(validation.body.data.findings).toHaveLength(1);
    expect(validation.body.meta.total).toBe(validation.body.data.totalFindings);
    await f
      .apiRequest(
        officer,
        'patch',
        path,
        { ...save, content: { preparedBy: officer.accountId } },
        randomUUID(),
      )
      .expect(400);
    await f
      .apiRequest(
        manager,
        'patch',
        path,
        { expectedRevision: '2', expectedCaseRevision: '2', content: {} },
        randomUUID(),
      )
      .expect(403);
  });

  it('lists and searches approved descriptors after club and stadium master names change', async () => {
    const match = season.matches[0];
    const summary = (
      await f.apiRequest(officer, 'get', `/matches/${match.matchId}/report`).expect(200)
    ).body.data.match;
    await f.database.client.club.update({
      where: { id: match.home.clubId },
      data: { name: 'New live club name', abbreviation: 'NEW' },
    });
    await f.database.client.stadium.update({
      where: { id: summary.schedule.stadium.id },
      data: { name: 'New live stadium name' },
    });
    const path = `/seasons/${season.seasonId}/result-matches`;
    const approved = await f
      .apiRequest(officer, 'get', `${path}?search=${encodeURIComponent(match.home.name)}`)
      .expect(200);
    expect(approved.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: match.matchId,
          homeClub: summary.homeClub,
          awayClub: summary.awayClub,
          schedule: summary.schedule,
        }),
      ]),
    );
    const stadium = await f
      .apiRequest(
        officer,
        'get',
        `${path}?search=${encodeURIComponent(summary.schedule.stadium.name)}`,
      )
      .expect(200);
    expect(stadium.body.data).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: match.matchId })]),
    );
    for (const name of ['New live club name', 'New live stadium name']) {
      const live = await f
        .apiRequest(officer, 'get', `${path}?search=${encodeURIComponent(name)}`)
        .expect(200);
      expect(live.body).toMatchObject({ data: [], meta: { total: 0 } });
    }
  });

  it('shows an explicit empty report for a published Match and conceals it from another actor', async () => {
    const matchId = season.matches[0].matchId;
    const response = await f.apiRequest(officer, 'get', `/matches/${matchId}/report`).expect(200);
    expect(response.body.data).toMatchObject({
      match: { id: matchId, state: 'NOT_STARTED', actualKickoff: null, actualEnd: null },
      reportCase: null,
      pendingVersionId: null,
      officialVersionId: null,
      allowedActions: ['CREATE_REPORT'],
    });
    const outsider = await f.authenticate(f.staff.unprivilegedUser);
    await f.apiRequest(outsider, 'get', `/matches/${matchId}/report`).expect(404);
    const choices = await f.apiRequest(officer, 'get', '/results-seasons').expect(200);
    expect(choices.body.meta).toMatchObject({ total: 1, page: 1, pageSize: 20 });
    expect(choices.body.data.map((s: { id: string }) => s.id)).toEqual([season.seasonId]);
    await f.apiRequest(manager, 'get', `/matches/${matchId}/report`).expect(200);
  });

  it('records actual start/end explicitly, retains candidate separation and exposes complete before/after history', async () => {
    const matchId = season.matches[0].matchId;
    const made = (
      await f
        .apiRequest(
          officer,
          'post',
          `/matches/${matchId}/report-versions`,
          { expectedMatchRevision: '1' },
          randomUUID(),
        )
        .expect(201)
    ).body.data;
    const common = {
      reportVersionId: made.id,
      expectedReportRevision: '1',
      expectedMatchRevision: '1',
      reviewedScheduleRevisionId: season.matches[0].revisionId,
    };
    const key = randomUUID();
    f.clock.set(new Date('2026-08-21T12:00:01.000Z'));
    await f
      .apiRequest(
        officer,
        'post',
        `/matches/${matchId}/progression/start`,
        {
          ...common,
          actualKickoff: '2026-08-20T10:00:00.000Z',
        },
        key,
      )
      .expect(200);
    let report = (
      await f.apiRequest(officer, 'get', `/match-report-versions/${made.id}`).expect(200)
    ).body.data;
    expect(report.match).toMatchObject({
      state: 'IN_PROGRESS',
      actualKickoff: '2026-08-20T10:00:00.000Z',
      actualEnd: null,
    });
    f.clock.set(new Date('2026-08-21T12:00:02.000Z'));
    await f
      .apiRequest(
        officer,
        'post',
        `/matches/${matchId}/progression/end`,
        {
          ...common,
          expectedReportRevision: report.revision,
          expectedMatchRevision: report.match.revision,
          actualEnd: '2026-08-20T12:00:00.000Z',
        },
        randomUUID(),
      )
      .expect(200);
    report = (await f.apiRequest(officer, 'get', `/match-report-versions/${made.id}`).expect(200))
      .body.data;
    expect(report.match).toMatchObject({ state: 'ENDED', actualEnd: '2026-08-20T12:00:00.000Z' });
    expect(report.officialVersionId).toBeNull();
    // Replay the original successful start after the state has advanced.
    await f
      .apiRequest(
        officer,
        'post',
        `/matches/${matchId}/progression/start`,
        {
          ...common,
          actualKickoff: '2026-08-20T10:00:00.000Z',
        },
        key,
      )
      .expect(200);
    const history = await f
      .apiRequest(officer, 'get', `/matches/${matchId}/result-history?pageSize=1`)
      .expect(200);
    expect(history.body.meta.total).toBe(3);
    expect(history.body.data[0]).toMatchObject({
      actionCode: 'MATCH_ACTUAL_ENDED',
      before: { state: 'IN_PROGRESS' },
      after: { state: 'ENDED' },
    });
    const matches = await f
      .apiRequest(officer, 'get', `/seasons/${season.seasonId}/result-matches?matchState=ENDED`)
      .expect(200);
    expect(matches.body.meta.total).toBe(1);
    expect(matches.body.data[0]).toMatchObject({
      id: matchId,
      state: 'ENDED',
      resultState: 'UNOFFICIAL',
    });
  });

  it('saves independent equal-looking own goals, submits only a complete ended report and copies a returned successor', async () => {
    const match = season.matches[0];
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
    const path = `/match-report-versions/${made.id}`;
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
          actualKickoff: '2026-08-20T10:00:00.000Z',
          actualEnd: '2026-08-20T12:00:00.000Z',
        },
        randomUUID(),
      )
      .expect(200);
    const own = await f.database.client.goalType.findFirstOrThrow({
      where: { regulationVersionId: season.regulationId, isOwnGoal: true },
    });
    const goal = {
      appearancePlayerId: match.home.playerId,
      goalTypeId: own.id,
      mainMinute: 45,
      addedMinute: 2,
    };
    const saved = {
      expectedRevision: '2',
      expectedCaseRevision: '2',
      content: {
        appearances: [match.home, match.away].map((c) => ({
          playerId: c.playerId,
          clubId: c.clubId,
          registrationVersionId: c.registrationVersionId,
          matchPositionCode: 'GK',
        })),
        goals: [goal, goal],
        cards: [
          {
            appearancePlayerId: match.away.playerId,
            cardTypeId: season.cardType,
            mainMinute: 90,
            addedMinute: 3,
          },
        ],
        enteredHomeScore: 0,
        enteredAwayScore: 2,
        refereeName: 'Trọng tài Kiểm thử',
        originalReportReference: 'BM3/fixture',
        signatureCrossChecked: true,
      },
    };
    const saveKey = randomUUID();
    await f.apiRequest(officer, 'patch', path, saved, saveKey).expect(200);
    await f.apiRequest(officer, 'patch', path, saved, saveKey).expect(200);
    const detail = (await f.apiRequest(officer, 'get', path).expect(200)).body.data;
    expect(new Set(detail.goals.map((g: { id: string }) => g.id)).size).toBe(2);
    expect(detail).toMatchObject({
      derivedHomeScore: 0,
      derivedAwayScore: 2,
      signatureCheckedBy: officer.accountId,
    });
    const checked = (
      await f
        .apiRequest(officer, 'post', `${path}/validate`, { expectedRevision: detail.revision })
        .expect(200)
    ).body.data;
    expect(checked.findings).toEqual([]);
    const review = {
      expectedRevision: detail.revision,
      expectedCaseRevision: detail.expectedCaseRevision,
      expectedMatchRevision: detail.expectedMatchRevision,
      reviewedContentDigest: checked.contentDigest,
      reviewedBasisDigest: checked.basisDigest,
    };
    await f
      .apiRequest(officer, 'post', `${path}/submit`, {
        ...review,
        reviewedBasisDigest: '0'.repeat(64),
      })
      .expect(409);
    await f.apiRequest(officer, 'post', `${path}/submit`, review).expect(200);
    const submittedHistory = (
      await f
        .apiRequest(
          officer,
          'get',
          `/matches/${match.matchId}/result-history?action=MATCH_REPORT_SUBMITTED`,
        )
        .expect(200)
    ).body.data;
    expect(submittedHistory).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          actorId: officer.accountId,
          before: expect.objectContaining({
            reportVersionId: made.id,
            revision: review.expectedRevision,
            reviewedContentDigest: checked.contentDigest,
            reviewedBasisDigest: checked.basisDigest,
          }),
          after: expect.objectContaining({ reportVersionId: made.id, state: 'PENDING' }),
        }),
      ]),
    );
    const summaryPath = `/matches/${match.matchId}/report`;
    await f
      .apiRequest(officer, 'get', summaryPath)
      .expect(200)
      .expect(({ body }) => {
        expect(body.data.allowedActions).not.toContain('CREATE_REPORT');
      });
    const pending = (await f.apiRequest(officer, 'get', path).expect(200)).body.data;
    expect(pending).toMatchObject({ state: 'PENDING', officialVersionId: null });
    const chooser = (
      await f.apiRequest(officer, 'get', `/seasons/${season.seasonId}/result-matches`).expect(200)
    ).body.data;
    expect(chooser.find((row: { id: string }) => row.id === match.matchId)).toMatchObject({
      pendingVersionId: made.id,
      officialVersionId: null,
    });
    await f
      .apiRequest(
        officer,
        'patch',
        path,
        {
          ...saved,
          expectedRevision: pending.revision,
          expectedCaseRevision: pending.expectedCaseRevision,
        },
        randomUUID(),
      )
      .expect(409);
    await f
      .apiRequest(manager, 'post', `${path}/return`, {
        expectedRevision: pending.revision,
        expectedCaseRevision: pending.expectedCaseRevision,
        submittedVersionId: made.id,
        reason: 'Bổ sung căn cứ',
      })
      .expect(200);
    const returned = (await f.apiRequest(officer, 'get', path).expect(200)).body.data;
    await f
      .apiRequest(officer, 'get', summaryPath)
      .expect(200)
      .expect(({ body }) => {
        expect(body.data.allowedActions).toContain('CREATE_REPORT');
      });
    const successor = (
      await f
        .apiRequest(
          officer,
          'post',
          `/matches/${match.matchId}/report-versions`,
          {
            expectedMatchRevision: returned.expectedMatchRevision,
            expectedCaseRevision: returned.expectedCaseRevision,
            predecessorVersionId: made.id,
          },
          randomUUID(),
        )
        .expect(201)
    ).body.data;
    await f
      .apiRequest(officer, 'get', summaryPath)
      .expect(200)
      .expect(({ body }) => {
        expect(body.data.allowedActions).not.toContain('CREATE_REPORT');
      });
    const next = (
      await f.apiRequest(officer, 'get', `/match-report-versions/${successor.id}`).expect(200)
    ).body.data;
    expect(next).toMatchObject({
      state: 'DRAFT',
      predecessorVersionId: made.id,
      enteredAwayScore: 2,
    });
    expect(next.goals).toHaveLength(2);
    expect(
      next.goals.every(
        (g: { id: string }) => !detail.goals.some((old: { id: string }) => old.id === g.id),
      ),
    ).toBe(true);
    expect(next.contributors.map((c: { id: string }) => c.id)).toContain(officer.accountId);
    expect(next.match.state).toBe('ENDED');
  });
});
