# PHASE 6 · US3 seasonal clubs and registered-player counts

Local verification on 2026-12-22 (+07), starting from `5e14edc629003d9aa645a4b466bef3d13b485e75`.
Scope is [T031–T036](../../../specs/006-phase-6-competition-lookup/tasks.md),
[US3](../../../specs/006-phase-6-competition-lookup/spec.md),
[REST](../../../specs/006-phase-6-competition-lookup/contracts/rest.md),
[execution](../../../specs/006-phase-6-competition-lookup/contracts/execution.md), and
[UI](../../../specs/006-phase-6-competition-lookup/contracts/ui.md).
Migrations tree (`e262b11a6caa1affd6c97a4cb59172bd68e58bdd`) and Prisma schema
(`23d96a2756f8b1143119385d78f33f0e08e502fa`) are unchanged (C20).
No commit, push, GitHub Issue closure, hosted CI run, or PHASE 6 acceptance is claimed here.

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

T037–T069, US4–US6, security/load/acceptance gates, commit/push, and GitHub Issue synchronization remain open.
