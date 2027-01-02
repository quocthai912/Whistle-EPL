import { useEffect, useMemo, useRef, useState } from 'react';
import { WorkspaceDialog } from '../accounts/WorkspaceDialog';
import { useDialogFeedback } from '../accounts/use-dialog-feedback';
import { useSession } from '../../shared/http/use-session';
import { HttpFailure } from '../../shared/http/client';
import { isResultsReadLoss, resultsAccess } from './results-access';
import {
  ResultsClient,
  formatResultInstant,
  normalizeResultReason,
  reportStateLabels,
  resultBlockerMessage,
  type ReportBaseline,
  type ReportDetail,
  type ReportSummary,
} from './results-model';
import type { ResultsGuard } from './MatchReportEditor';
import css from './Results.module.css';

const UUID4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const POSITIVE_REVISION = /^[1-9][0-9]*$/;

function validAcknowledgement(ack: { id?: string; revision?: string } | null | undefined) {
  return (
    !!ack &&
    typeof ack.id === 'string' &&
    UUID4.test(ack.id) &&
    typeof ack.revision === 'string' &&
    POSITIVE_REVISION.test(ack.revision)
  );
}

function scoreLabel(home: number | null | undefined, away: number | null | undefined) {
  return home !== null && home !== undefined && away !== null && away !== undefined
    ? `${home} – ${away}`
    : '—';
}

function minuteLabel(main: number, added: number) {
  return added > 0 ? `${main}+${added}'` : `${main}'`;
}

function summarizeEvents(count: number, items?: string[]) {
  if (!items || !items.length) return String(count);
  return `${count} (${items.join('; ')})`;
}

export function CorrectionComparisonTable({
  baseline,
  proposal,
  staleBaseline = false,
}: {
  baseline?: ReportBaseline | null;
  proposal: ReportDetail;
  staleBaseline?: boolean;
}) {
  const playerNames = new Map(
    (proposal.appearances ?? []).map((a) => [a.playerId, a.recordedName ?? a.playerId]),
  );
  const goalTypeNames = new Map(proposal.choices.goalTypes.map((g) => [g.id, g.name]));
  const cardTypeNames = new Map(proposal.choices.cardTypes.map((c) => [c.id, c.name]));
  const rows = [
    {
      label: 'Tỷ số',
      official: baseline ? scoreLabel(baseline.enteredHomeScore, baseline.enteredAwayScore) : '—',
      proposed: scoreLabel(proposal.enteredHomeScore, proposal.enteredAwayScore),
    },
    {
      label: 'Bắt đầu thực tế',
      official: formatResultInstant(baseline?.actualKickoff ?? null),
      proposed: formatResultInstant(proposal.actualKickoff ?? null),
    },
    {
      label: 'Kết thúc thực tế',
      official: formatResultInstant(baseline?.actualEnd ?? null),
      proposed: formatResultInstant(proposal.actualEnd ?? null),
    },
    {
      label: 'Trọng tài',
      official: baseline?.refereeName ?? '—',
      proposed: proposal.refereeName ?? '—',
    },
    {
      label: 'Tham chiếu biên bản gốc',
      official: baseline?.originalReportReference ?? '—',
      proposed: proposal.originalReportReference ?? '—',
    },
    {
      label: 'Cầu thủ tham dự',
      official: baseline
        ? summarizeEvents(
            baseline.appearancesCount,
            baseline.appearances?.map(
              (a) => `#${a.shirtNumber} ${a.recordedName} (${a.matchPositionCode})`,
            ),
          )
        : '—',
      proposed: summarizeEvents(
        proposal.appearances?.length ?? 0,
        proposal.appearances?.map(
          (a) =>
            `${a.shirtNumber ? `#${a.shirtNumber} ` : ''}${a.recordedName ?? a.playerId} (${a.matchPositionCode})`,
        ),
      ),
    },
    {
      label: 'Bàn thắng',
      official: baseline
        ? summarizeEvents(
            baseline.goalsCount,
            baseline.goals?.map(
              (g) =>
                `${minuteLabel(g.mainMinute, g.addedMinute)} ${g.playerName} · ${g.goalTypeName}`,
            ),
          )
        : '—',
      proposed: summarizeEvents(
        proposal.goals?.length ?? 0,
        proposal.goals?.map(
          (g) =>
            `${minuteLabel(g.mainMinute, g.addedMinute)} ${playerNames.get(g.appearancePlayerId) ?? g.appearancePlayerId} · ${goalTypeNames.get(g.goalTypeId) ?? 'Bàn thắng'}`,
        ),
      ),
    },
    {
      label: 'Thẻ phạt',
      official: baseline
        ? summarizeEvents(
            baseline.cardsCount,
            baseline.cards?.map(
              (c) =>
                `${minuteLabel(c.mainMinute, c.addedMinute)} ${c.playerName} · ${c.cardTypeName}`,
            ),
          )
        : '—',
      proposed: summarizeEvents(
        proposal.cards?.length ?? 0,
        proposal.cards?.map(
          (c) =>
            `${minuteLabel(c.mainMinute, c.addedMinute)} ${playerNames.get(c.appearancePlayerId) ?? c.appearancePlayerId} · ${cardTypeNames.get(c.cardTypeId) ?? 'Thẻ phạt'}`,
        ),
      ),
    },
    {
      label: 'Lý do chênh lệch lịch',
      official: baseline?.discrepancyReason ?? '—',
      proposed: proposal.scheduleBasis?.discrepancyReason ?? '—',
    },
  ];
  return (
    <div className={css.tableScroll}>
      <table className={css.table} aria-label="So sánh kết quả chính thức và đề xuất điều chỉnh">
        <thead>
          <tr>
            <th>Nội dung</th>
            <th>{staleBaseline ? 'Bản gốc làm căn cứ (đã bị thay)' : 'Đang chính thức'}</th>
            <th>Đề xuất</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label}>
              <td>{row.label}</td>
              <td>{row.official}</td>
              <td className={baseline && row.official !== row.proposed ? css.changed : undefined}>
                {row.proposed}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Shows the still-effective Official Result, correction baseline/reason and before/after diff. */
export function OfficialCorrectionEditor({
  detail,
  summary,
  onUpdated,
  onGuardChange,
  onAccessLost,
}: {
  detail: ReportDetail;
  summary?: ReportSummary;
  onUpdated?: (detail: ReportDetail) => void;
  onGuardChange?: (guard: ResultsGuard) => void;
  onAccessLost?: () => void;
}) {
  const { client, store, epoch, session } = useSession();
  const api = useMemo(() => new ResultsClient(client), [client]);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewReason, setReviewReason] = useState(detail.correctionReason ?? '');
  const [reviewBusy, setReviewBusy] = useState(false);
  const [reviewError, setReviewError] = useState('');
  const reviewFeedback = useDialogFeedback(reviewError);
  if (!detail.baseOfficialReportVersionId) return null;
  const access = resultsAccess(session, detail.seasonId);
  const delegatedOnly = access.canPrepareCorrection && !access.canDecide;
  const supersededBaseline =
    !!detail.baseline && detail.officialVersionId !== detail.baseOfficialReportVersionId;
  const staleBaseline =
    ['DRAFT', 'PENDING'].includes(detail.state) &&
    detail.officialVersionId !== detail.baseOfficialReportVersionId;
  const summaryMatchesOfficial =
    !!summary && summary.officialVersionId === detail.officialVersionId && !!summary.officialScore;
  const effectiveScore =
    detail.officialVersionId === detail.id
      ? scoreLabel(detail.enteredHomeScore, detail.enteredAwayScore)
      : summaryMatchesOfficial && summary.officialScore
        ? scoreLabel(summary.officialScore.home, summary.officialScore.away)
        : !supersededBaseline && detail.baseline
          ? scoreLabel(detail.baseline.enteredHomeScore, detail.baseline.enteredAwayScore)
          : '—';
  const canReviewBaseline =
    staleBaseline &&
    detail.allowedActions.includes('REVIEW_BASELINE') &&
    !!detail.officialVersionId &&
    !!onUpdated;

  async function submitBaselineReview() {
    const normalized = normalizeResultReason(reviewReason);
    if (reviewBusy || !normalized || !onUpdated) {
      if (!normalized) setReviewError('Cần nhập lý do rà soát lại trên căn cứ chính thức mới.');
      return;
    }
    setReviewBusy(true);
    setReviewError('');
    onGuardChange?.({ dirty: true, locked: true });
    try {
      const fresh = (await api.correctionDetail(detail.id)).data;
      if (store.getSnapshot().epoch !== epoch) return;
      if (!fresh.officialVersionId) throw new HttpFailure(409, 'BASIS_CHANGED');
      await api.reviewCorrectionBaseline(fresh.id, {
        expectedRevision: fresh.revision,
        expectedCaseRevision: fresh.expectedCaseRevision,
        expectedMatchRevision: fresh.expectedMatchRevision,
        baseOfficialReportVersionId: fresh.officialVersionId,
        reviewedContentDigest: fresh.contentDigest,
        reviewedBasisDigest: fresh.currentBasisDigest,
        correctionReason: normalized,
      });
      const updated = (await api.correctionDetail(fresh.id)).data;
      if (store.getSnapshot().epoch !== epoch) return;
      setReviewOpen(false);
      onGuardChange?.({ dirty: false, locked: false });
      onUpdated(updated);
    } catch (e) {
      if (store.getSnapshot().epoch !== epoch) return;
      if (isResultsReadLoss(e)) {
        onAccessLost?.();
        return;
      }
      onGuardChange?.({ dirty: true, locked: false });
      setReviewError(
        e instanceof HttpFailure && e.status === 409
          ? 'Căn cứ kết quả chính thức hoặc phiên bản lại thay đổi. Tải lại trước khi xác nhận.'
          : e instanceof Error
            ? e.message
            : 'Chưa thể rà soát lại căn cứ điều chỉnh.',
      );
    } finally {
      setReviewBusy(false);
    }
  }
  return (
    <section className={css.panel} aria-label="Đề nghị điều chỉnh kết quả chính thức">
      <div className={css.heading}>
        <h2>Điều chỉnh kết quả chính thức · Phiên bản {detail.versionNumber}</h2>
        <span className={css.badge}>
          {detail.officialVersionId === detail.id
            ? 'Kết quả chính thức hiện tại'
            : `Đang chính thức: ${effectiveScore}`}
        </span>
      </div>
      {detail.officialVersionId !== detail.id && (
        <p className={css.notice}>
          Kết quả chính thức đang có hiệu lực ({effectiveScore}
          {!supersededBaseline && detail.baseline
            ? ` · Phiên bản ${detail.baseline.versionNumber}`
            : ''}
          ) vẫn được giữ nguyên cho đến khi đề nghị điều chỉnh được phê duyệt độc lập.
        </p>
      )}
      {staleBaseline && (
        <div role="alert" className={css.error}>
          <p>{resultBlockerMessage('BASIS_CHANGED')}</p>
          {canReviewBaseline && (
            <button
              type="button"
              onClick={() => {
                setReviewReason(detail.correctionReason ?? '');
                setReviewError('');
                setReviewOpen(true);
              }}
            >
              Rà soát trên căn cứ chính thức mới
            </button>
          )}
        </div>
      )}
      {canReviewBaseline && (
        <WorkspaceDialog
          open={reviewOpen}
          title="Rà soát đề nghị trên căn cứ chính thức mới"
          footer={null}
          closable={!reviewBusy}
          mask={{ closable: !reviewBusy }}
          onCancel={() => {
            if (!reviewBusy) {
              setReviewOpen(false);
              onGuardChange?.({ dirty: false, locked: false });
            }
          }}
        >
          <form
            ref={reviewFeedback}
            className={css.page}
            onSubmit={(e) => {
              e.preventDefault();
              void submitBaselineReview();
            }}
          >
            <p>
              Kết quả chính thức hiện tại ({effectiveScore}) đã thay thế bản gốc trước đó. Xác nhận
              rà soát sẽ cập nhật căn cứ của bản nháp này sang kết quả chính thức mới nhất và ghi
              nhận bạn là người tham gia chỉnh sửa.
            </p>
            <label>
              Lý do điều chỉnh trên căn cứ mới
              <textarea
                value={reviewReason}
                maxLength={2000}
                disabled={reviewBusy}
                onChange={(e) => {
                  setReviewReason(e.target.value);
                  onGuardChange?.({ dirty: true, locked: false });
                }}
              />
            </label>
            {reviewError && (
              <p tabIndex={-1} role="alert" className={css.error}>
                {reviewError}
              </p>
            )}
            <div className={css.actions}>
              <button
                type="button"
                disabled={reviewBusy}
                onClick={() => {
                  setReviewOpen(false);
                  onGuardChange?.({ dirty: false, locked: false });
                }}
              >
                Hủy
              </button>
              <button type="submit" data-primary disabled={reviewBusy || !reviewReason.trim()}>
                {reviewBusy ? 'Đang cập nhật căn cứ…' : 'Xác nhận rà soát căn cứ mới'}
              </button>
            </div>
          </form>
        </WorkspaceDialog>
      )}
      {delegatedOnly && (
        <p>
          Bạn đang chuẩn bị điều chỉnh theo ủy quyền hợp lệ. Quyền chuẩn bị điều chỉnh không cấp
          quyền phê duyệt độc lập.
        </p>
      )}
      <dl className={css.facts}>
        <div>
          <dt>Trạng thái đề nghị</dt>
          <dd>{reportStateLabels[detail.state]}</dd>
        </div>
        <div>
          <dt>Phiên bản gốc làm căn cứ</dt>
          <dd>
            {detail.baseline
              ? `Phiên bản ${detail.baseline.versionNumber} · ${scoreLabel(
                  detail.baseline.enteredHomeScore,
                  detail.baseline.enteredAwayScore,
                )}`
              : 'Kết quả chính thức hiện tại'}
          </dd>
        </div>
        <div className={css.wide}>
          <dt>Lý do điều chỉnh</dt>
          <dd>{detail.correctionReason ?? '—'}</dd>
        </div>
        <div className={css.wide}>
          <dt>Người chuẩn bị và tham gia sửa</dt>
          <dd>
            {detail.contributors.map((c) => `${c.fullName} · ${c.personnelCode}`).join(', ') ||
              'Chưa tải được thông tin người tham gia'}
          </dd>
        </div>
      </dl>
      {detail.officialVersionId !== detail.id && (
        <>
          <h3>So sánh trước và sau điều chỉnh</h3>
          <CorrectionComparisonTable
            baseline={detail.baseline}
            proposal={detail}
            staleBaseline={supersededBaseline}
          />
        </>
      )}
    </section>
  );
}

type FrozenCorrectionCreate =
  | {
      mode: 'create';
      key: string;
      matchId: string;
      body: Parameters<ResultsClient['createCorrection']>[1];
    }
  | {
      mode: 'successor';
      key: string;
      predecessorId: string;
      body: Parameters<ResultsClient['createCorrectionSuccessor']>[1];
    };

/** Bounded modal to create an initial UC19 correction draft or successor with exact receipt recovery. */
export function CreateOfficialCorrectionDialog({
  open,
  mode,
  summary,
  predecessor,
  onCreated,
  onReload,
  onClose,
  onGuardChange,
  onAccessLost,
}: {
  open: boolean;
  mode: 'create' | 'successor';
  summary: ReportSummary;
  predecessor?: ReportDetail;
  onCreated: (detail: ReportDetail) => void;
  onReload?: () => void;
  onClose: () => void;
  onGuardChange: (guard: ResultsGuard) => void;
  onAccessLost: () => void;
}) {
  const { client, store, epoch, session } = useSession();
  const api = useMemo(() => new ResultsClient(client), [client]);
  const [owner] = useState(() => ({ epoch, accountId: session?.account.id }));
  const [reason, setReason] = useState(predecessor?.correctionReason ?? '');
  const [status, setStatus] = useState<'idle' | 'busy' | 'unknown' | 'conflict' | 'committed'>(
    'idle',
  );
  const [error, setError] = useState('');
  const flight = useRef(false);
  const active = useRef(true);
  const intent = useRef<FrozenCorrectionCreate | null>(null);
  const [createdId, setCreatedId] = useState<string | null>(null);
  const feedback = useDialogFeedback(error);

  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);

  const live = () =>
    active.current &&
    store.getSnapshot().epoch === owner.epoch &&
    store.getSnapshot().session?.account.id === owner.accountId &&
    !store.getSnapshot().session?.changeRequired;

  async function loadCreated(id: string) {
    if (!live()) return;
    try {
      const fresh = (await api.correctionDetail(id)).data;
      if (!live()) return;
      setCreatedId(null);
      intent.current = null;
      onGuardChange({ dirty: false, locked: false });
      onCreated(fresh);
    } catch (e) {
      if (!live()) return;
      if (isResultsReadLoss(e)) onAccessLost();
      else setError('Đã tạo bản nháp điều chỉnh. Chưa tải lại được dữ liệu.');
    }
  }

  async function submit(reconcile = false) {
    if (flight.current || !live() || (!reconcile && status !== 'idle')) return;
    let current = intent.current;
    if (!current) {
      const normalized = normalizeResultReason(reason);
      if (!normalized || !summary.officialVersionId || !summary.reportCase) {
        if (!normalized) setError('Cần nhập lý do điều chỉnh kết quả chính thức.');
        return;
      }
      current =
        mode === 'successor' && predecessor
          ? Object.freeze({
              mode: 'successor' as const,
              key: crypto.randomUUID(),
              predecessorId: predecessor.id,
              body: Object.freeze({
                expectedCaseRevision: predecessor.expectedCaseRevision,
                predecessorVersionId: predecessor.id,
                baseOfficialReportVersionId: summary.officialVersionId,
                correctionReason: normalized,
              }),
            })
          : Object.freeze({
              mode: 'create' as const,
              key: crypto.randomUUID(),
              matchId: summary.match.id,
              body: Object.freeze({
                expectedMatchRevision: summary.match.revision,
                expectedCaseRevision: summary.reportCase.revision,
                baseOfficialReportVersionId: summary.officialVersionId,
                correctionReason: normalized,
              }),
            });
      intent.current = current;
    }
    flight.current = true;
    setStatus('busy');
    setError('');
    onGuardChange({ dirty: true, locked: true });
    try {
      const acknowledgement = (
        current.mode === 'successor'
          ? await api.createCorrectionSuccessor(current.predecessorId, current.body, current.key)
          : await api.createCorrection(current.matchId, current.body, current.key)
      ).data;
      if (!live()) return;
      if (!validAcknowledgement(acknowledgement))
        throw new HttpFailure(0, 'INVALID_RESPONSE', undefined, true);
      setCreatedId(acknowledgement.id);
      setStatus('committed');
      await loadCreated(acknowledgement.id);
    } catch (e) {
      if (!live()) return;
      if (isResultsReadLoss(e)) {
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
      if (next === 'idle') intent.current = null;
      setError(
        next === 'unknown'
          ? 'Chưa xác định kết quả tạo đề nghị điều chỉnh. Giữ nguyên lý do và xác minh lại.'
          : next === 'conflict'
            ? 'Căn cứ kết quả chính thức hoặc phiên bản đã thay đổi. Tải lại trước khi tiếp tục.'
            : e instanceof Error
              ? e.message
              : 'Không thể tạo đề nghị điều chỉnh.',
      );
    } finally {
      flight.current = false;
    }
  }

  const locked = status === 'busy' || status === 'unknown' || status === 'committed';
  return (
    <WorkspaceDialog
      open={open}
      title={
        mode === 'successor'
          ? 'Tạo bản điều chỉnh kế tiếp'
          : 'Tạo đề nghị điều chỉnh kết quả chính thức'
      }
      footer={null}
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
        className={css.page}
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <p>
          Trận đấu: Vòng {summary.match.roundNumber} · {summary.match.homeClub.name} –{' '}
          {summary.match.awayClub.name}
          {summary.officialScore
            ? ` · Đang chính thức ${scoreLabel(summary.officialScore.home, summary.officialScore.away)}`
            : ''}
        </p>
        <p>
          Kết quả chính thức hiện tại vẫn giữ nguyên hiệu lực cho đến khi đề nghị điều chỉnh được
          phê duyệt độc lập.
        </p>
        <label>
          Lý do điều chỉnh
          <textarea
            value={reason}
            maxLength={2000}
            disabled={status !== 'idle'}
            onChange={(e) => {
              const next = e.target.value;
              setReason(next);
              onGuardChange({
                dirty:
                  normalizeResultReason(next) !==
                  normalizeResultReason(predecessor?.correctionReason ?? ''),
                locked: false,
              });
            }}
          />
        </label>
        {error && (
          <p tabIndex={-1} role="alert" className={css.error}>
            {error}
          </p>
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
              <button
                type="button"
                data-primary
                disabled={!reason.trim()}
                onClick={() => void submit()}
              >
                {mode === 'successor' ? 'Tạo bản kế tiếp' : 'Tạo đề nghị điều chỉnh'}
              </button>
            </>
          )}
          {status === 'busy' && <span role="status">Đang tạo bản nháp điều chỉnh…</span>}
          {status === 'unknown' && (
            <button type="button" data-primary onClick={() => void submit(true)}>
              Xác minh tạo đề nghị điều chỉnh
            </button>
          )}
          {status === 'conflict' && (
            <button
              type="button"
              onClick={() => {
                onGuardChange({ dirty: false, locked: false });
                if (onReload) onReload();
                else onClose();
              }}
            >
              Đóng và tải lại
            </button>
          )}
          {status === 'committed' && createdId && (
            <button type="button" data-primary onClick={() => void loadCreated(createdId)}>
              Tải bản nháp điều chỉnh đã tạo
            </button>
          )}
        </div>
      </form>
    </WorkspaceDialog>
  );
}
