const assert = require('node:assert/strict');
const { Buffer } = require('node:buffer');
const { createHash } = require('node:crypto');
const { fetch } = globalThis;
const { createRequire } = require('node:module');
const preflight = require('./phase-4-recovery-preflight.cjs');

async function loginAs(call, origin, account) {
  const csrf = await call('/auth/csrf');
  const csrfBody = await csrf.json();
  const cookies = (response) =>
    response.headers
      .getSetCookie()
      .map((value) => value.split(';')[0])
      .join('; ');
  const login = await call('/auth/login', {
    method: 'POST',
    headers: {
      Cookie: cookies(csrf),
      Origin: origin,
      'X-CSRF-Token': csrfBody.data.csrfToken,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ username: account.username, password: account.password }),
  });
  assert.equal(login.status, 200, 'fresh login');
  return { Cookie: cookies(login) };
}

(async () => {
  const fixture = await preflight();
  const backend = createRequire(process.env.OPS_APP_DIR + '/backend/package.json');
  const { createApplication } = backend('./dist/main');
  process.env.AUTH_ORIGIN = 'https://whistle-phase4-recovery.test';
  process.env.MEDIA_STORAGE_PROFILE = 'local';
  const app = await createApplication();
  try {
    await app.listen(0, '127.0.0.1');
    const base = 'http://127.0.0.1:' + app.getHttpServer().address().port;
    const call = (route, options) =>
      fetch(base + '/api/v1' + route, { ...options, redirect: 'error' });

    // Pre-backup session MUST be revoked after restore.
    assert.equal(
      (await call('/auth/session', { headers: { Cookie: fixture.oldCookie } })).status,
      401,
      'revoked pre-backup session',
    );

    // Fresh login as Season Manager verifies restored schedule, descriptors, pointers, and history.
    const managerHeaders = await loginAs(call, process.env.AUTH_ORIGIN, fixture.managerLogin);
    const scheduleRes = await call(`/seasons/${fixture.seasonId}/schedule?pageSize=100`, {
      headers: managerHeaders,
    });
    assert.equal(scheduleRes.status, 200, 'restored published schedule');
    const schedule = (await scheduleRes.json()).data;
    assert.equal(schedule.length, 12);

    const adjusted = schedule.find((m) => m.id === fixture.adjustedMatchId);
    assert.ok(adjusted, 'adjusted match present');
    assert.equal(adjusted.scheduleRevisionId, fixture.adjustedRevisionId);
    assert.equal(adjusted.scheduleRevisionNumber, 2);
    assert.equal(adjusted.stadium.name, fixture.adjustedStadiumName);

    const postponed = schedule.find((m) => m.id === fixture.postponedMatchId);
    assert.ok(postponed, 'postponed match present');
    assert.equal(postponed.scheduleRevisionId, fixture.postponedRevisionId);
    assert.equal(postponed.state, 'POSTPONED');
    assert.equal(postponed.allocationState, 'RELEASED');

    const historyRes = await call(`/schedule-versions/${fixture.scheduleVersionId}/history`, {
      headers: managerHeaders,
    });
    assert.equal(historyRes.status, 200, 'restored schedule version history');
    assert.ok((await historyRes.json()).data.length >= 1);

    // Fresh login as Player Master verifies same-set restored media bytes and checksum.
    const playerHeaders = await loginAs(call, process.env.AUTH_ORIGIN, fixture.playerLogin);
    const image = await call('/media/' + fixture.assetId, { headers: playerHeaders });
    assert.equal(image.status, 200, 'restored media bytes');
    assert.equal(image.headers.get('cache-control'), 'no-store');
    assert.equal(
      createHash('sha256')
        .update(Buffer.from(await image.arrayBuffer()))
        .digest('hex'),
      fixture.checksum,
    );
    assert.equal((await call('/media/' + fixture.assetId)).status, 404);

    console.log(
      'T038 restored schedule rows, venue descriptors, current pointers, history, media and fresh login PASS.',
    );
  } finally {
    await app.close();
  }
})().catch((error) => {
  console.error('T038 restored scheduling HTTP verification failed.');
  if (error && error.code === 'ERR_ASSERTION') console.error(error.message);
  process.exitCode = 1;
});
