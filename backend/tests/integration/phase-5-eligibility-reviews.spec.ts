import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { setupPhase3HttpFixture } from './phase-3-fixtures';
import { phase5ReportFixtures } from '../fixtures/phase-5-schema';
import { createOfficialEligibilitySeasonFixture } from '../fixtures/phase-5-eligibility-fixture';

/**
 * T053 [US7] Test-first contract suite for persistent eligibility review causes,
 * exact source provenance, review authority/independence, and summary holds.
 *
 * Scope alignment:
 * - T054 Player correction discovery/provenance/causes/holds/discarded-draft rules
 *   exercise real PATCH /players/:id and GET /players/:id/correction-impact.
 * - T055-T058 US7 HTTP review routes (/seasons/:seasonId/result-eligibility-reviews,
 *   /result-eligibility-reviews/:caseId, /result-eligibility-review-versions/:versionId/...)
 *   were authored test-first in T053 and graduated into the standard suite with T055-T058.
 */
describe('US7 eligibility impact causes, review authority, and hold contracts (T053)', () => {
  const fixture = setupPhase3HttpFixture('2026-12-11T23:59:00.000Z');
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });

  afterAll(async () => {
    await pool.end();
  });

  const buildOfficialSeason = (options?: {
    withSummary?: boolean;
    closed?: boolean;
    existingPlayerId?: string;
    labelPrefix?: string;
  }) =>
    createOfficialEligibilitySeasonFixture(fixture, pool, {
      ...options,
      includeResultsRoles: true,
    });

  it('T056: conceals absent seasons and rejects unsupported review-list filters', async () => {
    const officer = await fixture.authenticate(fixture.staff.registrationOfficerA);
    await fixture
      .apiRequest(officer, 'get', `/seasons/${randomUUID()}/result-eligibility-reviews`)
      .expect(404);
    await fixture
      .apiRequest(
        officer,
        'get',
        `/seasons/${randomUUID()}/result-eligibility-reviews?resolved=true`,
      )
      .expect(400);
  });

  it('T055: a real approved registration correction discovers its official appearance without caller-declared reports', async () => {
    const { season, report } = await buildOfficialSeason({ withSummary: true });
    await fixture.database.client.seasonRoleAssignment.createMany({
      data: [
        {
          accountId: fixture.staff.registrationOfficerA,
          seasonId: season.seasonId,
          roleCode: 'REGISTRATION_OFFICER',
          grantedBy: fixture.staff.admin,
          grantedAt: await fixture.database.now(),
        },
      ],
      skipDuplicates: true,
    });
    const officer = await fixture.authenticate(fixture.staff.registrationOfficerA);
    const manager = await fixture.authenticate(fixture.staff.seasonManagerA);
    const registration = season.clubs[0];
    const path = `/player-registrations/${registration.registrationId}/corrections`;
    const created = await fixture
      .apiRequest(officer, 'post', path, {
        targetVersionId: registration.registrationVersionId,
        shirtNumber: 2,
        disposition: 'RETAIN_VALID',
        reason: 'Correct the retained registration shirt',
        basis: 'Certified registration source',
        affectedReferences: [],
      })
      .expect(201);
    const id = created.body.data.correctionVersionId as string;
    const submitted = await fixture
      .apiRequest(officer, 'post', `${path}/${id}/submit`, {
        expectedRevision: created.body.data.revision,
      })
      .expect(200);
    await fixture
      .apiRequest(
        manager,
        'post',
        `${path}/${id}/approve`,
        {
          expectedRevision: submitted.body.data.revision,
          targetVersionId: registration.registrationVersionId,
          disposition: 'RETAIN_VALID',
          reason: 'Independent source correction approval',
        },
        randomUUID(),
      )
      .expect(200);
    const list = await fixture
      .apiRequest(officer, 'get', `/seasons/${season.seasonId}/result-eligibility-reviews`)
      .expect(200);
    expect(list.body.meta).toEqual({ page: 1, pageSize: 20, total: 1 });
    expect(list.body.data).not.toHaveProperty('total');
    expect(list.body.data.items).toEqual([
      expect.objectContaining({
        affectedReportVersionId: report.versionId,
        sourceKind: 'REGISTRATION_CORRECTION',
        holdState: 'OPEN',
      }),
    ]);
    const detail = await fixture
      .apiRequest(officer, 'get', `/result-eligibility-reviews/${list.body.data.items[0].id}`)
      .expect(200);
    expect(detail.body.data).toMatchObject({
      eligible: false,
      remainingCauses: 1,
      source: { kind: 'REGISTRATION_CORRECTION' },
    });
  });

  it('T060: a failing hold write rolls back the real source correction and every discovered cause', async () => {
    const { season } = await buildOfficialSeason({ withSummary: true });
    const grantee = await fixture.authenticate(fixture.staff.playerMasterGrantee);
    const officer = await fixture.authenticate(fixture.staff.registrationOfficerA);
    const playerId = season.clubs[0].playerId;
    const before = (await fixture.apiRequest(grantee, 'get', `/players/${playerId}`).expect(200))
      .body.data;
    const correction = {
      expectedRevision: '1',
      birthDate: '1999-01-01',
      correctionReason: 'Certified source correction',
      correctionBasis: 'Certified registry source',
    };
    await pool.query(`CREATE SEQUENCE test_t060_hold_attempt;
CREATE FUNCTION test_t060_hold_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN PERFORM nextval('test_t060_hold_attempt'); RAISE EXCEPTION 'Injected T060 hold failure'; END $$;
CREATE TRIGGER test_t060_hold_failure BEFORE INSERT ON season_summary_eligibility_hold FOR EACH ROW EXECUTE FUNCTION test_t060_hold_failure()`);
    try {
      await fixture.apiRequest(grantee, 'patch', `/players/${playerId}`, correction).expect(500);
      // Sequence advancement survives rollback, proving the injected write was reached.
      expect(
        (await pool.query('SELECT is_called FROM test_t060_hold_attempt')).rows[0].is_called,
      ).toBe(true);
      const after = (await fixture.apiRequest(grantee, 'get', `/players/${playerId}`).expect(200))
        .body.data;
      expect(after).toMatchObject({ revision: before.revision, birthDate: before.birthDate });
      const causes = (
        await fixture
          .apiRequest(officer, 'get', `/seasons/${season.seasonId}/result-eligibility-reviews`)
          .expect(200)
      ).body.data;
      expect(causes.items).toEqual([]);
    } finally {
      await pool.query(
        'DROP TRIGGER test_t060_hold_failure ON season_summary_eligibility_hold; DROP FUNCTION test_t060_hold_failure(); DROP SEQUENCE test_t060_hold_attempt',
      );
    }
    await fixture.apiRequest(grantee, 'patch', `/players/${playerId}`, correction).expect(200);
    const recovered = await fixture
      .apiRequest(officer, 'get', `/seasons/${season.seasonId}/result-eligibility-reviews`)
      .expect(200);
    expect(recovered.body.data.items).toEqual([expect.objectContaining({ holdState: 'OPEN' })]);
    expect(
      await fixture.database.client.seasonSummaryEligibilityHold.findMany({
        where: { reviewCaseId: recovered.body.data.items[0].id },
      }),
    ).toEqual([expect.objectContaining({ releasedByReviewVersionId: null })]);
  });

  it('T054: player correction spans OPEN+CLOSED seasons atomically, ignores discarded and unconfirmed drafts, and preserves statisticsRevision', async () => {
    const open = await buildOfficialSeason({ withSummary: true, labelPrefix: 'OP' });
    const playerId = open.season.clubs[0].playerId;
    const closed = await buildOfficialSeason({
      withSummary: true,
      closed: true,
      existingPlayerId: playerId,
      labelPrefix: 'CL',
    });

    // Add a discarded (RETURNED) draft on match 2 of OPEN season and an active DRAFT on match 2 of CLOSED season.
    const db = await pool.connect();
    let discardedVersionId: string;
    try {
      const returned = await phase5ReportFixtures(db, fixture.staff.registrationOfficerA, {
        ...open.season,
        matches: [open.season.matches[1]],
      }).pending();
      discardedVersionId = returned.versionId;
      await db.query(
        "UPDATE match_report_version SET state='RETURNED',decided_by=$1,decided_at=clock_timestamp(),decision_reason='Discarded draft before confirmation' WHERE id=$2",
        [fixture.staff.seasonManagerA, discardedVersionId],
      );
      await phase5ReportFixtures(db, fixture.staff.registrationOfficerA, {
        ...closed.season,
        matches: [closed.season.matches[1]],
      }).pending(false);
    } finally {
      db.release();
    }

    const grantee = await fixture.authenticate(fixture.staff.playerMasterGrantee);

    // Impact preview includes current official report and excludes discarded RETURNED draft.
    const preview = await fixture
      .apiRequest(
        grantee,
        'get',
        `/players/${playerId}/correction-impact?seasonId=${open.season.seasonId}`,
      )
      .expect(200);
    const previewReportIds = (preview.body.data.affected as { kind: string; id: string }[])
      .filter((item) => item.kind === 'MATCH_REPORT')
      .map((item) => item.id);
    expect(previewReportIds).toEqual([open.report.versionId]);
    expect(previewReportIds).not.toContain(discardedVersionId);

    // Real Player birthDate correction discovers both OPEN and CLOSED seasons before Player lock.
    await fixture
      .apiRequest(grantee, 'patch', `/players/${playerId}`, {
        expectedRevision: '1',
        birthDate: '1999-05-15',
        correctionReason: 'Corrected birth certificate date',
        correctionBasis: 'Certified civil registry extract',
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
        after: { birthDate: '1999-05-15' },
      },
      recordedBy: fixture.staff.playerMasterGrantee,
    });

    const openCauses = await fixture.database.client.resultEligibilityReviewCase.findMany({
      where: { seasonId: open.season.seasonId },
    });
    const closedCauses = await fixture.database.client.resultEligibilityReviewCase.findMany({
      where: { seasonId: closed.season.seasonId },
    });
    expect(openCauses).toHaveLength(1);
    expect(openCauses[0]).toMatchObject({
      matchId: open.report.matchId,
      affectedReportVersionId: open.report.versionId,
      playerMasterCorrectionBasisId: bases[0].id,
      registrationCorrectionVersionId: null,
    });
    expect(closedCauses).toHaveLength(1);
    expect(closedCauses[0]).toMatchObject({
      matchId: closed.report.matchId,
      affectedReportVersionId: closed.report.versionId,
      playerMasterCorrectionBasisId: bases[0].id,
      registrationCorrectionVersionId: null,
    });

    // Holds opened on BOTH OPEN and CLOSED summaries; CLOSED season is NOT auto-reopened; statisticsRevision unchanged.
    expect(
      await fixture.database.client.seasonSummaryEligibilityHold.findMany({
        where: { reviewCaseId: { in: [openCauses[0].id, closedCauses[0].id] }, releasedAt: null },
      }),
    ).toHaveLength(2);
    expect(
      await fixture.database.client.season.findUniqueOrThrow({
        where: { id: open.season.seasonId },
      }),
    ).toMatchObject({ state: 'OPEN', statisticsRevision: 1n, resultReviewRevision: 1n });
    expect(
      await fixture.database.client.season.findUniqueOrThrow({
        where: { id: closed.season.seasonId },
      }),
    ).toMatchObject({ state: 'CLOSED', statisticsRevision: 1n, resultReviewRevision: 1n });
  });

  it('T056/T058 : exposes US7 HTTP list/detail/draft/submit/decide endpoints with contributor exclusion, outsider 404 concealment, and D112 hold release', async () => {
    const { season, report, summaryCaseId } = await buildOfficialSeason({ withSummary: true });
    const playerId = season.clubs[0].playerId;
    const grantee = await fixture.authenticate(fixture.staff.playerMasterGrantee);
    const officer = await fixture.authenticate(fixture.staff.registrationOfficerA);
    const manager = await fixture.authenticate(fixture.staff.seasonManagerA);
    const outsider = await fixture.authenticate(fixture.staff.unprivilegedUser);

    await fixture
      .apiRequest(grantee, 'patch', `/players/${playerId}`, {
        expectedRevision: '1',
        birthDate: '1999-01-01',
        correctionReason: 'Correct source birth date',
        correctionBasis: 'Verified civil document',
      })
      .expect(200);

    // Outsider receives concealed 404 on season review list.
    await fixture
      .apiRequest(outsider, 'get', `/seasons/${season.seasonId}/result-eligibility-reviews`)
      .expect(404);

    // Authorized Results officer lists unresolved cause.
    const listed = await fixture
      .apiRequest(officer, 'get', `/seasons/${season.seasonId}/result-eligibility-reviews`)
      .expect(200);
    expect(listed.body.data.items).toHaveLength(1);
    const caseId = listed.body.data.items[0].id as string;

    // Detail returns exact cause, affected report, source basis, and open hold state.
    const detail = await fixture
      .apiRequest(officer, 'get', `/result-eligibility-reviews/${caseId}`)
      .expect(200);
    expect(detail.body.data).toMatchObject({
      id: caseId,
      matchId: report.matchId,
      affectedReportVersionId: report.versionId,
      holdState: 'OPEN',
    });

    // Draft -> validate -> submit VERIFIED_NO_IMPACT proposal.
    const created = await fixture
      .apiRequest(
        officer,
        'post',
        `/result-eligibility-reviews/${caseId}/versions`,
        {
          expectedCaseRevision: detail.body.data.revision,
          assessedReportVersionId: report.versionId.toUpperCase(),
          proposedDisposition: 'VERIFIED_NO_IMPACT',
          evidence: 'Registry confirms training eligibility remains valid at kickoff',
          rationale: 'Corrected birth date does not invalidate appearance eligibility',
        },
        randomUUID(),
      )
      .expect(201);
    const versionId = created.body.data.id as string;

    const versionDetail = await fixture
      .apiRequest(officer, 'get', `/result-eligibility-review-versions/${versionId}`)
      .expect(200);
    const validation = await fixture
      .apiRequest(officer, 'post', `/result-eligibility-review-versions/${versionId}/validate`, {
        expectedRevision: versionDetail.body.data.revision,
      })
      .expect(200);
    expect(validation.body.meta).toMatchObject({
      page: 1,
      pageSize: 20,
      total: expect.any(Number),
    });
    expect(validation.body.data).not.toHaveProperty('total');

    await fixture
      .apiRequest(officer, 'post', `/result-eligibility-review-versions/${versionId}/submit`, {
        expectedRevision: versionDetail.body.data.revision,
        expectedCaseRevision: versionDetail.body.data.expectedCaseRevision,
        reviewedContentDigest: versionDetail.body.data.contentDigest,
        reviewedBasisDigest: versionDetail.body.data.currentBasisDigest,
      })
      .expect(200);

    const pendingDetail = await fixture
      .apiRequest(manager, 'get', `/result-eligibility-review-versions/${versionId}`)
      .expect(200);

    // Self-approval / contributor decision is denied with 403.
    await fixture
      .apiRequest(
        officer,
        'post',
        `/result-eligibility-review-versions/${versionId}/decide`,
        {
          expectedRevision: pendingDetail.body.data.revision,
          expectedCaseRevision: pendingDetail.body.data.expectedCaseRevision,
          submittedVersionId: versionId.toUpperCase(),
          reviewedContentDigest: pendingDetail.body.data.contentDigest,
          reviewedBasisDigest: pendingDetail.body.data.currentBasisDigest,
        },
        randomUUID(),
      )
      .expect(403);

    // Independent Season Manager decides submitted VERIFIED_NO_IMPACT -> releases D112 hold without incrementing statisticsRevision.
    await fixture
      .apiRequest(
        manager,
        'post',
        `/result-eligibility-review-versions/${versionId}/decide`,
        {
          expectedRevision: pendingDetail.body.data.revision,
          expectedCaseRevision: pendingDetail.body.data.expectedCaseRevision,
          submittedVersionId: versionId.toUpperCase(),
          reviewedContentDigest: pendingDetail.body.data.contentDigest,
          reviewedBasisDigest: pendingDetail.body.data.currentBasisDigest,
        },
        randomUUID(),
      )
      .expect(200);

    const releasedHold =
      await fixture.database.client.seasonSummaryEligibilityHold.findUniqueOrThrow({
        where: {
          summaryCaseId_reviewCaseId: { summaryCaseId: summaryCaseId!, reviewCaseId: caseId },
        },
      });
    expect(releasedHold.releasedByReviewVersionId).toBe(versionId);
    const resolved = await fixture
      .apiRequest(
        officer,
        'get',
        `/seasons/${season.seasonId}/result-eligibility-reviews?holdState=RESOLVED`,
      )
      .expect(200);
    expect(resolved.body.data.items).toEqual([
      expect.objectContaining({ id: caseId, holdState: 'RESOLVED' }),
    ]);
    expect(
      (
        await fixture
          .apiRequest(officer, 'get', `/result-eligibility-reviews/${caseId}`)
          .expect(200)
      ).body.data.holdState,
    ).toBe('RESOLVED');
    expect(
      await fixture.database.client.season.findUniqueOrThrow({ where: { id: season.seasonId } }),
    ).toMatchObject({ statisticsRevision: 1n });
  });

  it('T056/T057 : keeps UC19_REQUIRED and UNRESOLVED_OUT_OF_SCOPE held and forbids return/reject/withdraw from waiving causes', async () => {
    const { season, report, summaryCaseId } = await buildOfficialSeason({ withSummary: true });
    const playerId = season.clubs[0].playerId;
    const grantee = await fixture.authenticate(fixture.staff.playerMasterGrantee);
    const officer = await fixture.authenticate(fixture.staff.registrationOfficerA);
    const manager = await fixture.authenticate(fixture.staff.seasonManagerA);

    await fixture
      .apiRequest(grantee, 'patch', `/players/${playerId}`, {
        expectedRevision: '1',
        birthDate: '1999-02-02',
        correctionReason: 'Correct birth date for eligibility review',
        correctionBasis: 'Official federation registry',
      })
      .expect(200);

    const listed = await fixture
      .apiRequest(officer, 'get', `/seasons/${season.seasonId}/result-eligibility-reviews`)
      .expect(200);
    const caseId = listed.body.data.items[0].id as string;

    const assertHoldOpen = async () => {
      const hold = await fixture.database.client.seasonSummaryEligibilityHold.findUniqueOrThrow({
        where: {
          summaryCaseId_reviewCaseId: { summaryCaseId: summaryCaseId!, reviewCaseId: caseId },
        },
      });
      expect(hold.releasedAt).toBeNull();
    };

    const submitProposal = async (
      disposition: 'UC19_REQUIRED' | 'UNRESOLVED_OUT_OF_SCOPE',
      predecessorVersionId?: string,
    ) => {
      const detail = await fixture
        .apiRequest(officer, 'get', `/result-eligibility-reviews/${caseId}`)
        .expect(200);
      const created = await fixture
        .apiRequest(
          officer,
          'post',
          `/result-eligibility-reviews/${caseId}/versions`,
          {
            expectedCaseRevision: detail.body.data.revision,
            ...(predecessorVersionId ? { predecessorVersionId } : {}),
            assessedReportVersionId: report.versionId,
            proposedDisposition: disposition,
            evidence: 'Eligibility evidence requiring hold retention',
            rationale: 'Never waive or erase an unresolved sporting eligibility cause',
          },
          randomUUID(),
        )
        .expect(201);
      const versionId = created.body.data.id as string;
      const draft = await fixture
        .apiRequest(officer, 'get', `/result-eligibility-review-versions/${versionId}`)
        .expect(200);
      await fixture
        .apiRequest(officer, 'post', `/result-eligibility-review-versions/${versionId}/submit`, {
          expectedRevision: draft.body.data.revision,
          expectedCaseRevision: draft.body.data.expectedCaseRevision,
          reviewedContentDigest: draft.body.data.contentDigest,
          reviewedBasisDigest: draft.body.data.currentBasisDigest,
        })
        .expect(200);
      const pending = await fixture
        .apiRequest(manager, 'get', `/result-eligibility-review-versions/${versionId}`)
        .expect(200);
      return { versionId, pending: pending.body.data };
    };

    // 1. Return, reject, and withdraw never release the hold.
    let prevId: string | undefined;
    for (const action of ['return', 'reject', 'withdraw'] as const) {
      const { versionId, pending } = await submitProposal('UNRESOLVED_OUT_OF_SCOPE', prevId);
      const actor = action === 'withdraw' ? officer : manager;
      await fixture
        .apiRequest(actor, 'post', `/result-eligibility-review-versions/${versionId}/${action}`, {
          expectedRevision: pending.revision,
          expectedCaseRevision: pending.expectedCaseRevision,
          submittedVersionId: versionId.toUpperCase(),
          reason: `Processing proposal via ${action} must keep hold open`,
        })
        .expect(200);
      await assertHoldOpen();
      prevId = versionId;
    }

    // 2. Deciding UC19_REQUIRED keeps the hold open.
    const uc19 = await submitProposal('UC19_REQUIRED', prevId);
    await fixture
      .apiRequest(
        manager,
        'post',
        `/result-eligibility-review-versions/${uc19.versionId}/decide`,
        {
          expectedRevision: uc19.pending.revision,
          expectedCaseRevision: uc19.pending.expectedCaseRevision,
          submittedVersionId: uc19.versionId,
          reviewedContentDigest: uc19.pending.contentDigest,
          reviewedBasisDigest: uc19.pending.currentBasisDigest,
        },
        randomUUID(),
      )
      .expect(200);
    await assertHoldOpen();

    // 3. Deciding UNRESOLVED_OUT_OF_SCOPE also keeps the hold open without waiving eligibility.
    const outOfScope = await submitProposal('UNRESOLVED_OUT_OF_SCOPE', uc19.versionId);
    await fixture
      .apiRequest(
        manager,
        'post',
        `/result-eligibility-review-versions/${outOfScope.versionId}/decide`,
        {
          expectedRevision: outOfScope.pending.revision,
          expectedCaseRevision: outOfScope.pending.expectedCaseRevision,
          submittedVersionId: outOfScope.versionId,
          reviewedContentDigest: outOfScope.pending.contentDigest,
          reviewedBasisDigest: outOfScope.pending.currentBasisDigest,
        },
        randomUUID(),
      )
      .expect(200);
    await assertHoldOpen();
  }, 60000); // Five complete proposal lifecycles; not an individual-command latency allowance.
});
