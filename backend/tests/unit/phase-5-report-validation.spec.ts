import { validReportMinute } from '../../src/match-results/report-validation';

describe('report event minutes under D065', () => {
  test.each([
    [1, 0],
    [45, 2],
    [45, 999],
    [90, 20],
  ])('accepts %i+%i without an invented added-time cap', (main, added) => {
    expect(validReportMinute(main, added)).toBe(true);
  });
  test.each([
    [0, 0],
    [91, 0],
    [46, 1],
    [44, 1],
    [45, -1],
    [45.5, 0],
    [45, 0.5],
  ])('rejects malformed %i+%i', (main, added) => {
    expect(validReportMinute(main, added)).toBe(false);
  });
});
