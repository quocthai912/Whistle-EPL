import { useOutletContext } from 'react-router';
import { formatDisplayDate } from '../../shared/date-format';
import type { SeasonOverview as Overview, PublicResponse } from './public-model';
import { loadedTime, seasonState } from './season-display';
import css from './PublicLookup.module.css';

export function SeasonOverview() {
  const { data, meta } = useOutletContext<PublicResponse<Overview>>();
  return (
    <section aria-label="Thông tin mùa giải" className={css.overview}>
      <div>
        <strong>{data.competitionName}</strong>
        <h1>{data.name}</h1>
        <p>
          {seasonState(data, meta.asOf)} · {formatDisplayDate(data.startDate)} –{' '}
          {formatDisplayDate(data.endDate)}
        </p>
        <small>Thông tin tải lúc {loadedTime(meta.loadedAt)} (giờ Việt Nam)</small>
      </div>
      <dl>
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
    </section>
  );
}
