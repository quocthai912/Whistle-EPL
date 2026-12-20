import type { Request } from 'express';
import { LocalMediaStore } from '../../src/media/local-media.store';
import { PublicMediaReadService } from '../../src/media/public-media-read.service';
import type { PublicReadExecutionService } from '../../src/platform/public-read-execution';
import { barrier } from '../fixtures/test-clock';

it('bounds public transactions, queues a media burst and releases capacity on errors', async () => {
  const gate = barrier();
  let active = 0,
    peak = 0;
  const read = jest.fn(async () => {
    active++;
    peak = Math.max(peak, active);
    await gate.reached;
    active--;
    throw new Error('read failed');
  });
  const reader = new PublicMediaReadService(
    { read } as unknown as PublicReadExecutionService,
    new LocalMediaStore(),
  );
  const get = () => reader.read({ method: 'GET' } as Request, 'season', 'asset');
  const requests = Array.from({ length: 325 }, get);
  const results = Promise.allSettled(requests);
  await Promise.resolve();
  const started = read.mock.calls.length;
  gate.release();
  const settled = await results;
  expect(started).toBe(4);
  expect(peak).toBe(4);
  expect(read).toHaveBeenCalledTimes(324);
  expect(settled.at(-1)).toMatchObject({
    status: 'rejected',
    reason: { status: 503, code: 'DEPENDENCY_UNAVAILABLE' },
  });
  await expect(get()).rejects.toThrow('read failed');
});

it('drops timed-out requests before they can acquire database locks', async () => {
  jest.useFakeTimers();
  const gate = barrier();
  try {
    const read = jest.fn(async () => {
      await gate.reached;
      return { data: Buffer.from('ok') };
    });
    const reader = new PublicMediaReadService(
      { read } as unknown as PublicReadExecutionService,
      new LocalMediaStore(),
    );
    const get = () => reader.read({ method: 'GET' } as Request, 'season', 'asset');
    const running = Array.from({ length: 4 }, get);
    const timedOut = expect(get()).rejects.toMatchObject({
      status: 503,
      code: 'DEPENDENCY_UNAVAILABLE',
    });
    await jest.advanceTimersByTimeAsync(10000);
    await timedOut;
    gate.release();
    await Promise.all(running);
    expect(read).toHaveBeenCalledTimes(4);
    await expect(get()).resolves.toEqual(Buffer.from('ok'));
  } finally {
    gate.release();
    jest.useRealTimers();
  }
});
