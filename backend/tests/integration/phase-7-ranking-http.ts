import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../../src/app.module';
import { DatabaseService } from '../../src/platform/database.service';
import { SafeErrorFilter } from '../../src/platform/error.filter';
import { ResponseEnvelopeInterceptor } from '../../src/platform/response-envelope.interceptor';
import { SESSION_COOKIE } from '../../src/identity-access/csrf.service';
import { SecurityPrimitivesService } from '../../src/identity-access/security-primitives.service';
import { seedReports } from './phase-7-suite';

type Seed = Awaited<ReturnType<typeof seedReports>>;
type Actor = 'manager' | 'reviewer' | 'other' | 'officer';
export type Proposal = { caseId: string; versionId: string; revision: string };
type Scope = { clubIds: string[]; positions: number[]; stakes: string[] };
type Opportunity = {
  scope: Scope;
  sourceKey: string;
  caseId?: string;
  revision?: string;
  predecessorVersionId?: string;
  priorDecisionVersionId?: string;
  correctionVersionId?: string;
};
export const reason = 'Đối chiếu lại biên bản gốc';
export const fresh = {
  playedOn: '2026-12-20',
  playoffSummary: 'Kết quả trận phân hạng',
  originalReference: 'BB-PLAYOFF-1',
  evidenceMode: 'FRESH',
};
export function rankingHttp() {
  let seed: Seed;
  let app: INestApplication,
    db: DatabaseService,
    season: Seed['seasons'][number],
    base: string,
    root: string;
  const sessions = new Map<Actor, Record<string, string>>();
  const now = new Date('2026-12-29T00:00:00Z');
  const origin = process.env.AUTH_ORIGIN;
  beforeAll(async () => {
    process.env.AUTH_ORIGIN = 'https://localhost:8443';
    db = new DatabaseService(process.env.TEST_DATABASE_URL!, { now: async () => now });
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DatabaseService)
      .useValue(db)
      .compile();
    app = module.createNestApplication();
    app.useGlobalFilters(new SafeErrorFilter());
    app.useGlobalInterceptors(new ResponseEnvelopeInterceptor());
    await app.init();
  }, 120000);
  afterAll(async () => {
    await app?.close();
    await db?.close();
    if (origin === undefined) delete process.env.AUTH_ORIGIN;
    else process.env.AUTH_ORIGIN = origin;
  });
  beforeEach(async () => {
    seed = await seedReports('integration', ['empty', 'ranking'], 4);
    season = seed.seasons[1];
    base = '/seasons/' + season.seasonId;
    root = base + '/ranking-resolutions';
    const security = new SecurityPrimitivesService();
    for (const actor of ['manager', 'reviewer', 'other', 'officer'] as const) {
      const accountId = seed.accounts[actor];
      const { token, tokenHash, csrfToken } = security.createSessionTokens();
      const account = await db.client.account.findUniqueOrThrow({ where: { id: accountId } });
      await db.client.session.create({
        data: {
          accountId,
          tokenHash,
          csrfToken,
          accountAuthRevision: account.authRevision,
          createdAt: now,
          lastActivityAt: now,
          absoluteExpiresAt: security.sessionExpiry(now),
        },
      });
      sessions.set(actor, {
        Cookie: SESSION_COOKIE + '=' + token,
        Origin: 'https://localhost:8443',
        'X-CSRF-Token': csrfToken,
      });
    }
  }, 120000);
  function send(
    path: string,
    body: object,
    actor: Actor = 'manager',
    key: string = randomUUID(),
    method: 'post' | 'patch' = 'post',
  ) {
    const client = request(app.getHttpServer());
    return client[method]('/api/v1' + path)
      .set(sessions.get(actor)!)
      .set('Idempotency-Key', key)
      .send(body);
  }
  async function get(path: string, actor: Actor = 'manager') {
    const r = await request(app.getHttpServer())
      .get('/api/v1' + path)
      .set(path.startsWith('/public/') ? {} : sessions.get(actor)!)
      .expect(200);
    return r.body.data;
  }
  const list = () => get(root);
  async function opportunity(kind = 'ORDER', index = 0): Promise<Opportunity> {
    const items = (await list()).items.filter(
      (x: { kind: string; sourceKey?: string }) => x.kind === kind && x.sourceKey,
    );
    expect(items[index]?.sourceKey).toMatch(/^[a-f0-9]{64}$/);
    return items[index];
  }
  function creation(o: Opportunity, kind = 'ORDER') {
    const { scope, sourceKey, caseId, revision, predecessorVersionId } = o;
    return {
      scope,
      sourceKey,
      kind,
      ...(caseId && { caseId, expectedRevision: revision, predecessorVersionId, reason }),
      ...(kind === 'ORDER'
        ? { ...fresh, orderedClubIds: scope.clubIds }
        : {
            reason,
            priorDecisionVersionId: o.priorDecisionVersionId,
            correctionVersionId: o.correctionVersionId,
          }),
    };
  }
  const create = (body: object) => send(root, body);
  async function draft(kind = 'ORDER', index = 0): Promise<Proposal> {
    return (await create(creation(await opportunity(kind, index), kind)).expect(201)).body.data;
  }
  const detail = (p: Proposal, actor: Actor = 'manager') =>
    get(root + '/' + p.caseId + '?versionId=' + p.versionId, actor);
  const path = (p: Proposal) => root + '/' + p.caseId + '/versions/' + p.versionId;
  async function review(p: Proposal, action: string, actor: Actor) {
    const v = await detail(p, actor);
    const sourceKey = v.allowedActions.find(
      (a: { action: string }) => a.action === action,
    )?.sourceKey;
    return {
      expectedRevision: v.revision,
      sourceKey,
      ...(['return', 'withdraw'].includes(action) && { reason }),
    };
  }
  async function act(
    p: Proposal,
    action: string,
    actor: Actor = action === 'submit' || action === 'withdraw' ? 'manager' : 'reviewer',
  ) {
    await send(path(p) + '/' + action, await review(p, action, actor), actor).expect(200);
  }
  async function approve(p: Proposal) {
    await act(p, 'submit');
    await act(p, 'approve');
    return p;
  }
  // The four-club fixture has twelve 1–0 home wins. A second goal
  // separates the two participants. Changing only the scorer preserves ranks.
  async function correction(index: number, score: number, scorerOnly = false) {
    const match = season.matches[index];
    const matchPath = '/matches/' + match.matchId;
    const summary = await get(matchPath + '/report');
    const baseOfficialReportVersionId = summary.officialVersionId;
    const id = (
      await send(matchPath + '/result-corrections', {
        expectedMatchRevision: summary.match.revision,
        expectedCaseRevision: summary.reportCase.revision,
        baseOfficialReportVersionId,
        correctionReason: reason,
      }).expect(201)
    ).body.data.id;
    const url = '/result-corrections/' + id;
    const draft = await get(url);
    const player = draft.appearances.find(
      (a: { clubId: string; playerId: string }) =>
        a.clubId === match.home.clubId &&
        (!scorerOnly || a.playerId !== draft.goals[0].appearancePlayerId),
    );
    expect(player).toBeDefined();
    const goals = Array.from({ length: score }, (_, i) => ({
      appearancePlayerId: player.playerId,
      goalTypeId: season.goalType,
      mainMinute: 30 + i,
      addedMinute: 0,
    }));
    await send(
      url,
      {
        expectedRevision: draft.revision,
        expectedCaseRevision: draft.expectedCaseRevision,
        content: { enteredHomeScore: score, enteredAwayScore: 0, goals },
      },
      'manager',
      randomUUID(),
      'patch',
    ).expect(200);
    const saved = await get(url);
    const validation = (
      await send(url + '/validate', { expectedRevision: saved.revision }).expect(200)
    ).body.data;
    expect(validation.blockingCount).toBe(0);
    const revisions = (v: typeof saved) => ({
      expectedRevision: v.revision,
      expectedCaseRevision: v.expectedCaseRevision,
      expectedMatchRevision: v.expectedMatchRevision,
      baseOfficialReportVersionId,
    });
    await send(url + '/submit', {
      ...revisions(saved),
      reviewedContentDigest: validation.contentDigest,
      reviewedBasisDigest: validation.basisDigest,
    }).expect(200);
    const pending = await get(url, 'reviewer');
    return {
      id,
      approve: () =>
        send(
          url + '/approve',
          {
            ...revisions(pending),
            submittedVersionId: id,
            reviewedContentDigest: pending.contentDigest,
            reviewedBasisDigest: pending.currentBasisDigest,
          },
          'reviewer',
        ),
      withdraw: () =>
        send(url + '/withdraw', {
          expectedRevision: pending.revision,
          expectedCaseRevision: pending.expectedCaseRevision,
          submittedVersionId: id,
          reason,
        }),
    };
  }
  async function correct(index: number, score: number, scorerOnly = false) {
    const change = await correction(index, score, scorerOnly);
    await change.approve().expect(200);
    return change.id;
  }
  return {
    correction,
    readRequest: (path: string, actor?: Actor) =>
      request(app.getHttpServer())
        .get('/api/v1' + path)
        .set(actor ? sessions.get(actor)! : {}),
    async removeStatistics() {
      await db.client.clubSeasonStats.deleteMany({ where: { seasonId: season.seasonId } });
    },
    correct,
    get,
    send,
    list,
    opportunity,
    creation,
    create,
    draft,
    path,
    detail,
    review,
    act,
    approve,
    async delegateCorrection() {
      const { officer: recipientId, manager, reviewer } = seed.accounts;
      const { seasonId } = season;
      const grant = {
        recipientId,
        actionCode: 'PREPARE_OFFICIAL_RESULT_CORRECTION',
        startsAt: new Date(now.getTime() - 60000),
        endsAt: new Date(now.getTime() + 3600000),
      };
      const parent = await db.client.delegationCase.create({
        data: { seasonId, recipientId, proposerId: manager },
      });
      const version = await db.client.delegationVersion.create({
        data: {
          ...grant,
          caseId: parent.id,
          versionNumber: 1,
          state: 'GRANTED',
          reason,
          startMode: 'SCHEDULED',
          preparedBy: manager,
          submittedAt: grant.startsAt,
          decidedBy: reviewer,
          decidedAt: grant.startsAt,
        },
      });
      await db.client.delegationGrant.create({
        data: {
          ...grant,
          approvedVersionId: version.id,
          seasonId,
          grantedBy: reviewer,
          grantedAt: grant.startsAt,
        },
      });
    },
    async recordEditor(p: Proposal) {
      await db.client.rankingResolutionVersionEditor.create({
        data: { versionId: p.versionId, accountId: seed.accounts.other },
      });
    },
    // External cancellation is a fixture fact, not a new UC22 command.
    async cancelEvidence(p: Proposal) {
      await db.client.rankingEvidenceCancellation.create({
        data: {
          versionId: p.versionId,
          actorId: seed.accounts.other,
          reason: 'Biên bản gốc bị hủy',
        },
      });
    },
    get seed() {
      return seed;
    },
    get base() {
      return base;
    },
    get root() {
      return root;
    },
  };
}
