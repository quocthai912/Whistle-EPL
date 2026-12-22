# PHASE 6 · US3 seasonal clubs and registered-player counts

Local verification on 2026-12-22 (+07), starting from `5e14edc629003d9aa645a4b466bef3d13b485e75`.
Scope is [T031–T036](../../../specs/006-phase-6-competition-lookup/tasks.md),
[US3](../../../specs/006-phase-6-competition-lookup/spec.md),
[REST](../../../specs/006-phase-6-competition-lookup/contracts/rest.md),
[execution](../../../specs/006-phase-6-competition-lookup/contracts/execution.md), and
[UI](../../../specs/006-phase-6-competition-lookup/contracts/ui.md).
Migrations tree (`e262b11a6caa1affd6c97a4cb59172bd68e58bdd`) and Prisma schema
(`23d96a2756f8b1143119385d78f33f0e08e502fa`) are unchanged (C20).
No commit, push, GitHub Issue closure, hosted CI run, or PHASE 6 acceptance is claimed by the local execution above. Publication and tracker reconciliation are recorded below; hosted CI, merge, performance, and Phase acceptance remain separate.

## Environment and versions

- Node `v24.14.0` (V8 `13.6.233.17-node.41`, ICU `78.2`), pnpm `10.33.2` (workspace-local under `.verification/tools/`)
- Isolated embedded PostgreSQL `17.11` (`whistle_test_phase6_integration_us3`, database timezone `UTC`, 32/32 migrations deployed)
- `NODE_ENV=test`, `REQUIRE_PHASE6_INTEGRATION=true`, `DATABASE_URL` unset during test execution
- Actual Chrome and Edge headless via Playwright for `360×800`, `768×1024`, and `1366×768`

## Test-first RED → GREEN outcomes

- **T031 (unit)**: `tests/unit/phase-6-registry-clubs.spec.ts` initially failed RED on missing
  `registry-public-read.service` (`TS2307`). After T032, **5/5 passed** (including Vietnamese
  accent-sensitive collation with ascending UUID ties in both directions, distinct counts across
  repeated stints and VALID U21 with `homegrownFinding: null`, deleted/unreferenced logo nulling,
  invalid positive dimension `503`, `clubDependencies`, literal `%_` search, `404` detail, and
  shared `season`/`club`/`mediaAsset` lock coverage assertions).
- **T031 (integration)**: `tests/integration/phase-6-clubs.integration.spec.ts` initially failed
  RED with `404 Not Found` on `GET /api/v1/public/seasons/:seasonId/clubs?pageSize=100` (and
  caught a PostgreSQL immutability trigger on decided `ClubApplicationVersion` in the test setup).
  After T033 wiring and trigger-compliant `CORRECTION` version setup, **2/2 passed** (the first
  re-run caught missing `&pageSize=100` on the out-of-bounds `400` check; fixed and passed).
- **T035 (frontend)**: `tests/phase-6-clubs.test.tsx` initially failed RED **6/6** while `/clubs`
  and `/clubs/:clubId` rendered `null`. After T034, **6/6 passed**; after review additions
  (sort change, page-2 `readBasis` traversal, list `400`, detail `400` vs `404`, and detail `503`
  retry), **10/10 passed**.

## Source-vs-master and independent count outcomes

Verified in `phase-6-clubs.integration.spec.ts` against `expectedLookup.rosters`:

- Approved club list returns **8 clubs** (`CLB A`–`CLB H`), ordered by `Intl.Collator('vi', { sensitivity: 'accent' })` with ascending club UUID tie-breaks; pending club (`cases.pendingClub.id`) is excluded (`404` on detail).
- Discontinued master `CLB A` (`club.name = 'Renamed A'`, `discontinued_at != null`) returns approved seasonal `name: 'CLB A'`, `coach: 'HLV A'`, `homeGround.name: 'Sân A'`. Searching `q=Renamed` returns `[]`.
- Distinct seasonal counts match `expectedLookup.rosters`:
  - `CLB A`: **21** (`P01` counted once across repeated stints `A1`+`A2`; VALID U21 with `homegrownFinding: null` included once each; future `P02`, `ENDED_BY_CORRECTION` `P03`, and non-U21 `P04` included; `OLD` draft, `P22` `CANCELLED_BEFORE_EFFECTIVITY`, `P23` `RECORDED_ERRONEOUS`, `P24` `UNVALIDATED`, and `S04`–`S06` stats-only excluded).
  - `CLB B`: **1** (`P01`).
  - `CLB C`–`CLB H`: **0** (approved zero-player clubs remain public).
- `CLB H` retains its current logo reference (`/api/v1/public/seasons/:seasonId/media/:assetId`, `1×1`) despite count `0`; `CLB A`–`CLB G` return `logo: null`.
- Exact key allowlist verified on every club row (`id`, `name`, `abbreviation`, `coach`, `homeGround`, `seasonalRegisteredPlayerCount`, `logo`) with zero private keywords leaked.
- Anonymous and signed-in cookie reads produce identical `data`, `meta.readBasis`, and `meta.total` with zero database mutations.
- Corrupt approved `clubApplicationVersion.officialSnapshot` (`{}`) returns `503 DEPENDENCY_UNAVAILABLE` even with a stale `readBasis` (integrity before `409` before `400` page bounds).
- Literal Vietnamese accent-sensitive matching confirmed: `Sông Hồng` matches only `Sông Hồng %_ FC`, `Song Hong` matches only `Song Hong FC`, and `%_` matches literally.

## PostgreSQL concurrency races (T036)

`backend/tests/integration/phase-6-club-races.integration.spec.ts` verified lock serialization via
`pg_locks` / `pg_blocking_pids`, pre-read DB snapshots inside the writer transaction, and
post-commit `409 BASIS_CHANGED` on stale list tokens:

1. **Club application approval race** (exclusive `season` lock): pending club transitions `404` → `200` with count `0` and approved seasonal snapshot.
2. **D100 descriptive correction race** (exclusive `season` lock): `PENDING_APPROVAL` correction remains private (`HLV A`); approved correction updates coherently to `HLV Mới Đính Chính`.
3. **Player registration & distinct count coherence race** (exclusive `season` lock): `DRAFT` registration keeps `CLB C` at `0`; VALID U21 (`homegrownFinding: null`) raises `CLB C` to `1`. Two consecutive non-overlapping VALID stints for `P03` at `CLB B` raise count `1 → 2` on the first stint and keep count at `2` on the second while invalidating `readBasis` (`409`). (An initial setup using overlapping `P01` interval `2027-02-01` failed closed with `503`, confirming overlap rejection.)
4. **Club logo replacement & removal race** (exclusive `club` + `mediaAsset` locks): replaced logo emits new same-origin URL, removed logo emits `null`, and stale list tokens return `409`.

**Limit:** T036 uses controlled lock-holding PostgreSQL transactions matching the T030 pattern; it
does not exercise full end-to-end HTTP approval/correction/registration/media command workflows
or race the list endpoint directly against a writer.

## Full PHASE 6 PostgreSQL integration run

`pnpm --filter @whistle-epl/backend test:integration --testPathPatterns=tests/integration/phase-6-`
passed **8/8 suites (17/17 tests)** in `325.869 s` on UTC embedded PostgreSQL `17.11`:
`phase-6-club-races`, `phase-6-schedule-approval`, `phase-6-seasons`, `phase-6-fixture-seed`,
`phase-6-clubs`, `phase-6-match-races`, `phase-6-media`, `phase-6-matches`.
(The `pg` driver emitted its pre-existing concurrent `client.query()` deprecation warning.)

## UI and browser inspection (T034–T035)

- Reused approved [T002](ui-review.md) Boards 5 & 6, `AdminSelect`, `Pagination`, `ClubLogo`,
  `usePublicRead`, and `PublicLookup.module.css`.
- Rendered `ClubLookup` and `ClubDetails` in headless Chrome and Edge (`.verification/phase-6/us3-browser.cjs`,
  synthetic HTTP responses, valid 1×1 WebP pixel) at `360×800`, `768×1024`, and `1366×768`.
- Visual self-review caught squished oval `<ClubLogo>` circles on long club names; fixed by adding
  `flex: none; overflow: hidden;` on `.clubIdentity > :first-child` and using `small={!detail}` on
  list cards. Re-run confirmed circular logos, clean wrapping, `scrollWidth === viewport width` on
  all 6/6 browser×viewport combinations, and exact un-narrowed link href
  `/seasons/:seasonId/players?clubId=:clubId`.
- Minor follow-up edits from code review (distinct `400` vs `404` message, club-scoped back link,
  delimited React key, explicit sort narrowing) ran after screenshot capture and were verified by
  `format:check`, `lint`, `typecheck`, `build`, and `phase-6-clubs.test.tsx` (10/10).

## Quality gates

- Initial `pnpm format:check` flagged 4 backend files; formatted with Prettier. Final `pnpm format:check`: **EXIT 0**.
- `pnpm lint` (backend, frontend, root/e2e ESLint): **EXIT 0**.
- `pnpm typecheck` (Prisma generate, backend, frontend, e2e `tsc`): **EXIT 0**.
- `pnpm build` (backend, frontend Vite build, `verify:client`): **EXIT 0**.
- `pnpm test:unit`: backend **32/32 suites (271/271 tests) PASS**; frontend **40/42 suites (352/356)** under concurrent load (4 timeouts in untouched `phase-4-postponement.spec.tsx` and `phase-4-schedule-drafts.spec.tsx`). Sequential rerun of those 2 suites + updated `phase-6-clubs.test.tsx` passed **3/3 files (44/44 tests)**: `phase-4-schedule-drafts.spec.tsx` **24/24**, `phase-4-postponement.spec.tsx` **10/10**, `phase-6-clubs.test.tsx` **10/10**.
- Post-review `tests/unit/phase-6-registry-clubs.spec.ts` rerun: **5/5 PASS**.

## Two-axis code review and US3 convergence

Reviewed against `5e14edc` by parallel Standards and Spec sub-agents:

- **Standards**: Zero hard violations. Judgement-call notes: delimited React key and explicit sort
  narrowing in `ClubLookup.tsx` (fixed); live `mediaAsset` lock assertion in
  `phase-6-registry-clubs.spec.ts` (fixed); minor duplication with pre-existing US2 code
  (`public-queries.service.ts` logo projection, `MatchDetails.tsx` detail hook, `.filters`/`.fixture`
  CSS, and test snapshot helper) retained as non-blocking to avoid widening the diff beyond US3.
- **Spec**: Zero scope creep; T031–T034 satisfy `FR-033`–`FR-040`, `C01`–`C20`, un-narrowed player
  link, and `readBasis` contracts. Review flagged distinct `400` vs `404` copy and back-link scope
  in `ClubDetails.tsx` (fixed), extra T035 pagination/sort/400/503 test assertions (fixed),
  missing `docs/verification/phase-6/us3.md` (created here), and T036 controlled-writer limit
  (documented explicitly above).
- **Scoped convergence (US3 / T031–T036)**: Zero remaining buildable gaps for T031–T035; T036's
  controlled-writer scope limit is retained explicitly. No Convergence phase header appended to
  `tasks.md`.

## Task summary (local)

| Task | Issue | Status |
|---|---|---|
| T031 | #336 | Complete locally (`phase-6-clubs.integration.spec.ts`, `phase-6-registry-clubs.spec.ts`) |
| T032 | #337 | Complete locally (`registry-public-read.service.ts`) |
| T033 | #338 | Complete locally (`public-queries.service.ts`, `public-queries.controller.ts`, `app.module.ts`) |
| T034 | #339 | Complete locally (`ClubLookup.tsx`, `ClubDetails.tsx`, `router.tsx`, `PublicLookup.module.css`) |
| T035 | #340 | Complete locally (`phase-6-clubs.test.tsx`) |
| T036 | #341 | Complete locally (`phase-6-club-races.integration.spec.ts`, `docs/verification/phase-6/us3.md`) |

T037–T069, US4–US6, and security/load/acceptance gates remain open.

## Publication and tracker reconciliation

The live [feature branch](https://github.com/quocthai912/Whistle-EPL/tree/feat/phase-6-club-lookup)
matched [8d17235c237e2f2f207c64e7d83a52ee826fde31](https://github.com/quocthai912/Whistle-EPL/commit/8d17235c237e2f2f207c64e7d83a52ee826fde31)
on 2026-12-22 (+07). All 14 changed/added files matched the published tree
`d29ddda18096d5fcfcbb68eda41c84a0a578bb51`. Backend and frontend source trees were
`e9f9f469c85fe79212c227695ac17b7f1d0541ca` and `f58ca264fe4fe5c7924146801ebf2d51428bacb6`.
The migrations tree remained `e262b11a6caa1affd6c97a4cb59172bd68e58bdd`.
This synchronization update is separate from the tested publication.

| Task and Issue | Implementation | Criterion evidence |
|---|---|---|
| [T031 · #336](https://github.com/quocthai912/Whistle-EPL/issues/336) | [4c081f7](https://github.com/quocthai912/Whistle-EPL/commit/4c081f70c38b47121a7a6e2566178aa66c9e8051) | Unit test failed RED on `TS2307` then passed 5/5; integration test failed RED with `404` then passed 2/2 against UTC PG 17.11 covering approved snapshots, discontinued master, `expectedLookup.rosters` distinct counts (including VALID U21 with `homegrownFinding: null`), zero-member logo, literal Vietnamese/`%_` search, allowlist, and `503` before `409`. |
| [T032 · #337](https://github.com/quocthai912/Whistle-EPL/issues/337) | [4c081f7](https://github.com/quocthai912/Whistle-EPL/commit/4c081f70c38b47121a7a6e2566178aa66c9e8051) | `RegistryPublicReadService` composes club list/detail from owner facts, distinct counts, batched logos with shared `club`/`mediaAsset` lock assertions, `Intl.Collator('vi', { sensitivity: 'accent' })` with ascending UUID ties, and explicit field allowlisting. Unit 5/5 and integration 2/2 passed. |
| [T033 · #338](https://github.com/quocthai912/Whistle-EPL/issues/338) | [4c081f7](https://github.com/quocthai912/Whistle-EPL/commit/4c081f70c38b47121a7a6e2566178aa66c9e8051) | Wired `RegistryPublicReadService` in `app.module.ts` and `GET /api/v1/public/seasons/:seasonId/clubs` + `clubs/:clubId` in `public-queries.service.ts` and `public-queries.controller.ts`. HTTP checks passed for allowlists, `readBasis` pagination (`3+3+2`), error precedence, and zero DB writes. |
| [T034 · #339](https://github.com/quocthai912/Whistle-EPL/issues/339) | [9012fd8](https://github.com/quocthai912/Whistle-EPL/commit/9012fd83c9387245efa83cc1123516c25e8937e7) | `ClubLookup.tsx` and `ClubDetails.tsx` wired in `router.tsx` and styled per T002 Boards 5 & 6. Reused shared controls/logo, seasonal count labels, un-narrowed player link, distinct `400`/`404` copy, and Chrome/Edge checks at 360×800, 768×1024, and 1366×768 with synthetic HTTP responses. |
| [T035 · #340](https://github.com/quocthai912/Whistle-EPL/issues/340) | [9012fd8](https://github.com/quocthai912/Whistle-EPL/commit/9012fd83c9387245efa83cc1123516c25e8937e7) | `phase-6-clubs.test.tsx` failed RED 6/6 before wiring, then passed 10/10 covering BM4.2 fields, count labels (`>25` and `0`), literal `%_` search, sort, page-2 `readBasis`, `409` restart, `400`/`404`/`503` recovery, late-response suppression, and un-narrowed player link without calling `/players`. |
| [T036 · #341](https://github.com/quocthai912/Whistle-EPL/issues/341) | [483d050](https://github.com/quocthai912/Whistle-EPL/commit/483d050ec86af6c08df8d31c7531213e428e8da4) | `phase-6-club-races.integration.spec.ts` verified lock waits, pre-read writer snapshots, and post-commit `409` across approval, D100 correction, registration count coherence (including repeated non-overlapping `P03` stints), and logo replacement/removal. Full PHASE 6 integration passed 8/8 suites (17/17 tests). Controlled lock-holding writer scope limit retained above. |

GitHub read-back verified `#336`–`#341` CLOSED/COMPLETED with 6/6 criteria checked. Each Issue retained its original body outside the acceptance checkbox, title, and dependencies. Each carries the `completed` label in place of `ready-for-agent` and exactly one commit-pinned evidence comment. The 69 PHASE 6 Task Issues total **36 CLOSED / 33 OPEN**. PHASE 6 remains `IN_PROGRESS`.

## PR 384 follow-up

The [PR #384 review](https://github.com/quocthai912/Whistle-EPL/pull/384#pullrequestreview-6458437452)
covered `55dbdc6`. The original publication results above remain historical.
Four minor review findings were addressed and verified locally for PR #384:

- **Staged players destination** · `frontend/src/app/router.tsx` now renders
  `StagedPlayersRoute` on `/seasons/:seasonId/players` and `/seasons/:seasonId/players/:playerId`
  with an explicit Vietnamese notice (*"Danh sách cầu thủ đang được triển khai ở giai đoạn tiếp
  theo."*) and a link back to `/seasons/:seasonId/clubs`. Player links in `ClubLookup.tsx`
  remain `/seasons/:seasonId/players?clubId=:clubId`, no `/players` API calls are issued, and no
  placeholder player data is shown. `standings` and `statistics` remain `null`.
- **Sort parameter forwarding** · `frontend/src/features/public-lookup/ClubLookup.tsx` now
  defaults `sort` to `'nameAsc'` only when the query parameter is absent
  (`params.get('sort') ?? 'nameAsc'`), matching `ScheduleLookup.tsx`. Unknown values such as
  `?sort=bogus` are forwarded verbatim so the backend rejects them with `400 INVALID_INPUT` and
  the UI renders `Bộ lọc không hợp lệ.`.
- **Single-club detail isolation** · `backend/src/registry-registration/registry-public-facts.ts`
  extracts shared `PLAYER_REGISTRATION_PUBLIC_SELECT` and `validatePlayerRegistrations` helpers
  and adds `loadApprovedClubDetailPublicFacts(context, rawSeasonId, rawClubId)`.
  `RegistryPublicReadService.clubDetail` now validates only the target club application and its
  own validated registrations under the shared Season lock, so an unrelated club's corrupt
  snapshot no longer turns a healthy club detail read into `503` or masks `404` for absent/pending
  clubs. Full-season `loadSeasonRegistryPublicFacts` (used by `listClubs`, future US4/US5 lists,
  and statistics) and `qualifiesForPublicMedia` remain unchanged.
- **Real production writers (T036)** · Added
  [phase-6-club-writers.integration.spec.ts](../../../backend/tests/integration/phase-6-club-writers.integration.spec.ts)
  following the PR #383 `phase-6-schedule-approval.integration.spec.ts` pattern. Each scenario
  holds a lower-level row lock in a blocker connection, invokes the real HTTP production writer,
  verifies via `pg_stat_activity`/`pg_blocking_pids` that the writer acquired its canonical
  higher-order lock and blocked the competing `GET /api/v1/public/seasons/:seasonId/clubs/:clubId`
  read, then releases the blocker and verifies coherent post-commit output across:
  1. Club application approval (`ClubApplicationsService`, `season` lock, `404 → 200`).
  2. D100 descriptive club correction approval (`ClubApplicationCorrectionsService`, `season` lock).
  3. Player registration validation (`PlayerRegistrationsService`, `season` lock, `count 0 → 1`).
  4. Club logo replacement (`MediaService.upload`, `club` + `mediaAsset` locks).
  5. Club logo removal (`MediaService.remove`, `club` + `mediaAsset` locks, `logo → null`).
  Existing controlled races in `phase-6-club-races.integration.spec.ts` remain in place.

### Follow-up verification (local, UTC embedded PostgreSQL `17.11`)

- Backend unit: `phase-6-registry-clubs.spec.ts` (**6/6 PASS**, including target-club scoping
  and unrelated corrupt club isolation), `phase-6-registry-facts.spec.ts` (**8/8 PASS**).
- Backend PostgreSQL integration: `phase-6-seasons`, `phase-6-clubs` (with healthy-club `200`
  and pending/absent `404` assertions under corrupt `CLB A`), `phase-6-club-races`,
  `phase-6-matches`, `phase-6-media` (**5/5 suites, 11/11 tests PASS**), and
  `phase-6-club-writers.integration.spec.ts` (**1/1 suite, 5/5 real-writer scenarios PASS**
  after setting `playingStart: '2026-08-20T10:00:00.000Z'` past the fixture clock
  `'2026-08-19T12:00:00.000Z'` and matching created club/stadium names).
  (Pre-existing `pg` concurrent `client.query()` deprecation warning remained.)
- Frontend Vitest (sequential): `phase-6-clubs.test.tsx` (**12/12 PASS**, adding staged players
  notice and `?sort=bogus` forwarding checks), `phase-6-matches.test.tsx` (**6/6 PASS**),
  `phase-6-seasons.test.tsx` (**6/6 PASS**).
- Workspace checks: `pnpm format:check` (**EXIT 0** after Prettier on
  `phase-6-registry-clubs.spec.ts`), `pnpm lint` (**EXIT 0**), `pnpm typecheck` (**EXIT 0**),
  `pnpm build` + `verify:client` (**EXIT 0**).
- `git diff --name-only backend/prisma` returned empty (C20 unchanged). Hosted CI, merge, and
  PHASE 6 acceptance remain separate.
