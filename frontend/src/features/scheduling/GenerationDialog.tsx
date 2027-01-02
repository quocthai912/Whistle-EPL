import { useEffect, useRef, useState } from 'react';
import { useSession } from '../../shared/http/use-session';
import { HttpFailure } from '../../shared/http/client';
import { WorkspaceDialog } from '../accounts/WorkspaceDialog';
import { useDialogFeedback } from '../accounts/use-dialog-feedback';
import {
  schedulingChoices,
  scheduleStateLabels,
  type SchedulingClub,
  type ScheduleDetail,
  type ScheduleVersion,
} from './scheduling-model';
import css from './Scheduling.module.css';

export function GenerationDialog({
  seasonId,
  version,
  copy = false,
  onCancel,
  onCreated,
  onBusyChange,
  onReviewCurrent,
}: {
  seasonId: string;
  version?: ScheduleDetail;
  copy?: boolean;
  onCancel: () => void;
  onCreated: (id: string) => void;
  onBusyChange: (busy: boolean) => void;
  onReviewCurrent: (detail: ScheduleDetail) => void;
}) {
  const { client, session } = useSession();
  const [clubs, setClubs] = useState<SchedulingClub[]>();
  const [referenceAttempt, setReferenceAttempt] = useState(0);
  const [selected, setSelected] = useState<string[]>(
    version?.participationBasis.map((b) => b.clubId) ?? [],
  );
  const [reason, setReason] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [unknown, setUnknown] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [conflictCurrent, setConflictCurrent] = useState<ScheduleDetail>();
  const frozen = useRef<{ path: string; body: Record<string, unknown> } | undefined>(undefined);
  const locked = busy || unknown;
  const controlsLocked = locked || conflict;
  const canSubmit =
    !controlsLocked &&
    (copy
      ? !!reason.trim()
      : !!clubs &&
        selected.every((id) => clubs.some((club) => club.id === id)) &&
        selected.length >= 4 &&
        selected.length <= 20 &&
        selected.length % 2 === 0 &&
        (!version || (confirmed && !!reason.trim())));
  const form = useDialogFeedback(error);
  useEffect(() => {
    if (copy) return;
    let active = true;
    void schedulingChoices<SchedulingClub>(
      client,
      `/seasons/${seasonId}/schedule-references`,
      (data) => data as SchedulingClub[],
    )
      .then((items) => {
        if (active) setClubs(items);
      })
      .catch((e: unknown) => {
        if (active) setError(e instanceof Error ? e.message : 'Không thể tải câu lạc bộ.');
      });
    return () => {
      active = false;
    };
  }, [client, seasonId, copy, referenceAttempt]);
  async function generate() {
    if (busy) return;
    const intent = frozen.current ?? {
      path:
        version && !copy
          ? `/schedule-versions/${version.id}/regenerate`
          : `/seasons/${seasonId}/schedule-versions`,
      body: copy
        ? { predecessorVersionId: version!.id, replacementReason: reason.normalize('NFC').trim() }
        : version
          ? {
              expectedRevision: version.revision,
              selectedClubIds: [...selected],
              replacementConfirmed: true,
              reason: reason.normalize('NFC').trim(),
            }
          : { selectedClubIds: [...selected] },
    };
    setBusy(true);
    onBusyChange(true);
    setError(undefined);
    let remainsUnknown = unknown;
    try {
      const r = await client.request<{ id: string }>(intent.path, {
        method: 'POST',
        body: intent.body,
      });
      remainsUnknown = false;
      onCreated(r.data.id);
    } catch (e) {
      if (e instanceof HttpFailure && e.unknownOutcome) {
        frozen.current = intent;
        setUnknown(true);
        remainsUnknown = true;
      } else if (e instanceof HttpFailure && e.status === 409) {
        frozen.current = intent;
        // A known rollback of the retry cannot establish the original request's outcome.
        setUnknown(unknown);
        setConflict(!unknown);
        remainsUnknown = unknown;
      }
      setError(e instanceof Error ? e.message : 'Không thể sinh lịch.');
    } finally {
      setBusy(false);
      onBusyChange(remainsUnknown);
    }
  }
  async function compareConflict() {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      const versions = await client.request<ScheduleVersion[]>(
        `/seasons/${seasonId}/schedule-versions?page=1&pageSize=20`,
      );
      const currentId =
        versions.data[0]?.currentDraftVersionId ??
        versions.data[0]?.currentApprovedVersionId ??
        version?.id ??
        versions.data.at(-1)?.id;
      if (!currentId)
        throw new Error('Chưa thể xác định bản hiện tại. Có thể đóng để tải lại danh sách.');
      setConflictCurrent(
        (await client.request<ScheduleDetail>(`/schedule-versions/${currentId}`)).data,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không thể đối chiếu bản hiện tại.');
    } finally {
      setBusy(false);
    }
  }
  async function recover() {
    if (busy || !frozen.current) return;
    setBusy(true);
    setError(undefined);
    let resolved = false;
    try {
      const versions = await client.request<ScheduleVersion[]>(
        `/seasons/${seasonId}/schedule-versions?page=1&pageSize=20`,
      );
      const currentId = versions.data[0]?.currentDraftVersionId;
      if (!currentId)
        throw new Error('Chưa tìm thấy bản nháp phù hợp. Giữ nguyên yêu cầu và kiểm tra lại.');
      const current = (await client.request<ScheduleDetail>(`/schedule-versions/${currentId}`))
        .data;
      const expected = [
        ...(copy
          ? version!.participationBasis.map((b) => b.clubId)
          : (frozen.current.body.selectedClubIds as string[])),
      ].sort();
      const actual = current.participationBasis.map((b) => b.clubId).sort();
      if (
        current.preparedBy !== session?.account.id ||
        current.state !== 'DRAFT' ||
        JSON.stringify(expected) !== JSON.stringify(actual) ||
        (version &&
          (current.predecessorVersionId !== version.id ||
            current.replacementReason !==
              (copy ? frozen.current.body.replacementReason : frozen.current.body.reason)))
      )
        throw new Error(
          'Bản hiện tại không khớp yêu cầu đã gửi. Giữ nguyên nội dung để tiếp tục xác minh.',
        );
      resolved = true;
      onCreated(current.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không thể kiểm tra kết quả sinh lịch.');
    } finally {
      setBusy(false);
      onBusyChange(!resolved);
    }
  }
  return (
    <WorkspaceDialog
      className={css.dialog}
      open
      width={copy ? 640 : 860}
      title={
        copy
          ? `Tạo bản nháp từ phiên bản ${version!.versionNumber}`
          : version
            ? `Sinh lại lịch · Phiên bản ${version.versionNumber}`
            : 'Sinh lịch nháp'
      }
      footer={null}
      onCancel={locked ? undefined : onCancel}
      closable={!locked}
      keyboard={!locked}
      mask={{ closable: false }}
    >
      <form
        ref={form}
        onSubmit={(e) => {
          e.preventDefault();
          if (!controlsLocked) void generate();
        }}
      >
        {copy ? (
          <p>
            Sao chép đầy đủ cặp đấu, ngày giờ và sân từ phiên bản {version!.versionNumber}. Phiên
            bản trước được giữ nguyên.
          </p>
        ) : version ? (
          <p className={css.warning}>
            Toàn bộ ngày giờ và sân đã nhập sẽ được xóa ở bản nháp mới. Phiên bản{' '}
            {version.versionNumber} được giữ lại để xem lịch sử. Thay đổi chưa lưu chỉ bị bỏ khi
            sinh lại thành công.
          </p>
        ) : (
          <p>Chọn câu lạc bộ có hồ sơ tham dự đã duyệt.</p>
        )}
        {error && <p role="alert">{error}</p>}
        {!clubs && !copy && error && (
          <button
            type="button"
            disabled={locked}
            onClick={() => {
              setError(undefined);
              setReferenceAttempt((n) => n + 1);
            }}
          >
            Tải lại danh sách câu lạc bộ
          </button>
        )}
        {!copy && !clubs && !error && <p role="status">Đang tải câu lạc bộ…</p>}
        {unknown && (
          <section data-dialog-feedback className={css.recovery}>
            <p role="alert">Chưa xác định kết quả sinh lịch. Nội dung đã gửi được giữ nguyên.</p>
            <div className={css.recoveryActions}>
              <button type="button" disabled={busy} onClick={() => void recover()}>
                Kiểm tra kết quả sinh lịch
              </button>
              <button type="button" disabled={busy} onClick={() => void generate()}>
                Thử lại đúng nội dung
              </button>
            </div>
          </section>
        )}
        {conflict && (
          <section data-dialog-feedback className={css.recovery}>
            <p>Lệnh chưa được áp dụng. Xem bản hiện tại trước khi thực hiện yêu cầu khác.</p>
            <button type="button" disabled={busy} onClick={() => void compareConflict()}>
              Đối chiếu bản hiện tại
            </button>
            {conflictCurrent && (
              <>
                <h3>Bản hiện tại cần xem lại</h3>
                <p>
                  Bản bạn đang thao tác:{' '}
                  {version
                    ? `Phiên bản ${version.versionNumber} · ${scheduleStateLabels[version.state]}`
                    : 'Chưa có bản nháp'}
                  .
                </p>
                <p>
                  Hiện tại: Phiên bản {conflictCurrent.versionNumber} ·{' '}
                  {scheduleStateLabels[conflictCurrent.state]} · {conflictCurrent.totalFixtures}{' '}
                  trận.
                </p>
                {version && version.revision !== conflictCurrent.revision && (
                  <p>Nội dung lưu đã thay đổi so với bản bạn đang thao tác.</p>
                )}
                {conflictCurrent.sourceDriftFindings.map((f, i) => (
                  <p key={i}>{f.message}</p>
                ))}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onReviewCurrent(conflictCurrent)}
                >
                  Đóng để xem lại bản hiện tại
                </button>
              </>
            )}
          </section>
        )}
        {!copy && (
          <fieldset className={css.clubChoices} disabled={controlsLocked}>
            <legend>Câu lạc bộ · {selected.length} đã chọn</legend>
            {[
              ...(clubs ?? []),
              ...(version?.participationBasis
                .filter(
                  (b) => selected.includes(b.clubId) && !clubs?.some((c) => c.id === b.clubId),
                )
                .map((b) => ({ ...b.club, homeStadium: b.homeStadium })) ?? []),
            ].map((c) => (
              <label key={c.id}>
                <input
                  type="checkbox"
                  checked={selected.includes(c.id)}
                  onChange={(e) =>
                    setSelected((ids) =>
                      e.target.checked ? [...ids, c.id] : ids.filter((id) => id !== c.id),
                    )
                  }
                />
                {c.name}
                <small>
                  {c.code}
                  {c.homeStadium && ` · ${c.homeStadium.name}`}
                  {clubs &&
                    !clubs.some((current) => current.id === c.id) &&
                    ' · Không còn đủ điều kiện; hãy bỏ chọn'}
                </small>
              </label>
            ))}
          </fieldset>
        )}
        {version && (
          <>
            <label>
              {copy ? 'Lý do tạo bản nháp kế tiếp' : 'Lý do sinh lại lịch'}
              <textarea
                value={reason}
                maxLength={2000}
                required
                disabled={controlsLocked}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
            {!copy && (
              <label className={css.confirm}>
                <input
                  type="checkbox"
                  checked={confirmed}
                  disabled={controlsLocked}
                  onChange={(e) => setConfirmed(e.target.checked)}
                />
                <span>
                  Tôi xác nhận thay thế bản nháp và xóa toàn bộ phân bổ ngày giờ, sân đã nhập.
                </span>
              </label>
            )}
          </>
        )}
        <div>
          <button type="button" disabled={locked} onClick={onCancel}>
            {version && !copy ? 'Tiếp tục chỉnh sửa' : 'Hủy'}
          </button>
          <button type="submit" disabled={!canSubmit}>
            {copy ? 'Tạo bản nháp kế tiếp' : version ? 'Xác nhận sinh lại' : 'Xác nhận sinh lịch'}
          </button>
        </div>
      </form>
    </WorkspaceDialog>
  );
}
