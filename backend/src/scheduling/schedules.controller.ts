import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { RevisionDto, uuid } from '../identity-access/accounts.dto';
import { CreateScheduleDto, PatchScheduleDto, RegenerateScheduleDto } from './schedules.dto';
import { SchedulesService } from './schedules.service';

@Controller('api/v1')
export class SchedulesController {
  constructor(@Inject(SchedulesService) private readonly schedules: SchedulesService) {}
  @Get('schedule-seasons')
  seasons(@Req() request: Request, @Query() query: Record<string, unknown>) {
    return this.schedules.seasons(request, query);
  }
  @Get('seasons/:seasonId/schedule-references')
  references(
    @Req() request: Request,
    @Param('seasonId') seasonId: string,
    @Query() query: Record<string, unknown>,
  ) {
    return this.schedules.references(request, uuid(seasonId), query);
  }
  @Post('schedule-versions/:versionId/regenerate')
  regenerate(
    @Req() request: Request,
    @Param('versionId') versionId: string,
    @Body() input: RegenerateScheduleDto,
  ) {
    return this.schedules.regenerate(request, uuid(versionId), input);
  }
  @Get('schedule-versions/:versionId/history')
  history(
    @Req() request: Request,
    @Param('versionId') versionId: string,
    @Query() query: Record<string, unknown>,
  ) {
    return this.schedules.history(request, uuid(versionId), query);
  }
  @Patch('schedule-versions/:versionId')
  patch(
    @Req() request: Request,
    @Param('versionId') versionId: string,
    @Body() input: PatchScheduleDto,
  ) {
    return this.schedules.patch(request, uuid(versionId), input);
  }
  @Post('schedule-versions/:versionId/validate')
  @HttpCode(200)
  validate(
    @Req() request: Request,
    @Param('versionId') versionId: string,
    @Body() input: RevisionDto,
  ) {
    return this.schedules.validate(request, uuid(versionId), input.expectedRevision);
  }
  @Post('seasons/:seasonId/schedule-versions')
  create(
    @Req() request: Request,
    @Param('seasonId') seasonId: string,
    @Body() input: CreateScheduleDto,
  ) {
    return this.schedules.create(request, uuid(seasonId), input);
  }
  @Get('seasons/:seasonId/schedule-versions')
  list(
    @Req() request: Request,
    @Param('seasonId') seasonId: string,
    @Query() query: Record<string, unknown>,
  ) {
    return this.schedules.list(request, uuid(seasonId), query);
  }
  @Get('schedule-versions/:versionId')
  detail(@Req() request: Request, @Param('versionId') versionId: string) {
    return this.schedules.detail(request, uuid(versionId));
  }
  @Get('schedule-versions/:versionId/items')
  items(
    @Req() request: Request,
    @Param('versionId') versionId: string,
    @Query() query: Record<string, unknown>,
  ) {
    return this.schedules.items(request, uuid(versionId), query);
  }
}
