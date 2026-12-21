# PHASE 6 · US1 season lookup

Local working tree based on `9d5a0360960244d17b1a9e079799be1320c20511`, 2026-12-21 (+07).
Scope covers T020–T024, [US1](../../../specs/006-phase-6-competition-lookup/spec.md),
[REST](../../../specs/006-phase-6-competition-lookup/contracts/rest.md) and
[UI](../../../specs/006-phase-6-competition-lookup/contracts/ui.md).
No publication, Issue closure or Phase acceptance is asserted.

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
