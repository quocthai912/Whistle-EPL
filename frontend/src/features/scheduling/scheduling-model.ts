export { hcmInputToUtcInstant, utcInstantToHcmInput } from '../../shared/hcm-time';
import { utcInstantToHcmInput } from '../../shared/hcm-time';
import type { HttpClient } from '../../shared/http/client';
import type { SessionView } from '../../shared/http/session-store';

export type PageMeta = { page: number; pageSize: number; total: number };
export type SchedulingGuard = { dirty: boolean; locked: boolean };
export type ScheduleHistoryEvent = {
  id: string;
  objectId: string;
  actorId: string | null;
  actionCode: string;
  occurredAt: string;
  actorName: string | null;
  outcome: string;
  reason: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  fixture?: { id: string; label: string } | null;
};
export type NamedResource = { id: string; code: string; name: string };
export type SchedulingClub = NamedResource & { homeStadium: NamedResource };
export type SchedulingSeason = NamedResource & {
  state: 'OPEN' | 'CLOSED';
  capabilities: { canPrepare: boolean; canReviewInitial: boolean; canPrepareChanges?: boolean };
};
export type ScheduleState =
  'DRAFT' | 'PENDING' | 'APPROVED' | 'RETURNED' | 'REJECTED' | 'WITHDRAWN' | 'REPLACED';
export const scheduleStateLabels: Record<ScheduleState, string> = {
  DRAFT: 'Bản nháp',
  PENDING: 'Chờ duyệt',
  APPROVED: 'Đã duyệt',
  RETURNED: 'Trả lại bổ sung',
  REJECTED: 'Đã từ chối',
  WITHDRAWN: 'Đã rút',
  REPLACED: 'Đã thay thế',
};
export type ScheduleVersion = {
  id: string;
  seasonId: string;
  caseId: string;
  versionNumber: number;
  revision: string;
  state: ScheduleState;
  totalFixtures: number;
  currentDraftVersionId: string | null;
  currentApprovedVersionId: string | null;
  replacementReason: string | null;
  predecessorVersionId: string | null;
  createdAt: string;
  preparedBy: string;
};
export type Finding = {
  field: string;
  code: string;
  message: string;
  severity: 'ERROR' | 'WARNING';
  relatedItemIds?: string[];
  conflicts?: {
    itemId: string;
    label: string;
    clubInterval: string[];
    stadiumInterval: string[];
  }[];
};
export type ScheduleDetail = ScheduleVersion & {
  preparedByPerson?: { id: string; fullName: string; personnelCode: string } | null;
  contributors?: { id: string; fullName: string; personnelCode: string }[];
  submittedAt?: string | null;
  decidedAt?: string | null;
  decidedBy?: string | null;
  decisionReason?: string | null;
  reviewedContentDigest?: string;
  currentBasisDigest?: string | null;
  participationBasis: {
    clubId: string;
    club: NamedResource;
    homeStadiumId: string;
    homeStadium: NamedResource | null;
  }[];
  sourceDriftFindings: Finding[];
  capabilities: {
    canEdit: boolean;
    canRegenerate: boolean;
    canValidate: boolean;
    canSubmit?: boolean;
    canWithdraw?: boolean;
    canApprove?: boolean;
    canReturn?: boolean;
    canReject?: boolean;
  };
};
export type ScheduleItem = {
  id: string;
  label: string;
  roundNumber: number;
  homeClubId: string;
  awayClubId: string;
  homeClubCode: string;
  homeClubName: string;
  awayClubCode: string;
  awayClubName: string;
  scheduledAt: string | null;
  stadiumId: string | null;
  stadium: NamedResource | null;
};
export type Validation = {
  versionId: string;
  revision: string;
  currentBasisDigest: string;
  totalFixtures: number;
  errorCount: number;
  warningCount: number;
  isComplete: boolean;
  isValid: boolean;
  generalFindings: Finding[];
  fixtures: (ScheduleItem & { findings: Finding[] })[];
};

/** Selection lists are fully resolved before presenting choices; partial pages are never a complete list. */
export async function schedulingChoices<T>(
  client: HttpClient,
  path: string,
  items: (data: unknown) => T[],
): Promise<T[]> {
  const all: T[] = [];
  let total: number | undefined;
  for (let page = 1; ; page++) {
    const response = await client.request<unknown>(
      `${path}${path.includes('?') ? '&' : '?'}page=${page}&pageSize=100`,
    );
    const data = items(response.data),
      meta = response.meta as PageMeta | undefined;
    if (
      !meta ||
      meta.page !== page ||
      meta.pageSize !== 100 ||
      !Number.isSafeInteger(meta.total) ||
      (total !== undefined && meta.total !== total) ||
      meta.total < all.length + data.length ||
      (data.length === 0 && meta.total > all.length)
    )
      throw new Error('Danh sách lựa chọn chưa đầy đủ. Vui lòng tải lại.');
    total ??= meta.total;
    all.push(...data);
    if (all.length === total) return all;
  }
}
export function schedulingSeasonScope(session: SessionView | null | undefined): Set<string> {
  return new Set([
    ...(session?.seasonManagerIds ?? []),
    ...(session?.seasonRoles ?? [])
      .filter((r) => r.roleCode === 'SCHEDULING_OFFICER' || r.roleCode === 'SEASON_MANAGER')
      .map((r) => r.seasonId),
  ]);
}
/** Vietnamese business display retains every supported nonzero time precision. */
export function formatScheduleInstant(value: string | null): string {
  const input = utcInstantToHcmInput(value);
  if (!input) return '—';
  const [date, clock] = input.split('T');
  const [year, month, day] = date.split('-');
  const seconds = clock.endsWith('.000') ? clock.slice(0, -4) : clock;
  const time = seconds.length === 8 && seconds.endsWith(':00') ? seconds.slice(0, 5) : seconds;
  return `${day}/${month}/${year} ${time}`;
}
/** Ordinary operational timestamps (created/submitted/decided/audit) use DD/MM/YYYY HH:mm without raw ms noise. */
export function formatOperationalTimestamp(value: string | null | undefined): string {
  const input = utcInstantToHcmInput(value ?? null);
  if (!input) return '—';
  const [date, clock] = input.split('T');
  const [year, month, day] = date.split('-');
  return `${day}/${month}/${year} ${clock.slice(0, 5)}`;
}
