import { Pool } from 'pg';
import { reportSuite } from './phase-7-suite';
import { rankingHttp, fresh } from './phase-7-ranking-http';

reportSuite('UC19 rechecks of approved UC22 orders', () => {
  const h = rankingHttp();
  const official = () => h.get(h.base + '/official-statistics');
  async function views() {
    const stats = await official();
    const standings = await h.get('/public' + h.base + '/standings');
    const dashboard = await h.get('/public' + h.base + '/dashboard');
    const report = await h.get(h.base + '/reports/BM5.1');
    const ranks = stats.clubRows.map((r: { clubId: string; rank: number }) => [r.clubId, r.rank]);
    const publicRanks = (rows: { club: { id: string }; rank: number }[]) =>
      rows.map((r) => [r.club.id, r.rank]);
    expect(publicRanks(standings)).toEqual(ranks);
    expect(publicRanks(dashboard.standings.data.items)).toEqual(ranks);
    expect(report.rows.map((r: { rank: number }) => r.rank)).toEqual(
      ranks.map(([, rank]: [string, number]) => rank),
    );
    for (const data of [standings, dashboard])
      expect(JSON.stringify(data)).not.toContain(fresh.originalReference);
    return { stats, standings, report };
  }
  test('UC19 replaces a scorer without changing club results, then changes a mutual score', async () => {
    const before = await views();
    const id = await h.correct(0, 1, true);
    const after = await views();
    expect(after.stats.currentOfficialReportVersionIds).toContain(id);
    expect(after.stats.playerRows).not.toEqual(before.stats.playerRows);
    expect(after.standings).toEqual(before.standings);
    await h.correct(0, 2);
    expect((await views()).standings).not.toEqual(before.standings);
  }, 90000);
  test('unchanged facts retain the decision with new references, changed mutual facts suspend it', async () => {
    const order = await h.approve(await h.draft());
    const before = await views();
    expect(before.report.notices).toEqual([]);
    const id = await h.correct(0, 1, true);
    expect((await views()).standings).toEqual(before.standings);
    const history = () => h.get(h.root + '/' + order.caseId);
    const [same] = (await history()).comparisons;
    expect(same.outcome).toBe('UNCHANGED');
    expect(same.oldReferences).not.toEqual(same.newReferences);
    expect(JSON.stringify(same.newReferences)).toContain(id);
    await h.correct(0, 2);
    expect((await history()).comparisons).toContainEqual(
      expect.objectContaining({ outcome: 'NEEDS_REVIEW' }),
    );
    expect((await views()).report.notices).toHaveLength(1);
  }, 90000);
  test('split and merge retain edges to unproposed scopes and never revive the old order', async () => {
    const order = await h.approve(await h.draft());
    // Two disjoint 2–0 results separate the title pair and relegation pair.
    await h.correct(0, 2);
    await h.correct(1, 2);
    const split = await views();
    expect(split.report.notices.map((n: { first: number }) => n.first)).toEqual([1, 3]);
    const history = () => h.get(h.root + '/' + order.caseId);
    expect((await history()).comparisons).toContainEqual(
      expect.objectContaining({
        newScopes: expect.arrayContaining([
          expect.objectContaining({ positions: [1, 2] }),
          expect.objectContaining({ positions: [3, 4] }),
        ]),
      }),
    );
    await h.correct(1, 1);
    await h.correct(0, 1);
    expect((await views()).report.notices).toMatchObject([{ first: 1, last: 4 }]);
    expect((await h.opportunity()).caseId).toBe(order.caseId);
    expect((await history()).comparisons).toContainEqual(
      expect.objectContaining({
        newScopes: [expect.objectContaining({ positions: [1, 2, 3, 4] })],
      }),
    );
  }, 120000);
  test('failure on the second comparison rolls back both reviews and all visible UC19 effects', async () => {
    await h.correct(0, 2);
    await h.correct(1, 2);
    const one = await h.approve(await h.draft());
    const two = await h.approve(await h.draft());
    expect(one.caseId).not.toBe(two.caseId);
    const pending = await h.correction(0, 1);
    const history = async () =>
      (await h.get('/matches/' + h.seed.seasons[1].matches[0].matchId + '/result-history')).filter(
        (entry: { actionCode: string }) => entry.actionCode === 'OFFICIAL_RESULT_CORRECTED',
      );
    const snapshot = async () => ({
      successes: await history(),
      views: await views(),
      first: await h.get(h.root + '/' + one.caseId),
      second: await h.get(h.root + '/' + two.caseId),
      correction: await h.get('/result-corrections/' + pending.id),
    });
    const before = await snapshot();
    const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
    try {
      await pool.query(`CREATE SEQUENCE test_comparison_hit; CREATE FUNCTION test_fail_second_comparison() RETURNS trigger LANGUAGE plpgsql AS $$
 BEGIN
 IF EXISTS (SELECT FROM ranking_recheck WHERE correction_version_id=NEW.correction_version_id) THEN PERFORM nextval('test_comparison_hit'); RAISE EXCEPTION 'second comparison'; END IF;
 RETURN NEW; END $$;
 CREATE TRIGGER test_second BEFORE INSERT ON ranking_recheck FOR EACH ROW EXECUTE FUNCTION test_fail_second_comparison()`);
      await pending.approve().expect(500);
      expect(
        (await pool.query('SELECT is_called FROM test_comparison_hit')).rows[0].is_called,
      ).toBe(true);
      expect(await snapshot()).toEqual(before);
    } finally {
      await pool.query(
        'DROP FUNCTION IF EXISTS test_fail_second_comparison() CASCADE; DROP SEQUENCE IF EXISTS test_comparison_hit',
      );
      await pool.end();
    }
    await pending.approve().expect(200);
    expect(await history()).toHaveLength(before.successes.length + 1);
    expect((await views()).stats.currentOfficialReportVersionIds).toContain(pending.id);
  }, 120000);
});
