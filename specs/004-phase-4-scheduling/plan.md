# Implementation Plan: PHASE 4 - Schedule Creation and Adjustment

**Branch**: `phase-4-architecture-and-spectification` | **Date**: 2026-11-29 (Asia/Bangkok) | **Spec**: [approved spec](spec.md)
**Status**: Design reviewed by independent technical and business/UI reviewers; findings reconciled. No Team Leader layout/Task approval or implementation is implied.
**Input**: 38 approved requirements, 11 success criteria, UC13/UC14 and confirmed D101-D103/Q111.

## Summary

Extend the existing Scheduling area in the modular monolith for fixture preparation, independent whole-schedule publication and versioned adjustments/postponement. Separate initial draft items from stable Matches and per-Match approved revisions. Reuse the accepted security/transaction/audit/receipt seams and existing SPA components. Introduce actual scheduling dependency facts with schema/writers, correcting owner-versus-shared source discovery so introducing Match does not falsely introduce PHASE 5. No results, complete UC15, new library or infrastructure is selected.

## Technical Context

| Area | Selected existing baseline and feature use |
|---|---|
| Language/runtime | TypeScript 5.9.3, Node 24.14.0, pnpm 10.33.2; preserve actual workspace/lockfile pins and CommonJS backend. |
| Backend | NestJS 11.2.8, Prisma/client/adapter 7.10.1, pg 8.23.1, PostgreSQL 17.11. Existing HttpBusinessExecutionAdapter, BusinessExecutionService, TransactionContext, ClockService, AuditService and receipts. |
| Frontend | React 19.2.9, React Router 8.5.1, Ant Design 6.6.8, Day.js 1.11.23, existing CSS Modules and Vietnamese shared controls. No additional calendar/generator library. |
| Storage/deployment | Same-origin HTTPS Compose/Caddy reference environment; relational typed case/version/item tables, scoped FK constraints and narrowly defined snapshots. Existing media delivery/logos remain unchanged. |
| Verification | Jest/Supertest with actual PostgreSQL; Vitest/Testing Library; real Chrome/Edge via existing Playwright runner; scoped k6 lookup load; existing backup/restore tooling for scheduling-data preservation. |
| Scope/scale | N=4..20 even, 38/380 at default, complete 380-item validation. HQ-01 >=95% per in-scope read group <=2s at 20 users, 1m warm-up/10m measured, 4vCPU/8GiB/SSD declared baseline. No generation-time SLA. |
| Constraints | D024 UTC/Vietnam wall-time conversion; D084 Read Committed with explicit ordered locks; no pending capacity reservation; no false later-source readiness; no results FK stub tables. |

## Constitution Check

The pre-research check was performed against the approved Specification and current repository before design selection. Internal Spec Kit Phases 0/1 below are research/design, not project PHASE 1/PHASE 4 implementation.

| Principle | Before research | After design |
|---|---|---|
| I - Source and traceability | PASS: Q107-Q111 and approved spec bind UC13/14, BM2/QĐ2 and existing quality thresholds. Original PDF absent is disclosed. | PASS: research/model/contracts and verification map every FR/SC to owners and actual later evidence obligations. No new policy is inferred. |
| II - Scope/workflow | PASS: Team Leader's exact "Đã phê duyệt" approves the concrete Specification and Planning. | PASS: independent Plan review is reconciled before Task generation, satisfying the reviewed-Plan gate. The user's previously invoked tasks/analyze workflow may produce draft Tasks and read-only analysis; Tasks approval/linked Issues still gate implementation. No Issues/code created here. |
| III - Ownership/architecture | PASS: reuse accepted stack/module and data ownership; no new major/library choice. | PASS: Scheduling owns draft/Match/allocation changes, PHASE 2 owns regulations/lifecycle, PHASE 3 owns BM1, later PHASE 5 owns reports/results; caller-owned synchronous transaction and real typed adapters. |
| IV - Security/atomicity | PASS: current scoped authority, sessions/CSRF, independence and all-or-none publication are required. | PASS: execution/REST contracts specify final checks, all affected ordered resources, receipt digest/replay and atomic audit/history. Operational/client inputs cannot assign protected fields directly. Isolated D090/D097 fixtures retain Constitution IV's controlled-state preparation permission, with isolation/constraints and real-workflow acceptance obligations; no production bypass is introduced. |
| V - Risk-based verification | PASS: approved spec requires security, concurrency, rollback, upstream integration and regression evidence. | PASS: verification/quickstart define test-first critical boundaries, actual databases/browsers, load and preserved source thresholds; no invented execution results or blanket TDD/coverage percentage. |

No Constitution exception or unresolved design gate is claimed. Remaining UI layout approval gates UI implementation, not the ability to define data/transaction contracts.

## Project Structure

### Documentation

- [research.md](research.md): evidence, decisions, rationale and rejected alternatives.
- [data-model.md](data-model.md): fields, constraints, state transitions and migration boundaries.
- [REST](contracts/rest.md), [execution](contracts/execution.md), [UI](contracts/ui.md): external/internal execution and screen behavior contracts.
- [verification.md](verification.md), [quickstart.md](quickstart.md): requirement coverage and future runnable validation.
- `tasks.md` is generated by the separately invoked tasks workflow only after this Plan's independent review; it requires explicit approval before publication/execution.

### Source areas (planned; not created by Planning)

| Source area | Planned owner/change |
|---|---|
| `backend/src/scheduling/fixture-generator.ts`, `schedule-validation.ts` | Pure deterministic generator/structure and interval findings; no persistence/security side effects. |
| `backend/src/scheduling/schedules.service.ts`, `schedule-changes.service.ts` | Initial draft/version orchestration and UC14 decisions; reuse caller transaction. |
| `backend/src/scheduling/schedules.controller.ts`, `schedule-changes.controller.ts`, `schedules.dto.ts`, `schedule-changes.dto.ts` | Explicit REST routes/strict DTOs, safe projections and operation-specific authority. |
| `backend/src/scheduling/scheduling-dependency-facts.ts` | Actual scheduleFreeze, scheduling master-impact/pending contributions and read/lock discovery. |
| `backend/prisma/schema.prisma`, `backend/prisma/migrations/` | Typed scheduling tables, editor/basis joins, checks/indices/protected references. |
| `backend/src/season-regulations/season-dependencies.port.ts`, `season-dependencies.service.ts`, `backend/src/app.module.ts` | Owner-source/shared prerequisites and consistent startup/runtime registration, preserving existing providers. |
| `backend/src/platform/transaction-context.ts`, `command-receipt.service.ts`, existing audit/authority policies | Explicit scheduling lock/receipt kinds and audit labels; no generic delegation-lock reuse. |
| `frontend/src/features/scheduling/`, `frontend/src/app/App.tsx`, existing workspace navigation/audit label owners | Season workspace, draft editor, initial review, change/postponement/return review and history using existing shared controls. |
| `backend/tests/unit/`, `backend/tests/integration/`, `frontend/tests/`, `tests/e2e/`, `tests/performance/` | Isolated PHASE 4 suites/fixtures and regression integration; runner discovery must include PHASE 4 explicitly. |

Structure follows the current monolith/SPA, with narrow pure scheduling logic and application orchestration; no separate workflow engine or new deployed module.

## Internal Phase 0 - Research Result

[Research](research.md) resolves persistence/lifecycle mapping, dependency introduction, exact locking/replay, whole-set validation, UI reuse and verification entry points. Repository evidence plus focused read-only research agents were used; no external technology question required web research. No unresolved research placeholder remains.

## Internal Phase 1 - Design Result

Use [data model](data-model.md) and contracts as the proposed implementation contract. Generated initial versions retain immutable structural history; Match.currentScheduleRevision supplies current publication. UC14 never mutates the initial version. Evidence captured at decision time is separate from submitted proposal content. Owner-source discovery distinguishes introduced versus shared prerequisites and fails closed for genuinely partial/failed introduced sources.

The post-design Constitution Check above passes for this proposed design. Plan review must inspect the complete linked package; a green documentation check is not application acceptance.

Independent technical and business/UI reviews inspected the full package. Reconciled findings: receipt lookup explicitly precedes first-execution due-rule/time/basis checks; official snapshots are protected approval metadata; authorized approvers can retrieve complete read-only validation; every approved allocation revision captures selective historical venue descriptors, including a newly selected venue. These fixes elaborate approved requirements without new business policy. The user originally invoked plan/tasks/analyze; review completion permits draft Task generation under Constitution II's reviewed-Plan rule, while explicit Task/layout approvals remain separate. No application tests were executed by these reviews.

Subsequent read-only Analyze identified C1: a blanket model prohibition accidentally included isolated fixtures, conflicting with Constitution IV and the guarded preparation in T002/T037. On 2026-11-29 the Team Leader explicitly authorized remediation with "Được, cho phép Sửa C1". The model now limits the prohibition to operational/client inputs and expressly preserves isolated D090/D097 controlled-state preparation, database integrity and real-workflow acceptance. This corrects the implementation contract; it changes neither the Constitution nor approved business requirements. The updated Principle IV check above applies to this corrected design; follow-up Analyze is a separate read-only verification.

## Dependency and Delivery Strategy

1. Reconfirm accepted PHASE 1-3 revision ancestry and real contracts against current checkout; record any drift rather than assume previous tests still pass.
2. Introduce schema/lock kinds/source presence/adapters and actual milestone facts before exposing scheduling writers. Regression-test Match-only source introduction and partial/failed capability first.
3. Deliver US1 pure generation/draft preparation, then US2 complete approval/publication/freeze, then US3 adjustments and US4 postponement/return. US3/4 depend on real US2 Matches; they are independently verifiable increments after prerequisites, not standalone production releases.
4. Cross-cutting US5 security/history/recovery/UI states apply from the first exposed workflow and are consolidated in final evidence; do not defer core authorization/rollback to polish.
5. Obtain new-screen design approval under build-ui-ux before implementing scheduling layouts. No screenshot/mockup is represented as an approved design by this Plan.
6. Complete [verification](verification.md), record actual evidence/defects, preserve operational inputs and seek explicit PHASE acceptance. Operational O03/O08/O12-O14 retain their own release gates. PHASE 4 remains NOT_STARTED now.

## Risks and Mitigations

| Risk | Design control and required evidence |
|---|---|
| Match introduces false results source | Separate owned introduction signals from shared prerequisites; actual absent/partial/provider-error tests. |
| Cross-season allocation race | Shared Club/Stadium guards and complete lock discovery; concurrent approvals with independent readers. |
| Stale or late approval silently applies | Exact reviewed version/current item basis; fresh trusted now after waits; immutable resubmission rather than retarget. |
| Partial multi-item publication | One application-owned transaction for full change, audit and receipt; injected failure after intermediate effects. |
| Lost response or privilege revocation | Stable command key/intent digest; replay current-access checks; final authority/time coordination. |
| Historical availability confused with continuous allocation | Explicit active/released revision state; D103 tests including same UUID return. |
| Dense fixture UX hides errors or loses edits | Complete paged validation, saved-basis comparison, shared feedback/recovery and later approved layout. |

No additional infrastructure or complexity exception is required. Selected refinements are part of this Plan review; they do not reopen approved sporting policy.
