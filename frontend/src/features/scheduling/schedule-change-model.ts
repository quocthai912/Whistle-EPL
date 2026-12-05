import type { Finding, NamedResource, ScheduleState } from './scheduling-model';
export type PublishedMatch = {
  id: string;
  revision: string;
  roundNumber: number;
  state: 'NOT_STARTED' | 'IN_PROGRESS' | 'ENDED' | 'POSTPONED';
  scheduledAt: string | null;
  stadium: NamedResource | null;
  homeClub: NamedResource;
  awayClub: NamedResource;
  scheduleRevisionId: string;
  allocationState: string;
};
export type ChangeItem = {
  id: string;
  matchId: string;
  expectedScheduleRevisionId: string;
  expectedMatchRevision: string;
  proposedAt: string | null;
  proposedStadiumId: string | null;
  proposedStadium?: NamedResource | null;
  label: string;
  roundNumber: number;
  current: PublishedMatch;
  before: {
    scheduledAt: string | null;
    stadiumId: string | null;
    snapshot: { homeClub: NamedResource; awayClub: NamedResource; stadium: NamedResource | null };
  };
};
export type ChangeVersion = {
  id: string;
  revision: string;
  versionNumber: number;
  state: ScheduleState;
  action: 'ALLOCATE' | 'POSTPONE';
  reason: string;
  supportingBasis: string | null;
  preparedBy: string;
  editorIds: string[];
  predecessorVersionId: string | null;
  preparedByPerson?: { id: string; fullName: string; personnelCode: string } | null;
  contributors?: { id: string; fullName: string; personnelCode: string }[];
  submittedAt: string | null;
  decidedAt: string | null;
  decisionReason: string | null;
  noPlayEvidence: {
    matchId: string;
    summary: string;
    reference: string | null;
    checkedAt: string;
    approverId: string;
  }[];
  reviewedContentDigest: string;
  currentBasisDigest: string;
  items: ChangeItem[];
  capabilities: {
    canEdit: boolean;
    canSubmit: boolean;
    canWithdraw: boolean;
    canApprove: boolean;
    canCreateSuccessor?: boolean;
  };
};
export type ChangeDetail = {
  competingMatchIds?: string[];
  id: string;
  seasonId: string;
  revision: string;
  currentDraftVersionId: string | null;
  currentAcceptedVersionId: string | null;
  versions: ChangeVersion[];
  version: ChangeVersion;
};
export type ChangeSummary = {
  id: string;
  createdAt: string;
  version: {
    id: string;
    revision: string;
    state: ScheduleState;
    action: string;
    reason: string;
  } | null;
};
export type ChangeValidation = {
  versionId: string;
  revision: string;
  currentBasisDigest: string;
  totalFixtures: number;
  errorCount: number;
  warningCount: number;
  isComplete: boolean;
  isValid: boolean;
  generalFindings: Finding[];
  fixtures: {
    id: string;
    label: string;
    roundNumber: number;
    scheduledAt: string | null;
    findings: Finding[];
  }[];
};
export function matchLabel(m: PublishedMatch) {
  return `Vòng ${m.roundNumber}: ${m.homeClub.name} – ${m.awayClub.name}`;
}
export function changeItem(m: PublishedMatch): ChangeItem {
  return {
    id: m.id,
    matchId: m.id,
    expectedScheduleRevisionId: m.scheduleRevisionId,
    expectedMatchRevision: m.revision,
    proposedAt: m.scheduledAt,
    proposedStadiumId: m.stadium?.id ?? null,
    proposedStadium: m.stadium,
    label: matchLabel(m),
    roundNumber: m.roundNumber,
    current: m,
    before: {
      scheduledAt: m.scheduledAt,
      stadiumId: m.stadium?.id ?? null,
      snapshot: { homeClub: m.homeClub, awayClub: m.awayClub, stadium: m.stadium },
    },
  };
}
export function itemInput(i: ChangeItem) {
  return {
    matchId: i.matchId,
    expectedScheduleRevisionId: i.expectedScheduleRevisionId,
    expectedMatchRevision: i.expectedMatchRevision,
    proposedAt: i.proposedAt,
    proposedStadiumId: i.proposedStadiumId,
  };
}

export function completeChangeValidation(data: ChangeValidation, version: ChangeVersion) {
  return (
    data.versionId === version.id &&
    data.revision === version.revision &&
    data.currentBasisDigest === version.currentBasisDigest &&
    data.isComplete &&
    data.totalFixtures === version.items.length &&
    data.fixtures.length === version.items.length &&
    new Set(data.fixtures.map((f) => f.id)).size === version.items.length &&
    data.fixtures.every((f) => version.items.some((i) => i.id === f.id))
  );
}
