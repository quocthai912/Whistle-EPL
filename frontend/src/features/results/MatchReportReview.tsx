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
import { isResultsReadLoss } from './results-access';
import type { ResultsGuard } from './MatchReportEditor';
import css from './Results.module.css';

export function MatchReportReview({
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
  const [action, setAction] = useState<'confirm' | 'return' | 'reject'>('confirm');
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
  function finishReview() {
    ++readGeneration.current;
    setReviewed(undefined);
    setComparison(undefined);
    setError('');
    guard({ dirty: false, locked: false });
  }
  async function compare(id: string) {
    const generation = ++readGeneration.current;
    try {
      const fresh = (await api.detail(id)).data;
      if (currentRead(generation)) setComparison(fresh);
    } catch (e) {
      if (!currentRead(generation)) return;
      if (isResultsReadLoss(e)) onAccessLost();
      else setError('Chưa thể tải bản hiện tại.');
    }
  }
  function guard(next: ResultsGuard) {
    setLocked(next.locked);
    onGuardChange(next);
  }
  function close() {
    if (!locked && !busy) finishReview();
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
      const fresh = (await api.detail(saved.id)).data;
      if (!currentRead(generation)) return;
      if (
        fresh.id !== saved.id ||
        fresh.revision !== saved.revision ||
        fresh.expectedCaseRevision !== saved.expectedCaseRevision ||
        fresh.expectedMatchRevision !== saved.expectedMatchRevision ||
        fresh.contentDigest !== saved.contentDigest ||
        fresh.currentBasisDigest !== saved.currentBasisDigest
      ) {
        setComparison(fresh);
        throw new HttpFailure(409, 'BASIS_CHANGED');
      }
      if (
        !fresh.allowedActions.includes(
          nextAction === 'confirm' ? 'CONFIRM' : nextAction === 'return' ? 'RETURN' : 'REJECT',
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
          'Chưa thể xác minh đầy đủ đúng biên bản và căn cứ đã xem. Tải bản hiện tại để so sánh.',
        );
    } finally {
      loading.current = false;
      if (!accessLost && currentRead(generation)) {
        setBusy(false);
        guard({ dirty: true, locked: false });
      }
    }
  }
  if (detail.state !== 'PENDING' || detail.baseOfficialReportVersionId) return null;
  return (
    <section className={css.panel} aria-label="Xem xét biên bản đã nộp">
      <h2>Xem xét độc lập · Phiên bản {detail.versionNumber}</h2>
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
      </dl>
      <p>
        Nội dung đã nộp ở trên được giữ nguyên. Người tham gia chuẩn bị hoặc sửa không được xác nhận
        biên bản này.
      </p>
      <div className={css.actions}>
        {(
          [
            ['CONFIRM', 'confirm', 'Xem xét xác nhận'],
            ['RETURN', 'return', 'Trả lại bổ sung'],
            ['REJECT', 'reject', 'Từ chối biên bản'],
          ] as const
        )
          .filter(([cap]) => detail.allowedActions.includes(cap))
          .map(([cap, key, label]) => (
            <button key={cap} disabled={!!reviewed || busy} onClick={() => void open(key)}>
              {label}
            </button>
          ))}
      </div>
      {!detail.allowedActions.some((a) => ['CONFIRM', 'RETURN', 'REJECT'].includes(a)) && (
        <p>
          Phiên bản này chỉ được xem theo trách nhiệm hiện tại. Không có quyết định độc lập khả
          dụng.
        </p>
      )}
      <WorkspaceDialog
        open={!!reviewed}
        title={`Xem xét biên bản · Phiên bản ${reviewed?.versionNumber ?? detail.versionNumber}`}
        footer={null}
        width={860}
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
                <dt>Nội dung đã nộp</dt>
                <dd>
                  {reportStateLabels[reviewed.state]} · Phiên bản {reviewed.versionNumber}
                </dd>
              </div>
              <div>
                <dt>Thời gian thực tế</dt>
                <dd>
                  {formatResultInstant(reviewed.actualKickoff ?? null)} –{' '}
                  {formatResultInstant(reviewed.actualEnd ?? null)}
                </dd>
              </div>
              <div>
                <dt>Người tham gia chuẩn bị/sửa</dt>
                <dd>
                  {reviewed.contributors
                    .map((c) => `${c.fullName} · ${c.personnelCode}`)
                    .join(', ')}
                </dd>
              </div>
              <div>
                <dt>Trọng tài và biên bản gốc</dt>
                <dd>
                  {reviewed.refereeName} · {reviewed.originalReportReference}
                </dd>
              </div>
              <div>
                <dt>Đối chiếu chữ ký</dt>
                <dd>
                  {reviewed.signatureChecker?.fullName ?? 'Chưa tải được người đối chiếu'} ·{' '}
                  {formatResultInstant(reviewed.signatureCheckedAt)}
                </dd>
              </div>
            </dl>
            <details>
              <summary>Căn cứ thi đấu và danh mục</summary>
              <p>Danh mục tại {formatResultInstant(reviewed.actualKickoff ?? null)}</p>
              <p>
                {[...reviewed.choices.goalTypes, ...reviewed.choices.cardTypes]
                  .map((t) => `${t.code} · ${t.name}`)
                  .join('; ') || 'Không có loại sự kiện trong biên bản.'}
              </p>
              <p>
                {reviewed.appearances?.length ?? 0} cầu thủ · {reviewed.goals?.length ?? 0} bàn
                thắng · {reviewed.cards?.length ?? 0} thẻ phạt. Toàn bộ nội dung đã nộp được giữ
                trên canvas chỉ đọc.
              </p>
              <p>
                Giờ dự kiến đang ghi nhận:{' '}
                {formatResultInstant(reviewed.match.schedule?.scheduledAt ?? null)}
              </p>
              {reviewed.scheduleBasis?.discrepancyReason && (
                <p>Lý do chênh lệch: {reviewed.scheduleBasis.discrepancyReason}</p>
              )}
              {reviewed.scheduleBasis?.reconciliationRequested && (
                <p>
                  Biên bản có đề nghị đối soát lịch sau bị ghi sai. Việc giải phóng cam kết lịch và
                  kết quả chính thức phải được ghi nhận cùng nhau khi đầy đủ căn cứ.
                </p>
              )}
            </details>
            {busy && <p role="status">Đang kiểm tra toàn bộ nội dung đã nộp…</p>}
            {error && (
              <p role="alert" className={css.error}>
                {error}
              </p>
            )}
            {validation && (
              <section aria-label="Kết quả kiểm tra toàn bộ biên bản">
                <p>
                  {validation.blockingCount
                    ? `${validation.blockingCount} phát hiện chặn.`
                    : 'Đã kiểm tra đầy đủ biên bản đã nộp.'}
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
              <>
                <button onClick={() => void compare(reviewed.id)}>
                  Tải bản hiện tại để so sánh
                </button>
                <button onClick={close}>Đóng</button>
              </>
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
