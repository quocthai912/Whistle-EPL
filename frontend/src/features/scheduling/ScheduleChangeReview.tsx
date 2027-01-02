import { useEffect, useRef, useState } from 'react';
import { WorkspaceDialog } from '../accounts/WorkspaceDialog';
import { useDialogFeedback } from '../accounts/use-dialog-feedback';
import { useSession } from '../../shared/http/use-session';
import { HttpFailure } from '../../shared/http/client';
import { isSchedulingReadLoss } from './scheduling-access';
import {
  formatScheduleInstant,
  schedulingChoices,
  type ScheduleHistoryEvent,
  type SchedulingGuard,
} from './scheduling-model';
import {
  completeChangeValidation,
  isPostponedAllocation,
  type ChangeDetail,
  type ChangeValidation,
} from './schedule-change-model';
import { ScheduleChangeComparison } from './ScheduleChangeComparison';
import { ScheduleChangeValidation } from './ScheduleChangeValidation';
import css from './Scheduling.module.css';

type Action = 'approve' | 'submit' | 'withdraw' | 'return' | 'reject';
const actions: Record<Action, { label: string; title: string; confirm: string }> = {
  approve: {
    label: 'Phê duyệt toàn bộ nhóm',
    title: 'Phê duyệt toàn bộ nhóm?',
    confirm: 'Xác nhận phê duyệt',
  },
  submit: {
    label: 'Nộp xét duyệt',
    title: 'Nộp đề nghị điều chỉnh?',
    confirm: 'Xác nhận nộp xét duyệt',
  },
  withdraw: { label: 'Rút đề nghị', title: 'Rút đề nghị đã nộp?', confirm: 'Xác nhận rút đề nghị' },
  return: {
    label: 'Trả lại bổ sung',
    title: 'Trả lại đề nghị để bổ sung?',
    confirm: 'Trả lại bổ sung',
  },
  reject: { label: 'Từ chối', title: 'Từ chối đề nghị?', confirm: 'Từ chối đề nghị' },
};
export function ScheduleChangeReview({
  detail,
  seasonName,
  editorGuard,
  onGuardChange,
  onAccessLost,
  onUpdated,
  inlineActions = false,
}: {
  detail: ChangeDetail;
  seasonName: string;
  editorGuard: SchedulingGuard;
  onGuardChange: (g: SchedulingGuard) => void;
  onAccessLost: () => void;
  onUpdated: (d: ChangeDetail) => void;
  inlineActions?: boolean;
}) {
  const { client, epoch, session } = useSession();
  const v = detail.version;
  const [action, setAction] = useState<Action>('approve'),
    [reviewed, setReviewed] = useState<ChangeDetail>();
  const [validation, setValidation] = useState<ChangeValidation>(),
    [reason, setReason] = useState(''),
    [error, setError] = useState<string>(),
    [busy, setBusy] = useState(false);
  const inFlight = useRef(false),
    key = useRef<string | undefined>(undefined);
  const frozen = useRef<
    { body: Record<string, unknown>; key?: string; epoch: number; accountId: string } | undefined
  >(undefined);
  const [recovery, setRecovery] = useState<'unknown' | 'refresh' | 'conflict' | undefined>();
  const [comparison, setComparison] = useState<ChangeDetail>();
  const [acknowledged, setAcknowledged] = useState(false);
  const outside =
    validation?.fixtures.filter((f) => f.findings.some((x) => x.code === 'OUTSIDE_SEASON')) ?? [];
  const locked = busy || recovery === 'unknown' || recovery === 'refresh';
  const [evidence, setEvidence] = useState<Record<string, { summary: string; reference: string }>>(
    {},
  );
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!reviewed) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [reviewed]);
  const overdue =
    action === 'approve'
      ? (reviewed?.version.items.filter(
          (i) => !!i.before.scheduledAt && Date.parse(i.before.scheduledAt) <= now,
        ) ?? [])
      : [];
  const form = useDialogFeedback(error);
  useEffect(() => {
    onGuardChange({ dirty: !!reviewed, locked });
  }, [reviewed, locked, onGuardChange]);
  async function open(a: Action, at: number) {
    if (editorGuard.dirty || editorGuard.locked || inFlight.current) return;
    setAction(a);
    setReviewed(detail);
    setValidation(undefined);
    setError(undefined);
    setReason('');
    setRecovery(undefined);
    setComparison(undefined);
    setAcknowledged(false);
    frozen.current = undefined;
    key.current = a === 'approve' ? crypto.randomUUID() : undefined;
    setEvidence({});
    setNow(at);
    if (a !== 'approve' && a !== 'submit') return;
    inFlight.current = true;
    setBusy(true);
    try {
      const data = (
        await client.request<ChangeValidation>(
          `/schedule-adjustment-requests/${detail.id}/validate`,
          { method: 'POST', body: { versionId: v.id, expectedRevision: v.revision } },
        )
      ).data;
      if (!completeChangeValidation(data, v))
        throw new Error(
          'Kết quả kiểm tra không bao phủ đúng toàn bộ bản đã lưu. Tải lại để xem xét.',
        );
      setValidation(data);
      if (data.currentBasisDigest !== v.currentBasisDigest) setRecovery('conflict');
    } catch (e) {
      if (isSchedulingReadLoss(e)) onAccessLost();
      else setError(e instanceof Error ? e.message : 'Không thể kiểm tra đề nghị.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  const needsReason = action === 'return' || action === 'reject';
  function correctInput() {
    if (recovery) return;
    setError(undefined);
    frozen.current = undefined;
    key.current = action === 'approve' ? crypto.randomUUID() : undefined;
  }
  const ready =
    !busy &&
    !recovery &&
    (action !== 'approve' || outside.length === 0 || acknowledged) &&
    !error &&
    overdue.every((i) => {
      const e = evidence[i.matchId];
      return (
        !!e?.summary.trim() &&
        [...e.summary.normalize('NFC').trim()].length <= 2000 &&
        [...e.reference.normalize('NFC').trim()].length <= 500
      );
    }) &&
    (!needsReason || (!!reason.trim() && [...reason.normalize('NFC').trim()].length <= 2000)) &&
    ((action !== 'approve' && action !== 'submit') ||
      (!!validation?.isValid &&
        validation.errorCount === 0 &&
        validation.currentBasisDigest === reviewed?.version.currentBasisDigest));
  async function execute() {
    if (inFlight.current || !reviewed || (!frozen.current && !ready)) return;
    if (
      frozen.current &&
      (frozen.current.epoch !== epoch || frozen.current.accountId !== session?.account.id)
    )
      return;
    inFlight.current = true;
    setBusy(true);
    setError(undefined);
    const r = reviewed.version;
    try {
      frozen.current ??= {
        epoch,
        accountId: session!.account.id,
        key: key.current,
        body: {
          expectedRevision: r.revision,
          ...(action === 'submit' ? { versionId: r.id } : { submittedVersionId: r.id }),
          ...(needsReason ? { reason: reason.normalize('NFC').trim() } : {}),
          ...(action === 'approve'
            ? {
                reviewedContentDigest: r.reviewedContentDigest,
                reviewedBasisDigest: r.currentBasisDigest,
                acknowledgedOutsideSeasonItemIds: outside.map((f) => f.id),
                noPlayEvidence: overdue.map((i) => ({
                  matchId: i.matchId,
                  summary: evidence[i.matchId].summary.normalize('NFC').trim(),
                  ...(evidence[i.matchId].reference.trim()
                    ? { reference: evidence[i.matchId].reference.normalize('NFC').trim() }
                    : {}),
                })),
              }
            : {}),
        },
      };
      await client.request(`/schedule-adjustment-requests/${reviewed.id}/${action}`, {
        method: 'POST',
        requestKey: frozen.current.key,
        body: frozen.current.body,
      });
      setRecovery('refresh');
      await refresh();
    } catch (e) {
      if (e instanceof HttpFailure && e.status === 401) return;
      if (e instanceof HttpFailure && e.unknownOutcome) setRecovery('unknown');
      else if (
        recovery === 'unknown' &&
        action === 'approve' &&
        e instanceof HttpFailure &&
        ((e.status === 409 && e.code === 'BASIS_CHANGED') ||
          (e.status === 400 && ['INVALID_INPUT', 'VALIDATION_FAILED'].includes(e.code)))
      ) {
        // These checks run before approval writes. State conflicts cannot prove non-commit.
        frozen.current = undefined;
        key.current = undefined;
        setRecovery('conflict');
      } else if (recovery === 'unknown') setRecovery('unknown');
      else if (e instanceof HttpFailure && e.status === 409) setRecovery('conflict');
      else if (recovery !== 'refresh') frozen.current = undefined;
      setError(e instanceof Error ? e.message : 'Không thể ghi nhận quyết định.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  async function refresh() {
    if (!reviewed) return;
    try {
      const next = (
        await client.request<ChangeDetail>(`/schedule-adjustment-requests/${reviewed.id}`)
      ).data;
      if (next.id !== reviewed.id || next.seasonId !== detail.seasonId)
        throw new Error('Nội dung đề nghị không khớp.');
      if (recovery === 'conflict') {
        setComparison(next);
        return;
      }
      setReviewed(undefined);
      setRecovery(undefined);
      frozen.current = undefined;
      onUpdated(next);
    } catch (e) {
      if (isSchedulingReadLoss(e)) onAccessLost();
      else setError(e instanceof Error ? e.message : 'Không thể tải lại đề nghị.');
    }
  }
  async function reconcile() {
    if (inFlight.current || !reviewed || !frozen.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(undefined);
    try {
      const events = await schedulingChoices<ScheduleHistoryEvent>(
        client,
        `/schedule-adjustment-requests/${reviewed.id}/history`,
        (d) => d as ScheduleHistoryEvent[],
      );
      const codes = {
        submit: 'SUBMITTED',
        withdraw: 'WITHDRAWN',
        return: 'RETURNED',
        reject: 'REJECTED',
        approve: 'APPROVED',
      };
      const r = reviewed.version;
      const matched = events.some(
        (e) =>
          e.objectId === reviewed.id &&
          e.actorId === frozen.current!.accountId &&
          e.outcome === 'SUCCESS' &&
          e.actionCode === `SCHEDULE_CHANGE_${codes[action]}` &&
          e.before?.revision === r.revision &&
          e.after?.revision === String(BigInt(r.revision) + 1n) &&
          e.after?.versionId === r.id &&
          (!needsReason || e.reason === frozen.current!.body.reason),
      );
      if (action === 'approve' || !matched)
        throw new Error(
          'Chưa xác minh được kết quả yêu cầu đã gửi. Tiếp tục giữ nguyên nội dung và xác minh lại kết quả.',
        );
      const next = (
        await client.request<ChangeDetail>(`/schedule-adjustment-requests/${reviewed.id}`)
      ).data;
      const exact = next.versions.find((v) => v.id === r.id);
      if (
        next.id !== reviewed.id ||
        next.seasonId !== reviewed.seasonId ||
        !exact ||
        exact.reviewedContentDigest !== r.reviewedContentDigest ||
        BigInt(exact.revision) <= BigInt(r.revision)
      )
        throw new Error('Nội dung đọc lại chưa đủ để xác minh kết quả.');
      setReviewed(undefined);
      setRecovery(undefined);
      frozen.current = undefined;
      onUpdated({ ...next, version: exact });
    } catch (e) {
      if (isSchedulingReadLoss(e)) onAccessLost();
      else setError(e instanceof Error ? e.message : 'Không thể đối chiếu kết quả.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  const isPostpone = detail.version.action === 'POSTPONE';
  const dialogTitles: Record<Action, string> = {
    ...Object.fromEntries(Object.entries(actions).map(([k, v]) => [k, v.title])),
    ...(isPostpone
      ? {
          submit: 'Nộp đề nghị hoãn trận?',
          approve: 'Phê duyệt hoãn toàn bộ nhóm?',
        }
      : {}),
  } as Record<Action, string>;
  const allowed: Action[] = [];
  if (v.capabilities.canSubmit) allowed.push('submit');
  if (v.capabilities.canWithdraw) allowed.push('withdraw');
  if (v.capabilities.canApprove) allowed.push('return', 'reject', 'approve');
  return (
    <>
      {allowed.length > 0 && (
        <div className={inlineActions ? css.inlineButtons : css.commandRow}>
          {allowed.map((a) => (
            <button
              key={a}
              type="button"
              data-primary={a === 'approve' || a === 'submit' || undefined}
              disabled={editorGuard.dirty || editorGuard.locked || busy}
              onClick={() => void open(a, Date.now())}
            >
              {isPostpone && a === 'approve' ? 'Phê duyệt hoãn toàn bộ nhóm' : actions[a].label}
            </button>
          ))}
        </div>
      )}
      <WorkspaceDialog
        className={css.dialog}
        open={!!reviewed}
        width={overdue.length ? 860 : 760}
        title={dialogTitles[action]}
        footer={null}
        closable={!locked}
        mask={{ closable: !locked }}
        keyboard={!locked}
        onCancel={() => {
          if (!locked) setReviewed(undefined);
        }}
      >
        <form
          ref={form}
          onSubmit={(e) => {
            e.preventDefault();
            void execute();
          }}
        >
          <dl>
            <dt>Mùa giải</dt>
            <dd>{seasonName}</dd>
            <dt>Phiên bản đã xem</dt>
            <dd>
              Phiên bản {reviewed?.version.versionNumber} · {reviewed?.version.items.length} trận
              đấu
            </dd>
          </dl>
          <p>
            {action === 'approve'
              ? isPostpone
                ? 'Chuyển trạng thái sang Đã hoãn, giải phóng giờ và sân thi đấu (chưa xác định lịch mới) và giữ lại lịch cũ làm thông tin lịch sử.'
                : reviewed?.version.items.every((i) =>
                      isPostponedAllocation(i.current.state, i.before.allocationState),
                    )
                  ? 'Xếp lịch lại toàn bộ nhóm trận đã hoãn về trạng thái Chưa bắt đầu với giờ và sân đã duyệt.'
                  : 'Cập nhật đồng thời toàn bộ nhóm trận theo đề xuất đã lưu.'
              : 'Ghi nhận thao tác cho đúng phiên bản đã xem.'}
          </p>
          {needsReason && (
            <label>
              Lý do quyết định
              <textarea
                disabled={locked}
                value={reason}
                onChange={(e) => {
                  correctInput();
                  setReason(e.target.value);
                }}
              />
            </label>
          )}
          {overdue.map((i) => (
            <section key={i.matchId} className={css.evidenceFields}>
              <strong>{i.label}</strong>
              <label>
                Căn cứ xác nhận chưa thi đấu
                <textarea
                  aria-label={`Căn cứ xác nhận chưa thi đấu · ${i.label}`}
                  disabled={locked}
                  value={evidence[i.matchId]?.summary ?? ''}
                  onChange={(e) => {
                    correctInput();
                    setEvidence((old) => ({
                      ...old,
                      [i.matchId]: {
                        summary: e.target.value,
                        reference: old[i.matchId]?.reference ?? '',
                      },
                    }));
                  }}
                />
              </label>
              <label>
                Tham chiếu (không bắt buộc)
                <input
                  className={css.referenceInput}
                  aria-label={`Tham chiếu (không bắt buộc) · ${i.label}`}
                  disabled={locked}
                  value={evidence[i.matchId]?.reference ?? ''}
                  onChange={(e) => {
                    correctInput();
                    setEvidence((old) => ({
                      ...old,
                      [i.matchId]: {
                        summary: old[i.matchId]?.summary ?? '',
                        reference: e.target.value,
                      },
                    }));
                  }}
                />
              </label>
            </section>
          ))}
          {validation && <ScheduleChangeValidation result={validation} />}
          {outside.length > 0 && (
            <section className={css.warning}>
              <strong>{outside.length} trận ngoài thời gian mùa giải</strong>
              {outside.map((f) => (
                <p key={f.id}>
                  {f.label} · {formatScheduleInstant(f.scheduledAt)}
                </p>
              ))}
              {action === 'approve' && (
                <label className={css.confirm}>
                  <input
                    type="checkbox"
                    checked={acknowledged}
                    disabled={locked}
                    onChange={(e) => setAcknowledged(e.target.checked)}
                  />
                  Tôi đã xem và chấp nhận các trận ngoài thời gian mùa giải ở trên.
                </label>
              )}
            </section>
          )}
          {busy && <p role="status">Đang xác minh và xử lý…</p>}
          {error && (
            <p role="alert" className={css.error}>
              {error}
            </p>
          )}
          {recovery && (
            <section className={css.recovery} data-dialog-feedback>
              <h3>
                {recovery === 'unknown'
                  ? action === 'approve'
                    ? 'Chưa xác định được kết quả phê duyệt'
                    : 'Chưa xác định được kết quả thao tác'
                  : recovery === 'refresh'
                    ? 'Đã ghi nhận kết quả, cần tải lại đề nghị'
                    : 'Căn cứ hiện tại đã thay đổi'}
              </h3>
              <div className={css.recoveryActions}>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void (recovery === 'unknown' ? execute() : refresh())}
                >
                  {recovery === 'unknown' ? 'Xác minh lại kết quả' : 'Tải lại để xem xét'}
                </button>
                {recovery === 'unknown' && (
                  <button type="button" disabled={busy} onClick={() => void reconcile()}>
                    Đối chiếu kết quả đã gửi
                  </button>
                )}
              </div>
              {comparison && reviewed && (
                <>
                  <ScheduleChangeComparison reviewed={reviewed} current={comparison} />
                  <button
                    type="button"
                    onClick={() => {
                      setReviewed(undefined);
                      setRecovery(undefined);
                      frozen.current = undefined;
                      onUpdated(comparison);
                    }}
                  >
                    Dùng bản hiện tại để xem xét
                  </button>
                </>
              )}
            </section>
          )}
          <div>
            <button type="button" disabled={locked} onClick={() => setReviewed(undefined)}>
              Hủy
            </button>
            <button type="submit" disabled={!ready}>
              {actions[action].confirm}
            </button>
          </div>
        </form>
      </WorkspaceDialog>
    </>
  );
}
