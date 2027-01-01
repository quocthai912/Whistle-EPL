import { reportSuite, seedReports } from './phase-7-suite';
import { Pool } from 'pg';

reportSuite('PHASE 7 deterministic calendar', () => {
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  afterAll(() => pool.end());
  test('a complete 20-club season covers all 380 directed fixtures exactly once', async () => {
    const { seasons } = await seedReports('integration', ['complete']);
    const { matches } = seasons[0];
    expect(new Set(matches.map((m) => m.home.clubId + ':' + m.away.clubId)).size).toBe(380);
    expect(
      (
        await pool.query(
          'SELECT count(official_report_version_id)::int AS total FROM match WHERE season_id=$1',
          [seasons[0].seasonId],
        )
      ).rows,
    ).toEqual([{ total: 380 }]);
  }, 600000);
  test('published double round robin retains postponed and unplayed matches across seasons', async () => {
    const seed = await seedReports('integration', ['empty', 'partial', 'postponed', 'complete'], 4);
    expect(seed.seasons).toHaveLength(4);
    const rows = await pool.query(
      `SELECT count(*)::int scheduled,count(official_report_version_id)::int official,count(*) FILTER (WHERE m.state='POSTPONED')::int postponed FROM match m JOIN season s ON s.id=m.season_id GROUP BY s.code ORDER BY s.code`,
    );
    expect(rows.rows).toEqual([
      { scheduled: 12, official: 0, postponed: 0 },
      { scheduled: 12, official: 1, postponed: 0 },
      { scheduled: 12, official: 1, postponed: 1 },
      { scheduled: 12, official: 12, postponed: 0 },
    ]);
  }, 240000);
});
