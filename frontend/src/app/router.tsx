import { ScheduleLookup } from '../features/public-lookup/ScheduleLookup';
import { MatchDetails } from '../features/public-lookup/MatchDetails';
import { ClubLookup } from '../features/public-lookup/ClubLookup';
import { ClubDetails } from '../features/public-lookup/ClubDetails';
import { SeasonOverview } from '../features/public-lookup/SeasonOverview';
import { PublicLookupLayout } from '../features/public-lookup/PublicLookupLayout';
import { Alert, Empty, Spin } from 'antd';
import { Link, Route, Routes, useParams } from 'react-router';
import { AuthRoute } from '../features/auth/auth-routes';

export function LoadingState() {
  return (
    <Spin tip="Đang tải...">
      <div style={{ minHeight: 80 }} />
    </Spin>
  );
}
export function EmptyState() {
  return <Empty description="Chưa có dữ liệu." />;
}
export function ErrorState() {
  return <Alert type="error" title="Không thể tải dữ liệu. Vui lòng thử lại." />;
}
function StagedPlayersRoute() {
  const { seasonId } = useParams();
  return (
    <section>
      <h1>Cầu thủ</h1>
      <p>Danh sách cầu thủ đang được triển khai ở giai đoạn tiếp theo.</p>
      {seasonId && (
        <p>
          <Link to={'/seasons/' + encodeURIComponent(seasonId) + '/clubs'}>
            Quay lại danh sách câu lạc bộ
          </Link>
        </p>
      )}
    </section>
  );
}

export function FoundationRouter() {
  return (
    <Routes>
      {/* Returning home must sample the current server default, even across Vietnam midnight. */}
      <Route path="/" element={<PublicLookupLayout key="default-season" />} />
      <Route path="/seasons/:seasonId" element={<PublicLookupLayout />}>
        <Route index element={<SeasonOverview />} />
        <Route path="schedule" element={<ScheduleLookup collection="schedule" />} />
        <Route path="matches" element={<ScheduleLookup collection="matches" />} />
        <Route path="matches/:matchId" element={<MatchDetails />} />
        <Route path="clubs" element={<ClubLookup />} />
        <Route path="clubs/:clubId" element={<ClubDetails />} />
        <Route path="players" element={<StagedPlayersRoute />} />
        <Route path="players/:playerId" element={<StagedPlayersRoute />} />
        {['standings', 'statistics'].map((path) => (
          <Route key={path} path={path} element={null} />
        ))}
      </Route>
      <Route path="/login" element={<AuthRoute page="login" />} />
      <Route path="/change-password" element={<AuthRoute page="change" />} />
      <Route path="/internal" element={<AuthRoute page="internal" />} />
      <Route path="/admin/accounts" element={<AuthRoute page="accounts" />} />
      <Route path="/admin/delegations" element={<AuthRoute page="delegations" />} />
      <Route path="/admin/audit" element={<AuthRoute page="audit" />} />
      <Route path="/workspace/seasons" element={<AuthRoute page="seasons" />} />
      <Route path="/workspace/clubs" element={<AuthRoute page="clubs" />} />
      <Route path="/workspace/stadiums" element={<AuthRoute page="stadiums" />} />
      <Route path="/workspace/players" element={<AuthRoute page="players" />} />
      <Route path="/workspace/seasons/schedules" element={<AuthRoute page="schedules" />} />
      <Route path="/workspace/seasons/results" element={<AuthRoute page="results" />} />
      <Route path="/workspace/seasons/:seasonId/results" element={<AuthRoute page="results" />} />
      <Route
        path="/workspace/seasons/:seasonId/schedules"
        element={<AuthRoute page="schedules" />}
      />
      <Route
        path="/workspace/seasons/club-applications"
        element={<AuthRoute page="club-applications" />}
      />
      <Route
        path="/workspace/seasons/:seasonId/club-applications"
        element={<AuthRoute page="club-applications" />}
      />
      <Route
        path="/workspace/seasons/player-registrations"
        element={<AuthRoute page="player-registrations" />}
      />
      <Route
        path="/workspace/seasons/:seasonId/player-registrations"
        element={<AuthRoute page="player-registrations" />}
      />
      <Route path="/workspace/seasons/regulations" element={<AuthRoute page="regulations" />} />
      <Route
        path="/workspace/seasons/:seasonId/regulations"
        element={<AuthRoute page="regulations" />}
      />
      <Route path="/admin/*" element={<AuthRoute page="internal" />} />
      <Route path="*" element={<ErrorState />} />
    </Routes>
  );
}
