import { HttpFailure, type HttpClient } from '../../shared/http/client';
import { stakes } from './api';

type Scope = { clubIds: string[]; positions: number[]; stakes: (keyof typeof stakes)[] };
export type Item = {
  scope: Scope;
  kind: 'ORDER' | 'DISPOSITION';
  caseId?: string;
  versionId?: string;
  state?: string;
  sourceKey?: string;
  revision?: string;
  predecessorVersionId?: string;
  priorDecisionVersionId?: string;
  correctionVersionId?: string;
  reusable?: boolean;
};
export type Catalog = {
  sourceUnavailable?: boolean;
  items: Item[];
  clubs?: { id: string; name: string }[];
  history?: { id: string; scope: Scope; reviewStatus: string }[];
};
export type Action = 'approve' | 'return' | 'withdraw' | 'submit' | 'edit';
export type Basis = {
  scope?: Scope;
  members?: {
    club: string;
    points: string;
    goalDifference: number;
    goalsFor: number;
    mutualPoints: string;
    awayGoals: number;
  }[];
  rows?: { club: string; points: string; goalDifference: number; goalsFor: number; rank: number }[];
};
export type Change = {
  beforeFacts: Basis;
  afterFacts: Basis;
  outcome: string;
  newScopes: Scope[];
  id: string;
};
export type Version = Item & {
  caseId: string;
  versionId: string;
  revision: string;
  seasonId: string;
  versionNumber: number;
  preparedByName?: string;
  state: string;
  blockers?: string[];
  basisStatus?: string;
  allowedActions?: { action: Action; sourceKey?: string }[];
  content: {
    orderedClubIds?: string[];
    playoffSummary?: string;
    originalReference?: string;
    playedOn?: string;
    reason?: string;
    evidenceMode?: 'FRESH' | 'REUSE';
    applicabilityFinding?: string;
    basisDifferences?: string[] | { before: Basis; after: Basis };
    originalEvidenceVersionId?: string;
    predecessorVersionId?: string;
    comparisonId?: string;
  };
  decisionReason?: string;
  decidedByName?: string;
};
export type HistoryFilter = { actionCode?: string; page?: number };
export type History = {
  caseId: string;
  versions: Version[];
  comparisons?: Change[];
  actions?: {
    page: number;
    pageSize: number;
    total: number;
    items: {
      id: string;
      actionCode: string;
      occurredAt: string;
      actorName?: string;
      reason?: string;
      after?: { versionId?: string };
    }[];
  };
};
export const labels: Record<string, string> = {
  DRAFT: 'Bản nháp',
  SUBMITTED: 'Chờ phê duyệt',
  APPROVED: 'Đã duyệt',
  RETURNED: 'Đã trả lại',
  WITHDRAWN: 'Đã rút',
  NEEDS_REVIEW: 'Cần xem xét lại',
  NO_LONGER_REQUIRED: 'Không còn cần phân hạng',
  PENDING_REVIEW: 'Chờ xét duyệt',
  CLEAR: 'Đã phân hạng',
};
export function title(scope: Scope) {
  const p = scope.positions;
  return (
    'Vị trí ' + p[0] + '–' + p[p.length - 1] + ' · ' + scope.stakes.map((s) => stakes[s]).join(', ')
  );
}
export type Command = { path: string; body: object; method: 'PATCH' | 'POST'; requestKey?: string };
export function command(v: Version, action: Action, changes: object = {}): Command {
  const permission = v.allowedActions?.find((a) => a.action === action);
  if (!permission || (!permission.sourceKey && !['withdraw', 'return'].includes(action)))
    throw new HttpFailure(409, 'BASIS_CHANGED');
  const patch = action === 'edit';
  return {
    method: patch ? 'PATCH' : 'POST',
    requestKey: patch ? undefined : crypto.randomUUID(),
    path: '/' + v.caseId + '/versions/' + v.versionId + (patch ? '' : '/' + action),
    body: { ...changes, expectedRevision: v.revision, sourceKey: permission.sourceKey },
  };
}
export function ranking(client: HttpClient, seasonId: string) {
  const root = '/seasons/' + seasonId + '/ranking-resolutions';
  async function read<T>(path: string, signal: AbortSignal) {
    const result = await client.request<T>(root + path, { signal });
    signal.throwIfAborted();
    return result;
  }
  return {
    async list(signal: AbortSignal) {
      const { data, meta } = await read<Catalog>('', signal);
      const total = (meta as { total?: number })?.total ?? data.items.length;
      const items = [...data.items];
      for (let page = 2; items.length < total; page++) {
        const next = await read<Catalog>('?page=' + page, signal);
        if (!next.data.items.length) throw new HttpFailure(409, 'BASIS_CHANGED');
        items.push(...next.data.items);
      }
      return { ...data, items };
    },
    async history(caseId: string, signal: AbortSignal, filter?: HistoryFilter) {
      const query = new URLSearchParams();
      if (filter?.actionCode) query.set('actionCode', filter.actionCode);
      if (filter?.page) query.set('page', String(filter.page));
      const { data } = await read<History>('/' + caseId + (query.size ? '?' + query : ''), signal);
      if (data.caseId !== caseId || !Array.isArray(data.versions))
        throw new HttpFailure(200, 'INVALID_RESPONSE');
      return data;
    },
    async detail(caseId: string, versionId: string, signal: AbortSignal) {
      const { data } = await read<Version>('/' + caseId + '?versionId=' + versionId, signal);
      if (
        data.seasonId !== seasonId ||
        data.caseId !== caseId ||
        data.versionId !== versionId ||
        !data.revision
      )
        throw new HttpFailure(200, 'INVALID_RESPONSE');
      return data;
    },
    async write({ path, ...options }: Command) {
      const { data } = await client.request<{ caseId: string; versionId: string; state: string }>(
        root + path,
        options,
      );
      if (!data?.caseId || !data.versionId)
        throw new HttpFailure(200, 'INVALID_RESPONSE', undefined, true);
      return data;
    },
  };
}
