import { useEffect, useRef, useState } from 'react';
import { useSession } from '../../shared/http/use-session';
import { HttpFailure } from '../../shared/http/client';
import { DateTimePicker } from '../../shared/DatePickers';
import { AdminSelect } from '../accounts/AdminSelect';
import { Pagination } from '../accounts/AdminLists';
import { isSchedulingReadLoss } from './scheduling-access';
import {
  formatOperationalTimestamp,
  formatScheduleInstant,
  hcmInputToUtcInstant,
  utcInstantToHcmInput,
  schedulingChoices,
  scheduleStateLabels,
  type SchedulingGuard,
  type SchedulingSeason,
  type ScheduleHistoryEvent,
} from './scheduling-model';
import {
  changeActionLabel,
  completeChangeValidation,
  isPostponedAllocation,
  itemInputFor,
  postponedSlotLines,
  savedContentDigest,
  stadiumDisplayName,
  type ChangeAction,
  type ChangeDetail,
  type ChangeItem,
  type ChangeValidation,
  type ChangeSummary,
  type ChangeVersion,
  type StadiumOption,
} from './schedule-change-model';
import { ScheduleChangeValidation } from './ScheduleChangeValidation';
import { ScheduleChangeReview } from './ScheduleChangeReview';
import { ScheduleChangeComparison } from './ScheduleChangeComparison';
import { ScheduleHistory } from './ScheduleHistory';
import css from './Scheduling.module.css';

type FrozenSave = {
  path: string;
  method: 'POST' | 'PATCH';
  key: string;
  body: {
    action: ChangeAction;
    reason: string;
    supportingBasis: string | null;
    items: ReturnType<typeof itemInputFor>[];
    versionId?: string;
    predecessorVersionId?: string;
    expectedRevision?: string;
  };
  contentDigest: string;
  snapshotItems: ChangeItem[];
};
type SavedTarget = {
  id: string;
  versionId?: string;
  revision: string;
  committed: ChangeDetail;
};
type LaterEdits = {
  committed: ChangeDetail;
  current: ChangeDetail;
};

function matchesVersionContent(v: ChangeVersion, f: FrozenSave) {
  return (
    v.action === f.body.action &&
    v.reason === f.body.reason &&
    (v.supportingBasis ?? null) === (f.body.supportingBasis ?? null) &&
    v.items.length === f.body.items.length &&
    f.body.items.every((i) =>
      v.items.some((saved) => JSON.stringify(itemInputFor(saved, v.action)) === JSON.stringify(i)),
    )
  );
}

export function ScheduleChangeEditor({
  season,
  detail,
  initialAction = 'ALLOCATE',
  initialItems,
  successor = false,
  onGuardChange,
  onAccessLost,
  onSaved,
  onCancel,
}: {
  season: SchedulingSeason;
  detail?: ChangeDetail;
  initialAction?: ChangeAction;
  initialItems?: ChangeItem[];
  successor?: boolean;
  onGuardChange: (g: SchedulingGuard) => void;
  onAccessLost: () => void;
  onSaved: (d: ChangeDetail) => void;
  onCancel: () => void;
}) {
  const { client, session, epoch } = useSession();
  const version = detail?.version;
  const action = version?.action ?? initialAction;
  const isPostpone = action === 'POSTPONE';
  const [validation, setValidation] = useState<ChangeValidation>();
  const [validating, setValidating] = useState(false);
  const [conflict, setConflict] = useState(false),
    [comparison, setComparison] = useState<ChangeDetail>();
  const [items, setItems] = useState(initialItems ?? version?.items ?? []),
    [reason, setReason] = useState(version?.reason ?? ''),
    [basis, setBasis] = useState(version?.supportingBasis ?? '');
  const [times, setTimes] = useState<Record<string, string>>({});
  const [tab, setTab] = useState<'content' | 'history'>('content');
  const [venues, setVenues] = useState<StadiumOption[]>(),
    [error, setError] = useState<string>();
  const [reviewGuard, setReviewGuard] = useState<SchedulingGuard>({ dirty: false, locked: false });
  const [dirty, setDirty] = useState(!!initialItems),
    [busy, setBusy] = useState(false),
    [page, setPage] = useState(1);
  const [unknown, setUnknown] = useState(false),
    [savedTarget, setSavedTarget] = useState<SavedTarget>(),
    [laterEdits, setLaterEdits] = useState<LaterEdits>();
  const inFlight = useRef(false);
  const reloadSeq = useRef(0);
  const frozen = useRef<FrozenSave | undefined>(undefined);
  const origin = useRef<{ epoch: number; accountId: string; cases: Set<string> } | undefined>(
    undefined,
  );
  const editable =
    season.state === 'OPEN' && (!detail || successor || !!version?.capabilities.canEdit);
  const formDisabled = !editable || busy || unknown || !!savedTarget || !!laterEdits;
  useEffect(() => {
    onGuardChange({
      dirty: dirty || reviewGuard.dirty,
      locked: busy || unknown || !!savedTarget || reviewGuard.locked,
    });
  }, [dirty, busy, unknown, savedTarget, reviewGuard, onGuardChange]);
  useEffect(() => {
    if (!editable || isPostpone) return;
    let active = true;
    void schedulingChoices<StadiumOption>(
      client,
      '/stadiums',
      (d) => (d as { items: StadiumOption[] }).items,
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
  }, [client, editable, isPostpone]);
  function buildCommittedDetail(
    caseId: string,
    versionId: string,
    versionNumber: number,
    committedRevision: string,
    f: FrozenSave,
  ): ChangeDetail {
    const venueById = new Map(
      [
        ...(venues ?? []),
        ...f.snapshotItems.flatMap((i) => (i.proposedStadium ? [i.proposedStadium] : [])),
      ].map((s) => [s.id, s]),
    );
    const committedItems: ChangeItem[] = f.snapshotItems.map((i) => ({
      ...i,
      proposedStadium: i.proposedStadiumId
        ? (venueById.get(i.proposedStadiumId) ?? i.proposedStadium ?? null)
        : null,
    }));
    const committedVersion: ChangeVersion = {
      ...(version ?? {
        preparedBy: origin.current?.accountId ?? session?.account.id ?? '',
        editorIds: [],
        predecessorVersionId: null,
        submittedAt: null,
        decidedAt: null,
        decisionReason: null,
        noPlayEvidence: [],
        reviewedContentDigest: f.contentDigest,
        currentBasisDigest: '',
        capabilities: { canEdit: true, canSubmit: true, canWithdraw: false, canApprove: false },
      }),
      id: versionId,
      revision: committedRevision,
      versionNumber,
      state: 'DRAFT',
      action: f.body.action,
      reason: f.body.reason,
      supportingBasis: f.body.supportingBasis,
      items: committedItems,
    };
    return {
      id: caseId,
      seasonId: season.id,
      revision: committedRevision,
      currentDraftVersionId: versionId,
      currentAcceptedVersionId: null,
      versions: [committedVersion],
      version: committedVersion,
    };
  }
  async function readSaved(target: SavedTarget) {
    const seq = ++reloadSeq.current;
    let next: ChangeDetail;
    try {
      next = (await client.request<ChangeDetail>(`/schedule-adjustment-requests/${target.id}`))
        .data;
    } catch (e) {
      if (seq !== reloadSeq.current) return;
      if (isSchedulingReadLoss(e)) onAccessLost();
      throw e;
    }
    if (seq !== reloadSeq.current) return;
    if (next.id !== target.id || next.seasonId !== season.id)
      throw new Error('Nội dung đề nghị không khớp.');
    const savedVersion =
      (target.versionId ? next.versions.find((v) => v.id === target.versionId) : undefined) ??
      next.version;
    if (!savedVersion || BigInt(savedVersion.revision) < BigInt(target.revision))
      throw new Error('Dữ liệu đọc lại chưa phản ánh bản đã lưu. Vui lòng tải lại.');
    if (BigInt(savedVersion.revision) > BigInt(target.revision) || savedVersion.state !== 'DRAFT') {
      setSavedTarget(undefined);
      setDirty(false);
      onGuardChange({ dirty: reviewGuard.dirty, locked: reviewGuard.locked });
      setLaterEdits({
        committed: target.committed,
        current: { ...next, version: savedVersion },
      });
      return;
    }
    setSavedTarget(undefined);
    setLaterEdits(undefined);
    setDirty(false);
    onGuardChange({ dirty: false, locked: false });
    onSaved(next);
  }
  async function retryReadSaved() {
    if (inFlight.current || !savedTarget) return;
    inFlight.current = true;
    setBusy(true);
    setError(undefined);
    try {
      await readSaved(savedTarget);
    } catch (e) {
      if (!isSchedulingReadLoss(e)) setError(e instanceof Error ? e.message : 'Không thể tải lại.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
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
    if (
      frozen.current &&
      (origin.current?.epoch !== epoch || origin.current?.accountId !== session?.account.id)
    )
      return;
    const retryingUnknown = unknown && !!frozen.current;
    if (!frozen.current) {
      const next = items.map((i) => ({
        ...i,
        proposedAt: isPostpone
          ? null
          : times[i.matchId] === undefined
            ? i.proposedAt
            : hcmInputToUtcInstant(times[i.matchId]),
        ...(isPostpone ? { proposedStadiumId: null, proposedStadium: null } : {}),
      }));
      if (
        !reason.trim() ||
        [...reason.normalize('NFC').trim()].length > 2000 ||
        [...basis.normalize('NFC').trim()].length > 2000 ||
        (!isPostpone && next.some((i) => !i.proposedAt || !i.proposedStadiumId))
      ) {
        setError(
          isPostpone
            ? 'Nhập lý do hoãn trận (tối đa 2000 ký tự).'
            : 'Nhập lý do (tối đa 2000 ký tự), giờ và sân cho đủ mọi trận.',
        );
        return;
      }
      const normalizedReason = reason.normalize('NFC').trim();
      const normalizedBasis = basis.normalize('NFC').trim() || null;
      const normalizedItems = next.map((i) => itemInputFor(i, action));
      frozen.current = {
        path: successor
          ? `/schedule-adjustment-requests/${detail!.id}/versions`
          : detail
            ? `/schedule-adjustment-requests/${detail.id}/draft`
            : `/seasons/${season.id}/schedule-adjustment-requests`,
        method: detail && !successor ? 'PATCH' : 'POST',
        key: crypto.randomUUID(),
        body: {
          action,
          reason: normalizedReason,
          supportingBasis: normalizedBasis,
          items: normalizedItems,
          ...(version
            ? {
                ...(successor ? { predecessorVersionId: version.id } : { versionId: version.id }),
                expectedRevision: version.revision,
              }
            : {}),
        },
        contentDigest: savedContentDigest({
          action,
          reason: normalizedReason,
          supportingBasis: normalizedBasis,
          items: normalizedItems,
        }),
        snapshotItems: next,
      };
    }
    inFlight.current = true;
    setBusy(true);
    setError(undefined);
    let target: SavedTarget | undefined;
    let writeStarted = false;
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
      writeStarted = true;
      const r = await client.request<{ id: string; revision: string; relatedId?: string }>(
        frozen.current.path,
        {
          method: frozen.current.method,
          requestKey: frozen.current.key,
          body: frozen.current.body,
        },
      );
      const committedVersionId = r.data.relatedId ?? version?.id ?? r.data.id;
      const committedVersionNumber = successor
        ? version!.versionNumber + 1
        : version
          ? version.versionNumber
          : 1;
      target = {
        id: r.data.id,
        versionId: r.data.relatedId ?? version?.id,
        revision: r.data.revision,
        committed: buildCommittedDetail(
          r.data.id,
          committedVersionId,
          committedVersionNumber,
          r.data.revision,
          frozen.current,
        ),
      };
      setUnknown(false);
      frozen.current = undefined;
      setSavedTarget(target);
      await readSaved(target);
    } catch (e) {
      if (e instanceof HttpFailure && e.status === 401) return;
      if (!writeStarted || target) {
        if (isSchedulingReadLoss(e)) {
          onAccessLost();
          return;
        }
        if (target) {
          setError(e instanceof Error ? e.message : 'Không thể tải lại bản đã lưu.');
          return;
        }
      }
      if (e instanceof HttpFailure && e.unknownOutcome) {
        setUnknown(true);
        setError(e.message);
        return;
      }
      if (
        retryingUnknown &&
        (!(e instanceof HttpFailure) ||
          (e.status !== 400 &&
            !(
              e.status === 409 &&
              ['BASIS_CHANGED', 'REVISION_CONFLICT', 'STATE_CONFLICT'].includes(e.code)
            )))
      ) {
        setUnknown(true);
        setError(e instanceof Error ? e.message : 'Không thể xác minh kết quả lưu.');
        return;
      }
      setUnknown(false);
      frozen.current = undefined;
      setError(e instanceof Error ? e.message : 'Không thể lưu đề nghị.');
      if (e instanceof HttpFailure && e.status === 409) setConflict(true);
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
    const frozenSave = frozen.current;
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
      const matches: {
        candidate: ChangeDetail;
        currentVersion: ChangeVersion;
        committedRevision: string;
      }[] = [];
      const expectedKey = frozenSave.key.toLowerCase();
      for (const id of ids) {
        const history = await schedulingChoices<ScheduleHistoryEvent>(
          client,
          `/schedule-adjustment-requests/${id}/history`,
          (d) => d as ScheduleHistoryEvent[],
        );
        if (detail && !successor && version) {
          const targetRev = String(BigInt(version.revision) + 1n);
          const committedEvent = history.find(
            (e) =>
              e.objectId === detail.id &&
              e.actorId === origin.current!.accountId &&
              e.actionCode === 'SCHEDULE_CHANGE_EDITED' &&
              e.outcome === 'SUCCESS' &&
              (!e.before?.versionId || e.before.versionId === version.id) &&
              e.before?.revision === version.revision &&
              e.after?.versionId === version.id &&
              e.after?.revision === targetRev &&
              (typeof e.after?.commandKey !== 'string' ||
                e.after.commandKey.toLowerCase() === expectedKey),
          );
          if (!committedEvent) continue;
          const hasDigest = typeof committedEvent.after?.contentDigest === 'string';
          if (
            hasDigest &&
            (committedEvent.after!.contentDigest !== frozenSave.contentDigest ||
              committedEvent.after!.reason !== frozenSave.body.reason ||
              (committedEvent.after!.supportingBasis ?? null) !==
                (frozenSave.body.supportingBasis ?? null))
          )
            continue;
          const candidate = (
            await client.request<ChangeDetail>(`/schedule-adjustment-requests/${id}`)
          ).data;
          if (candidate.id !== id || candidate.seasonId !== season.id)
            throw new Error('Nội dung đề nghị không khớp.');
          const currentVersion = candidate.versions.find((v) => v.id === version.id);
          if (!currentVersion || BigInt(currentVersion.revision) < BigInt(targetRev))
            throw new Error(
              'Dữ liệu đọc lại chưa phản ánh lần lưu đã xác nhận. Giữ nguyên nội dung và đối chiếu lại.',
            );
          if (
            !hasDigest &&
            (currentVersion.revision !== targetRev ||
              !matchesVersionContent(currentVersion, frozenSave))
          )
            continue;
          matches.push({ candidate, currentVersion, committedRevision: targetRev });
        } else if (detail && successor && version) {
          const copyEvents = history.filter(
            (e) =>
              e.objectId === detail.id &&
              e.actorId === origin.current!.accountId &&
              e.actionCode === 'SCHEDULE_CHANGE_COPIED' &&
              e.outcome === 'SUCCESS' &&
              typeof e.after?.versionId === 'string' &&
              e.after.versionId !== version.id &&
              e.after.revision === '1',
          );
          const committedEvent =
            copyEvents.find(
              (e) =>
                typeof e.after?.commandKey === 'string' &&
                e.after.commandKey.toLowerCase() === expectedKey,
            ) ?? copyEvents.find((e) => typeof e.after?.commandKey !== 'string');
          if (!committedEvent) continue;
          const hasDigest = typeof committedEvent.after?.contentDigest === 'string';
          if (
            hasDigest &&
            (committedEvent.after!.contentDigest !== frozenSave.contentDigest ||
              committedEvent.after!.reason !== frozenSave.body.reason ||
              (committedEvent.after!.supportingBasis ?? null) !==
                (frozenSave.body.supportingBasis ?? null))
          )
            continue;
          const candidate = (
            await client.request<ChangeDetail>(`/schedule-adjustment-requests/${id}`)
          ).data;
          if (candidate.id !== id || candidate.seasonId !== season.id)
            throw new Error('Nội dung đề nghị không khớp.');
          const createdVersion = candidate.versions.find(
            (v) =>
              v.id === committedEvent.after!.versionId &&
              v.predecessorVersionId === version.id &&
              v.versionNumber === version.versionNumber + 1 &&
              v.preparedBy === origin.current!.accountId,
          );
          if (!createdVersion || BigInt(createdVersion.revision) < 1n)
            throw new Error(
              'Dữ liệu đọc lại chưa phản ánh phiên bản kế tiếp đã xác nhận. Giữ nguyên nội dung và đối chiếu lại.',
            );
          if (
            !hasDigest &&
            (createdVersion.revision !== '1' || !matchesVersionContent(createdVersion, frozenSave))
          )
            continue;
          matches.push({ candidate, currentVersion: createdVersion, committedRevision: '1' });
        } else {
          // New-request reconciliation requires server-recorded commandKey proof; content match alone cannot distinguish another tab's create.
          const committedEvent = history.find(
            (e) =>
              e.objectId === id &&
              e.actorId === origin.current!.accountId &&
              e.actionCode === 'SCHEDULE_CHANGE_CREATED' &&
              e.outcome === 'SUCCESS' &&
              typeof e.after?.versionId === 'string' &&
              e.after?.revision === '1' &&
              typeof e.after?.commandKey === 'string' &&
              e.after.commandKey.toLowerCase() === expectedKey &&
              e.after?.contentDigest === frozenSave.contentDigest &&
              e.after?.reason === frozenSave.body.reason &&
              (e.after?.supportingBasis ?? null) === (frozenSave.body.supportingBasis ?? null),
          );
          if (!committedEvent) continue;
          const candidate = (
            await client.request<ChangeDetail>(`/schedule-adjustment-requests/${id}`)
          ).data;
          if (candidate.id !== id || candidate.seasonId !== season.id)
            throw new Error('Nội dung đề nghị không khớp.');
          const createdVersion = candidate.versions.find(
            (v) =>
              v.id === committedEvent.after!.versionId &&
              v.versionNumber === 1 &&
              v.preparedBy === origin.current!.accountId,
          );
          if (!createdVersion || BigInt(createdVersion.revision) < 1n)
            throw new Error(
              'Dữ liệu đọc lại chưa phản ánh đề nghị đã tạo. Giữ nguyên nội dung và đối chiếu lại.',
            );
          matches.push({ candidate, currentVersion: createdVersion, committedRevision: '1' });
        }
      }
      if (matches.length !== 1)
        throw new Error(
          'Chưa thấy bản lưu khớp trên hệ thống. Bạn có thể chọn "Xác minh lại kết quả" để gửi lại cùng mã lệnh mà không tạo trùng đề nghị, hoặc kiểm tra lại.',
        );
      const { candidate, currentVersion, committedRevision } = matches[0];
      setUnknown(false);
      frozen.current = undefined;
      if (
        BigInt(currentVersion.revision) > BigInt(committedRevision) ||
        currentVersion.state !== 'DRAFT'
      ) {
        setDirty(false);
        onGuardChange({ dirty: reviewGuard.dirty, locked: reviewGuard.locked });
        setLaterEdits({
          committed: buildCommittedDetail(
            candidate.id,
            currentVersion.id,
            currentVersion.versionNumber,
            committedRevision,
            frozenSave,
          ),
          current: { ...candidate, version: currentVersion },
        });
        return;
      }
      setDirty(false);
      onGuardChange({ dirty: false, locked: false });
      onSaved({ ...candidate, version: currentVersion });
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
              : isPostpone
                ? 'Đề nghị hoãn trận mới'
                : items.every((i) =>
                      isPostponedAllocation(i.current.state, i.before.allocationState),
                    )
                  ? 'Đề nghị xếp lịch lại mới'
                  : 'Đề nghị điều chỉnh mới'}
          </h2>
          <p>
            {changeActionLabel(action)} · {items.length} trận cùng mùa giải
            {!dirty ? ' · Nội dung đã lưu' : ''}
          </p>
        </div>
      </header>
      <div className={css.editorBody}>
        {detail && !successor && (
          <div className={css.tabs} role="group" aria-label="Chế độ xem đề nghị">
            <button
              type="button"
              aria-pressed={tab === 'content'}
              onClick={() => setTab('content')}
            >
              Nội dung đề nghị
            </button>
            <button
              type="button"
              aria-pressed={tab === 'history'}
              onClick={() => setTab('history')}
            >
              Lịch sử thao tác
            </button>
          </div>
        )}
        {tab === 'history' && detail && !successor ? (
          <ScheduleHistory
            key={`${detail.id}:${detail.version.revision}`}
            kind="change"
            targetId={detail.id}
            versions={detail.versions}
            onAccessLost={onAccessLost}
          />
        ) : (
          <>
            {editable && dirty && (
              <p role="status" className={css.dirtyNotice}>
                Có thay đổi chưa lưu trong đề nghị này.
              </p>
            )}
            {version?.state === 'PENDING' && (
              <p className={css.warning}>
                {isPostpone
                  ? 'Đề nghị hoãn đang chờ phê duyệt. Trạng thái và lịch hiện tại vẫn có hiệu lực cho đến khi được duyệt.'
                  : 'Đề nghị điều chỉnh đang chờ phê duyệt. Lịch hiện tại vẫn có hiệu lực cho đến khi được duyệt.'}
              </p>
            )}
            {!!detail?.competingMatchIds?.length && (
              <p className={css.warning}>
                Có đề nghị khác đang chờ duyệt cùng chọn {detail.competingMatchIds.length} trận.
                Lịch chính thức vẫn có hiệu lực cho đến khi được duyệt.
              </p>
            )}
            {successor && (
              <p className={css.warning}>
                Bản nháp kế tiếp dùng lịch hiện tại của toàn bộ nhóm trận. Phiên bản đã nộp trước đó
                được giữ nguyên.
              </p>
            )}
            {version && (
              <dl className={css.changeFacts}>
                {version.preparedByPerson && (
                  <div>
                    <dt>Người chuẩn bị</dt>
                    <dd>
                      {version.preparedByPerson.fullName} · {version.preparedByPerson.personnelCode}
                    </dd>
                  </div>
                )}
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
                    <dd>{formatOperationalTimestamp(version.submittedAt)}</dd>
                  </div>
                )}
                {version.decidedAt && (
                  <div>
                    <dt>Quyết định ngày</dt>
                    <dd>{formatOperationalTimestamp(version.decidedAt)}</dd>
                  </div>
                )}
                {version.decisionReason && (
                  <div className={css.changeFactWide}>
                    <dt>Lý do quyết định</dt>
                    <dd>{version.decisionReason}</dd>
                  </div>
                )}
                {!editable && (
                  <div className={css.changeFactWide}>
                    <dt>{isPostpone ? 'Lý do hoãn trận:' : 'Lý do điều chỉnh:'}</dt>
                    <dd>{reason}</dd>
                  </div>
                )}
                {!editable && basis && (
                  <div className={css.changeFactWide}>
                    <dt>Căn cứ đề nghị</dt>
                    <dd>{basis}</dd>
                  </div>
                )}
              </dl>
            )}
            {!!version?.noPlayEvidence.length && (
              <section aria-label="Căn cứ xác nhận chưa thi đấu" className={css.changeSection}>
                <h3>Căn cứ xác nhận chưa thi đấu</h3>
                {version.noPlayEvidence.map((ev) => {
                  const matchedItem = items.find((i) => i.matchId === ev.matchId);
                  return (
                    <article key={ev.matchId} className={css.historyEvent}>
                      <div>
                        <strong>{matchedItem?.label ?? 'Trận đấu trong đề nghị'}</strong>
                        <time dateTime={ev.checkedAt}>
                          {formatOperationalTimestamp(ev.checkedAt)}
                        </time>
                      </div>
                      <p>{ev.summary}</p>
                      {ev.reference && <p>Tham chiếu: {ev.reference}</p>}
                    </article>
                  );
                })}
              </section>
            )}
            {editable && (
              <>
                <label className={css.changeField}>
                  {isPostpone ? 'Lý do hoãn trận' : 'Lý do điều chỉnh'}
                  <textarea
                    value={reason}
                    disabled={formDisabled}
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
                    disabled={formDisabled}
                    onChange={(e) => {
                      setBasis(e.target.value);
                      setDirty(true);
                    }}
                  />
                </label>
              </>
            )}
            <p className={css.zone}>Giờ thi đấu: Asia/Ho_Chi_Minh (UTC+07:00)</p>
            <div
              className={css.tableScroll}
              tabIndex={0}
              role="region"
              aria-label="Bảng nhóm điều chỉnh"
            >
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
                        {isPostponedAllocation(undefined, i.before.allocationState) ? (
                          postponedSlotLines(i.before.scheduledAt, i.before.snapshot.stadium).map(
                            (line) => <p key={line}>{line}</p>,
                          )
                        ) : (
                          <>
                            <p>{formatScheduleInstant(i.before.scheduledAt)}</p>
                            <p>{stadiumDisplayName(i.before.snapshot.stadium)}</p>
                          </>
                        )}
                      </td>
                      <td>
                        {isPostpone ? (
                          <>
                            <p>
                              {version?.state === 'APPROVED'
                                ? 'Đã hoãn · Giải phóng giờ và sân · Chưa xác định lịch mới'
                                : 'Hoãn trận đấu · Giải phóng giờ và sân · Chưa xác định lịch mới'}
                            </p>
                            {version?.state === 'APPROVED' && i.before.scheduledAt && (
                              <p>
                                Lịch cũ trước khi hoãn:{' '}
                                {formatScheduleInstant(i.before.scheduledAt)}
                              </p>
                            )}
                          </>
                        ) : editable ? (
                          <div className={css.changeSection}>
                            <DateTimePicker
                              label={`Giờ đề xuất · ${i.label}`}
                              value={times[i.matchId] ?? utcInstantToHcmInput(i.proposedAt)}
                              disabled={formDisabled}
                              onChange={(v) => {
                                setTimes((old) => ({ ...old, [i.matchId]: v }));
                                setDirty(true);
                              }}
                            />
                            <AdminSelect
                              label={`Sân đề xuất · ${i.label}`}
                              value={i.proposedStadiumId ?? ''}
                              disabled={!venues || formDisabled}
                              options={Array.from(
                                new Map(
                                  [
                                    ...(i.proposedStadium ? [i.proposedStadium] : []),
                                    ...(venues ?? []),
                                  ].map((s) => [s.id, s]),
                                ).values(),
                              ).map((s) => ({
                                value: s.id,
                                label:
                                  'discontinuedAt' in s && s.discontinuedAt
                                    ? `${s.code} · ${s.name} (Ngừng sử dụng)`
                                    : `${s.code} · ${s.name}`,
                              }))}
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
              <div className={css.inlineActions}>
                <button
                  type="button"
                  disabled={
                    busy ||
                    validating ||
                    unknown ||
                    !!savedTarget ||
                    reviewGuard.locked ||
                    !!laterEdits
                  }
                  onClick={() => void validateSaved()}
                >
                  Kiểm tra toàn bộ bản đã lưu
                </button>
              </div>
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
            {conflict && !detail && (
              <section className={css.recovery}>
                <h3>Căn cứ hiện tại đã thay đổi</h3>
                <p>
                  Lịch chính thức của ít nhất một trận đã thay đổi. Quay lại lịch chính thức để tải
                  lại căn cứ mới nhất trước khi tạo đề nghị.
                </p>
              </section>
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
            {laterEdits && (
              <section className={css.recovery}>
                <h3>Bản lưu của bạn đã hoàn tất, nhưng có chỉnh sửa mới hơn</h3>
                <p>
                  Lần lưu của bạn đã được ghi nhận trên hệ thống. Xem xét các thay đổi mới hơn bên
                  dưới trước khi dùng bản hiện tại; thao tác lưu ban đầu sẽ không bị gửi lại.
                </p>
                <ScheduleChangeComparison
                  reviewed={laterEdits.committed}
                  current={laterEdits.current}
                  reviewedHeading="Bản đã lưu của bạn"
                />
                <button
                  type="button"
                  onClick={() => {
                    const adopted = laterEdits.current;
                    setLaterEdits(undefined);
                    setDirty(false);
                    onGuardChange({ dirty: false, locked: false });
                    onSaved(adopted);
                  }}
                >
                  Dùng bản hiện tại để xem xét
                </button>
              </section>
            )}
            {unknown && (
              <div className={css.recovery}>
                <h3>Chưa xác định được kết quả lưu</h3>
                <div className={css.recoveryActions}>
                  <button type="button" disabled={busy} onClick={() => void save()}>
                    Xác minh lại kết quả
                  </button>
                  <button type="button" disabled={busy} onClick={() => void reconcileSave()}>
                    Đối chiếu bản đã gửi
                  </button>
                </div>
                <p>
                  Giữ nguyên nội dung đã gửi. Bạn có thể đối chiếu dữ liệu đã lưu hoặc xác minh lại
                  bằng cùng mã lệnh để hoàn tất mà không tạo trùng đề nghị.
                </p>
              </div>
            )}
            {savedTarget && (
              <div className={css.inlineActions}>
                <button type="button" disabled={busy} onClick={() => void retryReadSaved()}>
                  Tải lại bản đã lưu
                </button>
              </div>
            )}
          </>
        )}
      </div>
      <footer className={css.commandRow}>
        {editable && tab === 'content' && (
          <>
            <button type="button" disabled={busy || unknown || !!savedTarget} onClick={onCancel}>
              Hủy chỉnh sửa
            </button>
            <button
              type="button"
              data-primary
              disabled={!dirty || busy || unknown || !!savedTarget || conflict || !!laterEdits}
              onClick={() => void save()}
            >
              Lưu bản nháp
            </button>
          </>
        )}
        {detail && !successor && (
          <ScheduleChangeReview
            inlineActions
            detail={detail}
            seasonName={season.name}
            editorGuard={{ dirty, locked: busy || unknown || !!savedTarget || !!laterEdits }}
            onGuardChange={setReviewGuard}
            onAccessLost={onAccessLost}
            onUpdated={onSaved}
          />
        )}
      </footer>
    </section>
  );
}
