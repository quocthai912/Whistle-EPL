import { Controller, Get, Header, Param, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { ReportPreviewService, type ReportTarget } from './report-preview.service';
import { ReportReleaseService } from './report-release.service';

@Controller('api/v1/seasons/:seasonId/reports/:reportType')
export class ReportsController {
  constructor(
    private readonly previews: ReportPreviewService,
    private readonly release: ReportReleaseService,
  ) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  preview(@Req() request: Request, @Param() target: ReportTarget) {
    return this.previews.page(request, target);
  }
  @Get('export')
  download(@Req() request: Request, @Res() response: Response, @Param() target: ReportTarget) {
    return this.release.send(request, response, target);
  }
}
