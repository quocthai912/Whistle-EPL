module.exports = {
  ...require('./jest.integration.config.cjs'),
  testPathIgnorePatterns: ['/node_modules/'],
  testMatch: ['<rootDir>/tests/integration/phase-5-eligibility-reviews.spec.ts'],
};
