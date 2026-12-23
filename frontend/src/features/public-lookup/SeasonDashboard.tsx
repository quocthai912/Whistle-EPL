import { useContext, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { formatDisplayDate } from '../../shared/date-format';
import { HttpClient, type HttpFailure } from '../../shared/http/client';
import SessionContext from '../../shared/http/session-context';
import { SessionStore } from '../../shared/http/session-store';
import { ClubLogo } from '../clubs/ClubLogo';
import { PlayerPortrait } from '../players/PlayerPortrait';
import table from '../results/Results.module.css';
import { readDetail } from './public-api';
import type {
  PublicBlock,
  PublicDashboard,
  PublicDashboardCounters,
  PublicDashboardPreview,
  PublicLeaderPreview,
  PublicMatch,
  PublicPlayerStatistics,
  PublicResponse,
  PublicStanding,
  SeasonOverview as SeasonOverviewData,
} from './public-model';
import { loadedTime, seasonState } from './season-display';
import css from './PublicLookup.module.css';

type BlockGroup = 'all' | 'season' | 'matches' | 'statistics';
type RefreshableBlockKey = Exclude<keyof PublicDashboard, 'news'>;
type BlockErrorState = Extract<PublicBlock<unknown>, { state: 'error' }>;
type BlockRefreshErrors = Partial<Record<RefreshableBlockKey, BlockErrorState>>;

const GROUP_KEYS: Record<BlockGroup, readonly RefreshableBlockKey[]> = {
  all: [
    'season',
    'counters',
    'upcoming',
    'postponed',
    'recentResults',
    'standings',
    'scoringLeaders',
    'cleanSheetLeaders',
    'profileNavigation',
  ],
  season: ['season', 'profileNavigation'],
  matches: ['counters', 'upcoming', 'postponed', 'recentResults'],
  statistics: ['standings', 'scoringLeaders', 'cleanSheetLeaders'],
};

type DashboardState = {
  seasonId: string;
  data?: PublicDashboard;
  blockErrors: BlockRefreshErrors;
  fatalError?: HttpFailure;
  transientError?: { group: BlockGroup; error: HttpFailure };
  loading: boolean;
  retryingGroup: BlockGroup | null;
};

function LoadedStamp({ loadedAt }: { loadedAt: string }) {
  return (
    <small className={css.dashboardTimestamp}>Tải lúc {loadedTime(loadedAt)} (giờ Việt Nam)</small>
  );
}

function hasUsableBlockData(block: PublicBlock<unknown>): boolean {
  return block.state === 'ready' || block.state === 'empty';
}

function mergeDashboardResponse(
  previous: PublicDashboard,
  prevErrors: BlockRefreshErrors,
  fresh: PublicDashboard,
  group: BlockGroup,
): { data: PublicDashboard; blockErrors: BlockRefreshErrors } {
  const nextData: Record<string, PublicBlock<unknown>> = { ...previous };
  const nextErrors: BlockRefreshErrors = { ...prevErrors };
  for (const key of GROUP_KEYS[group]) {
    const incoming = fresh[key];
    if (incoming.state === 'error' && hasUsableBlockData(previous[key])) {
      nextData[key] = previous[key];
      nextErrors[key] = incoming;
    } else {
      nextData[key] = incoming;
      delete nextErrors[key];
    }
  }
  if (group === 'all') {
    nextData.news = fresh.news;
  }
  return { data: nextData as PublicDashboard, blockErrors: nextErrors };
}

function SeasonSummaryCard({
  data,
  asOf,
  loadedAt,
}: {
  data: SeasonOverviewData;
  asOf: string;
  loadedAt: string;
}) {
  return (
    <div className={css.dashboardSeasonGrid}>
      <div>
        <strong>{data.competitionName}</strong>
        <h1>{data.name}</h1>
        <p>
          {seasonState(data, asOf)} · {formatDisplayDate(data.startDate)} –{' '}
          {formatDisplayDate(data.endDate)}
        </p>
        <small>Thông tin tải lúc {loadedTime(loadedAt)} (giờ Việt Nam)</small>
      </div>
      <dl className={css.dashboardSeasonMeta}>
        <div>
          <dt>CLB đã duyệt</dt>
          <dd>{data.approvedClubCount}</dd>
        </div>
        <div>
          <dt>Vòng đã công bố</dt>
          <dd>{data.publishedRoundCount}</dd>
        </div>
        <div>
          <dt>Trận đã công bố</dt>
          <dd>{data.publishedFixtureCount}</dd>
        </div>
        {data.configuredSize !== undefined && (
          <div>
            <dt>Quy mô cấu hình</dt>
            <dd>{data.configuredSize} CLB</dd>
          </div>
        )}
      </dl>
    </div>
  );
}

function BlockStatusNotice({
  block,
  refreshError,
  loading,
  loadingLabel,
  errorLabel,
  onRetry,
}: {
  block?: PublicBlock<unknown>;
  refreshError?: BlockErrorState;
  loading: boolean;
  loadingLabel: string;
  errorLabel: string;
  onRetry: () => void;
}) {
  if (loading) return <p role="status">{loadingLabel}</p>;
  if (refreshError) {
    return (
      <div className={css.dashboardAlert} role="alert">
        <span>{errorLabel} Dữ liệu hiển thị bên dưới là từ lần tải thành công trước đó.</span>
        <button type="button" onClick={onRetry}>
          Thử lại
        </button>
      </div>
    );
  }
  if (!block) return null;
  if (block.state === 'unavailable' && block.reason === 'STATISTICS_NOT_READY') {
    return (
      <div className={css.dashboardNotice} role="status">
        <span>Chưa đủ dữ liệu để tổng hợp thống kê.</span>
        <button type="button" onClick={onRetry}>
          Làm mới
        </button>
      </div>
    );
  }
  if (block.state === 'error') {
    return (
      <div className={css.dashboardAlert} role="alert">
        <span>{errorLabel}</span>
        <button type="button" onClick={onRetry}>
          Thử lại
        </button>
      </div>
    );
  }
  return null;
}

function MatchPreviewRow({
  seasonId,
  match,
  showResult,
}: {
  seasonId: string;
  match: PublicMatch;
  showResult?: boolean;
}) {
  const { officialResult: result, previousSchedule: prior } = match;
  return (
    <li className={css.dashboardMatchRow}>
      <div className={css.dashboardMatchTop}>
        <small>Vòng {match.roundNumber}</small>
        <small>
          {showResult && result
            ? loadedTime(result.actualKickoff)
            : match.scheduledAt
              ? loadedTime(match.scheduledAt)
              : 'Chưa có lịch mới'}
        </small>
      </div>
      <div className={css.dashboardMatchPairing}>
        <span className={css.team}>
          <ClubLogo
            small
            seasonId={seasonId}
            name={match.homeClub.name}
            logo={match.homeClub.logo}
          />
          {match.homeClub.name}
        </span>
        {showResult && result ? (
          <strong className={css.dashboardScore}>
            {result.homeScore} – {result.awayScore}
          </strong>
        ) : (
          <span className={css.dashboardVs}>–</span>
        )}
        <span className={css.team}>
          <ClubLogo
            small
            seasonId={seasonId}
            name={match.awayClub.name}
            logo={match.awayClub.logo}
          />
          {match.awayClub.name}
        </span>
      </div>
      <div className={css.dashboardMatchMeta}>
        <small>
          {match.stadium?.name ?? 'Chưa có sân thi đấu'}
          {prior ? ` · Lịch cũ: ${loadedTime(prior.scheduledAt)} · ${prior.stadium.name}` : ''}
        </small>
        <Link to={`/seasons/${seasonId}/matches/${match.id}`}>Chi tiết</Link>
      </div>
    </li>
  );
}

function LeaderBlock({
  title,
  metric,
  unit,
  emptyText,
  block,
  refreshError,
  seasonId,
  loading,
  fullPathFallback,
  onRetry,
}: {
  title: string;
  metric: 'goals' | 'cleanSheets';
  unit: string;
  emptyText: string;
  block?: PublicBlock<PublicLeaderPreview>;
  refreshError?: BlockErrorState;
  seasonId: string;
  loading: boolean;
  fullPathFallback: string;
  onRetry: () => void;
}) {
  const fullPath =
    block && (block.state === 'ready' || block.state === 'empty')
      ? block.data.fullViewPath
      : fullPathFallback;
  const noun = metric === 'goals' ? 'cầu thủ' : 'thủ môn';
  return (
    <div className={css.dashboardSubSection}>
      <div className={css.dashboardCardHeader}>
        <h3>{title}</h3>
        <Link to={fullPath}>
          {metric === 'goals' ? 'Xem tất cả ghi bàn' : 'Xem tất cả giữ sạch lưới'}
        </Link>
      </div>
      <BlockStatusNotice
        block={block}
        refreshError={refreshError}
        loading={loading}
        loadingLabel="Đang tải thống kê…"
        errorLabel={`Không thể tải ${title.toLowerCase()}.`}
        onRetry={onRetry}
      />
      {!loading && block?.state === 'empty' && (
        <>
          <LoadedStamp loadedAt={block.meta.loadedAt} />
          <p className={css.dashboardMuted}>{emptyText}</p>
        </>
      )}
      {!loading && block?.state === 'ready' && (
        <>
          <LoadedStamp loadedAt={block.meta.loadedAt} />
          {block.data.tiedLeaderCount > 1 && (
            <p className={css.dashboardTieNote}>
              Đồng dẫn đầu ({block.data.tiedLeaderCount} {noun} cùng {block.data.leadingTotal}{' '}
              {unit})
            </p>
          )}
          <ul className={css.dashboardList}>
            {block.data.items.map((player: PublicPlayerStatistics) => (
              <li key={player.id} className={css.dashboardLeaderRow}>
                <div className={css.clubIdentity}>
                  <PlayerPortrait
                    small
                    seasonId={seasonId}
                    name={player.officialDescriptionContexts.map((c) => c.fullName).join(' / ')}
                    portrait={player.portrait}
                  />
                  <div>
                    {player.officialDescriptionContexts.map(({ fullName, club }) => (
                      <div key={JSON.stringify([club.id, club.name, club.abbreviation, fullName])}>
                        <strong>{fullName}</strong> · {club.name}
                      </div>
                    ))}
                    {player.profileAvailable && (
                      <Link to={`/seasons/${seasonId}/players/${player.id}`}>Xem hồ sơ</Link>
                    )}
                  </div>
                </div>
                <strong className={css.dashboardLeaderValue}>
                  {player[metric]} {unit}
                </strong>
              </li>
            ))}
          </ul>
          {block.data.omittedLeaderCount > 0 && (
            <p className={css.dashboardRemaining}>
              Còn {block.data.omittedLeaderCount} {noun} đồng dẫn đầu khác.{' '}
              <Link to={block.data.fullViewPath}>Xem danh sách đầy đủ</Link>
            </p>
          )}
        </>
      )}
    </div>
  );
}

export function SeasonDashboard({
  initialSeason,
}: {
  initialSeason?: PublicResponse<SeasonOverviewData>;
}) {
  const { seasonId = '' } = useParams();
  const navigate = useNavigate();
  const session = useContext(SessionContext);
  const [fallbackClient] = useState(() => new HttpClient(new SessionStore()));
  const client = session?.client ?? fallbackClient;

  const [state, setState] = useState<DashboardState>(() => ({
    seasonId,
    blockErrors: {},
    loading: true,
    retryingGroup: null,
  }));
  const activeRequest = useRef<AbortController | null>(null);
  const mountedSeason = useRef(seasonId);
  const refreshSeq = useRef(0);

  function refresh(group: BlockGroup) {
    if (!seasonId) return;
    activeRequest.current?.abort();
    const controller = new AbortController();
    activeRequest.current = controller;
    const seq = ++refreshSeq.current;

    setState((prev) => {
      if (prev.seasonId === seasonId && prev.data) {
        return {
          ...prev,
          loading: false,
          retryingGroup: group,
          fatalError: undefined,
          transientError: undefined,
        };
      }
      return {
        seasonId,
        blockErrors: {},
        loading: true,
        retryingGroup: group === 'all' ? null : group,
      };
    });

    void readDetail(client, 'dashboard', seasonId, controller.signal)
      .then((response) => {
        if (
          controller.signal.aborted ||
          mountedSeason.current !== seasonId ||
          refreshSeq.current !== seq
        ) {
          return;
        }
        setState((prev) => {
          if (prev.seasonId === seasonId && prev.data) {
            const merged = mergeDashboardResponse(
              prev.data,
              prev.blockErrors,
              response.data,
              group,
            );
            return {
              seasonId,
              data: merged.data,
              blockErrors: merged.blockErrors,
              loading: false,
              retryingGroup: null,
            };
          }
          return {
            seasonId,
            data: response.data,
            blockErrors: {},
            loading: false,
            retryingGroup: null,
          };
        });
      })
      .catch((error: HttpFailure) => {
        if (
          controller.signal.aborted ||
          mountedSeason.current !== seasonId ||
          refreshSeq.current !== seq
        ) {
          return;
        }
        if (error.status === 404 || error.status === 400) {
          setState({
            seasonId,
            blockErrors: {},
            loading: false,
            retryingGroup: null,
            fatalError: error,
          });
          return;
        }
        setState((prev) =>
          prev.seasonId === seasonId && prev.data
            ? {
                ...prev,
                loading: false,
                retryingGroup: null,
                transientError: { group, error },
              }
            : {
                seasonId,
                blockErrors: {},
                loading: false,
                retryingGroup: null,
                fatalError: error,
              },
        );
      });
  }

  useEffect(() => {
    mountedSeason.current = seasonId;
    if (!seasonId) return;
    activeRequest.current?.abort();
    const controller = new AbortController();
    activeRequest.current = controller;
    const seq = ++refreshSeq.current;

    void readDetail(client, 'dashboard', seasonId, controller.signal)
      .then((response) => {
        if (
          controller.signal.aborted ||
          mountedSeason.current !== seasonId ||
          refreshSeq.current !== seq
        ) {
          return;
        }
        setState({
          seasonId,
          data: response.data,
          blockErrors: {},
          loading: false,
          retryingGroup: null,
        });
      })
      .catch((error: HttpFailure) => {
        if (
          controller.signal.aborted ||
          mountedSeason.current !== seasonId ||
          refreshSeq.current !== seq
        ) {
          return;
        }
        setState({
          seasonId,
          blockErrors: {},
          loading: false,
          retryingGroup: null,
          fatalError: error,
        });
      });

    return () => {
      controller.abort();
    };
  }, [client, seasonId]);

  const current = state.seasonId === seasonId ? state : undefined;
  const dashboard = current?.data;
  const blockErrors = current?.blockErrors ?? {};
  const loadingAll = !current || (current.loading && !dashboard);
  const seasonLoading =
    loadingAll || current?.retryingGroup === 'season' || current?.retryingGroup === 'all';
  const matchLoading =
    loadingAll || current?.retryingGroup === 'matches' || current?.retryingGroup === 'all';
  const statsLoading =
    loadingAll || current?.retryingGroup === 'statistics' || current?.retryingGroup === 'all';

  if (
    current?.fatalError &&
    (current.fatalError.status === 404 || current.fatalError.status === 400)
  ) {
    return (
      <section aria-label="Tổng quan mùa giải" className={css.dashboard}>
        <div className={css.dashboardCard} role="alert">
          <p>Không tìm thấy mùa giải.</p>
          <button type="button" onClick={() => navigate('/')}>
            Về mùa mặc định
          </button>
        </div>
      </section>
    );
  }

  const seasonBlock = dashboard?.season;
  const countersBlock = dashboard?.counters as PublicBlock<PublicDashboardCounters> | undefined;
  const upcomingBlock = dashboard?.upcoming as
    PublicBlock<PublicDashboardPreview<PublicMatch>> | undefined;
  const postponedBlock = dashboard?.postponed as
    PublicBlock<PublicDashboardPreview<PublicMatch>> | undefined;
  const recentBlock = dashboard?.recentResults as
    PublicBlock<PublicDashboardPreview<PublicMatch>> | undefined;
  const standingsBlock = dashboard?.standings as
    PublicBlock<PublicDashboardPreview<PublicStanding>> | undefined;
  const profileNav = dashboard?.profileNavigation;

  const fallbackSeason =
    !dashboard && initialSeason?.data.id === seasonId ? initialSeason : undefined;

  if (current?.fatalError && !dashboard && !fallbackSeason) {
    return (
      <section aria-label="Tổng quan mùa giải" className={css.dashboard}>
        <div className={css.dashboardAlert} role="alert">
          <span>Không thể tải tổng quan mùa giải.</span>
          <button type="button" onClick={() => refresh('all')}>
            Thử lại
          </button>
        </div>
      </section>
    );
  }

  if (loadingAll && !fallbackSeason) {
    return (
      <section aria-label="Tổng quan mùa giải" className={css.dashboard}>
        <p role="status">Đang tải tổng quan mùa giải…</p>
      </section>
    );
  }

  const lastStanding =
    standingsBlock?.state === 'ready'
      ? standingsBlock.data.items[standingsBlock.data.items.length - 1]
      : undefined;

  return (
    <section aria-label="Tổng quan mùa giải" className={css.dashboard}>
      <div className={css.dashboardToolbar}>
        <button type="button" onClick={() => refresh('all')}>
          Làm mới
        </button>
      </div>

      {current?.fatalError && !dashboard && (
        <div className={css.dashboardAlert} role="alert">
          <span>Không thể tải tổng quan mùa giải.</span>
          <button type="button" onClick={() => refresh('all')}>
            Thử lại
          </button>
        </div>
      )}

      {current?.transientError && dashboard && (
        <div className={css.dashboardAlert} role="alert">
          <span>
            Không thể cập nhật dữ liệu mới. Dữ liệu hiển thị là từ lần tải thành công trước đó.
          </span>
          <button type="button" onClick={() => refresh(current.transientError!.group)}>
            Thử lại
          </button>
        </div>
      )}

      {/* 1. Overview & counters (full width) */}
      <article
        className={`${css.dashboardCard} ${css.dashboardFull}`}
        aria-label="Thông tin mùa giải"
      >
        {seasonBlock?.state === 'ready' && !seasonLoading ? (
          <>
            <BlockStatusNotice
              block={seasonBlock}
              refreshError={blockErrors.season}
              loading={false}
              loadingLabel="Đang tải thông tin mùa giải…"
              errorLabel="Không thể tải thông tin mùa giải."
              onRetry={() => refresh('season')}
            />
            <SeasonSummaryCard
              data={seasonBlock.data}
              asOf={seasonBlock.meta.asOf}
              loadedAt={seasonBlock.meta.loadedAt}
            />
          </>
        ) : seasonBlock?.state === 'empty' && !seasonLoading ? (
          <>
            <BlockStatusNotice
              block={seasonBlock}
              refreshError={blockErrors.season}
              loading={false}
              loadingLabel="Đang tải thông tin mùa giải…"
              errorLabel="Không thể tải thông tin mùa giải."
              onRetry={() => refresh('season')}
            />
            <LoadedStamp loadedAt={seasonBlock.meta.loadedAt} />
            <p className={css.dashboardMuted}>Chưa có thông tin mùa giải.</p>
          </>
        ) : seasonBlock?.state === 'error' && !seasonLoading ? (
          <BlockStatusNotice
            block={seasonBlock}
            loading={false}
            loadingLabel="Đang tải thông tin mùa giải…"
            errorLabel="Không thể tải thông tin mùa giải."
            onRetry={() => refresh('season')}
          />
        ) : fallbackSeason ? (
          <SeasonSummaryCard
            data={fallbackSeason.data}
            asOf={fallbackSeason.meta.asOf}
            loadedAt={fallbackSeason.meta.loadedAt}
          />
        ) : (
          <p role="status">Đang tải thông tin mùa giải…</p>
        )}

        <div className={css.dashboardCountersSection}>
          <h2>Tiến độ trận đấu</h2>
          <BlockStatusNotice
            block={countersBlock}
            refreshError={blockErrors.counters}
            loading={matchLoading}
            loadingLabel="Đang tải bộ đếm trận đấu…"
            errorLabel="Không thể tải bộ đếm trận đấu."
            onRetry={() => refresh('matches')}
          />
          {!matchLoading && countersBlock?.state === 'empty' && (
            <>
              <LoadedStamp loadedAt={countersBlock.meta.loadedAt} />
              <p className={css.dashboardMuted}>Chưa có trận đấu được công bố.</p>
            </>
          )}
          {!matchLoading && countersBlock?.state === 'ready' && (
            <>
              <LoadedStamp loadedAt={countersBlock.meta.loadedAt} />
              <dl className={css.dashboardCounters}>
                <div>
                  <dt>Trận đã công bố</dt>
                  <dd>{countersBlock.data.published}</dd>
                </div>
                <div>
                  <dt>Đã có kết quả chính thức</dt>
                  <dd>{countersBlock.data.official}</dd>
                </div>
                <div>
                  <dt>Chưa thi đấu</dt>
                  <dd>{countersBlock.data.unplayed}</dd>
                  <small>
                    Trong đó {countersBlock.data.postponed} trận hoãn ·{' '}
                    {countersBlock.data.notStarted} chưa bắt đầu
                  </small>
                </div>
                <div>
                  <dt>Đang diễn ra</dt>
                  <dd>{countersBlock.data.inProgress}</dd>
                </div>
                <div>
                  <dt>Đã kết thúc, chờ kết quả chính thức</dt>
                  <dd>{countersBlock.data.endedUnofficial}</dd>
                </div>
              </dl>
            </>
          )}
        </div>
      </article>

      {/* 2. Upcoming/postponed fixtures and recent official results */}
      <article className={css.dashboardCard} aria-label="Sắp diễn ra">
        <div className={css.dashboardCardHeader}>
          <h2>Sắp diễn ra</h2>
          <Link to={`/seasons/${seasonId}/schedule`}>Xem lịch thi đấu</Link>
        </div>
        <BlockStatusNotice
          block={upcomingBlock}
          refreshError={blockErrors.upcoming}
          loading={matchLoading}
          loadingLabel="Đang tải lịch thi đấu sắp diễn ra…"
          errorLabel="Không thể tải lịch thi đấu sắp diễn ra."
          onRetry={() => refresh('matches')}
        />
        {!matchLoading && upcomingBlock?.state === 'empty' && (
          <>
            <LoadedStamp loadedAt={upcomingBlock.meta.loadedAt} />
            <p className={css.dashboardMuted}>Không có trận đấu sắp diễn ra có lịch đã duyệt.</p>
          </>
        )}
        {!matchLoading && upcomingBlock?.state === 'ready' && (
          <>
            <LoadedStamp loadedAt={upcomingBlock.meta.loadedAt} />
            <ul className={css.dashboardList}>
              {upcomingBlock.data.items.map((match) => (
                <MatchPreviewRow key={match.id} seasonId={seasonId} match={match} />
              ))}
            </ul>
            {upcomingBlock.data.remainingCount > 0 && (
              <p className={css.dashboardRemaining}>
                Còn {upcomingBlock.data.remainingCount} trận khác.{' '}
                <Link to={upcomingBlock.data.fullViewPath}>Xem toàn bộ lịch thi đấu</Link>
              </p>
            )}
          </>
        )}

        <div className={css.dashboardSubSection}>
          <h3>Trận hoãn chưa có lịch mới</h3>
          <BlockStatusNotice
            block={postponedBlock}
            refreshError={blockErrors.postponed}
            loading={matchLoading}
            loadingLabel="Đang tải trận hoãn…"
            errorLabel="Không thể tải danh sách trận hoãn."
            onRetry={() => refresh('matches')}
          />
          {!matchLoading && postponedBlock?.state === 'empty' && (
            <>
              <LoadedStamp loadedAt={postponedBlock.meta.loadedAt} />
              <p className={css.dashboardMuted}>Không có trận đấu bị hoãn.</p>
            </>
          )}
          {!matchLoading && postponedBlock?.state === 'ready' && (
            <>
              <LoadedStamp loadedAt={postponedBlock.meta.loadedAt} />
              <ul className={css.dashboardList}>
                {postponedBlock.data.items.map((match) => (
                  <MatchPreviewRow key={match.id} seasonId={seasonId} match={match} />
                ))}
              </ul>
              {postponedBlock.data.remainingCount > 0 && (
                <p className={css.dashboardRemaining}>
                  Còn {postponedBlock.data.remainingCount} trận hoãn khác.{' '}
                  <Link to={postponedBlock.data.fullViewPath}>Xem toàn bộ lịch thi đấu</Link>
                </p>
              )}
            </>
          )}
        </div>
      </article>

      <article className={css.dashboardCard} aria-label="Kết quả gần đây">
        <div className={css.dashboardCardHeader}>
          <h2>Kết quả gần đây</h2>
          <Link to={`/seasons/${seasonId}/matches`}>Xem tất cả trận đấu</Link>
        </div>
        <BlockStatusNotice
          block={recentBlock}
          refreshError={blockErrors.recentResults}
          loading={matchLoading}
          loadingLabel="Đang tải kết quả gần đây…"
          errorLabel="Không thể tải kết quả gần đây."
          onRetry={() => refresh('matches')}
        />
        {!matchLoading && recentBlock?.state === 'empty' && (
          <>
            <LoadedStamp loadedAt={recentBlock.meta.loadedAt} />
            <p className={css.dashboardMuted}>Chưa có kết quả chính thức.</p>
          </>
        )}
        {!matchLoading && recentBlock?.state === 'ready' && (
          <>
            <LoadedStamp loadedAt={recentBlock.meta.loadedAt} />
            <ul className={css.dashboardList}>
              {recentBlock.data.items.map((match) => (
                <MatchPreviewRow key={match.id} seasonId={seasonId} match={match} showResult />
              ))}
            </ul>
            {recentBlock.data.remainingCount > 0 && (
              <p className={css.dashboardRemaining}>
                Còn {recentBlock.data.remainingCount} kết quả khác.{' '}
                <Link to={recentBlock.data.fullViewPath}>Xem tất cả kết quả</Link>
              </p>
            )}
          </>
        )}
      </article>

      {/* 3. Standings & achievements */}
      <article className={css.dashboardCard} aria-label="Bảng xếp hạng">
        <div className={css.dashboardCardHeader}>
          <h2>Bảng xếp hạng</h2>
          <Link to={`/seasons/${seasonId}/standings`}>Xem bảng xếp hạng đầy đủ</Link>
        </div>
        <BlockStatusNotice
          block={standingsBlock}
          refreshError={blockErrors.standings}
          loading={statsLoading}
          loadingLabel="Đang tải bảng xếp hạng…"
          errorLabel="Không thể tải bảng xếp hạng."
          onRetry={() => refresh('statistics')}
        />
        {!statsLoading && standingsBlock?.state === 'empty' && (
          <>
            <LoadedStamp loadedAt={standingsBlock.meta.loadedAt} />
            <p className={css.dashboardMuted}>Chưa có câu lạc bộ trong bảng xếp hạng.</p>
          </>
        )}
        {!statsLoading && standingsBlock?.state === 'ready' && (
          <>
            <LoadedStamp loadedAt={standingsBlock.meta.loadedAt} />
            <div className={table.tableScroll} tabIndex={0}>
              <table
                aria-label="Bảng xếp hạng tóm tắt"
                className={`${table.table} ${css.dashboardStandingsTable}`}
              >
                <thead>
                  <tr>
                    <th scope="col">Hạng</th>
                    <th scope="col">Câu lạc bộ</th>
                    <th scope="col">Trận</th>
                    <th scope="col">HS</th>
                    <th scope="col">Điểm</th>
                  </tr>
                </thead>
                <tbody>
                  {standingsBlock.data.items.map((row) => (
                    <tr key={row.club.id}>
                      <td>
                        {row.sharedRank ? 'Đồng hạng ' : ''}
                        {row.rank}
                      </td>
                      <td>
                        <Link to={`/seasons/${seasonId}/clubs/${row.club.id}`}>
                          {row.club.name}
                        </Link>
                      </td>
                      <td>{row.played}</td>
                      <td>{row.goalDifference}</td>
                      <td>
                        <strong>{row.points}</strong>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {standingsBlock.data.remainingCount > 0 && (
              <p className={css.dashboardRemaining}>
                Còn {standingsBlock.data.remainingCount} câu lạc bộ khác
                {lastStanding?.sharedRank ? ' (có thể bao gồm câu lạc bộ đồng hạng)' : ''}.{' '}
                <Link to={standingsBlock.data.fullViewPath}>Xem bảng xếp hạng đầy đủ</Link>
              </p>
            )}
          </>
        )}
      </article>

      <article className={css.dashboardCard} aria-label="Thành tích nổi bật">
        <h2>Thành tích nổi bật</h2>
        <LeaderBlock
          title="Dẫn đầu ghi bàn"
          metric="goals"
          unit="bàn"
          emptyText="Chưa có cầu thủ ghi bàn."
          block={dashboard?.scoringLeaders}
          refreshError={blockErrors.scoringLeaders}
          seasonId={seasonId}
          loading={statsLoading}
          fullPathFallback={`/seasons/${seasonId}/statistics?kind=scorers`}
          onRetry={() => refresh('statistics')}
        />
        <LeaderBlock
          title="Dẫn đầu giữ sạch lưới"
          metric="cleanSheets"
          unit="trận"
          emptyText="Chưa có thủ môn giữ sạch lưới."
          block={dashboard?.cleanSheetLeaders}
          refreshError={blockErrors.cleanSheetLeaders}
          seasonId={seasonId}
          loading={statsLoading}
          fullPathFallback={`/seasons/${seasonId}/statistics?kind=cleanSheets`}
          onRetry={() => refresh('statistics')}
        />
      </article>

      {/* 4. Profile navigation & unavailable news */}
      <article className={css.dashboardCard} aria-label="Hồ sơ câu lạc bộ và cầu thủ">
        <h2>Hồ sơ câu lạc bộ và cầu thủ</h2>
        <BlockStatusNotice
          block={profileNav}
          refreshError={blockErrors.profileNavigation}
          loading={seasonLoading}
          loadingLabel="Đang tải liên kết hồ sơ…"
          errorLabel="Không thể tải liên kết hồ sơ."
          onRetry={() => refresh('season')}
        />
        {!seasonLoading && profileNav?.state === 'ready' && (
          <>
            <LoadedStamp loadedAt={profileNav.meta.loadedAt} />
            <p className={css.dashboardMuted}>
              Tra cứu danh sách câu lạc bộ và cầu thủ đã phê duyệt trong mùa giải.
            </p>
            <div className={css.dashboardNavLinks}>
              <Link to={profileNav.data.clubsPath}>Danh sách câu lạc bộ</Link>
              <Link to={profileNav.data.playersPath}>Danh sách cầu thủ</Link>
            </div>
          </>
        )}
        {!seasonLoading && profileNav?.state === 'empty' && (
          <>
            <LoadedStamp loadedAt={profileNav.meta.loadedAt} />
            <p className={css.dashboardMuted}>Chưa có liên kết hồ sơ.</p>
          </>
        )}
      </article>

      <article className={css.dashboardCard} aria-label="Tin tức và thông báo">
        <h2>Tin tức và thông báo</h2>
        <p className={css.dashboardMuted} role="status">
          Chức năng tin tức và thông báo hiện chưa được hỗ trợ.
        </p>
      </article>
    </section>
  );
}
