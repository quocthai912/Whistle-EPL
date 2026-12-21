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
export const lookupSuite = new URL(url).pathname.startsWith('/whistle_test_phase6_integration')
  ? describe
  : describe.skip;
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
  async function seed() {
    try {
      committed = await fixture.seed();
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
