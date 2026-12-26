import { SchedulePublicReadService } from '../scheduling/schedule-public-read.service';
import { ResultsPublicReadService } from '../match-results/results-public-read.service';
import { PublicReadExecutionService } from '../platform/public-read-execution';
import { ApplicationError } from '../platform/application-error';
import { publicPage, publicPlayerDetail } from './public-page-basis';
import { loadSeasonPublicMatches } from './public-match-projection';

import { Inject, Injectable } from '@nestjs/common';
import { SeasonsPublicReadService } from '../season-regulations/seasons-public-read.service';
import { withPublicMeta } from '../platform/response-envelope.interceptor';
import { parsePublicDetail, parsePublicList, publicId } from './public-query.dto';
import { StatisticsPublicReadService } from '../statistics-reporting/statistics-public-read.service';
import { RegistryPublicReadService } from '../registry-registration/registry-public-read.service';

const missing = () => new ApplicationError(404, 'NOT_FOUND', 'Không tìm thấy trận đấu.');

@Injectable()
export class PublicQueriesService {
  constructor(
    @Inject(PublicReadExecutionService) private readonly execution: PublicReadExecutionService,
    @Inject(SchedulePublicReadService) private readonly schedule: SchedulePublicReadService,
    @Inject(ResultsPublicReadService) private readonly results: ResultsPublicReadService,
    @Inject(SeasonsPublicReadService) private readonly seasons: SeasonsPublicReadService,
    @Inject(RegistryPublicReadService) private readonly registry: RegistryPublicReadService,
    @Inject(StatisticsPublicReadService) protected readonly statistics: StatisticsPublicReadService,
  ) {}
  async listSeasons(request: { method: string }, query: unknown) {
    const { data: page, meta } = await this.seasons.list(
      request,
      parsePublicList('seasons', query),
    );
    return withPublicMeta(page.data, { ...meta, ...page.meta });
  }
  async season(request: { method: string }, id: string, query: unknown) {
    parsePublicDetail('season', query);
    const { data, meta } = await this.seasons.detail(request, publicId(id));
    return withPublicMeta(data, meta);
  }
  async listStatistics(
    request: { method: string },
    rawSeason: string,
    collection: 'standings' | 'player-statistics',
    input: unknown,
  ) {
    const seasonId = publicId(rawSeason);
    const query = parsePublicList(collection, input);
    const { data, meta } = await this.execution.read(
      request,
      {
        requested: [{ kind: 'season', key: seasonId }],
        discover:
          collection === 'standings'
            ? undefined
            : (db) => this.registry.playerDependencies(db, seasonId),
      },
      async (context) => {
        if (collection === 'standings') {
          const snapshot = await this.statistics.readStandings(context, seasonId);
          return publicPage({ collection, seasonId }, query, () => ({
            rows: snapshot.standings,
            sources: snapshot.standingsSources,
          }));
        }
        const snapshot = await this.statistics.readSeason(context, seasonId);
        return publicPage({ collection, seasonId }, query, () => ({
          rows: query.kind === 'cleanSheets' ? snapshot.cleanSheets : snapshot.scorers,
          sources: snapshot.playerStatisticsSources,
        }));
      },
    );
    return withPublicMeta(data.data, { ...meta, ...data.meta });
  }
  async players(
    request: { method: string },
    rawSeason: string,
    input: unknown,
    rawPlayer?: string,
  ) {
    const seasonId = publicId(rawSeason);
    const playerId = rawPlayer === undefined ? undefined : publicId(rawPlayer);
    const query = playerId ? undefined : parsePublicList('players', input);
    if (playerId) parsePublicDetail('player', input);
    const { data, meta } = await this.execution.read(
      request,
      {
        requested: [{ kind: 'season', key: seasonId }],
        discover: (db) => this.registry.playerDependencies(db, seasonId, playerId),
      },
      async (context) => {
        const population = await this.registry.players(
          context,
          seasonId,
          query ?? {},
          (clubs, ids) => this.statistics.readPlayerGoals(context, seasonId, clubs, ids),
          playerId,
        );
        const timing = population.nextChangeAt ? { nextChangeAt: population.nextChangeAt } : {};
        if (!query) return { data: publicPlayerDetail(population.rows[0], seasonId), meta: timing };
        const page = publicPage({ collection: 'players', seasonId }, query, () => population);
        return { data: page.data, meta: { ...page.meta, ...timing } };
      },
    );
    return withPublicMeta(data.data, { ...meta, ...data.meta });
  }
  async listClubs(request: { method: string }, rawSeasonId: string, input: unknown) {
    const seasonId = publicId(rawSeasonId);
    const query = parsePublicList('clubs', input);
    const { data, meta } = await this.execution.read(
      request,
      {
        requested: [{ kind: 'season', key: seasonId }],
        discover: (db) => this.registry.clubDependencies(db, seasonId),
      },
      async (context) => {
        const population = await this.registry.listClubs(context, seasonId, query);
        return publicPage({ collection: 'clubs', seasonId }, query, () => population);
      },
    );
    return withPublicMeta(data.data, { ...meta, ...data.meta });
  }
  async club(request: { method: string }, rawSeasonId: string, rawClubId: string, input: unknown) {
    const seasonId = publicId(rawSeasonId);
    const clubId = publicId(rawClubId);
    parsePublicDetail('club', input);
    const { data, meta } = await this.execution.read(
      request,
      {
        requested: [{ kind: 'season', key: seasonId }],
        discover: (db) => this.registry.clubDependencies(db, seasonId, clubId),
      },
      (context) => this.registry.clubDetail(context, seasonId, clubId),
    );
    return withPublicMeta(data, meta);
  }
  async listMatches(
    request: { method: string },
    raw: string,
    collection: 'schedule' | 'matches',
    input: unknown,
  ) {
    const seasonId = publicId(raw);
    const query = parsePublicList(collection, input);
    const { data, meta } = await this.execution.read(
      request,
      {
        requested: [{ kind: 'season', key: seasonId }],
        discover: (db) => this.schedule.dependencies(db, seasonId),
      },
      async (context) => {
        const population = await loadSeasonPublicMatches(
          context,
          this.schedule,
          this.results,
          seasonId,
          query,
        );
        return publicPage({ collection, seasonId }, query, () => population);
      },
    );
    return withPublicMeta(data.data, { ...meta, ...data.meta });
  }
  async match(request: { method: string }, raw: string, input: unknown) {
    const id = publicId(raw);
    const expected = parsePublicDetail('match', input).seasonId;
    const { data, meta } = await this.execution.read(
      request,
      {
        requested: [{ kind: 'match', key: id }],
        discover: async (db) => {
          const key = await this.schedule.owner(db, id);
          return key
            ? [{ kind: 'season', key }, ...(await this.schedule.dependencies(db, key, id))]
            : [];
        },
      },
      async (context) => {
        const seasonId = await this.schedule.owner(context.db, id);
        if (!seasonId || (expected && seasonId !== expected)) throw missing();
        const { rows } = await loadSeasonPublicMatches(
          context,
          this.schedule,
          this.results,
          seasonId,
          undefined,
          id,
        );
        if (!rows.length) throw missing();
        return rows[0];
      },
    );
    return withPublicMeta(data, meta);
  }
}
