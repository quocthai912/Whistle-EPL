module.exports = {
  ...require('./jest.config.cjs'),
  testMatch: [
    '<rootDir>/tests/integration/**/*.spec.ts',
    '<rootDir>/tests/integration/phase-3-*.spec.ts',
  ],
  // T053 graduated with the T055–T058 HTTP implementation.
  testPathIgnorePatterns: ['/node_modules/'],
  testTimeout: 20000,
  setupFiles: ['<rootDir>/tests/fixtures/integration-environment.ts'],
};
