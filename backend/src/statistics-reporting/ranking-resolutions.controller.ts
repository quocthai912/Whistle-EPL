import { Controller, Get, Post, Patch, Req, Param, HttpCode, Header } from '@nestjs/common';
import type { Request } from 'express';
import type { Action } from './ranking-input';
import { RankingResolutionsService } from './ranking-resolutions.service';

type Target = { seasonId: string; caseId: string; versionId: string };
const version = ':caseId/versions/:versionId';

@Controller('api/v1/seasons/:seasonId/ranking-resolutions')
export class RankingResolutionsController {
  constructor(private readonly rankings: RankingResolutionsService) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  list(@Req() request: Request, @Param('seasonId') seasonId: string) {
    return this.rankings.read(request, seasonId);
  }
  @Get(':caseId')
  @Header('Cache-Control', 'no-store')
  detail(@Req() request: Request, @Param() target: Target) {
    return this.rankings.read(request, target.seasonId, target.caseId);
  }
  @Post()
  @Header('Cache-Control', 'no-store')
  create(@Req() request: Request, @Param('seasonId') seasonId: string) {
    return this.rankings.command(request, seasonId, 'create');
  }
  private dispatch(request: Request, target: Target, action: Exclude<Action, 'create'>) {
    return this.rankings.command(request, target.seasonId, action, target.caseId, target.versionId);
  }
  @Patch(version)
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  edit(@Req() request: Request, @Param() target: Target) {
    return this.dispatch(request, target, 'edit');
  }
  @Post(version + '/submit')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  submit(@Req() request: Request, @Param() target: Target) {
    return this.dispatch(request, target, 'submit');
  }
  @Post(version + '/approve')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  approve(@Req() request: Request, @Param() target: Target) {
    return this.dispatch(request, target, 'approve');
  }
  @Post(version + '/return')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  return(@Req() request: Request, @Param() target: Target) {
    return this.dispatch(request, target, 'return');
  }
  @Post(version + '/withdraw')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  withdraw(@Req() request: Request, @Param() target: Target) {
    return this.dispatch(request, target, 'withdraw');
  }
}
