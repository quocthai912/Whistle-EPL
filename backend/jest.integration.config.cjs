module.exports = {
  ...require('./jest.config.cjs'),
  testMatch: [
    '<rootDir>/tests/integration/**/*.spec.ts',
    '<rootDir>/tests/integration/phase-3-*.spec.ts',
  ],
  // T053 is an expected-RED test-first authoring suite for deferred T055-T058 HTTP review endpoints;
  // run explicitly via jest.t053.config.cjs or INCLUDE_EXPECTED_RED=1 until T056-T058 land.
  testPathIgnorePatterns:
    process.env.INCLUDE_EXPECTED_RED === '1'
      ? ['/node_modules/']
      : ['/node_modules/', 'phase-5-eligibility-reviews\\.spec\\.ts$'],
  testTimeout: 20000,
  setupFiles: ['<rootDir>/tests/fixtures/integration-environment.ts'],
};
