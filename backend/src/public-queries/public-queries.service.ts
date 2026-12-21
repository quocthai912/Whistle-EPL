import { Inject, Injectable } from '@nestjs/common';
import { SeasonsPublicReadService } from '../season-regulations/seasons-public-read.service';
import { withPublicMeta } from '../platform/response-envelope.interceptor';
import { parsePublicDetail, parsePublicList, publicId } from './public-query.dto';
import { StatisticsPublicReadService } from '../statistics-reporting/statistics-public-read.service';

@Injectable()
export class PublicQueriesService {
  constructor(
    @Inject(SeasonsPublicReadService) private readonly seasons: SeasonsPublicReadService,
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
}
