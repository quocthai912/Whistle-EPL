import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { setupPhase3HttpFixture } from './phase-3-fixtures';
import { createOfficialEligibilitySeasonFixture } from '../fixtures/phase-5-eligibility-fixture';
import { createSeasonDependenciesService } from '../../src/app.module';
import type { Request } from 'express';
import { HttpBusinessExecutionAdapter } from '../../src/platform/http-business-execution';
import { AuditWriterService } from '../../src/audit/audit-writer.service';
import { SeasonLifecycleService } from '../../src/season-regulations/season-lifecycle.service';
import type {
  SeasonDependenciesPort,
  DependencyKind,
  DependencyRequestMap,
  DependencyResult,
} from '../../src/season-regulations/season-dependencies.port';
import { SESSION_COOKIE } from '../../src/identity-access/csrf.service';
import {
  replaceOfficialReferenceHttp,
  submitEligibilityReviewHttp,
} from '../fixtures/phase-5-eligibility-http';

describe('US7 genuine review readiness independent of statistics (T057/T058/T061)', () => {
  const f = setupPhase3HttpFixture('2026-12-11T23:59:00.000Z');
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  afterAll(async () => {
    await pool.end();
  });
  const build = (options?: { withSummary?: boolean; closed?: boolean }) =>
    createOfficialEligibilitySeasonFixture(f, pool, { ...options, includeResultsRoles: true });
  async function correct(playerId: string, revision = '1', birthDate = '1999-01-01') {
    const actor = await f.authenticate(f.staff.playerMasterGrantee);
    await f
      .apiRequest(actor, 'patch', `/players/${playerId}`, {
        expectedRevision: revision,
        birthDate,
        correctionReason: 'Certified source correction',
        correctionBasis: 'Civil registry proof',
      })
      .expect(200);
  }
  async function readSources(seasonId: string) {
    const sources = await createSeasonDependenciesService(f.database);
    const discovery = await sources.discover('resultImpactReviews', f.database.client, {
      seasonId,
    });
    const summary = await sources.discover('seasonSummary', f.database.client, { seasonId });
    const closing = await sources.discover('seasonClosingReadiness', f.database.client, {
      seasonId,
    });
    return f.database.write(
      [...discovery.locks, ...summary.locks, ...closing.locks],
      async () => {},
      async (context) => ({
        impacts: await sources.read('resultImpactReviews', context, { seasonId }),
        summary: await sources.read('seasonSummary', context, { seasonId }),
        closing: await sources.read('seasonClosingReadiness', context, { seasonId }),
      }),
    );
  }
  async function resolve(seasonId: string, caseId: string) {
    const officer = await f.authenticate(f.staff.registrationOfficerA);
    const manager = await f.authenticate(f.staff.seasonManagerA);
    const cause = (
      await f.apiRequest(officer, 'get', `/result-eligibility-reviews/${caseId}`).expect(200)
    ).body.data;
    const created = await f
      .apiRequest(
        officer,
        'post',
        `/result-eligibility-reviews/${caseId}/versions`,
        {
          expectedCaseRevision: cause.revision,
          assessedReportVersionId: cause.assessedReportVersionId,
          ...(cause.versions[0] ? { predecessorVersionId: cause.versions[0].id } : {}),
          proposedDisposition: 'VERIFIED_NO_IMPACT',
          evidence: 'Eligibility confirmed at recorded kickoff',
          rationale: 'Corrected source preserves all sporting facts',
        },
        randomUUID(),
      )
      .expect(201);
    const path = `/result-eligibility-review-versions/${created.body.data.id}`;
    const draft = (await f.apiRequest(officer, 'get', path).expect(200)).body.data;
    const intent = (value: typeof draft) => ({
      expectedRevision: value.revision,
      expectedCaseRevision: value.expectedCaseRevision,
      reviewedContentDigest: value.contentDigest,
      reviewedBasisDigest: value.currentBasisDigest,
    });
    await f.apiRequest(officer, 'post', `${path}/submit`, intent(draft)).expect(200);
    const pending = (await f.apiRequest(manager, 'get', path).expect(200)).body.data;
    await f
      .apiRequest(
        manager,
        'post',
        `${path}/decide`,
        { ...intent(pending), submittedVersionId: pending.id },
        randomUUID(),
      )
      .expect(200);
    return readSources(seasonId);
  }

  it('blocks closure on a genuine cause even before any summary exists and keeps UC22 honestly unavailable', async () => {
    const { season } = await build();
    await correct(season.clubs[0].playerId);
    const actor = await f.authenticate(f.staff.seasonManagerA);
    const response = await f
      .apiRequest(actor, 'get', `/seasons/${season.seasonId}/lifecycle-requests`)
      .expect(200);
    expect(response.body.data.readiness).toBe('READINESS_BLOCKED');
    const facts = await readSources(season.seasonId);
    expect(facts.impacts).toMatchObject({
      status: 'KNOWN',
      facts: {
        reviewRevision: '1',
        causes: [expect.objectContaining({ unresolved: true })],
        holds: [],
      },
    });
    expect(facts.summary).toMatchObject({
      status: 'KNOWN',
      facts: { caseExists: false, currentStatisticsRevision: '1' },
    });
    expect(facts.closing).toMatchObject({
      status: 'KNOWN',
      facts: {
        summary: { caseExists: false },
        unresolvedRequests: expect.arrayContaining([
          expect.objectContaining({ kind: 'RESULT_ELIGIBILITY_REVIEW' }),
        ]),
      },
    });
  });

  it('releases only the exact cause, preserves the snapshot and unrelated reconfirmation, and advances review freshness alone', async () => {
    const { season, summaryCaseId } = await build({ withSummary: true });
    const before = await readSources(season.seasonId);
    await f.database.client.seasonSummaryCase.update({
      where: { id: summaryCaseId! },
      data: { needsReconfirmation: true },
    });
    await correct(season.clubs[0].playerId);
    await correct(season.clubs[1].playerId);
    const officer = await f.authenticate(f.staff.registrationOfficerA);
    const list = (
      await f
        .apiRequest(officer, 'get', `/seasons/${season.seasonId}/result-eligibility-reviews`)
        .expect(200)
    ).body.data.items;
    expect(list).toHaveLength(2);
    const first = await resolve(season.seasonId, list[0].id);
    expect(first.impacts.status).toBe('KNOWN');
    if (first.impacts.status !== 'KNOWN') throw new Error('Genuine source unavailable');
    expect(first.impacts.facts.causes.filter((c) => c.unresolved)).toHaveLength(1);
    expect(first.impacts.facts.holds.filter((h) => !h.released)).toHaveLength(1);
    expect(first.impacts.facts.holds).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ reviewCaseId: list[0].id, released: true }),
        expect.objectContaining({ reviewCaseId: list[1].id, released: false }),
      ]),
    );
    expect(first.summary).toMatchObject({
      facts: { needsEligibilityReview: true, currentStatisticsRevision: '1' },
    });
    const last = await resolve(season.seasonId, list[1].id);
    expect(last.impacts).toMatchObject({ status: 'KNOWN', facts: { reviewRevision: '6' } });
    if (
      last.impacts.status !== 'KNOWN' ||
      last.summary.status !== 'KNOWN' ||
      before.summary.status !== 'KNOWN'
    )
      throw new Error('Genuine source unavailable');
    expect(last.impacts.facts.causes.every((c) => !c.unresolved)).toBe(true);
    expect(last.impacts.facts.holds.every((h) => h.released)).toBe(true);
    expect(last.summary.facts).toMatchObject({
      needsEligibilityReview: false,
      needsReconfirmation: true,
      currentStatisticsRevision: '1',
    });
    expect(last.summary.facts.sourceSnapshot).toEqual(before.summary.facts.sourceSnapshot);
    expect(last.summary.basis.sourceRevision).not.toBe(before.summary.basis.sourceRevision);
  });

  it('discovers Closed-season causes without reopening and requires Open before a fresh review', async () => {
    const { season } = await build({ closed: true });
    await correct(season.clubs[0].playerId);
    const officer = await f.authenticate(f.staff.registrationOfficerA);
    const list = (
      await f
        .apiRequest(officer, 'get', `/seasons/${season.seasonId}/result-eligibility-reviews`)
        .expect(200)
    ).body.data.items;
    const path = `/result-eligibility-reviews/${list[0].id}`;
    const detail = (await f.apiRequest(officer, 'get', path).expect(200)).body.data;
    expect(detail.allowedActions).toEqual([]);
    await f
      .apiRequest(
        officer,
        'post',
        `${path}/versions`,
        {
          expectedCaseRevision: detail.revision,
          assessedReportVersionId: detail.assessedReportVersionId,
          proposedDisposition: 'VERIFIED_NO_IMPACT',
          evidence: 'Valid evidence',
          rationale: 'Valid independent finding',
        },
        randomUUID(),
      )
      .expect(409);
    // External lifecycle event supplied by the test fixture; this does not implement UC22.
    await f.database.client.season.update({
      where: { id: season.seasonId },
      data: { state: 'OPEN' },
    });
    const resolved = await resolve(season.seasonId, list[0].id);
    expect(resolved.impacts).toMatchObject({
      facts: { causes: [expect.objectContaining({ unresolved: false })] },
    });
    expect(resolved.summary).toMatchObject({
      facts: { caseExists: false, currentStatisticsRevision: '1' },
    });
  });

  it('equal sporting totals on official V1→V2 cannot clear UC19_REQUIRED or restore the old summary basis', async () => {
    const { season, report } = await build({ withSummary: true });
    const before = await readSources(season.seasonId);
    await correct(season.clubs[0].playerId);
    const officer = await f.authenticate(f.staff.registrationOfficerA);
    const cause = (
      await f
        .apiRequest(officer, 'get', `/seasons/${season.seasonId}/result-eligibility-reviews`)
        .expect(200)
    ).body.data.items[0];
    const review = await submitEligibilityReviewHttp(f, cause.id, 'UC19_REQUIRED');
    await f
      .apiRequest(review.manager, 'post', `${review.path}/decide`, review.intent, randomUUID())
      .expect(200);
    const successorId = await replaceOfficialReferenceHttp(
      f,
      season.seasonId,
      report.matchId,
      report.versionId,
    );
    const afterCorrection = await readSources(season.seasonId);
    expect(afterCorrection.impacts).toMatchObject({
      facts: {
        causes: [
          expect.objectContaining({
            affectedReportVersionId: report.versionId,
            disposition: 'UC19_REQUIRED',
            unresolved: true,
          }),
        ],
      },
    });
    const detail = (
      await f.apiRequest(officer, 'get', `/result-eligibility-reviews/${cause.id}`).expect(200)
    ).body.data;
    expect(detail).toMatchObject({
      affectedReportVersionId: report.versionId,
      originalReportVersionNumber: 1,
      assessedReportVersionId: successorId,
      assessedReportVersionNumber: 2,
      holdState: 'OPEN',
    });
    const resolved = await resolve(season.seasonId, cause.id);
    expect(resolved.summary).toMatchObject({
      facts: {
        needsEligibilityReview: false,
        needsReconfirmation: true,
        currentStatisticsRevision: '2',
      },
    });
    if (resolved.summary.status !== 'KNOWN' || before.summary.status !== 'KNOWN')
      throw new Error('Summary unavailable');
    expect(resolved.summary.facts.sourceSnapshot).toEqual(before.summary.facts.sourceSnapshot);
  }, 60000); // Full V1→V2 + two independent review workflows; lock waits retain their own bounds.

  it('invalidates a submitted ready token after opening and resolving a cause without changing statistics', async () => {
    const { season } = await build({ withSummary: true });
    const actual = await createSeasonDependenciesService(f.database);
    // GUARD_SIMULATION: test-only later-owner adapter; never registers production UC22.
    // This checks token binding, not real season completion or PHASE 7 acceptance.
    const adapter: SeasonDependenciesPort = {
      discover: (kind, db, request) =>
        kind === 'seasonClosingReadiness'
          ? actual.discover('seasonSummary', db, { seasonId: request.seasonId })
          : actual.discover(kind, db, request),
      async read<K extends DependencyKind>(
        kind: K,
        context: Parameters<SeasonDependenciesPort['read']>[1],
        request: DependencyRequestMap[K],
      ): Promise<DependencyResult<K>> {
        if (kind !== 'seasonClosingReadiness') return actual.read(kind, context, request);
        const summary = await actual.read('seasonSummary', context, { seasonId: request.seasonId });
        if (summary.status !== 'KNOWN') throw new Error('Fixture summary unavailable');
        return {
          status: 'KNOWN',
          facts: {
            summary: summary.facts,
            unresolvedRequests: [],
            waitingEffects: [],
            playingIntervals: [],
            unresolvedFuturePlans: [],
          },
          basis: { ...summary.basis, sourceRevision: 'FIXTURE_UNCHANGED_LATER_OWNER' },
          locks: [],
        } as unknown as DependencyResult<K>;
      },
    };
    const lifecycle = new SeasonLifecycleService(
      f.app.get(HttpBusinessExecutionAdapter),
      adapter,
      f.app.get(AuditWriterService),
    );
    const actor = await f.authenticate(f.staff.seasonManagerA);
    const requestFor = (tokens: typeof actor): Request => {
      const key = randomUUID();
      return {
        method: 'POST',
        headers: { cookie: `${SESSION_COOKIE}=${tokens.token}` },
        get: (name: string) =>
          (
            ({
              origin: process.env.AUTH_ORIGIN,
              'x-csrf-token': tokens.csrfToken,
              'idempotency-key': key,
            }) as Record<string, string | undefined>
          )[name.toLowerCase()],
      } as unknown as Request;
    };
    const created = await lifecycle.create(requestFor(actor), season.seasonId, {
      action: 'CLOSE',
      reason: 'Fixture later-owner ready token',
    });
    if (!created) throw new Error('Missing lifecycle draft');
    const submitted = await lifecycle.transition(requestFor(actor), created.id, 'submit', {
      expectedRevision: created.revision,
      submittedVersionId: created.relatedId,
      reason: 'Exact ready fixture basis',
    });
    expect(submitted).toBeDefined();
    await correct(season.clubs[0].playerId);
    const officer = await f.authenticate(f.staff.registrationOfficerA);
    const cause = (
      await f
        .apiRequest(officer, 'get', `/seasons/${season.seasonId}/result-eligibility-reviews`)
        .expect(200)
    ).body.data.items[0];
    await resolve(season.seasonId, cause.id);
    await f.database.client.seasonRoleAssignment.createMany({
      data: [
        {
          accountId: f.staff.seasonManagerB,
          seasonId: season.seasonId,
          roleCode: 'SEASON_MANAGER',
          grantedBy: f.staff.admin,
          grantedAt: await f.database.now(),
        },
      ],
      skipDuplicates: true,
    });
    const independent = await f.authenticate(f.staff.seasonManagerB);
    await expect(
      lifecycle.transition(requestFor(independent), created.id, 'approve', {
        expectedRevision: submitted!.revision,
        submittedVersionId: created.relatedId,
        reason: 'Old token must not close',
      }),
    ).rejects.toMatchObject({ code: 'BASIS_CHANGED' });
    const facts = await readSources(season.seasonId);
    expect(facts.summary).toMatchObject({
      facts: {
        currentStatisticsRevision: '1',
        needsEligibilityReview: false,
        needsReconfirmation: false,
      },
    });
    expect(facts.closing).toMatchObject({
      status: 'KNOWN',
      facts: {
        summary: { currentStatisticsRevision: '1', needsEligibilityReview: false },
        unresolvedRequests: [{ id: created.id, kind: 'LIFECYCLE' }],
      },
    });
  });
});
