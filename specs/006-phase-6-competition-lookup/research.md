# PHASE 6 implementation-design research

**Date**: 2026-12-16 (Asia/Bangkok). **Status**: Draft technical research; document authoring only, no new business approval or source implementation.

## Pre-research Constitution Check

The author checked all five principles before dispatching focused research. Outcome: PASS for the authorized draft-document workflow; this does not approve the generated artifacts or implementation.

| Principle | Pre-research evidence / constraint |
|---|---|
| I Sources/Traceability | [spec.md](spec.md), approved Context through Q130/D120, glossary and readiness retain original UC/BM/QĐ/quality provenance and the PDF reinspection limit. |
| II Controlled SDD | The current user explicitly invoked specify/clarify/plan/tasks/analyze for document construction. Spec generation and the no-question clarification scan precede planning; all artifacts remain drafts requiring separate approval before task publication/implementation. No Issue/source/migration/commit/push authority is inferred. |
| III Ownership/Architecture | Retain D001/D079/D083/D085/D094/D097/D098 and current manifests. Research must resolve public admission/synchronization/DTO/basis/UI seams using existing modules, not invent infrastructure or a separate statistics engine. |
| IV Security/Atomicity | Anonymous read admission cannot impersonate SYSTEM or relax protected routes; source fields, media scope, private evidence, coherent read basis and no business write/repair are mandatory. |
| V Verification/Evidence | Spec FR-083-FR-086 explicitly require automated/security/browser/load/regression work. Preserve D090/D097 load/fixture/host thresholds, no inherited waiver and no executed PASS claim. |

## Research outcome

Three focused read-only research passes inspected admission/registry/media, statistics/paging/indexes and UI/fixtures/browser/load seams. Decisions below are technical elaborations of approved owners, not new business decisions. All technical unknowns required for this draft design are resolved; real host/assets/human inputs remain owning-gate execution inputs.

### R01 — Sessionless public admission with existing Read Committed guards

**Decision:** Add `backend/src/platform/public-read-execution.ts::PublicReadExecutionService`. Admit GET only; server-declared shared resources/predicates; reuse `DatabaseService.write()` as the existing transaction primitive with no executionActor, session touch, receipts, audit writes, due-rule activation or repair. Keep maintenance admission, canonical discovery/re-discovery, trusted time after locks and three total known-rollback attempts. Protected HttpBusinessExecutionAdapter remains unchanged. Do not impersonate SYSTEM/operator and do not issue SET TRANSACTION READ ONLY, which conflicts with the existing FOR SHARE locking mechanism.

**Evidence/rationale:** database.service.ts:45-73, transaction-context.ts:295-369, admission.service.ts:28-49; protected HTTP reads require live sessions. Season discovery uses shared seasonCollection plus discovered shared Seasons. Selected-season reads use shared Season and discovered shared Player/Club owners for current image references; Match detail first discovers its owning season then rechecks under locks. Registry public-basis writers actually obtain exclusive Season through season-write-context.ts:12-18, including confirmation, application approval, corrections, termination/transfer and paired plans. Visible provisional shared branches alone were not evidence of an uncovered writer.

**Alternatives:** Reusing protected read with a fake principal breaks authority; removing internal gates leaks data; RepeatableRead/new source tables or globally exclusive read locks are unnecessary on the traced topology. No isolation change/migration is selected. GET callbacks remain query-only by code-owned ports and tests; the transaction method's historical name does not authorize business writes.

### R02 — Owning seasonal projections and no live-master fallback

**Decision:** Add Season, Registry, Scheduling, Results and Statistics read ports accepting caller-owned TransactionContext and one sampled instant. Public Queries composes these ports rather than calling internal HTTP readers. Registry facts load exact accepted application/current validated membership pointers, validate approved snapshots/intervals and apply D114/D116. D119 representative and all included-name predicates are evaluated before distinct-player sorting/paging; D120 counts the same un-narrowed club population. No new persisted entity or schema migration.

**Evidence/rationale:** club-applications.service.ts:1188-1203 freezes a private-containing snapshot; player-registrations/registration-plans/corrections preserve current pointers. Ended-by-correction is not excluded just because an internal UI maps it to REVOKED. A club filter must not discard B memberships before an A-filter/B-name match. Current media pointers require separate shared owner locks.

**Alternatives:** Raw snapshot/DTO serialization leaks contacts/evidence; live Player.fullName changes history; BM1 proposed count is not confirmed membership; separate per-stint statistics duplicate the owning engine. Missing required approved facts produce DEPENDENCY_UNAVAILABLE, not another-season/master fallback.

### R03 — Stateless offset traversal fingerprint

**Decision:** Retain page/pageSize and add `readBasis` in query/meta. Format `v1.<64 lowercase hex>`, using existing `platform/content-digest.ts::contentDigest`. Hash schemaVersion, collection, explicit selected season, normalized filters/sort/pageSize, relevant CURRENT public-approved/published/official pointer basis and the complete ordered qualifying safe projection; discovery also includes derived defaultSeasonId and resulting ordered season IDs after ties. Exclude page, supplied token, requestId, asOf/loadedAt and private draft/history/account/bookkeeping data. Compare within the admitted coherent read before slicing.

**Contract:** Page 1 without token starts fresh; page >1 without token is400 INVALID_INPUT. Malformed input400, missing/non-discoverable resource404, required source failure503, valid-format changed basis409 BASIS_CHANGED whose existing code requires a fresh page-1 request with filters retained, no new arbitrary error.details object and no stale rows. Compare basis before semantic page bounds so a shrink restarts rather than misclassifies the old page. Fresh page >max(1,ceil(total/pageSize)) is400; total0/page 1 succeeds. Changed filter/sort/size resets page 1 without old token.

**Rationale:** Full population covers outside-page changes and equal-total current-official replacement. A freshness digest grants no authority: recompute qualification every request. Raw source IDs remain digest input, never public fields. Private draft saves must not invalidate public results or reveal workflow activity.

**Alternatives:** Persistent snapshots/expiry add complexity; signing gives no access protection because this is not authorization; statisticalRevision alone misses other sources; cursor pagination contradicts the existing selected shape. No new infrastructure or retained dataset is introduced.

### R04 — Trusted temporal semantics and relevant boundaries

**Decision:** Sample `context.now()` once after all waits and use it throughout a response. D119 chooses effective corrected interval, else latest begun, else earliest future; [start,end) chooses destination at transfer T. Fingerprint derived representative/temporal meaning, not raw time. Optional nextChangeAt advertises the next relevant boundary but causes no polling and never replaces recomputation. Default season additionally uses Vietnam calendar date; explicit-season requests do not invalidate daily without a semantic change.

**Evidence/rationale:** ClockService uses clock_timestamp; private bookkeeping timestamps and broad REVOKED labels cannot choose a representative. Time-only source meaning can change without any write.

**Alternatives:** Client time permits manipulation; transaction-start time is stale after waits; including timestamp in every token spuriously invalidates every page; freezing a long-lived as-of dataset adds an excluded workflow.

### R05 — One verified official interpretation with contextual descriptions

**Decision:** Call StatisticsQueryService.snapshot(context,seasonId) once per related request/bundle. Retain shared Season coverage, ProjectionIntegrityService.verify and original formulas/current official pointers. Batch only currently referenced report/appearance approved snapshots for allowlisted official descriptions; use approved application snapshots for seasonal club descriptions. Deduplicate contextual player/club/name descriptions without inventing one canonical scorer name. Keep numerical totals and combined clubContributions unchanged. Eligible profile players without statistical rows get zero goals only after verified complete statistics; required statistical failure is 503, never successful zeros. Empty profile populations need no invented statistical row.

**Evidence/rationale:** statistics-query.service.ts:29-61 currently returns internal pointer IDs/live-master names; those are not the public DTO. SeasonStatistics.inspect reconstructs current inputs and checks projection provenance. D116 statistics-only presence grants no profile/media access.

**Alternatives:** Another standings engine, read-triggered rebuild, raw internal snapshot or replacement of all official labels by D119 representative violates approved ownership/history. Do not read all confirmed historical reports as current inputs.

### R06 — Season-scoped public media while preserving protected delivery

**Decision:** Add `/api/v1/public/seasons/{seasonId}/media/{assetId}` and `media/public-media-read.service.ts`; leave `/api/v1/media/{assetId}` protected. Reuse bounded validated byte-reading and markValidatedFileResponse through a shared primitive, not an internal-session bypass. Public DTOs emit only this exact same-origin route. Discover/recheck shared Season → canonical Player/Club → mediaAsset locks, current pointer, undeleted/reference state and approved eligibility after waits. Read/checksum bounded bytes before releasing locks. Club participation qualifies even with zero players; portraits require included membership in the stated season.

**Evidence/rationale:** MediaService.readCurrent:154-224, portrait/logo exclusive owner locks and cleanup ownership linearize replace/remove. Existing ClubLogo/PlayerPortrait allow only the legacy route; update a shared strict URL validator to permit exact UUID-scoped public routes alongside legacy internal routes, retaining epoch cleanup/fallback. Registry facts must not inject MediaService, preventing circular dependencies.

**Alternatives:** Unprotecting the old endpoint changes internal authorization; storage/public/signed URLs violate D094; accepting arbitrary application URLs weakens image security; releasing owner lock before byte read races replacement. No storage/provider/profile choice is made.

### R07 — Concrete query normalization and source-bounded composition

**Decision:** Endpoint allowlists are in contracts/rest.md. Normalize name text separately from SQL escaping: NFC, trim/collapse whitespace, case-insensitive/accent-sensitive literal matching. Use Intl.Collator('vi',{sensitivity:'accent'}) for public name ordering plus stable identity ties, with actual runtime versions recorded. No client collation/locale authority. Date picker whole-HCM days convert to scheduledFrom inclusive/scheduledBefore exclusive UTC; null current slots never match time conditions. Valid unknown club/round conditions yield empty selected-season sets without querying private masters for discoverability.

**Queries/indexes:** Batch only selected-season accepted/validated/current official records and use Maps for grouping/joins. Existing season/club/player/round/report/projection indexes support source restriction. Apply independent club/name predicates before final unique-row page. No N+1 per-player query, arbitrary season-wide business maximum, JSON-name index assumption, fulltext/unaccent extension or new index migration is selected. Capture EXPLAIN/query counts/load results later; measured future index needs require explicit design evidence, not a speculative migration task.

**Alternatives:** Filtering live master names contradicts D119; SQL wildcard interpretation changes literal matching; fetching all ten seasons for one historical lookup violates isolation/cost expectations.

### R08 — Independent dashboard bundles without duplicated statistical inspection

**Decision:** Public dashboard orchestration has source bundles for season metadata, published Match/status/official-result previews and one verified statistical interpretation. Each bundle uses its own admitted coherent read and loadedAt; map statistics into standings/scorer/clean-sheet blocks once, not one inspection per widget. Limit bundle concurrency to 2 per dashboard request using ordinary promises; all-settled results preserve successful blocks on neighbor failure. No globally simultaneous page snapshot is promised. News is an explicit unavailable capability while absent; no speculative News service/API implementation or fake empty list.

**Rationale/alternatives:** One failed database transaction cannot safely continue unrelated queries after PostgreSQL abort; independent admitted bundle boundaries avoid that problem. Unlimited request fan-out or duplicate integrity scans waste the existing connection budget. A cache/new aggregate table is unmeasured overengineering. Exact visual composition still needs later approval.

### R09 — Public routes, typed state and safe reuse

**Decision:** Use `frontend/src/features/public-lookup/` and routes outside AuthRoute. Reuse HttpClient GET, theme/locale, DatePickers, strict media displays, list controls and search debounce; introduce a typed public hook instead of reusing useAdminList unchanged. It must not gate on SessionProvider.ready/bootstrapError, must clear invalidated404/409 data, preserve machine-readable BASIS_CHANGED and retain only valid same-basis previous data with truthful metadata. URL search params own season/filter/sort/page intent; keep readBasis in matching request state and reset fresh traversal if a remount lacks it. Abort/ignore old-scope responses and preserve protected epoch/private-session clearing.

**Evidence/rationale:** SessionProvider remounts on epoch; useAdminList retains stale same-path data after many errors; Pagination expects fields differently from envelope meta. BASIS_CHANGED is already recognized by HttpClient. Media public URL acceptance needs explicit adaptation/regression.

**Alternatives:** Publishing administrative pages, waiting for authentication readiness on public routes or retaining a404 profile would violate scope. New state/cache/UI frameworks are unnecessary.

### R10 — Guarded fixtures and honest load/browser proof

**Decision:** Add `backend/scripts/prepare-phase6-lookup.cjs` and Phase6 fixtures/oracles. Compose exported low-level prerequisites, not sequential destructive Phase3/4/5 top-level scripts. Provide functional, full-season and >=10-season historical profiles, deterministic codes/expected results/reset, real managed 20 logos and 300 portraits as a chosen hundreds-scale test parameter (not a source minimum or image requirement). Full-season20 clubs/38 rounds/380 matches/600 profiles; historical profile has >=10 seasons/3,800 matches with meaningful related approved records. Fixture admissions require explicit isolated target/profile, no real credentials/assets and declared provenance/regulations. Real-UC E2E must execute its correction/publication actions rather than claim fixture terminal states as workflow PASS.

**Tooling:** Add phase-6 glob to playwright.config.ts; real projects `chrome`/`edge` retain trustedHTTPS, one worker, zero retries and no secret-bearing trace/snapshot. Prepare Phase6 data after global-setup's foundation reset. Use new `tests/performance/phase-6-lookups.js`; root test:load still runs authentication.js and is not this campaign.

**Load:**20 total concurrent VUs cycle declared groups with1-minute warm-up+10 measured minutes, per-group correct-response timely rates >=95%<=2s. Separate full-seasonHQ01 and historicalHQ03; report dashboard/media cost separately. Invalid/failed/incorrect requests cannot count timely success; retain every error, interruption, actual versions and fixture identity. No D105 finite writer waveform, minimum300 sample rule or waiver is imported. API/source and browser timings remain separate.

### R11 — Required tests, source preservation and UI approval gate

**Decision:** Spec explicitly requires automated owner/query/basis/privacy/source consistency tests, PostgreSQL race/direct-access integration, real Chrome/Edge three viewports, load and targeted PHASE1-5 regressions. Use independent expected-result fixtures rather than production calculation imports. Targeted test-first for public admission/allowlists/selection/basis and source races; not universal TDD or a coverage percentage. Add no migration and prove the existing migration/source baseline unchanged by this authoring. Later implementation may extend read helpers only with protected-callers regression. UI Task must audit affected TSX/finalCSS/shared callers and obtain approval of new layouts before rendering them.

**Alternatives:** Optional-test template language cannot remove constitution/Specification-required verification. Prior internal evidence, mock football production data, bundled Chromium or automated personas cannot stand in for actual acceptance.

### R12 — Artifact routing, hooks and approval boundary

**Decision:** `.specify/feature.json` now points to `specs/006-phase-6-competition-lookup`; prior value was005. Setup helpers emit logical BRANCH006 while actual Git branch stays chore/phase-6-architecture-setup. Active templates were resolved through repository scripts. Sequential numbering follows init-options. No extensions.yml exists, hence no registered before/after hooks and no automatic branch/commit/push/implementation hook. Human artifact approval remains pending; Q130 only approved preparation, while the current explicit five-skill request authorizes drafting this package in order. No Issues or software criteria are advanced.

**Rationale/alternatives:** Feature directory is independent of Git branch. Inventing a branch convention, creating an extra worktree or overwriting unrelated artifacts is unnecessary. Existing approved Phase5 document-authoring precedent distinguishes the same generated draft flow from later approval/Issues/implementation.

## Post-design Constitution Check

Completed 2026-12-17 after data-model, REST/execution/UI contracts, plan, verification and quickstart drafting. All five principles PASS for the authorized draft-document workflow; the [Plan check](plan.md#constitution-check) records evidence per principle. No exception is requested; artifact approval and all software evidence remain pending. Pre-final drafting review also identified the existing interceptor metadata seam and error-details sanitizer: the design now explicitly plans validated public-meta support, preserves MAINTENANCE/TRANSACTION_UNAVAILABLE, and uses BASIS_CHANGED code without an incompatible details object. Representative tie keys and common club-code standings order are explicit. No business rule or source code was changed by these document refinements.

## Comprehensive review refinements - 2026-12-17

The [review record](review.md) supplements R01-R12 with nine source-backed corrections. Typed Statistics-owner public readiness precedes the one verified numeric snapshot; legitimate insufficiency, verified zero and source failure are distinct without read repair or formula changes. This deliberately extends the existing read-only SeasonStatistics contract; the baseline ProjectionIntegrityService collapses failures into DEPENDENCY_UNAVAILABLE, so catching that code alone cannot classify legitimate insufficiency. Missing direct lock resources require safe target-vs-source translation, and UUID v4 inputs are validated before the lock API.

Public season selection covers all discovery pages and retains an explicit out-of-page selected label. The discovery token covers derived midnight default/order changes without raw clocks/undisclosed code values or unrelated selected-season invalidation. T003 now prepares independent functional fixtures before targeted integration test-first work; T019 wires those facts after the browser harness reset. Driver NODE_ENV/test-target/operational-URL/clock bindings, reference 8 GiB unit, explicit runner arguments and repository-relative k6 manifest resolution are recorded in verification/quickstart. The fixed request mix and four navigation observations are reproducibility parameters under unchanged quality criteria, not a new waiver, production default or claimed executed result. No Context business decision is reopened and no source file is edited by this review.

**Subsequent package approval / Issue publication, 2026-12-17:** [Actual approval and verified Task Issue register](approval.md) record the Team Leader's later approval and 69 OPEN Issues with 249 native dependencies. Earlier draft/review-stage pending-approval statements retain their historical scope. No implementation, concrete UI-layout approval, executed software verification or acceptance is implied.
