import type { SessionStore } from '../../shared/http/session-store';
import { HttpFailure, type HttpClient } from '../../shared/http/client';
import { utcInstantToHcmInput } from '../../shared/hcm-time';
export { hcmInputToUtcInstant, utcInstantToHcmInput } from '../../shared/hcm-time';

export type ReportState = 'DRAFT' | 'PENDING' | 'CONFIRMED' | 'RETURNED' | 'WITHDRAWN' | 'REJECTED';
export const reportStateLabels: Record<ReportState, string> = {
  DRAFT: 'Bản nháp',
  PENDING: 'Chờ xác nhận',
  CONFIRMED: 'Đã xác nhận',
  RETURNED: 'Trả lại bổ sung',
  WITHDRAWN: 'Đã rút',
  REJECTED: 'Đã từ chối',
};
export type ProgressionProposalState =
  'DRAFT' | 'PENDING' | 'APPROVED' | 'RETURNED' | 'REJECTED' | 'WITHDRAWN';
export const progressionProposalStateLabels: Record<ProgressionProposalState, string> = {
  DRAFT: 'Bản nháp',
  PENDING: 'Chờ phê duyệt',
  APPROVED: 'Đã phê duyệt',
  RETURNED: 'Trả lại bổ sung',
  REJECTED: 'Đã từ chối',
  WITHDRAWN: 'Đã rút',
};
export const matchStateLabels: Record<ResultMatch['state'], string> = {
  NOT_STARTED: 'Chưa bắt đầu',
  POSTPONED: 'Hoãn',
  IN_PROGRESS: 'Đang thi đấu',
  ENDED: 'Đã kết thúc',
};
export function resultBlockerMessage(code: string): string {
  return (
    (
      {
        SEASON_CLOSED: 'Mùa giải đã đóng; chỉ được xem dữ liệu.',
        PENDING_PROGRESSION_CORRECTION: 'Đang có đề nghị đảo tiến trình chờ xử lý.',
        OFFICIAL_RESULT_EXISTS:
          'Trận đấu đã có kết quả chính thức; không thể đảo tiến trình trước chính thức.',
        BASIS_CHANGED:
          'Kết quả chính thức làm căn cứ đã thay đổi. Tải lại để xem xét bản hiện tại.',
      } as Record<string, string>
    )[code] ?? 'Căn cứ hiện tại chưa cho phép thao tác này. Tải lại để xem xét.'
  );
}

export function normalizeResultReason(value: string): string {
  return value.normalize('NFC').trim().replace(/\r\n?/g, '\n');
}
export function formatResultInstant(value: string | null): string {
  const input = utcInstantToHcmInput(value);
  if (!input) return '—';
  const [date, time] = input.split('T');
  const [year, month, day] = date.split('-');
  return `${day}/${month}/${year} ${time.endsWith('.000') ? time.slice(0, -4) : time}`;
}
export type ReportContent = {
  actualKickoff?: string | null;
  actualEnd?: string | null;
  enteredHomeScore?: number | null;
  enteredAwayScore?: number | null;
  refereeName?: string | null;
  originalReportReference?: string | null;
  signatureCrossChecked?: boolean;
  discrepancyReason?: string | null;
  historicalScheduleRevisionId?: string | null;
  reconciliationRequested?: boolean;
  appearances?: {
    id?: string;
    playerId: string;
    clubId: string;
    registrationVersionId: string;
    matchPositionCode: string;
    shirtNumber?: number;
    recordedName?: string;
  }[];
  goals?: {
    clientKey?: string;
    id?: string;
    appearancePlayerId: string;
    goalTypeId: string;
    mainMinute: number;
    addedMinute: number;
  }[];
  cards?: {
    clientKey?: string;
    id?: string;
    appearancePlayerId: string;
    cardTypeId: string;
    mainMinute: number;
    addedMinute: number;
  }[];
};
export type SavedReport = ReportContent & {
  id: string;
  revision: string;
  expectedCaseRevision: string;
  state: ReportState;
};
export type ResultAction =
  | 'CREATE_REPORT'
  | 'CREATE_CORRECTION'
  | 'CREATE_CORRECTION_SUCCESSOR'
  | 'CREATE_PROGRESSION_CORRECTION'
  | 'REVIEW_BASELINE'
  | 'SAVE'
  | 'VALIDATE'
  | 'CONFIRM'
  | 'APPROVE'
  | 'SUBMIT'
  | 'WITHDRAW'
  | 'RETURN'
  | 'REJECT'
  | 'START'
  | 'END'
  | 'RECORD_COMPLETED'
  | 'CORRECT_TIMES';
export type ResultMatch = {
  id: string;
  revision: string;
  state: 'NOT_STARTED' | 'POSTPONED' | 'IN_PROGRESS' | 'ENDED';
  actualKickoff: string | null;
  actualEnd: string | null;
  currentScheduleRevisionId: string | null;
  roundNumber: number;
  homeClub: NamedClub;
  awayClub: NamedClub;
  schedule: {
    id: string;
    scheduledAt: string | null;
    allocationState: string;
    stadium: { id: string; code: string; name: string } | null;
  } | null;
};
export type ReportChoices = {
  players: {
    playerId: string;
    clubId: string;
    registrationVersionId: string;
    name: string;
    code: string;
    shirtNumber: number;
  }[];
  goalTypes: { id: string; code: string; name: string; enabled: boolean }[];
  cardTypes: { id: string; code: string; name: string; enabled: boolean }[];
  positions: { code: string; name: string }[];
  schedules?: {
    id: string;
    number: number;
    scheduledAt: string | null;
    createdAt: string;
    allocationState: string;
    stadiumName: string | null;
  }[];
};
export type ReportBaseline = {
  id: string;
  versionNumber: number;
  state: ReportState;
  actualKickoff: string | null;
  actualEnd: string | null;
  enteredHomeScore: number | null;
  enteredAwayScore: number | null;
  refereeName: string | null;
  originalReportReference: string | null;
  appearancesCount: number;
  goalsCount: number;
  cardsCount: number;
  appearances?: {
    playerId: string;
    clubId: string;
    shirtNumber: number;
    matchPositionCode: string;
    recordedName: string;
  }[];
  goals?: {
    playerId: string | null;
    playerName: string;
    goalTypeName: string;
    isOwnGoal: boolean;
    mainMinute: number;
    addedMinute: number;
  }[];
  cards?: {
    playerId: string | null;
    playerName: string;
    cardTypeName: string;
    mainMinute: number;
    addedMinute: number;
  }[];
  discrepancyReason: string | null;
};
export type ScheduleRevisionSummary = {
  id: string;
  number: number;
  origin: 'INITIAL' | 'CHANGE' | 'RECONCILIATION';
  scheduledAt: string | null;
  allocationState: string;
  stadiumName: string | null;
  createdAt: string;
  decidedAt: string | null;
};
export type ScheduleReconciliationReview = {
  status: 'REQUESTED' | 'RECONCILED';
  historicalScheduleRevisionId: string | null;
  historicalSchedule: ScheduleRevisionSummary | null;
  erroneousScheduleRevisionId: string | null;
  erroneousSchedule: ScheduleRevisionSummary | null;
  noPlayEvidenceSummary: string | null;
  noPlayEvidenceReference: string | null;
  noPlayEvidenceCheckedAt: string | null;
  discrepancyReason: string | null;
  reconciliationId: string | null;
  reconciledAt: string | null;
  authorizingReportVersionId: string | null;
  authorizingReportVersionNumber: number | null;
  consequence: string;
};
export type ReportDetail = SavedReport & {
  caseId: string;
  matchId: string;
  seasonId: string;
  expectedMatchRevision: string;
  versionNumber: number;
  predecessorVersionId: string | null;
  baseOfficialReportVersionId: string | null;
  correctionReason: string | null;
  baseline?: ReportBaseline | null;
  progressionReturn?: { correctionVersionId: string; returnedAt: string } | null;
  historicalSnapshot?: Record<string, unknown> | null;
  match: ResultMatch;
  officialVersionId: string | null;
  pendingVersionId: string | null;
  contentDigest: string;
  currentBasisDigest: string;
  derivedHomeScore: number;
  derivedAwayScore: number;
  allowedActions: ResultAction[];
  blockedReasons: string[];
  contributors: { id: string; fullName: string; personnelCode: string }[];
  signatureCheckedBy: string | null;
  signatureCheckedAt: string | null;
  signatureChecker?: { fullName: string; personnelCode: string } | null;
  choices: ReportChoices;
  scheduleBasis?: {
    reviewedScheduleRevisionId: string;
    discrepancyReason: string | null;
    historicalScheduleRevisionId: string | null;
    reconciliationRequested: boolean;
  } | null;
  reconciliationReview?: ScheduleReconciliationReview | null;
  submittedAt?: string | null;
  decisionReason?: string | null;
  decidedBy?: string | null;
};
export type ReportSummary = {
  match: ResultMatch;
  reportCase: { id: string; revision: string; currentDraftVersionId: string | null } | null;
  progressionCorrection?: {
    caseId: string;
    revision: string;
    currentDraftVersionId: string | null;
    pendingVersionId: string | null;
    latestVersionId: string | null;
    latestState: ProgressionProposalState | null;
  } | null;
  pendingVersionId: string | null;
  officialVersionId: string | null;
  officialScore?: { home: number | null; away: number | null } | null;
  allowedActions: ResultAction[];
  blockedReasons: string[];
};
export type ProgressionCorrectionAction =
  'SAVE' | 'SUBMIT' | 'WITHDRAW' | 'APPROVE' | 'RETURN' | 'REJECT' | 'CREATE_SUCCESSOR';
export type ProgressionCorrectionRow = {
  id: string;
  caseId: string;
  matchId: string;
  versionNumber: number;
  revision: string;
  state: ProgressionProposalState;
  predecessorVersionId: string | null;
  beforeState: ResultMatch['state'];
  beforeKickoff: string | null;
  beforeEnd: string | null;
  proposedState: 'NOT_STARTED' | 'IN_PROGRESS';
  proposedKickoff: string | null;
  proposedEnd: string | null;
  correctionReason: string | null;
  supportingBasis: string | null;
  reviewedScheduleRevisionId: string;
  reviewedReportVersionId: string | null;
  preparedBy: string;
  submittedAt: string | null;
  decidedAt: string | null;
  decidedBy: string | null;
  decisionReason: string | null;
};
export type ProgressionCorrectionDetail = ProgressionCorrectionRow & {
  seasonId: string;
  expectedCaseRevision: string;
  expectedMatchRevision: string;
  proposalExpectedMatchRevision: string;
  reviewedReport: {
    id: string;
    versionNumber: number;
    state: ReportState;
    enteredHomeScore: number | null;
    enteredAwayScore: number | null;
  } | null;
  currentPendingReport: {
    id: string;
    versionNumber: number;
    state: ReportState;
    enteredHomeScore: number | null;
    enteredAwayScore: number | null;
  } | null;
  contributors: { id: string; fullName: string; personnelCode: string }[];
  match: ResultMatch;
  contentDigest: string;
  currentBasisDigest: string;
  allowedActions: ProgressionCorrectionAction[];
  blockedReasons: string[];
};
export type ReportFinding = {
  findingId: string;
  category: string;
  severity: 'BLOCKING';
  field: string;
  code: string;
  message: string;
  entityId?: string;
  playerId?: string;
};
export type ReportValidation = {
  versionId: string;
  validatedRevision: string;
  contentDigest: string;
  basisDigest: string;
  totalFindings: number;
  blockingCount: number;
  countsByCategory: Record<string, number>;
  countsBySeverity: Record<string, number>;
  findings: ReportFinding[];
};
export type ResultAcknowledgement = { id: string; revision: string; relatedId?: string };
export function assertResultAcknowledgement(
  value: ResultAcknowledgement,
  id: string,
  previousRevision: string,
  relatedId?: string,
): void {
  if (
    !value ||
    value.id !== id ||
    !/^[1-9][0-9]*$/.test(value.revision) ||
    BigInt(value.revision) <= BigInt(previousRevision) ||
    (relatedId !== undefined && value.relatedId !== relatedId)
  )
    throw new HttpFailure(0, 'INVALID_RESPONSE', undefined, true);
}
export type ReportSave = {
  expectedRevision: string;
  expectedCaseRevision: string;
  reviewedScheduleRevisionId?: string;
  content: ReportContent;
};
export type ReportReview = {
  expectedRevision: string;
  expectedCaseRevision: string;
  expectedMatchRevision: string;
  reviewedContentDigest: string;
  reviewedBasisDigest: string;
};
export type ReportProcessing = {
  expectedRevision: string;
  expectedCaseRevision: string;
  submittedVersionId: string;
  reason: string;
};
export type ResultPage = { page?: number; pageSize?: number };
export type ResultSeason = {
  id: string;
  code: string;
  name: string;
  state: 'OPEN' | 'CLOSED';
  capabilities: { canRead: boolean; canPrepare: boolean; canDecide: boolean };
};
export type NamedClub = { id: string; abbreviation: string; name: string };
export type ResultMatchRow = Omit<ResultMatch, 'currentScheduleRevisionId'> & {
  roundNumber: number;
  homeClub: NamedClub;
  awayClub: NamedClub;
  resultState: 'NONE' | 'UNOFFICIAL' | 'OFFICIAL';
  pendingVersionId?: string | null;
  officialVersionId: string | null;
  officialScore: { home: number; away: number } | null;
  schedule: {
    id: string;
    scheduledAt: string | null;
    allocationState: string;
    stadium: { id: string; code: string; name: string } | null;
  } | null;
};
export type ResultHistory = {
  id: string;
  occurredAt: string;
  actionCode: string;
  actorName: string | null;
  actorId: string | null;
  objectKind: string;
  objectId: string;
  reason: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
};
export type StatisticsClub = { id: string; code: string; name: string; abbreviation: string };
export type OfficialStatistics = {
  freshness: 'CURRENT';
  statisticsRevision: string;
  currentOfficialReportVersionIds: string[];
  completeRegularSeason: boolean;
  clubRows: {
    clubId: string;
    club: StatisticsClub;
    rank: number;
    played: number;
    wins: number;
    draws: number;
    losses: number;
    goalsFor: number;
    goalsAgainst: number;
    goalDifference: number;
    points: string;
  }[];
  playerRows: {
    playerId: string;
    player: { id: string; code: string; fullName: string };
    goals: number;
    cleanSheets: number;
    clubContributions: {
      clubId: string;
      club: StatisticsClub;
      goals: number;
      cleanSheets: number;
    }[];
  }[];
  standingGroups: { rank: number; clubIds: string[] }[];
  consequentialTieGroups: string[][];
  positiveScoringLeaders: string[];
  positiveCleanSheetLeaders: string[];
  leadersTruncated: boolean;
};

/** Typed Results transport reuses current-session, integrity and uncertain-outcome handling. */
export class ResultsClient {
  constructor(private readonly http: HttpClient) {}
  seasons(query: ResultPage & { search?: string; state?: 'OPEN' | 'CLOSED' } = {}) {
    return this.http.request<ResultSeason[]>(`/results-seasons${queryString(query)}`);
  }
  matches(
    seasonId: string,
    query: ResultPage & {
      roundNumber?: number;
      clubId?: string;
      matchState?: ResultMatch['state'];
      resultState?: ResultMatchRow['resultState'];
      search?: string;
    } = {},
  ) {
    return this.http.request<ResultMatchRow[]>(
      `/seasons/${resultId(seasonId)}/result-matches${queryString(query)}`,
    );
  }
  summary(matchId: string) {
    return this.http.request<ReportSummary>(`/matches/${resultId(matchId)}/report`);
  }
  detail(versionId: string) {
    return this.http.request<ReportDetail>(`/match-report-versions/${resultId(versionId)}`);
  }
  versions(matchId: string, query: ResultPage & { state?: ReportState } = {}) {
    return this.http.request<
      Pick<
        ReportDetail,
        | 'id'
        | 'caseId'
        | 'versionNumber'
        | 'revision'
        | 'state'
        | 'predecessorVersionId'
        | 'baseOfficialReportVersionId'
      >[]
    >(`/matches/${resultId(matchId)}/report-versions${queryString(query)}`);
  }
  history(matchId: string, query: ResultPage & { action?: string } = {}) {
    return this.http.request<ResultHistory[]>(
      `/matches/${resultId(matchId)}/result-history${queryString(query)}`,
    );
  }
  create(
    matchId: string,
    body: {
      expectedMatchRevision: string;
      expectedCaseRevision?: string;
      predecessorVersionId?: string;
    },
    key: string,
  ) {
    return this.http.request<ResultAcknowledgement>(
      `/matches/${resultId(matchId)}/report-versions`,
      { method: 'POST', body, requestKey: key },
    );
  }
  save(versionId: string, body: ReportSave, key: string) {
    return this.http.request<ResultAcknowledgement>(
      `/match-report-versions/${resultId(versionId)}`,
      { method: 'PATCH', body, requestKey: key },
    );
  }
  validate(
    versionId: string,
    body: ResultPage & {
      expectedRevision: string;
      category?: string;
      severity?: 'BLOCKING';
      reviewedContentDigest?: string;
      reviewedBasisDigest?: string;
    },
  ) {
    return this.http.request<ReportValidation>(
      `/match-report-versions/${resultId(versionId)}/validate`,
      { method: 'POST', body },
    );
  }
  submit(versionId: string, body: ReportReview) {
    return this.http.request<ResultAcknowledgement>(
      `/match-report-versions/${resultId(versionId)}/submit`,
      { method: 'POST', body },
    );
  }
  confirm(versionId: string, body: ReportReview & { submittedVersionId: string }, key: string) {
    return this.http.request<ResultAcknowledgement>(
      `/match-report-versions/${resultId(versionId)}/confirm`,
      { method: 'POST', body, requestKey: key },
    );
  }
  process(versionId: string, action: 'return' | 'reject' | 'withdraw', body: ReportProcessing) {
    return this.http.request<ResultAcknowledgement>(
      `/match-report-versions/${resultId(versionId)}/${action}`,
      { method: 'POST', body },
    );
  }
  createCorrection(
    matchId: string,
    body: {
      expectedMatchRevision: string;
      expectedCaseRevision: string;
      baseOfficialReportVersionId: string;
      correctionReason: string;
    },
    key: string,
  ) {
    return this.http.request<ResultAcknowledgement>(
      `/matches/${resultId(matchId)}/result-corrections`,
      { method: 'POST', body, requestKey: key },
    );
  }
  correctionDetail(requestId: string) {
    return this.http.request<ReportDetail>(`/result-corrections/${resultId(requestId)}`);
  }
  saveCorrection(requestId: string, body: ReportSave, key: string) {
    return this.http.request<ResultAcknowledgement>(`/result-corrections/${resultId(requestId)}`, {
      method: 'PATCH',
      body,
      requestKey: key,
    });
  }
  createCorrectionSuccessor(
    requestId: string,
    body: {
      expectedCaseRevision: string;
      predecessorVersionId: string;
      baseOfficialReportVersionId: string;
      correctionReason: string;
    },
    key: string,
  ) {
    return this.http.request<ResultAcknowledgement>(
      `/result-corrections/${resultId(requestId)}/versions`,
      { method: 'POST', body, requestKey: key },
    );
  }
  validateCorrection(
    requestId: string,
    body: ResultPage & {
      expectedRevision: string;
      category?: string;
      severity?: 'BLOCKING';
      reviewedContentDigest?: string;
      reviewedBasisDigest?: string;
    },
  ) {
    return this.http.request<ReportValidation>(
      `/result-corrections/${resultId(requestId)}/validate`,
      { method: 'POST', body },
    );
  }
  submitCorrection(
    requestId: string,
    body: ReportReview & { baseOfficialReportVersionId: string },
  ) {
    return this.http.request<ResultAcknowledgement>(
      `/result-corrections/${resultId(requestId)}/submit`,
      { method: 'POST', body },
    );
  }
  reviewCorrectionBaseline(
    requestId: string,
    body: ReportReview & { baseOfficialReportVersionId: string; correctionReason: string },
  ) {
    return this.http.request<ResultAcknowledgement>(
      `/result-corrections/${resultId(requestId)}/review-baseline`,
      { method: 'POST', body },
    );
  }
  approveCorrection(
    requestId: string,
    body: ReportReview & { submittedVersionId: string; baseOfficialReportVersionId: string },
    key: string,
  ) {
    return this.http.request<ResultAcknowledgement>(
      `/result-corrections/${resultId(requestId)}/approve`,
      { method: 'POST', body, requestKey: key },
    );
  }
  processCorrection(
    requestId: string,
    action: 'return' | 'reject' | 'withdraw',
    body: ReportProcessing,
  ) {
    return this.http.request<ResultAcknowledgement>(
      `/result-corrections/${resultId(requestId)}/${action}`,
      { method: 'POST', body },
    );
  }
  progression(
    matchId: string,
    action: 'start' | 'end' | 'record-completed' | 'correct-times',
    body: {
      reportVersionId: string;
      expectedReportRevision: string;
      expectedMatchRevision: string;
      reviewedScheduleRevisionId: string;
      actualKickoff?: string;
      actualEnd?: string;
      discrepancyReason?: string;
      correctionReason?: string;
      supportingBasis?: string;
    },
    key: string,
  ) {
    return this.http.request<ResultAcknowledgement>(
      `/matches/${resultId(matchId)}/progression/${action}`,
      { method: 'POST', body, requestKey: key },
    );
  }
  progressionCorrections(
    matchId: string,
    query: ResultPage & { state?: ProgressionProposalState } = {},
  ) {
    return this.http.request<ProgressionCorrectionRow[]>(
      `/matches/${resultId(matchId)}/progression-corrections${queryString(query)}`,
    );
  }
  createProgressionCorrection(
    matchId: string,
    body: {
      expectedMatchRevision: string;
      reviewedScheduleRevisionId: string;
      reviewedReportVersionId?: string | null;
      proposedState: 'NOT_STARTED' | 'IN_PROGRESS';
      correctionReason: string;
      supportingBasis: string;
    },
    key: string,
  ) {
    return this.http.request<ResultAcknowledgement>(
      `/matches/${resultId(matchId)}/progression-corrections`,
      { method: 'POST', body, requestKey: key },
    );
  }
  progressionCorrectionDetail(versionId: string) {
    return this.http.request<ProgressionCorrectionDetail>(
      `/progression-correction-versions/${resultId(versionId)}`,
    );
  }
  saveProgressionCorrection(
    versionId: string,
    body: {
      expectedRevision: string;
      expectedCaseRevision: string;
      expectedMatchRevision?: string;
      reviewedScheduleRevisionId?: string;
      reviewedReportVersionId?: string | null;
      proposedState?: 'NOT_STARTED' | 'IN_PROGRESS';
      correctionReason?: string;
      supportingBasis?: string;
    },
  ) {
    return this.http.request<ResultAcknowledgement>(
      `/progression-correction-versions/${resultId(versionId)}`,
      { method: 'PATCH', body },
    );
  }
  createProgressionCorrectionSuccessor(
    versionId: string,
    body: {
      expectedCaseRevision: string;
      predecessorVersionId: string;
      expectedMatchRevision: string;
      reviewedScheduleRevisionId: string;
      reviewedReportVersionId?: string | null;
      proposedState: 'NOT_STARTED' | 'IN_PROGRESS';
      correctionReason: string;
      supportingBasis: string;
    },
    key: string,
  ) {
    return this.http.request<ResultAcknowledgement>(
      `/progression-correction-versions/${resultId(versionId)}/versions`,
      { method: 'POST', body, requestKey: key },
    );
  }
  submitProgressionCorrection(versionId: string, body: ReportReview) {
    return this.http.request<ResultAcknowledgement>(
      `/progression-correction-versions/${resultId(versionId)}/submit`,
      { method: 'POST', body },
    );
  }
  approveProgressionCorrection(
    versionId: string,
    body: ReportReview & { submittedVersionId: string },
    key: string,
  ) {
    return this.http.request<ResultAcknowledgement>(
      `/progression-correction-versions/${resultId(versionId)}/approve`,
      { method: 'POST', body, requestKey: key },
    );
  }
  processProgressionCorrection(
    versionId: string,
    action: 'return' | 'reject' | 'withdraw',
    body: ReportProcessing,
  ) {
    return this.http.request<ResultAcknowledgement>(
      `/progression-correction-versions/${resultId(versionId)}/${action}`,
      { method: 'POST', body },
    );
  }
}

/** Traverse all findings against one saved proof; never decide from a partial page. */
export async function validateSavedReport(
  api: ResultsClient,
  detail: ReportDetail,
): Promise<ReportValidation> {
  let result: ReportValidation | undefined;
  const findings: ReportFinding[] = [];
  for (let page = 1; ; page++) {
    const payload = {
      expectedRevision: detail.revision,
      page,
      pageSize: 100,
      ...(result
        ? { reviewedContentDigest: result.contentDigest, reviewedBasisDigest: result.basisDigest }
        : {}),
    };
    const response = (
      await (detail.baseOfficialReportVersionId
        ? api.validateCorrection(detail.id, payload)
        : api.validate(detail.id, payload))
    ).data;
    if (
      response.versionId !== detail.id ||
      response.validatedRevision !== detail.revision ||
      response.contentDigest !== detail.contentDigest ||
      response.basisDigest !== detail.currentBasisDigest ||
      !Number.isSafeInteger(response.totalFindings) ||
      response.totalFindings < 0 ||
      (result &&
        (result.totalFindings !== response.totalFindings ||
          result.blockingCount !== response.blockingCount))
    )
      throw new HttpFailure(409, 'BASIS_CHANGED');
    result ??= response;
    findings.push(...response.findings);
    if (
      findings.length > result.totalFindings ||
      new Set(findings.map((f) => f.findingId)).size !== findings.length
    )
      throw new HttpFailure(409, 'BASIS_CHANGED');
    if (findings.length === result.totalFindings) return { ...result, findings };
    if (response.findings.length !== 100) throw new HttpFailure(409, 'BASIS_CHANGED');
  }
}
function resultId(value: string): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value))
    throw new HttpFailure(400, 'INVALID_INPUT');
  return value.toLowerCase();
}
function queryString(value: Record<string, unknown>): string {
  const query = new URLSearchParams();
  for (const [key, item] of Object.entries(value))
    if (item !== undefined && item !== '') query.set(key, String(item));
  return query.size ? `?${query}` : '';
}
type EditorSnapshot = {
  saved: SavedReport | null;
  candidate: ReportContent | null;
  dirty: boolean;
  locked: boolean;
  needsRefresh: boolean;
  error: string | null;
};
type SaveIntent = {
  key: string;
  versionId: string;
  epoch: number;
  body: ReportSave;
};

/** Session-owned candidate memory for the later report screen. No writes occur on edit. */
export class ReportEditorModel {
  private state: EditorSnapshot = this.empty();
  private epoch: number;
  private intent: SaveIntent | null = null;
  private unknownOutcome = false;
  private readonly acknowledgedRevisions = new Map<string, bigint>();
  private unsubscribe?: () => void;
  constructor(private readonly sessions: SessionStore) {
    this.epoch = sessions.getSnapshot().epoch;
  }
  connect(): void {
    this.unsubscribe?.();
    this.syncSession();
    this.unsubscribe = this.sessions.subscribe(this.syncSession);
  }
  private syncSession = () => {
    if (this.epoch === this.sessions.getSnapshot().epoch) return;
    this.epoch = this.sessions.getSnapshot().epoch;
    this.state = this.empty();
    this.acknowledgedRevisions.clear();
    this.intent = null;
    this.unknownOutcome = false;
  };
  private empty(): EditorSnapshot {
    return {
      saved: null,
      candidate: null,
      dirty: false,
      locked: false,
      needsRefresh: false,
      error: null,
    };
  }
  snapshot(): EditorSnapshot {
    return structuredClone(this.state);
  }
  load(report: SavedReport, epoch: number): void {
    this.reload(report, epoch, false);
  }
  reload(report: SavedReport, epoch: number, discardConfirmed: boolean): boolean {
    const acknowledged = this.acknowledgedRevisions.get(report.id);
    if (
      epoch !== this.epoch ||
      !this.sessions.getSnapshot().session ||
      this.sessions.getSnapshot().session?.changeRequired ||
      this.state.locked ||
      (this.state.dirty && !discardConfirmed) ||
      (acknowledged !== undefined && BigInt(report.revision) < acknowledged)
    )
      return false;
    this.state = {
      saved: structuredClone(report),
      candidate: structuredClone(report),
      dirty: false,
      locked: false,
      needsRefresh: false,
      error: null,
    };
    return true;
  }
  edit(patch: ReportContent): void {
    if (
      !this.state.candidate ||
      this.state.locked ||
      this.state.needsRefresh ||
      this.state.saved?.state !== 'DRAFT'
    )
      return;
    this.state.candidate = { ...this.state.candidate, ...structuredClone(patch) };
    this.state.dirty = true;
    this.state.error = null;
  }
  beginSave(reviewedScheduleRevisionId?: string): SaveIntent | null {
    if (
      !this.state.saved ||
      !this.state.candidate ||
      this.state.locked ||
      this.state.needsRefresh ||
      this.state.saved.state !== 'DRAFT' ||
      !this.state.dirty
    )
      return null;
    this.intent = {
      key: crypto.randomUUID(),
      epoch: this.epoch,
      versionId: this.state.saved.id,
      body: {
        expectedRevision: this.state.saved.revision,
        expectedCaseRevision: this.state.saved.expectedCaseRevision,
        ...(reviewedScheduleRevisionId ? { reviewedScheduleRevisionId } : {}),
        content: reportContent(this.state.candidate),
      },
    };
    this.state.locked = true;
    return structuredClone(this.intent);
  }
  failed(error: string | HttpFailure, epoch: number): void {
    if (epoch !== this.epoch) return;
    this.state.error = typeof error === 'string' ? error : error.code;
    this.state.locked = error instanceof HttpFailure && error.unknownOutcome;
    this.unknownOutcome = this.state.locked;
    this.state.needsRefresh ||= error instanceof HttpFailure && error.status === 409;
    if (!this.state.locked) this.intent = null;
  }
  acknowledge(receipt: ResultAcknowledgement, key: string, epoch: number): boolean {
    if (
      epoch !== this.epoch ||
      !this.intent ||
      this.intent.key !== key ||
      this.intent.versionId !== receipt.id ||
      !/^[1-9][0-9]*$/.test(receipt.revision) ||
      BigInt(receipt.revision) <= BigInt(this.intent.body.expectedRevision)
    )
      return false;
    this.acknowledgedRevisions.set(receipt.id, BigInt(receipt.revision));
    this.intent = null;
    this.unknownOutcome = false;
    this.state.locked = false;
    this.state.dirty = false;
    this.state.needsRefresh = true;
    this.state.error = null;
    return true;
  }
  reconcile(): SaveIntent | null {
    if (!this.unknownOutcome || !this.state.locked || this.intent?.epoch !== this.epoch)
      return null;
    this.unknownOutcome = false;
    return structuredClone(this.intent);
  }
  canLeave(discardConfirmed: boolean): boolean {
    return !this.state.locked && (!this.state.dirty || discardConfirmed);
  }
  dispose(): void {
    this.unsubscribe?.();
    this.unsubscribe = undefined;
    this.acknowledgedRevisions.clear();
    this.state = this.empty();
    this.intent = null;
    this.unknownOutcome = false;
  }
}

/** Strip transport metadata from the mutable candidate before sending the allowlisted Save. */
function reportContent(value: ReportContent): ReportContent {
  const fields = [
    'actualKickoff',
    'actualEnd',
    'enteredHomeScore',
    'enteredAwayScore',
    'refereeName',
    'originalReportReference',
    'signatureCrossChecked',
    'discrepancyReason',
    'historicalScheduleRevisionId',
    'reconciliationRequested',
    'appearances',
    'goals',
    'cards',
  ] as const;
  const content = Object.fromEntries(
    fields.filter((k) => value[k] !== undefined).map((k) => [k, structuredClone(value[k])]),
  ) as ReportContent;
  if (value.appearances)
    content.appearances = value.appearances.map((a) => ({
      ...(a.id ? { id: a.id } : {}),
      playerId: a.playerId,
      clubId: a.clubId,
      registrationVersionId: a.registrationVersionId,
      matchPositionCode: a.matchPositionCode,
    }));
  if (value.goals)
    content.goals = value.goals.map((g) => ({
      ...(g.id ? { id: g.id } : {}),
      appearancePlayerId: g.appearancePlayerId,
      goalTypeId: g.goalTypeId,
      mainMinute: g.mainMinute,
      addedMinute: g.addedMinute,
    }));
  if (value.cards)
    content.cards = value.cards.map((g) => ({
      ...(g.id ? { id: g.id } : {}),
      appearancePlayerId: g.appearancePlayerId,
      cardTypeId: g.cardTypeId,
      mainMinute: g.mainMinute,
      addedMinute: g.addedMinute,
    }));
  return content;
}
