import { GenerationDialog } from './GenerationDialog';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { HttpFailure } from '../../shared/http/client';
import { isSchedulingReadLoss } from './scheduling-access';
import { Link, useBlocker, useNavigate, useParams } from 'react-router';
import { useSession } from '../../shared/http/use-session';

import { AdminSelect } from '../accounts/AdminSelect';
import { ListFeedback, Pagination } from '../accounts/AdminLists';
import { WorkspaceDialog } from '../accounts/WorkspaceDialog';
import { useAdminList } from '../accounts/use-admin-list';

import shared from '../accounts/Administration.module.css';
import css from './Scheduling.module.css';
import { ScheduleDraftEditor } from './ScheduleDraftEditor';
import { InitialScheduleReview, InitialScheduleFacts } from './InitialScheduleReview';
import { ScheduleHistory } from './ScheduleHistory';
import { ScheduleChangesPage } from './ScheduleChangesPage';
import {
  schedulingChoices,
  scheduleStateLabels,
  formatOperationalTimestamp,
  type SchedulingSeason,
  type ScheduleDetail,
  type ScheduleVersion,
  type PageMeta,
  type SchedulingGuard,
} from './scheduling-model';

const seasonPath = (id: string) => `/workspace/seasons/${encodeURIComponent(id)}/schedules`;
export function SchedulingWorkspace() {
  const { seasonId } = useParams();
  return <Workspace key={seasonId ?? 'chooser'} seasonId={seasonId} />;
}
function Workspace({ seasonId }: { seasonId?: string }) {
  const { client, epoch } = useSession();
  const [seasons, setSeasons] = useState<SchedulingSeason[]>();
  const [error, setError] = useState<string>();
  const [forbidden, setForbidden] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [guard, setGuard] = useState<SchedulingGuard>({ dirty: false, locked: false });
  const [view, setView] = useState<'initial' | 'current' | 'changes'>('initial');
  const [discardEpoch, setDiscardEpoch] = useState(0);
  const [pending, setPending] = useState<{ run: () => void }>();
  const [guardNotice, setGuardNotice] = useState<string>();
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      (guard.dirty || guard.locked) &&
      currentLocation.pathname + currentLocation.search !==
        nextLocation.pathname + nextLocation.search,
  );
  const navigate = useNavigate();
  function requestNavigation(run: () => void) {
    if (guard.locked) {
      setGuardNotice('Đang xử lý hoặc chờ xác minh kết quả. Vui lòng giữ nguyên nội dung.');
      return;
    }
    if (guard.dirty) setPending({ run });
    else run();
  }
  useEffect(() => {
    function beforeUnload(event: BeforeUnloadEvent) {
      if (guard.dirty || guard.locked) {
        event.preventDefault();
        event.returnValue = '';
      }
    }
    window.addEventListener('beforeunload', beforeUnload);
    return () => {
      window.removeEventListener('beforeunload', beforeUnload);
    };
  }, [guard]);
  useEffect(() => {
    let active = true;
    void schedulingChoices<SchedulingSeason>(
      client,
      '/schedule-seasons',
      (data) => data as SchedulingSeason[],
    )
      .then((items) => {
        if (active) {
          setForbidden(false);
          setSeasons(items);
        }
      })
      .catch((e: unknown) => {
        if (!active) return;
        if (isSchedulingReadLoss(e)) {
          setSeasons(undefined);
          setForbidden(true);
          setError(undefined);
        } else {
          setError(e instanceof Error ? e.message : 'Không thể tải mùa giải.');
        }
      });
    return () => {
      active = false;
    };
  }, [client, epoch, attempt]);
  const selected = seasons?.find((s) => s.id === seasonId);
  return (
    <section className={css.page} aria-label="Lập lịch thi đấu">
      <header className={css.heading}>
        <div>
          <h1 className={shared.pageTitle}>Lập lịch thi đấu</h1>
          <p>Chuẩn bị và kiểm tra lịch thi đấu của mùa giải.</p>
        </div>
        <div className={css.seasonPicker}>
          <strong>Mùa giải</strong>
          <AdminSelect
            label="Mùa giải"
            value={selected?.id ?? ''}
            disabled={guard.locked}
            options={[
              { value: '', label: 'Chọn mùa giải' },
              ...(seasons ?? []).map((s) => ({ value: s.id, label: s.name })),
            ]}
            onChange={(id) => void navigate(id ? seasonPath(id) : '/workspace/seasons/schedules')}
          />
          {selected && (
            <span className={css.badge}>{selected.state === 'OPEN' ? 'Đang mở' : 'Đã đóng'}</span>
          )}
        </div>
      </header>
      <ListFeedback
        loading={!seasons && !error && !forbidden}
        error={error}
        onRetry={() => {
          setError(undefined);
          setAttempt((n) => n + 1);
        }}
      />
      {forbidden && (
        <section className={css.empty}>
          <p role="alert">Bạn không có quyền truy cập chức năng lập lịch thi đấu.</p>
          <Link to="/workspace">Quay lại không gian làm việc</Link>
        </section>
      )}
      {!forbidden &&
        seasons &&
        !seasonId &&
        (seasons.length === 0 ? (
          <section className={css.empty}>
            <p>Chưa có mùa giải nào thuộc phạm vi lập lịch của bạn.</p>
          </section>
        ) : (
          <ul className={css.seasonChoices}>
            {seasons.map((s) => (
              <li key={s.id}>
                <Link to={seasonPath(s.id)}>{s.name}</Link>
                <span>{s.code}</span>
              </li>
            ))}
          </ul>
        ))}
      {guardNotice && <p role="alert">{guardNotice}</p>}
      {!forbidden &&
        seasons &&
        seasonId &&
        (selected ? (
          <>
            <nav className={css.tabs} aria-label="Quy trình lịch thi đấu">
              {(
                [
                  ['current', 'Lịch chính thức'],
                  ['initial', 'Bản lịch ban đầu'],
                  ['changes', 'Đề nghị điều chỉnh'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  aria-pressed={view === key}
                  disabled={guard.locked}
                  onClick={() => {
                    if (key !== view)
                      requestNavigation(() => {
                        if (guard.dirty) setDiscardEpoch((n) => n + 1);
                        setView(key);
                      });
                  }}
                >
                  {label}
                </button>
              ))}
            </nav>
            {view === 'initial' ? (
              <Versions
                season={selected}
                guard={guard}
                onGuardChange={setGuard}
                requestNavigation={requestNavigation}
              />
            ) : (
              <ScheduleChangesPage
                key={`${selected.id}:${discardEpoch}`}
                onViewChange={() => setView('changes')}
                season={selected}
                view={view}
                guard={guard}
                onGuardChange={setGuard}
                requestNavigation={requestNavigation}
              />
            )}
          </>
        ) : (
          <section className={css.empty}>
            <p role="alert">Bạn chưa có quyền lập lịch cho mùa giải này.</p>
            <Link to="/workspace/seasons/schedules">Chọn mùa giải khác</Link>
          </section>
        ))}
      <WorkspaceDialog
        width={600}
        className={css.dialog}
        open={!!pending || blocker.state === 'blocked'}
        zIndex={1200}
        title={guard.locked ? 'Đang chờ xác minh kết quả' : 'Bỏ thay đổi chưa lưu?'}
        okText="Bỏ thay đổi và tiếp tục"
        cancelText={guard.locked ? 'Tiếp tục xác minh' : 'Tiếp tục chỉnh sửa'}
        okButtonProps={{ disabled: guard.locked }}
        onCancel={() => {
          setPending(undefined);
          if (blocker.state === 'blocked') blocker.reset();
        }}
        onOk={() => {
          const action = pending;
          if (guard.locked) return;
          setPending(undefined);
          setGuard({ dirty: false, locked: false });
          if (blocker.state === 'blocked') blocker.proceed();
          else action?.run();
        }}
      >
        <p>
          {guard.locked
            ? 'Yêu cầu đang xử lý hoặc chưa rõ kết quả. Giữ nguyên nội dung và tiếp tục xác minh trước khi rời màn hình.'
            : 'Các chỉnh sửa trên mọi trang của bản nháp sẽ bị bỏ. Dữ liệu đã lưu được giữ nguyên.'}
        </p>
      </WorkspaceDialog>
    </section>
  );
}
function Versions({
  season,
  guard,
  onGuardChange,
  requestNavigation,
}: {
  season: SchedulingSeason;
  guard: SchedulingGuard;
  onGuardChange: (guard: SchedulingGuard) => void;
  requestNavigation: (run: () => void) => void;
}) {
  const { client } = useSession();
  const [versionsPage, setVersionsPage] = useState(1);
  const list = useAdminList<ScheduleVersion[], PageMeta>(
    `/seasons/${season.id}/schedule-versions?page=${versionsPage}&pageSize=20`,
  );
  const [selectedId, setSelectedId] = useState<string>();
  const id =
    selectedId ??
    list.data?.[0]?.currentDraftVersionId ??
    list.data?.[0]?.currentApprovedVersionId ??
    list.data?.at(-1)?.id;
  const [detail, setDetail] = useState<ScheduleDetail>();
  const [detailFailure, setDetailFailure] = useState<{ id: string; message: string }>();
  const detailError = detailFailure?.id === id ? detailFailure?.message : undefined;
  const [detailAttempt, setDetailAttempt] = useState(0);
  const [generation, setGeneration] = useState(false);
  const [copying, setCopying] = useState(false);
  const [editorEpoch, setEditorEpoch] = useState(0);
  const [editorGuard, setEditorGuard] = useState<SchedulingGuard>({ dirty: false, locked: false });
  const [reviewGuard, setReviewGuard] = useState<SchedulingGuard>({ dirty: false, locked: false });
  const [denied, setDenied] = useState(false);
  const onAccessLost = useCallback(() => {
    setDenied(true);
    setDetail(undefined);
    setEditorGuard({ dirty: false, locked: false });
    setReviewGuard({ dirty: false, locked: false });
  }, []);
  const [reviewKey, setReviewKey] = useState(0);
  const { reload: reloadVersions } = list;
  const reviewActions = useMemo(
    () =>
      detail ? (
        <InitialScheduleReview
          key={`${detail.id}:${reviewKey}`}
          inlineActions
          detail={detail}
          seasonName={season.name}
          editorGuard={editorGuard}
          onGuardChange={setReviewGuard}
          onAccessLost={onAccessLost}
          onUpdated={(updated) => {
            setDetail(updated);
            reloadVersions();
            setEditorEpoch((n) => n + 1);
            setReviewKey((n) => n + 1);
          }}
        />
      ) : null,
    [detail, reviewKey, season.name, editorGuard, onAccessLost, reloadVersions],
  );
  // Guard updates must not rebuild the dense allocation canvas when its content is unchanged.
  const editor = useMemo(
    () =>
      detail ? (
        <ScheduleDraftEditor
          key={`${detail.id}:${editorEpoch}`}
          detail={detail}
          onRegenerate={() => setGeneration(true)}
          onReload={setDetail}
          onGuardChange={setEditorGuard}
          externalLocked={reviewGuard.locked}
          onAccessLost={onAccessLost}
          footerActions={reviewActions}
          history={
            <ScheduleHistory
              key={`${detail.id}:${detail.revision}:${editorEpoch}`}
              kind="version"
              targetId={detail.id}
              onAccessLost={onAccessLost}
            />
          }
          onSaved={async (revision) => {
            setDetail(
              (current) =>
                current && {
                  ...current,
                  revision,
                  reviewedContentDigest: undefined,
                  currentBasisDigest: undefined,
                },
            );
            try {
              const fresh = (
                await client.request<ScheduleDetail>(`/schedule-versions/${detail.id}`)
              ).data;
              if (fresh.id !== detail.id || fresh.revision !== revision)
                throw new Error('Bản đã lưu đã thay đổi. Vui lòng tải lại để xem xét.');
              setDetail(fresh);
              setDetailFailure(undefined);
            } catch (error) {
              if (error instanceof HttpFailure && [403, 404].includes(error.status)) {
                onAccessLost();
                return;
              }
              setDetailFailure({
                id: detail.id,
                message: error instanceof Error ? error.message : 'Không thể tải lại bản đã lưu.',
              });
            }
          }}
        />
      ) : null,
    [detail, editorEpoch, reviewGuard.locked, onAccessLost, client, reviewActions],
  );
  useEffect(() => {
    onGuardChange({
      dirty: !denied && list.status !== 403 && (editorGuard.dirty || reviewGuard.dirty),
      locked: !denied && list.status !== 403 && (editorGuard.locked || reviewGuard.locked),
    });
  }, [editorGuard, reviewGuard, onGuardChange, denied, list.status]);
  useEffect(() => {
    if (!id) return;
    let active = true;
    void client
      .request<ScheduleDetail>(`/schedule-versions/${id}`)
      .then((r) => {
        if (active) {
          setDetail(r.data);
          setDetailFailure(undefined);
        }
      })
      .catch((e: unknown) => {
        if (active && isSchedulingReadLoss(e)) {
          onAccessLost();
          return;
        }
        if (active)
          setDetailFailure({
            id,
            message: e instanceof Error ? e.message : 'Không thể tải phiên bản.',
          });
      });
    return () => {
      active = false;
    };
  }, [client, id, detailAttempt, onAccessLost]);
  if (denied || list.status === 403)
    return (
      <section className={css.empty}>
        <p role="alert">Bạn không còn quyền xem lịch của mùa giải này.</p>
        <Link to="/workspace/seasons/schedules">Chọn mùa giải khác</Link>
      </section>
    );
  return (
    <>
      <ListFeedback loading={list.loading} error={list.error} onRetry={list.reload} />
      {!!list.data?.length && (
        <nav className={css.versions} aria-label="Phiên bản lịch">
          {list.data.map((v) => (
            <button
              disabled={guard.locked}
              aria-current={v.id === id ? 'true' : undefined}
              key={v.id}
              onClick={() => {
                if (v.id !== id) requestNavigation(() => setSelectedId(v.id));
              }}
            >
              Phiên bản {v.versionNumber}
              <span>{scheduleStateLabels[v.state]}</span>
            </button>
          ))}
        </nav>
      )}
      {!!list.data?.length && list.meta && list.meta.total > list.meta.pageSize && (
        <div role="group" aria-label="Phân trang phiên bản lịch">
          <Pagination
            data={{ items: list.data, ...list.meta }}
            change={(page) => {
              if (id) setSelectedId(id);
              setVersionsPage(page);
            }}
          />
        </div>
      )}
      {!list.loading && !list.error && list.data?.length === 0 && (
        <div className={css.empty}>
          <p>Chưa có bản nháp lịch thi đấu.</p>
          {season.capabilities.canPrepare && (
            <button className={shared.primary} onClick={() => setGeneration(true)}>
              Sinh lịch nháp
            </button>
          )}
        </div>
      )}
      {id && (
        <ListFeedback
          loading={detail?.id !== id && !detailError}
          error={detailError}
          onRetry={() => {
            setDetailFailure(undefined);
            setDetailAttempt((n) => n + 1);
          }}
        />
      )}
      {detail && detail.id === id && (
        <article className={css.canvas}>
          <header className={css.canvasHeading}>
            <div>
              <h2>
                {scheduleStateLabels[detail.state]} · Phiên bản {detail.versionNumber}
              </h2>
              <p>
                {detail.participationBasis.length} câu lạc bộ ·{' '}
                {2 * (detail.participationBasis.length - 1)} vòng · {detail.totalFixtures} trận đấu
              </p>
              <p>Tạo ngày {formatOperationalTimestamp(detail.createdAt)}</p>
              {detail.replacementReason && <p>Lý do tạo phiên bản: {detail.replacementReason}</p>}
              {detail.currentApprovedVersionId === detail.id && (
                <p className={`${css.badge} ${css.badgeSuccess}`}>Lịch ban đầu chính thức</p>
              )}
            </div>
            {season.capabilities.canPrepare &&
              !detail.currentDraftVersionId &&
              !detail.currentApprovedVersionId &&
              ['RETURNED', 'WITHDRAWN', 'REJECTED'].includes(detail.state) && (
                <button disabled={guard.locked} onClick={() => setCopying(true)}>
                  Tạo bản nháp kế tiếp
                </button>
              )}
          </header>
          {(detail.submittedAt || detail.preparedByPerson) && (
            <InitialScheduleFacts detail={detail} />
          )}
          {editor}
        </article>
      )}
      {(generation || copying) && (
        <GenerationDialog
          seasonId={season.id}
          copy={copying}
          version={copying ? detail : detail?.capabilities.canRegenerate ? detail : undefined}
          onBusyChange={(locked) => onGuardChange({ ...guard, locked })}
          onCancel={() => {
            setGeneration(false);
            setCopying(false);
          }}
          onCreated={(created) => {
            setGeneration(false);
            setCopying(false);
            setSelectedId(created);
            list.reload();
            setDetailAttempt((n) => n + 1);
          }}
          onReviewCurrent={(current) => {
            setGeneration(false);
            setCopying(false);
            requestNavigation(() => {
              setSelectedId(current.id);
              setDetail(current);
              setEditorEpoch((n) => n + 1);
              list.reload();
            });
          }}
        />
      )}
    </>
  );
}
