# PHASE 6 · US1 season lookup

Local verification used review base `9d5a0360960244d17b1a9e079799be1320c20511`, 2026-12-21 (+07).
Scope covers T020–T024, [US1](../../../specs/006-phase-6-competition-lookup/spec.md),
[REST](../../../specs/006-phase-6-competition-lookup/contracts/rest.md) and
[UI](../../../specs/006-phase-6-competition-lookup/contracts/ui.md).
Published on `refs/heads/feat/phase-6-season-lookup` in
[5884a5cbf9c652b163ef50c94a7244df9fc1be2c](https://github.com/quocthai912/Whistle-EPL/commit/5884a5cbf9c652b163ef50c94a7244df9fc1be2c).
The live ref matched the implementation commit and all 16 changed files at verification.
Its tree was `455271a5b8d854698a1e9f2f28f01889eed00433`.
The backend and frontend source trees were `bf83bcd51d2ce5d0adee3e6b880fb459725c9b73`
and `9ce212fe510446c4ac06617a9de47131263948ba`. The migrations tree
`e262b11a6caa1affd6c97a4cb59172bd68e58bdd` was unchanged from the review base.
These local checks do not establish hosted CI, merge, deployment or PHASE 6 acceptance.

## Task evidence · 2026-12-21 (+07)

| Approved task and Issue | Evidence for its single criterion |
|---|---|
| [T020 · #325](https://github.com/quocthai912/Whistle-EPL/issues/325) | The HTTP contract failed with 404 before wiring. All five PostgreSQL tests now pass, covering 103 seasons, midnight rollover, insertion locking, missing sources and unchanged records. |
| [T021 · #326](https://github.com/quocthai912/Whistle-EPL/issues/326) | The season reader locks discovery and selected seasons, chooses the default before paging and separates approved clubs and published rounds and fixtures from configured size. Five HTTP tests passed. |
| [T022 · #327](https://github.com/quocthai912/Whistle-EPL/issues/327) | The two GET routes enforce allowlists and shared metadata. HTTP tests passed for 400, 404, 409 and 503 responses and equal anonymous and session projections. |
| [T023 · #328](https://github.com/quocthai912/Whistle-EPL/issues/328) | The approved selector and overview retain the explicit season across six pages, show Vietnam dates and distinguish missing and failed reads. Chrome and Edge checks passed at three widths with synthetic responses. |
| [T024 · #329](https://github.com/quocthai912/Whistle-EPL/issues/329) | Five PostgreSQL integration tests and thirteen frontend tests passed, including selection beyond row 100, independent URL navigation and empty, missing and failed sources. |

GitHub verified 24 CLOSED / 45 OPEN, including #325–#329 with 5/5 criteria checked. Each of the five Issues was read back as CLOSED/COMPLETED with one pinned evidence comment and the completed label replacing ready-for-agent. All other body text was preserved.

## HTTP and PostgreSQL

Node 24.14.0, pnpm 10.33.2, isolated loopback PostgreSQL 17.11 with repository migrations,
UTC database timezone, NODE_ENV=test and a dedicated TEST_DATABASE_URL matching the
PHASE 6 integration guard. The fixture resets that test database. Keep DATABASE_URL unset.

`pnpm --filter @whistle-epl/backend test:integration --runTestsByPath tests/integration/phase-6-seasons.integration.spec.ts`

- Before wiring, discovery and detail expected 200 and received 404. The race setup initially
  lacked an explicit UUID. The database rejected mutation of an immutable approval during fault
  setup, so the final fixture removes the schedule approval pointer while retaining fixtures.
- Final result **5/5 passed** through the Nest application module, global envelope and safe filter.
  Empty returned null default. The 103-season fixture returned 100 then MAIN, NEXT-A, NEXT-B
  ascending. Its default was MAIN through 16:59:59 UTC on 1 January 2027. At 17:00 UTC
  the previous basis returned 409 and fresh discovery selected NEXT-A. Before every start,
  discovery selected H001. A reader blocked on concurrent creation and returned the committed season.
- H001 remained CLOSED with zero approved clubs, rounds and fixtures. MAIN had 8 approved
  clubs, 21 published rounds, 21 fixtures and configured size 8. Anonymous and session-cookie
  projections matched. Invalid queries/IDs returned 400, missing target 404, inconsistent
  schedule 503 DEPENDENCY_UNAVAILABLE while discovery remained successful.
  Season and session rows and audit, command receipt and regulation version counts were
  unchanged across the seeded reads.

## UI and review

`pnpm --filter @whistle-epl/frontend test:unit tests/phase-6-seasons.test.tsx tests/phase-6-public-read.test.tsx`

- The initial route did not render the expected Mùa 103 heading. Final result **13/13 passed**.
  The tests exercise the router and DOM with synthetic HTTP responses, including six discovery
  pages, an independent URL page, selection outside the current page, missing and failed reads,
  empty discovery, Vietnam time and retained calendar dates. The six-page test exceeded the
  default five seconds on this host (5.93 s). Its local budget is 15 seconds.
  The initial navigation assertion waits up to 5 seconds. One worker startup timed out
  under concurrent checks. The subsequent complete run took 118.02 seconds.
- Reused [T002](ui-review.md) boards 1 and 11, public navigation, AdminSelect, date formatting
  and public traversal. Controls precede the season facts and actual counts. The configured
  size has its own label. Protected routes and shared controls were unchanged.
- Local production bundle, synthetic HTTP responses, Chrome and Edge at 360×800, 768×1024
  and 1366×768. Each resolved the default, opened the selector by keyboard, advanced to
  page two and kept the selected heading. Document widths matched the viewports.
  These targeted checks do not replace the later integrated browser campaign.
- Backend and frontend typechecks, changed-source ESLint, Prettier and Vite build passed.
  Vite warned about chunks larger than 500 kB.

## [PR #382](https://github.com/quocthai912/Whistle-EPL/pull/382) follow-up

The preceding results describe the original publication. Review of `f544a20` reproduced
a stale default when navigating home after the server default changed. The production
bundle now resolves the fresh default in Chrome and Edge with simulated responses.
The two frontend suites above passed 14/14 tests including this navigation.

Before admission control, a tenth simultaneous discovery entered the transaction path.
The per-process limit now permits nine discoveries in the existing ten-connection pool.
Excess discovery receives 503 TRANSACTION_UNAVAILABLE before acquiring locks.
The PostgreSQL suite above passed 6/6 tests. With nine shared collection readers held,
an independent transaction acquired an exclusive Season lock. Discovery resumed after
release. Conflicting locks can still wait and other traffic can use the remaining slot.
This check does not establish mixed-load performance or HQ-01/HQ-03 acceptance.

`pnpm --filter @whistle-epl/backend test:unit --runTestsByPath tests/unit/phase-6-public-execution.spec.ts`
passed 14/14 tests, including release of capacity after failure.

[PR #383](us2.md#pr-383-follow-up) extended this admission limit to all public reads sharing the pool. The discovery-only result above describes PR #382.
