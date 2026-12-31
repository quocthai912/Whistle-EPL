import { randomUUID } from 'node:crypto';
import { createSeasonDependenciesService } from '../../src/app.module';
import { reportSuite } from './phase-7-suite';
import { summaryHttp, summaryReason } from './phase-7-summary-http';

reportSuite('UC22 real season closure readiness and holds (T038)', () => {
  const h = summaryHttp(['empty', 'ranking'], 4, 1);

  async function readClosing(seasonId = h.season.seasonId) {
    const deps = await createSeasonDependenciesService(h.db);
    const discovery = await deps.discover('seasonClosingReadiness', h.db.client, { seasonId });
    expect(discovery.status).toBe('KNOWN');
    return h.db.write(
      discovery.locks,
      async () => {},
      (ctx) => deps.read('seasonClosingReadiness', ctx, { seasonId }),
    );
  }

  async function shiftClock(at: Date) {
    h.setNow(at);
    await h.db.client.session.updateMany({
      data: {
        createdAt: at,
        lastActivityAt: at,
        absoluteExpiresAt: new Date(at.getTime() + 8 * 60 * 60 * 1000),
      },
    });
  }

  async function pastPlayingIntervals() {
    const closing = await readClosing();
    expect(closing.status).toBe('KNOWN');
    if (closing.status !== 'KNOWN') throw new Error('Closing readiness unavailable');
    const latest = closing.facts.playingIntervals
      .map((i) => (i.playingEnd ? Date.parse(i.playingEnd) : 0))
      .reduce((a, b) => Math.max(a, b), Date.parse('2026-12-29T00:00:00Z'));
    await shiftClock(new Date(latest + 86_400_000));
  }

  test('reports real seasonClosingReadiness without test doubles and allows self-excluded closure', async () => {
    await h.approveAllRankings();
    const confirmed = await h.createAndConfirm();
    // Advance trusted clock past all finite playing intervals without mutating immutable rows.
    await pastPlayingIntervals();
    const closing = await readClosing();
    expect(closing.status).toBe('KNOWN');
    const close = await h.submitCloseRequest();
    // The deciding closure request must exclude itself while closing succeeds.
    await close.approve('reviewer').expect(200);
    expect(
      (await h.db.client.season.findUniqueOrThrow({ where: { id: h.season.seasonId } })).state,
    ).toBe('CLOSED');
    // Reopening preserves confirmed snapshot and frozen rules unchanged.
    const reopen = (
      await h
        .send(
          h.base + '/lifecycle-requests',
          { action: 'REOPEN', reason: summaryReason },
          'manager',
        )
        .expect(201)
    ).body.data;
    const reqPath = '/season-lifecycle-requests/' + reopen.id;
    const submittedReopen = (
      await h
        .send(
          reqPath + '/submit',
          {
            expectedRevision: reopen.revision,
            submittedVersionId: reopen.relatedId,
            reason: summaryReason,
          },
          'manager',
        )
        .expect(200)
    ).body.data;
    await h
      .send(
        reqPath + '/approve',
        {
          expectedRevision: submittedReopen.revision,
          submittedVersionId: submittedReopen.relatedId,
          reason: summaryReason,
        },
        'reviewer',
      )
      .expect(200);
    const afterReopen = await h.readiness('manager');
    expect(afterReopen.seasonState).toBe('OPEN');
    expect(afterReopen.currentConfirmedVersionId).toBe(confirmed.versionId);
  }, 120000);

  test('blocks closure on pending UC19, pending ranking, pending summary, or open intervals', async () => {
    await h.approveAllRankings();
    const confirmed = await h.createAndConfirm();
    // Shift clock inside an active playing interval so closure readiness is genuinely blocked.
    const openReadiness = await readClosing();
    expect(openReadiness.status).toBe('KNOWN');
    if (openReadiness.status !== 'KNOWN') throw new Error('Closing readiness unavailable');
    const earliestEnd = openReadiness.facts.playingIntervals
      .filter((i): i is { registrationId: string; playingEnd: string } => i.playingEnd !== null)
      .map((i) => Date.parse(i.playingEnd))
      .reduce((a, b) => Math.min(a, b), Number.POSITIVE_INFINITY);
    if (Number.isFinite(earliestEnd)) {
      await shiftClock(new Date(earliestEnd - 86_400_000));
    }
    const atActive = await readClosing();
    expect(atActive.status).toBe('KNOWN');
    if (atActive.status === 'KNOWN') {
      expect(
        atActive.facts.playingIntervals.some(
          (i) => i.playingEnd === null || Date.parse(i.playingEnd) > earliestEnd - 86_400_000,
        ),
      ).toBe(true);
    }
    const blockedDraft = (
      await h
        .send(h.base + '/lifecycle-requests', { action: 'CLOSE', reason: summaryReason }, 'manager')
        .expect(201)
    ).body.data;
    await h
      .send(
        '/season-lifecycle-requests/' + blockedDraft.id + '/submit',
        {
          expectedRevision: blockedDraft.revision,
          submittedVersionId: blockedDraft.relatedId,
          reason: summaryReason,
        },
        'manager',
      )
      .expect(409);

    // Advance trusted clock past finite playing intervals to exercise pending ranking, UC19 + submit/close race.
    await pastPlayingIntervals();
    const close = await h.submitCloseRequest();

    // Pending ranking proposal blocks closure (readClosing lists RANKING_RESOLUTION).
    const rCase = await h.db.client.rankingResolutionCase.findFirstOrThrow({
      where: { seasonId: h.season.seasonId, reviewStatus: 'CLEAR' },
      include: {
        obligation: true,
        currentApproved: { include: { clubs: { orderBy: { resolvedOrder: 'asc' } } } },
      },
    });
    // Temporarily suspend to allow a same-case successor ORDER proposal to be submitted.
    await h.pool.query(
      "UPDATE ranking_resolution_case SET current_approved_version_id=NULL, review_status='NEEDS_REVIEW' WHERE id=$1",
      [rCase.id],
    );
    const listBeforeProp = await h.get(h.base + '/ranking-resolutions', 'manager');
    const rkItem = listBeforeProp.items.find(
      (x: { caseId?: string; sourceKey?: string }) => x.caseId === rCase.id && x.sourceKey,
    );
    expect(rkItem).toBeDefined();
    const rkRoot = h.base + '/ranking-resolutions';
    const rkCreated = (
      await h
        .send(
          rkRoot,
          {
            scope: rkItem.scope,
            sourceKey: rkItem.sourceKey,
            kind: 'ORDER',
            caseId: rCase.id,
            expectedRevision: rkItem.revision,
            predecessorVersionId: rkItem.predecessorVersionId,
            reason: summaryReason,
            playedOn: '2026-12-21',
            playoffSummary: 'Đề xuất phân hạng chờ duyệt chặn đóng mùa',
            originalReference: 'BB-P7-PEND',
            evidenceMode: 'FRESH',
            orderedClubIds: rCase.currentApproved!.clubs.map((c) => c.clubId),
          },
          'manager',
        )
        .expect(201)
    ).body.data;
    const rkDetail1 = await h.get(
      rkRoot + '/' + rCase.id + '?versionId=' + rkCreated.versionId,
      'manager',
    );
    const rkSubmitKey = rkDetail1.allowedActions.find(
      (a: { action: string }) => a.action === 'submit',
    ).sourceKey;
    await h
      .send(
        rkRoot + '/' + rCase.id + '/versions/' + rkCreated.versionId + '/submit',
        { expectedRevision: rkDetail1.revision, sourceKey: rkSubmitKey },
        'manager',
      )
      .expect(200);
    const closingWithPendingRanking = await readClosing();
    expect(closingWithPendingRanking.status).toBe('KNOWN');
    if (closingWithPendingRanking.status === 'KNOWN') {
      expect(closingWithPendingRanking.facts.unresolvedRequests).toEqual(
        expect.arrayContaining([{ kind: 'RANKING_RESOLUTION', id: rCase.id }]),
      );
    }
    await close.approve('reviewer').expect(409);
    // Withdraw pending ranking proposal and approve the replacement so the season is ready again.
    const rkDetailSubmitted = await h.get(
      rkRoot + '/' + rCase.id + '?versionId=' + rkCreated.versionId,
      'manager',
    );
    await h
      .send(
        rkRoot + '/' + rCase.id + '/versions/' + rkCreated.versionId + '/withdraw',
        { expectedRevision: rkDetailSubmitted.revision, reason: summaryReason },
        'manager',
      )
      .expect(200);
    await h.approveAllRankings();
    // Reconfirm a fresh summary aligned with the newly approved ranking version so closure checks continue cleanly.
    const reconfirmed = await h.createAndConfirm('manager', 'reviewer', {
      predecessorVersionId: confirmed.versionId,
      reason: summaryReason,
    });
    // Reconfirmation invalidates the summary bound to the original request.
    await close.withdraw().expect(200);
    const freshClose = await h.submitCloseRequest();

    // Pending UC19 blocks closure.
    const uc19 = await h.correction(0, 1, true);
    expect(await readClosing()).toMatchObject({
      status: 'KNOWN',
      facts: {
        unresolvedRequests: expect.arrayContaining([
          expect.objectContaining({ kind: 'MATCH_REPORT' }),
        ]),
      },
    });
    await freshClose.approve('reviewer').expect(409);
    await uc19.withdraw().expect(200);
    await freshClose.withdraw().expect(200);
    const raceClose = await h.submitCloseRequest();
    // Successor Draft alone does not block closure, but winning closure locks the Draft read-only.
    const successorRes = await h.createSummary('manager', {
      predecessorVersionId: reconfirmed.versionId,
      reason: summaryReason,
    });
    expect(successorRes.status).toBe(201);
    const successor = successorRes.body.data;
    const successorId: string = successor.id ?? successor.versionId;
    // Capture the action key while both commands are eligible. Race two POSTs,
    // not a detail GET against CLOSE approval.
    const draft = await h.detail(successorId, 'manager');
    const submit = draft.allowedActions.find(
      (item: { action: string }) => item.action === 'submit',
    );
    expect(submit?.sourceKey).toMatch(/^[a-f0-9]{64}$/);
    const [rSubmit, rClose] = await Promise.all([
      h.send(h.summaries + '/' + successorId + '/submit', {
        expectedRevision: draft.revision,
        sourceKey: submit.sourceKey,
      }),
      raceClose.approve('reviewer'),
    ]);
    expect([rSubmit.status, rClose.status].sort()).toEqual([200, 409]);
    if (rClose.status === 200) {
      expect((await h.actSummary(successorId, 'withdraw-draft', 'manager')).status).toBe(409);
      expect((await h.detail(successorId, 'manager')).state).toBe('DRAFT');
    } else {
      const closingWithSummary = await readClosing();
      expect(closingWithSummary.status).toBe('KNOWN');
      if (closingWithSummary.status === 'KNOWN') {
        expect(closingWithSummary.facts.unresolvedRequests).toEqual(
          expect.arrayContaining([{ kind: 'SEASON_SUMMARY', id: successorId }]),
        );
      }
    }
  }, 120000);

  test('two eligibility holds with nonempty rankingResolutionVersionIds clear independently and keep needsReconfirmation', async () => {
    await h.approveAllRankings();
    const confirmed = await h.createAndConfirm();
    const v = await h.db.client.seasonSummaryVersion.findUniqueOrThrow({
      where: { id: confirmed.versionId },
    });
    const basis = (v.sourceSnapshot as { basis: { rankingResolutionVersionIds: string[] } }).basis;
    expect(basis.rankingResolutionVersionIds.length).toBeGreaterThan(0);

    // Grant officer PLAYER_MASTER + REGISTRATION_OFFICER to trigger real eligibility review causes.
    await h.db.client.sharedMasterGrant.create({
      data: {
        accountId: h.seed.accounts.officer,
        masterKind: 'PLAYER_MASTER',
        grantedBy: h.seed.accounts.admin,
        grantedAt: new Date('2026-12-29T00:00:00Z'),
      },
    });
    await h.db.client.seasonRoleAssignment.create({
      data: {
        seasonId: h.season.seasonId,
        accountId: h.seed.accounts.officer,
        roleCode: 'REGISTRATION_OFFICER',
        grantedBy: h.seed.accounts.admin,
        grantedAt: new Date('2026-12-29T00:00:00Z'),
      },
    });

    await h.db.client.seasonSummaryCase.update({
      where: { id: confirmed.caseId },
      data: { needsReconfirmation: true },
    });

    // Trigger two genuine player master corrections on distinct players in the season.
    const match = h.season.matches[0];
    const report = await h.db.client.match.findUniqueOrThrow({ where: { id: match.matchId } });
    const appearances = await h.db.client.appearance.findMany({
      where: { reportVersionId: report.officialReportVersionId! },
      select: { playerId: true },
      distinct: ['playerId'],
      take: 2,
    });
    expect(appearances).toHaveLength(2);
    for (const app of appearances) {
      const player = await h.db.client.player.findUniqueOrThrow({ where: { id: app.playerId } });
      await h
        .send(
          '/players/' + player.id,
          {
            expectedRevision: String(player.revision),
            birthDate: '1999-01-01',
            correctionReason: summaryReason,
            correctionBasis: 'Hồ sơ đối chiếu tổng kết',
          },
          'officer',
          randomUUID(),
          'patch',
        )
        .expect(200);
    }

    const reviewList = (await h.get(h.base + '/result-eligibility-reviews', 'officer')).items;
    expect(reviewList.length).toBeGreaterThanOrEqual(2);
    const submitCause = async (caseId: string) => {
      const cause = await h.get('/result-eligibility-reviews/' + caseId, 'officer');
      const created = (
        await h
          .send(
            '/result-eligibility-reviews/' + caseId + '/versions',
            {
              expectedCaseRevision: cause.revision,
              assessedReportVersionId: cause.assessedReportVersionId,
              ...(cause.versions[0] ? { predecessorVersionId: cause.versions[0].id } : {}),
              proposedDisposition: 'VERIFIED_NO_IMPACT',
              evidence: 'Đối chiếu tư cách hợp lệ',
              rationale: 'Không ảnh hưởng kết quả chuyên môn',
            },
            'officer',
          )
          .expect(201)
      ).body.data;
      const vPath = '/result-eligibility-review-versions/' + created.id;
      const draft = await h.get(vPath, 'officer');
      await h
        .send(
          vPath + '/submit',
          {
            expectedRevision: draft.revision,
            expectedCaseRevision: draft.expectedCaseRevision,
            reviewedContentDigest: draft.contentDigest,
            reviewedBasisDigest: draft.currentBasisDigest,
          },
          'officer',
        )
        .expect(200);
      return vPath;
    };
    const resolveCause = async (caseId: string) => {
      const vPath = await submitCause(caseId);
      const pending = await h.get(vPath, 'manager');
      await h
        .send(
          vPath + '/decide',
          {
            expectedRevision: pending.revision,
            expectedCaseRevision: pending.expectedCaseRevision,
            submittedVersionId: pending.id,
            reviewedContentDigest: pending.contentDigest,
            reviewedBasisDigest: pending.currentBasisDigest,
          },
          'manager',
        )
        .expect(200);
    };

    // Releasing only one hold via real SummaryEligibilityService.release keeps needsEligibilityReview true.
    const initialCount = (await h.readiness('manager')).eligibilityHolds!.length;
    expect(initialCount).toBeGreaterThanOrEqual(2);
    await resolveCause(reviewList[0].id);
    const afterOne = await h.readiness('manager');
    expect(afterOne.eligibilityHolds!.length).toBe(initialCount - 1);
    const caseAfterOne = await h.db.client.seasonSummaryCase.findUniqueOrThrow({
      where: { id: confirmed.caseId },
    });
    expect(caseAfterOne.needsEligibilityReview).toBe(true);
    expect(caseAfterOne.needsReconfirmation).toBe(true);

    // Releasing all remaining holds without changing basis clears needsEligibilityReview and keeps needsReconfirmation.
    for (const item of reviewList.slice(1)) {
      await resolveCause(item.id);
    }
    const caseAfterAll = await h.db.client.seasonSummaryCase.findUniqueOrThrow({
      where: { id: confirmed.caseId },
    });
    expect(caseAfterAll.needsEligibilityReview).toBe(false);
    expect(caseAfterAll.needsReconfirmation).toBe(true);

    // Confirm real closing readiness reads active intervals accurately before ranking suspension.
    const closing = await readClosing();
    expect(closing.status).toBe('KNOWN');
    if (closing.status === 'KNOWN') {
      expect(closing.facts.playingIntervals.length).toBeGreaterThan(0);
    }

    // Suspending a nonempty applied ranking resolution invalidates the confirmed summary even if needsReconfirmation starts false.
    await h.db.client.seasonSummaryCase.update({
      where: { id: confirmed.caseId },
      data: { needsReconfirmation: false },
    });
    // A successor is pending even though the previous decision released every hold.
    await pastPlayingIntervals();
    const readyClose = await h.submitCloseRequest();
    const successorCase = reviewList[0].id;
    await submitCause(successorCase);
    const pendingReview = await readClosing();
    expect(pendingReview).toMatchObject({
      status: 'KNOWN',
      facts: {
        unresolvedRequests: expect.arrayContaining([
          { kind: 'RESULT_ELIGIBILITY_REVIEW', id: successorCase },
        ]),
      },
    });
    await readyClose.approve('reviewer').expect(409);
    await readyClose.withdraw().expect(200);
    const seasonBeforeSuspend = await h.db.client.season.findUniqueOrThrow({
      where: { id: h.season.seasonId },
    });
    await h.pool.query(
      "UPDATE ranking_resolution_case SET current_approved_version_id=NULL, review_status='NEEDS_REVIEW' WHERE season_id=$1",
      [h.season.seasonId],
    );
    const seasonAfterSuspend = await h.db.client.season.findUniqueOrThrow({
      where: { id: h.season.seasonId },
    });
    // Aggregate statistics revision is completely unchanged.
    expect(seasonAfterSuspend.statisticsRevision).toBe(seasonBeforeSuspend.statisticsRevision);
    const afterSuspend = await h.readiness('manager');
    expect(afterSuspend.historicalReviews.length).toBeGreaterThan(0);
    expect(afterSuspend.canCreate).toBe(false);
    const detailAfterSuspend = await h.detail(confirmed.versionId, 'manager');
    expect(detailAfterSuspend.sourceStatus).toBe('STALE');
    expect(detailAfterSuspend.exportable).toBe(false);
    const previewAfterSuspend = await h.get(
      h.base + '/reports/BM5.3?versionId=' + confirmed.versionId,
    );
    expect(previewAfterSuspend.exportable).toBe(false);
    const closingAfterSuspend = await readClosing();
    expect(closingAfterSuspend.status).toBe('KNOWN');
    if (closingAfterSuspend.status === 'KNOWN') {
      expect(closingAfterSuspend.facts.summary.needsReconfirmation).toBe(true);
    }
  }, 120000);

  test('S04: ranking approval replacement invalidates summary from needsReconfirmation=false and blocks hold restoration', async () => {
    await h.approveAllRankings();
    const confirmed = await h.createAndConfirm();
    const caseInitial = await h.db.client.seasonSummaryCase.findUniqueOrThrow({
      where: { id: confirmed.caseId },
    });
    expect(caseInitial.needsReconfirmation).toBe(false);
    const v1 = await h.db.client.seasonSummaryVersion.findUniqueOrThrow({
      where: { id: confirmed.versionId },
    });
    const oldRankingIds = (
      v1.sourceSnapshot as { basis: { rankingResolutionVersionIds: string[] } }
    ).basis.rankingResolutionVersionIds;
    expect(oldRankingIds.length).toBeGreaterThan(0);
    const statsBefore = await h.db.client.season.findUniqueOrThrow({
      where: { id: h.season.seasonId },
    });

    // Grant officer PLAYER_MASTER + REGISTRATION_OFFICER to open a real eligibility hold.
    await h.db.client.sharedMasterGrant.create({
      data: {
        accountId: h.seed.accounts.officer,
        masterKind: 'PLAYER_MASTER',
        grantedBy: h.seed.accounts.admin,
        grantedAt: new Date('2026-12-29T00:00:00Z'),
      },
    });
    await h.db.client.seasonRoleAssignment.create({
      data: {
        seasonId: h.season.seasonId,
        accountId: h.seed.accounts.officer,
        roleCode: 'REGISTRATION_OFFICER',
        grantedBy: h.seed.accounts.admin,
        grantedAt: new Date('2026-12-29T00:00:00Z'),
      },
    });
    const match = h.season.matches[0];
    const report = await h.db.client.match.findUniqueOrThrow({ where: { id: match.matchId } });
    const app = await h.db.client.appearance.findFirstOrThrow({
      where: { reportVersionId: report.officialReportVersionId! },
      select: { playerId: true },
    });
    const player = await h.db.client.player.findUniqueOrThrow({ where: { id: app.playerId } });
    await h
      .send(
        '/players/' + player.id,
        {
          expectedRevision: String(player.revision),
          birthDate: '1999-01-01',
          correctionReason: summaryReason,
          correctionBasis: 'Hồ sơ đối chiếu S04',
        },
        'officer',
        randomUUID(),
        'patch',
      )
      .expect(200);
    // Keep needsReconfirmation = false before ranking replacement.
    expect(
      (await h.db.client.seasonSummaryCase.findUniqueOrThrow({ where: { id: confirmed.caseId } }))
        .needsReconfirmation,
    ).toBe(false);

    // Replace one approved ranking version via real ranking approval (same aggregate totals).
    const rCase = await h.db.client.rankingResolutionCase.findFirstOrThrow({
      where: { seasonId: h.season.seasonId, reviewStatus: 'CLEAR' },
      include: { currentApproved: { include: { clubs: { orderBy: { resolvedOrder: 'asc' } } } } },
    });
    await h.pool.query(
      "UPDATE ranking_resolution_case SET current_approved_version_id=NULL, review_status='NEEDS_REVIEW' WHERE id=$1",
      [rCase.id],
    );
    await h.approveAllRankings();
    const rCaseAfter = await h.db.client.rankingResolutionCase.findUniqueOrThrow({
      where: { id: rCase.id },
    });
    expect(rCaseAfter.currentApprovedVersionId).not.toBe(rCase.currentApprovedVersionId);
    const statsAfter = await h.db.client.season.findUniqueOrThrow({
      where: { id: h.season.seasonId },
    });
    expect(statsAfter.statisticsRevision).toBe(statsBefore.statisticsRevision);
    expect((await h.detail(confirmed.versionId, 'manager')).sourceStatus).toBe('STALE');

    // Reset needsReconfirmation = false to prove final hold release itself detects changed ranking IDs.
    await h.db.client.seasonSummaryCase.update({
      where: { id: confirmed.caseId },
      data: { needsReconfirmation: false },
    });
    const reviewList = (await h.get(h.base + '/result-eligibility-reviews', 'officer')).items;
    expect(reviewList.length).toBeGreaterThanOrEqual(1);
    for (const item of reviewList) {
      const cause = await h.get('/result-eligibility-reviews/' + item.id, 'officer');
      const created = (
        await h
          .send(
            '/result-eligibility-reviews/' + item.id + '/versions',
            {
              expectedCaseRevision: cause.revision,
              assessedReportVersionId: cause.assessedReportVersionId,
              ...(cause.versions[0] ? { predecessorVersionId: cause.versions[0].id } : {}),
              proposedDisposition: 'VERIFIED_NO_IMPACT',
              evidence: 'Đối chiếu tư cách hợp lệ S04',
              rationale: 'Không ảnh hưởng kết quả chuyên môn',
            },
            'officer',
          )
          .expect(201)
      ).body.data;
      const vPath = '/result-eligibility-review-versions/' + created.id;
      const draft = await h.get(vPath, 'officer');
      await h
        .send(
          vPath + '/submit',
          {
            expectedRevision: draft.revision,
            expectedCaseRevision: draft.expectedCaseRevision,
            reviewedContentDigest: draft.contentDigest,
            reviewedBasisDigest: draft.currentBasisDigest,
          },
          'officer',
        )
        .expect(200);
      const pending = await h.get(vPath, 'manager');
      await h
        .send(
          vPath + '/decide',
          {
            expectedRevision: pending.revision,
            expectedCaseRevision: pending.expectedCaseRevision,
            submittedVersionId: pending.id,
            reviewedContentDigest: pending.contentDigest,
            reviewedBasisDigest: pending.currentBasisDigest,
          },
          'manager',
        )
        .expect(200);
    }
    const finalCase = await h.db.client.seasonSummaryCase.findUniqueOrThrow({
      where: { id: confirmed.caseId },
    });
    expect(finalCase.needsEligibilityReview).toBe(false);
    // Final hold release MUST NOT restore a summary whose rankingResolutionVersionIds changed.
    expect(finalCase.needsReconfirmation).toBe(true);
    expect((await h.detail(confirmed.versionId, 'manager')).exportable).toBe(false);
  }, 180000);

  test('S01: legacy malformed confirmed snapshot is preserved but blocked from closure, export, and eligibility restoration', async () => {
    await h.approveAllRankings();
    const confirmed = await h.createAndConfirm();
    const v1 = await h.db.client.seasonSummaryVersion.findUniqueOrThrow({
      where: { id: confirmed.versionId },
    });
    const basis = (v1.sourceSnapshot as { basis: Record<string, unknown> }).basis;
    const legacySnapshot = JSON.stringify({ basis, content: { foo: 1 } });
    // Inject a pre-migration malformed legacy snapshot in the isolated test DB.
    await h.pool.query('ALTER TABLE season_summary_version DISABLE TRIGGER ALL');
    await h.pool.query(
      'ALTER TABLE season_summary_version DROP CONSTRAINT summary_snapshot_object',
    );
    try {
      await h.pool.query(
        'UPDATE season_summary_version SET source_snapshot=$2::jsonb WHERE id=$1',
        [confirmed.versionId, legacySnapshot],
      );
      await h.pool.query('UPDATE season_summary_case SET needs_reconfirmation=false WHERE id=$1', [
        confirmed.caseId,
      ]);
      // Historical record is retained.
      const kept = await h.db.client.seasonSummaryVersion.findUniqueOrThrow({
        where: { id: confirmed.versionId },
      });
      expect(kept.sourceSnapshot).toEqual({ basis, content: { foo: 1 } });
      // Detail and BM5.3 preview report UNVERIFIABLE and exportable=false.
      const d = await h.detail(confirmed.versionId, 'manager');
      expect(d.sourceStatus).toBe('UNVERIFIABLE');
      expect(d.exportable).toBe(false);
      const preview = await h.get(h.base + '/reports/BM5.3?versionId=' + confirmed.versionId);
      expect(preview.sourceStatus).toBe('UNVERIFIABLE');
      expect(preview.exportable).toBe(false);
      await h
        .download(
          h.base + '/reports/BM5.3/export?versionId=' + confirmed.versionId,
          preview.previewKey,
        )
        .expect(409);
      // Closure submission is blocked because legacy snapshot is not usable.
      const closeDraft = (
        await h
          .send(
            h.base + '/lifecycle-requests',
            { action: 'CLOSE', reason: summaryReason },
            'manager',
          )
          .expect(201)
      ).body.data;
      await h
        .send(
          '/season-lifecycle-requests/' + closeDraft.id + '/submit',
          {
            expectedRevision: closeDraft.revision,
            submittedVersionId: closeDraft.relatedId,
            reason: summaryReason,
          },
          'manager',
        )
        .expect(409);
      // Eligibility read surfaces needsReconfirmation=true even though the DB flag started false.
      const closing = await readClosing();
      expect(closing.status).toBe('KNOWN');
      if (closing.status === 'KNOWN') {
        expect(closing.facts.summary.needsReconfirmation).toBe(true);
      }
    } finally {
      await h.pool.query(
        'UPDATE season_summary_version SET source_snapshot=$2::jsonb WHERE id=$1',
        [confirmed.versionId, JSON.stringify(v1.sourceSnapshot)],
      );
      await h.pool.query('UPDATE season_summary_case SET needs_reconfirmation=false WHERE id=$1', [
        confirmed.caseId,
      ]);
      await h.pool.query('ALTER TABLE season_summary_version ENABLE TRIGGER ALL');
      await h.pool.query(
        'ALTER TABLE season_summary_version ADD CONSTRAINT summary_snapshot_object CHECK (source_snapshot IS NULL OR is_valid_summary_snapshot(source_snapshot))',
      );
    }
  }, 120000);

  test('R2-06: releasing final eligibility hold via VERIFIED_NO_IMPACT does not restore malformed legacy confirmed snapshot', async () => {
    await h.approveAllRankings();
    const confirmed = await h.createAndConfirm();
    const v1 = await h.db.client.seasonSummaryVersion.findUniqueOrThrow({
      where: { id: confirmed.versionId },
    });
    const basis = (v1.sourceSnapshot as { basis: Record<string, unknown> }).basis;
    const legacySnapshot = JSON.stringify({ basis, content: { foo: 1 } });

    await h.pool.query('ALTER TABLE season_summary_version DISABLE TRIGGER ALL');
    await h.pool.query(
      'ALTER TABLE season_summary_version DROP CONSTRAINT summary_snapshot_object',
    );
    try {
      await h.pool.query(
        'UPDATE season_summary_version SET source_snapshot=$2::jsonb WHERE id=$1',
        [confirmed.versionId, legacySnapshot],
      );
      await h.pool.query('UPDATE season_summary_case SET needs_reconfirmation=false WHERE id=$1', [
        confirmed.caseId,
      ]);

      // Trigger a real eligibility impact review and summary hold via player birthDate correction.
      // Ensure officer holds PLAYER_MASTER + REGISTRATION_OFFICER (idempotent if already granted in earlier test).
      const hasMaster = await h.db.client.sharedMasterGrant.findFirst({
        where: { accountId: h.seed.accounts.officer, masterKind: 'PLAYER_MASTER', endedAt: null },
      });
      if (!hasMaster) {
        await h.db.client.sharedMasterGrant.create({
          data: {
            accountId: h.seed.accounts.officer,
            masterKind: 'PLAYER_MASTER',
            grantedBy: h.seed.accounts.admin,
            grantedAt: new Date('2026-12-29T00:00:00Z'),
          },
        });
      }
      const hasRole = await h.db.client.seasonRoleAssignment.findFirst({
        where: {
          seasonId: h.season.seasonId,
          accountId: h.seed.accounts.officer,
          roleCode: 'REGISTRATION_OFFICER',
          revokedAt: null,
        },
      });
      if (!hasRole) {
        await h.db.client.seasonRoleAssignment.create({
          data: {
            seasonId: h.season.seasonId,
            accountId: h.seed.accounts.officer,
            roleCode: 'REGISTRATION_OFFICER',
            grantedBy: h.seed.accounts.admin,
            grantedAt: new Date('2026-12-29T00:00:00Z'),
          },
        });
      }
      const appearance = await h.db.client.appearance.findFirstOrThrow({
        where: { reportVersion: { seasonId: h.season.seasonId, state: 'CONFIRMED' } },
        select: { playerId: true },
      });
      const player = await h.db.client.player.findUniqueOrThrow({
        where: { id: appearance.playerId },
      });
      await h
        .send(
          '/players/' + player.id,
          {
            expectedRevision: String(player.revision),
            birthDate: '1999-02-02',
            correctionReason: summaryReason,
            correctionBasis: 'Hồ sơ đối chiếu R2-06',
          },
          'officer',
          randomUUID(),
          'patch',
        )
        .expect(200);

      // Verify real hold opened while DB needsReconfirmation is still false.
      const caseBeforeRelease = await h.db.client.seasonSummaryCase.findUniqueOrThrow({
        where: { id: confirmed.caseId },
      });
      expect(caseBeforeRelease.needsEligibilityReview).toBe(true);
      expect(caseBeforeRelease.needsReconfirmation).toBe(false);
      expect(
        await h.db.client.seasonSummaryEligibilityHold.count({
          where: { summaryCaseId: confirmed.caseId, releasedAt: null },
        }),
      ).toBeGreaterThanOrEqual(1);

      // Complete full production VERIFIED_NO_IMPACT approval to release all applicable holds.
      const reviewList = (await h.get(h.base + '/result-eligibility-reviews', 'officer')).items;
      expect(reviewList.length).toBeGreaterThanOrEqual(1);
      for (const item of reviewList) {
        const cause = await h.get('/result-eligibility-reviews/' + item.id, 'officer');
        const created = (
          await h
            .send(
              '/result-eligibility-reviews/' + item.id + '/versions',
              {
                expectedCaseRevision: cause.revision,
                assessedReportVersionId: cause.assessedReportVersionId,
                ...(cause.versions[0] ? { predecessorVersionId: cause.versions[0].id } : {}),
                proposedDisposition: 'VERIFIED_NO_IMPACT',
                evidence: 'Đối chiếu tư cách hợp lệ R2-06',
                rationale: 'Không ảnh hưởng kết quả chuyên môn',
              },
              'officer',
            )
            .expect(201)
        ).body.data;
        const vPath = '/result-eligibility-review-versions/' + created.id;
        const draft = await h.get(vPath, 'officer');
        await h
          .send(
            vPath + '/submit',
            {
              expectedRevision: draft.revision,
              expectedCaseRevision: draft.expectedCaseRevision,
              reviewedContentDigest: draft.contentDigest,
              reviewedBasisDigest: draft.currentBasisDigest,
            },
            'officer',
          )
          .expect(200);
        const pending = await h.get(vPath, 'manager');
        await h
          .send(
            vPath + '/decide',
            {
              expectedRevision: pending.revision,
              expectedCaseRevision: pending.expectedCaseRevision,
              submittedVersionId: pending.id,
              reviewedContentDigest: pending.contentDigest,
              reviewedBasisDigest: pending.currentBasisDigest,
            },
            'manager',
          )
          .expect(200);
      }

      // All holds released; malformed legacy snapshot must NOT be restored to official eligibility.
      expect(
        await h.db.client.seasonSummaryEligibilityHold.count({
          where: { summaryCaseId: confirmed.caseId, releasedAt: null },
        }),
      ).toBe(0);
      const finalCase = await h.db.client.seasonSummaryCase.findUniqueOrThrow({
        where: { id: confirmed.caseId },
      });
      expect(finalCase.needsEligibilityReview).toBe(false);
      expect(finalCase.needsReconfirmation).toBe(true);

      const closing = await readClosing();
      expect(closing.status).toBe('KNOWN');
      if (closing.status === 'KNOWN') {
        expect(closing.facts.summary.needsEligibilityReview).toBe(false);
        expect(closing.facts.summary.needsReconfirmation).toBe(true);
      }

      const d = await h.detail(confirmed.versionId, 'manager');
      expect(d.sourceStatus).toBe('UNVERIFIABLE');
      expect(d.exportable).toBe(false);
      const preview = await h.get(h.base + '/reports/BM5.3?versionId=' + confirmed.versionId);
      await h
        .download(
          h.base + '/reports/BM5.3/export?versionId=' + confirmed.versionId,
          preview.previewKey,
        )
        .expect(409);

      const closeDraft = (
        await h
          .send(
            h.base + '/lifecycle-requests',
            { action: 'CLOSE', reason: summaryReason },
            'manager',
          )
          .expect(201)
      ).body.data;
      await h
        .send(
          '/season-lifecycle-requests/' + closeDraft.id + '/submit',
          {
            expectedRevision: closeDraft.revision,
            submittedVersionId: closeDraft.relatedId,
            reason: summaryReason,
          },
          'manager',
        )
        .expect(409);

      // Historical malformed snapshot is preserved verbatim.
      const kept = await h.db.client.seasonSummaryVersion.findUniqueOrThrow({
        where: { id: confirmed.versionId },
      });
      expect(kept.sourceSnapshot).toEqual({ basis, content: { foo: 1 } });
    } finally {
      await h.pool.query(
        'UPDATE season_summary_version SET source_snapshot=$2::jsonb WHERE id=$1',
        [confirmed.versionId, JSON.stringify(v1.sourceSnapshot)],
      );
      await h.pool.query('UPDATE season_summary_case SET needs_reconfirmation=false WHERE id=$1', [
        confirmed.caseId,
      ]);
      await h.pool.query('ALTER TABLE season_summary_version ENABLE TRIGGER ALL');
      await h.pool.query(
        'ALTER TABLE season_summary_version ADD CONSTRAINT summary_snapshot_object CHECK (source_snapshot IS NULL OR is_valid_summary_snapshot(source_snapshot))',
      );
    }
  }, 180000);
});
