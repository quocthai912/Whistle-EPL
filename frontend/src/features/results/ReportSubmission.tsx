import { useEffect, useMemo, useRef, useState } from 'react';
import { useSession } from '../../shared/http/use-session';
import { HttpFailure } from '../../shared/http/client';
import { WorkspaceDialog } from '../accounts/WorkspaceDialog';
import {
  ResultsClient,
  assertResultAcknowledgement,
  validateSavedReport,
  reportStateLabels,
  formatResultInstant,
  normalizeResultReason,
  type ReportDetail,
  type ReportValidation,
  type ReportReview,
  type ReportProcessing,
} from './results-model';
import { isResultsReadLoss } from './results-access';
import type { ResultsGuard } from './MatchReportEditor';
import css from './Results.module.css';

type SubmissionIntent = {
  reviewed: ReportDetail;
  epoch: number;
  accountId: string;
} & ({ action: 'submit'; body: ReportReview } | { action: 'withdraw'; body: ReportProcessing });

export function ReportSubmission({
  detail,
  guard,
  onUpdated,
  onGuardChange,
  onAccessLost,
}: {
  detail: ReportDetail;
  guard: ResultsGuard;
  onUpdated: (detail: ReportDetail) => void;
  onGuardChange: (guard: ResultsGuard) => void;
  onAccessLost: () => void;
}) {
  const { client, store, epoch, session } = useSession();
  const api = useMemo(() => new ResultsClient(client), [client]);
  const [validation, setValidation] = useState<ReportValidation>();
  const [open, setOpen] = useState(false);
  const [action, setAction] = useState<'submit' | 'withdraw'>('submit');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [recovery, setRecovery] = useState<'unknown' | 'conflict' | 'committed'>();
  const [error, setError] = useState('');
  const [validationConflict, setValidationConflict] = useState<ReportDetail>();
  const [comparison, setComparison] = useState<ReportDetail>();
  const receiptRevision = useRef<string | null>(null);
  const flight = useRef(false);
  const reading = useRef(false);
  const mounted = useRef(true);
  const intent = useRef<SubmissionIntent | null>(null);
  const [owner] = useState(() => ({ epoch, accountId: session?.account.id }));
  const [retryReady, setRetryReady] = useState(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const live = () =>
    mounted.current &&
    store.getSnapshot().epoch === owner.epoch &&
    store.getSnapshot().session?.account.id === owner.accountId &&
    !store.getSnapshot().session?.changeRequired;
  const proof =
    validation?.validatedRevision === detail.revision &&
    validation.contentDigest === detail.contentDigest &&
    validation.basisDigest === detail.currentBasisDigest &&
    validation.blockingCount === 0;
  const currentValidation =
    !guard.dirty &&
    validation?.validatedRevision === detail.revision &&
    validation.contentDigest === detail.contentDigest &&
    validation.basisDigest === detail.currentBasisDigest
      ? validation
      : undefined;
  function failure(e: unknown) {
    if (!live()) return;
    if (isResultsReadLoss(e)) {
      onAccessLost();
      return;
    }
    setError(
      e instanceof HttpFailure && e.status === 409
        ? 'Căn cứ đã thay đổi. Tải lại biên bản để xem xét.'
        : 'Chưa thể hoàn tất thao tác. Nội dung đã lưu được giữ nguyên.',
    );
  }
  async function validate() {
    if (flight.current || guard.dirty || guard.locked) return;
    flight.current = true;
    setBusy(true);
    setError('');
    try {
      const v = await validateSavedReport(api, detail);
      if (store.getSnapshot().epoch === epoch) setValidation(v);
    } catch (e) {
      if (!live()) return;
      setValidation(undefined);
      if (e instanceof HttpFailure && e.status === 409) {
        setValidationConflict(detail);
        setRecovery('conflict');
        setOpen(true);
      }
      failure(e);
    } finally {
      flight.current = false;
      setBusy(false);
    }
  }
  async function refresh() {
    const command = intent.current;
    const reviewed = validationConflict ?? command?.reviewed;
    if (reading.current || !reviewed || !live()) return;
    reading.current = true;
    setBusy(true);
    setRetryReady(false);
    try {
      const fresh = (
        await (reviewed.baseOfficialReportVersionId
          ? api.correctionDetail(reviewed.id)
          : api.detail(reviewed.id))
      ).data;
      if (!live()) return;
      if (
        fresh.id !== reviewed.id ||
        fresh.matchId !== reviewed.matchId ||
        fresh.seasonId !== reviewed.seasonId ||
        fresh.caseId !== reviewed.caseId ||
        !/^[1-9][0-9]*$/.test(fresh.revision) ||
        (!validationConflict &&
          receiptRevision.current &&
          BigInt(fresh.revision) < BigInt(receiptRevision.current))
      )
        throw new HttpFailure(503, 'INVALID_RESPONSE');
      if (validationConflict || (recovery === 'conflict' && !receiptRevision.current)) {
        setComparison(fresh);
        return;
      }
      if (!command) return;
      if (!receiptRevision.current) {
        const proven =
          command.action === 'submit'
            ? await submittedTransition(command, fresh)
            : fresh.state === 'WITHDRAWN' &&
              fresh.decidedBy === command.accountId &&
              normalizeResultReason(fresh.decisionReason ?? '') === command.body.reason &&
              BigInt(fresh.revision) === BigInt(command.body.expectedRevision) + 1n;
        if (!live()) return;
        if (!proven) {
          const unchanged =
            fresh.state === command.reviewed.state &&
            fresh.revision === command.reviewed.revision &&
            fresh.expectedCaseRevision === command.reviewed.expectedCaseRevision &&
            fresh.expectedMatchRevision === command.reviewed.expectedMatchRevision &&
            fresh.contentDigest === command.reviewed.contentDigest &&
            fresh.currentBasisDigest === command.reviewed.currentBasisDigest &&
            fresh.allowedActions.includes(command.action === 'submit' ? 'SUBMIT' : 'WITHDRAW');
          if (unchanged) setRetryReady(true);
          else {
            setRecovery('conflict');
            setComparison(fresh);
          }
          setError('Chưa xác minh được kết quả xử lý. Giữ nguyên yêu cầu để kiểm tra lại.');
          return;
        }
      }
      intent.current = null;
      onUpdated(fresh);
      setOpen(false);
      setRecovery(undefined);
      setValidation(undefined);
      onGuardChange({ dirty: false, locked: false });
    } finally {
      reading.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  async function submittedTransition(
    command: Extract<SubmissionIntent, { action: 'submit' }>,
    fresh: ReportDetail,
  ) {
    for (let page = 1; page <= 10000; page++) {
      const response = await api.history(command.reviewed.matchId, {
        action: 'MATCH_REPORT_SUBMITTED',
        page,
        pageSize: 100,
      });
      if (!live()) return false;
      if (
        response.data.some(
          (event) =>
            event.actionCode === 'MATCH_REPORT_SUBMITTED' &&
            event.actorId === command.accountId &&
            event.objectKind === 'MatchReportCase' &&
            event.objectId === command.reviewed.caseId &&
            event.before?.reportVersionId === command.reviewed.id &&
            event.before.matchId === command.reviewed.matchId &&
            event.before.state === 'DRAFT' &&
            event.before.revision === command.body.expectedRevision &&
            event.before.reviewedContentDigest === command.body.reviewedContentDigest &&
            event.before.reviewedBasisDigest === command.body.reviewedBasisDigest &&
            event.after?.reportVersionId === command.reviewed.id &&
            event.after.matchId === command.reviewed.matchId &&
            event.after.state === 'PENDING' &&
            event.after.revision === String(BigInt(command.body.expectedRevision) + 1n) &&
            BigInt(fresh.revision) >= BigInt(String(event.after.revision)),
        )
      )
        return true;
      const total = (response.meta as { total?: number } | undefined)?.total;
      if (response.data.length < 100 || (total !== undefined && page * 100 >= total)) return false;
    }
    throw new HttpFailure(503, 'DEPENDENCY_UNAVAILABLE');
  }
  async function submit(retry = false) {
    if (
      flight.current ||
      reading.current ||
      !live() ||
      (retry
        ? !retryReady || !intent.current
        : (action === 'submit' ? !proof : !reason.trim()) ||
          guard.dirty ||
          guard.locked ||
          !!recovery)
    )
      return;
    const common = {
      reviewed: structuredClone(detail),
      epoch: owner.epoch,
      accountId: owner.accountId!,
    };
    const command: SubmissionIntent =
      intent.current ??
      (action === 'submit'
        ? {
            ...common,
            action,
            body: {
              expectedRevision: detail.revision,
              expectedCaseRevision: detail.expectedCaseRevision,
              expectedMatchRevision: detail.expectedMatchRevision,
              reviewedContentDigest: validation!.contentDigest,
              reviewedBasisDigest: validation!.basisDigest,
            },
          }
        : {
            ...common,
            action,
            body: {
              expectedRevision: detail.revision,
              expectedCaseRevision: detail.expectedCaseRevision,
              submittedVersionId: detail.id,
              reason: normalizeResultReason(reason),
            },
          });
    if (
      command.epoch !== store.getSnapshot().epoch ||
      command.accountId !== store.getSnapshot().session?.account.id
    )
      return;
    intent.current = command;
    flight.current = true;
    setBusy(true);
    setRetryReady(false);
    setError('');
    onGuardChange({ dirty: false, locked: true });
    try {
      const isCorrection = !!command.reviewed.baseOfficialReportVersionId;
      const receipt =
        command.action === 'submit'
          ? isCorrection
            ? await api.submitCorrection(command.reviewed.id, {
                ...command.body,
                baseOfficialReportVersionId: command.reviewed.baseOfficialReportVersionId!,
              })
            : await api.submit(command.reviewed.id, command.body)
          : isCorrection
            ? await api.processCorrection(command.reviewed.id, 'withdraw', command.body)
            : await api.process(command.reviewed.id, 'withdraw', command.body);
      if (!live()) return;
      assertResultAcknowledgement(receipt.data, command.reviewed.id, command.body.expectedRevision);
      receiptRevision.current = receipt.data.revision;
      setRecovery('committed');
      try {
        await refresh();
      } catch (e) {
        failure(e);
        if (live()) setError('Thao tác đã thành công. Chưa tải lại được dữ liệu.');
      }
    } catch (e) {
      if (!live()) return;
      if (e instanceof HttpFailure && e.unknownOutcome) {
        setRecovery('unknown');
        setError('Chưa xác định kết quả nộp biên bản. Kiểm tra lại đúng phiên bản.');
      } else {
        setRecovery(e instanceof HttpFailure && e.status === 409 ? 'conflict' : undefined);
        if (!(e instanceof HttpFailure && e.status === 409)) intent.current = null;
        onGuardChange({ dirty: true, locked: false });
        failure(e);
      }
    } finally {
      flight.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  if (epoch !== owner.epoch || session?.account.id !== owner.accountId || session?.changeRequired)
    return <p role="alert">Phiên đăng nhập đã thay đổi. Tải lại biên bản trong phiên hiện tại.</p>;
  const comparedReport = validationConflict ?? detail;
  return (
    <section className={css.page} aria-label="Kiểm tra và nộp biên bản">
      <div className={css.actions}>
        <button
          disabled={guard.dirty || guard.locked || busy || !!recovery}
          onClick={() => void validate()}
        >
          Kiểm tra bản đã lưu
        </button>
        {detail.allowedActions.includes('SUBMIT') && (
          <button
            disabled={!proof || guard.dirty || guard.locked || busy || !!recovery}
            onClick={() => {
              setAction('submit');
              intent.current = null;
              receiptRevision.current = null;
              setError('');
              setOpen(true);
              onGuardChange({ dirty: true, locked: false });
            }}
          >
            Nộp biên bản
          </button>
        )}
        {detail.allowedActions.includes('WITHDRAW') && (
          <button
            disabled={busy || guard.locked || !!recovery}
            onClick={() => {
              setAction('withdraw');
              intent.current = null;
              receiptRevision.current = null;
              setError('');
              setReason('');
              setOpen(true);
              onGuardChange({ dirty: true, locked: false });
            }}
          >
            Rút biên bản đã nộp
          </button>
        )}
      </div>
      {guard.dirty && <p>Lưu bản nháp trước khi kiểm tra hoặc nộp.</p>}
      {currentValidation && (
        <>
          <p role="status">
            {currentValidation.blockingCount
              ? `${currentValidation.blockingCount} phát hiện chặn cần xử lý.`
              : 'Biên bản đã lưu không còn phát hiện chặn.'}
          </p>
          <ol>
            {currentValidation.findings.map((f) => (
              <li key={f.findingId} className={css.error}>
                {f.message}
              </li>
            ))}
          </ol>
        </>
      )}
      {validation && !currentValidation && (
        <p>Biên bản đã thay đổi sau lần kiểm tra. Kiểm tra lại bản đã lưu trước khi nộp.</p>
      )}
      {!open && error && (
        <p role="alert" className={css.error}>
          {error}
        </p>
      )}
      <WorkspaceDialog
        open={open}
        title={
          validationConflict
            ? 'So sánh biên bản đã lưu'
            : `${action === 'submit' ? 'Nộp' : 'Rút'} biên bản · Phiên bản ${detail.versionNumber}`
        }
        footer={null}
        closable={!busy && (!recovery || !!validationConflict)}
        mask={{ closable: !busy && (!recovery || !!validationConflict) }}
        onCancel={() => {
          if (!busy && validationConflict) {
            setOpen(false);
            setValidationConflict(undefined);
            setComparison(undefined);
            setRecovery(undefined);
            setError('');
          } else if (!busy && !recovery) {
            setOpen(false);
            onGuardChange({ dirty: false, locked: false });
          }
        }}
      >
        <p>
          {detail.match.homeClub.name} – {detail.match.awayClub.name}
        </p>
        {!validationConflict && (
          <p>
            {action === 'submit'
              ? 'Nộp nguyên nội dung đã lưu để xác nhận độc lập. Biên bản chờ xác nhận chưa phải kết quả chính thức.'
              : 'Rút yêu cầu xác nhận; nội dung đã nộp và diễn biến trận vẫn được lưu. Muốn bổ sung phải tạo bản nháp kế tiếp.'}
          </p>
        )}
        {!validationConflict && action === 'withdraw' && (
          <label>
            Lý do rút
            <textarea
              value={reason}
              maxLength={2000}
              disabled={busy || !!recovery}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
        )}
        {error && (
          <p role="alert" className={css.error}>
            {error}
          </p>
        )}
        {comparison && (
          <>
            <h3>Đã xem và hiện tại</h3>
            <p>Nội dung đang nhập được giữ lại cho đến khi bạn chọn dùng bản hiện tại.</p>
            <dl className={css.facts}>
              <div>
                <dt>Đã xem</dt>
                <dd>
                  Phiên bản {comparedReport.versionNumber} ·{' '}
                  {reportStateLabels[comparedReport.state]} · {comparedReport.enteredHomeScore} –{' '}
                  {comparedReport.enteredAwayScore}
                  <br />
                  {formatResultInstant(comparedReport.actualKickoff ?? null)} ·{' '}
                  {comparedReport.refereeName}
                </dd>
              </div>
              <div>
                <dt>Hiện tại</dt>
                <dd>
                  Phiên bản {comparison.versionNumber} · {reportStateLabels[comparison.state]} ·{' '}
                  {comparison.enteredHomeScore} – {comparison.enteredAwayScore}
                  <br />
                  {formatResultInstant(comparison.actualKickoff ?? null)} · {comparison.refereeName}
                </dd>
              </div>
            </dl>
            <button
              disabled={busy}
              onClick={() => {
                onUpdated(comparison);
                setValidationConflict(undefined);
                setError('');
                setOpen(false);
                setComparison(undefined);
                setRecovery(undefined);
                setValidation(undefined);
                onGuardChange({ dirty: false, locked: false });
              }}
            >
              Dùng bản hiện tại để xem xét lại
            </button>
          </>
        )}
        <div className={css.actions}>
          {!recovery && (
            <>
              <button
                disabled={busy}
                onClick={() => {
                  setOpen(false);
                  onGuardChange({ dirty: false, locked: false });
                }}
              >
                Hủy
              </button>
              <button
                data-primary
                disabled={busy || (action === 'submit' ? !proof : !reason.trim())}
                onClick={() => void submit()}
              >
                Xác nhận {action === 'submit' ? 'nộp' : 'rút'} biên bản
              </button>
            </>
          )}
          {recovery && (
            <button disabled={busy} onClick={() => void refresh().catch(failure)}>
              {validationConflict ? 'Tải bản hiện tại để so sánh' : 'Kiểm tra kết quả xử lý'}
            </button>
          )}
          {recovery === 'unknown' && retryReady && (
            <button disabled={busy} onClick={() => void submit(true)}>
              Thử lại đúng yêu cầu
            </button>
          )}
        </div>
      </WorkspaceDialog>
    </section>
  );
}
