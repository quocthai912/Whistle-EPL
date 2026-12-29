import { createHash, randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { SecurityPrimitivesService } from '../../src/identity-access/security-primitives.service';
import { resetPhase1Fixtures } from './phase-1-fixtures';
import { loadSeasons } from './phase-6-expected-results';
import { seedLeague, initializeStatistics } from './phase-6-lookup';
import { phase7Target } from './phase-7-environment';

type Profile =
  | 'empty'
  | 'partial'
  | 'postponed'
  | 'ranking'
  | 'complete'
  | 'draw'
  | 'twoNil'
  | 'paginated'
  | 'missingFinding'
  | 'missingSnapshot'
  | 'conflict'
  | 'transfer';

export async function seedReports(
  mode: 'integration' | 'browser',
  profiles: Profile[],
  clubCount: 4 | 20 = 20,
) {
  const url = phase7Target(mode);
  if (!profiles.length || profiles.length > 10)
    throw new Error('Select one to ten synthetic seasons.');
  const sizes = profiles.map((p) => (mode === 'browser' && p === 'ranking' ? 4 : clubCount));
  const plans = loadSeasons('historical')
    .slice(0, profiles.length)
    .map((plan, i) => ({
      ...plan,
      ...(sizes[i] === 4 && {
        roster: plan.roster.slice(0, 2),
        regulation: { ...plan.regulation, qualificationCount: 2, relegationCount: 1 },
        fixtures: [
          [0, 3],
          [1, 2],
          [0, 2],
          [3, 1],
          [0, 1],
          [2, 3],
          [3, 0],
          [2, 1],
          [2, 0],
          [1, 3],
          [1, 0],
          [3, 2],
        ].map(([home, away], i) => ({
          ...plan.fixtures[Math.floor(i / 2) * 10 + (i % 2)],
          home,
          away,
        })),
      }),
      code: 'P7_' + i,
      profile: profiles[i],
    }));
  const digest = createHash('sha256').update(JSON.stringify(plans)).digest('hex');
  await resetPhase1Fixtures(
    url,
    mode === 'browser' ? (process.env.E2E_RESET_ACK ?? '') : 'RESET_ISOLATED_TEST_DATABASE',
  );
  const pool = new Pool({ connectionString: url });
  const accounts = {
    manager: randomUUID(),
    reviewer: randomUUID(),
    officer: randomUUID(),
    admin: randomUUID(),
    other: randomUUID(),
    revoked: randomUUID(),
  };
  const seasons = [];
  const scorers: { id: string; code: string; shirt: number; club: string }[] = [];
  const password = 'Synthetic PHASE 7 ' + randomUUID();
  try {
    const sql = await pool.connect();
    try {
      await sql.query('BEGIN');
      const hash = await new SecurityPrimitivesService().hashPassword(password);
      for (const [name, id] of Object.entries(accounts)) {
        await sql.query(
          'INSERT INTO account(id,personnel_code,full_name,username,password_hash,must_change_password) VALUES($1,$2,$3,$4,$5,false)',
          [id, 'P7_' + name.toUpperCase(), 'Synthetic ' + name, 'phase7.' + name, hash],
        );
      }
      await sql.query(
        "INSERT INTO system_role_assignment(id,account_id,role_code,granted_by,granted_at) VALUES(gen_random_uuid(),$1,'SYSTEM_ADMINISTRATOR',$1,now())",
        [accounts.admin],
      );
      for (const [i, plan] of plans.entries()) {
        const p = plan.profile;
        const count =
          p === 'empty'
            ? 0
            : p === 'ranking' || p === 'complete' || p === 'paginated'
              ? plan.fixtures.length
              : 1;
        if (p === 'paginated' && clubCount !== 20) throw new Error('Full roster required.');
        const { season, roster } = await seedLeague(
          sql,
          accounts.officer,
          accounts.reviewer,
          plan,
          // seedLeague derives player codes from offset × roster length.
          sizes[i] !== clubCount ? i * 20 : i,
          'R' + i,
          count,
          p === 'postponed',
          p === 'draw' ? '0-0' : p === 'twoNil' ? '2-0' : '1-0',
          sizes[i],
          p === 'paginated' ||
            p === 'missingFinding' ||
            p === 'missingSnapshot' ||
            p === 'conflict' ||
            p === 'ranking' ||
            p === 'transfer'
            ? p
            : 'standard',
        );
        if (p === 'paginated')
          scorers.push(...roster.filter((r) => r.shirt === 2 || r.shirt === 3));
        seasons.push(season);
        for (const actor of [
          accounts.manager,
          accounts.reviewer,
          accounts.officer,
          ...(i ? [accounts.other] : []),
        ]) {
          await sql.query(
            'INSERT INTO season_role_assignment(id,account_id,season_id,role_code,granted_by,granted_at) VALUES(gen_random_uuid(),$1,$2,$3,$4,now())',
            [
              actor,
              season.seasonId,
              actor === accounts.officer ? 'RESULTS_OFFICER' : 'SEASON_MANAGER',
              accounts.admin,
            ],
          );
        }
      }
      await sql.query('COMMIT');
    } catch (error) {
      await sql.query('ROLLBACK');
      throw error;
    } finally {
      sql.release();
    }
  } finally {
    await pool.end();
  }
  await initializeStatistics(
    url,
    seasons.filter((_, i) => profiles[i] !== 'empty').map((s) => s.seasonId),
  );
  if (mode === 'browser') process.env.PHASE7_BROWSER_PASSWORD = password;
  return { accounts, seasons, digest, scorers };
}
