# PHASE 7 · T053 Regressions, D099 club/stadium lifecycle and public viewport matrix

This record covers [T053](../../../specs/007-phase-7-season-reports/tasks.md) (Issue [#448](https://github.com/quocthai912/Whistle-EPL/issues/448)),
exercised via [`tests/e2e/phase-7-regression.spec.ts`](../../../tests/e2e/phase-7-regression.spec.ts) and the additive update to
[`tests/e2e/phase-7-fixture.ts`](../../../tests/e2e/phase-7-fixture.ts).
Phase acceptance remains open.

## Environment

- **Branch / Base**: `test/phase-7-security-regression-recovery` from `b76ff8f`.
- **Runtime**: Windows, Node `24.14.0`, pnpm `10.33.2`, PostgreSQL `17.11` (disposable loopback container on port `55754`, all 34 migrations deployed; credentials redacted), Caddy `v2.11.7` (`https://localhost:8753` with local root CA via `NODE_EXTRA_CA_CERTS`), compiled NestJS API (`30753`), production Vite build (`frontend/dist`).
- **Additive fixture plan**: Default mixed mode appends two `'summary'` seasons at indices `6..7` (`['paginated', 'empty', 'ranking', 'ranking', 'summary', 'summary', 'summary', 'summary']`), leaving indices `0..5` untouched (`PHASE7_SEASON_ID`, `PHASE7_EMPTY_ID`, `PHASE7_RANKING`, `PHASE7_SUMMARY`, `PHASE7_SCORERS`). Focused diagnostic mode `PHASE7_REGRESSION_ONLY=1` seeds `['summary', 'summary', 'summary']` (plan digest `88794df0f120eea7f71ffb5da140a697d22f870f0a0b9654ed6cc54a727f79de`).

## Automated Regression Matrix

| Suite / Check | Target | Outcome | Notes |
| --- | --- | --- | --- |
| `node backend/scripts/verify-native.cjs` | Native addon check | PASS | `win32/x64, v24.14.0` |
| `pnpm.cmd build` | Backend CJS, frontend Vite, `verify:client` | PASS | Clean production build |
| Backend unit (`test:unit`) | `@whistle-epl/backend` | PASS | `40/40` suites (`324 passed, 1 skipped, 0 failed`, `235.783 s`) |
| Frontend unit (`vitest run`) | `@whistle-epl/frontend` | PASS (with retry) | Initial concurrent run under heavy Docker/Jest/Playwright CPU load: `43/47` files (`356 passed, 24 failed`, `1` worker-start timeout on `phase-4-adjustment-review.spec.tsx`). Clean sequential retry of those 5 files (`--maxWorkers=1 --pool=threads --testTimeout=30000`): **5/5 passed (127/127 tests, `524.75 s`)** → all 48 unique files pass. |
| Phase 7 integration (`phase-7-*.spec.ts`) | `whistle_test_phase7_integration` | PASS | **14/14 suites (130/130 tests)**: `phase-7-security` (`10/10`, `165.307 s`), `phase-7-upgrade` (`3/3`, `145.917 s`), and remaining 12 specs (`117/117`, `740.29 s`). |
| Phase 6 integration (`phase-6-*.spec.ts`) | `whistle_test_phase6_integration_ci` | PASS | **16/16 suites (46/46 tests, `215.812 s`)**. |
| Phase 1–5 integration (`--testPathIgnorePatterns phase-6- --testPathIgnorePatterns phase-7-`) | `whistle_test_ci` | **72/73 PASS, 1 FAIL** | `653/655` tests passed (`2646.316 s`). Sole failing suite: pre-existing `phase-5-schema.spec.ts` (`reconciles database ownership after CREATE lost response` & `CREATE duplicate rejection` — both hit PostgreSQL `canceling statement due to statement timeout` on `DROP DATABASE ... WITH (FORCE)`). Clean solo retry of `phase-5-schema.spec.ts`: **59/60 passed** (`CREATE duplicate rejection` passed; `CREATE lost response` repeated the same `statement timeout` inside the TCP-proxy cleanup probe). Unrelated to T052–T054; left unmodified. |
| `pnpm.cmd test:ops` | Backup/ops unit checks | **24 PASS, 1 skip, 1 fail, 3 errors** | All 4 non-passing tests are the pre-existing `ops/backup/set-format.py` `available-phase-5` migration profile gap (missing 8 Phase 7 `ranking_*` tables). Per plan scope, `ops/backup/` was not modified. |
| Playwright `phase-7-regression.spec.ts` (`PHASE7_REGRESSION_ONLY=1`) | Chrome & Edge | **PASS — 2/2 (`9.8 m`)** | Chrome `4.9 m`, Edge `4.8 m`. |
| Playwright `phase-7 --list` (`PHASE7_REGRESSION_ONLY` unset) | Discovery check | PASS | `12 tests in 6 files` (confirms `phase-7-regression.spec.ts` discovered alongside existing Phase 7 specs on both `chrome` and `edge`). |

### Frontend Vitest Sequential Retry Breakdown

Initial concurrent run failed/errored strictly on these 5 files; all passed cleanly when run alone (`--maxWorkers=1 --pool=threads --testTimeout=30000`):

1. `tests/phase-4-schedule-drafts.spec.tsx` (`24/24` passed)
2. `tests/phase-4-initial-review.spec.tsx`
3. `tests/phase-2-regulations.spec.tsx`
4. `tests/phase-4-workspace-recovery.spec.tsx`
5. `tests/phase-4-adjustment-review.spec.tsx` (previously timed out spawning worker thread)

Total across the retry batch: **5/5 files, 127/127 tests passed**.

## Browser Journey Verification (`phase-7-regression.spec.ts`)

| Step | Scenario | Chrome | Edge |
| --- | --- | --- | --- |
| 1 | Capture unrelated season (`P7_0`) public baseline (`dashboard`, `standings`, `scorers`) and internal `BM5.1` rows | PASS | PASS |
| 2 | Confirm `BM5.3` V1, execute real `UC19` correction (`3–0 → 2–0`, `14 → 13` goals), create & confirm `BM5.3` V2; reopened XLSX asserts `['Tổng số bàn thắng toàn giải', 13]` | PASS | PASS |
| 3 | **D099 Discontinue** both `club` and `stadium` via authorized UI; assert DB `discontinuedAt !== null` for both; verify unchanged approved `clubApplication.currentAcceptedVersionId`, `match.currentScheduleRevision.officialSnapshot`, reopened `BM5.1`/`BM5.2`/`BM5.3` XLSX rows, public API (volatile `PublicReadMeta` timestamps stripped), internal UC20 standings, and public `/matches/:matchId` & `/clubs` rendering | PASS | PASS |
| 4 | **D099 Resume** both `club` and `stadium` via UI (reason verified in `'Lịch sử'`); assert DB `discontinuedAt === null` for both; repeat all preservation checks from step 3 | PASS | PASS |
| 5 | Real `UC05/06` season closure (`P7_1` / `P7_2` → `CLOSED`); confirm `Mùa giải đã đóng` and download identical `BM5.3` V2 XLSX while closed | PASS | PASS |
| 6 | Public viewport matrix across 7 public routes × 3 viewports (`360×800`, `768×1024`, `1366×768`) on a fresh `viewportPage`: zero `/api/v1/public/` failures/errors, `scrollWidth <= viewport.width`, zero missing `alt`, zero internal-metadata leak | PASS | PASS |
| 7 | Re-read unrelated season public API and `BM5.1` rows; exact equality with step 1 baseline | PASS | PASS |

> **Cross-spec note**: `phase-7-regression.spec.ts` uses the 4-club `summary` profile without a consequential tie; ranking-resolution recheck under `UC19` and historical `V1` export denial are exercised in [`tests/e2e/phase-7-ranking.spec.ts`](../../../tests/e2e/phase-7-ranking.spec.ts) and [`tests/e2e/phase-7-summary.spec.ts`](../../../tests/e2e/phase-7-summary.spec.ts).

## Public Viewport Matrix & Visual Inspection (`build-ui-ux`)

Inspected Chrome captures of `/seasons/:seasonId/standings` after UC19, D099 discontinue/resume, and UC05/06 closure:

| Viewport | Screenshot File | Overflow | Visual Inspection Notes |
| --- | --- | --- | --- |
| `360×800` | `standings-360x800.png` | None (`scrollWidth <= 360`) | Clean mobile layout, scrollable top nav, clear `← Vuốt ngang để xem thêm cột →` hint, crisp `Đồng hạng 2` badges, readable Vietnamese legend and `Hiển thị 1–4 trong tổng số 4 kết quả`. |
| `768×1024` | `standings-768x1024.png` | None (`scrollWidth <= 768`) | All 7 top nav tabs and all 10 standings columns (`Hạng`, `Câu lạc bộ`, `Trận`, `T`, `H`, `B`, `BT`, `BB`, `HS`, `Điểm`) fit on one line with balanced spacing; shows `P7_1 · Đã đóng`, ranks `1, Đồng hạng 2, Đồng hạng 2, 4`, GD `+1 / 0 / 0 / -1`, `9` pts each. |
| `1366×768` | `standings-1366x768.png` | None (`scrollWidth <= 1366`) | Sharp desktop header/nav/table alignment, zero clipping, zero internal UUID or audit metadata leaks. |

## PR #459 CodeRabbit Remediation

- **Route content & error-state guards**: Step 6 now waits for route-specific loaded content on all 7 public routes (`table` on `/standings` and `/statistics`, stadium name on `/matches/:matchId`, heading + non-empty `main` on `/players`, club name on remaining routes) and asserts zero unexpected `Không thể tải` banners (preserving the intentionally unavailable news placeholder `Chức năng tin tức và thông báo hiện chưa được hỗ trợ.`) before measuring `scrollWidth`, image `alt`, or capturing screenshots.
- Re-verification passed **2/2 (`10.1 m`)** — Chrome `5.0 m`, Edge `4.8 m` (plan digest `88794df0f120eea7f71ffb5da140a697d22f870f0a0b9654ed6cc54a727f79de`).

## Test Script Fixes During Authoring

- `toggleAvailability` was updated to wait for the confirmation dialog to close and the action button to flip (`Sử dụng lại hồ sơ` / `Ngừng sử dụng hồ sơ`) before continuing, paired with explicit DB `discontinuedAt` assertions.
- Step 6 (`viewportPage`) opens a fresh page in `fanContext` (closed in `finally`) and waits for `networkidle` + empty `pending` URL list so in-flight requests from the prior `/clubs` navigation are never orphaned in `pending`. Verified `0` stuck / `0` errors across all 21 viewport × route combinations before the full Chrome/Edge pass.

## Follow-up after T057

On 2027-01-01 (+07), Codex checked the working tree based on `1f33d60` on Windows with Node
24.14.0, pnpm 10.33.2 and an isolated PostgreSQL 17.11 container.
The original failures above remain part of the historical run.

- The two CREATE probes passed in isolation before the fix. PostgreSQL
  recorded one DROP taking 2,790 ms including a 2,767 ms checkpoint.
  That exceeds the 2 s fallback limit. The precise cause of the earlier
  timeouts cannot be reconstructed from this separate run.
- Schema cleanup now uses the existing 45 s DDL budget after ownership
  verification. The duplicate must still exist before test cleanup and
  the lost-response database must already be absent. The fallback also
  checks removal. With the isolated `whistle_test_ci` control database,
  `pnpm --filter @whistle-epl/backend test:integration --runTestsByPath tests/integration/phase-5-schema.spec.ts`
  passed 60/60 in 107.417 s. No child schema databases remained.
- The new `available-phase-7` profile requires both UC22 migrations and
  inventories all eight ranking tables while retaining Results, schedule
  and media checks. Historical PHASE 5 stays separate. Partial upgrades,
  missing ranking inventory and invalid schedule counts are rejected.
- Windows `pnpm test:ops` passed 30 with one Linux-only FIFO skip.
  Linux Python 3.11.2 and Node 24.14.0 passed 31/31 including FIFO via
  `python3 -B -m unittest discover -s ops/backup/tests`. The Linux fixture
  needs the migrations and `docs/verification/phase-5/pr283-media-drill.sh`.
  The manifest round trip uses synthetic archive contents.
- On the dedicated `whistle_test_phase7_integration` target with
  `PHASE7_PG_CONTAINER` set to the isolated container,
  `pnpm --filter @whistle-epl/backend test:integration --runTestsByPath tests/integration/phase-7-upgrade.spec.ts`
  passed 3/3 in 209.869 s. The real pg_dump and pg_restore run returned
  equal counts and the same digest for the checked records before and after
  restoration (`0809e4b197687c8d54a09ea764178c48e2cf7af945842b5af244a4c71b7b6e6b`).
- Backend typecheck, scoped ESLint and Prettier passed. These targeted checks do not rerun all 655
  earlier integration cases or the full coordinated media recovery drill.
