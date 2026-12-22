# PHASE 6 · US4 seasonal player lookup

Local verification on 2026-12-22 (+07) from `423650fd02d1481bc05802f42e07889fafe9056f`.
Scope covers [T037–T042](../../../specs/006-phase-6-competition-lookup/tasks.md),
[US4](../../../specs/006-phase-6-competition-lookup/spec.md), the [REST contract](../../../specs/006-phase-6-competition-lookup/contracts/rest.md),
[execution](../../../specs/006-phase-6-competition-lookup/contracts/execution.md) and [approved UI](ui-review.md).
No schema or migration changes. PHASE 6 remains IN_PROGRESS. Publication, GitHub Issue reconciliation, hosted CI, load qualification and Phase acceptance are separate.

## Environment and reproduction

Node 24.14.0, pnpm 10.33.2, isolated PostgreSQL 17.11 with 32 migrations and UTC database time zone.
The integration suites reset their dedicated test database. Use the [quickstart](../../../specs/006-phase-6-competition-lookup/quickstart.md) safety checks with `NODE_ENV=test`, `REQUIRE_PHASE6_INTEGRATION=true`, `TEST_DATABASE_URL` pointing to an isolated database named `whistle_test_phase6_integration_us4` and `DATABASE_URL` unset.

```sh
pnpm --filter @whistle-epl/backend test:integration --runTestsByPath tests/integration/phase-6-players.integration.spec.ts tests/integration/phase-6-player-races.integration.spec.ts tests/integration/phase-6-club-writers.integration.spec.ts
pnpm --filter @whistle-epl/frontend test:unit --run tests/phase-6-players.test.tsx tests/phase-6-clubs.test.tsx tests/phase-6-matches.test.tsx --no-isolate
```

## Results

- T037–T039. The first HTTP request failed with 404 before the routes existed. Both player contract tests now pass. A repeat run with P20 and P21 sharing a name confirmed ascending UUID ties for both sort directions and exact traversal over 21 players. Anonymous and authenticated reads return the same public projection, including U21 without an assessment. No homegrown field or private registration/version key is present. A club A filter and a literal decomposed B name match one player with A → B → A periods, two season goals and one goal for each club. Both A aliases remain explainable under a B filter. Stats-only and erroneous-only targets return 404. A missing statistical row yields zero only after verification. A second season distinguishes no match, STATISTICS_NOT_READY and DEPENDENCY_UNAVAILABLE.
- T040–T041. The initial router test found no player detail link. All five player tests now pass, including count navigation, calendar dates, historical contributions without extra profile links, error recovery, retained filters after BASIS_CHANGED and a late response after season change. A regression test caught loss of sub-minute precision and now verifies 07:00:45.123 Vietnam time. All 22 tests across players, clubs and matches passed together. The club and player routes share list/detail controls. The schedule retains its pairing-based options while players enumerate seasonal clubs.
- T042. Five player race tests and one shared club writer regression passed, bringing the integration total to 8/8. The blocker observes the actual PostgreSQL writer waiting for the registration row, then the public reader waiting for the writer's Season lock. After release the public detail equals a fresh read for transfer, paired reschedule, termination, approved shirt correction and recorded error (404). The transfer and return at 2026-12-15 and 2027-02-01 00:00 UTC change representatives at the exact boundary, invalidate the previous page token and agree with the preceding nextChangeAt. Under an unchanged fixture and clock the A/B/C counts of 21/1/0 agree with the independently specified complete roster sets.
- The PostgreSQL driver emitted a deprecation warning about overlapping queries on a client. No database repair or production data was used.

## UI inspection

The [T002 audit](ui-review.md) covers the list, detail and club-count flow. Local Playwright checks used a built frontend and synthetic public responses in Chrome and Edge at 360×800, 768×1024 and 1366×768. Both routes fit each viewport without document-level horizontal overflow. The checks covered portrait fallback, filter labels, contextual names, registration periods and season/club totals. HTTP and database behavior were checked separately from the browser fixtures.

## Final checks and review

The complete PHASE 6 backend unit selection passed 87/87 across eight suites with `pnpm --filter @whistle-epl/backend test:unit phase-6-`. Workspace `pnpm typecheck` passed, including the E2E TypeScript project. ESLint emitted no diagnostics for the changed TypeScript files. The scoped review against the initial working tree addressed shared goal projection, explicit link checks, sub-minute period formatting, order and UUID ties, and late-response isolation. No new US4 remediation task was identified. T043–T069 remain outside this change.
