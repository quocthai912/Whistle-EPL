import type { PoolClient } from 'pg';

type TestPool = { connect(): Promise<PoolClient>; end(): Promise<void> };

/** Owns the supplied test pool and its checkouts for the duration of one test operation. */
export async function withPostgresClients<T>(
  pool: TestPool,
  count: number,
  work: (clients: PoolClient[]) => Promise<T>,
): Promise<T> {
  const clients: PoolClient[] = [];
  let failed = false;
  let originalError: unknown;
  let result!: T;
  const cleanup: unknown[] = [];
  try {
    for (let index = 0; index < count; index++) clients.push(await pool.connect());
    result = await work(clients);
  } catch (error) {
    failed = true;
    originalError = error;
  } finally {
    for (const client of clients) {
      let discard = false;
      try {
        await client.query('ROLLBACK');
      } catch (error) {
        discard = true;
        cleanup.push(error);
      } finally {
        try {
          client.release(discard);
        } catch (error) {
          cleanup.push(error);
        }
      }
    }
    try {
      await pool.end();
    } catch (error) {
      cleanup.push(error);
    }
  }
  if (failed) throw originalError;
  if (cleanup.length) throw new AggregateError(cleanup, 'PostgreSQL test cleanup failed');
  return result;
}
