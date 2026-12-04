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
import { uuid } from '../identity-access/accounts.dto';
import {
  ApproveScheduleChangeDto,
  ChangeVersionDto,
  CreateScheduleChangeDto,
  PatchScheduleChangeDto,
  SuccessorScheduleChangeDto,
} from './schedule-changes.dto';
import { ScheduleDecisionDto, ScheduleReturnDto } from './schedules.dto';
import { ScheduleChangesService } from './schedule-changes.service';

@Controller('api/v1')
export class ScheduleChangesController {
  constructor(@Inject(ScheduleChangesService) private readonly changes: ScheduleChangesService) {}
  @Get('seasons/:seasonId/schedule-adjustment-requests')
  list(
    @Req() request: Request,
    @Param('seasonId') seasonId: string,
    @Query() query: Record<string, unknown>,
  ) {
    return this.changes.list(request, uuid(seasonId), query);
  }
  @Get('schedule-adjustment-requests/:requestId/history')
  history(
    @Req() request: Request,
    @Param('requestId') requestId: string,
    @Query() query: Record<string, unknown>,
  ) {
    return this.changes.history(request, uuid(requestId), query);
  }
  @Post('schedule-adjustment-requests/:requestId/validate')
  @HttpCode(200)
  validate(
    @Req() request: Request,
    @Param('requestId') requestId: string,
    @Body() input: ChangeVersionDto,
  ) {
    return this.changes.validate(request, uuid(requestId), input);
  }
  @Patch('schedule-adjustment-requests/:requestId/draft')
  patch(
    @Req() request: Request,
    @Param('requestId') requestId: string,
    @Body() input: PatchScheduleChangeDto,
  ) {
    return this.changes.patch(request, uuid(requestId), input);
  }
  @Post('schedule-adjustment-requests/:requestId/versions')
  successor(
    @Req() request: Request,
    @Param('requestId') requestId: string,
    @Body() input: SuccessorScheduleChangeDto,
  ) {
    return this.changes.successor(request, uuid(requestId), input);
  }
  @Post('schedule-adjustment-requests/:requestId/withdraw')
  @HttpCode(200)
  withdraw(
    @Req() request: Request,
    @Param('requestId') requestId: string,
    @Body() input: ScheduleDecisionDto,
  ) {
    return this.changes.decide(request, uuid(requestId), 'WITHDRAWN', input);
  }
  @Post('schedule-adjustment-requests/:requestId/return')
  @HttpCode(200)
  returnProposal(
    @Req() request: Request,
    @Param('requestId') requestId: string,
    @Body() input: ScheduleReturnDto,
  ) {
    return this.changes.decide(request, uuid(requestId), 'RETURNED', input);
  }
  @Post('schedule-adjustment-requests/:requestId/reject')
  @HttpCode(200)
  reject(
    @Req() request: Request,
    @Param('requestId') requestId: string,
    @Body() input: ScheduleReturnDto,
  ) {
    return this.changes.decide(request, uuid(requestId), 'REJECTED', input);
  }
  @Post('schedule-adjustment-requests/:requestId/submit')
  @HttpCode(200)
  submit(
    @Req() request: Request,
    @Param('requestId') requestId: string,
    @Body() input: ChangeVersionDto,
  ) {
    return this.changes.submit(request, uuid(requestId), input);
  }
  @Post('schedule-adjustment-requests/:requestId/approve')
  @HttpCode(200)
  approve(
    @Req() request: Request,
    @Param('requestId') requestId: string,
    @Body() input: ApproveScheduleChangeDto,
  ) {
    return this.changes.approve(request, uuid(requestId), input);
  }
  @Post('seasons/:seasonId/schedule-adjustment-requests')
  create(
    @Req() request: Request,
    @Param('seasonId') seasonId: string,
    @Body() input: CreateScheduleChangeDto,
  ) {
    return this.changes.create(request, uuid(seasonId), input);
  }
  @Get('schedule-adjustment-requests/:requestId')
  detail(@Req() request: Request, @Param('requestId') requestId: string) {
    return this.changes.detail(request, uuid(requestId));
  }
}
