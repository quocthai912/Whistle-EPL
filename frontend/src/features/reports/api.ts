import { HttpFailure, type HttpClient } from '../../shared/http/client';

export const forms = { 'BM5.1': 'Bảng xếp hạng', 'BM5.2': 'Danh sách cầu thủ ghi bàn' };
export type Form = keyof typeof forms;
export const stakes = { CHAMPION: 'Vô địch', QUALIFICATION: 'Dự cúp', RELEGATION: 'Xuống hạng' };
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
  date: string;
  previewKey: string;
  exportable: boolean;
  conditions: ('NO_OFFICIAL_RESULT' | 'MISSING_U21')[];
  notices: { first: number; last: number; teams: string[]; stakes: (keyof typeof stakes)[] }[];
} & ({ form: 'BM5.1'; rows: Standing[] } | { form: 'BM5.2'; rows: Scorer[] });

function path(id: string, form: Form) {
  return '/seasons/' + encodeURIComponent(id) + '/reports/' + form;
}

export async function preview(
  client: HttpClient,
  id: string,
  form: Form,
  page: number,
  signal: AbortSignal,
) {
  const { data, meta } = await client.request<Report>(
    path(id, form) + '?page=' + page + '&pageSize=20',
    { signal },
  );
  const paging = meta as { page: number; pageSize: number; total: number } | undefined;
  if (
    data?.season?.id !== id.toLowerCase() ||
    data.form !== form ||
    !/^[a-f0-9]{64}$/.test(data.previewKey) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(data.date) ||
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
  const file = await client.requestWorkbook(
    path(report.season.id, report.form) + '/export',
    report.previewKey,
    signal,
  );
  signal.throwIfAborted();
  const link = document.createElement('a');
  const url = URL.createObjectURL(file);
  try {
    link.href = url;
    link.download = report.form + '-' + report.date + '.xlsx';
    link.click();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}
