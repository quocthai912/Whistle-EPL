import { Fragment, useEffect, useRef, useState } from 'react';
import { formatDisplayDate } from '../../shared/date-format';
import { HttpFailure } from '../../shared/http/client';
import { useSession } from '../../shared/http/use-session';
import { WorkspaceDialog } from '../accounts/WorkspaceDialog';
import css from '../results/Results.module.css';
import styles from './Reports.module.css';
import {
  stakes,
  type SummaryAward,
  type SummaryContent,
  type SummaryPreviewReadiness,
} from './api';
import {
  actionSummaryCommand,
  createSummaryCommand,
  missingSourceLabels,
  sourceStatusLabels,
  summaryActionLabels,
  summaryApi,
  summaryStateLabels,
  summaryVersionLabels,
  unavailableSourceLabels,
  withdrawalStageLabels,
  type SummaryAction,
  type SummaryCommand,
  type SummaryReadiness,
  type SummaryVersionDetail,
} from './summary';

export type SummaryTab = 'summary' | 'history';

type Props = {
  seasonId: string;
  tab: SummaryTab;
  lock: (busy: boolean) => void;
  onConfirmed: () => void;
};

type DialogState =
  | { kind: 'submit' }
  | { kind: 'confirm' }
  | { kind: 'return' }
  | { kind: 'withdraw' }
  | { kind: 'withdraw-draft' };

function formatCount(value: number | null) {
  return value === null ? 'Chưa xác minh' : String(value);
}

function formatCollectionCount(value: readonly unknown[] | null) {
  return value === null ? 'Chưa xác minh' : String(value.length);
}

const pendingCorrectionLabels: Record<string, string> = {
  OFFICIAL_RESULT_CORRECTION: 'Đề xuất điều chỉnh kết quả chính thức',
  RANKING_PROPOSAL: 'Đề xuất phân hạng',
};

function describeScope(item: unknown) {
  if (!item || typeof item !== 'object') return null;
  const record = item as {
    first?: number;
    last?: number;
    positions?: number[];
    stakes?: (keyof typeof stakes)[];
    reviewStatus?: string;
    kind?: string;
  };
  if (typeof record.first === 'number' && typeof record.last === 'number') {
    const labels = (record.stakes ?? []).map((s) => stakes[s] ?? s).join(', ');
    return `Vị trí ${record.first}–${record.last}${labels ? ' · ' + labels : ''}`;
  }
  if (Array.isArray(record.positions) && record.positions.length > 0) {
    const labels = (record.stakes ?? []).map((s) => stakes[s] ?? s).join(', ');
    return `Vị trí ${record.positions[0]}–${record.positions[record.positions.length - 1]}${labels ? ' · ' + labels : ''}`;
  }
  if (typeof record.kind === 'string') {
    return pendingCorrectionLabels[record.kind] ?? record.kind;
  }
  return null;
}

export function SummaryReadinessPanel({
  readiness,
  seasonState,
  needsReconfirmation,
  needsEligibilityReview,
  conditions,
}: {
  readiness: SummaryPreviewReadiness;
  seasonState?: string;
  needsReconfirmation?: boolean;
  needsEligibilityReview?: boolean;
  conditions?: readonly string[];
}) {
  const coverageText =
    readiness.officialCount === null || readiness.scheduledCount === null
      ? 'Chưa xác minh'
      : `${readiness.officialCount} / ${readiness.scheduledCount}`;
  const unavailable = new Set(
    readiness.unavailableSources.map(
      (code) => unavailableSourceLabels[code] ?? 'Chưa xác minh được nguồn dữ liệu.',
    ),
  );
  const displayConditions = [
    ...new Set(
      (conditions ?? readiness.missingSources).map((text) =>
        /^[A-Z][A-Z0-9_]*$/.test(text)
          ? (unavailableSourceLabels[text] ??
            missingSourceLabels[text] ??
            'Chưa xác minh được nguồn dữ liệu.')
          : text,
      ),
    ),
  ].filter((text) => !unavailable.has(text));
  const scopeDetails = [
    ...(readiness.unresolvedScopes ?? []).map((item) => {
      const desc = describeScope(item);
      return desc ? `Chờ phân hạng · ${desc}` : null;
    }),
    ...(readiness.historicalReviews ?? []).map((item) => {
      const desc = describeScope(item);
      return desc ? `Cần xem xét lại · ${desc}` : null;
    }),
    ...(readiness.pendingCorrections ?? []).map((item) => describeScope(item)),
  ].filter((text): text is string => !!text);
  const unresolvedHoldsCount = readiness.eligibilityHolds?.length ?? 0;
  return (
    <section className={styles.summarySection} aria-label="Điều kiện tổng kết mùa giải">
      <div className={css.heading}>
        <h3>Điều kiện lập tổng kết</h3>
        {seasonState === 'CLOSED' && <span className={css.badge}>Mùa giải đã đóng</span>}
      </div>
      {seasonState === 'CLOSED' && (
        <p className={css.notice}>
          Mùa giải đã đóng. Chỉ được phép xem và xuất bản tổng kết đã xác nhận còn hiệu lực.
        </p>
      )}
      {needsReconfirmation && (
        <p className={css.notice} role="status">
          Cần xác nhận lại bản tổng kết do căn cứ chính thức đã thay đổi.
        </p>
      )}
      {needsEligibilityReview && (
        <p className={css.notice} role="status">
          Đang chờ rà soát lại ảnh hưởng tư cách thi đấu trước khi xuất hoặc đóng mùa giải.
        </p>
      )}
      <dl className={[css.facts, styles.summaryFacts].join(' ')}>
        <div>
          <dt>Trận có kết quả chính thức</dt>
          <dd>{coverageText}</dd>
        </div>
        <div>
          <dt>Nhóm đồng hạng chưa phân hạng</dt>
          <dd>{formatCollectionCount(readiness.unresolvedScopes)}</dd>
        </div>
        <div>
          <dt>Hồ sơ phân hạng cần xem xét lại</dt>
          <dd>{formatCollectionCount(readiness.historicalReviews)}</dd>
        </div>
        <div>
          <dt>Đề xuất điều chỉnh đang chờ</dt>
          <dd>{formatCollectionCount(readiness.pendingCorrections)}</dd>
        </div>
        <div>
          <dt>Tạm giữ tư cách thi đấu</dt>
          <dd>{formatCollectionCount(readiness.eligibilityHolds)}</dd>
        </div>
        <div>
          <dt>Nguồn chưa xác minh</dt>
          <dd>{formatCount(readiness.unavailableSources.length)}</dd>
        </div>
      </dl>
      {[...unavailable].map((text) => (
        <p key={text} className={css.notice} role="status">
          {text}
        </p>
      ))}
      {displayConditions.map((text) => (
        <p key={text} className={css.notice}>
          {text}
        </p>
      ))}
      {(scopeDetails.length > 0 || unresolvedHoldsCount > 0) && (
        <ul>
          {scopeDetails.map((text, index) => (
            <li key={`${text}-${index}`}>{text}</li>
          ))}
          {unresolvedHoldsCount > 0 && (
            <li>{unresolvedHoldsCount} hồ sơ tạm giữ tư cách thi đấu chưa giải tỏa.</li>
          )}
        </ul>
      )}
    </section>
  );
}

function AwardTable({
  title,
  valueLabel,
  award,
}: {
  title: string;
  valueLabel: string;
  award: SummaryAward;
}) {
  return (
    <section className={styles.summarySection}>
      <h3>{title}</h3>
      {award.value === null || !award.recipients.length ? (
        <p>{award.absenceLabel ?? 'Không có'}</p>
      ) : (
        <div className={css.tableScroll} tabIndex={0} role="region" aria-label={title}>
          <table className={[css.table, styles.summaryTable, styles.awardTable].join(' ')}>
            <thead>
              <tr>
                <th scope="col">STT</th>
                <th scope="col">{valueLabel}</th>
                <th scope="col">Tên cầu thủ</th>
                <th scope="col">Câu lạc bộ</th>
              </tr>
            </thead>
            <tbody>
              {award.recipients.map((recipient, index) => (
                <Fragment key={recipient.playerId}>
                  {recipient.contexts.map((ctx, i) => (
                    <tr key={`${recipient.playerId}-${i}`}>
                      {i === 0 && (
                        <td className={styles.awardNumber} rowSpan={recipient.contexts.length}>
                          {index + 1}
                        </td>
                      )}
                      {i === 0 && (
                        <td className={styles.awardNumber} rowSpan={recipient.contexts.length}>
                          {award.value}
                        </td>
                      )}
                      <td>{ctx.name}</td>
                      <td>{ctx.club}</td>
                    </tr>
                  ))}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function SummaryContentView({
  content,
  reportDate,
  showHeading = true,
}: {
  content: SummaryContent;
  reportDate?: string | null;
  showHeading?: boolean;
}) {
  return (
    <div className={styles.summaryContent}>
      {showHeading && (
        <div className={css.heading}>
          <div className={styles.wrap}>
            <h3>Tổng kết mùa giải</h3>
            <p>
              {content.seasonName}
              {reportDate ? ' · Ngày lập báo cáo ' + formatDisplayDate(reportDate) : ''}
            </p>
          </div>
        </div>
      )}

      <section className={styles.summarySection}>
        <h3>Danh hiệu đội bóng</h3>
        <div className={css.tableScroll} tabIndex={0} role="region" aria-label="Danh hiệu đội bóng">
          <table className={[css.table, styles.summaryTable, styles.podiumTable].join(' ')}>
            <thead>
              <tr>
                <th scope="col">Hạng mục</th>
                <th scope="col">Số lượng</th>
                <th scope="col">Câu lạc bộ</th>
                <th scope="col">Ghi chú</th>
              </tr>
            </thead>
            <tbody>
              {content.podium.map((slot) => (
                <tr key={slot.position}>
                  <td>{slot.label}</td>
                  <td>{slot.clubs.length}</td>
                  <td>
                    {slot.clubs.length === 0
                      ? (slot.absenceLabel ?? 'Không có')
                      : slot.clubs.map((club) => <div key={club.clubId}>{club.name}</div>)}
                  </td>
                  <td>
                    {slot.clubs.length === 0
                      ? 'Bỏ qua thứ hạng'
                      : slot.clubs.length > 1
                        ? 'Đồng hạng'
                        : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className={styles.summarySection}>
        <h3>Đội xuống hạng</h3>
        {content.relegated.length === 0 ? (
          <p>{content.relegatedAbsence ?? 'Không có'}</p>
        ) : (
          <div className={css.tableScroll} tabIndex={0} role="region" aria-label="Đội xuống hạng">
            <table className={[css.table, styles.summaryTable].join(' ')}>
              <thead>
                <tr>
                  <th scope="col">STT</th>
                  <th scope="col">Thứ hạng</th>
                  <th scope="col">Tên đội</th>
                </tr>
              </thead>
              <tbody>
                {content.relegated.map((row) => (
                  <tr key={row.clubId}>
                    <td>{row.no}</td>
                    <td>{row.rank}</td>
                    <td>{row.name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <AwardTable title="Vua phá lưới" valueLabel="Số bàn thắng" award={content.topScorer} />
      <AwardTable
        title="Găng tay vàng"
        valueLabel="Số trận giữ sạch lưới"
        award={content.goldenGlove}
      />

      <section className={styles.summarySection} aria-label="Tổng số bàn thắng toàn giải">
        <dl className={css.facts}>
          <div>
            <dt>Tổng số bàn thắng toàn giải</dt>
            <dd>{content.totalCompetitionGoals}</dd>
          </div>
        </dl>
      </section>
    </div>
  );
}

function resolveFailureMessage(error: unknown, defaultText: string) {
  if (error instanceof HttpFailure) {
    if (error.code === 'REVISION_CONFLICT') {
      return 'Phiên bản đã thay đổi. Vui lòng xem lại.';
    }
    if (error.code === 'BASIS_CHANGED') {
      return 'Căn cứ xét duyệt đã thay đổi. Vui lòng xem lại.';
    }
    if (error.status === 503) {
      return 'Dịch vụ tạm thời không khả dụng. Vui lòng kiểm tra lại hồ sơ trước khi tiếp tục.';
    }
    return error.message;
  }
  return defaultText;
}

type SummaryLoadState = 'loading' | 'ready' | 'failed';

export function SummaryReview({ seasonId, tab, lock, onConfirmed }: Props) {
  const { client } = useSession();
  const api = summaryApi(client, seasonId);
  const [reloadTick, setReloadTick] = useState(0);
  const [selectedVersionId, setSelectedVersionId] = useState<string>();
  const [loadState, setLoadState] = useState<SummaryLoadState>('loading');
  const [readiness, setReadiness] = useState<SummaryReadiness>();
  const [detail, setDetail] = useState<SummaryVersionDetail>();
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState<SummaryCommand>();
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [dialog, setDialog] = useState<DialogState>();
  const [reason, setReason] = useState('');
  const [createReason, setCreateReason] = useState('');
  const sending = useRef(false);
  const active = useRef(true);
  const uncertainRef = useRef<SummaryCommand | undefined>(undefined);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  const updateUncertain = (cmd: SummaryCommand | undefined) => {
    uncertainRef.current = cmd;
    setUncertain(cmd);
  };

  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      lock(false);
    };
  }, [lock]);

  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    const read = summaryApi(client, seasonId);
    async function load() {
      const nextReadiness = await read.read(signal);
      const targetId =
        selectedVersionId ??
        (tab === 'history'
          ? (nextReadiness.versions[0]?.versionId ?? nextReadiness.currentConfirmedVersionId)
          : (nextReadiness.activeVersionId ?? nextReadiness.currentConfirmedVersionId));
      const nextDetail = targetId ? await read.detail(targetId, signal) : undefined;
      if (signal.aborted) return;
      setReadiness(nextReadiness);
      setDetail(nextDetail);
      updateUncertain(undefined);
      setLoadState('ready');
      setBusy(false);
      lock(false);
    }
    void load().catch((e) => {
      if (signal.aborted) return;
      setBusy(false);
      setLoadState('failed');
      setReadiness(undefined);
      setDetail(undefined);
      if (e instanceof HttpFailure && [401, 403, 404].includes(e.status)) {
        updateUncertain(undefined);
        lock(false);
        setError(e.message);
        return;
      }
      // Keep workspace locked only while an unverified write outcome still requires retry/reconciliation.
      if (!uncertainRef.current) {
        lock(false);
      }
      setError(resolveFailureMessage(e, 'Không thể tải thông tin tổng kết mùa giải.'));
    });
    return () => controller.abort();
  }, [client, seasonId, tab, selectedVersionId, reloadTick, lock]);

  function verifyUncertain() {
    setReadiness(undefined);
    setDetail(undefined);
    setDialog(undefined);
    setMessage('');
    setError('');
    setLoadState('loading');
    setBusy(true);
    setSelectedVersionId(
      uncertainRef.current?.action === 'create'
        ? undefined
        : (detail?.versionId ?? selectedVersionId),
    );
    setReloadTick((n) => n + 1);
    heading.current?.focus();
  }

  function reload(nextVersionId?: string, notice = '') {
    setReadiness(undefined);
    setDetail(undefined);
    setDialog(undefined);
    setReason('');
    updateUncertain(undefined);
    setLoadState('loading');
    setBusy(true);
    setMessage('');
    setError(notice);
    setSelectedVersionId(nextVersionId);
    setReloadTick((n) => n + 1);
    heading.current?.focus();
  }

  async function execute(cmd: SummaryCommand, actionName: SummaryAction | 'create') {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    lock(true);
    setError('');
    setMessage('');
    let keepLocked = false;
    try {
      const result = await api.write(cmd);
      if (!active.current) return;
      updateUncertain(undefined);
      setDialog(undefined);
      setReason('');
      setCreateReason('');
      if (actionName === 'confirm' && result.state === 'CONFIRMED') {
        onConfirmed();
        return;
      }
      setReadiness(undefined);
      setDetail(undefined);
      setLoadState('loading');
      setSelectedVersionId(result.versionId);
      setReloadTick((n) => n + 1);
      setMessage('Đã cập nhật tổng kết · ' + (summaryStateLabels[result.state] ?? result.state));
    } catch (e) {
      if (!active.current) return;
      setDialog(undefined);
      if (e instanceof HttpFailure && [401, 403, 404].includes(e.status)) {
        setReadiness(undefined);
        setDetail(undefined);
        updateUncertain(undefined);
        setLoadState('failed');
        setError(e.message);
      } else if (e instanceof HttpFailure && e.status === 409) {
        const currentId =
          actionName === 'create' ? undefined : (detail?.versionId ?? selectedVersionId);
        setReadiness(undefined);
        setDetail(undefined);
        updateUncertain(undefined);
        setLoadState('loading');
        setReason('');
        setSelectedVersionId(currentId);
        setReloadTick((n) => n + 1);
        setError(resolveFailureMessage(e, 'Phiên bản hoặc căn cứ đã thay đổi. Vui lòng xem lại.'));
      } else if (!(e instanceof HttpFailure) || e.unknownOutcome || e.status >= 500) {
        keepLocked = true;
        setReadiness(undefined);
        setDetail(undefined);
        setLoadState('failed');
        updateUncertain(cmd);
        setError(
          e instanceof HttpFailure && e.status === 503
            ? 'Dịch vụ tạm thời không khả dụng (503). Chưa xác định được kết quả, vui lòng kiểm tra lại hồ sơ.'
            : 'Chưa xác định được kết quả. Kiểm tra lại hồ sơ trước khi tiếp tục.',
        );
      } else {
        updateUncertain(undefined);
        setError(e.message);
      }
    } finally {
      sending.current = false;
      if (active.current) {
        setBusy(false);
        lock(keepLocked);
      }
    }
  }

  function handleCreate() {
    if (!readiness || loadState !== 'ready' || busy || uncertain) return;
    try {
      const cmd = createSummaryCommand(readiness, createReason);
      void execute(cmd, 'create');
    } catch (e) {
      setError(
        e instanceof HttpFailure && e.code === 'VALIDATION_FAILED'
          ? 'Vui lòng nhập lý do lập phiên bản tổng kết mới.'
          : resolveFailureMessage(e, 'Không thể tạo bản nháp tổng kết.'),
      );
    }
  }

  function handleDialogConfirm() {
    if (!detail || !dialog || loadState !== 'ready' || busy || uncertain) return;
    try {
      const cmd = actionSummaryCommand(detail, dialog.kind, reason);
      void execute(cmd, dialog.kind);
    } catch (e) {
      setError(
        e instanceof HttpFailure && e.code === 'VALIDATION_FAILED'
          ? 'Vui lòng nhập lý do hợp lệ.'
          : resolveFailureMessage(e, 'Không thể thực hiện thao tác.'),
      );
    }
  }

  const isSuccessor = !!(readiness?.caseId && readiness.versions.length > 0);
  const needsReason =
    dialog?.kind === 'return' || dialog?.kind === 'withdraw' || dialog?.kind === 'withdraw-draft';
  const dialogTitle = dialog ? summaryActionLabels[dialog.kind] : '';
  const canSubmitReason = !needsReason || !!reason.trim();
  const isHistoricalOrBlocked = detail && (tab === 'history' || !detail.exportable);

  return (
    <>
      <h2 ref={heading} tabIndex={-1}>
        {tab === 'history' ? 'Lịch sử tổng kết mùa giải' : 'Tổng kết mùa giải'}
      </h2>

      {error && (
        <div role="alert" className={css.error}>
          {error}
        </div>
      )}
      {message && (
        <div role="status" className={css.notice}>
          {message}
        </div>
      )}
      {busy && <p role="status">Đang xử lý…</p>}

      {uncertain && (
        <div className={css.actions}>
          <button disabled={busy} onClick={() => void execute(uncertain, uncertain.action)}>
            Thử lại cùng yêu cầu
          </button>
          <button disabled={busy} onClick={verifyUncertain}>
            Tải lại hồ sơ
          </button>
        </div>
      )}

      {!readiness ? (
        loadState === 'failed' ? (
          !uncertain && (
            <button disabled={busy} onClick={() => reload(selectedVersionId)}>
              Tải lại
            </button>
          )
        ) : (
          <p role="status">Đang tải tổng kết…</p>
        )
      ) : (
        <fieldset className={css.fieldset} disabled={busy || loadState !== 'ready' || !!uncertain}>
          <SummaryReadinessPanel
            readiness={readiness}
            seasonState={readiness.seasonState}
            needsReconfirmation={readiness.needsReconfirmation}
            needsEligibilityReview={readiness.needsEligibilityReview}
            conditions={readiness.conditions}
          />

          {tab === 'history' ? (
            <section className={styles.summarySection} aria-label="Danh sách phiên bản tổng kết">
              <h3>Các phiên bản tổng kết</h3>
              {!readiness.versions.length ? (
                <p>Chưa có phiên bản tổng kết nào.</p>
              ) : (
                <div className={css.actions}>
                  {readiness.versions.map((ver) => (
                    <button
                      key={ver.versionId}
                      data-primary={detail?.versionId === ver.versionId || undefined}
                      onClick={() => reload(ver.versionId)}
                    >
                      Phiên bản {ver.versionNumber} · {summaryVersionLabels[ver.label]} ·{' '}
                      {summaryStateLabels[ver.state] ?? ver.state}
                      {ver.withdrawalStage
                        ? ' · ' + withdrawalStageLabels[ver.withdrawalStage]
                        : ''}
                    </button>
                  ))}
                </div>
              )}
            </section>
          ) : (
            readiness.versions.length > 0 && (
              <div className={css.actions} aria-label="Chọn phiên bản tổng kết">
                {readiness.versions
                  .filter(
                    (ver) =>
                      ver.versionId === readiness.activeVersionId ||
                      ver.versionId === readiness.currentConfirmedVersionId,
                  )
                  .map((ver) => (
                    <button
                      key={ver.versionId}
                      data-primary={detail?.versionId === ver.versionId || undefined}
                      onClick={() => reload(ver.versionId)}
                    >
                      Phiên bản {ver.versionNumber} · {summaryVersionLabels[ver.label]}
                    </button>
                  ))}
              </div>
            )
          )}

          {tab === 'summary' &&
            readiness.canCreate &&
            readiness.sourceKey &&
            !readiness.activeVersionId && (
              <section className={styles.summarySection} aria-label="Lập bản nháp tổng kết">
                <h3>{isSuccessor ? 'Lập phiên bản tổng kết kế tiếp' : 'Lập bản nháp tổng kết'}</h3>
                {isSuccessor && (
                  <div className={css.form}>
                    <label>
                      Lý do lập phiên bản mới
                      <textarea
                        value={createReason}
                        onChange={(e) => setCreateReason(e.target.value)}
                      />
                    </label>
                  </div>
                )}
                <div className={css.actions}>
                  <button
                    data-primary
                    disabled={isSuccessor && !createReason.trim()}
                    onClick={handleCreate}
                  >
                    Tạo bản nháp tổng kết
                  </button>
                </div>
              </section>
            )}

          {detail && (
            <section className={styles.summarySection} aria-label="Chi tiết phiên bản tổng kết">
              <div className={css.heading}>
                <h3>
                  Phiên bản {detail.versionNumber}
                  {detail.label ? ' · ' + summaryVersionLabels[detail.label] : ''}
                </h3>
                <span className={css.badge}>
                  {summaryStateLabels[detail.state] ?? detail.state}
                </span>
              </div>
              <dl className={css.facts}>
                <div>
                  <dt>Ngày lập báo cáo</dt>
                  <dd>{detail.reportDate ? formatDisplayDate(detail.reportDate) : 'Chưa có'}</dd>
                </div>
                <div>
                  <dt>Trạng thái nguồn</dt>
                  <dd>{sourceStatusLabels[detail.sourceStatus] ?? detail.sourceStatus}</dd>
                </div>
                <div>
                  <dt>Người lập</dt>
                  <dd>{detail.preparedByName ?? detail.preparedBy}</dd>
                </div>
                {detail.editorNames && detail.editorNames.length > 0 && (
                  <div>
                    <dt>Người đã chỉnh sửa</dt>
                    <dd>{detail.editorNames.join(', ')}</dd>
                  </div>
                )}
                {detail.predecessorVersionId && (
                  <div>
                    <dt>Phiên bản liền trước</dt>
                    <dd>
                      {(() => {
                        const prev = readiness.versions.find(
                          (ver) => ver.versionId === detail.predecessorVersionId,
                        );
                        return prev ? `Phiên bản ${prev.versionNumber}` : 'Có phiên bản liền trước';
                      })()}
                    </dd>
                  </div>
                )}
                {detail.withdrawalStage && (
                  <div>
                    <dt>Giai đoạn rút</dt>
                    <dd>{withdrawalStageLabels[detail.withdrawalStage]}</dd>
                  </div>
                )}
                {detail.reason && (
                  <div className={css.wide}>
                    <dt>Lý do lập phiên bản</dt>
                    <dd>{detail.reason}</dd>
                  </div>
                )}
                {detail.decidedByName && (
                  <div>
                    <dt>Người quyết định</dt>
                    <dd>{detail.decidedByName}</dd>
                  </div>
                )}
                {detail.decisionReason && (
                  <div className={css.wide}>
                    <dt>Lý do quyết định</dt>
                    <dd>{detail.decisionReason}</dd>
                  </div>
                )}
              </dl>

              {detail.blockers.map((text) => (
                <p key={text} className={css.notice}>
                  {text}
                </p>
              ))}

              {tab === 'history' && isHistoricalOrBlocked && (
                <div className={css.actions}>
                  <button disabled>Xuất XLSX</button>
                </div>
              )}

              {tab === 'summary' && detail.allowedActions.length > 0 && (
                <div className={css.actions}>
                  {detail.allowedActions.map(({ action }) => (
                    <button
                      key={action}
                      data-primary={action === 'confirm' || action === 'submit' || undefined}
                      onClick={(e) => {
                        trigger.current = e.currentTarget;
                        setReason('');
                        setDialog({ kind: action });
                      }}
                    >
                      {summaryActionLabels[action]}
                    </button>
                  ))}
                </div>
              )}

              {detail.content && (
                <SummaryContentView content={detail.content} reportDate={detail.reportDate} />
              )}
            </section>
          )}
        </fieldset>
      )}

      {detail && (
        <WorkspaceDialog
          open={!!dialog}
          title={dialogTitle}
          okText="Xác nhận"
          cancelText="Hủy"
          confirmLoading={busy}
          okButtonProps={{ disabled: !canSubmitReason }}
          onCancel={() => {
            if (!busy) {
              setDialog(undefined);
              setReason('');
            }
          }}
          afterClose={() => trigger.current?.focus()}
          onOk={handleDialogConfirm}
        >
          <p className={styles.wrap}>
            Phiên bản {detail.versionNumber} · Người lập:{' '}
            {detail.preparedByName ?? detail.preparedBy}
            {detail.reportDate ? ' · Ngày lập báo cáo ' + formatDisplayDate(detail.reportDate) : ''}
          </p>
          {dialog?.kind === 'withdraw-draft' && (
            <p className={styles.wrap}>
              Thao tác này sẽ rút bản nháp đã chọn và giữ nguyên lịch sử biên bản.
            </p>
          )}
          {needsReason && (
            <div className={css.form}>
              <label>
                Lý do
                <textarea value={reason} onChange={(e) => setReason(e.target.value)} />
              </label>
            </div>
          )}
        </WorkspaceDialog>
      )}
    </>
  );
}
