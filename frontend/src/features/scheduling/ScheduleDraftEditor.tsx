import { useEffect, useState, type ReactNode } from 'react';
import { DateTimePicker } from '../../shared/DatePickers';
import { useSession } from '../../shared/http/use-session';
import { HttpFailure } from '../../shared/http/client';
import { AdminSelect } from '../accounts/AdminSelect';
import { DisplayOptions, ListFeedback, Pagination } from '../accounts/AdminLists';
import { useAdminList } from '../accounts/use-admin-list';
import { WorkspaceDialog } from '../accounts/WorkspaceDialog';

import css from './Scheduling.module.css';
import { isSchedulingReadLoss } from './scheduling-access';
import {
  hcmInputToUtcInstant,
  utcInstantToHcmInput,
  schedulingChoices,
  formatScheduleInstant,
  type NamedResource,
  type PageMeta,
  type ScheduleDetail,
  type ScheduleItem,
  type Validation,
  type SchedulingGuard,
} from './scheduling-model';

type AllocationEdit = { item: ScheduleItem; time?: string; stadiumId?: string };
type SaveIntent = {
  expectedRevision: string;
  items: { itemId: string; scheduledAt?: string | null; stadiumId?: string | null }[];
};
type SaveRecovery = {
  kind: 'unknown' | 'conflict';
  intent: SaveIntent;
  current?: { detail: ScheduleDetail; items: ScheduleItem[]; settled: boolean };
};
export function ScheduleDraftEditor({
  detail,
  onSaved,
  onReload,
  onGuardChange,
  onRegenerate,
  externalLocked = false,
  history,
  footerActions,
  onAccessLost,
}: {
  detail: ScheduleDetail;
  onSaved: (revision: string) => void | Promise<void>;
  onReload: (detail: ScheduleDetail) => void;
  onGuardChange: (guard: SchedulingGuard) => void;
  onRegenerate: () => void;
  externalLocked?: boolean;
  history?: ReactNode;
  footerActions?: ReactNode;
  onAccessLost?: () => void;
}) {
  const { client } = useSession();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState('20');
  const [round, setRound] = useState('');
  const [club, setClub] = useState('');
  const [tab, setTab] = useState<'allocation' | 'validation' | 'history'>('allocation');
  const [validation, setValidation] = useState<Validation>();
  const [validationPage, setValidationPage] = useState(1);
  const [severity, setSeverity] = useState('');
  const [validationRound, setValidationRound] = useState('');
  const [validationClub, setValidationClub] = useState('');
  const [focusId, setFocusId] = useState<string>();
  const [edits, setEdits] = useState<Record<string, AllocationEdit>>({});
  const [stadiums, setStadiums] = useState<NamedResource[]>();
  const [stadiumError, setStadiumError] = useState<string>();
  const [stadiumAttempt, setStadiumAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [recovery, setRecovery] = useState<SaveRecovery>();
  const [confirmValidation, setConfirmValidation] = useState(false);
  const query = new URLSearchParams({ page: String(page), pageSize });
  if (round) query.set('round', round);
  if (club) query.set('clubId', club);
  const list = useAdminList<ScheduleItem[], PageMeta>(
    `/schedule-versions/${detail.id}/items?${query.toString()}`,
  );
  // The list may retain a pre-save page after a failed refresh.
  const allocationRows = list.loading || list.error ? undefined : list.data;
  useEffect(() => {
    if (list.status === 403 || list.status === 404) onAccessLost?.();
  }, [list.status, onAccessLost]);
  useEffect(() => {
    if (!focusId || tab !== 'allocation' || !allocationRows) return;
    const target = document.getElementById(`schedule-item-${focusId}`);
    if (target) {
      target.focus();
      target.scrollIntoView?.({ block: 'center' });
    }
  }, [focusId, tab, allocationRows]);
  useEffect(() => {
    if (!detail.capabilities.canEdit) return;
    let active = true;
    void schedulingChoices<NamedResource>(
      client,
      '/stadiums?availability=ACTIVE',
      (data) => (data as { items: NamedResource[] }).items,
    )
      .then((data) => {
        if (active) setStadiums(data);
      })
      .catch((e: unknown) => {
        if (active) setStadiumError(e instanceof Error ? e.message : 'Không thể tải sân.');
      });
    return () => {
      active = false;
    };
  }, [client, detail.capabilities.canEdit, stadiumAttempt]);
  function edit(item: ScheduleItem, change: { time?: string; stadiumId?: string }) {
    if (busy || recovery) return;
    setNotice(undefined);
    setEdits((previous) => {
      const next = { ...previous },
        value = { ...(previous[item.id] ?? { item }), ...change };
      if (
        value.time !== undefined &&
        hcmInputToUtcInstant(value.time) === item.scheduledAt &&
        (value.time === '' || item.scheduledAt !== null)
      )
        delete value.time;
      if (value.stadiumId !== undefined && (value.stadiumId || null) === item.stadiumId)
        delete value.stadiumId;
      if (value.time === undefined && value.stadiumId === undefined) delete next[item.id];
      else next[item.id] = value;
      return next;
    });
  }
  const dirty = Object.keys(edits).length > 0;
  const invalid = Object.values(edits).some(
    (e) => e.time !== undefined && e.time !== '' && !hcmInputToUtcInstant(e.time),
  );
  const localLocked = busy || !!recovery;
  const locked = localLocked || externalLocked;
  useEffect(() => {
    onGuardChange({ dirty, locked: localLocked });
  }, [dirty, localLocked, onGuardChange]);
  async function save(intent?: SaveIntent) {
    if (invalid || !dirty || busy) return;
    setBusy(true);
    setError(undefined);
    setNotice(undefined);
    const frozenIntent = intent ?? {
      expectedRevision: detail.revision,
      items: Object.entries(edits).map(([itemId, e]) => ({
        itemId,
        ...(e.time !== undefined
          ? { scheduledAt: e.time ? hcmInputToUtcInstant(e.time) : null }
          : {}),
        ...(e.stadiumId !== undefined ? { stadiumId: e.stadiumId || null } : {}),
      })),
    };
    try {
      const result = await client.request<{ revision: string }>(`/schedule-versions/${detail.id}`, {
        method: 'PATCH',
        body: frozenIntent,
      });
      await onSaved(result.data.revision);
      setEdits({});
      setRecovery(undefined);
      list.reload();
      setNotice('Đã lưu bản nháp.');
      return result.data.revision;
    } catch (e) {
      if (e instanceof HttpFailure && (e.unknownOutcome || e.status === 409))
        setRecovery({ kind: e.unknownOutcome ? 'unknown' : 'conflict', intent: frozenIntent });
      setError(
        e instanceof HttpFailure && (e.unknownOutcome || e.status === 409)
          ? undefined
          : e instanceof Error
            ? e.message
            : 'Không thể lưu bản nháp.',
      );
    } finally {
      setBusy(false);
    }
  }
  async function compareCurrent() {
    if (!recovery || busy) return;
    setBusy(true);
    setError(undefined);
    try {
      const before = await client.request<ScheduleDetail>(`/schedule-versions/${detail.id}`);
      const currentItems = await schedulingChoices<ScheduleItem>(
        client,
        `/schedule-versions/${detail.id}/items`,
        (data) => data as ScheduleItem[],
      );
      const after = await client.request<ScheduleDetail>(`/schedule-versions/${detail.id}`);
      if (
        before.data.revision !== after.data.revision ||
        currentItems.length !== after.data.totalFixtures
      )
        throw new Error('Bản lưu tiếp tục thay đổi. Vui lòng đối chiếu lại.');
      setRecovery({
        ...recovery,
        current: {
          detail: after.data,
          items: currentItems,
          settled:
            recovery.kind === 'conflict' ||
            after.data.revision !== recovery.intent.expectedRevision,
        },
      });
    } catch (e) {
      if (isSchedulingReadLoss(e)) {
        onAccessLost?.();
        return;
      }
      setError(e instanceof Error ? e.message : 'Không thể đối chiếu bản hiện tại.');
    } finally {
      setBusy(false);
    }
  }
  async function validate(expectedRevision = detail.revision) {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      const result = await client.request<Validation>(`/schedule-versions/${detail.id}/validate`, {
        method: 'POST',
        body: { expectedRevision },
      });
      if (
        result.data.versionId !== detail.id ||
        result.data.revision !== expectedRevision ||
        result.data.fixtures.length !== result.data.totalFixtures ||
        new Set(result.data.fixtures.map((f) => f.id)).size !== result.data.totalFixtures ||
        result.data.totalFixtures !== detail.totalFixtures
      )
        throw new Error(
          'Kết quả kiểm tra chưa đầy đủ hoặc không còn đúng bản đã lưu. Vui lòng kiểm tra lại.',
        );
      setValidation(result.data);
      setValidationPage(1);
      setTab('validation');
    } catch (e) {
      if (isSchedulingReadLoss(e)) {
        onAccessLost?.();
        return;
      }
      setError(e instanceof Error ? e.message : 'Không thể kiểm tra lịch.');
    } finally {
      setBusy(false);
    }
  }
  const clubOptions = [
    { value: '', label: 'Tất cả câu lạc bộ' },
    ...detail.participationBasis.map((b) => ({
      value: b.clubId,
      label: `${b.club.code} · ${b.club.name}`,
    })),
  ];
  const roundOptions = [
    { value: '', label: 'Tất cả vòng' },
    ...Array.from({ length: 2 * (detail.participationBasis.length - 1) }, (_, i) => ({
      value: String(i + 1),
      label: `Vòng ${i + 1}`,
    })),
  ];
  const findings =
    validation?.fixtures.filter(
      (f) =>
        (!validationRound || f.roundNumber === Number(validationRound)) &&
        (!validationClub || [f.homeClubId, f.awayClubId].includes(validationClub)) &&
        f.findings.some((x) => !severity || x.severity === severity),
    ) ?? [];
  const visibleFindings = findings.slice((validationPage - 1) * 20, validationPage * 20);
  return (
    <>
      <div className={css.editorBody}>
        <div className={css.tabs}>
          <button
            type="button"
            aria-pressed={tab === 'allocation'}
            onClick={() => setTab('allocation')}
          >
            Phân bổ trận đấu
          </button>
          <button
            type="button"
            aria-pressed={tab === 'validation'}
            onClick={() => setTab('validation')}
          >
            Kết quả kiểm tra
          </button>
          {history && (
            <button
              type="button"
              aria-pressed={tab === 'history'}
              onClick={() => setTab('history')}
            >
              Lịch sử thao tác
            </button>
          )}
        </div>
        {tab !== 'history' && <p className={css.zone}>Giờ thi đấu: Asia/Ho_Chi_Minh (UTC+07:00)</p>}
        {dirty && (
          <p role="status" className={css.dirtyNotice}>
            {Object.keys(edits).length} trận có thay đổi chưa lưu
          </p>
        )}
        {notice && <p role="status">{notice}</p>}
        {error && (
          <p className={css.error} role="alert">
            {error}
          </p>
        )}
        {stadiumError && (
          <p role="alert">
            {stadiumError}{' '}
            <button
              type="button"
              disabled={locked}
              onClick={() => {
                setStadiumError(undefined);
                setStadiumAttempt((n) => n + 1);
              }}
            >
              Tải lại danh sách sân
            </button>
          </p>
        )}
        {detail.sourceDriftFindings.map((finding, i) => (
          <p className={css.warning} role="alert" key={i}>
            {finding.message}
          </p>
        ))}
        {recovery && (
          <section className={css.recovery} aria-label="Khôi phục kết quả lưu">
            <p role="alert">
              {recovery.kind === 'unknown'
                ? 'Chưa xác định kết quả lưu. Giữ nguyên nội dung để xác minh hoặc thử lại đúng yêu cầu.'
                : 'Dữ liệu đã thay đổi. Đối chiếu bản hiện tại trước khi tải lại; chỉnh sửa của bạn vẫn được giữ.'}
            </p>
            <div className={css.recoveryActions}>
              <button type="button" disabled={busy} onClick={() => void compareCurrent()}>
                Đối chiếu bản hiện tại
              </button>
              {recovery.kind === 'unknown' && (
                <button type="button" disabled={busy} onClick={() => void save(recovery.intent)}>
                  Thử lại đúng nội dung
                </button>
              )}
            </div>
            {recovery.current && (
              <>
                <h3>So sánh thay đổi</h3>
                <p>
                  Phiên bản {recovery.current.detail.versionNumber} ·{' '}
                  {recovery.current.detail.capabilities.canEdit ? 'Có thể chỉnh sửa' : 'Chỉ xem'}
                </p>
                <div
                  className={css.tableScroll}
                  tabIndex={0}
                  role="region"
                  aria-label="Bảng so sánh thay đổi"
                >
                  <table className={`${css.table} ${css.conflictsTable}`}>
                    <thead>
                      <tr>
                        <th>Trận đấu</th>
                        <th>Bản đang sửa</th>
                        <th>Thay đổi của bạn</th>
                        <th>Bản hiện tại</th>
                      </tr>
                    </thead>
                    <tbody>
                      {Object.values(edits).map((edit) => {
                        const current = recovery.current!.items.find((i) => i.id === edit.item.id);
                        const venue = (value: string | null) =>
                          [
                            ...(stadiums ?? []),
                            ...(edit.item.stadium ? [edit.item.stadium] : []),
                          ].find((s) => s.id === value)?.name ??
                          (value ? 'Sân không còn trong lựa chọn hiện tại' : 'Chưa chọn sân');
                        return (
                          <tr key={edit.item.id}>
                            <td>{edit.item.label}</td>
                            <td>
                              {formatScheduleInstant(edit.item.scheduledAt)}
                              <p>{venue(edit.item.stadiumId)}</p>
                            </td>
                            <td>
                              {formatScheduleInstant(
                                edit.time === undefined
                                  ? edit.item.scheduledAt
                                  : edit.time
                                    ? hcmInputToUtcInstant(edit.time)
                                    : null,
                              )}
                              <p>
                                {venue(
                                  edit.stadiumId === undefined
                                    ? edit.item.stadiumId
                                    : edit.stadiumId || null,
                                )}
                              </p>
                            </td>
                            <td>
                              {current ? (
                                <>
                                  {formatScheduleInstant(current.scheduledAt)}
                                  <p>{current.stadium?.name ?? 'Chưa chọn sân'}</p>
                                </>
                              ) : (
                                'Trận không còn trong bản hiện tại'
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {recovery.current.settled ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      const current = recovery.current!;
                      setEdits({});
                      setRecovery(undefined);
                      setValidation(undefined);
                      setError(undefined);
                      onReload(current.detail);
                      list.reload();
                    }}
                  >
                    Tải bản hiện tại, bỏ chỉnh sửa
                  </button>
                ) : (
                  <p role="status">
                    Bản đã lưu chưa đổi; chưa thể xác định kết quả lệnh đang chờ. Giữ nguyên nội
                    dung và thử lại đúng yêu cầu.
                  </p>
                )}
              </>
            )}
          </section>
        )}
        {tab === 'allocation' && (
          <section className={css.changeSection} aria-label="Phân bổ trận đấu">
            <div className={css.filters}>
              <AdminSelect
                label="Vòng đấu"
                hideLabel={false}
                value={round}
                options={roundOptions}
                onChange={(value) => {
                  setRound(value);
                  setPage(1);
                }}
              />
              <AdminSelect
                label="Câu lạc bộ"
                hideLabel={false}
                value={club}
                options={clubOptions}
                onChange={(value) => {
                  setClub(value);
                  setPage(1);
                }}
              />
              <DisplayOptions
                sort="roundNumber:asc"
                pageSize={pageSize}
                sorts={[{ value: 'roundNumber:asc', label: 'Vòng đấu tăng dần' }]}
                onSort={() => {}}
                onPageSize={(value) => {
                  setPageSize(value);
                  setPage(1);
                }}
              />
            </div>
            <ListFeedback
              loading={list.loading}
              error={list.error}
              empty={allocationRows?.length === 0}
              onRetry={list.reload}
            />
            {allocationRows && (
              <>
                <div
                  className={css.tableScroll}
                  tabIndex={0}
                  role="region"
                  aria-label="Bảng phân bổ trận đấu"
                >
                  <table className={`${css.table} ${css.allocations}`}>
                    <thead>
                      <tr>
                        <th>Vòng</th>
                        <th>Chủ nhà / Khách</th>
                        <th>Ngày giờ thi đấu</th>
                        <th>Sân vận động</th>
                        <th>Tình trạng</th>
                      </tr>
                    </thead>
                    <tbody>
                      {allocationRows.map((item) => {
                        const changed = edits[item.id],
                          time = changed?.time ?? utcInstantToHcmInput(item.scheduledAt),
                          stadiumId = changed?.stadiumId ?? item.stadiumId ?? '';
                        const available = new Map((stadiums ?? []).map((s) => [s.id, s]));
                        if (item.stadium && !available.has(item.stadium.id))
                          available.set(item.stadium.id, item.stadium);
                        const missingTime = time !== '' && !hcmInputToUtcInstant(time);
                        return (
                          <tr key={item.id} id={`schedule-item-${item.id}`} tabIndex={-1}>
                            <td>{item.roundNumber}</td>
                            <td className={css.teams}>
                              <span>
                                <small>{item.homeClubCode}</small>
                                {item.homeClubName}
                              </span>
                              <span>
                                <small>{item.awayClubCode}</small>
                                {item.awayClubName}
                              </span>
                            </td>
                            <td>
                              {detail.capabilities.canEdit ? (
                                <>
                                  <DateTimePicker
                                    label={`Giờ thi đấu · ${item.label}`}
                                    value={time}
                                    disabled={locked}
                                    onChange={(time) => edit(item, { time })}
                                  />
                                  {missingTime && (
                                    <span className={css.fieldError} role="alert">
                                      Ngày giờ không hợp lệ.
                                    </span>
                                  )}
                                </>
                              ) : (
                                formatScheduleInstant(item.scheduledAt)
                              )}
                            </td>
                            <td>
                              {detail.capabilities.canEdit ? (
                                <AdminSelect
                                  label={`Sân vận động · ${item.label}`}
                                  value={stadiumId}
                                  disabled={locked || !stadiums}
                                  searchable
                                  options={[
                                    { value: '', label: 'Chọn sân vận động' },
                                    ...[...available.values()].map((s) => ({
                                      value: s.id,
                                      label: `${s.code} · ${s.name}${stadiums?.some((current) => current.id === s.id) ? '' : ' (Không còn khả dụng)'}`,
                                      disabled: !stadiums?.some((current) => current.id === s.id),
                                    })),
                                  ]}
                                  onChange={(stadiumId) => edit(item, { stadiumId })}
                                />
                              ) : item.stadium ? (
                                `${item.stadium.code} · ${item.stadium.name}`
                              ) : (
                                'Chưa chọn sân'
                              )}
                            </td>
                            <td>
                              {(() => {
                                const badgeClass = changed
                                  ? `${css.badge} ${css.badgeWarn}`
                                  : !item.scheduledAt || !item.stadiumId
                                    ? `${css.badge} ${css.badgeDanger}`
                                    : `${css.badge} ${css.badgeSuccess}`;
                                const label = changed
                                  ? 'Chưa lưu'
                                  : !item.scheduledAt
                                    ? 'Thiếu giờ'
                                    : !item.stadiumId
                                      ? 'Thiếu sân'
                                      : detail.state === 'APPROVED'
                                        ? 'Đã duyệt'
                                        : 'Đã lưu';
                                return <span className={badgeClass}>{label}</span>;
                              })()}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <div role="group" aria-label="Phân trang trận đấu">
                  <Pagination
                    data={{
                      items: allocationRows,
                      ...(list.meta ?? {
                        page,
                        pageSize: Number(pageSize),
                        total: allocationRows.length,
                      }),
                    }}
                    change={setPage}
                  />
                </div>
              </>
            )}
          </section>
        )}
        {tab === 'history' && history}
        {tab === 'validation' && (
          <section className={css.changeSection} aria-label="Kết quả kiểm tra toàn bộ lịch">
            {validation ? (
              <>
                <div className={validation.errorCount ? css.error : css.validationSummary}>
                  <strong>{validation.errorCount} lỗi</strong>
                  <span>{validation.warningCount} cảnh báo</span>
                  <p>
                    Kết quả của toàn bộ {validation.totalFixtures} trận trong bản đã lưu · Phiên bản{' '}
                    {detail.versionNumber}.
                  </p>
                  {(dirty || validation.revision !== detail.revision) && (
                    <p>Có thay đổi sau lần kiểm tra này. Hãy lưu và kiểm tra lại.</p>
                  )}
                </div>
                {validation.generalFindings.map((finding, i) => (
                  <p role="alert" key={i}>
                    {finding.severity === 'ERROR' ? 'Lỗi' : 'Cảnh báo'} · {finding.message}
                  </p>
                ))}
                <div className={css.filters}>
                  <AdminSelect
                    label="Loại kết quả"
                    hideLabel={false}
                    value={severity}
                    options={[
                      { value: '', label: 'Lỗi và cảnh báo' },
                      { value: 'ERROR', label: 'Lỗi' },
                      { value: 'WARNING', label: 'Cảnh báo' },
                    ]}
                    onChange={(value) => {
                      setSeverity(value);
                      setValidationPage(1);
                    }}
                  />
                  <AdminSelect
                    label="Vòng cần kiểm tra"
                    hideLabel={false}
                    value={validationRound}
                    options={roundOptions}
                    onChange={(value) => {
                      setValidationRound(value);
                      setValidationPage(1);
                    }}
                  />
                  <AdminSelect
                    label="Câu lạc bộ cần kiểm tra"
                    hideLabel={false}
                    value={validationClub}
                    options={clubOptions}
                    onChange={(value) => {
                      setValidationClub(value);
                      setValidationPage(1);
                    }}
                  />
                </div>
                <div
                  className={css.tableScroll}
                  tabIndex={0}
                  role="region"
                  aria-label="Bảng kết quả kiểm tra"
                >
                  <table className={`${css.table} ${css.findingsTable}`}>
                    <thead>
                      <tr>
                        <th>Trận đấu</th>
                        <th>Nội dung cần xử lý</th>
                        <th>Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleFindings.map((f) => (
                        <tr key={f.id}>
                          <td>
                            <small>Vòng {f.roundNumber}</small>
                            <p>
                              {f.homeClubName} – {f.awayClubName}
                            </p>
                          </td>
                          <td>
                            {f.findings
                              .filter((x) => !severity || x.severity === severity)
                              .map((finding, i) => (
                                <div className={css.finding} key={i}>
                                  <strong
                                    className={
                                      finding.severity === 'ERROR'
                                        ? css.findingError
                                        : css.findingWarning
                                    }
                                  >
                                    {finding.severity === 'ERROR' ? 'Lỗi' : 'Cảnh báo'}
                                  </strong>
                                  <p>{finding.message}</p>
                                  {finding.conflicts?.map((c) => (
                                    <p key={c.itemId}>
                                      {c.label} ·{' '}
                                      {c.stadiumInterval.map(formatScheduleInstant).join(' – ')}
                                    </p>
                                  ))}
                                </div>
                              ))}
                          </td>
                          <td>
                            <button
                              type="button"
                              onClick={() => {
                                setRound(String(f.roundNumber));
                                setClub('');
                                setPage(1);
                                setFocusId(f.id);
                                setTab('allocation');
                              }}
                            >
                              Đến trận đấu
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {findings.length === 0 && <p role="status">Không có trận phù hợp bộ lọc.</p>}
                <div role="group" aria-label="Phân trang kết quả kiểm tra">
                  <Pagination
                    data={{
                      items: visibleFindings,
                      page: validationPage,
                      pageSize: 20,
                      total: findings.length,
                    }}
                    change={setValidationPage}
                  />
                </div>
              </>
            ) : (
              <p>Chưa có kết quả. Chọn Kiểm tra toàn bộ lịch để kiểm tra bản đã lưu.</p>
            )}
          </section>
        )}
      </div>
      <div className={css.commandRow}>
        {detail.capabilities.canRegenerate && (
          <button type="button" className={css.regenerate} disabled={locked} onClick={onRegenerate}>
            Sinh lại lịch
          </button>
        )}
        {detail.capabilities.canValidate && (
          <button
            type="button"
            disabled={locked}
            onClick={() => {
              if (dirty) setConfirmValidation(true);
              else void validate();
            }}
          >
            Kiểm tra toàn bộ lịch
          </button>
        )}
        {detail.capabilities.canEdit && (
          <button
            type="button"
            disabled={locked || !dirty || invalid}
            data-primary
            onClick={() => void save()}
          >
            Lưu bản nháp
          </button>
        )}
        {footerActions}
      </div>
      <WorkspaceDialog
        width={600}
        className={css.dialog}
        open={confirmValidation}
        title="Lưu trước khi kiểm tra?"
        okText="Lưu và kiểm tra"
        cancelText="Tiếp tục chỉnh sửa"
        okButtonProps={{ disabled: invalid || locked }}
        onCancel={() => setConfirmValidation(false)}
        onOk={() => {
          setConfirmValidation(false);
          void (async () => {
            const revision = await save();
            if (revision) await validate(revision);
          })();
        }}
      >
        <p>
          Bạn có chỉnh sửa chưa lưu trên {Object.keys(edits).length} trận của phiên bản{' '}
          {detail.versionNumber}. Hệ thống sẽ lưu các chỉnh sửa này rồi kiểm tra toàn bộ bản đã lưu.
        </p>
      </WorkspaceDialog>
    </>
  );
}
