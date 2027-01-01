import { Pool } from 'pg';
import { reportSuite } from './phase-7-suite';
import { randomUUID } from 'node:crypto';
import { rankingHttp, fresh } from './phase-7-ranking-http';

reportSuite('UC22 scoped decisions and report consumers', () => {
  const h = rankingHttp();
  test.each(['ORDER', 'DISPOSITION'])(
    'approval of %s preserves the independent pending submission',
    async (first) => {
      await h.approve(await h.draft());
      await h.correct(0, 2);
      const order = await h.draft(),
        disposition = await h.draft('DISPOSITION');
      const [a, b] = first === 'ORDER' ? [order, disposition] : [disposition, order];
      await h.act(a, 'submit');
      await h.act(b, 'submit');
      const reviewed = await h.review(b, 'approve', 'reviewer');
      await h.act(a, 'approve');
      await h.send(h.path(b) + '/approve', reviewed, 'reviewer').expect(200);
      expect((await h.list()).historicalReviews).toEqual([]);
    },
    120000,
  );
  test.each([false, true])(
    'independent submissions retain reviewed keys in either order (reverse %s)',
    async (reverse) => {
      await h.correct(0, 2);
      await h.correct(1, 2);
      const pair = [await h.draft(), await h.draft()];
      if (reverse) pair.reverse();
      const [first, second] = pair;
      await h.act(first, 'submit');
      await h.act(second, 'submit');
      const reviewed = await h.review(second, 'approve', 'reviewer');
      await h.act(first, 'approve');
      await h.send(h.path(second) + '/approve', reviewed, 'reviewer').expect(200);
      expect((await h.get(h.base + '/official-statistics')).consequentialTieGroups).toEqual([]);
    },
    120000,
  );
  test('replays normalized creation with its basis and retains concluded detail after recurrence', async () => {
    const o = await h.opportunity(),
      key = randomUUID(),
      body = h.creation(o);
    await h.create({ ...body, evidenceMode: ['FRESH'] }).expect(400);
    const draft = (await h.send(h.root, body, 'manager', key).expect(201)).body.data;
    expect(draft.basis).toEqual((await h.detail(draft)).basis);
    await h.approve(draft);
    const retry = await h
      .send(
        h.root,
        { ...body, playoffSummary: '  ' + fresh.playoffSummary.normalize('NFD') },
        'manager',
        key,
      )
      .expect(201);
    expect(retry.body.data).toEqual(draft);
    await h.correct(0, 2);
    const history = await h.get(h.root + '/' + draft.caseId);
    const filtered = await h.get(
      h.root +
        '/' +
        draft.caseId +
        '?actionCode=RANKING_APPROVED&occurredFrom=2026-12-28T00:00:00.000Z&occurredBefore=2026-12-30T00:00:00.000Z',
    );
    expect(filtered.actions).toMatchObject({
      total: 1,
      items: [{ actionCode: 'RANKING_APPROVED' }],
    });
    expect(history.actions.items).toContainEqual(
      expect.objectContaining({
        actionCode: 'RANKING_APPROVED',
        after: expect.objectContaining({ versionId: draft.versionId }),
      }),
    );
    expect((await h.get(h.root + '/' + draft.caseId + '?page=2&pageSize=1')).actions).toMatchObject(
      { page: 2, total: 3 },
    );
    expect(history.comparisons[0].newReferences.rankingResolutionVersionIds).toEqual([]);
    const disposition = await h.approve(await h.draft('DISPOSITION'));
    await h.correct(0, 1);
    expect((await h.opportunity()).caseId).toBeUndefined();
    expect(await h.detail(disposition)).toMatchObject({ state: 'APPROVED', allowedActions: [] });
    expect(await h.detail(draft)).toMatchObject({ state: 'APPROVED', allowedActions: [] });
  }, 90000);
  test('only BM5.1 changes on approval, with distinct public ranks in playoff order', async () => {
    const report = (form: string) => h.get(h.base + '/reports/' + form);
    const before = await report('BM5.1'),
      scorers = await report('BM5.2');
    const stats = () => h.get(h.base + '/official-statistics');
    const original = await stats();
    const o = await h.opportunity();
    const orderedClubIds = [...o.scope.clubIds].reverse();
    const draft = (await h.create({ ...h.creation(o), orderedClubIds }).expect(201)).body.data;
    await h.act(draft, 'submit');
    expect(await report('BM5.1')).toEqual(before);
    await h.act(draft, 'approve');
    const after = await stats();
    expect(after.statisticsRevision).toBe(original.statisticsRevision);
    expect(after.standingGroups).toEqual(
      orderedClubIds.map((clubId, i) => ({ rank: i + 1, clubIds: [clubId] })),
    );
    expect(after.consequentialTieGroups).toEqual([]);
    expect((await report('BM5.1')).previewKey).not.toBe(before.previewKey);
    expect(await report('BM5.2')).toEqual(scorers);
    expect(await h.get('/public' + h.base + '/standings')).toMatchObject(
      orderedClubIds.map((id, i) => ({ club: { id }, rank: i + 1, sharedRank: false })),
    );
    const successor = await h.draft();
    await h.act(successor, 'submit');
    expect((await stats()).standingGroups).toEqual(after.standingGroups);
    await h.act(successor, 'approve');
    expect((await stats()).standingGroups[0]).toEqual({ rank: 1, clubIds: [o.scope.clubIds[0]] });
    expect(await report('BM5.2')).toEqual(scorers);
  }, 90000);
  test('a valid submission cannot be addressed via another case or delegated actor', async () => {
    await h.correct(0, 2);
    await h.correct(1, 2);
    const p = await h.draft(),
      q = await h.draft();
    await h.act(p, 'submit');
    const body = await h.review(p, 'approve', 'reviewer');
    await h.delegateCorrection();
    await h.send(h.path(p) + '/approve', body, 'officer').expect(403);
    expect((await h.get(h.root + '?pageSize=1&page=2')).items).toHaveLength(1);
    await h.send(h.path({ ...p, caseId: q.caseId }) + '/approve', body, 'reviewer').expect(404);
    await h
      .send(h.path(p) + '/approve', { ...body, actorId: h.seed.accounts.reviewer }, 'manager')
      .expect(400);
    await h.act(p, 'approve');
  }, 90000);
  test('keeps standings fail-closed on a mismatched order while public player goals still read', async () => {
    const { accounts, seasons } = h.seed;
    const { seasonId, matches } = seasons[1];
    const [a, b] = [matches[0].home.clubId, matches[0].away.clubId].sort();
    const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
    const db = await pool.connect();
    try {
      await db.query('BEGIN');
      const scope = randomUUID();
      const parent = randomUUID();
      const version = randomUUID();
      await db.query(
        "INSERT INTO ranking_obligation(id,season_id,club_ids,positions,stakes) VALUES($1,$2,$3,ARRAY[1,2],ARRAY['CHAMPION'])",
        [scope, seasonId, [a, b]],
      );
      await db.query(
        'INSERT INTO ranking_resolution_case(id,season_id,obligation_id) VALUES($1,$2,$3)',
        [parent, seasonId, scope],
      );
      await db.query(
        `INSERT INTO ranking_resolution_version(id,season_id,case_id,version_number,prepared_by,kind,evidence_mode,played_on,playoff_summary,original_reference,basis_statistics_revision,source_snapshot,sporting_basis)
         VALUES($1,$2,$3,1,$4,'ORDER','FRESH',CURRENT_DATE,'Summary','BB-MISMATCH',1,'{}','{}')`,
        [version, seasonId, parent, accounts.manager],
      );
      await db.query(
        'INSERT INTO ranking_resolution_version_editor(version_id,account_id) VALUES($1,$2)',
        [version, accounts.manager],
      );
      await db.query(
        'INSERT INTO ranking_resolution_club(season_id,resolution_version_id,club_id,affected_position,resolved_order) VALUES($1,$2,$3,1,1),($1,$2,$4,2,2)',
        [seasonId, version, a, b],
      );
      await db.query(
        "UPDATE ranking_resolution_version SET state='SUBMITTED',submitted_at=now() WHERE id=$1",
        [version],
      );
      await db.query(
        "UPDATE ranking_resolution_version SET state='APPROVED',decided_at=now(),decided_by=$2 WHERE id=$1",
        [version, accounts.reviewer],
      );
      await db.query(
        "UPDATE ranking_resolution_case SET review_status='CLEAR',current_approved_version_id=$1 WHERE id=$2",
        [version, parent],
      );
      await db.query('COMMIT');
    } catch (error) {
      await db.query('ROLLBACK');
      throw error;
    } finally {
      db.release();
      await pool.end();
    }
    await h.readRequest('/public' + h.base + '/standings').expect(503);
    const players = await h.get('/public' + h.base + '/players');
    expect(players.length).toBeGreaterThan(0);
    expect(players.some((p: { seasonGoals: number }) => p.seasonGoals > 0)).toBe(true);
  }, 90000);
});
