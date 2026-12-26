import type { ApplicationError } from './application-error';

/** FIFO admission outside transactions. Pass a released slot directly to the oldest waiter. */
export class PublicReadQueue {
  private active = 0;
  private readonly waiting = new Set<() => void>();

  constructor(
    private readonly capacity: number,
    private readonly maxWaiting: number,
    private readonly unavailable: () => ApplicationError,
  ) {}

  async run<T>(work: () => Promise<T>): Promise<T> {
    await this.acquire();
    try {
      return await work();
    } finally {
      const next = this.waiting.values().next().value;
      if (next) {
        this.waiting.delete(next);
        next();
      } else this.active--;
    }
  }

  private async acquire() {
    if (this.active < this.capacity) {
      this.active++;
      return;
    }
    if (this.waiting.size >= this.maxWaiting) throw this.unavailable();
    return new Promise<void>((resolve, reject) => {
      const grant = () => {
        clearTimeout(timer);
        resolve();
      };
      // Match the existing transaction admission wait budget.
      const timer = setTimeout(() => {
        this.waiting.delete(grant);
        reject(this.unavailable());
      }, 10000);
      this.waiting.add(grant);
    });
  }
}
