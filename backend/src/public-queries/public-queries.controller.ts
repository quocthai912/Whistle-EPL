import { Controller, Inject, Get, Req, Res, Query, Param } from '@nestjs/common';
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
  @Get('seasons')
  list(@Req() request: Request, @Query() query: unknown) {
    return this.queries.listSeasons(request, query);
  }
  @Get('seasons/:seasonId')
  detail(@Req() request: Request, @Param('seasonId') id: string, @Query() query: unknown) {
    return this.queries.season(request, id, query);
  }
  @Get('seasons/:seasonId/dashboard')
  dashboard(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Param('seasonId') id: string,
    @Query() query: unknown,
  ) {
    return this.dashboardQueries.read(req, id, query, res.locals.requestId as string | undefined);
  }
  @Get('seasons/:seasonId/schedule')
  schedule(@Req() req: Request, @Param('seasonId') id: string, @Query() query: unknown) {
    return this.queries.listMatches(req, id, 'schedule', query);
  }
  @Get('seasons/:seasonId/matches')
  matches(@Req() req: Request, @Param('seasonId') id: string, @Query() query: unknown) {
    return this.queries.listMatches(req, id, 'matches', query);
  }
  @Get('seasons/:seasonId/standings')
  standings(@Req() req: Request, @Param('seasonId') id: string, @Query() query: unknown) {
    return this.queries.listStatistics(req, id, 'standings', query);
  }
  @Get('seasons/:seasonId/player-statistics')
  playerStatistics(@Req() req: Request, @Param('seasonId') id: string, @Query() query: unknown) {
    return this.queries.listStatistics(req, id, 'player-statistics', query);
  }
  @Get('seasons/:seasonId/players')
  players(@Req() req: Request, @Param('seasonId') seasonId: string, @Query() query: unknown) {
    return this.queries.players(req, seasonId, query);
  }
  @Get('seasons/:seasonId/players/:playerId')
  player(
    @Req() req: Request,
    @Param('seasonId') seasonId: string,
    @Param('playerId') playerId: string,
    @Query() query: unknown,
  ) {
    return this.queries.players(req, seasonId, query, playerId);
  }
  @Get('seasons/:seasonId/clubs')
  clubs(@Req() req: Request, @Param('seasonId') id: string, @Query() query: unknown) {
    return this.queries.listClubs(req, id, query);
  }
  @Get('seasons/:seasonId/clubs/:clubId')
  club(
    @Req() req: Request,
    @Param('seasonId') seasonId: string,
    @Param('clubId') clubId: string,
    @Query() query: unknown,
  ) {
    return this.queries.club(req, seasonId, clubId, query);
  }
  @Get('matches/:matchId')
  match(@Req() req: Request, @Param('matchId') id: string, @Query() query: unknown) {
    return this.queries.match(req, id, query);
  }
}
