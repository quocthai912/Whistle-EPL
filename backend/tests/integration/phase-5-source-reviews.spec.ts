import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { setupPhase3HttpFixture } from './phase-3-fixtures';
import {
  createPhase5SchemaSeason,
  phase5ReportFixtures,
  confirmPhase5Report,
} from '../fixtures/phase-5-schema';
import { SeasonStatistics } from '../../src/statistics-reporting/season-statistics.service';
import { EligibilityReviewsService } from '../../src/match-results/eligibility-reviews.service';
import { MatchReportsService } from '../../src/match-results/match-reports.service';
import { ResultDecisionsService } from '../../src/match-results/result-decisions.service';
import { resultImpactReviewsProvider } from '../../src/match-results/results-dependency-facts';
import { SeasonDependenciesService } from '../../src/season-regulations/season-dependencies.service';
import { assessRecordedRegistration } from '../../src/registry-registration/registration-results-eligibility';
import { phase3Workflows } from '../fixtures/phase-3-workflows';
import { AuditWriterService } from '../../src/audit/audit-writer.service';
import { makeValidSummarySnapshot } from '../fixtures/summary-snapshot-fixture';
import { ResultImpactService } from '../../src/match-results/result-impact.service';

describe('Genuine Registry corrections and Results eligibility causes', () => {
  const fixture = setupPhase3HttpFixture('2026-12-11T23:59:00.000Z');
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  afterAll(async () => {
    await pool.end();
  });

  async function officialSeason(
    evidenceBinding: 'PRODUCER' | 'STALE' | 'EXPLICIT_NULL' | 'LEGACY_U21' = 'PRODUCER',
    registrationWindow?: { opensAt: string; closesAt: string },
  ) {
    const db = await pool.connect();
    try {
      const season = await createPhase5SchemaSeason(
        db,
        fixture.staff.registrationOfficerA,
        fixture.staff.seasonManagerA,
        randomUUID().slice(0, 8).toUpperCase(),
        { registrationWindow },
      );
      for (const club of season.clubs) {
        const id = randomUUID();
        await fixture.database.client.registrationVersion.create({
          data: {
            id,
            seasonId: season.seasonId,
            caseId: club.registrationId,
            versionNumber: 2,
            preparedBy: fixture.staff.registrationOfficerA,
            state: 'VALID',
            shirtNumber: 1,
            playingStart: new Date('2026-08-01T00:00:00Z'),
            playingEnd: new Date('2027-06-01T00:00:00Z'),
            receivedAt: new Date('2026-07-25T00:00:00Z'),
            receiptTimingStatus: 'ON_TIME',
            receiptRegulationVersionId: season.regulationId,
            decisionRegulationVersionId: season.regulationId,
            u21Finding: evidenceBinding === 'LEGACY_U21',
            homegrownFinding: evidenceBinding === 'LEGACY_U21' ? null : true,
            evidenceBranch: 'SEASONS',
            qualifyingValue: 3,
            evidenceSummary: 'Verified three eligible training seasons',
            evidenceReference: 'Registry training evidence',
            affiliatedAssociationBasis: true,
            verifiedBy: fixture.staff.registrationOfficerA,
            verifiedAt: new Date('2026-07-26T00:00:00Z'),
            officialSnapshot: {
              basis: {
                decisionRegulationVersionId: season.regulationId,
                ...(evidenceBinding === 'EXPLICIT_NULL'
                  ? { verifiedRegulationVersionId: null }
                  : evidenceBinding === 'STALE'
                    ? { verifiedRegulationVersionId: season.otherRegulationId }
                    : evidenceBinding === 'PRODUCER'
                      ? { verifiedRegulationVersionId: season.regulationId }
                      : {}),
              },
            },
          },
        });
        await fixture.database.client.playerRegistration.update({
          where: { id: club.registrationId },
          data: { currentValidatedVersionId: id },
        });
        club.registrationVersionId = id;
      }
      const report = await phase5ReportFixtures(
        db,
        fixture.staff.registrationOfficerA,
        season,
      ).pending();
      await confirmPhase5Report(db, report.versionId, fixture.staff.seasonManagerA);
      await db.query(
        'INSERT INTO season_result_freeze(season_id,first_official_report_version_id,first_confirmed_at,ranking_regulation_version_id) SELECT season_id,id,decided_at,$2 FROM match_report_version WHERE id=$1',
        [report.versionId, season.regulationId],
      );
      await fixture.database.client.match.update({
        where: { id: report.matchId },
        data: { officialReportVersionId: report.versionId },
      });
      for (const club of season.clubs) {
        const accepted = await fixture.database.client.clubApplicationVersion.create({
          data: {
            seasonId: season.seasonId,
            caseId: club.applicationId,
            versionNumber: 2,
            preparedBy: fixture.staff.registrationOfficerA,
            state: 'APPROVED',
          },
        });
        await fixture.database.client.clubApplication.update({
          where: { id: club.applicationId },
          data: { currentAcceptedVersionId: accepted.id },
        });
      }
      await fixture.database.client.season.update({
        where: { id: season.seasonId },
        data: { currentRegulationVersionId: season.regulationId },
      });
      await fixture.database.write(
        [{ kind: 'season', key: season.seasonId, mode: 'exclusive' }],
        async () => {},
        (context) => new SeasonStatistics().rebuildSeason(context, season.seasonId, 1n),
      );
      return { season, report };
    } finally {
      db.release();
    }
  }

  it('returns fixture findings for an official Match during UC14 validation', async () => {
    const { season, report } = await officialSeason();
    await fixture.database.client.seasonRoleAssignment.create({
      data: {
        accountId: fixture.staff.registrationOfficerA,
        seasonId: season.seasonId,
        roleCode: 'SCHEDULING_OFFICER',
        grantedBy: fixture.staff.admin,
        grantedAt: await fixture.database.now(),
      },
    });
    const actor = await fixture.authenticate(fixture.staff.registrationOfficerA);
    const stadium = await fixture.database.client.matchScheduleRevision.findUniqueOrThrow({
      where: { id: season.matches[0].revisionId },
    });
    const initial = await fixture.database.client.scheduleVersion.findUniqueOrThrow({
      where: { id: season.scheduleId },
    });
    await fixture.database.client.scheduleCase.update({
      where: { id: initial.caseId },
      data: { currentApprovedVersionId: initial.id },
    });
    // Controlled pre-existing Draft; validation itself must use the real UC14 interface.
    const change = await fixture.database.client.scheduleChangeCase.create({
      data: { seasonId: season.seasonId },
    });
    const version = await fixture.database.client.scheduleChangeVersion.create({
      data: {
        seasonId: season.seasonId,
        caseId: change.id,
        versionNumber: 1,
        preparedBy: fixture.staff.registrationOfficerA,
        action: 'ALLOCATE',
        reason: 'Review all selected fixtures',
      },
    });
    await fixture.database.client.scheduleChangeItem.createMany({
      data: season.matches.slice(0, 2).map((match) => ({
        seasonId: season.seasonId,
        changeVersionId: version.id,
        matchId: match.matchId,
        expectedMatchRevision: match.matchId === report.matchId ? 2n : 1n,
        expectedScheduleRevisionId: match.revisionId,
        proposedAt: new Date('2026-12-20T10:00:00.000Z'),
        proposedStadiumId: stadium.stadiumId,
      })),
    });
    const validation = (
      await fixture
        .apiRequest(actor, 'post', `/schedule-adjustment-requests/${change.id}/validate`, {
          versionId: version.id,
          expectedRevision: '1',
        })
        .expect(200)
    ).body.data;
    expect(validation.isValid).toBe(false);
    expect(validation.fixtures).toHaveLength(2);
    expect(
      validation.fixtures
        .flatMap((item: { findings: { code: string }[] }) => item.findings)
        .map((finding: { code: string }) => finding.code),
    ).toContain('STATE_CONFLICT');
  });
  it('includes Results references in the season-scoped player correction preview', async () => {
    const { season, report } = await officialSeason();
    await fixture.database.client.seasonRoleAssignment.create({
      data: {
        accountId: fixture.staff.playerMasterGrantee,
        seasonId: season.seasonId,
        roleCode: 'REGISTRATION_OFFICER',
        grantedBy: fixture.staff.admin,
        grantedAt: await fixture.database.now(),
      },
    });
    const actor = await fixture.authenticate(fixture.staff.playerMasterGrantee);
    const response = await fixture
      .apiRequest(
        actor,
        'get',
        `/players/${season.clubs[0].playerId}/correction-impact?seasonId=${season.seasonId}`,
      )
      .expect(200);
    expect(response.body.data.affected).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: 'MATCH_REPORT',
          id: report.versionId,
          latestVersionNumber: 1,
          matchLabel: `Vòng 1: ${season.matches[0].home.name} – ${season.matches[0].away.name}`,
        }),
      ]),
    );
    await fixture
      .apiRequest(
        actor,
        'get',
        `/players/${season.clubs[0].playerId}/correction-impact?seasonId=${fixture.seasons[1].id}`,
      )
      .expect(404);
  });
  it('rolls back a Player correction when authority expires during Results impact coordination', async () => {
    const { season } = await officialSeason();
    const actor = await fixture.authenticate(fixture.staff.playerMasterGrantee);
    const impact = fixture.app.get(ResultImpactService);
    const real = impact.playerCorrected.bind(impact);
    const delayed = jest.spyOn(impact, 'playerCorrected').mockImplementation(async (...args) => {
      await real(...args);
      fixture.clock.set(new Date('2026-12-13T23:59:00.000Z'));
    });
    try {
      const response = await fixture.apiRequest(
        actor,
        'patch',
        `/players/${season.clubs[0].playerId}`,
        {
          expectedRevision: '1',
          birthDate: '1999-01-01',
          correctionReason: 'Correct verified birth record',
          correctionBasis: 'Verified birth document',
        },
      );
      expect(response.status).toBe(401);
      expect(
        await fixture.database.client.player.findUniqueOrThrow({
          where: { id: season.clubs[0].playerId },
        }),
      ).toMatchObject({ revision: 1n });
      expect(
        await fixture.database.client.resultEligibilityReviewCase.count({
          where: { seasonId: season.seasonId },
        }),
      ).toBe(0);
      expect(await fixture.database.client.playerMasterCorrectionBasis.count()).toBe(0);
    } finally {
      delayed.mockRestore();
      fixture.clock.set(new Date('2026-12-11T23:59:00.000Z'));
    }
  });
  it.each(['return', 'reject', 'withdraw'] as const)(
    'keeps a genuine cause unresolved after review %s and preserves contributors in its successor',
    async (action) => {
      const { season, report } = await officialSeason();
      const actor = await fixture.authenticate(fixture.staff.playerMasterGrantee);
      await fixture
        .apiRequest(actor, 'patch', `/players/${season.clubs[0].playerId}`, {
          expectedRevision: '1',
          birthDate: '1999-01-01',
          correctionReason: 'Correct source birth record',
          correctionBasis: 'Verified registry document',
        })
        .expect(200);
      await fixture.database.client.seasonRoleAssignment.createMany({
        data: [
          {
            accountId: fixture.staff.registrationOfficerA,
            seasonId: season.seasonId,
            roleCode: 'RESULTS_OFFICER',
            grantedBy: fixture.staff.admin,
            grantedAt: await fixture.database.now(),
          },
          {
            accountId: fixture.staff.seasonManagerA,
            seasonId: season.seasonId,
            roleCode: 'SEASON_MANAGER',
            grantedBy: fixture.staff.admin,
            grantedAt: await fixture.database.now(),
          },
        ],
      });
      const scope = {
        principal: { kind: 'session' as const, accountId: fixture.staff.registrationOfficerA },
        locks: [{ kind: 'season' as const, key: season.seasonId, mode: 'exclusive' as const }],
        authority: async () => {},
      };
      const manager = {
        ...scope,
        principal: { kind: 'session' as const, accountId: fixture.staff.seasonManagerA },
      };
      const reviews = fixture.app.get(EligibilityReviewsService);
      const cause = await fixture.database.client.resultEligibilityReviewCase.findFirstOrThrow({
        where: { seasonId: season.seasonId },
      });
      const basis = await reviews.inspectCause(scope, cause.id);
      const proposal = {
        expectedCaseRevision: '1',
        assessedReportVersionId: report.versionId,
        disposition: 'UNRESOLVED_OUT_OF_SCOPE' as const,
        evidence: 'Registry source requires further verification',
        rationale: 'No waiver of source eligibility is justified',
        reviewedBasisDigest: basis.basisDigest,
      };
      const created = await reviews.create(scope, cause.id, proposal, randomUUID());
      await fixture.database.client.resultEligibilityReviewVersionEditor.create({
        data: { versionId: created.data.id, accountId: fixture.staff.unprivilegedUser },
      });
      const detail = await reviews.inspect(scope, created.data.id);
      await reviews.submit(scope, created.data.id, {
        expectedRevision: '1',
        expectedCaseRevision: '2',
        reviewedContentDigest: detail.contentDigest,
        reviewedBasisDigest: detail.basisDigest,
      });
      await reviews.process(action === 'withdraw' ? scope : manager, created.data.id, action, {
        expectedRevision: '2',
        expectedCaseRevision: '3',
        submittedVersionId: created.data.id,
        reason: 'More source evidence is required',
      });
      expect(
        await fixture.database.client.resultEligibilityReviewCase.findUniqueOrThrow({
          where: { id: cause.id },
        }),
      ).toMatchObject({ revision: 4n, currentDecisionVersionId: null });
      expect(
        await fixture.database.client.season.findUniqueOrThrow({ where: { id: season.seasonId } }),
      ).toMatchObject({ resultReviewRevision: 3n, statisticsRevision: 1n });
      const fresh = await reviews.inspectCause(scope, cause.id);
      const next = await reviews.create(
        scope,
        cause.id,
        {
          ...proposal,
          expectedCaseRevision: '4',
          predecessorVersionId: created.data.id,
          reviewedBasisDigest: fresh.basisDigest,
        },
        randomUUID(),
      );
      expect(
        await fixture.database.client.resultEligibilityReviewVersion.findUniqueOrThrow({
          where: { id: next.data.id },
        }),
      ).toMatchObject({ predecessorVersionId: created.data.id, versionNumber: 2, state: 'DRAFT' });
      expect(
        await fixture.database.client.resultEligibilityReviewVersionEditor.count({
          where: { versionId: next.data.id, accountId: fixture.staff.registrationOfficerA },
        }),
      ).toBe(1);
      expect(
        await fixture.database.client.resultEligibilityReviewVersionEditor.count({
          where: { versionId: next.data.id, accountId: fixture.staff.unprivilegedUser },
        }),
      ).toBe(1);
      expect(
        await fixture.database.client.match.findUniqueOrThrow({ where: { id: report.matchId } }),
      ).toMatchObject({ officialReportVersionId: report.versionId });
    },
  );

  it.each(['STALE', 'EXPLICIT_NULL', 'LEGACY_U21'] as const)(
    'does not replace an explicit %s verification binding with the current decision regulation',
    async (binding) => {
      const { season, report } = await officialSeason(binding);
      const assessment = await fixture.database.write(
        [{ kind: 'season', key: season.seasonId, mode: 'shared' }],
        async () => {},
        (context) =>
          assessRecordedRegistration(context, report.versionId, season.clubs[0].playerId),
        async (db) =>
          (
            await import('../../src/registry-registration/registration-results-eligibility')
          ).discoverRecordedRegistration(db, report.versionId, season.clubs[0].playerId),
      );
      expect(assessment.eligible).toBe(false);
      expect(assessment.assessments[0].findings).toEqual(
        expect.arrayContaining([expect.objectContaining({ criterion: 'HOMEGROWN_VERIFICATION' })]),
      );
    },
  );

  it('validates UC14 for an unstarted target while blocking the official target in the same season', async () => {
    const { season } = await officialSeason();
    await fixture.database.client.scheduleCase.update({
      where: { seasonId: season.seasonId },
      data: { currentApprovedVersionId: season.scheduleId },
    });
    await fixture.database.client.seasonRoleAssignment.create({
      data: {
        seasonId: season.seasonId,
        accountId: fixture.staff.registrationOfficerA,
        roleCode: 'SCHEDULING_OFFICER',
        grantedBy: fixture.staff.admin,
        grantedAt: await fixture.database.now(),
      },
    });
    const actor = await fixture.authenticate(fixture.staff.registrationOfficerA);
    const match = await fixture.database.client.match.findUniqueOrThrow({
      where: { id: season.matches[1].matchId },
      include: { currentScheduleRevision: true },
    });
    const create = async (target: typeof match) =>
      (
        await fixture
          .apiRequest(
            actor,
            'post',
            `/seasons/${season.seasonId}/schedule-adjustment-requests`,
            {
              action: 'ALLOCATE',
              reason: 'Move only the unstarted match',
              items: [
                {
                  matchId: target.id,
                  expectedMatchRevision: target.revision.toString(),
                  expectedScheduleRevisionId: target.currentScheduleRevisionId,
                  proposedAt: '2026-12-20T10:00:00.000Z',
                  proposedStadiumId: target.currentScheduleRevision!.stadiumId,
                },
              ],
            },
            randomUUID(),
          )
          .expect(201)
      ).body.data;
    const created = await create(match);
    const allowed = await fixture
      .apiRequest(actor, 'post', `/schedule-adjustment-requests/${created.id}/validate`, {
        versionId: created.relatedId,
        expectedRevision: '1',
      })
      .expect(200);
    expect(allowed.body.data.isValid).toBe(true);
    const official = await fixture.database.client.match.findUniqueOrThrow({
      where: { id: season.matches[0].matchId },
      include: { currentScheduleRevision: true },
    });
    expect(official.officialReportVersionId).not.toBeNull();
    const blocked = await create(official);
    const refusal = await fixture
      .apiRequest(actor, 'post', `/schedule-adjustment-requests/${blocked.id}/validate`, {
        versionId: blocked.relatedId,
        expectedRevision: '1',
      })
      .expect(200);
    expect(refusal.body.data.isValid).toBe(false);
    expect(
      refusal.body.data.fixtures.flatMap((item: { findings: { code: string }[] }) => item.findings),
    ).toEqual(expect.arrayContaining([expect.objectContaining({ code: 'STATE_CONFLICT' })]));
  });

  it('finds no eligibility impact for a player absent from the assessed official report', async () => {
    const { season, report } = await officialSeason();
    const original = await fixture.database.client.player.findUniqueOrThrow({
      where: { id: season.clubs[0].playerId },
    });
    const player = await fixture.database.client.player.create({
      data: {
        code: `ABS_${randomUUID().slice(0, 8).toUpperCase()}`,
        fullName: 'Absent player',
        birthDate: original.birthDate,
        nationalityCode: original.nationalityCode,
        positionCode: original.positionCode,
      },
    });
    const assessment = await fixture.database.write(
      [
        { kind: 'season', key: season.seasonId, mode: 'shared' },
        { kind: 'player', key: player.id, mode: 'shared' },
      ],
      async () => {},
      (context) => assessRecordedRegistration(context, report.versionId, player.id),
    );
    expect(assessment).toMatchObject({ eligible: true, assessments: [], registrations: [] });
  });

  it('creates immutable exact provenance and a genuine cause even without a summary, while leaving sporting results intact', async () => {
    const { season, report } = await officialSeason();
    const player = season.clubs[0];
    const actor = await fixture.authenticate(fixture.staff.playerMasterGrantee);
    await fixture
      .apiRequest(actor, 'patch', `/players/${player.playerId}`, {
        expectedRevision: '1',
        birthDate: '1999-01-01',
        correctionReason: 'Correct the source birth record',
        correctionBasis: 'Verified registry document',
      })
      .expect(200);
    const basis = await fixture.database.client.playerMasterCorrectionBasis.findFirst({
      where: { playerId: player.playerId },
    });
    expect(basis).toMatchObject({
      sourcePlayerRevision: 2n,
      correctedFacts: {
        schemaVersion: 1,
        before: { birthDate: '2000-01-01' },
        after: { birthDate: '1999-01-01' },
      },
      recordedBy: fixture.staff.playerMasterGrantee,
    });
    expect(
      await fixture.database.client.resultEligibilityReviewCase.findMany({
        where: { seasonId: season.seasonId },
      }),
    ).toMatchObject([
      {
        matchId: report.matchId,
        affectedReportVersionId: report.versionId,
        playerMasterCorrectionBasisId: basis!.id,
        registrationCorrectionVersionId: null,
        currentDecisionVersionId: null,
      },
    ]);
    expect(
      await fixture.database.client.season.findUnique({ where: { id: season.seasonId } }),
    ).toMatchObject({ statisticsRevision: 1n, resultReviewRevision: 1n, state: 'OPEN' });
    expect(
      await fixture.database.client.playerSeasonStats.findUnique({
        where: { seasonId_playerId: { seasonId: season.seasonId, playerId: player.playerId } },
      }),
    ).toMatchObject({ goals: 1, cleanSheets: 1, sourceRevision: 1n });
    expect(
      await fixture.database.client.match.findUnique({ where: { id: report.matchId } }),
    ).toMatchObject({ officialReportVersionId: report.versionId });
  });

  it('creates a new source cause only for the current official version while retaining superseded history', async () => {
    const { season, report } = await officialSeason();
    const correctedId = randomUUID();
    const db = await pool.connect();
    try {
      // Controlled historical versions set up the source-discovery seam. This is
      // not evidence of UC19 acceptance, which the report-command suite exercises.
      await db.query(
        `INSERT INTO match_report_version(id,season_id,case_id,match_id,version_number,prepared_by,base_official_report_version_id,correction_reason,actual_kickoff,actual_end,regulation_version_id,entered_home_score,entered_away_score,referee_name,original_report_reference,signature_checked_by,signature_checked_at) SELECT $1,season_id,case_id,match_id,2,prepared_by,id,'Correct source reference',actual_kickoff,actual_end,regulation_version_id,entered_home_score,entered_away_score,referee_name,'Corrected original report reference',signature_checked_by,signature_checked_at FROM match_report_version WHERE id=$2`,
        [correctedId, report.versionId],
      );
      const ids = new Map<string, string>();
      for (const row of (
        await db.query('SELECT id FROM appearance WHERE report_version_id=$1', [report.versionId])
      ).rows) {
        const id = randomUUID();
        ids.set(row.id, id);
        await db.query(
          'INSERT INTO appearance(id,report_version_id,player_id,club_id,registration_case_id,registration_version_id,shirt_number,match_position_code) SELECT $1,$2,player_id,club_id,registration_case_id,registration_version_id,shirt_number,match_position_code FROM appearance WHERE id=$3',
          [id, correctedId, row.id],
        );
      }
      for (const [oldId, newId] of ids) {
        await db.query(
          'INSERT INTO goal_event(id,report_version_id,appearance_id,goal_type_id,main_minute,added_minute) SELECT gen_random_uuid(),$1,$2,goal_type_id,main_minute,added_minute FROM goal_event WHERE report_version_id=$3 AND appearance_id=$4',
          [correctedId, newId, report.versionId, oldId],
        );
        await db.query(
          'INSERT INTO card_event(id,report_version_id,appearance_id,card_type_id,main_minute,added_minute) SELECT gen_random_uuid(),$1,$2,card_type_id,main_minute,added_minute FROM card_event WHERE report_version_id=$3 AND appearance_id=$4',
          [correctedId, newId, report.versionId, oldId],
        );
      }
      await db.query(
        'INSERT INTO match_report_schedule_basis(report_version_id,match_id,reviewed_schedule_revision_id) SELECT $1,match_id,reviewed_schedule_revision_id FROM match_report_schedule_basis WHERE report_version_id=$2',
        [correctedId, report.versionId],
      );
      await db.query(
        "UPDATE match_report_version SET state='PENDING',submitted_at=clock_timestamp() WHERE id=$1",
        [correctedId],
      );
      await confirmPhase5Report(db, correctedId, fixture.staff.seasonManagerA);
      await db.query(
        'UPDATE match SET official_report_version_id=$1,revision=revision+1 WHERE id=$2',
        [correctedId, report.matchId],
      );
    } finally {
      db.release();
    }
    await fixture.database.write(
      [{ kind: 'season', key: season.seasonId, mode: 'exclusive' }],
      async () => {},
      (context) => new SeasonStatistics().rebuildSeason(context, season.seasonId, 2n),
    );
    const actor = await fixture.authenticate(fixture.staff.playerMasterGrantee);
    await fixture
      .apiRequest(actor, 'patch', `/players/${season.clubs[0].playerId}`, {
        expectedRevision: '1',
        birthDate: '1999-01-01',
        correctionReason: 'Correct source birth record',
        correctionBasis: 'Verified registry document',
      })
      .expect(200);
    const causes = await fixture.database.client.resultEligibilityReviewCase.findMany({
      where: { seasonId: season.seasonId },
    });
    expect(causes).toHaveLength(1);
    expect(causes[0]).toMatchObject({
      affectedReportVersionId: correctedId,
      matchId: report.matchId,
    });
    expect(
      await fixture.database.client.matchReportVersion.findUnique({
        where: { id: report.versionId },
      }),
    ).toMatchObject({ state: 'CONFIRMED' });
  });

  it('opens the exact summary hold atomically with the source correction and preserves its snapshot and unrelated reconfirmation', async () => {
    const { season, report } = await officialSeason();
    const summaryCase = await fixture.database.client.seasonSummaryCase.create({
      data: { seasonId: season.seasonId, needsReconfirmation: true },
    });
    const snapshot = {
      basis: {
        regulationVersionId: season.regulationId,
        officialReportVersionIds: [report.versionId],
        rankingResolutionVersionIds: [],
      },
      content: {
        schemaVersion: 1,
        seasonName: 'Source Review Fixture',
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
    };
    const summary = await fixture.database.client.seasonSummaryVersion.create({
      data: {
        seasonId: season.seasonId,
        caseId: summaryCase.id,
        versionNumber: 1,
        preparedBy: fixture.staff.registrationOfficerA,
        basisStatisticsRevision: 1n,
        reportDate: new Date('2026-12-11T00:00:00.000Z'),
        sourceSnapshot: snapshot,
      },
    });
    await fixture.database.client.seasonSummaryVersion.update({
      where: { id: summary.id },
      data: { state: 'SUBMITTED', submittedAt: await fixture.database.now() },
    });
    await fixture.database.client.seasonSummaryVersion.update({
      where: { id: summary.id },
      data: {
        state: 'CONFIRMED',
        decidedBy: fixture.staff.seasonManagerA,
        decidedAt: await fixture.database.now(),
      },
    });
    await fixture.database.client.seasonSummaryCase.update({
      where: { id: summaryCase.id },
      data: { currentConfirmedVersionId: summary.id },
    });
    const actor = await fixture.authenticate(fixture.staff.playerMasterGrantee);
    const input = {
      expectedRevision: '1',
      birthDate: '1999-01-01',
      correctionReason: 'Correct source birth record',
      correctionBasis: 'Verified registry document',
    };
    try {
      await pool.query(`DROP TRIGGER IF EXISTS test_reject_player_audit ON audit_record; DROP FUNCTION IF EXISTS test_reject_player_audit();
CREATE FUNCTION test_reject_player_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action_code='PLAYER_CORRECTED' THEN RAISE EXCEPTION 'Injected source audit failure'; END IF; RETURN NEW; END; $$;
CREATE TRIGGER test_reject_player_audit BEFORE INSERT ON audit_record FOR EACH ROW EXECUTE FUNCTION test_reject_player_audit()`);
      await fixture
        .apiRequest(actor, 'patch', `/players/${season.clubs[0].playerId}`, input)
        .expect(500);
      expect(
        await fixture.database.client.resultEligibilityReviewCase.count({
          where: { seasonId: season.seasonId },
        }),
      ).toBe(0);
      expect(
        await fixture.database.client.seasonSummaryEligibilityHold.count({
          where: { seasonId: season.seasonId },
        }),
      ).toBe(0);
      expect(await fixture.database.client.playerMasterCorrectionBasis.count()).toBe(0);
      expect(
        await fixture.database.client.season.findUnique({ where: { id: season.seasonId } }),
      ).toMatchObject({ resultReviewRevision: 0n, statisticsRevision: 1n });
    } finally {
      await pool.query(
        'DROP TRIGGER IF EXISTS test_reject_player_audit ON audit_record; DROP FUNCTION IF EXISTS test_reject_player_audit()',
      );
    }
    await fixture
      .apiRequest(actor, 'patch', `/players/${season.clubs[0].playerId}`, input)
      .expect(200);
    const cause = await fixture.database.client.resultEligibilityReviewCase.findFirstOrThrow({
      where: { seasonId: season.seasonId },
    });
    expect(
      await fixture.database.client.seasonSummaryEligibilityHold.findMany({
        where: { summaryCaseId: summaryCase.id },
      }),
    ).toMatchObject([
      { reviewCaseId: cause.id, releasedAt: null, releasedByReviewVersionId: null },
    ]);
    expect(
      await fixture.database.client.seasonSummaryCase.findUnique({ where: { id: summaryCase.id } }),
    ).toMatchObject({
      currentConfirmedVersionId: summary.id,
      needsEligibilityReview: true,
      needsReconfirmation: true,
    });
    expect(
      await fixture.database.client.seasonSummaryVersion.findUnique({ where: { id: summary.id } }),
    ).toMatchObject({ state: 'CONFIRMED', sourceSnapshot: snapshot });
  });

  it.each([
    { unrelatedPending: false, officialCorrection: false },
    { unrelatedPending: true, officialCorrection: false },
    { unrelatedPending: false, officialCorrection: true },
    { unrelatedPending: false, officialCorrection: true, officialRemoval: true },
    { unrelatedPending: false, officialCorrection: false, ordinaryProfile: true },
    { unrelatedPending: false, officialCorrection: false, indirectRegistration: true },
    {
      unrelatedPending: false,
      officialCorrection: false,
      indirectRegistration: true,
      quotaChange: true,
    },
    { unrelatedPending: false, officialCorrection: false, indirectPlan: true },
    { unrelatedPending: false, officialCorrection: false, directPlan: true },
    {
      unrelatedPending: false,
      officialCorrection: false,
      directPlan: true,
      crossSeasonTransfer: true,
    },
    { unrelatedPending: false, officialCorrection: false, descriptiveClub: true },
    { unrelatedPending: false, officialCorrection: false, unresolvedSuccessor: true },
    { unrelatedPending: false, officialCorrection: false, unavailableImpact: true },
    { unrelatedPending: false, officialCorrection: false, portraitChange: true },
    { unrelatedPending: false, officialCorrection: false, portraitExpiry: true },
    { unrelatedPending: false, officialCorrection: false, futureInterval: true },
    { unrelatedPending: false, officialCorrection: false, otherSeasonCorrection: true },
  ])(
    'resolves only a fresh no-impact review with source lifecycle %j',
    async ({
      unrelatedPending,
      officialCorrection,
      officialRemoval = false,
      ordinaryProfile = false,
      indirectRegistration = false,
      quotaChange = false,
      indirectPlan = false,
      directPlan = false,
      crossSeasonTransfer = false,
      descriptiveClub = false,
      unresolvedSuccessor = false,
      unavailableImpact = false,
      portraitChange = false,
      portraitExpiry = false,
      futureInterval = false,
      otherSeasonCorrection = false,
    }) => {
      const { season, report } = await officialSeason();
      let quotaRegistration: { id: string; versionId: string } | undefined;
      if (indirectRegistration || indirectPlan) {
        const template = await fixture.database.client.player.findUniqueOrThrow({
          where: { id: season.clubs[0].playerId },
        });
        const player = await fixture.database.client.player.create({
          data: {
            ...template,
            id: randomUUID(),
            code: `P${randomUUID().replaceAll('-', '').slice(0, 10).toUpperCase()}`,
            fullName: 'Independent quota contributor',
          },
        });
        const registration = await fixture.database.client.playerRegistration.create({
          data: { seasonId: season.seasonId, clubId: season.clubs[0].clubId, playerId: player.id },
        });
        const retained = await fixture.database.client.registrationVersion.findUniqueOrThrow({
          where: { id: season.clubs[0].registrationVersionId },
        });
        const version = await fixture.database.client.registrationVersion.create({
          data: {
            ...retained,
            officialSnapshot: { basis: { decisionRegulationVersionId: season.regulationId } },
            id: randomUUID(),
            caseId: registration.id,
            versionNumber: 1,
            shirtNumber: 2,
          },
        });
        await fixture.database.client.playerRegistration.update({
          where: { id: registration.id },
          data: { currentValidatedVersionId: version.id },
        });
        quotaRegistration = { id: registration.id, versionId: version.id };
      }
      const summaryCase = await fixture.database.client.seasonSummaryCase.create({
        data: { seasonId: season.seasonId },
      });
      const snapshot = makeValidSummarySnapshot({
        regulationVersionId: season.regulationId,
        officialReportVersionIds: [report.versionId],
        rankingResolutionVersionIds: [],
      });
      const summary = await fixture.database.client.seasonSummaryVersion.create({
        data: {
          seasonId: season.seasonId,
          caseId: summaryCase.id,
          versionNumber: 1,
          preparedBy: fixture.staff.registrationOfficerA,
          basisStatisticsRevision: 1n,
          reportDate: new Date('2026-12-11T00:00:00.000Z'),
          sourceSnapshot: snapshot,
        },
      });
      await fixture.database.client.seasonSummaryVersion.update({
        where: { id: summary.id },
        data: { state: 'SUBMITTED', submittedAt: await fixture.database.now() },
      });
      await fixture.database.client.seasonSummaryVersion.update({
        where: { id: summary.id },
        data: {
          state: 'CONFIRMED',
          decidedBy: fixture.staff.seasonManagerA,
          decidedAt: await fixture.database.now(),
        },
      });
      await fixture.database.client.seasonSummaryCase.update({
        where: { id: summaryCase.id },
        data: { currentConfirmedVersionId: summary.id },
      });
      const actor = await fixture.authenticate(fixture.staff.playerMasterGrantee);
      await fixture
        .apiRequest(actor, 'patch', `/players/${season.clubs[0].playerId}`, {
          expectedRevision: '1',
          birthDate: '1999-01-01',
          correctionReason: 'Correct source birth record',
          correctionBasis: 'Verified registry document',
        })
        .expect(200);
      await fixture.database.client.seasonRoleAssignment.createMany({
        data: [
          {
            accountId: fixture.staff.registrationOfficerA,
            seasonId: season.seasonId,
            roleCode: 'RESULTS_OFFICER',
            grantedBy: fixture.staff.admin,
            grantedAt: await fixture.database.now(),
          },
          {
            accountId: fixture.staff.seasonManagerA,
            seasonId: season.seasonId,
            roleCode: 'SEASON_MANAGER',
            grantedBy: fixture.staff.admin,
            grantedAt: await fixture.database.now(),
          },
        ],
      });
      const scope = {
        principal: { kind: 'session' as const, accountId: fixture.staff.registrationOfficerA },
        locks: [{ kind: 'season' as const, key: season.seasonId, mode: 'exclusive' as const }],
        authority: async () => {},
      };
      const manager = {
        ...scope,
        principal: { kind: 'session' as const, accountId: fixture.staff.seasonManagerA },
      };
      const reviews = fixture.app.get(EligibilityReviewsService);
      const cause = await fixture.database.client.resultEligibilityReviewCase.findFirstOrThrow({
        where: { seasonId: season.seasonId },
      });
      const basis = await reviews.inspectCause(scope, cause.id);
      const created = await reviews.create(
        scope,
        cause.id,
        {
          expectedCaseRevision: '1',
          assessedReportVersionId: report.versionId,
          disposition: 'VERIFIED_NO_IMPACT',
          evidence: 'Registry confirms the corrected birth date and historical training basis',
          rationale: 'The player remains eligible at actual kickoff; no sporting facts change',
          reviewedBasisDigest: basis.basisDigest,
        },
        randomUUID(),
      );
      let detail = await reviews.inspect(scope, created.data.id);
      await reviews.submit(scope, created.data.id, {
        expectedRevision: '1',
        expectedCaseRevision: '2',
        reviewedContentDigest: detail.contentDigest,
        reviewedBasisDigest: detail.basisDigest,
      });
      detail = await reviews.inspect(scope, created.data.id);
      if (unrelatedPending) {
        const db = await pool.connect();
        try {
          await phase5ReportFixtures(db, fixture.staff.registrationOfficerA, {
            ...season,
            matches: [season.matches[1]],
          }).pending();
        } finally {
          db.release();
        }
      }
      const decisionKey = randomUUID();
      const decide = () =>
        reviews.decide(
          manager,
          created.data.id,
          {
            expectedRevision: '2',
            expectedCaseRevision: '3',
            submittedVersionId: created.data.id,
            reviewedContentDigest: detail.contentDigest,
            reviewedBasisDigest: detail.basisDigest,
            disposition: 'VERIFIED_NO_IMPACT',
          },
          decisionKey,
        );
      if (unavailableImpact) {
        const dependencies = fixture.app.get(SeasonDependenciesService);
        const originalRead = dependencies.read.bind(dependencies);
        const unavailable = jest
          .spyOn(dependencies, 'read')
          .mockImplementationOnce(async (...args) => {
            const actual = await originalRead(...args);
            return { ...actual, status: 'UNAVAILABLE', facts: null } as never;
          });
        try {
          await expect(decide()).rejects.toMatchObject({ code: 'DEPENDENCY_UNAVAILABLE' });
          expect(unavailable.mock.calls[0][0]).toBe('resultImpactReviews');
          expect(
            await fixture.database.client.resultEligibilityReviewVersion.findUniqueOrThrow({
              where: { id: created.data.id },
            }),
          ).toMatchObject({ state: 'PENDING' });
          expect(
            await fixture.database.client.seasonSummaryEligibilityHold.findUniqueOrThrow({
              where: {
                summaryCaseId_reviewCaseId: {
                  summaryCaseId: summaryCase.id,
                  reviewCaseId: cause.id,
                },
              },
            }),
          ).toMatchObject({ releasedAt: null, releasedByReviewVersionId: null });
        } finally {
          unavailable.mockRestore();
        }
      }
      await decide();
      expect(
        await fixture.database.client.resultEligibilityReviewCase.findUnique({
          where: { id: cause.id },
        }),
      ).toMatchObject({ currentDecisionVersionId: created.data.id });
      expect(
        await fixture.database.client.resultEligibilityReviewRegistrationBasis.findMany({
          where: { reviewVersionId: created.data.id },
        }),
      ).toMatchObject([
        {
          registrationCaseId: season.clubs[0].registrationId,
          registrationVersionId: season.clubs[0].registrationVersionId,
        },
      ]);
      expect(
        await fixture.database.client.season.findUnique({ where: { id: season.seasonId } }),
      ).toMatchObject({ statisticsRevision: 1n, resultReviewRevision: 3n });
      expect(
        await fixture.database.client.seasonSummaryEligibilityHold.findUnique({
          where: {
            summaryCaseId_reviewCaseId: { summaryCaseId: summaryCase.id, reviewCaseId: cause.id },
          },
        }),
      ).toMatchObject({ releasedByReviewVersionId: created.data.id, releasedAt: expect.any(Date) });
      expect(
        await fixture.database.client.seasonSummaryCase.findUnique({
          where: { id: summaryCase.id },
        }),
      ).toMatchObject({
        currentConfirmedVersionId: summary.id,
        needsEligibilityReview: false,
        needsReconfirmation: false,
      });
      expect(
        await fixture.database.client.seasonSummaryVersion.findUnique({
          where: { id: summary.id },
        }),
      ).toMatchObject({ sourceSnapshot: snapshot, state: 'CONFIRMED' });
      if (otherSeasonCorrection) {
        const otherSeasonId = fixture.seasons[1].id;
        const db = fixture.database.client;
        const sourceRule = await db.regulationVersion.findUniqueOrThrow({
          where: { id: season.regulationId },
        });
        const ruleCase = await db.regulationCase.create({ data: { seasonId: otherSeasonId } });
        const rule = await db.regulationVersion.create({
          data: {
            ...sourceRule,
            id: randomUUID(),
            seasonId: otherSeasonId,
            caseId: ruleCase.id,
            state: 'DRAFT',
            submittedAt: null,
            approvedAt: null,
            decidedAt: null,
            decidedBy: null,
            activeFrom: null,
          },
        });
        await db.rankingPriority.createMany({
          data: ['POINTS', 'GOAL_DIFFERENCE', 'GOALS_FOR'].map((criterionCode, index) => ({
            versionId: rule.id,
            position: index + 1,
            criterionCode,
          })),
        });
        await db.regulationVersion.update({
          where: { id: rule.id },
          data: {
            state: 'EFFECTIVE',
            submittedAt: sourceRule.submittedAt,
            approvedAt: sourceRule.approvedAt,
            decidedAt: sourceRule.decidedAt,
            decidedBy: sourceRule.decidedBy,
            activeFrom: sourceRule.activeFrom,
          },
        });
        await db.season.update({
          where: { id: otherSeasonId },
          data: { currentRegulationVersionId: rule.id },
        });
        const app = await db.clubApplication.create({
          data: { seasonId: otherSeasonId, clubId: season.clubs[0].clubId },
        });
        const accepted = await db.clubApplicationVersion.create({
          data: {
            seasonId: otherSeasonId,
            caseId: app.id,
            versionNumber: 1,
            preparedBy: fixture.staff.registrationOfficerA,
            state: 'APPROVED',
          },
        });
        await db.clubApplication.update({
          where: { id: app.id },
          data: { currentAcceptedVersionId: accepted.id },
        });
        const reg = await db.playerRegistration.create({
          data: {
            seasonId: otherSeasonId,
            clubId: season.clubs[0].clubId,
            playerId: season.clubs[0].playerId,
          },
        });
        const retained = await db.registrationVersion.findUniqueOrThrow({
          where: { id: season.clubs[0].registrationVersionId },
        });
        const version = await db.registrationVersion.create({
          data: {
            ...retained,
            id: randomUUID(),
            caseId: reg.id,
            seasonId: otherSeasonId,
            versionNumber: 1,
            playingStart: new Date('2027-08-01T00:00:00Z'),
            playingEnd: new Date('2028-06-01T00:00:00Z'),
            nonHomegrownOptIn: true,
            homegrownFinding: false,
            decisionRegulationVersionId: rule.id,
            receiptRegulationVersionId: rule.id,
            officialSnapshot: {
              basis: { decisionRegulationVersionId: rule.id, verifiedRegulationVersionId: null },
            },
          },
        });
        await db.playerRegistration.update({
          where: { id: reg.id },
          data: { currentValidatedVersionId: version.id },
        });
        await db.seasonRoleAssignment.createMany({
          data: [
            {
              seasonId: otherSeasonId,
              accountId: fixture.staff.registrationOfficerA,
              roleCode: 'REGISTRATION_OFFICER',
              grantedBy: fixture.staff.admin,
              grantedAt: await fixture.database.now(),
            },
            {
              seasonId: otherSeasonId,
              accountId: fixture.staff.seasonManagerA,
              roleCode: 'SEASON_MANAGER',
              grantedBy: fixture.staff.admin,
              grantedAt: await fixture.database.now(),
            },
          ],
        });
        const before = await reviews.inspectCause(scope, cause.id);
        const holdBefore = await db.seasonSummaryEligibilityHold.findUniqueOrThrow({
          where: {
            summaryCaseId_reviewCaseId: { summaryCaseId: summaryCase.id, reviewCaseId: cause.id },
          },
        });
        const officer = await fixture.authenticate(fixture.staff.registrationOfficerA);
        const approver = await fixture.authenticate(fixture.staff.seasonManagerA);
        const path = `/player-registrations/${reg.id}/corrections`;
        const proposed = await fixture
          .apiRequest(officer, 'post', path, {
            targetVersionId: version.id,
            notes: 'Clarify receipt notes only',
            disposition: 'RETAIN_VALID',
            reason: 'Correct a separate season note',
            basis: 'Verified separate season file',
            affectedReferences: [],
          })
          .expect(201);
        const id = proposed.body.data.correctionVersionId;
        const submitted = await fixture
          .apiRequest(officer, 'post', `${path}/${id}/submit`, {
            expectedRevision: proposed.body.data.revision,
          })
          .expect(200);
        await fixture
          .apiRequest(
            approver,
            'post',
            `${path}/${id}/approve`,
            {
              expectedRevision: submitted.body.data.revision,
              targetVersionId: version.id,
              disposition: 'RETAIN_VALID',
              reason: 'Independently verified the note correction',
            },
            randomUUID(),
          )
          .expect(200);
        expect((await reviews.inspectCause(scope, cause.id)).basisDigest).toBe(before.basisDigest);
        expect(
          await db.seasonSummaryEligibilityHold.findUniqueOrThrow({
            where: {
              summaryCaseId_reviewCaseId: { summaryCaseId: summaryCase.id, reviewCaseId: cause.id },
            },
          }),
        ).toEqual(holdBefore);
        expect(await db.season.findUniqueOrThrow({ where: { id: season.seasonId } })).toMatchObject(
          { resultReviewRevision: 3n },
        );
        return;
      }
      if (futureInterval) {
        const before = await reviews.inspectCause(scope, cause.id);
        const retained = await fixture.database.client.registrationVersion.findUniqueOrThrow({
          where: { id: season.clubs[0].registrationVersionId },
        });
        const player = await fixture.database.client.player.create({
          data: {
            code: `FUT_${randomUUID().slice(0, 8).toUpperCase()}`,
            fullName: 'Future-only quota participant',
            birthDate: new Date('2000-01-01'),
            nationalityCode: 'ENG',
            positionCode: 'GK',
          },
        });
        const registration = await fixture.database.client.playerRegistration.create({
          data: { seasonId: season.seasonId, clubId: season.clubs[0].clubId, playerId: player.id },
        });
        const future = await fixture.database.client.registrationVersion.create({
          data: {
            ...retained,
            officialSnapshot: { basis: { decisionRegulationVersionId: season.regulationId } },
            id: randomUUID(),
            caseId: registration.id,
            versionNumber: 1,
            playingStart: new Date('2026-12-12T00:00:00Z'),
            shirtNumber: 2,
          },
        });
        await fixture.database.client.playerRegistration.update({
          where: { id: registration.id },
          data: { currentValidatedVersionId: future.id },
        });
        const after = await reviews.inspectCause(scope, cause.id);
        expect(after.eligible).toBe(true);
        expect(after.basisDigest).toBe(before.basisDigest);
        return;
      }
      if (portraitChange || portraitExpiry) {
        const sourcePlayer = await fixture.database.client.player.findUniqueOrThrow({
          where: { id: season.clubs[0].playerId },
        });
        if (portraitExpiry) {
          const audit = fixture.app.get(AuditWriterService);
          const originalUpdated = audit.append.bind(audit);
          const auditCount = await fixture.database.client.auditRecord.count({
            where: { objectId: cause.id },
          });
          const expired = jest.spyOn(audit, 'append').mockImplementationOnce(async (...args) => {
            await originalUpdated(...args);
            fixture.clock.set(new Date('2026-12-13T23:59:00.000Z'));
          });
          try {
            const response = await phase3Workflows(fixture).portrait(
              actor,
              sourcePlayer.id,
              sourcePlayer.revision.toString(),
            );
            expect(response.status).toBe(401);
          } finally {
            expired.mockRestore();
            fixture.clock.set(new Date('2026-12-11T23:59:00.000Z'));
          }
          expect(
            await fixture.database.client.player.findUniqueOrThrow({
              where: { id: sourcePlayer.id },
            }),
          ).toMatchObject({ revision: sourcePlayer.revision, currentPortraitId: null });
          expect(
            await fixture.database.client.mediaAsset.count({
              where: { playerId: sourcePlayer.id },
            }),
          ).toBe(0);
          expect(
            await fixture.database.client.seasonSummaryEligibilityHold.findUniqueOrThrow({
              where: {
                summaryCaseId_reviewCaseId: {
                  summaryCaseId: summaryCase.id,
                  reviewCaseId: cause.id,
                },
              },
            }),
          ).toMatchObject({
            releasedByReviewVersionId: created.data.id,
            releasedAt: expect.any(Date),
          });
          expect(
            await fixture.database.client.season.findUniqueOrThrow({
              where: { id: season.seasonId },
            }),
          ).toMatchObject({ statisticsRevision: 1n, resultReviewRevision: 3n });
          expect(
            await fixture.database.client.auditRecord.count({ where: { objectId: cause.id } }),
          ).toBe(auditCount);
          return;
        }
        const before = await reviews.inspectCause(scope, cause.id);
        const uploaded = await phase3Workflows(fixture).portrait(
          actor,
          sourcePlayer.id,
          sourcePlayer.revision.toString(),
        );
        expect(uploaded.status).toBe(200);
        expect(
          await fixture.database.client.seasonSummaryEligibilityHold.findUniqueOrThrow({
            where: {
              summaryCaseId_reviewCaseId: { summaryCaseId: summaryCase.id, reviewCaseId: cause.id },
            },
          }),
        ).toMatchObject({
          releasedAt: expect.any(Date),
          releasedByReviewVersionId: created.data.id,
        });
        expect(
          await fixture.database.client.seasonSummaryCase.findUniqueOrThrow({
            where: { id: summaryCase.id },
          }),
        ).toMatchObject({ needsEligibilityReview: false });
        expect(
          await fixture.database.client.season.findUniqueOrThrow({
            where: { id: season.seasonId },
          }),
        ).toMatchObject({ statisticsRevision: 1n, resultReviewRevision: 3n });
        expect(
          await fixture.database.client.resultEligibilityReviewCase.count({
            where: { seasonId: season.seasonId },
          }),
        ).toBe(1);
        await fixture
          .apiRequest(actor, 'post', `/players/${sourcePlayer.id}/portrait/remove`, {
            expectedRevision: uploaded.body.data.revision,
            mediaAssetId: uploaded.body.data.mediaAssetId,
          })
          .expect(200);
        expect(
          await fixture.database.client.season.findUniqueOrThrow({
            where: { id: season.seasonId },
          }),
        ).toMatchObject({ statisticsRevision: 1n, resultReviewRevision: 3n });
        expect((await reviews.inspectCause(scope, cause.id)).basisDigest).toBe(before.basisDigest);
        expect(
          await fixture.database.client.seasonSummaryEligibilityHold.findUniqueOrThrow({
            where: {
              summaryCaseId_reviewCaseId: { summaryCaseId: summaryCase.id, reviewCaseId: cause.id },
            },
          }),
        ).toMatchObject({
          releasedByReviewVersionId: created.data.id,
          releasedAt: expect.any(Date),
        });
        await fixture
          .apiRequest(actor, 'patch', `/players/${sourcePlayer.id}`, {
            expectedRevision: (sourcePlayer.revision + 2n).toString(),
            positionCode: 'CB',
          })
          .expect(200);
        expect((await reviews.inspectCause(scope, cause.id)).basisDigest).toBe(before.basisDigest);
        expect(
          await fixture.database.client.seasonSummaryEligibilityHold.findUniqueOrThrow({
            where: {
              summaryCaseId_reviewCaseId: { summaryCaseId: summaryCase.id, reviewCaseId: cause.id },
            },
          }),
        ).toMatchObject({
          releasedByReviewVersionId: created.data.id,
          releasedAt: expect.any(Date),
        });
        return;
      }
      if (unresolvedSuccessor) {
        const basis = await reviews.inspectCause(scope, cause.id);
        const successor = await reviews.create(
          scope,
          cause.id,
          {
            predecessorVersionId: created.data.id,
            expectedCaseRevision: basis.caseRevision,
            assessedReportVersionId: report.versionId,
            disposition: 'UC19_REQUIRED',
            evidence: 'Independent reassessment requires a factual correction',
            rationale: 'The successor supersedes the previous no-impact decision',
            reviewedBasisDigest: basis.basisDigest,
          },
          randomUUID(),
        );
        let inspected = await reviews.inspect(scope, successor.data.id);
        await reviews.submit(scope, successor.data.id, {
          expectedRevision: inspected.version.revision.toString(),
          expectedCaseRevision: inspected.caseRevision,
          reviewedContentDigest: inspected.contentDigest,
          reviewedBasisDigest: inspected.basisDigest,
        });
        inspected = await reviews.inspect(scope, successor.data.id);
        await reviews.decide(
          manager,
          successor.data.id,
          {
            expectedRevision: inspected.version.revision.toString(),
            expectedCaseRevision: inspected.caseRevision,
            submittedVersionId: successor.data.id,
            disposition: 'UC19_REQUIRED',
            reviewedContentDigest: inspected.contentDigest,
            reviewedBasisDigest: inspected.basisDigest,
          },
          randomUUID(),
        );
        expect(
          await fixture.database.client.seasonSummaryEligibilityHold.findUniqueOrThrow({
            where: {
              summaryCaseId_reviewCaseId: { summaryCaseId: summaryCase.id, reviewCaseId: cause.id },
            },
          }),
        ).toMatchObject({ releasedAt: null, releasedByReviewVersionId: null });
        expect(
          await fixture.database.client.seasonSummaryCase.findUniqueOrThrow({
            where: { id: summaryCase.id },
          }),
        ).toMatchObject({ needsEligibilityReview: true });
        return;
      }
      if (descriptiveClub) {
        const before = await reviews.inspectCause(scope, cause.id);
        const descriptiveSuccessor = await fixture.database.client.clubApplicationVersion.create({
          data: {
            seasonId: season.seasonId,
            caseId: season.clubs[0].applicationId,
            versionNumber: 3,
            preparedBy: fixture.staff.registrationOfficerA,
            state: 'APPROVED',
          },
        });
        await fixture.database.client.clubApplication.update({
          where: { id: season.clubs[0].applicationId },
          data: { currentAcceptedVersionId: descriptiveSuccessor.id },
        });
        const after = await reviews.inspectCause(scope, cause.id);
        expect(after.basisDigest).toBe(before.basisDigest);
        const dependencies = fixture.app.get(SeasonDependenciesService);
        const readiness = await fixture.database.write(
          scope.locks,
          scope.authority,
          (context) =>
            dependencies.read('resultImpactReviews', context, { seasonId: season.seasonId }),
          async (db) => [
            ...(await resultImpactReviewsProvider.discoverLocks(db, { seasonId: season.seasonId })),
          ],
        );
        expect(readiness).toMatchObject({
          status: 'KNOWN',
          facts: { causes: [{ caseId: cause.id, unresolved: false }] },
        });
        expect(
          await fixture.database.client.season.findUniqueOrThrow({
            where: { id: season.seasonId },
          }),
        ).toMatchObject({ resultReviewRevision: 3n, statisticsRevision: 1n });
      }
      if (directPlan) {
        await fixture.database.client.seasonRoleAssignment.create({
          data: {
            accountId: fixture.staff.registrationOfficerA,
            seasonId: season.seasonId,
            roleCode: 'REGISTRATION_OFFICER',
            grantedBy: fixture.staff.admin,
            grantedAt: await fixture.database.now(),
          },
        });
        const officer = await fixture.authenticate(fixture.staff.registrationOfficerA);
        if (crossSeasonTransfer) {
          const destination = await officialSeason('PRODUCER', {
            opensAt: '2026-08-01T00:00:00Z',
            closesAt: '2027-05-01T00:00:00Z',
          });
          await fixture.database.client.seasonRoleAssignment.create({
            data: {
              accountId: fixture.staff.registrationOfficerA,
              seasonId: destination.season.seasonId,
              roleCode: 'REGISTRATION_OFFICER',
              grantedBy: fixture.staff.admin,
              grantedAt: await fixture.database.now(),
            },
          });
          await fixture
            .apiRequest(
              officer,
              'post',
              `/player-registrations/${season.clubs[0].registrationId}/transfer`,
              {
                oldVersionId: season.clubs[0].registrationVersionId,
                expectedRevision: '1',
                effectiveMode: 'IMMEDIATE',
                destinationSeasonId: destination.season.seasonId,
                destinationClubId: destination.season.clubs[0].clubId,
                shirtNumber: 2,
                nonHomegrownOptIn: true,
                reason: 'Cross-season transfer after the reviewed historical appearance',
              },
              randomUUID(),
            )
            .expect(200);
          expect(
            await fixture.database.client.match.findUniqueOrThrow({
              where: { id: report.matchId },
            }),
          ).toMatchObject({ officialReportVersionId: report.versionId });
        } else
          await fixture
            .apiRequest(
              officer,
              'post',
              `/player-registrations/${season.clubs[0].registrationId}/terminate`,
              {
                expectedRevision: '1',
                versionId: season.clubs[0].registrationVersionId,
                effectiveMode: 'IMMEDIATE',
                reason: 'End the assessed player participation after the historical kickoff',
              },
              randomUUID(),
            )
            .expect(200);
        expect(
          await fixture.database.client.resultEligibilityReviewCase.findUniqueOrThrow({
            where: { id: cause.id },
          }),
        ).toMatchObject({ revision: 5n, currentDecisionVersionId: created.data.id });
        expect(
          await fixture.database.client.season.findUniqueOrThrow({
            where: { id: season.seasonId },
          }),
        ).toMatchObject({ resultReviewRevision: 4n, statisticsRevision: 1n });
        expect(
          await fixture.database.client.seasonSummaryEligibilityHold.findUniqueOrThrow({
            where: {
              summaryCaseId_reviewCaseId: { summaryCaseId: summaryCase.id, reviewCaseId: cause.id },
            },
          }),
        ).toMatchObject({ releasedAt: null });
      }
      if ((indirectRegistration || indirectPlan) && quotaRegistration) {
        await fixture.database.client.seasonRoleAssignment.create({
          data: {
            accountId: fixture.staff.registrationOfficerA,
            seasonId: season.seasonId,
            roleCode: 'REGISTRATION_OFFICER',
            grantedBy: fixture.staff.admin,
            grantedAt: await fixture.database.now(),
          },
        });
        const officer = await fixture.authenticate(fixture.staff.registrationOfficerA);
        const approver = await fixture.authenticate(fixture.staff.seasonManagerA);
        if (indirectPlan) {
          await fixture
            .apiRequest(
              officer,
              'post',
              `/player-registrations/${quotaRegistration.id}/terminate`,
              {
                expectedRevision: '1',
                versionId: quotaRegistration.versionId,
                effectiveMode: 'IMMEDIATE',
                reason: 'End the independently registered player participation',
              },
              randomUUID(),
            )
            .expect(200);
        } else {
          const path = `/player-registrations/${quotaRegistration.id}/corrections`;
          const proposed = await fixture
            .apiRequest(officer, 'post', path, {
              targetVersionId: quotaRegistration.versionId,
              shirtNumber: 3,
              ...(quotaChange
                ? {
                    qualifyingValue: 1,
                    nonHomegrownOptIn: true,
                    verifiedRegulationVersionId: season.regulationId,
                  }
                : {}),
              disposition: 'RETAIN_VALID',
              reason: 'Correct another registration consumed by the quota basis',
              basis: 'Verified independent Registry source',
              affectedReferences: [],
            })
            .expect(201);
          const id = proposed.body.data.correctionVersionId as string;
          const edited = quotaChange
            ? await fixture
                .apiRequest(officer, 'patch', `${path}/${id}`, {
                  expectedRevision: proposed.body.data.revision,
                  notes: 'Retain the verifier reference',
                })
                .expect(200)
            : proposed;
          if (quotaChange)
            expect(
              await fixture.database.client.registrationVersion.findUniqueOrThrow({
                where: { id: proposed.body.data.proposedVersionId },
              }),
            ).toMatchObject({
              decisionRegulationVersionId: season.regulationId,
              homegrownFinding: false,
            });
          const submitted = await fixture
            .apiRequest(officer, 'post', `${path}/${id}/submit`, {
              expectedRevision: edited.body.data.revision,
            })
            .expect(200);
          const decision = await fixture
            .apiRequest(
              approver,
              'post',
              `${path}/${id}/approve`,
              {
                expectedRevision: submitted.body.data.revision,
                targetVersionId: quotaRegistration.versionId,
                disposition: 'RETAIN_VALID',
                reason: 'Independently verified the corrected source',
              },
              randomUUID(),
            )
            .expect(quotaChange ? 409 : 200);
          if (quotaChange) {
            expect(decision.body.error.message).toContain('đồng đội');
            expect(
              (
                await fixture.database.client.playerRegistration.findUniqueOrThrow({
                  where: { id: quotaRegistration.id },
                })
              ).currentValidatedVersionId,
            ).toBe(quotaRegistration.versionId);
            return;
          }
        }
        expect(
          await fixture.database.client.resultEligibilityReviewCase.count({
            where: { seasonId: season.seasonId },
          }),
        ).toBe(1);
        expect(
          await fixture.database.client.resultEligibilityReviewCase.findUniqueOrThrow({
            where: { id: cause.id },
          }),
        ).toMatchObject({ revision: 5n, currentDecisionVersionId: created.data.id });
        expect(
          await fixture.database.client.season.findUniqueOrThrow({
            where: { id: season.seasonId },
          }),
        ).toMatchObject({ resultReviewRevision: 4n, statisticsRevision: 1n });
        expect(
          await fixture.database.client.seasonSummaryEligibilityHold.findUniqueOrThrow({
            where: {
              summaryCaseId_reviewCaseId: { summaryCaseId: summaryCase.id, reviewCaseId: cause.id },
            },
          }),
        ).toMatchObject({ releasedAt: null });
        expect(
          await fixture.database.client.seasonSummaryCase.findUniqueOrThrow({
            where: { id: summaryCase.id },
          }),
        ).toMatchObject({
          needsEligibilityReview: true,
          needsReconfirmation: false,
          currentConfirmedVersionId: summary.id,
        });
      }
      if (ordinaryProfile) {
        await fixture
          .apiRequest(actor, 'patch', `/players/${season.clubs[0].playerId}`, {
            expectedRevision: '2',
            fullName: 'Updated current player descriptor',
          })
          .expect(200);
        expect(
          await fixture.database.client.resultEligibilityReviewCase.count({
            where: { seasonId: season.seasonId },
          }),
        ).toBe(1);
        expect(
          await fixture.database.client.resultEligibilityReviewCase.findUniqueOrThrow({
            where: { id: cause.id },
          }),
        ).toMatchObject({ revision: 5n, currentDecisionVersionId: created.data.id });
        expect(
          await fixture.database.client.season.findUniqueOrThrow({
            where: { id: season.seasonId },
          }),
        ).toMatchObject({ resultReviewRevision: 4n, statisticsRevision: 1n });
        expect(
          await fixture.database.client.seasonSummaryEligibilityHold.findUniqueOrThrow({
            where: {
              summaryCaseId_reviewCaseId: { summaryCaseId: summaryCase.id, reviewCaseId: cause.id },
            },
          }),
        ).toMatchObject({ releasedAt: null, releasedByReviewVersionId: null });
        expect(
          await fixture.database.client.seasonSummaryCase.findUniqueOrThrow({
            where: { id: summaryCase.id },
          }),
        ).toMatchObject({
          needsEligibilityReview: true,
          needsReconfirmation: false,
          currentConfirmedVersionId: summary.id,
        });
        expect(
          await fixture.database.client.seasonSummaryVersion.findUniqueOrThrow({
            where: { id: summary.id },
          }),
        ).toMatchObject({ sourceSnapshot: snapshot });
      }
      if (officialCorrection) {
        const reports = fixture.app.get(MatchReportsService);
        const decisions = fixture.app.get(ResultDecisionsService);
        const correction = await reports.createCorrection(
          manager,
          report.matchId,
          {
            expectedMatchRevision: '2',
            expectedCaseRevision: '1',
            baseOfficialReportVersionId: report.versionId,
            correctionReason: 'Correct the original report reference',
          },
          randomUUID(),
        );
        let rosterEdit:
          | NonNullable<
              import('../../src/match-results/match-reports.service').ReportSave['content']['appearances']
            >
          | undefined;
        let cardPlayer: string | undefined;
        if (officialRemoval) {
          const club = season.clubs[0];
          const player = await fixture.database.client.player.create({
            data: {
              code: `REM_${randomUUID().slice(0, 8).toUpperCase()}`,
              fullName: 'Actual goalkeeper',
              birthDate: new Date('2000-01-01'),
              nationalityCode: 'ENG',
              positionCode: 'GK',
            },
          });
          const registration = await fixture.database.client.playerRegistration.create({
            data: {
              seasonId: season.seasonId,
              clubId: club.clubId,
              playerId: player.id,
            },
          });
          const retained = await fixture.database.client.registrationVersion.findUniqueOrThrow({
            where: { id: club.registrationVersionId },
          });
          const version = await fixture.database.client.registrationVersion.create({
            data: {
              ...retained,
              officialSnapshot: { basis: { decisionRegulationVersionId: season.regulationId } },
              id: randomUUID(),
              caseId: registration.id,
              versionNumber: 1,
              shirtNumber: 2,
            },
          });
          await fixture.database.client.playerRegistration.update({
            where: { id: registration.id },
            data: { currentValidatedVersionId: version.id },
          });
          const others = await fixture.database.client.appearance.findMany({
            where: { reportVersionId: correction.data.id, playerId: { not: club.playerId } },
            select: {
              id: true,
              playerId: true,
              clubId: true,
              registrationVersionId: true,
              matchPositionCode: true,
            },
          });
          rosterEdit = [
            ...others,
            {
              playerId: player.id,
              registrationVersionId: version.id,
              clubId: club.clubId,
              matchPositionCode: 'GK',
            },
          ];
          cardPlayer = player.id;
        }
        if (officialRemoval) {
          // Clearing/changing the catalog cannot strand an omitted card on the draft.
          await expect(
            reports.save(
              manager,
              correction.data.id,
              {
                expectedRevision: '1',
                expectedCaseRevision: '2',
                content: { goals: [], actualKickoff: '2026-07-10T10:00:00Z' },
              },
              randomUUID(),
            ),
          ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
        }
        await reports.save(
          manager,
          correction.data.id,
          {
            expectedRevision: '1',
            expectedCaseRevision: '2',
            content: {
              originalReportReference: 'Corrected signed original reference',
              signatureCrossChecked: true,
              ...(officialRemoval
                ? {
                    enteredHomeScore: 0,
                    enteredAwayScore: 0,
                    goals: [],
                    appearances: rosterEdit,
                    cards: [
                      {
                        appearancePlayerId: cardPlayer!,
                        cardTypeId: season.cardType,
                        mainMinute: 12,
                        addedMinute: 0,
                      },
                    ],
                  }
                : {}),
            },
          },
          randomUUID(),
        );
        if (officialRemoval) {
          expect(
            await fixture.database.client.appearance.count({
              where: { reportVersionId: report.versionId, playerId: season.clubs[0].playerId },
            }),
          ).toBe(1);
          expect(
            await fixture.database.client.cardEvent.count({
              where: { reportVersionId: correction.data.id, appearance: { playerId: cardPlayer } },
            }),
          ).toBe(1);
        }
        let candidate = await reports.validate(manager, correction.data.id, {
          expectedRevision: '2',
        });
        await reports.submit(manager, correction.data.id, {
          expectedRevision: '2',
          expectedCaseRevision: '3',
          expectedMatchRevision: '2',
          reviewedContentDigest: candidate.contentDigest,
          reviewedBasisDigest: candidate.basisDigest,
        });
        candidate = await reports.validate(manager, correction.data.id, { expectedRevision: '3' });
        await fixture.database.client.seasonRoleAssignment.create({
          data: {
            accountId: fixture.staff.seasonManagerB,
            seasonId: season.seasonId,
            roleCode: 'SEASON_MANAGER',
            grantedBy: fixture.staff.admin,
            grantedAt: await fixture.database.now(),
          },
        });
        const independent = {
          ...manager,
          principal: { kind: 'session' as const, accountId: fixture.staff.seasonManagerB },
        };
        const intent = {
          expectedRevision: '3',
          expectedCaseRevision: '4',
          expectedMatchRevision: '2',
          submittedVersionId: correction.data.id,
          baseOfficialReportVersionId: report.versionId,
          reviewedContentDigest: candidate.contentDigest,
          reviewedBasisDigest: candidate.basisDigest,
        };
        const key = randomUUID();
        try {
          await pool.query(`DROP TRIGGER IF EXISTS test_reject_correction_audit ON audit_record; DROP FUNCTION IF EXISTS test_reject_correction_audit();
CREATE FUNCTION test_reject_correction_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action_code='OFFICIAL_RESULT_CORRECTED' THEN RAISE EXCEPTION 'Injected correction audit failure'; END IF; RETURN NEW; END; $$;
CREATE TRIGGER test_reject_correction_audit BEFORE INSERT ON audit_record FOR EACH ROW EXECUTE FUNCTION test_reject_correction_audit()`);
          await expect(
            decisions.approveCorrection(independent, correction.data.id, intent, key),
          ).rejects.toThrow('Injected correction audit failure');
          expect(
            await fixture.database.client.match.findUnique({ where: { id: report.matchId } }),
          ).toMatchObject({ officialReportVersionId: report.versionId });
          expect(
            await fixture.database.client.season.findUnique({ where: { id: season.seasonId } }),
          ).toMatchObject({ statisticsRevision: 1n, resultReviewRevision: 3n });
          expect(
            await fixture.database.client.seasonSummaryCase.findUnique({
              where: { id: summaryCase.id },
            }),
          ).toMatchObject({ needsEligibilityReview: false, needsReconfirmation: false });
          expect(
            await fixture.database.client.seasonSummaryEligibilityHold.findUnique({
              where: {
                summaryCaseId_reviewCaseId: {
                  summaryCaseId: summaryCase.id,
                  reviewCaseId: cause.id,
                },
              },
            }),
          ).toMatchObject({ releasedByReviewVersionId: created.data.id });
        } finally {
          await pool.query(
            'DROP TRIGGER IF EXISTS test_reject_correction_audit ON audit_record; DROP FUNCTION IF EXISTS test_reject_correction_audit()',
          );
        }
        const approved = await decisions.approveCorrection(
          independent,
          correction.data.id,
          intent,
          key,
        );
        expect(
          await decisions.approveCorrection(independent, correction.data.id, intent, key),
        ).toEqual(approved);
        expect(
          await fixture.database.client.season.findUnique({ where: { id: season.seasonId } }),
        ).toMatchObject({ statisticsRevision: 2n, resultReviewRevision: 4n });
        expect(
          await fixture.database.client.seasonSummaryCase.findUnique({
            where: { id: summaryCase.id },
          }),
        ).toMatchObject({
          currentConfirmedVersionId: summary.id,
          needsEligibilityReview: true,
          needsReconfirmation: true,
        });
        expect(
          await fixture.database.client.seasonSummaryEligibilityHold.findUnique({
            where: {
              summaryCaseId_reviewCaseId: { summaryCaseId: summaryCase.id, reviewCaseId: cause.id },
            },
          }),
        ).toMatchObject({ releasedAt: null, releasedByReviewVersionId: null });
        expect(
          await fixture.database.client.resultEligibilityReviewCase.findUnique({
            where: { id: cause.id },
          }),
        ).toMatchObject({
          affectedReportVersionId: report.versionId,
          currentDecisionVersionId: created.data.id,
        });
        expect(
          await fixture.database.client.seasonSummaryVersion.findUnique({
            where: { id: summary.id },
          }),
        ).toMatchObject({ sourceSnapshot: snapshot, basisStatisticsRevision: 1n });
        const freshBasis = await reviews.inspectCause(scope, cause.id);
        const reassessment = await reviews.create(
          scope,
          cause.id,
          {
            expectedCaseRevision: '5',
            predecessorVersionId: created.data.id,
            assessedReportVersionId: correction.data.id,
            disposition: 'VERIFIED_NO_IMPACT',
            evidence: 'Fresh Registry assessment of the replacement official report',
            rationale:
              'Corrected source facts preserve eligibility and the revised report has no sporting impact',
            reviewedBasisDigest: freshBasis.basisDigest,
          },
          randomUUID(),
        );
        let freshDetail = await reviews.inspect(scope, reassessment.data.id);
        await reviews.submit(scope, reassessment.data.id, {
          expectedRevision: '1',
          expectedCaseRevision: '6',
          reviewedContentDigest: freshDetail.contentDigest,
          reviewedBasisDigest: freshDetail.basisDigest,
        });
        freshDetail = await reviews.inspect(scope, reassessment.data.id);
        await reviews.decide(
          manager,
          reassessment.data.id,
          {
            expectedRevision: '2',
            expectedCaseRevision: '7',
            submittedVersionId: reassessment.data.id,
            disposition: 'VERIFIED_NO_IMPACT',
            reviewedContentDigest: freshDetail.contentDigest,
            reviewedBasisDigest: freshDetail.basisDigest,
          },
          randomUUID(),
        );
        expect(
          await fixture.database.client.seasonSummaryEligibilityHold.findUnique({
            where: {
              summaryCaseId_reviewCaseId: { summaryCaseId: summaryCase.id, reviewCaseId: cause.id },
            },
          }),
        ).toMatchObject({
          releasedByReviewVersionId: reassessment.data.id,
          releasedAt: expect.any(Date),
        });
        expect(
          await fixture.database.client.seasonSummaryCase.findUnique({
            where: { id: summaryCase.id },
          }),
        ).toMatchObject({
          currentConfirmedVersionId: summary.id,
          needsEligibilityReview: false,
          needsReconfirmation: true,
        });
        expect(
          await fixture.database.client.season.findUnique({ where: { id: season.seasonId } }),
        ).toMatchObject({ statisticsRevision: 2n, resultReviewRevision: 6n });
        expect(
          await fixture.database.client.auditRecord.count({
            where: { objectId: cause.id, actionCode: 'SUMMARY_ELIGIBILITY_HOLD_OPENED' },
          }),
        ).toBe(2);
        expect(
          await fixture.database.client.auditRecord.count({
            where: { objectId: cause.id, actionCode: 'SUMMARY_ELIGIBILITY_HOLD_RELEASED' },
          }),
        ).toBe(2);
      }
    },
  );

  it('discovers undeclared registration impacts and requires a fresh proposal after later Player facts change', async () => {
    const { season, report } = await officialSeason();
    await fixture.database.client.seasonRoleAssignment.createMany({
      data: [
        {
          accountId: fixture.staff.registrationOfficerA,
          seasonId: season.seasonId,
          roleCode: 'REGISTRATION_OFFICER',
          grantedBy: fixture.staff.admin,
          grantedAt: await fixture.database.now(),
        },
        {
          accountId: fixture.staff.seasonManagerA,
          seasonId: season.seasonId,
          roleCode: 'SEASON_MANAGER',
          grantedBy: fixture.staff.admin,
          grantedAt: await fixture.database.now(),
        },
      ],
    });
    const officer = await fixture.authenticate(fixture.staff.registrationOfficerA);
    const manager = await fixture.authenticate(fixture.staff.seasonManagerA);
    const club = season.clubs[0];
    const path = `/player-registrations/${club.registrationId}/corrections`;
    const proposed = await fixture
      .apiRequest(officer, 'post', path, {
        targetVersionId: club.registrationVersionId,
        shirtNumber: 2,
        disposition: 'RETAIN_VALID',
        reason: 'Correct the retained shirt assignment',
        basis: 'Verified registration source',
        affectedReferences: [],
      })
      .expect(201);
    const id = proposed.body.data.correctionVersionId as string;
    const submitted = await fixture
      .apiRequest(officer, 'post', `${path}/${id}/submit`, {
        expectedRevision: proposed.body.data.revision,
      })
      .expect(200);
    expect(
      await fixture.database.client.resultEligibilityReviewCase.count({
        where: { seasonId: season.seasonId },
      }),
    ).toBe(0);
    await fixture
      .apiRequest(
        manager,
        'post',
        `${path}/${id}/approve`,
        {
          expectedRevision: submitted.body.data.revision,
          targetVersionId: club.registrationVersionId,
          disposition: 'RETAIN_VALID',
          reason: 'Independently verified corrected registration',
        },
        randomUUID(),
      )
      .expect(200);
    expect(
      await fixture.database.client.resultEligibilityReviewCase.findMany({
        where: { seasonId: season.seasonId },
      }),
    ).toMatchObject([
      {
        matchId: report.matchId,
        affectedReportVersionId: report.versionId,
        registrationCorrectionVersionId: id,
        playerMasterCorrectionBasisId: null,
      },
    ]);
    expect(
      await fixture.database.client.season.findUnique({ where: { id: season.seasonId } }),
    ).toMatchObject({ statisticsRevision: 1n, resultReviewRevision: 1n });
    expect(
      await fixture.database.client.match.findUnique({ where: { id: report.matchId } }),
    ).toMatchObject({ officialReportVersionId: report.versionId });
    await fixture.database.client.seasonRoleAssignment.create({
      data: {
        accountId: fixture.staff.registrationOfficerA,
        seasonId: season.seasonId,
        roleCode: 'RESULTS_OFFICER',
        grantedBy: fixture.staff.admin,
        grantedAt: await fixture.database.now(),
      },
    });
    const scope = {
      principal: { kind: 'session' as const, accountId: fixture.staff.registrationOfficerA },
      locks: [{ kind: 'season' as const, key: season.seasonId, mode: 'exclusive' as const }],
      authority: async () => {},
    };
    const reviews = fixture.app.get(EligibilityReviewsService);
    const cause = await fixture.database.client.resultEligibilityReviewCase.findFirstOrThrow({
      where: { registrationCorrectionVersionId: id },
    });
    const basis = await reviews.inspectCause(scope, cause.id);
    const created = await reviews.create(
      scope,
      cause.id,
      {
        expectedCaseRevision: '1',
        assessedReportVersionId: report.versionId,
        disposition: 'UNRESOLVED_OUT_OF_SCOPE',
        evidence: 'Corrected registration is retained for investigation',
        rationale: 'Source shirt assignment requires an independent assessment',
        reviewedBasisDigest: basis.basisDigest,
      },
      randomUUID(),
    );
    const master = await fixture.authenticate(fixture.staff.playerMasterGrantee);
    await fixture
      .apiRequest(master, 'patch', `/players/${club.playerId}`, {
        expectedRevision: '1',
        birthDate: '1999-01-01',
        correctionReason: 'Correct a later discovered birth record',
        correctionBasis: 'Verified registry document',
      })
      .expect(200);
    const changed = await reviews.inspect(scope, created.data.id);
    await expect(
      reviews.submit(scope, created.data.id, {
        expectedRevision: '1',
        expectedCaseRevision: changed.caseRevision,
        reviewedContentDigest: changed.contentDigest,
        reviewedBasisDigest: changed.basisDigest,
      }),
    ).rejects.toMatchObject({ code: 'BASIS_CHANGED' });
    expect(
      await fixture.database.client.resultEligibilityReviewVersion.findUniqueOrThrow({
        where: { id: created.data.id },
      }),
    ).toMatchObject({ state: 'DRAFT', revision: 1n });
    await reviews.reviseDraft(scope, created.data.id, {
      expectedRevision: '1',
      expectedCaseRevision: changed.caseRevision,
      reviewedContentDigest: changed.contentDigest,
      assessedReportVersionId: report.versionId,
      disposition: 'UNRESOLVED_OUT_OF_SCOPE',
      evidence: 'Fresh corrected registration and Player records were assessed together',
      rationale: 'The corrected source shirt still requires investigation',
      reviewedBasisDigest: changed.basisDigest,
    });
    const refreshed = await reviews.inspect(scope, created.data.id);
    expect(refreshed.version).toMatchObject({
      revision: 2n,
      state: 'DRAFT',
      preparedBy: fixture.staff.registrationOfficerA,
    });
    await reviews.submit(scope, created.data.id, {
      expectedRevision: '2',
      expectedCaseRevision: refreshed.caseRevision,
      reviewedContentDigest: refreshed.contentDigest,
      reviewedBasisDigest: refreshed.basisDigest,
    });
    const pending = await reviews.inspect(scope, created.data.id);
    await reviews.decide(
      { ...scope, principal: { kind: 'session', accountId: fixture.staff.seasonManagerA } },
      created.data.id,
      {
        expectedRevision: '3',
        expectedCaseRevision: pending.caseRevision,
        submittedVersionId: created.data.id,
        disposition: 'UNRESOLVED_OUT_OF_SCOPE',
        reviewedContentDigest: pending.contentDigest,
        reviewedBasisDigest: pending.basisDigest,
      },
      randomUUID(),
    );
    expect(
      await fixture.database.client.resultEligibilityReviewVersion.findUniqueOrThrow({
        where: { id: created.data.id },
      }),
    ).toMatchObject({ state: 'APPROVED', disposition: 'UNRESOLVED_OUT_OF_SCOPE' });
    expect(
      await fixture.database.client.resultEligibilityReviewCase.count({
        where: { seasonId: season.seasonId },
      }),
    ).toBe(2);
  });
});
