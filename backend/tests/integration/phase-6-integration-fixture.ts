import { SESSION_COOKIE } from '../../src/identity-access/csrf.service';
import { SecurityPrimitivesService } from '../../src/identity-access/security-primitives.service';
import request from 'supertest';
import { Test } from '@nestjs/testing';
import { AppModule } from '../../src/app.module';

import { SafeErrorFilter } from '../../src/platform/error.filter';
import { ResponseEnvelopeInterceptor } from '../../src/platform/response-envelope.interceptor';

import { randomUUID } from 'node:crypto';
import { rmdir, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { DatabaseService } from '../../src/platform/database.service';
import { resetPhase1Fixtures } from '../fixtures/phase-1-fixtures';
import {
  CommittedLookupSeedError,
  prepareLookup,
  type LookupSeed,
} from '../fixtures/phase-6-lookup';

const url = process.env.TEST_DATABASE_URL!;
const dedicated = new URL(url).pathname.startsWith('/whistle_test_phase6_integration');
if (process.env.REQUIRE_PHASE6_INTEGRATION === 'true' && !dedicated)
  throw new Error('PHASE 6 integration requires a dedicated lookup database.');
export const lookupSuite = dedicated ? describe : describe.skip;
export function useLookupFixture() {
  let committed: LookupSeed | undefined;
  let db: DatabaseService;
  let fixture: ReturnType<typeof prepareLookup>;
  beforeEach(async () => {
    committed = undefined;
    fixture = prepareLookup({
      NODE_ENV: process.env.NODE_ENV,
      TEST_DATABASE_URL: url,
      DATABASE_URL: process.env.DATABASE_URL,
      PHASE6_MEDIA_ROOT:
        '.verification/phase-6/media-integration-' + randomUUID().replaceAll('-', ''),
    });
    await resetPhase1Fixtures(url, 'RESET_ISOLATED_TEST_DATABASE');
    db = new DatabaseService(url, fixture.clock);
  });
  async function seed(options?: Parameters<typeof fixture.seed>[0]) {
    try {
      committed = await fixture.seed(options);
      return committed;
    } catch (error) {
      if (error instanceof CommittedLookupSeedError) committed = error.run;
      throw error;
    }
  }
  afterEach(async () => {
    await db?.close();
    const run = committed;
    if (run) {
      await resetPhase1Fixtures(url, 'RESET_ISOLATED_TEST_DATABASE');
      await Promise.all(
        fixture.manifest.facts.media
          .filter((a) => !a.deleted)
          .map((a) => unlink(join(run.root, a.id + '.webp'))),
      );
      await rmdir(run.root);
    }
  });

  return {
    seed,
    get clock() {
      return fixture.clock;
    },
    get committed() {
      return committed;
    },
    get db() {
      return db;
    },
    get mediaBytes() {
      return fixture.mediaBytes;
    },
    get manifest() {
      return fixture.manifest;
    },
  };
}

export function useMatchHttp() {
  const fixture = useLookupFixture();
  let app: import('@nestjs/common').INestApplication;
  beforeEach(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DatabaseService)
      .useValue(fixture.db)
      .compile();
    app = module.createNestApplication();
    app.useGlobalFilters(new SafeErrorFilter());
    app.useGlobalInterceptors(new ResponseEnvelopeInterceptor());
    await app.init();
  });
  afterEach(async () => {
    await app?.close();
  });
  const get = (suffix = '') => request(app.getHttpServer()).get('/api/v1/public' + suffix);
  return { fixture, get };
}
export async function snapshotLookup(
  db: import('../../src/generated/prisma/client').Prisma.TransactionClient,
) {
  const orderBy = { id: 'asc' } as const;
  return {
    clubs: await db.club.findMany({ orderBy }),
    stadiums: await db.stadium.findMany({ orderBy }),
    applications: await db.clubApplication.findMany({ orderBy }),
    applicationVersions: await db.clubApplicationVersion.findMany({ orderBy }),
    players: await db.player.findMany({ orderBy }),
    registrations: await db.playerRegistration.findMany({ orderBy }),
    registrationVersions: await db.registrationVersion.findMany({ orderBy }),
    media: await db.mediaAsset.findMany({ orderBy }),
    clubStats: await db.clubSeasonStats.findMany({
      orderBy: [{ seasonId: 'asc' }, { clubId: 'asc' }],
    }),
    playerStats: await db.playerSeasonStats.findMany({
      orderBy: [{ seasonId: 'asc' }, { playerId: 'asc' }],
    }),
    rounds: await db.round.findMany({ orderBy }),
    matches: await db.match.findMany({ orderBy }),
    sessions: await db.session.findMany({ orderBy }),
    receipts: await db.commandReceipt.findMany({ orderBy }),
    audits: await db.auditRecord.findMany({ orderBy }),
    revisions: await db.matchScheduleRevision.findMany({ orderBy }),
    reports: await db.matchReportVersion.findMany({ orderBy }),
    seasons: await db.season.findMany({ orderBy }),
    changes: await db.scheduleChangeVersion.findMany({ orderBy }),
    proposals: await db.scheduleChangeItem.findMany({ orderBy }),
  };
}

export async function viewerCookie(
  fixture: ReturnType<typeof useLookupFixture>,
  seasonId?: string,
) {
  const security = new SecurityPrimitivesService();
  const tokens = security.createSessionTokens();
  const createdAt = await fixture.clock.now();
  const account = await fixture.db.client.account.update({
    where: { username: 'synthetic1' },
    data: { mustChangePassword: false, passwordChangedAt: createdAt },
  });
  if (seasonId) {
    const manager = await fixture.db.client.account.findUniqueOrThrow({
      where: { username: 'synthetic2' },
    });
    await fixture.db.client.seasonRoleAssignment.create({
      data: {
        accountId: account.id,
        seasonId,
        roleCode: 'SEASON_MANAGER',
        grantedBy: manager.id,
        grantedAt: createdAt,
      },
    });
  }
  await fixture.db.client.session.create({
    data: {
      id: randomUUID(),
      accountId: account.id,
      tokenHash: tokens.tokenHash,
      csrfToken: tokens.csrfToken,
      accountAuthRevision: account.authRevision,
      createdAt,
      lastActivityAt: createdAt,
      absoluteExpiresAt: security.sessionExpiry(createdAt),
    },
  });
  return SESSION_COOKIE + '=' + tokens.token;
}
