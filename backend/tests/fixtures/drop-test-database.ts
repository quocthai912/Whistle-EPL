import { setTimeout as delay } from 'node:timers/promises';
import type { Pool } from 'pg';

// Call only after establishing ownership and releasing the test's clients.
export async function dropTestDatabase(control: Pool, name: string) {
  const disposable =
    /^whistle_test_(phase5_integration_migration|phase7_(upgrade|restore|restored))_[a-f0-9]{12}$/;
  if (!disposable.test(name) && !/^whistle_test_phase5_integration_schema_[a-f0-9]{16}$/.test(name))
    throw new Error('Expected a disposable migration database');

  // pool.end() may resolve before PostgreSQL observes the socket closing.
  // Never terminate a straggler: a leaked session should fail the suite.
  const deadline = Date.now() + 10000;
  while (
    (await control.query('SELECT 1 FROM pg_stat_activity WHERE datname = $1 LIMIT 1', [name]))
      .rowCount
  ) {
    if (Date.now() >= deadline) throw new Error(`Sessions still connected to ${name} after 10s`);
    await delay(50);
  }
  await control.query(`DROP DATABASE "${name}"`);
}
