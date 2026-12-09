# PHASE 4 T022–T024 — exact-basis schedule adjustments

Date: 2026-12-04 (Asia/Bangkok). Review baseline:
`5ef557e991e29c4ef1b6d40b801593afa457439e`; current checkout:
`feat/phase-4-schedule-adjustments`. Status: locally implemented and verified for
T022–T024, with the full-run baseline timing failure retained below. Source
publication is now verified at [533e49d](https://github.com/quocthai912/Whistle-EPL/commit/533e49d6d1364d19be42ae0d7bd208460beea756); see [publication and criterion evidence](t022-t024-publication.md). Hosted CI and PHASE acceptance are not established by this record.

## Scope and authorization

The user requested T022, T023 and T024 with Spec Kit implementation/convergence,
TDD, codebase-design and independent Standards/Spec review. The user explicitly
approved both test seams: protected UC14 HTTP with actual PostgreSQL, and the
existing transaction interface with independent connections and controlled fault
injection. The user also approved the review baseline above. The requirements
checklist passed 16/16; `.specify/extensions.yml` is absent.

Intent remains owned by the [approved specification](../../../specs/004-phase-4-scheduling/spec.md),
[plan](../../../specs/004-phase-4-scheduling/plan.md),
[tasks](../../../specs/004-phase-4-scheduling/tasks.md),
[REST contract](../../../specs/004-phase-4-scheduling/contracts/rest.md),
[execution contract](../../../specs/004-phase-4-scheduling/contracts/execution.md)
and [data model](../../../specs/004-phase-4-scheduling/data-model.md).
The existing linked Issues are #170, #171 and #172; their read-back descriptions
match the tasks and have one verified Acceptance Criterion each. Publication
is verified; Issues #170–#172 were freshly read back CLOSED/COMPLETED with
3/3 criteria checked, `completed`, no `ready-for-agent` and one evidence comment
each. The user confirmed the coordinated body-edit window. The new
publication/tracker documentation edits remain local until separately committed/pushed.

## Implementation and traceability

| Task / requirements | Implementation and observable behavior |
| --- | --- |
| T022; FR-013/014/019–024/030–032 | Real-workflow PostgreSQL cases exercise a two-Match swap, same-Match/overlapping contenders, disjoint basis preservation, cross-season Stadium contention, late no-play evidence, direct/delegated/all-editor rights, revocation, exact receipt replay, lock waits and atomic faults. |
| T023; FR-019–024/028–032 | Typed Draft/case/version lifecycle; immutable Pending content and explicit successors with inherited contributors; exact expected Match/allocation revisions; full-set replacement validation; current source and final authority/time gates; atomic approved revisions/current pointers, evidence, audit and receipts. |
| T024; FR-001/020–024/033/035 | Registered UC14 routes and strict nested DTOs; protected current-scope reads/full validation; safe inaccessible-season conflict projections; normalized reviewed decision inputs; bounded paged lists/history with immutable before/after allocation snapshots. |
| Prerequisite constraints | Reuses Season-owned due-rule handling, frozen planning parameters, session/Origin/CSRF execution, ordered old/current/proposed resource guards, existing dependency discovery and receipt retention/retry behavior. No new dependency or migration. |

`ScheduleChangesService` contains orchestration behind the HTTP/transaction seams.
Pure interval/whole-set validation remains in the existing Scheduling owner.
`schedule-descriptors.ts` shares the approved-snapshot fixture label implementation
with initial schedules, preserving historical names after master edits.

ALLOCATE handles normal unstarted Match adjustments in this increment. Sporting
POSTPONE/return behavior remains T027–T028. UI work, complete public UC15, scale,
recovery and whole-PHASE acceptance remain under their existing later tasks.
If Results is genuinely absent, no official results are invented; catalog/source
failure blocks new execution. A future introduced Results source that cannot
establish selected-Match eligibility also fails closed. A completed matching
receipt still follows current-access replay before first-execution business gates.

## Environment and evidence discipline

- Windows checkout; Node **24.14.0**, pnpm **10.33.2**, PostgreSQL
  **17.11 (Debian 17.11-1.pgdg12+2)**, actual container image
  `postgres:17.11-bookworm@sha256:839fbb5a4942a7758dd93e18b42ea5649807491a0545b5eeeb8f0b8bb11857a5`.
- Guarded target `whistle_test_phase4_integration`, loopback port **55444**,
  container `whistle-phase4-tests`; no operational database reset.
- Small deterministic fixtures execute actual regulation/BM1/initial schedule
  submission and independent approval through HTTP. Two-season contention uses
  an explicitly isolated overlapping-calendar/role setup followed by those real
  workflows. These are functional fixtures, not D090 full-season/load acceptance.
- Synthetic clock and test-only PostgreSQL triggers provide deadline and failure
  control. Faults after intermediate allocations, Match updates, case pointer,
  audit and receipt completion are observed through independent authorized HTTP
  reads; private evidence must roll back with the rest of the decision.
- Raw safe logs are retained locally under ignored
  `.verification/phase4-adjustments/`. The source identities are recorded in
  [t022-t024-adjustments.json](t022-t024-adjustments.json).

The first create/read test failed with the absent route (404); the swap test
failed at absent submit. Subsequent red/green cycles covered late no-play
evidence, source failure, exact-case receipt recovery, strict input/UUID handling
and the final submit clock gate. The clock test sweeps external time transitions
without assuming a private clock-call count. Review regressions cover saved Draft
audit, validation labels, uppercase evidence/acknowledgements and explicit date
basis retention. Initial setup failures and a fixture swap that really conflicted
were corrected before counting successful behavior checks.

## Verification

| Check | Actual result |
| --- | --- |
| T022–T024 PostgreSQL cases | **25/25 PASS**, included in the final full regression against the recorded source identities. |
| Complete PostgreSQL regression | **352/353 PASS; 48/49 suites PASS**, 1115.868 seconds. One existing `fixture-isolation.spec.ts` case exceeded its original 20-second timeout. This full run exited 1 and is not reported as a clean full-suite pass. |
| Isolated fixture-isolation rechecks | **2/2 PASS twice**, with the original timeout and unchanged test/source: 16.979 seconds and 9.895 seconds overall. |
| Backend unit tests | **127/127 PASS**, 15/15 suites. |
| Frontend unit tests | **172/172 PASS**, 22/22 files; root units **299/299 PASS** including backend. |
| Root lint / typecheck / build / format | **PASS**, including CommonJS Prisma/client verification. The first format check flagged the adjustment test file; Prettier normalization and the repeated root format check passed. |

The pre-review focused suite passed 23/23 cases; three selected review regressions
then passed (22 unrelated cases skipped). Backend typecheck/lint passed after
remediation. Full-regression failure stopped its chained root gates; they were
then run in a separate verified sequence. Existing pg deprecation, jsdom
pseudo-element and Vite chunk-size advisories did not fail those gates.

Application source identities remain identical to the full PostgreSQL run.
After runtime checks, only Prettier formatting of the adjustment test file changed;
the manifest retains both its tested and final SHA-256 values. No implementation,
assertion or timeout changed in that final formatting step.

The `diagnosing-bugs` workflow used the existing fixture-isolation suite as the
red-capable repro. The full-run timeout did not reproduce in either fresh isolated
execution. Its cause is unconfirmed; no deterministic minimized red remains, so
hypothesis/instrumentation/code-fix phases were not fabricated. No baseline test,
timeout or assertion was changed. The initial full-run timing failure remains
explicit evidence, rather than being overwritten by the successful rechecks.

Reproduce with the pinned toolchain and explicit isolated test environment:

```powershell
pnpm test:integration
pnpm test:unit
pnpm lint
pnpm typecheck
pnpm build
pnpm format:check
```

The focused suite is
`pnpm --filter @whistle-epl/backend exec jest --config jest.integration.config.cjs --runInBand phase-4-adjustments.spec.ts`.
No new browser capture is required by the approved backend seams. Existing
browser/Phase acceptance evidence keeps its original scope.

## Standards

Independent review initially reported two hard findings (final Draft-write
authority and saved-edit audit) and one possible duplication smell. All were
corrected; the reviewer rechecked the changed implementation and reported
**0 hard findings and 0 remaining heuristics**. The final checks follow all awaited
item validation; `create` now shares `checkItems`; per-Match and textual edit
history uses explicit bounded audit allowlists.

## Spec

Independent review initially reported four findings: overwritten Draft edit
history, missing validation labels, inconsistent decision UUID canonicalization
and missing explicit outside-season acknowledgement metadata. All were corrected
and independently rechecked with **0 remaining Spec findings**.

At the original pre-commit review, `git diff <base>...HEAD` and the commit list were empty.
The authorized WIP review therefore used `git diff <base> --` plus the new source
and test files. Review did not create commits or imply publication.

## Scoped convergence

Scope is the requested T022–T024 and their backend prerequisites: 16 directly
traced FR keys, six US3 acceptance scenarios, eight plan obligations and all five
Constitution principles. Existing T025–T040 remain separate planned work and are
not duplicated as new convergence tasks. The present implementation has no
remaining scoped code gap after independent review and the completed scoped
verification. The baseline full-run timeout remains a verification limitation;
it does not establish a clean whole-Phase regression or acceptance.

Convergence itself has not rewritten existing tasks or changed any checkbox.
The task file SHA-256 before/after the read-only assessment is
`ac56bf87b73e49d101e78d09d08377f758eeb968ee63bf024d32e3fccef16ffc`.
After final checks, the separate implementation-tracking step marked only
T022–T024 complete. No convergence tasks or empty phase header were appended.
PHASE 4 remains `IN_PROGRESS`; existing acceptance checkboxes and approval history
are preserved.
