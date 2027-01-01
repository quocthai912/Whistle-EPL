import { HttpFailure, type HttpClient } from '../../shared/http/client';

export const forms = {
  'BM5.1': 'Bảng xếp hạng',
  'BM5.2': 'Danh sách cầu thủ ghi bàn',
  'BM5.3': 'Tổng kết mùa giải',
};
export type Form = keyof typeof forms;
export const stakes = { CHAMPION: 'Vô địch', QUALIFICATION: 'Dự cúp', RELEGATION: 'Xuống hạng' };
export type SummarySourceStatus =
  'CURRENT' | 'STALE' | 'TEMPORARILY_BLOCKED' | 'UNAVAILABLE' | 'UNVERIFIABLE';
export type SummaryClubRef = {
  clubId: string;
  name: string;
};
export type SummaryPodiumSlot = {
  position: 1 | 2 | 3;
  label: 'Vô địch' | 'Á quân' | 'Hạng ba';
  clubs: SummaryClubRef[];
  absenceLabel: 'Không có' | null;
};
export type SummaryRelegatedRow = {
  no: number;
  rank: number;
  clubId: string;
  name: string;
};
export type SummaryRecipientContext = {
  name: string;
  club: string;
};
export type SummaryRecipient = {
  playerId: string;
  contexts: SummaryRecipientContext[];
};
export type SummaryAward = {
  value: number | null;
  recipients: SummaryRecipient[];
  absenceLabel: 'Không có' | null;
};
export type SummaryContent = {
  schemaVersion: number;
  seasonName: string;
  podium: SummaryPodiumSlot[];
  relegated: SummaryRelegatedRow[];
  relegatedAbsence: 'Không có' | null;
  topScorer: SummaryAward;
  goldenGlove: SummaryAward;
  totalCompetitionGoals: number;
};
export type SummaryPreviewReadiness = {
  officialCount: number | null;
  scheduledCount: number | null;
  unresolvedScopes: readonly unknown[] | null;
  historicalReviews: readonly unknown[] | null;
  pendingCorrections: readonly unknown[] | null;
  eligibilityHolds: readonly unknown[] | null;
  missingSources: string[];
  unavailableSources: string[];
  canCreate: boolean;
};
type Standing = {
  rank: number;
  team: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: string;
};
type Scorer = {
  no: number;
  contexts: { name: string; club: string; category: 'U21' | 'Không thuộc U21' | null }[];
  total: number;
};
type Report = {
  season: { id: string; name: string };
  previewKey: string;
  exportable: boolean;
  conditions: string[];
  notices: { first: number; last: number; teams: string[]; stakes: (keyof typeof stakes)[] }[];
} & (
  | { form: 'BM5.1'; date: string; rows: Standing[] }
  | { form: 'BM5.2'; date: string; rows: Scorer[] }
  | {
      form: 'BM5.3';
      date: string | null;
      versionId?: string | null;
      versionNumber?: number | null;
      state?: string | null;
      sourceStatus?: SummarySourceStatus | null;
      warnings?: string[];
      content?: SummaryContent | null;
      readiness?: SummaryPreviewReadiness;
      rows: unknown[];
    }
);

function path(id: string, form: Form) {
  return '/seasons/' + encodeURIComponent(id) + '/reports/' + form;
}

export async function preview(
  client: HttpClient,
  id: string,
  form: Form,
  page: number,
  signal: AbortSignal,
  versionId?: string,
) {
  const query =
    '?page=' +
    page +
    '&pageSize=20' +
    (form === 'BM5.3' && versionId ? '&versionId=' + encodeURIComponent(versionId) : '');
  const { data, meta } = await client.request<Report>(path(id, form) + query, { signal });
  const paging = meta as { page: number; pageSize: number; total: number } | undefined;
  const validDate =
    form === 'BM5.3'
      ? data.date === null || /^\d{4}-\d{2}-\d{2}$/.test(data.date)
      : typeof data.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.date);
  if (
    data?.season?.id !== id.toLowerCase() ||
    data.form !== form ||
    !/^[a-f0-9]{64}$/.test(data.previewKey) ||
    !validDate ||
    paging?.page !== page ||
    paging.pageSize !== 20 ||
    !Number.isSafeInteger(paging.total) ||
    paging.total < 0 ||
    !Array.isArray(data.rows) ||
    !Array.isArray(data.conditions) ||
    !Array.isArray(data.notices)
  )
    throw new HttpFailure(200, 'INVALID_RESPONSE');
  return { ...data, ...paging };
}
export type Preview = Awaited<ReturnType<typeof preview>>;

export async function download(client: HttpClient, report: Preview, signal: AbortSignal) {
  let exportPath = path(report.season.id, report.form) + '/export';
  if (report.form === 'BM5.3') {
    if (!report.exportable || !report.versionId || !report.date) {
      throw new HttpFailure(409, 'STATE_CONFLICT');
    }
    exportPath += '?versionId=' + encodeURIComponent(report.versionId);
  }
  const file = await client.requestWorkbook(exportPath, report.previewKey, signal);
  signal.throwIfAborted();
  const link = document.createElement('a');
  const url = URL.createObjectURL(file);
  try {
    link.href = url;
    link.download = report.form + '-' + (report.date ?? 'summary') + '.xlsx';
    link.click();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}
