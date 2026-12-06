# PHASE 4 T034–T035 — HTTP Security Regression & Real Chrome/Edge Full-Workspace Verification

Date: 2026-12-06 (Asia/Bangkok). Review baseline: `1be77a45185aef84794409c654650468f9b8112e` (`Merge pull request #203 from quocthai912/feat/phase-4-history-recovery-ui`); published branch/commit: `refs/heads/test/phase-4-workspace-verification` at [`f075df2f`](https://github.com/quocthai912/Whistle-EPL/commit/f075df2f13d21bf8a263b3dc3699089e7342cb24). Status: implemented, reviewed, converged, verified, and published for **T034** (`#182`) and **T035** (`#183`); Issues `#182` and `#183` were freshly read back `CLOSED`/`COMPLETED` with 1/1 criterion checked each, `completed` present, `ready-for-agent` absent, and one pinned evidence comment each (see [publication and per-criterion evidence](t034-t035-publication.md)). This publication synchronization update remains local until separately committed and pushed; remaining Phase 8 tasks (`T036–T040`), PR merge, hosted CI, and final PHASE 4 acceptance remain separate gates.

## Scope and confirmed seams

Before writing any tests, the user explicitly confirmed the two TDD seams and the fixed review baseline (`1be77a45185aef84794409c654650468f9b8112e`):

- **Seam 1 (T034 — Real HTTP Security & Regression)**: `backend/tests/integration/phase-4-security.spec.ts` driving the real NestJS HTTP application (`supertest`) and real isolated PostgreSQL 17.11 target (`whistle_test_phase4_integration`) across `/api/v1` scheduling and audit routes.
- **Seam 2 (T035 — Real Chrome & Edge Full-Workspace E2E)**: `tests/e2e/phase-4-workspace.spec.ts` driving real installed Google Chrome and Microsoft Edge via Playwright (`ignoreHTTPSErrors: false`, `trace: 'off'`, `screenshot: 'off'`, `video: 'off'`, `PLAYWRIGHT_NO_COPY_PROMPT=1`) against the built NestJS backend, frontend bundle, Caddy local HTTPS loopback proxy (`https://localhost:9445`), and isolated PostgreSQL 17.11 target (`whistle_test_browser_t035`).

Checklist gate: `specs/004-phase-4-scheduling/checklists/requirements.md` passed **16/16**; `.specify/extensions.yml` is absent.

## Implementation and traceability

| Task / requirements | Implemented coverage and verified behavior |
| --- | --- |
| T034; FR-001, FR-002, FR-023, FR-024, FR-030–034, FR-038, SC-006 | `backend/tests/integration/phase-4-security.spec.ts` (**16/16 PASS**): 11 parameterized unauthorized initial-creation cases (anonymous `401`, revoked/expired session `401`, missing/forged `Origin` `403`, missing/wrong `X-CSRF-Token` `403`, admin without seasonal role `403`, wrong seasonal role `403`, other-season officer `403`, season manager without preparation role `403`), Origin/CSRF enforcement on read-only `POST /validate`, nondelegable initial approval rejection (`403`), self-approving editor exclusion (`403`), final-write races (session revocation `401`, `SEASON_MANAGER` role revocation `403`, delegation revocation `403`, delegation `endsAt` expiry via clock advance `403`, inherited predecessor editor `403`, `CLOSED` season `409`), current-access enforcement before 24-hour `Idempotency-Key` receipt replay (`403`/`401`) plus `409 IDEMPOTENCY_KEY_REUSED` on changed intent, SQL/XSS literal text preservation, malformed UUID / unknown-field / forbidden-field rejection with zero SQL/stack/private diagnostic disclosure, private overdue `noPlayEvidence` excluded from public projection and `/audit-logs`, global `/api/v1/audit-logs` restricted to admin (`403` for non-admin staff), scoped `/history` non-discoverable (`404`) for outsiders and immediately revoked on role loss, and write/delete rejection (`404`/`405`) on `/audit-logs` and `/history`. |
| T035; FR-035–038, SC-009 | `tests/e2e/phase-4-workspace.spec.ts` (**2/2 PASS**: Chrome + Edge): real upstream UC06 regulation (`clubCount: 20`, `DOUBLE_ROUND_ROBIN`, `legs: 2`), 20 clubs/stadiums/players, 20 approved BM1 applications, and 380-fixture Draft generation; route-level (`AuthRoute`) and season-scoped no-access states; `Asia/Ho_Chi_Minh (UTC+07:00)` wall-time input/display, save, reload, and exact UTC PostgreSQL persistence (`12:30:00.000Z` for `19:30` HCM) under `America/Los_Angeles` device timezone; all **380 reachable validation findings** (`380 lỗi`, 19 pages, jump to Round 38 fixture); `>20` stable pagination traversing all **4/4 pages** (`100 + 100 + 100 + 80 = 380` unique fixtures, zero omissions/duplicates) plus `pageSize=20` Page 1 → Page 2; explicit `Loading`, `Empty`, and `Error + Thử lại` recovery states; dirty cross-page edit preservation and cancel/confirm tab-switch confirmation; unified Vietnamese `ScheduleHistory` labels and HCM diff; and all three scoped viewports (`1366x768`, `768x1024`, `360x800`) verified with zero horizontal page overflow (`scrollWidth <= innerWidth`), table-contained horizontal scroll (`overflowX: auto|scroll`, `tabindex="0"`), and visible accessible actions. |

## Environment

- Windows 11 checkout; Node **24.14.0**, pnpm **10.33.2**, PostgreSQL **17.11** in isolated container `whistle-phase4-tests` (loopback port **55444**; databases `whistle_test_phase4_integration` and `whistle_test_browser_t035`).
- Local HTTPS proxy: Caddy container `whistle-t035-web` on `https://localhost:9445` backed by built `backend/dist/main.js` (port `3303`) and `frontend/dist`, using Caddy's exported local root CA (`NODE_EXTRA_CA_CERTS`, `ignoreHTTPSErrors: false`).
- Real installed browsers verified:
  - Google Chrome **158.0.8127.108**
  - Microsoft Edge **158.0.4370.61**

## Verification results (final post-remediation tree)

| Check | Exact command | Actual result |
| --- | --- | --- |
| Formatter check | `pnpm.cmd format:check` | **PASS** (exit 0) |
| Lint (workspace + E2E) | `pnpm.cmd lint` | **PASS** (exit 0) |
| Typecheck (workspace + E2E) | `pnpm.cmd typecheck` | **PASS** (exit 0) |
| T034 HTTP security & regression | `pnpm.cmd --filter @whistle-epl/backend exec jest --config jest.integration.config.cjs --runInBand tests/integration/phase-4-security.spec.ts` | **1/1 suite, 16/16 tests PASS** (`111.55 s`) |
| T035 Chrome & Edge full-workspace E2E | `powershell -ExecutionPolicy Bypass -File .verification\phase-4-workspace\run-t035.ps1` | **2/2 PASS** (`1.8 m`: Chrome `48.2 s`, Edge `51.4 s`) |

## Two-axis code review & remediation

Independent parallel Standards and Spec sub-agents reviewed the working tree against `1be77a45185aef84794409c654650468f9b8112e`:

- **Standards**: **0 documented-standard violations**; 4 baseline judgement calls. Consolidated inline Prisma role/session mutations in `phase-4-security.spec.ts` into `grantSeasonRole`, `revokeSeasonRoles`, and `revokeSessions` (`-48` redundant lines).
- **Spec**: **0 scope creep**, **0 wrong implementations**, **5 partial gaps** — all 5 remediated and re-verified on the final tree:
  1. Added delegation `endsAt` expiry race via clock advance in `phase-4-security.spec.ts`.
  2. Added `POST`/`DELETE` rejection checks on `/audit-logs`, `/schedule-versions/:id/history`, and `/schedule-adjustment-requests/:id/history` in `phase-4-security.spec.ts`.
  3. Added explicit in-flight `Loading` state verification (`Đang tải`) before `Error + Thử lại` in `phase-4-workspace.spec.ts`.
  4. Expanded `>20` stable pagination to traverse all **4/4 pages** (`380/380` unique fixtures, zero omissions/duplicates) in `phase-4-workspace.spec.ts`.
  5. Added accessible operations (`Kiểm tra toàn bộ lịch`, `Lưu bản nháp`) and table-contained horizontal scroll (`overflowX`, `tabindex="0"`) assertions at all three viewports (`1366x768`, `768x1024`, `360x800`) in `phase-4-workspace.spec.ts`.

## Scoped convergence & file checksums

Scoped convergence checked `spec.md` (`FR-001/002/023/024/030–038`, `SC-006/009`, `US5 AC1–AC5`), `contracts/rest.md`, `contracts/ui.md`, `verification.md`, `tasks.md` (`T034–T035`), and Constitution I–V: **0 missing / 0 partial / 0 contradicting / 0 unrequested findings**. Existing planned tasks `T036–T040` remain open `[ ]`; no extra Convergence phase was appended to `tasks.md`.

| File | SHA-256 |
| --- | --- |
| `backend/tests/integration/phase-4-security.spec.ts` | `6d590ecba246e4e515d37a8b4e9f2cf40e8856746984bae8d9cc340d9de43e0f` |
| `tests/e2e/phase-4-workspace.spec.ts` | `8053775ba72985cdda87cac874b8db88c28dbdc8f8cc00d9663039c9606f5587` |

PHASE 4 remains `IN_PROGRESS`; no Phase acceptance checkbox is advanced.
