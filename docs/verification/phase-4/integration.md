# PHASE 4 T036 — Upstream BM1/D100 Integration & Races Verification

Date: `2026-12-07` (Asia/Bangkok). Review baseline: `ebc5fbe` (`Merge pull request #205 from quocthai912/refactor/phase-4-ui-polish`). Task: **T036** (Issue `#184`). Trace: `FR-003`, `FR-012`, `FR-028`, `FR-034`, `FR-038`, `SC-008`, `SC-011`.

## Scope and confirmed seams

- **Seam 1 (Backend HTTP + Real PostgreSQL 17.11)**: `backend/tests/integration/phase-4-registration-integration.spec.ts` driving real NestJS `/api/v1` endpoints and `SeasonDependenciesService` against isolated database `whistle_test_phase4_integration` (`127.0.0.1:55444`).
- **Seam 2 (Real Browser E2E)**: `tests/e2e/phase-4-scheduling.spec.ts` covering real upstream UC06/BM1/D100 ground corrections before and after initial schedule approval, UI initial approval, non-relocation after post-approval D100 correction, UC14 adjustment, history, and public projection.

## Executed verification results

| Check | Exact command | Actual result |
| --- | --- | --- |
| T036 Backend upstream integration & races (historical baseline `6669b551`) | `pnpm --filter @whistle-epl/backend exec jest --config jest.integration.config.cjs --runInBand tests/integration/phase-4-registration-integration.spec.ts` | **PASS** — `1/1` suite, `2/2` tests (`29.47 s`, pre-remediation) |
| T036 Backend upstream integration & races (PR #206 Round 2 remediation) | `pnpm --filter @whistle-epl/backend exec jest --config jest.integration.config.cjs --runInBand tests/integration/phase-4-registration-integration.spec.ts` | **PASS** — `1/1` suite, `3/3` tests (`40.61 s`) |
| T036 Live Chrome & Edge E2E (`https://localhost:9443`, CA-trusted, `ignoreHTTPSErrors: false`) | `pnpm exec playwright test tests/e2e/phase-4-scheduling.spec.ts --project=chrome --project=edge` | **PASS** — `2/2` (`53.1 s`: Chrome `25.1 s`, Edge `22.7 s`), log `.verification/t036/e2e-gate-a.log` |
| E2E TypeScript verification | `pnpm exec tsc -p tests/e2e/tsconfig.json` | **PASS** (exit `0`) |

### Verified behaviors in `phase-4-registration-integration.spec.ts`

1. **BM1 eligibility & D100 ground corrections (`FR-003`, `FR-012`, `FR-028`, `FR-034`)**:
   - Real UC06 regulation (`clubCount: 4`, `DOUBLE_ROUND_ROBIN`, `legs: 2`, `90/30/30`) and 4 real approved BM1 applications (with 0 seasonal player registrations, confirming no invented intake gate).
   - Unapproved club selection (`400`) and duplicate club selection (`400`) rejected on `POST /seasons/:seasonId/schedule-versions`.
   - Real D100 correction **before** initial schedule generation changes Club 1's home stadium to `Sân Đính Chính Trước Duyệt Lịch`; generated and approved schedule inherits that corrected stadium for all 3 Club 1 home fixtures.
   - `SeasonDependenciesService.read('scheduleFreeze')` returns `KNOWN` with exact frozen structure/planning/version; `discover('officialResultFreeze')` remains `VERIFIED_NOT_INTRODUCED` (no false PHASE 5 results capability).
   - Real D100 correction **after** initial schedule approval changes Club 1's home stadium to `Sân Đính Chính Sau Công Bố`; existing approved `Match` rows are **not** relocated (`Match.id`, `currentScheduleRevisionId`, `stadium.id`, and historical `stadium.name` `'Sân Đính Chính Trước Duyệt Lịch'` snapshot remain unchanged).
   - Explicit UC14 `ALLOCATE` adjustment moves a Club 1 home match to `Sân Đính Chính Sau Công Bố`, preserving `Match.id`, advancing `scheduleRevisionNumber` to `2`, recording both `SCHEDULE_INITIAL_APPROVED` and `SCHEDULE_CHANGE_APPROVED` history entries (with pre-D100 → post-D100 stadium descriptors), and updating public projection allowlist without private fields.
2. **Delegation, role, and D103 stadium discontinuation races + PHASE 1–3 regression (`FR-001`, `FR-027`, `FR-038`)**:
   - **In-flight delegation revocation race** (distinct from in-flight delegation expiry covered separately in `phase-4-security.spec.ts`): real `APPROVE_SCHEDULE_ADJUSTMENT` delegated approval is deterministically paused after Origin and session-candidate lookup (`HttpBusinessExecutionService.resolve`) and before transactional authorization (`BusinessExecutionService.executeCritical`), `POST /delegation-grants/:id/revoke` commits via real HTTP while paused, and the released approval is rejected (`401`/`403`) with zero new `MatchScheduleRevision` rows; post-revocation checks confirm `401` (D080) on existing session and `403` on fresh session, while independent Season Manager approval succeeds (`200`).
   - **Controlled final post-basis delegation recheck** (valid delegate session): revoking only the `DelegationGrant` row during `RegulationActivationService.requireResolvedBasis` while keeping the delegate session valid verifies the final transactional `context.recheckAuthority()` denies approval (`403`) with zero new `MatchScheduleRevision` rows; the positive control with a new session for the same delegate and the same approval path succeeds (`200`, revision count `2`).
   - Real stadium discontinuation via `POST /stadiums/:id/discontinue`: time-only continuous adjustment succeeds (verified `2026-09-22T12:00:00.000Z`, unchanged stadium ID, `ALLOCATED`); postponement releases the stadium (`POSTPONED`/`RELEASED`); validating a return draft to the same discontinued stadium UUID flags `MASTER_DISCONTINUED` and submit is rejected (`400`/`409`/`422`); resuming via `POST /stadiums/:id/resume` does **not** auto-restore the postponed match (`POSTPONED`, `RELEASED`, unchanged postponement revision), and the exact same draft submits (`200`) as the positive control.
   - Real `SCHEDULING_OFFICER` revocation via `POST /accounts/:id/role-assignments/:assignmentId/revoke`: existing session invalidated (`401`) and fresh session blocked (`403`).
   - Upstream PHASE 1–3 endpoints (`GET /clubs`, `GET /stadiums`, `GET /seasons/:id/club-applications`, `GET /seasons/:id/regulation-versions`, `GET /audit-logs`) remain operational and consistent.

## Deferred / separate gates

- Live Chrome and Microsoft Edge execution of `tests/e2e/phase-4-scheduling.spec.ts` is now **PASSED** (`2/2` on `7d103866` + local fixture fix for `POST /api/v1/stadiums` response fields, using trusted local Caddy CA `0FF020AEC3BB8E9F968D43332669F2CC7273C960` at `https://localhost:9443`).
- PHASE 4 remains `IN_PROGRESS`; no Phase acceptance checkbox is advanced.
