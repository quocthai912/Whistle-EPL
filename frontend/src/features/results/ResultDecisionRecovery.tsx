import { useEffect, useMemo, useRef, useState } from 'react';
import { useSession } from '../../shared/http/use-session';
import { HttpFailure } from '../../shared/http/client';
import { isResultsReadLoss } from './results-access';
import {
  ResultsClient,
  assertResultAcknowledgement,
  formatResultInstant,
  reportStateLabels,
  resultBlockerMessage,
  normalizeResultReason,
  type ReportDetail,
  type ReportReview,
  type ReportValidation,
} from './results-model';
import type { ResultsGuard } from './MatchReportEditor';
import css from './Results.module.css';

type DecisionAction = 'confirm' | 'approve' | 'return' | 'reject';
type FrozenDecision = {
  action: DecisionAction;
  reviewed: ReportDetail;
  body: ReportReview & {
    submittedVersionId: string;
    baseOfficialReportVersionId?: string;
    reason?: string;
  };
  key: string;
  epoch: number;
  accountId: string;
};
const labels: Record<DecisionAction, string> = {
  confirm: 'Xác nhận kết quả chính thức',
  approve: 'Phê duyệt điều chỉnh kết quả chính thức',
  return: 'Trả lại bổ sung',
  reject: 'Từ chối biên bản',
};

/** Owns the exact decision intent, current-session proof and explicit recovery path. */
export function ResultDecisionRecovery({
  reviewed,
  action,
  validation,
  onUpdated,
  onClose,
  onGuardChange,
  onAccessLost,
}: {
  reviewed: ReportDetail;
  action: DecisionAction;
  validation?: ReportValidation;
  onUpdated: (detail: ReportDetail) => void;
  onClose: () => void;
  onGuardChange: (guard: ResultsGuard) => void;
  onAccessLost: () => void;
}) {
  const { client, store, epoch, session } = useSession();
  const api = useMemo(() => new ResultsClient(client), [client]);
  const [owner] = useState(() => ({ epoch, accountId: session?.account.id }));
  const [intent, setIntent] = useState<FrozenDecision>();
  const [reason, setReason] = useState('');
  const [status, setStatus] = useState<
    'idle' | 'busy' | 'unknown' | 'conflict' | 'committed' | 'done'
  >('idle');
  const [error, setError] = useState('');
  const [comparison, setComparison] = useState<ReportDetail>();
  const [acknowledgedRevision, setAcknowledgedRevision] = useState<string>();
  const flight = useRef(false);
  const reading = useRef(false);
  const mounted = useRef(true);
  const finished = useRef(false);
  const [refreshing, setRefreshing] = useState(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const currentAction = intent?.action ?? action;
  const target = intent?.reviewed ?? reviewed;
  const live = () =>
    mounted.current &&
    !finished.current &&
    store.getSnapshot().epoch === owner.epoch &&
    store.getSnapshot().session?.account.id === owner.accountId &&
    !store.getSnapshot().session?.changeRequired;
  const completeProof =
    validation?.versionId === reviewed.id &&
    validation.validatedRevision === reviewed.revision &&
    validation.contentDigest === reviewed.contentDigest &&
    validation.basisDigest === reviewed.currentBasisDigest &&
    validation.blockingCount === 0 &&
    validation.findings.length === validation.totalFindings;
  const isRecognition = action === 'confirm' || action === 'approve';
  const permitted = reviewed.allowedActions.includes(
    action === 'confirm'
      ? 'CONFIRM'
      : action === 'approve'
        ? 'APPROVE'
        : action === 'return'
          ? 'RETURN'
          : 'REJECT',
  );
  function accessFailure(e: unknown) {
    if (isResultsReadLoss(e)) {
      onAccessLost();
      return true;
    }
    return false;
  }
  async function refresh(command: FrozenDecision, revision?: string) {
    if (reading.current || !live()) return;
    reading.current = true;
    setRefreshing(true);
    try {
      const fresh = (
        await (command.reviewed.baseOfficialReportVersionId
          ? api.correctionDetail(command.reviewed.id)
          : api.detail(command.reviewed.id))
      ).data;
      if (!live()) return;
      if (
        fresh.id !== command.reviewed.id ||
        !/^[1-9][0-9]*$/.test(fresh.revision) ||
        (revision && BigInt(fresh.revision) < BigInt(revision))
      )
        throw new HttpFailure(503, 'INVALID_RESPONSE');
      finished.current = true;
      onUpdated(fresh);
      onGuardChange({ dirty: false, locked: false });
      setStatus('done');
      setError('');
    } finally {
      reading.current = false;
      if (mounted.current) setRefreshing(false);
    }
  }
  async function execute(reconcile = false) {
    if (
      flight.current ||
      !live() ||
      (!reconcile &&
        (status !== 'idle' ||
          !permitted ||
          (isRecognition ? !completeProof : !reason.trim()) ||
          (action === 'approve' && !reviewed.baseOfficialReportVersionId)))
    )
      return;
    const command = intent ?? {
      action,
      reviewed: structuredClone(reviewed),
      epoch: owner.epoch,
      accountId: owner.accountId!,
      key: crypto.randomUUID(),
      body: {
        expectedRevision: reviewed.revision,
        expectedCaseRevision: reviewed.expectedCaseRevision,
        expectedMatchRevision: reviewed.expectedMatchRevision,
        submittedVersionId: reviewed.id,
        reviewedContentDigest: reviewed.contentDigest,
        reviewedBasisDigest: reviewed.currentBasisDigest,
        ...(action === 'approve'
          ? { baseOfficialReportVersionId: reviewed.baseOfficialReportVersionId! }
          : {}),
        ...(!isRecognition ? { reason: normalizeResultReason(reason) } : {}),
      },
    };
    if (
      command.epoch !== store.getSnapshot().epoch ||
      command.accountId !== store.getSnapshot().session?.account.id
    )
      return;
    setIntent(command);
    flight.current = true;
    setStatus('busy');
    setError('');
    onGuardChange({ dirty: true, locked: true });
    try {
      const isCorrection = !!command.reviewed.baseOfficialReportVersionId;
      const result =
        command.action === 'confirm'
          ? await api.confirm(command.reviewed.id, command.body, command.key)
          : command.action === 'approve'
            ? await api.approveCorrection(
                command.reviewed.id,
                {
                  expectedRevision: command.body.expectedRevision,
                  expectedCaseRevision: command.body.expectedCaseRevision,
                  expectedMatchRevision: command.body.expectedMatchRevision,
                  submittedVersionId: command.body.submittedVersionId,
                  baseOfficialReportVersionId: command.body.baseOfficialReportVersionId!,
                  reviewedContentDigest: command.body.reviewedContentDigest,
                  reviewedBasisDigest: command.body.reviewedBasisDigest,
                },
                command.key,
              )
            : isCorrection
              ? await api.processCorrection(command.reviewed.id, command.action, {
                  expectedRevision: command.body.expectedRevision,
                  expectedCaseRevision: command.body.expectedCaseRevision,
                  submittedVersionId: command.body.submittedVersionId,
                  reason: command.body.reason!,
                })
              : await api.process(command.reviewed.id, command.action, {
                  expectedRevision: command.body.expectedRevision,
                  expectedCaseRevision: command.body.expectedCaseRevision,
                  submittedVersionId: command.body.submittedVersionId,
                  reason: command.body.reason!,
                });
      if (!live()) return;
      assertResultAcknowledgement(
        result.data,
        command.reviewed.id,
        command.body.expectedRevision,
        command.action === 'confirm' || command.action === 'approve'
          ? command.reviewed.matchId
          : undefined,
      );
      setAcknowledgedRevision(result.data.revision);
      setStatus('committed');
      try {
        await refresh(command, result.data.revision);
      } catch (e) {
        if (!accessFailure(e) && live())
          setError('Quyết định đã thành công. Chưa tải lại được dữ liệu; chỉ cần tải lại kết quả.');
      }
    } catch (e) {
      if (!live() || accessFailure(e)) return;
      if (e instanceof HttpFailure && e.unknownOutcome) {
        setStatus('unknown');
        setError('Chưa xác định kết quả quyết định. Giữ nguyên yêu cầu và xác minh lại.');
      } else if (
        reconcile &&
        e instanceof HttpFailure &&
        ['CSRF_INVALID', 'CSRF_REJECTED'].includes(e.code)
      ) {
        // The client will renew CSRF before the next explicit write.
        setStatus('unknown');
        setError(
          'Chưa xác định kết quả quyết định. Xác minh lại sau khi thông tin bảo vệ được làm mới.',
        );
      } else if (e instanceof HttpFailure && e.status === 409) {
        setStatus('conflict');
        setError('Căn cứ hiện tại đã thay đổi. So sánh và xem xét lại trước khi quyết định.');
      } else {
        setStatus('idle');
        setIntent(undefined);
        onGuardChange({ dirty: true, locked: false });
        setError(e instanceof Error ? e.message : 'Không thể ghi nhận quyết định.');
      }
    } finally {
      flight.current = false;
    }
  }
  async function inspect() {
    if (flight.current || !intent || !live()) return;
    flight.current = true;
    try {
      const fresh = (
        await (intent.reviewed.baseOfficialReportVersionId
          ? api.correctionDetail(intent.reviewed.id)
          : api.detail(intent.reviewed.id))
      ).data;
      if (!live()) return;
      if (status === 'unknown' && intent.action !== 'confirm' && intent.action !== 'approve') {
        const state = intent.action === 'return' ? 'RETURNED' : 'REJECTED';
        if (
          fresh.state === state &&
          fresh.decidedBy === intent.accountId &&
          normalizeResultReason(fresh.decisionReason ?? '') === intent.body.reason &&
          BigInt(fresh.revision) > BigInt(intent.body.expectedRevision)
        ) {
          finished.current = true;
          onUpdated(fresh);
          onGuardChange({ dirty: false, locked: false });
          setStatus('done');
          setError('');
          return;
        }
        setError('Chưa có bằng chứng cho đúng quyết định này. Giữ nguyên yêu cầu và kiểm tra lại.');
      } else setComparison(fresh);
    } catch (e) {
      if (!accessFailure(e) && live()) setError('Chưa thể tải bản hiện tại để so sánh.');
    } finally {
      flight.current = false;
    }
  }
  if (
    epoch !== owner.epoch ||
    !session ||
    session.account.id !== owner.accountId ||
    session.changeRequired
  )
    return <p role="alert">Phiên đăng nhập đã thay đổi. Tải lại biên bản trong phiên hiện tại.</p>;
  return (
    <section className={css.page} aria-label="Ghi nhận và phục hồi quyết định">
      <p>
        Phiên bản {target.versionNumber} · {target.match.homeClub.name} –{' '}
        {target.match.awayClub.name} · {target.enteredHomeScore ?? '—'} –{' '}
        {target.enteredAwayScore ?? '—'}
      </p>
      {currentAction !== 'confirm' && currentAction !== 'approve' && (
        <label>
          Lý do quyết định
          <textarea
            value={reason}
            maxLength={2000}
            disabled={status !== 'idle'}
            onChange={(e) => setReason(e.target.value)}
          />
        </label>
      )}
      {currentAction === 'confirm' && (
        <p>
          Xác nhận sẽ ghi nhận kết quả chính thức và cập nhật đồng bộ thống kê mùa giải. Lần đầu xác
          nhận giữ cố định căn cứ tính điểm, xếp hạng và chỉ tiêu mùa giải.
        </p>
      )}
      {currentAction === 'approve' && (
        <p>
          Phê duyệt sẽ thay thế kết quả chính thức hiện tại bằng phiên bản điều chỉnh này và tính
          lại đồng bộ thống kê mùa giải. Căn cứ đóng băng điểm/xếp hạng ban đầu và lịch sử phiên bản
          cũ được giữ nguyên.
        </p>
      )}
      {error && (
        <p role="alert" className={css.error}>
          {error}
        </p>
      )}
      {status === 'done' && <p role="status">Quyết định đã được ghi nhận.</p>}
      {comparison && (
        <>
          <h3>Đã xem và hiện tại</h3>
          <div className={css.tableScroll}>
            <table className={css.table} aria-label="Đã xem và hiện tại">
              <thead>
                <tr>
                  <th>Thông tin</th>
                  <th>Đã xem</th>
                  <th>Hiện tại</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Trạng thái</td>
                  <td>{reportStateLabels[target.state]}</td>
                  <td>{reportStateLabels[comparison.state]}</td>
                </tr>
                <tr>
                  <td>Tỷ số</td>
                  <td>
                    {target.enteredHomeScore} – {target.enteredAwayScore}
                  </td>
                  <td>
                    {comparison.enteredHomeScore} – {comparison.enteredAwayScore}
                  </td>
                </tr>
                <tr>
                  <td>Bắt đầu thực tế</td>
                  <td>{formatResultInstant(target.actualKickoff ?? null)}</td>
                  <td>{formatResultInstant(comparison.actualKickoff ?? null)}</td>
                </tr>
                <tr>
                  <td>Lý do chặn</td>
                  <td>{target.blockedReasons.map(resultBlockerMessage).join('; ') || '—'}</td>
                  <td>{comparison.blockedReasons.map(resultBlockerMessage).join('; ') || '—'}</td>
                </tr>
                <tr>
                  <td>Người tham gia sửa</td>
                  <td>{target.contributors.map((c) => c.fullName).join(', ')}</td>
                  <td>{comparison.contributors.map((c) => c.fullName).join(', ')}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            Lý do đang nhập được giữ lại. Dùng bản hiện tại sẽ kết thúc lần xem xét này và yêu cầu
            xem xét lại.
          </p>
          <button
            onClick={() => {
              onUpdated(comparison);
              onGuardChange({ dirty: false, locked: false });
              onClose();
            }}
          >
            Dùng bản hiện tại để xem xét lại
          </button>
        </>
      )}
      <div className={css.actions}>
        {status === 'idle' && (
          <>
            <button
              onClick={() => {
                onGuardChange({ dirty: false, locked: false });
                onClose();
              }}
            >
              Hủy
            </button>
            <button
              data-primary
              disabled={!permitted || (isRecognition ? !completeProof : !reason.trim())}
              onClick={() => void execute()}
            >
              {labels[currentAction]}
            </button>
          </>
        )}
        {status === 'busy' && <span role="status">Đang ghi nhận quyết định…</span>}
        {status === 'unknown' && (
          <>
            <button
              onClick={() =>
                currentAction === 'confirm' || currentAction === 'approve'
                  ? void execute(true)
                  : void inspect()
              }
            >
              Xác minh cùng quyết định
            </button>
            {currentAction !== 'confirm' && currentAction !== 'approve' && (
              <button onClick={() => void execute(true)}>Thử lại đúng quyết định</button>
            )}
          </>
        )}
        {status === 'conflict' && (
          <button onClick={() => void inspect()}>Tải bản hiện tại để so sánh</button>
        )}
        {status === 'committed' && intent && (
          <button
            disabled={refreshing}
            onClick={() =>
              void refresh(intent, acknowledgedRevision).catch((e) => {
                if (live() && !accessFailure(e)) setError('Chưa tải lại được kết quả đã ghi nhận.');
              })
            }
          >
            Tải lại kết quả đã ghi nhận
          </button>
        )}
        {status === 'done' && <button onClick={onClose}>Đóng</button>}
      </div>
    </section>
  );
}
