const report = ['matchId', 'reportVersionId', 'revision', 'state'] as const;
const actual = ['revision', 'state', 'actualKickoff', 'actualEnd', 'reportVersionId'] as const;
const proposal = ['matchId', 'versionId', 'revision', 'state'] as const;

/** Bounded action-specific summaries. Evidence, raw content and snapshots stay private. */
export const resultsAuditPolicies = {
  MATCH_REPORT_DRAFT_CREATED: report,
  MATCH_REPORT_DRAFT_SAVED: report,
  MATCH_ACTUAL_STARTED: actual,
  MATCH_ACTUAL_ENDED: actual,
  MATCH_ACTUAL_COMPLETED: actual,
  MATCH_ACTUAL_TIMES_CORRECTED: actual,
  OFFICIAL_RESULT_CONFIRMED: [...report, 'statisticsRevision'],
  OFFICIAL_RESULT_CORRECTION_CREATED: [...report, 'baseOfficialReportVersionId'],
  OFFICIAL_RESULT_CORRECTION_SUCCESSOR_CREATED: [
    ...report,
    'baseOfficialReportVersionId',
    'predecessorVersionId',
  ],
  OFFICIAL_RESULT_CORRECTED: [...report, 'baseOfficialReportVersionId', 'statisticsRevision'],
  MATCH_PROGRESSION_CORRECTION_CREATED: proposal,
  MATCH_PROGRESSION_CORRECTION_SUCCESSOR_CREATED: [...proposal, 'predecessorVersionId'],
  MATCH_PROGRESSION_CORRECTION_APPROVED: [...proposal, 'reportVersionId'],
  RESULT_ELIGIBILITY_REVIEW_CREATED: [...proposal, 'reviewCaseId'],
  RESULT_ELIGIBILITY_REVIEW_DECIDED: [
    ...proposal,
    'reviewCaseId',
    'disposition',
    'resultReviewRevision',
  ],
} as const;

export function validateResultsAudit(
  action: string,
  after: Record<string, unknown>,
  seasonId?: string,
  complete = true,
) {
  if (!Object.hasOwn(resultsAuditPolicies, action)) return;
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const required = resultsAuditPolicies[action as keyof typeof resultsAuditPolicies];
  if (
    !seasonId ||
    !uuid.test(seasonId) ||
    (complete && required.some((field) => !Object.hasOwn(after, field))) ||
    ('revision' in after &&
      (typeof after.revision !== 'string' || !/^[1-9][0-9]*$/.test(after.revision))) ||
    ('state' in after &&
      (typeof after.state !== 'string' ||
        ![
          'DRAFT',
          'PENDING',
          'CONFIRMED',
          'RETURNED',
          'REJECTED',
          'WITHDRAWN',
          'APPROVED',
          'NOT_STARTED',
          'IN_PROGRESS',
          'ENDED',
          'POSTPONED',
        ].includes(after.state)))
  )
    throw new Error('Results audit requires typed seasonal state and revision.');
  for (const [key, value] of Object.entries(after)) {
    if (key.endsWith('Id') && (typeof value !== 'string' || !uuid.test(value)))
      throw new Error('Invalid Results audit reference.');
    if (key.endsWith('Revision') && (typeof value !== 'string' || !/^(0|[1-9][0-9]*)$/.test(value)))
      throw new Error('Invalid Results audit source revision.');
    if (
      (key === 'actualKickoff' || key === 'actualEnd') &&
      value !== null &&
      (typeof value !== 'string' || !Number.isFinite(Date.parse(value)))
    )
      throw new Error('Invalid Results audit instant.');
    if (
      key === 'disposition' &&
      !['VERIFIED_NO_IMPACT', 'UC19_REQUIRED', 'UNRESOLVED_OUT_OF_SCOPE'].includes(String(value))
    )
      throw new Error('Invalid Results audit disposition.');
  }
}
