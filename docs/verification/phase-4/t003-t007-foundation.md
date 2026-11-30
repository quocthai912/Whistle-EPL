# PHASE 4 T003–T007 foundation verification

**Later local review remediation, 2026-12-01:** [PR #192 evidence](pr-192-remediation.md) records the eight corrected findings and final 45-suite / 295-test pass. The publication/source identities below retain their original historical meaning; the new correction is uncommitted and has no hosted result.

Assessment: 2026-11-30 (Asia/Bangkok). Branch `feat/phase-4-scheduling-persistence`, starting HEAD `63d787aee4e3b66e9fa4f75f4f2c0152bc072c1a`; review base `87af518cb6eb186181a302da68d003484e759e30`, including uncommitted/untracked files. The test-time worktree snapshot was uncommitted; it is now published at [dca3752](https://github.com/quocthai912/Whistle-EPL/commit/dca37522cd4e1d59a347df615b6869225cdbde0a) on `feat/phase-4-scheduling-foundation`. See [publication evidence](t003-t007-publication.md); tracker synchronization is verified: #153–#155 CLOSED/COMPLETED with all eight criteria checked; #151–#152 retain verified closure and supplemental evidence. PHASE 4 remains `IN_PROGRESS`; T008–T040 and Phase acceptance remain outstanding.

The user expanded the earlier CI repair from T003–T004 to T003–T007, and confirmed the PostgreSQL execution/receipt and SeasonDependenciesPort/upstream-workflow test seams. The earlier [CI diagnosis](ci-postgres-diagnosis.md) remains historical evidence of the reset-only experiment, not the final status of this expanded increment.

## Implementation and task mapping

| Task | Actual change and evidence |
| --- | --- |
| T003–T004 | Retained the published 13-model, two-migration implementation. All 18 migrations and Prisma schema remain unchanged from starting HEAD. The shared guarded reset now names all 13 Scheduling relations in the same RESTRICT TRUNCATE; a real PostgreSQL regression preserves migration/nationality catalogs and verifies repeated resets. |
| T005 | Added typed group-8 scheduling/Match row guards and both scheduling approval receipt actions. Receipt intent retains exact normalized digests/revision/version and digest-only decision evidence; no raw private evidence is persisted in the bounded receipt response. Season-owned due-rule resolution was extracted unchanged from registration execution and re-exported for existing callers. `phase-4-execution.spec.ts` exercises actual ordered row contention, rediscovery restart, missing rows, SQL 40001/40P01 rollback and maximum three attempts, current-access replay, exact 24-hour expiry and changed reviewed intent. |
| T006 | Centralized startup/runtime source inspection and separated owned introduction signals from shared prerequisites. Scheduling's Match alone does not introduce Results; report-owned schema, writer or provider signals require complete prerequisites and a valid adapter. Catalog failures, malformed inventories, partial sources, provider failures and malformed facts fail closed. No Results tables or successful Results adapters were fabricated. |
| T007 | Registered actual Scheduling freeze facts and typed `schedulingPendingWork` / `schedulingMasterImpact` contributions through the existing owner port. Before initial approval, freeze is KNOWN with null milestone/structure/planning and empty affected versions. Afterward it uses the explicit approved pointer and its retained regulation, never the current rule or latest draft. Master impacts include participation/home-ground, draft allocation, proposed/expected venue and historical Match revision references with exact entity kinds; pending contributions include only PENDING cases from both scheduling families. Global composite master-impact/closure and public capabilities remain unavailable until their other owners supply real facts. |

`phase-2-security.spec.ts` now expects the actually installed Scheduling source to be KNOWN and separately checks Results remains VERIFIED_NOT_INTRODUCED. This replaces the obsolete pre-Scheduling schema-absence assertion; it does not suppress source validation.

The provider fixture performs real upstream UC06/BM1 decisions for four clubs, then creates an explicitly controlled Scheduling approval/Match state. A later controlled regulation with different structure and a newer schedule draft prove retained-basis reads. These tests do not establish UC13/UC14 workflow acceptance, generation completeness, publication UI, or full-season scale.

## Verification

Local environment: pinned Node 24.14.0, pnpm 10.33.2, Prisma 7.10.1; PostgreSQL 17.11 using the exact CI image digest recorded in the diagnosis; guarded isolated integration database with all 18 migrations deployed. No operational, browser or restore database is used. Jest discovery, timeouts, serial execution, CI workflow and default V8 heap are unchanged. Harness assertions were updated as described below without weakening existing checks. A diagnostic reporter only samples memory between suites; it does not force GC or alter tests.

Focused evidence already observed: execution 10/10; source availability and pending contribution 15/15; retained freeze/master impact 2/2. Earlier red results are retained in ignored `.verification/phase4-foundation/` logs. Full regression and final review results are recorded below after completion.

## CI diagnosis and limits

The initial hosted failure was PostgreSQL `0A000` in the incomplete reset table set, repeated 201 times before the approximately 4 GiB OOM/exit 134. The baseline local command also exhausted its smaller default heap. The reset-only experiment completed all 41 original suites without OOM, revealing 26 reproducible missing-source/provider failures plus two load-sensitive timeouts. This increment supplies the approved T006–T007 source integration needed to address those remaining failures.

The original 23-case local verification used temporary schema replay and never exercised the fully migrated public-schema shared reset. It was narrower than hosted CI. Exact retained V8 objects were not heap-profiled; no general Prisma/Jest leak fix or hosted green result is claimed. No evidence supports raising heap limits, weakening retention/FKs, or changing the Required CI gate.

## Regression harness corrections discovered by the expanded run

The first expanded diagnostic run exposed three upstream harness failures. It was deliberately stopped after those findings so the final complete run could use the corrected tree; its partial results are not reported as a complete suite pass.

Two PHASE 3 execution tests manually installed only the Registration dependency module, although the database now contains Scheduling. They now construct the actual application dependency catalog through `createSeasonDependenciesService`; their real interval, composite-unavailability and due-activation rollback/commit assertions remain intact.

The PHASE 2 startup-recovery test awaited application initialization and a competing request, but initialization deliberately starts the due job in the background. It then closed the restarted application. `AuthService.onModuleDestroy` disconnects the shared test database while `RegulationJobsService.onModuleDestroy` awaits its active job. With the extra live Scheduling source reads, that existing race interrupted startup activation with `EXECUTION_ERROR`, leaving the waiting version for the next operator to activate. The test now awaits the actual spied startup promise and asserts exactly one successful activation before closing; the original subsequent no-op and state/audit assertions remain. Production lifecycle behavior is unchanged. This strengthens the intended recovery proof rather than allowing either outcome.

Standards review: no mandatory violation; one optional suggestion to share the two explicit case/version lock expansions. These short local expansions remain explicit for the two distinct contributions. Spec review: no remaining T003–T007 finding. The two axes are independent. Both follow-up reviews found no remaining harness issue. The wording correction distinguishing unchanged execution settings from updated harness assertions was applied.

A second expanded run completed all **44 suites / 286 tests** in **457.211 s**, with **43 suites / 285 tests passing** and one fixture-isolation failure. Its measured peak sampled heap was **1528.9 MiB**, peak sampled RSS **1950.2 MiB**, under the unchanged **2240 MiB** default heap limit, without OOM. The fixture-isolation test had also instantiated a writer-free catalog against a fully migrated database; it now uses the real application factory and retains all native-summary, closure and guarded reset assertions. Its focused rerun passed **2/2** in **16.180 s**. Both review axes found no issue in this correction. The complete final root-command result is recorded separately below; the 285/286 diagnostic result is preserved rather than overwritten.

A subsequent root invocation with the default reporter hit the fixture-isolation test's existing 20-second timeout (21.687 s suite duration). It was stopped after this finding and is retained as a partial diagnostic, not a complete result. The expanded catalog performed 55 serial relation queries across seven startup sources. `PostgresRelationCatalog.existing` now probes each source's fixed relation array in one parameterized PostgreSQL query using `unnest`/`WITH ORDINALITY`/`to_regclass`: seven startup queries, preserving ordering, missing-relation and fail-closed behavior without caching. The timeout and assertions remain unchanged. The fixture/source-availability/frozen-facts rerun passed **3 suites / 19 tests**, 39.695 s. Both review axes found no issue in the batching change. The round-trip reduction is established from the code; no claim is made that it eliminates every possible host-load timeout.

The final successful root invocation was `pnpm test:integration -- --reporters=default --reporters=../.verification/phase4-ci-diagnosis/memory-reporter.cjs`, with `CI=true`. It generates the client and runs the entire unchanged serial integration discovery. The additional diagnostic reporter samples memory between suites without changing assertions, forcing GC or raising heap capacity.

## Final results and scoped convergence

| Check | Actual final result |
| --- | --- |
| Complete PHASE 1–4 PostgreSQL integration | **44/44 suites, 286/286 tests PASS**, 499.843 s, exit 0. No skipped tests, reset `0A000` or OOM. |
| Migration replay, exact schema parity, deliberate drift and populated-upstream preservation | `schema.spec.ts` **9/9 PASS** within the complete run. |
| T003–T004 persistence/history constraints | `phase-4-schema.spec.ts` **14/14 PASS** within the complete run. |
| Backend unit regression | **13 suites, 88/88 tests PASS**. |
| Frontend unit regression | **19 files, 111/111 tests PASS**, 306.890 s. Total root unit cases: **199/199 PASS**, exit 0. |
| Root lint, typecheck including E2E TypeScript, build/client construction, format check | All **PASS**, exit 0. Prisma schema validation also PASS. |
| Migration/schema/Required CI gate preservation | `git diff --exit-code HEAD -- backend/prisma .github/workflows/ci.yml`: PASS. All 18 migrations unchanged. |

Final sampled peak V8 heap: **1464.7 MiB**; sampled peak RSS: **1982.5 MiB**, with the unchanged **2240 MiB** heap limit. The complete machine-readable [verification record](t003-t007-foundation.json) retains source/log SHA-256 identities and per-suite memory/order samples. These are between-suite samples, not instantaneous peaks. The baseline aborted locally at the same heap limit after nine suites; the final complete run finished with zero test failures. Timing-cache order, transformed cache and host activity differ, so this is not a controlled allocation benchmark or a heap-retainer proof.

Scoped convergence checked **5 tasks / 15 Task Issue acceptance criteria**, three relevant plan decisions (additive persistence, shared owner execution and honest source integration) and all **five constitution principles**. There are zero remaining missing/partial/contradicting/unrequested findings within T003–T007. No convergence tasks are appended: T008–T040 already describe later work and remain unchecked. This is scoped foundation convergence, not whole-feature completion or acceptance. T005–T007 are verified published; current tracker synchronization is verified: #153–#155 CLOSED/COMPLETED with all eight criteria checked; #151–#152 retain verified closure and supplemental evidence.

Existing pg concurrent-query deprecation, intentional safe-error fixture logs, JSDOM pseudo-element warnings and Vite large-chunk warnings remain visible. No hosted run has tested this diff. Remaining work includes hosted CI and later task implementation. The user committed/pushed the implementation; this documentation/tracker workflow performs no commit, push or merge. Its synchronization edits are local. The implementation commit is now `dca3752`; publication/tracker read-back is recorded separately in the linked publication evidence.

## Changed-file rationale

- `backend/src/platform/transaction-context.ts`, `command-receipt.service.ts`: Scheduling row synchronization and canonical approval receipt intent at existing execution seams.
- `backend/src/season-regulations/season-write-context.ts`, `backend/src/registry-registration/registration-execution.ts`: move due-rule ownership into Season & Regulations while retaining upstream imports through re-exports.
- `backend/src/season-regulations/season-dependencies.port.ts`, `season-dependencies.service.ts`, `backend/src/scheduling/scheduling-dependency-facts.ts`, `backend/src/app.module.ts`: owned/shared source discovery, typed Scheduling contributions and actual static registration.
- `backend/tests/fixtures/phase-1-fixtures.ts`, new `phase-4-fixture-reset.spec.ts`: complete isolated reset table set and retained-catalog regression.
- New integration suites `phase-4-execution.spec.ts`, `phase-4-source-availability.spec.ts`, `phase-4-dependency-facts.spec.ts`: approved execution and owner-port seam coverage.
- Existing `phase-2-security.spec.ts`, `phase-3-execution.spec.ts`, `fixture-isolation.spec.ts`, `phase-2-regulations.spec.ts`: align obsolete catalogs with actual installed owners and wait for the actual startup recovery result before shared-database shutdown.
- `specs/004-phase-4-scheduling/tasks.md`, `quickstart.md`, `context/README.md`, `context/progress-checker.md`, and PHASE 4 verification records: local task/evidence status, preserved publication history, corrected CI coverage limits and reproducible measured results. No Phase acceptance checkbox is advanced; Task Issue completion is recorded in [publication evidence](t003-t007-publication.md).

The startup shutdown-race diagnosis uses the lifecycle ordering, the observed safe `EXECUTION_ERROR` category and the successful wait-before-close reproduction. The underlying suppressed exception was not captured, so this is an evidence-supported attribution rather than a quoted Prisma disconnect stack. It is separate from the original, independently reproduced reset `0A000` / OOM trigger.
