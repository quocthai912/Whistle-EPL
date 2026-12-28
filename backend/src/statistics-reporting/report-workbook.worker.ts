import { parentPort } from 'node:worker_threads';
import { createWriteStream } from 'node:fs';
import { createHash } from 'node:crypto';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { writeWorkbook } from './report-workbook.service';
import type { CompetitionReport } from './report-preview.service';

export type WorkbookJob = { report: CompetitionReport; path: string; limit: number };
export type WorkbookReceipt = { size: number; digest: string };

async function generate({ report, path, limit }: WorkbookJob): Promise<WorkbookReceipt> {
  let size = 0;
  const digest = createHash('sha256');
  const meter = new Transform({
    transform(chunk: Buffer, _encoding, done) {
      size += chunk.length;
      if (size > limit) return done(new Error('Report staging capacity exceeded.'));
      digest.update(chunk);
      done(null, chunk);
    },
  });
  const writing = pipeline(meter, createWriteStream(path, { flags: 'wx', mode: 0o600 }));
  try {
    await Promise.all([writing, writeWorkbook(report, meter)]);
    return { size, digest: digest.digest('hex') };
  } finally {
    meter.destroy();
    await writing.catch(() => undefined);
  }
}
parentPort!.on('message', (job: WorkbookJob) => {
  void generate(job).then(
    (receipt) => parentPort!.postMessage(receipt),
    () => parentPort!.postMessage(null),
  );
});
