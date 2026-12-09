# PHASE 4 PostgreSQL CI diagnosis — T003–T004

**Current publication follow-up, 2026-11-30:** The repair and T005–T007 are published at [dca3752](https://github.com/quocthai912/Whistle-EPL/commit/dca37522cd4e1d59a347df615b6869225cdbde0a) on "feat/phase-4-scheduling-foundation". All original T003–T004 tested identities remain unchanged; existing closure remains valid. See [current publication evidence](t003-t007-publication.md). This report retains its original assessment/history; current tracker synchronization is verified: #153–#155 CLOSED/COMPLETED with all eight criteria checked; #151–#152 retain verified closure and supplemental evidence.

**Later scope expansion:** The user subsequently authorized T003–T007. See [foundation verification](t003-t007-foundation.md) for the live Scheduling adapters, source-introduction correction and final expanded regression. This document preserves the preceding reset-only diagnosis and its actual failed-suite results.

Assessment: 2026-11-30 (Asia/Bangkok). Starting revision: `63d787aee4e3b66e9fa4f75f4f2c0152bc072c1a`, branch `feat/phase-4-scheduling-persistence`; initial worktree clean. Scope is the user-authorized diagnosis/fix of the T003–T004 CI regression, without implementing T005–T040. This report does not revoke historical PHASE 1–3 acceptance or grant PHASE 4 acceptance. No commit, push, merge, workflow dispatch or Issue mutation was performed.

## Hosted evidence and first failure

The complete [failed Actions run 46438194601](https://github.com/quocthai912/Whistle-EPL/actions/runs/46438194601) was retrieved with `gh run view 46438194601 --log`, not merely `--log-failed`. Job [141915771440](https://github.com/quocthai912/Whistle-EPL/actions/runs/46438194601/job/141915771440) is PostgreSQL 17 integration. Both source/unit matrix jobs passed; Required CI gate correctly failed after PostgreSQL failed. The complete redacted local log is `.verification/phase4-ci-diagnosis/run-46438194601.log` (1,941,342 bytes; SHA-256 `812a66393eb9c4ff3a939db0c8118125bb8385bfe81d2062f47bf3a4bbaecfb6`). Credentials were redacted before writing the log. No raw credential/log artifact is tracked.

The significant sequence is:

| Hosted UTC time | Observed result |
| --- | --- |
| 14:22:53.774 | All 18 migrations successfully applied. |
| 14:22:54.902 | Prisma reports the schema up to date. |
| 14:23:04.584 | First failed suite: `phase-3-transfers.spec.ts`. Prisma reset query reports PostgreSQL `0A000`, `cannot truncate a table referenced in a foreign key constraint`. |
| Before 14:23:44 | The same reset error appears 201 times; 30 failed suites are logged before the process aborts. |
| 14:23:44.307 | V8 aborts at its heap limit: last reported mark-compact 4059.8 MiB before collection, 4038.4 MiB after collection; Jest child exits 134. |

The first useful stack is `resetPhase1Fixtures` in `backend/tests/fixtures/phase-1-fixtures.ts:110`, reached by `backend/tests/integration/phase-3-fixtures.ts:186` in `beforeEach`. This precedes test business actions and the OOM by about 40 seconds. Prisma is reporting the database's rejection; the initial error is not a failure to generate/connect a Prisma client or deploy migrations.

## Confirmed reset defect and minimal fix

T003–T004 introduced 13 scheduling tables with references to Account, Season, Club, Stadium and registration history. The shared reset still named only the PHASE 1–3 tables. PostgreSQL's default TRUNCATE restriction checks referencing tables even when they are empty: changing the order of the old names does not fix an incomplete table set. This is a table-set completeness problem, not a DELETE ordering or historical-retention trigger problem. PostgreSQL documents that all referencing tables must participate in the same TRUNCATE and that ON DELETE triggers do not fire for TRUNCATE. See [PostgreSQL 17 TRUNCATE](https://www.postgresql.org/docs/17/sql-truncate.html).

The code fix adds all 13 PHASE 4 table names to the existing single, explicitly guarded TRUNCATE. It retains default RESTRICT, explicit isolated-target/acknowledgement guards, the existing finally/disconnect lifecycle and all constraints. It does not add CASCADE, disable triggers, delete migration history/reference catalogs or modify a migration. Test-only truncation of a positively identified disposable database remains distinct from operational history retention.

New regression: `backend/tests/integration/phase-4-fixture-reset.spec.ts`. It calls the public reset against the actual fully migrated database, creates valid referenced scheduling/version/editor/round records using real Prisma, resets the full FK graph, checks all 13 scheduling tables and Account are empty, preserves migration/nationality counts, then resets the empty migrated schema again. It failed with the same `0A000` before the fix and passed afterward. Existing reset admission tests still apply.

Only two executable files change: the shared fixture reset and this regression test. No application/provider code, package/Jest configuration, workflow/gate, schema or accepted/new migration changes are part of this fix. No heap capacity was increased.

## Why the earlier local checks passed

The original [T003–T004 evidence](t003-t004-persistence.md) records **23 PostgreSQL cases**, comprising 14 scheduling persistence cases and 9 schema cases. Both suites replayed all migrations inside temporary schemas and dropped those schemas afterward. They did not call the shared public-schema fixture reset after deploying the scheduling tables into public. The earlier T001/T002 upstream fixture smoke ran while public still had 16 migrations. Thus those green scoped checks did not establish that the full integration command worked on public with all 18 migrations. That verification gap is explicitly acknowledged here.

Hosted CI instead deploys all migrations into fresh public, then invokes root `pnpm test:integration`, which generates the client and runs the entire `jest.integration.config.cjs` discovery with `--runInBand`. Default Jest suite ordering depends on its timing cache; the original scoped invocation, the hosted cold run and local diagnostic runs do not have identical orders. The complete logged hosted failed-suite order and local per-suite orders are retained in ignored diagnostic artifacts. The backend/Prisma/pg package pins and PostgreSQL image match; local Windows execution is not a claimed Ubuntu hosted rerun.

## Environment, memory experiments and causal limits

The local target is the existing guarded `whistle_test_phase4_integration` database in `whistle-phase4-tests`, using exactly the CI PostgreSQL image `postgres:17.11-bookworm@sha256:839fbb5a4942a7758dd93e18b42ea5649807491a0545b5eeeb8f0b8bb11857a5`. All 18 committed migrations were deployed using `prisma migrate deploy`, and status was verified current. Node `24.14.0`, pnpm `10.33.2`, Prisma `7.10.1`; `CI=true`. No operational, browser or restore target was mutated.

An ignored diagnostic reporter records `process.memoryUsage()` and V8 heap limit after each suite. It does not force GC or alter discovery/assertions. The actual local process reports 12,742,979,584 bytes physical RAM and a default V8 limit of 2,348,810,240 bytes (2240 MiB), lower than the hosted approximately 4 GiB heap. Repository visibility was verified public. GitHub documents nominal standard `ubuntu-24.04` public runners as 4 CPU/16 GB RAM; the failed job did not measure actual free RAM, so that capacity is a platform specification, not a measured free-memory result. See [GitHub runner specifications](https://docs.github.com/en/actions/reference/runners/github-hosted-runners).

The unchanged baseline full Jest command reproduced the user's OOM/exit-134 failure locally, after nine completed suites and 102 test failures. The last sampled heap was 1881 MiB and sampled RSS peaked at 2043 MiB; sampling occurs between suites and is not the fatal instantaneous peak. The new minimal reset regression independently reproduced `0A000` in 8.599 s. The reset-only experiment used the same heap limit and completed all 41 suites without OOM; final measured results are below and in the [machine-readable experiment record](ci-postgres-diagnosis.json).

This separates an established trigger from an unproven allocation mechanism: the omitted FK tables and repeated beforeEach failures are confirmed. The exact V8 retainers of the repeated Prisma/Jest failure objects have not been heap-profiled. Per-suite measurements and the controlled reset-only run test whether OOM persists once that failure cascade is removed; they do not justify claiming a general-purpose Prisma or Jest memory leak has been eliminated. Client constructors retain their finally/disconnect paths, and database connection observations are recorded separately from JavaScript heap measurements. Increasing heap or recycling workers is not used as a substitute for fixing the reset.

## Remaining source-introduction failures and scope boundary

After reset was fixed, the original upstream PHASE 4 smoke progressed beyond reset but could not approve its regulation. A read-only probe through the real built `createSeasonDependenciesService` and actual PostgreSQL catalog returned:

```json
{"kind":"scheduleFreeze","status":"UNAVAILABLE","cause":"SOURCE_SCHEMA_WITHOUT_ADAPTER","presentRelations":["schedule_case","schedule_version","match"],"registeredWriters":[]}
{"kind":"officialResultFreeze","status":"UNAVAILABLE","cause":"PARTIAL_SOURCE_SCHEMA","presentRelations":["match"],"registeredWriters":[]}
```

`app.module.ts` currently registers only `registryRegistrationDependencyModule`. `season-dependencies.port.ts` lists schedule_case/schedule_version/match as scheduleFreeze signals, and includes shared Match among result signals. `SeasonDependenciesService.discoverSource` honestly rejects the newly introduced schedule schema without its provider and the partial result schema. `RegulationActivationService.available` turns UNAVAILABLE into `503 DEPENDENCY_UNAVAILABLE`, so real regulation approval/due activation cannot safely proceed. The old `phase-2-security` source-discovery assertion also still expects these tables to be absent.

The approved [T006 and T007](../../../specs/004-phase-4-scheduling/tasks.md) explicitly own corrected owner/shared source discovery, the Match-only result-absence regression and actual scheduling fact registration. Implementing or faking those providers here would exceed the user's T003–T004 boundary. No source check/test is skipped, changed to a false absence claim or replaced with canned empty facts to make CI green. The full-suite result must remain visibly failing while these source-introduction obligations are unresolved; this report is not a claim that the Required CI gate is fixed.

## Verification status

| Experiment / check | Actual outcome |
| --- | --- |
| Original code, full serial integration command, diagnostic reporter only | Jest abort 134; pnpm wrapper exit 1; 9 suites completed, 11 tests passed / 102 failed before abort; sampled heap 1881.4 MiB, RSS 2043.4 MiB. |
| Reset-only fix, same default heap and complete integration discovery | All **41 suites / 259 tests executed** in 533.130 s; **31 suites passed / 10 failed; 231 tests passed / 28 failed**, exit 1. Zero reset `0A000` messages; zero OOM. Peak sampled heap **1740.9 MiB**, RSS **2078.0 MiB**. The final heap sample is 1376.6 MiB. |
| Migration replay / intended schema parity / deliberate drift / populated upstream preservation | `schema.spec.ts`: **9/9 PASS** within the complete run. |
| T003–T004 persistence constraints/retention/source snapshots | `phase-4-schema.spec.ts`: **14/14 PASS** within the complete run. |
| New real PostgreSQL reset regression | **1/1 PASS**, 1.763 s suite time within the complete run; same test was red before the fix. |
| Two local timeout suites rechecked with original assertions and 20-second limit | `fixture-isolation.spec.ts` and `phase-2-media.spec.ts`: **2/2 suites, 5/5 tests PASS**, 64.432 s total. This does not rewrite the original full-run failure count. |
| Backend unit tests | **13/13 suites; 88/88 PASS**, 55.580 s. |
| Repository lint, typecheck (backend/frontend/E2E), format check and build | **PASS**, including generated-client construction verification. Vite's existing bundle-size warnings remain. |
| Root frontend unit tests | **19/19 files; 111/111 PASS**, 529.590 s; root unit chain exit 0, **199/199 total backend/frontend cases PASS**. Existing JSDOM pseudo-element getComputedStyle warnings remain visible. Prior hosted source job at the starting revision passed the same 111 frontend cases in 83.80 s; that is not a hosted test of the fix. |
| Schema / workflow preservation | `git diff --exit-code 63d787a -- backend/prisma .github/workflows/ci.yml`: PASS; all 18 migrations and required gate unchanged. |

The two timeouts occurred during concurrent repository quality/build/unit activity and did not recur in the isolated rerun. This is evidence of load sensitivity, not proof that every possible timing race is excluded. The complete run still has 26 reproducible source-introduction failures across these eight suites, in addition to its two non-reproduced timeout cases:

| Suite | Source-blocked cases |
| --- | ---: |
| `phase-4-fixtures.spec.ts` | 1 |
| `phase-3-confirmation.spec.ts` | 2 |
| `phase-2-security.spec.ts` | 1 |
| `phase-2-regulations.spec.ts` | 5 |
| `phase-3-execution.spec.ts` | 1 |
| `phase-3-cross-workflow.spec.ts` | 4 |
| `phase-3-intake-exceptions.spec.ts` | 1 |
| `phase-3-phase-2-contracts.spec.ts` | 11 |

After the full run, the read-only `pg_stat_activity` probe observed only one active connection: the probe itself. No idle or idle-in-transaction connections remained. This and the unchanged finally/disconnect paths provide no evidence for a Prisma connection leak as the cause. Existing pg concurrent-query deprecation warnings and test-injected safe-error logs remain visible; they were not suppressed. The reset-only full log is 69,593 bytes; the hosted original redacted run log includes all jobs and is not a like-for-like log-volume benchmark.

The two local runs differ in default timing-cache order, transformed-code cache state and concurrent host activity. Per-suite heap/RSS is sampled rather than continuously profiled. The before/after results demonstrate the original failure path and show that removing the reset-error cascade allowed the complete run to finish under the same lower heap limit. They do not isolate the precise retained objects, establish equal peak allocation under an identical suite order, or prove a general Jest leak absent. There is no evidence warranting a heap increase or runner/Jest reconfiguration in this scoped repair.

Raw redacted logs, suite-order records and diagnostic scripts remain under ignored `.verification/phase4-ci-diagnosis/`. At this original assessment the fix was unpushed and had no successful hosted run. The confirmed reset bug is fixed; a green full integration/Required CI result is **not achieved** within T003–T004 because the real source/provider obligations belong to the explicitly excluded T006–T007 work. That scope dependency was subsequently addressed by the published T003–T007 increment linked above, without disabling the fail-closed tests.

Recommended commit: `fix(test): include phase 4 tables in isolated fixture reset`.

## Reproduction and verification commands

Commands ran from the repository root after selecting the pinned local tools and protected isolated environment. URLs/credentials are environment-only; DATABASE_URL was cleared before tests so it cannot be confused with an operational target.

```powershell
# Existing isolated PostgreSQL target only; never an operational database.
$env:DATABASE_URL = $env:TEST_DATABASE_URL
pnpm db:migrate
pnpm db:status
Remove-Item Env:DATABASE_URL
$env:CI = 'true'

# The minimized reset regression: red on original source, green with the fix.
pnpm --filter @whistle-epl/backend exec jest --config jest.integration.config.cjs --runInBand --runTestsByPath tests/integration/phase-4-fixture-reset.spec.ts

# Full discovery, before and after; ignored reporter only collects measurements.
# PHASE4_MEMORY_LOG selects a distinct ignored JSONL output for each run.
pnpm --filter @whistle-epl/backend exec jest --config jest.integration.config.cjs --runInBand --reporters=default --reporters=../.verification/phase4-ci-diagnosis/memory-reporter.cjs

# Isolated recheck, without extending test timeout or changing assertions.
pnpm --filter @whistle-epl/backend exec jest --config jest.integration.config.cjs --runInBand --runTestsByPath tests/integration/fixture-isolation.spec.ts tests/integration/phase-2-media.spec.ts

pnpm lint
pnpm typecheck
pnpm format:check
pnpm build
pnpm test:unit
git diff --exit-code 63d787a -- backend/prisma .github/workflows/ci.yml
git diff --check
```

Migration/schema/client verification and all full-run suite identities are preserved in the companion JSON. Relative documentation links, final code SHA-256 identities and diff whitespace were checked. At the original assessment the patch was uncommitted and unpushed; it is now published at `dca3752`, as recorded in the current publication follow-up. There is no hosted-success claim.
