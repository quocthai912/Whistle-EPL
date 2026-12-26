# Tasks: PHASE 6 competition lookup

**Published review, 2026-12-26 (+07).** T067 [regression](../../docs/verification/phase-6/regression.md), T068 [evidence reconciliation](../../docs/verification/phase-6/README.md) and T069 [decision record](../../docs/verification/phase-6/acceptance.md) are published at `fb5d1ba` on `refs/heads/chore/phase-6-final-acceptance` ([T067–T069 publication and closure](../../docs/verification/phase-6/t067-t069-publication.md)). **69/69 approved Tasks complete and published**; GitHub verified **69 CLOSED / 0 OPEN** (`#372`–`#374` `CLOSED`/`COMPLETED`). Earlier counts below describe the dated publication checkpoints.

**Local demo repair, 2026-12-25.** Under the [approved exception](../../context/quality.md#phase-6-lecturer-demo-exception-for-hq-01-and-hq-03), address unexpected public admission failures, prevent invalid continuation requests after failed reads, and repeat the T063 local journeys with one to three users. The Team Leader approved these results for T064/T065 completion on 2026-12-25. T070/T071 remain proposals. No original performance criterion is closed by this work.

**Q131-A amendment, 2026-12-18:** [D121](../../context/use-cases/publication.md#d121---public-u21-category) refines T003, T007, T009, T010, T031 and T037. Dependencies and completion states are unchanged.

**Status:** APPROVED by the Team Leader on 2026-12-17 (Asia/Bangkok), all 69 Tasks initially unchecked. Initial GitHub Issue publication verified 69 OPEN Issues, all 249 native dependency edges and exact bodies/source links read back; [approval/Issue register](approval.md) records the exact reply, mapping and verification. Publication alone establishes no Task completion.
**Input:** [Specification](spec.md), [Plan](plan.md), [research](research.md), [data model](data-model.md), [REST](contracts/rest.md), [execution](contracts/execution.md), [UI](contracts/ui.md), [verification](verification.md) and [quickstart](quickstart.md).
**Prerequisites:** Specification approval, Plan review and Task approval are recorded in approval.md. The [T002 approval](../../docs/verification/phase-6/ui-review.md) covers the recorded layouts only.

**PHASE 6 · 2026-12-25 (+07)** — `IN_PROGRESS`. [T001–T003 merged via PR #376](../../docs/verification/phase-6/t001-t003-publication.md). [T004–T008 merged via PR #378](../../docs/verification/phase-6/t004-t008-publication.md). [T009–T012 published at `df65d9d`](../../docs/verification/phase-6/t009-t012-publication.md) on `refs/heads/feat/phase-6-public-data-projections`. [T013–T019 published at `67a68a6`](../../docs/verification/phase-6/t013-t019-publication.md) on `refs/heads/feat/phase-6-public-media-and-lookup-shell`. [T020–T024 published at `5884a5c`](../../docs/verification/phase-6/us1.md) on `refs/heads/feat/phase-6-season-lookup`. [T025–T030 published at `dcb29c8`](../../docs/verification/phase-6/us2.md) on `refs/heads/feat/phase-6-match-lookup`. [T031–T036 published at `8d17235`](../../docs/verification/phase-6/us3.md) on `refs/heads/feat/phase-6-club-lookup`. [T037–T042 published at `d07f29b`](../../docs/verification/phase-6/us4.md) on `refs/heads/feat/phase-6-player-lookup`. [T043–T048 published at `0e5911d`](../../docs/verification/phase-6/us5.md) on `refs/heads/feat/phase-6-statistics-lookup`. [T049–T054 published at `3f491fd`](../../docs/verification/phase-6/us6.md) on `refs/heads/feat/phase-6-season-dashboard`. [T055–T058 published at `6b2e9cd`](../../docs/verification/phase-6/t055-t058.md) on `refs/heads/test/phase-6-cross-cutting-verification`. [T059–T062 published at `4bbb64a`](../../docs/verification/phase-6/automated.md) on `refs/heads/test/phase-6-integration-verification`. [T063–T066 evidence published at `363022f`](../../docs/verification/phase-6/t063-t066-publication.md) on `refs/heads/test/phase-6-acceptance-verification`. **66/69 Tasks complete.** T064 and T065 count for the approved local demo only. GitHub verified 66 CLOSED / 3 OPEN. T067–T069 and all five software/acceptance checks remain open.
**Tests:** Required by FR-083-FR-086 and Constitution V. Targeted test-first is mandatory for admission, allowlists/qualification, source/temporal selection, basis and races; record failing cases before corresponding implementation. Other tests may accompany code. No universal TDD or coverage percentage.
**Format:** `- [ ] Tnnn [P?] [USn?] action with exact path (depends on ...)`. Paths are repository-relative; named new source/evidence files are planned. [P] means eligible after listed dependencies, only with different files and no shared fixture/environment mutation. Setup/foundation/polish have no story label. Internal Phase numbers below are distinct from project PHASE 6.

## Phase 1: Setup (Shared Infrastructure)

Purpose: freeze traceable inputs, approve new layouts and prepare independent functional fixtures before targeted integration tests. No dependency/software acceptance is established by setup alone.

- [X] T001 Record inspected source/working-tree identities, approved Context/quality provenance, fixture/runtime/evidence schema and pending human/operational gates in `docs/verification/phase-6/README.md`; confirm baseline source/migrations and no inherited waiver. Quote C20: "No write endpoint, new sporting entity, persistent lookup snapshot or schema migration is introduced." Refs: FR-010, FR-083, FR-084, FR-086; SC-014. (depends on none)
  **Issue:** [#306](https://github.com/quocthai912/Whistle-EPL/issues/306)
- [X] T002 [P] Apply build-ui-ux to audit affected public/protected TSX, final CSS and shared media/list/session callers; prepare concrete desktop/mobile screen-family mockups and obtain explicit new-layout approval before any affected rendering in `docs/verification/phase-6/ui-review.md`. Refs: FR-065, FR-073, FR-081. (depends on T001)
  **Issue:** [#307](https://github.com/quocthai912/Whistle-EPL/issues/307)
- [X] T003 [P] Prepare guarded functional source fixtures in `backend/tests/fixtures/phase-6-lookup.ts`, independent `backend/tests/fixtures/phase-6-expected-results.ts` and refusal/clock/reset tests in `backend/tests/unit/phase-6-fixture-guards.spec.ts` before fail-first integration Tasks; reuse existing test-clock factory only in isolated test processes. Include deterministic barriers, all controlled edge-case families and manifests with normalized facts; no production calculation imports, real credentials or terminal-state-as-workflow claims. Seed VALID U21 registrations with null, false and true homegrown findings and a non-U21 control with a confirmed finding. Refs: FR-083, FR-084, FR-085; SC-003, SC-012. (depends on T001)
  **Issue:** [#308](https://github.com/quocthai912/Whistle-EPL/issues/308)

## Phase 2: Foundational (Blocking Prerequisites)


**Test-first evidence (T004–T008)** — The new suites first failed on missing execution, DTO, metadata and basis exports. Regression tests then reproduced exposed transaction commands, private fields changing payload and token, and a corrupt off-page name returning 409 before 503. All passed after correction. Backend unit suite passed 235 tests across 28 suites on Node 24.14.0 (ICU 78.2). The execution tests use an isolated transaction adapter. PostgreSQL races and HTTP journeys remain later verification work.

**Test-first evidence (T009–T012)** — `phase-6-registry-facts.spec.ts` and `phase-6-statistics-projection.spec.ts` first failed RED on missing T010/T012 exports (`TS2307`/`TS2339`). Follow-up review tests covered missing `u21: undefined`, superseded `CONFIRMED` reports, `P2034` known-rollback propagation, stray projection rows, dangling portrait pointers, and separated `standingsSources` vs `playerStatisticsSources`. Backend unit suite passed 247 tests across 30 suites on Node 24.14.0, plus root `typecheck`, `lint`, and `format:check` PASS. PostgreSQL races and HTTP/browser journeys remain later verification work.

All T001-T019 must complete before story implementation. Tests specify final contracts; meaningful fail-first cases are required where stated, not placeholder tests. Independent foundation test files can be prepared concurrently after setup; source tasks wait for their tests.

- [X] T004 [P] Write failing anonymous admission/maintenance/canonical-lock/no-actor/no-write/retry/protected-authority tests in `backend/tests/unit/phase-6-public-execution.spec.ts`. Assert no session touch, receipt, audit or repair on success/failure and one business asOf even when the test clock advances between owner queries; test requested MissingLockResource vs missing required references and invalid/nil/non-v4 UUID before locking. Refs: FR-079, FR-006, FR-001, FR-002, FR-003, FR-009, FR-082, FR-085; SC-001. (depends on T002, T003)
  **Issue:** [#309](https://github.com/quocthai912/Whistle-EPL/issues/309)
- [X] T005 Implement query-only `PublicReadExecutionService.read` in `backend/src/platform/public-read-execution.ts` reusing DatabaseService transactions/admission, ReadCommitted and at most three known-rollback attempts, server-owned canonical shared scopes and post-wait rediscovery; capture the authority callback's trusted asOf once and pass it immutably to owner reads (separate completion loadedAt), resetting on retry; preserve protected Http adapter; explicitly map genuinely absent requested lock resources to 404 after rediscovery, inconsistent required references to 503, and preserve existing maintenance/transaction codes. Refs: FR-079, FR-006, FR-001, FR-002, FR-003, FR-009, FR-082. (depends on T004)
  **Issue:** [#310](https://github.com/quocthai912/Whistle-EPL/issues/310)
- [X] T006 [P] Write failing strict scalar/UUID/Unicode/literal/date/sort/page/token validation and public-meta envelope/no-double-nesting/protected-response regression tests in `backend/tests/unit/phase-6-response-meta.spec.ts`, plus complete-population digest tests in `backend/tests/unit/phase-6-query-basis.spec.ts`, including valid/malformed UUID v4 normalization, minimum/maximum required source strings, escaped literal SQL/HTML payloads with no execution, integrity-before-comparison, mismatch-before-page-bound behavior and unordered-source/nested-set canonicalization without changing semantic list order. Refs: FR-015, FR-040, FR-046, FR-075, FR-076, FR-077, FR-078, FR-079; SC-007. (depends on T002, T003)
  **Issue:** [#311](https://github.com/quocthai912/Whistle-EPL/issues/311)
- [X] T007 Define allowlisted queries/meta/DTOs in `backend/src/public-queries/public-query.dto.ts` and matching `frontend/src/features/public-lookup/public-model.ts`; extend `backend/src/platform/response-envelope.interceptor.ts` with a validated public-meta marker for detail freshness/extended list metadata, retaining legacy pagination/envelope/file behavior and no double nesting. Quote C01: "Public identifiers are canonical lowercase UUID v4 strings; inputs accept case-insensitive UUID v4 and normalize to lowercase; other UUID versions are invalid. No private source identifiers are serialized." C02: "page is an integer from 1 through 20000000; pageSize is an integer from 1 through 100, default 20." C04: "Normalized name queries contain at most 200 Unicode code points and preserve accents and literal punctuation." C05: "roundNumber is an integer from 1 through 2147483647; a valid unmatched round yields Empty." C06: "Instants are ISO 8601 UTC strings ending in Z; date-only values are YYYY-MM-DD without timezone conversion." C07: "A bounded scheduled range requires scheduledFrom < scheduledBefore; each omitted bound remains open." Allow exactly the required boolean u21 in registrationCategory and exclude all homegrown fields under D121. Refs: FR-005, FR-043, FR-004, FR-015, FR-023, FR-040, FR-046, FR-075, FR-079. (depends on T006)
  **Issue:** [#312](https://github.com/quocthai912/Whistle-EPL/issues/312)
- [X] T008 Implement versioned canonical full-population/current-public-source fingerprint and error precedence in `backend/src/public-queries/public-page-basis.ts` using existing contentDigest. Quote C03: "readBasis matches ^v1\.[0-9a-f]{64}$; it is required when page > 1." Return BASIS_CHANGED code without a new arbitrary error-details shape. Exclude page/request clocks/private draft revisions; include derived time meaning/current pointer replacement and season-discovery defaultSeasonId/tie metadata; a semantic Vietnam-midnight default change resets discovery but not unrelated explicit-season lists; no token registry. Quote nested constraint: "Null interval end sorts after finite ends for an otherwise equal context." Apply all declared nested set ordering from data-model before hash/serialization, excluding internal tie keys from public rows. Refs: FR-075, FR-076, FR-077, FR-078, FR-079; SC-007. (depends on T005, T007)
  **Issue:** [#313](https://github.com/quocthai912/Whistle-EPL/issues/313)
- [X] T009 [P] Write failing snapshot allowlist, current approved disposition/interval/representative/alias/distinct-count tests in `backend/tests/unit/phase-6-registry-facts.spec.ts`, including ended-by-correction, transfer boundary, future, erroneous-only and A-club/B-name cases. Cover VALID U21 with an unassessed homegrown finding, distinguish null from false internally, reject missing or null u21 and assert the D121 allowlist. Refs: FR-033, FR-035, FR-036, FR-041, FR-042, FR-043, FR-044, FR-045, FR-046, FR-047, FR-050; SC-003. (depends on T002, T003)
  **Issue:** [#314](https://github.com/quocthai912/Whistle-EPL/issues/314)
- [X] T010 Implement batched owner facts in `backend/src/registry-registration/registry-public-facts.ts` and pure temporal/grouping logic in `backend/src/registry-registration/public-player-membership.ts`. Quote C08: "Membership intervals are [playingStart, playingEnd); null playingEnd means no recorded end." C09: "Only current approved VALID memberships qualify; CANCELLED_BEFORE_EFFECTIVITY and RECORDED_ERRONEOUS never qualify." C10: "Shirt numbers are integers 1 through 99. Confirmed u21 is a required boolean. A VALID U21 registration may have an unassessed homegrownFinding (null, distinct from false). Keep the finding internal and publish only u21 in registrationCategory." C11: "Required public names contain 1 through 200 Unicode code points and abbreviations 1 through 20, with non-whitespace content; live-master fallback is forbidden." C16: "Each player appears once per season; repeated club stints never multiply the seasonal player count." C19: "Position values reuse GK, LB, CB, RB, CDM, CM, CAM, LW, LM, RW, RM, ST and CF; nationality codes reuse the approved catalog." Quote nested constraint: "a qualifying roster entry has at least one membership." Group all included memberships before independent predicates; use start descending (future-only ascending), club UUID/registration UUID/current validated-version UUID ascending tie keys, reject conflicting overlaps and fail inconsistent required facts. Refs: FR-019, FR-033, FR-035, FR-036, FR-041, FR-042, FR-043, FR-044, FR-045, FR-046, FR-047, FR-048, FR-050, FR-053. (depends on T005, T007, T009)
  **Issue:** [#315](https://github.com/quocthai912/Whistle-EPL/issues/315)
- [X] T011 [P] Write failing public statistical adapter tests in `backend/tests/unit/phase-6-statistics-projection.spec.ts` for one verified snapshot, approved official contextual names/no live labels, current reports once, verified zero versus positively identified insufficient basis versus unavailable/corrupt source (including valid Closed/frozen basis), signed points/shared ranks and independent profile/media qualification. Refs: FR-008, FR-049, FR-051, FR-055, FR-056, FR-057, FR-058, FR-059, FR-060, FR-061, FR-062, FR-063, FR-064; SC-006, SC-011. (depends on T002, T003)
  **Issue:** [#316](https://github.com/quocthai912/Whistle-EPL/issues/316)
- [X] T012 Add `backend/src/statistics-reporting/statistics-public-read.service.ts` and query-only public-readiness classification in `backend/src/statistics-reporting/season-statistics.service.ts`; positively distinguish legitimately absent calculation prerequisites from corruption/outage under the same Season lock, then reuse one StatisticsQueryService.snapshot per ready read and batched current official descriptions without another engine. Return STATISTICS_NOT_READY only for the typed insufficient case; preserve valid Closed/frozen rules and all existing protected-read/formula behavior. Quote C12: "Counts, goals and clean sheets are nonnegative integers; points are signed decimal integer strings." C17: "A successful current statistical view has a verified source basis; legitimate insufficient basis and unavailable/corrupt sources are distinct and cannot become zero totals." Goal difference remains signed integer; positive-list no recipient at zero, all equal leaders equal, club contributions combine stints; do not emit source report/revision IDs. Refs: SC-011, FR-008, FR-049, FR-051, FR-055, FR-056, FR-057, FR-058, FR-059, FR-060, FR-061, FR-062, FR-063, FR-064. (depends on T005, T007, T010, T011)
  **Issue:** [#317](https://github.com/quocthai912/Whistle-EPL/issues/317)
- [X] T013 [P] Write failing scoped current-reference/bytes/checksum/media-pointer-race and legacy protected denial tests in `backend/tests/integration/phase-6-media.integration.spec.ts`. Cover empty approved club, wrong season, stats-only/erroneous player, replaced/deleted assets and no storage disclosure. Refs: FR-007, FR-038, FR-051, FR-052, FR-080, FR-082; SC-009. (depends on T002, T003)
  **Issue:** [#318](https://github.com/quocthai912/Whistle-EPL/issues/318)
- [X] T014 Extract shared bounded validated-byte primitive from `backend/src/media/media.service.ts`; add `backend/src/media/public-media-read.service.ts` and `backend/src/media/public-media.controller.ts` with canonical Season/owner/MediaAsset locks and post-wait scope/current-reference checks while bytes are read. Quote C13: "Media references are null or exact same-origin application URLs bound to the returned seasonId and assetId." References have positive stored width/height; null means fallback. Reuse validated file marker/no-store; legacy route remains protected. Refs: FR-007, FR-038, FR-051, FR-052, FR-080, FR-082. (depends on T005, T010, T013)
  **Issue:** [#319](https://github.com/quocthai912/Whistle-EPL/issues/319)
- [X] T015 Adapt strict URL verification in `frontend/src/shared/media/managed-media-url.ts`, `frontend/src/features/clubs/ClubLogo.tsx` and `frontend/src/features/players/PlayerPortrait.tsx`; write `frontend/tests/phase-6-media.test.tsx` covering exact legacy/public paths, season/asset equality, alternate origin/query/fragment denial, fallback and protected caller regressions. Refs: FR-007, FR-038, FR-080; SC-009. (depends on T007, T014)
  **Issue:** [#320](https://github.com/quocthai912/Whistle-EPL/issues/320)
- [X] T016 [P] Write failing URL scope/token/abort/stale-response/session-remount/not-found/changed-basis tests in `frontend/tests/phase-6-public-read.test.tsx`; anonymous GET must work while session bootstrap is unavailable, with no private-state retention. Refs: FR-002, FR-006, FR-008, FR-009, FR-014, FR-030, FR-073, FR-074, FR-077, FR-082. (depends on T002, T003)
  **Issue:** [#321](https://github.com/quocthai912/Whistle-EPL/issues/321)
- [X] T017 Implement typed `frontend/src/features/public-lookup/public-api.ts` and `frontend/src/features/public-lookup/use-public-read.ts`; reuse HttpClient, URL intent and ListPagination metadata, reset fresh traversal if token lost, clear invalid 404/409 data, retain filters/retry safely and ignore old scopes without session-ready gating; add safe STATISTICS_NOT_READY/DEPENDENCY_UNAVAILABLE/TRANSACTION_UNAVAILABLE notices in `frontend/src/shared/http/client.ts` with protected error/client regressions, without changing MasterNameConflict handling. Refs: FR-002, FR-006, FR-008, FR-009, FR-014, FR-030, FR-073, FR-074, FR-075, FR-077, FR-082. (depends on T007, T008, T016)
  **Issue:** [#322](https://github.com/quocthai912/Whistle-EPL/issues/322)
- [X] T018 Create read-only transport/service shell in `backend/src/public-queries/public-queries.controller.ts`, `backend/src/public-queries/public-queries.service.ts` and register approved ports/media in `backend/src/app.module.ts`; add public route/layout shell in `frontend/src/app/router.tsx`, `frontend/src/features/public-lookup/PublicLookupLayout.tsx` and `frontend/src/features/public-lookup/PublicLookup.module.css` outside AuthRoute. Quote C15: "Public DTOs never contain contacts, evidence, preparers, approvers, report-version IDs or private reasons." Do not publish management pages, fake data or speculative News endpoints. Refs: FR-003, FR-004, FR-005, FR-006, FR-007, FR-008, FR-010, FR-065, FR-073, FR-082. (depends on T002, T005, T008, T010, T012, T014, T015, T017)
  **Issue:** [#323](https://github.com/quocthai912/Whistle-EPL/issues/323)
- [X] T019 Wire prepared functional fixtures into `tests/e2e/phase-6-fixture.ts` after the global foundation reset and add Phase 6 discovery to `playwright.config.ts`; verify reset ordering, isolated targets/media/manifest paths and production refusal in `backend/tests/unit/phase-6-fixture-guards.spec.ts`. Preserve actual chrome/edge, trusted HTTPS, one worker, zero retries and no sensitive captures; derive browser fixture manifests after reset, never reuse stale IDs from a prior CLI run. Refs: FR-081, FR-083, FR-084; SC-008, SC-012. (depends on T003, T018)
  **Issue:** [#324](https://github.com/quocthai912/Whistle-EPL/issues/324)

**Checkpoint:** All foundation source/tests/fixtures ready; no Phase completion claim. Public-only adapters must preserve existing protected callers.

## Phase 3: User Story 1 — Discover seasons and general information (P1, MVP slice)

**Goal:** All-created season selection and BM4.1 without login. **Independent test:** none/empty/future/Closed and date ties/defaults, explicit invalid vs valid selection and safe general fields/count labels against fixture oracle. All foundation Tasks are prerequisites. Five Tasks.

- [X] T020 [P] [US1] Write failing season discovery/default/explicit-selection/general-field contracts in `backend/tests/integration/phase-6-seasons.integration.spec.ts`, including >20/>100 discovery/explicit selection outside page 1, semantic Vietnam-midnight default changes, collection insertion race, missing child source and no write/activation. Refs: FR-011, FR-012, FR-013, FR-014, FR-015, FR-016, FR-017, FR-018, FR-019, FR-020; SC-001, SC-011. (depends on T001-T019)
  **Issue:** [#325](https://github.com/quocthai912/Whistle-EPL/issues/325)
- [X] T021 [US1] Implement `backend/src/season-regulations/seasons-public-read.service.ts` using seasonCollection/relevant shared Season locks, all-created default before pagination, approved/published counts separately labelled from configured size, nullable default when none, no child-publication discovery gate or lifecycle change. Refs: FR-011, FR-012, FR-013, FR-015, FR-016, FR-017, FR-018, FR-020. (depends on T020)
  **Issue:** [#326](https://github.com/quocthai912/Whistle-EPL/issues/326)
- [X] T022 [US1] Wire season list/detail in `backend/src/public-queries/public-queries.service.ts`, `backend/src/public-queries/public-queries.controller.ts` and `backend/src/app.module.ts` with exact REST allowlists, safe 404/503 and common basis/meta. Refs: FR-004, FR-006, FR-011, FR-012, FR-013, FR-014, FR-016, FR-017, FR-020. (depends on T021)
  **Issue:** [#327](https://github.com/quocthai912/Whistle-EPL/issues/327)
- [X] T023 [US1] Add `frontend/src/features/public-lookup/SeasonSelector.tsx` and `frontend/src/features/public-lookup/SeasonOverview.tsx`, integrating approved layout and `frontend/src/app/router.tsx`; provide complete paginated discovery with its own request/basis state independent of the current lookup page, obtain an explicit out-of-page selected label through safe detail, retain explicit season/URL scope and Vietnam/calendar dates, no invalid-scope fallback or fabricated counts. Refs: FR-011, FR-012, FR-013, FR-014, FR-015, FR-016, FR-017, FR-018, FR-020, FR-081. (depends on T022)
  **Issue:** [#328](https://github.com/quocthai912/Whistle-EPL/issues/328)
- [X] T024 [P] [US1] Verify complete >20/>100-season selection and preserved out-of-page explicit choice, source/default/missing/empty/error and browser-state-independent navigation in `frontend/tests/phase-6-seasons.test.tsx`; complete T020 with real backend path and record exact outcomes in `docs/verification/phase-6/us1.md`. Refs: FR-002, FR-006, FR-008, FR-011, FR-012, FR-013, FR-014, FR-015, FR-016, FR-017, FR-018, FR-020; SC-001. (depends on T023)
  **Issue:** [#329](https://github.com/quocthai912/Whistle-EPL/issues/329)

**Checkpoint:** US1 demonstrable; it is the smallest delivery slice, not full PHASE 6 acceptance.

## Phase 4: User Story 2 — Published fixtures and official match information (P1)

**Goal:** UC15/UC21/BM4.4 selected-season lookup. **Independent test:** published full-season list/detail and conjunctive filters, null current slot/history, pending proposals/scores private, stable Match and actual official results. May use seeded season without US1 UI. Six Tasks.

- [X] T025 [P] [US2] Write failing fixture/match contracts and time-boundary/status/private-field cases in `backend/tests/integration/phase-6-matches.integration.spec.ts`; confirm no-filter full scope and current scheduled time only. Refs: FR-021, FR-022, FR-023, FR-024, FR-025, FR-026, FR-027, FR-028, FR-029, FR-030, FR-031, FR-032; SC-001. (depends on T001-T019)
  **Issue:** [#330](https://github.com/quocthai912/Whistle-EPL/issues/330)
- [X] T026 [US2] Implement `backend/src/scheduling/schedule-public-read.service.ts` for published Match/current allocation/status/previous-slot facts and `backend/src/match-results/results-public-read.service.ts` for current official pointer/approved result facts; Public Queries joins the owner ports with seasonal/schedule text, preserving Scheduling ownership of Match. Quote C14: "Invalidated current schedule time and stadium are null; previousSchedule never substitutes for a current allocation." Quote nested constraints: "Scores are nonnegative integers; actualKickoff/actualEnd in an Official Result are required source UTC instants." PublicMatch state is NOT_STARTED|POSTPONED|IN_PROGRESS|ENDED, previousSchedule absent or the typed historical approved slot. Scores remain null without current Official Result; status alone cannot imply confirmation/live score. Refs: FR-021, FR-022, FR-023, FR-024, FR-025, FR-026, FR-027, FR-028, FR-029, FR-031, FR-032. (depends on T025)
  **Issue:** [#331](https://github.com/quocthai912/Whistle-EPL/issues/331)
- [X] T027 [US2] Wire schedule/matches/list/detail expected-season recheck in `backend/src/public-queries/public-queries.service.ts`, `backend/src/public-queries/public-queries.controller.ts` and `backend/src/app.module.ts`, including deterministic round/pairing/null-last sorts and changed-basis precedence. Refs: FR-021, FR-022, FR-023, FR-024, FR-025, FR-026, FR-027, FR-028, FR-029, FR-030, FR-031, FR-032, FR-075, FR-077, FR-079. (depends on T026, T022)
  **Issue:** [#332](https://github.com/quocthai912/Whistle-EPL/issues/332)
- [X] T028 [US2] Implement approved `frontend/src/features/public-lookup/ScheduleLookup.tsx` and `frontend/src/features/public-lookup/MatchDetails.tsx`, connecting `frontend/src/app/router.tsx` for schedule/results navigation, whole Vietnam day filters, current vs historical timing, official/null score, retained filters and safe retry. Refs: FR-021, FR-022, FR-023, FR-024, FR-025, FR-026, FR-027, FR-030, FR-031, FR-032, FR-081. (depends on T027, T023)
  **Issue:** [#333](https://github.com/quocthai912/Whistle-EPL/issues/333)
- [X] T029 [P] [US2] Verify filters/null-slot/status/score/history/not-found/changed-basis presentation in `frontend/tests/phase-6-matches.test.tsx`; no last-response/current-season mixing. Refs: FR-021, FR-022, FR-023, FR-024, FR-025, FR-026, FR-027, FR-030, FR-031, FR-032, FR-074, FR-077; SC-001, SC-007. (depends on T028)
  **Issue:** [#334](https://github.com/quocthai912/Whistle-EPL/issues/334)
- [X] T030 [P] [US2] Add deterministic approved adjustment/postponement/return/current-official pointer races to `backend/tests/integration/phase-6-match-races.integration.spec.ts`; assert old-or-new complete facts and no read writes; record `docs/verification/phase-6/us2.md`. Refs: FR-018, FR-019, FR-028, FR-029, FR-031, FR-085; SC-006. (depends on T027)
  **Issue:** [#335](https://github.com/quocthai912/Whistle-EPL/issues/335)

## Phase 5: User Story 3 — Seasonal clubs and registered-player counts (P1)

**Goal:** UC23/BM4.2 clubs with distinct seasonal count. **Independent test:** approved zero-player club, frozen approved metadata/current logo and count equals independent un-narrowed club-member set, including ended/future/U21/repeated stints. Six Tasks.

- [X] T031 [P] [US3] Write failing approved snapshot/count/zero-member/discontinued-master/list-detail and no-private-field contracts in `backend/tests/integration/phase-6-clubs.integration.spec.ts`. Verify a VALID U21 player without a homegrown assessment remains in the roster and contributes once to the distinct club count. Refs: FR-033, FR-034, FR-035, FR-036, FR-037, FR-038, FR-039, FR-040; SC-001, SC-003. (depends on T001-T019)
  **Issue:** [#336](https://github.com/quocthai912/Whistle-EPL/issues/336)
- [X] T032 [US3] Implement club list/detail composition in `backend/src/registry-registration/registry-public-read.service.ts` from owner facts, distinct included member sets and eligible current media, literal approved seasonal names and deterministic sorting; no raw snapshot spread/proposed squad count. Refs: FR-033, FR-034, FR-035, FR-036, FR-037, FR-038, FR-039, FR-040. (depends on T031)
  **Issue:** [#337](https://github.com/quocthai912/Whistle-EPL/issues/337)
- [X] T033 [US3] Wire scoped clubs/query/DTO/basis in `backend/src/public-queries/public-queries.service.ts`, `backend/src/public-queries/public-queries.controller.ts` and `backend/src/app.module.ts`; qualify source before counts/paging/errors. Refs: FR-004, FR-006, FR-033, FR-034, FR-035, FR-036, FR-037, FR-038, FR-039, FR-040, FR-075. (depends on T032, T027)
  **Issue:** [#338](https://github.com/quocthai912/Whistle-EPL/issues/338)
- [X] T034 [US3] Implement approved `frontend/src/features/public-lookup/ClubLookup.tsx` and `frontend/src/features/public-lookup/ClubDetails.tsx`, wire `frontend/src/app/router.tsx`, seasonal-count label and selected-season un-narrowed player link, logo/fallback and safe states. Refs: FR-033, FR-034, FR-035, FR-037, FR-038, FR-039, FR-040, FR-081. (depends on T033, T028)
  **Issue:** [#339](https://github.com/quocthai912/Whistle-EPL/issues/339)
- [X] T035 [P] [US3] Verify safe club fields/count semantics, literal queries, Empty/error, pagination and scoped player link intent in `frontend/tests/phase-6-clubs.test.tsx`; until US4 route lands test link contract, not fake player data. Refs: FR-034, FR-035, FR-036, FR-037, FR-038, FR-039, FR-040, FR-075, FR-077; SC-001, SC-003. (depends on T034)
  **Issue:** [#340](https://github.com/quocthai912/Whistle-EPL/issues/340)
- [X] T036 [P] [US3] Verify approval/correction/registration/count coherence and image replacement under canonical locks in `backend/tests/integration/phase-6-club-races.integration.spec.ts`; capture exact source-vs-master and independent count outcomes in `docs/verification/phase-6/us3.md`. Refs: FR-018, FR-019, FR-033, FR-035, FR-036, FR-037, FR-038, FR-085; SC-003, SC-006. (depends on T033)
  **Issue:** [#341](https://github.com/quocthai912/Whistle-EPL/issues/341)

## Phase 6: User Story 4 — Players across memberships and approved names (P1)

**Goal:** UC23/BM4.3 one player-season row with explainable contextual membership/name/stats. **Independent test:** A-club/B-name match once, representative at transfer T, corrected ended/future/repeated membership, exact seasonal goals/contributions, excluded erroneous profile/media. Six Tasks.

- [X] T037 [P] [US4] Write failing player list/detail/independent alias+club/representative/calendar/qualification/seasonal stats contracts in `backend/tests/integration/phase-6-players.integration.spec.ts`, extending independent fixtures for >20 players and distinct insufficient basis/source failure. For anonymous and signed-in reads, include VALID U21 with no assessment and require exactly the confirmed u21 boolean in each category, with no homegrown result, state or evidence. Refs: FR-005, FR-041, FR-042, FR-043, FR-044, FR-045, FR-046, FR-047, FR-048, FR-049, FR-050, FR-051, FR-052, FR-053, FR-054; SC-003. (depends on T001-T019)
  **Issue:** [#342](https://github.com/quocthai912/Whistle-EPL/issues/342)
- [X] T038 [US4] Extend `backend/src/registry-registration/registry-public-read.service.ts` with player projection: all included memberships grouped before predicates/representative, matchedNameContexts, source-specific descriptors, one verified seasonal goals/contributions map, temporal basis/nextChangeAt and independent portrait qualification; no per-row queries or live fallback. Refs: FR-041, FR-042, FR-043, FR-044, FR-045, FR-046, FR-047, FR-048, FR-049, FR-050, FR-051, FR-052, FR-053, FR-054. (depends on T037, T032)
  **Issue:** [#343](https://github.com/quocthai912/Whistle-EPL/issues/343)
- [X] T039 [US4] Wire players/list/detail query/basis and public DTOs in `backend/src/public-queries/public-queries.service.ts` and `backend/src/public-queries/public-queries.controller.ts`; enforce same-season qualification independently of statistical presence. Refs: FR-004, FR-006, FR-041, FR-042, FR-044, FR-046, FR-047, FR-049, FR-051, FR-052, FR-053, FR-054, FR-075, FR-078. (depends on T038, T033)
  **Issue:** [#344](https://github.com/quocthai912/Whistle-EPL/issues/344)
- [X] T040 [US4] Implement approved `frontend/src/features/public-lookup/PlayerLookup.tsx` and `frontend/src/features/public-lookup/PlayerDetails.tsx`, wire `frontend/src/app/router.tsx`, explain differing matched names/memberships, seasonal-vs-club totals, future periods, no per-stint invention, calendar birth date and qualified portrait/fallback. Refs: FR-041, FR-043, FR-044, FR-047, FR-048, FR-049, FR-050, FR-051, FR-052, FR-054, FR-081. (depends on T039, T034)
  **Issue:** [#345](https://github.com/quocthai912/Whistle-EPL/issues/345)
- [X] T041 [P] [US4] Verify all player display/filter/temporal/alias/scope/error/basis cases in `frontend/tests/phase-6-players.test.tsx`, including count link integration and no stat-only profile navigation. Refs: FR-037, FR-039, FR-041, FR-043, FR-044, FR-047, FR-048, FR-049, FR-050, FR-051, FR-052, FR-053, FR-054, FR-077; SC-003, SC-007. (depends on T040)
  **Issue:** [#346](https://github.com/quocthai912/Whistle-EPL/issues/346)
- [X] T042 [P] [US4] Prove transfer/paired-plan/termination/erroneous/current-correction writer-vs-read and exact temporal boundaries in `backend/tests/integration/phase-6-player-races.integration.spec.ts`; compare club count/un-narrowed roster sets under same basis and capture `docs/verification/phase-6/us4.md`. Refs: FR-028, FR-035, FR-036, FR-037, FR-042, FR-044, FR-045, FR-047, FR-050, FR-051, FR-053, FR-078, FR-085; SC-003, SC-006, SC-007. (depends on T039)
  **Issue:** [#347](https://github.com/quocthai912/Whistle-EPL/issues/347)

## Phase 7: User Story 5 — Official standings and achievements (P1)

**Goal:** Shared official interpretation in public lists without new engine/history rewrite. **Independent test:** zero-results valid vs corrupt/missing basis, tied ranks/positive leaders, own goal/transfer/clean sheets, official context and stats-only access limits. Six Tasks.

- [X] T043 [P] [US5] Write public standings/positive-statistics contracts in `backend/tests/integration/phase-6-statistics.integration.spec.ts` for signed points, shared ranks/ties/zero leaders, current official sources once, safe names/media/links and typed insufficient basis versus unavailable without repair. Refs: FR-008, FR-055, FR-056, FR-057, FR-058, FR-059, FR-060, FR-061, FR-062, FR-063, FR-064; SC-001, SC-011. (depends on T001-T019)
  **Issue:** [#348](https://github.com/quocthai912/Whistle-EPL/issues/348)
- [X] T044 [US5] Compose public standings/positive achievement lists in `backend/src/public-queries/public-queries.service.ts` using the existing public stats adapter once, approved description contexts, common rank and deterministic total order, selected-season qualification and full-population basis; preserve all equal leader status and signed values; preserve common club-code presentation within tied standings. Refs: FR-055, FR-056, FR-057, FR-058, FR-059, FR-060, FR-061, FR-062, FR-063, FR-064, FR-076. (depends on T043, T039)
  **Issue:** [#349](https://github.com/quocthai912/Whistle-EPL/issues/349)
- [X] T045 [US5] Wire exact standings/player-statistics allowlisted kind/sort routes in `backend/src/public-queries/public-queries.controller.ts`, retaining safe zero/Empty/unavailable and no final-award/report evidence surface. Refs: FR-004, FR-005, FR-010, FR-055, FR-056, FR-057, FR-060, FR-061, FR-062, FR-063, FR-064, FR-079. (depends on T044)
  **Issue:** [#350](https://github.com/quocthai912/Whistle-EPL/issues/350)
- [X] T046 [US5] Implement approved `frontend/src/features/public-lookup/StandingsLookup.tsx` and `frontend/src/features/public-lookup/StatisticsLookup.tsx`, wire `frontend/src/app/router.tsx`, shared ranks/positive ties/current official contextual names and independent profile/media links with clear seasonal contribution labels. Refs: FR-049, FR-051, FR-055, FR-056, FR-057, FR-058, FR-059, FR-060, FR-061, FR-062, FR-063, FR-064, FR-081. (depends on T045, T040)
  **Issue:** [#351](https://github.com/quocthai912/Whistle-EPL/issues/351)
- [X] T047 [P] [US5] Verify verified-zero-vs-insufficient-vs-source-error/ties/ranks/official name contexts/no final award/stat-only links and changed-basis in `frontend/tests/phase-6-statistics.test.tsx`. Refs: FR-051, FR-056, FR-057, FR-058, FR-059, FR-060, FR-061, FR-062, FR-063, FR-064, FR-077; SC-001, SC-011. (depends on T046)
  **Issue:** [#352](https://github.com/quocthai912/Whistle-EPL/issues/352)
- [X] T048 [P] [US5] Prove current-result replacement/correction/pending-review/common-projection old-or-new coherence and historical attribution in `backend/tests/integration/phase-6-statistics-races.integration.spec.ts`; execute independent numeric oracles and record `docs/verification/phase-6/us5.md`. Refs: FR-028, FR-049, FR-051, FR-055, FR-058, FR-059, FR-062, FR-063, FR-064, FR-085; SC-006, SC-011. (depends on T045)
  **Issue:** [#353](https://github.com/quocthai912/Whistle-EPL/issues/353)

## Phase 8: User Story 6 — Shared Season Overview Dashboard (P2, mandatory scope)

**Goal:** Responsive selected-season overview with independent truthful blocks and full navigation. **Independent test:** exact status counters/upcoming/recent/ties, absent news capability and one failed source while other bundles survive, no old-season overwrite. Six Tasks.

- [X] T049 [P] [US6] Write failing partition/preview/tie/capability/independent-failure/query-count tests in `backend/tests/unit/phase-6-dashboard.spec.ts` against independent fixtures and verify source bundles admit separately with maximum two concurrent. Refs: FR-065, FR-066, FR-067, FR-068, FR-069, FR-070, FR-071, FR-072, FR-074; SC-010. (depends on T001-T019)
  **Issue:** [#354](https://github.com/quocthai912/Whistle-EPL/issues/354)
- [X] T050 [US6] Implement `backend/src/public-queries/dashboard-query.service.ts` with season existence precheck, independent metadata/Match/statistical reads, all-settled maximum-two orchestration, one verified statistical snapshot mapped to widgets, exact D068 counters/previews and safe unavailable news. Quote C18: "Dashboard UI states are loading, ready, empty, error or unavailable; completed responses do not claim loading." Quote nested constraint: "Upcoming/recent and standings previews have at most five rows; individual leader previews show at most five positive tied leaders and disclose remaining count/equal status/full navigation." Implement all named typed blocks/error/capability/preview metadata from data-model with no loading server result; propagate STATISTICS_NOT_READY as informational unavailable only for the typed readiness case. Preserve per-block asOf/loadedAt; no fake zero/global snapshot or News API. Refs: SC-011, FR-008, FR-009, FR-065, FR-066, FR-067, FR-068, FR-069, FR-070, FR-071, FR-072, FR-074. (depends on T049, T021, T026, T038, T044)
  **Issue:** [#355](https://github.com/quocthai912/Whistle-EPL/issues/355)
- [X] T051 [US6] Wire dashboard endpoint/DI in `backend/src/public-queries/public-queries.controller.ts` and `backend/src/app.module.ts`, preserving safe per-block errors, typed STATISTICS_NOT_READY unavailable blocks distinct from source Error/news capability, and top-level invalid/missing-season behavior. Refs: SC-011, FR-008, FR-004, FR-006, FR-065, FR-066, FR-067, FR-068, FR-069, FR-070, FR-071, FR-072. (depends on T050, T045)
  **Issue:** [#356](https://github.com/quocthai912/Whistle-EPL/issues/356)
- [X] T052 [US6] Implement approved `frontend/src/features/public-lookup/SeasonDashboard.tsx`, integrate `frontend/src/features/public-lookup/SeasonOverview.tsx` and scoped `frontend/src/features/public-lookup/PublicLookup.module.css`; use independent state/retry metadata, prescribed section/mobile order, five-preview/full navigation/tie disclosure, profile list links and honest news capability. Refs: FR-065, FR-066, FR-067, FR-068, FR-069, FR-070, FR-071, FR-072, FR-073, FR-074, FR-081. (depends on T051, T046)
  **Issue:** [#357](https://github.com/quocthai912/Whistle-EPL/issues/357)
- [X] T053 [P] [US6] Verify loading/ready/empty/error/unavailable, failed-neighbor preservation, exact counters/previews/ties, retry/season change/session remount, insufficient-vs-source-error-vs-news-capability and safe navigation in `frontend/tests/phase-6-dashboard.test.tsx`. Refs: FR-009, FR-065, FR-066, FR-067, FR-068, FR-069, FR-070, FR-071, FR-072, FR-073, FR-074; SC-010. (depends on T052)
  **Issue:** [#358](https://github.com/quocthai912/Whistle-EPL/issues/358)
- [X] T054 [P] [US6] Test real PostgreSQL bundle failure isolation, trusted freshness and one-stat-snapshot query budget in `backend/tests/integration/phase-6-dashboard.integration.spec.ts`; record separate aggregation cost and source-stage outcomes including insufficient-basis vs corrupt-source vs news-capability absence in `docs/verification/phase-6/us6.md`. Refs: FR-009, FR-062, FR-065, FR-066, FR-067, FR-068, FR-069, FR-070, FR-071, FR-072, FR-085; SC-010, SC-011, SC-014. (depends on T051)
  **Issue:** [#359](https://github.com/quocthai912/Whistle-EPL/issues/359)

## Phase 9: Polish and Cross-Cutting Verification

Purpose: complete all required security, reproducibility, browser/load/regression and evidence work. These are delivery Tasks, not current results. Runner construction may start once its listed prerequisites pass; execution gates wait for all affected story checkpoints. Fifteen Tasks.

- [X] T055 [P] Implement/run U01-U12 direct HTTP security/projection/no-side-effect matrix in `backend/tests/integration/phase-6-security.integration.spec.ts`, including anonymous/signed-in equality, protected 401/403, public unqualified 404, nested/error/count/search/media privacy and method/query denial; retain sanitized requestId/outcomes. Refs: FR-001, FR-002, FR-003, FR-004, FR-005, FR-006, FR-007, FR-010, FR-051, FR-052, FR-080, FR-082, FR-084, FR-085; SC-001, SC-002. (depends on T051)
  **Issue:** [#360](https://github.com/quocthai912/Whistle-EPL/issues/360)
- [X] T056 [P] Complete real database traversal/race tests in `backend/tests/integration/phase-6-basis-races.integration.spec.ts`: >20 exact set/order, outside-page change and discovery midnight-default/explicit-season independence, equal-value source-pointer replacement, private-only nonchange, time boundary vs unchanged tick, shrink-to-zero mismatch before bounds, qualification/source failure before comparison. Refs: FR-044, FR-053, FR-075, FR-076, FR-077, FR-078, FR-079, FR-085; SC-007. (depends on T051)
  **Issue:** [#361](https://github.com/quocthai912/Whistle-EPL/issues/361)
- [X] T057 Complete replacement/removal/cleanup/read locking and legacy media/protected caller regression in `backend/tests/integration/phase-6-media.integration.spec.ts` and `frontend/tests/phase-6-media.test.tsx`; verify actual bytes/no-store and no unqualified URL bypass. Refs: FR-007, FR-038, FR-051, FR-052, FR-080, FR-082, FR-084; SC-009. (depends on T051, T015)
  **Issue:** [#362](https://github.com/quocthai912/Whistle-EPL/issues/362)
- [X] T058 Extend fixtures/oracles to full/historical profiles in `backend/tests/fixtures/phase-6-lookup.ts`, `backend/tests/fixtures/phase-6-expected-results.ts`; implement `backend/scripts/prepare-phase6-lookup.cjs` exactly per verification CLI and test reproducibility/refusals in `backend/tests/unit/phase-6-fixtures.spec.ts`. Preserve approved D097 test-season parameters (including 30-per-club/U21 example), >=600 profiles/20 clubs/38 rounds/380 fixtures, >=10 seasons/3,800 fixtures with related data, 20 logos/300 chosen portraits, declared provenance/regulations/reset manifests. Refs: FR-007, FR-018, FR-083, FR-084, FR-086; SC-005, SC-009, SC-012. (depends on T019, T051)
  **Issue:** [#363](https://github.com/quocthai912/Whistle-EPL/issues/363)
- [X] T059 [P] Implement actual Chrome/Edge six-journey/state/viewport/navigation E2E in `tests/e2e/phase-6-lookup.spec.ts`, using post-reset `tests/e2e/phase-6-fixture.ts`; exercise designated actual publication/UC19 correction flow and public effects, not seeded terminal state as workflow proof. Include four <=30-second/<=3-action lookup tasks and separate browser timings. Refs: FR-014, FR-028, FR-037, FR-047, FR-051, FR-065, FR-071, FR-074, FR-077, FR-081, FR-084; SC-006, SC-008, SC-010, SC-013. (depends on T024, T029, T035, T041, T047, T053, T058)
  **Issue:** [#364](https://github.com/quocthai912/Whistle-EPL/issues/364)
- [X] T060 [P] Implement browser/direct U01-U12 denial and internal/public session/authority/media regressions in `tests/e2e/phase-6-security.spec.ts`, preserving safe diagnostics/no secrets and required viewport coverage. Refs: FR-002, FR-003, FR-004, FR-005, FR-006, FR-051, FR-052, FR-073, FR-080, FR-081, FR-082, FR-084; SC-002, SC-008, SC-009. (depends on T055, T057, T058)
  **Issue:** [#365](https://github.com/quocthai912/Whistle-EPL/issues/365)
- [X] T061 [P] Implement `tests/performance/phase-6-lookups.js` with explicit isolated HTTPS/manifest/campaign validation and verification.md's fixed 20-entry per-VU round-robin request manifest (repository-root-relative guarded manifest resolution), 20 total VUs cycling club/player/schedule/result/standings, 1-minute warm-up/10 measured minutes and per-group correct-and-<=2s/all-request rates >=95%; count incorrect/error/timeout as failure, preserve all interruptions and separate dashboard/media/browser-source costs. Refs: SC-001, FR-083, FR-084, FR-086; SC-004, SC-005, SC-014. (depends on T058)
  **Issue:** [#366](https://github.com/quocthai912/Whistle-EPL/issues/366)
- [X] T062 Execute applicable Phase 6 unit/frontend/PostgreSQL/race suites and exact oracle assertions; retain failing and passing outputs/source identities in `docs/verification/phase-6/automated.md`; no writes/repair/privacy regressions may remain unexplained. Refs: FR-001, FR-004, FR-005, FR-018, FR-028, FR-037, FR-044, FR-047, FR-049, FR-051, FR-055, FR-062, FR-075, FR-076, FR-077, FR-078, FR-079, FR-080, FR-082, FR-084, FR-085; SC-001, SC-002, SC-003, SC-006, SC-007, SC-010, SC-011, SC-012. (depends on T024, T029, T030, T035, T036, T041, T042, T047, T048, T053, T054, T055, T056, T057, T058)
  **Issue:** [#367](https://github.com/quocthai912/Whistle-EPL/issues/367)
- [X] T063 Execute actual Chrome/Edge at 360x800, 768x1024 and 1366x768, primary journeys/all states/keyboard/labels/alt/table overflow and four navigation tasks; retain browser versions, safe outcomes and remaining PHASE 10 five-human gate in `docs/verification/phase-6/browser.md`. Refs: FR-065, FR-071, FR-073, FR-074, FR-077, FR-081, FR-084; SC-002, SC-008, SC-010, SC-013, SC-014. (depends on T059, T060, T062)
  **Issue:** [#368](https://github.com/quocthai912/Whistle-EPL/issues/368)
- [X] T064 Verify full-season lookup, search, pagination and profile data for the local lecturer demo with 1–3 viewers, correct results and no unexpected HTTP errors. Retain the failed HQ-01 campaign and outstanding D097 verification. Refs: SC-001, FR-083, FR-084, FR-086; SC-004, SC-014. (depends on T061, T062)
  **Original reference requirement (outstanding):** Execute HQ-01 full-season per-group campaign on actual D097 reference host, no prior waiver, with `tests/performance/phase-6-lookups.js`; record safe environment/manifest/commands/all errors and dashboard/media/source-vs-browser costs in `docs/verification/phase-6/hq01.md`.
  **Issue:** [#369](https://github.com/quocthai912/Whistle-EPL/issues/369)
- [X] T065 Verify season switching and selected-season data during navigation for the local lecturer demo with 1–3 viewers, correct results and no unexpected HTTP errors. Retain the failed HQ-03 campaign and outstanding D097 verification. Refs: SC-001, FR-018, FR-083, FR-084, FR-086; SC-005, SC-012, SC-014. (depends on T064)
  **Original reference requirement (outstanding):** Execute distinct HQ-03 >=10-season/3,800-match historical campaign, same load/thresholds with correct selected-season isolation; record every group's exact result and retained failures in `docs/verification/phase-6/hq03.md`.
  **Issue:** [#370](https://github.com/quocthai912/Whistle-EPL/issues/370)
- [X] T066 Execute actual 20-logo/hundreds-portrait delivery/fallback/current-reference/privacy cases and applicable selected-profile media/backup-restore regression drills; record asset provenance, restore target isolation and rollback/race outcomes in `docs/verification/phase-6/media.md`. Preserve PHASE 10 operational cleanup/restore obligations and report absent required operator input honestly. Refs: FR-007, FR-018, FR-038, FR-051, FR-080, FR-083, FR-084, FR-086; SC-009, SC-012, SC-014. (depends on T057, T058, T062)
  **Issue:** [#371](https://github.com/quocthai912/Whistle-EPL/issues/371)
- [X] T067 Execute D097/D098 required lint/typecheck/format/unit/build and applicable PHASE 1-5 PostgreSQL/E2E/ops regressions for admission/session, shared images, registration/schedule/current official/statistical owners; record unchanged source-migration baseline where applicable, actual CI status and original HQ-02 limitation in `docs/verification/phase-6/regression.md`. Refs: FR-003, FR-010, FR-073, FR-080, FR-084, FR-085, FR-086; SC-014. (depends on T062, T063, T064, T065, T066)
  **Issue:** [#372](https://github.com/quocthai912/Whistle-EPL/issues/372)
- [X] T068 Reconcile every FR/SC/UC/BM case, all Task/Issue evidence and quickstart commands against actual run/source/fixture/environment identities in `docs/verification/phase-6/README.md` and `specs/006-phase-6-competition-lookup/quickstart.md`; retain all failures/unexecuted gates, private input handoff and reviewer findings without equating document checks/green CI/closed Issues to acceptance. Refs: FR-083, FR-084, FR-085, FR-086; SC-001, SC-002, SC-003, SC-004, SC-005, SC-006, SC-007, SC-008, SC-009, SC-010, SC-011, SC-012, SC-013, SC-014. (depends on T067)
  **Issue:** [#373](https://github.com/quocthai912/Whistle-EPL/issues/373)
- [X] T069 Present concrete PHASE 6 acceptance evidence and unresolved operational/later-Phase obligations in `docs/verification/phase-6/acceptance.md`; update `context/progress-checker.md` and `context/README.md` only according to actual Team Leader acceptance, preserving source thresholds, Q130 history, original failed measurements and PHASE 1-5/7-10 states. Refs: FR-010, FR-084, FR-086; SC-014. (depends on T068)
  **Issue:** [#374](https://github.com/quocthai912/Whistle-EPL/issues/374)

## Dependencies and Execution Order

### Gates and phase dependencies

The Specification/Plan/69-Task package is approved; linked Issue publication precedes separately instructed implementation. T002 must obtain the separate concrete layout approval before layout rendering Tasks; auditing/model/API work may proceed only within later implementation authorization. No existing approval is inferred to approve a generated mockup.

T001 -> parallel T002 layout review / T003 independent fixture preparation -> foundation T004-T019 with explicit dependencies -> story phases. A dependency written T001-T019 means every inclusive Task ID, not only endpoints. Every story also implicitly requires completion of the entire foundation. Setup/foundation are shared prerequisites, not product stories.

US1 is independently testable from declared fixtures. US2-US5 tests/owner-local modules can be developed independently after foundation. Shared `public-queries.service.ts`, controller, app.module.ts and router edits are deliberately serialized: T022 -> T027 -> T033 -> T039 -> T044 -> T045 -> T051 (API) and T023 -> T028 -> T034 -> T040 -> T046 -> T052 (UI). This is a shared-file integration dependency, not a requirement to drive another story's UI to test a source. Club count links are contract-tested before the player route lands and fully integrated in US4. US6 composes US1/US2/US4/US5 owner capabilities; PHASE 6 requires all six stories including P2 dashboard.

Polish runner Tasks may start at their prerequisites. Evidence execution waits for all relevant test/implementation Tasks; no browser/DB/load campaigns run concurrently against the same resettable environment. T064 -> T065 serializes performance target reset; integration/browser/media/restore campaigns require distinct guarded targets or sequential isolation. T068/T069 wait for all required outcomes; missing evidence remains open and cannot be marked accepted by an agent.

### Parallel examples by story

[P] only permits work with completed dependencies and no shared mutable files/target. Examples are scheduling options, not permission to launch campaigns simultaneously:

| Story | Parallel work after prerequisites |
|---|---|
| US1 | T020 contract test can be authored alongside T025/T031/T037/T043/T049 tests in distinct files; after T023, T024 can run alongside US2 owner work |
| US2 | After T028/T027, T029 frontend cases and T030 backend race cases are separate files; execute target-mutating suites serially |
| US3 | After T034/T033, T035 frontend and T036 race authoring are independent |
| US4 | After T040/T039, T041 frontend and T042 race authoring are independent |
| US5 | After T046/T045, T047 frontend and T048 race authoring are independent |
| US6 | After T052/T051, T053 frontend and T054 integration/query-budget authoring are independent |

### Implementation strategy

After approval/linked Issues, complete setup and foundation, then demonstrate US1 as smallest MVP slice. Validate its checkpoint before integrating the remaining P1 stories. Add US2-US5 with owner-local tests and serialized wiring, then mandatory US6. Complete cross-cutting campaigns/evidence and request acceptance of the concrete result. A demonstrable US1 or all checked source Tasks alone does not complete the project Phase. Do not auto-deploy/publish/merge or create operational facts as a task side effect.

## Requirement Coverage

Rows below are traceability pointers, not executed outcomes. Every FR and every buildable SC has concrete implementation or verification work. Per-Task Refs above supply reverse mapping. Approval/UI governance Tasks are also mapped to scope/security/usability/evidence requirements.

| Requirement | Task IDs |
|---|---|
| FR-001 | T004, T005, T055, T062 |
| FR-002 | T004, T005, T016, T017, T024, T055, T060 |
| FR-003 | T004, T005, T018, T055, T060, T067 |
| FR-004 | T007, T018, T022, T033, T039, T045, T051, T055, T060, T062 |
| FR-005 | T007, T018, T037, T045, T055, T060, T062 |
| FR-006 | T004, T005, T016, T017, T018, T022, T024, T033, T039, T051, T055, T060 |
| FR-007 | T013, T014, T015, T018, T055, T057, T058, T066 |
| FR-008 | T011, T012, T016, T017, T018, T024, T043, T050, T051 |
| FR-009 | T004, T005, T016, T017, T050, T053, T054 |
| FR-010 | T001, T018, T045, T055, T067, T069 |
| FR-011 | T020, T021, T022, T023, T024 |
| FR-012 | T020, T021, T022, T023, T024 |
| FR-013 | T020, T021, T022, T023, T024 |
| FR-014 | T016, T017, T020, T022, T023, T024, T059 |
| FR-015 | T006, T007, T020, T021, T023, T024 |
| FR-016 | T020, T021, T022, T023, T024 |
| FR-017 | T020, T021, T022, T023, T024 |
| FR-018 | T020, T021, T023, T024, T030, T036, T058, T062, T065, T066 |
| FR-019 | T010, T020, T030, T036 |
| FR-020 | T020, T021, T022, T023, T024 |
| FR-021 | T025, T026, T027, T028, T029 |
| FR-022 | T025, T026, T027, T028, T029 |
| FR-023 | T007, T025, T026, T027, T028, T029 |
| FR-024 | T025, T026, T027, T028, T029 |
| FR-025 | T025, T026, T027, T028, T029 |
| FR-026 | T025, T026, T027, T028, T029 |
| FR-027 | T025, T026, T027, T028, T029 |
| FR-028 | T025, T026, T027, T030, T042, T048, T059, T062 |
| FR-029 | T025, T026, T027, T030 |
| FR-030 | T016, T017, T025, T027, T028, T029 |
| FR-031 | T025, T026, T027, T028, T029, T030 |
| FR-032 | T025, T026, T027, T028, T029 |
| FR-033 | T009, T010, T031, T032, T033, T034, T036 |
| FR-034 | T031, T032, T033, T034, T035 |
| FR-035 | T009, T010, T031, T032, T033, T034, T035, T036, T042 |
| FR-036 | T009, T010, T031, T032, T033, T035, T036, T042 |
| FR-037 | T031, T032, T033, T034, T035, T036, T041, T042, T059, T062 |
| FR-038 | T013, T014, T015, T031, T032, T033, T034, T035, T036, T057, T066 |
| FR-039 | T031, T032, T033, T034, T035, T041 |
| FR-040 | T006, T007, T031, T032, T033, T034, T035 |
| FR-041 | T009, T010, T037, T038, T039, T040, T041 |
| FR-042 | T009, T010, T037, T038, T039, T042 |
| FR-043 | T007, T009, T010, T037, T038, T040, T041 |
| FR-044 | T009, T010, T037, T038, T039, T040, T041, T042, T056, T062 |
| FR-045 | T009, T010, T037, T038, T042 |
| FR-046 | T006, T007, T009, T010, T037, T038, T039 |
| FR-047 | T009, T010, T037, T038, T039, T040, T041, T042, T059, T062 |
| FR-048 | T010, T037, T038, T040, T041 |
| FR-049 | T011, T012, T037, T038, T039, T040, T041, T046, T048, T062 |
| FR-050 | T009, T010, T037, T038, T040, T041, T042 |
| FR-051 | T011, T012, T013, T014, T037, T038, T039, T040, T041, T042, T046, T047, T048, T055, T057, T059, T060, T062, T066 |
| FR-052 | T013, T014, T037, T038, T039, T040, T041, T055, T057, T060 |
| FR-053 | T010, T037, T038, T039, T041, T042, T056 |
| FR-054 | T037, T038, T039, T040, T041 |
| FR-055 | T011, T012, T043, T044, T045, T046, T048, T062 |
| FR-056 | T011, T012, T043, T044, T045, T046, T047 |
| FR-057 | T011, T012, T043, T044, T045, T046, T047 |
| FR-058 | T011, T012, T043, T044, T046, T047, T048 |
| FR-059 | T011, T012, T043, T044, T046, T047, T048 |
| FR-060 | T011, T012, T043, T044, T045, T046, T047 |
| FR-061 | T011, T012, T043, T044, T045, T046, T047 |
| FR-062 | T011, T012, T043, T044, T045, T046, T047, T048, T054, T062 |
| FR-063 | T011, T012, T043, T044, T045, T046, T047, T048 |
| FR-064 | T011, T012, T043, T044, T045, T046, T047, T048 |
| FR-065 | T002, T018, T049, T050, T051, T052, T053, T054, T059, T063 |
| FR-066 | T049, T050, T051, T052, T053, T054 |
| FR-067 | T049, T050, T051, T052, T053, T054 |
| FR-068 | T049, T050, T051, T052, T053, T054 |
| FR-069 | T049, T050, T051, T052, T053, T054 |
| FR-070 | T049, T050, T051, T052, T053, T054 |
| FR-071 | T049, T050, T051, T052, T053, T054, T059, T063 |
| FR-072 | T049, T050, T051, T052, T053, T054 |
| FR-073 | T002, T016, T017, T018, T052, T053, T060, T063, T067 |
| FR-074 | T016, T017, T029, T049, T050, T052, T053, T059, T063 |
| FR-075 | T006, T007, T008, T017, T027, T033, T035, T039, T056, T062 |
| FR-076 | T006, T008, T044, T056, T062 |
| FR-077 | T006, T008, T016, T017, T027, T029, T035, T041, T047, T056, T059, T062, T063 |
| FR-078 | T006, T008, T039, T042, T056, T062 |
| FR-079 | T004, T005, T006, T007, T008, T027, T045, T056, T062 |
| FR-080 | T013, T014, T015, T055, T057, T060, T062, T066, T067 |
| FR-081 | T002, T019, T023, T028, T034, T040, T046, T052, T059, T060, T063 |
| FR-082 | T004, T005, T013, T014, T016, T017, T018, T055, T057, T060, T062 |
| FR-083 | T001, T003, T019, T058, T061, T064, T065, T066, T068 |
| FR-084 | T001, T003, T019, T055, T057, T058, T059, T060, T061, T062, T063, T064, T065, T066, T067, T068, T069 |
| FR-085 | T003, T004, T030, T036, T042, T048, T054, T055, T056, T062, T067, T068 |
| FR-086 | T001, T058, T061, T064, T065, T066, T067, T068, T069 |
| SC-001 | T004, T020, T024, T025, T029, T031, T035, T043, T047, T055, T061, T062, T064, T065, T068 |
| SC-002 | T055, T060, T062, T063, T068 |
| SC-003 | T003, T009, T031, T035, T036, T037, T041, T042, T062, T068 |
| SC-004 | T061, T064, T068 |
| SC-005 | T058, T061, T065, T068 |
| SC-006 | T011, T030, T036, T042, T048, T059, T062, T068 |
| SC-007 | T006, T008, T029, T041, T042, T056, T062, T068 |
| SC-008 | T019, T059, T060, T063, T068 |
| SC-009 | T013, T015, T057, T058, T060, T066, T068 |
| SC-010 | T049, T053, T054, T059, T062, T063, T068 |
| SC-011 | T011, T012, T020, T043, T047, T048, T050, T051, T054, T062, T068 |
| SC-012 | T003, T019, T058, T062, T065, T066, T068 |
| SC-013 | T059, T063, T068 |
| SC-014 | T001, T054, T061, T063, T064, T065, T066, T067, T068, T069 |

**Approved totals:** 69 Tasks; setup 3, foundation 16, US1 5, US2 6, US3 6, US4 6, US5 6, US6 6, cross-cutting 15. 69/69 approved Tasks are complete and published; GitHub verified 69 CLOSED / 0 OPEN. T064 and T065 count for the approved local demo only. T069 records presentation of evidence. The Team Leader accepted the local demo only on 2026-12-26. Original qualification remains open.

## Phase 10: Convergence

Proposed follow-up work from the 2026-12-25 local verification. These items await approval and Issue mapping. The approved 69-Task baseline and project PHASE 10 obligations are unchanged. Resolve the failed performance criteria before PHASE 6 acceptance.

- [ ] T070 Diagnose the [HQ-01 failures](../../docs/verification/phase-6/hq01.md), restore timely correct public reads under 20 concurrent users while preserving protected access, readBasis validation and locking, and verify the fix through T064 on D097 per SC-004, FR-086 (partial)
- [ ] T071 After T070, address any remaining [HQ-03 failures](../../docs/verification/phase-6/hq03.md) while preserving selected-season isolation and verify the fix through T065 on D097 per SC-005, FR-018, FR-086 (partial)

## Phase 11: Convergence

Requested and verified locally on 2026-12-26 after the acceptance review. Issue mapping remains pending. The 69-Task baseline and the limited local demo acceptance remain unchanged.

- [x] T072 Verify the A → B → A player example through the public HTTP interface in `backend/tests/integration/phase-6-players.integration.spec.ts`. With 2, 3 and 1 goals in successive stints, filter by A and assert a single player with 6 seasonal goals and combined contributions of 3 for A and 3 for B without duplicating the returning stint. Record the result alongside the [existing 2/1/1 evidence](../../docs/verification/phase-6/us4.md) per US4/AC6, FR-049, FR-050 and SC-003 (partial)
