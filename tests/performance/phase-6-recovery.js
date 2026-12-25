// Isolated fault probe only. The local proxy fails the first page-one request
// in each group once. Do not use this short scenario for HQ-01 or HQ-03.
import lookup from './phase-6-lookups.js';

export const options = {
  scenarios: {
    lookup: { executor: 'per-vu-iterations', vus: 1, iterations: 20, maxDuration: '3m' },
  },
  thresholds: {
    'http_reqs{status:200}': ['count==20'],
    'http_reqs{status:400}': ['count==0'],
    'http_reqs{status:503}': ['count==5'],
    lookup_errors: ['count==5'],
  },
};

export default lookup;
