# PHASE 4 T032–T033 — Unified Schedule History, Workspace States and Recovery UI Tests

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:fa281dabc794604119e140c365bc5daa5c29b105de6ef0a02e3680159a77746f -->

Date: 2026-12-06 (Asia/Bangkok). Review baseline: `5c1fc37de137aa7fce07941517b627b553af1ff8` (`Merge pull request #202 from quocthai912/feat/phase-4-schedule-history`); published branch/commit: `refs/heads/feat/phase-4-history-recovery-ui` at [`28f828c`](https://github.com/quocthai912/Whistle-EPL/commit/28f828c4b967dfe41106900d9779a4420571fba6) (all 10 published blobs and 10 recorded SHA-256 identities matched that implementation snapshot before documentation synchronization, and both removed wrappers were absent). Remaining tasks (`T034–T040`), real Chrome/Edge full-workspace verification (`T035`), hosted CI, PR merge, and whole-PHASE 4 acceptance remain separate gates.

<!-- /coderabbit-ai-generated:v1 -->

## Scope and confirmed seams

Before writing any tests, the user confirmed the two TDD seams and fixed review baseline (`5c1fc37de137aa7fce07941517b627b553af1ff8`):

- **Seam 1 (Workspace, Validation & Recovery UI)**: `frontend/tests/phase-4-workspace-recovery.spec.tsx` driving `App` + `createMemoryRouter` and the shared HTTP `fetch` adapter across `SchedulingWorkspace`, `ScheduleDraftEditor`, `InitialScheduleReview`, `ScheduleChangesPage`, `ScheduleChangeEditor`, and `ScheduleChangeReview`.
- **Seam 2 (Unified Schedule History & Audit Labels)**: `frontend/tests/phase-4-workspace-recovery.spec.tsx` + `frontend/tests/audit-page.spec.tsx` driving `ScheduleHistory` (initial version & UC14 change modes) and `AuditPage` through the shared HTTP `fetch` adapter.

Checklist status: `specs/004-phase-4-scheduling/checklists/requirements.md` passed **16/16**; `.specify/extensions.yml` is absent.

## Implementation and traceability

| Requirement / task | Implemented owner & observable behavior |
| --- | --- |
| T033; FR-033, FR-035 | Replaced duplicate `ScheduleVersionHistory.tsx` and `ScheduleChangeHistory.tsx` with the unified deep module `frontend/src/features/scheduling/ScheduleHistory.tsx` (`historyConfig` map for `version` and `change` modes) providing Loading/Empty/Error+Retry/403–404 access-loss states, pagination, Vietnamese action & outcome labels (`Thành công`, `Bị từ chối`, `Thất bại`), version/revision context, before/after diffs, no-play evidence, and `Asia/Ho_Chi_Minh` formatting. Confirmed all 20 `SCHEDULE_*` actions, object kinds, and payload labels in `AuditPage.tsx` and `audit-filters.ts`. |
| T033; FR-036, FR-037 | Completed empty-season chooser state, empty official-schedule filter feedback, authenticated no-access states clearing stale loaded seasons (`setSeasons(undefined)` + `!forbidden`) with return navigation links (`/workspace`, `/workspace/seasons/schedules`), unsaved-changes indicator in `ScheduleChangeEditor.tsx`, and keyboard-focusable scroll regions (`tabIndex={0}`, `role="region"`, `aria-label`, `:focus-visible`) across all 7 `.tableScroll` containers in `SchedulingWorkspace.tsx`, `ScheduleChangesPage.tsx`, `ScheduleDraftEditor.tsx`, `ScheduleChangeEditor.tsx`, `ScheduleChangeComparison.tsx`, `InitialScheduleReview.tsx`, and `Scheduling.module.css`. |
| T032; FR-031, FR-032, FR-035–037 | Added `frontend/tests/phase-4-workspace-recovery.spec.tsx` (9 tests, Slices 1–3) covering `ScheduleHistory` loading/empty/error/retry/access-loss/pagination, workspace empty & no-access states, keyboard scroll regions, full validation for read-only initial reviewers and delegated UC14 reviewers, post-success same-`Idempotency-Key` recovery for both initial and UC14 approvals, 409 conflict comparison without silent retarget, confirmation cancel preservation, 401 session loss redirect to `/login`, and >20 stable official-match pagination without omissions or duplicates. |

## Verification results

| Check | Scope / command | Result |
| --- | --- | --- |
| Final T032 workspace recovery suite | `vitest run --maxWorkers=1 --pool=threads tests/phase-4-workspace-recovery.spec.tsx` (post-review final tree) | **1/1 file, 9/9 tests PASS** (`22.69 s`) |
| Impacted PHASE 4 & Audit frontend regression | `vitest run --maxWorkers=1 --pool=threads` across all 7 suites (`phase-4-workspace-recovery`, `phase-4-initial-review`, `phase-4-adjustment-review`, `phase-4-postponement`, `phase-4-schedule-drafts`, `phase-4-pr197-review`, `audit-page`) | **7/7 files, 132/132 tests PASS** |
| Formatter & lint | `prettier --check` & `eslint` on all changed/added scheduling & test files (post-review final tree) | **PASS** (exit 0) |
| Typecheck & production build | `tsc --noEmit` & `vite build` in `frontend/` (post-review final tree) | **PASS** (exit 0; `vite build` `1.45 s`) |

## Two-axis code review & remediation

Independent parallel Standards and Spec sub-agents reviewed the working tree against `5c1fc37de137aa7fce07941517b627b553af1ff8`:

- **Standards**: 1 documented-standard violation (unused pass-through wrappers `ScheduleVersionHistory.tsx` and `ScheduleChangeHistory.tsx`) → deleted both files; 4 baseline smells → replaced 4 repeated `kind === 'version'` ternaries with `historyConfig` map in `ScheduleHistory.tsx`, extracted shared fixture builders in `phase-4-workspace-recovery.spec.tsx`, and kept direct 1-line `<div className={css.tableScroll} ...>` markup rather than adding a shallow 3-line wrapper. **0 violations remaining.**
- **Spec**: 2 partial findings (explicit Loading/Empty assertions on `ScheduleHistory`; UC14 delegated reviewer validation, UC14 same-key approval recovery, and `ScheduleChangeEditor` unsaved indicator coverage) and 1 implementation bug (`SchedulingWorkspace.tsx` not clearing stale `seasons` on `403`/`404` read loss) → all remediated and re-verified. **0 findings remaining.**

## Scoped convergence

Scoped convergence against `spec.md` (FR-031/032/033/035–037, US5 AC1–AC5), `contracts/ui.md`, `contracts/rest.md`, `tasks.md` (`T032–T033`), and Constitution I–V found **0 missing / 0 partial / 0 contradicting / 0 unrequested gaps** within T032–T033. `T034–T040` remain open planned tasks; no duplicate Convergence phase was appended to `tasks.md`.

PHASE 4 remains `IN_PROGRESS`; no Phase acceptance checkbox is advanced.
