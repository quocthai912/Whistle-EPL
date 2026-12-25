import { useContext, useSyncExternalStore } from 'react';
import { Link, NavLink, useParams } from 'react-router';
import SessionContext from '../../shared/http/session-context';
import type { SessionSnapshot } from '../../shared/http/session-store';
import { SeasonSelector } from './SeasonSelector';
import css from './PublicLookup.module.css';

const sections = [
  ['', 'Tổng quan'],
  ['schedule', 'Lịch thi đấu'],
  ['matches', 'Trận đấu'],
  ['clubs', 'Câu lạc bộ'],
  ['players', 'Cầu thủ'],
  ['standings', 'Bảng xếp hạng'],
  ['statistics', 'Thống kê'],
] as const;

const noopSubscribe = () => () => {};
const EMPTY_SNAPSHOT: SessionSnapshot = {
  session: null,
  epoch: 0,
  notice: null,
  noticeTone: 'warning',
};
const emptySnapshot = (): SessionSnapshot => EMPTY_SNAPSHOT;

export function PublicLookupLayout() {
  const { seasonId } = useParams();
  const sessionCtx = useContext(SessionContext);
  const snapshot = useSyncExternalStore(
    sessionCtx?.store.subscribe ?? noopSubscribe,
    sessionCtx?.store.getSnapshot ?? emptySnapshot,
  );
  const signedIn = Boolean(snapshot.session);

  const navigation = seasonId ? (
    <nav className={css.nav} aria-label="Tra cứu mùa giải">
      {sections.map(([path, label]) => (
        <NavLink
          key={path}
          end={!path}
          to={'/seasons/' + encodeURIComponent(seasonId) + (path ? '/' + path : '')}
        >
          {label}
        </NavLink>
      ))}
    </nav>
  ) : null;

  return (
    <div className={css.portal}>
      <a className={css.skipLink} href="#main-content">
        Chuyển đến nội dung chính
      </a>
      <header className={css.topHeader}>
        <div className={css.topHeaderInner}>
          <Link to="/" className={css.brand} aria-label="Whistle-EPL">
            <img src="/images/Whistle-EPL-Logo.png" alt="" width={36} height={36} />
            <span className={css.brandText}>
              <span>Whistle-EPL</span>
              <small>Cổng tra cứu thông tin giải đấu</small>
            </span>
          </Link>
          <Link to={signedIn ? '/internal' : '/login'} className={css.authLink}>
            {signedIn ? 'Trang làm việc' : 'Đăng nhập'}
          </Link>
        </div>
      </header>
      <SeasonSelector nav={navigation} />
    </div>
  );
}
