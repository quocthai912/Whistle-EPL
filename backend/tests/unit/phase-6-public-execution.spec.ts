import { DatabaseService } from '../../src/platform/database.service';
import { AdmissionService } from '../../src/platform/admission.service';
import { PublicReadExecutionService } from '../../src/platform/public-read-execution';
import { HttpBusinessExecutionAdapter } from '../../src/platform/http-business-execution';
import { BusinessExecutionService } from '../../src/platform/business-execution';
import type { AuthService } from '../../src/identity-access/auth.service';
import type { Request } from 'express';

const id = 'aaaaaaaa-1111-4111-8111-111111111111';
const request = { method: 'GET', headers: { cookie: 'session=ignored' } };
const season = { kind: 'season', key: id } as const;
const scope = { requested: [season] };
function fixture() {
  let tick = 0;
  const now = async () => new Date(++tick * 1000);
  const database = new DatabaseService('postgresql://unused', { now }, new AdmissionService());
  const query = jest.fn(async (sql: string, keys: string[]) =>
    keys instanceof Array ? keys.map((key) => ({ key })) : [{ key: 'maintenance-admission' }],
  );
  const state = jest.fn(async () => ({ closed: false }));
  const forbidden = jest.fn(() => {
    throw new Error('unexpected database operation');
  });
  const db = new Proxy(
    { $queryRawUnsafe: query, maintenanceState: { findUnique: state } },
    {
      get(target, key) {
        return Object.hasOwn(target, key) ? Reflect.get(target, key) : forbidden();
      },
    },
  );
  const transactions = jest.fn(async (fn: (tx: unknown) => Promise<unknown>) => fn(db));
  Object.assign(database.client, { $transaction: transactions });
  return {
    read: new PublicReadExecutionService(database),
    database,
    query,
    state,
    transactions,
    now,
    forbidden,
  };
}

it('skips a disconnected request after waiting for shared capacity and releases its slot', async () => {
  const { read, transactions, database } = fixture();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const active = Array.from({ length: database.poolSize - 1 }, () =>
    read.read(request, scope, () => gate),
  );
  const socket = { destroyed: false };
  const client = { ...request, socket };
  const queued = read.read(client, scope, async () => 'disconnected');
  socket.destroyed = true;
  release();
  await expect(queued).rejects.toMatchObject({ code: 'DEPENDENCY_UNAVAILABLE' });
  await Promise.all(active);
  expect(transactions).toHaveBeenCalledTimes(active.length);
  await expect(read.read(request, scope, async () => 'next')).resolves.toMatchObject({
    data: 'next',
  });
});

it('shares admission across discovery and detail and restores capacity after failures', async () => {
  const { read, transactions } = fixture();
  const discovery = { requested: [], seasonCollection: true };
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const active = Array.from({ length: 9 }, () => read.read(request, discovery, () => gate));
  const waiting = Promise.allSettled(
    Array.from({ length: 20 }, (_, i) =>
      read.read(request, i % 2 ? discovery : scope, async () => i),
    ),
  );
  try {
    await expect(read.read(request, scope, async () => 'overflow')).rejects.toMatchObject({
      code: 'TRANSACTION_UNAVAILABLE',
    });
    expect(transactions).toHaveBeenCalledTimes(9);
  } finally {
    release();
    await Promise.all(active);
  }
  expect((await waiting).map((result) => result.status)).toEqual(Array(20).fill('fulfilled'));
  await expect(
    read.read(request, discovery, async () => Promise.reject(new Error())),
  ).rejects.toMatchObject({
    code: 'DEPENDENCY_UNAVAILABLE',
  });
  await Promise.all(active.map(() => read.read(request, discovery, async () => null)));
});

it('admits a shared seasonal read without session or actor and keeps one business instant across owners', async () => {
  const { read, query, transactions, now, forbidden } = fixture();
  const result = await read.read(request, scope, async (context) => {
    expect(context.executionActor).toBeUndefined();
    const owner = () => context.asOf;
    expect(Object.isFrozen(context)).toBe(true);
    const first = owner();
    await now();
    return [first, owner()];
  });
  expect(result).toEqual({
    data: [new Date(1000).toISOString(), new Date(1000).toISOString()],
    meta: { asOf: new Date(1000).toISOString(), loadedAt: new Date(3000).toISOString() },
  });
  expect(transactions).toHaveBeenCalledWith(
    expect.any(Function),
    expect.objectContaining({ isolationLevel: 'ReadCommitted' }),
  );
  expect(query.mock.calls.map(([sql]) => sql)).toEqual([
    expect.stringMatching(/maintenance-admission.*FOR SHARE/),
    expect.stringMatching(/"season".*FOR SHARE/),
  ]);
  expect(forbidden).not.toHaveBeenCalled();
});

it.each(['bad', '00000000-0000-0000-0000-000000000000', id.replace('4111', '1111')])(
  'rejects %s before admission',
  async (key) => {
    const { read, transactions } = fixture();
    await expect(
      read.read(request, { requested: [{ ...season, key }] }, jest.fn()),
    ).rejects.toMatchObject({ status: 400, code: 'INVALID_INPUT' });
    expect(transactions).not.toHaveBeenCalled();
  },
);
it('preserves maintenance and does not run work', async () => {
  const { read, state, forbidden } = fixture();
  state.mockResolvedValue({ closed: true });
  await expect(read.read(request, scope, forbidden)).rejects.toMatchObject({ code: 'MAINTENANCE' });
  expect(forbidden).not.toHaveBeenCalled();
});
it.each([true, false])('rediscover missing lock, requested=%s', async (requested) => {
  const { read, query, forbidden } = fixture();
  query.mockResolvedValueOnce([{ key: 'guard' }]).mockResolvedValueOnce([]);
  const discover = jest.fn(async () => [season]);
  await expect(
    read.read(request, { requested: requested ? [season] : [], discover }, forbidden),
  ).rejects.toMatchObject(
    requested
      ? { status: 404, code: 'NOT_FOUND' }
      : { status: 503, code: 'DEPENDENCY_UNAVAILABLE' },
  );
  expect(discover).toHaveBeenCalledTimes(2);
  expect(forbidden).not.toHaveBeenCalled();
});
it('retries new lock coverage in canonical order and resets time on known rollback', async () => {
  const { read, query, transactions, forbidden } = fixture();
  const discover = jest
    .fn(async () => [{ kind: 'club' as const, key: id }, season])
    .mockResolvedValueOnce([]);
  const work = jest
    .fn(async ({ asOf }: { asOf: string }) => asOf)
    .mockRejectedValueOnce({ code: 'P2034' });
  const result = await read.read(request, { ...scope, discover }, work);
  expect(transactions).toHaveBeenCalledTimes(3);
  expect(query.mock.calls.slice(-2).map(([sql]) => sql)).toEqual([
    expect.stringContaining('"season"'),
    expect.stringContaining('"club"'),
  ]);
  expect(result.data).toBe(new Date(2000).toISOString());
  expect(forbidden).not.toHaveBeenCalled();
});
it.each([
  ['P2034', 3, 'TRANSACTION_UNAVAILABLE'],
  ['unknown', 1, 'DEPENDENCY_UNAVAILABLE'],
] as const)('bounds %s retries', async (code, count, expected) => {
  const { read, transactions, forbidden } = fixture();
  await expect(
    read.read(request, scope, async () => {
      throw { code };
    }),
  ).rejects.toMatchObject({ status: 503, code: expected });
  expect(transactions).toHaveBeenCalledTimes(count);
  expect(forbidden).not.toHaveBeenCalled();
});
it('protected reads still require a session', async () => {
  const { database, forbidden } = fixture();
  const auth = {
    sessions: {
      candidate: async () => null,
      missing() {
        throw new Error('login required');
      },
    },
  } as unknown as AuthService;
  const adapter = new HttpBusinessExecutionAdapter(auth, new BusinessExecutionService(database));
  await expect(
    adapter.read(request as Request, { locks: [], authorize: forbidden }, forbidden),
  ).rejects.toThrow('login required');
  expect(forbidden).not.toHaveBeenCalled();
});

it('enforces protected owner denial even with a current authenticated session', async () => {
  const { database, forbidden } = fixture();
  const auth = {
    sessions: {
      candidate: async () => ({ accountId: id }),
      locks: () => [],
      require: async () => ({ account: { id, mustChangePassword: false } }),
      touch: forbidden,
    },
  } as unknown as AuthService;
  const adapter = new HttpBusinessExecutionAdapter(auth, new BusinessExecutionService(database));
  const authorize = jest.fn(async () => {
    throw new Error('denied by owner');
  });
  await expect(
    adapter.read(request as Request, { locks: [], authorize }, forbidden),
  ).rejects.toThrow('denied by owner');
  expect(authorize).toHaveBeenCalledWith(expect.anything(), id, expect.any(Date));
  expect(forbidden).not.toHaveBeenCalled();
});
it('does not expose transaction commands or a second business clock to owners', async () => {
  const { read } = fixture();
  const result = await read.read(request, scope, async (context) =>
    ['lockReceipt', 'now', 'acquire'].filter((key) => key in context),
  );
  expect(result.data).toEqual([]);
});
