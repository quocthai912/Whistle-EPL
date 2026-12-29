import { useEffect, useRef, useState } from 'react';
import { useSession } from '../../shared/http/use-session';
import { HttpFailure } from '../../shared/http/client';
import { formatDisplayDate } from '../../shared/date-format';
import { RankingDraft } from './RankingDraft';
import { RankingHistory } from './RankingHistory';
import { WorkspaceDialog } from '../accounts/WorkspaceDialog';
import css from '../results/Results.module.css';
import styles from './Reports.module.css';
import {
  ranking,
  command,
  labels,
  title,
  type Item,
  type Version,
  type History,
  type HistoryFilter,
  type Catalog,
  type Command,
  type Basis,
} from './ranking';

export type Tab = 'preview' | 'prepare' | 'review' | 'history';
type Selection = {
  item?: Item;
  caseId?: string;
  versionId?: string;
  check?: boolean;
  filter?: HistoryFilter;
};
type View = Selection & { catalog: Catalog; history?: History; version?: Version };
type Names = (id: string) => string;
type Props = { seasonId: string; tab: Tab; onDone: () => void; lock: (busy: boolean) => void };
function scopeIdentity(item: Item) {
  const { clubIds, positions, stakes } = item.scope;
  return JSON.stringify([
    item.kind,
    [...clubIds].sort(),
    [...positions].sort((a, b) => a - b),
    [...stakes].sort(),
  ]);
}
function identity(item: Item) {
  return JSON.stringify([item.caseId, scopeIdentity(item)]);
}

export function RankingReview({ seasonId, tab, onDone, lock }: Props) {
  const { client } = useSession();
  const api = ranking(client, seasonId);
  const [selected, select] = useState<Selection>({});
  const [view, setView] = useState<View>();
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState<Command>();
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [release, setRelease] = useState<'return' | 'withdraw'>();
  const [editing, setEditing] = useState(false);
  const [reason, setReason] = useState('');
  const sending = useRef(false),
    active = useRef(true);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const restoreEdit = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  useEffect(() => {
    const controller = new AbortController(),
      signal = controller.signal;
    const read = ranking(client, seasonId);
    async function load() {
      const catalog = await read.list(signal);
      const items = catalog.items;
      const cases =
        catalog.history ??
        items
          .filter((i) => i.caseId)
          .map((i) => ({ id: i.caseId!, scope: i.scope, reviewStatus: i.state }));
      const item = selected.caseId
        ? items.find((i) => i.caseId === selected.caseId)
        : selected.item
          ? (items.find((i) => selected.item && identity(i) === identity(selected.item)) ??
            (!selected.item.caseId
              ? items.find(
                  (i) => selected.item && scopeIdentity(i) === scopeIdentity(selected.item),
                )
              : undefined))
          : tab === 'review'
            ? items.find((i) => i.state === 'SUBMITTED')
            : tab === 'prepare'
              ? (items.find((i) => i.state === 'DRAFT' || i.sourceKey) ??
                items.find((i) => i.state !== 'SUBMITTED'))
              : undefined;
      const caseId = selected.caseId ?? (tab === 'history' ? cases[0]?.id : item?.caseId);
      const versionId = selected.versionId ?? (tab === 'history' ? undefined : item?.versionId);
      const history = caseId ? await read.history(caseId, signal, selected.filter) : undefined;
      const version =
        caseId && versionId ? await read.detail(caseId, versionId, signal) : undefined;
      if (!signal.aborted) {
        if (selected.check) {
          setEditing(false);
          setReason('');
        }
        setUncertain(undefined);
        setBusy(false);
        lock(false);
        setView({
          catalog: {
            ...catalog,
            history: cases.map((c) => ({ ...c, reviewStatus: c.reviewStatus ?? '' })),
          },
          caseId,
          item,
          history,
          version,
        });
      }
    }
    void load().catch((e) => {
      if (!signal.aborted) {
        setBusy(false);
        if (e instanceof HttpFailure && [401, 403, 404].includes(e.status)) {
          setView(undefined);
          setUncertain(undefined);
          lock(false);
          setError(e.message);
          return;
        }
        setError(
          selected.check
            ? 'Không thể kiểm tra kết quả. Vui lòng thử lại.'
            : e instanceof HttpFailure
              ? e.message
              : 'Không thể tải hồ sơ phân hạng.',
        );
      }
    });
    return () => controller.abort();
  }, [client, seasonId, selected, tab, lock]);
  function navigate(next: Selection, notice = '') {
    setEditing(false);
    setView(undefined);
    select(next);
    setMessage('');
    setError(notice);
    setRelease(undefined);
    setReason('');
    setUncertain(undefined);
    heading.current?.focus();
  }
  async function send(cmd: Command) {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    lock(true);
    let pending = false;
    setError('');
    setMessage('');
    try {
      const result = await api.write(cmd);
      if (!active.current) return;
      setUncertain(undefined);
      if (result.state === 'APPROVED') {
        onDone();
        return;
      }
      navigate({ caseId: result.caseId, versionId: result.versionId });
      setMessage('Đã cập nhật hồ sơ · ' + labels[result.state]);
    } catch (e) {
      if (!active.current) return;
      if (e instanceof HttpFailure && [401, 403, 404].includes(e.status)) {
        setView(undefined);
        setRelease(undefined);
        setUncertain(undefined);
        setError(e.message);
      } else if (e instanceof HttpFailure && e.status === 409) {
        navigate(
          { item: view?.item, caseId: view?.caseId, versionId: view?.version?.versionId },
          e.code === 'REVISION_CONFLICT'
            ? 'Phiên bản đã thay đổi. Vui lòng xem lại.'
            : e.code === 'BASIS_CHANGED'
              ? 'Căn cứ xét duyệt đã thay đổi. Vui lòng xem lại.'
              : e.message,
        );
      } else if (!(e instanceof HttpFailure) || e.unknownOutcome || e.status >= 500) {
        pending = true;
        setUncertain(cmd);
        setRelease(undefined);
        setError('Chưa xác định được kết quả. Kiểm tra lại hồ sơ trước khi tiếp tục.');
      } else {
        setError(e.message);
        setRelease(undefined);
        setUncertain(undefined);
      }
    } finally {
      sending.current = false;
      if (active.current) {
        setBusy(false);
        lock(pending);
      }
    }
  }
  const v = view?.version,
    history = view?.history,
    item = view?.item;
  const name: Names = (id) =>
    view?.catalog.clubs?.find((c) => c.id === id)?.name ?? 'Chưa tải được tên đội';
  const caption =
    tab === 'review'
      ? 'Xét duyệt phân hạng'
      : tab === 'history'
        ? 'Lịch sử phân hạng'
        : 'Lập hồ sơ phân hạng';
  const items =
    view?.catalog.items.filter((i) =>
      tab === 'review' ? i.state === 'SUBMITTED' : i.state !== 'SUBMITTED',
    ) ?? [];
  return (
    <>
      <h2 ref={heading} tabIndex={-1}>
        {caption}
      </h2>
      {error && (
        <div role="alert" className={css.error}>
          {error}
        </div>
      )}
      {message && (
        <div role="status" className={css.notice}>
          {message}
        </div>
      )}
      {busy && <p role="status">Đang xử lý…</p>}
      {view?.catalog.sourceUnavailable && (
        <div role="alert" className={css.notice}>
          Chưa thể xác minh nguồn thống kê. Chỉ hiển thị hồ sơ đang xử lý và lịch sử.
          <button disabled={busy || !!uncertain} onClick={() => navigate({})}>
            Tải lại
          </button>
        </div>
      )}
      {uncertain && (
        <div className={css.actions}>
          {uncertain.method === 'POST' && (
            <button disabled={busy} onClick={() => void send(uncertain)}>
              Thử lại cùng yêu cầu
            </button>
          )}
          <button
            disabled={busy}
            onClick={() => {
              setBusy(true);
              setError('');
              select({
                item,
                caseId: view?.caseId,
                versionId: uncertain.path ? v?.versionId : undefined,
                check: true,
              });
            }}
          >
            Tải lại hồ sơ
          </button>
        </div>
      )}
      {!view ? (
        error ? (
          <button onClick={() => navigate({})}>Tải lại</button>
        ) : (
          <p role="status">Đang tải hồ sơ…</p>
        )
      ) : (
        <fieldset className={css.fieldset} disabled={busy || !!uncertain}>
          {tab === 'history' ? (
            <>
              <div className={css.actions}>
                {view.catalog.history?.map((c, i) => (
                  <button
                    key={c.id}
                    data-primary={c.id === view.caseId || undefined}
                    onClick={() => navigate({ caseId: c.id })}
                  >
                    Hồ sơ {i + 1} · {title(c.scope)} · {labels[c.reviewStatus]}
                  </button>
                ))}
              </div>
              {!history ? (
                <p>Chưa có lịch sử phân hạng.</p>
              ) : (
                <div className={css.actions}>
                  {history.versions.map((row, i) => (
                    <button
                      key={row.versionId}
                      data-primary={v?.versionId === row.versionId || undefined}
                      onClick={() =>
                        navigate({
                          caseId: history.caseId,
                          versionId: row.versionId,
                          filter: selected.filter,
                        })
                      }
                    >
                      Phiên bản {row.versionNumber ?? history.versions.length - i} ·{' '}
                      {row.state === 'APPROVED' ? 'Đã duyệt' : labels[row.state]}
                    </button>
                  ))}
                </div>
              )}
            </>
          ) : (
            <>
              {items.some((candidate) => candidate !== item) && (
                <div className={css.actions}>
                  {items.map((i) => (
                    <button
                      key={identity(i)}
                      data-primary={item === i || undefined}
                      onClick={() => navigate({ item: i })}
                    >
                      {title(i.scope)} ·{' '}
                      {i.kind === 'DISPOSITION'
                        ? 'Không còn cần phân hạng'
                        : (labels[i.state ?? ''] ?? 'Chờ phân hạng')}
                    </button>
                  ))}
                </div>
              )}
              {!v && !item && !view.catalog.sourceUnavailable && (
                <p>
                  {tab === 'review'
                    ? 'Không có hồ sơ chờ phê duyệt.'
                    : 'Chưa có nhóm cần phân hạng.'}
                </p>
              )}
            </>
          )}
          {v && (
            <>
              <VersionFacts v={v} name={name} versions={history?.versions ?? []} />
              {editing ? (
                <RankingDraft
                  editing={v}
                  item={v}
                  name={name}
                  save={(cmd) => void send(cmd)}
                  cancel={() => {
                    restoreEdit.current = true;
                    setEditing(false);
                  }}
                />
              ) : (
                tab !== 'history' && (
                  <div className={css.actions}>
                    {v.allowedActions?.map(({ action }) => {
                      if (action === 'edit')
                        return (
                          <button
                            key={action}
                            ref={(button) => {
                              if (button && restoreEdit.current) {
                                restoreEdit.current = false;
                                button.focus();
                              }
                            }}
                            onClick={() => setEditing(true)}
                          >
                            Chỉnh sửa
                          </button>
                        );
                      if (action === 'withdraw' || action === 'return')
                        return (
                          <button
                            key={action}
                            onClick={(e) => {
                              trigger.current = e.currentTarget;
                              setRelease(action);
                            }}
                          >
                            {action === 'withdraw' ? 'Rút hồ sơ' : 'Trả lại'}
                          </button>
                        );
                      return (
                        <button
                          key={action}
                          data-primary
                          onClick={() => void send(command(v, action))}
                        >
                          {action === 'approve' ? 'Phê duyệt' : 'Gửi xét duyệt'}
                        </button>
                      );
                    })}
                  </div>
                )
              )}
            </>
          )}
          {tab === 'prepare' &&
            item?.sourceKey &&
            (!selected.versionId || selected.check || v?.state === 'WITHDRAWN') && (
              <RankingDraft
                key={identity(item)}
                item={item}
                prior={history?.versions.find((r) => r.versionId === item.priorDecisionVersionId)}
                name={name}
                save={(cmd) => void send(cmd)}
              />
            )}
          {tab === 'prepare' && item && !item.sourceKey && !v && (
            <p className={css.notice}>
              {title(item.scope)} · {item.scope.clubIds.map(name).join(', ')} · Hiện chưa thể lập hồ
              sơ cho nhóm này.
            </p>
          )}
          {tab === 'history' && history?.actions && (
            <RankingHistory
              history={history}
              filter={selected.filter}
              change={(filter) =>
                navigate({ caseId: history.caseId, versionId: v?.versionId, filter })
              }
            />
          )}
          {history?.comparisons?.map((c) => (
            <section key={c.id} className={styles.comparison}>
              <h3>
                {c.outcome === 'UNCHANGED' ? 'Giữ nguyên quyết định' : 'Xem xét lại sau điều chỉnh'}
              </h3>
              <Comparison before={c.beforeFacts} after={c.afterFacts} name={name} />
              {c.newScopes.map((scope) => (
                <p key={title(scope)}>
                  {title(scope)} · {scope.clubIds.map(name).join(', ')}
                </p>
              ))}
            </section>
          ))}
        </fieldset>
      )}
      {v && (
        <WorkspaceDialog
          open={!!release}
          title={release === 'return' ? 'Trả lại hồ sơ' : 'Rút hồ sơ'}
          okText="Xác nhận"
          cancelText="Hủy"
          confirmLoading={busy}
          okButtonProps={{ disabled: !reason.trim() }}
          onCancel={() => {
            if (!busy) {
              setRelease(undefined);
              setReason('');
            }
          }}
          afterClose={() => trigger.current?.focus()}
          onOk={() => {
            if (release) void send(command(v, release, { reason }));
          }}
        >
          <p>
            {title(v.scope)} · Phiên bản {v.versionNumber}
          </p>
          <div className={css.form}>
            <label>
              Lý do
              <textarea value={reason} onChange={(e) => setReason(e.target.value)} />
            </label>
          </div>
        </WorkspaceDialog>
      )}
    </>
  );
}

function VersionFacts({ v, name, versions }: { v: Version; name: Names; versions: Version[] }) {
  const c = v.content,
    diff = c.basisDifferences;
  return (
    <>
      <div className={css.heading}>
        <h3>{title(v.scope)}</h3>
        <span className={css.badge}>{labels[v.state]}</span>
      </div>
      {Object.entries({
        'Chứng cứ gốc': c.originalEvidenceVersionId,
        'Liền trước': c.predecessorVersionId,
      }).map(([label, id]) => {
        const linked = versions.find((row) => row.versionId === id);
        return (
          linked && (
            <p key={label}>
              {label} · Phiên bản {linked.versionNumber}
            </p>
          )
        );
      })}
      <dl className={css.facts}>
        <div>
          <dt>Hồ sơ</dt>
          <dd>
            {v.kind === 'ORDER' ? 'Thứ tự phân hạng' : 'Không còn cần phân hạng'} · Phiên bản{' '}
            {v.versionNumber ?? 1}
          </dd>
        </div>
        <div>
          <dt>Người lập</dt>
          <dd>{v.preparedByName ?? 'Chưa tải được tên người lập'}</dd>
        </div>
        {c.playedOn && (
          <div>
            <dt>Ngày thi đấu</dt>
            <dd>{formatDisplayDate(c.playedOn)}</dd>
          </div>
        )}
        {c.originalReference && (
          <div>
            <dt>Biên bản gốc</dt>
            <dd>{c.originalReference}</dd>
          </div>
        )}
        {c.playoffSummary && (
          <div className={css.wide}>
            <dt>Kết quả trận phân hạng</dt>
            <dd>{c.playoffSummary}</dd>
          </div>
        )}
        <div className={css.wide}>
          <dt>{c.orderedClubIds ? 'Thứ tự đề xuất' : 'Các đội liên quan'}</dt>
          <dd>
            {(c.orderedClubIds ?? v.scope.clubIds).map((id, i) => (
              <div key={id}>
                {c.orderedClubIds && v.scope.positions[i] + '. '}
                {name(id)}
              </div>
            ))}
          </dd>
        </div>
        {Object.entries({
          'Lý do': c.reason,
          'Nhận định áp dụng': c.applicabilityFinding,
          'Người quyết định': v.decidedByName,
          'Lý do quyết định': v.decisionReason,
        }).map(
          ([k, value]) =>
            value && (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{value}</dd>
              </div>
            ),
        )}
      </dl>
      {Array.isArray(diff)
        ? diff.map((d) => <p key={d}>{d}</p>)
        : diff && <Comparison {...diff} name={name} />}
      {v.blockers?.map((b) => (
        <p key={b} className={css.notice}>
          {b}
        </p>
      ))}
    </>
  );
}
function Comparison({ before, after, name }: { before: Basis; after: Basis; name: Names }) {
  return (
    <div className={css.grid}>
      {[before, after].map((b, i) => (
        <div key={i}>
          <strong>{i ? 'Sau điều chỉnh' : 'Trước điều chỉnh'}</strong>
          {(b.members ?? b.rows)?.map((r) => (
            <p key={r.club}>
              {name(r.club)} · {r.points} điểm · HS {r.goalDifference} · BT {r.goalsFor}
              {'mutualPoints' in r && (
                <>
                  {' '}
                  · Đối đầu {r.mutualPoints} điểm, {r.awayGoals} bàn sân khách
                </>
              )}
            </p>
          ))}
        </div>
      ))}
    </div>
  );
}
