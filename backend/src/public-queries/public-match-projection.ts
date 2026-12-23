import type { PublicReadContext } from '../platform/public-read-execution';
import type { SchedulePublicReadService } from '../scheduling/schedule-public-read.service';
import type { ResultsPublicReadService } from '../match-results/results-public-read.service';
import {
  invalidPublicSource,
  publicText,
  type PublicListQuery,
  type PublicMatch,
} from './public-query.dto';

export async function loadSeasonPublicMatches(
  context: PublicReadContext,
  schedule: SchedulePublicReadService,
  results: ResultsPublicReadService,
  seasonId: string,
  query?: PublicListQuery,
  id?: string,
): Promise<{
  rows: PublicMatch[];
  sources: { ownerId: string; currentId: string }[];
}> {
  const fixtures = await schedule.fixtures(context, seasonId, query, id);
  const officialResults = await results.official(
    context,
    seasonId,
    fixtures.map((m) => m.id),
  );
  const clubs = await context.db.club.findMany({
    where: { id: { in: fixtures.flatMap((m) => [m.homeClub.id, m.awayClub.id]) } },
    select: {
      id: true,
      currentLogo: {
        select: {
          id: true,
          width: true,
          height: true,
          contentDeletedAt: true,
          unreferencedAt: true,
        },
      },
    },
  });
  const logos = new Map(clubs.map((c) => [c.id, c.currentLogo]));
  function toClubReference(club: { id: string; name: string; abbreviation: string }) {
    const logo = logos.get(club.id);
    if (
      logo &&
      !logo.contentDeletedAt &&
      !logo.unreferencedAt &&
      (!Number.isSafeInteger(logo.width) ||
        !Number.isSafeInteger(logo.height) ||
        logo.width < 1 ||
        logo.height < 1)
    ) {
      invalidPublicSource();
    }
    return {
      id: club.id,
      name: publicText(club.name),
      abbreviation: publicText(club.abbreviation, 'abbreviation'),
      logo:
        logo && !logo.contentDeletedAt && !logo.unreferencedAt
          ? {
              id: logo.id,
              seasonId,
              width: logo.width,
              height: logo.height,
              url: '/api/v1/public/seasons/' + seasonId + '/media/' + logo.id,
            }
          : null,
    };
  }
  const sources: { ownerId: string; currentId: string }[] = [];
  const rows: PublicMatch[] = fixtures.map(({ pointer, homeClub, awayClub, ...fixture }) => {
    const official = officialResults.get(fixture.id);
    sources.push({ ownerId: fixture.id, currentId: pointer });
    if (official) sources.push({ ownerId: fixture.id, currentId: official.pointer });
    return {
      ...fixture,
      homeClub: toClubReference(homeClub),
      awayClub: toClubReference(awayClub),
      officialResult: official?.result ?? null,
    };
  });
  return { rows, sources };
}
