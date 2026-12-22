import type { Pool } from 'pg';
type LockTable = 'club_application' | 'player_registration' | 'media_asset' | 'season' | 'club';
type LockMode = 'UPDATE' | 'SHARE';

// Hold a lower-level row lock in a blocker connection. Each real production writer must
// acquire its canonical higher-order lock (Season or Club) before blocking on that row,
// and the competing public GET must wait on that writer's canonical lock.
async function waitForLock(pool: Pool, blocker: number, table: LockTable, mode: LockMode) {
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    const { rows } = await pool.query<{ pid: number }>(
      `SELECT pid FROM pg_stat_activity
 WHERE datname=current_database() AND $1=ANY(pg_blocking_pids(pid)) AND query LIKE $2`,
      [blocker, '%FROM "' + table + '"%FOR ' + mode + '%'],
    );
    if (rows.length === 1) return rows[0].pid;
    await new Promise((resolve) => setTimeout(resolve, 15));
  }
  throw new Error(`Missing PostgreSQL lock wait on ${table} FOR ${mode}`);
}

export async function runSerializedRace<W, R>(
  pool: Pool,
  blockerTable: LockTable,
  blockerId: string,
  startWriter: () => Promise<W>,
  writerWaitsOn: { table: LockTable; mode: LockMode },
  startReader: () => Promise<R>,
  readerWaitsOn: { table: LockTable; mode: LockMode },
): Promise<{ writer: W; reader: R }> {
  const blocker = await pool.connect();
  let writerPromise: Promise<W> | undefined;
  let readerPromise: Promise<R> | undefined;
  let writerPid: number | undefined;
  try {
    await blocker.query('BEGIN');
    const pid = (await blocker.query<{ pid: number }>('SELECT pg_backend_pid() AS pid')).rows[0]
      .pid;
    await blocker.query(`SELECT id FROM "${blockerTable}" WHERE id=$1 FOR SHARE`, [blockerId]);
    writerPromise = startWriter();
    writerPid = await waitForLock(pool, pid, writerWaitsOn.table, writerWaitsOn.mode);
    readerPromise = startReader();
    await waitForLock(pool, writerPid, readerWaitsOn.table, readerWaitsOn.mode);
  } finally {
    await blocker.query('ROLLBACK');
    blocker.release();
    await Promise.allSettled([writerPromise, readerPromise]);
  }
  return {
    writer: await writerPromise!,
    reader: await readerPromise!,
  };
}
