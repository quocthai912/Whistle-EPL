import { randomUUID } from 'node:crypto';
import { ApplicationError } from '../../src/platform/application-error';
import { Pool, type PoolClient } from 'pg';
import { DatabaseService } from '../../src/platform/database.service';
import {
  BusinessExecutionService,
  type BusinessExecutionScope,
} from '../../src/platform/business-execution';
import { MatchReportsService } from '../../src/match-results/match-reports.service';
import { RegulationActivationService } from '../../src/season-regulations/regulation-activation.service';
import { createSeasonDependenciesService } from '../../src/app.module';
import { AuditWriterService } from '../../src/audit/audit-writer.service';
import { MatchProgressionService } from '../../src/match-results/match-progression.service';
import { ResultDecisionsService } from '../../src/match-results/result-decisions.service';
import { SeasonStatistics } from '../../src/statistics-reporting/season-statistics.service';
import { ProgressionCorrectionsService } from '../../src/match-results/progression-corrections.service';
import { ScheduleReconciliationService } from '../../src/scheduling/schedule-reconciliation.service';
import { SummaryEligibilityService } from '../../src/statistics-reporting/summary-eligibility.service';
import { ResultImpactService } from '../../src/match-results/result-impact.service';
import {
  resultMasterImpactIds,
  officialResultFreezeProvider,
  referencedCatalogUsageProvider,
} from '../../src/match-results/results-dependency-facts';
import { assertIsolatedTarget } from '../fixtures/isolated-target.guard';
import { createPhase1Fixtures, resetPhase1Fixtures } from '../fixtures/phase-1-fixtures';
import { createPhase5SchemaSeason, phase5ReportFixtures } from '../fixtures/phase-5-schema';
import { TestClock } from '../fixtures/test-clock';

describe('Saved Results application commands on PostgreSQL', () => {
  const url = assertIsolatedTarget(process.env.TEST_DATABASE_URL ?? '');
  const database = new DatabaseService(url);
  const pool = new Pool({ connectionString: url });
  let reports: MatchReportsService;
  let progression: MatchProgressionService;
  let decisions: ResultDecisionsService;
  let reversals: ProgressionCorrectionsService;
  let base: Awaited<ReturnType<typeof createPhase1Fixtures>>;
  let season: Awaited<ReturnType<typeof createPhase5SchemaSeason>>;
  let report: { caseId: string; versionId: string; matchId: string };
  let scope: BusinessExecutionScope;

  beforeAll(async () => {
    await resetPhase1Fixtures(url, 'RESET_ISOLATED_TEST_DATABASE');
    base = await createPhase1Fixtures(url);
    const audit = new AuditWriterService();
    const dependencies = await createSeasonDependenciesService(database);
    const activation = new RegulationActivationService(dependencies, audit);
    const summaries = new SummaryEligibilityService(audit, dependencies);
    const execution = new BusinessExecutionService(database);
    reports = new MatchReportsService(execution, activation, audit);
    progression = new MatchProgressionService(execution, activation, audit);
    decisions = new ResultDecisionsService(
      execution,
      activation,
      audit,
      new SeasonStatistics(),
      new ScheduleReconciliationService(audit),
      new ResultImpactService(audit, summaries),
      summaries,
    );
    reversals = new ProgressionCorrectionsService(execution, activation, audit);
  });
  beforeEach(async () => {
    const db = await pool.connect();
    try {
      season = await createPhase5SchemaSeason(
        db,
        base.accounts[4].id,
        base.accounts[2].id,
        randomUUID().slice(0, 8).toUpperCase(),
      );
      await database.client.season.update({
        where: { id: season.seasonId },
        data: { currentRegulationVersionId: season.regulationId },
      });
      for (const club of season.clubs) {
        // Controlled upstream fixture, not evidence of UC05 acceptance.
        const accepted = await database.client.clubApplicationVersion.create({
          data: {
            seasonId: season.seasonId,
            caseId: club.applicationId,
            versionNumber: 2,
            preparedBy: base.accounts[4].id,
            state: 'APPROVED',
          },
        });
        await database.client.clubApplication.update({
          where: { id: club.applicationId },
          data: { currentAcceptedVersionId: accepted.id },
        });
        const registrationVersionId = randomUUID();
        await database.client.registrationVersion.create({
          data: {
            id: registrationVersionId,
            seasonId: season.seasonId,
            caseId: club.registrationId,
            versionNumber: 2,
            preparedBy: base.accounts[4].id,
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
            verifiedBy: base.accounts[4].id,
            verifiedAt: new Date('2026-07-26T00:00:00Z'),
            officialSnapshot: { basis: { verifiedRegulationVersionId: season.regulationId } },
          },
        });
        await database.client.playerRegistration.update({
          where: { id: club.registrationId },
          data: { currentValidatedVersionId: registrationVersionId },
        });
        club.registrationVersionId = registrationVersionId;
      }
      await database.client.seasonRoleAssignment.create({
        data: {
          accountId: base.accounts[4].id,
          seasonId: season.seasonId,
          roleCode: 'RESULTS_OFFICER',
          grantedBy: base.accounts[0].id,
          grantedAt: new Date(),
        },
      });
      await database.client.seasonRoleAssignment.create({
        data: {
          accountId: base.accounts[2].id,
          seasonId: season.seasonId,
          roleCode: 'SEASON_MANAGER',
          grantedBy: base.accounts[0].id,
          grantedAt: new Date(),
        },
      });
      scope = {
        principal: { kind: 'session', accountId: base.accounts[4].id },
        locks: [{ kind: 'season', key: season.seasonId, mode: 'exclusive' }],
        authority: async () => {},
      };
    } finally {
      db.release();
    }
  });
  afterAll(async () => {
    await database.close();
    await pool.end();
  });

  async function savedReport(complete = false) {
    const db = await pool.connect();
    try {
      const fixtures = phase5ReportFixtures(db, base.accounts[4].id, season);
      const saved = complete ? await fixtures.pending(false) : await fixtures.draft();
      await db.query('UPDATE match_report_case SET current_draft_version_id=$1 WHERE id=$2', [
        saved.versionId,
        saved.caseId,
      ]);
      return saved;
    } finally {
      db.release();
    }
  }

  async function recognizeSaved() {
    report = await savedReport(true);
    let reviewed = await reports.validate(scope, report.versionId, { expectedRevision: '1' });
    await reports.submit(scope, report.versionId, {
      expectedRevision: '1',
      expectedCaseRevision: '1',
      expectedMatchRevision: '2',
      reviewedContentDigest: reviewed.contentDigest,
      reviewedBasisDigest: reviewed.basisDigest,
    });
    reviewed = await reports.validate(scope, report.versionId, { expectedRevision: '2' });
    const manager = {
      ...scope,
      principal: { kind: 'session' as const, accountId: base.accounts[2].id },
    };
    await decisions.confirm(
      manager,
      report.versionId,
      {
        expectedRevision: '2',
        expectedCaseRevision: '2',
        expectedMatchRevision: '2',
        submittedVersionId: report.versionId,
        reviewedContentDigest: reviewed.contentDigest,
        reviewedBasisDigest: reviewed.basisDigest,
      },
      randomUUID(),
    );
    return manager;
  }
  it('allows explicit card replacement in a correction while retaining omitted goals and the official report', async () => {
    const manager = await recognizeSaved();
    const originalId = report.versionId;
    const originalCard = await database.client.cardEvent.findFirstOrThrow({
      where: { reportVersionId: originalId },
    });
    const correction = await reports.createCorrection(
      manager,
      report.matchId,
      {
        expectedMatchRevision: '3',
        expectedCaseRevision: '3',
        baseOfficialReportVersionId: originalId,
        correctionReason: 'Correct the retained card event',
      },
      randomUUID(),
    );
    const correctionId = correction.data.id;
    const card = await database.client.cardEvent.findFirstOrThrow({
      where: { reportVersionId: correctionId },
      include: { appearance: true },
    });
    const goals = await database.client.goalEvent.findMany({
      where: { reportVersionId: correctionId },
      orderBy: { id: 'asc' },
    });
    await reports.save(
      manager,
      correctionId,
      {
        expectedRevision: '1',
        expectedCaseRevision: '4',
        content: {
          cards: [
            {
              id: card.id,
              appearancePlayerId: card.appearance.playerId,
              cardTypeId: card.cardTypeId,
              mainMinute: 47,
              addedMinute: 0,
            },
          ],
        },
      },
      randomUUID(),
    );
    expect(
      await database.client.cardEvent.findUniqueOrThrow({ where: { id: card.id } }),
    ).toMatchObject({ mainMinute: 47, addedMinute: 0 });
    expect(
      await database.client.goalEvent.findMany({
        where: { reportVersionId: correctionId },
        orderBy: { id: 'asc' },
      }),
    ).toEqual(goals);
    expect(
      await database.client.cardEvent.findUniqueOrThrow({ where: { id: originalCard.id } }),
    ).toEqual(originalCard);
    expect(
      await database.client.match.findUniqueOrThrow({ where: { id: report.matchId } }),
    ).toMatchObject({ officialReportVersionId: originalId });
  });
  it('rolls back a real confirmation and its receipt when authority is revoked by its audit append', async () => {
    report = await savedReport(true);
    let reviewed = await reports.validate(scope, report.versionId, { expectedRevision: '1' });
    await reports.submit(scope, report.versionId, {
      expectedRevision: '1',
      expectedCaseRevision: '1',
      expectedMatchRevision: '2',
      reviewedContentDigest: reviewed.contentDigest,
      reviewedBasisDigest: reviewed.basisDigest,
    });
    const manager = {
      ...scope,
      principal: { kind: 'session' as const, accountId: base.accounts[2].id },
    };
    reviewed = await reports.validate(manager, report.versionId, { expectedRevision: '2' });
    const intent = {
      expectedRevision: '2',
      expectedCaseRevision: '2',
      expectedMatchRevision: '2',
      submittedVersionId: report.versionId,
      reviewedContentDigest: reviewed.contentDigest,
      reviewedBasisDigest: reviewed.basisDigest,
    };
    const key = randomUUID();
    await pool.query(
      `CREATE FUNCTION test_revoke_result_decider() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action_code='OFFICIAL_RESULT_CONFIRMED' AND NEW.object_id='${report.caseId}'::uuid THEN UPDATE season_role_assignment SET revoked_at=clock_timestamp() WHERE account_id='${base.accounts[2].id}'::uuid AND season_id='${season.seasonId}'::uuid; END IF; RETURN NEW; END; $$; CREATE TRIGGER test_revoke_result_decider AFTER INSERT ON audit_record FOR EACH ROW EXECUTE FUNCTION test_revoke_result_decider()`,
    );
    try {
      await expect(decisions.confirm(manager, report.versionId, intent, key)).rejects.toMatchObject(
        { code: 'NOT_FOUND' },
      );
      expect(
        await database.client.match.findUniqueOrThrow({ where: { id: report.matchId } }),
      ).toMatchObject({ officialReportVersionId: null, revision: 2n });
      expect(
        await database.client.matchReportVersion.findUniqueOrThrow({
          where: { id: report.versionId },
        }),
      ).toMatchObject({ state: 'PENDING', revision: 2n });
      expect(
        await database.client.season.findUniqueOrThrow({ where: { id: season.seasonId } }),
      ).toMatchObject({ statisticsRevision: 0n, statisticsBasisDigest: null });
      expect(
        await database.client.seasonResultFreeze.count({ where: { seasonId: season.seasonId } }),
      ).toBe(0);
      expect(await database.client.commandReceipt.count({ where: { requestKey: key } })).toBe(0);
    } finally {
      await pool.query(
        'DROP TRIGGER test_revoke_result_decider ON audit_record; DROP FUNCTION test_revoke_result_decider()',
      );
    }
    const confirmed = await decisions.confirm(manager, report.versionId, intent, key);
    expect(await decisions.confirm(manager, report.versionId, intent, key)).toEqual(confirmed);
  });

  it('submits a historical report while atomically activating a compatible due regulation', async () => {
    report = await savedReport(true);
    const reviewed = await reports.validate(scope, report.versionId, { expectedRevision: '1' });
    expect(reviewed.findings).toEqual([]);
    const db = database.client;
    const current = await db.regulationVersion.findUniqueOrThrow({
      where: { id: season.regulationId },
    });
    const waiting = await db.regulationVersion.create({
      data: {
        ...current,
        id: randomUUID(),
        versionNumber: 3,
        state: 'DRAFT',
        submittedAt: null,
        approvedAt: null,
        decidedAt: null,
        decidedBy: null,
        activeFrom: null,
        effectiveMode: 'SCHEDULED',
        proposedEffectiveAt: new Date('2026-09-01T00:00:00Z'),
      },
    });
    await db.rankingPriority.createMany({
      data: (await db.rankingPriority.findMany({ where: { versionId: current.id } })).map(
        (row) => ({ ...row, versionId: waiting.id }),
      ),
    });
    await db.goalType.createMany({
      data: (await db.goalType.findMany({ where: { regulationVersionId: current.id } })).map(
        (row) => ({ ...row, id: randomUUID(), regulationVersionId: waiting.id }),
      ),
    });
    await db.cardType.createMany({
      data: (await db.cardType.findMany({ where: { regulationVersionId: current.id } })).map(
        (row) => ({ ...row, id: randomUUID(), regulationVersionId: waiting.id }),
      ),
    });
    await db.registrationWindow.createMany({
      data: ['CLUB_APPLICATION', 'PLAYER_CHANGE'].map((intakeKind) => ({
        regulationVersionId: waiting.id,
        intakeKind,
        opensAt: new Date('2026-06-01T00:00:00Z'),
        closesAt: new Date('2026-07-31T00:00:00Z'),
      })),
    });
    await db.regulationVersion.update({
      where: { id: waiting.id },
      data: {
        state: 'APPROVED_WAITING',
        submittedAt: current.submittedAt,
        approvedAt: current.approvedAt,
        decidedAt: current.decidedAt,
        decidedBy: current.decidedBy,
      },
    });
    await reports.submit(scope, report.versionId, {
      expectedRevision: '1',
      expectedCaseRevision: '1',
      expectedMatchRevision: '2',
      reviewedContentDigest: reviewed.contentDigest,
      reviewedBasisDigest: reviewed.basisDigest,
    });
    expect(
      await db.regulationVersion.findUniqueOrThrow({ where: { id: waiting.id } }),
    ).toMatchObject({ state: 'EFFECTIVE' });
    expect(
      await db.regulationVersion.findUniqueOrThrow({ where: { id: current.id } }),
    ).toMatchObject({ state: 'SUPERSEDED' });
    expect(
      await db.matchReportVersion.findUniqueOrThrow({ where: { id: report.versionId } }),
    ).toMatchObject({ state: 'PENDING', regulationVersionId: current.id });
  });

  it('rejects an end without kickoff as invalid input before persisting a sparse draft edit', async () => {
    report = await savedReport(true);
    const key = randomUUID();
    await expect(
      reports.save(
        scope,
        report.versionId,
        {
          expectedRevision: '1',
          expectedCaseRevision: '1',
          content: { actualKickoff: null },
        },
        key,
      ),
    ).rejects.toMatchObject({ status: 400, code: 'VALIDATION_FAILED' });
    expect(await database.client.commandReceipt.count({ where: { requestKey: key } })).toBe(0);
    const retained = await database.client.matchReportVersion.findUniqueOrThrow({
      where: { id: report.versionId },
    });
    expect(retained).toMatchObject({
      revision: 1n,
      actualKickoff: new Date('2026-08-20T10:00:00Z'),
      actualEnd: new Date('2026-08-20T12:00:00Z'),
    });
    // Independent incomplete fixture: no retained card catalog constrains clearing kickoff.
    await database.client.cardEvent.deleteMany({ where: { reportVersionId: report.versionId } });
    await reports.save(
      scope,
      report.versionId,
      {
        expectedRevision: '1',
        expectedCaseRevision: '1',
        content: { actualKickoff: null, actualEnd: null, goals: [] },
      },
      randomUUID(),
    );
    await reports.save(
      scope,
      report.versionId,
      {
        expectedRevision: '2',
        expectedCaseRevision: '2',
        content: { actualKickoff: '2026-08-20T10:00:00Z' },
      },
      randomUUID(),
    );
  });
  it('rejects mutations through a Draft that is no longer selected by its case', async () => {
    report = await savedReport(true);
    const saveKey = randomUUID(),
      progressionKey = randomUUID();
    await database.client.matchReportCase.update({
      where: { id: report.caseId },
      data: { currentDraftVersionId: null },
    });
    const reviewed = await reports.validate(scope, report.versionId, { expectedRevision: '1' });
    await expect(
      reports.save(
        scope,
        report.versionId,
        {
          expectedRevision: '1',
          expectedCaseRevision: '1',
          content: { refereeName: 'Unselected Draft edit' },
        },
        saveKey,
      ),
    ).rejects.toMatchObject({ code: 'STATE_CONFLICT' });
    await expect(
      reports.submit(scope, report.versionId, {
        expectedRevision: '1',
        expectedCaseRevision: '1',
        expectedMatchRevision: '2',
        reviewedContentDigest: reviewed.contentDigest,
        reviewedBasisDigest: reviewed.basisDigest,
      }),
    ).rejects.toMatchObject({ code: 'STATE_CONFLICT' });
    await expect(
      progression.record(
        scope,
        report.versionId,
        {
          kind: 'CORRECT_TIMES',
          expectedRevision: '1',
          expectedMatchRevision: '2',
          reviewedScheduleRevisionId: season.matches[0].revisionId,
          actualKickoff: '2026-08-20T10:05:00.000Z',
          actualEnd: '2026-08-20T12:00:00.000Z',
          correctionReason: 'Correct actual kickoff',
          supportingBasis: 'Referee chronology',
        },
        progressionKey,
      ),
    ).rejects.toMatchObject({ code: 'STATE_CONFLICT' });
    expect(
      await database.client.matchReportVersion.findUniqueOrThrow({
        where: { id: report.versionId },
      }),
    ).toMatchObject({ state: 'DRAFT', revision: 1n });
    expect(
      await database.client.commandReceipt.count({
        where: { requestKey: { in: [saveKey, progressionKey] } },
      }),
    ).toBe(0);
  });

  it('returns every blocking finding for an incomplete saved report without changing facts', async () => {
    report = await savedReport();
    const result = await reports.validate(scope, report.versionId, {
      expectedRevision: '1',
      pageSize: 2,
    });
    expect(result).toMatchObject({ versionId: report.versionId, validatedRevision: '1' });
    expect(result.blockingCount).toBeGreaterThan(2);
    expect(result.findings).toHaveLength(2);
    const pages = [];
    for (let page = 1; page <= Math.ceil(result.totalFindings / 2); page++) {
      const next = await reports.validate(scope, report.versionId, {
        expectedRevision: '1',
        page,
        pageSize: 2,
        reviewedContentDigest: result.contentDigest,
        reviewedBasisDigest: result.basisDigest,
      });
      pages.push(...next.findings);
    }
    expect(new Set(pages.map((f) => f.findingId)).size).toBe(result.totalFindings);
    expect(pages.map((f) => f.code)).toEqual(
      expect.arrayContaining([
        'MATCH_NOT_ENDED',
        'ACTUAL_TIME_REQUIRED',
        'REGULATION_REQUIRED',
        'GOALKEEPER_REQUIRED',
        'SCORE_REQUIRED',
        'REFEREE_REQUIRED',
      ]),
    );
    // Independent persistence observer: validation must not record sporting facts.
    expect(await database.client.match.findUnique({ where: { id: report.matchId } })).toMatchObject(
      { state: 'NOT_STARTED', actualKickoff: null, actualEnd: null },
    );
    expect(
      await database.client.matchReportVersion.findUnique({ where: { id: report.versionId } }),
    ).toMatchObject({ state: 'DRAFT', revision: 1n });
  });
  it('filters saved-report findings before paging and rejects unsupported filters', async () => {
    report = await savedReport();
    const query = { expectedRevision: '1', category: 'REFEREE', severity: 'BLOCKING', pageSize: 1 };
    const filtered = await reports.validate(scope, report.versionId, query);
    expect(filtered.findings.map((finding) => finding.code)).toEqual(['REFEREE_REQUIRED']);
    await expect(async () =>
      reports.validate(scope, report.versionId, { ...query, category: 'UNKNOWN' }),
    ).rejects.toMatchObject({ status: 400 });
  });
  it('conceals an unreadable saved report just like a missing report', async () => {
    report = await savedReport();
    await expect(
      reports.validate(
        { ...scope, principal: { kind: 'session', accountId: base.accounts[1].id } },
        report.versionId,
        { expectedRevision: '1' },
      ),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(
      reports.save(
        { ...scope, principal: { kind: 'session', accountId: base.accounts[1].id } },
        report.versionId,
        {
          expectedRevision: '1',
          expectedCaseRevision: '1',
          content: { refereeName: 'Unreadable report' },
        },
        randomUUID(),
      ),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
  it('rejects an invalid historical schedule identifier before creating a receipt', async () => {
    report = await savedReport();
    const key = randomUUID();
    await expect(
      reports.save(
        scope,
        report.versionId,
        {
          expectedRevision: '1',
          expectedCaseRevision: '1',
          reviewedScheduleRevisionId: season.matches[0].revisionId,
          content: { historicalScheduleRevisionId: '' },
        },
        key,
      ),
    ).rejects.toMatchObject({ status: 400 });
    expect(await database.client.commandReceipt.count({ where: { requestKey: key } })).toBe(0);
  });
  it('invalidates a finding continuation when trusted time changes the finding set', async () => {
    report = await savedReport();
    await database.client.matchReportVersion.update({
      where: { id: report.versionId },
      data: { actualKickoff: new Date('2026-08-20T10:00:00Z') },
    });
    const clock = new TestClock(new Date('2026-08-20T09:00:00Z'));
    const timed = new DatabaseService(url, clock);
    try {
      const audit = new AuditWriterService();
      const activation = new RegulationActivationService(
        await createSeasonDependenciesService(timed),
        audit,
      );
      const reader = new MatchReportsService(
        new BusinessExecutionService(timed),
        activation,
        audit,
      );
      const first = await reader.validate(scope, report.versionId, {
        expectedRevision: '1',
        pageSize: 1,
      });
      clock.set(new Date('2026-08-20T11:00:00Z'));
      await expect(
        reader.validate(scope, report.versionId, {
          expectedRevision: '1',
          page: 2,
          pageSize: 1,
          reviewedContentDigest: first.contentDigest,
          reviewedBasisDigest: first.basisDigest,
        }),
      ).rejects.toMatchObject({ code: 'BASIS_CHANGED' });
    } finally {
      await timed.close();
    }
  });

  it('assesses the saved kickoff catalog, half-open registration, shirt and goal-derived score against current facts', async () => {
    report = await savedReport(true);
    const valid = await reports.validate(scope, report.versionId, { expectedRevision: '1' });
    expect(valid.blockingCount).toBe(0);
    const appearance = await database.client.appearance.findFirstOrThrow({
      where: { reportVersionId: report.versionId, clubId: season.clubs[0].clubId },
    });
    const corrected = await database.client.registrationVersion.create({
      data: {
        seasonId: season.seasonId,
        caseId: appearance.registrationCaseId,
        versionNumber: 3,
        preparedBy: base.accounts[4].id,
        state: 'VALID',
        playingStart: new Date('2026-08-01T00:00:00Z'),
        playingEnd: new Date('2026-08-20T10:01:00Z'),
        shirtNumber: 2,
      },
    });
    await database.client.playerRegistration.update({
      where: { id: appearance.registrationCaseId },
      data: { currentValidatedVersionId: corrected.id },
    });
    await database.client.matchReportVersion.update({
      where: { id: report.versionId },
      data: {
        actualKickoff: new Date('2026-08-20T10:01:00Z'),
        enteredHomeScore: 4,
        regulationVersionId: season.otherGoalType
          ? (
              await database.client.goalType.findUniqueOrThrow({
                where: { id: season.otherGoalType },
              })
            ).regulationVersionId
          : null,
      },
    });
    const invalid = await reports.validate(scope, report.versionId, {
      expectedRevision: '1',
      pageSize: 100,
    });
    expect(invalid.findings.map((f) => f.code)).toEqual(
      expect.arrayContaining([
        'MATCH_FACTS_DIFFER',
        'KICKOFF_CATALOG_CHANGED',
        'REGISTRATION_INELIGIBLE',
        'SHIRT_NUMBER_CHANGED',
        'SCORE_MISMATCH',
      ]),
    );
    await expect(
      reports.validate(scope, report.versionId, {
        expectedRevision: '1',
        reviewedContentDigest: valid.contentDigest,
        reviewedBasisDigest: valid.basisDigest,
      }),
    ).rejects.toMatchObject({ code: 'BASIS_CHANGED' });
  });

  it('submits only the exact fully assessed saved report and never records Match facts', async () => {
    report = await savedReport(true);
    const reviewed = await reports.validate(scope, report.versionId, { expectedRevision: '1' });
    const input = {
      expectedRevision: '1',
      expectedCaseRevision: '1',
      expectedMatchRevision: '2',
      reviewedContentDigest: reviewed.contentDigest,
      reviewedBasisDigest: reviewed.basisDigest,
    };
    await expect(
      reports.submit(scope, report.versionId, { ...input, reviewedContentDigest: '0'.repeat(64) }),
    ).rejects.toMatchObject({ code: 'BASIS_CHANGED' });
    expect(await reports.submit(scope, report.versionId, input)).toMatchObject({
      id: report.versionId,
      revision: '2',
      state: 'PENDING',
    });
    expect(await database.client.match.findUnique({ where: { id: report.matchId } })).toMatchObject(
      {
        state: 'ENDED',
        revision: 2n,
        actualKickoff: new Date('2026-08-20T10:00:00Z'),
        actualEnd: new Date('2026-08-20T12:00:00Z'),
        officialReportVersionId: null,
      },
    );
    expect(
      await database.client.clubSeasonStats.count({ where: { seasonId: season.seasonId } }),
    ).toBe(0);
  });

  it('blocks submission when corrected Registry evidence is incomplete despite valid interval and shirt', async () => {
    report = await savedReport(true);
    const club = season.clubs[0];
    const corrected = await database.client.registrationVersion.create({
      data: {
        seasonId: season.seasonId,
        caseId: club.registrationId,
        versionNumber: 3,
        preparedBy: base.accounts[4].id,
        state: 'VALID',
        shirtNumber: 1,
        playingStart: new Date('2026-08-01T00:00:00Z'),
        playingEnd: new Date('2027-06-01T00:00:00Z'),
      },
    });
    await database.client.playerRegistration.update({
      where: { id: club.registrationId },
      data: { currentValidatedVersionId: corrected.id },
    });
    const assessed = await reports.validate(scope, report.versionId, {
      expectedRevision: '1',
      pageSize: 100,
    });
    expect(assessed.findings.map((finding) => finding.code)).toContain(
      'REGISTRATION_ELIGIBILITY_UNRESOLVED',
    );
    await expect(
      reports.submit(scope, report.versionId, {
        expectedRevision: '1',
        expectedCaseRevision: '1',
        expectedMatchRevision: '2',
        reviewedContentDigest: assessed.contentDigest,
        reviewedBasisDigest: assessed.basisDigest,
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
    expect(
      await database.client.matchReportVersion.findUnique({ where: { id: report.versionId } }),
    ).toMatchObject({ state: 'DRAFT' });
  });

  it('rejects a UUID-valid goal type outside the saved kickoff catalog with a safe validation error', async () => {
    report = await savedReport(true);
    const original = await database.client.goalEvent.findFirstOrThrow({
      where: { reportVersionId: report.versionId },
    });
    await expect(
      reports.save(
        scope,
        report.versionId,
        {
          expectedRevision: '1',
          expectedCaseRevision: '1',
          content: {
            goals: [
              {
                id: original.id,
                appearancePlayerId: season.clubs[0].playerId,
                goalTypeId: randomUUID(),
                mainMinute: 45,
                addedMinute: 0,
              },
            ],
          },
        },
        randomUUID(),
      ),
    ).rejects.toMatchObject({ status: 400, code: 'VALIDATION_FAILED' });
    expect(
      await database.client.goalEvent.findUniqueOrThrow({ where: { id: original.id } }),
    ).toEqual(original);
  });

  it('retains equal-looking goal identities and replays an anonymous addition without duplication', async () => {
    report = await savedReport(true);
    const original = await database.client.goalEvent.findFirstOrThrow({
      where: { reportVersionId: report.versionId },
    });
    const goal = {
      appearancePlayerId: season.clubs[0].playerId,
      goalTypeId: original.goalTypeId,
      mainMinute: 45,
      addedMinute: 1000,
    };
    const input = {
      expectedRevision: '1',
      expectedCaseRevision: '1',
      expectedMatchRevision: '2',
      content: { enteredHomeScore: 2, goals: [{ ...goal, id: original.id }, goal] },
    };
    const key = randomUUID();
    const first = await reports.save(scope, report.versionId, input, key);
    const stored = await database.client.goalEvent.findMany({
      where: { reportVersionId: report.versionId },
      orderBy: { id: 'asc' },
    });
    expect(stored).toHaveLength(2);
    expect(stored.map((row) => row.id)).toContain(original.id);
    expect(stored.every((row) => row.mainMinute === 45 && row.addedMinute === 1000)).toBe(true);
    expect(await reports.save(scope, report.versionId, input, key)).toEqual(first);
    expect(
      await database.client.goalEvent.findMany({
        where: { reportVersionId: report.versionId },
        orderBy: { id: 'asc' },
      }),
    ).toEqual(stored);
    expect(
      await reports.validate(scope, report.versionId, { expectedRevision: '2' }),
    ).toMatchObject({ blockingCount: 0 });
  });

  it.each([
    [0, 0],
    [91, 0],
    [46, 1],
    [45, -1],
    [45, 2147483648],
  ])(
    'rejects malformed stored event time %i+%i through the Save interface',
    async (mainMinute, addedMinute) => {
      report = await savedReport(true);
      const existing = await database.client.goalEvent.findFirstOrThrow({
        where: { reportVersionId: report.versionId },
      });
      await expect(
        reports.save(
          scope,
          report.versionId,
          {
            expectedRevision: '1',
            expectedCaseRevision: '1',
            content: {
              goals: [
                {
                  id: existing.id,
                  appearancePlayerId: season.clubs[0].playerId,
                  goalTypeId: existing.goalTypeId,
                  mainMinute,
                  addedMinute,
                },
              ],
            },
          },
          randomUUID(),
        ),
      ).rejects.toMatchObject({ status: 400, code: 'VALIDATION_FAILED' });
      expect(
        await database.client.goalEvent.findUniqueOrThrow({ where: { id: existing.id } }),
      ).toMatchObject({ mainMinute: 45, addedMinute: 2 });
      expect(
        await database.client.matchReportVersion.findUniqueOrThrow({
          where: { id: report.versionId },
        }),
      ).toMatchObject({ revision: 1n });
    },
  );

  it('retains the admitted actor and authority while a Save waits for the Season lock', async () => {
    report = await savedReport(true);
    const blocker = await pool.connect();
    let saving: Promise<unknown> | undefined;
    try {
      const key = randomUUID();
      const input = {
        expectedRevision: '1',
        expectedCaseRevision: '1',
        expectedMatchRevision: '2',
        content: { refereeName: 'Reviewed while waiting' },
      };
      const mutable = {
        ...scope,
        principal: { kind: 'session' as const, accountId: base.accounts[4].id },
      };
      await blocker.query('BEGIN');
      await blocker.query('SELECT id FROM season WHERE id=$1 FOR UPDATE', [season.seasonId]);
      saving = reports.save(mutable, report.versionId, input, key).then(
        (value) => ({ value }),
        (error) => ({ error }),
      );
      let blocked = false;
      for (let attempt = 0; attempt < 100; attempt++) {
        const observed = await pool.query<{ blocked: boolean }>(
          `SELECT EXISTS(SELECT 1 FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock' AND query LIKE '%FROM "season"%') AS blocked`,
        );
        if (observed.rows[0].blocked) {
          blocked = true;
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      expect(blocked).toBe(true);
      mutable.principal.accountId = base.accounts[2].id;
      input.expectedRevision = '999';
      input.content.refereeName = 'Caller changed the waiting intent';
      mutable.authority = async () => {
        throw new Error('Caller replaced the admission callback');
      };
      await blocker.query('COMMIT');
      expect(await saving).toMatchObject({
        value: { status: 200, data: { id: report.versionId, revision: '2' } },
      });
      expect(
        await database.client.auditRecord.findFirstOrThrow({
          where: { objectId: report.caseId, actionCode: 'MATCH_REPORT_DRAFT_SAVED' },
        }),
      ).toMatchObject({ actorId: base.accounts[4].id });
      expect(
        await database.client.matchReportVersion.findUniqueOrThrow({
          where: { id: report.versionId },
        }),
      ).toMatchObject({ refereeName: 'Reviewed while waiting', revision: 2n });
      const original = {
        expectedRevision: '1',
        expectedCaseRevision: '1',
        content: { refereeName: 'Reviewed while waiting' },
      };
      expect(await reports.save(scope, report.versionId, original, key)).toMatchObject({
        data: { revision: '2' },
      });
      await expect(
        reports.save(
          {
            ...scope,
            authority: async () => {
              throw new ApplicationError(403, 'ACCESS_DENIED', 'Current authority revoked');
            },
          },
          report.versionId,
          original,
          key,
        ),
      ).rejects.toMatchObject({ code: 'ACCESS_DENIED' });
    } finally {
      try {
        await blocker.query('ROLLBACK');
      } finally {
        blocker.release(true);
        if (saving) await saving;
      }
    }
  });

  it('replays the same semantic Save when JSON object keys arrive in a different order', async () => {
    report = await savedReport(true);
    const key = randomUUID();
    const input = {
      expectedRevision: '1',
      expectedCaseRevision: '1',
      expectedMatchRevision: '2',
      content: { enteredHomeScore: 0, enteredAwayScore: 0 },
    };
    const first = await reports.save(scope, report.versionId, input, key);
    expect(
      await reports.save(
        scope,
        report.versionId,
        { ...input, content: { enteredAwayScore: 0, enteredHomeScore: 0 } },
        key,
      ),
    ).toEqual(first);
    expect(
      await database.client.matchReportVersion.findUniqueOrThrow({
        where: { id: report.versionId },
      }),
    ).toMatchObject({ revision: 2n });
  });

  it('saves actual-time candidates and protected signature checks without changing recorded progression', async () => {
    report = await savedReport(true);
    await reports.save(
      scope,
      report.versionId,
      {
        expectedRevision: '1',
        expectedCaseRevision: '1',
        content: {
          actualKickoff: '2026-08-20T10:05:00.000Z',
          actualEnd: '2026-08-20T12:05:00.000Z',
          originalReportReference: 'Corrected BM3 reference',
          signatureCrossChecked: true,
        },
      },
      randomUUID(),
    );
    expect(await database.client.match.findUnique({ where: { id: report.matchId } })).toMatchObject(
      {
        state: 'ENDED',
        revision: 2n,
        actualKickoff: new Date('2026-08-20T10:00:00Z'),
        actualEnd: new Date('2026-08-20T12:00:00Z'),
      },
    );
    const saved = await database.client.matchReportVersion.findUniqueOrThrow({
      where: { id: report.versionId },
    });
    expect(saved).toMatchObject({
      revision: 2n,
      actualKickoff: new Date('2026-08-20T10:05:00Z'),
      originalReportReference: 'Corrected BM3 reference',
      signatureCheckedBy: base.accounts[4].id,
      signatureCheckedAt: expect.any(Date),
    });
    let reviewed = await reports.validate(scope, report.versionId, { expectedRevision: '2' });
    expect(reviewed.findings.map((row) => row.code)).toContain('MATCH_FACTS_DIFFER');
    await expect(
      reports.submit(scope, report.versionId, {
        expectedRevision: '2',
        expectedCaseRevision: '2',
        expectedMatchRevision: '2',
        reviewedContentDigest: reviewed.contentDigest,
        reviewedBasisDigest: reviewed.basisDigest,
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
    await progression.record(
      scope,
      report.versionId,
      {
        kind: 'CORRECT_TIMES',
        expectedRevision: '2',
        expectedMatchRevision: '2',
        reviewedScheduleRevisionId: season.matches[0].revisionId,
        actualKickoff: '2026-08-20T10:05:00.000Z',
        actualEnd: '2026-08-20T12:05:00.000Z',
        correctionReason: 'Correct transcription of true occurrences',
        supportingBasis: 'Signed referee chronology',
      },
      randomUUID(),
    );
    reviewed = await reports.validate(scope, report.versionId, { expectedRevision: '3' });
    expect(reviewed.blockingCount).toBe(0);
  });

  it('replays CORRECT_TIMES for normalized reason and evidence while rejecting semantic changes', async () => {
    report = await savedReport(true);
    const input = {
      kind: 'CORRECT_TIMES' as const,
      expectedRevision: '1',
      expectedMatchRevision: '2',
      reviewedScheduleRevisionId: season.matches[0].revisionId,
      actualKickoff: '2026-08-20T10:05:00.000Z',
      actualEnd: '2026-08-20T12:05:00.000Z',
      correctionReason: 'Correct time',
      supportingBasis: 'Signed chronology',
    };
    const key = randomUUID();
    const recorded = await progression.record(scope, report.versionId, input, key);
    const correctionAudit = await database.client.auditRecord.findFirstOrThrow({
      where: { objectId: report.matchId, actionCode: 'MATCH_ACTUAL_TIMES_CORRECTED' },
    });
    expect(correctionAudit.afterData).not.toHaveProperty('supportingBasis');
    expect(correctionAudit.afterData).toHaveProperty('timeCorrectionId');
    expect(
      await database.client.matchActualTimeCorrection.findMany({
        where: { reportVersionId: report.versionId },
      }),
    ).toMatchObject([
      {
        supportingBasis: 'Signed chronology',
        reason: 'Correct time',
        beforeMatchRevision: 2n,
        afterMatchRevision: 3n,
      },
    ]);
    expect(
      await progression.record(
        scope,
        report.versionId,
        { ...input, correctionReason: ' Correct time ', supportingBasis: ' Signed chronology ' },
        key,
      ),
    ).toEqual(recorded);
    await expect(
      progression.record(
        scope,
        report.versionId,
        { ...input, correctionReason: 'A different reason' },
        key,
      ),
    ).rejects.toMatchObject({ code: 'IDEMPOTENCY_KEY_REUSED' });
    await expect(
      progression.record(
        scope,
        report.versionId,
        { ...input, supportingBasis: 'A different chronology' },
        key,
      ),
    ).rejects.toMatchObject({ code: 'IDEMPOTENCY_KEY_REUSED' });
  });

  it('requires a new signature check when replacing the original report reference', async () => {
    report = await savedReport(true);
    await reports.save(
      scope,
      report.versionId,
      {
        expectedRevision: '1',
        expectedCaseRevision: '1',
        content: { originalReportReference: 'Replacement signed original' },
      },
      randomUUID(),
    );
    expect(
      await database.client.matchReportVersion.findUniqueOrThrow({
        where: { id: report.versionId },
      }),
    ).toMatchObject({ signatureCheckedBy: null, signatureCheckedAt: null });
    expect(
      (await reports.validate(scope, report.versionId, { expectedRevision: '2' })).blockingCount,
    ).toBeGreaterThan(0);
    await reports.save(
      scope,
      report.versionId,
      {
        expectedRevision: '2',
        expectedCaseRevision: '2',
        content: {
          originalReportReference: 'Replacement signed original',
          signatureCrossChecked: true,
        },
      },
      randomUUID(),
    );
    expect(
      (await reports.validate(scope, report.versionId, { expectedRevision: '3' })).blockingCount,
    ).toBe(0);
  });

  it.each(['return', 'reject', 'withdraw'] as const)(
    'processes %s without changing facts and requires a contributor-preserving successor',
    async (action) => {
      report = await savedReport(true);
      await database.client.seasonRoleAssignment.create({
        data: {
          accountId: base.accounts[1].id,
          seasonId: season.seasonId,
          roleCode: 'RESULTS_OFFICER',
          grantedBy: base.accounts[0].id,
          grantedAt: new Date(),
        },
      });
      const editor = {
        ...scope,
        principal: { kind: 'session' as const, accountId: base.accounts[1].id },
      };
      await reports.save(
        editor,
        report.versionId,
        {
          expectedRevision: '1',
          expectedCaseRevision: '1',
          content: {
            originalReportReference: 'Independently edited signed report reference',
            signatureCrossChecked: true,
          },
        },
        randomUUID(),
      );
      let reviewed = await reports.validate(scope, report.versionId, { expectedRevision: '2' });
      await reports.submit(scope, report.versionId, {
        expectedRevision: '2',
        expectedCaseRevision: '2',
        expectedMatchRevision: '2',
        reviewedContentDigest: reviewed.contentDigest,
        reviewedBasisDigest: reviewed.basisDigest,
      });
      const manager = {
        ...scope,
        principal: { kind: 'session' as const, accountId: base.accounts[2].id },
      };
      const actor = action === 'withdraw' ? scope : manager;
      const expectedState = { return: 'RETURNED', reject: 'REJECTED', withdraw: 'WITHDRAWN' }[
        action
      ];
      await reports.process(actor, report.versionId, action, {
        expectedRevision: '3',
        expectedCaseRevision: '3',
        submittedVersionId: report.versionId,
        reason: 'Processing requires a reviewed successor',
      });
      expect(
        await database.client.matchReportVersion.findUnique({ where: { id: report.versionId } }),
      ).toMatchObject({
        state: expectedState,
        revision: 4n,
        enteredHomeScore: 1,
        enteredAwayScore: 0,
      });
      expect(
        await database.client.match.findUnique({ where: { id: report.matchId } }),
      ).toMatchObject({
        revision: 2n,
        state: 'ENDED',
        officialReportVersionId: null,
        actualKickoff: new Date('2026-08-20T10:00:00Z'),
        actualEnd: new Date('2026-08-20T12:00:00Z'),
      });
      const successor = await reports.successor(
        scope,
        report.versionId,
        { expectedRevision: '4', expectedCaseRevision: '4', expectedMatchRevision: '2' },
        randomUUID(),
      );
      expect(
        await database.client.matchReportVersion.findUnique({ where: { id: successor.data.id } }),
      ).toMatchObject({
        state: 'DRAFT',
        revision: 1n,
        predecessorVersionId: report.versionId,
        baseOfficialReportVersionId: null,
        correctionReason: null,
      });
      expect(
        await database.client.matchReportVersionEditor.findMany({
          where: { versionId: successor.data.id },
          orderBy: { accountId: 'asc' },
        }),
      ).toHaveLength(2);
      const originalGoals = await database.client.goalEvent.findMany({
        where: { reportVersionId: report.versionId },
      });
      const copiedGoals = await database.client.goalEvent.findMany({
        where: { reportVersionId: successor.data.id },
      });
      expect(copiedGoals).toHaveLength(1);
      expect(copiedGoals[0].id).not.toBe(originalGoals[0].id);
      reviewed = await reports.validate(scope, successor.data.id, { expectedRevision: '1' });
      await reports.submit(scope, successor.data.id, {
        expectedRevision: '1',
        expectedCaseRevision: '5',
        expectedMatchRevision: '2',
        reviewedContentDigest: reviewed.contentDigest,
        reviewedBasisDigest: reviewed.basisDigest,
      });
      reviewed = await reports.validate(scope, successor.data.id, { expectedRevision: '2' });
      await database.client.seasonRoleAssignment.create({
        data: {
          accountId: base.accounts[1].id,
          seasonId: season.seasonId,
          roleCode: 'SEASON_MANAGER',
          grantedBy: base.accounts[0].id,
          grantedAt: new Date(),
        },
      });
      await expect(
        decisions.confirm(
          editor,
          successor.data.id,
          {
            expectedRevision: '2',
            expectedCaseRevision: '6',
            expectedMatchRevision: '2',
            submittedVersionId: successor.data.id,
            reviewedContentDigest: reviewed.contentDigest,
            reviewedBasisDigest: reviewed.basisDigest,
          },
          randomUUID(),
        ),
      ).rejects.toMatchObject({ code: 'ACCESS_DENIED' });
    },
  );

  it('rejects impossible calendar dates instead of recording their JavaScript-normalized instants', async () => {
    report = await savedReport();
    await expect(
      progression.record(
        scope,
        report.versionId,
        {
          kind: 'COMPLETED',
          expectedRevision: '1',
          expectedMatchRevision: '1',
          reviewedScheduleRevisionId: season.matches[0].revisionId,
          actualKickoff: '2026-09-31T10:00:00.000Z',
          actualEnd: '2026-09-31T12:00:00.000Z',
        },
        randomUUID(),
      ),
    ).rejects.toMatchObject({ status: 400, code: 'VALIDATION_FAILED' });
    expect(
      await database.client.match.findUniqueOrThrow({ where: { id: report.matchId } }),
    ).toMatchObject({ state: 'NOT_STARTED', revision: 1n, actualKickoff: null, actualEnd: null });
  });

  it('records completed play with both forward history facts, matching Draft candidates and a replayable receipt', async () => {
    report = await savedReport();
    const key = randomUUID();
    const input = {
      kind: 'COMPLETED' as const,
      expectedRevision: '1',
      expectedMatchRevision: '1',
      reviewedScheduleRevisionId: season.matches[0].revisionId,
      actualKickoff: '2026-08-20T10:00:00.000Z',
      actualEnd: '2026-08-20T12:00:00.000Z',
      discrepancyReason: '  Signed chronology explains the actual times.  ',
    };
    const result = await progression.record(
      scope,
      report.versionId,
      { ...input, reviewedScheduleRevisionId: input.reviewedScheduleRevisionId.toUpperCase() },
      key,
    );
    expect(result.data).toMatchObject({ id: report.matchId, revision: '3' });
    expect(await progression.record(scope, report.versionId, input, key)).toEqual(result);
    expect(
      await database.client.matchReportScheduleBasis.findUniqueOrThrow({
        where: { reportVersionId: report.versionId },
      }),
    ).toMatchObject({ discrepancyReason: 'Signed chronology explains the actual times.' });
    expect(
      await database.client.matchReportVersion.findUnique({ where: { id: report.versionId } }),
    ).toMatchObject({
      state: 'DRAFT',
      revision: 2n,
      actualKickoff: new Date(input.actualKickoff),
      actualEnd: new Date(input.actualEnd),
      regulationVersionId: season.regulationId,
    });
    const history = await database.client.auditRecord.findMany({
      where: { objectId: report.matchId },
    });
    expect(history).toHaveLength(2);
    expect(history).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          actionCode: 'MATCH_ACTUAL_STARTED',
          beforeData: expect.objectContaining({ revision: '1', state: 'NOT_STARTED' }),
          afterData: expect.objectContaining({ revision: '2', state: 'IN_PROGRESS' }),
        }),
        expect.objectContaining({
          actionCode: 'MATCH_ACTUAL_ENDED',
          beforeData: expect.objectContaining({ revision: '2', state: 'IN_PROGRESS' }),
          afterData: expect.objectContaining({ revision: '3', state: 'ENDED' }),
        }),
      ]),
    );
    expect(
      await database.client.season.findUnique({ where: { id: season.seasonId } }),
    ).toMatchObject({ statisticsRevision: 0n });
  });

  it('starts, corrects true recorded times and ends explicitly without inferring progress from candidates', async () => {
    report = await savedReport();
    const basis = {
      expectedRevision: '1',
      expectedMatchRevision: '1',
      reviewedScheduleRevisionId: season.matches[0].revisionId,
      actualKickoff: '2026-08-20T10:00:00.000Z',
    };
    const startKey = randomUUID();
    await progression.record(scope, report.versionId, { ...basis, kind: 'START' }, startKey);
    await expect(
      progression.record(
        scope,
        report.versionId,
        {
          ...basis,
          expectedRevision: '2',
          expectedMatchRevision: '2',
          kind: 'CORRECT_TIMES',
          actualKickoff: '2026-08-20T10:05:00.000Z',
        },
        randomUUID(),
      ),
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
    await progression.record(
      scope,
      report.versionId,
      {
        ...basis,
        expectedRevision: '2',
        expectedMatchRevision: '2',
        kind: 'CORRECT_TIMES',
        actualKickoff: '2026-08-20T10:05:00.000Z',
        correctionReason: 'Correct transcription',
        supportingBasis: 'Signed match log',
      },
      randomUUID(),
    );
    await progression.record(
      scope,
      report.versionId,
      {
        ...basis,
        expectedRevision: '3',
        expectedMatchRevision: '3',
        kind: 'END',
        actualKickoff: '2026-08-20T10:05:00.000Z',
        actualEnd: '2026-08-20T12:00:00.000Z',
      },
      randomUUID(),
    );
    expect(
      (await progression.record(scope, report.versionId, { ...basis, kind: 'START' }, startKey))
        .data.revision,
    ).toBe('2');
    expect(await database.client.match.findUnique({ where: { id: report.matchId } })).toMatchObject(
      {
        state: 'ENDED',
        revision: 4n,
        actualKickoff: new Date('2026-08-20T10:05:00Z'),
        actualEnd: new Date('2026-08-20T12:00:00Z'),
      },
    );
  });

  it('recognizes the exact independent Pending report with freeze, full projections, audit and receipt atomically', async () => {
    report = await savedReport(true);
    let reviewed = await reports.validate(scope, report.versionId, { expectedRevision: '1' });
    await reports.submit(scope, report.versionId, {
      expectedRevision: '1',
      expectedCaseRevision: '1',
      expectedMatchRevision: '2',
      reviewedContentDigest: reviewed.contentDigest,
      reviewedBasisDigest: reviewed.basisDigest,
    });
    reviewed = await reports.validate(scope, report.versionId, { expectedRevision: '2' });
    const input = {
      expectedRevision: '2',
      expectedCaseRevision: '2',
      expectedMatchRevision: '2',
      submittedVersionId: report.versionId,
      reviewedContentDigest: reviewed.contentDigest,
      reviewedBasisDigest: reviewed.basisDigest,
    };
    const manager = {
      ...scope,
      principal: { kind: 'session' as const, accountId: base.accounts[2].id },
    };
    const key = randomUUID();
    try {
      await pool.query(`DROP TRIGGER IF EXISTS test_reject_results_audit ON audit_record; DROP FUNCTION IF EXISTS test_reject_results_audit();
CREATE FUNCTION test_reject_results_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action_code='OFFICIAL_RESULT_CONFIRMED' THEN RAISE EXCEPTION 'Injected recognition audit failure'; END IF; RETURN NEW; END; $$;
CREATE TRIGGER test_reject_results_audit BEFORE INSERT ON audit_record FOR EACH ROW EXECUTE FUNCTION test_reject_results_audit()`);
      await expect(decisions.confirm(manager, report.versionId, input, key)).rejects.toThrow(
        'Injected recognition audit failure',
      );
      expect(
        await database.client.match.findUnique({ where: { id: report.matchId } }),
      ).toMatchObject({ officialReportVersionId: null, revision: 2n });
      expect(
        await database.client.matchReportVersion.findUnique({ where: { id: report.versionId } }),
      ).toMatchObject({ state: 'PENDING', revision: 2n });
      expect(
        await database.client.seasonResultFreeze.count({ where: { seasonId: season.seasonId } }),
      ).toBe(0);
      expect(
        await database.client.clubSeasonStats.count({ where: { seasonId: season.seasonId } }),
      ).toBe(0);
      expect(
        await database.client.season.findUnique({ where: { id: season.seasonId } }),
      ).toMatchObject({ statisticsRevision: 0n });
    } finally {
      await pool.query(
        'DROP TRIGGER IF EXISTS test_reject_results_audit ON audit_record; DROP FUNCTION IF EXISTS test_reject_results_audit()',
      );
    }
    const result = await decisions.confirm(manager, report.versionId, input, key);
    expect(await decisions.confirm(manager, report.versionId, input, key)).toEqual(result);
    expect(await database.client.match.findUnique({ where: { id: report.matchId } })).toMatchObject(
      { officialReportVersionId: report.versionId, revision: 3n },
    );
    expect(
      await database.client.seasonResultFreeze.findUnique({ where: { seasonId: season.seasonId } }),
    ).toMatchObject({
      firstOfficialReportVersionId: report.versionId,
      rankingRegulationVersionId: season.regulationId,
    });
    expect(
      await database.client.clubSeasonStats.findMany({
        where: { seasonId: season.seasonId },
        orderBy: { points: 'desc' },
      }),
    ).toMatchObject([
      {
        clubId: season.clubs[0].clubId,
        played: 1,
        wins: 1,
        points: 3n,
        goalsFor: 1,
        sourceRevision: 1n,
      },
      { clubId: season.clubs[1].clubId, played: 1, losses: 1, points: 0n, sourceRevision: 1n },
    ]);
    expect(
      await database.client.playerSeasonStats.findMany({
        where: { seasonId: season.seasonId },
        orderBy: { goals: 'desc' },
      }),
    ).toMatchObject([
      { playerId: season.clubs[0].playerId, goals: 1, cleanSheets: 1, sourceRevision: 1n },
      { playerId: season.clubs[1].playerId, goals: 0, cleanSheets: 0, sourceRevision: 1n },
    ]);
  });

  it('reports a changed official baseline before stale revisions for a competing correction Draft', async () => {
    const manager = await recognizeSaved();
    const originalId = report.versionId;
    const first = await reports.createCorrection(
      manager,
      report.matchId,
      {
        expectedMatchRevision: '3',
        expectedCaseRevision: '3',
        baseOfficialReportVersionId: originalId,
        correctionReason: 'Correct the referee source reference',
      },
      randomUUID(),
    );
    let reviewed = await reports.validate(manager, first.data.id, { expectedRevision: '1' });
    await reports.submit(manager, first.data.id, {
      expectedRevision: '1',
      expectedCaseRevision: '4',
      expectedMatchRevision: '3',
      reviewedContentDigest: reviewed.contentDigest,
      reviewedBasisDigest: reviewed.basisDigest,
    });
    const competing = await reports.createCorrection(
      manager,
      report.matchId,
      {
        expectedMatchRevision: '3',
        expectedCaseRevision: '5',
        baseOfficialReportVersionId: originalId,
        correctionReason: 'Review a separate source discrepancy',
      },
      randomUUID(),
    );
    const competingReview = await reports.validate(manager, competing.data.id, {
      expectedRevision: '1',
    });
    await expect(
      reports.submit(manager, competing.data.id, {
        expectedRevision: '1',
        expectedCaseRevision: '6',
        expectedMatchRevision: '3',
        reviewedContentDigest: competingReview.contentDigest,
        reviewedBasisDigest: competingReview.basisDigest,
      }),
    ).rejects.toMatchObject({ code: 'STATE_CONFLICT' });
    expect(
      await database.client.matchReportVersion.findUniqueOrThrow({
        where: { id: competing.data.id },
      }),
    ).toMatchObject({ state: 'DRAFT', revision: 1n });
    await database.client.seasonRoleAssignment.create({
      data: {
        accountId: base.accounts[1].id,
        seasonId: season.seasonId,
        roleCode: 'SEASON_MANAGER',
        grantedBy: base.accounts[0].id,
        grantedAt: new Date(),
      },
    });
    const independent = {
      ...scope,
      principal: { kind: 'session' as const, accountId: base.accounts[1].id },
    };
    reviewed = await reports.validate(manager, first.data.id, { expectedRevision: '2' });
    await decisions.approveCorrection(
      independent,
      first.data.id,
      {
        expectedRevision: '2',
        expectedCaseRevision: '6',
        expectedMatchRevision: '3',
        submittedVersionId: first.data.id,
        baseOfficialReportVersionId: originalId,
        reviewedContentDigest: reviewed.contentDigest,
        reviewedBasisDigest: reviewed.basisDigest,
      },
      randomUUID(),
    );
    const stale = await reports.validate(manager, competing.data.id, { expectedRevision: '1' });
    await expect(
      reports.save(
        manager,
        competing.data.id,
        {
          expectedRevision: '1',
          expectedCaseRevision: '6',
          content: { refereeName: 'Reviewed referee' },
        },
        randomUUID(),
      ),
    ).rejects.toMatchObject({ code: 'BASIS_CHANGED' });
    await expect(
      reports.submit(manager, competing.data.id, {
        expectedRevision: '1',
        expectedCaseRevision: '6',
        expectedMatchRevision: '3',
        reviewedContentDigest: stale.contentDigest,
        reviewedBasisDigest: stale.basisDigest,
      }),
    ).rejects.toMatchObject({ code: 'BASIS_CHANGED' });
    await expect(
      reports.createCorrection(
        manager,
        report.matchId,
        {
          expectedMatchRevision: '3',
          expectedCaseRevision: '6',
          baseOfficialReportVersionId: originalId,
          correctionReason: 'Stale original baseline',
        },
        randomUUID(),
      ),
    ).rejects.toMatchObject({ code: 'BASIS_CHANGED' });
    expect(
      await database.client.matchReportVersion.findUniqueOrThrow({
        where: { id: competing.data.id },
      }),
    ).toMatchObject({ state: 'DRAFT', revision: 1n, baseOfficialReportVersionId: originalId });
    await reports.reviewCorrectionBaseline(manager, competing.data.id, {
      expectedRevision: '1',
      expectedCaseRevision: '7',
      expectedMatchRevision: '4',
      baseOfficialReportVersionId: first.data.id,
      correctionReason:
        'Explicitly assessed the replacement Official Result and retained the intended discrepancy',
      reviewedContentDigest: stale.contentDigest,
      reviewedBasisDigest: stale.basisDigest,
    });
    const refreshed = await reports.validate(manager, competing.data.id, { expectedRevision: '2' });
    await reports.submit(manager, competing.data.id, {
      expectedRevision: '2',
      expectedCaseRevision: '8',
      expectedMatchRevision: '4',
      reviewedContentDigest: refreshed.contentDigest,
      reviewedBasisDigest: refreshed.basisDigest,
    });
    const pending = await reports.validate(manager, competing.data.id, { expectedRevision: '3' });
    await decisions.approveCorrection(
      independent,
      competing.data.id,
      {
        expectedRevision: '3',
        expectedCaseRevision: '9',
        expectedMatchRevision: '4',
        submittedVersionId: competing.data.id,
        baseOfficialReportVersionId: first.data.id,
        reviewedContentDigest: pending.contentDigest,
        reviewedBasisDigest: pending.basisDigest,
      },
      randomUUID(),
    );
    expect(
      await database.client.match.findUniqueOrThrow({ where: { id: report.matchId } }),
    ).toMatchObject({ officialReportVersionId: competing.data.id, revision: 5n });
    expect(
      await database.client.seasonResultFreeze.findUniqueOrThrow({
        where: { seasonId: season.seasonId },
      }),
    ).toMatchObject({ firstOfficialReportVersionId: originalId });
  });

  it('keeps the official baseline effective through correction Save and submit, then replaces it only on independent exact approval', async () => {
    const manager = await recognizeSaved();
    const originalId = report.versionId;
    const correction = await reports.createCorrection(
      manager,
      report.matchId,
      {
        expectedMatchRevision: '3',
        expectedCaseRevision: '3',
        baseOfficialReportVersionId: originalId,
        correctionReason: 'Remove a wrongly recorded goal',
      },
      randomUUID(),
    );
    const correctedId = correction.data.id;
    await reports.save(
      manager,
      correctedId,
      {
        expectedRevision: '1',
        expectedCaseRevision: '4',
        content: { enteredHomeScore: 0, enteredAwayScore: 0, goals: [] },
      },
      randomUUID(),
    );
    expect(await database.client.match.findUnique({ where: { id: report.matchId } })).toMatchObject(
      { officialReportVersionId: originalId, revision: 3n },
    );
    expect(
      await database.client.season.findUnique({ where: { id: season.seasonId } }),
    ).toMatchObject({ statisticsRevision: 1n });
    let reviewed = await reports.validate(manager, correctedId, { expectedRevision: '2' });
    await reports.submit(manager, correctedId, {
      expectedRevision: '2',
      expectedCaseRevision: '5',
      expectedMatchRevision: '3',
      reviewedContentDigest: reviewed.contentDigest,
      reviewedBasisDigest: reviewed.basisDigest,
    });
    reviewed = await reports.validate(manager, correctedId, { expectedRevision: '3' });
    const independent = {
      ...scope,
      principal: { kind: 'session' as const, accountId: base.accounts[1].id },
    };
    await database.client.seasonRoleAssignment.create({
      data: {
        accountId: base.accounts[1].id,
        seasonId: season.seasonId,
        roleCode: 'SEASON_MANAGER',
        grantedBy: base.accounts[0].id,
        grantedAt: new Date(),
      },
    });
    const input = {
      expectedRevision: '3',
      expectedCaseRevision: '6',
      expectedMatchRevision: '3',
      submittedVersionId: correctedId,
      baseOfficialReportVersionId: originalId,
      reviewedContentDigest: reviewed.contentDigest,
      reviewedBasisDigest: reviewed.basisDigest,
    };
    await expect(
      decisions.approveCorrection(manager, correctedId, input, randomUUID()),
    ).rejects.toMatchObject({ code: 'ACCESS_DENIED' });
    await expect(
      decisions.approveCorrection(
        independent,
        correctedId,
        { ...input, baseOfficialReportVersionId: randomUUID() },
        randomUUID(),
      ),
    ).rejects.toMatchObject({ code: 'BASIS_CHANGED' });
    await decisions.approveCorrection(independent, correctedId, input, randomUUID());
    expect(await database.client.match.findUnique({ where: { id: report.matchId } })).toMatchObject(
      { officialReportVersionId: correctedId, revision: 4n },
    );
    expect(
      await database.client.seasonResultFreeze.findUnique({ where: { seasonId: season.seasonId } }),
    ).toMatchObject({ firstOfficialReportVersionId: originalId });
    expect(
      await database.client.matchReportVersion.findUnique({ where: { id: originalId } }),
    ).toMatchObject({ state: 'CONFIRMED', enteredHomeScore: 1 });
    const historicalFacts = await database.write(
      [{ kind: 'season', key: season.seasonId, mode: 'shared' }],
      async () => {},
      async (context) => ({
        freeze: await officialResultFreezeProvider.read(context, {
          seasonId: season.seasonId,
          candidateVersionId: season.regulationId,
        }),
        usage: await referencedCatalogUsageProvider.read(context, {
          seasonId: season.seasonId,
          candidateVersionId: season.regulationId,
          catalogCodes: ['A', 'Y'],
        }),
      }),
    );
    expect(historicalFacts.freeze.facts).toMatchObject({
      firstOfficialReportVersionId: originalId,
      basisRegulationVersionId: season.regulationId,
      confirmedReportVersionIds: expect.arrayContaining([originalId, correctedId]),
    });
    expect(historicalFacts.freeze.basis.references).toContain(originalId);
    expect(historicalFacts.usage.facts.references).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          reportVersionId: originalId,
          sourceVersionId: season.regulationId,
          catalogCode: 'A',
          catalogTypeId: season.goalType,
        }),
      ]),
    );
    expect(
      await database.client.playerSeasonStats.findMany({ where: { seasonId: season.seasonId } }),
    ).toMatchObject([
      { goals: 0, cleanSheets: 1, sourceRevision: 2n },
      { goals: 0, cleanSheets: 1, sourceRevision: 2n },
    ]);
  });
  it('creates a reversal successor with its case revision without requiring a predecessor revision', async () => {
    report = await savedReport(true);
    const input = {
      expectedMatchRevision: '2',
      reviewedScheduleRevisionId: season.matches[0].revisionId,
      proposedState: 'IN_PROGRESS' as const,
      correctionReason: 'Correct the recorded end',
      supportingBasis: 'Verified referee chronology',
    };
    const first = await reversals.create(scope, report.matchId, input, randomUUID());
    const detail = await reversals.inspect(scope, first.data.id);
    await reversals.submit(scope, first.data.id, {
      expectedRevision: '1',
      expectedCaseRevision: '1',
      expectedMatchRevision: '2',
      reviewedContentDigest: detail.contentDigest,
      reviewedBasisDigest: detail.basisDigest,
    });
    await reversals.process(
      { ...scope, principal: { kind: 'session', accountId: base.accounts[2].id } },
      first.data.id,
      'return',
      {
        expectedRevision: '2',
        expectedCaseRevision: '2',
        submittedVersionId: first.data.id,
        reason: 'Clarify source evidence',
      },
    );
    await expect(
      reversals.create(
        scope,
        report.matchId,
        {
          ...input,
          predecessorVersionId: first.data.id,
          expectedCaseRevision: '3',
          expectedRevision: '2',
        },
        randomUUID(),
      ),
    ).rejects.toMatchObject({ code: 'REVISION_CONFLICT' });
    const next = await reversals.create(
      scope,
      report.matchId,
      { ...input, predecessorVersionId: first.data.id, expectedCaseRevision: '3' },
      randomUUID(),
    );
    expect(next).toMatchObject({ status: 201 });
    expect((await reversals.inspect(scope, next.data.id)).version).toMatchObject({
      predecessorVersionId: first.data.id,
      versionNumber: 2,
      state: 'DRAFT',
    });
  });
  it('waits for a known reversal case before locking the report case during successor creation', async () => {
    report = await savedReport(true);
    const input = {
      expectedMatchRevision: '2',
      reviewedScheduleRevisionId: season.matches[0].revisionId,
      proposedState: 'IN_PROGRESS' as const,
      correctionReason: 'Recorded end requires independent correction',
      supportingBasis: 'Signed referee chronology',
    };
    const first = await reversals.create(scope, report.matchId, input, randomUUID());
    let detail = await reversals.inspect(scope, first.data.id);
    await reversals.submit(scope, first.data.id, {
      expectedRevision: '1',
      expectedCaseRevision: '1',
      expectedMatchRevision: '2',
      reviewedContentDigest: detail.contentDigest,
      reviewedBasisDigest: detail.basisDigest,
    });
    await reversals.process(
      { ...scope, principal: { kind: 'session', accountId: base.accounts[2].id } },
      first.data.id,
      'return',
      {
        expectedRevision: '2',
        expectedCaseRevision: '2',
        submittedVersionId: first.data.id,
        reason: 'Clarify the supporting chronology',
      },
    );
    detail = await reversals.inspect(scope, first.data.id);
    const blocker = await pool.connect();
    let observer: PoolClient | undefined;
    let creating: Promise<unknown> | undefined;
    try {
      observer = await pool.connect();
      await blocker.query('BEGIN');
      await blocker.query(
        'SELECT id FROM match_progression_correction_case WHERE id=$1 FOR UPDATE',
        [detail.version.caseId],
      );
      creating = reversals
        .create(
          scope,
          report.matchId,
          {
            ...input,
            expectedCaseRevision: '3',
            expectedRevision: '3',
            predecessorVersionId: first.data.id,
          },
          randomUUID(),
        )
        .then(
          (value) => ({ value }),
          (error) => ({ error }),
        );
      let waiting = false;
      for (let attempt = 0; attempt < 100; attempt++) {
        const result = await observer.query<{ waiting: boolean }>(
          `SELECT EXISTS(SELECT 1 FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock' AND query LIKE '%match_progression_correction%') AS waiting`,
        );
        if (result.rows[0].waiting) {
          waiting = true;
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      expect(waiting).toBe(true);
      await observer.query('BEGIN');
      await expect(
        observer.query('SELECT id FROM match_report_case WHERE id=$1 FOR UPDATE NOWAIT', [
          report.caseId,
        ]),
      ).resolves.toMatchObject({ rowCount: 1 });
      await observer.query('ROLLBACK');
      await blocker.query('COMMIT');
      expect(await creating).toMatchObject({ value: { status: 201 } });
    } finally {
      try {
        if (observer) await observer.query('ROLLBACK');
      } finally {
        observer?.release(true);
        try {
          await blocker.query('ROLLBACK');
        } finally {
          blocker.release(true);
          if (creating) await creating;
        }
      }
    }
  });

  it('explicitly refreshes a stale reversal Draft after an allowed actual-time correction', async () => {
    report = await savedReport(true);
    const proposal = {
      expectedMatchRevision: '2',
      reviewedScheduleRevisionId: season.matches[0].revisionId,
      proposedState: 'IN_PROGRESS' as const,
      correctionReason: 'Referee evidence proves the recorded end was false',
      supportingBasis: 'Verified match chronology',
    };
    const created = await reversals.create(scope, report.matchId, proposal, randomUUID());
    await progression.record(
      scope,
      report.versionId,
      {
        kind: 'CORRECT_TIMES',
        expectedRevision: '1',
        expectedMatchRevision: '2',
        reviewedScheduleRevisionId: season.matches[0].revisionId,
        actualKickoff: '2026-08-20T10:05:00.000Z',
        actualEnd: '2026-08-20T12:05:00.000Z',
        correctionReason: 'Correct the recorded clock instants',
        supportingBasis: 'Verified original clock log',
      },
      randomUUID(),
    );
    const stale = await reversals.inspect(scope, created.data.id);
    await expect(
      reversals.submit(scope, created.data.id, {
        expectedRevision: '1',
        expectedCaseRevision: '1',
        expectedMatchRevision: '3',
        reviewedContentDigest: stale.contentDigest,
        reviewedBasisDigest: stale.basisDigest,
      }),
    ).rejects.toMatchObject({ code: 'BASIS_CHANGED' });
    await reversals.reviseDraft(scope, created.data.id, {
      ...proposal,
      expectedRevision: '1',
      expectedCaseRevision: '1',
      expectedMatchRevision: '3',
      reviewedContentDigest: stale.contentDigest,
      reviewedBasisDigest: stale.basisDigest,
    });
    let fresh = await reversals.inspect(scope, created.data.id);
    expect(fresh.version).toMatchObject({
      revision: 2n,
      expectedMatchRevision: 3n,
      beforeKickoff: new Date('2026-08-20T10:05:00Z'),
      proposedKickoff: new Date('2026-08-20T10:05:00Z'),
    });
    await reversals.submit(scope, created.data.id, {
      expectedRevision: '2',
      expectedCaseRevision: '2',
      expectedMatchRevision: '3',
      reviewedContentDigest: fresh.contentDigest,
      reviewedBasisDigest: fresh.basisDigest,
    });
    fresh = await reversals.inspect(scope, created.data.id);
    await reversals.approve(
      { ...scope, principal: { kind: 'session', accountId: base.accounts[2].id } },
      created.data.id,
      {
        expectedRevision: '3',
        expectedCaseRevision: '3',
        expectedMatchRevision: '3',
        submittedVersionId: created.data.id,
        reviewedContentDigest: fresh.contentDigest,
        reviewedBasisDigest: fresh.basisDigest,
      },
      randomUUID(),
    );
    expect(
      await database.client.match.findUniqueOrThrow({ where: { id: report.matchId } }),
    ).toMatchObject({
      state: 'IN_PROGRESS',
      revision: 4n,
      actualKickoff: new Date('2026-08-20T10:05:00Z'),
      actualEnd: null,
    });
    expect(
      await database.client.matchReportVersion.findUniqueOrThrow({
        where: { id: report.versionId },
      }),
    ).toMatchObject({ state: 'DRAFT', revision: 2n, actualEnd: new Date('2026-08-20T12:05:00Z') });
  });

  it('rejects reversal submission when a new pending initial report was not reviewed', async () => {
    report = await savedReport(true);
    const created = await reversals.create(
      scope,
      report.matchId,
      {
        expectedMatchRevision: '2',
        reviewedScheduleRevisionId: season.matches[0].revisionId,
        proposedState: 'IN_PROGRESS',
        correctionReason: 'False end',
        supportingBasis: 'Signed referee chronology',
      },
      randomUUID(),
    );
    const reviewed = await reports.validate(scope, report.versionId, { expectedRevision: '1' });
    await reports.submit(scope, report.versionId, {
      expectedRevision: '1',
      expectedCaseRevision: '1',
      expectedMatchRevision: '2',
      reviewedContentDigest: reviewed.contentDigest,
      reviewedBasisDigest: reviewed.basisDigest,
    });
    const detail = await reversals.inspect(scope, created.data.id);
    await expect(
      reversals.submit(scope, created.data.id, {
        expectedRevision: '1',
        expectedCaseRevision: '1',
        expectedMatchRevision: '2',
        reviewedContentDigest: detail.contentDigest,
        reviewedBasisDigest: detail.basisDigest,
      }),
    ).rejects.toMatchObject({ code: 'BASIS_CHANGED' });
    expect(
      await database.client.matchProgressionCorrectionVersion.findUniqueOrThrow({
        where: { id: created.data.id },
      }),
    ).toMatchObject({ state: 'DRAFT' });
  });

  it('independently reverses a proved false end and returns the exact Pending initial report without rewriting content', async () => {
    report = await savedReport(true);
    const reviewed = await reports.validate(scope, report.versionId, { expectedRevision: '1' });
    await reports.submit(scope, report.versionId, {
      expectedRevision: '1',
      expectedCaseRevision: '1',
      expectedMatchRevision: '2',
      reviewedContentDigest: reviewed.contentDigest,
      reviewedBasisDigest: reviewed.basisDigest,
    });
    const before = await database.client.matchReportVersion.findUniqueOrThrow({
      where: { id: report.versionId },
    });
    const proposal = await reversals.create(
      scope,
      report.matchId,
      {
        expectedMatchRevision: '2',
        reviewedScheduleRevisionId: season.matches[0].revisionId,
        reviewedReportVersionId: report.versionId,
        proposedState: 'IN_PROGRESS',
        correctionReason: 'End was recorded in error; play had only started',
        supportingBasis: 'Signed referee chronology proves the false end',
      },
      randomUUID(),
    );
    let detail = await reversals.inspect(scope, proposal.data.id);
    await reversals.submit(scope, proposal.data.id, {
      expectedRevision: '1',
      expectedCaseRevision: '1',
      expectedMatchRevision: '2',
      reviewedContentDigest: detail.contentDigest,
      reviewedBasisDigest: detail.basisDigest,
    });
    detail = await reversals.inspect(scope, proposal.data.id);
    const manager = {
      ...scope,
      principal: { kind: 'session' as const, accountId: base.accounts[2].id },
    };
    const reportReview = await reports.validate(scope, report.versionId, { expectedRevision: '2' });
    await expect(
      decisions.confirm(
        manager,
        report.versionId,
        {
          expectedRevision: '2',
          expectedCaseRevision: '2',
          expectedMatchRevision: '2',
          submittedVersionId: report.versionId,
          reviewedContentDigest: reportReview.contentDigest,
          reviewedBasisDigest: reportReview.basisDigest,
        },
        randomUUID(),
      ),
    ).rejects.toMatchObject({ code: 'STATE_CONFLICT' });
    await reversals.approve(
      manager,
      proposal.data.id,
      {
        expectedRevision: '2',
        expectedCaseRevision: '2',
        expectedMatchRevision: '2',
        submittedVersionId: proposal.data.id,
        reviewedContentDigest: detail.contentDigest,
        reviewedBasisDigest: detail.basisDigest,
      },
      randomUUID(),
    );
    expect(await database.client.match.findUnique({ where: { id: report.matchId } })).toMatchObject(
      {
        state: 'IN_PROGRESS',
        actualKickoff: before.actualKickoff,
        actualEnd: null,
        revision: 3n,
        officialReportVersionId: null,
      },
    );
    const after = await database.client.matchReportVersion.findUniqueOrThrow({
      where: { id: report.versionId },
    });
    expect(after).toMatchObject({
      state: 'RETURNED',
      actualKickoff: before.actualKickoff,
      actualEnd: before.actualEnd,
      enteredHomeScore: before.enteredHomeScore,
      enteredAwayScore: before.enteredAwayScore,
      submittedAt: before.submittedAt,
    });
    expect(
      await database.client.matchReportProgressionReturn.findUnique({
        where: { reportVersionId: report.versionId },
      }),
    ).toMatchObject({ correctionVersionId: proposal.data.id, matchId: report.matchId });
    expect(
      await database.client.auditRecord.findMany({
        where: { objectId: report.caseId, actionCode: 'MATCH_REPORT_RETURNED_BY_PROGRESSION' },
      }),
    ).toMatchObject([
      {
        beforeData: { reportVersionId: report.versionId, revision: '2', state: 'PENDING' },
        afterData: {
          reportVersionId: report.versionId,
          revision: '3',
          state: 'RETURNED',
          correctionVersionId: proposal.data.id,
          caseRevision: '3',
        },
      },
    ]);
    expect(
      await database.client.season.findUnique({ where: { id: season.seasonId } }),
    ).toMatchObject({ statisticsRevision: 0n });
  });

  it.each(['return', 'reject', 'withdraw'] as const)(
    'processes reversal %s without changing facts and approves only a reviewed successor',
    async (action) => {
      report = await savedReport(true);
      const proposalInput = {
        expectedMatchRevision: '2',
        reviewedScheduleRevisionId: season.matches[0].revisionId,
        proposedState: 'IN_PROGRESS' as const,
        correctionReason: 'False recorded end',
        supportingBasis: 'Signed chronology proves only a real start',
      };
      const created = await reversals.create(scope, report.matchId, proposalInput, randomUUID());
      let reviewed = await reversals.inspect(scope, created.data.id);
      await reversals.submit(scope, created.data.id, {
        expectedRevision: '1',
        expectedCaseRevision: '1',
        expectedMatchRevision: '2',
        reviewedContentDigest: reviewed.contentDigest,
        reviewedBasisDigest: reviewed.basisDigest,
      });
      const manager = {
        ...scope,
        principal: { kind: 'session' as const, accountId: base.accounts[2].id },
      };
      await reversals.process(action === 'withdraw' ? scope : manager, created.data.id, action, {
        expectedRevision: '2',
        expectedCaseRevision: '2',
        submittedVersionId: created.data.id,
        reason: 'Prepare a genuinely reviewed successor',
      });
      expect(
        await database.client.match.findUnique({ where: { id: report.matchId } }),
      ).toMatchObject({
        state: 'ENDED',
        revision: 2n,
        actualEnd: new Date('2026-08-20T12:00:00Z'),
      });
      const successor = await reversals.create(
        scope,
        report.matchId,
        {
          ...proposalInput,
          predecessorVersionId: created.data.id,
          expectedRevision: '3',
          expectedCaseRevision: '3',
        },
        randomUUID(),
      );
      reviewed = await reversals.inspect(scope, successor.data.id);
      await reversals.submit(scope, successor.data.id, {
        expectedRevision: '1',
        expectedCaseRevision: '4',
        expectedMatchRevision: '2',
        reviewedContentDigest: reviewed.contentDigest,
        reviewedBasisDigest: reviewed.basisDigest,
      });
      reviewed = await reversals.inspect(scope, successor.data.id);
      const intent = {
        expectedRevision: '2',
        expectedCaseRevision: '5',
        expectedMatchRevision: '2',
        submittedVersionId: successor.data.id,
        reviewedContentDigest: reviewed.contentDigest,
        reviewedBasisDigest: reviewed.basisDigest,
      };
      const key = randomUUID();
      const approved = await reversals.approve(
        manager,
        successor.data.id,
        {
          ...intent,
          submittedVersionId: successor.data.id.toUpperCase(),
        },
        key,
      );
      expect(await reversals.approve(manager, successor.data.id, intent, key)).toEqual(approved);
      expect(
        await database.client.match.findUnique({ where: { id: report.matchId } }),
      ).toMatchObject({ state: 'IN_PROGRESS', revision: 3n, actualEnd: null });
      expect(
        await database.client.matchReportVersion.findUnique({ where: { id: report.versionId } }),
      ).toMatchObject({
        state: 'DRAFT',
        revision: 1n,
        actualEnd: new Date('2026-08-20T12:00:00Z'),
      });
      expect(
        await database.client.matchReportProgressionReturn.count({
          where: { matchId: report.matchId },
        }),
      ).toBe(0);
    },
  );

  it('records progression without treating old discrepancy evidence as review of a replacement schedule', async () => {
    report = await savedReport();
    await reports.save(
      scope,
      report.versionId,
      {
        expectedRevision: '1',
        expectedCaseRevision: '1',
        reviewedScheduleRevisionId: season.matches[0].revisionId,
        content: { discrepancyReason: 'Evidence explicitly reviewed against R1' },
      },
      randomUUID(),
    );
    const { erroneous } = await amendedSchedule('2026-08-19T09:00:00Z', '2026-08-21T10:00:00Z');
    await progression.record(
      scope,
      report.versionId,
      {
        kind: 'START',
        expectedRevision: '2',
        expectedMatchRevision: '1',
        reviewedScheduleRevisionId: erroneous.id,
        actualKickoff: '2026-08-20T10:00:00Z',
      },
      randomUUID(),
    );
    expect(
      await database.client.match.findUniqueOrThrow({ where: { id: report.matchId } }),
    ).toMatchObject({ state: 'IN_PROGRESS' });
    expect(
      await database.client.matchReportScheduleBasis.findUniqueOrThrow({
        where: { reportVersionId: report.versionId },
      }),
    ).toMatchObject({
      reviewedScheduleRevisionId: season.matches[0].revisionId,
      discrepancyReason: 'Evidence explicitly reviewed against R1',
    });
    const assessed = await reports.validate(scope, report.versionId, {
      expectedRevision: '3',
      pageSize: 100,
    });
    expect(assessed.findings.map((row) => row.code)).toContain('SCHEDULE_REVIEW_CHANGED');
  });

  it('keeps the reviewed schedule and evidence when a successor is created after schedule drift', async () => {
    report = await savedReport(true);
    await reports.save(
      scope,
      report.versionId,
      {
        expectedRevision: '1',
        expectedCaseRevision: '1',
        reviewedScheduleRevisionId: season.matches[0].revisionId,
        content: { discrepancyReason: 'Evidence reviewed against the original schedule' },
      },
      randomUUID(),
    );
    const assessed = await reports.validate(scope, report.versionId, { expectedRevision: '2' });
    await reports.submit(scope, report.versionId, {
      expectedRevision: '2',
      expectedCaseRevision: '2',
      expectedMatchRevision: '2',
      reviewedContentDigest: assessed.contentDigest,
      reviewedBasisDigest: assessed.basisDigest,
    });
    await reports.process(scope, report.versionId, 'withdraw', {
      expectedRevision: '3',
      expectedCaseRevision: '3',
      submittedVersionId: report.versionId,
      reason: 'Review replacement schedule',
    });
    await amendedSchedule('2026-08-21T09:00:00Z', '2026-08-25T10:00:00Z');
    const successor = await reports.create(
      scope,
      report.matchId,
      {
        expectedCaseRevision: '4',
        expectedMatchRevision: '2',
        predecessorVersionId: report.versionId,
      },
      randomUUID(),
    );
    expect(
      await database.client.matchReportScheduleBasis.findUniqueOrThrow({
        where: { reportVersionId: successor.data.id },
      }),
    ).toMatchObject({
      reviewedScheduleRevisionId: season.matches[0].revisionId,
      discrepancyReason: 'Evidence reviewed against the original schedule',
    });
    const validation = await reports.validate(scope, successor.data.id, {
      expectedRevision: '1',
      pageSize: 100,
    });
    expect(validation.findings.map((row) => row.code)).toContain('SCHEDULE_REVIEW_CHANGED');
  });

  it('preserves an unreleased reconciliation proposal in a successor with the same reviewed schedule', async () => {
    const { match, historical, change, erroneous } = await amendedSchedule(
      '2026-08-21T09:00:00Z',
      '2026-08-25T10:00:00Z',
    );
    report = await savedReport(true);
    await database.client.scheduleChangeDecisionEvidence.create({
      data: {
        versionId: change.id,
        matchId: match.matchId,
        approverId: base.accounts[2].id,
        checkedAt: new Date('2026-08-21T09:00:00Z'),
        summary: 'Retained no-play evidence',
        reference: 'Reviewed source',
      },
    });
    await reports.save(
      scope,
      report.versionId,
      {
        expectedRevision: '1',
        expectedCaseRevision: '1',
        reviewedScheduleRevisionId: erroneous.id,
        content: {
          discrepancyReason: 'Signed original proves the prior occurrence',
          historicalScheduleRevisionId: historical.id,
          reconciliationRequested: true,
        },
      },
      randomUUID(),
    );
    const assessed = await reports.validate(scope, report.versionId, { expectedRevision: '2' });
    expect(assessed.blockingCount).toBe(0);
    await reports.submit(scope, report.versionId, {
      expectedRevision: '2',
      expectedCaseRevision: '2',
      expectedMatchRevision: '2',
      reviewedContentDigest: assessed.contentDigest,
      reviewedBasisDigest: assessed.basisDigest,
    });
    await reports.process(
      { ...scope, principal: { kind: 'session', accountId: base.accounts[2].id } },
      report.versionId,
      'return',
      {
        expectedRevision: '3',
        expectedCaseRevision: '3',
        submittedVersionId: report.versionId,
        reason: 'Clarify retained proposal wording',
      },
    );
    const successor = await reports.successor(
      scope,
      report.versionId,
      { expectedRevision: '4', expectedCaseRevision: '4', expectedMatchRevision: '2' },
      randomUUID(),
    );
    expect(
      await database.client.matchReportScheduleBasis.findUniqueOrThrow({
        where: { reportVersionId: successor.data.id },
      }),
    ).toMatchObject({
      reviewedScheduleRevisionId: erroneous.id,
      historicalScheduleRevisionId: historical.id,
      reconciliationRequested: true,
      discrepancyReason: 'Signed original proves the prior occurrence',
    });
    expect(
      (await reports.validate(scope, successor.data.id, { expectedRevision: '1' })).blockingCount,
    ).toBe(0);
  });

  async function amendedSchedule(
    approvedAtIso: string,
    scheduledAtIso: string,
    stadiumId?: string,
  ) {
    const match = season.matches[0];
    const historical = await database.client.matchScheduleRevision.findUniqueOrThrow({
      where: { id: match.revisionId },
    });
    const replacementStadium = stadiumId
      ? await database.client.stadium.findUniqueOrThrow({ where: { id: stadiumId } })
      : null;
    const changeCase = await database.client.scheduleChangeCase.create({
      data: { seasonId: season.seasonId },
    });
    const change = await database.client.scheduleChangeVersion.create({
      data: {
        seasonId: season.seasonId,
        caseId: changeCase.id,
        versionNumber: 1,
        preparedBy: base.accounts[0].id,
        action: 'ALLOCATE',
        reason: 'Later erroneous amendment',
        supportingBasis: 'Incorrect unplayed assumption',
      },
    });
    await database.client.scheduleChangeItem.create({
      data: {
        seasonId: season.seasonId,
        changeVersionId: change.id,
        matchId: match.matchId,
        expectedScheduleRevisionId: historical.id,
        expectedMatchRevision: 1n,
        proposedAt: new Date(scheduledAtIso),
        proposedStadiumId: replacementStadium?.id ?? historical.stadiumId,
      },
    });
    await database.client.scheduleChangeVersion.update({
      where: { id: change.id },
      data: {
        state: 'PENDING',
        submittedAt: new Date(new Date(approvedAtIso).getTime() - 3600000),
      },
    });
    await database.client.scheduleChangeVersion.update({
      where: { id: change.id },
      data: {
        state: 'APPROVED',
        decidedAt: new Date(approvedAtIso),
        decidedBy: base.accounts[2].id,
      },
    });
    const descriptors = historical.officialSnapshot as {
      homeClub: object;
      awayClub: object;
      stadium: object;
    };
    const oldSnapshot = {
      homeClub: descriptors.homeClub,
      awayClub: descriptors.awayClub,
      stadium: replacementStadium
        ? {
            id: replacementStadium.id,
            code: replacementStadium.code,
            name: replacementStadium.name,
          }
        : descriptors.stadium,
    };
    const erroneous = await database.client.matchScheduleRevision.create({
      data: {
        seasonId: season.seasonId,
        matchId: match.matchId,
        number: 2,
        scheduledAt: new Date(scheduledAtIso),
        stadiumId: replacementStadium?.id ?? historical.stadiumId,
        allocationState: 'ALLOCATED',
        changeVersionId: change.id,
        createdAt: new Date(approvedAtIso),
        officialSnapshot: {
          schemaVersion: 1,
          source: {
            initialVersionId: season.scheduleId,
            approvedDraftItemId: match.itemId,
            changeVersionId: change.id,
          },
          ...oldSnapshot,
        },
      },
    });
    await database.client.match.update({
      where: { id: match.matchId },
      data: { currentScheduleRevisionId: erroneous.id },
    });
    return { match, historical, change, erroneous };
  }

  it('validates merged reconciliation requirements before persistence and preserves complete sparse requests', async () => {
    report = await savedReport();
    await expect(
      reports.save(
        scope,
        report.versionId,
        {
          expectedRevision: '1',
          expectedCaseRevision: '1',
          reviewedScheduleRevisionId: season.matches[0].revisionId,
          content: { reconciliationRequested: true },
        },
        randomUUID(),
      ),
    ).rejects.toMatchObject({ status: 400, code: 'VALIDATION_FAILED' });
    await reports.save(
      scope,
      report.versionId,
      {
        expectedRevision: '1',
        expectedCaseRevision: '1',
        reviewedScheduleRevisionId: season.matches[0].revisionId,
        content: {
          reconciliationRequested: true,
          historicalScheduleRevisionId: season.matches[0].revisionId,
          discrepancyReason: 'Retained historical source evidence',
        },
      },
      randomUUID(),
    );
    await reports.save(
      scope,
      report.versionId,
      {
        expectedRevision: '2',
        expectedCaseRevision: '2',
        reviewedScheduleRevisionId: season.matches[0].revisionId,
        content: { discrepancyReason: 'Clarified retained evidence' },
      },
      randomUUID(),
    );
    expect(
      await database.client.matchReportScheduleBasis.findUniqueOrThrow({
        where: { reportVersionId: report.versionId },
      }),
    ).toMatchObject({
      reconciliationRequested: true,
      historicalScheduleRevisionId: season.matches[0].revisionId,
      discrepancyReason: 'Clarified retained evidence',
    });
  });
  it('includes and deduplicates master impact through historical and reviewed stadiums', async () => {
    report = await savedReport();
    const stadium = await database.client.stadium.create({
      data: { code: `P5_${randomUUID().slice(0, 8).toUpperCase()}`, name: 'Replacement stadium' },
    });
    const { historical, erroneous } = await amendedSchedule(
      '2026-08-19T09:00:00Z',
      '2026-08-20T11:00:00Z',
      stadium.id,
    );
    await reports.save(
      scope,
      report.versionId,
      {
        expectedRevision: '1',
        expectedCaseRevision: '1',
        reviewedScheduleRevisionId: erroneous.id,
        content: {
          historicalScheduleRevisionId: historical.id,
          reconciliationRequested: true,
          discrepancyReason: 'Verified historical venue',
        },
      },
      randomUUID(),
    );
    for (const id of [historical.stadiumId!, stadium.id])
      expect(
        await resultMasterImpactIds(database.client, {
          seasonId: season.seasonId,
          resourceKind: 'STADIUM',
          resourceId: id,
        }),
      ).toEqual([report.versionId]);
    await reports.save(
      scope,
      report.versionId,
      {
        expectedRevision: '2',
        expectedCaseRevision: '2',
        reviewedScheduleRevisionId: erroneous.id,
        content: {
          historicalScheduleRevisionId: erroneous.id,
          reconciliationRequested: false,
        },
      },
      randomUUID(),
    );
    expect(
      await resultMasterImpactIds(database.client, {
        seasonId: season.seasonId,
        resourceKind: 'STADIUM',
        resourceId: stadium.id,
      }),
    ).toEqual([report.versionId]);
  });
  it('clears old discrepancy evidence when a sparse edit reviews a replacement schedule', async () => {
    report = await savedReport();
    await reports.save(
      scope,
      report.versionId,
      {
        expectedRevision: '1',
        expectedCaseRevision: '1',
        reviewedScheduleRevisionId: season.matches[0].revisionId,
        content: { discrepancyReason: 'Evidence reviewed only for original schedule A' },
      },
      randomUUID(),
    );
    const { erroneous } = await amendedSchedule('2026-08-19T09:00:00Z', '2026-08-20T11:00:00Z');
    const replacementEvidence = {
      expectedRevision: '2',
      expectedCaseRevision: '2',
      reviewedScheduleRevisionId: erroneous.id,
      content: { reconciliationRequested: false },
    };
    const saveKey = randomUUID();
    await expect(
      reports.save(
        scope,
        report.versionId,
        { ...replacementEvidence, reviewedScheduleRevisionId: season.matches[0].revisionId },
        saveKey,
      ),
    ).rejects.toMatchObject({ code: 'BASIS_CHANGED' });
    await reports.save(scope, report.versionId, replacementEvidence, saveKey);
    await expect(
      reports.save(
        scope,
        report.versionId,
        { ...replacementEvidence, reviewedScheduleRevisionId: season.matches[0].revisionId },
        saveKey,
      ),
    ).rejects.toMatchObject({ status: 409 });
    expect(
      await database.client.matchReportScheduleBasis.findUniqueOrThrow({
        where: { reportVersionId: report.versionId },
      }),
    ).toMatchObject({
      reviewedScheduleRevisionId: erroneous.id,
      discrepancyReason: null,
      historicalScheduleRevisionId: null,
      reconciliationRequested: false,
    });
    await reports.save(
      scope,
      report.versionId,
      {
        expectedRevision: '3',
        expectedCaseRevision: '3',
        reviewedScheduleRevisionId: erroneous.id,
        content: { discrepancyReason: 'New evidence explicitly reviewed for schedule B' },
      },
      randomUUID(),
    );
    await reports.save(
      scope,
      report.versionId,
      {
        expectedRevision: '4',
        expectedCaseRevision: '4',
        reviewedScheduleRevisionId: erroneous.id,
        content: { reconciliationRequested: false },
      },
      randomUUID(),
    );
    expect(
      await database.client.matchReportScheduleBasis.findUniqueOrThrow({
        where: { reportVersionId: report.versionId },
      }),
    ).toMatchObject({
      reviewedScheduleRevisionId: erroneous.id,
      discrepancyReason: 'New evidence explicitly reviewed for schedule B',
    });
  });
  it('atomically releases an erroneous later schedule through a new reconciliation origin and retains its authorizing report after UC19', async () => {
    const { match, historical, change, erroneous } = await amendedSchedule(
      '2026-08-21T09:00:00Z',
      '2026-08-25T10:00:00Z',
    );
    report = await savedReport(true);
    await database.client.matchReportScheduleBasis.update({
      where: { reportVersionId: report.versionId },
      data: {
        reviewedScheduleRevisionId: erroneous.id,
        historicalScheduleRevisionId: historical.id,
        reconciliationRequested: true,
        discrepancyReason: 'Signed original report proves play under the earlier approved schedule',
      },
    });
    const missingProof = await reports.validate(scope, report.versionId, {
      expectedRevision: '1',
      pageSize: 100,
    });
    expect(missingProof.findings.map((row) => row.code)).toContain('RECONCILIATION_BASIS_INVALID');
    await expect(
      reports.submit(scope, report.versionId, {
        expectedRevision: '1',
        expectedCaseRevision: '1',
        expectedMatchRevision: '2',
        reviewedContentDigest: missingProof.contentDigest,
        reviewedBasisDigest: missingProof.basisDigest,
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
    expect(
      await database.client.matchScheduleReconciliation.count({
        where: { matchId: match.matchId },
      }),
    ).toBe(0);
    await database.client.scheduleChangeDecisionEvidence.create({
      data: {
        versionId: change.id,
        matchId: match.matchId,
        approverId: base.accounts[2].id,
        checkedAt: new Date('2026-08-21T09:00:00Z'),
        summary: 'Incorrectly asserted that the original fixture had not occurred',
        reference: 'Retained no-play check',
      },
    });
    let reviewed = await reports.validate(scope, report.versionId, { expectedRevision: '1' });
    expect(reviewed.blockingCount).toBe(0);
    await reports.submit(scope, report.versionId, {
      expectedRevision: '1',
      expectedCaseRevision: '1',
      expectedMatchRevision: '2',
      reviewedContentDigest: reviewed.contentDigest,
      reviewedBasisDigest: reviewed.basisDigest,
    });
    reviewed = await reports.validate(scope, report.versionId, { expectedRevision: '2' });
    const manager = {
      ...scope,
      principal: { kind: 'session' as const, accountId: base.accounts[2].id },
    };
    const key = randomUUID();
    const confirmation = {
      expectedRevision: '2',
      expectedCaseRevision: '2',
      expectedMatchRevision: '2',
      submittedVersionId: report.versionId,
      reviewedContentDigest: reviewed.contentDigest,
      reviewedBasisDigest: reviewed.basisDigest,
    };
    try {
      await pool.query(`DROP TRIGGER IF EXISTS test_reject_reconciliation_stats ON club_season_stats; DROP FUNCTION IF EXISTS test_reject_reconciliation_stats();
CREATE FUNCTION test_reject_reconciliation_stats() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Injected reconciliation rebuild failure'; END; $$;
CREATE TRIGGER test_reject_reconciliation_stats BEFORE INSERT ON club_season_stats FOR EACH ROW EXECUTE FUNCTION test_reject_reconciliation_stats()`);
      await expect(decisions.confirm(manager, report.versionId, confirmation, key)).rejects.toThrow(
        'Injected reconciliation rebuild failure',
      );
      expect(
        await database.client.match.findUniqueOrThrow({ where: { id: match.matchId } }),
      ).toMatchObject({
        officialReportVersionId: null,
        currentScheduleRevisionId: erroneous.id,
        revision: 2n,
        state: 'ENDED',
      });
      expect(
        await database.client.matchReportVersion.findUniqueOrThrow({
          where: { id: report.versionId },
        }),
      ).toMatchObject({ state: 'PENDING', revision: 2n });
      expect(
        await database.client.matchScheduleReconciliation.count({
          where: { matchId: match.matchId },
        }),
      ).toBe(0);
      expect(
        await database.client.matchScheduleRevision.count({ where: { matchId: match.matchId } }),
      ).toBe(2);
      expect(
        await database.client.seasonResultFreeze.count({ where: { seasonId: season.seasonId } }),
      ).toBe(0);
      expect(
        await database.client.clubSeasonStats.count({ where: { seasonId: season.seasonId } }),
      ).toBe(0);
      expect(
        await database.client.season.findUniqueOrThrow({ where: { id: season.seasonId } }),
      ).toMatchObject({ statisticsRevision: 0n, resultReviewRevision: 0n });
      expect(await database.client.commandReceipt.count({ where: { requestKey: key } })).toBe(0);
      expect(
        await database.client.auditRecord.count({
          where: { objectId: match.matchId, actionCode: 'MATCH_SCHEDULE_RECONCILED' },
        }),
      ).toBe(0);
    } finally {
      await pool.query(
        'DROP TRIGGER IF EXISTS test_reject_reconciliation_stats ON club_season_stats; DROP FUNCTION IF EXISTS test_reject_reconciliation_stats()',
      );
    }
    const confirmed = await decisions.confirm(manager, report.versionId, confirmation, key);
    expect(await decisions.confirm(manager, report.versionId, confirmation, key)).toEqual(
      confirmed,
    );
    const authorization = await database.client.matchScheduleReconciliation.findFirstOrThrow({
      where: { matchId: match.matchId },
    });
    expect(authorization).toMatchObject({
      historicalScheduleRevisionId: historical.id,
      erroneousScheduleRevisionId: erroneous.id,
      authorizingReportVersionId: report.versionId,
      approvedBy: base.accounts[2].id,
    });
    const dangling = await pool.connect();
    try {
      await dangling.query('BEGIN');
      await dangling.query(
        `INSERT INTO match_schedule_reconciliation(id,match_id,season_id,historical_schedule_revision_id,erroneous_schedule_revision_id,authorizing_report_version_id,approved_by,reason,supporting_basis) SELECT $1,match_id,season_id,historical_schedule_revision_id,erroneous_schedule_revision_id,authorizing_report_version_id,approved_by,reason,supporting_basis FROM match_schedule_reconciliation WHERE id=$2`,
        [randomUUID(), authorization.id],
      );
      await expect(dangling.query('COMMIT')).rejects.toHaveProperty('code', '23514');
    } finally {
      try {
        await dangling.query('ROLLBACK');
      } finally {
        dangling.release(true);
      }
    }
    const reconciled = await database.client.matchScheduleRevision.findFirstOrThrow({
      where: { reconciliationId: authorization.id },
    });
    expect(reconciled).toMatchObject({
      number: 3,
      allocationState: 'RELEASED',
      scheduledAt: historical.scheduledAt,
      stadiumId: historical.stadiumId,
      initialVersionId: null,
      changeVersionId: null,
    });
    expect(reconciled.createdAt.getTime()).toBeGreaterThan(
      new Date('2026-08-21T09:00:00Z').getTime(),
    );
    const originalId = report.versionId;
    const retainedReview = await reports.validate(scope, originalId, {
      expectedRevision: confirmed.data.revision,
    });
    expect(retainedReview.countsByCategory.SCHEDULE ?? 0).toBe(0);
    const current = await database.client.match.findUniqueOrThrow({ where: { id: match.matchId } });
    const correction = await reports.createCorrection(
      manager,
      match.matchId,
      {
        expectedMatchRevision: current.revision.toString(),
        expectedCaseRevision: '3',
        baseOfficialReportVersionId: originalId,
        correctionReason: 'Correct the score without changing reconciliation provenance',
      },
      randomUUID(),
    );
    await reports.save(
      manager,
      correction.data.id,
      {
        expectedRevision: '1',
        expectedCaseRevision: '4',
        content: { goals: [], enteredHomeScore: 0, enteredAwayScore: 0 },
      },
      randomUUID(),
    );
    reviewed = await reports.validate(manager, correction.data.id, { expectedRevision: '2' });
    await reports.submit(manager, correction.data.id, {
      expectedRevision: '2',
      expectedCaseRevision: '5',
      expectedMatchRevision: current.revision.toString(),
      reviewedContentDigest: reviewed.contentDigest,
      reviewedBasisDigest: reviewed.basisDigest,
    });
    reviewed = await reports.validate(manager, correction.data.id, { expectedRevision: '3' });
    await database.client.seasonRoleAssignment.create({
      data: {
        accountId: base.accounts[1].id,
        seasonId: season.seasonId,
        roleCode: 'SEASON_MANAGER',
        grantedBy: base.accounts[0].id,
        grantedAt: new Date(),
      },
    });
    await decisions.approveCorrection(
      { ...manager, principal: { kind: 'session', accountId: base.accounts[1].id } },
      correction.data.id,
      {
        expectedRevision: '3',
        expectedCaseRevision: '6',
        expectedMatchRevision: current.revision.toString(),
        submittedVersionId: correction.data.id,
        baseOfficialReportVersionId: originalId,
        reviewedContentDigest: reviewed.contentDigest,
        reviewedBasisDigest: reviewed.basisDigest,
      },
      randomUUID(),
    );
    expect(
      await database.client.matchScheduleReconciliation.findMany({
        where: { matchId: match.matchId },
      }),
    ).toMatchObject([{ id: authorization.id, authorizingReportVersionId: originalId }]);
    expect(await database.client.match.findUnique({ where: { id: match.matchId } })).toMatchObject({
      currentScheduleRevisionId: reconciled.id,
      officialReportVersionId: correction.data.id,
    });
    expect(
      await database.client.playerSeasonStats.findMany({ where: { seasonId: season.seasonId } }),
    ).toMatchObject([
      { goals: 0, cleanSheets: 1, sourceRevision: 2n },
      { goals: 0, cleanSheets: 1, sourceRevision: 2n },
    ]);
  });

  it('rejects clearing actualKickoff while stored events exist (C11/C18)', async () => {
    report = await savedReport(true);
    const withEvents = await database.client.matchReportVersion.findUniqueOrThrow({
      where: { id: report.versionId },
    });
    const withEventsCase = await database.client.matchReportCase.findUniqueOrThrow({
      where: { id: withEvents.caseId },
    });
    expect(withEvents.regulationVersionId).toBe(season.regulationId);
    await expect(
      reports.save(
        scope,
        report.versionId,
        {
          expectedRevision: withEvents.revision.toString(),
          expectedCaseRevision: withEventsCase.revision.toString(),
          content: { actualKickoff: null, actualEnd: null },
        },
        randomUUID(),
      ),
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
  });

  it('clears regulationVersionId when Draft Save clears actualKickoff to null without stored events (C11)', async () => {
    const draft = await savedReport(false);
    const initial = await database.client.matchReportVersion.findUniqueOrThrow({
      where: { id: draft.versionId },
    });
    const draftCase = await database.client.matchReportCase.findUniqueOrThrow({
      where: { id: initial.caseId },
    });
    await reports.save(
      scope,
      draft.versionId,
      {
        expectedRevision: initial.revision.toString(),
        expectedCaseRevision: draftCase.revision.toString(),
        content: { actualKickoff: '2026-09-01T14:00:00.000Z' },
      },
      randomUUID(),
    );
    const bound = await database.client.matchReportVersion.findUniqueOrThrow({
      where: { id: draft.versionId },
    });
    const boundCase = await database.client.matchReportCase.findUniqueOrThrow({
      where: { id: bound.caseId },
    });
    expect(bound.regulationVersionId).toBe(season.regulationId);
    await reports.save(
      scope,
      draft.versionId,
      {
        expectedRevision: bound.revision.toString(),
        expectedCaseRevision: boundCase.revision.toString(),
        content: { actualKickoff: null },
      },
      randomUUID(),
    );
    const after = await database.client.matchReportVersion.findUniqueOrThrow({
      where: { id: draft.versionId },
    });
    expect(after.actualKickoff).toBeNull();
    expect(after.regulationVersionId).toBeNull();
  });
});
