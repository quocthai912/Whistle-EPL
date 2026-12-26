import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useSession } from '../../shared/http/use-session';
import { DateOnlyPicker } from '../../shared/DatePickers';
import { parseDisplayDate } from '../../shared/date-format';
import { AdminSelect } from '../accounts/AdminSelect';
import { DisplayOptions, ListFeedback, Pagination } from '../accounts/AdminLists';
import { useAdminList } from '../accounts/use-admin-list';
import { isSchedulingReadLoss } from './scheduling-access';
import {
  formatScheduleInstant,
  schedulingChoices,
  scheduleStateLabels,
  utcInstantToHcmInput,
  type PageMeta,
  type SchedulingGuard,
  type SchedulingSeason,
} from './scheduling-model';
import {
  changeActionLabel,
  changeItemFor,
  isPostponedAllocation,
  matchLabel,
  postponedSlotLines,
  stadiumDisplayName,
  type ChangeAction,
  type PublishedMatch,
  type ChangeDetail,
  type ChangeItem,
  type ChangeSummary,
  type StadiumOption,
} from './schedule-change-model';
import { ScheduleChangeEditor } from './ScheduleChangeEditor';
import css from './Scheduling.module.css';

export function ScheduleChangesPage({
  season,
  view,
  onGuardChange,
  requestNavigation,
  guard,
  onViewChange,
}: {
  onViewChange: () => void;
  season: SchedulingSeason;
  view: 'current' | 'changes';
  guard: SchedulingGuard;
  onGuardChange: (g: SchedulingGuard) => void;
  requestNavigation: (run: () => void) => void;
}) {
  const { client } = useSession();
  const [matches, setMatches] = useState<PublishedMatch[]>();
  const [error, setError] = useState<string>();
  const [denied, setDenied] = useState(false);
  const [attempt, setAttempt] = useState(0),
    [page, setPage] = useState(1),
    [pageSize, setPageSize] = useState('20'),
    [round, setRound] = useState(''),
    [club, setClub] = useState('');
  const [selection, setSelection] = useState<Map<string, PublishedMatch>>(new Map());
  const [date, setDate] = useState('');
  const [creating, setCreating] = useState<{
    action: ChangeAction;
    items: ChangeItem[];
  }>();
  const [copying, setCopying] = useState(false);
  const [editorEpoch, setEditorEpoch] = useState(0);
  const [casesPage, setCasesPage] = useState(1);
  const cases = useAdminList<ChangeSummary[], PageMeta>(
    view === 'changes'
      ? `/seasons/${season.id}/schedule-adjustment-requests?page=${casesPage}&pageSize=20`
      : null,
  );
  const { reload: reloadCases } = cases;
  const [selected, setSelected] = useState<string>(),
    [detail, setDetail] = useState<ChangeDetail>();
  const [selectedVersion, setSelectedVersion] = useState<string>();
  const displayed = detail
    ? {
        ...detail,
        version: detail.versions.find((v) => v.id === selectedVersion) ?? detail.version,
      }
    : undefined;
  const [detailError, setDetailError] = useState<string>(),
    [detailAttempt, setDetailAttempt] = useState(0);
  const target = view === 'changes' ? (selected ?? cases.data?.[0]?.id) : undefined;
  const detailGeneration = useRef(0);
  const savedOnEntry = useRef<string | undefined>(undefined);
  const dirtyRef = useRef(guard.dirty);
  useEffect(() => {
    dirtyRef.current = guard.dirty;
  }, [guard.dirty]);
  const onAccessLost = useCallback(() => {
    setDenied(true);
    setDetail(undefined);
    setMatches(undefined);
    setSelection(new Map());
    setCreating(undefined);
    onGuardChange({ dirty: false, locked: false });
  }, [onGuardChange]);
  // Start while the officer selects matches, and reuse the same request in the editor.
  const needVenues =
    !denied &&
    season.state === 'OPEN' &&
    (view === 'current'
      ? selection.size > 0 && creating?.action !== 'POSTPONE'
      : displayed?.version.action === 'ALLOCATE' &&
        (copying || displayed.version.capabilities.canEdit));
  const venueRequest = useMemo(
    () => (needVenues ? { client, view, editorEpoch } : null),
    [client, needVenues, view, editorEpoch],
  );
  const [venueResult, setVenueResult] = useState<{
    request: NonNullable<typeof venueRequest>;
    items?: StadiumOption[];
    error?: string;
  }>();
  useEffect(() => {
    if (!venueRequest) return;
    let active = true;
    void schedulingChoices<StadiumOption>(
      venueRequest.client,
      '/stadiums',
      (d) => (d as { items: StadiumOption[] }).items,
    ).then(
      (items) => {
        if (active) setVenueResult({ request: venueRequest, items });
      },
      (e: unknown) => {
        if (!active) return;
        setVenueResult({
          request: venueRequest,
          error: e instanceof Error ? e.message : 'Không thể tải sân.',
        });
      },
    );
    return () => {
      active = false;
    };
  }, [venueRequest]);
  useEffect(() => {
    if (view !== 'current') return;
    let active = true;
    void schedulingChoices<PublishedMatch>(
      client,
      `/seasons/${season.id}/schedule`,
      (d) => d as PublishedMatch[],
    )
      .then((data) => {
        if (active) {
          setMatches(data);
          setSelection((previous) => {
            if (previous.size === 0) return previous;
            const refreshedById = new Map(data.map((match) => [match.id, match]));
            const next = new Map<string, PublishedMatch>();
            for (const [id, match] of previous) {
              const refreshed = refreshedById.get(id);
              if (
                refreshed &&
                refreshed.revision === match.revision &&
                refreshed.scheduleRevisionId === match.scheduleRevisionId
              ) {
                next.set(id, refreshed);
              }
            }
            return next;
          });
          setError(undefined);
        }
      })
      .catch((e: unknown) => {
        if (!active) return;
        if (isSchedulingReadLoss(e)) onAccessLost();
        else setError(e instanceof Error ? e.message : 'Không thể tải lịch chính thức.');
      });
    return () => {
      active = false;
    };
  }, [client, season.id, attempt, view, onAccessLost]);
  useEffect(() => {
    if (!target) return;
    // The editor already verified this version by reading it after save.
    if (savedOnEntry.current === target) {
      savedOnEntry.current = undefined;
      return;
    }
    let active = true;
    const generation = detailGeneration.current;
    void client
      .request<ChangeDetail>(`/schedule-adjustment-requests/${target}`)
      .then((r) => {
        if (active && generation === detailGeneration.current) {
          if (r.data.id !== target || r.data.seasonId !== season.id)
            throw new Error('Nội dung đề nghị không khớp.');
          setDetail((current) =>
            current && current.id === target && dirtyRef.current ? current : r.data,
          );
          setDetailError(undefined);
        }
      })
      .catch((e: unknown) => {
        if (!active || generation !== detailGeneration.current) return;
        if (isSchedulingReadLoss(e)) onAccessLost();
        else setDetailError(e instanceof Error ? e.message : 'Không thể tải đề nghị.');
      });
    return () => {
      active = false;
    };
  }, [client, target, season.id, detailAttempt, onAccessLost]);
  if (denied || cases.status === 403)
    return (
      <section className={css.empty}>
        <p role="alert">Bạn không còn quyền xem lịch của mùa giải này.</p>
        <Link to="/workspace/seasons/schedules">Chọn mùa giải khác</Link>
      </section>
    );
  const filtered = (matches ?? []).filter(
    (m) =>
      (!round || String(m.roundNumber) === round) &&
      (!date ||
        (!isPostponedAllocation(m.state, m.allocationState) &&
          utcInstantToHcmInput(m.scheduledAt).slice(0, 10) === parseDisplayDate(date))) &&
      (!club || [m.homeClub.id, m.awayClub.id].includes(club)),
  );
  const selectedMatches = Array.from(selection.values());
  const hasPostponedSelected = selectedMatches.some((m) =>
    isPostponedAllocation(m.state, m.allocationState),
  );
  const allPostponedSelected =
    selectedMatches.length > 0 &&
    selectedMatches.every((m) => isPostponedAllocation(m.state, m.allocationState));
  const clubs = Array.from(
    new Map(
      (matches ?? []).flatMap((m) => [
        [m.homeClub.id, m.homeClub] as const,
        [m.awayClub.id, m.awayClub] as const,
      ]),
    ).values(),
  );
  return (
    <>
      {view === 'current' && !creating && (
        <section className={css.changeSection}>
          <header className={css.sectionHeader}>
            <h2>Lịch chính thức</h2>
            <p className={css.zone}>Giờ thi đấu: Asia/Ho_Chi_Minh (UTC+07:00)</p>
          </header>
          <ListFeedback
            loading={!matches && !error}
            error={error}
            empty={matches?.length === 0}
            onRetry={() => setAttempt((n) => n + 1)}
          />
          {matches && matches.length > 0 && (
            <>
              <div className={css.filters}>
                <div>
                  <label>
                    Ngày thi đấu
                    <DateOnlyPicker
                      label="Ngày thi đấu"
                      initialDate={parseDisplayDate(date) || null}
                      onDateTextChange={(text) => {
                        setDate(text);
                        setPage(1);
                      }}
                    />
                  </label>
                </div>
                <AdminSelect
                  label="Vòng đấu"
                  hideLabel={false}
                  value={round}
                  onChange={(v) => {
                    setRound(v);
                    setPage(1);
                  }}
                  options={[
                    { value: '', label: 'Tất cả' },
                    ...Array.from(new Set(matches.map((m) => m.roundNumber))).map((n) => ({
                      value: String(n),
                      label: `Vòng ${n}`,
                    })),
                  ]}
                />
                <AdminSelect
                  label="Câu lạc bộ"
                  hideLabel={false}
                  value={club}
                  onChange={(v) => {
                    setClub(v);
                    setPage(1);
                  }}
                  options={[
                    { value: '', label: 'Tất cả' },
                    ...clubs.map((c) => ({ value: c.id, label: c.name })),
                  ]}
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
              {selection.size > 0 && (
                <p role="status" className={css.dirtyNotice}>
                  Đã chọn {selection.size} trận trên mọi trang
                </p>
              )}
              <div
                className={css.tableScroll}
                tabIndex={0}
                role="region"
                aria-label="Bảng lịch chính thức"
              >
                <table className={`${css.table} ${css.currentTable}`} aria-label="Lịch chính thức">
                  <thead>
                    <tr>
                      {season.capabilities.canPrepareChanges && (
                        <th className={css.selectCol}>Chọn</th>
                      )}
                      <th>Trận đấu</th>
                      <th>Giờ hiện tại</th>
                      <th>Sân hiện tại</th>
                      <th>Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered
                      .slice((page - 1) * Number(pageSize), page * Number(pageSize))
                      .map((m) => {
                        const postponed = isPostponedAllocation(m.state, m.allocationState);
                        const stateBadge =
                          m.state === 'POSTPONED'
                            ? `${css.badge} ${css.badgeWarn}`
                            : m.state === 'ENDED'
                              ? `${css.badge} ${css.badgeSuccess}`
                              : m.state === 'IN_PROGRESS'
                                ? css.badge
                                : `${css.badge} ${css.badgeNeutral}`;
                        return (
                          <tr key={m.id}>
                            {season.capabilities.canPrepareChanges && (
                              <td className={css.selectCol}>
                                <input
                                  type="checkbox"
                                  aria-label={`Chọn ${matchLabel(m)}`}
                                  checked={selection.has(m.id)}
                                  disabled={
                                    guard.locked ||
                                    (m.state !== 'NOT_STARTED' && m.state !== 'POSTPONED')
                                  }
                                  onChange={() =>
                                    setSelection((old) => {
                                      const next = new Map(old);
                                      if (next.has(m.id)) next.delete(m.id);
                                      else next.set(m.id, m);
                                      return next;
                                    })
                                  }
                                />
                              </td>
                            )}
                            <td>{matchLabel(m)}</td>
                            <td>
                              {postponed
                                ? postponedSlotLines(
                                    m.scheduledAt,
                                    null,
                                    'Chưa xác định lịch mới',
                                  ).map((line) => <p key={line}>{line}</p>)
                                : formatScheduleInstant(m.scheduledAt)}
                            </td>
                            <td>
                              {postponed ? (
                                m.stadium ? (
                                  <p>Sân cũ trước khi hoãn: {stadiumDisplayName(m.stadium)}</p>
                                ) : (
                                  'Chưa xác định sân mới'
                                )
                              ) : (
                                stadiumDisplayName(m.stadium)
                              )}
                            </td>
                            <td>
                              <span className={stateBadge}>
                                {m.state === 'NOT_STARTED'
                                  ? 'Chưa bắt đầu'
                                  : m.state === 'POSTPONED'
                                    ? 'Đã hoãn'
                                    : m.state === 'IN_PROGRESS'
                                      ? 'Đang thi đấu'
                                      : 'Đã kết thúc'}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
              {filtered.length === 0 && <p role="status">Không có trận đấu phù hợp bộ lọc.</p>}
              <Pagination
                data={{
                  items: filtered.slice((page - 1) * Number(pageSize), page * Number(pageSize)),
                  total: filtered.length,
                  page,
                  pageSize: Number(pageSize),
                }}
                change={setPage}
              />
              {season.capabilities.canPrepareChanges && (
                <div className={css.selectionBar}>
                  <div>
                    <p>
                      {selection.size > 0
                        ? `Đã chọn ${selection.size} trận để lập đề nghị`
                        : 'Chọn ít nhất 1 trận trong bảng để lập đề nghị điều chỉnh hoặc hoãn.'}
                    </p>
                    {hasPostponedSelected && (
                      <p className={css.zone}>
                        Trận đã hoãn chỉ có thể xếp lịch lại, không thể lập đề nghị hoãn mới.
                      </p>
                    )}
                  </div>
                  <div className={css.recoveryActions}>
                    <button
                      type="button"
                      data-primary
                      disabled={!selection.size || guard.locked}
                      onClick={() =>
                        setCreating({
                          action: 'ALLOCATE',
                          items: selectedMatches.map((m) => changeItemFor(m, 'ALLOCATE')),
                        })
                      }
                    >
                      {allPostponedSelected
                        ? `Đề nghị xếp lịch lại ${selection.size} trận`
                        : `Đề nghị điều chỉnh ${selection.size} trận`}
                    </button>
                    <button
                      type="button"
                      disabled={!selection.size || guard.locked || hasPostponedSelected}
                      onClick={() =>
                        setCreating({
                          action: 'POSTPONE',
                          items: selectedMatches.map((m) => changeItemFor(m, 'POSTPONE')),
                        })
                      }
                    >
                      Đề nghị hoãn {selection.size} trận
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      )}
      {view === 'changes' && !creating && (
        <>
          <ListFeedback
            loading={cases.loading}
            error={cases.error}
            empty={cases.data?.length === 0}
            onRetry={cases.reload}
          />
          <nav className={css.versions} aria-label="Đề nghị điều chỉnh">
            {cases.data?.map((c, n) => (
              <button
                key={c.id}
                disabled={guard.locked}
                aria-current={c.id === target ? 'true' : undefined}
                onClick={() => {
                  if (c.id === target) return;
                  requestNavigation(() => {
                    setSelected(c.id);
                    setDetail(undefined);
                  });
                }}
              >
                Đề nghị {n + 1 + (casesPage - 1) * 20}
                <span>
                  {c.version
                    ? `${changeActionLabel(c.version.action)} · ${scheduleStateLabels[c.version.state]}`
                    : 'Chưa có phiên bản'}
                </span>
                <span>{c.version?.reason}</span>
              </button>
            ))}
          </nav>
          {cases.meta && cases.meta.total > 20 && (
            <Pagination
              data={{ items: cases.data ?? [], ...cases.meta }}
              change={(p) => requestNavigation(() => setCasesPage(p))}
            />
          )}
          <ListFeedback
            loading={!!target && detail?.id !== target && !detailError}
            error={detailError}
            onRetry={() => setDetailAttempt((n) => n + 1)}
          />
        </>
      )}
      {(creating || (view === 'changes' && !!detail && detail.id === target)) && (
        <>
          {!creating && detail && (
            <nav className={css.versions} aria-label="Phiên bản đề nghị">
              {detail.versions.map((v) => (
                <button
                  key={v.id}
                  aria-current={v.id === displayed?.version.id ? 'true' : undefined}
                  disabled={guard.locked}
                  onClick={() => requestNavigation(() => setSelectedVersion(v.id))}
                >
                  Phiên bản {v.versionNumber} · {scheduleStateLabels[v.state]}
                </button>
              ))}
            </nav>
          )}
          {!creating &&
            displayed?.version.capabilities.canCreateSuccessor &&
            season.state === 'OPEN' && (
              <div className={css.inlineActions}>
                <button
                  type="button"
                  disabled={guard.locked}
                  onClick={() =>
                    requestNavigation(() => {
                      setCopying(true);
                      setCreating({
                        action: displayed.version.action,
                        items: displayed.version.items.map((i) => ({
                          ...i,
                          expectedMatchRevision: i.current.revision,
                          expectedScheduleRevisionId: i.current.scheduleRevisionId,
                          ...(displayed.version.action === 'POSTPONE'
                            ? { proposedAt: null, proposedStadiumId: null, proposedStadium: null }
                            : {}),
                          before: {
                            ...i.before,
                            scheduledAt: i.current.scheduledAt,
                            stadiumId: i.current.stadium?.id ?? null,
                            allocationState: i.current.allocationState,
                            snapshot: { ...i.before.snapshot, stadium: i.current.stadium },
                          },
                        })),
                      });
                    })
                  }
                >
                  Tạo bản nháp kế tiếp
                </button>
              </div>
            )}
          <ScheduleChangeEditor
            key={
              `${editorEpoch}:` +
              (creating
                ? 'new'
                : `${displayed!.id}:${displayed!.version.id}:${displayed!.version.revision}`)
            }
            season={season}
            detail={creating && !copying ? undefined : displayed}
            successor={copying}
            initialAction={creating?.action}
            initialItems={creating?.items}
            venueOptions={venueResult?.request === venueRequest ? venueResult : {}}
            onGuardChange={onGuardChange}
            onAccessLost={onAccessLost}
            onCancel={() =>
              requestNavigation(() => {
                setCreating(undefined);
                setCopying(false);
                setEditorEpoch((n) => n + 1);
              })
            }
            onSaved={(next) => {
              detailGeneration.current += 1;
              if (target !== next.id) savedOnEntry.current = next.id;
              setDetailError(undefined);
              onGuardChange({ dirty: false, locked: false });
              onViewChange();
              setCreating(undefined);
              setCopying(false);
              setSelection(new Map());
              setSelected(next.id);
              setDetail(next);
              setSelectedVersion(next.version.id);
              setEditorEpoch((n) => n + 1);
              if (view === 'changes') reloadCases();
              setAttempt((n) => n + 1);
            }}
          />
        </>
      )}
    </>
  );
}
