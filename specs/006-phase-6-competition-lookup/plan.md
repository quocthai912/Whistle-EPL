# Implementation Plan: PHASE 6 competition lookup

**Status:** REVIEWED AND APPROVED by the Team Leader on 2026-12-17 (Asia/Bangkok), together with the repaired Specification and all 69 Tasks. [Approval and Issue register](approval.md) own the actual reply and scope. No implementation/acceptance is inferred.
**Started:** 2026-12-16; **draft completed:** 2026-12-17 (Asia/Bangkok). **Actual branch:** `chore/phase-6-architecture-setup`.
**Feature directory / helper logical branch:** `006-phase-6-competition-lookup`.
**Input:** [Specification](spec.md); fixed inspected HEAD `7c83b27c14995c40539039931a10b3d9b03b00b0` plus explicitly approved readiness documentation in the working tree.

## Summary

Deliver UC15, UC21, UC23, BM4.1-BM4.4 and DASHBOARD-01 as anonymous/signed-in read-only selected-season lookup. Six stories contain 86 functional requirements and 14 measurable success criteria. Preserve approved seasonal/official descriptions, current media checks, common statistics, private field boundaries and all D113-D121 refinements. Scope/exclusions remain in the Specification and English Context; final reporting/awards, news authoring/integration, disciplinary/payment workflows, external data/live scores and bulk export are excluded.

Under Q131-A/D121 the Registry owner accepts unassessed U21 registrations without coercing null to false. Project only the seasonal U21 flag at the server boundary before composing public responses.

Use the existing modular monolith, public admission with canonical shared locks and narrow owner ports, strict DTOs and a stateless current-basis traversal token. Compose independent dashboard bundles and reuse PHASE 1-2 UI components behind a later layout approval gate. No new sporting entity, schema migration, persistent dataset, cache, external service dependency or calculation engine is selected. [Research](research.md) records decisions R01-R12 and inspected source evidence.

## Technical Context

**Language/Version:** TypeScript 5.9.3, Node 24.14.0, pnpm 10.33.2; existing locked workspace, no upgrades.
**Primary Dependencies:** NestJS 11.2.8, Express 5.3.0, Prisma 7.10.1, pg 8.23.1; React 19.2.9, React Router 8.5.1, Ant Design 6.6.8, Dayjs 1.11.23, Vite 8.3.5. Existing Sharp/storage adapters supply managed media. Name sorting uses built-in Intl.Collator and recorded ICU version.
**Storage:** Existing PostgreSQL 17.11 reference and approved private media adapter, current approved/official pointers and statistical projections. No new migration/index/cache selected.
**Testing:** Jest 30.5.2, Supertest 7.3.1 and real PostgreSQL integration; Vitest 5.0.5/Testing Library; Playwright 1.64.1 actual Chrome/Edge; existing k6 tool with new Phase-specific runner. Record actual runtime versions at execution; source manifest versions do not establish installed acceptance versions.
**Target Platform:** D097 reference 4 vCPU/8 GiB RAM/SSD, Ubuntu 24.04, Docker Engine + Compose v2, Caddy 2 trusted HTTPS; Vietnamese desktop/tablet/mobile browsers at TT-02 viewports. Local authoring Windows is not reference-load evidence.
**Project Type:** Existing backend/frontend web application, modular layered monolith.
**Performance Goals:** HQ-01 each named club/player/schedule/result/standings group >=95% correct responses <=2 seconds; 20 concurrent users, one-minute warm-up and ten measured minutes, full-season dataset. HQ-03 same thresholds over >=10 seasons/3,800 matches and meaningful related data. Report each group separately, dashboard/media cost and API/browser timings separately. No D105/demo waiver or new finite-sample threshold.
**Constraints:** Public GET has no actor/session requirement, no business/session/audit/receipt writes and no repair. Strict public projection, current approved/official source ownership, half-open membership semantics, verified stats, same-origin per-request media scope, no-store, current-basis restart and real browser verification. [Data model](data-model.md) C01-C20 and [contracts](contracts/rest.md) are implementation obligations. New/substantially rearranged layouts require later concrete design approval under build-ui-ux.
**Scale/Scope:** 20 clubs, 38 rounds/380 fixtures, >=600 player profiles; chosen test media parameter 20 managed logos/300 portraits with fallback. Historical >=10 seasons/3,800 fixtures and related records. These are acceptance fixtures, not production hard limits or mandated image for every player.

## Constitution Check

Both checks assess [Constitution v1.0.0](../../.specify/memory/constitution.md). The pre-research evaluation was recorded before research dispatch in [research](research.md#pre-research-constitution-check); the post-design check below assesses this completed design. PASS concerns document compliance only.

| Principle | Pre-research | Post-design evidence / result |
|---|---|---|
| I Sources and traceability | PASS | PASS: English owner links, UC/BM/HQ/decision references, Q130 scope/history retained. Fresh original PDF remains UNVERIFIED, not a fabricated reread. Spec source matrix and approved readiness own inputs. |
| II Specification-driven scope | PASS | PASS for authorized draft authoring: five-skill request permits draft spec/clarify/plan/tasks/analyze, not human approval. Actual lifecycle gates, linked approved Task Issues and implementation stay pending. No Phase checkbox advanced. |
| III Owned architecture | PASS | PASS: existing owner ports, common statistics, canonical locks and current stack; no schema/primary-library change. Contracts separate transport, owning interpretation and presentation. |
| IV Server security | PASS | PASS: server projection/qualification and query validation; public execution retains maintenance/locks without fake authority, no writes or session side effects; protected regressions and media races required. |
| V Verification and evidence | PASS | PASS: tests/load/browser/correction/security/regressions explicitly planned in verification and tasks; no optionalization, global TDD or new coverage target. Required operator/human/runtime evidence remains pending. |

No exception or complexity waiver is requested. Unresolved execution inputs are prerequisites at the owning future gate, not unanswered business design choices.

## Project Structure

### Documentation (this feature)

```text
specs/006-phase-6-competition-lookup/
  spec.md
  checklists/requirements.md
  clarification.md
  plan.md
  research.md
  data-model.md
  contracts/rest.md
  contracts/execution.md
  contracts/ui.md
  verification.md
  quickstart.md
  tasks.md
```

### Planned source changes (repository root)

```text
backend/src/
  platform/public-read-execution.ts
  public-queries/{public-query.dto,public-page-basis,public-queries.service,
                  public-queries.controller,dashboard-query.service}.ts
  season-regulations/seasons-public-read.service.ts
  registry-registration/{registry-public-facts,public-player-membership,
                         registry-public-read.service}.ts
  scheduling/schedule-public-read.service.ts
  match-results/results-public-read.service.ts
  statistics-reporting/statistics-public-read.service.ts
  statistics-reporting/season-statistics.service.ts # read-only readiness contract; formulas unchanged
  media/{public-media-read.service,public-media.controller}.ts
  app.module.ts                         # register in existing composition root
backend/tests/{unit,integration,fixtures}/phase-6-*  # actual files in tasks
backend/scripts/prepare-phase6-lookup.cjs
frontend/src/features/public-lookup/    # typed API/hook + screens + scoped CSS
frontend/src/shared/media/managed-media-url.ts
frontend/tests/phase-6-*.test.tsx
tests/e2e/phase-6-{lookup,security}.spec.ts
tests/performance/phase-6-lookups.js
playwright.config.ts                   # discovery and fixture-reset sequencing
 docs/verification/phase-6/             # future evidence, not authored PASS now
```

The existing SeasonStatistics service gains a planned query-only public-basis classification. The existing response-envelope interceptor, safe HttpClient notices, media implementation/shared image components/router and test setup may be extended with protected-caller regressions. Their exact existing paths are resolved in Tasks from the source tree. No migrations/production seeds are added. PublicQueries coordinates only: authoritative regulation, membership, scheduling/result/statistical/media logic remains with owning modules. DTO/read objects are projections, not schema entities.

## Design and delivery sequence

1. **Internal Phase 0 research (completed drafting):** inspect admission/writer locks, owner snapshots, stats descriptions, media, UI and verification harness; consolidate R01-R12. No new business question remains.
2. **Internal Phase 1 design (completed drafting):** data-model, API/execution/UI contracts, verification strategy and quickstart; recheck all five Constitution principles.
3. **Internal Phase 2 task generation (separate tasks workflow):** setup/foundation, one phase per story, cross-cutting verification; exact source paths, dependency order, constraint quotes and FR/SC coverage. These internal phases are not project PHASE statuses.
4. **Current lifecycle gates:** the repaired Specification, reviewed Plan and all 69 Tasks are explicitly approved in approval.md; publish one Issue per Task under issue-tracker conventions, then await separately instructed implementation with the UI layout gate and required verification.
5. **Implementation delivery order:** foundation -> US1 (smallest demonstrable slice), then US2-US5 with owner-local implementation and serialized shared wiring, then US6 composition; all six and cross-cutting evidence are required for PHASE 6 acceptance. Story-local tests can run with isolated seeded season IDs without relying on another story's UI.

## Read design and validation

[REST](contracts/rest.md) defines exact route/query/sort/envelope/error semantics, [execution](contracts/execution.md) defines locks/ownership/media, and [UI](contracts/ui.md) defines public states/navigation. [Data model](data-model.md) owns projection fields and C01-C20. Avoid duplicate calculations or alternate DTO semantics in controllers.

Targeted test-first applies to public admission, allowlists/qualification, temporal selection, literal query and basis/race rules: record meaningful failing cases before corresponding code. Other verification can be developed alongside implementation. [Verification](verification.md) maps every success criterion to intended evidence; [quickstart](quickstart.md) is a future runnable guide, not executed proof. Automated field/count/filter/order/statistical oracles must be independent of production projection calculations.

## Comprehensive draft review corrections - 2026-12-17

The [review record](review.md) records source-backed findings and their repairs before rerunning read-only analyze. The design now explicitly distinguishes typed insufficient statistical basis from source failure and verified zero; the existing Statistics owner gains a query-only public-readiness classification without changing formulas/protected reads. Season discovery must be fully selectable beyond page 1, including an explicit target outside the loaded page; its token includes semantic default changes. UUID v4/source requiredness and absent-lock translation are explicit. Functional fixtures precede targeted integration tests; browser wiring uses those fixtures after foundation reset. Verification fixes exact request mixes, normalized browser manifests, trusted clock/target bindings and distinct campaign inputs. All five Constitution results remain document-level PASS; no new business decision, waiver, library or schema is selected.

## Complexity Tracking

No Constitution violations or justified exceptions. Reuse admission, locks, owner modules, existing UI and tools. Additional public read adapters are required to separate anonymous qualification from protected HttpExecutionAdapter authority. Stateless readBasis and independent dashboard bundles implement approved consistency/failure semantics without persisted snapshots or new infrastructure.
