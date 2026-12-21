import { Link, NavLink, useParams } from 'react-router';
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
export function PublicLookupLayout() {
  const { seasonId } = useParams();
  return (
    <main className={css.lookup}>
      <header>
        <Link to="/">Whistle-EPL</Link>
        <Link to="/login">Đăng nhập</Link>
      </header>
      {seasonId && (
        <nav aria-label="Tra cứu mùa giải">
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
      )}
      <SeasonSelector />
    </main>
  );
}
