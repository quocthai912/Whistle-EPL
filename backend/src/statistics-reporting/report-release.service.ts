import { Inject, Injectable } from '@nestjs/common';
import type { Request, Response } from 'express';
import { createHash } from 'node:crypto';
import { open, rm, type FileHandle } from 'node:fs/promises';
import { join } from 'node:path';
import { WorkbookStaging } from './report-staging';
import { pipeline } from 'node:stream/promises';
import { ApplicationError } from '../platform/application-error';
import { ReportPreviewService, type ReportTarget } from './report-preview.service';
import { WorkbookPool, workbookCapacity } from './report-workbook.pool';
import type { WorkbookReceipt } from './report-workbook.worker';
import { workbookMime } from './report-workbook.service';

const maxBytes = 32 * 1024 * 1024;
const unavailable = () =>
  new ApplicationError(
    503,
    'TEMPORARILY_UNAVAILABLE',
    'Không thể tạo tệp báo cáo. Vui lòng thử lại sau.',
  );

async function verify(file: FileHandle, { size, digest }: WorkbookReceipt, signal: AbortSignal) {
  if (size < 22 || size > maxBytes || (await file.stat()).size !== size) throw unavailable();
  const marker = Buffer.alloc(4);
  for (const [offset, signature] of [
    [0, 0x04034b50],
    [size - 22, 0x06054b50],
  ]) {
    const { bytesRead } = await file.read(marker, 0, 4, offset);
    if (bytesRead !== 4 || marker.readUInt32LE(0) !== signature) throw unavailable();
  }
  const hash = createHash('sha256');
  for await (const chunk of file.createReadStream({ start: 0, autoClose: false, signal }))
    hash.update(chunk);
  if (hash.digest('hex') !== digest) throw unavailable();
}

@Injectable()
export class ReportReleaseService {
  private active = 0;
  constructor(
    private readonly previews: ReportPreviewService,
    private readonly pool: WorkbookPool,
    private readonly staging: WorkbookStaging,
    @Inject('REPORT_DELIVERY_TIMEOUT_MS') private readonly deliveryTimeoutMs: number,
  ) {}

  async send(request: Request, response: Response, target: ReportTarget) {
    let admitted = false;
    const abort = new AbortController();
    const disconnect = () => abort.abort();
    response.once('close', disconnect);
    try {
      if (response.destroyed) return;
      const report = await this.previews.confirmed(request, target, () => {
        if (admitted) return;
        if (this.active >= workbookCapacity) throw unavailable();
        this.active++;
        admitted = true;
      });
      if (abort.signal.aborted) return;
      const dir = await this.staging.create();
      try {
        const path = join(dir, 'report.xlsx');
        const receipt = await this.pool.write({ report, path, limit: maxBytes }, abort.signal);
        const file = await open(path, 'r');
        try {
          await verify(file, receipt, abort.signal);
          // Verify and serve the same private file descriptor. Commit the decision before sending headers.
          await this.previews.confirmed(request, target);
          if (abort.signal.aborted || response.destroyed) return;
          response.setHeader('Content-Type', workbookMime);
          response.setHeader('Cache-Control', 'no-store');
          response.setHeader(
            'Content-Disposition',
            'attachment; filename="' + report.form + '-' + report.date + '.xlsx"',
          );
          response.setHeader('Content-Length', receipt.size);
          response.setHeader('X-Content-Type-Options', 'nosniff');
          response.strictContentLength = true;
          // Bound the whole transfer, even if a slow receiver occasionally drains.
          await pipeline(
            file.createReadStream({ start: 0, end: receipt.size - 1, autoClose: false }),
            response,
            { signal: AbortSignal.timeout(this.deliveryTimeoutMs) },
          );
        } finally {
          await file.close();
        }
      } finally {
        await rm(dir, { recursive: true, force: true, maxRetries: 3 });
      }
    } catch (error) {
      if (response.headersSent || response.destroyed) {
        response.destroy();
        return;
      }
      if (error instanceof ApplicationError) throw error;
      throw unavailable();
    } finally {
      response.off('close', disconnect);
      if (admitted) this.active--;
    }
  }
}
