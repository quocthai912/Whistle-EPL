import { useState, useEffect, useLayoutEffect, useRef, Fragment } from 'react';
import { useNavigate } from 'react-router';
import { formatDisplayDate } from '../../shared/date-format';
import styles from './Reports.module.css';
import { HttpFailure, type HttpClient } from '../../shared/http/client';
import { useSession } from '../../shared/http/use-session';
import { AdminSelect } from '../accounts/AdminSelect';
import { WorkspaceDialog } from '../accounts/WorkspaceDialog';
import shared from '../accounts/Administration.module.css';
import css from '../results/Results.module.css';
import { preview, download, forms, stakes, type Form, type Preview } from './api';
import { RankingReview, type Tab } from './RankingReview';
import { SummaryContentView, SummaryReadinessPanel, SummaryReview } from './SummaryReview';
import {
  sourceStatusLabels,
  summaryApi,
  summaryStateLabels,
  type SummaryReadiness,
} from './summary';

async function loadSummaryPreview(client: HttpClient, seasonId: string, signal: AbortSignal) {
  // A confirmation or hold may change between the two transactions.
  for (let attempt = 0; attempt < 2; attempt++) {
    signal.throwIfAborted();
    const [data, readiness] = await Promise.all([
      preview(client, seasonId, 'BM5.3', 1, signal),
      summaryApi(client, seasonId).read(signal),
    ]);
    if (
      data.form !== 'BM5.3' ||
      (data.versionId ?? null) !== (readiness.currentConfirmedVersionId ?? null)
    )
      continue;
    if (
      data.exportable &&
      (!data.versionId ||
        !data.content ||
        data.sourceStatus !== 'CURRENT' ||
        readiness.needsReconfirmation ||
        readiness.needsEligibilityReview ||
        readiness.eligibilityHolds?.length !== 0 ||
        readiness.unavailableSources.length ||
        !readiness.scheduledCount ||
        readiness.officialCount !== readiness.scheduledCount ||
        readiness.missingSources.includes('INCOMPLETE_SCHEDULE'))
    )
      continue;
    return { data, readiness };
  }
  throw new HttpFailure(409, 'BASIS_CHANGED');
}

type WorkspaceTab = Tab | 'summary' | 'summary-history';

type Option = { label: string; value: string };
type SeasonPicker = {
  options: Option[];
  change: (id: string) => void;
  retry?: () => void;
};
export function ReportsPage({ seasonId }: { seasonId: string }) {
  const { client, epoch, session } = useSession();
  const navigate = useNavigate();
  const [options, setOptions] = useState<Option[]>([]);
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function list() {
      const items: Option[] = [];
      for (let page = 1; ; page++) {
        const { data, meta } = await client.request<{ id: string; name: string; code: string }[]>(
          '/results-seasons?pageSize=100&page=' + page,
          { signal: controller.signal },
        );
        if (controller.signal.aborted) return;
        for (const s of data)
          if (session?.seasonManagerIds?.includes(s.id))
            items.push({
              value: s.id,
              label: s.code === s.name ? s.name : s.code + ' · ' + s.name,
            });
        if (data.length < 100 || page * 100 >= (meta as { total: number }).total) break;
      }
      setOptions(items);
    }
    void list().catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [client, session, attempt]);
  return (
    <ReportsWorkspace
      key={epoch + seasonId}
      seasonId={seasonId}
      picker={{
        options,
        change: (id) => void navigate('/workspace/seasons/' + id + '/reports'),
        retry: failed
          ? () => {
              setFailed(false);
              retry(attempt + 1);
            }
          : undefined,
      }}
    />
  );
}

export function ReportsWorkspace({
  seasonId,
  picker,
}: {
  seasonId: string;
  picker?: SeasonPicker;
}) {
  const [form, select] = useState<Form>('BM5.1');
  return <ReportView key={seasonId + form} {...{ seasonId, picker, form, select }} />;
}
function ReportView({
  seasonId,
  picker,
  form,
  select,
}: {
  seasonId: string;
  picker?: SeasonPicker;
  form: Form;
  select: (f: Form) => void;
}) {
  const { client } = useSession();
  const [tab, setTab] = useState<WorkspaceTab>('preview');
  const [locked, setLocked] = useState(false);
  const [query, setQuery] = useState<{ page: number; key?: string }>({ page: 1 });
  const [report, setReport] = useState<Preview>();
  const [summaryReadiness, setSummaryReadiness] = useState<SummaryReadiness>();
  const [error, setError] = useState('');
  const [confirm, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const active = useRef<AbortController | null>(null);
  const exportButton = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => () => active.current?.abort(), []);
  useEffect(() => {
    if (tab !== 'preview') return;
    const request = new AbortController();
    const load =
      form === 'BM5.3'
        ? loadSummaryPreview(client, seasonId, request.signal)
        : preview(client, seasonId, form, query.page, request.signal).then((data) => ({
            data,
            readiness: undefined,
          }));
    void load
      .then(({ data, readiness }) => {
        if (request.signal.aborted) return;
        setSummaryReadiness(readiness);
        if (query.key && query.key !== data.previewKey) {
          setError('Dữ liệu đã thay đổi. Vui lòng xem lại từ trang đầu.');
          if (query.page === 1) setReport(data);
          else setQuery({ page: 1 });
        } else setReport(data);
      })
      .catch((e) => {
        if (!request.signal.aborted)
          setError(
            e instanceof HttpFailure && e.status === 503
              ? 'Không thể xác minh nguồn báo cáo. Vui lòng tải lại.'
              : e instanceof HttpFailure
                ? e.message
                : 'Không thể tải báo cáo. Vui lòng thử lại.',
          );
      });
    return () => request.abort();
  }, [client, seasonId, form, query, tab]);
  function loadPage(page: number, key?: string) {
    setQuery({ page, key });
    setReport(undefined);
    setSummaryReadiness(undefined);
    setError('');
    setDone(false);
  }
  async function exportWorkbook() {
    if (!report || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setConfirmOpen(false);
    setBusy(true);
    setError('');
    setDone(false);
    try {
      await download(client, report, controller.signal);
      setDone(true);
    } catch (e) {
      setReport(undefined);
      setError(
        e instanceof HttpFailure && e.code === 'BASIS_CHANGED'
          ? 'Dữ liệu đã thay đổi. Vui lòng xem lại báo cáo trước khi xuất.'
          : e instanceof HttpFailure && e.status < 500 && e.status >= 400
            ? e.message
            : 'Không thể tạo hoặc tải tệp XLSX. Vui lòng xem lại và thử xuất lại.',
      );
    } finally {
      active.current = null;
      setBusy(false);
    }
  }
  const pages = report ? Math.max(1, Math.ceil(report.total / report.pageSize)) : 1;
  const date = report?.date ? formatDisplayDate(report.date) : null;
  const isSummary = form === 'BM5.3';
  return (
    <section className={css.page} aria-label="Báo cáo mùa giải">
      <header className={css.heading}>
        <h1 className={shared.pageTitle}>Báo cáo mùa giải</h1>
      </header>
      <div className={css.panel}>
        <div className={css.grid}>
          {picker && (
            <div className={styles.seasonPicker} role="group" aria-label="Mùa giải">
              <AdminSelect
                label="Mùa giải"
                disabled={locked}
                hideLabel={false}
                value={seasonId}
                options={
                  picker.options.some((o) => o.value === seasonId)
                    ? picker.options
                    : [
                        ...picker.options,
                        { value: seasonId, label: report?.season.name ?? 'Mùa giải đã chọn' },
                      ]
                }
                onChange={picker.change}
              />
              {picker.retry && (
                <div className={css.actions}>
                  <span role="alert">Không thể tải danh sách mùa giải.</span>
                  <button onClick={picker.retry}>Thử lại</button>
                </div>
              )}
            </div>
          )}
          <AdminSelect
            label="Loại báo cáo"
            disabled={locked}
            hideLabel={false}
            value={form}
            options={Object.entries(forms).map(([value, label]) => ({ value, label }))}
            onChange={(id) => select(id as Form)}
          />
        </div>
        {form === 'BM5.1' && (
          <nav className={css.versionStrip} aria-label="Nghiệp vụ phân hạng">
            {(
              [
                ['preview', 'Xem trước'],
                ['prepare', 'Phân hạng'],
                ['review', 'Xem xét phân hạng'],
                ['history', 'Lịch sử phân hạng'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                disabled={busy || locked}
                aria-pressed={tab === id}
                onClick={() => {
                  if (id === 'preview') loadPage(1);
                  setTab(id);
                }}
              >
                {label}
              </button>
            ))}
          </nav>
        )}
        {form === 'BM5.3' && (
          <nav className={css.versionStrip} aria-label="Nghiệp vụ tổng kết mùa giải">
            {(
              [
                ['preview', 'Xem trước'],
                ['summary', 'Tổng kết'],
                ['summary-history', 'Lịch sử'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                disabled={busy || locked}
                aria-pressed={tab === id}
                onClick={() => {
                  if (id === 'preview') loadPage(1);
                  setTab(id);
                }}
              >
                {label}
              </button>
            ))}
          </nav>
        )}
        {tab === 'summary' || tab === 'summary-history' ? (
          <SummaryReview
            key={tab}
            seasonId={seasonId}
            tab={tab === 'summary' ? 'summary' : 'history'}
            lock={setLocked}
            onConfirmed={() => {
              setLocked(false);
              setTab('preview');
              loadPage(1);
            }}
          />
        ) : tab !== 'preview' ? (
          <RankingReview
            key={tab}
            seasonId={seasonId}
            tab={tab}
            lock={setLocked}
            onDone={() => {
              setLocked(false);
              setTab('preview');
              loadPage(1);
            }}
          />
        ) : (
          <>
            {error && (
              <div className={css.error} role="alert">
                {error}
              </div>
            )}
            {!report ? (
              error ? (
                <button onClick={() => loadPage(1)}>Tải lại</button>
              ) : (
                <p role="status">Đang tải báo cáo…</p>
              )
            ) : (
              <>
                <div className={css.heading}>
                  <div className={styles.wrap}>
                    <h2>{forms[form]}</h2>
                    <p>
                      {report.season.name}
                      {date
                        ? (isSummary ? ' · Ngày lập báo cáo ' : ' · Ngày tổng hợp ') + date
                        : ''}
                    </p>
                  </div>
                  {report.exportable && <span className={css.badge}>Đủ điều kiện xuất</span>}
                </div>
                {report.form === 'BM5.3' ? (
                  <>
                    {(summaryReadiness ?? report.readiness) && (
                      <SummaryReadinessPanel
                        readiness={summaryReadiness ?? report.readiness!}
                        seasonState={summaryReadiness?.seasonState}
                        needsReconfirmation={summaryReadiness?.needsReconfirmation}
                        needsEligibilityReview={summaryReadiness?.needsEligibilityReview}
                        conditions={
                          !report.versionId && summaryReadiness
                            ? summaryReadiness.conditions
                            : [...report.conditions, ...(report.warnings ?? [])]
                        }
                      />
                    )}
                    {report.versionNumber !== undefined && report.versionNumber !== null && (
                      <dl className={[css.facts, styles.summaryFacts].join(' ')}>
                        <div>
                          <dt>Phiên bản</dt>
                          <dd>Phiên bản {report.versionNumber}</dd>
                        </div>
                        {report.state && (
                          <div>
                            <dt>Trạng thái</dt>
                            <dd>{summaryStateLabels[report.state] ?? report.state}</dd>
                          </div>
                        )}
                        {report.sourceStatus && (
                          <div>
                            <dt>Trạng thái nguồn</dt>
                            <dd>
                              {sourceStatusLabels[report.sourceStatus] ?? report.sourceStatus}
                            </dd>
                          </div>
                        )}
                      </dl>
                    )}
                    {report.content ? (
                      <SummaryContentView content={report.content} showHeading={false} />
                    ) : report.versionId ? (
                      <p className={css.notice}>
                        Chưa thể xác minh nội dung bản tổng kết đã xác nhận. Vui lòng kiểm tra hồ sơ
                        trong mục Tổng kết.
                      </p>
                    ) : (
                      <p className={css.notice}>
                        Chưa có bản tổng kết đã xác nhận. Chuyển sang mục Tổng kết để lập hoặc xét
                        duyệt phiên bản.
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    {report.conditions.map((reason) => (
                      <p key={reason} className={css.notice}>
                        {reason === 'NO_OFFICIAL_RESULT'
                          ? 'Chưa có kết quả chính thức. Chưa thể xuất báo cáo.'
                          : 'Thiếu thông tin đăng ký U21. Chưa thể xuất báo cáo.'}
                      </p>
                    ))}
                    {report.notices.map((n) => (
                      <div key={n.first} className={css.notice + ' ' + styles.wrap}>
                        <strong>
                          Chờ phân hạng · Vị trí {n.first}–{n.last} ·{' '}
                          {n.stakes.map((s) => stakes[s]).join(', ')}
                        </strong>
                        <div>{n.teams.join(', ')}</div>
                      </div>
                    ))}
                    <ReportTable report={report} />
                  </>
                )}
                <div className={css.heading}>
                  {!isSummary ? (
                    <div className={css.actions}>
                      <button
                        disabled={busy || query.page === 1}
                        onClick={() => loadPage(query.page - 1, report.previewKey)}
                      >
                        Trang trước
                      </button>
                      <span aria-live="polite">
                        {query.page} / {pages}
                      </span>
                      <button
                        disabled={busy || query.page >= pages}
                        onClick={() => loadPage(query.page + 1, report.previewKey)}
                      >
                        Trang sau
                      </button>
                    </div>
                  ) : (
                    <div />
                  )}
                  <div className={css.actions}>
                    <button disabled={busy} onClick={() => loadPage(1)}>
                      Làm mới
                    </button>
                    {isSummary ? (
                      <button
                        ref={exportButton}
                        data-primary
                        disabled={
                          busy ||
                          !report.exportable ||
                          !(report.form === 'BM5.3' && report.versionId)
                        }
                        onClick={() => setConfirmOpen(true)}
                      >
                        Xuất XLSX
                      </button>
                    ) : (
                      report.exportable && (
                        <button
                          ref={exportButton}
                          data-primary
                          disabled={busy}
                          onClick={() => setConfirmOpen(true)}
                        >
                          Xuất XLSX
                        </button>
                      )
                    )}
                  </div>
                </div>
                {(busy || done) && (
                  <p role="status">{busy ? 'Đang tạo tệp…' : 'Đã bắt đầu tải tệp XLSX.'}</p>
                )}
                <WorkspaceDialog
                  open={confirm}
                  title="Xác nhận xuất XLSX"
                  onCancel={() => setConfirmOpen(false)}
                  afterClose={() => exportButton.current?.focus()}
                  onOk={() => void exportWorkbook()}
                  okText="Tải xuống"
                  cancelText="Hủy"
                >
                  <p className={styles.wrap}>
                    {report.season.name} · {forms[form]}
                    {report.form === 'BM5.3' && report.versionNumber
                      ? ' · Phiên bản ' + report.versionNumber
                      : ''}
                  </p>
                  <p>
                    {isSummary
                      ? 'Ngày lập báo cáo ' + (date ?? '') + '. Tải bản tổng kết đã xác nhận?'
                      : 'Ngày tổng hợp ' +
                        (date ?? '') +
                        '. Tải toàn bộ báo cáo (' +
                        report.total +
                        ' dòng)?'}
                  </p>
                </WorkspaceDialog>
              </>
            )}
          </>
        )}
      </div>
    </section>
  );
}

function ReportTable({ report }: { report: Extract<Preview, { form: 'BM5.1' | 'BM5.2' }> }) {
  const headings =
    report.form === 'BM5.1'
      ? ['Hạng', 'Đội', 'Trận', 'Thắng', 'Hòa', 'Thua', 'BT', 'BB', 'HS', 'Điểm']
      : ['STT', 'Tên cầu thủ', 'Tên đội', 'Loại đăng ký', 'Tổng số bàn thắng'];
  if (report.form === 'BM5.2' && !report.rows.length) return <p>Chưa có cầu thủ ghi bàn.</p>;
  return (
    <>
      <p className={styles.scrollHint}>Cuộn ngang trong bảng để xem đủ các cột.</p>
      <div className={css.tableScroll} tabIndex={0} role="region" aria-label="Xem trước báo cáo">
        <table
          className={[css.table, css.statisticsTable, styles.report].join(' ')}
          data-form={report.form}
          aria-label={forms[report.form]}
        >
          <thead>
            <tr>
              {headings.map((h) => (
                <th scope="col" key={h}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {report.form === 'BM5.1'
              ? report.rows.map((r, i) => (
                  <tr key={i}>
                    <td>{r.rank}</td>
                    <td>{r.team}</td>
                    <td>{r.played}</td>
                    <td>{r.wins}</td>
                    <td>{r.draws}</td>
                    <td>{r.losses}</td>
                    <td>{r.goalsFor}</td>
                    <td>{r.goalsAgainst}</td>
                    <td>{r.goalDifference}</td>
                    <td>{r.points}</td>
                  </tr>
                ))
              : report.rows.map((r) => (
                  <Fragment key={r.no}>
                    {r.contexts.map((c, i) => (
                      <tr key={i}>
                        {!i && <td rowSpan={r.contexts.length}>{r.no}</td>}
                        <td>{c.name}</td>
                        <td>{c.club}</td>
                        <td>{c.category ?? 'Chưa xác định'}</td>
                        {!i && <td rowSpan={r.contexts.length}>{r.total}</td>}
                      </tr>
                    ))}
                  </Fragment>
                ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
