import { randomUUID } from 'node:crypto';
import type { setupPhase3HttpFixture } from '../integration/phase-3-fixtures';

export async function submitEligibilityReviewHttp(
  f: ReturnType<typeof setupPhase3HttpFixture>,
  caseId: string,
  disposition:
    'VERIFIED_NO_IMPACT' | 'UC19_REQUIRED' | 'UNRESOLVED_OUT_OF_SCOPE' = 'VERIFIED_NO_IMPACT',
) {
  const officer = await f.authenticate(f.staff.registrationOfficerA);
  const manager = await f.authenticate(f.staff.seasonManagerA);
  const cause = (
    await f.apiRequest(officer, 'get', `/result-eligibility-reviews/${caseId}`).expect(200)
  ).body.data;
  const created = await f
    .apiRequest(
      officer,
      'post',
      `/result-eligibility-reviews/${caseId}/versions`,
      {
        expectedCaseRevision: cause.revision,
        assessedReportVersionId: cause.assessedReportVersionId,
        ...(cause.versions[0] ? { predecessorVersionId: cause.versions[0].id } : {}),
        proposedDisposition: disposition,
        evidence: 'Certified kickoff registration evidence',
        rationale: 'Independent assessment of current official sporting facts',
      },
      randomUUID(),
    )
    .expect(201);
  const path = `/result-eligibility-review-versions/${created.body.data.id}`;
  const draft = (await f.apiRequest(officer, 'get', path).expect(200)).body.data;
  const intent = (value: typeof draft) => ({
    expectedRevision: value.revision,
    expectedCaseRevision: value.expectedCaseRevision,
    reviewedContentDigest: value.contentDigest,
    reviewedBasisDigest: value.currentBasisDigest,
  });
  await f.apiRequest(officer, 'post', `${path}/submit`, intent(draft)).expect(200);
  const pending = (await f.apiRequest(manager, 'get', path).expect(200)).body.data;
  return {
    officer,
    manager,
    path,
    pending,
    intent: { ...intent(pending), submittedVersionId: pending.id },
  };
}

export async function replaceOfficialReferenceHttp(
  f: ReturnType<typeof setupPhase3HttpFixture>,
  seasonId: string,
  matchId: string,
  officialId: string,
  beforeApproval?: () => Promise<void>,
) {
  await f.database.client.seasonRoleAssignment.createMany({
    data: [
      {
        accountId: f.staff.seasonManagerB,
        seasonId,
        roleCode: 'SEASON_MANAGER',
        grantedBy: f.staff.admin,
        grantedAt: await f.database.now(),
      },
    ],
    skipDuplicates: true,
  });
  const manager = await f.authenticate(f.staff.seasonManagerA);
  const independent = await f.authenticate(f.staff.seasonManagerB);
  const original = (
    await f.apiRequest(manager, 'get', `/match-report-versions/${officialId}`).expect(200)
  ).body.data;
  const created = await f
    .apiRequest(
      manager,
      'post',
      `/matches/${matchId}/result-corrections`,
      {
        expectedMatchRevision: original.expectedMatchRevision,
        expectedCaseRevision: original.expectedCaseRevision,
        baseOfficialReportVersionId: officialId,
        correctionReason: 'Correct the original report reference without changing sporting totals',
      },
      randomUUID(),
    )
    .expect(201);
  const path = `/result-corrections/${created.body.data.id}`;
  const draft = (await f.apiRequest(manager, 'get', path).expect(200)).body.data;
  await f
    .apiRequest(
      manager,
      'patch',
      path,
      {
        expectedRevision: draft.revision,
        expectedCaseRevision: draft.expectedCaseRevision,
        content: {
          originalReportReference: 'Certified corrected original reference',
          signatureCrossChecked: true,
        },
      },
      randomUUID(),
    )
    .expect(200);
  const saved = (await f.apiRequest(manager, 'get', path).expect(200)).body.data;
  const validate = (
    await f
      .apiRequest(manager, 'post', `${path}/validate`, { expectedRevision: saved.revision })
      .expect(200)
  ).body.data;
  const intent = (value: typeof draft, contentDigest: string, basisDigest: string) => ({
    expectedRevision: value.revision,
    expectedCaseRevision: value.expectedCaseRevision,
    expectedMatchRevision: value.expectedMatchRevision,
    baseOfficialReportVersionId: officialId,
    reviewedContentDigest: contentDigest,
    reviewedBasisDigest: basisDigest,
  });
  await f
    .apiRequest(
      manager,
      'post',
      `${path}/submit`,
      intent(saved, validate.contentDigest, validate.basisDigest),
    )
    .expect(200);
  const pending = (await f.apiRequest(independent, 'get', path).expect(200)).body.data;
  await beforeApproval?.();
  await f
    .apiRequest(
      independent,
      'post',
      `${path}/approve`,
      {
        ...intent(pending, pending.contentDigest, pending.currentBasisDigest),
        submittedVersionId: pending.id,
      },
      randomUUID(),
    )
    .expect(200);
  return pending.id as string;
}
