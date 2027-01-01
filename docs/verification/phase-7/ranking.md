# PHASE 7 · US2 ranking review and official corrections

[Published at 6c9edfe](t024-t036-publication.md) on 2026-12-29. Local verification on 2026-12-29 used the working tree based on
`b235f5623f0686e33f31a41985a622caf627ff7c`, including T024–T034.
This record covers [T035 and T036](../../../specs/007-phase-7-season-reports/tasks.md)
and the [review states](ui-review.md). Phase acceptance remains open.

## Reproduction

Use the [isolated test setup](../../../specs/007-phase-7-season-reports/quickstart.md).
The run used Windows, Node 24.14.0, pnpm 10.33.2, a production Vite build
and the compiled Nest API behind Caddy at `https://localhost:8736`.
Node trusted the local CA through `NODE_EXTRA_CA_CERTS`. Playwright used
the migrated loopback PostgreSQL 17.11 database `whistle_test_browser_phase7`
on port 55736 with explicit test reset acknowledgement. The browser
fixture creates synthetic users with a fresh password. Use Python as
`python` for the independent OOXML checks.

```sh
pnpm --filter @whistle-epl/frontend test:unit --run --testTimeout=30000 tests/phase-7-ranking.test.tsx tests/phase-7-reports.test.tsx tests/phase-5-statistics-ui.test.tsx
pnpm exec tsc -p tests/e2e/tsconfig.json
pnpm exec playwright test phase-7
```

For focused diagnosis only, set `PHASE7_RANKING_ONLY=1` and run
`pnpm exec playwright test phase-7-ranking`. This seeds two complete
four-club seasons, one per browser. Leave the flag unset for the full
suite, which also needs the paginated and empty seasons.

## Checks

The implemented UC22 case history GET accepts `actionCode` for the selected
case type, UTC ISO timestamps `occurredFrom` (inclusive) and
`occurredBefore` (exclusive), `page` and `pageSize` for its action list.
The version list and comparisons remain complete. Use `versionId` alone
for exact review detail. The UI filters the action log by action and
pages through matching entries. This note supplements the approved
[contract](../../../specs/007-phase-7-season-reports/contracts/uc22.md).

- The component tests use simulated HTTP. They check explicit selection,
  blocked groups, independent review, a stale basis without automatic
  replay, uncertain outcomes and read-only version links.
- [The browser scenario](../../../tests/e2e/phase-7-ranking.spec.ts)
  uses separate manager, reviewer and anonymous sessions. Each team wins
  its three home games 1–0. The preparer records the reverse of the initial
  display order. After independent approval, ranks become 1, 2, 3, 4.
  All four clubs still have nine points. The 1–4 warning clears.
- UC19 changes the first official result from 1–0 to 0–0 through a draft,
  validation, submission and independent approval. Positions become
  1, 2, 2, 4. The 2–3 qualification warning survives the separate approval
  ending the old four-team review. Version 1 remains readable in history.
- At both checkpoints, UC20 and BM5.1 cells match the report preview.
  BM5.2 goal totals fall from 12 to 11. The independent reader checks
  literal cells and excludes the private reference and summary. Public
  dashboard and standings agree on ranks and teams. Response checks
  exclude the reference, summary, evidence fields, action key and preparer.
  Public layout checks cover 360×800, 768×1024 and 1366×768.

## Results

The initial component run had four failures and 15 passes. The final
run passed 25/25 across three files, including exact retry identity after
a failed status check. jsdom warned about pseudo-element style queries.
Frontend and E2E TypeScript checks, scoped ESLint, Prettier and the
production build passed.

Playwright passed 8/8 in 4.8 minutes on the mixed plan
`f672a2b1d97c6b1f9cccd7a8dd151a7c4d45b28dcc8f6636de7d0ad8883124f8`.
Chrome 159.0.8154.113 and Edge 159.0.4402.78 each passed the bootstrap,
environment guard, ranking and existing paginated reports scenarios.
The ranking scenario took 1.3 minutes on Chrome and 58 seconds on Edge.
Downloads include the confirmation dialog. Sizes are in bytes.

| Browser | Checkpoint | BM5.1 ms | BM5.1 bytes | BM5.2 ms | BM5.2 bytes |
| --- | --- | ---: | ---: | ---: | ---: |
| Chrome | Approved | 1310 | 6585 | 1427 | 6525 |
| Chrome | UC19 | 1862 | 6711 | 2141 | 6528 |
| Edge | Approved | 1717 | 6584 | 1489 | 6521 |
| Edge | UC19 | 1054 | 6710 | 866 | 6526 |

The scenario saves draft, review, disposition and history screenshots
under Playwright's local output directory. Inspection at 1366×768
identified a premature form submission on Enter in the date picker.
The rerun verified that the draft had no early alert and the selected
teams remained legible. Reviewer and history captures used 1600×1000.

## Limits and diagnostics

An early mixed fixture reused player codes across roster sizes. The
fixture now separates their offsets. An early Chrome run timed out
while approval was pending. The scenario now allows 20 seconds for
asynchronous assertions. A focused Chrome rerun passed with plan digest
`1fd040bc989792daff39136ce5e785778eb20667293574bdf10e5463eb71e712`.
Its first BM5.1 download took 32,132 ms including dialog interaction.
After the final recovery changes, the focused plan passed again on
both browsers (2/2 in 4.1 minutes). Chrome took 1.9 minutes and Edge
took 1.6 minutes for the ranking journey.
These timings describe local functional tests. The ten-season isolation
and workload thresholds of SC-006 require separate qualification.

## T024–T036 follow-up on 2026-12-29

The baseline was the unpublished working tree above. The first two
independent submissions failed with 409 on the second approval in both
directions. A separate run also reproduced 409 when approving an order
before an already submitted disposition. Tests retain the second
reviewer's original key across the first approval. Proposal snapshots
include the applicable order of the same case. UC19 evidence and BM5.1
still use season-wide references.

The initial recovery read returned 409 after removing the test season's
statistics rows. In recovery mode the catalog exposes active versions
and protected history. Detail allows only authorized release actions.
This requires an available case store and session. Current standings
and historical review holds remain separate per readiness §10.

### PostgreSQL 17.11

On disposable loopback port 55737, Prisma deployed all 33 migrations to
a clean `whistle_test_phase7_integration` database. For the upgrade check,
the separate `whistle_test_browser_phase7` database received the first
32 migration SQL files in directory order with psql ON_ERROR_STOP.
The test inserted a season, applied `202612280001_phase7_ranking` and
queried it again before Playwright reset the browser data.

| Field | Before | After |
| --- | --- | --- |
| Season ID | 7cbc36fd-3e9a-4e71-9e82-19274f115c84 | 7cbc36fd-3e9a-4e71-9e82-19274f115c84 |
| Code | P7_UPGRADE | P7_UPGRADE |
| Name | Mùa thử | Mùa thử |
| Statistics revision | 0 | 0 |
| Ranking revision | Column absent | 0 |
| Ranking cases | Table absent | 0 |

This checks the US2 upgrade over an existing season. T054 still owns
legacy summary snapshots, holds and restore qualification. The migration
file changed before publication. Already migrated development copies
need a fresh disposable database or a separately managed forward fix.

### Follow-up verification

| Check | Outcome |
| --- | --- |
| PHASE 5 standings and PHASE 7 basis unit tests | 8/8, including readiness §10 A/B/C and disjoint groups |
| PHASE 7 HTTP and database integration | 75/75 across 7 suites in 891.135 s |
| Focused integration after sharing basis comparison and typing command fields | 11/11 selected across 4 suites, 15 outside the filter |
| Ranking, reports and UC20 component tests | 28/28 |
| Final browser run on Chrome 159.0.8154.113 and Edge 159.0.4402.78 | 8/8 in 3.5 minutes using the mixed plan above |
| Production builds, backend, frontend and E2E TypeScript, scoped ESLint and Prettier | Passed |

The browser environment initially lacked its temporary export directory.
The first run passed 6/8 with a download timeout and a slow empty-season
read. After preparing the directory the next run passed 7/8. Chrome
observed four UC20 rows and then read an empty table during a remount.
The final check counts and compares the same DOM snapshot, retaining the
four-row and cell equality assertions. Both browsers filtered the action
history to two approvals. The Chrome capture showed the two version
numbers, reviewer and local dates. The pg concurrent-query deprecation
warning and jsdom pseudo-element warning were still present.
