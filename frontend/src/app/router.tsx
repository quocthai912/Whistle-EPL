import { StatisticsLookup } from '../features/public-lookup/StatisticsLookup';
import { StandingsLookup } from '../features/public-lookup/StandingsLookup';
import { ScheduleLookup } from '../features/public-lookup/ScheduleLookup';
import { MatchDetails } from '../features/public-lookup/MatchDetails';
import { ClubLookup } from '../features/public-lookup/ClubLookup';
import { ClubDetails } from '../features/public-lookup/ClubDetails';
import { SeasonOverview } from '../features/public-lookup/SeasonOverview';
import { PublicLookupLayout } from '../features/public-lookup/PublicLookupLayout';
import { Alert, Empty, Spin } from 'antd';
import { Route, Routes } from 'react-router';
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
import { PlayerLookup } from '../features/public-lookup/PlayerLookup';
import { PlayerDetails } from '../features/public-lookup/PlayerDetails';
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
        <Route path="players" element={<PlayerLookup />} />
        <Route path="players/:playerId" element={<PlayerDetails />} />
        <Route path="standings" element={<StandingsLookup />} />
        <Route path="statistics" element={<StatisticsLookup />} />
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
      <Route path="/workspace/seasons/:seasonId/reports" element={<AuthRoute page="reports" />} />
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
