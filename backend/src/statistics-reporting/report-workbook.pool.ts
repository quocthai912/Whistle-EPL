import { Worker } from 'node:worker_threads';
import type { WorkbookJob, WorkbookReceipt } from './report-workbook.worker';

// The release service reserves capacity before aggregation and retains it through delivery.
export const workbookCapacity = 2;

export class WorkbookPool {
  private readonly workers = new Set<Worker>();
  private readonly idle = new Set<Worker>();
  constructor(private readonly entry: string) {}
  private discard(worker: Worker) {
    this.idle.delete(worker);
    this.workers.delete(worker);
  }
  private acquire() {
    const ready = this.idle.values().next().value;
    if (ready) {
      this.idle.delete(ready);
      return ready;
    }
    if (this.workers.size >= workbookCapacity) throw new Error('No workbook worker available.');
    const worker = new Worker(this.entry);
    this.workers.add(worker);
    worker.on('exit', () => this.discard(worker));
    worker.on('error', () => this.discard(worker));
    return worker;
  }
  async write(job: WorkbookJob, signal: AbortSignal) {
    signal.throwIfAborted();
    const worker = this.acquire();
    try {
      const receipt = await new Promise<WorkbookReceipt>((resolve, reject) => {
        const fail = () => {
          cleanup();
          reject(new Error('Workbook generation failed.'));
        };
        const done = (value: WorkbookReceipt | null) => {
          if (!value) return fail();
          cleanup();
          resolve(value);
        };
        function cleanup() {
          worker.off('message', done);
          worker.off('error', fail);
          worker.off('exit', fail);
          signal.removeEventListener('abort', fail);
        }
        worker.once('message', done);
        worker.once('error', fail);
        worker.once('exit', fail);
        signal.addEventListener('abort', fail, { once: true });
        try {
          worker.postMessage(job);
        } catch {
          fail();
        }
      });
      this.idle.add(worker);
      return receipt;
    } catch (error) {
      await worker.terminate();
      this.discard(worker);
      throw error;
    }
  }
  async onModuleDestroy() {
    await Promise.all([...this.workers].map((worker) => worker.terminate()));
  }
}
