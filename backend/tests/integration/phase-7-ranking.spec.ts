import { randomUUID } from 'node:crypto';
import { reportSuite } from './phase-7-suite';
import { rankingHttp, reason } from './phase-7-ranking-http';

reportSuite('UC22 ranking decisions', () => {
  const h = rankingHttp();
  test('unavailable projections still allow recovery through the protected catalog and detail', async () => {
    await h.correct(0, 2);
    await h.correct(1, 2);
    const submitted = await h.draft(),
      draft = await h.draft();
    await h.act(submitted, 'submit');
    await h.removeStatistics();
    const list = await h.list();
    expect(list.items).toHaveLength(2);
    expect(list.items.every((i: { sourceKey?: string }) => !i.sourceKey)).toBe(true);
    expect((await h.detail(submitted, 'reviewer')).allowedActions).toEqual([{ action: 'return' }]);
    expect((await h.detail(draft)).allowedActions).toEqual([{ action: 'withdraw' }]);
    await h.act(submitted, 'return');
    await h.act(draft, 'withdraw');
  }, 120000);
  test('authority precedes malformed request errors on reads and writes', async () => {
    await h.readRequest(h.root + '?bad=1').expect(401);
    await h.readRequest(h.root + '/invalid?bad=1', 'officer').expect(403);
    await h.create({ bad: true }).set('Origin', 'https://invalid.example').expect(403);
    await h.create({ bad: true }).unset('Cookie').expect(401);
    await h.create({ bad: true }).unset('X-CSRF-Token').expect(403);
    await h.send(h.root, { bad: true }, 'officer').expect(403);
    await h.create({ bad: true }).expect(400);
  });
  test('disposition requires an existing case and reason before basis comparison', async () => {
    await h.approve(await h.draft());
    await h.correct(0, 2);
    const body = h.creation(await h.opportunity('DISPOSITION'), 'DISPOSITION');
    await h
      .create({
        ...body,
        caseId: undefined,
        reason: undefined,
        expectedRevision: undefined,
        predecessorVersionId: undefined,
      })
      .expect(400);
    await h.create({ ...body, reason: undefined }).expect(400);
  }, 90000);
  test('concurrent creation ignores scope display order', async () => {
    const o = await h.opportunity();
    expect(o.scope.clubIds).toHaveLength(4);
    const body = h.creation(o);
    const reversed = {
      ...body,
      scope: {
        clubIds: [...o.scope.clubIds].reverse(),
        positions: [...o.scope.positions].reverse(),
        stakes: [...o.scope.stakes].reverse(),
      },
    };
    const results = await Promise.all([h.create(body), h.create(reversed)]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
  });

  test('only a complete permutation and real fresh evidence can open an order', async () => {
    const o = await h.opportunity(),
      body = h.creation(o),
      ids = o.scope.clubIds;
    for (const patch of [
      { orderedClubIds: ids.slice(1) },
      { orderedClubIds: [ids[1], ...ids.slice(1)] },
      { orderedClubIds: [randomUUID(), ...ids.slice(1)] },
      { scope: { ...o.scope, positions: [1, 2, 3, 5] } },
      { playedOn: undefined },
      { playoffSummary: '' },
      { originalReference: undefined },
      { playoffSummary: 'x'.repeat(2001) },
      { originalReference: 'x'.repeat(501) },
      { originalEvidenceVersionId: randomUUID() },
    ]) {
      await h.create({ ...body, ...patch }).expect(400);
    }
    await h.create(body).expect(201);
  });
  test('exact version, actor, action, revision and idempotency bind the immutable decision', async () => {
    const o = await h.opportunity();
    const p = (await h.create(h.creation(o)).expect(201)).body.data;
    const submit = h.path(p) + '/submit';
    const old = await h.review(p, 'submit', 'manager');
    const edit = await h.review(p, 'edit', 'manager');
    await h
      .send(
        h.path(p),
        { ...edit, playoffSummary: 'Biên bản bổ sung' },
        'manager',
        randomUUID(),
        'patch',
      )
      .expect(200);
    await h
      .send(submit, old)
      .expect(409)
      .expect((r) => expect(r.body.error.code).toBe('REVISION_CONFLICT'));
    const current = await h.review(p, 'submit', 'manager');
    await h.send(submit, { expectedRevision: current.expectedRevision }).expect(400);
    for (const sourceKey of [o.sourceKey, (await h.review(p, 'edit', 'manager')).sourceKey]) {
      await h
        .send(submit, { ...current, sourceKey })
        .expect(409)
        .expect((r) => expect(r.body.error.code).toBe('BASIS_CHANGED'));
    }
    await h.act(p, 'submit');
    const approve = h.path(p) + '/approve',
      review = await h.review(p, 'approve', 'reviewer');
    await h.send(approve, review, 'manager').expect(403);
    await h.send(approve, review, 'other').expect(409);
    const key = randomUUID();
    const result = await h.send(approve, review, 'reviewer', key).expect(200);
    const replay = await h.send(approve, review, 'reviewer', key).expect(200);
    expect(replay.body.data).toEqual(result.body.data);
    await h
      .send(approve, { ...review, expectedRevision: '999' }, 'reviewer', key)
      .expect(409)
      .expect((r) => expect(r.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED'));
  });
  test('an earlier editor distinct from the preparer cannot decide the submission', async () => {
    const p = await h.draft();
    await h.recordEditor(p);
    await h.act(p, 'submit');
    const detail = await h.detail(p, 'other');
    expect(detail.allowedActions).not.toContainEqual(
      expect.objectContaining({ action: 'approve' }),
    );
    await h
      .send(h.path(p) + '/approve', await h.review(p, 'approve', 'reviewer'), 'other')
      .expect(403);
    await h.act(p, 'approve');
  });
  test('a temporary correction block clears without rewriting a Draft', async () => {
    const p = await h.draft();
    const pending = await h.correction(0, 2);
    expect((await h.detail(p)).allowedActions).not.toContainEqual(
      expect.objectContaining({ action: 'submit' }),
    );
    await pending.withdraw().expect(200);
    expect((await h.detail(p)).revision).toBe(p.revision);
    await h.act(p, 'submit');
  });
  test.each(['ORDER', 'DISPOSITION'])(
    '%s stale Draft and submission can be released, replaced and independently returned',
    async (kind) => {
      if (kind === 'DISPOSITION') {
        await h.approve(await h.draft());
        await h.correct(0, 2);
      }
      for (const recovery of ['draft', 'withdraw', 'return']) {
        const p = await h.draft(kind);
        if (recovery !== 'draft') await h.act(p, 'submit');
        const action = recovery === 'draft' ? 'submit' : 'approve',
          actor = action === 'submit' ? 'manager' : 'reviewer';
        const advance = await h.review(p, action, actor);
        await h.correct(2 + ['draft', 'withdraw', 'return'].indexOf(recovery), 1, true);
        await h
          .send(h.path(p) + '/' + action, advance, actor)
          .expect(409)
          .expect((r) => expect(r.body.error.code).toBe('BASIS_CHANGED'));
        const release = recovery === 'return' ? 'return' : 'withdraw';
        await h
          .send(
            h.path(p) + '/' + release,
            { reason, expectedRevision: '999' },
            release === 'return' ? 'reviewer' : 'manager',
          )
          .expect(409)
          .expect((r) => expect(r.body.error.code).toBe('REVISION_CONFLICT'));
        await h.act(p, release);
        expect((await h.detail(p)).state).toBe(release === 'return' ? 'RETURNED' : 'WITHDRAWN');
      }
      await h.approve(await h.draft(kind));
    },
    120000,
  );
  test('reuse after return retains original approved evidence and rejects inconsistent order and returned evidence', async () => {
    const original = await h.approve(await h.draft());
    await h.correct(0, 2);
    await h.correct(0, 1);
    const reuse = async () => {
      const o = await h.opportunity();
      const ids = (await h.detail(original)).content.orderedClubIds;
      return {
        caseId: original.caseId,
        expectedRevision: o.revision,
        sourceKey: o.sourceKey,
        scope: o.scope,
        kind: 'ORDER',
        orderedClubIds: ids,
        evidenceMode: 'REUSE',
        predecessorVersionId: o.predecessorVersionId,
        priorDecisionVersionId: original.versionId,
        originalEvidenceVersionId: original.versionId,
        reason,
        applicabilityFinding: 'Cùng phạm vi và thứ tự',
      };
    };
    const first = await reuse();
    await h.create({ ...first, orderedClubIds: [...first.orderedClubIds].reverse() }).expect(400);
    const p = (await h.create(first).expect(201)).body.data;
    await h.act(p, 'submit');
    const old = await h.review(p, 'approve', 'reviewer');
    await h.act(p, 'return');
    const next = await reuse();
    expect(next.predecessorVersionId).toBe(p.versionId);
    await h.create({ ...next, originalEvidenceVersionId: p.versionId }).expect(400);
    const replacement = (await h.create(next).expect(201)).body.data;
    await h.act(replacement, 'submit');
    const current = await h.review(replacement, 'approve', 'reviewer');
    await h
      .send(h.path(replacement) + '/approve', { ...current, sourceKey: old.sourceKey }, 'reviewer')
      .expect(409);
    await h.act(replacement, 'approve');
    expect((await h.detail(replacement)).content.originalEvidenceVersionId).toBe(
      original.versionId,
    );
  }, 90000);
  test('a cancellation recorded after submission blocks reuse at approval', async () => {
    const original = await h.approve(await h.draft());
    await h.correct(0, 2);
    await h.correct(0, 1);
    const o = await h.opportunity();
    const reuse = (
      await h
        .create({
          kind: 'ORDER',
          caseId: original.caseId,
          scope: o.scope,
          expectedRevision: o.revision,
          predecessorVersionId: original.versionId,
          sourceKey: o.sourceKey,
          evidenceMode: 'REUSE',
          orderedClubIds: (await h.detail(original)).content.orderedClubIds,
          priorDecisionVersionId: original.versionId,
          originalEvidenceVersionId: original.versionId,
          reason,
          applicabilityFinding: 'Cùng phạm vi',
        })
        .expect(201)
    ).body.data;
    await h.act(reuse, 'submit');
    const reviewed = await h.review(reuse, 'approve', 'reviewer');
    await h.cancelEvidence(original);
    await h.send(h.path(reuse) + '/approve', reviewed, 'reviewer').expect(409);
    expect((await h.detail(reuse, 'reviewer')).allowedActions).not.toContainEqual(
      expect.objectContaining({ action: 'approve' }),
    );
    expect((await h.get(h.base + '/reports/BM5.1')).notices).toHaveLength(1);
  }, 90000);
  test.each([true, false])(
    'old disposition first = %s, both decisions are required',
    async (oldFirst) => {
      const old = await h.approve(await h.draft());
      await h.correct(0, 2);
      const d = await h.opportunity('DISPOSITION');
      expect(d.caseId).toBe(old.caseId);
      await h
        .create({ ...h.creation(d, 'DISPOSITION'), orderedClubIds: d.scope.clubIds })
        .expect(400);
      await h.approve(await h.draft(oldFirst ? 'DISPOSITION' : 'ORDER'));
      const next = await h.draft(oldFirst ? 'ORDER' : 'DISPOSITION');
      expect(next.caseId === old.caseId).toBe(!oldFirst);
      await h.approve(next);
      expect((await h.list()).historicalReviews).toEqual([]);
      expect((await h.get(h.base + '/reports/BM5.1')).notices).toEqual([]);
    },
    90000,
  );
});
