import {
  createPhase5SchemaSeason,
  confirmPhase5Report,
  phase5ReportFixtures,
} from '../fixtures/phase-5-schema';
import { randomUUID } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { setTimeout, clearTimeout } from 'node:timers';
import { createServer, connect, type Socket, type AddressInfo } from 'node:net';
import { spawn } from 'node:child_process';
import { Pool, type PoolClient } from 'pg';
import { DatabaseService } from '../../src/platform/database.service';
import {
  PostgresRelationCatalog,
  SeasonDependenciesService,
} from '../../src/season-regulations/season-dependencies.service';
import { selectPhase5TestProfile } from '../fixtures/phase-5-results';
import { assertIsolatedTarget } from '../fixtures/isolated-target.guard';

/** T004 is a RED authoring task. T005–T010 supply the missing schema/capabilities.
 * SQL is the agreed interface here; these fixtures do not prove business workflows.
 * Run against a guarded PHASE 5 integration profile with CREATE DATABASE permission.
 */
describe('PHASE 5 additive Results schema contracts (T004)', () => {
  // CI's generic isolated database is a control connection only. All test SQL
  // runs in the separately admitted PHASE 5 database created below.
  const databaseUrl = assertIsolatedTarget(process.env.TEST_DATABASE_URL ?? '');
  const target = new URL(databaseUrl);
  const databaseName = `whistle_test_phase5_integration_schema_${randomUUID().replaceAll('-', '').slice(0, 16)}`;
  target.pathname = `/${databaseName}`;
  // Admit the derived target too, before opening either connection.
  const isolatedUrl = selectPhase5TestProfile('integration', {
    ...process.env,
    TEST_DATABASE_URL: target.href,
  }).databaseUrl;
  const creatorApplication = `p5_schema_${databaseName.slice(-16)}`;
  // DROP DATABASE can wait for a PostgreSQL checkpoint, including in the
  // lost-response path. Give DDL the same budget as normal schema teardown.
  const ddlTimeouts = {
    statement_timeout: 45000,
    query_timeout: 50000,
  };
  const control = new Pool({
    connectionString: databaseUrl,
    application_name: creatorApplication,
    connectionTimeoutMillis: 5000,
    ...ddlTimeouts,
  });
  let pool: Pool;
  let db: PoolClient;
  let database: DatabaseService;
  let created = false;
  let uncertainCreation = false;
  let setupPromise: Promise<void> | undefined;
  let setupExpired = false;
  let cancelSetup: Promise<unknown> | undefined;
  const actor = randomUUID();
  const decider = randomUUID();
  let a: Awaited<ReturnType<typeof scheduledSeason>>;
  let b: Awaited<ReturnType<typeof scheduledSeason>>;

  beforeAll(() => {
    const deadline = setTimeout(() => {
      setupExpired = true;
      const pid = (db as (PoolClient & { processID?: number }) | undefined)?.processID;
      if (pid) cancelSetup = control.query('SELECT pg_terminate_backend($1)', [pid]);
      void cancelSetup?.catch(() => undefined);
    }, 55000);
    deadline.unref();
    setupPromise = (async () => {
      try {
        await control.query(`CREATE DATABASE "${databaseName}"`);
      } catch (error) {
        // A definite duplicate-name rejection proves no ownership. A lost
        // response can follow a committed CREATE and needs independent evidence.
        const code = (error as { code?: string }).code;
        uncertainCreation =
          !code ||
          code.startsWith('08') ||
          ['ECONNRESET', 'ETIMEDOUT', 'EPIPE', '57P01', '57P02', '57P03'].includes(code);
        throw error;
      }
      created = true;
      if (setupExpired) throw new Error('PHASE 5 schema setup deadline exceeded');
      pool = new Pool({
        connectionString: isolatedUrl,
        connectionTimeoutMillis: 5000,
        statement_timeout: 45000,
        query_timeout: 50000,
      });
      db = await pool.connect();
      if (setupExpired) throw new Error('PHASE 5 schema setup deadline exceeded');
      const migrations = readdirSync(resolve('prisma/migrations'))
        .filter((name) => /^\d/.test(name))
        .sort();
      // Exercise the actual public-schema SQL, including restore search_path guards.
      // Populated PHASE 4 data exists BEFORE the additive PHASE 5 migrations run.
      for (const name of migrations.filter((name) => name < '202612100001'))
        await db.query(readFileSync(resolve('prisma/migrations', name, 'migration.sql'), 'utf8'));
      await db.query(
        `INSERT INTO account(id,personnel_code,full_name,username,password_hash,must_change_password)
       VALUES($1,'P5_SCHEMA','Schema fixture actor','p5.schema',
       '$argon2id$v=19$m=19456,t=2,p=1$fixture$fixture',true)`,
        [actor],
      );
      await db.query(
        `INSERT INTO account(id,personnel_code,full_name,username,password_hash,must_change_password)
       VALUES($1,'P5_DECIDER','Independent fixture actor','p5.decider',
       '$argon2id$v=19$m=19456,t=2,p=1$fixture$fixture',true)`,
        [decider],
      );
      a = await scheduledSeason('A');
      b = await scheduledSeason('B');
      const legacy = await scheduledSeason('LEGACY');
      const ids = legacy.matches.slice(0, 2).map((m) => m.matchId);
      await db.query(
        "UPDATE match SET state=CASE WHEN id=$1 THEN 'IN_PROGRESS' ELSE 'ENDED' END WHERE id=ANY($2::uuid[])",
        [ids[0], ids],
      );
      for (const name of migrations.filter((name) => name >= '202612100001')) {
        const sql = readFileSync(resolve('prisma/migrations', name, 'migration.sql'), 'utf8');
        if (name.endsWith('progression_preflight')) {
          await expect(db.query(sql)).rejects.toThrow('requires recorded actual times');
          await db.query(
            'CREATE TEMP TABLE progression_evidence(match_id uuid PRIMARY KEY,kickoff timestamptz NOT NULL,ended timestamptz,reference text NOT NULL)',
          );
          const reconcile = readFileSync(
            resolve('scripts/reconcile-phase4-progression.sql'),
            'utf8',
          );
          await expect(db.query(reconcile)).rejects.toThrow(
            'Incomplete or inconsistent recorded progression evidence',
          );
          await db.query('ROLLBACK');
          for (const invalidKickoff of ['infinity', '2099-08-20T10:08:00Z']) {
            await db.query(
              "INSERT INTO progression_evidence VALUES ($1,$3::timestamptz,NULL,'signed kickoff'),($2,'2026-08-20 12:05Z','2026-08-20 13:57Z','signed match sheet')",
              [...ids, invalidKickoff],
            );
            await expect(db.query(reconcile)).rejects.toThrow(
              'Incomplete or inconsistent recorded progression evidence',
            );
            await db.query('ROLLBACK');
            await db.query('TRUNCATE progression_evidence');
          }
          await db.query(
            "INSERT INTO progression_evidence VALUES ($1,'2026-08-20 10:08Z',NULL,'signed kickoff'),($2,'2026-08-20 12:05Z','2026-08-20 13:57Z','signed match sheet')",
            ids,
          );
          await db.query(reconcile);
        }
        if (name.endsWith('results_ancestry_preflight')) {
          await db.query('BEGIN');
          try {
            const original = await phase5ReportFixtures(db, actor, a).draft();
            const badId = randomUUID();
            await db.query(
              `INSERT INTO match_report_version(id,season_id,case_id,match_id,version_number,prepared_by,predecessor_version_id)
              VALUES($1,$2,$3,$4,2,$5,$1)`,
              [badId, a.seasonId, original.caseId, original.matchId, actor],
            );
            await expect(db.query(sql)).rejects.toThrow(
              'Self-predecessor in match_report_version: ' + badId,
            );
          } finally {
            await db.query('ROLLBACK');
          }
        }
        await db.query(sql);
      }
      expect(
        (
          await db.query(
            'SELECT actual_kickoff=kickoff AND actual_end IS NOT DISTINCT FROM ended AS valid FROM match JOIN progression_evidence ON id=match_id',
          )
        ).rows,
      ).toEqual([{ valid: true }, { valid: true }]);
      database = new DatabaseService(isolatedUrl);
    })().finally(() => clearTimeout(deadline));
    return setupPromise;
  }, 60000);

  beforeEach(async () => {
    await db.query('BEGIN');
  });
  afterEach(async () => {
    if (db) await db.query('ROLLBACK');
  });
  afterAll(async () => {
    // A Jest hook deadline does not cancel its asynchronous setup. Wait for its
    // bounded database operations before inspecting ownership or closing pools.
    await setupPromise?.catch(() => undefined);
    const failures: unknown[] = [];
    try {
      await cancelSetup;
    } catch (error) {
      failures.push(error);
    }
    if (database)
      try {
        await database.close();
      } catch (error) {
        failures.push(error);
      }
    if (db) {
      try {
        await db.query('ROLLBACK');
      } catch (error) {
        failures.push(error);
      } finally {
        db.release(true);
      }
    }
    if (pool)
      try {
        await pool.end();
      } catch (error) {
        failures.push(error);
      }
    try {
      if (uncertainCreation) {
        const reconciliation = new Pool({
          connectionString: databaseUrl,
          connectionTimeoutMillis: 5000,
          ...ddlTimeouts,
        });
        try {
          const deadline = Date.now() + 55000;
          while (
            (
              await reconciliation.query(
                "SELECT 1 FROM pg_stat_activity WHERE application_name=$1 AND state='active' AND query=$2",
                [creatorApplication, `CREATE DATABASE "${databaseName}"`],
              )
            ).rowCount
          ) {
            if (Date.now() >= deadline)
              throw new Error('Database creation outcome remains uncertain');
            await new Promise((resolve) => setTimeout(resolve, 100));
          }
          const ownership = await reconciliation.query(
            'SELECT pg_get_userbyid(datdba)=current_user AS owned FROM pg_database WHERE datname=$1',
            [databaseName],
          );
          if (ownership.rowCount && !ownership.rows[0].owned)
            throw new Error('Schema database ownership differs');
          if (ownership.rowCount) await reconciliation.query(`DROP DATABASE "${databaseName}"`);
        } finally {
          await reconciliation.end();
        }
      }
      // Only the positively admitted database created by this suite is removed.
      if (created) await control.query(`DROP DATABASE "${databaseName}"`);
    } catch (error) {
      failures.push(error);
    } finally {
      await control.end();
    }
    if (failures.length) throw new AggregateError(failures, 'PHASE 5 schema cleanup failed');
  }, 180000);

  async function rejected(
    sql: string,
    values: unknown[],
    codes = ['23503', '23514'],
    constraint?: string,
  ) {
    await db.query('SAVEPOINT rejected_write');
    try {
      // Flush deferred scoped-pointer checks too; a missing relation/column is NOT
      // an acceptable integrity rejection and must leave this authoring test RED.
      const write = (async () => {
        await db.query(sql, values);
        await db.query('SET CONSTRAINTS ALL IMMEDIATE');
      })();
      await expect(write).rejects.toHaveProperty(
        'code',
        expect.stringMatching(`^(${codes.join('|')})$`),
      );
      if (constraint) await expect(write).rejects.toHaveProperty('constraint', constraint);
    } finally {
      await db.query('ROLLBACK TO SAVEPOINT rejected_write');
      await db.query('RELEASE SAVEPOINT rejected_write');
    }
  }

  async function scheduledSeason(label: string) {
    return createPhase5SchemaSeason(db, actor, decider, label);
  }

  async function draft(f = a, match = f.matches[0]) {
    return phase5ReportFixtures(db, actor, a).draft(f, match);
  }
  async function appearance(versionId: string, club = a.clubs[0]) {
    return phase5ReportFixtures(db, actor, a).appearance(versionId, club);
  }
  async function pending() {
    return phase5ReportFixtures(db, actor, a).pending();
  }

  it('preserves populated PHASE 4 Match identities, schedules and genuine null actual defaults (C05/C42)', async () => {
    const result = await db.query(
      `SELECT season_id,round_id,home_club_id,away_club_id,approved_draft_item_id,initial_version_id,
       current_schedule_revision_id,state,actual_kickoff,actual_end,official_report_version_id
       FROM match WHERE id=$1`,
      [a.matches[0].matchId],
    );
    expect(result.rows).toEqual([
      {
        season_id: a.seasonId,
        round_id: a.matches[0].roundId,
        home_club_id: a.clubs[0].clubId,
        away_club_id: a.clubs[1].clubId,
        approved_draft_item_id: a.matches[0].itemId,
        initial_version_id: a.scheduleId,
        current_schedule_revision_id: a.matches[0].revisionId,
        state: 'NOT_STARTED',
        actual_kickoff: null,
        actual_end: null,
        official_report_version_id: null,
      },
    ]);
  });

  it.each([
    'season_id',
    'round_id',
    'home_club_id',
    'away_club_id',
    'approved_draft_item_id',
    'initial_version_id',
  ])('retains the legacy published Match %s identity guard (FR-062)', async (column) => {
    await rejected(
      `UPDATE match SET ${column}=$1 WHERE id=$2`,
      [randomUUID(), a.matches[0].matchId],
      ['23514'],
    );
  });
  it('retains published Match and schedule history against deletion/rewriting (FR-062)', async () => {
    await rejected('DELETE FROM match WHERE id=$1', [a.matches[0].matchId], ['23514']);
    await rejected(
      'UPDATE match_schedule_revision SET scheduled_at=now() WHERE id=$1',
      [a.matches[0].revisionId],
      ['23514'],
    );
  });
  it('rejects the Phase 4 Match identity function even when its enabled trigger remains installed', async () => {
    const source = readFileSync(
      resolve('prisma/migrations/202611300002_phase4_match_changes/migration.sql'),
      'utf8',
    );
    const oldGuard = source
      .match(/CREATE FUNCTION preserve_match_identity\(\)[\s\S]*?\$\$;/)![0]
      .replace('CREATE FUNCTION', 'CREATE OR REPLACE FUNCTION');
    await database.client.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SAVEPOINT identity_probe');
      try {
        await tx.$executeRawUnsafe(oldGuard);
        expect(
          await new PostgresRelationCatalog().verify(tx, [
            'match',
            'match_report_case',
            'match_report_version',
          ]),
        ).toBe(false);
      } finally {
        await tx.$executeRawUnsafe('ROLLBACK TO SAVEPOINT identity_probe');
      }
    });
  });
  it('requires Appearance for impact facts even when there are no review causes', async () => {
    await database.client.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SAVEPOINT appearance_probe');
      try {
        await tx.$executeRawUnsafe('ALTER TABLE appearance RENAME TO unavailable_appearance');
        const { resultsDependencyModule } =
          await import('../../src/match-results/results-dependency-facts');
        const { registerDependencyModules } =
          await import('../../src/season-regulations/season-dependencies.service');
        const sources = new SeasonDependenciesService(
          registerDependencyModules([resultsDependencyModule]),
        );
        expect(
          await sources.discover('resultImpactReviews', tx, { seasonId: a.seasonId }),
        ).toMatchObject({ status: 'UNAVAILABLE' });
      } finally {
        await tx.$executeRawUnsafe('ROLLBACK TO SAVEPOINT appearance_probe');
      }
    });
  });
  it('refuses an introduced Results source without the player eligibility revision guard', async () => {
    await database.client.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SAVEPOINT eligibility_guard_probe');
      try {
        await tx.$executeRawUnsafe(
          'ALTER TABLE player DISABLE TRIGGER player_eligibility_revision',
        );
        expect(
          await new PostgresRelationCatalog().verify(tx, [
            'player',
            'result_eligibility_review_case',
          ]),
        ).toBe(false);
      } finally {
        await tx.$executeRawUnsafe('ROLLBACK TO SAVEPOINT eligibility_guard_probe');
      }
    });
  });

  it('allows incomplete Draft content with a same-case selected Draft, separate from official (C08/C10)', async () => {
    const report = await draft();
    await db.query('UPDATE match_report_case SET current_draft_version_id=$1 WHERE id=$2', [
      report.versionId,
      report.caseId,
    ]);
    expect(
      (
        await db.query(
          `SELECT v.state,v.actual_kickoff,m.official_report_version_id FROM match_report_case c
       JOIN match_report_version v ON v.id=c.current_draft_version_id JOIN match m ON m.id=c.match_id
       WHERE c.id=$1`,
          [report.caseId],
        )
      ).rows,
    ).toEqual([{ state: 'DRAFT', actual_kickoff: null, official_report_version_id: null }]);
  });
  it('rejects a report case for an existing Match in another season (C03)', async () => {
    await rejected(
      'INSERT INTO match_report_case(id,season_id,match_id) VALUES($1,$2,$3)',
      [randomUUID(), b.seasonId, a.matches[0].matchId],
      ['23503'],
    );
  });
  it('keeps one report case per Match (C08)', async () => {
    await draft();
    await rejected(
      'INSERT INTO match_report_case(id,season_id,match_id) VALUES($1,$2,$3)',
      [randomUUID(), a.seasonId, a.matches[0].matchId],
      ['23505'],
    );
  });
  it.each(['season', 'Match'] as const)(
    'rejects an existing wrong-%s version parent (C03)',
    async (scope) => {
      const report = await draft();
      await rejected(
        `INSERT INTO match_report_version(id,season_id,case_id,match_id,version_number,prepared_by)
       VALUES($1,$2,$3,$4,2,$5)`,
        [
          randomUUID(),
          scope === 'season' ? b.seasonId : a.seasonId,
          report.caseId,
          scope === 'Match' ? a.matches[1].matchId : report.matchId,
          actor,
        ],
        ['23503'],
      );
    },
  );
  it('rejects foreign Draft pointers and ancestry/baseline edits (C03/C13)', async () => {
    const first = await draft();
    const other = await draft(a, a.matches[1]);
    await rejected(
      'UPDATE match_report_case SET current_draft_version_id=$1 WHERE id=$2',
      [other.versionId, first.caseId],
      ['23503'],
    );
    await rejected('UPDATE match_report_version SET predecessor_version_id=$1 WHERE id=$2', [
      other.versionId,
      first.versionId,
    ]);
    await rejected(
      'UPDATE match_report_version SET base_official_report_version_id=$1 WHERE id=$2',
      [other.versionId, first.versionId],
    );
  });
  it('requires matching before and after correction fact keys', async () => {
    for (const [before, after, valid] of [
      [{ fullName: 'Before' }, { fullName: 'After' }, true],
      [{ fullName: 'Before' }, { fullName: 'After', birthDate: '1999-01-01' }, false],
      [{ fullName: 'Before', birthDate: '1999-01-01' }, { fullName: 'After' }, false],
    ] as const) {
      expect(
        (
          await db.query('SELECT valid_player_correction_snapshot($1::jsonb) AS valid', [
            JSON.stringify({ schemaVersion: 1, before, after }),
          ])
        ).rows[0].valid,
      ).toBe(valid);
    }
  });
  it.each(['lost response', 'duplicate rejection'] as const)(
    'reconciles database ownership after CREATE %s',
    async (outcome) => {
      let ownedName: string | undefined;
      let droppedResponse = false;
      let preparedDuplicate = false;
      const sockets = new Set<Socket>();
      const upstream = new URL(databaseUrl);
      const proxy = createServer((client) => {
        const server = connect({
          host: upstream.hostname === '[::1]' ? '::1' : upstream.hostname,
          port: Number(upstream.port),
        });
        let serverData = Buffer.alloc(0);
        let commandText = '';
        sockets.add(client);
        sockets.add(server);
        for (const socket of [client, server]) {
          socket.on('error', () => {});
          socket.on('close', () => {
            sockets.delete(socket);
          });
        }
        client.on('data', (data) => {
          commandText = (commandText + data.toString('utf8')).slice(-512);
          const name = commandText.match(
            /CREATE DATABASE "(whistle_test_phase5_integration_schema_[a-f0-9]{16})"/,
          );
          if (name && !droppedResponse) {
            commandText = '';
            ownedName = name[1];
            if (outcome === 'duplicate rejection') {
              void control.query(`CREATE DATABASE "${ownedName}"`).then(
                () => {
                  preparedDuplicate = true;
                  server.write(data);
                },
                () => {
                  client.destroy();
                  server.destroy();
                },
              );
              return;
            }
          }
          server.write(data);
        });
        server.on('data', (data) => {
          serverData = Buffer.concat([serverData, data]);
          while (serverData.length >= 5) {
            const packetLength = serverData.readInt32BE(1) + 1;
            if (packetLength < 5 || packetLength > 16 * 1024 * 1024) {
              client.destroy();
              server.destroy();
              return;
            }
            if (serverData.length < packetLength) return;
            const packet = serverData.subarray(0, packetLength);
            serverData = serverData.subarray(packetLength);
            // PostgreSQL emits CommandComplete only after CREATE DATABASE commits.
            // Lose that response, then allow independent reconciliation connections.
            if (
              outcome === 'lost response' &&
              ownedName &&
              !droppedResponse &&
              packet[0] === 67 &&
              packet.subarray(5).equals(Buffer.from('CREATE DATABASE\0'))
            ) {
              droppedResponse = true;
              client.destroy();
              server.destroy();
              return;
            }
            client.write(packet);
          }
        });
        client.on('end', () => {
          server.end();
        });
        server.on('end', () => {
          client.end();
        });
      });
      const reconcileOwnedDatabase = async () => {
        if (ownedName && /^whistle_test_phase5_integration_schema_[a-f0-9]{16}$/.test(ownedName)) {
          // Socket teardown does not establish whether the server committed CREATE.
          // Wait for this child's creator connection to disappear, then check ownership.
          const reconciliation = new Pool({
            connectionString: databaseUrl,
            connectionTimeoutMillis: 2000,
            statement_timeout: 2000,
            query_timeout: 3000,
          });
          try {
            const until = Date.now() + 15000;
            while (
              (
                await reconciliation.query(
                  'SELECT 1 FROM pg_stat_activity WHERE application_name=$1',
                  [`p5_schema_${ownedName.slice(-16)}`],
                )
              ).rowCount
            ) {
              if (Date.now() >= until)
                throw new Error(
                  'Child CREATE outcome remains uncertain; owned target retained for investigation',
                );
              await new Promise((resolve) => setTimeout(resolve, 100));
            }
            const owner = await reconciliation.query(
              'SELECT pg_get_userbyid(datdba)=current_user AS owned FROM pg_database WHERE datname=$1',
              [ownedName],
            );
            if (owner.rowCount && !owner.rows[0].owned)
              throw new Error('Child schema database ownership differs');
            // Keep the short reconciliation limits for catalog reads only.
            if (owner.rowCount) {
              await control.query(`DROP DATABASE "${ownedName}" WITH (FORCE)`);
              expect(
                (
                  await reconciliation.query('SELECT 1 FROM pg_database WHERE datname=$1', [
                    ownedName,
                  ])
                ).rowCount,
              ).toBe(0);
            }
          } finally {
            await reconciliation.end();
          }
        }
      };
      const failures: unknown[] = [];
      try {
        await new Promise<void>((resolve, reject) => {
          proxy.once('error', reject);
          proxy.listen(0, '127.0.0.1', resolve);
        });
        const target = new URL(databaseUrl);
        target.hostname = '127.0.0.1';
        target.port = String((proxy.address() as AddressInfo).port);
        const config = resolve('jest.integration.config.cjs');
        const result = await new Promise<number | null>((resolve, reject) => {
          const child = spawn(
            process.execPath,
            [
              require.resolve('jest/bin/jest'),
              '--config',
              config,
              '--runInBand',
              '--runTestsByPath',
              __filename,
              '--testNamePattern',
              'requires matching before and after correction fact keys',
            ],
            {
              cwd: process.cwd(),
              env: { ...process.env, TEST_DATABASE_URL: target.href, PGSSLMODE: 'disable' },
              stdio: 'ignore',
            },
          );
          const deadline = setTimeout(() => {
            child.kill();
            reject(new Error('CREATE response-loss probe timed out'));
          }, 120000);
          child.once('error', (error) => {
            clearTimeout(deadline);
            reject(error);
          });
          child.once('close', (code) => {
            clearTimeout(deadline);
            resolve(code);
          });
        });
        expect(droppedResponse).toBe(outcome === 'lost response');
        expect(preparedDuplicate).toBe(outcome === 'duplicate rejection');
        expect(result).toBe(1);
        expect(ownedName).toMatch(/^whistle_test_phase5_integration_schema_[a-f0-9]{16}$/);
        expect(
          (await control.query('SELECT datname FROM pg_database WHERE datname=$1', [ownedName]))
            .rows,
        ).toEqual(outcome === 'lost response' ? [] : [{ datname: ownedName }]);
      } catch (error) {
        failures.push(error);
      } finally {
        try {
          for (const socket of sockets) socket.destroy();
          await new Promise<void>((resolve) => {
            proxy.close(() => resolve());
          });
          await reconcileOwnedDatabase();
        } catch (error) {
          failures.push(error);
        }
      }
      if (failures.length) throw new AggregateError(failures, 'CREATE ownership probe failed');
    },
    // Child startup and teardown, creator exit polling, then a possible DDL cleanup.
    200000,
  );
  it('rejects a report version that names itself as predecessor at insertion', async () => {
    const report = await draft();
    const id = randomUUID();
    await rejected(
      `INSERT INTO match_report_version(id,season_id,case_id,match_id,version_number,prepared_by,predecessor_version_id)
      VALUES($1,$2,$3,$4,2,$5,$1)`,
      [id, a.seasonId, report.caseId, report.matchId, actor],
      ['23514'],
    );
  });
  it('retains private time-correction evidence with same-Match references', async () => {
    const report = await phase5ReportFixtures(db, actor, a).pending(false);
    const id = randomUUID();
    await db.query(
      "UPDATE match SET revision=3,actual_kickoff='2026-08-20T10:05:00Z',actual_end='2026-08-20T12:05:00Z' WHERE id=$1",
      [report.matchId],
    );
    const insert = `INSERT INTO match_actual_time_correction(id,match_id,report_version_id,recorded_by,recorded_at,before_match_revision,after_match_revision,before_kickoff,before_end,after_kickoff,after_end,reason,supporting_basis)
      VALUES($1,$2,$3,$4,clock_timestamp(),2,3,'2026-08-20T10:00:00Z','2026-08-20T12:00:00Z','2026-08-20T10:05:00Z','2026-08-20T12:05:00Z','Correct clock recording','Verified chronology')`;
    await db.query(insert, [id, report.matchId, report.versionId, actor]);
    await rejected(
      "UPDATE match_actual_time_correction SET supporting_basis='Replacement history' WHERE id=$1",
      [id],
      ['23514'],
    );
    await rejected('DELETE FROM match_actual_time_correction WHERE id=$1', [id], ['23514']);
    await rejected(
      insert,
      [randomUUID(), a.matches[1].matchId, report.versionId, actor],
      ['23503'],
    );
  });
  it.each([
    ['proposal', 'match'],
    ['match', 'match'],
    ['proposal', 'report'],
    ['report', 'report'],
  ] as const)(
    'serializes a raw pending proposal when %s writes first (%s facts)',
    async (first, fact) => {
      const left = await pool.connect();
      let right: PoolClient | undefined;
      let waiting: Promise<{ error?: { code?: string } }> | undefined;
      try {
        right = await pool.connect();
        const f = await createPhase5SchemaSeason(
          left,
          actor,
          decider,
          randomUUID().slice(0, 8).toUpperCase(),
        );
        const report = await phase5ReportFixtures(left, actor, f).pending(false);
        const caseId = randomUUID(),
          versionId = randomUUID();
        await left.query(
          'INSERT INTO match_progression_correction_case(id,season_id,match_id) VALUES($1,$2,$3)',
          [caseId, f.seasonId, report.matchId],
        );
        await left.query(
          `INSERT INTO match_progression_correction_version(id,season_id,case_id,match_id,version_number,prepared_by,expected_match_revision,reviewed_schedule_revision_id,before_state,proposed_state,before_kickoff,before_end,correction_reason,supporting_basis)
        SELECT $1,season_id,$2,id,1,$3,revision,current_schedule_revision_id,state,'NOT_STARTED',actual_kickoff,actual_end,'Correct false progression','Verified chronology' FROM match WHERE id=$4`,
          [versionId, caseId, actor, report.matchId],
        );
        const proposal =
          "UPDATE match_progression_correction_version SET state='PENDING',submitted_at=clock_timestamp() WHERE id=$1";
        const match =
          fact === 'match'
            ? "UPDATE match SET actual_end=actual_end+interval '1 minute' WHERE id=$1"
            : "UPDATE match_report_version SET state='PENDING',submitted_at=clock_timestamp() WHERE id=$1";
        const editId = fact === 'match' ? report.matchId : report.versionId;
        const rightPid = (await right.query('SELECT pg_backend_pid() AS id')).rows[0].id;
        await left.query('BEGIN');
        await right.query('BEGIN');
        await left.query(first === 'proposal' ? proposal : match, [
          first === 'proposal' ? versionId : editId,
        ]);
        waiting = right
          .query(first === 'proposal' ? match : proposal, [
            first === 'proposal' ? editId : versionId,
          ])
          .then(
            () => ({}),
            (error: { code?: string }) => ({ error }),
          );
        let blocked = false;
        for (let attempt = 0; attempt < 40; attempt++) {
          blocked = (
            await db.query('SELECT cardinality(pg_blocking_pids($1))>0 AS blocked', [rightPid])
          ).rows[0].blocked;
          if (blocked) break;
          await new Promise((resolve) => setTimeout(resolve, 25));
        }
        expect(blocked).toBe(true);
        await left.query('COMMIT');
        expect(await waiting).toMatchObject({ error: { code: '23514' } });
      } finally {
        try {
          await left.query('ROLLBACK');
        } finally {
          left.release(true);
          try {
            await waiting;
            if (right) await right.query('ROLLBACK');
          } finally {
            right?.release(true);
          }
        }
      }
    },
  );
  it('rejects nonconfirmed own and foreign reports as current official (C12)', async () => {
    const own = await draft();
    const other = await draft(a, a.matches[1]);
    await rejected('UPDATE match SET official_report_version_id=$1 WHERE id=$2', [
      own.versionId,
      own.matchId,
    ]);
    await rejected('UPDATE match SET official_report_version_id=$1 WHERE id=$2', [
      other.versionId,
      own.matchId,
    ]);
  });
  it('keeps an official Match ended even when its pointer is unchanged (C05/C12)', async () => {
    const report = await pending();
    await confirmPhase5Report(db, report.versionId, decider);
    await db.query('UPDATE match SET official_report_version_id=$1 WHERE id=$2', [
      report.versionId,
      report.matchId,
    ]);
    await rejected(
      "UPDATE match SET state='NOT_STARTED',actual_kickoff=NULL,actual_end=NULL WHERE id=$1",
      [report.matchId],
      ['23514'],
    );
  });
  it('requires a retained schedule basis before submission (C14)', async () => {
    const report = await phase5ReportFixtures(db, actor, a).pending(false);
    await db.query('DELETE FROM match_report_schedule_basis WHERE report_version_id=$1', [
      report.versionId,
    ]);
    await rejected(
      "UPDATE match_report_version SET state='PENDING',submitted_at=clock_timestamp() WHERE id=$1",
      [report.versionId],
      ['23514'],
    );
  });
  it('advances official results only through a correction of the outgoing version', async () => {
    const first = await pending();
    await confirmPhase5Report(db, first.versionId, decider);
    await db.query('UPDATE match SET official_report_version_id=$1 WHERE id=$2', [
      first.versionId,
      first.matchId,
    ]);
    await db.query('SET CONSTRAINTS ALL IMMEDIATE');
    const second = randomUUID();
    await db.query(
      `INSERT INTO match_report_version(id,season_id,case_id,match_id,version_number,prepared_by,predecessor_version_id,base_official_report_version_id,correction_reason,actual_kickoff,actual_end,regulation_version_id,entered_home_score,entered_away_score,referee_name,original_report_reference,signature_checked_by,signature_checked_at)
      SELECT $1,season_id,case_id,match_id,2,prepared_by,id,id,'Corrected official report',actual_kickoff,actual_end,regulation_version_id,entered_home_score,entered_away_score,referee_name,original_report_reference,signature_checked_by,signature_checked_at FROM match_report_version WHERE id=$2`,
      [second, first.versionId],
    );
    await db.query(
      'INSERT INTO match_report_schedule_basis(report_version_id,match_id,reviewed_schedule_revision_id) SELECT $1,match_id,reviewed_schedule_revision_id FROM match_report_schedule_basis WHERE report_version_id=$2',
      [second, first.versionId],
    );
    await db.query(
      "UPDATE match_report_version SET state='PENDING',submitted_at=clock_timestamp() WHERE id=$1",
      [second],
    );
    await confirmPhase5Report(db, second, decider);
    await db.query('UPDATE match SET official_report_version_id=$1 WHERE id=$2', [
      second,
      first.matchId,
    ]);
    await rejected(
      'UPDATE match SET official_report_version_id=$1 WHERE id=$2',
      [first.versionId, first.matchId],
      ['23514'],
    );
    await rejected(
      'UPDATE match SET official_report_version_id=NULL WHERE id=$1',
      [first.matchId],
      ['23514'],
    );
    await db.query('UPDATE match SET revision=revision+1 WHERE id=$1', [first.matchId]);
  });
  it('declares scoped official, predecessor and correction-baseline FKs independently of state guards (C03/C12/C13)', async () => {
    // These scoped keys are part of the approved SQL interface. Inspect their
    // semantic columns, never implementation-chosen constraint names. This
    // catches a missing scope FK even if a state/ancestry guard rejects a Draft.
    const keys = await db.query(
      `SELECT source.relname AS source_table,target.relname AS target_table,
       array_agg(sa.attname::text ORDER BY pair.ordinality) AS source_columns,
       array_agg(ta.attname::text ORDER BY pair.ordinality) AS target_columns
       FROM pg_constraint c JOIN pg_class source ON source.oid=c.conrelid
       JOIN pg_class target ON target.oid=c.confrelid
       JOIN pg_namespace n ON n.oid=source.relnamespace
       CROSS JOIN LATERAL unnest(c.conkey,c.confkey) WITH ORDINALITY AS pair(source_key,target_key,ordinality)
       JOIN pg_attribute sa ON sa.attrelid=source.oid AND sa.attnum=pair.source_key
       JOIN pg_attribute ta ON ta.attrelid=target.oid AND ta.attnum=pair.target_key
       WHERE c.contype='f' AND n.nspname='public'
       AND source.relname IN ('match','match_report_version')
       AND target.relname='match_report_version'
       GROUP BY c.oid,source.relname,target.relname`,
    );
    expect(keys.rows).toEqual(
      expect.arrayContaining([
        {
          source_table: 'match',
          target_table: 'match_report_version',
          source_columns: ['id', 'official_report_version_id'],
          target_columns: ['match_id', 'id'],
        },
        {
          source_table: 'match_report_version',
          target_table: 'match_report_version',
          source_columns: ['case_id', 'predecessor_version_id'],
          target_columns: ['case_id', 'id'],
        },
        {
          source_table: 'match_report_version',
          target_table: 'match_report_version',
          source_columns: ['case_id', 'base_official_report_version_id'],
          target_columns: ['case_id', 'id'],
        },
      ]),
    );
  });
  it('binds reviewed and historical schedule basis to the report Match (C14)', async () => {
    const report = await draft();
    await db.query(
      `INSERT INTO match_report_schedule_basis(report_version_id,match_id,reviewed_schedule_revision_id)
      VALUES($1,$2,$3)`,
      [report.versionId, report.matchId, a.matches[0].revisionId],
    );
    await rejected(
      'UPDATE match_report_schedule_basis SET reviewed_schedule_revision_id=$1 WHERE report_version_id=$2',
      [a.matches[1].revisionId, report.versionId],
    );
    await rejected(
      'UPDATE match_report_schedule_basis SET historical_schedule_revision_id=$1 WHERE report_version_id=$2',
      [b.matches[0].revisionId, report.versionId],
    );
  });
  it('requires the exact registered player/club/season and registration version context (C15)', async () => {
    const report = await draft();
    const id = await appearance(report.versionId);
    await rejected('UPDATE appearance SET player_id=$1 WHERE id=$2', [a.clubs[1].playerId, id]);
    await rejected('UPDATE appearance SET club_id=$1 WHERE id=$2', [a.clubs[1].clubId, id]);
    await rejected('UPDATE appearance SET registration_version_id=$1 WHERE id=$2', [
      a.clubs[1].registrationVersionId,
      id,
    ]);
    const wrongSeasonCase = randomUUID(),
      wrongSeasonVersion = randomUUID();
    await db.query(
      'INSERT INTO player_registration(id,season_id,player_id,club_id) VALUES($1,$2,$3,$4)',
      [wrongSeasonCase, b.seasonId, b.clubs[0].playerId, a.clubs[0].clubId],
    );
    await db.query(
      "INSERT INTO registration_version(id,season_id,case_id,version_number,prepared_by,state,shirt_number,playing_start,playing_end) VALUES($1,$2,$3,1,$4,'VALID',1,'2026-08-01T00:00:00Z','2027-06-01T00:00:00Z')",
      [wrongSeasonVersion, b.seasonId, wrongSeasonCase, actor],
    );
    await rejected(
      `INSERT INTO appearance(id,report_version_id,player_id,club_id,registration_case_id,
      registration_version_id,shirt_number,match_position_code) VALUES($1,$2,$3,$4,$5,$6,1,'GK')`,
      [
        randomUUID(),
        report.versionId,
        b.clubs[0].playerId,
        a.clubs[0].clubId,
        wrongSeasonCase,
        wrongSeasonVersion,
      ],
    );
  });
  it.each(['goal', 'card'] as const)(
    'rejects a %s event using another report Appearance or another regulation catalog (C18)',
    async (kind) => {
      const report = await draft();
      const other = await draft(a, a.matches[1]);
      const ownAppearance = await appearance(report.versionId);
      const otherAppearance = await appearance(other.versionId);
      await db.query(
        'UPDATE match_report_version SET regulation_version_id=$1 WHERE id IN ($2,$3)',
        [a.regulationId, report.versionId, other.versionId],
      );
      const type = kind === 'goal' ? a.goalType : a.cardType;
      const foreignType = kind === 'goal' ? b.goalType : b.cardType;
      const otherCatalogType = kind === 'goal' ? a.otherGoalType : a.otherCardType;
      const insert = `INSERT INTO ${kind}_event(id,report_version_id,appearance_id,${kind}_type_id,main_minute,added_minute)
      VALUES($1,$2,$3,$4,45,2)`;
      await db.query(insert, [randomUUID(), report.versionId, ownAppearance, type]);
      await rejected(insert, [randomUUID(), report.versionId, otherAppearance, type], ['23503']);
      await rejected(insert, [randomUUID(), report.versionId, ownAppearance, foreignType]);
      await rejected(insert, [randomUUID(), report.versionId, ownAppearance, otherCatalogType]);
    },
  );
  it('keeps distinct equal-looking event identities while forbidding duplicate report/player appearances (C15/C20)', async () => {
    const report = await draft();
    const id = await appearance(report.versionId);
    await db.query('UPDATE match_report_version SET regulation_version_id=$1 WHERE id=$2', [
      a.regulationId,
      report.versionId,
    ]);
    const goalIds = [randomUUID(), randomUUID()];
    for (const goalId of goalIds)
      await db.query(
        `INSERT INTO goal_event(id,report_version_id,appearance_id,goal_type_id,main_minute,added_minute)
      VALUES($1,$2,$3,$4,45,2)`,
        [goalId, report.versionId, id, a.goalType],
      );
    expect(
      (
        await db.query('SELECT id FROM goal_event WHERE report_version_id=$1 ORDER BY id', [
          report.versionId,
        ])
      ).rows.map((row: { id: string }) => row.id),
    ).toEqual([...goalIds].sort());
    await rejected(
      `INSERT INTO appearance(id,report_version_id,player_id,club_id,registration_case_id,
      registration_version_id,shirt_number,match_position_code) VALUES($1,$2,$3,$4,$5,$6,1,'GK')`,
      [
        randomUUID(),
        report.versionId,
        a.clubs[0].playerId,
        a.clubs[0].clubId,
        a.clubs[0].registrationId,
        a.clubs[0].registrationVersionId,
      ],
      ['23505'],
    );
  });

  it('allows one pending report and preserves submitted content through withdrawal (C04/C08)', async () => {
    const report = await pending();
    const second = randomUUID();
    await db.query(
      `INSERT INTO match_report_version(id,season_id,case_id,match_id,version_number,prepared_by,
       state,submitted_at,predecessor_version_id,actual_kickoff,actual_end,regulation_version_id,
       entered_home_score,entered_away_score,referee_name,original_report_reference,
       signature_checked_by,signature_checked_at)
       SELECT $1,season_id,case_id,match_id,2,prepared_by,'DRAFT',NULL,id,
       actual_kickoff,actual_end,regulation_version_id,entered_home_score,entered_away_score,
       referee_name,original_report_reference,signature_checked_by,signature_checked_at
       FROM match_report_version WHERE id=$2`,
      [second, report.versionId],
    );
    await db.query(
      'INSERT INTO match_report_schedule_basis(report_version_id,match_id,reviewed_schedule_revision_id) SELECT $1,match_id,reviewed_schedule_revision_id FROM match_report_schedule_basis WHERE report_version_id=$2',
      [second, report.versionId],
    );
    await rejected(
      "UPDATE match_report_version SET state='PENDING',submitted_at=clock_timestamp() WHERE id=$1",
      [second],
      ['23505'],
      'match_report_pending',
    );
    const pendingIndex =
      await db.query(`SELECT array_agg(a.attname::text ORDER BY k.ordinality) AS columns,pg_get_expr(i.indpred,i.indrelid) AS predicate
      FROM pg_index i JOIN pg_class c ON c.oid=i.indrelid JOIN pg_namespace n ON n.oid=c.relnamespace
      CROSS JOIN LATERAL unnest(i.indkey) WITH ORDINALITY k(attnum,ordinality) JOIN pg_attribute a ON a.attrelid=c.oid AND a.attnum=k.attnum
      WHERE n.nspname='public' AND c.relname='match_report_version' AND i.indisunique AND pg_get_expr(i.indpred,i.indrelid) LIKE '%PENDING%'
      GROUP BY i.indexrelid,pg_get_expr(i.indpred,i.indrelid),i.indrelid`);
    expect(pendingIndex.rows).toEqual([
      { columns: ['case_id'], predicate: "(state = 'PENDING'::text)" },
    ]);
    const before = (
      await db.query(
        'SELECT entered_home_score,actual_kickoff,original_report_reference FROM match_report_version WHERE id=$1',
        [report.versionId],
      )
    ).rows;
    await rejected(
      'UPDATE match_report_version SET entered_home_score=3 WHERE id=$1',
      [report.versionId],
      ['23514'],
    );
    await rejected('DELETE FROM match_report_version WHERE id=$1', [report.versionId], ['23514']);
    await db.query(
      "UPDATE match_report_version SET state='WITHDRAWN',decided_at=now(),decided_by=$1 WHERE id=$2",
      [actor, report.versionId],
    );
    await rejected(
      "UPDATE match_report_version SET state='DRAFT' WHERE id=$1",
      [report.versionId],
      ['23514'],
    );
    expect(
      (
        await db.query(
          'SELECT entered_home_score,actual_kickoff,original_report_reference FROM match_report_version WHERE id=$1',
          [report.versionId],
        )
      ).rows,
    ).toEqual(before);
  });
  it.each(['appearance', 'goal_event', 'card_event', 'match_report_schedule_basis'] as const)(
    'retains submitted %s against mutation and deletion (C04/C40)',
    async (table) => {
      const report = await pending();
      const column = table === 'match_report_schedule_basis' ? 'report_version_id' : 'id';
      const id =
        table === 'appearance'
          ? report.appearanceId
          : table === 'goal_event'
            ? report.goalId
            : table === 'card_event'
              ? report.cardId
              : report.versionId;
      const change =
        table === 'appearance'
          ? 'shirt_number=2'
          : table === 'match_report_schedule_basis'
            ? "discrepancy_reason='Changed after submit'"
            : 'main_minute=46';
      await rejected(`UPDATE ${table} SET ${change} WHERE ${column}=$1`, [id], ['23514']);
      await rejected(`DELETE FROM ${table} WHERE ${column}=$1`, [id], ['23514']);
    },
  );
  it('retains the preparer editor and immutable submitted catalog meaning (C04/C11)', async () => {
    const report = await pending();
    expect(
      (
        await db.query('SELECT account_id FROM match_report_version_editor WHERE version_id=$1', [
          report.versionId,
        ])
      ).rows,
    ).toEqual([{ account_id: actor }]);
    await rejected(
      'DELETE FROM match_report_version_editor WHERE version_id=$1',
      [report.versionId],
      ['23514'],
    );
    await rejected('UPDATE goal_type SET is_own_goal=true WHERE id=$1', [a.goalType], ['23514']);
    await rejected("UPDATE card_type SET meaning='RED' WHERE id=$1", [a.cardType], ['23514']);
  });

  it('binds immutable eligibility causes and summary holds to the same official player/season context (C34/C39)', async () => {
    const report = await pending();
    await confirmPhase5Report(db, report.versionId, decider);
    const cause = randomUUID();
    const wrongCause = randomUUID();
    const review = randomUUID();
    const summary = randomUUID();
    for (const [id, player] of [
      [cause, a.clubs[0].playerId],
      [wrongCause, b.clubs[0].playerId],
    ])
      await db.query(
        `INSERT INTO player_master_correction_basis(id,player_id,source_player_revision,corrected_facts,correction_reason,recorded_by) VALUES($1,$2,2,$3,'Fixture correction',$4)`,
        [
          id,
          player,
          JSON.stringify({
            schemaVersion: 1,
            before: { fullName: 'Before' },
            after: { fullName: 'After' },
          }),
          actor,
        ],
      );
    await rejected(
      `INSERT INTO result_eligibility_review_case(id,season_id,match_id,affected_report_version_id,player_master_correction_basis_id) VALUES($1,$2,$3,$4,$5)`,
      [randomUUID(), a.seasonId, report.matchId, report.versionId, wrongCause],
    );
    await db.query(
      `INSERT INTO result_eligibility_review_case(id,season_id,match_id,affected_report_version_id,player_master_correction_basis_id) VALUES($1,$2,$3,$4,$5)`,
      [review, a.seasonId, report.matchId, report.versionId, cause],
    );
    await rejected(
      'UPDATE result_eligibility_review_case SET player_master_correction_basis_id=$1 WHERE id=$2',
      [wrongCause, review],
      ['23514'],
    );
    await db.query('INSERT INTO season_summary_case(id,season_id) VALUES($1,$2)', [
      summary,
      b.seasonId,
    ]);
    await rejected(
      'INSERT INTO season_summary_eligibility_hold(summary_case_id,review_case_id,season_id) VALUES($1,$2,$3)',
      [summary, review, a.seasonId],
    );
  });
  it('reports the complete Results-owned relation catalog, not just old shared Match (FR-058/C41)', async () => {
    const expected = [
      'match_report_case',
      'match_report_version',
      'match_report_version_editor',
      'match_report_schedule_basis',
      'appearance',
      'goal_event',
      'card_event',
      'season_result_freeze',
      'match_progression_correction_case',
      'match_progression_correction_version',
      'match_progression_correction_version_editor',
      'match_report_progression_return',
      'club_season_stats',
      'player_season_stats',
      'match_schedule_reconciliation',
      'player_master_correction_basis',
      'result_eligibility_review_case',
      'result_eligibility_review_version',
      'result_eligibility_review_version_editor',
      'result_eligibility_review_registration_basis',
      'season_summary_eligibility_hold',
    ];
    const actual = await new PostgresRelationCatalog().existing(database.client, expected);
    expect(actual).toEqual(expected);
  });
  it.each([false, true])(
    'retains hold identity and rejects unsafe release (legacy null proof: %s) (C39/C40)',
    async (legacyNull) => {
      const report = await pending();
      await confirmPhase5Report(db, report.versionId, decider);
      const cause = randomUUID();
      const review = randomUUID();
      const version = randomUUID();
      const summary = randomUUID();
      await db.query(
        `INSERT INTO player_master_correction_basis(id,player_id,source_player_revision,corrected_facts,correction_reason,recorded_by) VALUES($1,$2,2,$3,'Fixture correction',$4)`,
        [
          cause,
          a.clubs[0].playerId,
          JSON.stringify({
            schemaVersion: 1,
            before: { fullName: 'Before' },
            after: { fullName: 'After' },
          }),
          actor,
        ],
      );
      await db.query(
        `INSERT INTO result_eligibility_review_case(id,season_id,match_id,affected_report_version_id,player_master_correction_basis_id) VALUES($1,$2,$3,$4,$5)`,
        [review, a.seasonId, report.matchId, report.versionId, cause],
      );
      await db.query(
        `INSERT INTO result_eligibility_review_version(id,season_id,case_id,version_number,prepared_by) VALUES($1,$2,$3,1,$4)`,
        [version, a.seasonId, review, actor],
      );
      await db.query('INSERT INTO season_summary_case(id,season_id) VALUES($1,$2)', [
        summary,
        a.seasonId,
      ]);
      await db.query(
        'INSERT INTO season_summary_eligibility_hold(summary_case_id,review_case_id,season_id,opened_at) VALUES($1,$2,$3,clock_timestamp())',
        [summary, review, a.seasonId],
      );
      await rejected(
        'UPDATE season_summary_eligibility_hold SET released_at=now(),released_by_review_version_id=$1 WHERE summary_case_id=$2',
        [version, summary],
        ['23514'],
      );
      await rejected(
        "UPDATE season_summary_eligibility_hold SET opened_at=opened_at-interval '1 day' WHERE summary_case_id=$1",
        [summary],
        ['23514'],
      );
      await rejected(
        'DELETE FROM season_summary_eligibility_hold WHERE summary_case_id=$1',
        [summary],
        ['23514'],
      );
      await db.query('UPDATE match SET official_report_version_id=$1 WHERE id=$2', [
        report.versionId,
        report.matchId,
      ]);
      const sourceRevision = (
        await db.query('SELECT revision FROM player WHERE id=$1', [a.clubs[0].playerId])
      ).rows[0].revision;
      await db.query(
        `UPDATE result_eligibility_review_version SET assessed_report_version_id=$1,evidence='Reviewed source evidence',rationale='No sporting impact',reviewed_source_basis=$2,disposition='VERIFIED_NO_IMPACT',eligibility_basis_digest=$4 WHERE id=$3`,
        [
          report.versionId,
          JSON.stringify({ schemaVersion: 1, sourceCauseId: cause, sourceRevision }),
          version,
          legacyNull ? null : 'a'.repeat(64),
        ],
      );
      await db.query(
        "UPDATE result_eligibility_review_version SET state='PENDING',submitted_at=now() WHERE id=$1",
        [version],
      );
      await db.query(
        "UPDATE result_eligibility_review_version SET state='APPROVED',decided_at=clock_timestamp(),decided_by=$1 WHERE id=$2",
        [decider, version],
      );
      await db.query(
        'UPDATE result_eligibility_review_case SET current_decision_version_id=$1 WHERE id=$2',
        [version, review],
      );
      if (!legacyNull) {
        await db.query('SAVEPOINT changed_source');
        await db.query(
          'UPDATE player SET birth_date=birth_date-1,revision=revision+1 WHERE id=$1',
          [a.clubs[0].playerId],
        );
        await rejected(
          'UPDATE season_summary_eligibility_hold SET released_at=clock_timestamp(),released_by_review_version_id=$1 WHERE summary_case_id=$2',
          [version, summary],
          ['23514'],
        );
        await db.query('ROLLBACK TO SAVEPOINT changed_source');
        await db.query('RELEASE SAVEPOINT changed_source');
        await db.query(
          'UPDATE season_summary_eligibility_hold SET released_at=clock_timestamp(),released_by_review_version_id=$1 WHERE summary_case_id=$2',
          [version, summary],
        );
        return;
      }
      await rejected(
        'UPDATE season_summary_eligibility_hold SET released_at=clock_timestamp(),released_by_review_version_id=$1 WHERE summary_case_id=$2',
        [version, summary],
        ['23514'],
      );
      const history = (
        await db.query(
          'SELECT to_jsonb(v) AS content FROM result_eligibility_review_version v WHERE id=$1',
          [version],
        )
      ).rows[0].content;
      const openedAt = (
        await db.query(
          'SELECT opened_at::text AS instant FROM season_summary_eligibility_hold WHERE summary_case_id=$1',
          [summary],
        )
      ).rows[0].instant;
      await db.query("UPDATE season SET state='CLOSED' WHERE id=$1", [a.seasonId]);
      await db.query(
        readFileSync(
          resolve('prisma/migrations/202612110003_legacy_review_readiness/migration.sql'),
          'utf8',
        ),
      );
      expect(
        (
          await db.query(
            'SELECT state,statistics_revision,result_review_revision FROM season WHERE id=$1',
            [a.seasonId],
          )
        ).rows[0],
      ).toMatchObject({ state: 'CLOSED', statistics_revision: '0', result_review_revision: '1' });
      expect(
        (
          await db.query(
            'SELECT revision,current_decision_version_id FROM result_eligibility_review_case WHERE id=$1',
            [review],
          )
        ).rows[0],
      ).toMatchObject({ revision: '2', current_decision_version_id: version });
      expect(
        (
          await db.query(
            'SELECT revision,needs_eligibility_review,needs_reconfirmation FROM season_summary_case WHERE id=$1',
            [summary],
          )
        ).rows[0],
      ).toMatchObject({
        revision: '2',
        needs_eligibility_review: true,
        needs_reconfirmation: false,
      });
      expect(
        (
          await db.query(
            'SELECT opened_at::text AS instant,released_at,released_by_review_version_id FROM season_summary_eligibility_hold WHERE summary_case_id=$1',
            [summary],
          )
        ).rows[0],
      ).toEqual({ instant: openedAt, released_at: null, released_by_review_version_id: null });
      expect(
        (
          await db.query(
            'SELECT to_jsonb(v) AS content FROM result_eligibility_review_version v WHERE id=$1',
            [version],
          )
        ).rows[0].content,
      ).toEqual(history);
    },
  );
  it('requires an independently submitted version before a report decision (C04)', async () => {
    const report = await phase5ReportFixtures(db, actor, a).pending(false);
    await expect(confirmPhase5Report(db, report.versionId, decider)).rejects.toMatchObject({
      code: '23514',
    });
  });
  it('freezes the exact first confirmation time and immutable applicable approved ranking regulation (C27)', async () => {
    const first = await pending();
    await confirmPhase5Report(db, first.versionId, decider);
    const second = await phase5ReportFixtures(db, actor, {
      ...a,
      matches: [a.matches[1], a.matches[0]],
    }).pending();
    await confirmPhase5Report(db, second.versionId, decider);
    const draftRule = randomUUID();
    await db.query(
      `INSERT INTO regulation_version(id,season_id,case_id,version_number,prepared_by) SELECT $1,season_id,case_id,3,$2 FROM regulation_version WHERE id=$3`,
      [draftRule, actor, a.regulationId],
    );
    const insert = `INSERT INTO season_result_freeze(season_id,first_official_report_version_id,first_confirmed_at,ranking_regulation_version_id) SELECT season_id,id,decided_at,$1 FROM match_report_version WHERE id=$2`;
    await rejected(insert, [draftRule, first.versionId], ['23514']);
    await rejected(insert, [a.otherRegulationId, first.versionId], ['23514']);
    await rejected(
      `INSERT INTO season_result_freeze(season_id,first_official_report_version_id,first_confirmed_at,ranking_regulation_version_id) SELECT season_id,id,decided_at+interval '1 day',$1 FROM match_report_version WHERE id=$2`,
      [a.regulationId, first.versionId],
      ['23514'],
    );
    await rejected(insert, [a.regulationId, second.versionId], ['23514']);
    await db.query(insert, [a.regulationId, first.versionId]);
  });
  it('permits the evidenced Ended-to-Not-started correction while guarding pending reviewed facts (D106/C26)', async () => {
    const report = await pending();
    const correctionCase = randomUUID();
    const correction = randomUUID();
    await db.query(
      'INSERT INTO match_progression_correction_case(id,season_id,match_id) VALUES($1,$2,$3)',
      [correctionCase, a.seasonId, report.matchId],
    );
    await db.query(
      `INSERT INTO match_progression_correction_version(id,season_id,case_id,match_id,version_number,prepared_by,expected_match_revision,reviewed_report_version_id,reviewed_schedule_revision_id,before_state,proposed_state,before_kickoff,before_end,correction_reason,supporting_basis)
      SELECT $1,season_id,$2,id,1,$3,revision,$4,current_schedule_revision_id,state,'NOT_STARTED',actual_kickoff,actual_end,'The Match never began','Independent factual evidence' FROM match WHERE id=$5`,
      [correction, correctionCase, actor, report.versionId, report.matchId],
    );
    await db.query('SAVEPOINT invalid_accepted');
    await db.query(
      'UPDATE match_progression_correction_case SET current_accepted_version_id=$1 WHERE id=$2',
      [correction, correctionCase],
    );
    await rejected('SET CONSTRAINTS ALL IMMEDIATE', [], ['23514']);
    await db.query('ROLLBACK TO SAVEPOINT invalid_accepted');
    await db.query('RELEASE SAVEPOINT invalid_accepted');
    await db.query(
      "UPDATE match_progression_correction_version SET state='PENDING',submitted_at=now() WHERE id=$1",
      [correction],
    );
    await rejected(
      "UPDATE match SET actual_end=actual_end+interval '1 minute' WHERE id=$1",
      [report.matchId],
      ['23514'],
    );
    await rejected(
      'UPDATE match SET current_schedule_revision_id=NULL WHERE id=$1',
      [report.matchId],
      ['23514'],
    );
    await db.query(
      "UPDATE match_progression_correction_version SET state='APPROVED',decided_at=clock_timestamp(),decided_by=$1 WHERE id=$2",
      [decider, correction],
    );
    await db.query(
      'UPDATE match_progression_correction_case SET current_accepted_version_id=$1 WHERE id=$2',
      [correction, correctionCase],
    );
    await db.query('SAVEPOINT invalid_return_link');
    await db.query(
      'INSERT INTO match_report_progression_return(report_version_id,correction_version_id,match_id) VALUES($1,$2,$3)',
      [report.versionId, correction, report.matchId],
    );
    await rejected('SET CONSTRAINTS ALL IMMEDIATE', [], ['23514']);
    await db.query('ROLLBACK TO SAVEPOINT invalid_return_link');
    await db.query('RELEASE SAVEPOINT invalid_return_link');
    await db.query(
      "UPDATE match SET state='NOT_STARTED',actual_kickoff=NULL,actual_end=NULL,revision=revision+1 WHERE id=$1",
      [report.matchId],
    );
    await db.query(
      "UPDATE match_report_version SET state='RETURNED',decided_at=clock_timestamp(),decided_by=$1,decision_reason='Approved false-start reversal' WHERE id=$2",
      [decider, report.versionId],
    );
    await db.query(
      'INSERT INTO match_report_progression_return(report_version_id,correction_version_id,match_id) VALUES($1,$2,$3)',
      [report.versionId, correction, report.matchId],
    );
    await db.query('SET CONSTRAINTS ALL IMMEDIATE');
    expect(
      (
        await db.query('SELECT state,actual_kickoff,actual_end FROM match WHERE id=$1', [
          report.matchId,
        ])
      ).rows[0],
    ).toEqual({ state: 'NOT_STARTED', actual_kickoff: null, actual_end: null });
    expect(
      (
        await db.query('SELECT state,entered_home_score FROM match_report_version WHERE id=$1', [
          report.versionId,
        ])
      ).rows[0],
    ).toEqual({ state: 'RETURNED', entered_home_score: 1 });
  });
  it('rejects undeclared nested snapshot content and malformed Appearance snapshots (C23)', async () => {
    const report = await pending();
    await db.query('SAVEPOINT valid_snapshot');
    const snapshot = await confirmPhase5Report(db, report.versionId, decider);
    await db.query('ROLLBACK TO SAVEPOINT valid_snapshot');
    await db.query('RELEASE SAVEPOINT valid_snapshot');
    const invalid = {
      ...snapshot,
      referee: { ...snapshot.referee, unrequestedSecret: 'must not enter history' },
    };
    await rejected(
      "UPDATE match_report_version SET state='CONFIRMED',decided_at=now(),decided_by=$1,official_snapshot=$2 WHERE id=$3",
      [decider, JSON.stringify(invalid), report.versionId],
      ['23514'],
    );
    const other = await draft(a, a.matches[1]);
    const id = await appearance(other.versionId);
    await rejected(
      'UPDATE appearance SET official_snapshot=$1 WHERE id=$2',
      [JSON.stringify({ schemaVersion: 1, rawRequest: { arbitrary: true } }), id],
      ['23514'],
    );
  });
  it('rejects duplicate appearance UUID spellings in a submitted snapshot', async () => {
    const report = await phase5ReportFixtures(db, actor, a).pending(
      true,
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    );
    await db.query('SAVEPOINT canonical_snapshot');
    const snapshot = await confirmPhase5Report(db, report.versionId, decider);
    await db.query('ROLLBACK TO SAVEPOINT canonical_snapshot');
    await db.query('RELEASE SAVEPOINT canonical_snapshot');
    const first = snapshot.appearances.find((entry) => entry.id === report.appearanceId)!;
    await rejected(
      "UPDATE match_report_version SET state='CONFIRMED',decided_at=clock_timestamp(),decided_by=$1,official_snapshot=$2 WHERE id=$3",
      [
        decider,
        JSON.stringify({
          ...snapshot,
          appearances: [first, { ...first, id: first.id.toUpperCase() }],
        }),
        report.versionId,
      ],
      ['23514'],
    );
  });
  it('rejects relative signature timestamps while accepting the absolute producer timestamp', async () => {
    const report = await phase5ReportFixtures(db, actor, a).pending(false);
    await db.query('UPDATE match_report_version SET signature_checked_at=now() WHERE id=$1', [
      report.versionId,
    ]);
    await db.query(
      "UPDATE match_report_version SET state='PENDING',submitted_at=now() WHERE id=$1",
      [report.versionId],
    );
    await db.query('SAVEPOINT absolute_signature');
    const snapshot = await confirmPhase5Report(db, report.versionId, decider);
    await db.query('ROLLBACK TO SAVEPOINT absolute_signature');
    await db.query('RELEASE SAVEPOINT absolute_signature');
    await rejected(
      "UPDATE match_report_version SET state='CONFIRMED',decided_at=now(),decided_by=$1,official_snapshot=$2 WHERE id=$3",
      [
        decider,
        JSON.stringify({
          ...snapshot,
          referee: { ...snapshot.referee, signatureCheckedAt: 'now' },
        }),
        report.versionId,
      ],
      ['23514'],
    );
  });
  it('requires JSON strings for report and Appearance snapshot names even when the text is numeric', async () => {
    const report = await phase5ReportFixtures(db, actor, a).pending(false);
    await db.query("UPDATE appearance SET recorded_name='123' WHERE id=$1", [report.appearanceId]);
    await db.query(
      "UPDATE match_report_version SET state='PENDING',submitted_at=clock_timestamp() WHERE id=$1",
      [report.versionId],
    );
    await db.query('SAVEPOINT string_snapshot');
    const snapshot = await confirmPhase5Report(db, report.versionId, decider);
    await db.query('ROLLBACK TO SAVEPOINT string_snapshot');
    await db.query('RELEASE SAVEPOINT string_snapshot');
    await rejected(
      "UPDATE match_report_version SET state='CONFIRMED',decided_at=clock_timestamp(),decided_by=$1,official_snapshot=$2 WHERE id=$3",
      [
        decider,
        JSON.stringify({
          ...snapshot,
          appearances: snapshot.appearances.map((entry) =>
            entry.id === report.appearanceId ? { ...entry, name: 123 } : entry,
          ),
        }),
        report.versionId,
      ],
      ['23514'],
    );
    const draftReport = await draft(a, a.matches[1]);
    const appearanceId = await appearance(draftReport.versionId);
    const stored = (await db.query('SELECT * FROM appearance WHERE id=$1', [appearanceId])).rows[0];
    await rejected(
      'UPDATE appearance SET official_snapshot=$1 WHERE id=$2',
      [
        JSON.stringify({
          schemaVersion: 1,
          source: {
            reportVersionId: stored.report_version_id,
            appearanceId: stored.id,
            playerId: stored.player_id,
            clubId: stored.club_id,
            registrationCaseId: stored.registration_case_id,
            registrationVersionId: stored.registration_version_id,
          },
          name: 123,
          shirtNumber: stored.shirt_number,
          matchPositionCode: stored.match_position_code,
        }),
        appearanceId,
      ],
      ['23514'],
    );
  });
  it.each(['GOAL', 'CARD'] as const)(
    'revalidates the independently stale %s catalog at submission',
    async (kind) => {
      const report = await phase5ReportFixtures(db, actor, a).pending(false);
      if (kind === 'GOAL')
        await db.query('DELETE FROM card_event WHERE report_version_id=$1', [report.versionId]);
      else {
        await db.query('DELETE FROM goal_event WHERE report_version_id=$1', [report.versionId]);
        await db.query('UPDATE match_report_version SET entered_home_score=0 WHERE id=$1', [
          report.versionId,
        ]);
      }
      await db.query('SAVEPOINT valid_catalog');
      await db.query(
        "UPDATE match_report_version SET state='PENDING',submitted_at=clock_timestamp() WHERE id=$1",
        [report.versionId],
      );
      await db.query('ROLLBACK TO SAVEPOINT valid_catalog');
      await db.query('UPDATE match_report_version SET regulation_version_id=$1 WHERE id=$2', [
        a.otherRegulationId,
        report.versionId,
      ]);
      await rejected(
        "UPDATE match_report_version SET state='PENDING',submitted_at=clock_timestamp() WHERE id=$1",
        [report.versionId],
        ['23514'],
      );
    },
  );
  it('cleans an unreferenced Draft and its editor rows while rejecting independent editor deletion', async () => {
    const report = await draft();
    await rejected(
      'DELETE FROM match_report_version_editor WHERE version_id=$1',
      [report.versionId],
      ['23514'],
    );
    await db.query('DELETE FROM match_report_version WHERE id=$1', [report.versionId]);
    expect(
      (
        await db.query(
          'SELECT count(*)::int AS n FROM match_report_version_editor WHERE version_id=$1',
          [report.versionId],
        )
      ).rows[0].n,
    ).toBe(0);
  });
  it('does not report installed report tables without an adapter as absent or empty-ready (FR-058)', async () => {
    const dependencies = new SeasonDependenciesService({ registeredWriters: [] });
    const result = await dependencies.discover('officialResultFreeze', database.client, {
      seasonId: a.seasonId,
      candidateVersionId: a.regulationId,
    });
    expect(result).toMatchObject({
      status: 'UNAVAILABLE',
      basis: {
        cause: 'SOURCE_SCHEMA_WITHOUT_ADAPTER',
        presentRelations: expect.arrayContaining([
          'match',
          'match_report_case',
          'match_report_version',
          'season_result_freeze',
        ]),
      },
    });
  });
  it.each(['absent', 'partial', 'failed'] as const)(
    'keeps %s source discovery truthful without a fake provider (FR-058)',
    async (mode) => {
      const real = new PostgresRelationCatalog();
      const dependencies = new SeasonDependenciesService({
        registeredWriters: [],
        relationCatalog: {
          async existing(client, expected) {
            if (!expected.includes('match_report_case')) return real.existing(client, expected);
            if (mode === 'failed') throw new Error('Private source-catalog diagnostic');
            return mode === 'partial' ? ['match', 'match_report_case'] : ['match'];
          },
        },
      });
      const result = await dependencies.discover('officialResultFreeze', database.client, {
        seasonId: a.seasonId,
        candidateVersionId: a.regulationId,
      });
      expect(result).toMatchObject(
        mode === 'absent'
          ? { status: 'VERIFIED_NOT_INTRODUCED' }
          : {
              status: 'UNAVAILABLE',
              basis: {
                cause: mode === 'partial' ? 'PARTIAL_SOURCE_SCHEMA' : 'SCHEMA_CATALOG_FAILURE',
              },
            },
      );
      expect(JSON.stringify(result)).not.toContain('Private');
    },
  );
});
