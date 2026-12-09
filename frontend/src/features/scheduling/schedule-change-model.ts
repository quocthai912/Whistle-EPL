import {
  formatScheduleInstant,
  type Finding,
  type NamedResource,
  type ScheduleHistoryEvent,
  type ScheduleState,
} from './scheduling-model';
export type ChangeAction = 'ALLOCATE' | 'POSTPONE';
export type PublishedClub = { id: string; name: string; abbreviation: string };
export type StadiumOption = NamedResource & { discontinuedAt?: string | null };
export type PublishedMatch = {
  id: string;
  revision: string;
  roundNumber: number;
  state: 'NOT_STARTED' | 'IN_PROGRESS' | 'ENDED' | 'POSTPONED';
  scheduledAt: string | null;
  stadium: NamedResource | null;
  homeClub: PublishedClub;
  awayClub: PublishedClub;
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
    allocationState?: string;
    snapshot: { homeClub: PublishedClub; awayClub: PublishedClub; stadium: NamedResource | null };
  };
};
export type ChangeHistoryAllocation = {
  matchId: string;
  before: {
    scheduleRevisionId: string;
    scheduledAt: string | null;
    stadiumId: string | null;
    allocationState: string;
    officialSnapshot: {
      homeClub?: PublishedClub;
      awayClub?: PublishedClub;
      stadium?: NamedResource | null;
    };
  };
  after: {
    scheduleRevisionId: string;
    scheduledAt: string | null;
    stadiumId: string | null;
    allocationState: string;
    officialSnapshot: {
      homeClub?: PublishedClub;
      awayClub?: PublishedClub;
      stadium?: NamedResource | null;
    };
  };
  noPlayEvidence: {
    summary: string;
    reference: string | null;
    approverId: string;
    checkedAt: string;
  } | null;
};
export type ChangeHistoryEvent = ScheduleHistoryEvent & {
  allocations?: ChangeHistoryAllocation[];
};
export type ChangeVersion = {
  id: string;
  revision: string;
  versionNumber: number;
  state: ScheduleState;
  action: ChangeAction;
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
export function stadiumDisplayName(
  stadium: { code: string; name: string } | null | undefined,
  emptyLabel = 'Chưa phân bổ sân',
) {
  return stadium ? `${stadium.code} · ${stadium.name}` : emptyLabel;
}
export function postponedSlotLines(
  scheduledAt: string | null | undefined,
  stadium: { code: string; name: string } | null | undefined,
  statusLine = 'Đã hoãn · Chưa xác định lịch mới',
): string[] {
  const lines = [statusLine];
  if (scheduledAt) lines.push(`Lịch cũ trước khi hoãn: ${formatScheduleInstant(scheduledAt)}`);
  if (stadium) lines.push(`Sân cũ trước khi hoãn: ${stadiumDisplayName(stadium)}`);
  return lines;
}
export function changeActionLabel(action: string) {
  return action === 'POSTPONE' ? 'Hoãn trận' : 'Điều chỉnh lịch';
}
export function isPostponedAllocation(state?: string | null, allocationState?: string | null) {
  return state === 'POSTPONED' || allocationState === 'RELEASED';
}
export function matchLabel(m: PublishedMatch) {
  return `Vòng ${m.roundNumber}: ${m.homeClub.name} – ${m.awayClub.name}`;
}
export function changeItemFor(m: PublishedMatch, action: ChangeAction): ChangeItem {
  const clearProposal = action === 'POSTPONE' || isPostponedAllocation(m.state, m.allocationState);
  return {
    id: m.id,
    matchId: m.id,
    expectedScheduleRevisionId: m.scheduleRevisionId,
    expectedMatchRevision: m.revision,
    proposedAt: clearProposal ? null : m.scheduledAt,
    proposedStadiumId: clearProposal ? null : (m.stadium?.id ?? null),
    proposedStadium: clearProposal ? null : m.stadium,
    label: matchLabel(m),
    roundNumber: m.roundNumber,
    current: m,
    before: {
      scheduledAt: m.scheduledAt,
      stadiumId: m.stadium?.id ?? null,
      allocationState: m.allocationState,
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
export function itemInputFor(
  i: ChangeItem,
  action: ChangeAction,
): {
  matchId: string;
  expectedScheduleRevisionId: string;
  expectedMatchRevision: string;
  proposedAt?: string | null;
  proposedStadiumId?: string | null;
} {
  if (action === 'POSTPONE') {
    return {
      matchId: i.matchId,
      expectedScheduleRevisionId: i.expectedScheduleRevisionId,
      expectedMatchRevision: i.expectedMatchRevision,
    };
  }
  return itemInput(i);
}

export function completeChangeValidation(data: ChangeValidation, version: ChangeVersion) {
  return (
    data.versionId === version.id &&
    data.revision === version.revision &&
    data.isComplete &&
    data.totalFixtures === version.items.length &&
    data.fixtures.length === version.items.length &&
    new Set(data.fixtures.map((f) => f.id)).size === version.items.length &&
    data.fixtures.every((f) => version.items.some((i) => i.id === f.id))
  );
}

const sha256K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

function sha256Hex(text: string): string {
  const bytes = new TextEncoder().encode(text);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);
  let h0 = 0x6a09e667,
    h1 = 0xbb67ae85,
    h2 = 0x3c6ef372,
    h3 = 0xa54ff53a,
    h4 = 0x510e527f,
    h5 = 0x9b05688c,
    h6 = 0x1f83d9ab,
    h7 = 0x5be0cd19;
  const w = new Uint32Array(64);
  const rotr = (v: number, n: number) => (v >>> n) | (v << (32 - n));
  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(offset + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let a = h0,
      b = h1,
      c = h2,
      d = h3,
      e = h4,
      f = h5,
      g = h6,
      h = h7;
    for (let i = 0; i < 64; i++) {
      const s1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + s1 + ch + sha256K[i] + w[i]) >>> 0;
      const s0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (s0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }
    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }
  return [h0, h1, h2, h3, h4, h5, h6, h7].map((v) => v.toString(16).padStart(8, '0')).join('');
}

function canonicalJson(input: unknown): string {
  if (Array.isArray(input)) return `[${input.map(canonicalJson).join(',')}]`;
  if (input && typeof input === 'object')
    return `{${Object.entries(input)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, child]) => `${JSON.stringify(key)}:${canonicalJson(child)}`)
      .join(',')}}`;
  return JSON.stringify(input);
}

/** Matches backend ScheduleChangesService.savedContentDigest for committed-revision proof. */
export function savedContentDigest(input: {
  action: string;
  reason: string;
  supportingBasis: string | null;
  items: readonly {
    matchId: string;
    expectedScheduleRevisionId: string;
    expectedMatchRevision: string;
    proposedAt?: string | null;
    proposedStadiumId?: string | null;
  }[];
}): string {
  return sha256Hex(
    canonicalJson({
      action: input.action,
      reason: input.reason,
      supportingBasis: input.supportingBasis ?? null,
      items: [...input.items]
        .map((i) => ({
          matchId: i.matchId.toLowerCase(),
          expectedScheduleRevisionId: i.expectedScheduleRevisionId.toLowerCase(),
          expectedMatchRevision: i.expectedMatchRevision,
          proposedAt: i.proposedAt ?? null,
          proposedStadiumId: i.proposedStadiumId?.toLowerCase() ?? null,
        }))
        .sort((a, b) => a.matchId.localeCompare(b.matchId))
        .map((i) => [
          i.matchId,
          i.expectedScheduleRevisionId,
          i.expectedMatchRevision,
          i.proposedAt,
          i.proposedStadiumId,
        ]),
    }),
  );
}
