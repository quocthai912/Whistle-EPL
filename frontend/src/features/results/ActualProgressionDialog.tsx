import { useEffect, useMemo, useRef, useState } from 'react';
import { WorkspaceDialog } from '../accounts/WorkspaceDialog';
import { useDialogFeedback } from '../accounts/use-dialog-feedback';
import { DateTimePicker } from '../../shared/DatePickers';
import { useSession } from '../../shared/http/use-session';
import { HttpFailure } from '../../shared/http/client';
import {
  ResultsClient,
  assertResultAcknowledgement,
  formatResultInstant,
  hcmInputToUtcInstant,
  utcInstantToHcmInput,
  type ReportDetail,
} from './results-model';
import { isResultsReadLoss } from './results-access';
import type { ResultsGuard } from './MatchReportEditor';
import css from './Results.module.css';

type Action = 'start' | 'end' | 'record-completed' | 'correct-times';
const labels: Record<Action, string> = {
  start: 'Ghi nhận bắt đầu',
  end: 'Ghi nhận kết thúc',
  'record-completed': 'Ghi nhận trận đã kết thúc',
  'correct-times': 'Sửa thời gian đã ghi nhận',
};
export function ActualProgressionDialog({
  detail,
  action,
  onClose,
  onUpdated,
  onGuardChange,
  onAccessLost,
}: {
  detail: ReportDetail;
  action: Action;
  onClose: () => void;
  onUpdated: (detail: ReportDetail) => void;
  onGuardChange: (guard: ResultsGuard) => void;
  onAccessLost: () => void;
}) {
  const { client, store, epoch } = useSession();
  const api = useMemo(() => new ResultsClient(client), [client]);
  const [kickoff, setKickoff] = useState(utcInstantToHcmInput(detail.match.actualKickoff));
  const [end, setEnd] = useState(utcInstantToHcmInput(detail.match.actualEnd));
  const [reason, setReason] = useState('');
  const [basis, setBasis] = useState('');
  const [error, setError] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'unknown' | 'conflict' | 'committed'>(
    'idle',
  );
  const [comparison, setComparison] = useState<ReportDetail>();
  const inFlight = useRef(false);
  const reading = useRef(false);
  const active = useRef(true);
  const [refreshing, setRefreshing] = useState(false);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const intent = useRef<{ body: Parameters<ResultsClient['progression']>[2]; key: string } | null>(
    null,
  );
  const feedback = useDialogFeedback(error);
  const locked = state !== 'idle';
  async function refresh() {
    if (reading.current || !active.current) return;
    reading.current = true;
    setRefreshing(true);
    try {
      const fresh = (await api.detail(detail.id)).data;
      if (!active.current || store.getSnapshot().epoch !== epoch) return;
      active.current = false;
      onUpdated(fresh);
      onGuardChange({ dirty: false, locked: false });
      onClose();
    } finally {
      reading.current = false;
      if (active.current) setRefreshing(false);
    }
  }
  async function execute() {
    if (inFlight.current || store.getSnapshot().epoch !== epoch || !store.getSnapshot().session)
      return;
    if (!intent.current) {
      try {
        const actualKickoff = action === 'end' ? undefined : hcmInputToUtcInstant(kickoff);
        const actualEnd =
          action === 'start' || (action === 'correct-times' && detail.match.state === 'IN_PROGRESS')
            ? undefined
            : hcmInputToUtcInstant(end);
        const needsEnd =
          action === 'end' ||
          action === 'record-completed' ||
          (action === 'correct-times' && detail.match.state === 'ENDED');
        if (
          (action !== 'end' && !actualKickoff) ||
          (needsEnd && !actualEnd) ||
          (actualEnd && actualKickoff && actualEnd <= actualKickoff)
        )
          throw new Error();
        if (action === 'correct-times' && (!reason.trim() || !basis.trim())) throw new Error();
        intent.current = {
          key: crypto.randomUUID(),
          body: {
            reportVersionId: detail.id,
            expectedReportRevision: detail.revision,
            expectedMatchRevision: detail.expectedMatchRevision,
            reviewedScheduleRevisionId: detail.match.currentScheduleRevisionId!,
            ...(actualKickoff ? { actualKickoff } : {}),
            ...(actualEnd ? { actualEnd } : {}),
            ...(action === 'correct-times'
              ? { correctionReason: reason.trim(), supportingBasis: basis.trim() }
              : action !== 'end' && reason.trim()
                ? { discrepancyReason: reason.trim() }
                : {}),
          },
        };
      } catch {
        setError(
          'Nhập thời gian hợp lệ theo ngày/tháng/năm; giờ kết thúc phải sau bắt đầu. Khi sửa thời gian, bổ sung lý do và căn cứ.',
        );
        return;
      }
    }
    inFlight.current = true;
    setState('busy');
    setError('');
    onGuardChange({ dirty: true, locked: true });
    try {
      const receipt = (
        await api.progression(detail.matchId, action, intent.current.body, intent.current.key)
      ).data;
      assertResultAcknowledgement(receipt, detail.matchId, detail.expectedMatchRevision, detail.id);
      if (store.getSnapshot().epoch !== epoch) return;
      setState('committed');
      try {
        await refresh();
      } catch (e) {
        if (isResultsReadLoss(e)) onAccessLost();
        else setError('Đã ghi nhận thành công. Chưa tải lại được dữ liệu.');
      }
    } catch (e) {
      if (store.getSnapshot().epoch !== epoch) return;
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
      setState(next);
      onGuardChange({ dirty: true, locked: next !== 'idle' });
      if (next === 'idle') intent.current = null;
      setError(
        next === 'unknown'
          ? 'Chưa xác định kết quả ghi nhận. Giữ nguyên yêu cầu và xác minh lại.'
          : next === 'conflict'
            ? 'Căn cứ đã thay đổi. Tải lại để xem xét trước khi ghi nhận.'
            : 'Không thể ghi nhận. Kiểm tra thời gian, lý do và căn cứ.',
      );
    } finally {
      inFlight.current = false;
    }
  }
  return (
    <WorkspaceDialog
      open
      title={labels[action]}
      footer={null}
      onCancel={() => {
        if (!locked) onClose();
      }}
      closable={!locked}
      mask={{ closable: !locked }}
      width={720}
    >
      <form
        ref={feedback}
        className={css.form}
        onSubmit={(e) => {
          e.preventDefault();
          void execute();
        }}
      >
        <p>Giờ dự kiến: {formatResultInstant(detail.match.schedule?.scheduledAt ?? null)}</p>
        <p>Ghi nhận diễn biến thực tế không tạo kết quả chính thức.</p>
        <fieldset className={css.fieldset} disabled={locked}>
          <div className={css.grid}>
            {action !== 'end' && (
              <label
                className={
                  action === 'start' ||
                  (detail.match.state !== 'ENDED' && action === 'correct-times')
                    ? css.wide
                    : undefined
                }
              >
                Bắt đầu thực tế
                <DateTimePicker
                  label="Bắt đầu thực tế"
                  value={kickoff}
                  onChange={setKickoff}
                  disabled={locked}
                />
              </label>
            )}
            {(action === 'end' ||
              action === 'record-completed' ||
              (action === 'correct-times' && detail.match.state === 'ENDED')) && (
              <label className={action === 'end' ? css.wide : undefined}>
                Kết thúc thực tế
                <DateTimePicker
                  label="Kết thúc thực tế"
                  value={end}
                  onChange={setEnd}
                  disabled={locked}
                />
              </label>
            )}
            {action !== 'end' && (
              <label className={css.wide}>
                Lý do{action === 'correct-times' ? ' sửa thời gian' : ' chênh lệch lịch (nếu cần)'}
                <textarea
                  maxLength={2000}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </label>
            )}
            {action === 'correct-times' && (
              <label className={css.wide}>
                Căn cứ đối chiếu
                <textarea
                  maxLength={2000}
                  value={basis}
                  onChange={(e) => setBasis(e.target.value)}
                />
              </label>
            )}
          </div>
        </fieldset>
        {error && (
          <p tabIndex={-1} role="alert" className={css.error}>
            {error}
          </p>
        )}
        {comparison && (
          <>
            <h3>Đã xem và hiện tại</h3>
            <dl className={css.facts}>
              <div>
                <dt>Bắt đầu đã xem</dt>
                <dd>{formatResultInstant(detail.match.actualKickoff)}</dd>
              </div>
              <div>
                <dt>Bắt đầu hiện tại</dt>
                <dd>{formatResultInstant(comparison.match.actualKickoff)}</dd>
              </div>
              <div>
                <dt>Kết thúc đã xem</dt>
                <dd>{formatResultInstant(detail.match.actualEnd)}</dd>
              </div>
              <div>
                <dt>Kết thúc hiện tại</dt>
                <dd>{formatResultInstant(comparison.match.actualEnd)}</dd>
              </div>
            </dl>
            <p>
              Thời gian và lý do đang nhập vẫn được giữ ở trên. Dùng dữ liệu hiện tại sẽ bỏ lần nhập
              này để xem xét lại.
            </p>
            <button
              type="button"
              onClick={() => {
                onUpdated(comparison);
                onGuardChange({ dirty: false, locked: false });
                onClose();
              }}
            >
              Bỏ lần nhập này và dùng dữ liệu hiện tại
            </button>
          </>
        )}
        <div>
          {!locked && (
            <button type="button" onClick={onClose}>
              Hủy
            </button>
          )}
          {state === 'idle' && <button type="submit">{labels[action]}</button>}
          {state === 'busy' && <span role="status">Đang ghi nhận…</span>}
          {state === 'unknown' && (
            <button type="button" onClick={() => void execute()}>
              Xác minh kết quả ghi nhận
            </button>
          )}
          {state === 'committed' && (
            <button
              type="button"
              disabled={refreshing}
              onClick={() =>
                void refresh().catch((e) => {
                  if (!active.current || store.getSnapshot().epoch !== epoch) return;
                  if (isResultsReadLoss(e)) onAccessLost();
                  else setError('Chưa thể tải dữ liệu hiện tại.');
                })
              }
            >
              Tải lại dữ liệu hiện tại
            </button>
          )}
          {state === 'conflict' && (
            <button
              type="button"
              onClick={() =>
                void api
                  .detail(detail.id)
                  .then((r) => {
                    if (store.getSnapshot().epoch === epoch) setComparison(r.data);
                  })
                  .catch((e) => {
                    if (isResultsReadLoss(e)) onAccessLost();
                    else setError('Chưa thể so sánh dữ liệu hiện tại.');
                  })
              }
            >
              So sánh dữ liệu hiện tại
            </button>
          )}
        </div>
      </form>
    </WorkspaceDialog>
  );
}
