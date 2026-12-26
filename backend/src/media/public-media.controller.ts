import { Controller, Inject, Param, Query, Req, Res } from '@nestjs/common';
import { PublicGet } from '../platform/public-get';
import type { Request, Response } from 'express';
import { markValidatedFileResponse } from '../platform/response-envelope.interceptor';
import { parsePublicDetail, publicId } from '../public-queries/public-query.dto';
import { PublicMediaReadService } from './public-media-read.service';

@Controller('api/v1/public/seasons/:seasonId/media')
export class PublicMediaController {
  constructor(@Inject(PublicMediaReadService) private readonly media: PublicMediaReadService) {}
  @PublicGet(':assetId')
  async read(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
    @Param('seasonId') season: string,
    @Param('assetId') asset: string,
    @Query() query: unknown,
  ) {
    parsePublicDetail('media', query);
    const bytes = await this.media.read(request, publicId(season), publicId(asset));
    return markValidatedFileResponse(response, bytes, 'image/webp');
  }
}
