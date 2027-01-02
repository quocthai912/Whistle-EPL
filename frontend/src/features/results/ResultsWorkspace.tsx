import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useBlocker, useNavigate, useParams, useSearchParams } from 'react-router';
import { useSession } from '../../shared/http/use-session';
import { HttpFailure } from '../../shared/http/client';
import { AdminSelect } from '../accounts/AdminSelect';
import { ListFeedback, Pagination } from '../accounts/AdminLists';
import { WorkspaceDialog } from '../accounts/WorkspaceDialog';
import { useAdminList } from '../accounts/use-admin-list';
import {
  ResultsClient,
  formatResultInstant,
  reportStateLabels,
  type ReportDetail,
  type ReportSummary,
  type ResultMatchRow,
  type ResultSeason,
} from './results-model';
import { isResultsReadLoss } from './results-access';
import { MatchReportEditor, type ResultsGuard } from './MatchReportEditor';
import { ActualProgressionDialog } from './ActualProgressionDialog';
import { MatchReportReview } from './MatchReportReview';
import {
  CreateOfficialCorrectionDialog,
  OfficialCorrectionEditor,
} from './OfficialCorrectionEditor';
import { OfficialCorrectionReview } from './OfficialCorrectionReview';
import { OfficialStatisticsPanel } from './OfficialStatisticsPanel';
import { ProgressionCorrectionReview } from './ProgressionCorrectionReview';
import { EligibilityReview } from './EligibilityReview';
import { ResultsHistory } from './ResultsHistory';
import css from './Results.module.css';
import shared from '../accounts/Administration.module.css';

type PageMeta = { page: number; pageSize: number; total: number };
const pathForSeason = (id?: string) =>
  id ? `/workspace/seasons/${id}/results` : '/workspace/seasons/results';
type CreatedDraft = {
  remember: (detail: ReportDetail) => void;
  take: () => ReportDetail | undefined;
};

export function ResultsWorkspace() {
  const { seasonId } = useParams();
  const { epoch } = useSession();
  const pending = useRef<{ epoch: number; detail: ReportDetail } | undefined>(undefined);
  const createdDraft = useMemo<CreatedDraft>(
    () => ({
      remember(detail) {
        pending.current = { epoch, detail };
      },
      take() {
        const saved = pending.current;
        pending.current = undefined;
        return saved?.epoch === epoch ? saved.detail : undefined;
      },
    }),
    [epoch],
  );
  const [query] = useSearchParams();
  return (
    <Workspace
      key={`${seasonId ?? 'chooser'}:${query.get('match') ?? ''}:${query.get('version') ?? ''}:${epoch}`}
      seasonId={seasonId}
      createdDraft={createdDraft}
    />
  );
}
async function allPages<T>(
  read: (page: number) => Promise<{ data: T[]; meta?: unknown }>,
): Promise<T[]> {
  const items: T[] = [];
  for (let page = 1; page <= 10000; page++) {
    const response = await read(page);
    items.push(...response.data);
    const total = (response.meta as PageMeta | undefined)?.total;
    if ((total !== undefined && items.length >= total) || response.data.length < 100) return items;
  }
  throw new HttpFailure(503, 'DEPENDENCY_UNAVAILABLE');
}
function Workspace({ seasonId, createdDraft }: { seasonId?: string; createdDraft: CreatedDraft }) {
  const { client, store, epoch } = useSession();
  const api = useMemo(() => new ResultsClient(client), [client]);
  const [query] = useSearchParams();
  const matchId = query.get('match') ?? undefined;
  const requestedVersion = query.get('version') ?? undefined;
  const view = query.get('view') ?? 'report';
  const navigate = useNavigate();
  const [seasons, setSeasons] = useState<ResultSeason[]>();
  const [summary, setSummary] = useState<ReportSummary>();
  const [versions, setVersions] =
    useState<Awaited<ReturnType<ResultsClient['versions']>>['data']>();
  const [detail, setDetail] = useState<ReportDetail>();
  const detailRef = useRef<ReportDetail | undefined>(undefined);
  useLayoutEffect(() => {
    detailRef.current = detail;
  }, [detail]);
  const [error, setError] = useState<string>();
  const [summaryError, setSummaryError] = useState<string>();
  const [accessLost, setAccessLost] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [editorGuard, setGuard] = useState<ResultsGuard>({ dirty: false, locked: false });
  const [reviewGuard, setReviewGuard] = useState<ResultsGuard>({ dirty: false, locked: false });
  const guard = useMemo(
    () => ({
      dirty: editorGuard.dirty || reviewGuard.dirty,
      locked: editorGuard.locked || reviewGuard.locked,
    }),
    [editorGuard, reviewGuard],
  );
  const [pending, setPending] = useState<{ run: () => void }>();
  const [progression, setProgression] = useState<
    'start' | 'end' | 'record-completed' | 'correct-times'
  >();
  const [correctionDialog, setCorrectionDialog] = useState<'create' | 'successor'>();
  const [createState, setCreateState] = useState<
    'idle' | 'busy' | 'unknown' | 'committed' | 'conflict'
  >('idle');
  const createIntent = useRef<{ key: string; body: Parameters<ResultsClient['create']>[1] } | null>(
    null,
  );
  const createAcknowledgement = useRef<string | null>(null);
  const createFlight = useRef(false);
  const bypass = useRef(false);
  const summaryGeneration = useRef(0);
  useLayoutEffect(
    () => () => {
      createAcknowledgement.current = null;
      ++summaryGeneration.current;
    },
    [],
  );
  function currentAcknowledgement(id: string) {
    return store.getSnapshot().epoch === epoch && createAcknowledgement.current === id;
  }
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      !bypass.current &&
      (guard.dirty || guard.locked) &&
      currentLocation.pathname + currentLocation.search !==
        nextLocation.pathname + nextLocation.search,
  );
  const lost = useCallback(() => {
    createAcknowledgement.current = null;
    ++summaryGeneration.current;
    setAccessLost(true);
    setDetail(undefined);
    setSummary(undefined);
    setVersions(undefined);
    setSeasons(undefined);
    setGuard({ dirty: false, locked: false });
    setProgression(undefined);
    setCorrectionDialog(undefined);
    setReviewGuard({ dirty: false, locked: false });
    createIntent.current = null;
  }, []);
  const changed = useCallback(
    (next: ReportDetail) => {
      const generation = ++summaryGeneration.current;
      setDetail(next);
      setGuard({ dirty: false, locked: false });
      setVersions((current) =>
        current?.map((v) =>
          v.id === next.id ? { ...v, revision: next.revision, state: next.state } : v,
        ),
      );
      setSummary((current) =>
        current?.match.id === next.matchId
          ? {
              ...current,
              match: next.match,
              officialVersionId: next.officialVersionId,
              officialScore:
                next.officialVersionId !== current.officialVersionId
                  ? next.officialVersionId === next.id
                    ? {
                        home: next.enteredHomeScore ?? null,
                        away: next.enteredAwayScore ?? null,
                      }
                    : null
                  : current.officialScore,
              pendingVersionId: next.pendingVersionId,
              allowedActions: [],
            }
          : current,
      );
      void api
        .summary(next.matchId)
        .then((r) => {
          if (store.getSnapshot().epoch !== epoch || generation !== summaryGeneration.current)
            return;
          setSummaryError(undefined);
          setSummary((current) =>
            current?.match.id === next.matchId &&
            BigInt(r.data.match.revision) >= BigInt(current.match.revision)
              ? r.data
              : current,
          );
        })
        .catch((e) => {
          if (store.getSnapshot().epoch !== epoch || generation !== summaryGeneration.current)
            return;
          if (isResultsReadLoss(e)) lost();
          else
            setSummaryError(
              'Đã ghi nhận thao tác. Chưa tải lại được danh sách hành động hiện tại.',
            );
        });
    },
    [api, epoch, store, lost],
  );
  function failure(e: unknown) {
    if (store.getSnapshot().epoch !== epoch) return;
    if (isResultsReadLoss(e)) lost();
    else setError(e instanceof Error ? e.message : 'Không thể tải dữ liệu.');
  }
  useEffect(() => {
    let active = true;
    void allPages((page) => api.seasons({ page, pageSize: 100 }))
      .then((rows) => {
        if (active) setSeasons(rows);
      })
      .catch((e) => {
        if (active) {
          if (isResultsReadLoss(e)) lost();
          else setError('Không thể tải mùa giải.');
        }
      });
    return () => {
      active = false;
    };
  }, [api, attempt, lost]);
  useEffect(() => {
    let active = true;
    // Consume the verified create response once, across the version route change.
    const handoff = createdDraft.take();
    if (matchId && seasonId)
      void (async () => {
        const fresh =
          handoff?.matchId === matchId &&
          handoff.seasonId === seasonId &&
          handoff.id === requestedVersion
            ? handoff
            : undefined;
        const [{ data: s }, list, requested] = await Promise.all([
          api.summary(matchId),
          allPages((page) => api.versions(matchId, { page, pageSize: 100 })),
          requestedVersion && !fresh ? api.detail(requestedVersion) : undefined,
        ]);
        if (!active) return;
        const selectedId =
          requestedVersion ??
          s.reportCase?.currentDraftVersionId ??
          s.pendingVersionId ??
          s.officialVersionId ??
          list[0]?.id;
        const verified =
          fresh &&
          s.reportCase?.currentDraftVersionId === fresh.id &&
          s.reportCase.id === fresh.caseId &&
          s.reportCase.revision === fresh.expectedCaseRevision &&
          s.match.revision === fresh.expectedMatchRevision &&
          list.some(
            (v) => v.id === fresh.id && v.state === 'DRAFT' && v.revision === fresh.revision,
          );
        const requestedDetail = requested?.data;
        const listedRequested = requestedDetail
          ? list.find((v) => v.id === requestedDetail.id)
          : undefined;
        const requestedStale =
          !!requestedDetail &&
          requestedDetail.matchId === matchId &&
          requestedDetail.seasonId === seasonId &&
          requestedDetail.id === selectedId &&
          (BigInt(requestedDetail.expectedMatchRevision) < BigInt(s.match.revision) ||
            (!!s.reportCase &&
              s.reportCase.id === requestedDetail.caseId &&
              BigInt(requestedDetail.expectedCaseRevision) < BigInt(s.reportCase.revision)) ||
            (!!listedRequested &&
              (BigInt(requestedDetail.revision) < BigInt(listedRequested.revision) ||
                (requestedDetail.revision === listedRequested.revision &&
                  requestedDetail.state !== listedRequested.state))));
        const loaded = verified
          ? fresh
          : requestedDetail && !requestedStale
            ? requestedDetail
            : selectedId
              ? (await api.detail(selectedId)).data
              : undefined;
        if (
          loaded &&
          (loaded.matchId !== matchId || loaded.seasonId !== seasonId || loaded.id !== selectedId)
        )
          throw new HttpFailure(404, 'NOT_FOUND');
        if ('seasonId' in s.match && s.match.seasonId !== seasonId)
          throw new HttpFailure(404, 'NOT_FOUND');
        if (active) {
          setSummary(s);
          setVersions(list);
          const current = detailRef.current;
          const sameDetail =
            !!current &&
            !!loaded &&
            current.id === loaded.id &&
            current.revision === loaded.revision &&
            current.expectedCaseRevision === loaded.expectedCaseRevision &&
            current.expectedMatchRevision === loaded.expectedMatchRevision;
          if (!sameDetail) setDetail(loaded);
          setCreateState('idle');
          createIntent.current = null;
          if (!sameDetail) setGuard({ dirty: false, locked: false });
        }
      })().catch((e) => {
        if (active) {
          if (isResultsReadLoss(e)) lost();
          else setError('Không thể tải đúng biên bản. Vui lòng thử lại.');
        }
      });
    return () => {
      active = false;
    };
  }, [api, seasonId, matchId, requestedVersion, attempt, lost, createdDraft]);
  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (guard.dirty || guard.locked) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [guard]);
  function move(run: () => void) {
    if (guard.locked) {
      setError('Đang xử lý hoặc chờ xác minh kết quả. Giữ nguyên nội dung.');
      return;
    }
    if (guard.dirty) setPending({ run });
    else run();
  }
  function selectVersion(id: string) {
    move(
      () => void navigate(`${pathForSeason(seasonId)}?match=${matchId}&version=${id}&view=report`),
    );
  }
  function openCreatedDraft(fresh: ReportDetail) {
    if (store.getSnapshot().epoch !== epoch) return;
    if (fresh.matchId !== matchId || fresh.seasonId !== seasonId) {
      lost();
      return;
    }
    if (requestedVersion === fresh.id) {
      changed(fresh);
      return;
    }
    createdDraft.remember(fresh);
    bypass.current = true;
    void navigate(`${pathForSeason(seasonId)}?match=${matchId}&version=${fresh.id}&view=report`);
    queueMicrotask(() => {
      bypass.current = false;
    });
  }
  async function create() {
    if (
      !summary ||
      createFlight.current ||
      createState === 'busy' ||
      createState === 'committed' ||
      createState === 'conflict'
    )
      return;
    createIntent.current ??= {
      key: crypto.randomUUID(),
      body: {
        expectedMatchRevision: summary.match.revision,
        ...(summary.reportCase
          ? {
              expectedCaseRevision: summary.reportCase.revision,
              ...(versions?.[0] ? { predecessorVersionId: versions[0].id } : {}),
            }
          : {}),
      },
    };
    createFlight.current = true;
    setCreateState('busy');
    setGuard({ dirty: false, locked: true });
    setError(undefined);
    let acknowledgementId: string | undefined;
    try {
      const acknowledgement = (
        await api.create(summary.match.id, createIntent.current.body, createIntent.current.key)
      ).data;
      if (store.getSnapshot().epoch !== epoch) return;
      if (
        !acknowledgement ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
          acknowledgement.id,
        ) ||
        !/^[1-9][0-9]*$/.test(acknowledgement.revision)
      )
        throw new HttpFailure(0, 'INVALID_RESPONSE', undefined, true);
      acknowledgementId = acknowledgement.id;
      createAcknowledgement.current = acknowledgementId;
      setCreateState('committed');
      const fresh = (await api.detail(acknowledgementId)).data;
      if (!currentAcknowledgement(acknowledgementId)) return;
      createIntent.current = null;
      createAcknowledgement.current = null;
      setCreateState('idle');
      if (fresh.id !== acknowledgementId) return lost();
      openCreatedDraft(fresh);
    } catch (e) {
      if (
        store.getSnapshot().epoch !== epoch ||
        (acknowledgementId && !currentAcknowledgement(acknowledgementId))
      )
        return;
      if (isResultsReadLoss(e)) {
        lost();
        return;
      }
      if (createAcknowledgement.current) {
        setCreateState('committed');
        setError('Đã tạo bản nháp thành công. Chưa tải lại được dữ liệu.');
        setGuard({ dirty: false, locked: true });
        return;
      }
      const next =
        e instanceof HttpFailure && e.unknownOutcome
          ? 'unknown'
          : e instanceof HttpFailure && e.status === 409
            ? 'conflict'
            : 'idle';
      setCreateState(next);
      setGuard({ dirty: false, locked: next === 'unknown' });
      if (next === 'idle') createIntent.current = null;
      setError(
        next === 'unknown'
          ? 'Chưa xác định kết quả tạo bản nháp. Xác minh lại cùng yêu cầu.'
          : 'Không thể tạo bản nháp. Tải lại để xem xét.',
      );
    } finally {
      createFlight.current = false;
    }
  }
  const selected = seasons?.find((s) => s.id === seasonId);
  const currentMatch = detail?.match ?? summary?.match;
  const summaryStale = Boolean(
    detail && summary && BigInt(detail.match.revision) > BigInt(summary.match.revision),
  );
  const staleSummaryRev = useRef<string | null>(null);
  useEffect(() => {
    if (!summaryStale || !detail) return;
    const revKey = `${detail.match.id}:${detail.match.revision}`;
    if (staleSummaryRev.current === revKey) return;
    staleSummaryRev.current = revKey;
    setAttempt((n) => n + 1);
  }, [summaryStale, detail]);
  return (
    <section className={`${css.page} ${css.workspace}`} aria-label="Kết quả thi đấu">
      <header className={css.heading}>
        <div>
          <h1 className={shared.pageTitle}>Kết quả thi đấu</h1>
          <p>Biên bản trận đấu và xác nhận kết quả chính thức.</p>
        </div>
        <div className={css.season}>
          <strong>Mùa giải</strong>
          <AdminSelect
            label="Mùa giải"
            hideLabel
            value={seasonId ?? ''}
            disabled={guard.locked}
            options={[
              { value: '', label: 'Chọn mùa giải' },
              ...(seasons ?? []).map((s) => ({ value: s.id, label: `${s.code} · ${s.name}` })),
            ]}
            onChange={(id) => move(() => void navigate(pathForSeason(id)))}
          />

          {selected && (
            <span className={css.badge}>
              {selected.state === 'CLOSED' ? 'Mùa giải đã đóng · Chỉ đọc' : 'Mùa giải đang mở'}
            </span>
          )}
        </div>
      </header>
      {accessLost ? (
        <section className={css.panel}>
          <p role="alert">Bạn không còn quyền xem dữ liệu kết quả này.</p>
          <Link to="/internal">Về không gian làm việc</Link>
        </section>
      ) : (
        <>
          <ListFeedback
            loading={!seasons && !error}
            error={error ?? summaryError}
            onRetry={() =>
              move(() => {
                setDetail(undefined);
                setSummary(undefined);
                setVersions(undefined);
                setError(undefined);
                setSummaryError(undefined);
                ++summaryGeneration.current;
                setAttempt((n) => n + 1);
              })
            }
          />
          {seasons && !seasonId && (
            <section className={css.panel}>
              {seasons.length ? (
                seasons.map((s) => (
                  <Link key={s.id} to={pathForSeason(s.id)}>
                    {s.code} · {s.name}
                  </Link>
                ))
              ) : (
                <p>Chưa có mùa giải thuộc trách nhiệm của bạn.</p>
              )}
            </section>
          )}
          {seasonId && seasons && !selected && (
            <p role="alert">Mùa giải không có trong phạm vi được phép.</p>
          )}
          {selected && !matchId && (
            <MatchChooser
              key={attempt}
              seasonId={selected.id}
              onSelect={(id) => void navigate(`${pathForSeason(seasonId)}?match=${id}&view=report`)}
            />
          )}
          {selected && matchId && (
            <>
              <button onClick={() => move(() => void navigate(pathForSeason(seasonId)))}>
                Danh sách trận đấu
              </button>
              {!summary && !error && <p role="status">Đang tải biên bản…</p>}
              {currentMatch && (
                <section className={css.panel}>
                  <h2>
                    Vòng {currentMatch.roundNumber} · {currentMatch.homeClub.name} –{' '}
                    {currentMatch.awayClub.name}
                  </h2>
                  <dl className={css.facts}>
                    <div>
                      <dt>Giờ dự kiến</dt>
                      <dd>{formatResultInstant(currentMatch.schedule?.scheduledAt ?? null)}</dd>
                    </div>
                    <div>
                      <dt>Sân</dt>
                      <dd>{currentMatch.schedule?.stadium?.name ?? 'Chưa phân bổ'}</dd>
                    </div>
                  </dl>
                  <p>
                    {summary?.officialVersionId || detail?.officialVersionId
                      ? summary?.officialScore &&
                        (!detail || summary.officialVersionId === detail.officialVersionId) &&
                        summary.officialScore.home !== null &&
                        summary.officialScore.away !== null
                        ? `Đã có kết quả chính thức · ${summary.officialScore.home} – ${summary.officialScore.away}`
                        : detail &&
                            detail.officialVersionId === detail.id &&
                            detail.enteredHomeScore !== null &&
                            detail.enteredHomeScore !== undefined &&
                            detail.enteredAwayScore !== null &&
                            detail.enteredAwayScore !== undefined
                          ? `Đã có kết quả chính thức · ${detail.enteredHomeScore} – ${detail.enteredAwayScore}`
                          : 'Đã có kết quả chính thức'
                      : 'Chưa có kết quả chính thức'}
                  </p>
                </section>
              )}
              <nav className={css.tabs} aria-label="Thông tin kết quả">
                {(
                  [
                    ['report', 'Biên bản'],
                    ['progression', 'Sửa diễn biến'],
                    ['eligibility', 'Ảnh hưởng tư cách'],
                    ['statistics', 'Thống kê chính thức'],
                    ['history', 'Lịch sử'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    aria-pressed={view === key}
                    disabled={guard.locked}
                    onClick={() => {
                      if (key === view) return;
                      move(() => {
                        const next = new URLSearchParams(query);
                        next.set('view', key);
                        void navigate(`${pathForSeason(seasonId)}?${next}`);
                      });
                    }}
                  >
                    {label}
                  </button>
                ))}
              </nav>
              {view === 'progression' && (
                <ProgressionCorrectionReview
                  key={matchId}
                  matchId={matchId}
                  summary={summary}
                  onMatchChanged={() => {
                    setDetail(undefined);
                    setSummary(undefined);
                    setAttempt((n) => n + 1);
                  }}
                  onGuardChange={setReviewGuard}
                  onAccessLost={lost}
                />
              )}
              {view === 'eligibility' && (
                <EligibilityReview
                  key={`${selected.id}:${matchId}`}
                  seasonId={selected.id}
                  matchId={matchId}
                  onGuardChange={setReviewGuard}
                  onAccessLost={lost}
                  selection={
                    query.get('eligibilityVersion')
                      ? { id: query.get('eligibilityVersion')!, version: true }
                      : query.get('eligibilityCase')
                        ? { id: query.get('eligibilityCase')!, version: false }
                        : undefined
                  }
                  onSelectionChange={(id, version) => {
                    const next = new URLSearchParams(query);
                    next.delete('eligibilityCase');
                    next.delete('eligibilityVersion');
                    if (id) next.set(version ? 'eligibilityVersion' : 'eligibilityCase', id);
                    bypass.current = true;
                    void Promise.resolve(
                      navigate(`${pathForSeason(selected.id)}?${next}`, { replace: true }),
                    ).finally(() => {
                      bypass.current = false;
                    });
                  }}
                />
              )}
              {view === 'statistics' && (
                <OfficialStatisticsPanel
                  key={`${matchId}:${detail?.revision}`}
                  seasonId={selected.id}
                  onAccessLost={lost}
                />
              )}
              {view === 'history' && (
                <ResultsHistory
                  key={`${matchId}:${detail?.revision}`}
                  matchId={matchId}
                  versions={versions ?? []}
                  onAccessLost={lost}
                />
              )}
              {view === 'report' && (
                <>
                  {versions && versions.length > 0 && (
                    <nav className={css.versionStrip} aria-label="Phiên bản biên bản">
                      {versions.map((v) => (
                        <button
                          key={v.id}
                          disabled={guard.locked}
                          aria-pressed={detail?.id === v.id}
                          onClick={() => selectVersion(v.id)}
                        >
                          Phiên bản {v.versionNumber} · {reportStateLabels[v.state]}
                        </button>
                      ))}
                    </nav>
                  )}
                  {summary?.allowedActions.includes('CREATE_REPORT') &&
                    !detail?.allowedActions.includes('SAVE') && (
                      <button
                        disabled={
                          createState === 'busy' || createState === 'conflict' || guard.locked
                        }
                        onClick={() => void create()}
                      >
                        Tạo bản nháp{versions?.length ? ' kế tiếp' : ''}
                      </button>
                    )}
                  {summary?.allowedActions.includes('CREATE_CORRECTION') &&
                    !detail?.allowedActions.includes('SAVE') && (
                      <button
                        disabled={guard.dirty || guard.locked || !!correctionDialog}
                        onClick={() => setCorrectionDialog('create')}
                      >
                        Tạo đề nghị điều chỉnh
                      </button>
                    )}
                  {detail?.allowedActions.includes('CREATE_CORRECTION_SUCCESSOR') &&
                    !detail.allowedActions.includes('SAVE') && (
                      <button
                        disabled={guard.dirty || guard.locked || !!correctionDialog}
                        onClick={() => setCorrectionDialog('successor')}
                      >
                        Tạo bản điều chỉnh kế tiếp
                      </button>
                    )}
                  {createState === 'unknown' && (
                    <button onClick={() => void create()}>Xác minh tạo bản nháp</button>
                  )}
                  {createState === 'committed' && (
                    <button
                      onClick={() => {
                        const id = createAcknowledgement.current;
                        if (id)
                          void api
                            .detail(id)
                            .then((r) => {
                              if (!currentAcknowledgement(id)) return;
                              setCreateState('idle');
                              createAcknowledgement.current = null;
                              if (r.data.id !== id) return lost();
                              openCreatedDraft(r.data);
                            })
                            .catch((e) => {
                              if (currentAcknowledgement(id)) failure(e);
                            });
                      }}
                    >
                      Tải bản nháp đã tạo
                    </button>
                  )}
                  {detail?.progressionReturn && (
                    <p role="status" className={css.notice}>
                      Biên bản này đã được trả lại cùng phê duyệt đảo tiến trình trận đấu (
                      {formatResultInstant(detail.progressionReturn.returnedAt)}). Nội dung đã nộp
                      được giữ nguyên; cần tạo bản kế tiếp và kiểm tra lại đầy đủ trước khi nộp lại.
                    </p>
                  )}
                  {!summaryStale && summary?.progressionCorrection?.pendingVersionId && (
                    <div className={css.notice}>
                      Đang có đề nghị đảo tiến trình chờ phê duyệt cho trận đấu này.{' '}
                      <button
                        disabled={guard.locked}
                        onClick={() =>
                          move(() => {
                            const next = new URLSearchParams(query);
                            next.set('view', 'progression');
                            void navigate(`${pathForSeason(seasonId)}?${next}`);
                          })
                        }
                      >
                        Xem đề nghị đảo tiến trình
                      </button>
                    </div>
                  )}
                  {detail && (
                    <>
                      <div className={css.actions}>
                        {(
                          [
                            ['START', 'start', 'Ghi nhận bắt đầu'],
                            ['END', 'end', 'Ghi nhận kết thúc'],
                            ['RECORD_COMPLETED', 'record-completed', 'Ghi nhận trận đã kết thúc'],
                            ['CORRECT_TIMES', 'correct-times', 'Sửa thời gian đã ghi nhận'],
                          ] as const
                        )
                          .filter(([action]) => detail.allowedActions.includes(action))
                          .map(([key, action, label]) => (
                            <button
                              key={key}
                              disabled={guard.dirty || guard.locked}
                              onClick={() => {
                                setProgression(action);
                                setGuard({ dirty: true, locked: false });
                              }}
                            >
                              {label}
                            </button>
                          ))}
                      </div>
                      <OfficialCorrectionEditor
                        detail={detail}
                        summary={summary}
                        onUpdated={changed}
                        onGuardChange={setGuard}
                        onAccessLost={lost}
                      />
                      <MatchReportEditor
                        key={detail.id}
                        detail={detail}
                        onUpdated={changed}
                        onGuardChange={setGuard}
                        onAccessLost={lost}
                      />
                      {detail.baseOfficialReportVersionId ? (
                        <OfficialCorrectionReview
                          detail={detail}
                          onUpdated={changed}
                          onGuardChange={setReviewGuard}
                          onAccessLost={lost}
                        />
                      ) : (
                        <MatchReportReview
                          detail={detail}
                          onUpdated={changed}
                          onGuardChange={setReviewGuard}
                          onAccessLost={lost}
                        />
                      )}
                      {correctionDialog && summary && (
                        <CreateOfficialCorrectionDialog
                          open={!!correctionDialog}
                          mode={correctionDialog}
                          summary={summary}
                          predecessor={correctionDialog === 'successor' ? detail : undefined}
                          onCreated={(fresh) => {
                            setCorrectionDialog(undefined);
                            openCreatedDraft(fresh);
                          }}
                          onReload={() => {
                            setCorrectionDialog(undefined);
                            setAttempt((n) => n + 1);
                          }}
                          onClose={() => setCorrectionDialog(undefined)}
                          onGuardChange={setGuard}
                          onAccessLost={lost}
                        />
                      )}
                      {progression && (
                        <ActualProgressionDialog
                          detail={detail}
                          action={progression}
                          onClose={() => {
                            setProgression(undefined);
                            setGuard({ dirty: false, locked: false });
                          }}
                          onUpdated={changed}
                          onGuardChange={setGuard}
                          onAccessLost={lost}
                        />
                      )}
                    </>
                  )}
                </>
              )}
            </>
          )}
        </>
      )}
      <WorkspaceDialog
        open={!!pending || blocker.state === 'blocked'}
        title={guard.locked ? 'Đang chờ xác minh kết quả' : 'Bỏ thay đổi chưa lưu?'}
        footer={null}
        onCancel={() => {
          setPending(undefined);
          if (blocker.state === 'blocked') blocker.reset();
        }}
      >
        <p>
          {guard.locked
            ? 'Giữ nguyên yêu cầu đang xử lý; hoàn tất xác minh trước khi rời trang.'
            : 'Nội dung chưa lưu sẽ bị bỏ khi chuyển trang.'}
        </p>
        <div className={css.actions}>
          <button
            onClick={() => {
              setPending(undefined);
              if (blocker.state === 'blocked') blocker.reset();
            }}
          >
            Tiếp tục chỉnh sửa
          </button>
          {!guard.locked && (
            <button
              onClick={() => {
                bypass.current = true;
                setGuard({ dirty: false, locked: false });
                setReviewGuard({ dirty: false, locked: false });
                if (blocker.state === 'blocked') blocker.proceed();
                else pending?.run();
                setPending(undefined);
                queueMicrotask(() => {
                  bypass.current = false;
                });
              }}
            >
              Bỏ thay đổi và tiếp tục
            </button>
          )}
        </div>
      </WorkspaceDialog>
    </section>
  );
}
function MatchChooser({
  seasonId,
  onSelect,
}: {
  seasonId: string;
  onSelect: (id: string) => void;
}) {
  const [filters, setFilters] = useState({
    roundNumber: '',
    clubId: '',
    matchState: '',
    resultState: '',
  });
  const [page, setPage] = useState(1);
  const [choices, setChoices] = useState<ResultMatchRow[]>();
  const [choicesError, setChoicesError] = useState(false);
  const [choicesAttempt, setChoicesAttempt] = useState(0);
  const { client } = useSession();
  useEffect(() => {
    let active = true;
    const api = new ResultsClient(client);
    void allPages((n) => api.matches(seasonId, { page: n, pageSize: 100 }))
      .then((rows) => {
        if (active) {
          setChoices(rows);
          setChoicesError(false);
        }
      })
      .catch(() => {
        if (active) setChoicesError(true);
      });
    return () => {
      active = false;
    };
  }, [client, seasonId, choicesAttempt]);
  const query = new URLSearchParams({ page: String(page), pageSize: '20' });
  for (const [key, value] of Object.entries(filters)) if (value) query.set(key, value);
  const list = useAdminList<ResultMatchRow[], PageMeta>(
    `/seasons/${seasonId}/result-matches?${query}`,
  );
  const clubs = [
    ...new Map(
      (choices ?? []).flatMap((m) => [m.homeClub, m.awayClub]).map((c) => [c.id, c]),
    ).values(),
  ];
  const states = {
    NOT_STARTED: 'Chưa bắt đầu',
    POSTPONED: 'Hoãn',
    IN_PROGRESS: 'Đang thi đấu',
    ENDED: 'Đã kết thúc',
  };
  return (
    <section className={css.panel}>
      <div className={`${css.grid} ${css.filters}`}>
        <AdminSelect
          label="Vòng đấu"
          hideLabel={false}
          value={filters.roundNumber}
          options={[
            { value: '', label: 'Tất cả vòng đấu' },
            ...[...new Set((choices ?? []).map((m) => m.roundNumber))]
              .sort((a, b) => a - b)
              .map((n) => ({ value: String(n), label: `Vòng ${n}` })),
          ]}
          onChange={(value) => {
            setFilters((f) => ({ ...f, roundNumber: value }));
            setPage(1);
          }}
        />
        <AdminSelect
          label="Câu lạc bộ"
          hideLabel={false}
          value={filters.clubId}
          options={[
            { value: '', label: 'Tất cả câu lạc bộ' },
            ...clubs.map((c) => ({ value: c.id, label: `${c.abbreviation} · ${c.name}` })),
          ]}
          onChange={(value) => {
            setFilters((f) => ({ ...f, clubId: value }));
            setPage(1);
          }}
        />
        <AdminSelect
          label="Trạng thái trận"
          hideLabel={false}
          value={filters.matchState}
          options={[
            { value: '', label: 'Tất cả trạng thái trận' },
            ...Object.entries(states).map(([value, label]) => ({ value, label })),
          ]}
          onChange={(value) => {
            setFilters((f) => ({ ...f, matchState: value }));
            setPage(1);
          }}
        />
        <AdminSelect
          label="Kết quả"
          hideLabel={false}
          value={filters.resultState}
          options={[
            { value: '', label: 'Tất cả kết quả' },
            { value: 'NONE', label: 'Chưa có biên bản' },
            { value: 'UNOFFICIAL', label: 'Chưa chính thức' },
            { value: 'OFFICIAL', label: 'Chính thức' },
          ]}
          onChange={(value) => {
            setFilters((f) => ({ ...f, resultState: value }));
            setPage(1);
          }}
        />
      </div>
      <ListFeedback
        loading={list.loading}
        error={list.error}
        empty={list.data?.length === 0}
        onRetry={() => {
          list.reload();
          setChoicesAttempt((n) => n + 1);
        }}
      />
      {choicesError && (
        <p role="alert">
          Chưa tải được lựa chọn vòng đấu và câu lạc bộ.{' '}
          <button onClick={() => setChoicesAttempt((n) => n + 1)}>Tải lại bộ lọc</button>
        </p>
      )}
      {list.data && (
        <>
          <div className={css.tableScroll}>
            <table className={`${css.table} ${css.matches}`} aria-label="Các trận đấu">
              <thead>
                <tr>
                  <th>Trận đấu</th>
                  <th>Giờ dự kiến</th>
                  <th>Diễn biến thực tế</th>
                  <th>Kết quả chính thức</th>
                  <th>Biên bản chờ xác nhận</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {list.data.map((m) => (
                  <tr key={m.id}>
                    <td>
                      Vòng {m.roundNumber}
                      <br />
                      {m.homeClub.abbreviation} – {m.awayClub.abbreviation}
                    </td>
                    <td>
                      {formatResultInstant(m.schedule?.scheduledAt ?? null)}
                      <br />
                      {m.schedule?.stadium?.name}
                    </td>
                    <td>{states[m.state]}</td>
                    <td>
                      {m.officialScore
                        ? `${m.officialScore.home} – ${m.officialScore.away}`
                        : m.resultState === 'UNOFFICIAL'
                          ? 'Chưa chính thức'
                          : 'Chưa có biên bản'}
                    </td>
                    <td>{m.pendingVersionId ? 'Chờ xác nhận' : 'Không có'}</td>
                    <td>
                      <button
                        disabled={list.loading || !!list.error}
                        onClick={() => onSelect(m.id)}
                      >
                        Mở biên bản {m.homeClub.abbreviation} – {m.awayClub.abbreviation}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {list.meta && <Pagination data={{ items: list.data, ...list.meta }} change={setPage} />}
        </>
      )}
    </section>
  );
}
