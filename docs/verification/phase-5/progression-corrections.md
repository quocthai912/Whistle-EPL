# T041–T047 — Mistaken progression correction (US5) & Reconciliation test-first (US6)

Date: 2026-12-13 (Asia/Ho_Chi_Minh). Review baseline: `11f3c8f`. The tested
implementation and initial verification evidence are published at
`680b2005d4374908fcdd162de86567a144fa9d1c` on live
`refs/heads/feat/phase-5-t041-t047`; [publication reconciliation](t041-t047-publication.md)
owns remote identity and tracker observations (`#251`–`#257` closed/completed).
These new synchronization edits remain local until separately committed/pushed;
PHASE 5 acceptance checkboxes remain unchanged (`IN_PROGRESS`).

Toolchain: Node `24.14.0`, pnpm `10.33.2` (`.verification/tools`), isolated
PostgreSQL `17.11` (`whistle-foundation-d8ec96e4`).

## Scope

- **T041–T046 (US5 — Mistaken progression correction)**:
  - Protected REST endpoints in `backend/src/match-results/match-reports.controller.ts`
    with strict allowlisted DTOs in `backend/src/match-results/match-reports.dto.ts`:
    `GET /matches/:matchId/progression-corrections`,
    `POST /matches/:matchId/progression-corrections`,
    `GET /progression-correction-versions/:versionId`,
    `PATCH /progression-correction-versions/:versionId`,
    `POST /progression-correction-versions/:versionId/submit`,
    `POST /progression-correction-versions/:versionId/approve`,
    `POST /progression-correction-versions/:versionId/return`,
    `POST /progression-correction-versions/:versionId/reject`,
    `POST /progression-correction-versions/:versionId/withdraw`, and
    `POST /progression-correction-versions/:versionId/versions`.
  - Shared single-transaction execution seam `ResultsExecution.executeIntent` in
    `backend/src/match-results/results-execution.ts` wired into
    `backend/src/match-results/progression-corrections.service.ts` and
    `backend/src/match-results/match-progression.service.ts`, preserving
    one-transaction single-acquisition lock order (including `createSuccessor`),
    frozen intent/payload checks, and final `recheckAuthority()`.
  - Separate pending slot (`match_progression_correction_version` partial unique
    index) coexisting with a pending initial report (C24), false-fact-only
    reversal (`ENDED → IN_PROGRESS | NOT_STARTED`, `IN_PROGRESS → NOT_STARTED`)
    with post-official and Closed-season rejection (C25), pending-reversal
    blocking of UC18 confirmation, new report submission, and reviewed-fact
    mutation while preserving allowed withdrawal/return/reject, atomic Match
    actual-fact reversal + pending-report `RETURNED` transition +
    `match_report_progression_return` link with immutable submitted content and
    retained draft events (C26), all-editor & inherited-editor approval
    exclusion, and 404 concealment for seasonal outsiders vs 403 for wrong
    seasonal role.
  - Workflow-local UI tab `Sửa diễn biến` in
    `frontend/src/features/results/ResultsWorkspace.tsx` and
    `frontend/src/features/results/ProgressionCorrectionReview.tsx`, plus
    `MatchProgressionCorrectionCase`-aware Vietnamese state rendering in
    `frontend/src/features/results/ResultsHistory.tsx` and audit labels in
    `frontend/src/features/audit/audit-filters.ts`. Includes stale-Draft
    basis-change comparison (preventing silent rebasing), frozen-intent
    lost-response recovery with identical `Idempotency-Key`, 409 comparison
    preserving entered reason, session-loss clearing, and 403/404 access-loss
    handling.
- **T047 (US6 — Reconciliation test-first authoring only)**:
  - Established behavioral integration test suite in
    `backend/tests/integration/phase-5-reconciliation.spec.ts` covering
    R1→erroneous R2→current-time `RELEASED` R3 lineage, freed occupancy,
    preserved V1 provenance on later UC19 V2, rollback without private error
    leakage, cross-Match and same-Match invalid historical schedule rejection,
    `POSTPONED` bypass rejection, ordinary same-day delay non-release, and
    SC-005 stale basis 409 rejection.
  - Out-of-scope T048–T052 production code was intentionally NOT implemented;
    T047 completes upon verifying honest initial RED against missing T048/T049
    behavior.

## Execution Record

### Backend Integration Tests (Isolated PostgreSQL `whistle_test_phase5_integration_pr286`)

- `backend/tests/integration/phase-5-progression-corrections.spec.ts`:
  - Initial run under full `ts-jest` typecheck hit Windows host virtual commit
    limit (`NewSpace::EnsureCurrentCapacity Allocation failed` while WSL2 held
    ~2.6 GB commit); subsequent isolated runs using `isolatedModules` transpile
    (with full `tsc --noEmit` executed separately) passed **10/10 PASS** before
    and **10/10 PASS** (49.97 s) after review fixes, including all 4 PostgreSQL
    trigger fault-rollback probes (`match_report_progression_return`, `match`,
    `audit_record`, `command_receipt`), same-key recovery, `IDEMPOTENCY_KEY_REUSED`,
    and post-revocation replay denial.
- `backend/tests/integration/phase-5-races.spec.ts`:
  - Initial run: **10/10 PASS** (45.54 s).
  - Final run after adding concurrent UC14 `POSTPONE` vs `progression/start`
    race and concurrent same-account same-key reversal approval replay:
    **11/11 PASS** (54.45 s).
- Regression suites (single-suite runs after an initial 3-suite combined run
  hit host memory contention and stopped the Docker PostgreSQL container;
  retrying individually does not relabel that combined failure):
  - `backend/tests/integration/phase-5-execution.spec.ts`: **4/4 PASS** (2.53 s).
  - `backend/tests/integration/phase-5-reports.spec.ts`: **10/10 PASS** (27.71 s).
  - `backend/tests/integration/phase-5-confirmation.spec.ts`: **14/14 PASS** (51.80 s).
- `backend/tests/integration/phase-5-reconciliation.spec.ts` (**T047 test-first**):
  - Initial fixture runs caught redundant `UPDATE` statements against immutable
    `schedule_version` / `match_schedule_revision` triggers (already seeded to
    `2026-08-20T10:00:00Z` by `preparePhase5Workflow`); those fixture statements
    were removed while preserving all production triggers.
  - Final honest RED observation: **2 PASS / 2 FAIL (4 total)** (20.14 s):
    - **FAIL 1** (expected missing T048/T049 behavior): `pendingV1.reconciliationReview`
      structured reviewer evidence projection is `undefined`.
    - **FAIL 2** (expected missing T048/T049 behavior): `PATCH /match-report-versions/:id`
      returned `200` instead of `400` when citing the current erroneous `R2`
      itself as `historicalScheduleRevisionId`.
    - **PASS 2** (satisfied by existing `2e7c473` service foundation): atomic
      rollback on `match_schedule_reconciliation` trigger fault without private
      error leakage, and SC-005 stale reconciliation basis `409` rejection.

### Unit, Static, Build & Client Checks

- Backend unit tests (`backend/jest.config.cjs`): **24 suites / 182 tests PASS** (21.26 s).
- Frontend Phase 5 Vitest regression (`phase-5-progression-correction`,
  `phase-5-workspace`, `phase-5-report-review`, `phase-5-statistics-ui`,
  `phase-5-submission-recovery`): **5 files / 31 tests PASS** (initial run),
  followed by targeted post-review rerun (`phase-5-progression-correction` +
  `phase-5-workspace`): **2 files / 12 tests PASS** (including 4/4 in
  `phase-5-progression-correction.test.tsx` with stale-Draft non-rebase test).
- Prettier format check on all changed/new files: **PASS** (after formatting 8
  files).
- ESLint on all changed/new backend, frontend, and E2E files: **PASS (0 errors)**
  (initial frontend run caught 15 React Hooks errors in
  `ProgressionCorrectionReview.tsx` — `set-state-in-effect` and reading
  `frozen.current` during render — all resolved before re-verification).
- TypeScript typecheck (`backend tsc --noEmit`, `frontend tsc --noEmit`,
  `tsc -p tests/e2e/tsconfig.json`): **PASS (0 errors)** (caught missing
  `schedule: null` in new test fixture before passing rerun).
- Production builds (`backend tsc -p tsconfig.build.json`, `frontend vite build`,
  and `backend/scripts/verify-client.cjs`): **PASS**.

### Real Browser E2E & Visual Self-Review (T046)

- Isolated browser database: `whistle_test_browser_phase5_t046` via local HTTPS
  Caddy proxy (`https://localhost:9448`, runner `.verification/t041-t047/run-browser.ps1`).
- Scenario exercised in `tests/e2e/phase-5-results.spec.ts` (`T046`):
  Officer prepares/submits V1 (1–0 with goal event) → creates/submits reversal
  `ENDED → IN_PROGRESS` → verifies self-approval hidden → independent Manager
  verifies UC18 confirm is blocked on `Biên bản`, reviews reversal across
  `1366×768`, `768×1024`, `360×800` with zero horizontal overflow, approves
  with lost-response recovery replaying identical `Idempotency-Key` & payload →
  verifies V1 atomically `RETURNED` with immutable submitted content and
  `progressionReturn` notice → Officer creates successor V2 retaining V1
  content/goal, records true match end, validates, submits V2 → Manager confirms
  V2 as official result → independent PostgreSQL reader verifies final `match`,
  `match_progression_correction_version`, `match_report_progression_return`, and
  `audit_record` rows.
- Earlier browser attempts hit (a) exact create-dialog title mismatch
  (`Tạo đề nghị đảo tiến trình trận đấu`), (b) DB reader column typo
  (`target_id` → `season_id`), (c) cold-start backend readiness race before
  adding an HTTP `< 500` readiness probe, and (d) Chrome SwiftShader GPU memory
  failure on `fullPage: true` capture under host commit pressure (resolved by
  using viewport screenshots matching US1). Retries do not relabel those earlier
  attempts.
- Final post-review browser runs on the final build:
  - **Chrome**: **1/1 PASS** (35.8 s, exit 0).
  - **Edge**: **1/1 PASS** (33.3 s, exit 0).
- Visual self-review inspected rendered Edge (`1366×768`, `768×1024`, `360×800`,
  returned report) and Chrome (`1366×768`, `768×1024`, returned report)
  captures. The `768×1024` inspection caught date wrapping inside nested 2-column
  `.facts` inside `.grid`; adding `.grid .facts { grid-template-columns: minmax(0, 1fr); gap: 12px; }`
  in `frontend/src/features/results/Results.module.css` resolved the wrap and
  was re-verified on refreshed `768×1024` captures and final browser passes.

## Two-Axis Code Review & Scoped Convergence

- **Standards Review** flagged 1 Blocker (stuck `reviewGuard.dirty` on tab
  discard) and 4 Majors (remount key wiping post-commit notice, `ResultsHistory`
  shadowing `PENDING` progression state, reload/dirty-state bug, modal
  `useDialogFeedback` / `<form>` / submit-error placement) plus backend
  single-transaction `createSuccessor` and redundant `recheckAuthority()` items.
  All Blocker, Major, and high-impact Minor items were resolved and re-verified.
- **Spec Review** flagged 2 Majors (missing concurrent UC14-vs-progression race
  & same-account replay in `phase-5-races.spec.ts`; silent stale-Draft basis
  rebasing in `ProgressionCorrectionReview.tsx`) and 3 Minors (single-transaction
  `createSuccessor`, remount key, T047 SC-005 / same-Match R2 test coverage).
  All were resolved and re-verified.
- **Scoped Convergence (T041–T047)**: Zero remaining buildable gaps within
  T041–T047. Remaining PHASE 5 tasks T048–T069 remain explicitly unchecked and
  deferred to subsequent milestones; PHASE 5 stays `IN_PROGRESS`.

## PR #297 CI & CodeRabbit Remediation (2026-12-14)

- **CI failures resolved**:
  1. `Source and unit checks (ubuntu-24.04 / windows-2025)` failed on 1 test
     (`frontend/tests/phase-5-correction-ui.test.tsx:84`) because `BASIS_CHANGED`
     in `resultBlockerMessage` was altered from its US3 wording. Restored the
     exact US3 `BASIS_CHANGED` message in `results-model.ts` and added a scoped
     `progressionBlockerMessage` helper in `ProgressionCorrectionReview.tsx`;
     verified `phase-5-correction-ui.test.tsx` (**6/6 PASS**),
     `phase-5-progression-correction.test.tsx` (**4/4 PASS**), and
     `phase-5-workspace.test.tsx` (**8/8 PASS**).
  2. `PostgreSQL 17 integration` passed **68/69 suites / 628/630 tests** and
     failed only on the 2 intentional T047 expected-RED assertions in
     `phase-5-reconciliation.spec.ts`. Separated `phase-5-reconciliation.spec.ts`
     from default `jest.integration.config.cjs` (keeping all **68/68**
     implemented integration suites enforced; `INCLUDE_EXPECTED_RED=1` or
     `backend/jest.t047.config.cjs` runs T047 explicitly until T048–T049 land
     and remove the ignore entry).
- **CodeRabbit 16/16 findings resolved** (4 Major + 12 Minor):
  - Fixed committed-PATCH refresh recovery (`saveCommitted` + GET-only retry),
    409 stale-draft in-panel comparison/discard recovery, full frozen creation
    payload + `Idempotency-Key` in `ProgressionProposalDialog`, multi-page
    correction history loading (`loadAllCorrections`), terminal vs live
    automatic-return notice gating, successor `currentPendingReport` sourcing,
    write-403 vs read-loss distinction, pending-report row in decision 409
    comparison, stale report invalidation + revision-guarded pending notice +
    no-op active tab in `ResultsWorkspace.tsx`, SC-004 audit rollback assertions
    (`MATCH_REPORT_RETURNED_BY_PROGRESSION`) in `phase-5-progression-corrections.spec.ts`,
    losing-actor API reload assertions across all 4 T045 races in
    `phase-5-races.spec.ts`, `PENDING` + `BASIS_CHANGED` SC-005 check in
    `phase-5-reconciliation.spec.ts`, and `expectedMatchRevision: '4'`
    assertion in `phase-5-progression-correction.test.tsx`.
- **Local post-remediation checks**: Prettier (`--check`), ESLint (all modified
  backend & frontend files), `backend tsc --noEmit`, `frontend tsc --noEmit`,
  `frontend vite build`, backend unit (`24 suites / 182 tests PASS`), frontend
  Vitest (`3 files / 18 tests PASS`), and Jest suite discovery (`68` mandatory
  + `1` T047 target) all **PASS**. Local PostgreSQL 17 container rerun was
  blocked by host `C:` drive reaching `0 MB` free space (`ENOSPC` on Docker
  Desktop host logs); hosted CI PostgreSQL 17 integration will verify the
  updated test files on push.
