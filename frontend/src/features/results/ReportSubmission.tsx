import { useMemo, useRef, useState } from 'react';
import { useSession } from '../../shared/http/use-session';
import { HttpFailure } from '../../shared/http/client';
import { WorkspaceDialog } from '../accounts/WorkspaceDialog';
import {
  ResultsClient,
  assertResultAcknowledgement,
  validateSavedReport,
  reportStateLabels,
  formatResultInstant,
  type ReportDetail,
  type ReportValidation,
} from './results-model';
import { isResultsReadLoss } from './results-access';
import type { ResultsGuard } from './MatchReportEditor';
import css from './Results.module.css';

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
  const { client, store, epoch } = useSession();
  const api = useMemo(() => new ResultsClient(client), [client]);
  const [validation, setValidation] = useState<ReportValidation>();
  const [open, setOpen] = useState(false);
  const [action, setAction] = useState<'submit' | 'withdraw'>('submit');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [recovery, setRecovery] = useState<'unknown' | 'conflict' | 'committed'>();
  const [error, setError] = useState('');
  const [comparison, setComparison] = useState<ReportDetail>();
  const receiptRevision = useRef<string | null>(null);
  const flight = useRef(false);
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
    if (store.getSnapshot().epoch !== epoch) return;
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
      setValidation(undefined);
      failure(e);
    } finally {
      flight.current = false;
      setBusy(false);
    }
  }
  async function refresh() {
    const fresh = (await api.detail(detail.id)).data;
    if (store.getSnapshot().epoch !== epoch) return;
    if (
      fresh.id !== detail.id ||
      !/^[1-9][0-9]*$/.test(fresh.revision) ||
      (receiptRevision.current && BigInt(fresh.revision) < BigInt(receiptRevision.current))
    )
      throw new HttpFailure(503, 'INVALID_RESPONSE');
    if (recovery === 'conflict') {
      setComparison(fresh);
      return;
    }
    if (
      recovery === 'unknown' &&
      !(action === 'submit'
        ? fresh.submittedAt && fresh.contentDigest === detail.contentDigest
        : fresh.state === 'WITHDRAWN' &&
          fresh.decidedBy === store.getSnapshot().session?.account.id &&
          fresh.decisionReason === reason.trim())
    ) {
      if (fresh.state !== detail.state) {
        setRecovery('conflict');
        setComparison(fresh);
      }
      setError('Chưa xác minh được kết quả xử lý. Giữ nguyên yêu cầu để kiểm tra lại.');
      return;
    }
    onUpdated(fresh);
    setOpen(false);
    setRecovery(undefined);
    setValidation(undefined);
    onGuardChange({ dirty: false, locked: false });
  }
  async function submit() {
    if (
      flight.current ||
      (action === 'submit' ? !proof : !reason.trim()) ||
      guard.dirty ||
      guard.locked ||
      recovery
    )
      return;
    flight.current = true;
    setBusy(true);
    onGuardChange({ dirty: false, locked: true });
    try {
      const receipt =
        action === 'submit'
          ? await api.submit(detail.id, {
              expectedRevision: detail.revision,
              expectedCaseRevision: detail.expectedCaseRevision,
              expectedMatchRevision: detail.expectedMatchRevision,
              reviewedContentDigest: validation!.contentDigest,
              reviewedBasisDigest: validation!.basisDigest,
            })
          : await api.process(detail.id, 'withdraw', {
              expectedRevision: detail.revision,
              expectedCaseRevision: detail.expectedCaseRevision,
              submittedVersionId: detail.id,
              reason: reason.trim(),
            });
      assertResultAcknowledgement(receipt.data, detail.id, detail.revision);
      if (store.getSnapshot().epoch !== epoch) return;
      receiptRevision.current = receipt.data.revision;
      setRecovery('committed');
      try {
        await refresh();
      } catch (e) {
        failure(e);
        setError('Đã nộp biên bản thành công. Chưa tải lại được dữ liệu.');
      }
    } catch (e) {
      if (store.getSnapshot().epoch !== epoch) return;
      if (e instanceof HttpFailure && e.unknownOutcome) {
        setRecovery('unknown');
        setError('Chưa xác định kết quả nộp biên bản. Kiểm tra lại đúng phiên bản.');
      } else {
        setRecovery(e instanceof HttpFailure && e.status === 409 ? 'conflict' : undefined);
        onGuardChange({ dirty: true, locked: false });
        failure(e);
      }
    } finally {
      flight.current = false;
      setBusy(false);
    }
  }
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
        title={`${action === 'submit' ? 'Nộp' : 'Rút'} biên bản · Phiên bản ${detail.versionNumber}`}
        footer={null}
        closable={!busy && !recovery}
        mask={{ closable: !busy && !recovery }}
        onCancel={() => {
          if (!busy && !recovery) {
            setOpen(false);
            onGuardChange({ dirty: false, locked: false });
          }
        }}
      >
        <p>
          {detail.match.homeClub.name} – {detail.match.awayClub.name}
        </p>
        <p>
          {action === 'submit'
            ? 'Nộp nguyên nội dung đã lưu để xác nhận độc lập. Biên bản chờ xác nhận chưa phải kết quả chính thức.'
            : 'Rút yêu cầu xác nhận; nội dung đã nộp và diễn biến trận vẫn được lưu. Muốn bổ sung phải tạo bản nháp kế tiếp.'}
        </p>
        {action === 'withdraw' && (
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
                  Phiên bản {detail.versionNumber} · {reportStateLabels[detail.state]} ·{' '}
                  {detail.enteredHomeScore} – {detail.enteredAwayScore}
                  <br />
                  {formatResultInstant(detail.actualKickoff ?? null)} · {detail.refereeName}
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
              onClick={() => {
                onUpdated(comparison);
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
                disabled={busy || (action === 'submit' ? !proof : !reason.trim())}
                onClick={() => void submit()}
              >
                Xác nhận {action === 'submit' ? 'nộp' : 'rút'} biên bản
              </button>
            </>
          )}
          {recovery && (
            <button disabled={busy} onClick={() => void refresh().catch(failure)}>
              Kiểm tra kết quả xử lý
            </button>
          )}
        </div>
      </WorkspaceDialog>
    </section>
  );
}
