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
  Res,
} from '@nestjs/common';
import type { Request } from 'express';
import type { Response } from 'express';
import { uuid, invalid } from '../identity-access/accounts.dto';
import { ReportProjection } from './report-projection';
import { MatchReportsService } from './match-reports.service';
import { HttpBusinessExecutionAdapter } from '../platform/http-business-execution';
import {
  CreateReportDto,
  SaveReportDto,
  ValidateReportDto,
  StartMatchDto,
  EndMatchDto,
  CompletedMatchDto,
  CorrectMatchTimesDto,
  SubmitReportDto,
  ProcessReportDto,
  ConfirmReportDto,
  CreateCorrectionDto,
  CreateCorrectionSuccessorDto,
  ReviewCorrectionBaselineDto,
  SubmitCorrectionDto,
  ApproveCorrectionDto,
  CreateProgressionCorrectionDto,
  CreateProgressionCorrectionSuccessorDto,
  SaveProgressionCorrectionDto,
  SubmitProgressionCorrectionDto,
  ApproveProgressionCorrectionDto,
  ProcessProgressionCorrectionDto,
} from './match-reports.dto';
import { ResultDecisionsService } from './result-decisions.service';
import { StatisticsQueryService } from '../statistics-reporting/statistics-query.service';
import { MatchProgressionService, type ActualRecording } from './match-progression.service';
import { ProgressionCorrectionsService } from './progression-corrections.service';
import { withPaginationMeta } from '../platform/response-envelope.interceptor';
import { EligibilityReviewsService } from './eligibility-reviews.service';
import {
  EligibilityProposalDto,
  EligibilityReviewDto,
  SaveEligibilityProposalDto,
  DecideEligibilityReviewDto,
} from './match-reports.dto';

@Controller('api/v1')
export class MatchReportsController {
  constructor(
    @Inject(ReportProjection) private readonly projection: ReportProjection,
    @Inject(StatisticsQueryService) private readonly statistics: StatisticsQueryService,
    @Inject(MatchReportsService) private readonly reports: MatchReportsService,
    @Inject(MatchProgressionService) private readonly progression: MatchProgressionService,
    @Inject(ProgressionCorrectionsService)
    private readonly progressionCorrections: ProgressionCorrectionsService,
    @Inject(ResultDecisionsService) private readonly decisions: ResultDecisionsService,
    @Inject(HttpBusinessExecutionAdapter) private readonly execution: HttpBusinessExecutionAdapter,
    @Inject(EligibilityReviewsService) private readonly eligibility: EligibilityReviewsService,
  ) {}
  @Get('seasons/:seasonId/result-eligibility-reviews')
  eligibilityList(
    @Req() request: Request,
    @Param('seasonId') seasonId: string,
    @Query() query: Record<string, unknown>,
  ) {
    return this.execution.withReadScope(request, async (scope) => {
      const { page, pageSize, total, ...data } = await this.eligibility.list(
        scope,
        uuid(seasonId),
        query,
      );
      return withPaginationMeta(data, { page, pageSize, total });
    });
  }
  @Get('result-eligibility-reviews/:caseId')
  eligibilityCase(
    @Req() request: Request,
    @Param('caseId') caseId: string,
    @Query() query: Record<string, unknown>,
  ) {
    if (Object.keys(query).length) throw invalid();
    return this.execution.withReadScope(request, (scope) =>
      this.eligibility.detail(scope, uuid(caseId)),
    );
  }
  @Get('result-eligibility-review-versions/:versionId')
  eligibilityVersion(
    @Req() request: Request,
    @Param('versionId') versionId: string,
    @Query() query: Record<string, unknown>,
  ) {
    if (Object.keys(query).length) throw invalid();
    return this.execution.withReadScope(request, (scope) =>
      this.eligibility.detail(scope, uuid(versionId), true),
    );
  }
  @Post('result-eligibility-reviews/:caseId/versions')
  createEligibility(
    @Req() request: Request,
    @Param('caseId') caseId: string,
    @Body() input: EligibilityProposalDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const { proposedDisposition, ...body } = input;
    return this.execution.withScope(request, async (scope) => {
      const result = await this.eligibility.create(
        scope,
        uuid(caseId),
        {
          ...body,
          assessedReportVersionId: uuid(body.assessedReportVersionId),
          ...(body.predecessorVersionId === undefined
            ? {}
            : { predecessorVersionId: uuid(body.predecessorVersionId) }),
          disposition: proposedDisposition,
        },
        request.get('Idempotency-Key') ?? '',
      );
      response.status(result.status);
      return result.data;
    });
  }
  @Patch('result-eligibility-review-versions/:versionId')
  saveEligibility(
    @Req() request: Request,
    @Param('versionId') versionId: string,
    @Body() input: SaveEligibilityProposalDto,
  ) {
    const { proposedDisposition, ...body } = input;
    return this.execution.withScope(request, (scope) =>
      this.eligibility.reviseDraft(scope, uuid(versionId), {
        ...body,
        assessedReportVersionId: uuid(body.assessedReportVersionId),
        ...(body.predecessorVersionId === undefined
          ? {}
          : { predecessorVersionId: uuid(body.predecessorVersionId) }),
        disposition: proposedDisposition,
      }),
    );
  }
  @Post('result-eligibility-review-versions/:versionId/validate')
  @HttpCode(200)
  validateEligibility(
    @Req() request: Request,
    @Param('versionId') versionId: string,
    @Body() input: ValidateReportDto,
  ) {
    return this.execution.withScope(request, async (scope) => {
      const { page, pageSize, total, ...data } = await this.eligibility.validate(
        scope,
        uuid(versionId),
        input,
      );
      return withPaginationMeta(data, { page, pageSize, total });
    });
  }
  @Post('result-eligibility-review-versions/:versionId/submit')
  @HttpCode(200)
  submitEligibility(
    @Req() request: Request,
    @Param('versionId') versionId: string,
    @Body() input: EligibilityReviewDto,
  ) {
    return this.execution.withScope(request, (scope) =>
      this.eligibility.submit(scope, uuid(versionId), input),
    );
  }
  @Post('result-eligibility-review-versions/:versionId/decide')
  @HttpCode(200)
  decideEligibility(
    @Req() request: Request,
    @Param('versionId') versionId: string,
    @Body() input: DecideEligibilityReviewDto,
  ) {
    return this.execution.withScope(
      request,
      async (scope) =>
        (
          await this.eligibility.decide(
            scope,
            uuid(versionId),
            { ...input, submittedVersionId: uuid(input.submittedVersionId) },
            request.get('Idempotency-Key') ?? '',
          )
        ).data,
    );
  }
  @Post('result-eligibility-review-versions/:versionId/return')
  @HttpCode(200)
  returnEligibility(
    @Req() request: Request,
    @Param('versionId') versionId: string,
    @Body() input: ProcessReportDto,
  ) {
    return this.processEligibility(request, versionId, 'return', input);
  }
  @Post('result-eligibility-review-versions/:versionId/reject')
  @HttpCode(200)
  rejectEligibility(
    @Req() request: Request,
    @Param('versionId') versionId: string,
    @Body() input: ProcessReportDto,
  ) {
    return this.processEligibility(request, versionId, 'reject', input);
  }
  @Post('result-eligibility-review-versions/:versionId/withdraw')
  @HttpCode(200)
  withdrawEligibility(
    @Req() request: Request,
    @Param('versionId') versionId: string,
    @Body() input: ProcessReportDto,
  ) {
    return this.processEligibility(request, versionId, 'withdraw', input);
  }
  private processEligibility(
    request: Request,
    versionId: string,
    action: 'return' | 'reject' | 'withdraw',
    input: ProcessReportDto,
  ) {
    return this.execution.withScope(request, (scope) =>
      this.eligibility.process(scope, uuid(versionId), action, {
        ...input,
        submittedVersionId: uuid(input.submittedVersionId),
      }),
    );
  }
  @Get('seasons/:seasonId/official-statistics')
  statisticsRead(
    @Req() request: Request,
    @Param('seasonId') seasonId: string,
    @Query() query: Record<string, unknown>,
  ) {
    return this.statistics.read(request, uuid(seasonId), query);
  }
  @Post('match-report-versions/:versionId/confirm')
  @HttpCode(200)
  confirm(
    @Req() request: Request,
    @Param('versionId') versionId: string,
    @Body() input: ConfirmReportDto,
  ) {
    return this.execution.withScope(
      request,
      async (scope) =>
        (
          await this.decisions.confirm(
            scope,
            uuid(versionId),
            { ...input, submittedVersionId: uuid(input.submittedVersionId) },
            request.get('Idempotency-Key') ?? '',
          )
        ).data,
    );
  }
  @Post('matches/:matchId/progression/start')
  @HttpCode(200)
  start(@Req() request: Request, @Param('matchId') matchId: string, @Body() input: StartMatchDto) {
    return this.record(request, matchId, 'START', input);
  }
  @Post('matches/:matchId/progression/end')
  @HttpCode(200)
  end(@Req() request: Request, @Param('matchId') matchId: string, @Body() input: EndMatchDto) {
    return this.record(request, matchId, 'END', input);
  }
  @Post('matches/:matchId/progression/record-completed')
  @HttpCode(200)
  completed(
    @Req() request: Request,
    @Param('matchId') matchId: string,
    @Body() input: CompletedMatchDto,
  ) {
    return this.record(request, matchId, 'COMPLETED', input);
  }
  @Post('matches/:matchId/progression/correct-times')
  @HttpCode(200)
  correctTimes(
    @Req() request: Request,
    @Param('matchId') matchId: string,
    @Body() input: CorrectMatchTimesDto,
  ) {
    return this.record(request, matchId, 'CORRECT_TIMES', input);
  }
  private record(
    request: Request,
    matchId: string,
    kind: ActualRecording['kind'],
    input: StartMatchDto | EndMatchDto | CompletedMatchDto | CorrectMatchTimesDto,
  ) {
    const { expectedReportRevision, reportVersionId, ...facts } = input;
    return this.execution.withScope(
      request,
      async (scope) =>
        (
          await this.progression.record(
            scope,
            uuid(reportVersionId),
            {
              ...facts,
              reviewedScheduleRevisionId: uuid(facts.reviewedScheduleRevisionId),
              kind,
              expectedRevision: expectedReportRevision,
            },
            request.get('Idempotency-Key') ?? '',
            uuid(matchId),
          )
        ).data,
    );
  }
  @Post('match-report-versions/:versionId/submit')
  @HttpCode(200)
  submit(
    @Req() request: Request,
    @Param('versionId') versionId: string,
    @Body() input: SubmitReportDto,
  ) {
    return this.execution.withScope(request, async (scope) => {
      const { id, revision } = await this.reports.submit(
        scope,
        uuid(versionId),
        input,
        'INITIAL_ONLY',
      );
      return { id, revision };
    });
  }
  @Post('match-report-versions/:versionId/withdraw')
  @HttpCode(200)
  withdraw(
    @Req() request: Request,
    @Param('versionId') versionId: string,
    @Body() input: ProcessReportDto,
  ) {
    return this.process(request, versionId, 'withdraw', input);
  }
  @Post('match-report-versions/:versionId/return')
  @HttpCode(200)
  returnReport(
    @Req() request: Request,
    @Param('versionId') versionId: string,
    @Body() input: ProcessReportDto,
  ) {
    return this.process(request, versionId, 'return', input);
  }
  @Post('match-report-versions/:versionId/reject')
  @HttpCode(200)
  reject(
    @Req() request: Request,
    @Param('versionId') versionId: string,
    @Body() input: ProcessReportDto,
  ) {
    return this.process(request, versionId, 'reject', input);
  }
  private process(
    request: Request,
    versionId: string,
    action: 'return' | 'reject' | 'withdraw',
    input: ProcessReportDto,
  ) {
    return this.execution.withScope(request, async (scope) => {
      const { id, revision } = await this.reports.process(
        scope,
        uuid(versionId),
        action,
        {
          ...input,
          submittedVersionId: uuid(input.submittedVersionId),
        },
        'INITIAL_ONLY',
      );
      return { id, revision };
    });
  }
  @Post('matches/:matchId/report-versions')
  create(
    @Req() request: Request,
    @Param('matchId') matchId: string,
    @Body() input: CreateReportDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.execution.withScope(request, async (scope) => {
      const result = await this.reports.create(
        scope,
        uuid(matchId),
        {
          ...input,
          ...(input.predecessorVersionId
            ? { predecessorVersionId: uuid(input.predecessorVersionId) }
            : {}),
        },
        request.get('Idempotency-Key') ?? '',
      );
      response.status(result.status);
      return result.data;
    });
  }
  @Patch('match-report-versions/:versionId')
  save(
    @Req() request: Request,
    @Param('versionId') versionId: string,
    @Body() input: SaveReportDto,
  ) {
    return this.execution.withScope(
      request,
      async (scope) =>
        (
          await this.reports.save(
            scope,
            uuid(versionId),
            input,
            request.get('Idempotency-Key') ?? '',
          )
        ).data,
    );
  }
  @Post('match-report-versions/:versionId/validate')
  @HttpCode(200)
  validate(
    @Req() request: Request,
    @Param('versionId') versionId: string,
    @Body() input: ValidateReportDto,
  ) {
    return this.execution.withScope(request, async (scope) => {
      const result = await this.reports.validate(scope, uuid(versionId), input);
      const { filteredTotal, ...data } = result;
      return withPaginationMeta(data, {
        page: result.page,
        pageSize: result.pageSize,
        total: filteredTotal,
      });
    });
  }
  @Get('match-report-versions/:versionId')
  detail(
    @Req() request: Request,
    @Param('versionId') versionId: string,
    @Query() query: Record<string, unknown>,
  ) {
    if (Object.keys(query).length) throw invalid();
    return this.projection.detail(request, uuid(versionId));
  }
  @Get('results-seasons')
  seasons(@Req() request: Request, @Query() query: Record<string, unknown>) {
    return this.projection.seasons(request, query);
  }
  @Get('seasons/:seasonId/result-matches')
  matches(
    @Req() request: Request,
    @Param('seasonId') seasonId: string,
    @Query() query: Record<string, unknown>,
  ) {
    return this.projection.matches(request, uuid(seasonId), query);
  }
  @Get('matches/:matchId/report-versions')
  versions(
    @Req() request: Request,
    @Param('matchId') matchId: string,
    @Query() query: Record<string, unknown>,
  ) {
    return this.projection.versions(request, uuid(matchId), query);
  }
  @Get('matches/:matchId/result-history')
  history(
    @Req() request: Request,
    @Param('matchId') matchId: string,
    @Query() query: Record<string, unknown>,
  ) {
    return this.projection.history(request, uuid(matchId), query);
  }
  @Get('matches/:matchId/report')
  summary(
    @Req() request: Request,
    @Param('matchId') matchId: string,
    @Query() query: Record<string, unknown>,
  ) {
    if (Object.keys(query).length) throw invalid();
    return this.projection.summary(request, uuid(matchId));
  }
  @Post('matches/:matchId/result-corrections')
  createCorrection(
    @Req() request: Request,
    @Param('matchId') matchId: string,
    @Body() input: CreateCorrectionDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.execution.withScope(request, async (scope) => {
      const result = await this.reports.createCorrection(
        scope,
        uuid(matchId),
        {
          ...input,
          baseOfficialReportVersionId: uuid(input.baseOfficialReportVersionId),
        },
        request.get('Idempotency-Key') ?? '',
      );
      response.status(result.status);
      return result.data;
    });
  }
  @Get('result-corrections/:requestId')
  correctionDetail(
    @Req() request: Request,
    @Param('requestId') requestId: string,
    @Query() query: Record<string, unknown>,
  ) {
    if (Object.keys(query).length) throw invalid();
    return this.projection.correctionDetail(request, uuid(requestId));
  }
  @Patch('result-corrections/:requestId')
  saveCorrection(
    @Req() request: Request,
    @Param('requestId') requestId: string,
    @Body() input: SaveReportDto,
  ) {
    return this.execution.withScope(
      request,
      async (scope) =>
        (
          await this.reports.save(
            scope,
            uuid(requestId),
            input,
            request.get('Idempotency-Key') ?? '',
            true,
          )
        ).data,
    );
  }
  @Post('result-corrections/:requestId/versions')
  createCorrectionSuccessor(
    @Req() request: Request,
    @Param('requestId') requestId: string,
    @Body() input: CreateCorrectionSuccessorDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const id = uuid(requestId);
    if (uuid(input.predecessorVersionId) !== id) throw invalid();
    return this.execution.withScope(request, async (scope) => {
      const result = await this.reports.successor(
        scope,
        id,
        {
          expectedCaseRevision: input.expectedCaseRevision,
          baseOfficialReportVersionId: uuid(input.baseOfficialReportVersionId),
          correctionReason: input.correctionReason,
        },
        request.get('Idempotency-Key') ?? '',
        true,
      );
      response.status(result.status);
      return result.data;
    });
  }
  @Post('result-corrections/:requestId/validate')
  @HttpCode(200)
  validateCorrection(
    @Req() request: Request,
    @Param('requestId') requestId: string,
    @Body() input: ValidateReportDto,
  ) {
    return this.execution.withScope(request, async (scope) => {
      const result = await this.reports.validate(scope, uuid(requestId), input, true);
      const { filteredTotal, ...data } = result;
      return withPaginationMeta(data, {
        page: result.page,
        pageSize: result.pageSize,
        total: filteredTotal,
      });
    });
  }
  @Post('result-corrections/:requestId/submit')
  @HttpCode(200)
  submitCorrection(
    @Req() request: Request,
    @Param('requestId') requestId: string,
    @Body() input: SubmitCorrectionDto,
  ) {
    return this.execution.withScope(request, async (scope) => {
      const { id, revision } = await this.reports.submit(
        scope,
        uuid(requestId),
        {
          ...input,
          baseOfficialReportVersionId: uuid(input.baseOfficialReportVersionId),
        },
        'CORRECTION_ONLY',
      );
      return { id, revision };
    });
  }
  @Post('result-corrections/:requestId/review-baseline')
  @HttpCode(200)
  reviewCorrectionBaseline(
    @Req() request: Request,
    @Param('requestId') requestId: string,
    @Body() input: ReviewCorrectionBaselineDto,
  ) {
    return this.execution.withScope(request, async (scope) => {
      const { id, revision } = await this.reports.reviewCorrectionBaseline(scope, uuid(requestId), {
        ...input,
        baseOfficialReportVersionId: uuid(input.baseOfficialReportVersionId),
      });
      return { id, revision };
    });
  }
  @Post('result-corrections/:requestId/approve')
  @HttpCode(200)
  approveCorrection(
    @Req() request: Request,
    @Param('requestId') requestId: string,
    @Body() input: ApproveCorrectionDto,
  ) {
    return this.execution.withScope(
      request,
      async (scope) =>
        (
          await this.decisions.approveCorrection(
            scope,
            uuid(requestId),
            {
              ...input,
              submittedVersionId: uuid(input.submittedVersionId),
              baseOfficialReportVersionId: uuid(input.baseOfficialReportVersionId),
            },
            request.get('Idempotency-Key') ?? '',
          )
        ).data,
    );
  }
  @Post('result-corrections/:requestId/return')
  @HttpCode(200)
  returnCorrection(
    @Req() request: Request,
    @Param('requestId') requestId: string,
    @Body() input: ProcessReportDto,
  ) {
    return this.processCorrection(request, requestId, 'return', input);
  }
  @Post('result-corrections/:requestId/reject')
  @HttpCode(200)
  rejectCorrection(
    @Req() request: Request,
    @Param('requestId') requestId: string,
    @Body() input: ProcessReportDto,
  ) {
    return this.processCorrection(request, requestId, 'reject', input);
  }
  @Post('result-corrections/:requestId/withdraw')
  @HttpCode(200)
  withdrawCorrection(
    @Req() request: Request,
    @Param('requestId') requestId: string,
    @Body() input: ProcessReportDto,
  ) {
    return this.processCorrection(request, requestId, 'withdraw', input);
  }
  private processCorrection(
    request: Request,
    requestId: string,
    action: 'return' | 'reject' | 'withdraw',
    input: ProcessReportDto,
  ) {
    return this.execution.withScope(request, async (scope) => {
      const { id, revision } = await this.reports.process(
        scope,
        uuid(requestId),
        action,
        {
          ...input,
          submittedVersionId: uuid(input.submittedVersionId),
        },
        'CORRECTION_ONLY',
      );
      return { id, revision };
    });
  }
  @Get('matches/:matchId/progression-corrections')
  listProgressionCorrections(
    @Req() request: Request,
    @Param('matchId') matchId: string,
    @Query() query: Record<string, unknown>,
  ) {
    return this.projection.progressionCorrections(request, uuid(matchId), query);
  }
  @Post('matches/:matchId/progression-corrections')
  createProgressionCorrection(
    @Req() request: Request,
    @Param('matchId') matchId: string,
    @Body() input: CreateProgressionCorrectionDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.execution.withScope(request, async (scope) => {
      const result = await this.progressionCorrections.create(
        scope,
        uuid(matchId),
        input,
        request.get('Idempotency-Key') ?? '',
      );
      response.status(result.status);
      return result.data;
    });
  }
  @Get('progression-correction-versions/:versionId')
  progressionCorrectionDetail(
    @Req() request: Request,
    @Param('versionId') versionId: string,
    @Query() query: Record<string, unknown>,
  ) {
    if (Object.keys(query).length) throw invalid();
    return this.projection.progressionCorrectionDetail(request, uuid(versionId));
  }
  @Patch('progression-correction-versions/:versionId')
  saveProgressionCorrection(
    @Req() request: Request,
    @Param('versionId') versionId: string,
    @Body() input: SaveProgressionCorrectionDto,
  ) {
    return this.execution.withScope(request, async (scope) => {
      const { id, revision } = await this.progressionCorrections.reviseDraft(
        scope,
        uuid(versionId),
        input,
      );
      return { id, revision };
    });
  }
  @Post('progression-correction-versions/:versionId/versions')
  createProgressionCorrectionSuccessor(
    @Req() request: Request,
    @Param('versionId') versionId: string,
    @Body() input: CreateProgressionCorrectionSuccessorDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.execution.withScope(request, async (scope) => {
      const result = await this.progressionCorrections.createSuccessor(
        scope,
        uuid(versionId),
        input,
        request.get('Idempotency-Key') ?? '',
      );
      response.status(result.status);
      return result.data;
    });
  }
  @Post('progression-correction-versions/:versionId/submit')
  @HttpCode(200)
  submitProgressionCorrection(
    @Req() request: Request,
    @Param('versionId') versionId: string,
    @Body() input: SubmitProgressionCorrectionDto,
  ) {
    return this.execution.withScope(request, async (scope) => {
      const { id, revision } = await this.progressionCorrections.submit(
        scope,
        uuid(versionId),
        input,
      );
      return { id, revision };
    });
  }
  @Post('progression-correction-versions/:versionId/approve')
  @HttpCode(200)
  approveProgressionCorrection(
    @Req() request: Request,
    @Param('versionId') versionId: string,
    @Body() input: ApproveProgressionCorrectionDto,
  ) {
    return this.execution.withScope(
      request,
      async (scope) =>
        (
          await this.progressionCorrections.approve(
            scope,
            uuid(versionId),
            { ...input, submittedVersionId: uuid(input.submittedVersionId) },
            request.get('Idempotency-Key') ?? '',
          )
        ).data,
    );
  }
  @Post('progression-correction-versions/:versionId/return')
  @HttpCode(200)
  returnProgressionCorrection(
    @Req() request: Request,
    @Param('versionId') versionId: string,
    @Body() input: ProcessProgressionCorrectionDto,
  ) {
    return this.processProgressionCorrection(request, versionId, 'return', input);
  }
  @Post('progression-correction-versions/:versionId/reject')
  @HttpCode(200)
  rejectProgressionCorrection(
    @Req() request: Request,
    @Param('versionId') versionId: string,
    @Body() input: ProcessProgressionCorrectionDto,
  ) {
    return this.processProgressionCorrection(request, versionId, 'reject', input);
  }
  @Post('progression-correction-versions/:versionId/withdraw')
  @HttpCode(200)
  withdrawProgressionCorrection(
    @Req() request: Request,
    @Param('versionId') versionId: string,
    @Body() input: ProcessProgressionCorrectionDto,
  ) {
    return this.processProgressionCorrection(request, versionId, 'withdraw', input);
  }
  private processProgressionCorrection(
    request: Request,
    versionId: string,
    action: 'return' | 'reject' | 'withdraw',
    input: ProcessProgressionCorrectionDto,
  ) {
    return this.execution.withScope(request, async (scope) => {
      const { id, revision } = await this.progressionCorrections.process(
        scope,
        uuid(versionId),
        action,
        {
          ...input,
          submittedVersionId: uuid(input.submittedVersionId),
        },
      );
      return { id, revision };
    });
  }
}
