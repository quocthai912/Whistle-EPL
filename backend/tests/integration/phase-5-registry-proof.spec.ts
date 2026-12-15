import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { setupPhase3HttpFixture } from './phase-3-fixtures';
import { phase3Workflows } from '../fixtures/phase-3-workflows';
import { createPhase5SchemaSeason, phase5ReportFixtures } from '../fixtures/phase-5-schema';
import { MatchReportsService } from '../../src/match-results/match-reports.service';
import { ResultDecisionsService } from '../../src/match-results/result-decisions.service';
import { EligibilityReviewsService } from '../../src/match-results/eligibility-reviews.service';

describe('Registry-produced homegrown proof consumed by Results', () => {
  const fixture = setupPhase3HttpFixture('2026-08-10T00:00:00.000Z');
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  afterAll(async () => {
    await pool.end();
  });
  it.each(['unchanged', 'scoring-only', 'homegrown-change'] as const)(
    'submits a report and resolves a no-impact review using ordinary Registry confirmation snapshots (%s)',
    async (change) => {
      const client = await pool.connect();
      try {
        const season = await createPhase5SchemaSeason(
          client,
          fixture.staff.registrationOfficerA,
          fixture.staff.seasonManagerA,
          randomUUID().slice(0, 8).toUpperCase(),
          {
            registrationWindow: {
              opensAt: '2026-08-01T00:00:00Z',
              closesAt: '2026-12-01T00:00:00Z',
            },
          },
        );
        await fixture.database.client.season.update({
          where: { id: season.seasonId },
          data: { currentRegulationVersionId: season.regulationId },
        });
        await fixture.database.client.seasonRoleAssignment.createMany({
          data: [
            {
              seasonId: season.seasonId,
              accountId: fixture.staff.registrationOfficerA,
              roleCode: 'REGISTRATION_OFFICER',
              grantedBy: fixture.staff.admin,
              grantedAt: await fixture.database.now(),
            },
            {
              seasonId: season.seasonId,
              accountId: fixture.staff.registrationOfficerA,
              roleCode: 'RESULTS_OFFICER',
              grantedBy: fixture.staff.admin,
              grantedAt: await fixture.database.now(),
            },
            {
              seasonId: season.seasonId,
              accountId: fixture.staff.seasonManagerA,
              roleCode: 'SEASON_MANAGER',
              grantedBy: fixture.staff.admin,
              grantedAt: await fixture.database.now(),
            },
          ],
        });
        const workflows = phase3Workflows(fixture);
        for (const club of season.clubs) {
          // Controlled approved club/schedule inputs; the registration proof below
          // is produced exclusively through its owning HTTP workflow.
          await fixture.database.client.clubApplicationVersion.update({
            where: { id: club.applicationVersionId },
            data: {
              state: 'APPROVED',
              receivedAt: await fixture.database.now(),
              coachName: 'Fixture coach',
            },
          });
          await fixture.database.client.clubApplication.update({
            where: { id: club.applicationId },
            data: { currentAcceptedVersionId: club.applicationVersionId },
          });
          const player = await workflows.player(randomUUID().slice(0, 8).toUpperCase());
          const registration = await workflows.registration(
            season.seasonId,
            club.clubId,
            player.id,
            {
              shirtNumber: 1,
              nonHomegrownOptIn: false,
              evidenceBranch: 'SEASONS',
              qualifyingValue: 3,
              evidenceSummary: 'Three qualifying training seasons',
              evidenceReference: 'Verified Registry training record',
              affiliatedAssociationBasis: true,
            },
          );
          club.playerId = player.id;
          club.registrationId = registration.caseId;
          club.registrationVersionId = registration.versionId;
          const confirmed = await fixture.database.client.registrationVersion.findUniqueOrThrow({
            where: { id: registration.versionId },
          });
          expect(confirmed).toMatchObject({
            state: 'VALID',
            homegrownFinding: true,
            decisionRegulationVersionId: season.regulationId,
            officialSnapshot: { basis: { decisionRegulationVersionId: season.regulationId } },
          });
          expect(confirmed.officialSnapshot).toHaveProperty(
            'basis.verifiedRegulationVersionId',
            season.regulationId,
          );
        }
        if (change !== 'unchanged') {
          const previous = season.regulationId;
          const next = randomUUID();
          await client.query(
            `INSERT INTO regulation_version SELECT (jsonb_populate_record(NULL::regulation_version,
          to_jsonb(r) || jsonb_build_object('id',$1::text,'version_number',3,'state','DRAFT',
          'submitted_at',NULL,'approved_at',NULL,'decided_at',NULL,'decided_by',NULL,'active_from',NULL,
          'win_points',4,'homegrown_seasons',$3::int))).* FROM regulation_version r WHERE id=$2`,
            [next, previous, change === 'homegrown-change' ? 4 : 3],
          );
          const goal = randomUUID(),
            card = randomUUID();
          await client.query(
            'INSERT INTO goal_type SELECT $1,$2,code,name,is_own_goal,enabled FROM goal_type WHERE id=$3',
            [goal, next, season.goalType],
          );
          await client.query(
            'INSERT INTO card_type SELECT $1,$2,code,name,meaning,enabled FROM card_type WHERE id=$3',
            [card, next, season.cardType],
          );
          await client.query(
            'INSERT INTO ranking_priority(regulation_version_id,position,criterion_code) SELECT $1,position,criterion_code FROM ranking_priority WHERE regulation_version_id=$2',
            [next, previous],
          );
          await client.query(
            "UPDATE regulation_version SET state='SUPERSEDED',active_until='2026-08-15T00:00:00Z' WHERE id=$1",
            [previous],
          );
          await client.query(
            "UPDATE regulation_version SET state='EFFECTIVE',submitted_at='2026-08-10T00:00:00Z',approved_at='2026-08-10T00:00:00Z',decided_at='2026-08-10T00:00:00Z',decided_by=$2,active_from='2026-08-15T00:00:00Z' WHERE id=$1",
            [next, fixture.staff.seasonManagerA],
          );
          await fixture.database.client.season.update({
            where: { id: season.seasonId },
            data: { currentRegulationVersionId: next },
          });
          season.regulationId = next;
          season.goalType = goal;
          season.cardType = card;
        }
        fixture.clock.set(new Date('2026-12-11T23:59:00.000Z'));
        const report = await phase5ReportFixtures(
          client,
          fixture.staff.registrationOfficerA,
          season,
        ).pending(false);
        await fixture.database.client.matchReportCase.update({
          where: { id: report.caseId },
          data: { currentDraftVersionId: report.versionId },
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
        const reports = fixture.app.get(MatchReportsService);
        let assessed = await reports.validate(scope, report.versionId, { expectedRevision: '1' });
        if (change === 'homegrown-change') {
          expect(assessed.findings).toEqual(
            expect.arrayContaining([
              expect.objectContaining({ code: 'REGISTRATION_HOMEGROWN_VERIFICATION' }),
            ]),
          );
          return;
        }
        expect(assessed.findings).toEqual([]);
        await reports.submit(scope, report.versionId, {
          expectedRevision: '1',
          expectedCaseRevision: '1',
          expectedMatchRevision: '2',
          reviewedContentDigest: assessed.contentDigest,
          reviewedBasisDigest: assessed.basisDigest,
        });
        assessed = await reports.validate(manager, report.versionId, { expectedRevision: '2' });
        await fixture.app.get(ResultDecisionsService).confirm(
          manager,
          report.versionId,
          {
            expectedRevision: '2',
            expectedCaseRevision: '2',
            expectedMatchRevision: '2',
            submittedVersionId: report.versionId,
            reviewedContentDigest: assessed.contentDigest,
            reviewedBasisDigest: assessed.basisDigest,
          },
          randomUUID(),
        );
        const summary = await fixture.database.client.seasonSummaryCase.create({
          data: { seasonId: season.seasonId },
        });
        const actor = await fixture.authenticate(fixture.staff.playerMasterGrantee);
        await fixture
          .apiRequest(actor, 'patch', `/players/${season.clubs[0].playerId}`, {
            expectedRevision: '1',
            birthDate: '1999-01-01',
            correctionReason: 'Correct source birth record',
            correctionBasis: 'Verified birth document',
          })
          .expect(200);
        const cause = await fixture.database.client.resultEligibilityReviewCase.findFirstOrThrow({
          where: { seasonId: season.seasonId },
        });
        const reviews = fixture.app.get(EligibilityReviewsService);
        const basis = await reviews.inspectCause(scope, cause.id);
        const proposed = await reviews.create(
          scope,
          cause.id,
          {
            expectedCaseRevision: basis.caseRevision,
            assessedReportVersionId: report.versionId,
            disposition: 'VERIFIED_NO_IMPACT',
            reviewedBasisDigest: basis.basisDigest,
            evidence: 'Registry verification remains applicable at kickoff',
            rationale: 'The corrected birth date preserves the verified training eligibility',
          },
          randomUUID(),
        );
        let detail = await reviews.inspect(scope, proposed.data.id);
        await reviews.submit(scope, proposed.data.id, {
          expectedRevision: detail.version.revision.toString(),
          expectedCaseRevision: detail.caseRevision,
          reviewedContentDigest: detail.contentDigest,
          reviewedBasisDigest: detail.basisDigest,
        });
        detail = await reviews.inspect(scope, proposed.data.id);
        await reviews.decide(
          manager,
          proposed.data.id,
          {
            expectedRevision: detail.version.revision.toString(),
            expectedCaseRevision: detail.caseRevision,
            submittedVersionId: proposed.data.id,
            disposition: 'VERIFIED_NO_IMPACT',
            reviewedContentDigest: detail.contentDigest,
            reviewedBasisDigest: detail.basisDigest,
          },
          randomUUID(),
        );
        expect(
          await fixture.database.client.seasonSummaryEligibilityHold.findUniqueOrThrow({
            where: {
              summaryCaseId_reviewCaseId: { summaryCaseId: summary.id, reviewCaseId: cause.id },
            },
          }),
        ).toMatchObject({
          releasedByReviewVersionId: proposed.data.id,
          releasedAt: expect.any(Date),
        });
        expect(
          await fixture.database.client.seasonSummaryCase.findUniqueOrThrow({
            where: { id: summary.id },
          }),
        ).toMatchObject({ needsEligibilityReview: false, currentConfirmedVersionId: null });
      } finally {
        client.release();
      }
    },
  );
});
