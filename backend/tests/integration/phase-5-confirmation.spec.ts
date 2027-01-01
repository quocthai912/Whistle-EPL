import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { setupPhase3HttpFixture, type Phase3AuthTokens } from './phase-3-fixtures';
import { preparePhase5Workflow } from '../fixtures/phase-5-workflow';
import { waitForBlockedBy } from '../fixtures/test-clock';
import { ProgressionCorrectionsService } from '../../src/match-results/progression-corrections.service';
import type { OfficialDecision } from '../../src/match-results/result-decisions.service';

describe('US2 exact official confirmation through protected HTTP and independent PostgreSQL readers', () => {
  const f = setupPhase3HttpFixture('2026-08-21T12:00:00.000Z');
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  let season: Awaited<ReturnType<typeof preparePhase5Workflow>>;
  let officer: Phase3AuthTokens, manager: Phase3AuthTokens;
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
    officer = await f.authenticate(f.staff.registrationOfficerA);
    manager = await f.authenticate(f.staff.seasonManagerA);
  });
  afterAll(async () => {
    await pool.end();
  });

  async function pending(coeditor = false) {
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
          actualKickoff: '2026-08-20T10:00:00Z',
          actualEnd: '2026-08-20T12:00:00Z',
        },
        randomUUID(),
      )
      .expect(200);
    if (coeditor)
      await f.database.client.seasonRoleAssignment.create({
        data: {
          accountId: manager.accountId,
          seasonId: season.seasonId,
          roleCode: 'RESULTS_OFFICER',
          grantedBy: f.staff.admin,
          grantedAt: await f.database.now(),
        },
      });
    await f
      .apiRequest(
        coeditor ? manager : officer,
        'patch',
        path,
        {
          expectedRevision: '2',
          expectedCaseRevision: '2',
          content: {
            enteredHomeScore: 0,
            enteredAwayScore: 0,
            refereeName: 'Trọng tài độc lập',
            originalReportReference: 'BM3 thử nghiệm US2',
            signatureCrossChecked: true,
            appearances: season.clubs.map((c) => ({
              playerId: c.playerId,
              clubId: c.clubId,
              registrationVersionId: c.registrationVersionId,
              matchPositionCode: 'GK',
            })),
          },
        },
        randomUUID(),
      )
      .expect(200);
    const draft = (await f.apiRequest(officer, 'get', path).expect(200)).body.data;
    const validation = (
      await f
        .apiRequest(officer, 'post', `${path}/validate`, { expectedRevision: draft.revision })
        .expect(200)
    ).body.data;
    expect(validation.blockingCount).toBe(0);
    await f
      .apiRequest(officer, 'post', `${path}/submit`, {
        expectedRevision: draft.revision,
        expectedCaseRevision: draft.expectedCaseRevision,
        expectedMatchRevision: draft.expectedMatchRevision,
        reviewedContentDigest: validation.contentDigest,
        reviewedBasisDigest: validation.basisDigest,
      })
      .expect(200);
    const reviewed = (await f.apiRequest(manager, 'get', path).expect(200)).body.data;
    const input: OfficialDecision = {
      expectedRevision: reviewed.revision,
      expectedCaseRevision: reviewed.expectedCaseRevision,
      expectedMatchRevision: reviewed.expectedMatchRevision,
      submittedVersionId: reviewed.id,
      reviewedContentDigest: reviewed.contentDigest,
      reviewedBasisDigest: reviewed.currentBasisDigest,
    };
    return { id: String(made.id), path, reviewed, input };
  }
  async function observed() {
    // Independent relational reader is the specified persistence/atomic-visibility test seam.
    const state = await pool.query(
      `SELECT m.official_report_version_id::text AS official,s.statistics_revision::text AS revision,
      (SELECT count(*)::int FROM season_result_freeze WHERE season_id=s.id) AS freezes,
      (SELECT count(*)::int FROM club_season_stats WHERE season_id=s.id) AS clubs,
      (SELECT count(*)::int FROM player_season_stats WHERE season_id=s.id) AS players
      FROM match m JOIN season s ON s.id=m.season_id WHERE m.id=$1`,
      [season.matches[0].matchId],
    );
    return state.rows[0];
  }
  it('confirms once, freezes first basis and replays the exact receipt after state and trusted time advance', async () => {
    const report = await pending();
    const key = randomUUID();
    expect(await observed()).toEqual({
      official: null,
      revision: '0',
      freezes: 0,
      clubs: 0,
      players: 0,
    });
    const result = await f
      .apiRequest(manager, 'post', `${report.path}/confirm`, report.input, key)
      .expect(200);
    expect(result.body.data).toMatchObject({ id: report.id, relatedId: season.matches[0].matchId });
    f.clock.set(new Date('2026-08-21T12:01:00Z'));
    const replay = await f
      .apiRequest(manager, 'post', `${report.path}/confirm`, report.input, key)
      .expect(200);
    expect(replay.body.data).toEqual(result.body.data);
    expect(await observed()).toEqual({
      official: report.id,
      revision: '1',
      freezes: 1,
      clubs: 2,
      players: 2,
    });
    const clubs = await pool.query(
      'SELECT played,wins,draws,losses,points::text,source_revision::text FROM club_season_stats WHERE season_id=$1',
      [season.seasonId],
    );
    expect(clubs.rows).toEqual([
      { played: 1, wins: 0, draws: 1, losses: 0, points: '1', source_revision: '1' },
      { played: 1, wins: 0, draws: 1, losses: 0, points: '1', source_revision: '1' },
    ]);
    const players = await pool.query(
      'SELECT goals,clean_sheets,source_revision::text FROM player_season_stats WHERE season_id=$1',
      [season.seasonId],
    );
    expect(players.rows).toEqual([
      { goals: 0, clean_sheets: 1, source_revision: '1' },
      { goals: 0, clean_sheets: 1, source_revision: '1' },
    ]);
    const freeze = await pool.query(
      'SELECT first_official_report_version_id::text,ranking_regulation_version_id::text FROM season_result_freeze WHERE season_id=$1',
      [season.seasonId],
    );
    expect(freeze.rows[0]).toEqual({
      first_official_report_version_id: report.id,
      ranking_regulation_version_id: season.regulationId,
    });
    await f
      .apiRequest(
        manager,
        'post',
        `${report.path}/confirm`,
        { ...report.input, reviewedContentDigest: 'c'.repeat(64) },
        key,
      )
      .expect(409);
    const history = (
      await f
        .apiRequest(manager, 'get', `/matches/${season.matches[0].matchId}/result-history`)
        .expect(200)
    ).body.data;
    expect(
      history.filter(
        (row: { actionCode: string }) => row.actionCode === 'OFFICIAL_RESULT_CONFIRMED',
      ),
    ).toHaveLength(1);
  });
  it('excludes an actual coeditor even when that account is an assigned Manager', async () => {
    const report = await pending(true);
    await f
      .apiRequest(manager, 'post', `${report.path}/confirm`, report.input, randomUUID())
      .expect(403);
    expect(await observed()).toMatchObject({ official: null, revision: '0', freezes: 0 });
  });
  it('rolls back pointer, freeze, projections, audit and receipt when required official audit fails, then permits same-key retry', async () => {
    const report = await pending();
    const key = randomUUID();
    const before = await observed();
    await pool.query(
      `CREATE FUNCTION t022_audit_fault() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action_code='OFFICIAL_RESULT_CONFIRMED' THEN RAISE EXCEPTION 'PRIVATE_T022_FAILURE'; END IF; RETURN NEW; END; $$; CREATE TRIGGER t022_audit_fault BEFORE INSERT ON audit_record FOR EACH ROW EXECUTE FUNCTION t022_audit_fault()`,
    );
    try {
      const failure = await f
        .apiRequest(manager, 'post', `${report.path}/confirm`, report.input, key)
        .expect(500);
      expect(JSON.stringify(failure.body)).not.toMatch(/PRIVATE_T022_FAILURE|Prisma|INSERT|stack/);
      expect(await observed()).toEqual(before);
      expect((await f.apiRequest(officer, 'get', report.path).expect(200)).body.data.state).toBe(
        'PENDING',
      );
      expect(
        (
          await pool.query('SELECT count(*)::int AS n FROM command_receipt WHERE request_key=$1', [
            key,
          ])
        ).rows[0].n,
      ).toBe(0);
    } finally {
      await pool.query(
        'DROP TRIGGER t022_audit_fault ON audit_record; DROP FUNCTION t022_audit_fault()',
      );
    }
    await f.apiRequest(manager, 'post', `${report.path}/confirm`, report.input, key).expect(200);
    expect(await observed()).toMatchObject({ official: report.id, revision: '1' });
  });
  it('blocks initial confirmation while a separately submitted factual reversal is pending', async () => {
    const report = await pending();
    const reversals = f.app.get(ProgressionCorrectionsService);
    const fixtureScope = {
      principal: { kind: 'session' as const, accountId: officer.accountId },
      locks: [],
      authority: async () => {},
    };
    const made = await reversals.create(
      fixtureScope,
      season.matches[0].matchId,
      {
        expectedMatchRevision: report.input.expectedMatchRevision,
        reviewedScheduleRevisionId: season.matches[0].revisionId,
        reviewedReportVersionId: report.id,
        proposedState: 'IN_PROGRESS',
        correctionReason: 'Giờ kết thúc bị ghi nhầm',
        supportingBasis: 'Đối chiếu báo cáo gốc thử nghiệm',
      },
      randomUUID(),
    );
    const assessment = await reversals.inspect(fixtureScope, made.data.id);
    const proposalCase = await f.database.client.matchProgressionCorrectionCase.findUniqueOrThrow({
      where: { id: assessment.version.caseId },
    });
    await reversals.submit(fixtureScope, made.data.id, {
      expectedRevision: assessment.version.revision.toString(),
      expectedCaseRevision: proposalCase.revision.toString(),
      expectedMatchRevision: assessment.match.revision.toString(),
      reviewedContentDigest: assessment.contentDigest,
      reviewedBasisDigest: assessment.basisDigest,
    });
    await f
      .apiRequest(manager, 'post', `${report.path}/confirm`, report.input, randomUUID())
      .expect(409);
    expect(await observed()).toMatchObject({ official: null, revision: '0', freezes: 0 });
  });
  it('rechecks current authority after an observed season-lock wait', async () => {
    const report = await pending();
    const blocker = await pool.connect();
    await blocker.query('BEGIN');
    const blockerPid = (await blocker.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
    await blocker.query('SELECT id FROM season WHERE id=$1 FOR UPDATE', [season.seasonId]);
    const response = f
      .apiRequest(manager, 'post', `${report.path}/confirm`, report.input, randomUUID())
      .then((result) => result);
    try {
      await waitForBlockedBy(pool, blockerPid);
      await pool.query(
        'UPDATE season_role_assignment SET revoked_at=clock_timestamp() WHERE account_id=$1 AND season_id=$2',
        [manager.accountId, season.seasonId],
      );
    } finally {
      await blocker.query('ROLLBACK');
      blocker.release();
    }
    expect((await response).status).toBe(404);
    expect(await observed()).toMatchObject({ official: null, revision: '0', freezes: 0 });
  });
  it('rejects missing receipts, forged fields and stale exact-review proofs', async () => {
    const report = await pending();
    await f.apiRequest(manager, 'post', `${report.path}/confirm`, report.input).expect(400);
    await f
      .apiRequest(
        manager,
        'post',
        `${report.path}/confirm`,
        { ...report.input, decidedBy: manager.accountId },
        randomUUID(),
      )
      .expect(400);
    await f
      .apiRequest(
        manager,
        'post',
        `${report.path}/confirm`,
        { ...report.input, reviewedBasisDigest: 'c'.repeat(64) },
        randomUUID(),
      )
      .expect(409);
    expect(await observed()).toMatchObject({ official: null, revision: '0', freezes: 0 });
  });

  it('denies receipt replay after deciding Manager role is revoked without disclosing outcome', async () => {
    const report = await pending();
    const key = randomUUID();
    await f.apiRequest(manager, 'post', `${report.path}/confirm`, report.input, key).expect(200);
    await f.database.client.seasonRoleAssignment.updateMany({
      where: { accountId: manager.accountId, seasonId: season.seasonId, revokedAt: null },
      data: { revokedAt: await f.database.now() },
    });
    const replay = await f
      .apiRequest(manager, 'post', `${report.path}/confirm`, report.input, key)
      .expect(404);
    expect(replay.body.data).toBeUndefined();
    expect(JSON.stringify(replay.body)).not.toContain(report.id);
    expect(await observed()).toMatchObject({ official: report.id, revision: '1', freezes: 1 });
  });

  async function completeSnapshot(matchId: string, versionId: string, key: string) {
    const row = await pool.query(
      `SELECT m.official_report_version_id::text AS official, m.revision::text AS match_rev,
        v.state AS report_state, v.revision::text AS report_rev,
        s.statistics_revision::text AS stats_rev,
        (SELECT count(*)::int FROM season_result_freeze WHERE season_id=s.id) AS freezes,
        (SELECT count(*)::int FROM club_season_stats WHERE season_id=s.id) AS clubs,
        (SELECT count(*)::int FROM player_season_stats WHERE season_id=s.id) AS players,
        (SELECT count(*)::int FROM audit_record WHERE season_id=s.id AND action_code='OFFICIAL_RESULT_CONFIRMED') AS audits,
        (SELECT count(*)::int FROM command_receipt WHERE request_key=$3) AS receipts,
        (SELECT sc.needs_reconfirmation FROM season_summary_case sc WHERE sc.season_id=s.id) AS summary_reconfirm,
        (SELECT sc.revision::text FROM season_summary_case sc WHERE sc.season_id=s.id) AS summary_rev
       FROM match m JOIN season s ON s.id=m.season_id JOIN match_report_version v ON v.id=$2
       WHERE m.id=$1`,
      [matchId, versionId, key],
    );
    return row.rows[0];
  }

  for (const probe of [
    {
      name: 'freeze insert',
      table: 'season_result_freeze',
      trigger: 't027_freeze_fault',
      event: 'BEFORE INSERT',
      condition: 'TRUE',
    },
    {
      name: 'official match pointer update',
      table: 'match',
      trigger: 't027_match_pointer_fault',
      event: 'BEFORE UPDATE',
      condition: 'NEW.official_report_version_id IS NOT NULL',
    },
    {
      name: 'club projection insert',
      table: 'club_season_stats',
      trigger: 't027_club_stats_fault',
      event: 'BEFORE INSERT',
      condition: 'TRUE',
    },
    {
      name: 'player projection insert',
      table: 'player_season_stats',
      trigger: 't027_player_stats_fault',
      event: 'BEFORE INSERT',
      condition: 'TRUE',
    },
    {
      name: 'command receipt write',
      table: 'command_receipt',
      trigger: 't027_receipt_fault',
      event: 'BEFORE INSERT',
      condition: "NEW.action_code = 'OFFICIAL_RESULT_CONFIRMED'",
    },
    {
      name: 'command receipt completion update',
      table: 'command_receipt',
      trigger: 't027_receipt_complete_fault',
      event: 'BEFORE UPDATE',
      condition:
        "NEW.action_code = 'OFFICIAL_RESULT_CONFIRMED' AND NEW.outcome_state = 'COMPLETED'",
    },
  ] as const) {
    it(`rolls back all official effects on ${probe.name} failure and succeeds cleanly on same-key retry`, async () => {
      const report = await pending();
      const key = randomUUID();
      const before = await completeSnapshot(season.matches[0].matchId, report.id, key);
      await pool.query(
        `CREATE FUNCTION ${probe.trigger}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF ${probe.condition} THEN RAISE EXCEPTION 'PRIVATE_T027_${probe.trigger}'; END IF; RETURN NEW; END; $$;
         CREATE TRIGGER ${probe.trigger} ${probe.event} ON ${probe.table} FOR EACH ROW EXECUTE FUNCTION ${probe.trigger}()`,
      );
      try {
        const failure = await f
          .apiRequest(manager, 'post', `${report.path}/confirm`, report.input, key)
          .expect(500);
        expect(JSON.stringify(failure.body)).not.toMatch(
          /PRIVATE_T027_|Prisma|INSERT|UPDATE|stack/,
        );
        expect(await completeSnapshot(season.matches[0].matchId, report.id, key)).toEqual(before);
      } finally {
        await pool.query(
          `DROP TRIGGER IF EXISTS ${probe.trigger} ON ${probe.table}; DROP FUNCTION IF EXISTS ${probe.trigger}()`,
        );
      }
      await f.apiRequest(manager, 'post', `${report.path}/confirm`, report.input, key).expect(200);
      expect(await completeSnapshot(season.matches[0].matchId, report.id, key)).toMatchObject({
        official: report.id,
        report_state: 'CONFIRMED',
        stats_rev: '1',
        freezes: 1,
        clubs: 2,
        players: 2,
        audits: 1,
        receipts: 1,
      });
    });
  }

  it('rolls back all official effects when summary source-change update fails and succeeds on same-key retry', async () => {
    const report = await pending();
    const key = randomUUID();
    const summaryCaseId = randomUUID();
    const summaryVersionId = randomUUID();
    const now = await f.database.now();
    await f.database.client.seasonSummaryCase.create({
      data: { id: summaryCaseId, seasonId: season.seasonId, needsReconfirmation: false },
    });
    await f.database.client.seasonSummaryVersion.create({
      data: {
        id: summaryVersionId,
        caseId: summaryCaseId,
        seasonId: season.seasonId,
        versionNumber: 1,
        state: 'DRAFT',
        preparedBy: officer.accountId,
        basisStatisticsRevision: 0n,
        reportDate: new Date('2026-12-11T00:00:00.000Z'),
        sourceSnapshot: {
          basis: {
            regulationVersionId: season.regulationId,
            officialReportVersionIds: [],
            rankingResolutionVersionIds: [],
          },
          content: {
            schemaVersion: 1,
            seasonName: 'Confirmation Fault Fixture',
            podium: [
              { position: 1, label: 'Vô địch', clubs: [], absenceLabel: 'Không có' },
              { position: 2, label: 'Á quân', clubs: [], absenceLabel: 'Không có' },
              { position: 3, label: 'Hạng ba', clubs: [], absenceLabel: 'Không có' },
            ],
            relegated: [],
            relegatedAbsence: 'Không có',
            topScorer: { value: null, recipients: [], absenceLabel: 'Không có' },
            goldenGlove: { value: null, recipients: [], absenceLabel: 'Không có' },
            totalCompetitionGoals: 0,
          },
        },
      },
    });
    await f.database.client.seasonSummaryVersion.update({
      where: { id: summaryVersionId },
      data: { state: 'SUBMITTED', submittedAt: now },
    });
    await f.database.client.seasonSummaryVersion.update({
      where: { id: summaryVersionId },
      data: { state: 'CONFIRMED', decidedBy: manager.accountId, decidedAt: now },
    });
    await f.database.client.seasonSummaryCase.update({
      where: { id: summaryCaseId },
      data: { currentConfirmedVersionId: summaryVersionId },
    });
    const before = await completeSnapshot(season.matches[0].matchId, report.id, key);
    await pool.query(
      `CREATE FUNCTION t027_summary_fault() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.needs_reconfirmation IS TRUE THEN RAISE EXCEPTION 'PRIVATE_T027_SUMMARY'; END IF; RETURN NEW; END; $$;
       CREATE TRIGGER t027_summary_fault BEFORE UPDATE ON season_summary_case FOR EACH ROW EXECUTE FUNCTION t027_summary_fault()`,
    );
    try {
      const failure = await f
        .apiRequest(manager, 'post', `${report.path}/confirm`, report.input, key)
        .expect(500);
      expect(JSON.stringify(failure.body)).not.toMatch(/PRIVATE_T027_SUMMARY|Prisma|UPDATE|stack/);
      expect(await completeSnapshot(season.matches[0].matchId, report.id, key)).toEqual(before);
    } finally {
      await pool.query(
        'DROP TRIGGER IF EXISTS t027_summary_fault ON season_summary_case; DROP FUNCTION IF EXISTS t027_summary_fault()',
      );
    }
    await f.apiRequest(manager, 'post', `${report.path}/confirm`, report.input, key).expect(200);
    expect(await completeSnapshot(season.matches[0].matchId, report.id, key)).toMatchObject({
      official: report.id,
      report_state: 'CONFIRMED',
      stats_rev: '1',
      freezes: 1,
      clubs: 2,
      players: 2,
      audits: 1,
      receipts: 1,
      summary_reconfirm: true,
    });
  });
});
