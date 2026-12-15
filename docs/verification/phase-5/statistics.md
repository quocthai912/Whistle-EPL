# T035–T040 — Coherent internal statistics

Date: 2026-12-13 (Asia/Bangkok). Review baseline:
`b345ca3676d985a76ae623fd7498d3d73b528a4f`. The tested implementation/evidence is
published at `3f06db37c76535a6d532ec2cfd27fd23b91a4fd5` on live
`refs/heads/feat/phase5-t034-t040`; [publication reconciliation](t034-t040-publication.md)
owns remote identity and tracker observations. These new synchronization edits
remain local until separately committed/pushed.

Scope: approved T035–T040 / Issues #245–#250. The Statistics query owns one typed
interpretation under the existing admitted transaction and shared Season lock.
The workflow-only protected GET is `/api/v1/seasons/:seasonId/official-statistics`.
It accepts no extra query fields, requires current seasonal Results Officer or
Manager authority, and exposes no statistical editor or browser rebuild route.

Current official pointers, frozen rules, projection values and source revisions
must agree. Missing/corrupt post-official projections return
`DEPENDENCY_UNAVAILABLE`; GET does not repair them. Controlled recovery requires
an exclusive Season lock and exact statistics revision, rebuilds in the caller's
transaction without a new sporting revision, and verifies the result before commit.

The query reuses existing calculation owners for main/shared ranks, fixed-original
group season-end head-to-head, consequential unresolved groups and positive joint
leaders. Historical report appearances supply each player's club contributions;
no current-club field is added. UC22/playoff-resolution authoring remains deferred.

The approved Results canvas now offers local Biên bản / Thống kê chính thức /
Lịch sử views. Existing tables, contained scrolling, pagination, action labels and
date formatting are reused. Failed refresh hides prior statistics; denied reads
clear the owning workspace. Historical audit states remain the states recorded at
the event; official decision rows additionally describe immutable before/after
source versions and scores. No raw JSON or UUID labels are presented.

## Independent expected values

`backend/tests/fixtures/phase-5-expected-results.ts` predates this implementation
and imports no production calculation. HTTP/real-PostgreSQL tests compare:

- N4: A/B each 15 points, +4, 6 goals; original-group away goals put A first.
- N6: A/B/C each 18 points, +4, 12 goals; original A/B/C group remains fixed for
  both criteria. Full expected club rows are asserted, including the relegation end.
- 20 clubs, 38 rounds, 380 official 0–0 Matches and 600 synthetic profiles:
  every club has 38 draws/points, zero goals/difference and shared rank 1;
  20 appearing report goalkeepers each have 38 clean sheets, no scorer recipient,
  and the complete consequential tied group remains unresolved. Nonappearing
  profiles have no projection. Fixture allocation/upstream approvals are controlled
  D090 sources; this does not complete T063's full campaign fixture or UC workflows.
- A second season's 1–0 result leaves the first season's complete snapshot unchanged.
- A transferred player contributes 1 goal/1 clean sheet to the first club and
  2 goals/1 clean sheet to the second: seasonal totals 3/2 retain both histories.

## Execution record

- Initial HTTP RED: expected 200, observed 404. Initial official-leader RED:
  expected positive leader, observed empty. Missing recovery/UI modules were also
  observed before implementation. Access-loss test observed callback false before
  the fix. History comparison observed missing immutable before/after descriptors.
- Early fixture errors (immutable master code, decision without Pending,
  lowercase player code, a two-club synthetic regulation below the schema minimum)
  were corrected in test preparation; production guards were preserved.
- The initial combined PostgreSQL run failed (one fixture setup and seven existing
  correction deadlines under host contention). The initial Chrome attempt also
  failed. Retrying does not relabel those executions.
- PostgreSQL final default-budget run: statistics **12/12 PASS**, corrections
  **6/9 PASS + 3/9 test-budget timeouts** (21 cases total). A separate retry of
  those three corrections with unchanged assertions and `--testTimeout=60000`
  passed **3/3**, 96.555 seconds overall. The configured default remains 20 seconds.
  The inspected PostgreSQL sessions had no lock blockers; this qualified retry
  does not claim a 20-second pass or the later HQ-02 performance threshold.
- Frontend PHASE 5 run: **9 files / 55 tests PASS**. Final targeted statistics and
  workspace rerun after the latest access-loss cases: **2 files / 11 tests PASS**.
- Final `format:check`, `lint`, `typecheck`, `build`, `verify:client`: **PASS**.
  Typecheck first caught two Playwright-only query options used in a Testing
  Library test; those test options were corrected before the passing rerun.
  Backend unit tests: **24 suites / 182 tests PASS**.
- Actual final Chrome/Edge: **2/2 PASS**, one worker, 2.0 minutes overall
  (Chrome 55.0 seconds; Edge 50.0 seconds). A preceding functional run also passed
  2/2. The intermediate event-ordinal test error was corrected by selecting the
  displayed Own goal row, preserving all business assertions and deadlines.
- Visual self-review inspected final Chrome 1366×768 statistics, Edge 1600×1000
  statistics and full Edge history. A scoped standings-column modifier corrected
  rank/name width allocation; other tables retain their accepted styles. Final
  frontend build, focused ESLint/E2E typecheck and both browsers pass after that
  cosmetic change. Captures reset scrolling to the top to preserve header position.
  Loading/empty/failure/recovery/access-loss are implemented; denial/failed refresh
  are exercised in rendered tests. Human usability and unrequested visual states
  are not inferred from these automated observations.

Exact commands are the package scripts `pnpm format:check`, `pnpm lint`,
`pnpm typecheck`, `pnpm build`, `pnpm --filter @whistle-epl/backend test:unit`,
`pnpm --filter @whistle-epl/frontend test:unit --run tests/phase-5`, and the final
focused frontend run selecting `phase-5-statistics-ui.test.tsx` /
`phase-5-workspace.test.tsx`. PostgreSQL used the existing guarded isolated profile
and `test:integration --runTestsByPath` for `phase-5-statistics.spec.ts` /
`phase-5-corrections.spec.ts`; only the qualified three-test retry overrode the
runner budget. Raw local logs remain under ignored `.verification/t034-t040/`.

[Source identities](t034-t040-source.json) pin all 20 implementation/test/style files
and the 32 preserved migration identities. [Independent review](t034-t040-review.md)
records zero open findings on either axis. The three public test seams and WIP
review baseline were explicitly confirmed by the user before test authoring.

Local inspected captures:
[laptop statistics](../../../.verification/t034-t040/captures/us4-statistics-chrome-1366.png),
[PC statistics](../../../.verification/t034-t040/captures/us4-statistics-edge-1600.png),
[before/after history](../../../.verification/t034-t040/captures/us4-history-edge.png).
Captures/raw execution logs are deliberately ignored local evidence; the tracked
source identities and this neutral result record remain reviewable in Git.

## Task reconciliation

| Task | Verified evidence |
|---|---|
| T034 | Real delegated correction preparation, denied approval, independent decision; [browser record](corrections.md) |
| T035 | 12 PostgreSQL statistics cases, independent N4/N6/full-season/transfer oracles and no manual editor |
| T036 | Authorized shared-lock season snapshot, exact current sources, shared ranks/positive leaders/unresolved groups |
| T037 | Historical club contributions, own-goal/clean-sheet interpretation, no missing-projection zero fallback |
| T038 | Read-only local statistics/history, access-loss clearing, safe immutable before/after display, rendered tests/captures |
| T039 | Exclusive-lock exact-revision recovery, unchanged sporting revision, caller rollback and GET non-repair |
| T040 | Actual two-browser read/history/shared-rank feedback plus 380-Match and two-season independent comparisons |

## Retained limits

Publication and all seven Issue closures (9/9 criteria) are verified in the linked
reconciliation; these synchronization edits remain local until separately published.
Local verification does not establish hosted CI, benchmark/recovery campaigns,
human usability or explicit PHASE 5 acceptance.
T041–T069 and the Phase acceptance checkboxes remain unchanged. No new migration
or published migration modification is required for this increment.
