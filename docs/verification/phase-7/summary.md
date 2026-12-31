# PHASE 7 · US3 season summary UI and browser verification

Review started at `4efc21c`. [T037–T051 publication](t037-t051-publication.md) was verified on 2026-12-31 at `2ed497d` on `feat/phase-7-season-summary`.
This record covers [T050 and T051](../../../specs/007-phase-7-season-reports/tasks.md) and the
[approved layout](ui-review.md). Phase acceptance remains open.

## Scope

- **T050 (published)**:
  - `frontend/src/shared/http/client.ts`: extended `requestWorkbook` allowlist for
    `BM5.3/export?versionId=<uuid>` without altering image handling.
  - `frontend/src/features/reports/api.ts`: added `BM5.3` (`Tổng kết mùa giải`), summary snapshot
    and readiness types, optional `versionId` on `preview()`, and `?versionId=` on `download()`.
  - `frontend/src/features/reports/summary.ts`: Vietnamese state/version/source-status labels,
    `createSummaryCommand()`, `actionSummaryCommand()` (carrying `action` and UUID v4
    `Idempotency-Key` per command intent), and `summaryApi()`.
  - `frontend/src/features/reports/SummaryReview.tsx`: shared `SummaryReadinessPanel` (distinguishes
    `null` as `Chưa xác minh` from `0`, lists unresolved scopes, historical reviews, pending
    corrections, eligibility holds, and unavailable sources), `SummaryContentView` (exact FR-026/027
    section order: podium, relegated, Top Scorer, Golden Glove, total competition goals), and
    `SummaryReview` (V1/successor preparation, actor-specific confirm/submit/return/withdraw/
    `withdraw-draft` dialogs with explicit version and preparer identity, keyboard focus
    restoration via persistently mounted `WorkspaceDialog`, distinct `REVISION_CONFLICT` vs
    `BASIS_CHANGED` reload without replay, uncertain `503` retry preserving exact `Idempotency-Key`,
    editor history, predecessor reference (`Phiên bản N`), and read-only historical tab with disabled export).
  - `frontend/src/features/reports/ReportsWorkspace.tsx` and `Reports.module.css`: integrated BM5.3
    `Xem trước` / `Tổng kết` / `Lịch sử` tabs alongside unchanged BM5.1/BM5.2 workflows, with
    dedicated `.summaryTable` / `.podiumTable` column widths (no longer inheriting
    `css.statisticsTable`'s 44 px first-column width).
- **T051 (published — Chrome & Edge 2/2 PASS)**:
  - `backend/tests/fixtures/phase-7-season.ts`: added `'summary'` profile (4-club complete season,
    `year <= 2024` so playing intervals are already ended for real UC05/06 closure/reopen without
    clock manipulation, `3-0` opening score yielding ranks `1, 2, 2, 4`, skipped third place,
    14 total competition goals, 13 after UC19, and zero consequential ties).
  - `tests/e2e/phase-7-fixture.ts`: added `PHASE7_SUMMARY_ONLY=1` mode and appended two isolated
    `'summary'` seasons to the default mixed plan (`['paginated', 'empty', 'ranking', 'ranking',
    'summary', 'summary']`), preserving `PHASE7_SEASON_ID`, `PHASE7_EMPTY_ID`, and `PHASE7_RANKING`.
  - `tests/e2e/phase-7-workbook.py`: updated cell address validation to accept sparse BM5.3 rows
    while preserving strict literal-cell, increasing-column, no-formula, and no-hyperlink checks.
  - `tests/e2e/phase-7-summary.spec.ts`: end-to-end journey covering readiness `12 / 12`, V1 draft
    creation/submit, independent confirm with cancel focus restoration + BM5.3 V1 OOXML download,
    real UC05/06 close + closed export + reopen, successor V2, real UC19 `3-0 → 2-0` correction,
    stale V2 `409 BASIS_CHANGED` rejection, withdrawal, replacement V3 confirm + OOXML download
    (`13` goals), and disabled historical download.

## Local Verification Results

Environment: Windows, Node `24.14.0`, pnpm `10.33.2`, PostgreSQL `17.11` (disposable container on
`127.0.0.1:55751`, all 34 migrations deployed), NestJS API (`30751`), Caddy HTTPS
(`https://localhost:8751` with copied local root CA).

| Check | Outcome |
| --- | --- |
| TDD RED (`frontend/tests/phase-7-summary.test.tsx`) | 6/6 failed before T050 (`Tổng kết mùa giải` option absent) |
| `frontend/tests/phase-7-summary.test.tsx` (post-fix final) | 9/9 passed |
| `frontend/tests/phase-7-ranking.test.tsx` (pre-narrow-fix) | 13/13 passed |
| `frontend/tests/phase-7-reports.test.tsx` (pre-narrow-fix) | 15/15 passed |
| `pnpm --filter @whistle-epl/backend run test:unit -- phase-7` | 6/6 suites, 32/32 passed |
| `pnpm format:check` | Passed |
| `pnpm lint` (backend, frontend, root/E2E) | Passed |
| `pnpm typecheck` (backend, frontend, `tests/e2e/tsconfig.json`) | Passed |
| `pnpm build` (backend CJS, frontend Vite bundle, `verify:client`) | Passed |
| Playwright `phase-7-summary.spec.ts` (Chrome & Edge, `PHASE7_SUMMARY_ONLY=1`) | **2/2 passed (6.1m)** — plan digest `5c5142d05ed463760fc0fb2f90079dbbbcf863a13b738b2ee545f2c2a570c0b9` |

### Browser BM5.3 Download & OOXML Reconciliation

All downloads were reopened with `tests/e2e/phase-7-workbook.py` (single visible sheet `BM5.3`,
literal cells only, no formulas/hyperlinks, zero internal UUIDs, exact `Vô địch` / `Á quân` /
`Hạng ba` / `Không có` and total competition goals).

| Browser | Runtime | V1 OPEN | V1 CLOSED | V3 Replacement (`13` goals) |
| --- | ---: | ---: | ---: | ---: |
| Chrome | 3.0m | 933 ms · 7038 bytes | 3831 ms · 7039 bytes | 4174 ms · 7040 bytes |
| Edge | 3.0m | 3015 ms · 7038 bytes | 3867 ms · 7038 bytes | 4466 ms · 7034 bytes |

### Visual Inspection (`build-ui-ux`)

Inspected `summary-draft.png` (1366×768 Chrome), `summary-confirmed-v1.png` (1600×1000 Chrome),
`summary-history.png` (1600×1000 Chrome), and `summary-review.png` (1600×1000 Edge):

- All table column headers (`Hạng mục`, `Số lượng`, `Câu lạc bộ`, `Ghi chú`, `STT`, `Thứ hạng`,
  `Tên đội`, `Số bàn thắng`, `Tên cầu thủ`, `Số trận giữ sạch lưới`) render cleanly on one line.
- Podium (`Vô địch`, shared `Á quân` with `Đồng hạng`, skipped `Hạng ba` with `Không có` /
  `Bỏ qua thứ hạng`), relegated list, Top Scorer, joint Golden Glove, and competition total (`14`)
  display clearly with no clipping or horizontal overflow.
- History tab cleanly distinguishes V3 (`Bản đã xác nhận hiện hành · Đã xác nhận`), V2 (`Bản lịch sử
  · Đã rút · Rút khi chờ xác nhận`), and V1 (`Bản lịch sử · Đã xác nhận`), shows `Căn cứ đã thay đổi
  (lỗi thời)`, editor/decider names, and disables `Xuất XLSX` on historical V1.

### Defects Caught & Fixed

- **Pre-E2E review fixes**: removed duplicate `Mùa giải đã đóng` badge and nested `role="region"`
  landmarks; prevented exportable V1 preview from falling back to `readiness.missingSources`
  (`ACTIVE_SUMMARY_EXISTS`); added scope/review/correction/hold details in `SummaryReadinessPanel`
  and `editorNames`/`predecessorVersionId` in version detail; stored `action` on `SummaryCommand`;
  removed unused `MISSING_AWARD_SOURCE` label.
- **Real UI bugs caught by T051 browser run**:
  1. `WorkspaceDialog` in `SummaryReview.tsx` was conditionally unmounted (`{detail && dialog && ...}`),
     preventing AntD `afterClose()` from restoring keyboard focus on cancel. Fixed by keeping
     `<WorkspaceDialog open={!!dialog} ... />` mounted when `detail` exists.
  2. BM5.3 tables inherited `css.statisticsTable td:first-child { width: 44px }`, wrapping
     `Hạng mục`, `Vô địch`, and `STT` character-by-character. Fixed by removing `css.statisticsTable`
     and adding explicit `.summaryTable` / `.podiumTable` column widths in `Reports.module.css`.
- **E2E harness fixes**: used `browser.newContext()` for the second reviewer tab; scoped heading/
  region/status locators for strict mode; selected lifecycle rows by exact action + state instead of
  `.first()` (which opened the approved `CLOSE` row during `REOPEN`); added `setDefaultTimeout(25000)`.

### Cleanup & Remaining Notes

- Temporary containers (`whistle-phase7-summary-caddy`, `whistle-phase7-summary-pg`), API daemon,
  and `.verification/t051-*` files/directories were removed after verification.
- Known non-blocking warnings: jsdom `getComputedStyle` pseudo-element warnings in Vitest, and Vite
  chunk size warning (`> 500 kB`) on `AdministrationLayout` / `index`.
- **Resolved during Review Remediation (T037–T051)**:
  - `S01` (HIGH): unified strict schema-v1 snapshot validation in
    `backend/src/season-regulations/summary-snapshot-schema.ts` and removed the non-`schemaVersion`
    legacy fallback from `isValidStoredSummarySnapshot()`. Legacy/malformed records remain
    preserved in storage but are blocked from export, closure, and eligibility restoration.
  - `S02` (HIGH): tightened `backend/prisma/migrations/202612280002_phase7_summary/migration.sql`
    with pure SQL validators (`COLLATE "C"`), strict preflight checks (negative revisions,
    malformed objects, orphan/cross-season basis refs while preserving nullable legacy rows),
    strict `summary_snapshot_object` CHECK, and strict insert trigger checks.
  - `S03` (MEDIUM): replaced conditional `if (otherVersionKey)` test in
    `backend/tests/integration/phase-7-summary.spec.ts` with unconditional actor, action, version,
    and season-scope `sourceKey` binding tests against two complete seasons.
  - `S04` (MEDIUM): added real pending ranking proposal blocking, ranking suspension from
    `needsReconfirmation = false`, and ranking approval replacement invalidation tests in
    `backend/tests/integration/phase-7-closure.spec.ts`.
  - `S05` (MEDIUM): replaced substring assertions in
    `backend/tests/integration/phase-7-summary-export.spec.ts` with `extractVisualRows()` and
    independent hand-computed expected tables covering R=0 shared podium/skipped rank/own-goal-only
    Top Scorer absence and R=1 distinct podium/Golden Glove absence.
  - `S06` (MEDIUM): added `INCOMPLETE_SCHEDULE` readiness condition and Vietnamese label in
    `backend/src/statistics-reporting/summary-readiness.service.ts` and
    `frontend/src/features/reports/summary.ts`, distinguishing corrupt projections (`UNAVAILABLE`),
    incomplete schedules (`INCOMPLETE_SCHEDULE`), and incomplete results (`INCOMPLETE_RESULTS`).
  - `S07` (MEDIUM): replaced independently sorted award `names`/`clubs` arrays with paired
    `SummaryRecipient.contexts: { name, club }[]` across `match-reports.service.ts`,
    `summary-snapshot-schema.ts`, `summary-snapshot.ts`, `report-workbook.service.ts`,
    `frontend/src/features/reports/api.ts`, and `SummaryReview.tsx` (`rowSpan`). Verified with
    multi-name/multi-club opposite-ordered scorer + distinct namesake across snapshot, UI, and XLSX.
  - `C01` (MEDIUM): added bounded reload loop (`MAX_PAGINATION_RETRIES = 3`) in
    `frontend/src/features/reports/summary.ts` validating `seasonId`, case header, `total`, and
    duplicate `versionId`s across pages while preserving `AbortSignal` and throwing
    `409 BASIS_CHANGED` on sustained drift.
  - `C02` (LOW): extracted shared `labelSummaryVersion()` from `summary-readiness.service.ts`
    into `summary-versions.service.ts`.
  - `C03` (LOW): extracted transaction-scoped `loadEffectiveSummaryBasis()` and
    `matchesCurrentSummaryVersionBasis()` in `backend/src/statistics-reporting/summary-basis.ts`
    preserving caller transaction and lock coverage.
  - `OBS-01` (confirmed): `SummaryVersionsService.read()` returns `200` with `unavailableSources`
    for partial failure and safe `503 TEMPORARILY_UNAVAILABLE` on complete read failure
    (`STATISTICS_PROJECTION` and `RESULT_IMPACT_REVIEWS` both unavailable).
  - `OBS-02` (confirmed): removed `'reason'` from `allowedBodyKeys.confirm` in
    `summary-versions.service.ts` (persists `decisionReason: null` and rejects unexpected `reason`
    with `400 VALIDATION_FAILED`).
  - `OBS-03` (refuted under D079): authorized read-only `ctx.db.account.findMany` for display names
    matches the established pattern in 6 sibling modules (`audit-view.policy.ts`,
    `accounts.service.ts`, `delegation-proposal.service.ts`, `eligibility-reviews.service.ts`,
    `schedule-changes.service.ts`, `schedules.service.ts`) with no cross-module writes or bypass.
  - `OBS-04` (confirmed): corrected line 25 wording from `predecessor link` to
    `predecessor reference (\`Phiên bản N\`)`.
- **Additional defects caught and fixed during remediation**:
  - `SeasonLifecycleService.readiness()` now returns explicit `SUMMARY_REQUIRED` /
    `READINESS_BLOCKED` (`['RESULT_ELIGIBILITY_REVIEW']`) when `needsReconfirmation` or
    `needsEligibilityReview` is true via the dependency provider (previously could emit empty
    `blockers: []`).
  - `backend/tests/integration/phase-5-corrections.spec.ts:1261` was un-updated after
    `seasonClosingReadinessProvider` registration (missing `seasonClosingReadiness` lock discovery
    caused `LockSetChanged` → `503 TRANSACTION_UNAVAILABLE`); updated to discover locks and assert
    `KNOWN` summary freshness matching `phase-5-dependencies.spec.ts` and
    `phase-5-summary-readiness.spec.ts`.
  - `backend/tests/integration/phase-7-authority.spec.ts`, `phase-7-correction.spec.ts`, and
    `phase-5-source-reviews.spec.ts` dummy non-v1 snapshots updated to `makeValidSummarySnapshot()`,
    and `phase-2-seasons.spec.ts:860` updated from FK `23503` to `summary_case_guard` `23514`.

### Final Remediation Verification Results

Environment: Windows, Node `24.22.1` / pnpm `11.25.0` (repo `.npmrc` `engine-strict=true` targets
Node `24.14.0` / pnpm `10.33.2`; checks ran via local `node_modules/.bin/*.CMD` binaries without
modifying `.npmrc` or `package.json`), PostgreSQL `17.11` (disposable container on
`127.0.0.1:55752`, 34/34 migrations deployed on `whistle_test_phase7_integration` and
`whistle_test_browser_phase7`), NestJS API (`30751`), Caddy HTTPS (`https://localhost:8751`).

| Check | Outcome |
| --- | --- |
| Clean migration (34/34) | Passed (`whistle_test_phase7_integration` & `whistle_test_browser_phase7`) |
| Backend unit tests (`phase-7` + `phase-2-ports`) | **7/7 suites, 50/50 passed** |
| Backend PHASE 7 integration (7 suites) | **7/7 suites, 64/64 passed** (`closure`, `summary`, `summary-readiness`, `summary-export`, `summary-schema`, `authority`, `correction`) |
| Affected PHASE 2–5 integration regressions (9 suites) | **9/9 suites, 138/138 passed** *(historical Round 1 entry — corrected to **135/135** in Round 2 below; `phase-7-correction.spec.ts`'s 3 passing tests were inadvertently double-counted when subtracting 28 failures instead of 31 total tests from 166)* |
| Frontend Vitest (`phase-7-{ranking,summary,reports}`) | **3/3 files, 42/42 passed** (`13 + 14 + 15`) |
| Playwright `phase-7-summary.spec.ts` (Chrome & Edge, `PHASE7_SUMMARY_ONLY=1`) | **2/2 passed (6.4m)** — plan digest `5c5142d05ed463760fc0fb2f90079dbbbcf863a13b738b2ee545f2c2a570c0b9` (Chrome V1 `2416 ms / 7037 B`, CLOSED `4048 ms / 7037 B`, V3 `4864 ms / 7047 B`; Edge V1 `1076 ms / 7041 B`, CLOSED `3948 ms / 7040 B`, V3 `4364 ms / 7041 B`) |
| Prettier / ESLint (backend, frontend, root/E2E) / `tsc` (backend, frontend, E2E) / Builds / `verify-client.cjs` / `git diff --check` | All passed (exit 0) |

## Independent Review Round 2 — Remediation and Verification

Toolchain: Windows, **Node `v24.14.0`**, **pnpm `10.33.2`** (via `.verification/tools/` local
runtime, invoking `pnpm.cmd` without modifying `.npmrc` or `package.json`), **PostgreSQL `17.11`**
(disposable container `whistle-phase7-r2-pg` on `127.0.0.1:55753`, 34/34 migrations deployed on
`whistle_test_phase7_integration`, `whistle_test_phase7_restore_src`, and
`whistle_test_browser_phase7`), NestJS API (`30751`), Caddy HTTPS (`https://localhost:8751`).

| Finding | Severity | Confirmed | Root cause | Implementation | Regression evidence | Status |
| --- | --- | --- | --- | --- | --- | --- |
| R2-01 | HIGH | Yes | 6 nested SQL validators and 5 trigger functions in `202612280002_phase7_summary/migration.sql` lacked pinned `search_path`, breaking `pg_restore` `COPY` under empty `search_path`. | Added dynamic `DO $$` blocks using `current_schema()` to execute `ALTER FUNCTION %I.%s SET search_path = %I, pg_catalog` for all 11 functions (updated the then-unpublished migration without altering published migrations, constraints, or triggers). | RED: `empty search_path` + real `pg_restore` failed (`function has_exact_jsonb_keys(jsonb, text[]) does not exist`, exit 1). GREEN: `pg_proc.proconfig` check + `SET LOCAL search_path TO ''` + custom schema + real `pg_dump -Fc` / `pg_restore` exit 0 with identical counts/digest and post-restore `23514` rejection. | **PASS** |
| R2-02 | MEDIUM | Yes | `SummaryReview.tsx` kept stale `readiness` (`canCreate`, `sourceKey`, `revision`) after `409` or successful non-confirm write while reloading, leaving stale actions enabled on subsequent `GET 503`. | Added explicit `loadState` (`loading \| ready \| failed`), immediate clearing of `readiness`/`detail` on `409`, non-confirm write success, `5xx`, and `GET` failure, plus `handleCreate`/`handleDialogConfirm` guards and safe `Tải lại` button. | RED (`task-745`): stale `Tạo bản nháp tổng kết` remained rendered and `Tải lại` missing. GREEN: 3 independent `R2-02` tests in `frontend/tests/phase-7-summary.test.tsx` (`BASIS_CHANGED → GET 503`, `REVISION_CONFLICT → GET 503`, `POST 201 → GET 503`). | **PASS** |
| R2-03 | MEDIUM | Yes | Manual `Tải lại hồ sơ` cleared `uncertain`, so consecutive `GET 503` disabled all tabs while hiding retry/reconciliation buttons and keeping stale create rendered. | Added `uncertainRef` and `verifyUncertain()` (never clears `uncertain` until authoritative `GET 200` or `401/403/404`), preserved workspace lock only while `uncertainRef.current` is active, cleared lock on unmount, and kept recovery buttons enabled. | RED (`task-745`): all 3 tabs disabled with zero recovery buttons. GREEN: 3 independent `R2-03` tests in `frontend/tests/phase-7-summary.test.tsx` (`POST 503 → Tải lại hồ sơ → GET 503 → GET 200`, consecutive retries preserving `Idempotency-Key`, failed reload after `submit 503`). | **PASS** |
| R2-04 | MEDIUM | Yes | TypeScript compared strings using UTF-16 code units (`a < b`) while PostgreSQL used `COLLATE "C"` UTF-8 byte ordering (diverges on e.g. `U+20000` vs `U+FF21`). | Exported `compareUtf8Bytes` (`Buffer.compare(Buffer.from(a,'utf8'), Buffer.from(b,'utf8'))`) from `summary-snapshot-schema.ts` and replaced UTF-16 comparators across `summary-snapshot-schema.ts`, `summary-snapshot.ts`, and `match-reports.service.ts`. | RED (`task-649`): sorted `[𠀀, Ａ]` instead of `[Ａ, 𠀀]`. GREEN: unit test + DB integration round-trip persisting `U+FF21`, `U+20000`, Vietnamese, and multi-club contexts and rejecting reversed UTF-16 order (`23514`). | **PASS** |
| R2-05 | Coverage | Yes | After S03, `phase-7-summary.spec.ts` submitted V3 before the UC19 correction, leaving stale unsubmitted Draft behavior uncovered. | Added independent test `R2-05: stale unsubmitted Draft rejects submit, allows withdraw-draft, preserves snapshot, and never auto-replaces` in `backend/tests/integration/phase-7-summary.spec.ts`. | `phase-7-summary.spec.ts` PASS (`409 BASIS_CHANGED` on old submit key, `200` on `withdraw-draft`, snapshot preserved, no auto-replacement, explicit V2 creation `201`). | **PASS** |
| R2-06 | Coverage | Yes | S01 closure test checked `readClosing()` facts without executing a real `VERIFIED_NO_IMPACT` hold release on a malformed legacy confirmed snapshot. | Added independent test `R2-06: releasing final eligibility hold via VERIFIED_NO_IMPACT does not restore malformed legacy confirmed snapshot` in `backend/tests/integration/phase-7-closure.spec.ts`. | `phase-7-closure.spec.ts` PASS 6/6 (real holds opened via `PATCH /players/:id`, released via full `VERIFIED_NO_IMPACT` decision, `openHoldCount=0`, `needsEligibilityReview=false`, `needsReconfirmation=true`, `UNVERIFIABLE`, export `409`, closure `409`, malformed snapshot preserved verbatim). | **PASS** |
| R2-07 | Evidence | Yes | Round 1 summary reported `138/138` for the 9 PHASE 2–5 suites instead of `135/135`, and ran on host Node `24.22.1` / pnpm `11.25.0`. | Reconciled arithmetic (`phase-7-correction.spec.ts` had 4 tests: 3 passed + 1 failed; Round 1 subtracted `28` failures instead of `31` total tests from `166`), preserved historical entry with correction note, and re-ran full suite on exact Node `24.14.0` / pnpm `10.33.2`. | Single Jest command (`task-791`) verified exact **9/9 suites, 135/135 tests PASS**. | **PASS** |

### Round 2 PostgreSQL Backup / Restore Evidence (`R2-01`)

- **Before fix (RED)**: `pg_dump -Fc` from migrated `whistle_test_phase7_restore_src` restored into empty `whistle_test_phase7_restore_dst` failed with exit code `1`:
  `pg_restore: error: COPY failed for table "season_summary_version": ERROR: function has_exact_jsonb_keys(jsonb, text[]) does not exist`.
- **After fix (GREEN)**: `pg_dump -U fixture -Fc -d whistle_test_phase7_integration -f /tmp/r2_green.dump` followed by `pg_restore -U fixture -d whistle_test_phase7_restore_dst /tmp/r2_green.dump` exited **0** with zero errors:
  - Pre-restore counts: `cases=1`, `versions=1`, `nonnull_snaps=1`, `nonempty_ranking_refs=1`, `confirmed_ptrs=1`, `holds=6`, digest `9e5a23f1cca7d0b17f54f4de08aa00c4`.
  - Post-restore counts: `cases=1`, `versions=1`, `nonnull_snaps=1`, `nonempty_ranking_refs=1`, `confirmed_ptrs=1`, `holds=6`, digest `9e5a23f1cca7d0b17f54f4de08aa00c4`.
  - Post-restore `SET search_path TO ''; SELECT public.is_valid_summary_snapshot('{}'::jsonb);` returned `f`.
  - Post-restore invalid `{"foo":1}` `INSERT` was rejected by `check_summary_version()` (`ERRCODE 23514`, psql exit `3`).
- The published PHASE 2 migration `202611150002_phase2_relational_schema` defines `seed_summary_preparer_editor()` without a fixed search path. Ordinary `COPY FROM` fires installed triggers. During a full restore to an empty database, PostgreSQL creates these triggers in the post-data section after loading the rows. Published PHASE 2 migrations remain unchanged.

### Round 2 Final Unique Verification Totals

| Suite / Gate | Exact Count | Result |
| --- | ---: | --- |
| Clean migration (34/34) | 3 DBs (`integration`, `restore_src`, `browser`) | **PASS** |
| `pg_dump -Fc` / `pg_restore` reconciliation | 1 dump/restore round-trip | **PASS (exit 0)** |
| Backend unit (`phase-7` + `phase-2-ports`) | 7/7 suites, **51/51** passed (0 fail, 0 skipped) | **PASS** |
| Backend PHASE 7 integration (all 12 suites: `closure`, `summary`, `ranking`, `ranking-views`, `summary-export`, `correction`, `export`, `season`, `summary-schema`, `ranking-schema`, `summary-readiness`, `authority`) | 12/12 suites, **114/114** passed (0 fail, 0 skipped) | **PASS** |
| Affected PHASE 2–5 integration (9 suites: `phase-2-seasons`, `phase-2-security`, `phase-3-phase-2-contracts`, `phase-4-source-availability`, `phase-5-confirmation`, `phase-5-corrections`, `phase-5-dependencies`, `phase-5-source-reviews`, `phase-5-summary-readiness`) | 9/9 suites, **135/135** passed (0 fail, 0 skipped) | **PASS** |
| Frontend Vitest (`phase-7-summary` 20 + `phase-7-ranking` 13 + `phase-7-reports` 15, `--testTimeout=15000`) | 3/3 files, **48/48** passed (0 fail, 0 skipped) | **PASS** |
| Playwright E2E `phase-7-summary.spec.ts` (`PHASE7_SUMMARY_ONLY=1`, Chrome & Edge) | **2/2** passed (6.6m, plan digest `5c5142d05ed463760fc0fb2f90079dbbbcf863a13b738b2ee545f2c2a570c0b9`) | **PASS** |
| **Total unique automated tests** | **350 passed, 0 failed, 0 skipped** | **PASS** |
| `pnpm.cmd format:check`, `lint`, `typecheck`, `build` (incl. `verify:client`), `git diff --check` | All exit 0 | **PASS** |

*E2E BM5.3 download sizes/timings*: Chrome V1 OPEN `4858 ms / 7043 B`, V1 CLOSED `3984 ms / 7042 B`, V3 `4968 ms / 7047 B`; Edge V1 OPEN `3295 ms / 7042 B`, V1 CLOSED `4021 ms / 7042 B`, V3 `4360 ms / 7048 B`.

*Timeout note*: In the initial `task-753` Vitest run (default 5000ms timeout), all 6 new `R2-02`/`R2-03` tests passed while 4 pre-existing jsdom/AntD tests timed out at ~5.3–5.8s. Re-running with explicit CLI `--testTimeout=15000` (`task-796`) passed 48/48 with no repository timeout config changes (every test finished under 4.3s). In `task-693`, accidental `pnpm.cmd ... "--"` ran the full frontend suite concurrently and caused 2x 20s Jest timeouts in `phase-5-source-reviews`/`phase-5-corrections`; re-running sequentially (`task-791`) passed 135/135 with zero timeouts.

*Cleanup*: Temporary API daemon (`30751`), containers `whistle-phase7-r2-caddy` and `whistle-phase7-r2-pg`, and directories `.verification/phase7-r2` and `.verification/browser-results` were removed after verification. `.verification/tools/` and unrelated containers were untouched.

## Round 3 follow-up — UC22 (T037–T051)

The preceding totals describe the earlier run. This follow-up does not change phase status, issue state or D088 acceptance.

- R3-01. The HTTP regression seeds matching legacy IDs at 1/12 official results. Draft, submitted and confirmed versions previously returned `CURRENT`. The guard keeps incomplete coverage separate from a changed basis. Closing rechecks the published draw and official results in the existing transaction, without writing to the historical summary or eligibility flags.
- R3-02–04. The BM5.3 preview distinguishes an absent confirmation from unverifiable content. It retries inconsistent reads once, localizes and deduplicates warnings, and uses the list response for pre-confirmation counts and conditions. The browser layout check uses a mounted workspace with fixture responses.
- R3-05. The malformed-object and Unicode-order INSERTs now share their V1 identity and metadata with their valid controls. They must fail with SQLSTATE 23514 and the snapshot-specific trigger message.
- R3-06. From a prepared pnpm workspace with Docker and PowerShell, run `./backend/scripts/verify-summary-restore.ps1`. It creates a private PostgreSQL 17.11 container, migrates a fresh database, runs the R2-06 closure fixture and restores a custom-format dump to another database. The run passed. The check requires a confirmed pointer, a nonempty ranking basis, its preparer editor and a released hold. It compares every row of the four summary tables in deterministic key order and calls the snapshot validator under an empty search path. The container is removed on exit.

Across the targeted runs and reruns, 40 PHASE 7 integration tests (summary, summary schema, export, readiness and closure), 26 PHASE 4–5 integration tests (source availability, dependencies and summary readiness), and 54 frontend report tests passed. The final closure rerun exercised 14 selected tests, including the PHASE 5 regression. The PHASE 5 fixture was unchanged. An outstanding result now supplies a known blocker before full draw verification. The PHASE 7 positive control uses 12/12 official results, and the incomplete schedule control rejects 10/10 when 12 are required. The frontend readiness fixture no longer advertises an export without a version.

Integration runs used serial Jest with isolated transpilation and separate TypeScript checks. The frontend rerun used one Vitest fork after thread startup timeouts. Chrome checks at 1366×768 and 1600×1000 used fixture responses. This scope excludes a fresh full E2E or load test run.
