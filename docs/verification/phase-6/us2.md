# PHASE 6 · US2 published fixtures and results

Local checks on 2026-12-21 (+07), starting from `bc464ed2225045fd8a5fb819ce9265ad04bdf835`.
Scope is [T025–T030](../../../specs/006-phase-6-competition-lookup/tasks.md),
[US2](../../../specs/006-phase-6-competition-lookup/spec.md) and the
[public HTTP contract](../../../specs/006-phase-6-competition-lookup/contracts/rest.md).
Publication and tracker results are recorded below. Hosted CI, performance and Phase acceptance remain separate.

## HTTP and PostgreSQL

Node 24.14.0 and pnpm 10.33.2. Both suites use the Nest application and guarded
PHASE 6 fixture. Use only a disposable migrated loopback PostgreSQL database
with a name starting with `whistle_test_phase6_integration`, UTC timezone,
`TEST_DATABASE_URL` set, `NODE_ENV=test` and `DATABASE_URL` unset. Tests reset that database.

```sh
pnpm --filter @whistle-epl/backend test:integration --runTestsByPath tests/integration/phase-6-matches.integration.spec.ts tests/integration/phase-6-match-races.integration.spec.ts
```

Both tests passed. The pg driver emitted a concurrent client.query deprecation warning.

- **T025** initially returned 404 for schedule. After wiring, the first run used the
  cluster default Asia/Bangkok and exposed a seven-hour timestamp shift. Setting the
  isolated database to UTC restored the declared fixture instants without changing the oracle.
- **T026** verified four progression states, an ended fixture with null result, the
  confirmed 1–0 with actual UTC times, safe descriptions and absence of private report fields.
  Current times use only allocated revisions. Previous timing is the last earlier approved
  allocation when present. The returned fixture retains that history.
- **T027** compared all 21 fixtures with pages of 20 and 1, checked both sides of
  the club predicate, round intersection, inclusive/exclusive instants, nulls last in
  both directions, wrong-season and unpublished detail, malformed filters, 409 before
  page bounds and invalid required source before 409. Within a round the immutable
  pairing key is home and away Club UUID followed by Match UUID.
- **T030** used controlled relational changes under the exclusive Season lock.
  Each public detail read had to wait for the writer as observed through PostgreSQL
  blocking PIDs. The read matched a fresh post-commit detail for adjustment, release,
  reallocation and confirmed correction from 1–0 to 0–0. The pending change retained
  the old official value. The old page token failed after publication. PostgreSQL
  rejected an initial attempt to clear an official pointer, so the fixture creates
  a correction referencing the outgoing version. These are controlled writes, not
  end-to-end exercises of the protected approval commands. Read-only comparisons
  cover Match, revision, report, season, session, audit and receipt rows separately
  from fixture writes.

## UI and review

The [T002 approval](ui-review.md) covers the three viewer routes. The selected season
and its navigation remain in the shared shell. Filters precede the fixture list.
Cards keep teams together and distinguish historical, scheduled and actual times.
The existing date controls, selectors, pagination and logo fallback are reused.
Club choices come from selected-season published pairings, independently paged at 100.

```sh
pnpm --filter @whistle-epl/frontend test:unit --run tests/phase-6-matches.test.tsx
```

- **T028** verified Chrome and Edge with synthetic HTTP responses at 360×800,
  768×1024 and 1366×768. The browser applied a round filter, navigated to matches and opened an official result. Schedule, matches and detail fit the viewport at all six combinations.
- **T029** initially could not find the postponed state on the empty route. All
  five router tests passed for whole Vietnam days, historical and official timing,
  changed-basis traversal, retry, missing detail and a late response after changing seasons.
- Standards review led to shared Nest test setup and comparison of record contents.
  Spec review led to page size selection, recovery on changed club choice data,
  and explicit empty and late-response checks.

## Publication and tracker reconciliation

The live [feature branch](https://github.com/quocthai912/Whistle-EPL/tree/feat/phase-6-match-lookup)
matched [dcb29c88af50bba070ec8a29a5666859b3999adb](https://github.com/quocthai912/Whistle-EPL/commit/dcb29c88af50bba070ec8a29a5666859b3999adb)
on 2026-12-21 (+07). All 15 changed files matched the published tree
`9ff497df31398adb9b70a86463ad3c1142606250`. Backend and frontend source trees were
`14feed4140da1a893dc02431203dfc3e22df9b4b` and `928ebf0c0addd3266e361bb7e73b46d66cc42f3c`.
The migration tree remained `e262b11a6caa1affd6c97a4cb59172bd68e58bdd`.
Local backend and frontend type checks, scoped ESLint and Prettier passed.
This synchronization is separate from the tested publication.

| Task and Issue | Implementation | Criterion evidence |
|---|---|---|
| [T025 · #330](https://github.com/quocthai912/Whistle-EPL/issues/330) | [2645f56](https://github.com/quocthai912/Whistle-EPL/commit/2645f56d1c83ae0395c181d352151d5b7147ccd6) | The schedule test initially returned 404. The passing PostgreSQL contract covers all 21 fixtures, current-time boundaries, four states and private-field exclusion. |
| [T026 · #331](https://github.com/quocthai912/Whistle-EPL/issues/331) | [2645f56](https://github.com/quocthai912/Whistle-EPL/commit/2645f56d1c83ae0395c181d352151d5b7147ccd6) | Scheduling and Results expose approved allocations, historical slots and current confirmed scores. Integration checks passed for null and official results including actual UTC times. |
| [T027 · #332](https://github.com/quocthai912/Whistle-EPL/issues/332) | [2645f56](https://github.com/quocthai912/Whistle-EPL/commit/2645f56d1c83ae0395c181d352151d5b7147ccd6) | HTTP checks passed for 20+1 traversal, season mismatch, conjunctive filters, null-last ordering and source integrity before basis mismatch. |
| [T028 · #333](https://github.com/quocthai912/Whistle-EPL/issues/333) | [244de49](https://github.com/quocthai912/Whistle-EPL/commit/244de49c40081460c576ba6c19e69ae0a99248da) | Chrome and Edge displayed schedule, matches and detail at three widths with synthetic responses. Router checks covered Vietnam days and retry. |
| [T029 · #334](https://github.com/quocthai912/Whistle-EPL/issues/334) | [244de49](https://github.com/quocthai912/Whistle-EPL/commit/244de49c40081460c576ba6c19e69ae0a99248da) | Five router tests passed, including historical timing, missing detail, basis reset and late responses after a season change. |
| [T030 · #335](https://github.com/quocthai912/Whistle-EPL/issues/335) | [fae5f1b](https://github.com/quocthai912/Whistle-EPL/commit/fae5f1b6adc8ccfc3ea56474ef53b062f4ba88cc) | Four controlled PostgreSQL writer races passed for adjustment, postponement, return and result correction. Read-only snapshots matched. Protected command workflows were outside this test. |

GitHub read-back verified #330–#335 CLOSED/COMPLETED with 6/6 criteria checked. Each Issue retained its original body outside the acceptance checkbox, title and assignees. Each has one pinned evidence comment and the `completed` label in place of `ready-for-agent`. The 69 Task Issues total 30 closed and 39 open. PHASE 6 remains IN_PROGRESS.

## PR 383 follow-up

The [review](https://github.com/quocthai912/Whistle-EPL/pull/383#pullrequestreview-6443588570)
covered `9433d28`. The original publication results above are historical.
The first T030 comparison sampled row contents only after the raced reads.
The original controlled writes also supplied their own lock. The follow-up
adds independent checks for both gaps.

- **Admission** · With nine public operations held, a further match request
  previously returned 200. Public reads now share a per-process limit of nine
  on the ten-connection pool. The mixed saturation test held season discovery
  and selected-season operations, observed 503 for matches, schedule and discovery,
  acquired an exclusive lock on another season and resumed reads after release.
  This reserves capacity against public reads only. It does not establish load targets.
- **Refresh** · The match refresh and retry actions reload the club selector
  while keeping the form mounted. The new regression starts empty, publishes
  fixtures, refreshes, checks that the draft round survives and finds the club
  in the dropdown. Chrome and Edge repeated this sequence with simulated HTTP
  responses and opened match details at all three viewport sizes above.
- **No read writes** · The controlled writer now snapshots its own final rows
  inside the transaction before starting each competing detail request. The
  committed rows immediately after the response must equal that snapshot,
  including existing records and both schedule proposals and versions.
  The list comparison and baseline counts remain in place.
- **Real approval** · [The UC14 test](../../../backend/tests/integration/phase-6-schedule-approval.integration.spec.ts)
  creates and submits adjustments through HTTP. The test holds only a shared
  Match row lock. PostgreSQL must show the actual approval waiting for Match
  and the public GET waiting for that writer on Season. Releasing the blocker
  must yield the approved response for adjustment, postponement and return.
  Pending proposals leave the old view intact. The official pointer correction
  case remains a controlled PostgreSQL race, separate from this UC14 workflow.
- **CI** · The old job's generic database skipped the lookup suites. The
  [required PostgreSQL job](../../../.github/workflows/ci.yml) now creates a
  second database, runs migrations and selects all PHASE 6 integration suites.
  [Reproduction](../../../specs/006-phase-6-competition-lookup/quickstart.md#required-postgresql-integration-checks)
  includes the required-mode guard against accidental skips on the generic target.

Local PostgreSQL 17.11 validation used two isolated UTC databases. The dedicated
suite command passed 13 tests in five files. The new UC14 file separately passed
one test covering three approvals. The pg deprecation warning persisted.
The six router tests passed on rerun after a Vitest worker startup timeout.
Both workspace type checks, scoped ESLint and Prettier passed. Hosted CI results
belong to the workflow run for the pushed revision.

The prior discovery-only unit test expected an additional detail transaction
while all nine public slots were occupied. It now checks rejection before a
tenth transaction starts. The public execution and media capacity suites
passed 16/16 after updating that expectation.
