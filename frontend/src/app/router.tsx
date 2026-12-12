import { Alert, Empty, Spin } from 'antd';
import { Link, Route, Routes } from 'react-router';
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

export function FoundationRouter() {
  return (
    <Routes>
      <Route
        path="/"
        element={
          <main style={{ padding: 32 }}>
            <h1>Whistle-EPL</h1>
            <h2>Nền tảng quản trị giải đấu</h2>
            <EmptyState />
            <Link to="/login">Đăng nhập</Link>
          </main>
        }
      />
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
