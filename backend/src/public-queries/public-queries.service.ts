import { Inject, Injectable } from '@nestjs/common';
import { PublicReadExecutionService } from '../platform/public-read-execution';
import { StatisticsPublicReadService } from '../statistics-reporting/statistics-public-read.service';

@Injectable()
export class PublicQueriesService {
  constructor(
    @Inject(PublicReadExecutionService) protected readonly execution: PublicReadExecutionService,
    @Inject(StatisticsPublicReadService) protected readonly statistics: StatisticsPublicReadService,
  ) {}
}
