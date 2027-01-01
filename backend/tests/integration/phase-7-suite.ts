import { phase7Target } from '../fixtures/phase-7-environment';
export { seedReports } from '../fixtures/phase-7-season';
const dedicated =
  new URL(process.env.TEST_DATABASE_URL!).pathname === '/whistle_test_phase7_integration';
if (dedicated || process.env.REQUIRE_PHASE7_INTEGRATION === 'true') phase7Target('integration');
export const reportSuite = dedicated ? describe : describe.skip;
