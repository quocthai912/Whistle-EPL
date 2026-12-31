import { HttpFailure, type HttpClient } from '../../shared/http/client';
import type { SummaryPreviewReadiness, SummarySourceStatus } from './api';

export type SummaryVersionLabel =
  'CURRENT_CONFIRMED' | 'ACTIVE_DRAFT' | 'ACTIVE_SUBMITTED' | 'ACTIVE_SUCCESSOR' | 'HISTORICAL';

export type SummaryAction = 'submit' | 'confirm' | 'return' | 'withdraw' | 'withdraw-draft';

export type SummaryVersionRow = {
  versionId: string;
  versionNumber: number;
  state: string;
  label: SummaryVersionLabel;
  reportDate: string | null;
  preparedBy: string;
  preparedByName?: string | null;
  predecessorVersionId?: string | null;
  reason?: string | null;
  submittedAt?: string | null;
  decidedAt?: string | null;
  decidedBy?: string | null;
  decidedByName?: string | null;
  decisionReason?: string | null;
  withdrawalStage?: 'DRAFT' | 'PENDING' | null;
  revision?: string;
};

export type SummaryReadiness = SummaryPreviewReadiness & {
  seasonId: string;
  seasonState: string;
  seasonName?: string;
  conditions: string[];
  caseId: string | null;
  revision: string | null;
  currentConfirmedVersionId: string | null;
  activeVersionId: string | null;
  needsReconfirmation: boolean;
  needsEligibilityReview: boolean;
  versions: SummaryVersionRow[];
  sourceKey?: string;
};

export type SummaryVersionDetail = {
  seasonId: string;
  caseId: string;
  versionId: string;
  versionNumber: number;
  revision: string;
  state: string;
  label?: SummaryVersionLabel;
  withdrawalStage?: 'DRAFT' | 'PENDING' | null;
  reportDate: string | null;
  preparedBy: string;
  preparedByName?: string | null;
  editors?: string[];
  editorNames?: string[];
  predecessorVersionId?: string | null;
  reason?: string | null;
  createdAt?: string;
  submittedAt?: string | null;
  decidedAt?: string | null;
  decidedBy?: string | null;
  decidedByName?: string | null;
  decisionReason?: string | null;
  sourceStatus: SummarySourceStatus;
  blockers: string[];
  exportable?: boolean;
  allowedActions: { action: SummaryAction; sourceKey?: string }[];
  basis?: {
    regulationVersionId: string;
    officialReportVersionIds: string[];
    rankingResolutionVersionIds: string[];
  } | null;
  content: import('./api').SummaryContent | null;
};

export type SummaryCommand = {
  action: SummaryAction | 'create';
  path: string;
  body: Record<string, unknown>;
  requestKey: string;
};

export const summaryStateLabels: Record<string, string> = {
  DRAFT: 'Bản nháp',
  SUBMITTED: 'Chờ xác nhận',
  CONFIRMED: 'Đã xác nhận',
  RETURNED: 'Đã trả lại',
  WITHDRAWN: 'Đã rút',
};

export const summaryVersionLabels: Record<SummaryVersionLabel, string> = {
  CURRENT_CONFIRMED: 'Bản đã xác nhận hiện hành',
  ACTIVE_DRAFT: 'Bản nháp đang soạn',
  ACTIVE_SUBMITTED: 'Bản đang chờ xác nhận',
  ACTIVE_SUCCESSOR: 'Bản kế tiếp đang xử lý',
  HISTORICAL: 'Phiên bản lịch sử',
};

export const sourceStatusLabels: Record<SummarySourceStatus, string> = {
  CURRENT: 'Căn cứ còn hiệu lực',
  STALE: 'Căn cứ đã thay đổi (lỗi thời)',
  TEMPORARILY_BLOCKED: 'Tạm thời bị chặn',
  UNAVAILABLE: 'Chưa xác minh được nguồn dữ liệu',
  UNVERIFIABLE: 'Thiếu dữ liệu căn cứ',
};

export const unavailableSourceLabels: Record<string, string> = {
  STATISTICS_PROJECTION: 'Chưa xác minh được dữ liệu thống kê tổng hợp.',
  RESULT_IMPACT_REVIEWS: 'Chưa xác minh được hồ sơ rà soát ảnh hưởng tư cách thi đấu.',
  AWARD_SOURCE: 'Chưa xác minh được dữ liệu danh hiệu cá nhân.',
};

export const missingSourceLabels: Record<string, string> = {
  SEASON_CLOSED: 'Mùa giải đã đóng, chỉ được phép xem và xuất bản tổng kết đủ điều kiện.',
  ACTIVE_SUMMARY_EXISTS: 'Đang có phiên bản tổng kết chờ xử lý hoặc đang soạn thảo.',
  MISSING_REGULATION: 'Mùa giải chưa có quy định hiệu lực.',
  INCOMPLETE_SCHEDULE: 'Lịch thi đấu chính thức chưa đủ số trận vòng tròn hai lượt của mùa giải.',
  INCOMPLETE_RESULTS: 'Chưa có đủ kết quả chính thức cho toàn bộ lịch thi đấu.',
  UNRESOLVED_RANKING: 'Còn nhóm đồng hạng quyết định chưa được phân hạng.',
  OPEN_HISTORICAL_REVIEW: 'Còn hồ sơ phân hạng cần xem xét lại.',
  PENDING_CORRECTION: 'Đang có đề xuất điều chỉnh kết quả hoặc phân hạng chờ duyệt.',
  ELIGIBILITY_HOLD: 'Còn ảnh hưởng tư cách thi đấu chưa được giải tỏa.',
};

export const withdrawalStageLabels: Record<'DRAFT' | 'PENDING', string> = {
  DRAFT: 'Rút bản nháp',
  PENDING: 'Rút khi chờ xác nhận',
};

export const summaryActionLabels: Record<SummaryAction, string> = {
  submit: 'Gửi xác nhận',
  confirm: 'Xác nhận tổng kết',
  return: 'Trả lại',
  withdraw: 'Rút đề xuất',
  'withdraw-draft': 'Rút bản nháp',
};

export function createSummaryCommand(readiness: SummaryReadiness, reason?: string): SummaryCommand {
  if (!readiness.canCreate || !readiness.sourceKey) {
    throw new HttpFailure(409, 'BASIS_CHANGED');
  }
  const isSuccessor = !!(readiness.caseId && readiness.versions.length > 0);
  if (isSuccessor) {
    const trimmed = reason?.trim() ?? '';
    if (!trimmed) throw new HttpFailure(400, 'VALIDATION_FAILED');
    return {
      action: 'create',
      path: '',
      requestKey: crypto.randomUUID(),
      body: {
        sourceKey: readiness.sourceKey,
        expectedRevision: readiness.revision,
        predecessorVersionId: readiness.versions[0].versionId,
        reason: trimmed,
      },
    };
  }
  return {
    action: 'create',
    path: '',
    requestKey: crypto.randomUUID(),
    body: { sourceKey: readiness.sourceKey },
  };
}

export function actionSummaryCommand(
  detail: SummaryVersionDetail,
  action: SummaryAction,
  reason?: string,
): SummaryCommand {
  const permission = detail.allowedActions.find((item) => item.action === action);
  if (!permission) throw new HttpFailure(409, 'BASIS_CHANGED');
  const needsSourceKey = action === 'submit' || action === 'confirm';
  if (needsSourceKey) {
    if (!permission.sourceKey) throw new HttpFailure(409, 'BASIS_CHANGED');
    return {
      action,
      path: '/' + encodeURIComponent(detail.versionId) + '/' + action,
      requestKey: crypto.randomUUID(),
      body: { expectedRevision: detail.revision, sourceKey: permission.sourceKey },
    };
  }
  const trimmed = reason?.trim() ?? '';
  if (!trimmed) throw new HttpFailure(400, 'VALIDATION_FAILED');
  return {
    action,
    path: '/' + encodeURIComponent(detail.versionId) + '/' + action,
    requestKey: crypto.randomUUID(),
    body: { expectedRevision: detail.revision, reason: trimmed },
  };
}

const MAX_PAGINATION_RETRIES = 3;

function sameSummaryPageHeader(first: SummaryReadiness, next: SummaryReadiness, seasonId: string) {
  return (
    next.seasonId.toLowerCase() === seasonId.toLowerCase() &&
    next.caseId === first.caseId &&
    next.revision === first.revision &&
    next.currentConfirmedVersionId === first.currentConfirmedVersionId &&
    next.activeVersionId === first.activeVersionId
  );
}

export function summaryApi(client: HttpClient, seasonId: string) {
  const root = '/seasons/' + encodeURIComponent(seasonId) + '/summary-versions';
  return {
    async read(signal: AbortSignal): Promise<SummaryReadiness> {
      for (let attempt = 1; attempt <= MAX_PAGINATION_RETRIES; attempt++) {
        const { data, meta } = await client.request<SummaryReadiness>(root, { signal });
        signal.throwIfAborted();
        if (data.seasonId.toLowerCase() !== seasonId.toLowerCase()) {
          throw new HttpFailure(200, 'INVALID_RESPONSE');
        }
        const rawTotal = (meta as { total?: number } | undefined)?.total;
        const total = typeof rawTotal === 'number' ? rawTotal : data.versions.length;
        if (!Number.isSafeInteger(total) || total < 0) {
          throw new HttpFailure(200, 'INVALID_RESPONSE');
        }
        const versions: SummaryVersionRow[] = [];
        const seen = new Set<string>();
        let drifted = false;
        const collect = (pageRows: SummaryVersionRow[]) => {
          for (const row of pageRows) {
            const key = row.versionId.toLowerCase();
            if (seen.has(key)) {
              drifted = true;
              return false;
            }
            seen.add(key);
            versions.push(row);
          }
          return true;
        };
        if (!collect(data.versions) || versions.length > total) {
          drifted = true;
        }
        for (let page = 2; !drifted && versions.length < total; page++) {
          const next = await client.request<SummaryReadiness>(root + '?page=' + page, { signal });
          signal.throwIfAborted();
          const nextTotal = (next.meta as { total?: number } | undefined)?.total;
          if (
            !next.data.versions.length ||
            !sameSummaryPageHeader(data, next.data, seasonId) ||
            (typeof nextTotal === 'number' && nextTotal !== total)
          ) {
            drifted = true;
            break;
          }
          if (!collect(next.data.versions) || versions.length > total) {
            drifted = true;
            break;
          }
        }
        if (!drifted && versions.length === total) {
          return { ...data, versions };
        }
      }
      throw new HttpFailure(409, 'BASIS_CHANGED');
    },
    async detail(versionId: string, signal: AbortSignal): Promise<SummaryVersionDetail> {
      const { data } = await client.request<SummaryVersionDetail>(
        root + '/' + encodeURIComponent(versionId),
        { signal },
      );
      signal.throwIfAborted();
      if (
        data.seasonId.toLowerCase() !== seasonId.toLowerCase() ||
        data.versionId.toLowerCase() !== versionId.toLowerCase() ||
        !data.revision
      ) {
        throw new HttpFailure(200, 'INVALID_RESPONSE');
      }
      return data;
    },
    async write(cmd: SummaryCommand) {
      const { data } = await client.request<{
        caseId?: string;
        versionId?: string;
        id?: string;
        relatedId?: string;
        revision: string;
        state: string;
      }>(root + cmd.path, {
        method: 'POST',
        body: cmd.body,
        requestKey: cmd.requestKey,
      });
      const versionId = data?.versionId ?? data?.id;
      const caseId = data?.caseId ?? data?.relatedId;
      if (!versionId || !caseId) {
        throw new HttpFailure(200, 'INVALID_RESPONSE', undefined, true);
      }
      return { caseId, versionId, revision: data.revision, state: data.state };
    },
  };
}
