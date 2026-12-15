// Preserve the earlier foundation drill; T066 uses the explicit complete recovery manifest.
let stage = 'preflight';
if (!process.env.PHASE5_RECOVERY_FIXTURE) require('./phase-5-foundation-recovery.cjs');
else
  main().catch((error) => {
    console.error('T066 recovery verification failed at ' + stage + '.');
    console.error('Failure category: ' + error.name + ' / ' + (error.code || 'NO_CODE'));
    if (error.code === 'ERR_ASSERTION') console.error(error.message);
    process.exitCode = 1;
  });
async function main() {
  const { fetch } = globalThis;
  const assert = require('node:assert/strict');
  const fs = require('node:fs');
  const path = require('node:path');
  const { createHash } = require('node:crypto');
  const fixture = require('./phase-5-recovery-preflight.cjs')();
  const appRoot = process.env.OPS_APP_DIR;
  const { Pool } = require(path.join(appRoot, 'backend/node_modules/pg'));
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const tables = [
    'match_report_case',
    'match_report_version',
    'appearance',
    'goal_event',
    'card_event',
    'match_report_schedule_basis',
    'match_progression_correction_case',
    'match_progression_correction_version',
    'match_report_progression_return',
    'season_result_freeze',
    'match_schedule_reconciliation',
    'result_eligibility_review_case',
    'result_eligibility_review_version',
    'season_summary_eligibility_hold',
    'season_summary_case',
    'season_summary_version',
    'club_season_stats',
    'player_season_stats',
  ];
  const snapshot = {};
  const capturing = process.argv[2] === 'capture';
  try {
    for (const table of tables) {
      stage = 'relational snapshot: ' + table;
      const rows = (
        await pool.query(
          `SELECT row_to_json(t)::text AS record FROM ${table} t ORDER BY row_to_json(t)::text`,
        )
      ).rows;
      snapshot[table] = {
        count: rows.length,
        sha256: createHash('sha256').update(JSON.stringify(rows)).digest('hex'),
      };
    }
    snapshot.pointers = (
      await pool.query(
        'SELECT id,official_report_version_id,current_schedule_revision_id,state,actual_kickoff,actual_end FROM match ORDER BY id',
      )
    ).rows;
    snapshot.seasons = (
      await pool.query(
        'SELECT id,statistics_revision::text,result_review_revision::text,statistics_basis_digest FROM season ORDER BY id',
      )
    ).rows;
    for (const required of [
      'match_report_version',
      'season_result_freeze',
      'match_schedule_reconciliation',
      'result_eligibility_review_case',
      'season_summary_eligibility_hold',
    ])
      assert(snapshot[required].count > 0, 'Required recovered family: ' + required);
    const expectedFile = path.join(process.env.OPS_STATE_DIR, 'phase5-recovery-expected.json');
    if (capturing) {
      fs.writeFileSync(expectedFile, JSON.stringify(snapshot), { mode: 0o600, flag: 'wx' });
      console.log('T066 protected relational/pointer/projection/hold expectations captured.');
    } else {
      stage = 'exact restored source identities';
      assert.deepEqual(
        JSON.parse(JSON.stringify(snapshot)),
        JSON.parse(fs.readFileSync(expectedFile, 'utf8')),
      );
      const asset = fs.readFileSync(path.join(process.env.OPS_MEDIA_ROOT, fixture.objectKey));
      assert.equal(createHash('sha256').update(asset).digest('hex'), fixture.checksum);
      assert.equal(
        (await pool.query('SELECT count(*)::int AS count FROM session WHERE revoked_at IS NULL'))
          .rows[0].count,
        0,
      );
    }
  } finally {
    await pool.end();
  }
  stage = 'fresh authentication and owning HTTP reads';
  const { createApplication } = require(path.join(appRoot, 'backend/dist/main'));
  process.env.AUTH_ORIGIN = 'https://whistle-phase5-recovery.test';
  process.env.AUTH_TRUSTED_PROXY_CIDRS = '127.0.0.1/32';
  const app = await createApplication();
  try {
    await app.listen(0, '127.0.0.1');
    const base = 'http://127.0.0.1:' + app.getHttpServer().address().port + '/api/v1';
    const call = (route, options = {}) =>
      fetch(base + route, {
        ...options,
        headers: {
          'X-Forwarded-Proto': 'https',
          'X-Forwarded-For': '127.0.0.1',
          ...options.headers,
        },
        redirect: 'error',
      });
    assert.equal(
      (await call('/auth/session', { headers: { Cookie: fixture.oldCookie } })).status,
      capturing ? 200 : 401,
    );
    if (capturing) {
      console.log(
        'T066 pre-backup session is live; later rejection will prove restore invalidation.',
      );
      return;
    }
    const csrf = await call('/auth/csrf');
    const cookies = (response) =>
      response.headers
        .getSetCookie()
        .map((value) => value.split(';')[0])
        .join('; ');
    const authenticated = await call('/auth/login', {
      method: 'POST',
      headers: {
        Cookie: cookies(csrf),
        Origin: process.env.AUTH_ORIGIN,
        'Content-Type': 'application/json',
        'X-CSRF-Token': (await csrf.json()).data.csrfToken,
      },
      body: JSON.stringify({
        username: fixture.managerLogin.username,
        password: fixture.managerLogin.password,
      }),
    });
    assert.equal(authenticated.status, 200);
    const headers = { Cookie: cookies(authenticated) };
    const statistics = await call(`/seasons/${fixture.seasonId}/official-statistics`, { headers });
    assert.equal(statistics.status, 200);
    assert.equal((await statistics.json()).data.freshness, 'CURRENT');
    const match = await call(`/matches/${fixture.matchId}/report`, { headers });
    assert.equal(match.status, 200);
    assert.equal((await match.json()).data.officialVersionId, fixture.reportVersionId);
    const causes = await call(`/seasons/${fixture.seasonId}/result-eligibility-reviews`, {
      headers,
    });
    assert.equal(causes.status, 200);
    assert((await causes.json()).data.items.some((cause) => cause.holdState === 'OPEN'));
    assert.equal((await call(`/seasons/${fixture.seasonId}/official-statistics`)).status, 401);
    console.log(
      JSON.stringify({
        status: 'PASS',
        relationalFamilies: tables.length,
        exactPointers: true,
        projectionIdentity: true,
        freezeReconciliationReviewHolds: true,
        matchedMedia: true,
        revokedSession: true,
        freshLogin: true,
        officialVisibility: true,
      }),
    );
  } finally {
    await app.close();
  }
}
