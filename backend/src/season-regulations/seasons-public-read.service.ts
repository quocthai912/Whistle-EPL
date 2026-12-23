import { publishedScheduleCounts } from '../scheduling/published-schedule-counts';
import { Inject, Injectable } from '@nestjs/common';
import {
  PublicReadExecutionService,
  type PublicReadContext,
} from '../platform/public-read-execution';
import { publicPage } from '../public-queries/public-page-basis';
import {
  publicDate,
  publicText,
  invalidPublicSource,
  type PublicListQuery,
  type SeasonSummary,
  type SeasonOverview,
} from '../public-queries/public-query.dto';
import { loadSeasonApprovedClubFacts } from '../registry-registration/registry-public-facts';
import {
  currentVietnamDateIso,
  formatDateOnly,
} from '../registry-registration/registration-validation';

const fields = {
  id: true,
  competitionName: true,
  name: true,
  state: true,
  startDate: true,
  endDate: true,
} as const;
function summary(row: {
  id: string;
  competitionName: string;
  name: string;
  state: string;
  startDate: Date;
  endDate: Date;
}): SeasonSummary {
  if (row.state !== 'OPEN' && row.state !== 'CLOSED') return invalidPublicSource();
  return {
    id: row.id,
    competitionName: publicText(row.competitionName),
    name: publicText(row.name),
    state: row.state,
    startDate: publicDate(formatDateOnly(row.startDate)),
    endDate: publicDate(formatDateOnly(row.endDate)),
  };
}

@Injectable()
export class SeasonsPublicReadService {
  constructor(
    @Inject(PublicReadExecutionService) private readonly execution: PublicReadExecutionService,
  ) {}
  list(request: { method: string }, query: PublicListQuery) {
    return this.execution.read(
      request,
      {
        requested: [],
        seasonCollection: true,
        discover: async (db) =>
          (await db.season.findMany({ select: { id: true } })).map(({ id }) => ({
            kind: 'season',
            key: id,
          })),
      },
      async (context) => {
        const rows = (
          await context.db.season.findMany({
            select: fields,
            orderBy: [
              { startDate: query.sort === 'startDateAsc' ? 'asc' : 'desc' },
              { code: 'asc' },
              { id: 'asc' },
            ],
          })
        ).map(summary);
        const today = currentVietnamDateIso(new Date(context.asOf));
        // Equal dates already have the approved ascending tie order in either direction.
        let started: SeasonSummary | undefined;
        let future: SeasonSummary | undefined;
        for (const row of rows) {
          if (row.startDate <= today) {
            if (!started || row.startDate > started.startDate) started = row;
          } else if (!future || row.startDate < future.startDate) future = row;
        }
        return publicPage({ collection: 'seasons' }, query, () => ({
          rows,
          sources: [],
          defaultSeasonId: (started ?? future)?.id ?? null,
        }));
      },
    );
  }
  async exists(context: PublicReadContext, id: string): Promise<boolean> {
    const found = await context.db.season.findUnique({ where: { id }, select: { id: true } });
    return found !== null;
  }
  detail(request: { method: string }, id: string) {
    return this.execution.read(
      request,
      { requested: [{ kind: 'season', key: id }] },
      async (context): Promise<SeasonOverview> => {
        const { db } = context;
        const row = await db.season.findUniqueOrThrow({
          where: { id },
          select: { ...fields, currentRegulationVersion: { select: { clubCount: true } } },
        });
        const { clubs } = await loadSeasonApprovedClubFacts(context, id);
        const counts = await publishedScheduleCounts(context, id);
        const configuredSize = row.currentRegulationVersion?.clubCount;
        return {
          ...summary(row),
          approvedClubCount: clubs.length,
          ...counts,
          ...(configuredSize == null ? {} : { configuredSize }),
        };
      },
    );
  }
}
