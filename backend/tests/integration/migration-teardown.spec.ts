import { randomBytes } from 'node:crypto';
import { Client, Pool } from 'pg';
import { dropTestDatabase } from '../fixtures/drop-test-database';
import { assertIsolatedTarget } from '../fixtures/isolated-target.guard';

test('migration teardown lets a remaining PostgreSQL session finish before dropping its database', async () => {
  const url = assertIsolatedTarget(process.env.TEST_DATABASE_URL ?? '');
  const name = `whistle_test_phase5_integration_migration_${randomBytes(6).toString('hex')}`;
  const target = assertIsolatedTarget(new URL('/' + name, url).href);
  const control = new Pool({ connectionString: url });
  const client = new Client({ connectionString: target });
  const errors: Error[] = [];
  client.on('error', (error) => errors.push(error));
  let created = false;
  try {
    await control.query(`CREATE DATABASE "${name}"`);
    created = true;
    await client.connect();
    const finishing = client
      .query('SELECT pg_sleep(0.3), 42 AS answer')
      .finally(() => client.end());
    const [query, cleanup] = await Promise.allSettled([finishing, dropTestDatabase(control, name)]);
    if (query.status === 'rejected') throw query.reason;
    if (cleanup.status === 'rejected') throw cleanup.reason;
    expect(query.value.rows[0].answer).toBe(42);
    expect(errors).toEqual([]);
    expect(
      (await control.query('SELECT 1 FROM pg_database WHERE datname=$1', [name])).rowCount,
    ).toBe(0);
  } finally {
    await client.end();
    try {
      if (created) await control.query(`DROP DATABASE IF EXISTS "${name}"`);
    } finally {
      await control.end();
    }
  }
});
