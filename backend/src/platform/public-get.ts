import {
  All,
  applyDecorators,
  type ExecutionContext,
  MethodNotAllowedException,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';

// Match only declared public paths so unsupported verbs receive the safe 405
// envelope before any input parsing. Unknown paths still fall through to 404.
export function PublicGet(path: string) {
  return applyDecorators(
    All(path),
    UseGuards({
      canActivate(context: ExecutionContext) {
        const http = context.switchToHttp();
        if (http.getRequest<{ method: string }>().method !== 'GET') {
          http.getResponse<Response>().setHeader('Allow', 'GET');
          throw new MethodNotAllowedException();
        }
        return true;
      },
    }),
  );
}
