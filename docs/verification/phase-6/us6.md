# PHASE 6 · US6 shared season overview dashboard

Local verification on 2026-12-23 (+07) against baseline `e56cd39` on `feat/phase-6-season-dashboard`. Scope covers [T049–T054](../../../specs/006-phase-6-competition-lookup/tasks.md), [US6](../../../specs/006-phase-6-competition-lookup/spec.md), the [data model](../../../specs/006-phase-6-competition-lookup/data-model.md#publicdashboard-and-client-state), [REST contract](../../../specs/006-phase-6-competition-lookup/contracts/rest.md), [execution contract](../../../specs/006-phase-6-competition-lookup/contracts/execution.md#dashboard-isolation) and [approved view 1](ui-review.md).

## Reproduction

Use the [quickstart](../../../specs/006-phase-6-competition-lookup/quickstart.md) with Node 24.14.0, pnpm 10.33.2 and isolated PostgreSQL 17.11 (`whistle-phase4-tests`, `127.0.0.1:55444`, database `whistle_test_phase6_integration_us6` with `UTC` timezone and 32 unchanged deployed migrations). Set `NODE_ENV=test`, `REQUIRE_PHASE6_INTEGRATION=true`, `TEST_DATABASE_URL` pointing to `whistle_test_phase6_integration_us6`, and leave `DATABASE_URL` unset during integration tests.

```powershell
pnpm --filter @whistle-epl/backend test:unit -- tests/unit/phase-6-dashboard.spec.ts
pnpm --filter @whistle-epl/backend test:integration --runTestsByPath tests/integration/phase-6-dashboard.integration.spec.ts tests/integration/phase-6-statistics.integration.spec.ts tests/integration/phase-6-matches.integration.spec.ts
pnpm --filter @whistle-epl/frontend exec vitest run --maxWorkers=1 --pool=threads tests/phase-6-dashboard.test.tsx tests/phase-6-seasons.test.tsx
pnpm format:check; pnpm lint; pnpm typecheck; pnpm test:unit; pnpm build
```

## T049–T051

- Aligned `PublicDashboard` DTO (`backend/src/public-queries/public-query.dto.ts`) and frontend model (`frontend/src/features/public-lookup/public-model.ts`) to all ten typed blocks (`season`, `counters`, `upcoming`, `postponed`, `recentResults`, `standings`, `scoringLeaders`, `cleanSheetLeaders`, `profileNavigation`, `news`) with no `loading` server state (C18).
- **TDD RED (T049):** `backend/tests/unit/phase-6-dashboard.spec.ts` initially failed on missing `../../src/public-queries/dashboard-query.service` (`TS2307`).
- **TDD GREEN (T050–T051):** Extracted `backend/src/public-queries/public-match-projection.ts` (reused by `PublicQueriesService` and `DashboardQueryService`), added query-only `SeasonsPublicReadService.exists`, implemented `backend/src/public-queries/dashboard-query.service.ts` (season existence precheck, independent max-2 all-settled bundle orchestration, single statistical snapshot mapped to standings/scorers/clean sheets, exact D068 counter partition and previews, safe error redaction, `STATISTICS_NOT_READY` mapping and `CAPABILITY_NOT_IMPLEMENTED` news), registered `DashboardQueryService` in `backend/src/app.module.ts`, and wired `GET /api/v1/public/seasons/:seasonId/dashboard` in `backend/src/public-queries/public-queries.controller.ts` without `withPublicMeta` so each block owns its own `meta.asOf`/`meta.loadedAt`. First GREEN run passed 9/10; after fixing a swapped round-2 tie expectation in the test (`id(403)` A vs B before `id(401)` A vs C), the unit suite passed **10/10** (and **11/11** after review remediations).

## T052–T053

- Implemented `frontend/src/features/public-lookup/SeasonDashboard.tsx`, integrated `frontend/src/features/public-lookup/SeasonOverview.tsx`, tightened runtime validation in `frontend/src/features/public-lookup/public-api.ts` (allowlisted preview/profile paths and per-block unavailable reasons), and added scoped `.dashboard*` styles in `frontend/src/features/public-lookup/PublicLookup.module.css`.
- `SeasonDashboard` uses `useContext(SessionContext)` with a fallback client for `SessionProvider`-free routes (`phase-6-seasons.test.tsx`), follows approved T002 section order (overview & counters → upcoming/postponed & recent results → standings & achievements → profile navigation & unavailable news), supports independent block loading/empty/error/unavailable/retry while preserving surviving neighbors and previous valid data on transient refresh failures, gates `Xem hồ sơ` links on `profileAvailable`, discloses equal/omitted leaders and truncated tied standings without final-award wording, and suppresses late old-season responses.
- **T053:** `frontend/tests/phase-6-dashboard.test.tsx` passed **4/4** and `frontend/tests/phase-6-seasons.test.tsx` passed **6/6** (**10/10** combined).
- **Rendered UI inspection (`build-ui-ux`):** Built `frontend/dist` and ran a transient Playwright script (`.verification/phase-6/us6-visual-check.mjs`) with synthetic HTTP responses on actual Chrome and Edge at `360×800`, `768×1024`, and `1366×768` for `ready` and `partial` (`STATISTICS_NOT_READY` + `error` + `CAPABILITY_NOT_IMPLEMENTED`) modes. Visual inspection of the first screenshots caught the 5-column standings preview table inheriting `min-width: 640px` / `td:first-child { min-width: 180px }` from `Results.module.css`, clipping `Điểm` on desktop. Fixed strictly inside `PublicLookup.module.css` (and aligned match pairings in a 3-column grid on desktop/tablet, stacked below `580px`). Rebuilt and re-verified **12/12** viewport/mode combinations with `scrollWidth === innerWidth` and re-inspected the updated screenshots — all five standings columns fit cleanly at all three viewports.

## T054 · Real PostgreSQL integration and timing

Three integration suites ran against `whistle_test_phase6_integration_us6` (UTC, 32 deployed migrations) and passed **3/3 suites, 11/11 tests**:

- `tests/integration/phase-6-dashboard.integration.spec.ts` (**5/5 PASS**):
  1. Full functional fixture oracle (`expectedLookup.dashboard`, top-5 standings, 1 omitted keeper, `profileNavigation`, `news: CAPABILITY_NOT_IMPLEMENTED`), `Cache-Control: no-store`, zero private fields, zero DB mutations (`snapshotLookup` before === after), trusted `meta.asOf === 2027-01-01T00:00:00.000Z` and valid ISO UTC `meta.loadedAt` on all 9 non-news blocks, 400 on invalid UUID/extra query param, 404 on missing season.
  2. Corrupt statistics projection (`clubSeasonStats` deleted): HTTP 200 with `season`, `counters`, `upcoming`, `postponed`, `recentResults`, `profileNavigation` all `ready`; `standings`, `scoringLeaders`, `cleanSheetLeaders` all `error` (`DEPENDENCY_UNAVAILABLE`); `news` remains `CAPABILITY_NOT_IMPLEMENTED`; repeated read confirms zero read-triggered repair.
  3. Legitimate insufficient basis (`NEXT-A` without approved regulation): `season` `ready` (0 counts), match blocks `empty`, statistics blocks `unavailable` (`STATISTICS_NOT_READY`), `news` `CAPABILITY_NOT_IMPLEMENTED` — distinct from source error and absent news capability.
  4. Verified zero-results season (`noResults: true`): `standings` `ready` (5 of 8, rank 1, `sharedRank: true`, `points: '0'`, `total: 8`, `remainingCount: 3`), `scoringLeaders`/`cleanSheetLeaders`/`recentResults` `empty`.
  5. Query budget & separate timing: `StatisticsQueryService.snapshot` invoked **1 time** per dashboard HTTP request across **4** admitted `PublicReadExecutionService.read` calls (precheck + 3 source bundles).
- Measured timings (synthetic local Windows Docker host, separate from HQ-01/HQ-03 qualification):
  - Initial isolated run: cold `totalMs=838`; timing test `totalMs=428`, `admittedReadMs=[32,75,173,305]`.
  - Post-remediation run (with concurrent unit/visual runs): cold `totalMs=1158`; timing test `totalMs=784`, `admittedReadMs=[157,192,307,421]`.
- Regressions: `tests/integration/phase-6-statistics.integration.spec.ts` and `tests/integration/phase-6-matches.integration.spec.ts` passed alongside US6. The `pg` driver emitted its pre-existing deprecation warning about overlapping queries on a client.

## Final checks, review and convergence

- `pnpm format:check`: **PASS** (after formatting 6 touched files).
- `pnpm lint`: **PASS** (0 errors, 0 warnings across backend, frontend and root ESLint; fixed `react-hooks/set-state-in-effect` in `SeasonDashboard.tsx`).
- `pnpm typecheck`: **PASS** (backend, frontend and E2E tsconfig).
- `pnpm build`: **PASS** (backend, frontend and `verify:client`).
- `pnpm test:unit`: Backend passed **33/33 suites, 283/283 tests**. The initial concurrent frontend run reported 1 selector error in the newly added `phase-6-dashboard.test.tsx` test (duplicate `Làm mới` button, fixed by scoping to `Tổng quan mùa giải`) and CPU-contention timeouts in `phase-4-schedule-drafts.spec.tsx` (8/24 timed out) and `phase-4-adjustment-review.spec.tsx` (worker startup timeout); all other 42 frontend test files passed, including every existing `phase-6-*` suite. Clean non-contended reruns passed `phase-6-dashboard.test.tsx` (**4/4**) + `phase-6-seasons.test.tsx` (**6/6**), and `phase-4-schedule-drafts.spec.tsx` (**24/24**) + `phase-4-adjustment-review.spec.tsx` (**53/53**).
- **Two-axis review (`e56cd39`):**
  - *Standards:* No hard violations; soft boundary/vocabulary notes remediated by adding `SeasonsPublicReadService.exists` and renaming `team` → `toClubReference` in `public-match-projection.ts`, plus extracting `LoadedStamp` in `SeasonDashboard.tsx`.
  - *Spec:* Remediated `profileNavigation` independent loading/error/retry/`loadedAt` states, transient refresh/retry error preservation with visible alert, standings truncated-tie notice, strict `isPublicDashboard` allowlist validation, `postponed` preview restricted to `scheduledAt === null`, `recentResults` sorted by `actualKickoff` desc ahead of `actualEnd` desc, defensive `season.state === 'empty'` rendering, and `meta.asOf`/`meta.loadedAt` assertions in `phase-6-dashboard.integration.spec.ts`. Note: `public-match-projection.ts` also retains positive `logo.width`/`height` checks shared by US2 match routes.
- **Scoped `/speckit-converge` (US6, T049–T054):** Converged with zero remaining US6 gaps; `tasks.md` has no Convergence header added and `spec.md`/`plan.md` are untouched.
- **Schema & scope:** Zero database migrations, zero write endpoints, zero News API/service. `T055–T069`, GitHub Issues, commit/push, hosted CI, HQ-01/HQ-03 load qualification, and project PHASE 6 acceptance remain open.
