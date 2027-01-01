import { phase7Target } from '../../backend/tests/fixtures/phase-7-environment';

export function reportBrowserMode(env: NodeJS.ProcessEnv) {
  if (env.PHASE7_K6 !== undefined && (env.PHASE7_K6 !== '1' || env.PHASE7_TIMING !== '1'))
    throw new Error('HQ-04 handoff requires timing mode.');
  const target = new URL(env.E2E_TEST_DATABASE_URL ?? '');
  if (
    env.PHASE7_TIMING === undefined &&
    env.PHASE7_BROWSER === undefined &&
    target.pathname !== '/whistle_test_browser_phase7'
  )
    return false;
  if (
    env.PHASE7_BROWSER !== '1' ||
    Object.keys(env).some((key) => key.startsWith('PHASE6_')) ||
    !/^https:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(env.E2E_BASE_URL ?? '')
  )
    throw new Error('Select only PHASE 7 with trusted local HTTPS.');
  phase7Target('browser', env);
  if (
    env.PHASE7_TIMING !== undefined &&
    (env.PHASE7_TIMING !== '1' || Object.keys(env).some((key) => /^PHASE7_.*_ONLY$/.test(key)))
  ) {
    throw new Error('HQ-04 requires the dedicated timing fixture.');
  }
  return true;
}
export async function prepareReportBrowser() {
  if (
    !reportBrowserMode(process.env) ||
    process.env.E2E_RESET_ACK !== 'RESET_ISOLATED_TEST_DATABASE'
  )
    throw new Error('Expected explicit PHASE 7 reset acknowledgement.');
  const { seedReports } = await import('../../backend/tests/fixtures/phase-7-season');
  if (process.env.PHASE7_TIMING === '1') {
    const {
      seasons: [season],
      digest,
    } = await seedReports('browser', ['timing']);
    if (season.matches.length !== 380 || season.clubs.length !== 20)
      throw new Error('Incomplete HQ-04 fixture');
    process.env.PHASE7_SEASON_ID = season.seasonId;
    process.env.PHASE7_DIGEST = digest;
    console.log('HQ-04 fixture', digest);
    return;
  }
  // Each browser mutates a separate complete season. Preserve the US1 download fixture.
  const seed =
    process.env.PHASE7_REGRESSION_ONLY === '1'
      ? await seedReports('browser', ['summary', 'summary', 'summary'], 4)
      : process.env.PHASE7_SUMMARY_ONLY === '1'
        ? await seedReports('browser', ['summary', 'summary'], 4)
        : process.env.PHASE7_RANKING_ONLY === '1'
          ? await seedReports('browser', ['ranking', 'ranking'], 4)
          : await seedReports(
              'browser',
              [
                'paginated',
                'empty',
                'ranking',
                'ranking',
                'summary',
                'summary',
                'summary',
                'summary',
              ],
              20,
            );
  const seasonRef = (s: (typeof seed.seasons)[number], index: number) => ({
    seasonId: s.seasonId,
    matchId: s.matches[0].matchId,
    code: 'P7_' + index,
  });
  if (process.env.PHASE7_REGRESSION_ONLY === '1') {
    const unrelated = seasonRef(seed.seasons[0], 0);
    process.env.PHASE7_REGRESSION = JSON.stringify([
      { primary: seasonRef(seed.seasons[1], 1), unrelated },
      { primary: seasonRef(seed.seasons[2], 2), unrelated },
    ]);
    process.env.PHASE7_SUMMARY = '[]';
    process.env.PHASE7_RANKING = '[]';
  } else if (process.env.PHASE7_SUMMARY_ONLY === '1') {
    process.env.PHASE7_SUMMARY = JSON.stringify(seed.seasons.map((s, i) => seasonRef(s, i)));
    process.env.PHASE7_RANKING = '[]';
    process.env.PHASE7_REGRESSION = '[]';
  } else if (process.env.PHASE7_RANKING_ONLY === '1') {
    process.env.PHASE7_RANKING = JSON.stringify(
      seed.seasons.map((s) => ({ seasonId: s.seasonId, matchId: s.matches[0].matchId })),
    );
    process.env.PHASE7_SUMMARY = '[]';
    process.env.PHASE7_REGRESSION = '[]';
  } else {
    const unrelated = seasonRef(seed.seasons[0], 0);
    process.env.PHASE7_RANKING = JSON.stringify(
      seed.seasons
        .slice(2, 4)
        .map((s) => ({ seasonId: s.seasonId, matchId: s.matches[0].matchId })),
    );
    process.env.PHASE7_SUMMARY = JSON.stringify(
      seed.seasons.slice(4, 6).map((s, offset) => seasonRef(s, 4 + offset)),
    );
    process.env.PHASE7_REGRESSION = JSON.stringify(
      seed.seasons.slice(6, 8).map((s, offset) => ({
        primary: seasonRef(s, 6 + offset),
        unrelated,
      })),
    );
  }
  process.env.PHASE7_SCORERS = JSON.stringify(seed.scorers);
  process.env.PHASE7_EMPTY_ID = seed.seasons[1].seasonId;
  console.log('PHASE 7 plan digest', seed.digest);
  process.env.PHASE7_SEASON_ID = seed.seasons[0].seasonId;
}
