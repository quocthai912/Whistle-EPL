import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useSession } from '../../shared/http/use-session';
import { HttpFailure } from '../../shared/http/client';
import { AdminSelect } from '../accounts/AdminSelect';
import { WorkspaceDialog } from '../accounts/WorkspaceDialog';
import { useDialogFeedback } from '../accounts/use-dialog-feedback';
import {
  ResultsClient,
  assertResultAcknowledgement,
  formatResultInstant,
  matchStateLabels,
  normalizeResultReason,
  progressionProposalStateLabels,
  reportStateLabels,
  resultBlockerMessage,
  type ProgressionCorrectionDetail,
  type ProgressionCorrectionRow,
  type ReportSummary,
} from './results-model';
import { isResultsReadLoss } from './results-access';
import type { ResultsGuard } from './MatchReportEditor';
import css from './Results.module.css';

type DecisionKind = 'approve' | 'return' | 'reject' | 'withdraw';

const decisionLabels: Record<DecisionKind, string> = {
  approve: 'Phê duyệt đảo tiến trình',
  return: 'Trả lại bổ sung',
  reject: 'Từ chối đề nghị',
  withdraw: 'Rút đề nghị đã nộp',
};

function reversalTargetOptions(state: ReportSummary['match']['state']) {
  if (state === 'ENDED')
    return [
      {
        value: 'IN_PROGRESS',
        label: 'Đang thi đấu · Giữ giờ bắt đầu, bỏ giờ kết thúc ghi nhầm',
      },
      {
        value: 'NOT_STARTED',
        label: 'Chưa bắt đầu · Xóa cả giờ bắt đầu và kết thúc ghi nhầm',
      },
    ];
  if (state === 'IN_PROGRESS')
    return [
      {
        value: 'NOT_STARTED',
        label: 'Chưa bắt đầu · Xóa giờ bắt đầu ghi nhầm',
      },
    ];
  return [];
}

function describeProposedOutcome(
  proposedState: 'NOT_STARTED' | 'IN_PROGRESS',
  proposedKickoff: string | null,
) {
  return proposedState === 'IN_PROGRESS'
    ? `Đang thi đấu · Giữ giờ bắt đầu ${formatResultInstant(proposedKickoff)} · Bỏ giờ kết thúc ghi nhầm`
    : 'Chưa bắt đầu · Xóa giờ bắt đầu và giờ kết thúc ghi nhầm';
}

function progressionBlockerMessage(code: string): string {
  if (code === 'BASIS_CHANGED')
    return 'Căn cứ trận đấu hoặc biên bản đã thay đổi. Tải lại để xem xét bản hiện tại.';
  return resultBlockerMessage(code);
}

function formatPendingReportSummary(report: ProgressionCorrectionDetail['reviewedReport']): string {
  return report
    ? `Phiên bản ${report.versionNumber} · ${reportStateLabels[report.state]}`
    : 'Không có';
}

async function loadAllCorrections(api: ResultsClient, matchId: string) {
  const rows: ProgressionCorrectionRow[] = [];
  for (let page = 1; ; page++) {
    const res = await api.progressionCorrections(matchId, { page, pageSize: 100 });
    rows.push(...res.data);
    const meta = (res as { meta?: { total?: number } }).meta;
    if (
      !meta ||
      typeof meta.total !== 'number' ||
      rows.length >= meta.total ||
      res.data.length === 0
    )
      break;
  }
  return rows;
}

/** Reasoned factual-reversal preparation, exact independent review and recovery (US5 / T044). */
export function ProgressionCorrectionReview({
  matchId,
  summary,
  onMatchChanged,
  onGuardChange,
  onAccessLost,
}: {
  matchId: string;
  summary?: ReportSummary;
  onMatchChanged: () => void;
  onGuardChange: (guard: ResultsGuard) => void;
  onAccessLost: () => void;
}) {
  const { client, store, epoch } = useSession();
  const api = useMemo(() => new ResultsClient(client), [client]);
  const [rows, setRows] = useState<ProgressionCorrectionRow[]>();
  const [selectedId, setSelectedId] = useState<string>();
  const [detail, setDetail] = useState<ProgressionCorrectionDetail>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [proposalDialog, setProposalDialog] = useState<'create' | 'successor'>();
  const [decisionDialog, setDecisionDialog] = useState<DecisionKind>();
  const [draftState, setDraftState] = useState<'NOT_STARTED' | 'IN_PROGRESS'>('IN_PROGRESS');
  const [draftReason, setDraftReason] = useState('');
  const [draftBasis, setDraftBasis] = useState('');
  const [draftDirty, setDraftDirty] = useState(false);
  const [draftBusy, setDraftBusy] = useState(false);
  const [saveCommitted, setSaveCommitted] = useState(false);
  const [saveConflict, setSaveConflict] = useState(false);
  const [draftComparison, setDraftComparison] = useState<ProgressionCorrectionDetail>();
  const [basisAcknowledged, setBasisAcknowledged] = useState(false);
  const [submitOpen, setSubmitOpen] = useState(false);
  const [submitBusy, setSubmitBusy] = useState(false);
  const [submitUnknown, setSubmitUnknown] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const generation = useRef(0);

  useLayoutEffect(
    () => () => {
      ++generation.current;
    },
    [],
  );

  useEffect(
    () => () => {
      onGuardChange({ dirty: false, locked: false });
    },
    [onGuardChange],
  );

  const loadList = useCallback(
    async (preferredId?: string): Promise<boolean> => {
      const current = ++generation.current;
      setLoading(true);
      setError('');
      try {
        const list = await loadAllCorrections(api, matchId);
        if (generation.current !== current || store.getSnapshot().epoch !== epoch) return false;
        setRows(list);
        const pick = preferredId ?? list[0]?.id;
        setSelectedId(pick);
        if (pick) {
          const loaded = (await api.progressionCorrectionDetail(pick)).data;
          if (generation.current !== current || store.getSnapshot().epoch !== epoch) return false;
          setDetail(loaded);
          setDraftState(loaded.proposedState);
          setDraftReason(loaded.correctionReason ?? '');
          setDraftBasis(loaded.supportingBasis ?? '');
          setDraftDirty(false);
          setSaveCommitted(false);
          setSaveConflict(false);
          setDraftComparison(undefined);
          setBasisAcknowledged(false);
        } else {
          setDetail(undefined);
        }
        return true;
      } catch (e) {
        if (generation.current !== current || store.getSnapshot().epoch !== epoch) return false;
        if (isResultsReadLoss(e)) onAccessLost();
        else setError('Không thể tải danh sách đề nghị đảo tiến trình. Vui lòng thử lại.');
        return false;
      } finally {
        if (generation.current === current && store.getSnapshot().epoch === epoch)
          setLoading(false);
      }
    },
    [api, matchId, epoch, store, onAccessLost],
  );

  useEffect(() => {
    let active = true;
    const current = ++generation.current;
    void loadAllCorrections(api, matchId)
      .then(async (list) => {
        if (!active || generation.current !== current || store.getSnapshot().epoch !== epoch)
          return;
        setRows(list);
        const pick = list[0]?.id;
        setSelectedId(pick);
        if (pick) {
          const loaded = (await api.progressionCorrectionDetail(pick)).data;
          if (!active || generation.current !== current || store.getSnapshot().epoch !== epoch)
            return;
          setDetail(loaded);
          setDraftState(loaded.proposedState);
          setDraftReason(loaded.correctionReason ?? '');
          setDraftBasis(loaded.supportingBasis ?? '');
          setDraftDirty(false);
          setSaveCommitted(false);
          setSaveConflict(false);
          setDraftComparison(undefined);
          setBasisAcknowledged(false);
        } else {
          setDetail(undefined);
        }
        setError('');
      })
      .catch((e: unknown) => {
        if (!active || generation.current !== current || store.getSnapshot().epoch !== epoch)
          return;
        if (isResultsReadLoss(e)) onAccessLost();
        else setError('Không thể tải danh sách đề nghị đảo tiến trình. Vui lòng thử lại.');
      })
      .finally(() => {
        if (active && generation.current === current && store.getSnapshot().epoch === epoch)
          setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [api, matchId, epoch, store, onAccessLost]);

  const handleWriteAccessFailure = useCallback(
    async (e: unknown, versionId?: string, deniedMessage?: string): Promise<boolean> => {
      if (!isResultsReadLoss(e)) return false;
      if (e instanceof HttpFailure && e.status === 403) {
        try {
          if (versionId) await api.progressionCorrectionDetail(versionId);
          else await api.progressionCorrections(matchId, { page: 1, pageSize: 1 });
          if (store.getSnapshot().epoch !== epoch) return true;
          await loadList(versionId);
          setError(
            deniedMessage ??
              'Tài khoản hiện không còn quyền thực hiện thao tác này; đã cập nhật lại quyền được phép.',
          );
          onGuardChange({ dirty: false, locked: false });
          return true;
        } catch (readErr) {
          if (store.getSnapshot().epoch !== epoch) return true;
          if (isResultsReadLoss(readErr)) {
            onAccessLost();
            return true;
          }
          setError(
            deniedMessage ??
              'Không được phép thực hiện thao tác này và chưa thể tải lại trạng thái hiện tại.',
          );
          onGuardChange({ dirty: false, locked: false });
          return true;
        }
      }
      onAccessLost();
      return true;
    },
    [api, matchId, epoch, store, loadList, onGuardChange, onAccessLost],
  );

  async function selectProposal(id: string) {
    if (draftBusy || submitBusy || saveCommitted) {
      setError('Đang xử lý hoặc chờ tải lại dữ liệu đã lưu; hoàn tất trước khi chuyển phiên bản.');
      return;
    }
    if (draftDirty && !saveConflict) {
      setError('Lưu hoặc hủy thay đổi hiện tại trước khi chuyển phiên bản.');
      return;
    }
    setSelectedId(id);
    await loadList(id);
  }

  async function inspectDraftConflict() {
    if (!detail || draftBusy || submitBusy) return;
    setDraftBusy(true);
    try {
      const fresh = (await api.progressionCorrectionDetail(detail.id)).data;
      if (store.getSnapshot().epoch !== epoch) return;
      setDraftComparison(fresh);
    } catch (e) {
      if (store.getSnapshot().epoch !== epoch) return;
      if (isResultsReadLoss(e)) onAccessLost();
      else setError('Chưa thể tải bản hiện tại để so sánh.');
    } finally {
      setDraftBusy(false);
    }
  }

  async function retryRefreshAfterSave() {
    if (!detail || draftBusy) return;
    setDraftBusy(true);
    try {
      const ok = await loadList(detail.id);
      if (store.getSnapshot().epoch !== epoch) return;
      if (ok) {
        setSaveCommitted(false);
        setNotice('Đã lưu bản nháp đề nghị đảo tiến trình. Dữ kiện trận đấu chưa thay đổi.');
        onGuardChange({ dirty: false, locked: false });
      } else {
        setError(
          'Bản nháp đã được lưu nhưng chưa tải lại được dữ liệu mới nhất. Vui lòng thử lại.',
        );
      }
    } finally {
      setDraftBusy(false);
    }
  }

  async function saveDraft() {
    if (!detail || draftBusy || saveCommitted || !detail.allowedActions.includes('SAVE')) return;
    if (draftBasisChanged && !basisAcknowledged) {
      setError(
        'Căn cứ trận đấu hoặc biên bản đã thay đổi so với lúc lập nháp. Xác nhận cập nhật theo căn cứ hiện tại trước khi lưu.',
      );
      return;
    }
    if (!draftReason.trim() || !draftBasis.trim()) {
      setError('Cần nhập đầy đủ lý do đảo tiến trình và căn cứ đối chiếu.');
      return;
    }
    setDraftBusy(true);
    setError('');
    setNotice('');
    onGuardChange({ dirty: true, locked: true });
    try {
      await api.saveProgressionCorrection(detail.id, {
        expectedRevision: detail.revision,
        expectedCaseRevision: detail.expectedCaseRevision,
        expectedMatchRevision: detail.expectedMatchRevision,
        reviewedScheduleRevisionId:
          detail.match.currentScheduleRevisionId ?? detail.reviewedScheduleRevisionId,
        reviewedReportVersionId: detail.currentPendingReport?.id ?? null,
        proposedState: draftState,
        correctionReason: normalizeResultReason(draftReason),
        supportingBasis: normalizeResultReason(draftBasis),
      });
      if (store.getSnapshot().epoch !== epoch) return;
      setSaveCommitted(true);
      setSaveConflict(false);
      setDraftComparison(undefined);
      const refreshed = await loadList(detail.id);
      if (store.getSnapshot().epoch !== epoch) return;
      if (refreshed) {
        setSaveCommitted(false);
        setNotice('Đã lưu bản nháp đề nghị đảo tiến trình. Dữ kiện trận đấu chưa thay đổi.');
        onGuardChange({ dirty: false, locked: false });
      } else {
        setError(
          'Đã lưu bản nháp thành công nhưng chưa tải lại được dữ liệu mới nhất. Tải lại mà không gửi lại yêu cầu lưu.',
        );
        onGuardChange({ dirty: false, locked: true });
      }
    } catch (e) {
      if (store.getSnapshot().epoch !== epoch) return;
      if (
        await handleWriteAccessFailure(
          e,
          detail.id,
          'Tài khoản hiện không còn quyền sửa bản nháp đề nghị đảo tiến trình.',
        )
      )
        return;
      if (e instanceof HttpFailure && e.status === 409) {
        setSaveConflict(true);
        setError(
          'Căn cứ hiện tại đã thay đổi. So sánh với bản hiện tại hoặc tải lại trước khi lưu.',
        );
      } else {
        setError(
          e instanceof HttpFailure ? e.message : 'Không thể lưu bản nháp đề nghị đảo tiến trình.',
        );
      }
      onGuardChange({ dirty: true, locked: false });
    } finally {
      setDraftBusy(false);
    }
  }

  async function submitDraft() {
    if (!detail || submitBusy || saveCommitted || !detail.allowedActions.includes('SUBMIT')) return;
    setSubmitBusy(true);
    setError('');
    setSubmitError('');
    setNotice('');
    onGuardChange({ dirty: true, locked: true });
    try {
      await api.submitProgressionCorrection(detail.id, {
        expectedRevision: detail.revision,
        expectedCaseRevision: detail.expectedCaseRevision,
        expectedMatchRevision: detail.expectedMatchRevision,
        reviewedContentDigest: detail.contentDigest,
        reviewedBasisDigest: detail.currentBasisDigest,
      });
      if (store.getSnapshot().epoch !== epoch) return;
      setSubmitOpen(false);
      setSubmitUnknown(false);
      setSubmitError('');
      await loadList(detail.id);
      onMatchChanged();
      setNotice(
        'Đã nộp đề nghị đảo tiến trình chờ phê duyệt độc lập. Đề nghị đang chặn xác nhận kết quả, nộp biên bản mới và ghi nhận lại diễn biến.',
      );
      onGuardChange({ dirty: false, locked: false });
    } catch (e) {
      if (store.getSnapshot().epoch !== epoch) return;
      if (
        await handleWriteAccessFailure(
          e,
          detail.id,
          'Tài khoản hiện không còn quyền nộp đề nghị đảo tiến trình.',
        )
      ) {
        setSubmitOpen(false);
        return;
      }
      if (e instanceof HttpFailure && e.unknownOutcome) {
        setSubmitUnknown(true);
        setSubmitError(
          'Chưa xác định kết quả nộp đề nghị. Kiểm tra trạng thái hiện tại trước khi thử lại.',
        );
      } else {
        setSubmitOpen(false);
        setSubmitError('');
        setError(
          e instanceof HttpFailure && e.status === 409
            ? 'Căn cứ trận đấu hoặc biên bản đã thay đổi. Tải lại để xem xét trước khi nộp.'
            : e instanceof HttpFailure
              ? e.message
              : 'Không thể nộp đề nghị đảo tiến trình.',
        );
        onGuardChange({ dirty: false, locked: false });
      }
    } finally {
      setSubmitBusy(false);
    }
  }

  const currentMatch = detail?.match ?? summary?.match;
  const canCreateInitial = !!summary?.allowedActions.includes('CREATE_PROGRESSION_CORRECTION');
  const canCreateSuccessor = !!detail?.allowedActions.includes('CREATE_SUCCESSOR');
  const targetOptions = currentMatch ? reversalTargetOptions(currentMatch.state) : [];
  const draftBasisChanged =
    detail?.state === 'DRAFT' &&
    (detail.blockedReasons.includes('BASIS_CHANGED') ||
      detail.match.state !== detail.beforeState ||
      (detail.match.actualKickoff ?? null) !== (detail.beforeKickoff ?? null) ||
      (detail.match.actualEnd ?? null) !== (detail.beforeEnd ?? null) ||
      (detail.currentPendingReport?.id ?? null) !== (detail.reviewedReport?.id ?? null));

  return (
    <section className={css.panel} aria-label="Đề nghị sửa diễn biến thực tế">
      <div className={css.heading}>
        <div>
          <h2>Đảo tiến trình ghi nhận nhầm</h2>
          <p>
            Chỉ áp dụng trước khi có kết quả chính thức để sửa dữ kiện bắt đầu/kết thúc bị ghi nhầm;
            không dùng để hủy trận hoặc thay đổi kết quả đã xác nhận.
          </p>
        </div>
        <div className={css.actions}>
          {canCreateInitial && !proposalDialog && (
            <button data-primary onClick={() => setProposalDialog('create')}>
              Tạo đề nghị đảo tiến trình
            </button>
          )}
          {canCreateSuccessor && !proposalDialog && (
            <button data-primary onClick={() => setProposalDialog('successor')}>
              Tạo đề nghị kế tiếp
            </button>
          )}
          <button
            disabled={
              loading || (draftDirty && !saveConflict) || draftBusy || submitBusy || saveCommitted
            }
            onClick={() => void loadList(selectedId)}
          >
            Tải lại
          </button>
        </div>
      </div>

      {notice && (
        <p role="status" className={css.notice}>
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className={css.error}>
          {error}
        </p>
      )}
      {loading && <p role="status">Đang tải thông tin đảo tiến trình…</p>}

      {!loading && rows && rows.length === 0 && (
        <p>
          Chưa có đề nghị đảo tiến trình nào cho trận đấu này.
          {!canCreateInitial &&
            currentMatch &&
            (summary?.officialVersionId
              ? ' Trận đấu đã có kết quả chính thức; cần dùng quy trình điều chỉnh kết quả chính thức.'
              : currentMatch.state === 'NOT_STARTED' || currentMatch.state === 'POSTPONED'
                ? ' Chỉ có thể đề nghị đảo tiến trình khi trận đấu đã ghi nhận bắt đầu hoặc kết thúc.'
                : '')}
        </p>
      )}

      {rows && rows.length > 0 && (
        <nav className={css.versionStrip} aria-label="Phiên bản đề nghị đảo tiến trình">
          {rows.map((row) => (
            <button
              key={row.id}
              aria-pressed={detail?.id === row.id}
              disabled={draftBusy || submitBusy}
              onClick={() => void selectProposal(row.id)}
            >
              Đề nghị #{row.versionNumber} · {progressionProposalStateLabels[row.state]}
            </button>
          ))}
        </nav>
      )}

      {detail && (
        <>
          <div className={css.heading}>
            <h3>
              Đề nghị #{detail.versionNumber} · {progressionProposalStateLabels[detail.state]}
            </h3>
            <span className={css.badge}>
              {detail.state === 'PENDING'
                ? 'Chờ phê duyệt độc lập · Đang chặn thao tác liên quan'
                : detail.state === 'DRAFT'
                  ? 'Bản nháp · Chưa tạo điều kiện chặn'
                  : progressionProposalStateLabels[detail.state]}
            </span>
          </div>

          {detail.blockedReasons.length > 0 && (
            <ul aria-label="Điều kiện đang chặn">
              {detail.blockedReasons.map((code) => (
                <li key={code} className={css.error}>
                  {resultBlockerMessage(code)}
                </li>
              ))}
            </ul>
          )}

          <div className={css.grid}>
            <div className={css.panel}>
              <h3>Đã ghi nhận nhầm (căn cứ xem xét)</h3>
              <dl className={css.facts}>
                <div>
                  <dt>Trạng thái đã ghi nhận</dt>
                  <dd>{matchStateLabels[detail.beforeState]}</dd>
                </div>
                <div>
                  <dt>Bắt đầu thực tế</dt>
                  <dd>{formatResultInstant(detail.beforeKickoff)}</dd>
                </div>
                <div>
                  <dt>Kết thúc thực tế</dt>
                  <dd>{formatResultInstant(detail.beforeEnd)}</dd>
                </div>
                <div>
                  <dt>Biên bản chờ duyệt gắn kèm</dt>
                  <dd>
                    {detail.reviewedReport
                      ? `Phiên bản ${detail.reviewedReport.versionNumber} · ${reportStateLabels[detail.reviewedReport.state]}`
                      : 'Không có biên bản chờ xác nhận'}
                  </dd>
                </div>
              </dl>
            </div>

            <div className={css.panel}>
              <h3>Đề xuất khôi phục</h3>
              <p>{describeProposedOutcome(detail.proposedState, detail.proposedKickoff)}</p>
              <dl className={css.facts}>
                <div>
                  <dt>Người chuẩn bị / tham gia sửa</dt>
                  <dd>
                    {detail.contributors
                      .map((c) => `${c.fullName} · ${c.personnelCode}`)
                      .join(', ') || '—'}
                  </dd>
                </div>
                <div>
                  <dt>Thời điểm nộp</dt>
                  <dd>{formatResultInstant(detail.submittedAt)}</dd>
                </div>
              </dl>
            </div>
          </div>

          {detail.state === 'DRAFT' && detail.allowedActions.includes('SAVE') ? (
            <form
              className={css.form}
              onSubmit={(e) => {
                e.preventDefault();
                void saveDraft();
              }}
            >
              {draftBasisChanged && !basisAcknowledged && (
                <div className={css.notice} role="alert">
                  <p>
                    Căn cứ trận đấu hoặc biên bản đã thay đổi kể từ lúc lập nháp. Xem đối chiếu
                    trước khi cập nhật bản nháp theo căn cứ hiện tại:
                  </p>
                  <div className={css.tableScroll}>
                    <table className={css.table} aria-label="Căn cứ lúc lập nháp và hiện tại">
                      <thead>
                        <tr>
                          <th>Thông tin</th>
                          <th>Lúc lập nháp</th>
                          <th>Hiện tại</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td>Trạng thái trận đấu</td>
                          <td>{matchStateLabels[detail.beforeState]}</td>
                          <td>{matchStateLabels[detail.match.state]}</td>
                        </tr>
                        <tr>
                          <td>Bắt đầu thực tế</td>
                          <td>{formatResultInstant(detail.beforeKickoff)}</td>
                          <td>{formatResultInstant(detail.match.actualKickoff)}</td>
                        </tr>
                        <tr>
                          <td>Kết thúc thực tế</td>
                          <td>{formatResultInstant(detail.beforeEnd)}</td>
                          <td>{formatResultInstant(detail.match.actualEnd)}</td>
                        </tr>
                        <tr>
                          <td>Biên bản chờ duyệt</td>
                          <td>
                            {detail.reviewedReport
                              ? `Phiên bản ${detail.reviewedReport.versionNumber}`
                              : 'Không có'}
                          </td>
                          <td>
                            {detail.currentPendingReport
                              ? `Phiên bản ${detail.currentPendingReport.versionNumber}`
                              : 'Không có'}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                  {targetOptions.length > 0 && (
                    <div className={css.actions}>
                      <button
                        type="button"
                        onClick={() => {
                          if (!targetOptions.some((opt) => opt.value === draftState)) {
                            setDraftState(targetOptions[0].value as 'NOT_STARTED' | 'IN_PROGRESS');
                          }
                          setBasisAcknowledged(true);
                          setDraftDirty(true);
                          onGuardChange({ dirty: true, locked: false });
                        }}
                      >
                        Áp dụng căn cứ hiện tại để xem xét lại
                      </button>
                    </div>
                  )}
                </div>
              )}
              <fieldset
                className={css.fieldset}
                disabled={
                  draftBusy ||
                  submitBusy ||
                  saveCommitted ||
                  (draftBasisChanged && !basisAcknowledged)
                }
              >
                <div className={css.grid}>
                  <div className={css.wide}>
                    <AdminSelect
                      label="Mức khôi phục diễn biến"
                      hideLabel={false}
                      value={draftState}
                      options={targetOptions}
                      onChange={(value) => {
                        setDraftState(value as 'NOT_STARTED' | 'IN_PROGRESS');
                        setDraftDirty(true);
                        onGuardChange({ dirty: true, locked: false });
                      }}
                    />
                  </div>
                  <label className={css.wide}>
                    Lý do đảo tiến trình
                    <textarea
                      value={draftReason}
                      maxLength={2000}
                      onChange={(e) => {
                        setDraftReason(e.target.value);
                        setDraftDirty(true);
                        onGuardChange({ dirty: true, locked: false });
                      }}
                    />
                  </label>
                  <label className={css.wide}>
                    Căn cứ / bằng chứng đối chiếu
                    <textarea
                      value={draftBasis}
                      maxLength={2000}
                      onChange={(e) => {
                        setDraftBasis(e.target.value);
                        setDraftDirty(true);
                        onGuardChange({ dirty: true, locked: false });
                      }}
                    />
                  </label>
                </div>
              </fieldset>
              <div className={css.actions}>
                {saveCommitted ? (
                  <button
                    type="button"
                    data-primary
                    disabled={draftBusy}
                    onClick={() => void retryRefreshAfterSave()}
                  >
                    Tải lại bản nháp đã lưu
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={
                      draftBusy ||
                      submitBusy ||
                      (draftBasisChanged && !basisAcknowledged) ||
                      targetOptions.length === 0
                    }
                  >
                    Lưu bản nháp đề nghị
                  </button>
                )}
                {saveConflict && !saveCommitted && (
                  <>
                    <button
                      type="button"
                      disabled={draftBusy || submitBusy}
                      onClick={() => void inspectDraftConflict()}
                    >
                      So sánh với bản hiện tại
                    </button>
                    <button
                      type="button"
                      disabled={draftBusy || submitBusy}
                      onClick={() => {
                        onGuardChange({ dirty: false, locked: false });
                        void loadList(detail.id);
                      }}
                    >
                      Bỏ thay đổi và tải bản hiện tại
                    </button>
                  </>
                )}
                {detail.allowedActions.includes('SUBMIT') && !saveCommitted && (
                  <button
                    type="button"
                    data-primary
                    disabled={draftDirty || draftBusy || submitBusy || draftBasisChanged}
                    onClick={() => {
                      setSubmitError('');
                      setSubmitOpen(true);
                    }}
                  >
                    Nộp đề nghị đảo tiến trình
                  </button>
                )}
              </div>
              {draftComparison && (
                <div className={css.notice}>
                  <p>
                    Nội dung bạn đang nhập được giữ nguyên cho đến khi bạn chọn dùng bản hiện tại.
                  </p>
                  <div className={css.tableScroll}>
                    <table className={css.table} aria-label="Bản nháp đang nhập và hiện tại">
                      <thead>
                        <tr>
                          <th>Thông tin</th>
                          <th>Đang nhập</th>
                          <th>Hiện tại trên máy chủ</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td>Mức khôi phục</td>
                          <td>{matchStateLabels[draftState]}</td>
                          <td>{matchStateLabels[draftComparison.proposedState]}</td>
                        </tr>
                        <tr>
                          <td>Lý do đảo tiến trình</td>
                          <td>{draftReason || '—'}</td>
                          <td>{draftComparison.correctionReason ?? '—'}</td>
                        </tr>
                        <tr>
                          <td>Căn cứ đối chiếu</td>
                          <td>{draftBasis || '—'}</td>
                          <td>{draftComparison.supportingBasis ?? '—'}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
              {draftDirty && !saveCommitted && (
                <p className={css.notice}>Lưu thay đổi nháp trước khi nộp phê duyệt độc lập.</p>
              )}
            </form>
          ) : (
            <dl className={css.facts}>
              <div className={css.wide}>
                <dt>Lý do đảo tiến trình</dt>
                <dd>{detail.correctionReason ?? '—'}</dd>
              </div>
              <div className={css.wide}>
                <dt>Căn cứ / bằng chứng đối chiếu</dt>
                <dd>{detail.supportingBasis ?? '—'}</dd>
              </div>
              {detail.decisionReason && (
                <div className={css.wide}>
                  <dt>Lý do xử lý ({progressionProposalStateLabels[detail.state]})</dt>
                  <dd>{detail.decisionReason}</dd>
                </div>
              )}
            </dl>
          )}

          {detail.reviewedReport &&
            (detail.state === 'APPROVED' ||
              ((detail.state === 'DRAFT' || detail.state === 'PENDING') &&
                detail.reviewedReport.state === 'PENDING')) && (
              <p className={css.notice}>
                {detail.state === 'APPROVED'
                  ? `Biên bản phiên bản ${detail.reviewedReport.versionNumber} đã được trả lại cùng phê duyệt đảo tiến trình với nội dung đã nộp giữ nguyên. Cần tạo bản kế tiếp và kiểm tra lại trước khi nộp lại.`
                  : `Khi phê duyệt đảo tiến trình, biên bản phiên bản ${detail.reviewedReport.versionNumber} đang chờ xác nhận sẽ tự động chuyển sang Trả lại bổ sung với nội dung đã nộp giữ nguyên. Để nộp lại sau đó, cán bộ phải tạo bản kế tiếp và kiểm tra lại đầy đủ.`}
              </p>
            )}

          {detail.state === 'PENDING' && (
            <>
              <p>
                Đề nghị đang chờ phê duyệt chặn xác nhận kết quả chính thức, nộp biên bản mới và sửa
                dữ kiện diễn biến; thao tác rút, trả lại hoặc từ chối hợp lệ vẫn được phép thực hiện
                mà không làm thay đổi dữ kiện trận đấu hay nội dung biên bản.
              </p>
              <div className={css.actions}>
                {(
                  [
                    ['APPROVE', 'approve', 'Phê duyệt đảo tiến trình', true],
                    ['RETURN', 'return', 'Trả lại bổ sung', false],
                    ['REJECT', 'reject', 'Từ chối đề nghị', false],
                    ['WITHDRAW', 'withdraw', 'Rút đề nghị đã nộp', false],
                  ] as const
                )
                  .filter(([cap]) => detail.allowedActions.includes(cap))
                  .map(([cap, key, label, primary]) => (
                    <button
                      key={cap}
                      data-primary={primary ? '' : undefined}
                      disabled={!!decisionDialog}
                      onClick={() => setDecisionDialog(key)}
                    >
                      {label}
                    </button>
                  ))}
              </div>
              {detail.allowedActions.length === 0 && (
                <p>
                  Đề nghị này chỉ được xem theo trách nhiệm hiện tại. Người chuẩn bị hoặc từng tham
                  gia sửa không được phê duyệt độc lập.
                </p>
              )}
            </>
          )}
        </>
      )}

      {proposalDialog && currentMatch && (
        <ProgressionProposalDialog
          mode={proposalDialog}
          match={currentMatch}
          pendingReportId={
            proposalDialog === 'successor'
              ? (detail?.currentPendingReport?.id ?? null)
              : (summary?.pendingVersionId ?? null)
          }
          predecessor={proposalDialog === 'successor' ? detail : undefined}
          onCreated={(createdId) => {
            setProposalDialog(undefined);
            setNotice('Đã tạo bản nháp đề nghị đảo tiến trình. Bản nháp chưa tạo điều kiện chặn.');
            void loadList(createdId);
            onMatchChanged();
          }}
          onReload={() => {
            setProposalDialog(undefined);
            void loadList(selectedId);
            onMatchChanged();
          }}
          onClose={() => setProposalDialog(undefined)}
          onGuardChange={onGuardChange}
          onAccessLost={onAccessLost}
        />
      )}

      <WorkspaceDialog
        open={submitOpen}
        title="Xác nhận nộp đề nghị đảo tiến trình"
        footer={null}
        closable={!submitBusy && !submitUnknown}
        mask={{ closable: !submitBusy && !submitUnknown }}
        onCancel={() => {
          if (!submitBusy && !submitUnknown) {
            setSubmitOpen(false);
            setSubmitError('');
          }
        }}
      >
        <p>
          Sau khi nộp, đề nghị không thể sửa trực tiếp và sẽ chặn xác nhận kết quả chính thức, nộp
          biên bản mới và sửa thời gian thực tế cho đến khi được xử lý độc lập.
        </p>
        {submitError && (
          <p tabIndex={-1} role="alert" className={css.error}>
            {submitError}
          </p>
        )}
        <div className={css.actions}>
          {!submitUnknown && (
            <button
              disabled={submitBusy}
              onClick={() => {
                setSubmitOpen(false);
                setSubmitError('');
              }}
            >
              Hủy
            </button>
          )}
          {submitUnknown ? (
            <button
              data-primary
              disabled={submitBusy}
              onClick={() => {
                if (!detail) return;
                setSubmitBusy(true);
                void loadList(detail.id)
                  .then((ok) => {
                    if (ok) {
                      setSubmitOpen(false);
                      setSubmitUnknown(false);
                      setSubmitError('');
                      onGuardChange({ dirty: false, locked: false });
                      onMatchChanged();
                    } else {
                      setSubmitError('Chưa tải lại được trạng thái đề nghị. Vui lòng thử lại.');
                    }
                  })
                  .finally(() => setSubmitBusy(false));
              }}
            >
              Kiểm tra trạng thái đề nghị
            </button>
          ) : (
            <button data-primary disabled={submitBusy} onClick={() => void submitDraft()}>
              Xác nhận nộp đề nghị
            </button>
          )}
        </div>
      </WorkspaceDialog>

      {decisionDialog && detail && (
        <ProgressionDecisionDialog
          reviewed={detail}
          action={decisionDialog}
          onCompleted={(fresh) => {
            setDecisionDialog(undefined);
            setNotice(
              decisionDialog === 'approve'
                ? 'Đã phê duyệt đảo tiến trình và cập nhật đồng bộ dữ kiện trận đấu.'
                : `Đã cập nhật trạng thái đề nghị: ${progressionProposalStateLabels[fresh.state]}. Dữ kiện trận đấu và nội dung biên bản được giữ nguyên.`,
            );
            void loadList(fresh.id);
            onMatchChanged();
          }}
          onReload={(fresh) => {
            setDecisionDialog(undefined);
            setDetail(fresh);
            void loadList(fresh.id);
            onMatchChanged();
          }}
          onClose={() => setDecisionDialog(undefined)}
          onGuardChange={onGuardChange}
          onAccessLost={onAccessLost}
        />
      )}
    </section>
  );
}

function ProgressionProposalDialog({
  mode,
  match,
  pendingReportId,
  predecessor,
  onCreated,
  onReload,
  onClose,
  onGuardChange,
  onAccessLost,
}: {
  mode: 'create' | 'successor';
  match: ReportSummary['match'];
  pendingReportId: string | null;
  predecessor?: ProgressionCorrectionDetail;
  onCreated: (id: string) => void;
  onReload: () => void;
  onClose: () => void;
  onGuardChange: (guard: ResultsGuard) => void;
  onAccessLost: () => void;
}) {
  const { client, store, epoch } = useSession();
  const api = useMemo(() => new ResultsClient(client), [client]);
  const options = reversalTargetOptions(match.state);
  const [proposedState, setProposedState] = useState<'NOT_STARTED' | 'IN_PROGRESS'>(
    (options[0]?.value as 'NOT_STARTED' | 'IN_PROGRESS') ?? 'NOT_STARTED',
  );
  const [reason, setReason] = useState(predecessor?.correctionReason ?? '');
  const [basis, setBasis] = useState(predecessor?.supportingBasis ?? '');
  const [status, setStatus] = useState<'idle' | 'busy' | 'unknown' | 'conflict'>('idle');
  const [error, setError] = useState('');
  const flight = useRef(false);
  const intent = useRef<
    | {
        key: string;
        mode: 'create';
        targetId: string;
        payload: {
          expectedMatchRevision: string;
          reviewedScheduleRevisionId: string;
          reviewedReportVersionId?: string;
          proposedState: 'NOT_STARTED' | 'IN_PROGRESS';
          correctionReason: string;
          supportingBasis: string;
        };
      }
    | {
        key: string;
        mode: 'successor';
        targetId: string;
        payload: {
          expectedMatchRevision: string;
          reviewedScheduleRevisionId: string;
          reviewedReportVersionId?: string;
          proposedState: 'NOT_STARTED' | 'IN_PROGRESS';
          correctionReason: string;
          supportingBasis: string;
          expectedCaseRevision: string;
          predecessorVersionId: string;
        };
      }
    | null
  >(null);
  const feedback = useDialogFeedback(error);
  const locked = status !== 'idle';

  async function submit() {
    if (flight.current || store.getSnapshot().epoch !== epoch || !store.getSnapshot().session)
      return;
    if (!intent.current) {
      if (!reason.trim() || !basis.trim() || !match.currentScheduleRevisionId) {
        setError('Cần nhập đầy đủ lý do đảo tiến trình và căn cứ đối chiếu.');
        return;
      }
      const basePayload = {
        expectedMatchRevision: match.revision,
        reviewedScheduleRevisionId: match.currentScheduleRevisionId,
        ...(pendingReportId ? { reviewedReportVersionId: pendingReportId } : {}),
        proposedState,
        correctionReason: normalizeResultReason(reason),
        supportingBasis: normalizeResultReason(basis),
      };
      intent.current =
        mode === 'successor' && predecessor
          ? {
              key: crypto.randomUUID(),
              mode: 'successor',
              targetId: predecessor.id,
              payload: {
                ...basePayload,
                expectedCaseRevision: predecessor.expectedCaseRevision,
                predecessorVersionId: predecessor.id,
              },
            }
          : {
              key: crypto.randomUUID(),
              mode: 'create',
              targetId: match.id,
              payload: basePayload,
            };
    }
    const frozenIntent = intent.current;
    flight.current = true;
    setStatus('busy');
    setError('');
    onGuardChange({ dirty: true, locked: true });
    try {
      const ack =
        frozenIntent.mode === 'successor'
          ? (
              await api.createProgressionCorrectionSuccessor(
                frozenIntent.targetId,
                frozenIntent.payload,
                frozenIntent.key,
              )
            ).data
          : (
              await api.createProgressionCorrection(
                frozenIntent.targetId,
                frozenIntent.payload,
                frozenIntent.key,
              )
            ).data;
      if (store.getSnapshot().epoch !== epoch) return;
      if (!ack?.id) throw new HttpFailure(0, 'INVALID_RESPONSE', undefined, true);
      onGuardChange({ dirty: false, locked: false });
      onCreated(ack.id);
    } catch (e) {
      if (store.getSnapshot().epoch !== epoch) return;
      if (isResultsReadLoss(e)) {
        if (e instanceof HttpFailure && e.status === 403) {
          try {
            await api.progressionCorrections(match.id, { page: 1, pageSize: 1 });
            if (store.getSnapshot().epoch !== epoch) return;
            setStatus('conflict');
            intent.current = null;
            onGuardChange({ dirty: false, locked: false });
            setError('Tài khoản hiện không còn quyền tạo đề nghị đảo tiến trình. Đóng để tải lại.');
            return;
          } catch (readErr) {
            if (store.getSnapshot().epoch !== epoch) return;
            if (isResultsReadLoss(readErr)) {
              onAccessLost();
              return;
            }
          }
        }
        onAccessLost();
        return;
      }
      const next =
        e instanceof HttpFailure && e.unknownOutcome
          ? 'unknown'
          : e instanceof HttpFailure && e.status === 409
            ? 'conflict'
            : 'idle';
      setStatus(next);
      onGuardChange({ dirty: true, locked: next === 'unknown' });
      if (next !== 'unknown') intent.current = null;
      setError(
        next === 'unknown'
          ? 'Chưa xác định kết quả tạo đề nghị. Giữ nguyên yêu cầu và xác minh lại.'
          : next === 'conflict'
            ? 'Căn cứ trận đấu hoặc biên bản đã thay đổi. Đóng hộp thoại và tải lại trước khi tạo.'
            : e instanceof HttpFailure
              ? e.message
              : 'Không thể tạo đề nghị đảo tiến trình.',
      );
    } finally {
      flight.current = false;
    }
  }

  return (
    <WorkspaceDialog
      open
      title={
        mode === 'successor'
          ? 'Tạo đề nghị đảo tiến trình kế tiếp'
          : 'Tạo đề nghị đảo tiến trình trận đấu'
      }
      footer={null}
      width={720}
      closable={!locked}
      mask={{ closable: !locked }}
      onCancel={() => {
        if (!locked) {
          onGuardChange({ dirty: false, locked: false });
          onClose();
        }
      }}
    >
      <form
        ref={feedback}
        className={css.form}
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <p>
          Hiện tại: <strong>{matchStateLabels[match.state]}</strong> · Bắt đầu{' '}
          {formatResultInstant(match.actualKickoff)} · Kết thúc{' '}
          {formatResultInstant(match.actualEnd)}.
        </p>
        <fieldset className={css.fieldset} disabled={locked}>
          <AdminSelect
            label="Mức khôi phục diễn biến"
            hideLabel={false}
            value={proposedState}
            options={options}
            onChange={(value) => setProposedState(value as 'NOT_STARTED' | 'IN_PROGRESS')}
          />
          <label>
            Lý do đảo tiến trình
            <textarea value={reason} maxLength={2000} onChange={(e) => setReason(e.target.value)} />
          </label>
          <label>
            Căn cứ / bằng chứng đối chiếu
            <textarea value={basis} maxLength={2000} onChange={(e) => setBasis(e.target.value)} />
          </label>
        </fieldset>
        {error && (
          <p tabIndex={-1} role="alert" className={css.error}>
            {error}
          </p>
        )}
        <div className={css.actions}>
          {!locked && (
            <button
              type="button"
              onClick={() => {
                onGuardChange({ dirty: false, locked: false });
                onClose();
              }}
            >
              Hủy
            </button>
          )}
          {status === 'idle' && (
            <button type="submit" data-primary>
              {mode === 'successor' ? 'Tạo bản kế tiếp' : 'Tạo đề nghị nháp'}
            </button>
          )}
          {status === 'busy' && <span role="status">Đang tạo đề nghị…</span>}
          {status === 'unknown' && (
            <button type="button" data-primary onClick={() => void submit()}>
              Xác minh cùng yêu cầu tạo đề nghị
            </button>
          )}
          {status === 'conflict' && (
            <button
              type="button"
              onClick={() => {
                onGuardChange({ dirty: false, locked: false });
                onReload();
              }}
            >
              Đóng để tải lại
            </button>
          )}
        </div>
      </form>
    </WorkspaceDialog>
  );
}

function ProgressionDecisionDialog({
  reviewed,
  action,
  onCompleted,
  onReload,
  onClose,
  onGuardChange,
  onAccessLost,
}: {
  reviewed: ProgressionCorrectionDetail;
  action: DecisionKind;
  onCompleted: (fresh: ProgressionCorrectionDetail) => void;
  onReload: (fresh: ProgressionCorrectionDetail) => void;
  onClose: () => void;
  onGuardChange: (guard: ResultsGuard) => void;
  onAccessLost: () => void;
}) {
  const { client, store, epoch, session } = useSession();
  const api = useMemo(() => new ResultsClient(client), [client]);
  const [owner] = useState(() => ({ epoch, accountId: session?.account.id }));
  const [reason, setReason] = useState('');
  const [status, setStatus] = useState<'idle' | 'busy' | 'unknown' | 'conflict' | 'committed'>(
    'idle',
  );
  const [error, setError] = useState('');
  const feedback = useDialogFeedback(error);
  const [comparison, setComparison] = useState<ProgressionCorrectionDetail>();
  const [frozenReviewed, setFrozenReviewed] = useState<ProgressionCorrectionDetail>();
  const [acknowledgedRevision, setAcknowledgedRevision] = useState<string>();
  const flight = useRef(false);
  const mounted = useRef(true);
  const frozen = useRef<{
    key: string;
    reviewed: ProgressionCorrectionDetail;
    action: DecisionKind;
    reason?: string;
  } | null>(null);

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

  const locked = status !== 'idle';

  async function refreshAfterCommit(targetId: string, revision?: string) {
    const fresh = (await api.progressionCorrectionDetail(targetId)).data;
    if (!live()) return;
    if (revision && BigInt(fresh.revision) < BigInt(revision))
      throw new HttpFailure(503, 'INVALID_RESPONSE');
    onGuardChange({ dirty: false, locked: false });
    onCompleted(fresh);
  }

  async function execute() {
    if (flight.current || !live()) return;
    if (action !== 'approve' && !reason.trim()) {
      setError('Cần nhập lý do trước khi thực hiện.');
      return;
    }
    const command =
      frozen.current ??
      (frozen.current = {
        key: crypto.randomUUID(),
        reviewed: structuredClone(reviewed),
        action,
        ...(action !== 'approve' ? { reason: normalizeResultReason(reason) } : {}),
      });
    setFrozenReviewed(command.reviewed);
    flight.current = true;
    setStatus('busy');
    setError('');
    onGuardChange({ dirty: true, locked: true });
    try {
      const ack =
        command.action === 'approve'
          ? (
              await api.approveProgressionCorrection(
                command.reviewed.id,
                {
                  expectedRevision: command.reviewed.revision,
                  expectedCaseRevision: command.reviewed.expectedCaseRevision,
                  expectedMatchRevision: command.reviewed.expectedMatchRevision,
                  submittedVersionId: command.reviewed.id,
                  reviewedContentDigest: command.reviewed.contentDigest,
                  reviewedBasisDigest: command.reviewed.currentBasisDigest,
                },
                command.key,
              )
            ).data
          : (
              await api.processProgressionCorrection(command.reviewed.id, command.action, {
                expectedRevision: command.reviewed.revision,
                expectedCaseRevision: command.reviewed.expectedCaseRevision,
                submittedVersionId: command.reviewed.id,
                reason: command.reason!,
              })
            ).data;
      if (!live()) return;
      assertResultAcknowledgement(
        ack,
        command.reviewed.id,
        command.reviewed.revision,
        command.action === 'approve' ? command.reviewed.matchId : undefined,
      );
      setAcknowledgedRevision(ack.revision);
      setStatus('committed');
      try {
        await refreshAfterCommit(command.reviewed.id, ack.revision);
      } catch (e) {
        if (!live()) return;
        if (isResultsReadLoss(e)) onAccessLost();
        else setError('Quyết định đã ghi nhận thành công. Chưa tải lại được dữ liệu mới nhất.');
      }
    } catch (e) {
      if (!live()) return;
      if (isResultsReadLoss(e)) {
        if (e instanceof HttpFailure && e.status === 403) {
          try {
            const fresh = (await api.progressionCorrectionDetail(command.reviewed.id)).data;
            if (!live()) return;
            setStatus('conflict');
            setComparison(fresh);
            frozen.current = null;
            setFrozenReviewed(undefined);
            onGuardChange({ dirty: false, locked: false });
            setError(
              'Tài khoản hiện không còn quyền thực hiện quyết định này. Xem lại quyền hiện tại.',
            );
            return;
          } catch (readErr) {
            if (!live()) return;
            if (isResultsReadLoss(readErr)) {
              onAccessLost();
              return;
            }
          }
        }
        onAccessLost();
        return;
      }
      if (e instanceof HttpFailure && e.unknownOutcome) {
        setStatus('unknown');
        setError('Chưa xác định kết quả quyết định. Giữ nguyên yêu cầu và xác minh lại.');
      } else if (e instanceof HttpFailure && e.status === 409) {
        setStatus('conflict');
        setError('Căn cứ hiện tại đã thay đổi. Tải bản hiện tại để so sánh trước khi quyết định.');
      } else {
        setStatus('idle');
        frozen.current = null;
        setFrozenReviewed(undefined);
        onGuardChange({ dirty: false, locked: false });
        setError(e instanceof HttpFailure ? e.message : 'Không thể ghi nhận quyết định.');
      }
    } finally {
      flight.current = false;
    }
  }

  async function inspectCurrent() {
    if (flight.current || !live()) return;
    flight.current = true;
    try {
      const fresh = (await api.progressionCorrectionDetail(reviewed.id)).data;
      if (!live()) return;
      setComparison(fresh);
    } catch (e) {
      if (!live()) return;
      if (isResultsReadLoss(e)) onAccessLost();
      else setError('Chưa thể tải bản hiện tại để so sánh.');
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
    return (
      <WorkspaceDialog open title={decisionLabels[action]} footer={null} onCancel={onClose}>
        <p role="alert">Phiên đăng nhập đã thay đổi. Tải lại đề nghị trong phiên hiện tại.</p>
      </WorkspaceDialog>
    );

  const target = frozenReviewed ?? reviewed;

  return (
    <WorkspaceDialog
      open
      title={`${decisionLabels[action]} · Đề nghị #${target.versionNumber}`}
      footer={null}
      width={760}
      closable={!locked}
      mask={{ closable: !locked }}
      onCancel={() => {
        if (!locked) {
          onGuardChange({ dirty: false, locked: false });
          onClose();
        }
      }}
    >
      <form
        ref={feedback}
        className={css.form}
        onSubmit={(e) => {
          e.preventDefault();
          if (status === 'idle') void execute();
        }}
      >
        <p>
          Trận đấu: Vòng {target.match.roundNumber} · {target.match.homeClub.name} –{' '}
          {target.match.awayClub.name}
        </p>
        <p>
          Từ <strong>{matchStateLabels[target.beforeState]}</strong> sang{' '}
          <strong>{matchStateLabels[target.proposedState]}</strong>.
        </p>
        {action === 'approve' ? (
          <p className={css.notice}>
            Phê duyệt sẽ khôi phục đồng bộ diễn biến trận đấu
            {target.reviewedReport
              ? ` và trả lại biên bản phiên bản ${target.reviewedReport.versionNumber} đang chờ xác nhận (giữ nguyên nội dung đã nộp; cần tạo bản kế tiếp để kiểm tra và nộp lại)`
              : ''}
            .
          </p>
        ) : (
          <label>
            Lý do quyết định
            <textarea
              value={reason}
              maxLength={2000}
              disabled={locked}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
        )}
        {error && (
          <p tabIndex={-1} role="alert" className={css.error}>
            {error}
          </p>
        )}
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
                    <td>Trạng thái đề nghị</td>
                    <td>{progressionProposalStateLabels[target.state]}</td>
                    <td>{progressionProposalStateLabels[comparison.state]}</td>
                  </tr>
                  <tr>
                    <td>Trạng thái trận đấu</td>
                    <td>{matchStateLabels[target.match.state]}</td>
                    <td>{matchStateLabels[comparison.match.state]}</td>
                  </tr>
                  <tr>
                    <td>Biên bản chờ duyệt</td>
                    <td>{formatPendingReportSummary(target.reviewedReport)}</td>
                    <td>{formatPendingReportSummary(comparison.currentPendingReport)}</td>
                  </tr>
                  <tr>
                    <td>Lý do chặn</td>
                    <td>
                      {target.blockedReasons.map(progressionBlockerMessage).join('; ') || '—'}
                    </td>
                    <td>
                      {comparison.blockedReasons.map(progressionBlockerMessage).join('; ') || '—'}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <button
              type="button"
              onClick={() => {
                onGuardChange({ dirty: false, locked: false });
                onReload(comparison);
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
                type="button"
                onClick={() => {
                  onGuardChange({ dirty: false, locked: false });
                  onClose();
                }}
              >
                Hủy
              </button>
              <button type="submit" data-primary disabled={action !== 'approve' && !reason.trim()}>
                {decisionLabels[action]}
              </button>
            </>
          )}
          {status === 'busy' && <span role="status">Đang ghi nhận quyết định…</span>}
          {status === 'unknown' && (
            <button
              type="button"
              data-primary
              onClick={() => (action === 'approve' ? void execute() : void inspectCurrent())}
            >
              Xác minh cùng quyết định
            </button>
          )}
          {status === 'conflict' && (
            <button type="button" onClick={() => void inspectCurrent()}>
              Tải bản hiện tại để so sánh
            </button>
          )}
          {status === 'committed' && (
            <button
              type="button"
              data-primary
              onClick={() => {
                if (flight.current || !live()) return;
                flight.current = true;
                void refreshAfterCommit(target.id, acknowledgedRevision)
                  .catch((e) => {
                    if (!live()) return;
                    if (isResultsReadLoss(e)) onAccessLost();
                    else setError('Chưa tải lại được kết quả đã ghi nhận.');
                  })
                  .finally(() => {
                    flight.current = false;
                  });
              }}
            >
              Tải lại kết quả đã ghi nhận
            </button>
          )}
        </div>
      </form>
    </WorkspaceDialog>
  );
}
