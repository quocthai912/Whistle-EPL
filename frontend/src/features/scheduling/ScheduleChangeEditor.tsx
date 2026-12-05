import { useEffect, useRef, useState } from 'react';
import { useSession } from '../../shared/http/use-session';
import { HttpFailure } from '../../shared/http/client';
import { DateTimePicker } from '../../shared/DatePickers';
import { AdminSelect } from '../accounts/AdminSelect';
import { Pagination } from '../accounts/AdminLists';
import { isSchedulingReadLoss } from './scheduling-access';
import {
  formatScheduleInstant,
  hcmInputToUtcInstant,
  utcInstantToHcmInput,
  schedulingChoices,
  scheduleStateLabels,
  type NamedResource,
  type SchedulingGuard,
  type SchedulingSeason,
  type ScheduleHistoryEvent,
} from './scheduling-model';
import {
  itemInput,
  type ChangeDetail,
  type ChangeItem,
  type ChangeValidation,
  type ChangeSummary,
} from './schedule-change-model';
import { ScheduleChangeValidation } from './ScheduleChangeValidation';
import { completeChangeValidation } from './schedule-change-model';
import { ScheduleChangeReview } from './ScheduleChangeReview';
import { ScheduleChangeComparison } from './ScheduleChangeComparison';
import css from './Scheduling.module.css';

export function ScheduleChangeEditor({
  season,
  detail,
  initialItems,
  successor = false,
  onGuardChange,
  onAccessLost,
  onSaved,
  onCancel,
}: {
  season: SchedulingSeason;
  detail?: ChangeDetail;
  initialItems?: ChangeItem[];
  successor?: boolean;
  onGuardChange: (g: SchedulingGuard) => void;
  onAccessLost: () => void;
  onSaved: (d: ChangeDetail) => void;
  onCancel: () => void;
}) {
  const { client, session, epoch } = useSession();
  const version = detail?.version;
  const [validation, setValidation] = useState<ChangeValidation>();
  const [validating, setValidating] = useState(false);
  const [conflict, setConflict] = useState(false),
    [comparison, setComparison] = useState<ChangeDetail>();
  const [items, setItems] = useState(initialItems ?? version?.items ?? []),
    [reason, setReason] = useState(version?.reason ?? ''),
    [basis, setBasis] = useState(version?.supportingBasis ?? '');
  const [times, setTimes] = useState<Record<string, string>>({});
  const [venues, setVenues] = useState<NamedResource[]>(),
    [error, setError] = useState<string>();
  const [reviewGuard, setReviewGuard] = useState<SchedulingGuard>({ dirty: false, locked: false });
  const [dirty, setDirty] = useState(!!initialItems),
    [busy, setBusy] = useState(false),
    [page, setPage] = useState(1);
  const [unknown, setUnknown] = useState(false),
    [savedTarget, setSavedTarget] = useState<string>();
  const inFlight = useRef(false);
  const frozen = useRef<{ path: string; body: Record<string, unknown> } | undefined>(undefined);
  const origin = useRef<{ epoch: number; accountId: string; cases: Set<string> } | undefined>(
    undefined,
  );
  const editable =
    season.state === 'OPEN' && (!detail || successor || !!version?.capabilities.canEdit);
  useEffect(() => {
    onGuardChange({
      dirty: dirty || reviewGuard.dirty,
      locked: busy || unknown || !!savedTarget || reviewGuard.locked,
    });
  }, [dirty, busy, unknown, savedTarget, reviewGuard, onGuardChange]);
  useEffect(() => {
    if (!editable) return;
    let active = true;
    void schedulingChoices<NamedResource>(
      client,
      '/stadiums',
      (d) => (d as { items: NamedResource[] }).items,
    )
      .then((v) => {
        if (active) setVenues(v);
      })
      .catch((e: unknown) => {
        if (active) setError(e instanceof Error ? e.message : 'Không thể tải sân.');
      });
    return () => {
      active = false;
    };
  }, [client, editable]);
  async function readSaved(id: string) {
    let next: ChangeDetail;
    try {
      next = (await client.request<ChangeDetail>(`/schedule-adjustment-requests/${id}`)).data;
    } catch (e) {
      if (isSchedulingReadLoss(e)) onAccessLost();
      throw e;
    }
    if (next.id !== id || next.seasonId !== season.id)
      throw new Error('Nội dung đề nghị không khớp.');
    setDirty(false);
    onGuardChange({ dirty: false, locked: false });
    onSaved(next);
  }
  async function validateSaved() {
    if (!detail || !version || inFlight.current) return;
    inFlight.current = true;
    setValidating(true);
    setError(undefined);
    try {
      const data = (
        await client.request<ChangeValidation>(
          `/schedule-adjustment-requests/${detail.id}/validate`,
          { method: 'POST', body: { versionId: version.id, expectedRevision: version.revision } },
        )
      ).data;
      if (!completeChangeValidation(data, version))
        throw new Error('Kết quả kiểm tra không bao phủ đúng toàn bộ bản đã lưu.');
      setValidation(data);
      if (data.currentBasisDigest !== version.currentBasisDigest) setConflict(true);
    } catch (e) {
      if (isSchedulingReadLoss(e)) onAccessLost();
      else setError(e instanceof Error ? e.message : 'Không thể kiểm tra.');
    } finally {
      inFlight.current = false;
      setValidating(false);
    }
  }
  function locate(itemId: string) {
    const index = items.findIndex((i) => i.id === itemId);
    if (index < 0) return;
    setPage(Math.floor(index / 20) + 1);
    window.setTimeout(() => {
      const row = document.getElementById(`change-item-${itemId}`);
      row?.focus();
      row?.scrollIntoView?.({ block: 'center' });
    }, 0);
  }
  async function save() {
    if (inFlight.current || !editable) return;
    if (!frozen.current) {
      const next = items.map((i) => ({
        ...i,
        proposedAt:
          times[i.matchId] === undefined ? i.proposedAt : hcmInputToUtcInstant(times[i.matchId]),
      }));
      if (
        !reason.trim() ||
        [...reason.normalize('NFC').trim()].length > 2000 ||
        [...basis.normalize('NFC').trim()].length > 2000 ||
        next.some((i) => !i.proposedAt || !i.proposedStadiumId)
      ) {
        setError('Nhập lý do (tối đa 2000 ký tự), giờ và sân cho đủ mọi trận.');
        return;
      }
      frozen.current = {
        path: successor
          ? `/schedule-adjustment-requests/${detail!.id}/versions`
          : detail
            ? `/schedule-adjustment-requests/${detail.id}/draft`
            : `/seasons/${season.id}/schedule-adjustment-requests`,
        body: {
          action: 'ALLOCATE',
          reason: reason.normalize('NFC').trim(),
          supportingBasis: basis.normalize('NFC').trim() || null,
          items: next.map(itemInput),
          ...(version
            ? {
                ...(successor ? { predecessorVersionId: version.id } : { versionId: version.id }),
                expectedRevision: version.revision,
              }
            : {}),
        },
      };
    }
    inFlight.current = true;
    setBusy(true);
    setError(undefined);
    try {
      if (!origin.current) {
        const cases = detail
          ? []
          : await schedulingChoices<ChangeSummary>(
              client,
              `/seasons/${season.id}/schedule-adjustment-requests`,
              (d) => d as ChangeSummary[],
            );
        origin.current = {
          epoch,
          accountId: session!.account.id,
          cases: new Set(cases.map((c) => c.id)),
        };
      }
      const r = await client.request<{ id: string; revision: string }>(frozen.current.path, {
        method: detail && !successor ? 'PATCH' : 'POST',
        body: frozen.current.body,
      });
      setUnknown(false);
      setSavedTarget(r.data.id);
      await readSaved(r.data.id);
    } catch (e) {
      if (e instanceof HttpFailure && e.status === 401) return;
      if (isSchedulingReadLoss(e) && savedTarget) {
        onAccessLost();
        return;
      }
      setUnknown(e instanceof HttpFailure && e.unknownOutcome);
      setError(e instanceof Error ? e.message : 'Không thể lưu đề nghị.');
      if (e instanceof HttpFailure && e.status === 409) setConflict(true);
      if (!(e instanceof HttpFailure && e.unknownOutcome)) frozen.current = undefined;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  async function reconcileSave() {
    if (
      inFlight.current ||
      !frozen.current ||
      origin.current?.epoch !== epoch ||
      origin.current.accountId !== session?.account.id
    )
      return;
    inFlight.current = true;
    setBusy(true);
    setError(undefined);
    try {
      const ids = detail
        ? [detail.id]
        : (
            await schedulingChoices<ChangeSummary>(
              client,
              `/seasons/${season.id}/schedule-adjustment-requests`,
              (d) => d as ChangeSummary[],
            )
          )
            .filter((c) => !origin.current!.cases.has(c.id))
            .map((c) => c.id);
      const found: ChangeDetail[] = [];
      const input = frozen.current.body;
      const history =
        detail && !successor
          ? await schedulingChoices<ScheduleHistoryEvent>(
              client,
              `/schedule-adjustment-requests/${detail.id}/history`,
              (d) => d as ScheduleHistoryEvent[],
            )
          : [];
      for (const id of ids) {
        const candidate = (
          await client.request<ChangeDetail>(`/schedule-adjustment-requests/${id}`)
        ).data;
        if (candidate.id !== id || candidate.seasonId !== season.id)
          throw new Error('Nội dung đề nghị không khớp.');
        if (
          candidate.versions.some(
            (v) =>
              (successor
                ? v.id !== version!.id &&
                  v.predecessorVersionId === version!.id &&
                  v.versionNumber === version!.versionNumber + 1 &&
                  v.preparedBy === origin.current!.accountId
                : version
                  ? v.id === version.id &&
                    BigInt(v.revision) > BigInt(version.revision) &&
                    history.some(
                      (e) =>
                        e.objectId === detail!.id &&
                        e.actorId === origin.current!.accountId &&
                        e.actionCode === 'SCHEDULE_CHANGE_EDITED' &&
                        e.outcome === 'SUCCESS' &&
                        e.before?.revision === version.revision &&
                        e.after?.versionId === version.id &&
                        e.after?.revision === String(BigInt(version.revision) + 1n),
                    )
                  : v.preparedBy === origin.current!.accountId) &&
              v.reason === input.reason &&
              (v.supportingBasis ?? '') === (input.supportingBasis ?? '') &&
              v.action === input.action &&
              v.items.length === (input.items as ChangeItem[]).length &&
              (input.items as ChangeItem[]).every((i) =>
                v.items.some((saved) => JSON.stringify(itemInput(saved)) === JSON.stringify(i)),
              ),
          )
        )
          found.push(candidate);
      }
      if (found.length !== 1)
        throw new Error(
          'Chưa đối chiếu được duy nhất bản đã gửi. Giữ nguyên nội dung và kiểm tra lại.',
        );
      setUnknown(false);
      setDirty(false);
      onGuardChange({ dirty: false, locked: false });
      onSaved(found[0]);
    } catch (e) {
      if (isSchedulingReadLoss(e)) onAccessLost();
      else setError(e instanceof Error ? e.message : 'Không thể đối chiếu.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  return (
    <section className={css.canvas} aria-label="Soạn đề nghị điều chỉnh">
      <header className={css.canvasHeading}>
        <div>
          <h2>
            {version
              ? `${scheduleStateLabels[version.state]} · Phiên bản ${version.versionNumber}`
              : 'Đề nghị điều chỉnh mới'}
          </h2>
          <p>
            {items.length} trận cùng mùa giải · {dirty ? 'Có thay đổi chưa lưu' : 'Nội dung đã lưu'}
          </p>
        </div>
      </header>
      <div className={css.editorBody}>
        {!!detail?.competingMatchIds?.length && (
          <p className={css.warning}>
            Có đề nghị khác đang chờ duyệt cùng chọn {detail.competingMatchIds.length} trận. Lịch
            chính thức vẫn có hiệu lực cho đến khi được duyệt.
          </p>
        )}
        {successor && (
          <p className={css.warning}>
            Bản nháp kế tiếp dùng lịch hiện tại của toàn bộ nhóm trận. Phiên bản đã nộp trước đó
            được giữ nguyên.
          </p>
        )}
        {version?.preparedByPerson && (
          <p>
            {version.preparedByPerson.fullName} · {version.preparedByPerson.personnelCode}
          </p>
        )}
        {version && (
          <dl className={css.changeFacts}>
            <div>
              <dt>Người tham gia chỉnh sửa</dt>
              <dd>
                {version.contributors?.map((p) => p.fullName).join(', ') ||
                  'Chưa tải được thông tin người chỉnh sửa'}
              </dd>
            </div>
            {version.submittedAt && (
              <div>
                <dt>Nộp ngày</dt>
                <dd>{formatScheduleInstant(version.submittedAt)}</dd>
              </div>
            )}
            {version.decidedAt && (
              <div>
                <dt>Quyết định ngày</dt>
                <dd>{formatScheduleInstant(version.decidedAt)}</dd>
              </div>
            )}
            {version.decisionReason && (
              <div>
                <dt>Lý do quyết định</dt>
                <dd>{version.decisionReason}</dd>
              </div>
            )}
          </dl>
        )}
        {editable ? (
          <>
            <label className={css.changeField}>
              Lý do điều chỉnh
              <textarea
                value={reason}
                disabled={!editable || busy || unknown || !!savedTarget}
                onChange={(e) => {
                  setReason(e.target.value);
                  setDirty(true);
                }}
              />
            </label>
            <label className={css.changeField}>
              Căn cứ đề nghị (không bắt buộc)
              <textarea
                value={basis}
                disabled={!editable || busy || unknown || !!savedTarget}
                onChange={(e) => {
                  setBasis(e.target.value);
                  setDirty(true);
                }}
              />
            </label>
          </>
        ) : (
          <>
            <p>
              <strong>Lý do điều chỉnh:</strong> {reason}
            </p>
            {basis && <p>Căn cứ đề nghị: {basis}</p>}
          </>
        )}
        <p className={css.zone}>Giờ Việt Nam (Asia/Ho_Chi_Minh)</p>
        <div className={css.tableScroll}>
          <table className={css.changeComparison} aria-label="Toàn bộ nhóm điều chỉnh">
            <thead>
              <tr>
                <th>Trận đấu</th>
                <th>Hiện tại / đã xem</th>
                <th>{editable ? 'Đề xuất đang chỉnh sửa' : 'Đề xuất đã lưu'}</th>
              </tr>
            </thead>
            <tbody>
              {items.slice((page - 1) * 20, page * 20).map((i) => (
                <tr key={i.matchId} id={`change-item-${i.id}`} tabIndex={-1}>
                  <td>{i.label}</td>
                  <td>
                    <p>{formatScheduleInstant(i.before.scheduledAt)}</p>
                    <p>
                      {i.before.snapshot.stadium
                        ? `${i.before.snapshot.stadium.code} · ${i.before.snapshot.stadium.name}`
                        : 'Chưa phân bổ sân'}
                    </p>
                  </td>
                  <td>
                    {editable ? (
                      <div className={css.changeSection}>
                        <DateTimePicker
                          label={`Giờ đề xuất · ${i.label}`}
                          value={times[i.matchId] ?? utcInstantToHcmInput(i.proposedAt)}
                          disabled={busy || unknown || !!savedTarget}
                          onChange={(v) => {
                            setTimes((old) => ({ ...old, [i.matchId]: v }));
                            setDirty(true);
                          }}
                        />
                        <AdminSelect
                          label={`Sân đề xuất · ${i.label}`}
                          value={i.proposedStadiumId ?? ''}
                          disabled={!venues || busy || unknown || !!savedTarget}
                          options={Array.from(
                            new Map(
                              [
                                ...(venues ?? []),
                                ...(i.proposedStadium ? [i.proposedStadium] : []),
                              ].map((s) => [s.id, s]),
                            ).values(),
                          ).map((s) => ({ value: s.id, label: `${s.code} · ${s.name}` }))}
                          onChange={(v) => {
                            setItems((old) =>
                              old.map((item) =>
                                item.matchId === i.matchId
                                  ? { ...item, proposedStadiumId: v }
                                  : item,
                              ),
                            );
                            setDirty(true);
                          }}
                        />
                      </div>
                    ) : (
                      <>
                        <p>{formatScheduleInstant(i.proposedAt)}</p>
                        <p>
                          {i.proposedStadium
                            ? `${i.proposedStadium.code} · ${i.proposedStadium.name}`
                            : 'Chưa tải được tên sân'}
                        </p>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {items.length > 20 && (
          <Pagination
            data={{
              items: items.slice((page - 1) * 20, page * 20),
              page,
              pageSize: 20,
              total: items.length,
            }}
            change={setPage}
          />
        )}
        {detail && (
          <button
            disabled={busy || validating || unknown || !!savedTarget || reviewGuard.locked}
            onClick={() => void validateSaved()}
          >
            Kiểm tra toàn bộ bản đã lưu
          </button>
        )}
        {validation && (
          <>
            {validation.currentBasisDigest !== version?.currentBasisDigest && (
              <p role="alert">
                Cơ sở hiện tại đã thay đổi. Tải lại và xem xét trước khi quyết định.
              </p>
            )}
            {dirty && (
              <p className={css.warning}>
                Kết quả bên dưới thuộc bản đã lưu, chưa bao gồm thay đổi chưa lưu.
              </p>
            )}
            <ScheduleChangeValidation result={validation} onLocate={locate} />
          </>
        )}
        {error && (
          <p role="alert" className={css.error}>
            {error}
          </p>
        )}
        {conflict && detail && (
          <section className={css.recovery}>
            <h3>Căn cứ hiện tại đã thay đổi</h3>
            <button
              disabled={busy}
              onClick={() =>
                void client
                  .request<ChangeDetail>(`/schedule-adjustment-requests/${detail.id}`)
                  .then((r) => {
                    if (r.data.id !== detail.id || r.data.seasonId !== detail.seasonId)
                      throw new Error('Nội dung đề nghị không khớp.');
                    setComparison(r.data);
                  })
                  .catch((e) => {
                    if (isSchedulingReadLoss(e)) onAccessLost();
                    else setError(e instanceof Error ? e.message : 'Không thể tải lại.');
                  })
              }
            >
              Tải lại để xem xét
            </button>
            {comparison && (
              <>
                <ScheduleChangeComparison reviewed={detail} current={comparison} />
                <button
                  onClick={() => {
                    setDirty(false);
                    onGuardChange({ dirty: false, locked: false });
                    onSaved(comparison);
                  }}
                >
                  Dùng bản hiện tại để xem xét
                </button>
              </>
            )}
          </section>
        )}
        {unknown && (
          <div className={css.recovery}>
            <h3>Chưa xác định được kết quả lưu</h3>
            <button disabled={busy} onClick={() => void reconcileSave()}>
              Đối chiếu bản đã gửi
            </button>
            <p>
              Giữ nguyên nội dung. Đối chiếu danh sách đề nghị trước khi tiếp tục; không tạo lại đề
              nghị mới.
            </p>
          </div>
        )}
        {savedTarget && (
          <button
            disabled={busy}
            onClick={() =>
              void readSaved(savedTarget).catch((e) => {
                if (isSchedulingReadLoss(e)) onAccessLost();
                else setError(e instanceof Error ? e.message : 'Không thể tải lại.');
              })
            }
          >
            Tải lại bản đã lưu
          </button>
        )}
      </div>
      {editable && (
        <footer className={css.commandRow}>
          <button disabled={busy || unknown || !!savedTarget} onClick={onCancel}>
            Hủy chỉnh sửa
          </button>
          <button
            data-primary
            disabled={!dirty || busy || unknown || !!savedTarget || conflict}
            onClick={() => void save()}
          >
            Lưu bản nháp
          </button>
        </footer>
      )}
      {detail && !successor && (
        <ScheduleChangeReview
          detail={detail}
          seasonName={season.name}
          editorGuard={{ dirty, locked: busy || unknown || !!savedTarget }}
          onGuardChange={setReviewGuard}
          onAccessLost={onAccessLost}
          onUpdated={onSaved}
        />
      )}
    </section>
  );
}
