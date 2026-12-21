import { Controller, Inject, Get, Req, Query, Param } from '@nestjs/common';
import type { Request } from 'express';
import { PublicQueriesService } from './public-queries.service';

// Each story adds its GET handlers only when the corresponding projection is ready.
@Controller('api/v1/public')
export class PublicQueriesController {
  constructor(@Inject(PublicQueriesService) protected readonly queries: PublicQueriesService) {}
  @Get('seasons')
  list(@Req() request: Request, @Query() query: unknown) {
    return this.queries.listSeasons(request, query);
  }
  @Get('seasons/:seasonId')
  detail(@Req() request: Request, @Param('seasonId') id: string, @Query() query: unknown) {
    return this.queries.season(request, id, query);
  }
}
