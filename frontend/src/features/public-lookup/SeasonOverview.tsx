import { useOutletContext } from 'react-router';
import type { SeasonOverview as Overview, PublicResponse } from './public-model';
import { SeasonDashboard } from './SeasonDashboard';

export function SeasonOverview() {
  const overview = useOutletContext<PublicResponse<Overview> | undefined>();
  return <SeasonDashboard initialSeason={overview} />;
}
