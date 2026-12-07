# PHASE 4 T034–T035 — HTTP Security Regression & Real Chrome/Edge Full-Workspace Verification

Date: 2026-12-06 (Asia/Bangkok); PR review follow-up published 2026-12-07 (Asia/Bangkok). Review baseline: `1be77a45185aef84794409c654650468f9b8112e` (`Merge pull request #203 from quocthai912/feat/phase-4-history-recovery-ui`); initial published snapshot: `refs/heads/test/phase-4-workspace-verification` at [`f075df2f`](https://github.com/quocthai912/Whistle-EPL/commit/f075df2f13d21bf8a263b3dc3699089e7342cb24); PR review remediation verified published at [`9c845457`](https://github.com/quocthai912/Whistle-EPL/commit/9c84545703d7e6da9c9d2e8aa627607321499ae8) on `refs/heads/test/phase-4-workspace-verification` (all 4 remediation blobs and SHA-256 identities matched the live tree; Issues `#182` and `#183` remain `CLOSED`/`COMPLETED` with supplemental pinned evidence comments; see [publication and per-criterion evidence](t034-t035-publication.md)). All 11 CodeRabbit review findings (post-basis UC14 delegation authority recheck in `schedule-changes.service.ts`, deterministic lock-paused in-flight initial-approval races + control case, UC14 in-flight delegation expiry during `requireResolvedBasis` + control case, fault-injected `500` diagnostic redaction + rollback + same-key retry, separate prohibited-field checks, overdue `noPlayEvidence` retention check, public-projection presence assertion, full 19/19-page 380-finding traversal + exact Round 38 focused-row verification, Markdown table pipe fix, and reproducible tracked Playwright setup/command) are published and verified below. This documentation synchronization update remains local until separately committed and pushed; remaining Phase 8 tasks (`T036–T040`), PR merge, hosted CI, and final PHASE 4 acceptance remain separate gates.

## Scope and confirmed seams

Before writing any tests, the user explicitly confirmed the two TDD seams and the fixed review baseline (`1be77a45185aef84794409c654650468f9b8112e`):

- **Seam 1 (T034 — Real HTTP Security & Regression)**: `backend/tests/integration/phase-4-security.spec.ts` driving the real NestJS HTTP application (`supertest`) and real isolated PostgreSQL 17.11 target (`whistle_test_phase4_integration`) across `/api/v1` scheduling and audit routes.
- **Seam 2 (T035 — Real Chrome & Edge Full-Workspace E2E)**: `tests/e2e/phase-4-workspace.spec.ts` driving real installed Google Chrome and Microsoft Edge via Playwright (`ignoreHTTPSErrors: false`, `trace: 'off'`, `screenshot: 'off'`, `video: 'off'`, `PLAYWRIGHT_NO_COPY_PROMPT=1`) against the built NestJS backend, frontend bundle, Caddy local HTTPS loopback proxy, and isolated PostgreSQL 17.11 target (`whistle_test_browser_t035`).

Checklist gate: `specs/004-phase-4-scheduling/checklists/requirements.md` passed **16/16**; `.specify/extensions.yml` is absent.

## Implementation and traceability

| Task / requirements | Implemented coverage and verified behavior |
| --- | --- |
| T034; FR-001, FR-002, FR-023, FR-024, FR-030–034, FR-038, SC-006 | `backend/src/scheduling/schedule-changes.service.ts` rechecks authority (`context.recheckAuthority()`) **after** `requireResolvedBasis` before `APPROVED` / decision writes, using the rechecked instant for overdue checks, `assertFutureAllocations`, `decidedAt`, `checkedAt`, and `createdAt`. `backend/tests/integration/phase-4-security.spec.ts` (**22/22 PASS**): 11 parameterized unauthorized initial-creation cases (anonymous `401`, revoked/expired session `401`, missing/forged `Origin` `403`, missing/wrong `X-CSRF-Token` `403`, admin without seasonal role `403`, wrong seasonal role `403`, other-season officer `403`, season manager without preparation role `403`); Origin/CSRF enforcement on read-only `POST /validate`; nondelegable initial approval rejection (`403`); self-approving editor exclusion (`403`); pre-request stale-state checks (session `401`, role `403`, `CLOSED` season `409`); **deterministic lock-paused in-flight initial-approval races** (pausing an admitted approval on `SELECT ... FROM season FOR UPDATE`, mutating session revocation → `401`, role revocation → `403`, season closure → `409` with zero official matches, plus control case without intervening change → `200` and 12 matches); **UC14 delegation expiry during post-basis validation** (advancing clock to `endsAt` inside `requireResolvedBasis` → `401 PERMISSION_CHANGED` per D080 boundary invalidation with unchanged match revision, plus control case without clock advance → `200`); **fault-injected `500` database trigger** verifying zero SQL/secret diagnostic disclosure, complete rollback, and same-key `200` retry; UC14 delegation-revocation, pre-request expiry (`403`), inherited-editor (`403`), and `CLOSED`-season (`409`) checks; current-access enforcement before 24-hour `Idempotency-Key` receipt replay (`403`/`401`) plus `409 IDEMPOTENCY_KEY_REUSED`; SQL/XSS literal text preservation; separate prohibited-field checks (`state`, `preparedBy`) against a verified valid base payload; overdue `noPlayEvidence` **retention confirmed** via authorized history read and **redacted** from `/audit-logs` and public projection (after confirming the adjusted match and updated `scheduledAt` appear in `readPublicSeasonSchedule`); and read-only `/audit-logs` & `/history` boundaries (`POST`/`DELETE` rejected with `404`/`405`). |
| T035; FR-035–038, SC-009 | `tests/e2e/phase-4-workspace.spec.ts` (**2/2 PASS**: Chrome + Edge): real upstream UC06 regulation (`clubCount: 20`, `DOUBLE_ROUND_ROBIN`, `legs: 2`), 20 clubs/stadiums/players, 20 approved BM1 applications, and 380-fixture Draft generation; route-level (`AuthRoute`) and season-scoped no-access states; `Asia/Ho_Chi_Minh (UTC+07:00)` wall-time input/display, save, reload, and exact UTC PostgreSQL persistence (`12:30:00.000Z` for `19:30` HCM) under `America/Los_Angeles` device timezone; **all 380 reachable validation findings** verified by traversing all **19/19 validation pages** (`380/380` unique fixture findings, zero omissions/duplicates) and jumping from the 380th fixture (Round 38) to verify the exact target row (`#schedule-item-...` with matching clubs) receives keyboard focus; `>20` stable pagination traversing all **4/4 allocation pages** (`100 + 100 + 100 + 80 = 380` unique fixtures, zero omissions/duplicates) plus `pageSize=20` Page 1 → Page 2; explicit `Loading`, `Empty`, and `Error + Thử lại` recovery states; dirty cross-page edit preservation and cancel/confirm tab-switch confirmation; unified Vietnamese `ScheduleHistory` labels and HCM diff; and all three scoped viewports (`1366x768`, `768x1024`, `360x800`) verified with zero horizontal page overflow (`scrollWidth <= innerWidth`), table-contained horizontal scroll (`overflowX` is `auto` or `scroll`, `tabindex="0"`), and visible accessible actions. |

## Reproducible setup and environment

- Windows 11 checkout; Node **24.14.0**, pnpm **10.33.2**, PostgreSQL **17.11** (isolated container `whistle-phase4-tests`, loopback port **55444**, dedicated databases `whistle_test_phase4_integration` and `whistle_test_browser_t035`).
- Real installed browsers verified:
  - Google Chrome **158.0.8127.108**
  - Microsoft Edge **158.0.4370.61**

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:39f4c8a2a72e12b4f08a31ce6b2428dd99d5d4d5b77eda795c24fe634d0aadc5 -->

- **Reproducing T035 with the tracked loopback configuration** (run commands from the repository root):
  1. Build backend and frontend: `pnpm build` (includes `verify:client`).
  2. Prepare a dedicated loopback PostgreSQL test database (e.g. `whistle_test_browser_t035`). Set `DATABASE_URL` to that database for `pnpm db:migrate`.
  3. Start `node backend/dist/main.js` in a separate terminal with `HOST=127.0.0.1`, `PORT=3303`, `AUTH_ORIGIN=https://localhost:9445`, `AUTH_TRUSTED_PROXY_CIDRS=127.0.0.1/32`, `DATABASE_URL` pointing to the isolated test DB, and an isolated `MEDIA_ROOT`.
  4. Run `caddy run --config tests/e2e/Caddyfile.t035 --adapter caddyfile` in another terminal. It serves `frontend/dist` at `https://localhost:9445` and proxies `/api/v1/*` to `127.0.0.1:3303`.
  5. Export only Caddy’s public root certificate from `.verification/caddy-t035/pki/authorities/local/root.crt`, inspect its fingerprint, and import it as a trusted root in the selected test browser or OS trust store (on Windows, use the current user's **Trusted Root Certification Authorities** store). Never export the private key. Verify that Chrome and Edge load `https://localhost:9445` without a certificate warning. Follow the [installation trust guidance](../../operations/installation.md#build-migrate-and-start).
  6. In the Playwright terminal, set `E2E_BASE_URL=https://localhost:9445`, `E2E_TEST_DATABASE_URL=<isolated-test-db-url>`, `E2E_MEDIA_ROOT=<isolated-media-dir>` (the same directory as `MEDIA_ROOT`, under the system temporary directory or `.verification`), and `NODE_EXTRA_CA_CERTS=<caddy-root-ca-path>` for Node TLS. Run the following in PowerShell. The reset acknowledgment allows the suite to erase and reseed the designated browser test database.
     ```powershell
     $env:NODE_ENV = 'test'
     $env:E2E_RESET_ACK = 'RESET_ISOLATED_TEST_DATABASE'
     Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
     pnpm exec playwright test tests/e2e/phase-4-workspace.spec.ts --project=chrome --project=edge
     ```
  7. After verification, stop Caddy and the backend, remove the imported test root by fingerprint from the same trust store, and clear `NODE_EXTRA_CA_CERTS` in the Playwright terminal.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

## Verification results (final post-remediation tree)

| Check | Exact tracked command | Actual result |
| --- | --- | --- |
| Formatter check | `pnpm format:check` | **PASS** (exit 0) |
| Lint (workspace + E2E) | `pnpm lint` | **PASS** (exit 0) |
| Typecheck (workspace + E2E) | `pnpm typecheck` | **PASS** (exit 0) |
| Build & client verification | `pnpm build` | **PASS** (exit 0; `verify:client` PASS) |
| T034 HTTP security & regression | `pnpm --filter @whistle-epl/backend exec jest --config jest.integration.config.cjs --runInBand tests/integration/phase-4-security.spec.ts` | **1/1 suite, 22/22 tests PASS** (`111.22 s`) |
| T035 Chrome & Edge full-workspace E2E | `pnpm exec playwright test tests/e2e/phase-4-workspace.spec.ts --project=chrome --project=edge` (with `E2E_BASE_URL=https://localhost:9445` and `E2E_TEST_DATABASE_URL` targeting isolated `whistle_test_browser_t035`) | **2/2 PASS** (`1.5 m`: Chrome `41.2 s`, Edge `40.9 s`) |

## Two-axis code review & PR follow-up remediation

1. **Initial independent parallel Standards & Spec reviews** against `1be77a45185aef84794409c654650468f9b8112e`: 0 hard Standards violations, 5 Spec partial gaps (all remediated before `f075df2f`).
2. **CodeRabbit PR review follow-up (11 findings)**: all 11 findings remediated in `schedule-changes.service.ts`, `phase-4-security.spec.ts`, `phase-4-workspace.spec.ts`, and `browser-workflows.md`, then re-verified across `format:check`, `lint`, `typecheck`, `build`, T034 (`22/22 PASS`), and T035 (`2/2 PASS` Chrome + Edge).

## Scoped convergence & file checksums (post-remediation local tree)

Scoped convergence checked `spec.md` (`FR-001/002/023/024/030–038`, `SC-006/009`, `US5 AC1–AC5`), `contracts/rest.md`, `contracts/ui.md`, `verification.md`, `tasks.md` (`T034–T035`), and Constitution I–V: **0 missing / 0 partial / 0 contradicting / 0 unrequested findings**. Existing planned tasks `T036–T040` remain open `[ ]`; no extra Convergence phase was appended to `tasks.md`.

| File | SHA-256 (post-remediation local tree) |
| --- | --- |
| `backend/src/scheduling/schedule-changes.service.ts` | `d640f207fb69c9f33a1b777612d3d5475443b7275d89ad3b79572fad97b2ed8b` |
| `backend/tests/integration/phase-4-security.spec.ts` | `4c6f6624acb76df976fd17d4ff763b673ac5af1b34626db023f2bc327dcc8900` |
| `tests/e2e/phase-4-workspace.spec.ts` | `97e1d566a5958c91cbe0d88fcb5d58935447e19ece7c0a0fd2c91b9249b78750` |

PHASE 4 remains `IN_PROGRESS`; no Phase acceptance checkbox is advanced.
