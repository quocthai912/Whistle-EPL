import { Controller, Inject } from '@nestjs/common';
import { PublicQueriesService } from './public-queries.service';

// Each story adds its GET handlers only when the corresponding projection is ready.
@Controller('api/v1/public')
export class PublicQueriesController {
  constructor(@Inject(PublicQueriesService) protected readonly queries: PublicQueriesService) {}
}
