import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useSession } from '../../shared/http/use-session';
import { HttpFailure } from '../../shared/http/client';
import { WorkspaceDialog } from '../accounts/WorkspaceDialog';
import {
  ResultsClient,
  validateSavedReport,
  formatResultInstant,
  reportStateLabels,
  resultBlockerMessage,
  type ReportDetail,
  type ReportValidation,
} from './results-model';
import { ResultDecisionRecovery } from './ResultDecisionRecovery';
import { ScheduleReconciliationReview } from './ScheduleReconciliationReview';
import { CorrectionComparisonTable } from './OfficialCorrectionEditor';
import { isResultsReadLoss } from './results-access';
import type { ResultsGuard } from './MatchReportEditor';
import css from './Results.module.css';

/** Independent Season Manager review for a pending UC19 official-result correction. */
export function OfficialCorrectionReview({
  detail,
  onUpdated,
  onGuardChange,
  onAccessLost,
}: {
  detail: ReportDetail;
  onUpdated: (detail: ReportDetail) => void;
  onGuardChange: (guard: ResultsGuard) => void;
  onAccessLost: () => void;
}) {
  const { client, store, epoch } = useSession();
  const api = useMemo(() => new ResultsClient(client), [client]);
  const [action, setAction] = useState<'approve' | 'return' | 'reject'>('approve');
  const [reviewed, setReviewed] = useState<ReportDetail>();
  const [validation, setValidation] = useState<ReportValidation>();
  const [comparison, setComparison] = useState<ReportDetail>();
  const [busy, setBusy] = useState(false);
  const [locked, setLocked] = useState(false);
  const [error, setError] = useState('');
  const loading = useRef(false);
  const readGeneration = useRef(0);

  useLayoutEffect(
    () => () => {
      ++readGeneration.current;
    },
    [],
  );

  function currentRead(generation: number) {
    return readGeneration.current === generation && store.getSnapshot().epoch === epoch;
  }

  function guard(next: ResultsGuard) {
    setLocked(next.locked);
    onGuardChange(next);
  }

  function finishReview() {
    ++readGeneration.current;
    setReviewed(undefined);
    setComparison(undefined);
    setError('');
    guard({ dirty: false, locked: false });
  }

  function close() {
    if (!locked && !busy) finishReview();
  }

  async function compare(id: string) {
    const generation = ++readGeneration.current;
    try {
      const fresh = (await api.correctionDetail(id)).data;
      if (currentRead(generation)) setComparison(fresh);
    } catch (e) {
      if (!currentRead(generation)) return;
      if (isResultsReadLoss(e)) onAccessLost();
      else setError('Chưa thể tải đề nghị điều chỉnh hiện tại.');
    }
  }

  async function open(nextAction: typeof action) {
    if (loading.current || reviewed) return;
    const generation = ++readGeneration.current;
    let accessLost = false;
    const saved = structuredClone(detail);
    setReviewed(saved);
    setAction(nextAction);
    setValidation(undefined);
    setComparison(undefined);
    setError('');
    setBusy(true);
    guard({ dirty: true, locked: true });
    loading.current = true;
    try {
      const fresh = (await api.correctionDetail(saved.id)).data;
      if (!currentRead(generation)) return;
      if (
        fresh.id !== saved.id ||
        fresh.revision !== saved.revision ||
        fresh.expectedCaseRevision !== saved.expectedCaseRevision ||
        fresh.expectedMatchRevision !== saved.expectedMatchRevision ||
        fresh.baseOfficialReportVersionId !== saved.baseOfficialReportVersionId ||
        fresh.officialVersionId !== saved.officialVersionId ||
        fresh.contentDigest !== saved.contentDigest ||
        fresh.currentBasisDigest !== saved.currentBasisDigest
      ) {
        setComparison(fresh);
        throw new HttpFailure(409, 'BASIS_CHANGED');
      }
      if (
        !fresh.allowedActions.includes(
          nextAction === 'approve' ? 'APPROVE' : nextAction === 'return' ? 'RETURN' : 'REJECT',
        )
      ) {
        setComparison(fresh);
        throw new HttpFailure(409, 'BASIS_CHANGED');
      }
      const findings = await validateSavedReport(api, fresh);
      if (!currentRead(generation)) return;
      setReviewed(fresh);
      setValidation(findings);
    } catch (e) {
      if (!currentRead(generation)) return;
      if (isResultsReadLoss(e)) {
        accessLost = true;
        onAccessLost();
      } else
        setError(
          'Chưa thể xác minh đầy đủ đúng đề nghị điều chỉnh và kết quả chính thức làm căn cứ. Tải bản hiện tại để so sánh.',
        );
    } finally {
      loading.current = false;
      if (!accessLost && currentRead(generation)) {
        setBusy(false);
        guard({ dirty: true, locked: false });
      }
    }
  }

  if (detail.state !== 'PENDING' || !detail.baseOfficialReportVersionId) return null;

  return (
    <section className={css.panel} aria-label="Xem xét điều chỉnh kết quả chính thức">
      <h2>Xem xét độc lập đề nghị điều chỉnh · Phiên bản {detail.versionNumber}</h2>
      <dl className={css.facts}>
        <div>
          <dt>Người chuẩn bị và tham gia sửa</dt>
          <dd>
            {detail.contributors.map((c) => `${c.fullName} · ${c.personnelCode}`).join(', ') ||
              'Chưa tải được thông tin người tham gia'}
          </dd>
        </div>
        <div>
          <dt>Thời điểm nộp</dt>
          <dd>{formatResultInstant(detail.submittedAt ?? null)}</dd>
        </div>
        <div className={css.wide}>
          <dt>Lý do điều chỉnh</dt>
          <dd>{detail.correctionReason ?? '—'}</dd>
        </div>
      </dl>
      <ScheduleReconciliationReview detail={detail} />
      <div className={css.actions}>
        {(
          [
            ['APPROVE', 'approve', 'Xem xét phê duyệt điều chỉnh'],
            ['RETURN', 'return', 'Trả lại bổ sung'],
            ['REJECT', 'reject', 'Từ chối điều chỉnh'],
          ] as const
        )
          .filter(([cap]) => detail.allowedActions.includes(cap))
          .map(([cap, key, label]) => (
            <button
              key={cap}
              data-primary={cap === 'APPROVE' || undefined}
              disabled={!!reviewed || busy}
              onClick={() => void open(key)}
            >
              {label}
            </button>
          ))}
      </div>
      {!detail.allowedActions.some((a) => ['APPROVE', 'RETURN', 'REJECT'].includes(a)) && (
        <p>
          Đề nghị điều chỉnh này chỉ được xem theo trách nhiệm hiện tại. Không có quyền quyết định
          độc lập khả dụng.
        </p>
      )}
      <WorkspaceDialog
        open={!!reviewed}
        title={`Xem xét điều chỉnh · Phiên bản ${reviewed?.versionNumber ?? detail.versionNumber}`}
        footer={null}
        width={900}
        closable={!locked && !busy}
        mask={{ closable: !locked && !busy }}
        onCancel={close}
      >
        {reviewed && (
          <div className={css.page}>
            <dl className={css.facts}>
              <div>
                <dt>Trận đấu</dt>
                <dd>
                  Vòng {reviewed.match.roundNumber} · {reviewed.match.homeClub.name} –{' '}
                  {reviewed.match.awayClub.name}
                </dd>
              </div>
              <div>
                <dt>Trạng thái đề nghị</dt>
                <dd>
                  {reportStateLabels[reviewed.state]} · Phiên bản {reviewed.versionNumber}
                </dd>
              </div>
              <div className={css.wide}>
                <dt>Lý do điều chỉnh</dt>
                <dd>{reviewed.correctionReason ?? '—'}</dd>
              </div>
              <div className={css.wide}>
                <dt>Người tham gia chuẩn bị/sửa</dt>
                <dd>
                  {reviewed.contributors
                    .map((c) => `${c.fullName} · ${c.personnelCode}`)
                    .join(', ')}
                </dd>
              </div>
            </dl>
            <CorrectionComparisonTable
              baseline={reviewed.baseline}
              proposal={reviewed}
              staleBaseline={reviewed.officialVersionId !== reviewed.baseOfficialReportVersionId}
            />
            <ScheduleReconciliationReview detail={reviewed} />
            {busy && <p role="status">Đang kiểm tra toàn bộ đề nghị điều chỉnh…</p>}
            {error && (
              <p role="alert" className={css.error}>
                {error}
              </p>
            )}
            {validation && (
              <section aria-label="Kết quả kiểm tra toàn bộ đề nghị điều chỉnh">
                <p>
                  {validation.blockingCount
                    ? `${validation.blockingCount} phát hiện chặn.`
                    : 'Đã kiểm tra đầy đủ đề nghị điều chỉnh.'}
                </p>
                <ol>
                  {validation.findings.map((f) => (
                    <li className={css.error} key={f.findingId}>
                      {f.message}
                    </li>
                  ))}
                </ol>
              </section>
            )}
            {!busy && !error && validation && (
              <ResultDecisionRecovery
                reviewed={reviewed}
                action={action}
                validation={validation}
                onUpdated={onUpdated}
                onClose={finishReview}
                onGuardChange={guard}
                onAccessLost={onAccessLost}
              />
            )}
            {!busy && error && (
              <div className={css.actions}>
                <button onClick={() => void compare(reviewed.id)}>
                  Tải bản hiện tại để so sánh
                </button>
                <button onClick={close}>Đóng</button>
              </div>
            )}
            {comparison && (
              <>
                <h3>Đã xem và hiện tại</h3>
                <ul aria-label="Lý do chặn hiện tại">
                  {comparison.blockedReasons.map((code) => (
                    <li key={code}>{resultBlockerMessage(code)}</li>
                  ))}
                </ul>
                <dl className={css.facts}>
                  <div>
                    <dt>Đã xem</dt>
                    <dd>
                      {reportStateLabels[reviewed.state]} · {reviewed.enteredHomeScore} –{' '}
                      {reviewed.enteredAwayScore}
                    </dd>
                  </div>
                  <div>
                    <dt>Hiện tại</dt>
                    <dd>
                      {reportStateLabels[comparison.state]} · {comparison.enteredHomeScore} –{' '}
                      {comparison.enteredAwayScore}
                    </dd>
                  </div>
                </dl>
                <button
                  onClick={() => {
                    onUpdated(comparison);
                    finishReview();
                  }}
                >
                  Dùng bản hiện tại để xem xét lại
                </button>
              </>
            )}
          </div>
        )}
      </WorkspaceDialog>
    </section>
  );
}
