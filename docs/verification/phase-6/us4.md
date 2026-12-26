# PHASE 6 · US4 seasonal player lookup

Local verification on 2026-12-22 (+07) from `423650fd02d1481bc05802f42e07889fafe9056f`.
Scope covers [T037–T042](../../../specs/006-phase-6-competition-lookup/tasks.md),
[US4](../../../specs/006-phase-6-competition-lookup/spec.md), the [REST contract](../../../specs/006-phase-6-competition-lookup/contracts/rest.md),
[execution](../../../specs/006-phase-6-competition-lookup/contracts/execution.md) and [approved UI](ui-review.md).
No schema or migration changes. PHASE 6 remains IN_PROGRESS. Hosted CI, merge, load qualification and Phase acceptance are separate.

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

## Publication and tracker reconciliation

On 2026-12-22 (+07), `refs/heads/feat/phase-6-player-lookup` resolved to [d07f29b044b7e60b5a11e25448a3c63578adaaf1](https://github.com/quocthai912/Whistle-EPL/commit/d07f29b044b7e60b5a11e25448a3c63578adaaf1). All 25 changed files relative to the original review base matched the published tree. All 493 tracked backend and frontend source and test files were unchanged from the tested working tree. The documentation synchronization commit is separate from that publication.

| Task and Issue | Implementation | Criterion evidence | Comment |
|---|---|---|---|
| [T037 · #342](https://github.com/quocthai912/Whistle-EPL/issues/342) | [ab2ce91](https://github.com/quocthai912/Whistle-EPL/commit/ab2ce91ed824ec3030416d45bc78bbaa34bdde38) | The initial 404 became 2/2 passing HTTP contracts covering 21 players, independent name and club filters, calendar dates, anonymous and signed-in U21 privacy, and distinct insufficient and failed sources. | [Verified](https://github.com/quocthai912/Whistle-EPL/issues/342#issuecomment-7952180060) |
| [T038 · #343](https://github.com/quocthai912/Whistle-EPL/issues/343) | [ab2ce91](https://github.com/quocthai912/Whistle-EPL/commit/ab2ce91ed824ec3030416d45bc78bbaa34bdde38) | Grouped approved memberships supply the representative, aliases, next boundary and qualified portraits. One verified statistical snapshot supplies goals and combined club contributions. Both HTTP contracts and five temporal and writer tests passed. | [Verified](https://github.com/quocthai912/Whistle-EPL/issues/343#issuecomment-7952192434) |
| [T039 · #344](https://github.com/quocthai912/Whistle-EPL/issues/344) | [ab2ce91](https://github.com/quocthai912/Whistle-EPL/commit/ab2ce91ed824ec3030416d45bc78bbaa34bdde38) | Both HTTP contracts passed for the public list and detail, including season isolation, roster qualification independent of statistics and stable traversal. Transfer and return boundaries invalidated stale tokens. | [Verified](https://github.com/quocthai912/Whistle-EPL/issues/344#issuecomment-7952209758) |
| [T040 · #345](https://github.com/quocthai912/Whistle-EPL/issues/345) | [b7ab23e](https://github.com/quocthai912/Whistle-EPL/commit/b7ab23e1a18d390cb60222b98b813f2eed36d9c3) | The approved T002 player list and detail showed contextual names, periods, portrait fallback and separate season and club totals. Chrome and Edge passed at 360×800, 768×1024 and 1366×768 with synthetic HTTP responses. | [Verified](https://github.com/quocthai912/Whistle-EPL/issues/345#issuecomment-7952221951) |
| [T041 · #346](https://github.com/quocthai912/Whistle-EPL/issues/346) | [b7ab23e](https://github.com/quocthai912/Whistle-EPL/commit/b7ab23e1a18d390cb60222b98b813f2eed36d9c3) | All five player tests and 22/22 combined player, club and match tests passed. Coverage includes count navigation, precise times, aliases, contributions without extra profile links, errors, late responses and basis restart. | [Verified](https://github.com/quocthai912/Whistle-EPL/issues/346#issuecomment-7952234531) |
| [T042 · #347](https://github.com/quocthai912/Whistle-EPL/issues/347) | [ff12c84](https://github.com/quocthai912/Whistle-EPL/commit/ff12c844369a8045599197af69e7203bb705a700) | All five PostgreSQL tests passed for transfer, paired rescheduling, termination, retained and erroneous corrections, exact boundaries and distinct A/B/C roster counts of 21/1/0. | [Verified](https://github.com/quocthai912/Whistle-EPL/issues/347#issuecomment-7952246507) |

GitHub read-back verified all six Issues CLOSED with reason COMPLETED. All six acceptance criteria are checked. Each Issue has the completed label, no ready-for-agent label and one pinned completion comment. The original descriptions outside the acceptance marks, titles, assignees and dependencies were preserved. The PHASE 6 Task register totals 42 CLOSED and 27 OPEN. PHASE 6 remains IN_PROGRESS.

## PR #385 follow-up · 2026-12-22 (+07)

Reviewed against `bec1e8e`. The original publication and Issue evidence above remain pinned to their tested versions.

- [Player traversal](https://github.com/quocthai912/Whistle-EPL/commit/c9c2e5b4c31b07d994d1b1df57c0b2baf98e5b30) initially returned 409 for page 2 after an unrelated registration replacement. The PostgreSQL regression now gets 200 for the unaffected query and 409 for the query containing the replaced registration outside page 1, even when the public values are identical. All three player HTTP contracts passed. Season-wide validation remains in place.
- [Club choices](https://github.com/quocthai912/Whistle-EPL/commit/f3257d27bcdc00e45a9695c04449941bd2501c98) initially omitted a newly approved club on refresh. All 23 player, club and match UI tests passed after the fix. Chrome and Edge showed the new option and retained the draft search at all three viewport sizes above with synthetic responses.
- Local checks passed for the 87 PHASE 6 backend unit tests, backend and frontend typechecks, Prettier and ESLint on changed TypeScript files, and Git whitespace checks. The README table now leaves the current counts to its status summary.

## T072 local verification

On 2026-12-26 (+07), the [public HTTP test](../../../backend/tests/integration/phase-6-players.integration.spec.ts) first observed 2 season goals with the original seed. A separate scenario now records two goals for A on December 10, three for B on December 16 and one for A on February 2 after the return. Each appearance uses the registration valid at kickoff. The default scenario still verifies the earlier 1/1 split.

With the clock on February 3, 2027, filtering by A returned P01 once. The list and detail agreed on three stints (ended, ended, active), six season goals and two club totals of three each. The dedicated PostgreSQL run passed 18/18 tests across the player, player race, statistics and fixture seed suites in 199.133 seconds with a 120-second Jest limit per test. This verifies functional behavior only.
