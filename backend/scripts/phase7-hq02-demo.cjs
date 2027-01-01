// Local lecturer demo only. No retries, existing data reuse or D105 claim.
const { performance, fetch, AbortSignal, URL } = globalThis;
const fs = require('node:fs'),
  assert = require('node:assert/strict'),
  { randomUUID } = require('node:crypto');
const { Client } = require('pg');
const { prepareDemo } = require('./prepare-phase5-results.cjs');
const origin = 'https://localhost:8582';
const widths = [1, 1, 2, 3, 3, 2, 1, 1, 2, 3, 3, 2, 1];
async function request(s, path, body, method = body ? 'POST' : 'GET', key) {
  const headers = {
    Origin: origin,
    'Content-Type': 'application/json',
    Cookie: [...s.jar].map((x) => x.join('=')).join('; '),
  };
  if (s.csrf) headers['X-CSRF-Token'] = s.csrf;
  if (key) headers['Idempotency-Key'] = key;
  const start = performance.now();
  const r = await fetch(origin + '/api/v1' + path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    redirect: 'error',
    signal: AbortSignal.timeout(60000),
  });
  const raw = await r.text(),
    ms = performance.now() - start;
  for (const cookie of r.headers.getSetCookie()) {
    const part = cookie.split(';')[0],
      i = part.indexOf('=');
    s.jar.set(part.slice(0, i), part.slice(i + 1));
  }
  const obj = JSON.parse(raw);
  return {
    status: r.status,
    ms,
    data: obj.data,
    code: obj.error?.code,
    reason: obj.error?.message,
  };
}
async function api(...args) {
  const r = await request(...args);
  if (r.status >= 300) throw Error([args[1], r.status, r.code, r.reason].join(' '));
  return r.data;
}
async function login(account) {
  const s = { jar: new Map() };
  s.csrf = (await api(s, '/auth/csrf')).csrfToken;
  await api(s, '/auth/login', account);
  s.csrf = (await api(s, '/auth/csrf')).csrfToken;
  return s;
}
const review = (d) => ({
  expectedRevision: d.revision,
  expectedCaseRevision: d.expectedCaseRevision,
  expectedMatchRevision: d.expectedMatchRevision,
  reviewedContentDigest: d.contentDigest,
  reviewedBasisDigest: d.currentBasisDigest,
  ...(d.baseOfficialReportVersionId
    ? { baseOfficialReportVersionId: d.baseOfficialReportVersionId }
    : {}),
});
async function prepare(group, intent, sessions, m) {
  const dec = sessions[intent.decider],
    writer = sessions[intent.preparer];
  assert.notEqual(dec, writer);
  const fix = group === 'correction';
  let id = intent.reportVersionId;
  if (fix) {
    const info = await api(writer, '/matches/' + m.id + '/report');
    assert.equal(info.officialVersionId, id);
    id = (
      await api(
        writer,
        '/matches/' + m.id + '/result-corrections',
        {
          expectedMatchRevision: info.match.revision,
          expectedCaseRevision: info.reportCase.revision,
          baseOfficialReportVersionId: id,
          correctionReason: 'Điều chỉnh bàn thắng đội chủ nhà theo biên bản thử nghiệm HQ02',
        },
        'POST',
        randomUUID(),
      )
    ).id;
    const path = '/result-corrections/' + id;
    let draft = await api(writer, path);
    await api(
      writer,
      path,
      {
        expectedRevision: draft.revision,
        expectedCaseRevision: draft.expectedCaseRevision,
        content: {
          enteredHomeScore: 1,
          enteredAwayScore: 0,
          signatureCrossChecked: true,
          originalReportReference: 'Demo HQ02 ' + m.id,
          goals: [
            {
              appearancePlayerId: m.homePlayerId,
              goalTypeId: m.goalTypeId,
              mainMinute: 25,
              addedMinute: 0,
            },
          ],
        },
      },
      'PATCH',
      randomUUID(),
    );
    draft = await api(writer, path);
    await api(writer, path + '/submit', review(draft));
  }
  const detail = await api(dec, '/match-report-versions/' + id);
  assert(detail.allowedActions.includes(fix ? 'APPROVE' : 'CONFIRM'));
  return {
    id,
    m,
    dec,
    body: { ...review(detail), submittedVersionId: id },
    path: fix
      ? '/result-corrections/' + id + '/approve'
      : '/match-report-versions/' + id + '/confirm',
    key: randomUUID(),
  };
}
async function verify(ctx) {
  const v = await api(ctx.sessions[0], '/seasons/' + ctx.s.seasonId + '/official-statistics');
  const rows = new Map(),
    players = new Map();
  for (const [id, { score }] of ctx.expected) {
    const m = ctx.matches.get(id);
    for (const [club, p, gf, ga] of [
      [m.homeClubId, m.homePlayerId, score, 0],
      [m.awayClubId, m.awayPlayerId, 0, score],
    ]) {
      let r = rows.get(club) || {
        played: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        goalsFor: 0,
        goalsAgainst: 0,
        points: 0,
      };
      r.played++;
      r.goalsFor += gf;
      r.goalsAgainst += ga;
      r.wins += +(gf > ga);
      r.losses += +(gf < ga);
      r.draws += +(gf === ga);
      r.points += gf > ga ? 3 : gf === ga ? 1 : 0;
      rows.set(club, r);
      let player = players.get(p) || { goals: 0, cleanSheets: 0 };
      player.goals += gf;
      player.cleanSheets += +(ga === 0);
      players.set(p, player);
    }
  }
  assert.equal(v.freshness, 'CURRENT');
  assert.equal(v.clubRows.length, 20);
  assert.deepEqual(
    v.currentOfficialReportVersionIds.slice().sort(),
    [...ctx.expected.values()].map((x) => x.version).sort(),
  );
  for (const row of v.clubRows)
    for (const [k, n] of Object.entries(rows.get(row.clubId))) assert.equal(Number(row[k]), n, k);
  for (const row of v.playerRows) {
    const p = players.get(row.playerId) || { goals: 0, cleanSheets: 0 };
    assert.equal(row.goals, p.goals);
    assert.equal(row.cleanSheets, p.cleanSheets);
    players.delete(row.playerId);
  }
  assert.equal(players.size, 0);
  return {
    official: ctx.expected.size,
    goals: v.clubRows.reduce((n, x) => n + x.goalsFor, 0),
    revision: v.statisticsRevision,
  };
}
async function loadMatches(db) {
  try {
    const { rows } = await db.query(`
      SELECT m.id, m.home_club_id AS "homeClubId", m.away_club_id AS "awayClubId",
             h.player_id AS "homePlayerId", a.player_id AS "awayPlayerId", g.id AS "goalTypeId"
      FROM match m
      JOIN match_report_version v ON v.match_id=m.id AND v.version_number=1
      JOIN appearance h ON h.report_version_id=v.id AND h.club_id=m.home_club_id
      JOIN appearance a ON a.report_version_id=v.id AND a.club_id=m.away_club_id
      JOIN goal_type g ON g.regulation_version_id=v.regulation_version_id AND g.code='NORMAL'
    `);
    return rows;
  } finally {
    await db.end();
  }
}

async function run() {
  assert.equal(process.env.AUTH_ORIGIN, origin);
  const target = new URL(process.env.TEST_DATABASE_URL);
  assert.equal(target.host, '127.0.0.1:5582');
  assert.equal(target.pathname, '/whistle_test_phase5_results');
  const output = process.env.PHASE5_FIXTURE + '.csv';
  assert(!fs.existsSync(output));
  const [confirmation, correction] = await prepareDemo();
  fs.writeFileSync(
    output,
    'operation,wave,concurrency,request,http,elapsed_ms,acknowledged,verified,within_2s\n',
    { flag: 'wx', mode: 0o600 },
  );
  let failures = 0;

  const db = new Client({ connectionString: process.env.TEST_DATABASE_URL });
  await db.connect();
  const rows = await loadMatches(db);
  assert.equal(rows.length, 760);
  const matches = new Map(rows.map((m) => [m.id, m]));
  for (const [group, s, count] of [
    ['confirmation', confirmation, 80],
    ['correction', correction, 380],
  ]) {
    const sessions = [];
    for (const a of s.accounts.slice(0, 4)) sessions.push(await login(a));
    const ctx = {
      s,
      matches,
      sessions,
      expected: new Map(
        s.intents.slice(0, count).map((i) => [i.matchId, { version: i.reportVersionId, score: 0 }]),
      ),
    };
    await verify(ctx);
    for (let w = 0; w < widths.length; w++) {
      const n = widths[w],
        offset = (group === 'confirmation' ? 80 : 0) + w * 20;
      const prepared = await Promise.all(
        s.intents
          .slice(offset, offset + n)
          .map((i) => prepare(group, i, sessions, matches.get(i.matchId))),
      );
      const results = await Promise.all(
        prepared.map(async (p) => {
          const start = performance.now();
          let r;
          try {
            r = await request(p.dec, p.path, p.body, 'POST', p.key);
          } catch {
            r = { status: 0, ms: performance.now() - start };
          }
          return {
            match: p.m.id,
            version: p.id,
            status: r.status,
            code: r.code,
            ms: r.ms,
            ok: r.status === 200 && r.data?.id === p.id,
          };
        }),
      );

      for (const x of results)
        if (x.ok)
          ctx.expected.set(x.match, {
            version: x.version,
            score: group === 'confirmation' ? 0 : 1,
          });
      let verified = false;
      try {
        await verify(ctx);
        for (const [j, p] of prepared.entries()) {
          const report = await api(p.dec, '/matches/' + p.m.id + '/report');
          if (results[j].ok) {
            assert.equal(report.officialVersionId, p.id);
            assert.equal(report.officialScore.home, group === 'confirmation' ? 0 : 1);
            assert.equal(report.officialScore.away, 0);
          }
        }
        verified = true;
      } finally {
        for (const [j, r] of results.entries()) {
          const timely = verified && r.ok && r.ms <= 2000;
          if (!r.ok) failures++;
          fs.appendFileSync(
            output,
            [group, w, n, j + 1, r.status, r.ms, r.ok, verified, timely].join(',') + '\n',
          );
        }
      }
    }
  }
  assert.equal(failures, 0);
}
run().catch(() => {
  console.error('HQ-02 demo failed. Check the isolated setup and retained measurements.');
  process.exitCode = 1;
});
