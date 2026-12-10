# Implementation Plan: PHASE 5 - Official Results and Statistics

**Branch**: phase-5-architecture-and-spectification | **Date**: 2026-12-10 | **Spec**: [spec.md](spec.md)

**Status**: APPROVED by the Team Leader on 2026-12-10 (Asia/Bangkok), including the linked research, data model, contracts and verification design. See [approval evidence](approval.md). Concrete new UI layout approval, implementation and acceptance remain separate gates.

**Input**: [Feature specification](spec.md), approved English Context through Q121/D112 and existing implementation at 221cb20c627fe10a99f814cb36586d31826aa4f0. Actual git branch stays unchanged; helper BRANCH output is the logical feature alias, as explained in [research R10](research.md#r10--artifact-resolution-and-approval-boundaries).

## Summary

Deliver seven user-story increments covering UC16–UC20, automatic official statistics and the approved progression/reconciliation/impact-review extensions. Reuse the existing modular layered backend, PostgreSQL caller transaction, identity/authority/receipt/audit services and React workspace conventions. New Match Results owns reports/facts/decisions; Statistics & Reporting owns pure calculations/projections; Scheduling owns reconciliation writes. Source and readiness adapters connect the accepted earlier Phases without introducing full PHASE 6/PHASE 7 workflows.

Detailed decisions/alternatives are in [research](research.md). [Data model](data-model.md), [REST](contracts/rest.md), [execution](contracts/execution.md), [UI responsibilities](contracts/ui.md), [verification matrix](verification.md) and [quickstart](quickstart.md) form one reviewable design. They describe future implementation, not installed functionality.

## Technical Context

**Language/Version**: Existing TypeScript 5.9.3, Node 24.14.0 and pnpm 10.33.2; no upgrade.

**Primary Dependencies**: Existing Nest 11.2.8/Express 5.3.0, Prisma/client/adapter-pg 7.10.1 and pg 8.23.1; React 19.2.9, router 8.5.1, Ant Design 6.6.8, Dayjs 1.11.23 and Vite 8.3.5. Exact versions come from current manifests, not newly researched latest releases.

**Storage**: Existing PostgreSQL 17.11 reference deployment; additive typed relations/FKs/checks/immutable-history guards. Managed media remains with the existing provider. No cache/broker/event-sourcing store or asynchronous projection pipeline.

**Testing**: Existing Jest 30.5.2/Supertest 7.3.1/PostgreSQL integration; Vitest 5.0.5/Testing Library; Playwright 1.64.1 actual Chrome/Edge; k6; Python/Bash ops. Tests are required by FR-065/FR-066. Targeted test-first work applies to calculations, validation and critical transaction behavior; no universal coverage percentage/TDD mandate.

**Target Platform**: D097 Linux reference server, Windows/Ubuntu development/CI and required desktop browsers/viewports. HTTPS/same-origin/session/CSRF contracts remain D080/D087/D096.

**Project Type**: Existing pnpm frontend/backend web application, one database and synchronous internal owning-module services.

**Performance Goals**: HQ-02 each valid confirmation/correction group >=95% within 2 seconds, including lock waiting/rebuild/commit/response, under D105 20-user, 1-minute warm-up/10-minute measurement. Use [R09](research.md#r09--executable-finite-confirmation-benchmark) valid paced waves and full datasets; declare counts/errors/gaps. Preserve HQ-04 <=5 seconds for its owning later report workflow; do not claim it implemented here.

**Constraints**: Final current authority/time; Read Committed plus ordered explicit locks; at most three total executions for known-rollback transient failures; 24-hour same-intent receipts; exact immutable submitted bases; one full affected-season rebuild; separate review freshness; no cross-season leakage. D098 required fast CI remains mandatory, while browser/load/recovery acceptance is separately executed.

**Scale/Scope**: Seven stories, 66 FRs/14 SCs; 20-club/38-round/380-Match/600-player full-season fixture; two-season isolation, complete 4/6-club ties, later owning >=10-season/3,800-Match acceptance. Real operator inputs remain separate; fixture values are not production defaults.

## Constitution Check

**Pre-research gate**: PASS, recorded in research.md before dispatching three focused read-only research agents. **Post-design gate**: PASS after data-model/contracts/quickstart/verification artifacts were generated and checked against the same five principles. No exception is required; human artifact approval and later implementation evidence remain separate.

| Principle | Design compliance and retained gate |
|---|---|
| I Sources/Traceability | Spec/owners/FRs retain UC16–UC20, BM3/QĐ3/QĐ5 and quality/decision references. English artifacts use glossary vocabulary; Q112–Q121 provenance remains in Context/ADR. No fresh PDF comparison is claimed. |
| II Controlled SDD | The initial request authorized the specify→clarify→plan→tasks→analyze draft package. The subsequent explicit Team Leader approval approves Specification/Plan/Tasks and authorizes one Issue per Task; [approval.md](approval.md) records that separate milestone. Only fulfilled document/tracker checklist items may advance; implementation/acceptance remain evidence-based. |
| III Owned Architecture | Reuse D079 owning modules and D097 pinned stack. Typed cases/proposals/sources elaborate D095; current Match facts are separate from Draft candidates. Scheduling alone releases allocation. Caller owns cross-module transaction. No exception or new primary library. |
| IV Security/Atomicity | Shared final authority, strict DTOs/safe projections, complete ordered locks, immutable intents/receipts and rollback cover every added path. Source corrections and review causes/holds commit together; current access precedes replay disclosure. |
| V Verification/Evidence | Required unit/domain/PostgreSQL/security/race/fault/browser/load/recovery/regression tasks are explicit. D105 waveform, manual oracle and evidence recording preserve source thresholds. Draft checks do not establish software acceptance. |

No Constitution exception is requested. The pre/post-design checks above describe the generation milestone; the subsequent artifact approval is recorded separately. Unexecuted operator/CI/browser/performance/acceptance inputs are not silently marked passed.

## Project Structure

### Documentation (this feature)

```text
specs/005-phase-5-results-statistics/
  spec.md
  checklists/requirements.md
  plan.md
  research.md
  data-model.md
  contracts/rest.md
  contracts/execution.md
  contracts/ui.md
  quickstart.md
  verification.md
  tasks.md
```

### Source Code (repository root; planned additions/extensions)

```text
backend/prisma/schema.prisma
backend/prisma/migrations/202612100001_phase5_results_foundation/migration.sql
backend/prisma/migrations/202612100002_phase5_results_integrity/migration.sql
backend/src/match-results/
  match-reports.controller.ts / match-reports.dto.ts / match-reports.service.ts
  match-progression.service.ts / progression-corrections.service.ts
  result-decisions.service.ts / eligibility-reviews.service.ts
  results-execution.ts / results-dependency-facts.ts
  report-validation.ts / report-projection.ts
backend/src/statistics-reporting/
  season-statistics.service.ts / standings-calculation.ts
  achievement-calculation.ts / statistics-dependency-facts.ts
backend/src/scheduling/schedule-reconciliation.service.ts
frontend/src/features/results/
  ResultsWorkspace.tsx / MatchReportEditor.tsx / MatchReportReview.tsx
  OfficialCorrectionReview.tsx / ProgressionCorrectionReview.tsx
  EligibilityReview.tsx / ResultsHistory.tsx / Results.module.css
  results-model.ts / results-access.ts
backend/tests/unit/ + backend/tests/integration/
frontend/tests/ + tests/e2e/phase-5-*.spec.ts
backend/scripts/prepare-phase5-results.cjs
tests/performance/phase-5-results.js
ops/backup/tests/phase-5-recovery.sh + phase-5-recovery-preflight.cjs + phase-5-recovery.cjs
docs/verification/phase-5/
```

**Structure Decision**: Reuse current folders/platform modules and create owned result/statistics families. Extend app.module.ts, platform lock/receipt maps, season dependency catalog/providers/lifecycle, registry source corrections/impact discovery, scheduling target-Match gate/history and frontend router/auth/session-view/navigation. Exact filenames are fixed in Tasks/contracts; no source files are created by this document workflow.

## Internal Phase 0 — Research Completed

R01–R10 resolve actual-fact storage, immutable state/provenance, source capabilities, transactional/replay order, impact freshness, prior-Phase fixes, pinned frontend/tooling, benchmark feasibility and feature-path resolution. No new business question or unresolved technical research marker remains. External API/provider research is not needed for this approved offline core scope.

## Internal Phase 1 — Design and Contracts

1. Implement typed scoped report/event/official/freeze/correction/reconciliation/review sources per data-model.md. Add both migrations without rewriting published ones; extend existing identity/snapshot/source guards and index for season/full rebuild/official lookup.
2. Introduce complete result schema/writer/providers together, with capability granularity distinguishing UC20 from later UC22. Supply genuine composite impacts and review readiness; preserve unavailable-source rejection and existing absent-owner behavior.
3. Use caller-owned result decisions and full-season rebuild. First freeze and reconciliation origin are historical; current pointers alone feed sporting calculations. Synchronize reviewed actual facts, report snapshots, corrections and hold transitions.
4. Extend actual Registry master/registration source commands to discover all affected seasons before Player locks, store typed provenance and call Results impact services in the same transaction. Never acquire a new lower-order Season lock after mutation.
5. Deliver UI responsibilities through existing shared components/request recovery, with a distinct later layout-approval gate. Backend capabilities/permissions remain authoritative; revision/key internals are not ordinary user form fields.
6. Provide real PostgreSQL race/fault/schema tests, immutable manual calculation fixtures, actual browser flows, declared D105 campaigns and isolated restore/projection verification. Evidence paths record revision/environment/scenario/outcome and retained input gates.

## Delivery Dependencies and Boundaries

Shared setup/schema/platform/source capability work precedes story implementation. US1 enables US2; US2 provides official prerequisites for US3/US4/US7. US5 uses US1; US6 joins US2/US3 and Scheduling; US7 consumes Registry sources and exports real readiness to existing summary/closure contracts. Stories can use isolated valid prerequisites for tests; the complete PHASE 5 cannot be accepted as only a partial MVP.

Required prior-Phase extensions: target-Match UC14 gate; third reconciliation origin/identity guards; historical first-freeze facts; real Registry impacts; capability catalog; session-view delegated result-correction projection; router/navigation and Playwright matcher registration. These preserve accepted criteria and require regression, not new permission/architecture policy.

PHASE 6 full lookup/dashboard and PHASE 7 report/ranking/summary generation UI remain deferred. Existing summary/readiness records may be read/held/restored according to the approved policy without fabricating an absent finalization capability. O02/O05/O08 operational inputs and later integrated/human/deployment/recovery gates remain separately tracked.
