import { Controller, Get, Header, HttpCode, Param, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { SummaryVersionsService, type SummaryAction } from './summary-versions.service';

type SummaryTarget = { seasonId: string; versionId: string };

@Controller('api/v1/seasons/:seasonId/summary-versions')
export class SummaryVersionsController {
  constructor(private readonly summaries: SummaryVersionsService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list(@Req() request: Request, @Param('seasonId') seasonId: string) {
    return this.summaries.read(request, seasonId);
  }

  @Get(':versionId')
  @Header('Cache-Control', 'no-store')
  detail(@Req() request: Request, @Param() target: SummaryTarget) {
    return this.summaries.detail(request, target.seasonId, target.versionId);
  }

  @Post()
  @Header('Cache-Control', 'no-store')
  create(@Req() request: Request, @Param('seasonId') seasonId: string) {
    return this.summaries.command(request, seasonId, 'create');
  }

  private dispatch(
    request: Request,
    target: SummaryTarget,
    action: Exclude<SummaryAction, 'create'>,
  ) {
    return this.summaries.command(request, target.seasonId, action, target.versionId);
  }

  @Post(':versionId/submit')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  submit(@Req() request: Request, @Param() target: SummaryTarget) {
    return this.dispatch(request, target, 'submit');
  }

  @Post(':versionId/confirm')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  confirm(@Req() request: Request, @Param() target: SummaryTarget) {
    return this.dispatch(request, target, 'confirm');
  }

  @Post(':versionId/return')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  return(@Req() request: Request, @Param() target: SummaryTarget) {
    return this.dispatch(request, target, 'return');
  }

  @Post(':versionId/withdraw')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  withdraw(@Req() request: Request, @Param() target: SummaryTarget) {
    return this.dispatch(request, target, 'withdraw');
  }

  @Post(':versionId/withdraw-draft')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  withdrawDraft(@Req() request: Request, @Param() target: SummaryTarget) {
    return this.dispatch(request, target, 'withdraw-draft');
  }
}
