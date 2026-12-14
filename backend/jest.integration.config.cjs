module.exports = {
  ...require('./jest.config.cjs'),
  testMatch: [
    '<rootDir>/tests/integration/**/*.spec.ts',
    '<rootDir>/tests/integration/phase-3-*.spec.ts',
  ],
  // T047 is an expected-RED test-first authoring suite for deferred T048-T052;
  // run explicitly via jest.t047.config.cjs or INCLUDE_EXPECTED_RED=1 until T048/T049 land.
  testPathIgnorePatterns:
    process.env.INCLUDE_EXPECTED_RED === '1'
      ? ['/node_modules/']
      : ['/node_modules/', 'phase-5-reconciliation\\.spec\\.ts$'],
  testTimeout: 20000,
  setupFiles: ['<rootDir>/tests/fixtures/integration-environment.ts'],
};
