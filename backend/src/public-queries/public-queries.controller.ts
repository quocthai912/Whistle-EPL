import { Controller, Inject, Req, Res, Query, Param } from '@nestjs/common';
import { PublicGet } from '../platform/public-get';
import type { Request, Response } from 'express';
import { PublicQueriesService } from './public-queries.service';
import { DashboardQueryService } from './dashboard-query.service';

// Each story adds its GET handlers only when the corresponding projection is ready.
@Controller('api/v1/public')
export class PublicQueriesController {
  constructor(
    @Inject(PublicQueriesService) protected readonly queries: PublicQueriesService,
    @Inject(DashboardQueryService) private readonly dashboardQueries: DashboardQueryService,
  ) {}
  @PublicGet('seasons')
  list(@Req() request: Request, @Query() query: unknown) {
    return this.queries.listSeasons(request, query);
  }
  @PublicGet('seasons/:seasonId')
  detail(@Req() request: Request, @Param('seasonId') id: string, @Query() query: unknown) {
    return this.queries.season(request, id, query);
  }
  @PublicGet('seasons/:seasonId/dashboard')
  dashboard(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Param('seasonId') id: string,
    @Query() query: unknown,
  ) {
    return this.dashboardQueries.read(req, id, query, res.locals.requestId as string | undefined);
  }
  @PublicGet('seasons/:seasonId/schedule')
  schedule(@Req() req: Request, @Param('seasonId') id: string, @Query() query: unknown) {
    return this.queries.listMatches(req, id, 'schedule', query);
  }
  @PublicGet('seasons/:seasonId/matches')
  matches(@Req() req: Request, @Param('seasonId') id: string, @Query() query: unknown) {
    return this.queries.listMatches(req, id, 'matches', query);
  }
  @PublicGet('seasons/:seasonId/standings')
  standings(@Req() req: Request, @Param('seasonId') id: string, @Query() query: unknown) {
    return this.queries.listStatistics(req, id, 'standings', query);
  }
  @PublicGet('seasons/:seasonId/player-statistics')
  playerStatistics(@Req() req: Request, @Param('seasonId') id: string, @Query() query: unknown) {
    return this.queries.listStatistics(req, id, 'player-statistics', query);
  }
  @PublicGet('seasons/:seasonId/players')
  players(@Req() req: Request, @Param('seasonId') seasonId: string, @Query() query: unknown) {
    return this.queries.players(req, seasonId, query);
  }
  @PublicGet('seasons/:seasonId/players/:playerId')
  player(
    @Req() req: Request,
    @Param('seasonId') seasonId: string,
    @Param('playerId') playerId: string,
    @Query() query: unknown,
  ) {
    return this.queries.players(req, seasonId, query, playerId);
  }
  @PublicGet('seasons/:seasonId/clubs')
  clubs(@Req() req: Request, @Param('seasonId') id: string, @Query() query: unknown) {
    return this.queries.listClubs(req, id, query);
  }
  @PublicGet('seasons/:seasonId/clubs/:clubId')
  club(
    @Req() req: Request,
    @Param('seasonId') seasonId: string,
    @Param('clubId') clubId: string,
    @Query() query: unknown,
  ) {
    return this.queries.club(req, seasonId, clubId, query);
  }
  @PublicGet('matches/:matchId')
  match(@Req() req: Request, @Param('matchId') id: string, @Query() query: unknown) {
    return this.queries.match(req, id, query);
  }
}
