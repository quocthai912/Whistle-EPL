# Tasks: PHASE 7 — Competition reports and season summary

Approved 2026-12-28. Derived from [Specification](spec.md), [Plan](plan.md), [model](data-model.md), [research](research.md), [contract](contracts/uc22.md) and [validation guide](quickstart.md). See [coverage](coverage.md). See [approval and Issue register](approval.md).

## Format and path conventions

Repository-relative paths include proposed files. T numbers are stable within this package. After lists direct dependencies. P means separate files after the listed predecessors pass. Run parallel verification only on isolated targets. For each test-first group record the failing behavior before implementation, then rerun through green at the story checkpoint. All references identify required behavior.


## Phase 1: Setup (Shared Infrastructure)

[Setup publication and evidence](../../docs/verification/phase-7/t001-t003-publication.md) · T001–T003 complete.

- [X] T001 Record G0, approved revision, upstream dependency and D098 baseline in docs/verification/phase-7/baseline.md. List O05/06/07/11/13/16 limits and verify implementation gates. **After** approval gates. **Trace** FR-001 FR-022 SC-005.
  **Issue:** [#396](https://github.com/quocthai912/Whistle-EPL/issues/396)
- [X] T002 [P] Audit navigation, public tables, SeasonLifecycleReview and OfficialCorrectionReview. Record screen family, state matrix and substantial layout approval in docs/verification/phase-7/ui-review.md before UI work. **After** T001. **Trace** FR-002 SC-006.
  **Issue:** [#397](https://github.com/quocthai912/Whistle-EPL/issues/397)
- [X] T003 [P] Pin compatible D097 ExcelJS in backend/package.json and pnpm-lock.yaml. Verify frozen install, Node 24 CJS build and native dependencies. **After** T001. **Trace** FR-012 SC-002.
  **Issue:** [#398](https://github.com/quocthai912/Whistle-EPL/issues/398)

## Phase 2: Foundational (Blocking Prerequisites)

[Foundation publication and evidence](../../docs/verification/phase-7/t004-t010-publication.md) · T004–T010 complete at `4264f6b` (10/57 at that milestone).

[T011–T023 publication](../../docs/verification/phase-7/t011-t023-publication.md) · BM5.1 and BM5.2 complete at `e6f3862` (23/57 at that milestone).

[T024–T036 publication](../../docs/verification/phase-7/t024-t036-publication.md) · US2 ranking resolution and UC19 rechecks complete at `6c9edfe` (36/57 at that milestone).

[T037–T051 publication](../../docs/verification/phase-7/t037-t051-publication.md) · US3 season summary and closure readiness complete at `2ed497d` (51/57 overall). GitHub verified #432–#446 closed with all 15 criteria checked. T052–T057 remain open.

- [X] T004 Build guarded deterministic season builders in backend/tests/fixtures/phase-7-season.ts for empty, partial, postponed, complete and multi-season states. Refuse nonisolated reset and seed only synthetic identities. **After** T002, T003. **Trace** FR-003 FR-004 SC-001 SC-003 SC-004.
  **Issue:** [#399](https://github.com/quocthai912/Whistle-EPL/issues/399)
- [X] T005 [P] Write failing direct role, session, editor, CSRF, scope, retry and audit rollback cases in backend/tests/integration/phase-7-authority.spec.ts. Verify real transaction time and replay access. **After** T004. **Trace** FR-001 FR-022 FR-023 SC-005.
  **Issue:** [#400](https://github.com/quocthai912/Whistle-EPL/issues/400)
- [X] T006 [P] Create independent manual expected rows, original group tables, positive joint awards and absence oracles in backend/tests/fixtures/phase-7-expected.ts without importing production calculators. **After** T004. **Trace** FR-003 FR-005 FR-007 FR-008 FR-013 FR-026 FR-027 SC-001 SC-003 SC-004.
  **Issue:** [#401](https://github.com/quocthai912/Whistle-EPL/issues/401)
- [X] T007 Extend backend/src/identity-access/authority.policy.ts and backend/src/identity-access/session.service.ts with explicit managed-season report actions and capability projection. Deny delegated approval and stale or password-only sessions. **After** T005, T006. **Trace** FR-001 FR-022 SC-005.
  **Issue:** [#402](https://github.com/quocthai912/Whistle-EPL/issues/402)
- [X] T008 Extend backend/src/platform/transaction-context.ts lock types and backend/src/platform/command-receipt.service.ts coverage per Plan §Transaction. Verify earlier-resource restart, D084 replay and concurrent contenders. **After** T007. **Trace** FR-022 FR-023 SC-005.
  **Issue:** [#403](https://github.com/quocthai912/Whistle-EPL/issues/403)
- [X] T009 Implement shared command guard and protected audit projection in backend/src/statistics-reporting/report-command.service.ts using current actor, revision, exact basis, origin and receipt protocol. Verify rollback and searchable redacted history. **After** T008. **Trace** FR-022 FR-023 SC-005.
  **Issue:** [#404](https://github.com/quocthai912/Whistle-EPL/issues/404)
- [X] T010 Register guarded phase-7 integration and browser discovery in .github/workflows/ci.yml and playwright.config.ts. Isolate databases, enforce HTTPS and fail empty discovery without weakening prior jobs. Configure browser and integration lifecycle in tests/e2e/phase-7-fixture.ts and backend/tests/fixtures/phase-7-environment.ts using D090 guards. Wire an explicit PHASE 7 mode in tests/e2e/global-setup.ts. Seed after guarded reset, reject mixed PHASE 6/7 modes and preserve other suites. Add tests/e2e/phase-7-bootstrap.spec.ts verifying the fixture identity and anonymous workspace denial on the existing protected shell before the first report UI exists. **After** T009. **Trace** FR-002 FR-012 SC-006.
  **Issue:** [#405](https://github.com/quocthai912/Whistle-EPL/issues/405)

## Phase 3: User Story 1 - Issue standings and scorer lists (P1, MVP)

**Goal and independent test** — Deliver matching reviewed files. Test a first draw, transfer and correction with no playoff order using quickstart scenario 1.

### Tests for User Story 1

- [X] T011 [P] [US1] Write failing aggregation tests in backend/tests/unit/phase-7-reports.spec.ts using both 0–0 and 2–0 first matches, fixed groups, own goals, transfers, U21 gaps, repeated labels and alternative rules. **After** T010. **Trace** FR-003 FR-004 FR-005 FR-006 FR-007 FR-008 FR-009 FR-013 FR-014 SC-001.
  **Issue:** [#406](https://github.com/quocthai912/Whistle-EPL/issues/406)
- [X] T012 [P] [US1] Write backend/tests/integration/phase-7-export.spec.ts with held generation, fresh and stale header, changed sources, unrelated changes, midnight, revocation, write failure and zero-byte denial assertions. **After** T010. **Trace** FR-001 FR-009 FR-010 FR-011 FR-012 SC-002 SC-005.
  **Issue:** [#407](https://github.com/quocthai912/Whistle-EPL/issues/407)
- [X] T013 [P] [US1] Write frontend/tests/phase-7-reports.test.tsx for pagination, late responses, empty and failure distinction, confirmation, accessible feedback, invalid MIME, protected download and image regression. **After** T010. **Trace** FR-002 FR-006 FR-011 FR-012 SC-001 SC-006.
  **Issue:** [#408](https://github.com/quocthai912/Whistle-EPL/issues/408)

### Implementation for User Story 1

- [X] T014 [US1] Extend backend/src/statistics-reporting/standings-calculation.ts and backend/src/statistics-reporting/season-statistics.service.ts to verify directed published membership and frozen rules, expose fixed original-group facts, and retain all unplayed clubs. **After** T011, T012, T013. **Trace** FR-003 FR-004 FR-005 FR-013 SC-001 SC-003.
  **Issue:** [#409](https://github.com/quocthai912/Whistle-EPL/issues/409)
- [X] T015 [US1] Read official appearance versions and approved names via backend/src/match-results/match-reports.service.ts and backend/src/registry-registration/registration-dependency-facts.ts. One consistent season view. U21 is required for each scoring context. **After** T014. **Trace** FR-003 FR-007 FR-008 SC-001.
  **Issue:** [#410](https://github.com/quocthai912/Whistle-EPL/issues/410)
- [X] T016 [US1] Implement backend/src/statistics-reporting/report-projection.service.ts with full ordered BM5.1/2 fields, scope warnings, paired labels, stable identity totals, Vietnam dates and first-result gates. Reconcile manual oracles. **After** T015. **Trace** FR-005 FR-006 FR-007 FR-008 FR-009 FR-014 SC-001.
  **Issue:** [#411](https://github.com/quocthai912/Whistle-EPL/issues/411)
- [X] T017 [P] [US1] Implement form-specific canonical digest and fresh decision reads in backend/src/statistics-reporting/report-preview.service.ts. Bind account and reviewed fields per contract. Exclude unrelated changes. **After** T016. **Trace** FR-009 FR-010 FR-011 SC-005.
  **Issue:** [#412](https://github.com/quocthai912/Whistle-EPL/issues/412)
- [X] T018 [P] [US1] Implement backend/src/statistics-reporting/report-workbook.service.ts with ExcelJS literal cells, safe line wrapping, headings, standalone playoff notices and empty scorer output. Compare reopened cells with fixture values. **After** T016. **Trace** FR-005 FR-007 FR-008 FR-012 FR-014 SC-001 SC-002.
  **Issue:** [#413](https://github.com/quocthai912/Whistle-EPL/issues/413)
- [X] T019 [US1] Implement backend/src/statistics-reporting/report-release.service.ts with bounded private staging, prebuild and synchronized release checks, cleanup, size and integrity validation. No public address. Discard staged content on every exit. **After** T017, T018. **Trace** FR-001 FR-009 FR-010 FR-011 FR-012 SC-002 SC-005.
  **Issue:** [#414](https://github.com/quocthai912/Whistle-EPL/issues/414)
- [X] T020 [US1] Wire BM5.1/2 preview and export in backend/src/statistics-reporting/reports.controller.ts and backend/src/app.module.ts. Verify authorized binary, no-store, typed JSON failures and direct denial. **After** T019. **Trace** FR-001 FR-002 FR-006 FR-010 FR-011 FR-012 SC-001 SC-005.
  **Issue:** [#415](https://github.com/quocthai912/Whistle-EPL/issues/415)
- [X] T021 [US1] Extend frontend/src/shared/http/client.ts and frontend/src/features/reports/api.ts for scoped previewKey header, content checks, JSON failures, session expiry and object URL cleanup. Preserve existing image behavior. **After** T020. **Trace** FR-002 FR-010 FR-011 FR-012 SC-005 SC-006.
  **Issue:** [#416](https://github.com/quocthai912/Whistle-EPL/issues/416)
- [X] T022 [US1] Add frontend/src/features/reports/ReportsWorkspace.tsx with approved selector, paged preview, complete notices, cancellation and explicit download. Wire scoped route in frontend/src/app/router.tsx and navigation in frontend/src/app/App.tsx. **After** T021. **Trace** FR-002 FR-005 FR-006 FR-007 FR-008 FR-009 FR-014 SC-001 SC-006.
  **Issue:** [#417](https://github.com/quocthai912/Whistle-EPL/issues/417)
- [X] T023 [US1] Exercise real downloads in tests/e2e/phase-7-reports.spec.ts on both browsers with more than 20 rows. Reopen and compare every field including literal names. Run US1 suites and record docs/verification/phase-7/reports.md. **After** T022. **Trace** FR-002 FR-003 FR-005 FR-006 FR-007 FR-008 FR-009 FR-010 FR-011 FR-012 FR-014 SC-001 SC-002 SC-006.
  **Issue:** [#418](https://github.com/quocthai912/Whistle-EPL/issues/418)

## Phase 4: User Story 2 - Resolve decisive ties and review corrections (P2)

**Goal and independent test** — Apply only valid independent orders. Test a complete season with two boundary ties and compare public and private ranks using scenario 2.

### Tests for User Story 2

- [X] T024 [P] [US2] Add failing backend/tests/integration/phase-7-ranking.spec.ts for simultaneous creation, exact permutation, evidence, editor separation, returns, withdrawals, stale approval and both disposition sequences. Test missing, swapped version, actor and action sourceKeys, equal-total source changes, stale revision, temporary block recovery and exact retry. Test stale ORDER and DISPOSITION withdrawal, return, revision conflict, replacement and reuse after return with distinct predecessor and original evidence. Reject cancelled or contradictory evidence. **After** T023. **Trace** FR-013 FR-014 FR-015 FR-016 FR-017 FR-020 FR-021 FR-022 SC-003 SC-005.
  **Issue:** [#419](https://github.com/quocthai912/Whistle-EPL/issues/419)
- [X] T025 [P] [US2] Add backend/tests/integration/phase-7-correction.spec.ts for unchanged scorer-only and changed mutual facts, split/merge, failed second comparison and public/official atomicity. **After** T023. **Trace** FR-018 FR-019 FR-020 FR-021 FR-023 SC-003 SC-005.
  **Issue:** [#420](https://github.com/quocthai912/Whistle-EPL/issues/420)
- [X] T026 [P] [US2] Write frontend/tests/phase-7-ranking.test.tsx for independent review, changed evidence, warning removal, conflicts and historical access. **After** T023. **Trace** FR-014 FR-016 FR-017 FR-020 FR-021 SC-003 SC-006.
  **Issue:** [#421](https://github.com/quocthai912/Whistle-EPL/issues/421)

### Implementation for User Story 2

- [X] T027 [US2] Extend backend/prisma/schema.prisma for case, scoped version and editor records per model. One active case per season and scope. All pointers stay in scope. Kind ORDER requires a permutation, played date, summary and reference. DISPOSITION requires a correction, reason and comparison and forbids rank input. RankingResolutionClub has primary key (resolutionVersionId, clubId), unique affectedPosition and unique resolvedOrder per version. ORDER covers exactly the scope. DISPOSITION has no order rows. Keep basis differences, reason and applicability finding. Fresh evidence has no reuse link. Store original approved evidence separately from predecessor. Enforce D095 lengths on playoffSummary (2,000) and originalReference (500). **After** T024, T025, T026. **Trace** FR-015 FR-016 FR-017 FR-020 FR-021 FR-022 SC-003 SC-005.
  **Issue:** [#422](https://github.com/quocthai912/Whistle-EPL/issues/422)
- [X] T028 [US2] Add ranking comparison and obligation relations to backend/prisma/schema.prisma and enforce model checks, foreign keys and partial uniqueness in backend/prisma/migrations/202612280001_phase7_ranking/migration.sql. Rechecks and scope links are append-only and season-scoped. Verify clean, upgrade and invalid insert paths. Test duplicate club, position and order, cross-scope references and disposition order rows by invalid inserts. **After** T027. **Trace** FR-015 FR-018 FR-019 FR-023 SC-003 SC-005.
  **Issue:** [#423](https://github.com/quocthai912/Whistle-EPL/issues/423)
- [X] T029 [US2] Implement backend/src/statistics-reporting/ranking-basis.ts fixed-group calculations, stake intersections, sorted scope sets and complete FR-018 comparison. Verify nonrecursive three-club example and disjoint groups. **After** T028. **Trace** FR-013 FR-014 FR-015 FR-018 SC-003.
  **Issue:** [#424](https://github.com/quocthai912/Whistle-EPL/issues/424)
- [X] T030 [US2] Implement backend/src/statistics-reporting/ranking-resolutions.service.ts first creation, evidence edits, immutable submission, return, withdrawal, independent approval and correction. Preserve all editors including preparer. A preparer or editor cannot approve that version. Permit preparer withdrawal of stale ranking Drafts and submissions and independent return of stale submissions without source equality. **After** T029. **Trace** FR-015 FR-016 FR-017 FR-022 FR-023 SC-003 SC-005.
  **Issue:** [#425](https://github.com/quocthai912/Whistle-EPL/issues/425)
- [X] T031 [US2] Implement backend/src/statistics-reporting/ranking-review.service.ts with per-order decisions, append-only scope edges, stale decision rejection, valid same-scope evidence checks and independent No longer required disposition. Verify original approved evidence across returned predecessors and compare exact scoped links. **After** T030. **Trace** FR-018 FR-019 FR-020 FR-021 SC-003.
  **Issue:** [#426](https://github.com/quocthai912/Whistle-EPL/issues/426)
- [X] T032 [US2] Integrate rechecks into backend/src/match-results/result-decisions.service.ts after rebuild. Acquire covered locks, persist unchanged comparisons, suspend changed decisions and invalidate confirmed basis before audit. Prove complete rollback. **After** T031. **Trace** FR-018 FR-019 FR-022 FR-023 FR-031 SC-003 SC-005.
  **Issue:** [#427](https://github.com/quocthai912/Whistle-EPL/issues/427)
- [X] T033 [US2] Apply effective orders in backend/src/statistics-reporting/statistics-query.service.ts and backend/src/statistics-reporting/statistics-public-read.service.ts. Recompute rows, groups, shared flags, pending state and BM5.1 digest together. Preserve BM5.2 and regular totals. Reconcile backend/src/statistics-reporting/report-projection.service.ts with backend/src/public-queries/dashboard-query.service.ts. **After** T032. **Trace** FR-013 FR-014 FR-017 FR-019 SC-001 SC-003.
  **Issue:** [#428](https://github.com/quocthai912/Whistle-EPL/issues/428)
- [X] T034 [US2] Register explicit scoped actions and safe projections in backend/src/statistics-reporting/ranking-resolutions.controller.ts and backend/src/app.module.ts. Assert cross-case, delegated and stale requests fail. Implement version detail and scoped sourceKey issuance and revalidation under the contract. **After** T033. **Trace** FR-014 FR-015 FR-016 FR-017 FR-020 FR-021 FR-022 SC-003 SC-005.
  **Issue:** [#429](https://github.com/quocthai912/Whistle-EPL/issues/429)
- [X] T035 [US2] Build frontend/src/features/reports/RankingReview.tsx and integrate frontend/src/features/reports/ReportsWorkspace.tsx. Present current obligations, evidence, comparisons, separate disposition, history and warning recovery. Align frontend/src/features/results/OfficialStatisticsPanel.tsx. Reload review detail, bind the displayed revision and action sourceKey and clear stale actions without replay. **After** T034. **Trace** FR-014 FR-016 FR-017 FR-020 FR-021 SC-003 SC-006.
  **Issue:** [#430](https://github.com/quocthai912/Whistle-EPL/issues/430)
- [X] T036 [US2] Run real approval and UC19 through tests/e2e/phase-7-ranking.spec.ts. Assert dashboard, public standings, UC20 and exports agree without evidence leakage. Record results in docs/verification/phase-7/ranking.md. **After** T035. **Trace** FR-013 FR-014 FR-017 FR-018 FR-019 FR-020 FR-021 SC-003 SC-006.
  **Issue:** [#431](https://github.com/quocthai912/Whistle-EPL/issues/431)

## Phase 5: User Story 3 - Confirm and issue the season summary (P3)

**Goal and independent test** — Deliver an eligible confirmed summary and real closure facts. Test a complete season with no playoff using scenario 3.

### Tests for User Story 3

- [X] T037 [P] [US3] Write backend/tests/integration/phase-7-summary.spec.ts for missing gates, retries, competing creators, unsubmitted withdrawal, stale Drafts, self-confirmation, successor history and audit failures. Test missing, swapped version, actor and action sourceKeys, equal-total source changes, stale revision, temporary block recovery and exact retry. Assert readiness with no results, Closed state and missing or unavailable facts versus verified zero. **After** T036. **Trace** FR-024 FR-025 FR-028 FR-029 FR-030 SC-004 SC-005.
  **Issue:** [#432](https://github.com/quocthai912/Whistle-EPL/issues/432)
- [X] T038 [P] [US3] Write backend/tests/integration/phase-7-closure.spec.ts against real contributors. Cover pending kinds, self-exclusion, two holds, changed nonempty resolution IDs, simultaneous closure/submission and reopening. **After** T036. **Trace** FR-030 FR-031 FR-032 FR-033 SC-004 SC-005.
  **Issue:** [#433](https://github.com/quocthai912/Whistle-EPL/issues/433)
- [X] T039 [P] [US3] Write backend/tests/integration/phase-7-summary-export.spec.ts for exact version selection, midnight, supersession, stale download, no award, shared podium, own goals, R=0 and confirmed Closed export. **After** T036. **Trace** FR-009 FR-010 FR-011 FR-026 FR-027 FR-031 SC-001 SC-004 SC-005.
  **Issue:** [#434](https://github.com/quocthai912/Whistle-EPL/issues/434)
- [X] T040 [P] [US3] Write frontend/tests/phase-7-summary.test.tsx for read-only readiness, actor-specific actions, cancellation, stale and temporary failure, warnings and current versus historic downloads. **After** T036. **Trace** FR-002 FR-024 FR-028 FR-029 FR-030 FR-031 SC-004 SC-006.
  **Issue:** [#435](https://github.com/quocthai912/Whistle-EPL/issues/435)

### Implementation for User Story 3

- [X] T041 [US3] Extend backend/prisma/schema.prisma and backend/prisma/migrations/202612280002_phase7_summary/migration.sql with preflight, scoped history and partial uniqueness. One case per season. At most one DRAFT or SUBMITTED combined per case. Preserve all editors including preparer. A preparer or editor cannot approve that version. Enforce immutable content before and after submission. New Drafts require reportDate, basisStatisticsRevision and sourceSnapshot. Successors require a reason. **After** T037, T038, T039, T040. **Trace** FR-025 FR-028 FR-030 SC-004 SC-005.
  **Issue:** [#436](https://github.com/quocthai912/Whistle-EPL/issues/436)
- [X] T042 [US3] Implement typed snapshot builder and strict reader in backend/src/statistics-reporting/summary-snapshot.ts using existing exact outer keys, scoped lists and complete FR-026/027. New Drafts require reportDate, basisStatisticsRevision and sourceSnapshot. Successors require a reason. **After** T041. **Trace** FR-009 FR-025 FR-026 FR-027 SC-004.
  **Issue:** [#437](https://github.com/quocthai912/Whistle-EPL/issues/437)
- [X] T043 [US3] Implement backend/src/statistics-reporting/summary-readiness.service.ts reporting each current, historical, coverage and consistency block without creating records. Differentiate unavailable, temporary and permanently stale sources. Expose official/scheduled counts, current obligations, reviews, corrections, holds and source status per contract. **After** T042. **Trace** FR-024 FR-025 FR-029 FR-032 SC-004.
  **Issue:** [#438](https://github.com/quocthai912/Whistle-EPL/issues/438)
- [X] T044 [US3] Implement backend/src/statistics-reporting/summary-versions.service.ts with serialized number allocation, creator-only submission, separate Draft withdrawal, return, pending withdrawal, independent confirmation, immutable predecessors and atomic pointer changes. **After** T043. **Trace** FR-025 FR-028 FR-029 FR-030 FR-022 FR-023 SC-004 SC-005.
  **Issue:** [#439](https://github.com/quocthai912/Whistle-EPL/issues/439)
- [X] T045 [US3] Extend backend/src/statistics-reporting/summary-eligibility.service.ts and backend/src/statistics-reporting/statistics-dependency-facts.ts to verify exact effective IDs and content, invalidate on ranking changes and restore only after final applicable hold without clearing unrelated markers. **After** T044. **Trace** FR-018 FR-019 FR-030 FR-031 FR-032 SC-004 SC-005.
  **Issue:** [#440](https://github.com/quocthai912/Whistle-EPL/issues/440)
- [X] T046 [US3] Extend backend/src/season-regulations/season-dependencies.port.ts and backend/src/season-regulations/season-dependencies.service.ts with contributor kinds, validated source IDs and consistent self-exclusion from revision and reference calculations. **After** T045. **Trace** FR-024 FR-032 FR-033 SC-004.
  **Issue:** [#441](https://github.com/quocthai912/Whistle-EPL/issues/441)
- [X] T047 [US3] Replace deferred closing facts in backend/src/statistics-reporting/statistics-dependency-facts.ts with real owner composition per Plan step 4. Register in backend/src/app.module.ts and recheck in backend/src/season-regulations/season-lifecycle.service.ts. Prove no substitution or missing contributions. Wire backend/src/match-results/results-dependency-facts.ts, backend/src/registry-registration/registration-dependency-facts.ts and backend/src/scheduling/scheduling-dependency-facts.ts into the readiness composition. **After** T046. **Trace** FR-024 FR-032 FR-033 SC-004 SC-005.
  **Issue:** [#442](https://github.com/quocthai912/Whistle-EPL/issues/442)
- [X] T048 [US3] Extend backend/src/statistics-reporting/report-projection.service.ts, backend/src/statistics-reporting/report-workbook.service.ts and backend/src/statistics-reporting/report-preview.service.ts for exact eligible BM5.3, separate history and final release revalidation. **After** T047. **Trace** FR-009 FR-010 FR-011 FR-012 FR-026 FR-027 FR-031 FR-032 SC-001 SC-002 SC-004.
  **Issue:** [#443](https://github.com/quocthai912/Whistle-EPL/issues/443)
- [X] T049 [US3] Expose version actions and readiness in backend/src/statistics-reporting/summary-versions.controller.ts and BM5.3 in backend/src/statistics-reporting/reports.controller.ts. Register in backend/src/app.module.ts. Reject manual content and historical download. Implement version detail and scoped sourceKey issuance and revalidation under the contract. **After** T048. **Trace** FR-001 FR-022 FR-023 FR-024 FR-028 FR-030 FR-031 SC-004 SC-005.
  **Issue:** [#444](https://github.com/quocthai912/Whistle-EPL/issues/444)
- [X] T050 [US3] Build frontend/src/features/reports/SummaryReview.tsx in frontend/src/features/reports/ReportsWorkspace.tsx with preparation, reasoned withdrawal, independent review, history, eligibility explanations and exact version confirmation. Reload review detail, bind the displayed revision and action sourceKey and clear stale actions without replay. **After** T049. **Trace** FR-002 FR-024 FR-026 FR-027 FR-028 FR-029 FR-030 FR-031 SC-004 SC-006.
  **Issue:** [#445](https://github.com/quocthai912/Whistle-EPL/issues/445)
- [X] T051 [US3] Exercise tests/e2e/phase-7-summary.spec.ts through authorized UI including closure, reopen, failed stale review and replacement download. Record reconciled results in docs/verification/phase-7/summary.md. **After** T050. **Trace** FR-024 FR-025 FR-026 FR-027 FR-028 FR-029 FR-030 FR-031 FR-032 FR-033 SC-004 SC-006.
  **Issue:** [#446](https://github.com/quocthai912/Whistle-EPL/issues/446)

## Phase 6: Polish and cross-cutting concerns

[T055 publication and T056 limits](../../docs/verification/phase-7/t055-t056-publication.md) · 56/57 approved Tasks complete. T056 counts only under the [local demo exception](../../context/quality.md#phase-7-lecturer-demo-exception-for-t056). T057 remains open.

- [X] T052 [P] Execute release barrier, malformed request, ten unauthorized cases, cross-scope history, audit, receipt and resource fault campaign in backend/tests/integration/phase-7-security.spec.ts. Record redacted evidence in docs/verification/phase-7/security.md. **After** T051. **Trace** FR-001 FR-010 FR-011 FR-012 FR-022 FR-023 FR-032 SC-005.
  **Issue:** [#447](https://github.com/quocthai912/Whistle-EPL/issues/447)
- [X] T053 [P] Run PHASE 1–6 regressions and public viewport matrix with tests/e2e/phase-7-regression.spec.ts including unrelated seasons and corrected snapshots. Record results in docs/verification/phase-7/regression.md. Discontinue and resume both club and stadium under D099 and compare approved links, historical reports and sporting outcomes. **After** T051. **Trace** FR-002 FR-003 FR-005 FR-008 FR-014 FR-017 FR-019 FR-033 SC-006.
  **Issue:** [#448](https://github.com/quocthai912/Whistle-EPL/issues/448)
- [X] T054 [P] Verify disposable migration upgrade and D088 restore including legacy snapshots, scoped editors, nonempty order IDs and hold links in backend/tests/integration/phase-7-upgrade.spec.ts. Record before/after in docs/verification/phase-7/upgrade.md. **After** T051. **Trace** FR-025 FR-030 FR-032 FR-033 SC-004 SC-005.
  **Issue:** [#449](https://github.com/quocthai912/Whistle-EPL/issues/449)
- [X] T055 Build tests/performance/phase-7-reports.js and tests/e2e/phase-7-timing.spec.ts with guarded fixture, measured release, browser download and reopened row assertions. Separate human wait, preview and complete delivery. **After** T052, T053, T054. **Trace** FR-005 FR-007 FR-009 FR-010 FR-012 FR-026 FR-027 FR-031 SC-001 SC-002 SC-006.
  **Issue:** [#450](https://github.com/quocthai912/Whistle-EPL/issues/450)
- [X] T056 Run quickstart on reference host. Record per-form 380-match HQ-04, HQ-01/02/03 regression, accuracy, concurrency, environment and raw paths in docs/verification/phase-7/performance.md. Report every failure. Reuse tests/performance/phase-5-results.js and tests/performance/phase-6-lookups.js. Apply D105 independently to initial confirmations and corrections with same-season contention, valid waves and separate outcome counts as specified in quickstart. **After** T055. **Trace** FR-003 FR-010 FR-012 FR-018 FR-019 SC-001 SC-002 SC-006.
  **Issue:** [#451](https://github.com/quocthai912/Whistle-EPL/issues/451)
- [ ] T057 Reconcile every FR, SC and readiness §10 fixture with manual field checks, functional, integration, CI and regression evidence in docs/verification/phase-7/acceptance.md. Record defects, limits and reviewer. Request separate Team Leader acceptance. **After** T056. **Trace** FR-001 FR-002 FR-003 FR-010 FR-012 FR-017 FR-019 FR-023 FR-030 FR-031 FR-032 FR-033 SC-001 SC-002 SC-003 SC-004 SC-005 SC-006.
  **Issue:** [#452](https://github.com/quocthai912/Whistle-EPL/issues/452)

## Dependencies & Execution Order

These are internal phases. Setup → foundation → US1 → US2 → US3 → final evidence. Direct edges above govern execution. US2 extends the same calculation and release surfaces used in US1. US3 needs the ability to distinguish resolved, outstanding and historical cases from US2. Independent story tests isolate behavior using controlled upstream states. No skipped real workflow counts as acceptance.

### Parallel examples

| Story | Parallel work | Join |
|---|---|---|
| US1 | T011, T012 and T013 after T010. T017 and T018 after T016. | T014 and T019 respectively |
| US2 | T024–T026 after T023 | T027 |
| US3 | T037–T040 after T036 | T041 |

## Implementation Strategy

Deliver through T023 as a reviewable MVP with existing official results and unresolved playoff notices. Add T024–T036 to close consequential ties. Add T037–T051 for finalization. T052–T054 may run independently before combined qualification. Retain raw failures and require T055–T057 for the full package. Any change to shared projections reruns prior stories. Record partial results as partial.

## Phase 7: Convergence

Proposed follow-up outside the approved T001–T057 baseline. Pending approval before Issue creation.

- [ ] T058 Investigate the first BM5.1 delivery and repeated BM5.2/BM5.3 timing overruns recorded in docs/verification/phase-7/performance.md. Isolate preview, generation, final checks and transfer costs, correct confirmed bottlenecks without relaxing accuracy or authorization, then repeat cold and warm measurements per SC-002 (partial).
