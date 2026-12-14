# T048–T054 — Schedule Anomaly Reconciliation (US6) & Eligibility Provenance Foundation (US7)

Date: 2026-12-14 (`Asia/Ho_Chi_Minh`). Review baseline: `6cc897f`. The tested
implementation and initial verification evidence are published at
`5f0d26972d07c0cecca305e325599b2046e74d13` on live
`refs/heads/feat/phase-5-t048-t054`; [publication reconciliation](t048-t054-publication.md)
owns remote identity and tracker observations (`#258`–`#264` closed/completed).
These new synchronization edits remain local until separately committed/pushed;
PHASE 5 remains `IN_PROGRESS` and deferred tasks `T055`–`T069` (including UC22
finalization) and all five PHASE 5 acceptance checkboxes remain unchanged.

Toolchain: Node `24.14.0`, pnpm `10.33.2` (`.verification/tools`), isolated
PostgreSQL `17.11` (`whistle-foundation-d8ec96e4`).

## Scope Implemented

- **T048 (Scheduling-owned reconciliation & projection — C32, C33)**:
  - `backend/src/scheduling/schedule-projection.ts`: added `ScheduleRevisionOrigin`,
    `ScheduleRevisionSummary`, `ScheduleRevisionHistoryItem`,
    `ScheduleReconciliationReviewProjection`, `scheduleRevisionOrigin`,
    `projectScheduleRevisionSummary`, `projectScheduleRevisionHistory`, and
    `projectScheduleReconciliationReview` (distinguishing original V1 vs later
    UC19 correction consequence messaging); preserved `projectPublicMatch`
    (`Đã thi đấu — lịch đã được đối soát`) without exposing private review
    evidence.
  - `backend/src/scheduling/schedule-reconciliation.service.ts`: enriched
    `assessReportSchedule` with structured `reconciliationReview` (historical
    R1, erroneous R2, no-play evidence summary/reference/checkedAt, discrepancy
    reason, retained reconciliation ID/timestamp, authorizing report version
    number, and explicit release consequence); updated `apply()` to persist
    Unicode-safe bounded `supportingBasis` (summary + reference, max 2000 code
    points) and create a single current-time third-origin `RELEASED`
    `MatchScheduleRevision` without modifying R1/R2 or Match structural identity.
- **T049 (Match Results reconciliation binding, validation & history — C14, C31, C33)**:
  - `backend/src/match-results/report-validation.ts`: exposed
    `scheduleAssessment` from `assessReport()`.
  - `backend/src/match-results/match-reports.service.ts`: enforced strict
    same-Match `ALLOCATED` `historicalScheduleRevisionId` validation against
    `reviewedScheduleRevisionId` in `save()`, blocking cross-Match, future,
    non-allocated, and same-revision erroneous-amendment citations with 400
    `VALIDATION_FAILED` while preserving sparse-save compatibility.
  - `backend/src/match-results/report-projection.ts`: surfaced
    `reconciliationReview` in `readReportDetail()` and enriched
    `MATCH_SCHEDULE_RECONCILED` history items with schedule numbers, historical
    vs erroneous revision numbers, and authorizing report version number.
  - `backend/jest.integration.config.cjs`: graduated T047
    (`phase-5-reconciliation.spec.ts`) into the default PostgreSQL integration
    suite.
- **T050 (Target-Match UC14 scheduling gate & regression — FR-058, FR-059, SC-005)**:
  - `backend/src/scheduling/schedule-changes.service.ts`: enforced complete
    target-Match fact coherence (`matchId`, `state`, `revision`,
    `officialReportVersionId`) against `targetMatchResults`, failing closed with
    `503 DEPENDENCY_UNAVAILABLE` on unavailable, incomplete, or mismatched
    provider facts while allowing UC14 `ALLOCATE`/`POSTPONE` on unstarted Match
    B in a season containing official Match A.
  - `backend/tests/integration/phase-5-scheduling-regression.spec.ts`: proves
    official Match A / unstarted Match B independence (`ALLOCATE` & `POSTPONE`),
    rejection of official A / mixed `[A, B]` / started pre-official Matches,
    `503 DEPENDENCY_UNAVAILABLE` for unavailable, incomplete, and mismatched
    `targetMatchResults`, real PostgreSQL lock serialization between concurrent
    UC14 `approve` and `progression/start` (`[200, 409]`), and three-origin
    `[INITIAL, CHANGE, RECONCILIATION]` history projection.
- **T051 (Workflow-local reconciliation evidence & consequence UI — FR-009, FR-049–051)**:
  - `frontend/src/features/results/ScheduleReconciliationReview.tsx`,
    `MatchReportReview.tsx`, `OfficialCorrectionReview.tsx`, `ResultsHistory.tsx`,
    `results-model.ts`: read-only reconciliation evidence & consequence panel
    embedded inside both UC18 and UC19 review panels and confirmation dialogs,
    with zero standalone reconcile buttons, endpoints, or schedule editors;
    human-readable Vietnamese reconciliation lineage in History.
  - `frontend/tests/phase-5-reconciliation-review.test.tsx`: covers `REQUESTED`
    (UC18), `RECONCILED` provenance (UC19), ordinary null-render, and
    discrepancy-only states.
- **T052 (Real Chrome & Edge E2E verification — US6)**:
  - `tests/e2e/phase-5-results.spec.ts` and
    `backend/tests/fixtures/phase-5-workflow.ts`: real UC14 erroneous future R2
    with no-play evidence -> Officer BM3 V1 with historical R1, discrepancy
    reason & reconciliation request -> independent Manager review across
    `1366×768`, `768×1024`, and `360×800` -> V1 confirmation creating
    current-time `RELEASED` R3 -> freed occupancy verified by valid UC14
    allocation of unstarted Match 1 into R2's exact slot/stadium -> later
    ordinary UC19 V2 preserving V1 provenance while updating official statistics
    strictly to V2 (`0–0`, 1 point each) and displaying reconciliation lineage
    in History.
- **T053 & T054 (US7 test-first suite & Player correction discovery/provenance — C34, C35, C38)**:
  - `backend/tests/integration/phase-5-eligibility-reviews.spec.ts` +
    `backend/jest.t053.config.cjs` + `backend/jest.integration.config.cjs`:
    test-first US7 contract suite (excluded from default CI via
    `INCLUDE_EXPECTED_RED=1` until T056–T058 land, matching the T047 convention).
  - `backend/src/match-results/result-impact.service.ts`,
    `backend/src/match-results/results-dependency-facts.ts`,
    `backend/src/statistics-reporting/summary-eligibility.service.ts`: added
    sorted shared `match` lock coverage and ordered summary discovery in
    `discoverPlayer()`, deterministic sorted season iteration in
    `publishCauses()` and `SummaryEligibilityService.open()`, and active/official
    filtering (`state IN ('DRAFT', 'PENDING') OR match.official_report_version_id = r.id`)
    in `resultMasterImpactIds()` so discarded drafts and superseded official
    reports never pollute correction impact or fabricate causes.
  - `backend/tests/integration/phase-5-player-corrections.spec.ts` +
    `backend/tests/fixtures/phase-5-eligibility-fixture.ts`: active CI
    regression proving sorted multi-season discovery before `Player` lock across
    `OPEN` (with summary), `CLOSED` (with summary, never auto-reopened), and
    `OPEN` (without summary), active/discarded draft exclusion from official
    causes, second distinct `birthDate` correction preserving prior causes while
    advancing `resultReviewRevision` independently of `statisticsRevision`, and
    full atomic rollback on injected `season_summary_eligibility_hold` failure.

## Execution Record

### Real Browser E2E (Isolated PostgreSQL `whistle_test_browser_phase5_t052`, HTTPS `https://localhost:9448`)

- Command: `.verification/t048-t054/run-browser.ps1 -SkipMigrate -Projects chrome,edge -ExtraArgs '--grep','T052'`
- **Chrome**: `US6 reconciles R1 -> erroneous R2 -> released R3 on UC18, frees occupancy and preserves V1 provenance on later ordinary UC19 V2 across viewports (T052)` — **PASS** (`34.6s`).
- **Edge**: same scenario — **PASS** (`43.0s`).
- **Total**: **2 passed** (`1.4m`, exit `0`).
- **Visual & Responsive Inspection** (`.verification/t048-t054/captures/`):
  - Inspected `us6-reconcile-chrome-1366.png`, `us6-reconcile-chrome-768.png`,
    `us6-reconcile-chrome-360.png`, `us6-uc19-provenance-chrome.png`,
    `us6-reconcile-edge-1366.png`, and `us6-uc19-provenance-edge.png`.
  - Verified `document.documentElement.scrollWidth <= viewportWidth` at
    `1366×768`, `768×1024`, and `360×800` with clean Vietnamese typography,
    clear 2-column desktop / stacked mobile evidence grid, and zero standalone
    schedule/reconcile buttons.

### Backend PostgreSQL Integration Tests (Isolated PostgreSQL `17.11`)

- `backend/tests/integration/phase-5-reconciliation.spec.ts` (T047/T048/T049):
  **4/4 PASS** (`51.9s`, graduated from T047 2 PASS / 2 FAIL baseline).
- `backend/tests/integration/phase-5-scheduling-regression.spec.ts` (T050):
  **5/5 PASS** (`34.3s`, post-review including incomplete/mismatched `KNOWN` 503
  and 3-origin `[INITIAL, CHANGE, RECONCILIATION]` history).
- `backend/tests/integration/phase-5-player-corrections.spec.ts` (T054):
  **2/2 PASS** (`9.5s`, post-review covering OPEN+CLOSED with/without summaries,
  active/discarded drafts, 2nd distinct correction, and atomic rollback).
- `backend/tests/integration/phase-5-eligibility-reviews.spec.ts` (T053 test-first):
  **1 PASS (T054) / 2 expected-RED FAIL (deferred T056–T058 HTTP routes `404`)**
  (`10.0s`, exit `1` as expected until T056–T058 land).
- Regression suites:
  - `backend/tests/integration/phase-5-dependencies.spec.ts`: **3/3 PASS** (`8.2s`).
  - `backend/tests/integration/phase-5-report-commands.spec.ts`: **51/51 PASS** (`84.1s`).
  - `backend/tests/integration/phase-5-source-reviews.spec.ts`: **32/32 PASS** (`183.6s`).
  - `backend/tests/integration/phase-3-players.spec.ts`: **4/4 PASS** (`18.5s`).

### Unit, Component, Typecheck, Build, Lint & Format Gates

- Backend unit tests (`pnpm --filter @whistle-epl/backend test:unit`):
  **24/24 suites, 182/182 PASS** (`71.7s`).
- Frontend Phase 5 Vitest suites:
  - `frontend/tests/phase-5-reconciliation-review.test.tsx`: **4/4 PASS**.
  - `frontend/tests/phase-5-correction-ui.test.tsx`: **6/6 PASS**.
  - `frontend/tests/phase-5-report-review.test.tsx`: **9/9 PASS**.
  - `frontend/tests/phase-5-progression-correction.test.tsx`: **4/4 PASS**.
- Post-review quality gates (all exit `0`):
  - `pnpm --filter @whistle-epl/backend typecheck` (`tsc --noEmit`) — **PASS**.
  - `pnpm --filter @whistle-epl/backend build` (`tsc -p tsconfig.build.json`) — **PASS**.
  - `pnpm --filter @whistle-epl/backend lint` — **PASS**.
  - `pnpm --filter @whistle-epl/frontend typecheck` (`tsc --noEmit`) — **PASS**.
  - `pnpm --filter @whistle-epl/frontend build` (`tsc --noEmit && vite build`) — **PASS**.
  - `pnpm --filter @whistle-epl/frontend lint` — **PASS**.
  - `tsc -p tests/e2e/tsconfig.json --noEmit` & `eslint tests/e2e/phase-5-results.spec.ts` — **PASS**.
  - `node backend/scripts/verify-client.cjs` — **PASS**.
  - Two-axis parallel `/code-review` (Standards + Spec against `6cc897f`):
    **0 Blocker**; all 2 Major and actionable Minor findings resolved and
    re-verified.
