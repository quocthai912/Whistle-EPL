import { randomUUID } from 'node:crypto';
import { makeValidSummarySnapshot } from '../fixtures/summary-snapshot-fixture';
import { SummaryReadinessService } from '../../src/statistics-reporting/summary-readiness.service';
import { reportSuite } from './phase-7-suite';
import { summaryHttp, summaryReason } from './phase-7-summary-http';

reportSuite('R3-01 matching snapshot with incomplete official results', () => {
  const h = summaryHttp(['empty', 'partial']);
  test.each(['DRAFT', 'SUBMITTED', 'CONFIRMED'])(
    'blocks %s without hiding history',
    async (state) => {
      const seasonId = h.season.seasonId;
      const season = await h.db.client.season.findUniqueOrThrow({ where: { id: seasonId } });
      const reports = await h.db.client.match.findMany({
        where: { seasonId, officialReportVersionId: { not: null } },
      });
      const freeze = await h.db.client.seasonResultFreeze.findUnique({ where: { seasonId } });
      const snapshot = makeValidSummarySnapshot(
        {
          regulationVersionId:
            freeze?.rankingRegulationVersionId ?? season.currentRegulationVersionId!,
          officialReportVersionIds: reports.map((m) => m.officialReportVersionId!),
        },
        season.name,
      );
      const caseId = randomUUID(),
        id = randomUUID();
      await h.pool.query('INSERT INTO season_summary_case(id,season_id) VALUES($1,$2)', [
        caseId,
        seasonId,
      ]);
      await h.pool.query(
        "INSERT INTO season_summary_version(id,season_id,case_id,version_number,prepared_by,report_date,basis_statistics_revision,source_snapshot) VALUES($1,$2,$3,1,$4,'2026-12-28',$5,$6::jsonb)",
        [
          id,
          seasonId,
          caseId,
          h.seed.accounts.manager,
          season.statisticsRevision.toString(),
          JSON.stringify(snapshot),
        ],
      );
      if (state !== 'DRAFT')
        await h.pool.query(
          "UPDATE season_summary_version SET state='SUBMITTED',submitted_at=now() WHERE id=$1",
          [id],
        );
      if (state === 'CONFIRMED') {
        await h.pool.query(
          "UPDATE season_summary_version SET state='CONFIRMED',decided_by=$2,decided_at=now() WHERE id=$1",
          [id, h.seed.accounts.reviewer],
        );
        await h.pool.query(
          'UPDATE season_summary_case SET current_confirmed_version_id=$1 WHERE id=$2',
          [id, caseId],
        );
      }
      expect((await h.readiness()).missingSources).toContain('INCOMPLETE_RESULTS');
      const actor = state === 'SUBMITTED' ? 'reviewer' : 'manager';
      const detail = await h.detail(id, actor);
      expect(detail.sourceStatus).toBe('TEMPORARILY_BLOCKED');
      if (state !== 'CONFIRMED') {
        const action = state === 'DRAFT' ? 'submit' : 'confirm';
        expect(detail.allowedActions).not.toContainEqual(expect.objectContaining({ action }));
        // Obtain a real key as issued before the coverage guard. Restore the
        // production evaluator before sending the command with that same key.
        const original = SummaryReadinessService.prototype.evaluate;
        const prior = jest
          .spyOn(SummaryReadinessService.prototype, 'evaluate')
          .mockImplementationOnce(async function (this: SummaryReadinessService, ...args) {
            const result = await original.apply(this, args);
            return {
              ...result,
              missingSources: result.missingSources.filter((code) => code !== 'INCOMPLETE_RESULTS'),
            };
          });
        const previous = await h.detail(id, actor);
        prior.mockRestore();
        const key = previous.allowedActions.find(
          (item: { action: string }) => item.action === action,
        )?.sourceKey;
        expect(key).toMatch(/^[a-f0-9]{64}$/);
        const response = await h.actSummary(id, action, actor, { sourceKey: key });
        expect(response.status).toBe(409);
        expect(response.body.error.code).toBe('BASIS_CHANGED');
        expect(
          (await h.actSummary(id, state === 'DRAFT' ? 'withdraw-draft' : 'return', actor)).status,
        ).toBe(200);
        return;
      }
      const path = h.base + '/reports/BM5.3';
      const preview = await h.get(path + '?versionId=' + id);
      expect(preview.exportable).toBe(false);
      await h.download(path + '/export?versionId=' + id, preview.previewKey).expect(409);
      const draft = (
        await h
          .send(h.base + '/lifecycle-requests', { action: 'CLOSE', reason: summaryReason })
          .expect(201)
      ).body.data;
      await h
        .send('/season-lifecycle-requests/' + draft.id + '/submit', {
          expectedRevision: draft.revision,
          submittedVersionId: draft.relatedId,
          reason: summaryReason,
        })
        .expect(409);
    },
  );
});

reportSuite('UC22 season summary readiness and version workflow (T037)', () => {
  const h = summaryHttp(['empty', 'ranking', 'ranking', 'partial'], 4, 1);

  test('readiness before any result reports zero official counts without creating records', async () => {
    const empty = h.seed.seasons[0];
    const r = await h.readiness('manager', empty.seasonId);
    expect(r.officialCount).toBe(0);
    expect(r.scheduledCount).toBeGreaterThan(0);
    expect(r.unresolvedScopes).toEqual([]);
    expect(r.historicalReviews).toEqual([]);
    expect(r.pendingCorrections).toEqual([]);
    expect(r.eligibilityHolds).toEqual([]);
    expect(r.unavailableSources).toEqual([]);
    expect(r.canCreate).toBe(false);
    expect(r.sourceKey).toBeUndefined();
    expect(await h.db.client.seasonSummaryCase.count({ where: { seasonId: empty.seasonId } })).toBe(
      0,
    );
    await h
      .send('/seasons/' + empty.seasonId + '/summary-versions', {
        sourceKey: 'a'.repeat(64),
      })
      .expect((res) => expect([400, 409]).toContain(res.status));
  });

  test('readiness with partial coverage is repeatable and never creates a case', async () => {
    const partial = h.seed.seasons[3];
    const first = await h.readiness('manager', partial.seasonId);
    const second = await h.readiness('manager', partial.seasonId);
    expect(first.canCreate).toBe(false);
    expect(second.canCreate).toBe(false);
    expect(first.officialCount).toBeGreaterThan(0);
    expect(first.officialCount).toBeLessThan(first.scheduledCount!);
    expect(first.officialCount).toEqual(second.officialCount);
    expect(first.missingSources).toContain('INCOMPLETE_RESULTS');
    expect(
      await h.db.client.seasonSummaryCase.count({ where: { seasonId: partial.seasonId } }),
    ).toBe(0);
  });

  test('closed season exposes read-only readiness and denies summary writes', async () => {
    await h.approveAllRankings();
    const confirmed = await h.createAndConfirm();
    await h.pool.query("UPDATE season SET state='CLOSED' WHERE id=$1", [h.season.seasonId]);
    const r = await h.readiness('manager');
    expect(r.seasonState).toBe('CLOSED');
    expect(r.officialCount).toBe(h.season.matches.length);
    expect(r.scheduledCount).toBe(h.season.matches.length);
    expect(r.canCreate).toBe(false);
    expect(r.sourceKey).toBeUndefined();
    expect(r.currentConfirmedVersionId).toBe(confirmed.versionId);
    await h
      .send(h.summaries, {
        sourceKey: 'a'.repeat(64),
        expectedRevision: r.revision,
        predecessorVersionId: confirmed.versionId,
        reason: summaryReason,
      })
      .expect(409);
  });

  test('unavailable projection returns null counts instead of zero and marks Draft UNAVAILABLE', async () => {
    await h.approveAllRankings();
    const createdRes = await h.createSummary();
    expect(createdRes.status).toBe(201);
    const created = createdRes.body.data;
    const versionId: string = created.id ?? created.versionId;
    await h.db.client.clubSeasonStats.deleteMany({ where: { seasonId: h.season.seasonId } });
    const r = await h.readiness();
    expect(r.officialCount).toBeNull();
    expect(r.scheduledCount).toBeNull();
    expect(r.unresolvedScopes).toBeNull();
    expect(r.unavailableSources.length).toBeGreaterThan(0);
    expect(r.canCreate).toBe(false);
    const v = await h.detail(versionId);
    expect(v.sourceStatus).toBe('UNAVAILABLE');
    expect(v.sourceStatus).not.toBe('STALE');
  });

  test('rejects client-supplied manual aggregate fields on creation', async () => {
    await h.approveAllRankings();
    const r = await h.readiness();
    for (const bad of [
      { content: { podium: [] } },
      { totalGoals: 12 },
      { reportDate: '2026-12-01' },
      { state: 'CONFIRMED' },
    ]) {
      await h.send(h.summaries, { sourceKey: r.sourceKey, ...bad }).expect(400);
    }
  });

  test('competing creators allocate exactly one version and honor idempotency', async () => {
    await h.approveAllRankings();
    const rA = await h.readiness('manager');
    const rB = await h.readiness('reviewer');
    const key = randomUUID();
    const reviewerKey = randomUUID();
    const [a, b] = await Promise.all([
      h.send(h.summaries, { sourceKey: rA.sourceKey }, 'manager', key),
      h.send(h.summaries, { sourceKey: rB.sourceKey }, 'reviewer', reviewerKey),
    ]);
    expect([a.status, b.status].sort()).toEqual([201, 409]);
    const winner = a.status === 201 ? a : b;
    const winnerActor = a.status === 201 ? 'manager' : 'reviewer';
    const winnerKey = a.status === 201 ? key : reviewerKey;
    const winnerSourceKey = a.status === 201 ? rA.sourceKey : rB.sourceKey;
    expect(
      await h.db.client.seasonSummaryVersion.count({ where: { seasonId: h.season.seasonId } }),
    ).toBe(1);
    const replay = await h
      .send(h.summaries, { sourceKey: winnerSourceKey }, winnerActor, winnerKey)
      .expect(201);
    expect(replay.body.data).toEqual(winner.body.data);
    await h
      .send(h.summaries, { sourceKey: 'b'.repeat(64) }, winnerActor, winnerKey)
      .expect(409)
      .expect((res) => expect(res.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED'));
  });

  test('enforces preparer-only submit, editor separation, and independent confirmation', async () => {
    await h.approveAllRankings();
    const createdRes = await h.createSummary('manager');
    expect(createdRes.status).toBe(201);
    const created = createdRes.body.data;
    const versionId: string = created.id ?? created.versionId;
    // Viewing by reviewer does not disqualify reviewer.
    const viewerView = await h.detail(versionId, 'reviewer');
    expect(viewerView.allowedActions.map((a: { action: string }) => a.action)).not.toContain(
      'submit',
    );
    expect(
      (await h.actSummary(versionId, 'submit', 'reviewer', { sourceKey: 'a'.repeat(64) })).status,
    ).toBe(403);
    // Add 'other' as an editor before submission.
    await h.db.client.seasonSummaryVersionEditor.create({
      data: { versionId, accountId: h.seed.accounts.other },
    });
    expect((await h.actSummary(versionId, 'submit', 'manager')).status).toBe(200);
    expect(
      (await h.actSummary(versionId, 'confirm', 'manager', { sourceKey: 'a'.repeat(64) })).status,
    ).toBe(403);
    expect(
      (await h.actSummary(versionId, 'confirm', 'other', { sourceKey: 'a'.repeat(64) })).status,
    ).toBe(403);
    expect((await h.actSummary(versionId, 'return', 'other')).status).toBe(403);
    expect((await h.actSummary(versionId, 'confirm', 'reviewer')).status).toBe(200);
    expect(
      (await h.db.client.season.findUniqueOrThrow({ where: { id: h.season.seasonId } })).state,
    ).toBe('OPEN');
  });

  test('distinguishes unsubmitted withdraw-draft from preparer pending withdraw', async () => {
    await h.approveAllRankings();
    const firstRes = await h.createSummary('manager');
    expect(firstRes.status).toBe(201);
    const first = firstRes.body.data;
    const v1: string = first.id ?? first.versionId;
    // Cannot call pending withdraw on DRAFT.
    expect((await h.actSummary(v1, 'withdraw', 'manager')).status).toBe(409);
    // Another assigned manager may withdraw unsubmitted Draft with required reason.
    expect((await h.actSummary(v1, 'withdraw-draft', 'reviewer', { reason: '' })).status).toBe(400);
    expect((await h.actSummary(v1, 'withdraw-draft', 'reviewer')).status).toBe(200);
    const withdrawnDraft = await h.detail(v1, 'manager');
    expect(withdrawnDraft.state).toBe('WITHDRAWN');
    expect(withdrawnDraft.submittedAt).toBeNull();
    expect(withdrawnDraft.withdrawalStage).toBe('DRAFT');

    // Successor requires reason; pending withdraw is preparer-only and retains submittedAt.
    const r = await h.readiness('manager');
    const secondRes = await h.createSummary('manager', {
      expectedRevision: r.revision,
      predecessorVersionId: v1,
      reason: summaryReason,
    });
    expect(secondRes.status).toBe(201);
    const second = secondRes.body.data;
    const v2: string = second.id ?? second.versionId;
    expect((await h.actSummary(v2, 'submit', 'manager')).status).toBe(200);
    expect((await h.actSummary(v2, 'withdraw-draft', 'reviewer')).status).toBe(409);
    expect((await h.actSummary(v2, 'withdraw', 'reviewer')).status).toBe(403);
    expect((await h.actSummary(v2, 'withdraw', 'manager')).status).toBe(200);
    const withdrawnPending = await h.detail(v2, 'manager');
    expect(withdrawnPending.state).toBe('WITHDRAWN');
    expect(withdrawnPending.submittedAt).not.toBeNull();
    expect(withdrawnPending.withdrawalStage).toBe('PENDING');
  });

  test('S03: validates missing, actor, action, version, and season scope sourceKey bindings unconditionally', async () => {
    const seasonB = h.seed.seasons[2];
    await h.approveAllRankings();
    // Approve all ranking cases in Season B too so both seasons are ready for independent summary creation.
    const rootB = '/seasons/' + seasonB.seasonId + '/ranking-resolutions';
    while (true) {
      const listB = await h.get(rootB, 'manager');
      const item = listB.items.find(
        (x: { kind: string; state?: string; sourceKey?: string }) =>
          x.kind === 'ORDER' && x.sourceKey && x.state !== 'CLEAR',
      );
      if (!item) break;
      const created = (
        await h
          .send(
            rootB,
            {
              scope: item.scope,
              sourceKey: item.sourceKey,
              kind: 'ORDER',
              ...(item.caseId
                ? {
                    caseId: item.caseId,
                    expectedRevision: item.revision,
                    predecessorVersionId: item.predecessorVersionId,
                    reason: summaryReason,
                  }
                : {}),
              playedOn: '2026-12-20',
              playoffSummary: 'Phân hạng mùa B',
              originalReference: 'BB-P7B-' + randomUUID().slice(0, 6),
              evidenceMode: 'FRESH',
              orderedClubIds: item.scope.clubIds,
            },
            'manager',
          )
          .expect(201)
      ).body.data;
      const rCaseId: string = created.caseId ?? created.relatedId;
      const rVersionId: string = created.versionId ?? created.id;
      const pRoot = rootB + '/' + rCaseId + '/versions/' + rVersionId;
      const d1 = await h.get(rootB + '/' + rCaseId + '?versionId=' + rVersionId, 'manager');
      const submitKey = d1.allowedActions.find(
        (a: { action: string }) => a.action === 'submit',
      ).sourceKey;
      await h
        .send(pRoot + '/submit', { expectedRevision: d1.revision, sourceKey: submitKey }, 'manager')
        .expect(200);
      const d2 = await h.get(rootB + '/' + rCaseId + '?versionId=' + rVersionId, 'reviewer');
      const approveKey = d2.allowedActions.find(
        (a: { action: string }) => a.action === 'approve',
      ).sourceKey;
      await h
        .send(
          pRoot + '/approve',
          { expectedRevision: d2.revision, sourceKey: approveKey },
          'reviewer',
        )
        .expect(200);
    }

    // 1. Actor binding on create (manager vs reviewer, both keys genuinely defined and distinct).
    const rA = await h.readiness('manager');
    const rAReviewer = await h.readiness('reviewer');
    expect(rA.sourceKey).toBeTruthy();
    expect(rAReviewer.sourceKey).toBeTruthy();
    expect(rA.sourceKey).not.toBe(rAReviewer.sourceKey);
    await h
      .send(h.summaries, { sourceKey: rA.sourceKey }, 'reviewer')
      .expect(409)
      .expect((res) => expect(res.body.error.code).toBe('BASIS_CHANGED'));

    // 2. Scope binding on create (Season B key sent to Season A).
    const rB = await h.readiness('manager', seasonB.seasonId);
    expect(rB.sourceKey).toBeTruthy();
    expect(rB.sourceKey).not.toBe(rA.sourceKey);
    await h
      .send(h.summaries, { sourceKey: rB.sourceKey }, 'manager')
      .expect(409)
      .expect((res) => expect(res.body.error.code).toBe('BASIS_CHANGED'));

    // Create Draft V1 on Season A and Draft VB1 on Season B.
    const v1Res = await h.createSummary('manager');
    expect(v1Res.status).toBe(201);
    const v1Id: string = v1Res.body.data.id ?? v1Res.body.data.versionId;
    const dV1 = await h.detail(v1Id, 'manager');
    const v1SubmitKey = dV1.allowedActions.find(
      (a: { action: string }) => a.action === 'submit',
    )?.sourceKey;
    expect(v1SubmitKey).toBeTruthy();

    const summariesB = '/seasons/' + seasonB.seasonId + '/summary-versions';
    const vb1Res = await h.send(summariesB, { sourceKey: rB.sourceKey }, 'manager').expect(201);
    const vb1Id: string = vb1Res.body.data.id ?? vb1Res.body.data.versionId;
    const dVB1 = await h.detail(vb1Id, 'manager', seasonB.seasonId);
    const vb1SubmitKey = dVB1.allowedActions.find(
      (a: { action: string }) => a.action === 'submit',
    )?.sourceKey;
    expect(vb1SubmitKey).toBeTruthy();

    // Missing and malformed keys -> 400 VALIDATION_FAILED.
    await h
      .send(h.summaries + '/' + v1Id + '/submit', { expectedRevision: dV1.revision })
      .expect(400)
      .expect((res) => expect(res.body.error.code).toBe('VALIDATION_FAILED'));
    await h
      .send(h.summaries + '/' + v1Id + '/submit', {
        expectedRevision: dV1.revision,
        sourceKey: 'not-a-digest',
      })
      .expect(400)
      .expect((res) => expect(res.body.error.code).toBe('VALIDATION_FAILED'));

    // 3. Action binding: collection create key used on submit -> 409 BASIS_CHANGED.
    await h
      .send(h.summaries + '/' + v1Id + '/submit', {
        expectedRevision: dV1.revision,
        sourceKey: rA.sourceKey,
      })
      .expect(409)
      .expect((res) => expect(res.body.error.code).toBe('BASIS_CHANGED'));

    // 4. Scope binding on submit: Season B submit key used on Season A V1 -> 409 BASIS_CHANGED.
    await h
      .send(h.summaries + '/' + v1Id + '/submit', {
        expectedRevision: dV1.revision,
        sourceKey: vb1SubmitKey,
      })
      .expect(409)
      .expect((res) => expect(res.body.error.code).toBe('BASIS_CHANGED'));

    // 5. Wrong revision -> 409 REVISION_CONFLICT.
    await h
      .send(h.summaries + '/' + v1Id + '/submit', {
        expectedRevision: '999',
        sourceKey: v1SubmitKey,
      })
      .expect(409)
      .expect((res) => expect(res.body.error.code).toBe('REVISION_CONFLICT'));

    // 6. Version binding on submit: withdraw V1, create successor V2, send V1's valid submit key to V2.
    expect((await h.actSummary(v1Id, 'withdraw-draft', 'reviewer')).status).toBe(200);
    const rAfterV1 = await h.readiness('manager');
    const v2Res = await h.createSummary('manager', {
      expectedRevision: rAfterV1.revision,
      predecessorVersionId: v1Id,
      reason: summaryReason,
    });
    expect(v2Res.status).toBe(201);
    const v2Id: string = v2Res.body.data.id ?? v2Res.body.data.versionId;
    const dV2 = await h.detail(v2Id, 'manager');
    const v2SubmitKey = dV2.allowedActions.find(
      (a: { action: string }) => a.action === 'submit',
    )?.sourceKey;
    expect(v2SubmitKey).toBeTruthy();
    expect(v2SubmitKey).not.toBe(v1SubmitKey);
    await h
      .send(h.summaries + '/' + v2Id + '/submit', {
        expectedRevision: dV2.revision,
        sourceKey: v1SubmitKey,
      })
      .expect(409)
      .expect((res) => expect(res.body.error.code).toBe('BASIS_CHANGED'));

    // 7. Authorization check before sourceKey for unauthorized submitter.
    await h
      .send(
        h.summaries + '/' + v2Id + '/submit',
        { expectedRevision: dV2.revision, sourceKey: v2SubmitKey },
        'reviewer',
      )
      .expect(403)
      .expect((res) => expect(res.body.error.code).toBe('ACCESS_DENIED'));

    // 8. Temporary pending UC19 blocks submission without marking STALE; withdrawing resumes.
    const pending = await h.correction(0, 1, true);
    expect((await h.detail(v2Id, 'manager')).sourceStatus).toBe('TEMPORARILY_BLOCKED');
    await h
      .send(h.summaries + '/' + v2Id + '/submit', {
        expectedRevision: dV2.revision,
        sourceKey: v2SubmitKey,
      })
      .expect(409)
      .expect((res) => expect(res.body.error.code).toBe('BASIS_CHANGED'));
    await pending.withdraw().expect(200);
    expect((await h.detail(v2Id, 'manager')).sourceStatus).toBe('CURRENT');

    // Submit V2 and test confirm actor binding (reviewer vs other) + version binding across V2/V3.
    expect((await h.actSummary(v2Id, 'submit', 'manager')).status).toBe(200);
    const dV2Reviewer = await h.detail(v2Id, 'reviewer');
    const dV2Other = await h.detail(v2Id, 'other');
    const v2ConfirmReviewer = dV2Reviewer.allowedActions.find(
      (a: { action: string }) => a.action === 'confirm',
    )?.sourceKey;
    const v2ConfirmOther = dV2Other.allowedActions.find(
      (a: { action: string }) => a.action === 'confirm',
    )?.sourceKey;
    expect(v2ConfirmReviewer).toBeTruthy();
    expect(v2ConfirmOther).toBeTruthy();
    expect(v2ConfirmReviewer).not.toBe(v2ConfirmOther);
    await h
      .send(
        h.summaries + '/' + v2Id + '/confirm',
        { expectedRevision: dV2Other.revision, sourceKey: v2ConfirmReviewer },
        'other',
      )
      .expect(409)
      .expect((res) => expect(res.body.error.code).toBe('BASIS_CHANGED'));
    // Action binding: submit key sent to confirm by independent reviewer -> 409 BASIS_CHANGED.
    await h
      .send(
        h.summaries + '/' + v2Id + '/confirm',
        { expectedRevision: dV2Reviewer.revision, sourceKey: v2SubmitKey },
        'reviewer',
      )
      .expect(409)
      .expect((res) => expect(res.body.error.code).toBe('BASIS_CHANGED'));

    // Withdraw V2, create and submit V3, send V2's confirm key to V3 -> 409 BASIS_CHANGED.
    expect((await h.actSummary(v2Id, 'withdraw', 'manager')).status).toBe(200);
    const rAfterV2 = await h.readiness('manager');
    const v3Res = await h.createSummary('manager', {
      expectedRevision: rAfterV2.revision,
      predecessorVersionId: v2Id,
      reason: summaryReason,
    });
    expect(v3Res.status).toBe(201);
    const v3Id: string = v3Res.body.data.id ?? v3Res.body.data.versionId;
    expect((await h.actSummary(v3Id, 'submit', 'manager')).status).toBe(200);
    const dV3Reviewer = await h.detail(v3Id, 'reviewer');
    const v3ConfirmReviewer = dV3Reviewer.allowedActions.find(
      (a: { action: string }) => a.action === 'confirm',
    )?.sourceKey;
    expect(v3ConfirmReviewer).toBeTruthy();
    expect(v3ConfirmReviewer).not.toBe(v2ConfirmReviewer);
    await h
      .send(
        h.summaries + '/' + v3Id + '/confirm',
        { expectedRevision: dV3Reviewer.revision, sourceKey: v2ConfirmReviewer },
        'reviewer',
      )
      .expect(409)
      .expect((res) => expect(res.body.error.code).toBe('BASIS_CHANGED'));

    // 9. Equal-total scorer-only correction marks V3 STALE permanently.
    await h.correct(0, 1, true);
    expect((await h.detail(v3Id, 'manager')).sourceStatus).toBe('STALE');
    await h
      .send(
        h.summaries + '/' + v3Id + '/confirm',
        { expectedRevision: dV3Reviewer.revision, sourceKey: v3ConfirmReviewer },
        'reviewer',
      )
      .expect(409)
      .expect((res) => expect(res.body.error.code).toBe('BASIS_CHANGED'));
    expect((await h.actSummary(v3Id, 'withdraw', 'manager')).status).toBe(200);
  }, 180000);

  test('R2-05: stale unsubmitted Draft rejects submit, allows withdraw-draft, preserves snapshot, and never auto-replaces', async () => {
    await h.approveAllRankings();
    const createdRes = await h.createSummary('manager');
    expect(createdRes.status).toBe(201);
    const v1Id: string = createdRes.body.data.id ?? createdRes.body.data.versionId;

    // Record original unsubmitted Draft snapshot, revision, and submit sourceKey.
    const beforeRow = await h.db.client.seasonSummaryVersion.findUniqueOrThrow({
      where: { id: v1Id },
    });
    expect(beforeRow.state).toBe('DRAFT');
    const beforeDetail = await h.detail(v1Id, 'manager');
    const oldSubmitKey: string = beforeDetail.allowedActions.find(
      (a: { action: string }) => a.action === 'submit',
    )?.sourceKey;
    expect(oldSubmitKey).toBeTruthy();

    // Real UC19 equal-total scorer-only correction invalidates the unsubmitted Draft.
    await h.correct(0, 1, true);
    const staleDetail = await h.detail(v1Id, 'manager');
    expect(staleDetail.state).toBe('DRAFT');
    expect(staleDetail.sourceStatus).toBe('STALE');
    expect(staleDetail.allowedActions.some((a: { action: string }) => a.action === 'submit')).toBe(
      false,
    );
    expect(
      staleDetail.allowedActions.some((a: { action: string }) => a.action === 'withdraw-draft'),
    ).toBe(true);

    // Submitting with old sourceKey is rejected with 409 BASIS_CHANGED.
    await h
      .send(
        h.summaries + '/' + v1Id + '/submit',
        { expectedRevision: beforeDetail.revision, sourceKey: oldSubmitKey },
        'manager',
      )
      .expect(409)
      .expect((res) => expect(res.body.error.code).toBe('BASIS_CHANGED'));

    const stillDraft = await h.db.client.seasonSummaryVersion.findUniqueOrThrow({
      where: { id: v1Id },
    });
    expect(stillDraft.state).toBe('DRAFT');
    expect(stillDraft.sourceSnapshot).toEqual(beforeRow.sourceSnapshot);
    expect(
      await h.db.client.seasonSummaryVersion.count({ where: { caseId: beforeRow.caseId } }),
    ).toBe(1);

    // withdraw-draft still succeeds when stale with authorized actor and required reason.
    await h
      .send(
        h.summaries + '/' + v1Id + '/withdraw-draft',
        { expectedRevision: staleDetail.revision, reason: summaryReason },
        'manager',
      )
      .expect(200)
      .expect((res) => expect(res.body.data.state).toBe('WITHDRAWN'));

    const afterWithdraw = await h.db.client.seasonSummaryVersion.findUniqueOrThrow({
      where: { id: v1Id },
    });
    expect(afterWithdraw.state).toBe('WITHDRAWN');
    expect(afterWithdraw.sourceSnapshot).toEqual(beforeRow.sourceSnapshot);
    // No automatic replacement is created.
    expect(
      await h.db.client.seasonSummaryVersion.count({ where: { caseId: beforeRow.caseId } }),
    ).toBe(1);

    // Explicit separate creation allocates successor Draft V2.
    const v2Res = await h.createSummary('manager', {
      predecessorVersionId: v1Id,
      reason: summaryReason,
    });
    expect(v2Res.status).toBe(201);
    const v2Id: string = v2Res.body.data.id ?? v2Res.body.data.versionId;
    const v2Row = await h.db.client.seasonSummaryVersion.findUniqueOrThrow({
      where: { id: v2Id },
    });
    expect(v2Row.versionNumber).toBe(2);
    expect(v2Row.predecessorVersionId).toBe(v1Id);
  }, 120000);

  test('rolls back confirmation and pointer when audit append fails', async () => {
    await h.approveAllRankings();
    const createdRes = await h.createSummary('manager');
    expect(createdRes.status).toBe(201);
    const created = createdRes.body.data;
    const versionId: string = created.id ?? created.versionId;
    expect((await h.actSummary(versionId, 'submit', 'manager')).status).toBe(200);
    await h.pool.query(
      `CREATE FUNCTION test_summary_audit_fail() RETURNS trigger LANGUAGE plpgsql AS $$
       BEGIN IF NEW.action_code='SUMMARY_CONFIRMED' THEN RAISE EXCEPTION 'summary audit fault'; END IF; RETURN NEW; END $$;
       CREATE TRIGGER test_summary_audit_trigger BEFORE INSERT ON audit_record
       FOR EACH ROW EXECUTE FUNCTION test_summary_audit_fail()`,
    );
    try {
      expect((await h.actSummary(versionId, 'confirm', 'reviewer')).status).toBe(500);
      const v = await h.db.client.seasonSummaryVersion.findUniqueOrThrow({
        where: { id: versionId },
      });
      const c = await h.db.client.seasonSummaryCase.findUniqueOrThrow({ where: { id: v.caseId } });
      expect(v.state).toBe('SUBMITTED');
      expect(c.currentConfirmedVersionId).toBeNull();
    } finally {
      await h.pool.query(
        'DROP TRIGGER IF EXISTS test_summary_audit_trigger ON audit_record; DROP FUNCTION IF EXISTS test_summary_audit_fail()',
      );
    }
  });

  test('OBS-02: confirm rejects unexpected reason field with 400 VALIDATION_FAILED', async () => {
    await h.approveAllRankings();
    const createdRes = await h.createSummary('manager');
    expect(createdRes.status).toBe(201);
    const versionId: string = createdRes.body.data.id ?? createdRes.body.data.versionId;
    expect((await h.actSummary(versionId, 'submit', 'manager')).status).toBe(200);
    const d = await h.detail(versionId, 'reviewer');
    const confirmKey = d.allowedActions.find(
      (a: { action: string }) => a.action === 'confirm',
    ).sourceKey;
    const res = await h
      .send(
        h.summaries + '/' + versionId + '/confirm',
        { expectedRevision: d.revision, sourceKey: confirmKey, reason: 'Unexpected reason' },
        'reviewer',
      )
      .expect(400);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
    // Confirming without reason succeeds and persists decisionReason = null.
    expect((await h.actSummary(versionId, 'confirm', 'reviewer')).status).toBe(200);
    const stored = await h.db.client.seasonSummaryVersion.findUniqueOrThrow({
      where: { id: versionId },
    });
    expect(stored.decisionReason).toBeNull();
  });

  test('OBS-01: GET summary-versions returns 200 on partial failure and 503 on complete read failure', async () => {
    // Save and remove clubSeasonStats to induce STATISTICS_PROJECTION failure only (partial failure).
    const statsRows = await h.db.client.clubSeasonStats.findMany({
      where: { seasonId: h.season.seasonId },
    });
    await h.pool.query('DELETE FROM club_season_stats WHERE season_id=$1', [h.season.seasonId]);
    try {
      const partialRes = await h.rawGet(h.summaries, 'manager').expect(200);
      expect(partialRes.body.data.unavailableSources).toContain('STATISTICS_PROJECTION');
      expect(partialRes.body.data.officialCount).toBeNull();
    } finally {
      for (const row of statsRows) {
        await h.db.client.clubSeasonStats.create({ data: row });
      }
    }

    // Complete read failure: both core sources unavailable -> safe 503 TEMPORARILY_UNAVAILABLE.
    const spy = jest.spyOn(SummaryReadinessService.prototype, 'evaluate').mockResolvedValue({
      seasonId: h.season.seasonId,
      seasonState: 'OPEN',
      seasonName: 'Test Season',
      officialCount: null,
      scheduledCount: null,
      unresolvedScopes: null,
      historicalReviews: [],
      pendingCorrections: [],
      eligibilityHolds: null,
      missingSources: [],
      unavailableSources: ['STATISTICS_PROJECTION', 'RESULT_IMPACT_REVIEWS'],
      conditions: [],
      canCreate: false,
      caseSummary: null,
      currentBasis: null,
      candidateSnapshot: null,
    });
    try {
      const completeRes = await h.rawGet(h.summaries, 'manager').expect(503);
      expect(completeRes.body.error.code).toBe('TEMPORARILY_UNAVAILABLE');
      expect(completeRes.body.error.message).toBeTruthy();
    } finally {
      spy.mockRestore();
    }
  });
});
