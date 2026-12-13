import { useEffect, useMemo, useState } from 'react';
import { useSession } from '../../shared/http/use-session';
import { HttpFailure } from '../../shared/http/client';
import { isResultsReadLoss } from './results-access';
import {
  ReportEditorModel,
  ResultsClient,
  formatResultInstant,
  reportStateLabels,
  type ReportContent,
  type ReportDetail,
} from './results-model';
import css from './Results.module.css';
import { ReportParticipants } from './ReportParticipants';
import { ReportSubmission } from './ReportSubmission';
import { WorkspaceDialog } from '../accounts/WorkspaceDialog';
import { DateTimePicker } from '../../shared/DatePickers';
import { AdminSelect } from '../accounts/AdminSelect';
import { hcmInputToUtcInstant, utcInstantToHcmInput } from './results-model';

export type ResultsGuard = { dirty: boolean; locked: boolean };
export function MatchReportEditor({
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
  const model = useMemo(() => new ReportEditorModel(store), [store]);
  const [initial] = useState(() => ({ detail, epoch }));
  const [snapshot, setSnapshot] = useState(() => {
    model.load(detail, epoch);
    return model.snapshot();
  });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [comparison, setComparison] = useState<ReportDetail>();
  const [workflowGuard, setWorkflowGuard] = useState<ResultsGuard>({ dirty: false, locked: false });
  const [loaded, setLoaded] = useState(detail);
  if (loaded !== detail) {
    model.load(detail, epoch);
    setLoaded(detail);
    setSnapshot(model.snapshot());
  }
  useEffect(() => {
    model.connect();
    model.load(initial.detail, initial.epoch);
    return () => model.dispose();
  }, [initial, model]);
  useEffect(() => {
    onGuardChange({
      dirty: snapshot.dirty || workflowGuard.dirty,
      locked: snapshot.locked || workflowGuard.locked,
    });
  }, [snapshot.dirty, snapshot.locked, workflowGuard, onGuardChange]);
  const candidate = snapshot.candidate ?? detail;
  const editable =
    detail.allowedActions.includes('SAVE') &&
    !snapshot.locked &&
    !snapshot.needsRefresh &&
    !workflowGuard.dirty &&
    !workflowGuard.locked;
  function edit(patch: ReportContent) {
    model.edit(patch);
    setSnapshot(model.snapshot());
    setMessage('');
  }
  async function reload(discard = false) {
    const fresh = (
      await (detail.baseOfficialReportVersionId
        ? api.correctionDetail(detail.id)
        : api.detail(detail.id))
    ).data;
    if (store.getSnapshot().epoch !== epoch) return;
    if (!model.reload(fresh, epoch, discard)) return;
    setSnapshot(model.snapshot());
    onUpdated(fresh);
    setError('');
  }
  async function save(reconcile = false) {
    const intent = reconcile
      ? model.reconcile()
      : model.beginSave(detail.match.currentScheduleRevisionId ?? undefined);
    if (!intent) return;
    setSnapshot(model.snapshot());
    setError('');
    try {
      const receipt = (
        await (detail.baseOfficialReportVersionId
          ? api.saveCorrection(intent.versionId, intent.body, intent.key)
          : api.save(intent.versionId, intent.body, intent.key))
      ).data;
      if (!model.acknowledge(receipt, intent.key, epoch)) {
        if (store.getSnapshot().epoch !== epoch) return;
        throw new HttpFailure(0, 'INVALID_RESPONSE', undefined, true);
      }
      setSnapshot(model.snapshot());
      setMessage('Đã lưu bản nháp.');
      try {
        await reload();
      } catch (e) {
        if (isResultsReadLoss(e)) {
          onAccessLost();
          return;
        }
        setError('Đã lưu thành công nhưng chưa tải lại được. Hãy tải lại dữ liệu.');
      }
    } catch (e) {
      if (store.getSnapshot().epoch !== epoch) return;
      if (isResultsReadLoss(e)) {
        onAccessLost();
        return;
      }
      model.failed(e instanceof HttpFailure ? e : 'REQUEST_FAILED', epoch);
      setSnapshot(model.snapshot());
      setError(
        e instanceof HttpFailure && e.unknownOutcome
          ? 'Chưa xác định kết quả lưu. Giữ nguyên nội dung và xác minh lại.'
          : e instanceof HttpFailure && e.status === 409
            ? 'Dữ liệu đã thay đổi. Nội dung đang nhập được giữ lại; tải bản hiện tại để xem xét.'
            : 'Không thể lưu biên bản. Nội dung đang nhập được giữ lại.',
      );
    }
  }
  return (
    <section className={css.panel} aria-label="Biên bản trận đấu">
      <div className={css.heading}>
        <h2>
          {reportStateLabels[detail.state]} · Phiên bản {detail.versionNumber}
        </h2>
        <span className={css.badge}>
          {detail.officialVersionId === detail.id
            ? 'Kết quả chính thức'
            : 'Chưa phải kết quả chính thức'}
        </span>
      </div>
      <dl className={css.facts}>
        <div>
          <dt>Bắt đầu thực tế đã ghi nhận</dt>
          <dd>{formatResultInstant(detail.match.actualKickoff)}</dd>
        </div>
        <div>
          <dt>Kết thúc thực tế đã ghi nhận</dt>
          <dd>{formatResultInstant(detail.match.actualEnd)}</dd>
        </div>
      </dl>
      {snapshot.dirty && <p className={css.notice}>Có thay đổi chưa lưu</p>}
      {message && <p role="status">{message}</p>}
      {error && (
        <p role="alert" className={css.error}>
          {error}
        </p>
      )}
      <fieldset disabled={!editable} className={css.fieldset}>
        <section className={css.grid} aria-label="Thời gian và căn cứ biên bản">
          <label>
            Giờ bắt đầu trong bản nháp
            <DateTimePicker
              label="Giờ bắt đầu trong bản nháp"
              value={draftTimeValue(candidate.actualKickoff)}
              disabled={!editable}
              onChange={(value) =>
                edit({ actualKickoff: value ? (hcmInputToUtcInstant(value) ?? value) : null })
              }
            />
          </label>
          <label>
            Giờ kết thúc trong bản nháp
            <DateTimePicker
              label="Giờ kết thúc trong bản nháp"
              value={draftTimeValue(candidate.actualEnd)}
              disabled={!editable}
              onChange={(value) =>
                edit({ actualEnd: value ? (hcmInputToUtcInstant(value) ?? value) : null })
              }
            />
          </label>
          <label className={css.wide}>
            Lý do chênh lệch lịch
            <textarea
              maxLength={2000}
              value={
                (candidate.discrepancyReason === undefined
                  ? detail.scheduleBasis?.discrepancyReason
                  : candidate.discrepancyReason) ?? ''
              }
              onChange={(e) => edit({ discrepancyReason: e.target.value || null })}
            />
          </label>
          <AdminSelect
            label="Lịch lịch sử làm căn cứ"
            hideLabel={false}
            value={
              (candidate.historicalScheduleRevisionId === undefined
                ? detail.scheduleBasis?.historicalScheduleRevisionId
                : candidate.historicalScheduleRevisionId) ?? ''
            }
            disabled={!editable}
            options={[
              { value: '', label: 'Không yêu cầu đối soát lịch lịch sử' },
              ...(detail.choices.schedules ?? []).map((s) => ({
                value: s.id,
                label: `Lịch ${s.number} · ${formatResultInstant(s.scheduledAt)} · ${s.stadiumName ?? 'Chưa phân bổ sân'}`,
              })),
            ]}
            onChange={(id) => edit({ historicalScheduleRevisionId: id || null })}
          />
          <label className={css.check}>
            <input
              type="checkbox"
              checked={
                candidate.reconciliationRequested ??
                detail.scheduleBasis?.reconciliationRequested ??
                false
              }
              onChange={(e) => edit({ reconciliationRequested: e.target.checked })}
            />
            Đề nghị đối soát cam kết lịch sau bị ghi sai
          </label>
        </section>
        <ReportParticipants detail={detail} candidate={candidate} editable={editable} edit={edit} />
        <section className={css.grid} aria-label="Tỷ số và căn cứ biên bản">
          <label>
            Tỷ số chủ nhà
            <input
              aria-label="Tỷ số chủ nhà"
              type="number"
              min="0"
              value={candidate.enteredHomeScore ?? ''}
              onChange={(e) =>
                edit({ enteredHomeScore: e.target.value === '' ? null : Number(e.target.value) })
              }
            />
          </label>
          <label>
            Tỷ số đội khách
            <input
              aria-label="Tỷ số đội khách"
              type="number"
              min="0"
              value={candidate.enteredAwayScore ?? ''}
              onChange={(e) =>
                edit({ enteredAwayScore: e.target.value === '' ? null : Number(e.target.value) })
              }
            />
          </label>
          <p className={css.wide}>
            Tỷ số từ sự kiện đã lưu: {detail.derivedHomeScore} – {detail.derivedAwayScore}
          </p>
          <label>
            Họ tên trọng tài
            <input
              value={candidate.refereeName ?? ''}
              maxLength={200}
              onChange={(e) => edit({ refereeName: e.target.value })}
            />
          </label>
          <label>
            Tham chiếu biên bản gốc
            <input
              value={candidate.originalReportReference ?? ''}
              maxLength={500}
              onChange={(e) => edit({ originalReportReference: e.target.value })}
            />
          </label>
          <label className={`${css.check} ${css.wide}`}>
            <input
              type="checkbox"
              checked={candidate.signatureCrossChecked ?? false}
              onChange={(e) => edit({ signatureCrossChecked: e.target.checked })}
            />
            Đã đối chiếu chữ ký trên biên bản gốc
          </label>
        </section>
      </fieldset>
      {detail.signatureCheckedAt && (
        <p>
          Người đối chiếu:{' '}
          {detail.signatureChecker
            ? `${detail.signatureChecker.fullName} · ${detail.signatureChecker.personnelCode}`
            : 'Chưa tải được người đối chiếu'}{' '}
          · {formatResultInstant(detail.signatureCheckedAt)}
        </p>
      )}
      <div className={css.commandRow}>
        {detail.allowedActions.includes('SAVE') && (
          <button data-primary disabled={!editable || !snapshot.dirty} onClick={() => void save()}>
            Lưu bản nháp
          </button>
        )}
        {snapshot.locked && snapshot.error && (
          <button onClick={() => void save(true)}>Xác minh kết quả lưu</button>
        )}
        {snapshot.needsRefresh && !snapshot.locked && (
          <button
            onClick={() =>
              void (
                detail.baseOfficialReportVersionId
                  ? api.correctionDetail(detail.id)
                  : api.detail(detail.id)
              )
                .then((r) => {
                  if (store.getSnapshot().epoch === epoch) setComparison(r.data);
                })
                .catch((e) => {
                  if (isResultsReadLoss(e)) onAccessLost();
                  else setError('Chưa thể tải lại biên bản.');
                })
            }
          >
            So sánh với bản hiện tại
          </button>
        )}
      </div>
      <ReportSubmission
        detail={detail}
        guard={{ dirty: snapshot.dirty, locked: snapshot.locked || snapshot.needsRefresh }}
        onUpdated={onUpdated}
        onGuardChange={setWorkflowGuard}
        onAccessLost={onAccessLost}
      />
      <WorkspaceDialog
        open={!!comparison}
        title="Đã xem và hiện tại"
        footer={null}
        onCancel={() => setComparison(undefined)}
      >
        {comparison && (
          <>
            <p>Nội dung đang nhập được giữ lại cho đến khi bạn chọn dùng bản hiện tại.</p>
            <div className={css.tableScroll}>
              <table className={css.table} aria-label="Đã xem, đang nhập và hiện tại">
                <thead>
                  <tr>
                    <th>Thông tin</th>
                    <th>Đã xem</th>
                    <th>Đang nhập</th>
                    <th>Hiện tại</th>
                  </tr>
                </thead>
                <tbody>
                  {(
                    [
                      'refereeName',
                      'originalReportReference',
                      'enteredHomeScore',
                      'enteredAwayScore',
                      'actualKickoff',
                      'actualEnd',
                    ] as const
                  ).map((key) => (
                    <tr key={key}>
                      <td>
                        {
                          {
                            refereeName: 'Trọng tài',
                            originalReportReference: 'Biên bản gốc',
                            enteredHomeScore: 'Tỷ số chủ nhà',
                            enteredAwayScore: 'Tỷ số đội khách',
                            actualKickoff: 'Bắt đầu',
                            actualEnd: 'Kết thúc',
                          }[key]
                        }
                      </td>
                      <td>{comparisonValue(key, detail[key])}</td>
                      <td>{comparisonValue(key, candidate[key])}</td>
                      <td>{comparisonValue(key, comparison[key])}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p>
              Hiện tại: {reportStateLabels[comparison.state]}; {comparison.appearances?.length ?? 0}{' '}
              cầu thủ; {comparison.goals?.length ?? 0} bàn thắng; {comparison.cards?.length ?? 0}{' '}
              thẻ phạt.
            </p>
            <div className={css.actions}>
              <button onClick={() => setComparison(undefined)}>Giữ nội dung đang nhập</button>
              <button
                onClick={() => {
                  if (model.reload(comparison, epoch, true)) {
                    setSnapshot(model.snapshot());
                    onUpdated(comparison);
                    setComparison(undefined);
                    setError('');
                  }
                }}
              >
                Bỏ nội dung đang nhập và dùng bản hiện tại
              </button>
            </div>
          </>
        )}
      </WorkspaceDialog>
    </section>
  );
}
function draftTimeValue(value: string | null | undefined): string {
  return value && /^\d{4}-\d{2}-\d{2}T.*Z$/.test(value)
    ? utcInstantToHcmInput(value)
    : (value ?? '');
}
function comparisonValue(field: string, value: string | number | null | undefined): string {
  return field === 'actualKickoff' || field === 'actualEnd'
    ? formatResultInstant(typeof value === 'string' ? value : null)
    : String(value ?? '—');
}
