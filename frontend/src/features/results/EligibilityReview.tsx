import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSession } from '../../shared/http/use-session';
import { HttpFailure } from '../../shared/http/client';
import { formatDisplayDate } from '../../shared/date-format';
import { AdminSelect } from '../accounts/AdminSelect';
import { WorkspaceDialog } from '../accounts/WorkspaceDialog';
import { isResultsReadLoss } from './results-access';
import {
  normalizeResultReason,
  progressionProposalStateLabels,
  formatResultInstant,
} from './results-model';
import type { ResultsGuard } from './MatchReportEditor';
import css from './Results.module.css';

const dispositions = {
  VERIFIED_NO_IMPACT: 'Đã xác minh không ảnh hưởng',
  UC19_REQUIRED: 'Cần điều chỉnh kết quả chính thức (UC19)',
  UNRESOLVED_OUT_OF_SCOPE: 'Chưa giải quyết / ngoài phạm vi',
};
type Disposition = keyof typeof dispositions;
type ReviewDetail = {
  id: string;
  caseId: string;
  seasonId: string;
  matchId: string;
  revision: string;
  expectedCaseRevision: string;
  affectedReportVersionId: string;
  originalReportVersionNumber: number;
  assessedReportVersionId: string;
  savedAssessedReportVersionId?: string | null;
  assessedReportVersionNumber: number;
  matchLabel: string;
  player: { name: string; code: string };
  source: { kind: string; reason: string; evidence?: string; facts: unknown };
  holdState: string;
  remainingCauses: number;
  eligible: boolean;
  stale: boolean;
  currentBasisDigest: string;
  contentDigest: string | null;
  proposedDisposition: Disposition | null;
  evidence: string;
  rationale: string;
  state: string | null;
  versionNumber: number | null;
  allowedActions: string[];
  contributors?: { id: string; fullName: string; personnelCode: string }[];
  commandProof?: {
    action: string;
    reason: string | null;
    before: { revision?: string; contentDigest?: string };
    after: { revision?: string; contentDigest?: string; reviewedBasisDigest?: string };
  } | null;
  versions: {
    id: string;
    versionNumber: number;
    state: string;
    disposition: Disposition | null;
    decisionReason: string | null;
  }[];
};
type CauseRow = Pick<ReviewDetail, 'id' | 'matchLabel' | 'holdState' | 'player'> & {
  sourceKind: string;
  state?: string | null;
};
type Action = 'submit' | 'decide' | 'return' | 'reject' | 'withdraw';
const actions: Record<Action, string> = {
  submit: 'Nộp thẩm định',
  decide: 'Phê duyệt thẩm định',
  return: 'Trả lại bổ sung',
  reject: 'Từ chối thẩm định',
  withdraw: 'Rút thẩm định',
};
type Intent = {
  path: string;
  method: 'POST' | 'PATCH';
  body: Record<string, unknown>;
  key: string;
  targetId: string;
  targetState: string;
  critical: boolean;
};

/** Genuine source causes remain separate from their versioned independent assessments. */
export function EligibilityReview({
  seasonId,
  matchId,
  onGuardChange,
  onAccessLost,
  selection,
  onSelectionChange,
}: {
  seasonId: string;
  matchId?: string;
  onGuardChange: (guard: ResultsGuard) => void;
  onAccessLost: () => void;
  selection?: { id: string; version: boolean };
  onSelectionChange?: (id?: string, version?: boolean) => void;
}) {
  const { client, store, epoch } = useSession();
  const [list, setList] = useState<{ items: CauseRow[]; total: number }>();
  const [page, setPage] = useState(1);
  const [detail, setDetail] = useState<ReviewDetail>();
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [evidence, setEvidence] = useState('');
  const [rationale, setRationale] = useState('');
  const [disposition, setDisposition] = useState<Disposition>('UNRESOLVED_OUT_OF_SCOPE');
  const [busy, setBusy] = useState(false);
  const [unknown, setUnknown] = useState(false);
  const [stale, setStale] = useState(false);
  const [dialog, setDialog] = useState<Action>();
  const [reason, setReason] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [committed, setCommitted] = useState<string | null>(null);
  const [refreshError, setRefreshError] = useState('');
  const acknowledged = useRef<string | null>(null);
  const intent = useRef<Intent | null>(null);
  const flight = useRef(false);
  const generation = useRef(0);
  const mounted = useRef(true);
  const sessionLost = useRef(false);
  const originalEpoch = useRef(epoch);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const live = useCallback(
    () =>
      mounted.current &&
      !sessionLost.current &&
      originalEpoch.current === epoch &&
      store.getSnapshot().epoch === epoch,
    [store, epoch],
  );
  useEffect(
    () =>
      store.subscribe(() => {
        if (store.getSnapshot().epoch === originalEpoch.current) return;
        sessionLost.current = true;
        ++generation.current;
        intent.current = null;
        acknowledged.current = null;
        setDetail(undefined);
        setList(undefined);
        setEvidence('');
        setRationale('');
        setDialog(undefined);
        setError('');
        setNotice('');
        setCommitted(null);
        setUnknown(false);
        setBusy(false);
        onGuardChange({ dirty: false, locked: false });
        onAccessLost();
      }),
    [store, onGuardChange, onAccessLost],
  );
  const canEdit =
    !!detail &&
    (detail.allowedActions.includes('CREATE') || detail.allowedActions.includes('SAVE'));
  const dirty =
    canEdit &&
    (evidence !== detail?.evidence ||
      rationale !== detail?.rationale ||
      disposition !== (detail?.proposedDisposition ?? 'UNRESOLVED_OUT_OF_SCOPE'));
  useEffect(() => {
    onGuardChange({
      dirty: !committed && dirty,
      locked: busy || unknown || !!committed || detailLoading,
    });
  }, [dirty, busy, unknown, committed, detailLoading, onGuardChange]);
  const fail = useCallback(
    (err: unknown) => {
      if (!live()) return;
      if (isResultsReadLoss(err)) {
        ++generation.current;
        setDetail(undefined);
        setList(undefined);
        setEvidence('');
        setRationale('');
        intent.current = null;
        onAccessLost();
        return;
      }
      setError(err instanceof Error ? err.message : 'Không thể tải thẩm định.');
    },
    [live, onAccessLost],
  );
  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({
      page: String(page),
      pageSize: '50',
      ...(matchId ? { matchId } : {}),
    });
    void Promise.resolve()
      .then(() => {
        if (!active || !live()) return null;
        setLoading(true);
        return client.request<{ items: CauseRow[] }>(
          `/seasons/${seasonId}/result-eligibility-reviews?${params}`,
        );
      })
      .then((res) => {
        if (res && active && live()) {
          const meta = res.meta as { total?: unknown } | undefined;
          if (!Number.isSafeInteger(meta?.total) || (meta!.total as number) < 0)
            throw new HttpFailure(0, 'INVALID_INPUT');
          setList({ items: res.data.items, total: meta!.total as number });
        }
      })
      .catch((err) => {
        if (active) fail(err);
      })
      .finally(() => {
        if (active && live()) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [client, seasonId, matchId, page, attempt, live, fail]);

  const load = useCallback(
    async (id: string, version = false) => {
      const current = ++generation.current;
      setDetailLoading(true);
      try {
        const res = await client.request<ReviewDetail>(
          `/${version ? 'result-eligibility-review-versions' : 'result-eligibility-reviews'}/${id}`,
        );
        if (!live() || current !== generation.current) return;
        if (res.data.seasonId !== seasonId || (matchId && res.data.matchId !== matchId))
          throw new HttpFailure(404, 'NOT_FOUND');
        setDetail(res.data);
        setEvidence(res.data.evidence);
        setRationale(res.data.rationale);
        setDisposition(res.data.proposedDisposition ?? 'UNRESOLVED_OUT_OF_SCOPE');
        setStale(false);
        setError('');
        setRefreshError('');
        acknowledged.current = null;
        setCommitted(null);
      } catch (err) {
        if (current === generation.current) {
          if (acknowledged.current && !isResultsReadLoss(err) && live())
            setRefreshError('Đã ghi nhận, nhưng chưa tải được bản hiện tại.');
          else fail(err);
        }
      } finally {
        if (live() && current === generation.current) setDetailLoading(false);
      }
    },
    [client, live, fail, seasonId, matchId],
  );
  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active && selection?.id) return load(selection.id, selection.version);
    });
    return () => {
      active = false;
    };
  }, [selection?.id, selection?.version, load]);
  function select(id: string, version = false) {
    if (onSelectionChange) onSelectionChange(id, version);
    else void load(id, version);
  }

  async function send(command: Intent) {
    if (flight.current || !live()) return;
    flight.current = true;
    setBusy(true);
    setError('');
    try {
      const res = await client.request<{ id: string; revision: string }>(command.path, {
        method: command.method,
        body: command.body,
        requestKey: command.key,
      });
      if (!live()) return;
      if (
        !res.data ||
        typeof res.data !== 'object' ||
        typeof res.data.id !== 'string' ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
          res.data.id,
        ) ||
        typeof res.data.revision !== 'string' ||
        !/^[1-9][0-9]*$/.test(res.data.revision) ||
        (command.targetId && res.data.id !== command.targetId)
      )
        throw new HttpFailure(0, 'UNKNOWN_OUTCOME', undefined, true);
      intent.current = null;
      setUnknown(false);
      setDialog(undefined);
      setNotice('Đã ghi nhận thẩm định.');
      acknowledged.current = res.data.id;
      setCommitted(res.data.id);
      setAttempt((n) => n + 1);
      await load(res.data.id, true);
      onSelectionChange?.(res.data.id, true);
    } catch (err) {
      if (!live()) return;
      if (err instanceof HttpFailure && err.unknownOutcome) {
        setUnknown(true);
        setError('Chưa biết kết quả ghi nhận. Đối chiếu lại đúng lệnh đã gửi.');
      } else {
        intent.current = null;
        setUnknown(false);
        if (err instanceof HttpFailure && err.status === 409) setStale(true);
        fail(err);
      }
    } finally {
      flight.current = false;
      if (live()) setBusy(false);
    }
  }
  function save() {
    if (!detail || busy || unknown || stale || committed || detailLoading) return;
    const e = normalizeResultReason(evidence),
      r = normalizeResultReason(rationale);
    if (!e || !r) {
      setError('Cần nhập bằng chứng và nhận định thẩm định.');
      return;
    }
    const editing = detail.state === 'DRAFT';
    const body = {
      expectedCaseRevision: detail.expectedCaseRevision,
      assessedReportVersionId: detail.assessedReportVersionId,
      proposedDisposition: disposition,
      evidence: e,
      rationale: r,
      ...(editing
        ? {
            expectedRevision: detail.revision,
            reviewedContentDigest: detail.contentDigest,
            reviewedBasisDigest: detail.currentBasisDigest,
          }
        : detail.versions[0]
          ? { predecessorVersionId: detail.versions[0].id }
          : {}),
    };
    intent.current = {
      path: editing
        ? `/result-eligibility-review-versions/${detail.id}`
        : `/result-eligibility-reviews/${detail.caseId}/versions`,
      method: editing ? 'PATCH' : 'POST',
      body: structuredClone(body),
      key: crypto.randomUUID(),
      critical: !editing,
      targetId: editing ? detail.id : '',
      targetState: 'DRAFT',
    };
    void send(intent.current);
  }
  function confirm() {
    if (!detail || !dialog || busy || unknown || stale || dirty || committed || detailLoading)
      return;
    const processing = ['return', 'reject', 'withdraw'].includes(dialog);
    if (processing && !normalizeResultReason(reason)) {
      setError('Cần nhập lý do xử lý.');
      return;
    }
    const body = {
      expectedRevision: detail.revision,
      expectedCaseRevision: detail.expectedCaseRevision,
      ...(dialog === 'submit' ? {} : { submittedVersionId: detail.id }),
      ...(processing
        ? { reason: normalizeResultReason(reason) }
        : {
            reviewedContentDigest: detail.contentDigest,
            reviewedBasisDigest: detail.currentBasisDigest,
          }),
    };
    intent.current = {
      path: `/result-eligibility-review-versions/${detail.id}/${dialog}`,
      method: 'POST',
      body,
      key: crypto.randomUUID(),
      critical: dialog === 'decide',
      targetId: detail.id,
      targetState: (
        {
          submit: 'PENDING',
          decide: 'APPROVED',
          return: 'RETURNED',
          reject: 'REJECTED',
          withdraw: 'WITHDRAWN',
        } as const
      )[dialog],
    };
    void send(intent.current);
  }
  async function reconcile() {
    const command = intent.current;
    if (!command || busy || !live()) return;
    if (command.critical) {
      void send(command);
      return;
    }
    setBusy(true);
    try {
      const res = await client.request<ReviewDetail>(
        `/result-eligibility-review-versions/${command.targetId}`,
      );
      if (!live()) return;
      const proof = res.data.commandProof;
      const expectedAction =
        command.method === 'PATCH'
          ? 'RESULT_ELIGIBILITY_REVIEW_DRAFT_REVISED'
          : (
              {
                PENDING: 'RESULT_ELIGIBILITY_REVIEW_SUBMITTED',
                RETURNED: 'RESULT_ELIGIBILITY_REVIEW_RETURNED',
                REJECTED: 'RESULT_ELIGIBILITY_REVIEW_REJECTED',
                WITHDRAWN: 'RESULT_ELIGIBILITY_REVIEW_WITHDRAWN',
              } as Record<string, string>
            )[command.targetState];
      const exactProof =
        proof?.action === expectedAction &&
        proof.before.revision === command.body.expectedRevision &&
        proof.after.revision === res.data.revision;
      const exactContent =
        command.method === 'PATCH'
          ? res.data.evidence === command.body.evidence &&
            res.data.rationale === command.body.rationale &&
            res.data.proposedDisposition === command.body.proposedDisposition &&
            res.data.savedAssessedReportVersionId === command.body.assessedReportVersionId &&
            proof?.before.contentDigest === command.body.reviewedContentDigest &&
            proof?.after.reviewedBasisDigest === command.body.reviewedBasisDigest
          : command.targetState === 'PENDING'
            ? proof?.after.contentDigest === command.body.reviewedContentDigest &&
              proof?.after.reviewedBasisDigest === command.body.reviewedBasisDigest
            : proof?.reason === command.body.reason;
      const applied =
        res.data.state === command.targetState &&
        BigInt(res.data.revision) === BigInt(String(command.body.expectedRevision)) + 1n &&
        exactProof &&
        exactContent;
      if (applied) {
        intent.current = null;
        setUnknown(false);
        setDialog(undefined);
        setNotice('Đã đối chiếu bản đã ghi nhận.');
        acknowledged.current = command.targetId;
        setCommitted(command.targetId);
        await load(command.targetId, true);
        setAttempt((n) => n + 1);
      } else if (res.data.revision === command.body.expectedRevision) {
        setBusy(false);
        void send(command);
      } else {
        intent.current = null;
        setUnknown(false);
        setStale(true);
        setError('Bản hiện tại đã thay đổi. Cần tải lại và xem xét.');
      }
    } catch (err) {
      fail(err);
    } finally {
      if (live()) setBusy(false);
    }
  }
  const options = useMemo(
    () => Object.entries(dispositions).map(([value, label]) => ({ value, label })),
    [],
  );
  const locked = busy || unknown || !!committed || detailLoading;
  return (
    <section className={css.panel} aria-label="Thẩm định ảnh hưởng tư cách thi đấu">
      <h2>Ảnh hưởng tư cách thi đấu</h2>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {refreshError && <p role="alert">{refreshError}</p>}
      {committed && (
        <button disabled={busy || detailLoading} onClick={() => void load(committed, true)}>
          Tải lại bản đã ghi nhận
        </button>
      )}
      {(loading || detailLoading) && <p role="status">Đang tải thẩm định…</p>}
      {unknown && (
        <button disabled={busy} onClick={() => void reconcile()}>
          Đối chiếu kết quả đã gửi
        </button>
      )}
      {!detail && (
        <>
          {!loading && !list && (
            <button onClick={() => setAttempt((n) => n + 1)}>Thử tải lại</button>
          )}
          {list?.items.length === 0 && <p>Chưa có nguyên nhân cần thẩm định.</p>}
          {list?.items.map((row, index) => (
            <div className={css.heading} key={row.id}>
              <div>
                <strong>{row.matchLabel}</strong>
                <p>
                  {row.player.name} · {row.player.code} ·{' '}
                  {row.sourceKind === 'PLAYER_MASTER_CORRECTION'
                    ? 'Hồ sơ cầu thủ'
                    : 'Đăng ký thi đấu'}
                </p>
                <p>
                  {row.holdState === 'OPEN'
                    ? 'Đang giữ điều kiện tổng kết'
                    : 'Đã xác minh ảnh hưởng'}
                </p>
                <p>
                  Thẩm định:{' '}
                  {row.state
                    ? progressionProposalStateLabels[
                        row.state as keyof typeof progressionProposalStateLabels
                      ]
                    : 'Chưa có đề nghị'}
                </p>
              </div>
              <button
                aria-label={`Xem ảnh hưởng · ${row.player.name} · ${row.player.code} · ${row.matchLabel} · Nguyên nhân ${(page - 1) * 50 + index + 1}`}
                onClick={() => select(row.id)}
              >
                Xem ảnh hưởng
              </button>
            </div>
          ))}
          {!!list && list.total > 50 && (
            <div className={css.inlineActions}>
              <button disabled={page === 1 || loading} onClick={() => setPage((n) => n - 1)}>
                Trang trước
              </button>
              <span>Trang {page}</span>
              <button
                disabled={page * 50 >= list.total || loading}
                onClick={() => setPage((n) => n + 1)}
              >
                Trang sau
              </button>
            </div>
          )}
        </>
      )}
      {detail && (
        <>
          <div className={css.inlineActions}>
            <button
              disabled={dirty || locked}
              onClick={() => {
                ++generation.current;
                setDetail(undefined);
                setError('');
                onSelectionChange?.();
              }}
            >
              Danh sách ảnh hưởng
            </button>
            <button disabled={locked} onClick={() => void load(detail.id, !!detail.state)}>
              {dirty || stale ? 'Bỏ thay đổi và tải bản hiện tại' : 'Tải lại căn cứ'}
            </button>
          </div>
          <h3>{detail.matchLabel}</h3>
          {!!detail.contributors?.length && (
            <p>
              Người lập và chỉnh sửa thẩm định:{' '}
              {detail.contributors.map((c) => `${c.fullName} · ${c.personnelCode}`).join('; ')}
            </p>
          )}
          <div className={css.grid}>
            <dl className={css.facts}>
              <div>
                <dt>Cầu thủ</dt>
                <dd>
                  {detail.player.name} · {detail.player.code}
                </dd>
              </div>
              <div>
                <dt>Nguồn sửa</dt>
                <dd>
                  {detail.source.kind === 'PLAYER_MASTER_CORRECTION'
                    ? 'Hồ sơ cầu thủ'
                    : 'Đăng ký thi đấu'}
                </dd>
              </div>
              <div>
                <dt>Biên bản bị ảnh hưởng ban đầu</dt>
                <dd>Phiên bản {detail.originalReportVersionNumber}</dd>
              </div>
              <div>
                <dt>Biên bản đang thẩm định</dt>
                <dd>Phiên bản {detail.assessedReportVersionNumber ?? 'chưa tải được'}</dd>
              </div>
            </dl>
            <div>
              <h3>Căn cứ sửa nguồn</h3>
              <p>{detail.source.reason}</p>
              {detail.source.evidence && <p>{detail.source.evidence}</p>}
              <SourceFacts facts={detail.source.facts} />
            </div>
          </div>
          <p role="status">
            {detail.holdState === 'OPEN'
              ? 'Ảnh hưởng này đang giữ điều kiện tổng kết.'
              : 'Ảnh hưởng này đã được xác minh.'}{' '}
            Còn {detail.remainingCauses} nguyên nhân chưa giải quyết.
          </p>
          {!detail.eligible && (
            <p role="alert">
              Nguồn hiện tại chưa chứng minh cầu thủ đủ điều kiện tại giờ bắt đầu trận. Chưa thể xác
              nhận không ảnh hưởng.
            </p>
          )}
          {(stale || detail.stale) && (
            <p role="alert">Căn cứ đã thay đổi. Tải lại và xem xét trước khi xử lý.</p>
          )}
          <div className={css.grid}>
            <AdminSelect
              label="Kết luận đề xuất"
              hideLabel={false}
              value={disposition}
              options={options}
              disabled={!canEdit || locked || stale}
              onChange={(value) => setDisposition(value as Disposition)}
            />
            <p>
              {disposition === 'VERIFIED_NO_IMPACT'
                ? 'Chỉ gỡ giữ khi nguồn hiện tại chứng minh không có vi phạm.'
                : 'Nguyên nhân tiếp tục giữ điều kiện tổng kết cho đến khi có thẩm định hợp lệ.'}
            </p>
            <label>
              Bằng chứng
              <textarea
                value={evidence}
                maxLength={2000}
                disabled={!canEdit || locked || stale}
                onChange={(e) => setEvidence(e.target.value)}
              />
            </label>
            <label>
              Nhận định thẩm định
              <textarea
                value={rationale}
                maxLength={2000}
                disabled={!canEdit || locked || stale}
                onChange={(e) => setRationale(e.target.value)}
              />
            </label>
          </div>
          <div className={css.inlineActions}>
            {canEdit && (
              <button data-primary disabled={locked || stale} onClick={save}>
                Lưu thẩm định
              </button>
            )}
            {(Object.entries(actions) as [Action, string][])
              .filter(([action]) => detail.allowedActions.includes(action.toUpperCase()))
              .map(([action, label]) => (
                <button
                  key={action}
                  data-primary={action === 'decide' || undefined}
                  disabled={dirty || locked || stale}
                  onClick={() => {
                    setReason('');
                    setError('');
                    setDialog(action);
                  }}
                >
                  {label}
                </button>
              ))}
          </div>
          {detail.versions.length > 0 && (
            <div>
              <h3>Lịch sử thẩm định</h3>
              {detail.versions.map((v) => (
                <div key={v.id}>
                  <button disabled={dirty || locked} onClick={() => select(v.id, true)}>
                    Thẩm định {v.versionNumber} ·{' '}
                    {progressionProposalStateLabels[
                      v.state as keyof typeof progressionProposalStateLabels
                    ] ?? v.state}
                  </button>
                  <p>
                    {v.disposition && dispositions[v.disposition]}
                    {v.decisionReason ? ` · ${v.decisionReason}` : ''}
                  </p>
                </div>
              ))}
              {detail.state && (
                <button disabled={dirty || locked} onClick={() => select(detail.caseId)}>
                  Xem nguyên nhân và lập bản kế tiếp
                </button>
              )}
            </div>
          )}
        </>
      )}
      <WorkspaceDialog
        open={!!dialog}
        title={dialog ? actions[dialog] : ''}
        footer={null}
        closable={!locked}
        mask={{ closable: false }}
        onCancel={() => {
          if (!locked) setDialog(undefined);
        }}
      >
        {detail && dialog && (
          <div className={css.form}>
            <p>
              {detail.matchLabel} · Thẩm định {detail.versionNumber}
            </p>
            <p>{dispositions[detail.proposedDisposition ?? 'UNRESOLVED_OUT_OF_SCOPE']}</p>
            <p>{detail.evidence}</p>
            <p>{detail.rationale}</p>
            {['return', 'reject', 'withdraw'].includes(dialog) && (
              <label>
                Lý do xử lý
                <textarea
                  value={reason}
                  disabled={locked}
                  maxLength={2000}
                  onChange={(e) => setReason(e.target.value)}
                />
              </label>
            )}
            {error && <p role="alert">{error}</p>}
            <div className={css.inlineActions}>
              <button disabled={locked} onClick={() => setDialog(undefined)}>
                Hủy
              </button>
              <button data-primary disabled={locked || stale} onClick={confirm}>
                {actions[dialog]}
              </button>
              {unknown && (
                <button disabled={busy} onClick={() => void reconcile()}>
                  Đối chiếu kết quả đã gửi
                </button>
              )}
            </div>
          </div>
        )}
      </WorkspaceDialog>
    </section>
  );
}

function SourceFacts({ facts }: { facts: unknown }) {
  if (!facts || typeof facts !== 'object' || Array.isArray(facts)) return null;
  const value = facts as { before?: Record<string, unknown>; after?: Record<string, unknown> };
  if (!value.before || !value.after) return null;
  const labels: Record<string, string> = {
    birthDate: 'Ngày sinh',
    fullName: 'Họ tên',
    nationalityCode: 'Quốc tịch',
    positionCode: 'Vị trí',
    shirtNumber: 'Số áo',
    playingStart: 'Bắt đầu hiệu lực',
    playingEnd: 'Kết thúc hiệu lực',
    playingDisposition: 'Trạng thái hiệu lực',
    homegrownFinding: 'Đáp ứng điều kiện đào tạo trong nước',
    u21Finding: 'Thuộc diện U21',
  };
  const display = (key: string, item: unknown) =>
    key === 'playingDisposition' && typeof item === 'string'
      ? ((
          {
            ACTIVE: 'Giữ hiệu lực hợp lệ',
            RECORDED_ERRONEOUS: 'Thu hồi hiệu lực do quyết định sai sót',
            ENDED_BY_CORRECTION: 'Chấm dứt hiệu lực theo đính chính',
            CANCELLED_BEFORE_EFFECTIVITY: 'Hủy trước hiệu lực',
          } as Record<string, string>
        )[item] ?? item)
      : (key === 'playingStart' || key === 'playingEnd') && typeof item === 'string'
        ? formatResultInstant(item)
        : key === 'birthDate' && typeof item === 'string'
          ? formatDisplayDate(item)
          : typeof item === 'boolean'
            ? item
              ? 'Có'
              : 'Không'
            : String(item ?? 'Chưa có');
  return (
    <dl className={css.facts}>
      {Object.keys(value.before).map((key) => (
        <div key={key}>
          <dt>{labels[key] ?? 'Thông tin nguồn'}</dt>
          <dd>
            {display(key, value.before![key])} → {display(key, value.after![key])}
          </dd>
        </div>
      ))}
    </dl>
  );
}
