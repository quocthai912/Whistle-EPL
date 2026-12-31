import { SchedulePublicReadService } from './scheduling/schedule-public-read.service';
import { ResultsPublicReadService } from './match-results/results-public-read.service';
import { RegistryPublicReadService } from './registry-registration/registry-public-read.service';
import { SeasonsPublicReadService } from './season-regulations/seasons-public-read.service';
import { PublicQueriesController } from './public-queries/public-queries.controller';
import { PublicQueriesService } from './public-queries/public-queries.service';
import { DashboardQueryService } from './public-queries/dashboard-query.service';
import { StatisticsPublicReadService } from './statistics-reporting/statistics-public-read.service';
import { PublicMediaController } from './media/public-media.controller';
import { PublicMediaReadService } from './media/public-media-read.service';
import { PublicReadExecutionService } from './platform/public-read-execution';
import { resultsDependencyModule } from './match-results/results-dependency-facts';
import { ResultImpactService } from './match-results/result-impact.service';
import { SummaryEligibilityService } from './statistics-reporting/summary-eligibility.service';
import { EligibilityReviewsService } from './match-results/eligibility-reviews.service';
import { MatchReportsService } from './match-results/match-reports.service';
import { MatchReportsController } from './match-results/match-reports.controller';
import { ReportProjection } from './match-results/report-projection';
import { MatchProgressionService } from './match-results/match-progression.service';
import { ProgressionCorrectionsService } from './match-results/progression-corrections.service';
import { ResultDecisionsService } from './match-results/result-decisions.service';
import { ScheduleReconciliationService } from './scheduling/schedule-reconciliation.service';
import { SeasonStatistics } from './statistics-reporting/season-statistics.service';
import { ReportsController } from './statistics-reporting/reports.controller';
import { RankingResolutionsController } from './statistics-reporting/ranking-resolutions.controller';
import { RankingResolutionsService } from './statistics-reporting/ranking-resolutions.service';
import { SummaryReadinessService } from './statistics-reporting/summary-readiness.service';
import { SummaryVersionsController } from './statistics-reporting/summary-versions.controller';
import { SummaryVersionsService } from './statistics-reporting/summary-versions.service';
import { ReportPreviewService } from './statistics-reporting/report-preview.service';
import { ReportReleaseService } from './statistics-reporting/report-release.service';
import { WorkbookStaging } from './statistics-reporting/report-staging';
import { WorkbookPool } from './statistics-reporting/report-workbook.pool';
import { StatisticsQueryService } from './statistics-reporting/statistics-query.service';
import { statisticsDependencyModule } from './statistics-reporting/statistics-dependency-facts';
import { Controller, Get, Module, ServiceUnavailableException } from '@nestjs/common';
import { DatabaseService } from './platform/database.service';
import { AdmissionService } from './platform/admission.service';
import { ScheduleModule } from '@nestjs/schedule';
import { TechnicalCleanupService } from './operations/technical-cleanup.service';
import { AuthController } from './identity-access/auth.controller';
import { CsrfService } from './identity-access/csrf.service';
import { AuthService } from './identity-access/auth.service';
import { AccountsController } from './identity-access/accounts.controller';
import { AccountsService } from './identity-access/accounts.service';
import { AdministrationExecution } from './identity-access/administration-execution';
import { GrantsController } from './identity-access/grants.controller';
import { GrantsService } from './identity-access/grants.service';
import { DelegationsController } from './identity-access/delegations.controller';
import { DelegationProposalService } from './identity-access/delegation-proposal.service';
import { AuditController } from './audit/audit.controller';
import { AuditQueryService } from './audit/audit-query.service';
import { BusinessHistoryService } from './audit/business-history.service';
import { AuditWriterService } from './audit/audit-writer.service';
import { BusinessExecutionService } from './platform/business-execution';
import { HttpBusinessExecutionAdapter } from './platform/http-business-execution';
import {
  registerDependencyModules,
  SeasonDependenciesService,
} from './season-regulations/season-dependencies.service';
import type { DependencyModuleRegistration } from './season-regulations/season-dependencies.port';
import { SeasonsController } from './season-regulations/seasons.controller';
import { ClubsController } from './registry-registration/clubs.controller';
import { ClubsService } from './registry-registration/clubs.service';
import { LocalMediaStore } from './media/local-media.store';
import { MediaController } from './media/media.controller';
import { MediaService } from './media/media.service';
import { MasterAvailabilityService } from './platform/master-availability';
import { MasterCorrectionImpactService } from './platform/master-correction-impact';
import { StadiumsController } from './scheduling/stadiums.controller';
import { StadiumsService } from './scheduling/stadiums.service';
import { SchedulesController } from './scheduling/schedules.controller';
import { SchedulesService } from './scheduling/schedules.service';
import { ScheduleChangesService } from './scheduling/schedule-changes.service';
import { ScheduleChangesController } from './scheduling/schedule-changes.controller';
import { SeasonLifecycleController } from './season-regulations/season-lifecycle.controller';
import { SeasonLifecycleService } from './season-regulations/season-lifecycle.service';
import { SeasonsService } from './season-regulations/seasons.service';
import { RegulationsController } from './season-regulations/regulations.controller';
import { RegulationsService } from './season-regulations/regulations.service';
import { RegulationActivationService } from './season-regulations/regulation-activation.service';
import { RegulationDecisionService } from './season-regulations/regulation-decision.service';
import { RegulationJobsService } from './season-regulations/regulation-jobs.service';
import { RegulationChangesController } from './season-regulations/regulation-changes.controller';
import { RegulationChangeService } from './season-regulations/regulation-change.service';
import { registryRegistrationDependencyModule } from './registry-registration/registration-dependency-facts';
import { ReceiptExceptionsController } from './registry-registration/receipt-exceptions.controller';
import { RegistrationIntakeService } from './registry-registration/registration-intake.service';
import { ClubApplicationCorrectionsController } from './registry-registration/club-application-corrections.controller';
import { ClubApplicationCorrectionsService } from './registry-registration/club-application-corrections.service';
import { ClubApplicationsController } from './registry-registration/club-applications.controller';
import { ClubApplicationsService } from './registry-registration/club-applications.service';
import { PlayersController } from './registry-registration/players.controller';
import { PlayersService } from './registry-registration/players.service';
import { PlayerPortraitsController } from './registry-registration/player-portraits.controller';
import { PlayerPortraitsService } from './registry-registration/player-portraits.service';
import { PlayerRegistrationsController } from './registry-registration/player-registrations.controller';
import { PlayerRegistrationsService } from './registry-registration/player-registrations.service';
import { RegistrationCorrectionsController } from './registry-registration/registration-corrections.controller';
import { RegistrationCorrectionsService } from './registry-registration/registration-corrections.service';
import { RegistrationPlansController } from './registry-registration/registration-plans.controller';
import { RegistrationPlansService } from './registry-registration/registration-plans.service';

import { schedulingDependencyModule } from './scheduling/scheduling-dependency-facts';

// Register complete owned capabilities including UC22 seasonClosingReadiness.
const installedDependencyModules: readonly DependencyModuleRegistration[] = [
  registryRegistrationDependencyModule,
  schedulingDependencyModule,
  resultsDependencyModule,
  statisticsDependencyModule,
];

/** Builds the current static source catalog and checks it when a database is configured. */
export async function createSeasonDependenciesService(
  database: DatabaseService | null,
): Promise<SeasonDependenciesService> {
  const registration = registerDependencyModules(installedDependencyModules);
  const dependencies = new SeasonDependenciesService(registration);
  if (database) await database.client.$transaction((tx) => dependencies.assertStartupCatalog(tx));
  return dependencies;
}

@Controller(['health', 'api/v1/health'])
class HealthController {
  @Get()
  health(): { status: string } {
    return { status: 'ok' };
  }
}

@Controller(['ready', 'api/v1/ready'])
class ReadinessController {
  @Get()
  async ready(): Promise<{ status: string }> {
    let database: DatabaseService | undefined;
    try {
      database = new DatabaseService(process.env.DATABASE_URL ?? '');
      const state = await database.client.maintenanceState.findUniqueOrThrow({
        where: { singletonId: 1 },
      });
      if (
        state.closed ||
        (await new AdmissionService(process.env.MAINTENANCE_MARKER_PATH).hostClosed())
      )
        throw new Error('Maintenance');
      return { status: 'ready' };
    } catch {
      throw new ServiceUnavailableException('Hệ thống chưa sẵn sàng.');
    } finally {
      await database?.close();
    }
  }
}

@Module({
  imports: [ScheduleModule.forRoot()],
  controllers: [
    MatchReportsController,
    ReportsController,
    RankingResolutionsController,
    SummaryVersionsController,
    HealthController,
    ReadinessController,
    AuthController,
    AccountsController,
    GrantsController,
    DelegationsController,
    AuditController,
    SeasonsController,
    SeasonLifecycleController,
    ClubsController,
    StadiumsController,
    SchedulesController,
    ScheduleChangesController,
    PublicQueriesController,
    MediaController,
    PublicMediaController,
    RegulationsController,
    RegulationChangesController,
    ReceiptExceptionsController,
    ClubApplicationCorrectionsController,
    ClubApplicationsController,
    PlayersController,
    PlayerPortraitsController,
    RegistrationCorrectionsController,
    RegistrationPlansController,
    PlayerRegistrationsController,
  ],
  providers: [
    {
      provide: StatisticsQueryService,
      inject: [HttpBusinessExecutionAdapter, SeasonStatistics],
      useFactory: (execution: HttpBusinessExecutionAdapter, statistics: SeasonStatistics) =>
        new StatisticsQueryService(execution, statistics),
    },
    {
      provide: ReportProjection,
      inject: [HttpBusinessExecutionAdapter],
      useFactory: (execution: HttpBusinessExecutionAdapter) => new ReportProjection(execution),
    },
    {
      provide: ScheduleChangesService,
      inject: [
        HttpBusinessExecutionAdapter,
        RegulationActivationService,
        AuditWriterService,
        BusinessHistoryService,
        SeasonDependenciesService,
      ],
      useFactory: (
        execution: HttpBusinessExecutionAdapter,
        activation: RegulationActivationService,
        audit: AuditWriterService,
        history: BusinessHistoryService,
        dependencies: SeasonDependenciesService,
      ) => new ScheduleChangesService(execution, activation, audit, history, dependencies),
    },
    {
      provide: SchedulesService,
      inject: [
        HttpBusinessExecutionAdapter,
        RegulationActivationService,
        AuditWriterService,
        BusinessHistoryService,
      ],
      useFactory: (
        execution: HttpBusinessExecutionAdapter,
        activation: RegulationActivationService,
        audit: AuditWriterService,
        history: BusinessHistoryService,
      ) => new SchedulesService(execution, activation, audit, history),
    },
    {
      provide: PlayersService,
      inject: [
        HttpBusinessExecutionAdapter,
        AuditWriterService,
        BusinessHistoryService,
        ResultImpactService,
      ],
      useFactory: (
        execution: HttpBusinessExecutionAdapter,
        audit: AuditWriterService,
        history: BusinessHistoryService,
        resultImpact: ResultImpactService,
      ) => new PlayersService(execution, audit, history, resultImpact),
    },
    {
      provide: SummaryEligibilityService,
      inject: [AuditWriterService, SeasonDependenciesService],
      useFactory: (audit: AuditWriterService, dependencies: SeasonDependenciesService) =>
        new SummaryEligibilityService(audit, dependencies),
    },
    SchedulePublicReadService,
    ResultsPublicReadService,
    RegistryPublicReadService,
    PublicQueriesService,
    DashboardQueryService,
    SeasonsPublicReadService,
    {
      provide: StatisticsPublicReadService,
      inject: [SeasonStatistics, StatisticsQueryService],
      useFactory: (statistics: SeasonStatistics, query: StatisticsQueryService) =>
        new StatisticsPublicReadService(statistics, query),
    },
    { provide: SeasonStatistics, useFactory: () => new SeasonStatistics() },
    {
      provide: SummaryReadinessService,
      inject: [SeasonStatistics, SeasonDependenciesService],
      useFactory: (statistics: SeasonStatistics, dependencies: SeasonDependenciesService) =>
        new SummaryReadinessService(statistics, dependencies),
    },
    SummaryVersionsService,
    ReportPreviewService,
    RankingResolutionsService,
    ReportReleaseService,
    WorkbookStaging,
    { provide: 'REPORT_DELIVERY_TIMEOUT_MS', useValue: 120_000 },
    {
      provide: WorkbookPool,
      useFactory: () =>
        new WorkbookPool(require.resolve('./statistics-reporting/report-workbook.worker')),
    },
    {
      provide: ScheduleReconciliationService,
      inject: [AuditWriterService],
      useFactory: (audit: AuditWriterService) => new ScheduleReconciliationService(audit),
    },
    {
      provide: MatchReportsService,
      inject: [BusinessExecutionService, RegulationActivationService, AuditWriterService],
      useFactory: (
        execution: BusinessExecutionService,
        activation: RegulationActivationService,
        audit: AuditWriterService,
      ) => new MatchReportsService(execution, activation, audit),
    },
    {
      provide: MatchProgressionService,
      inject: [BusinessExecutionService, RegulationActivationService, AuditWriterService],
      useFactory: (
        execution: BusinessExecutionService,
        activation: RegulationActivationService,
        audit: AuditWriterService,
      ) => new MatchProgressionService(execution, activation, audit),
    },
    {
      provide: ProgressionCorrectionsService,
      inject: [BusinessExecutionService, RegulationActivationService, AuditWriterService],
      useFactory: (
        execution: BusinessExecutionService,
        activation: RegulationActivationService,
        audit: AuditWriterService,
      ) => new ProgressionCorrectionsService(execution, activation, audit),
    },
    {
      provide: ResultDecisionsService,
      inject: [
        BusinessExecutionService,
        RegulationActivationService,
        AuditWriterService,
        SeasonStatistics,
        ScheduleReconciliationService,
        ResultImpactService,
        SummaryEligibilityService,
      ],
      useFactory: (
        execution: BusinessExecutionService,
        activation: RegulationActivationService,
        audit: AuditWriterService,
        statistics: SeasonStatistics,
        reconciliation: ScheduleReconciliationService,
        impact: ResultImpactService,
        summaries: SummaryEligibilityService,
      ) =>
        new ResultDecisionsService(
          execution,
          activation,
          audit,
          statistics,
          reconciliation,
          impact,
          summaries,
        ),
    },
    {
      provide: ResultImpactService,
      inject: [AuditWriterService, SummaryEligibilityService],
      useFactory: (audit: AuditWriterService, summaries: SummaryEligibilityService) =>
        new ResultImpactService(audit, summaries),
    },
    {
      provide: EligibilityReviewsService,
      inject: [
        BusinessExecutionService,
        RegulationActivationService,
        AuditWriterService,
        SummaryEligibilityService,
      ],
      useFactory: (
        execution: BusinessExecutionService,
        activation: RegulationActivationService,
        audit: AuditWriterService,
        summaries: SummaryEligibilityService,
      ) => new EligibilityReviewsService(execution, activation, audit, summaries),
    },
    {
      provide: PlayerPortraitsService,
      inject: [HttpBusinessExecutionAdapter, AuditWriterService, LocalMediaStore],
      useFactory: (
        execution: HttpBusinessExecutionAdapter,
        audit: AuditWriterService,
        storage: LocalMediaStore,
      ) => new PlayerPortraitsService(execution, audit, storage),
    },
    {
      provide: RegistrationIntakeService,
      inject: [HttpBusinessExecutionAdapter, RegulationActivationService, AuditWriterService],
      useFactory: (
        execution: HttpBusinessExecutionAdapter,
        activation: RegulationActivationService,
        audit: AuditWriterService,
      ) => new RegistrationIntakeService(execution, activation, audit),
    },
    {
      provide: ClubApplicationCorrectionsService,
      inject: [HttpBusinessExecutionAdapter, RegulationActivationService, AuditWriterService],
      useFactory: (
        execution: HttpBusinessExecutionAdapter,
        activation: RegulationActivationService,
        audit: AuditWriterService,
      ) => new ClubApplicationCorrectionsService(execution, activation, audit),
    },
    {
      provide: ClubApplicationsService,
      inject: [
        HttpBusinessExecutionAdapter,
        RegulationActivationService,
        RegistrationIntakeService,
        AuditWriterService,
        BusinessHistoryService,
        SeasonStatistics,
        SummaryEligibilityService,
      ],
      useFactory: (
        execution: HttpBusinessExecutionAdapter,
        activation: RegulationActivationService,
        intake: RegistrationIntakeService,
        audit: AuditWriterService,
        history: BusinessHistoryService,
        statistics: SeasonStatistics,
        summaries: SummaryEligibilityService,
      ) =>
        new ClubApplicationsService(
          execution,
          activation,
          intake,
          audit,
          history,
          statistics,
          summaries,
        ),
    },
    {
      provide: PlayerRegistrationsService,
      inject: [
        HttpBusinessExecutionAdapter,
        RegulationActivationService,
        RegistrationIntakeService,
        AuditWriterService,
        BusinessHistoryService,
        ResultImpactService,
      ],
      useFactory: (
        execution: HttpBusinessExecutionAdapter,
        activation: RegulationActivationService,
        intake: RegistrationIntakeService,
        audit: AuditWriterService,
        history: BusinessHistoryService,
        impact: ResultImpactService,
      ) => new PlayerRegistrationsService(execution, activation, intake, audit, impact, history),
    },
    {
      provide: RegistrationPlansService,
      inject: [
        HttpBusinessExecutionAdapter,
        RegulationActivationService,
        RegistrationIntakeService,
        AuditWriterService,
        ResultImpactService,
      ],
      useFactory: (
        execution: HttpBusinessExecutionAdapter,
        activation: RegulationActivationService,
        intake: RegistrationIntakeService,
        audit: AuditWriterService,
        impact: ResultImpactService,
      ) => new RegistrationPlansService(execution, activation, intake, audit, impact),
    },
    {
      provide: RegistrationCorrectionsService,
      inject: [
        HttpBusinessExecutionAdapter,
        RegulationActivationService,
        RegistrationIntakeService,
        AuditWriterService,
        ResultImpactService,
      ],
      useFactory: (
        execution: HttpBusinessExecutionAdapter,
        activation: RegulationActivationService,
        intake: RegistrationIntakeService,
        audit: AuditWriterService,
        resultImpact: ResultImpactService,
      ) => new RegistrationCorrectionsService(execution, activation, intake, audit, resultImpact),
    },
    {
      provide: MasterCorrectionImpactService,
      inject: [HttpBusinessExecutionAdapter, SeasonDependenciesService],
      useFactory: (
        execution: HttpBusinessExecutionAdapter,
        dependencies: SeasonDependenciesService,
      ) => new MasterCorrectionImpactService(execution, dependencies),
    },
    {
      provide: SeasonLifecycleService,
      inject: [HttpBusinessExecutionAdapter, SeasonDependenciesService, AuditWriterService],
      useFactory: (
        execution: HttpBusinessExecutionAdapter,
        dependencies: SeasonDependenciesService,
        audit: AuditWriterService,
      ) => new SeasonLifecycleService(execution, dependencies, audit),
    },
    {
      provide: StadiumsService,
      inject: [HttpBusinessExecutionAdapter, AuditWriterService, BusinessHistoryService],
      useFactory: (
        execution: HttpBusinessExecutionAdapter,
        audit: AuditWriterService,
        history: BusinessHistoryService,
      ) => new StadiumsService(execution, audit, history),
    },
    {
      provide: MasterAvailabilityService,
      inject: [HttpBusinessExecutionAdapter, AuditWriterService],
      useFactory: (execution: HttpBusinessExecutionAdapter, audit: AuditWriterService) =>
        new MasterAvailabilityService(execution, audit),
    },
    PublicMediaReadService,
    {
      provide: PublicReadExecutionService,
      inject: [DatabaseService],
      useFactory: (db: DatabaseService | null) => new PublicReadExecutionService(db),
    },
    { provide: LocalMediaStore, useFactory: () => new LocalMediaStore() },
    {
      provide: MediaService,
      inject: [HttpBusinessExecutionAdapter, AuditWriterService, LocalMediaStore],
      useFactory: (
        execution: HttpBusinessExecutionAdapter,
        audit: AuditWriterService,
        storage: LocalMediaStore,
      ) => new MediaService(execution, audit, storage),
    },
    {
      provide: ClubsService,
      inject: [HttpBusinessExecutionAdapter, AuditWriterService, BusinessHistoryService],
      useFactory: (
        execution: HttpBusinessExecutionAdapter,
        audit: AuditWriterService,
        history: BusinessHistoryService,
      ) => new ClubsService(execution, audit, history),
    },
    {
      provide: AuditWriterService,
      useFactory: () => new AuditWriterService(),
    },
    {
      provide: BusinessExecutionService,
      inject: [DatabaseService],
      useFactory: (database: DatabaseService | null) =>
        database ? new BusinessExecutionService(database) : null,
    },
    {
      provide: HttpBusinessExecutionAdapter,
      inject: [AuthService, BusinessExecutionService],
      useFactory: (auth: AuthService, execution: BusinessExecutionService | null) =>
        execution ? new HttpBusinessExecutionAdapter(auth, execution) : null,
    },
    {
      provide: BusinessHistoryService,
      inject: [DatabaseService, AuthService],
      useFactory: (database: DatabaseService | null, auth: AuthService) =>
        database ? new BusinessHistoryService(database, auth) : null,
    },
    {
      provide: SeasonsService,
      inject: [HttpBusinessExecutionAdapter, AuditWriterService, BusinessHistoryService],
      useFactory: (
        execution: HttpBusinessExecutionAdapter,
        audit: AuditWriterService,
        history: BusinessHistoryService,
      ) => new SeasonsService(execution, audit, history),
    },
    {
      provide: RegulationsService,
      inject: [
        HttpBusinessExecutionAdapter,
        AuditWriterService,
        BusinessHistoryService,
        RegulationDecisionService,
        RegulationActivationService,
      ],
      useFactory: (
        execution: HttpBusinessExecutionAdapter,
        audit: AuditWriterService,
        history: BusinessHistoryService,
        decisions: RegulationDecisionService,
        activation: RegulationActivationService,
      ) => new RegulationsService(execution, audit, history, decisions, activation),
    },
    {
      provide: RegulationActivationService,
      inject: [SeasonDependenciesService, AuditWriterService],
      useFactory: (dependencies: SeasonDependenciesService, audit: AuditWriterService) =>
        new RegulationActivationService(dependencies, audit),
    },
    {
      provide: RegulationChangeService,
      inject: [
        HttpBusinessExecutionAdapter,
        RegulationActivationService,
        RegulationDecisionService,
        AuditWriterService,
      ],
      useFactory: (
        execution: HttpBusinessExecutionAdapter,
        activation: RegulationActivationService,
        decisions: RegulationDecisionService,
        audit: AuditWriterService,
      ) => new RegulationChangeService(execution, activation, decisions, audit),
    },
    {
      provide: RegulationJobsService,
      inject: [DatabaseService, BusinessExecutionService, RegulationActivationService],
      useFactory: (
        database: DatabaseService | null,
        execution: BusinessExecutionService | null,
        activation: RegulationActivationService,
      ) => new RegulationJobsService(database, execution, activation),
    },
    {
      provide: RegulationDecisionService,
      inject: [RegulationActivationService, AuditWriterService],
      useFactory: (activation: RegulationActivationService, audit: AuditWriterService) =>
        new RegulationDecisionService(activation, audit),
    },
    {
      provide: SeasonDependenciesService,
      inject: [DatabaseService],
      useFactory: createSeasonDependenciesService,
    },
    {
      provide: AuditQueryService,
      inject: [DatabaseService, AuthService],
      useFactory: (database: DatabaseService, auth: AuthService) =>
        new AuditQueryService(database, auth),
    },
    {
      provide: DelegationProposalService,
      inject: [AdministrationExecution],
      useFactory: (execution: AdministrationExecution) => new DelegationProposalService(execution),
    },
    {
      provide: GrantsService,
      inject: [AdministrationExecution],
      useFactory: (execution: AdministrationExecution) => new GrantsService(execution),
    },
    {
      provide: AdministrationExecution,
      inject: [DatabaseService, AuthService],
      useFactory: (database: DatabaseService, auth: AuthService) =>
        new AdministrationExecution(database, auth),
    },
    {
      provide: AccountsService,
      inject: [AdministrationExecution],
      useFactory: (execution: AdministrationExecution) => new AccountsService(execution),
    },
    {
      provide: DatabaseService,
      useFactory: () =>
        process.env.DATABASE_URL ? new DatabaseService(process.env.DATABASE_URL) : null,
    },
    {
      provide: CsrfService,
      inject: [DatabaseService],
      useFactory: (database: DatabaseService) => new CsrfService(database),
    },
    {
      provide: AuthService,
      inject: [DatabaseService],
      useFactory: (database: DatabaseService) => new AuthService(database),
    },
    {
      provide: TechnicalCleanupService,
      useFactory: () =>
        new TechnicalCleanupService(
          process.env.DATABASE_URL ? new DatabaseService(process.env.DATABASE_URL) : undefined,
        ),
    },
  ],
  exports: [
    AuditWriterService,
    BusinessExecutionService,
    HttpBusinessExecutionAdapter,
    BusinessHistoryService,
    SeasonDependenciesService,
  ],
})
export class AppModule {}
