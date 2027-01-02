import { useEffect, useRef, useState } from 'react';
import { WorkspaceDialog } from '../accounts/WorkspaceDialog';
import { useDialogFeedback } from '../accounts/use-dialog-feedback';
import { useSession } from '../../shared/http/use-session';
import { HttpFailure } from '../../shared/http/client';
import {
  formatOperationalTimestamp,
  formatScheduleInstant,
  scheduleStateLabels,
  type ScheduleDetail,
  type SchedulingGuard,
  type Validation,
  type ScheduleHistoryEvent,
  type PageMeta,
} from './scheduling-model';
import css from './Scheduling.module.css';
import { isSchedulingCsrfFailure, isSchedulingReadLoss } from './scheduling-access';

type Action = 'approve' | 'submit' | 'withdraw' | 'return' | 'reject';
const actions = {
  approve: {
    capability: 'canApprove',
    label: 'Duyệt và công bố',
    title: 'Duyệt và công bố lịch ban đầu?',
    confirm: 'Duyệt và công bố',
  },
  submit: {
    capability: 'canSubmit',
    label: 'Nộp duyệt lịch',
    title: 'Nộp duyệt lịch ban đầu?',
    confirm: 'Xác nhận nộp duyệt',
  },
  withdraw: {
    capability: 'canWithdraw',
    label: 'Rút lịch đã nộp',
    title: 'Rút lịch đã nộp?',
    confirm: 'Xác nhận rút lịch',
  },
  return: {
    capability: 'canReturn',
    label: 'Trả lại bổ sung',
    title: 'Trả lại lịch để bổ sung?',
    confirm: 'Trả lại bổ sung',
  },
  reject: {
    capability: 'canReject',
    label: 'Từ chối',
    title: 'Từ chối lịch ban đầu?',
    confirm: 'Từ chối',
  },
} as const;
type Command = {
  body: Record<string, unknown>;
  action: Action;
  key?: string;
  epoch: number;
  accountId: string;
};
export function InitialScheduleFacts({ detail }: { detail: ScheduleDetail }) {
  const heading =
    detail.state === 'DRAFT' && !detail.submittedAt ? 'Thông tin phiên bản' : 'Căn cứ duyệt';
  return (
    <section className={css.reviewFacts} aria-label={heading}>
      <h3>{heading}</h3>
      <dl>
        <div>
          <dt>Người chuẩn bị</dt>
          <dd>
            {detail.preparedByPerson
              ? `${detail.preparedByPerson.fullName} · ${detail.preparedByPerson.personnelCode}`
              : 'Chưa tải được thông tin người chuẩn bị'}
          </dd>
        </div>
        <div>
          <dt>Người tham gia chỉnh sửa</dt>
          <dd>
            {detail.contributors?.map((p) => p.fullName).join(', ') ||
              'Chưa tải được thông tin người tham gia'}
          </dd>
        </div>
        {detail.submittedAt && (
          <div>
            <dt>Đã nộp lúc</dt>
            <dd>{formatOperationalTimestamp(detail.submittedAt)}</dd>
          </div>
        )}
        {detail.decidedAt && (
          <div>
            <dt>Quyết định lúc</dt>
            <dd>{formatOperationalTimestamp(detail.decidedAt)}</dd>
          </div>
        )}
        <div>
          <dt>Cấu trúc</dt>
          <dd>Vòng tròn hai lượt</dd>
        </div>
        <div>
          <dt>Căn cứ tham dự</dt>
          <dd>{detail.participationBasis.length} hồ sơ được duyệt</dd>
        </div>
      </dl>
      {detail.decisionReason && <p>Lý do quyết định: {detail.decisionReason}</p>}
    </section>
  );
}
export function InitialScheduleReview({
  detail,
  seasonName,
  editorGuard,
  onGuardChange,
  onUpdated,
  onAccessLost,
  inlineActions = false,
}: {
  detail: ScheduleDetail;
  seasonName: string;
  editorGuard: SchedulingGuard;
  onGuardChange: (guard: SchedulingGuard) => void;
  onUpdated: (detail: ScheduleDetail) => void;
  onAccessLost: () => void;
  inlineActions?: boolean;
}) {
  const { client, session, epoch, store } = useSession();
  const [reviewed, setReviewed] = useState<ScheduleDetail>();
  const [action, setAction] = useState<Action>('approve');
  const [reason, setReason] = useState('');
  const [validation, setValidation] = useState<Validation>();
  const [acknowledged, setAcknowledged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [recovery, setRecovery] = useState<'unknown' | 'conflict' | 'refresh' | 'retry'>();
  const [comparison, setComparison] = useState<ScheduleDetail>();
  const frozen = useRef<Command | undefined>(undefined);
  const inFlight = useRef(false);
  const form = useDialogFeedback(error || recovery);
  const locked = busy || recovery === 'unknown' || recovery === 'refresh';
  useEffect(() => {
    onGuardChange({ dirty: !!reviewed, locked });
  }, [reviewed, locked, onGuardChange]);
  const outside =
    validation?.fixtures.filter((f) => f.findings.some((x) => x.code === 'OUTSIDE_SEASON')) ?? [];
  function lostAccess(error: unknown) {
    if (isSchedulingReadLoss(error)) {
      onAccessLost();
      return true;
    }
    return false;
  }
  async function open(nextAction: Action) {
    if (inFlight.current || editorGuard.dirty || editorGuard.locked) return;
    const saved = detail;
    setAction(nextAction);
    setReason('');
    setReviewed(saved);
    setValidation(undefined);
    setAcknowledged(false);
    setError(undefined);
    setRecovery(undefined);
    setComparison(undefined);
    frozen.current = undefined;
    inFlight.current = true;
    setBusy(true);
    try {
      const fresh = (await client.request<ScheduleDetail>(`/schedule-versions/${saved.id}`)).data;
      if (
        fresh.id !== saved.id ||
        fresh.revision !== saved.revision ||
        fresh.reviewedContentDigest !== saved.reviewedContentDigest ||
        fresh.currentBasisDigest !== saved.currentBasisDigest
      )
        throw new Error('Phiên bản đã thay đổi. Tải lại để xem xét trước khi quyết định.');
      setReviewed(fresh);
      if (!fresh.capabilities[actions[nextAction].capability])
        throw new Error('Quyền hoặc trạng thái xử lý đã thay đổi. Tải lại để xem xét.');
      if (nextAction !== 'approve' && nextAction !== 'submit') return;
      const result = await client.request<Validation>(`/schedule-versions/${fresh.id}/validate`, {
        method: 'POST',
        body: { expectedRevision: saved.revision },
      });
      const v = result.data;
      if (
        v.versionId !== saved.id ||
        v.revision !== saved.revision ||
        v.currentBasisDigest !== fresh.currentBasisDigest ||
        v.fixtures.length !== saved.totalFixtures ||
        v.totalFixtures !== saved.totalFixtures ||
        new Set(v.fixtures.map((f) => f.id)).size !== saved.totalFixtures ||
        !fresh.reviewedContentDigest
      )
        throw new Error(
          'Kết quả kiểm tra chưa đầy đủ hoặc căn cứ đã thay đổi. Tải lại để xem xét.',
        );
      setValidation(v);
    } catch (e) {
      if (lostAccess(e)) return;
      setError(e instanceof Error ? e.message : 'Không thể kiểm tra lịch.');
      setRecovery('conflict');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  async function refresh() {
    if (!reviewed) return;
    const result = await client.request<ScheduleDetail>(`/schedule-versions/${reviewed.id}`);
    if (result.data.id !== reviewed.id) throw new Error('Không thể xác minh đúng phiên bản.');
    onUpdated(result.data);
    setReviewed(undefined);
    setRecovery(undefined);
    frozen.current = undefined;
  }
  async function executeCommand() {
    if (inFlight.current || !reviewed || !session) return;
    const command = frozen.current ?? {
      body: {
        expectedRevision: reviewed.revision,
        ...(action !== 'submit' ? { submittedVersionId: reviewed.id } : {}),
        ...(['return', 'reject'].includes(action)
          ? { reason: reason.normalize('NFC').trim() }
          : {}),
        ...(action === 'approve'
          ? {
              reviewedContentDigest: reviewed.reviewedContentDigest!,
              reviewedBasisDigest: validation!.currentBasisDigest,
              acknowledgedOutsideSeasonItemIds: outside.map((f) => f.id).sort(),
            }
          : {}),
      },
      action,
      key: action === 'approve' ? crypto.randomUUID() : undefined,
      epoch,
      accountId: session.account.id,
    };
    if (
      command.epoch !== store.getSnapshot().epoch ||
      command.accountId !== store.getSnapshot().session?.account.id
    )
      return;
    frozen.current = command;
    inFlight.current = true;
    setBusy(true);
    setError(undefined);
    let succeeded = false;
    try {
      await client.request(`/schedule-versions/${reviewed.id}/${command.action}`, {
        method: 'POST',
        body: command.body,
        requestKey: command.key,
      });
      succeeded = true;
      setRecovery('refresh');
      await refresh();
    } catch (e) {
      if (succeeded && lostAccess(e)) return;
      if (!succeeded && isSchedulingCsrfFailure(e)) {
        setRecovery(recovery === 'unknown' ? 'unknown' : 'retry');
        setError(e.message);
        return;
      }
      if (!succeeded && e instanceof HttpFailure && [403, 404].includes(e.status)) {
        try {
          await client.request<ScheduleDetail>(`/schedule-versions/${reviewed.id}`);
        } catch (readError) {
          if (lostAccess(readError)) return;
        }
      }
      if (succeeded) setRecovery('refresh');
      else if (recovery === 'unknown' || (e instanceof HttpFailure && e.unknownOutcome))
        setRecovery('unknown');
      else {
        frozen.current = undefined;
        setRecovery(e instanceof HttpFailure && e.status === 409 ? 'conflict' : undefined);
      }
      setError(e instanceof Error ? e.message : 'Không thể hoàn tất phê duyệt.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  async function reload() {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(undefined);
    try {
      if (recovery === 'conflict' && reviewed) {
        const current = (await client.request<ScheduleDetail>(`/schedule-versions/${reviewed.id}`))
          .data;
        if (current.id !== reviewed.id) throw new Error('Không thể đối chiếu đúng phiên bản.');
        setComparison(current);
      } else await refresh();
    } catch (e) {
      if (lostAccess(e)) return;
      setError(e instanceof Error ? e.message : 'Không thể tải phiên bản.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  async function resolveSubmitted() {
    const command = frozen.current;
    if (inFlight.current || !reviewed || !command) return;
    inFlight.current = true;
    setBusy(true);
    setError(undefined);
    try {
      const current = (await client.request<ScheduleDetail>(`/schedule-versions/${reviewed.id}`))
        .data;
      const expectedState = {
        submit: 'PENDING',
        withdraw: 'WITHDRAWN',
        return: 'RETURNED',
        reject: 'REJECTED',
        approve: 'APPROVED',
      }[command.action];
      let matched = false,
        competing = false,
        seen = 0,
        total: number | undefined;
      const auditAction = {
        submit: 'SCHEDULE_SUBMITTED',
        withdraw: 'SCHEDULE_WITHDRAWN',
        return: 'SCHEDULE_RETURNED',
        reject: 'SCHEDULE_REJECTED',
        approve: 'SCHEDULE_INITIAL_APPROVED',
      }[command.action];
      for (let page = 1; ; page++) {
        const history = await client.request<ScheduleHistoryEvent[]>(
          `/schedule-versions/${reviewed.id}/history?page=${page}&pageSize=100`,
        );
        const meta = history.meta as PageMeta | undefined;
        if (
          !meta ||
          meta.page !== page ||
          meta.pageSize !== 100 ||
          !Number.isSafeInteger(meta.total) ||
          meta.total < seen + history.data.length ||
          (total !== undefined && total !== meta.total) ||
          (history.data.length === 0 && seen < meta.total)
        )
          throw new Error('Lịch sử đối chiếu chưa đầy đủ. Vui lòng thử lại.');
        total ??= meta.total;
        matched = history.data.some(
          (event) =>
            event.objectId === reviewed.id &&
            event.actorId === command.accountId &&
            event.outcome === 'SUCCESS' &&
            event.actionCode === auditAction &&
            event.before?.state === reviewed.state &&
            event.before?.revision === reviewed.revision &&
            event.after?.state === expectedState &&
            event.after?.revision === String(BigInt(reviewed.revision) + 1n) &&
            ((command.action !== 'return' && command.action !== 'reject') ||
              event.reason === command.body.reason),
        );
        competing = history.data.some(
          (event) =>
            event.objectId === reviewed.id &&
            event.outcome === 'SUCCESS' &&
            [
              'SCHEDULE_SUBMITTED',
              'SCHEDULE_WITHDRAWN',
              'SCHEDULE_RETURNED',
              'SCHEDULE_REJECTED',
              'SCHEDULE_INITIAL_APPROVED',
            ].includes(event.actionCode) &&
            event.before?.state === reviewed.state &&
            event.before?.revision === reviewed.revision &&
            event.after?.revision === String(BigInt(reviewed.revision) + 1n) &&
            typeof event.after?.state === 'string' &&
            ['PENDING', 'WITHDRAWN', 'RETURNED', 'REJECTED', 'APPROVED'].includes(
              event.after.state,
            ) &&
            (event.actorId !== command.accountId ||
              event.actionCode !== auditAction ||
              ((command.action === 'return' || command.action === 'reject') &&
                event.reason !== command.body.reason)),
        );
        seen += history.data.length;
        if (matched || competing || seen === total) break;
      }
      if (current.id !== reviewed.id || BigInt(current.revision) <= BigInt(reviewed.revision))
        throw new Error(
          'Bản hiện tại chưa cập nhật đủ để xác minh kết quả. Vui lòng đối chiếu lại.',
        );
      if (competing) {
        setComparison(current);
        setRecovery('conflict');
        setError(
          'Phiên bản đã được xử lý bởi một quyết định khác. Hãy đối chiếu trước khi tiếp tục.',
        );
        return;
      }
      if (
        current.id !== reviewed.id ||
        current.reviewedContentDigest !== reviewed.reviewedContentDigest ||
        !matched ||
        command.action === 'approve'
      )
        throw new Error(
          'Chưa xác minh được kết quả của yêu cầu đã gửi. Vui lòng tiếp tục giữ nguyên nội dung.',
        );
      onUpdated(current);
      setReviewed(undefined);
      setRecovery(undefined);
      frozen.current = undefined;
    } catch (e) {
      if (lostAccess(e)) return;
      setError(e instanceof Error ? e.message : 'Không thể đối chiếu kết quả.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  const needsReason = action === 'return' || action === 'reject';
  const ready =
    ((action !== 'approve' && action !== 'submit') ||
      (!!validation?.isComplete && validation.isValid && validation.errorCount === 0)) &&
    (!needsReason || (!!reason.trim() && [...reason.normalize('NFC').trim()].length <= 2000)) &&
    (action !== 'approve' || !outside.length || acknowledged) &&
    !error &&
    !recovery;
  return (
    <>
      {(['submit', 'withdraw', 'return', 'reject', 'approve'] as const).some(
        (a) => detail.capabilities[actions[a].capability],
      ) && (
        <div className={inlineActions ? css.inlineButtons : css.commandRow}>
          {(['submit', 'withdraw', 'return', 'reject', 'approve'] as const)
            .filter((a) => detail.capabilities[actions[a].capability])
            .map((a) => (
              <button
                key={a}
                type="button"
                data-primary={a === 'submit' || a === 'approve' || undefined}
                disabled={
                  editorGuard.dirty ||
                  editorGuard.locked ||
                  locked ||
                  !detail.reviewedContentDigest ||
                  !detail.currentBasisDigest
                }
                onClick={() => void open(a)}
              >
                {actions[a].label}
              </button>
            ))}
        </div>
      )}
      <WorkspaceDialog
        width={720}
        className={css.dialog}
        open={!!reviewed}
        title={actions[action].title}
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
            if (ready && !busy) void executeCommand();
          }}
        >
          <dl>
            <dt>Mùa giải</dt>
            <dd>{seasonName}</dd>
            <dt>Phiên bản đã xem</dt>
            <dd>
              Phiên bản {reviewed?.versionNumber} · {reviewed?.totalFixtures} trận đấu
            </dd>
          </dl>
          <p>
            {action === 'approve'
              ? 'Toàn bộ lịch này sẽ trở thành lịch chính thức ngay khi phê duyệt thành công.'
              : action === 'submit'
                ? 'Nộp toàn bộ bản đã lưu để xét duyệt. Nội dung chờ duyệt chỉ được xem.'
                : action === 'withdraw'
                  ? 'Rút phiên bản đang chờ duyệt. Nội dung đã nộp vẫn được giữ trong lịch sử.'
                  : 'Ghi nhận quyết định cho đúng phiên bản đã nộp và giữ nguyên nội dung trong lịch sử.'}
          </p>
          {needsReason && (
            <label>
              Lý do
              <textarea
                value={reason}
                disabled={locked || !!recovery}
                onChange={(e) => {
                  setReason(e.target.value);
                  if (!recovery) setError(undefined);
                }}
              />
            </label>
          )}
          {busy && <p role="status">Đang xác minh và xử lý…</p>}
          {error && (
            <p role="alert" className={css.error}>
              {error}
            </p>
          )}
          {validation && (validation.errorCount > 0 || validation.warningCount > 0) && (
            <p className={validation.errorCount ? css.error : css.warning}>
              {validation.errorCount} lỗi · {validation.warningCount} cảnh báo
            </p>
          )}
          {outside.length > 0 && (
            <>
              <section className={css.warning}>
                <strong>{outside.length} trận ngoài thời gian mùa giải</strong>
                {outside.map((f) => (
                  <p key={f.id}>
                    {f.label} · {formatScheduleInstant(f.scheduledAt)}
                  </p>
                ))}
              </section>
              {action === 'approve' && (
                <label className={css.confirm}>
                  <input
                    type="checkbox"
                    checked={acknowledged}
                    disabled={locked || !!recovery}
                    onChange={(e) => setAcknowledged(e.target.checked)}
                  />
                  Tôi đã xem và chấp nhận {outside.length} trận nằm ngoài thời gian mùa giải ở trên.
                </label>
              )}
            </>
          )}
          {recovery && (
            <section className={css.recovery} data-dialog-feedback>
              <h3>
                {recovery === 'unknown'
                  ? action === 'approve'
                    ? 'Chưa xác định được kết quả phê duyệt'
                    : 'Chưa xác định được kết quả thao tác'
                  : recovery === 'refresh'
                    ? 'Đã ghi nhận kết quả, cần tải lại phiên bản'
                    : recovery === 'retry'
                      ? 'Yêu cầu chưa được chấp nhận'
                      : 'Căn cứ hiện tại đã thay đổi'}
              </h3>
              <p>
                Giữ nguyên phiên bản {reviewed?.versionNumber} đã xem để xác minh trước khi tiếp
                tục.
              </p>
              <div className={css.recoveryActions}>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void (recovery === 'unknown' || recovery === 'retry'
                      ? executeCommand()
                      : reload())
                  }
                >
                  {recovery === 'unknown'
                    ? 'Xác minh lại kết quả'
                    : recovery === 'retry'
                      ? 'Thử lại yêu cầu'
                      : 'Tải lại để xem xét'}
                </button>
                {recovery === 'unknown' && (
                  <button type="button" disabled={busy} onClick={() => void resolveSubmitted()}>
                    Đối chiếu kết quả đã gửi
                  </button>
                )}
              </div>
              {comparison && reviewed && (
                <>
                  <div
                    className={css.tableScroll}
                    tabIndex={0}
                    role="region"
                    aria-label="Bảng so sánh đã xem và hiện tại"
                  >
                    <table className={css.comparisonTable} aria-label="Đã xem và hiện tại">
                      <thead>
                        <tr>
                          <th>Nội dung</th>
                          <th>Đã xem</th>
                          <th>Hiện tại</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <th>Phiên bản</th>
                          <td>{reviewed.versionNumber}</td>
                          <td>{comparison.versionNumber}</td>
                        </tr>
                        <tr>
                          <th>Trạng thái</th>
                          <td>{scheduleStateLabels[reviewed.state]}</td>
                          <td>{scheduleStateLabels[comparison.state]}</td>
                        </tr>
                        <tr>
                          <th>Lần lưu</th>
                          <td>{reviewed.revision}</td>
                          <td>{comparison.revision}</td>
                        </tr>
                        <tr>
                          <th>Trận đấu</th>
                          <td>{reviewed.totalFixtures}</td>
                          <td>{comparison.totalFixtures}</td>
                        </tr>
                        <tr>
                          <th>Nội dung đã lưu</th>
                          <td>Bản đã xem</td>
                          <td>
                            {comparison.reviewedContentDigest === reviewed.reviewedContentDigest
                              ? 'Không thay đổi'
                              : 'Đã thay đổi'}
                          </td>
                        </tr>
                        <tr>
                          <th>Căn cứ</th>
                          <td>Bản đã xem</td>
                          <td>
                            {comparison.currentBasisDigest == null ||
                            reviewed.currentBasisDigest == null
                              ? 'Chưa đối chiếu'
                              : comparison.currentBasisDigest === reviewed.currentBasisDigest
                                ? 'Không thay đổi'
                                : 'Đã thay đổi'}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                  {comparison.sourceDriftFindings.map((finding, i) => (
                    <p key={i}>{finding.message}</p>
                  ))}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      onUpdated(comparison);
                      setReviewed(undefined);
                      setRecovery(undefined);
                      frozen.current = undefined;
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
            <button type="submit" disabled={!ready || busy}>
              {actions[action].confirm}
            </button>
          </div>
        </form>
      </WorkspaceDialog>
    </>
  );
}
