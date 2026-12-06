# PHASE 4 T029–T030 — Match postponement UI, history audit view, return flow, and real-browser verification

Date: 2026-12-06 (Asia/Bangkok). Review baseline: `dbea8d777d56157217dd752dcfa2c4bab8429a63` (`Merge pull request #200 from quocthai912/feat/phase-4-match-postponement`); current working checkout: `feat/phase-4-match-postponement-ui`. Status: implemented, visually inspected, reviewed, converged, and locally verified for **T029** (`#177`) and **T030** (`#178`). Source publication is verified at [`15cfecf`](https://github.com/quocthai912/Whistle-EPL/commit/15cfecf4587e93f2a6dfb4391dd4874f29fa6422) on `refs/heads/feat/phase-4-match-postponement-ui`; Issues `#177` and `#178` were freshly read back `CLOSED`/`COMPLETED` with 1/1 Acceptance Criterion checked each, `completed` present, `ready-for-agent` absent, and one pinned evidence comment each (see [publication and per-criterion evidence](t029-t030-publication.md)). This publication synchronization update remains local until separately committed and pushed; full UC15 public endpoints/UI, remaining US5/Phase 8 tasks (`T031–T040`), hosted CI, PR merge, and final PHASE 4 acceptance are not claimed here.

## Scope and confirmed seams

Before writing any tests, the user explicitly confirmed the TDD seams, review baseline (`dbea8d777d56157217dd752dcfa2c4bab8429a63`), and UI reuse boundaries:

- **Seam 1 (T029 UI route + workflow)**: Internal scheduling workspace route (`/workspace/seasons/:seasonId/schedules`) mounted through real React Router (`App`) + real Ant Design / scheduling UI components against `HttpClient` backed by backend-shaped HTTP responses (`frontend/tests/phase-4-postponement.fixture.tsx`).
- **Seam 2 (T030 real browser + projection)**: Real installed Google Chrome and Microsoft Edge via Playwright (`tests/e2e/phase-4-postponement.spec.ts`) driving the real built NestJS backend and real isolated PostgreSQL 17.11 target (`whistle_test_browser_t030`) over local loopback HTTPS (`ignoreHTTPSErrors: false` with Caddy's exported local root CA trusted for Playwright/Node HTTP setup calls), paired with direct verification of `readPublicSeasonSchedule` in `backend/src/scheduling/schedule-projection.ts` without implementing full public UC15 endpoints or screens.
- **UI design boundary (`build-ui-ux`)**: Extended the approved T025–T026 UC14 workspace components (`docs/verification/phase-4/t025-t026-ui-design.md`) with zero new UI libraries, tokens, or unrequested public routes.

The requirements checklist (`specs/004-phase-4-scheduling/checklists/requirements.md`) passed 16/16; `.specify/extensions.yml` is absent. Authoritative intent remains in the [approved specification](../../../specs/004-phase-4-scheduling/spec.md), [plan](../../../specs/004-phase-4-scheduling/plan.md), [tasks](../../../specs/004-phase-4-scheduling/tasks.md), [REST contract](../../../specs/004-phase-4-scheduling/contracts/rest.md), [UI contract](../../../specs/004-phase-4-scheduling/contracts/ui.md), and [approved UC14 design](t025-t026-ui-design.md).

## Implementation and traceability

| Task / requirements | Implemented behavior & verification coverage |
| --- | --- |
| T029; FR-025–027, FR-035–037 | Vertical TDD component-route tests in `frontend/tests/phase-4-postponement.spec.tsx` (`8/8` at `15cfecf`, expanded to `10/10` in the local PR #201 review follow-up) verify: published schedule distinguishing `POSTPONED`/`RELEASED` (`Chưa xác định lịch mới`, `Lịch cũ trước khi hoãn`, `Sân cũ trước khi hoãn`, non-participating historical dates in current-date filter, `Đề nghị hoãn N trận` disabled when postponed match is selected); `POSTPONE` draft/submit omitting `proposedAt`/`proposedStadiumId` while preserving digest compatibility; pending banner keeping official time/status live until approval; approval cancel preservation, overdue `noPlayEvidence`, conflict comparison, and unknown-save/successor reconcile (`action: 'POSTPONE'` preserved); `POSTPONED -> NOT_STARTED` return requiring future kickoff + active venue, rejecting post-release discontinued stadium, and restoring `NOT_STARTED` on approval; FR-027 continuous time-only `ALLOCATE` retaining an unreleased `(Ngừng sử dụng)` stadium (verified in the saved draft command payload and unchanged official venue); and UC14 case history (`ScheduleChangeHistory.tsx`) showing Vietnamese audit labels, version/revision context, before/after allocation states, evidence, `403` access-loss reset (`15cfecf`), plus page-2 pagination navigation (`Slice 4c`) and `404` access-loss reset (`Slice 4d`) added in the PR #201 follow-up (implemented in `ScheduleChangeHistory.tsx` at `15cfecf`). |
| T030; FR-025–027, FR-033, FR-038, SC-005, SC-009 | Real end-to-end Chrome and Edge journey in `tests/e2e/phase-4-postponement.spec.ts` executes upstream HTTP UC06 regulation activation, BM1 club applications, and UC13 initial schedule publication (season bounds, registration windows, initial kickoffs, and return kickoff derived from PostgreSQL `now()` in the PR #201 follow-up, replacing the earlier fixed `2027-02` dates from `15cfecf`), then drives independent officer/manager UI sessions through: pending postponement (non-mutation check on both UI and `readPublicSeasonSchedule`), cancelled approval decision (`Hủy`), approved postponement + history inspection + official schedule historical labeling + public projection verification (`POSTPONED`, `scheduledAt: null`, `stadium: null`, `scheduleStatusText: 'Hoãn thi đấu — chưa xác định lịch mới'`, `previousSchedule`, and zero internal notes/account IDs), D103 discontinuation of Match 1's historical venue and rejection upon return attempt, valid future return approval with an active venue restoring `NOT_STARTED`, and responsive viewport overflow assertions (`scrollWidth <= innerWidth` at `1600x1000`, `1366x768`, `768x1024`, `360x800`). |
| Scheduling-owned public read & audit labels | Created `backend/src/scheduling/schedule-projection.ts` (`PublicMatchProjection`, `projectPublicMatch`, `readPublicSeasonSchedule` tested in `backend/tests/unit/phase-4-public-projection.spec.ts` 2/2 PASS); updated `frontend/src/features/audit/audit-filters.ts` (`SCHEDULE_CHANGE_*` action labels + `ScheduleVersion`/`ScheduleChangeCase`) and `frontend/src/features/audit/AuditPage.tsx` (`changeLabels`/`changeValue` for `SCHEDULE_CHANGE_*` fields, states, `ALLOCATE`/`POSTPONE`, and `proposedAt` Vietnam time formatting). |

## Environment and TDD progression

- Windows 11 checkout; Node **24.14.0**, pnpm **10.33.2**, PostgreSQL **17.11** in isolated container `whistle-phase4-tests` (loopback port **55444**, database `whistle_test_browser_t030`), Caddy local HTTPS proxy (`whistle-t030-web` on loopback port **9444**; stopped and removed on exit without touching `whistle-demo-*`).
- Real installed browsers tested with `ignoreHTTPSErrors: false` (`trace: 'off'`, `screenshot: 'off'`, `video: 'off'`, `PLAYWRIGHT_NO_COPY_PROMPT=1` preserved in `playwright.config.ts`):
  - Google Chrome **158.0.8127.108**
  - Microsoft Edge **158.0.4370.61**
- Vertical TDD slices (Red → Green):
  - **Slice 1**: Failed before UI/model changes because `ScheduleChangesPage` disabled `POSTPONED` selection and lacked `Đề nghị hoãn N trận` -> passed after extending `schedule-change-model.ts` & `ScheduleChangesPage.tsx`.
  - **Slice 2 & 2b**: Caught real state-guard bug where post-approval click on `Lịch chính thức` was blocked until `onSaved` synchronously cleared `{ dirty: false, locked: false }` in `ScheduleChangesPage.tsx`; verified conflict compare & unknown `POSTPONE` save reconciliation.
  - **Slice 3 & 3b**: Verified `POSTPONED -> NOT_STARTED` return validation/discontinued venue block, `RETURNED` successor `POSTPONE` preservation, and added `FR-027` continuous discontinued-stadium time-only test — which caught a real `Map` insertion-order bug in `ScheduleChangeEditor.tsx` (`i.proposedStadium` overwriting `venues` `discontinuedAt` metadata).
  - **Slice 4, 4b, 4c & 4d**: Implemented `ScheduleChangeHistory.tsx` (paginated history, `audit-filters.ts` Vietnamese labels, and `403`/`404` access-loss reset); `15cfecf` tested single-page history + `403` (`Slice 4`, `Slice 4b`), and the PR #201 review follow-up added explicit page-2 pagination (`Slice 4c`) and `404` access-loss (`Slice 4d`) tests plus saved-command Emirates Stadium verification in `FR-027`.

## Verification results (final post-remediation state)

| Check | Exact command | Actual result |
| --- | --- | --- |
| T029 postponement UI Vitest suite | `node frontend/node_modules/vitest/vitest.mjs run --root frontend tests\phase-4-postponement.spec.tsx` | **8/8 PASS** (37.41 s) |
| Scheduling projection unit suite | Integrated in `pnpm.cmd test:unit` (`backend/tests/unit/phase-4-public-projection.spec.ts`) | **2/2 PASS** |
| Formatter & lint | `pnpm.cmd format:check`, `pnpm.cmd lint` | **PASS** (exit 0) |
| Typecheck & production build | `pnpm.cmd typecheck`, `pnpm.cmd build` (includes `verify:client`) | **PASS** (exit 0) |
| Full backend unit suite | `pnpm.cmd test:unit` (`backend`) | **16/16 suites, 131/131 tests PASS** (23.60 s) |
| Full frontend unit suite | `pnpm.cmd test:unit` (`frontend`) | **24/24 files, 229/229 tests PASS** (541.61 s; zero skipped) |
| Real Chrome & Edge E2E (T030) | `powershell -ExecutionPolicy Bypass -File .verification\phase-4-postponement-ui\run-t030.ps1` | **2/2 PASS** (1.1 m: Chrome `28.9s`, Edge `28.4s`) |

**PR #201 review follow-up verification (local, unpublished):** After applying the four PR #201 fixes (DB-clock-relative dates in `tests/e2e/phase-4-postponement.spec.ts`, saved-command Emirates Stadium ID assertion in `FR-027`, history page-2 pagination `Slice 4c` and `404` access-loss `Slice 4d`, and `tasks.md` top status-line reconciliation), `frontend/tests/phase-4-postponement.spec.tsx` passed **10/10** (`39.93 s`) and root `format:check`, `lint`, `typecheck` (including `tests/e2e/tsconfig.json`), and `build` (`verify:client`) passed (exit 0). Re-running `run-t030.ps1` against Docker PostgreSQL/Caddy could not execute in this session because Docker Desktop was stopped; rerun `run-t030.ps1` once Docker Desktop is running to confirm the relative-clock E2E changes in Chrome/Edge.

## Visual self-review (`build-ui-ux`)

Inspected PNG captures generated during the Chrome and Edge runs under `.verification/phase-4-postponement-ui/captures/` (ignored verification directory, not committed):

| Screen / state | Viewports & overflow check | Inspection finding |
| --- | --- | --- |
| Official schedule with approved postponed match | `1366x768` (`scrollWidth <= innerWidth`) | `Chưa xác định lịch mới`, `Lịch cũ trước khi hoãn`, `Sân cũ trước khi hoãn`, and `Đã hoãn` render cleanly with clear typographic hierarchy. |
| Change case history tab (`Lịch sử thao tác`) | `1366x768` (`scrollWidth <= innerWidth`) | Displays Vietnamese event titles, `Phiên bản 1 (Hoãn trận) · Lần sửa 1..3`, actor, reason, state transitions, and match `Trước`/`Sau` diffs without truncation or overlap (final re-capture verified after adding version context). |
| Discontinued stadium return validation error | `1366x768` (`scrollWidth <= innerWidth`) | Summary alert (`1 lỗi · 0 cảnh báo`) and `Đến trận đấu` jump link align cleanly above disabled submit confirmation. |
| Pending return from postponed view | `1600x1000`, `768x1024`, `360x800` (`scrollWidth <= innerWidth` = `true` on all) | Case cards wrap cleanly at `768px`, comparison table scrolls inside `.tableScroll` without horizontal page overflow, and `360px` stacks legibly. |

## Standards

Independent Standards review against fixed point `dbea8d777d56157217dd752dcfa2c4bab8429a63` (`AGENTS.md`, `constitution.md`, `layout-and-content.md`, and the 12 Fowler smell heuristics) reported **1 documented-standard gap** (`AuditPage.tsx` `changeLabels`/`changeValue` missing `SCHEDULE_CHANGE_*` payload keys) and **6 judgement calls** (4-file duplicated postponed slot formatting, unused `changeItem` Middle Man, inline `ChangeAction` union strings, repeated fixture item mapping, `ScheduleChangeEditor.tsx` size/dual-concern tabs, and `T030_CAPTURE_DIR` env naming). All actionable items were remediated before final test/E2E runs: exported `ChangeAction`, `stadiumDisplayName`, and `postponedSlotLines` in `schedule-change-model.ts`, deleted unused `changeItem`, consolidated all four scheduling components on `postponedSlotLines`/`stadiumDisplayName`, added `SCHEDULE_CHANGE_*` field/state/time labels in `AuditPage.tsx`, and renamed the capture env var to `E2E_SCHEDULE_CAPTURE_DIR`.

## Spec

Independent Spec review against `spec.md`, `contracts/rest.md`, `contracts/ui.md`, and `tasks.md` (`T029–T030`) reported **0 blocking failures**, **2 partial findings** (`ScheduleChangeHistory.tsx` missing version/revision context; missing FR-027 continuous discontinued-stadium UI test), **1 minor scope overlap** (`ScheduleVersion`/`ScheduleChangeCase` in `audit-filters.ts`, now paired with `AuditPage.tsx` global log completeness), and **1 minor mixed-batch wording defect** (`some` vs `every` for `"Đề nghị xếp lịch lại mới"` / approval confirmation text). Both partial findings and the mixed-batch wording were fixed in `ScheduleChangeHistory.tsx`, `ScheduleChangeEditor.tsx`, `ScheduleChangeReview.tsx`, `phase-4-postponement.fixture.tsx` (matching D103 continuous vs post-release rules), `phase-4-postponement.spec.tsx`, and `tests/e2e/phase-4-postponement.spec.ts`, then re-verified across all unit, build, and real-browser gates.

## Scoped convergence & file checksums

Scoped convergence checked US4 AC1–AC6, FR-025–027, FR-033, FR-035–038, SC-005, SC-009, `contracts/rest.md`, `contracts/ui.md`, `plan.md`, and Constitution I–V within T029–T030: **0 missing / 0 partial / 0 contradicting / 0 out-of-scope additions**. Existing planned tasks `T031–T040` remain unchecked `[ ]` and no extra Convergence phase was appended to `tasks.md`.

| File | SHA-256 |
| --- | --- |
| `backend/src/scheduling/schedule-projection.ts` | `381a5229459531c1fbf3383ba6c9df8e1166e7ed63312255017257106bb57f54` |
| `backend/tests/unit/phase-4-public-projection.spec.ts` | `c06e9e233c79587858d713aac11ae7bc07268771d084b51c92cbb7782e76650f` |
| `frontend/src/features/audit/audit-filters.ts` | `20a67ed05130e3d74bceae2b91d28a948b478aaae2aeea5500f80efa0507b7b4` |
| `frontend/src/features/audit/AuditPage.tsx` | `5e68d1f06f70fe233844fe488812c6b1f61dd5a33d7c240d2334a660cd8a735c` |
| `frontend/src/features/scheduling/schedule-change-model.ts` | `3b68d108d4cfb8e3424aac1328297cfca78c191e0fb62be06edd838651211507` |
| `frontend/src/features/scheduling/ScheduleChangesPage.tsx` | `a32ebd59ce3de8899ab75ceb2b37201ca1977655750d26d23d289ac0c0fc341a` |
| `frontend/src/features/scheduling/ScheduleChangeEditor.tsx` | `85be594f25e4db819f3c515cf133cb1641f1064cd1674b3c610f320f4bd5788f` |
| `frontend/src/features/scheduling/ScheduleChangeReview.tsx` | `126c370ffd55917c1f5d4751eccc9e68cf5ed479c61b6a377ad5babbac7dc092` |
| `frontend/src/features/scheduling/ScheduleChangeComparison.tsx` | `9408d2767fb27cd507b7d5a8f71a76524502bbc678a06b78b4d16ad1caac6605` |
| `frontend/src/features/scheduling/ScheduleChangeHistory.tsx` | `6f3e79aa995dbed10aa6536c5282017afd3ee40bc9b45e477a30215e242b9fa3` |
| `frontend/tests/phase-4-postponement.fixture.tsx` | `2a7a5c10470f2e3ccee421ec84915bf37c809363736a8fb78ba96df56c7a2e90` |
| `frontend/tests/phase-4-postponement.spec.tsx` | `ca999628c67407faaea9f98fcf195334f03643f129c971e37be064249ae0aa52` |
| `tests/e2e/phase-4-postponement.spec.ts` | `e7a6d226cea3051cd98878f2e9d920f3dc775106f004ae5d0557b616d2cc067c` |
| `specs/004-phase-4-scheduling/tasks.md` (pre-mark T029/T030) | `b96b28f341677eef75e7b2382d6ce995dc8a577ce32ed60eaa5f1d5bca27d505` |
| `specs/004-phase-4-scheduling/tasks.md` (post-mark T029/T030 `[X]`) | `b9cbd3157223f398871dcabbcf2ee45efa5315fced2e0594b6873a6514ddd10a` |

PHASE 4 remains `IN_PROGRESS`; no Phase acceptance checkbox is advanced.
