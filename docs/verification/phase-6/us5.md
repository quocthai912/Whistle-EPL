# PHASE 6 · US5 public standings and player statistics

Local verification on 2026-12-22 (+07) against the initial working tree at `fa5f4611a99d2bc1de23a97e02bc02b7221f1e0c`. Scope covers [T043–T048](../../../specs/006-phase-6-competition-lookup/tasks.md), [US5](../../../specs/006-phase-6-competition-lookup/spec.md), the [REST contract](../../../specs/006-phase-6-competition-lookup/contracts/rest.md) and [approved views 9–10](ui-review.md).

## Reproduction

Use the [quickstart](../../../specs/006-phase-6-competition-lookup/quickstart.md) with Node 24.14.0, pnpm 10.33.2 and isolated PostgreSQL 17.11. Integration tests reset the dedicated database. This run used `whistle_test_phase6_integration_us5` with deployed migrations and UTC, `TEST_DATABASE_URL` set locally, `NODE_ENV=test`, `REQUIRE_PHASE6_INTEGRATION=true` and `DATABASE_URL` unset. The initial database inherited Asia/Bangkok and failed registration instant verification. Only the test database timezone changed.

```sh
pnpm --filter @whistle-epl/backend test:integration --runTestsByPath tests/integration/phase-6-statistics-races.integration.spec.ts tests/integration/phase-6-match-races.integration.spec.ts tests/integration/phase-6-statistics.integration.spec.ts
pnpm --filter @whistle-epl/frontend test:unit --run tests/phase-6-statistics.test.tsx
pnpm -r --no-bail run typecheck
```

## T043–T045

The first standings request returned 404 before implementation. The five public HTTP cases exercise both list routes and their sort and kind allowlists. The [independent examples](../../../backend/tests/fixtures/phase-6-expected-results.ts) specify six home wins by one goal. The expected rank sequence is 1, 1, 3, 3, 3, 3, 7, 7 in club-code order. P01 scores for A and B. One own goal contributes only to the opposing score, leaving five personal goals across four scorers. All six positive goalkeepers have one clean sheet. S04 has a master portrait and no public profile or portrait permission.

With a loss worth −2, the final row retains the signed string `-2`. Removing the projection produces repeated DEPENDENCY_UNAVAILABLE responses. With no official reports all eight clubs share rank 1 on zero and both player lists are empty. Missing rules produce STATISTICS_NOT_READY. An inconsistent revision produces DEPENDENCY_UNAVAILABLE.

## T046–T047

The first router test could not find a seasonal club link. React tests cover zero standings, tied achievements, contextual names, independent profile links, failed and insufficient sources, retry and a 409 restart retaining cleanSheets while discarding stale rows and the token. The screens use the public season shell, common table styles and pagination. Local Playwright checks use synthetic HTTP responses and a built frontend. Chrome and Edge at 360×800, 768×1024 and 1366×768 showed both pages without document overflow. The narrow layout keeps the scorer and total visible together and scrolls additional columns within the table.

## T048

The fixture opens an eligibility review and leaves a 0–0 correction pending for B against G. The public response retains the 1–0 result's contribution and no private review data. A writer then replaces the current report while holding the exclusive season lock. The test observes a blocked PostgreSQL reader before the writer rebuilds the common projection and commits. A first fixture without goalkeeper appearances failed the official calculation. The revised fixture keeps both goalkeepers. After commit P01 retains only A's goal, four scorers share one goal each, B has one draw and one point, and G joins the six other goalkeepers on one clean sheet. The blocked response matches a fresh read and the previous traversal returns 409. This tests a controlled transactional writer and public HTTP reads. It does not establish upstream workflow acceptance.

## Final checks

- 7/7 integration tests passed across the five HTTP cases, US5 correction race and US2 match race regression. The PostgreSQL driver warned about overlapping queries on a client.
- 4/4 React tests passed after retrying a worker startup timeout. Both workspace packages passed type checking. ESLint passed on changed TypeScript files. Both browsers passed all 12 route and viewport combinations.
- Standards review identified one mock pagination count issue, corrected by using actual row counts and explicit page metadata. Spec review found no US5 gap. No new convergence task for T043–T048.
- No schema changes. Hosted CI, merge, load qualification and Phase acceptance are separate.

## Publication and tracker reconciliation

On 2026-12-23 (+07), `refs/heads/feat/phase-6-statistics-lookup` resolved to [0e5911de38e8d4101c17675467d6adadde81a68b](https://github.com/quocthai912/Whistle-EPL/commit/0e5911de38e8d4101c17675467d6adadde81a68b). All 16 changed files relative to the original review base matched the published tree. All 500 tracked backend and frontend source and test files were unchanged from the tested working tree. The documentation synchronization commit is separate from that publication.

| Task and Issue | Implementation | Criterion evidence | Comment |
|---|---|---|---|
| [T043 · #348](https://github.com/quocthai912/Whistle-EPL/issues/348) | [b07857e](https://github.com/quocthai912/Whistle-EPL/commit/b07857e3d36c430858b285896c4d1efa0363b891) | Five HTTP tests passed for shared ranks, signed points, zero results, equal keepers, contextual names, profile and portrait limits, insufficient rules and repeated rejection of corrupt projections. | [Verified](https://github.com/quocthai912/Whistle-EPL/issues/348#issuecomment-7960950357) |
| [T044 · #349](https://github.com/quocthai912/Whistle-EPL/issues/349) | [b07857e](https://github.com/quocthai912/Whistle-EPL/commit/b07857e3d36c430858b285896c4d1efa0363b891) | Each list uses one verified statistical read before pagination. HTTP tests confirmed club-code order at shared ranks 1, 3 and 7, signed points, combined A and B goals and six equal clean-sheet leaders. | [Verified](https://github.com/quocthai912/Whistle-EPL/issues/349#issuecomment-7960965797) |
| [T045 · #350](https://github.com/quocthai912/Whistle-EPL/issues/350) | [b07857e](https://github.com/quocthai912/Whistle-EPL/commit/b07857e3d36c430858b285896c4d1efa0363b891) | Five HTTP tests passed across standings and player-statistics. Invalid kinds, sorts and extra fields were rejected. Empty, insufficient and unavailable responses remained distinct without exposing private report evidence. | [Verified](https://github.com/quocthai912/Whistle-EPL/issues/350#issuecomment-7960980302) |
| [T046 · #351](https://github.com/quocthai912/Whistle-EPL/issues/351) | [9a31b8f](https://github.com/quocthai912/Whistle-EPL/commit/9a31b8f9b9faf78b72ef1e97ed0dd9b9424a12c4) | Both approved T002 views showed seasonal totals and contextual names with independent profile and portrait handling. Chrome and Edge passed 12 layout checks across three viewport sizes using synthetic responses. | [Verified](https://github.com/quocthai912/Whistle-EPL/issues/351#issuecomment-7960996805) |
| [T047 · #352](https://github.com/quocthai912/Whistle-EPL/issues/352) | [9a31b8f](https://github.com/quocthai912/Whistle-EPL/commit/9a31b8f9b9faf78b72ef1e97ed0dd9b9424a12c4) | Four React tests passed for shared zero ranks, equal achievements, official names, restricted links, no final awards, insufficient and failed reads, retry and changed-basis restart. | [Verified](https://github.com/quocthai912/Whistle-EPL/issues/352#issuecomment-7961013909) |
| [T048 · #353](https://github.com/quocthai912/Whistle-EPL/issues/353) | [7d5afb2](https://github.com/quocthai912/Whistle-EPL/commit/7d5afb2d6483c1f2ec3b2e23623d26b0af8eb2b9) | The PostgreSQL race preserved pending results and blocked a reader until the correction and projection committed. P01 retained only the A goal, B drew and seven keepers recorded clean sheets. All seven integration tests passed with a controlled writer. | [Verified](https://github.com/quocthai912/Whistle-EPL/issues/353#issuecomment-7961027449) |

GitHub read-back verified all six Issues CLOSED with reason COMPLETED. All six acceptance criteria are checked. Each Issue has the completed label, no ready-for-agent label and one pinned completion comment. The original descriptions outside the acceptance marks, titles, assignees and dependencies were preserved. The PHASE 6 Task register totals 48 CLOSED and 21 OPEN. PHASE 6 remains IN_PROGRESS.

## PR #386 follow-up · 2026-12-23 (+07)

The [SC-006 review](https://github.com/quocthai912/Whistle-EPL/pull/386#discussion_r5021483249) identified that the original race checked only part of B's row and the number of goalkeepers. The [T048 race](../../../backend/tests/integration/phase-6-statistics-races.integration.spec.ts) now checks every numeric field and shared-rank flag for all eight clubs in order. After the B–G draw, A ranks first, C/D/E/F share second, B/G share sixth and H ranks eighth. It also checks each scorer (P01, S04, S05, S06) on one goal and each goalkeeper (KA through KG) on one clean sheet by ID.

The three integration suites above passed 7/7 locally on PostgreSQL 17.11. Backend type checking and ESLint on the revised test passed. Application code and the T048 completion status are unchanged.
