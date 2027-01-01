import { useState } from 'react';
import { formatDisplayDate, parseDisplayDate } from '../../shared/date-format';
import { DateOnlyPicker } from '../../shared/DatePickers';
import { command, title, type Item, type Version, type Command } from './ranking';
import css from '../results/Results.module.css';
import styles from './Reports.module.css';

type Props = {
  item: Item;
  editing?: Version;
  prior?: Version;
  name: (id: string) => string;
  save: (cmd: Command) => void;
  cancel?: () => void;
};
export function RankingDraft({ item, editing, prior, name, save, cancel }: Props) {
  const [order, setOrder] = useState<string[]>([]);
  const [date, setDate] = useState(
    editing?.content.playedOn ? formatDisplayDate(editing.content.playedOn) : '',
  );
  const [summary, setSummary] = useState(editing?.content.playoffSummary ?? '');
  const [reference, setReference] = useState(editing?.content.originalReference ?? '');
  const [reason, setReason] = useState(editing?.content.reason ?? '');
  const [finding, setFinding] = useState(editing?.content.applicabilityFinding ?? '');
  const [reuse, setReuse] = useState(editing?.content.evidenceMode === 'REUSE');
  const [error, setError] = useState('');
  const disposition = item.kind === 'DISPOSITION';
  const needsReason = editing ? !!editing.content.predecessorVersionId : !!item.caseId;
  const ids = item.scope.clubIds;
  function submit() {
    const playedOn = parseDisplayDate(date);
    if (!editing && !disposition && !reuse && order.length !== ids.length)
      return setError('Chọn đủ các đội theo thứ tự kết quả trận phân hạng.');
    if (needsReason && !reason.trim()) return setError('Nhập lý do đề xuất.');
    if (!disposition && !reuse && (!playedOn || !summary.trim() || !reference.trim()))
      return setError('Kiểm tra ngày thi đấu, kết quả và biên bản gốc.');
    if (reuse && !finding.trim())
      return setError('Nhập nhận định về khả năng áp dụng biên bản gốc.');
    setError('');
    const changes = {
      ...(needsReason && { reason }),
      ...(disposition
        ? {}
        : reuse
          ? { applicabilityFinding: finding }
          : { playedOn, playoffSummary: summary, originalReference: reference }),
    };
    if (editing) return save(command(editing, 'edit', changes));
    const body = {
      kind: item.kind,
      sourceKey: item.sourceKey,
      scope: item.scope,
      ...changes,
      ...(item.caseId && {
        caseId: item.caseId,
        expectedRevision: item.revision,
        predecessorVersionId: item.predecessorVersionId,
      }),
      ...(disposition
        ? {
            correctionVersionId: item.correctionVersionId,
            priorDecisionVersionId: item.priorDecisionVersionId,
          }
        : reuse && prior
          ? {
              evidenceMode: 'REUSE',
              orderedClubIds: prior.content.orderedClubIds,
              priorDecisionVersionId: prior.versionId,
              originalEvidenceVersionId: prior.content.originalEvidenceVersionId ?? prior.versionId,
            }
          : { evidenceMode: 'FRESH', orderedClubIds: order }),
    };
    save({ method: 'POST', path: '', requestKey: crypto.randomUUID(), body });
  }
  return (
    <form
      className={css.fieldset}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && event.target instanceof HTMLInputElement)
          event.preventDefault();
      }}
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className={css.heading}>
        <h3>
          {editing
            ? 'Chỉnh sửa bản nháp'
            : disposition
              ? 'Đề xuất không còn cần phân hạng'
              : item.caseId
                ? 'Đề xuất thứ tự thay thế'
                : 'Kết quả trận phân hạng'}
        </h3>
        <span className={css.badge}>{title(item.scope)}</span>
      </div>
      {disposition && (
        <p className={css.notice}>
          Sau điều chỉnh, nhóm {ids.map(name).join(', ')} không còn đồng hạng ở các vị trí này. Đề
          xuất chỉ kết thúc việc xem xét hồ sơ cũ.
        </p>
      )}
      {!editing && item.reusable && prior && (
        <label className={css.check}>
          <input
            type="checkbox"
            checked={reuse}
            onChange={(e) => {
              const next = e.target.checked;
              setReuse(next);
              if (!next && !parseDisplayDate(date)) setDate('');
            }}
          />
          Dùng lại biên bản gốc · {prior.content.originalReference}
        </label>
      )}
      {!editing && !disposition && !reuse && (
        <>
          <div className={css.heading}>
            <strong>
              Chọn lần lượt từ vị trí {item.scope.positions[0]} đến {item.scope.positions.at(-1)}
            </strong>
            <button
              type="button"
              disabled={!order.length}
              onClick={() => setOrder(order.slice(0, -1))}
            >
              Hoàn tác lựa chọn
            </button>
          </div>
          <div className={styles.clubs}>
            {ids.map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={order.includes(id)}
                disabled={order.includes(id)}
                onClick={() => setOrder([...order, id])}
              >
                {order.includes(id) ? item.scope.positions[order.indexOf(id)] + '. ' : ''}
                {name(id)}
              </button>
            ))}
          </div>
        </>
      )}
      {!disposition && !reuse && (
        <div className={css.grid}>
          <label>
            Ngày thi đấu
            <DateOnlyPicker
              label="Ngày thi đấu"
              initialDate={parseDisplayDate(date) || undefined}
              required
              onDateTextChange={setDate}
            />
          </label>
          <label>
            Biên bản gốc
            <input
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="Số hoặc tham chiếu biên bản"
            />
          </label>
          <label className={css.wide}>
            Tóm tắt kết quả
            <textarea value={summary} onChange={(e) => setSummary(e.target.value)} />
          </label>
        </div>
      )}
      {reuse && (
        <p>Thứ tự dùng lại · {(editing ?? prior)?.content.orderedClubIds?.map(name).join(' → ')}</p>
      )}
      {reuse && (
        <label>
          Nhận định áp dụng
          <textarea value={finding} onChange={(e) => setFinding(e.target.value)} />
        </label>
      )}
      {needsReason && (
        <label>
          Lý do đề xuất
          <textarea value={reason} onChange={(e) => setReason(e.target.value)} />
        </label>
      )}
      {error && (
        <div role="alert" className={css.error}>
          {error}
        </div>
      )}
      <div className={css.actions}>
        <button type="submit" data-primary>
          {editing ? 'Lưu bản nháp' : 'Tạo bản nháp'}
        </button>
        {cancel && (
          <button type="button" onClick={cancel}>
            Hủy
          </button>
        )}
      </div>
    </form>
  );
}
