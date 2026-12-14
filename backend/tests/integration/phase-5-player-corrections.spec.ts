import { Pool } from 'pg';
import { setupPhase3HttpFixture } from './phase-3-fixtures';
import { phase5ReportFixtures } from '../fixtures/phase-5-schema';
import { createOfficialEligibilitySeasonFixture } from '../fixtures/phase-5-eligibility-fixture';
import { ResultImpactService } from '../../src/match-results/result-impact.service';

/**
 * T054 [US7] Integration regression suite for real Player correction discovery,
 * immutable provenance, exact cause/hold atomicity, discarded-draft exclusion,
 * multi-correction cause preservation, and Closed-season preservation without auto-reopening.
 */
describe('Player master correction discovery, provenance, causes, and holds (T054)', () => {
  const fixture = setupPhase3HttpFixture('2026-12-11T23:59:00.000Z');
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });

  afterAll(async () => {
    await pool.end();
  });

  it('discovers sorted affected seasons and matches before Player lock, handles OPEN+CLOSED with/without summaries, excludes discarded drafts, and preserves distinct causes across corrections', async () => {
    const openWithSummary = await createOfficialEligibilitySeasonFixture(fixture, pool, {
      withSummary: true,
      labelPrefix: 'S1',
    });
    const playerId = openWithSummary.season.clubs[0].playerId;
    const closedWithSummary = await createOfficialEligibilitySeasonFixture(fixture, pool, {
      withSummary: true,
      closed: true,
      existingPlayerId: playerId,
      labelPrefix: 'S2',
    });
    const openNoSummary = await createOfficialEligibilitySeasonFixture(fixture, pool, {
      withSummary: false,
      existingPlayerId: playerId,
      labelPrefix: 'S3',
    });

    // Add both an active DRAFT (match 2 of openNoSummary) and a discarded RETURNED draft (match 2 of openWithSummary).
    const db = await pool.connect();
    let discardedVersionId: string;
    let activeDraftVersionId: string;
    try {
      const discarded = await phase5ReportFixtures(db, fixture.staff.registrationOfficerA, {
        ...openWithSummary.season,
        matches: [openWithSummary.season.matches[1]],
      }).pending();
      discardedVersionId = discarded.versionId;
      await db.query(
        "UPDATE match_report_version SET state='RETURNED',decided_by=$1,decided_at=clock_timestamp(),decision_reason='Returned prior to confirmation' WHERE id=$2",
        [fixture.staff.seasonManagerA, discardedVersionId],
      );

      const draft = await phase5ReportFixtures(db, fixture.staff.registrationOfficerA, {
        ...openNoSummary.season,
        matches: [openNoSummary.season.matches[1]],
      }).pending(false);
      activeDraftVersionId = draft.versionId;
    } finally {
      db.release();
    }

    // Verify ResultImpactService.discoverPlayer returns sorted exclusive seasons and shared match locks.
    const impact = fixture.app.get(ResultImpactService);
    const discovered = await impact.discoverPlayer(fixture.database.client, playerId);
    const seasonLocks = discovered.filter((lock) => lock.kind === 'season');
    const matchLocks = discovered.filter((lock) => lock.kind === 'match');
    expect(seasonLocks).toEqual(
      [
        openWithSummary.season.seasonId,
        closedWithSummary.season.seasonId,
        openNoSummary.season.seasonId,
      ]
        .sort()
        .map((key) => ({ kind: 'season', key, mode: 'exclusive' })),
    );
    expect(matchLocks).toEqual(
      [
        openWithSummary.report.matchId,
        closedWithSummary.report.matchId,
        openNoSummary.report.matchId,
      ]
        .sort()
        .map((key) => ({ kind: 'match', key, mode: 'shared' })),
    );

    const grantee = await fixture.authenticate(fixture.staff.playerMasterGrantee);

    // Impact preview reports current official report and omits discarded RETURNED draft; active DRAFT is shown for revalidation.
    const previewOpen = await fixture
      .apiRequest(
        grantee,
        'get',
        `/players/${playerId}/correction-impact?seasonId=${openWithSummary.season.seasonId}`,
      )
      .expect(200);
    const openPreviewReports = (previewOpen.body.data.affected as { kind: string; id: string }[])
      .filter((item) => item.kind === 'MATCH_REPORT')
      .map((item) => item.id);
    expect(openPreviewReports).toEqual([openWithSummary.report.versionId]);
    expect(openPreviewReports).not.toContain(discardedVersionId);

    const previewDraft = await fixture
      .apiRequest(
        grantee,
        'get',
        `/players/${playerId}/correction-impact?seasonId=${openNoSummary.season.seasonId}`,
      )
      .expect(200);
    const draftPreviewReports = (previewDraft.body.data.affected as { kind: string; id: string }[])
      .filter((item) => item.kind === 'MATCH_REPORT')
      .map((item) => item.id);
    expect(draftPreviewReports).toEqual(
      [openNoSummary.report.versionId, activeDraftVersionId].sort(),
    );

    // First real Player correction across OPEN (with summary), CLOSED (with summary), and OPEN (without summary).
    await fixture
      .apiRequest(grantee, 'patch', `/players/${playerId}`, {
        expectedRevision: '1',
        birthDate: '1999-04-12',
        correctionReason: 'Corrected birth record from certified extract',
        correctionBasis: 'Civil registry extract #54',
      })
      .expect(200);

    const bases = await fixture.database.client.playerMasterCorrectionBasis.findMany({
      where: { playerId },
    });
    expect(bases).toHaveLength(1);
    expect(bases[0]).toMatchObject({
      sourcePlayerRevision: 2n,
      correctedFacts: {
        schemaVersion: 1,
        before: { birthDate: '2000-01-01' },
        after: { birthDate: '1999-04-12' },
      },
      recordedBy: fixture.staff.playerMasterGrantee,
    });

    // Only current official confirmed reports receive causes — neither discarded RETURNED nor active DRAFT!
    const openCauses = await fixture.database.client.resultEligibilityReviewCase.findMany({
      where: { seasonId: openWithSummary.season.seasonId },
    });
    const closedCauses = await fixture.database.client.resultEligibilityReviewCase.findMany({
      where: { seasonId: closedWithSummary.season.seasonId },
    });
    const noSummaryCauses = await fixture.database.client.resultEligibilityReviewCase.findMany({
      where: { seasonId: openNoSummary.season.seasonId },
    });
    expect(openCauses).toHaveLength(1);
    expect(openCauses[0].affectedReportVersionId).toBe(openWithSummary.report.versionId);
    expect(closedCauses).toHaveLength(1);
    expect(closedCauses[0].affectedReportVersionId).toBe(closedWithSummary.report.versionId);
    expect(noSummaryCauses).toHaveLength(1);
    expect(noSummaryCauses[0].affectedReportVersionId).toBe(openNoSummary.report.versionId);

    // Holds opened on BOTH OPEN and CLOSED summaries; no summary row required on openNoSummary;
    // CLOSED season stays CLOSED; statisticsRevision stays 1n across all three seasons.
    expect(
      await fixture.database.client.seasonSummaryEligibilityHold.count({
        where: {
          summaryCaseId: openWithSummary.summaryCaseId!,
          reviewCaseId: openCauses[0].id,
          releasedAt: null,
        },
      }),
    ).toBe(1);
    expect(
      await fixture.database.client.seasonSummaryEligibilityHold.count({
        where: {
          summaryCaseId: closedWithSummary.summaryCaseId!,
          reviewCaseId: closedCauses[0].id,
          releasedAt: null,
        },
      }),
    ).toBe(1);
    expect(
      await fixture.database.client.seasonSummaryEligibilityHold.count({
        where: { seasonId: openNoSummary.season.seasonId },
      }),
    ).toBe(0);
    expect(
      await fixture.database.client.season.findUniqueOrThrow({
        where: { id: openWithSummary.season.seasonId },
      }),
    ).toMatchObject({ state: 'OPEN', statisticsRevision: 1n, resultReviewRevision: 1n });
    expect(
      await fixture.database.client.season.findUniqueOrThrow({
        where: { id: closedWithSummary.season.seasonId },
      }),
    ).toMatchObject({ state: 'CLOSED', statisticsRevision: 1n, resultReviewRevision: 1n });
    expect(
      await fixture.database.client.season.findUniqueOrThrow({
        where: { id: openNoSummary.season.seasonId },
      }),
    ).toMatchObject({ state: 'OPEN', statisticsRevision: 1n, resultReviewRevision: 1n });

    // Second distinct birthDate correction creates a 2nd provenance + 2nd distinct cause per season without erasing the 1st.
    await fixture
      .apiRequest(grantee, 'patch', `/players/${playerId}`, {
        expectedRevision: '2',
        birthDate: '1998-11-20',
        correctionReason: 'Updated passport date after second verification',
        correctionBasis: 'Passport record #2',
      })
      .expect(200);

    expect(
      await fixture.database.client.playerMasterCorrectionBasis.count({ where: { playerId } }),
    ).toBe(2);
    expect(
      await fixture.database.client.resultEligibilityReviewCase.count({
        where: { seasonId: openWithSummary.season.seasonId },
      }),
    ).toBe(2);
    expect(
      await fixture.database.client.resultEligibilityReviewCase.count({
        where: { seasonId: closedWithSummary.season.seasonId },
      }),
    ).toBe(2);
    expect(
      await fixture.database.client.season.findUniqueOrThrow({
        where: { id: openWithSummary.season.seasonId },
      }),
    ).toMatchObject({ state: 'OPEN', statisticsRevision: 1n, resultReviewRevision: 2n });
    expect(
      await fixture.database.client.season.findUniqueOrThrow({
        where: { id: closedWithSummary.season.seasonId },
      }),
    ).toMatchObject({ state: 'CLOSED', statisticsRevision: 1n, resultReviewRevision: 2n });
  });

  it('rolls back Player update, provenance, causes, and holds atomically when hold creation fails', async () => {
    const { season, summaryCaseId } = await createOfficialEligibilitySeasonFixture(fixture, pool, {
      withSummary: true,
      labelPrefix: 'RB',
    });
    const playerId = season.clubs[0].playerId;
    const grantee = await fixture.authenticate(fixture.staff.playerMasterGrantee);

    try {
      await pool.query(`
        DROP TRIGGER IF EXISTS test_reject_hold_insert ON season_summary_eligibility_hold;
        DROP FUNCTION IF EXISTS test_reject_hold_insert();
        CREATE FUNCTION test_reject_hold_insert() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
          RAISE EXCEPTION 'Injected eligibility hold failure';
        END;
        $$;
        CREATE TRIGGER test_reject_hold_insert
          BEFORE INSERT ON season_summary_eligibility_hold
          FOR EACH ROW EXECUTE FUNCTION test_reject_hold_insert();
      `);

      const failed = await fixture
        .apiRequest(grantee, 'patch', `/players/${playerId}`, {
          expectedRevision: '1',
          birthDate: '1999-07-07',
          correctionReason: 'Should roll back on hold failure',
          correctionBasis: 'Certified birth extract',
        })
        .expect(500);
      expect(JSON.stringify(failed.body)).not.toContain('Injected eligibility hold failure');

      expect(
        await fixture.database.client.player.findUniqueOrThrow({ where: { id: playerId } }),
      ).toMatchObject({ revision: 1n, eligibilityRevision: 1n });
      expect(
        await fixture.database.client.playerMasterCorrectionBasis.count({ where: { playerId } }),
      ).toBe(0);
      expect(
        await fixture.database.client.resultEligibilityReviewCase.count({
          where: { seasonId: season.seasonId },
        }),
      ).toBe(0);
      expect(
        await fixture.database.client.seasonSummaryEligibilityHold.count({
          where: { summaryCaseId: summaryCaseId! },
        }),
      ).toBe(0);
      expect(
        await fixture.database.client.season.findUniqueOrThrow({ where: { id: season.seasonId } }),
      ).toMatchObject({ statisticsRevision: 1n, resultReviewRevision: 0n });
    } finally {
      await pool.query(`
        DROP TRIGGER IF EXISTS test_reject_hold_insert ON season_summary_eligibility_hold;
        DROP FUNCTION IF EXISTS test_reject_hold_insert();
      `);
    }
  });
});
