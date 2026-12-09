import { Pool, type PoolClient } from 'pg';
import { assertIsolatedTarget } from '../fixtures/isolated-target.guard';
import { withPostgresClients } from '../fixtures/postgres-clients';

describe('PHASE 4 PostgreSQL test resource ownership', () => {
  const url = assertIsolatedTarget(process.env.TEST_DATABASE_URL ?? '');

  async function emergencyCleanup(pool: Pool, clients: PoolClient[]) {
    for (const client of clients) {
      try {
        client.release(true);
      } catch {
        /* Already released by the scope. */
      }
    }
    if (!pool.ending) await pool.end();
  }

  it('releases the first real checkout when the second connection attempt fails', async () => {
    const pool = new Pool({ connectionString: url });
    const clients: PoolClient[] = [];
    const original = new Error('Injected second database checkout failure');
    const boundary = {
      async connect() {
        if (clients.length === 1) throw original;
        const client = await pool.connect();
        clients.push(client);
        return client;
      },
      end: () => pool.end(),
    };
    try {
      await expect(withPostgresClients(boundary, 2, async () => {})).rejects.toBe(original);
      expect(pool.totalCount).toBe(0);
    } finally {
      await emergencyCleanup(pool, clients);
    }
  });

  it('discards a rollback-failed connection, releases the others and preserves the original error', async () => {
    const pool = new Pool({ connectionString: url });
    const clients: PoolClient[] = [];
    const original = new Error('Original test operation failure');
    const rollbackError = new Error('Injected lost database connection on rollback');
    const boundary = {
      async connect() {
        const client = await pool.connect();
        clients.push(client);
        if (clients.length !== 1) return client;
        // Fault injection at pg's external connection boundary; both checkouts are real PostgreSQL.
        return new Proxy(client, {
          get(target, property) {
            if (property === 'query')
              return async () => {
                throw rollbackError;
              };
            const value = Reflect.get(target, property) as unknown;
            return typeof value === 'function' ? value.bind(target) : value;
          },
        });
      },
      end: () => pool.end(),
    };
    try {
      await expect(
        withPostgresClients(boundary, 2, async () => {
          throw original;
        }),
      ).rejects.toBe(original);
      expect(pool.totalCount).toBe(0);
    } finally {
      await emergencyCleanup(pool, clients);
    }
  });
});
