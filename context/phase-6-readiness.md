# PHASE 6 final architecture and specification readiness report

**Review date:** 2026-12-15 (Asia/Bangkok). **Final approval date:** 2026-12-16 (Asia/Bangkok). **Stage:** COMPLETE for preparation; Q122-Q129 individually CONFIRMED as D113-D120, final independent convergence COMPLETE after corrections/recheck, and Q130 final shared understanding CONFIRMED. **Verdict:** READY_FOR_SPECIFICATION.

This document records evidence, findings, approved interview decisions and verification obligations. It is not a Specification, Plan, Tasks, implementation authorization, new policy owner or software acceptance report. Canonical rules remain in the linked English Context owners. At the preparation milestone PHASE 6 was `NOT_STARTED`. See [current progress](progress-checker.md#phase-6---competition-information-lookup).

## Executive summary

PHASE 6 scope is BM4.1-BM4.4, UC15/UC21/UC23 and DASHBOARD-01 under the existing six actors and 25 UCs. Eight substantive decisions Q122-Q129 are explicitly confirmed as D113-D120. Public discovery, membership/privacy, descriptors/search/counts, official-only historical statistics, changed-data traversal, undated fixtures and staged news now have canonical owners. No new technology, statistics engine, write workflow or future-Phase feature is selected.

The inspected PHASE 1-5 contracts provide usable sources and invariants, not ready-made anonymous endpoints. Public admission, response projection, snapshot composition, media authorization and new public screens are mandatory later extensions. No substantiated upstream correctness defect was found that requires source correction before Specification in the reviewed scope; this does not certify every upstream implementation path. Performance, browsers, security and regression remain actual future evidence obligations.

**Final preparation verdict: READY_FOR_SPECIFICATION.** Independent document convergence is complete with no remaining actionable Specification BLOCKER/MAJOR, and the Team Leader explicitly confirmed Q130-A on 2026-12-16. The interview is complete. PHASE 6 implementation stays NOT_STARTED; the Team Leader expressly requested that /speckit.specify not be run at the Q130 preparation milestone. Subsequent separately authorized drafting is linked in the addendum below.

## Reviewed baseline and evidence limits

- Checkout: `development`; initial tracked/untracked working tree clean.
- Continuation observation: checkout is now `chore/phase-6-architecture-setup`, still at the same review HEAD. No branch operation was performed by this review. The three documentation changes from the initial round were present and retained before synchronization.
- Fixed review baseline: `7c83b27c14995c40539039931a10b3d9b03b00b0`, merge PR #304, including PHASE 5 implementation at `de319582f1a23e0735c3667a8d7db8b25363fa3a` and acceptance/publication synchronization at `dd66227d45c24bf5cd0151d255afafd4c5809fce`.
- Live `git ls-remote --heads origin development main feat/phase-5-t068-t069` verified development at the review baseline and main at `8dcbbba8c16b5f3cd20071a4567d9f3210c77eac` (merge PR #305). No live feature ref was returned. The baseline is an ancestor of main; both trees equal `7f8349f80b278c9754346143f044b49d72a0adf5`. Local `main` is stale and is not the integration baseline.
- Remote-tracking development matches HEAD (ahead/behind `0/0`). No fetch, checkout, stash, reset, merge, commit, push, PR or Issue operation was performed.
- PHASE 5 [acceptance](../docs/verification/phase-5/acceptance.md#team-leader-acceptance---2026-12-15) records explicit Team Leader lecturer-demo acceptance. D105's original HQ-02 timing FAIL and operational/human/later-Phase obligations remain open. Merge/publication and human acceptance are distinct evidence; neither establishes new PHASE 6 testing.
- Earlier publication records contain historical local-until-commit wording. The Git observations above establish that the baseline already contains that metadata; those earlier notices do not establish a dirty or unpublished current checkout.
- No application tests, browser sessions, benchmarks, deployment or hosted-CI result were executed or newly verified in this audit. Existing test bodies and retained evidence were inspected only.
- Direct PDF revalidation is **UNVERIFIED**: the PDF is intentionally absent, as recorded in [sources](sources.md#pdf), with expected SHA-256 `fc5252b97031fda2a710f8ab0e560b87e73c9098cb55de4b8d7a1a9dc5dccb79`. Citations below use the approved English extraction, current refinements and their approval records; no new source conflict is inferred from the absent file.
- Three read-only discovery reviews covered public access/upstream reads, official statistics, and quality/UI. These are initial audits, not the final independent review after approved documentation changes.

## Scope, use cases and source ownership

The [Phase ledger](progress-checker.md#phase-6---competition-information-lookup) owns scope/acceptance. [Business](business.md#qđ4) owns BM4/QĐ4. No additional UC is introduced for BM4.1 or DASHBOARD-01.

| UC | Canonical name and actors | Preconditions / postconditions | Main flow, alternatives and exceptions | Acceptance basis |
|---|---|---|---|---|
| [UC15](use-cases/scheduling.md#uc15) | Look up the match schedule; Public Viewer, Scheduling Officer, Organizing Committee / Season Manager | Schedule data permitted for publication exists; display matching published schedule | Open lookup; display filters; choose season/conditions; check any nonpublic access; retrieve/display. Default scope without detailed filters; no results; load error without changing data | Published-only allocation, correct season/round/club/time, explicit postponement, no proposal or unofficial-score exposure |
| [UC21](use-cases/publication.md#uc21) | Look up match information; Public Viewer, Results Officer, Organizing Committee / Season Manager | Match data exists for requested season; display matching data without business mutation | Open lookup; request/enter conditions; retrieve; check publication/access; display. Default scope; no results; hide unconfirmed score while retaining published fixture; load error | Current Official Result only, stable Match identity, correction consistency and safe direct access |
| [UC23](use-cases/publication.md#uc23) | Look up club and player information and statistics; Public Viewer, Registration Officer, Organizing Committee / Season Manager | Seasonal club/player data exists; statistics use valid sources; display according to filters/access | Select lookup; request/enter season/filters; retrieve profiles/official sources; retrieve common statistics; check scope; display. Default scope; no data; insufficient statistical basis; query error | Approved seasonal facts, official statistics, transfer/history correctness, pagination and data visibility |
| BM4.1 / [DASHBOARD-01](use-cases/publication.md#dashboard-01---season-overview-dashboard) | General season information and shared Season Overview Dashboard within existing lookup UCs | Selected season and independently available permitted sources | D068 counters, upcoming/recent previews, postponed area, standings/leaders, profile navigation and published-news preview; independent block feedback | No fake data, no new actor/UC, no separate statistics engine; D115 owns approved pre-PHASE-8 news staging |

### Preliminary scope and traceability matrix

Classification describes work ownership, not completed verification. `Reusable` does not mean an internal HTTP DTO is safe for anonymous use.

| Requirement ID | Source | Approved decisions | Upstream dependency | Existing implementation | Gap / classification | Required decision | Verification method |
|---|---|---|---|---|---|---|---|
| BM4.1 | business.md form table; PDF p.8 | D032/D059/D068/D113 | PHASE 2 season/regulations; approved participation; published fixtures | Internal Seasons service | In scope; public season projection and truthful actual/configured count distinctions require extension | Discovery/default resolved D113 | Approved metadata/count oracle, empty season, Closed season |
| BM4.2 | business.md form table; p.8 | D032/D033/D035/D059/D100/D114/D116/D120 | PHASE 2 club/stadium; PHASE 3 accepted application/registrations | Internal masters/application snapshots/proposed count | Safe seasonal projection and actual distinct membership count need implementation | Resolved D120; no representative/contact publication | Snapshot/correction/count versus club-filter oracle; private-field denials |
| BM4.3 | business.md form table; p.9 | D032/D056/D059/D075/D083/D114/D116/D119 | PHASE 3 memberships; PHASE 5 totals/contributions | Validated snapshots/player-season statistics | Membership/grain/filter/goals/representative/name matching resolved; safe composition required | Resolved D114/D116/D119 | Past/future/transfer/erroneous/alias cases; unique rows, source descriptions and goals |
| BM4.4 | business.md form table; p.9 | D032/D062/D063/D067/D093/D109/D113/D117/D118 | PHASE 4 stable Match; PHASE 5 Official Result | Public schedule projection helper; internal HTTP readers | Public filtered adapters required; undated-time matching and changed traversal settled | No remaining time/publication policy identified | Current versus historical slot, explicit undated discovery, corrections and restart |
| QĐ4.1 | business.md QĐ4; p.9 | D003/D032/D035/D059/D113 | PHASE 2-5 scoped FKs/snapshots | Season-scoped data model | In scope; public selected-season enforcement | Default resolved D113 | Cross-season IDs, filter composition and Closed-season cases |
| QĐ4.2 | business.md QĐ4; p.9 | D032/D033/D059/D100/D114/D116/D120 | Approved BM1 plus validated registrations | Proposed count distinct from validated population | D120 seasonal distinct count; Representative remains internal | None | Counts versus un-narrowed season+club result on same basis, U21/repeated/future/Closed |
| QĐ4.3 | business.md QĐ4; p.9 | D056/D059/D075/D083/D114/D116/D119 | Registration plus official statistics | Master search plus seasonal snapshots | D119 selects approved descriptors and included-name search; no master fallback | None | Transfer-time representative, corrected/superseded names, A-filter/B-name and explained match |
| QĐ4.4 | business.md QĐ4; p.9 | D062/D063/D067/D093/D118 | PHASE 4-5 | Published projection and official source pointer | D118 selects current approved scheduled time only | None | Null current slot, former-date nonmatch, round/club discovery, official result retained |
| QĐ4.5 | business.md QĐ4; p.9 | D035/D036/D059/D083/D109 | Atomic UC18/UC19 and approved source corrections | StatisticsQueryService snapshot and integrity verifier | Reusable; safe public descriptors/DTO and coordinated reads require extension | No new statistics/locking decision | Correction concurrent reads; old-or-new complete outcome; historical attribution |
| QĐ4.6 / O04 | p.9; sources/ADR 0008 | D032/D033/D094/D113/D114/D116/D119 | PHASE 1 auth; PHASE 3 scope | Internal auth/projection helpers | Safe public metadata/membership/descriptor/media policies resolved; anonymous admission must be extended | None | Anonymous/authenticated parity; direct API/media, nested/alias/error field boundaries |
| UC15 | scheduling.md; pp.106-108 | D032/D062/D067/D093/D113/D117/D118 | PHASE 4 | readPublicSeasonSchedule helper | Public navigation/filtering/pagination extension, with approved matching/restart semantics | None | API/PostgreSQL/browser schedule sets and changed-source traversal |
| UC21 | publication.md; pp.123-126 | D032/D063/D083 | PHASE 4-5 | Internal report/statistics reads | Requires public match DTO/detail extension | None for official-only rule | Public Match and official-correction oracle; no internal report payload |
| UC23 | publication.md; pp.130-133 | D032/D033/D059/D066/D083/D113/D114/D116/D117/D119/D120 | PHASE 2/3/5 | Internal profiles/statistical interpretation | Safe public seasonal composition still unimplemented; all identified policies resolved | None identified before final independent review | Profile/statistics/transfer/name/count/filter/empty/error expected-output oracles |
| DASHBOARD-01 / D068 | publication.md; ADR 0008 Q68/Q124 | D032/D066/D067/D068/D069/D083/D115 | PHASE 2-5; actual news from PHASE 8 | Root page placeholder; reusable source services | New public screen; news sequencing resolved D115, implementation/integration unexecuted | No further news-staging choice | Exact counters/previews/ties; absent/empty/error source distinction |
| HQ-01 | quality.md; p.16 | D090/D097 | All lookup sources and selected reference host | Prior-Phase evidence is not PHASE 6 evidence | Acceptance verification required; no inherited waiver | None; no exception proposed | Each lookup group >=95% correct ordinary requests within 2 s; one full season; 20 users; 1-min warm-up + 10-min measurement |
| HQ-03 | quality.md; p.16 | D090/D097 | Historical full datasets | PHASE 6 historical campaign not executed | Acceptance verification required | None | Same load/threshold; >=10 seasons/3,800 matches, accuracy and isolation |
| TT-01 | quality.md; p.19 | D086/D097 | Shared frontend/client | Existing Chrome/Edge evidence only for prior surfaces | New public-browser evidence required | None | Actual Chrome and Edge, recorded versions |
| TT-02 | quality.md; p.19 | D068/D086 | Shared theme/components | No implemented public lookup family in router | New screen-family design and later approval required | Layout approval before later UI implementation | 360x800, 768x1024, 1366x768; reachable controls; confined table scroll |
| TT-04 | quality.md; p.19 | D024/D085/D092 | Existing normalization/transport | NFC literal ILIKE name search convention | Reuse preserved accents/case-insensitive matching; accent folding is not a source obligation | No new search technology/extension proposed | NFC/NFD-equivalent input, Vietnamese accents, literal wildcard escaping, date/score/ID preservation |
| TT-05 | quality.md; p.20 | INT-01/LS-01 | Independent core/media | No external service needed | External integration deferred; core independence in scope | None | Lookup/media failure paths without external football API |
| BM-05 | quality.md; p.23 | D032/D033/D094/D096/D114/D116/D119 | PHASE 1/3 | Safe internal authority/helpers | Approved public boundaries and source selection; no anonymous public admission yet | None; mandatory Plan extension | >=10 negative UI/API cases; review/private-field denial; direct-profile/media tests |
| TH-05 | quality.md; pp.13-14 | D035/D059/D083/D090/D097 | PHASE 2-5 historical data | Season-scoped records | In scope; multi-season fixture/verification required | None | >=10 seasons/3,800 matches; update one without altering another; HQ-03 |
| TD-01 | quality.md; p.29 | D086/D097 | Public information architecture | Shared UI, no new human observation | PHASE 6 navigation evidence contributes; final human validation PHASE 10 | Real participants before applicable acceptance, not a business question | 5 representative users x 4 tasks; >=80% within 30 s and <=3 actions; retain open human input |
| TD-04 | quality.md; p.29 | D085/D092/D113/D114/D117/D119/D120 | Query/list helpers | page/pageSize default20/max100 | Changed-basis restart, included-name search and count semantics resolved | None | Complete unchanged-basis traversal; write/time-boundary changes, restart/filter retention |
| O08 | open-decisions.md | D081/D096/D097 | Credential recipient/operator | Internal credential workflow | Operational confidential handoff remains open; not public lookup architecture | Required before applicable operational handover | Actual confidential recipient/accountable operator evidence |
| O09 | open-decisions.md | D092-D096 | PHASE 2-5 schema/contracts | Typed relationships, versions, snapshots | PHASE 6 public DTO/source integration must preserve ownership; no migration authorized | Plan elaboration | Scoped FKs, corrected snapshot mapping, response allowlists |
| O13 | open-decisions.md | D090/D097; D105 limited to PHASE 5 | Actual host/datasets/assets/users | Qualified earlier evidence | Later actual load, human, operational and authorized-asset evidence stays open | Classify by planning/acceptance; no waiver requested | Measured evidence under its original criterion |

## Upstream dependency and impact register

| Finding | Affected Phase | Requirement | Evidence | Severity | Proposed resolution | Blocks PHASE 6 Specification? | Regression impact |
|---|---|---|---|---|---|---|---|
| P6-F01 Public discovery/default scope | PHASE 2/6 | BM4.1; UC default flows | D113/Q122-A; SeasonsService.list/detail | MAJOR finding; policy RESOLVED | Implement the approved public projection later without opening internal selector | No remaining discovery/default decision | Preserve internal restrictions; empty/future/Closed season |
| P6-F02 Multi-club player row/filter scope | PHASE 3/5/6 | BM4.3/QĐ4.3 | D114/D116/D119/D120 | MAJOR finding; policy RESOLVED | Implement/verify approved grain/membership/source/name/count/totals | No remaining identified policy blocker | Transfers, future/cancelled/erroneous, nonappearing and historical contexts |
| P6-F03 D068 news before PHASE 8 source | PHASE 6/8/10 | DASHBOARD-01 | D115/Q124-A | MAJOR finding; staging policy RESOLVED | Preserve unavailable capability and full later preview verification | No remaining staging decision | No fake Empty/news; later real published-news integration |
| P6-F04 Existing HTTP reads/media require internal authority | PHASE 1-4/6 | UC15/21/23; BM-05; D094 | schedules.service.ts:433,674; seasons.service.ts:194; media.service.ts:154 | INFORMATIONAL | PHASE 6 public adapters/current-scope media branch; do not relax internal endpoints | No; expected extension | Anonymous/authenticated/direct URL; old-image denial; session recovery |
| P6-F05 Internal statistics DTO contains source IDs/current master descriptors | PHASE 3/5/6 | D032/D059/QĐ4.5 | statistics-query.service.ts:33-35,61; season-statistics.service.ts:63-67 | MAJOR if reused unchanged | PHASE 6 allowlist and approved seasonal descriptor composition; do not return raw internal snapshot | No unresolved policy; mandatory Plan/implementation obligation | Corrected historical names, hidden source/review IDs, private nested objects |
| P6-F06 Full source-integrity verification can be costly per read; shared reads may wait for result writers | PHASE 5/6 | HQ-01/HQ-03/D083 | season-statistics.service.ts:57-115,264; statistics-query.service.ts:16-31 | MAJOR acceptance risk; no measured PHASE 6 failure claimed | Plan query/payload/index measurement and reuse one coherent owner snapshot per composition; preserve fail-closed semantics | No | Read/write contention, no new cache/engine or weakened threshold |
| P6-F07 Prior documents retain historical local-only wording | PHASE 5 documentation | Baseline provenance | acceptance.md:5-11; current Git ancestor/tree proof above | MINOR | Record dated current publication reconciliation; do not infer current unpublished state from historical notices | No | No change to acceptance scope or original test identity |
| P6-F08 Public screen family absent | PHASE 6 | TT-01/02; D068/D086 | frontend/src/app/router.tsx:19 | INFORMATIONAL | Reuse primitives/theme; later affected-family TSX/CSS audit and design approval | No | Preserve PHASE 1-5 workspaces and shared-client behavior |
| P6-F09 Registration recorded in error while Official Result remains current | PHASE 3/5/6 | BM4.3/QĐ4.5/4.6/BM-05 | D116/Q125-A; correction/result-impact code | MAJOR finding; policy RESOLVED | Implement separate membership/profile/media eligibility and retained official statistics | No remaining disposition question | No silent official withdrawal, internal-review leak or broad media grant |
| P6-F10 Source changes between public list pages | PHASE 4/5/6 | TD-04/QĐ4.5 | D117/Q126-A | MAJOR finding; policy RESOLVED | Notify/restart page1 with filters retained; scoped mechanism stays Plan | No remaining traversal-policy question | Ranking/name/membership/schedule changes, total/order and refresh failure |
| P6-F11 Time filter without a current allocation | PHASE 4/6 | UC15/BM4.4/QĐ4.4 | D118/Q127-A | MAJOR finding; policy RESOLVED | Current approved scheduled-time matching only; historical context and undated discovery retained | No remaining time-filter question | Postponed/reconciled null slot, previous dates, approved rescheduling |
| P6-F12 Representative descriptors and count basis | PHASE 3/6 | BM4.2/BM4.3/QĐ4.2/4.3 | D119/Q128-A; D120/Q129-A | MAJOR finding; policy RESOLVED | Temporal representative/current approved names and distinct seasonal club count | No remaining descriptor/count question | Effective boundaries, old/new names, repeated stints, proposed versus validated counts |
| P6-F13 Protected read adapter has no anonymous viewer seam | PHASE 1/6 | D032/UC15/21/23/BM-05 | http-business-execution.ts:94-104,148-159; business-execution.ts:10-13 | MAJOR implementation obligation; not an existing public leak | Plan public GET admission/transaction scope; never impersonate SYSTEM/operator or remove internal gates | No; public policy settled, technical extension required | Sessionless safe reads, internal live-session/role enforcement, maintenance/source failure |

No substantiated upstream source-code correctness defect requiring correction before Specification was identified in these inspected paths. This is not certification of all PHASE 1-5 software. Required extensions, performance risks, unexecuted checks and open business decisions remain explicit.

## Public/internal visibility matrix

This matrix references existing policy; rows marked pending do not grant new public access.

| Resource | Field | Business state | Actor / access scope | Visibility | Source decision |
|---|---|---|---|---|---|
| Season | Competition/name, counts, dates; dashboard status | All created seasons, including empty/future/Closed | Public Viewer, including signed-in users | D032-safe metadata; child sources independently gated; D113 date-aware default | D032/D068/D113 |
| Club | Name, abbreviation, coach, home ground, distinct seasonal registered-player count | Approved seasonal participation/correction; player memberships supply the count, not a club visibility prerequisite | Public Viewer | Club metadata remains public with zero validated players; D120 count is seasonal, not proposed/current squad/quota; representative/contact fields stay internal | D032/D059/D100/D120 |
| Club application | Representative, contacts, submitted payload/review | Any version | Assigned Season Manager/Registration Officer | Internal; never nested into public club DTO | D033/D094 |
| Player | Name, full birth date, nationality, position, club/shirt/category and membership period/status | Included D114/D116 memberships; D119 approved representative and included-name search | Public Viewer | Safe seasonal data/context only; excluded/superseded/internal/other-season aliases do not qualify | D032/D059/D114/D116/D119 |
| Registration | Homegrown evidence, verification basis, notes, decision actors/reasons | Any | Corresponding assigned internal roles | Internal | D033/D057/D094 |
| Match | Round/clubs/approved time/stadium/status | Published; explicit historical old slot when postponed | Public Viewer | Public; no pending replacements or internal no-play evidence | D032/D062/D067/D109 |
| Match result | Score and supported public statistics | Current Official Result only | Public Viewer | Public; no draft/pending correction score/report payload | D032/D063/D083 |
| Internal report/correction/review | Full content, source IDs, signature/reference, review reasons | Draft, Pending, historical or official internal record | Assigned Results Officer/Season Manager as permitted | Owning internal route only | D033/D094/D096 |
| Statistics | Standings, goalscorers, clean sheets, common ranks/leaders | Verified current official basis, including zero-result rules | Public Viewer | Public projection, not internal snapshot DTO | D032/D066/D083 |
| Club logo | Current managed image | Approved seasonal club participation, even with zero validated player memberships; otherwise corresponding internal profile-read authority | Public Viewer or authorized club-profile reader | Per-request current-reference/scope checks, no-store/fallback; no extra player-roster prerequisite | D032/LOGO-01/D094 |
| Player portrait | Current managed image | Independently qualifying D114/D116 player membership; otherwise corresponding internal profile-read authority | Public Viewer or authorized player-profile reader | Per-request current-reference/scope checks, no-store/fallback; statistical presence alone does not grant image access | D032/D069/D094/D114/D116 |
| News | Current published title/body/season/publication time | Published only; distinguish absent capability, successful empty and failed source | Public Viewer | D115 staged unavailable capability; full later preview retained | D032/D077/D068/D115 |
| Audit/history | Actors, before/after values, reasons | Relevant retained history | Object-specific authority; UC04 separately redacted | Not public; Administrator is not unrestricted business authority | D033/D094 |

Allowlist every public nested object, search/filter field, pagination metadata and error. Do not expose an internal route by removing its authorization check. Media identifiers and direct URLs confer no additional right; media caching remains D094 no-store. Public GET must not repair projections, approve pending work, reserve occupancy or mutate business state.

## Read architecture and reusable contracts

- Public GET admission is an explicit Plan extension: HttpBusinessExecutionAdapter.read currently requires a live session and BusinessExecutionPrincipal has no anonymous branch. Do not impersonate SYSTEM/operator or relax protected endpoint/session gates. Preserve safe source/transaction admission and readonly business invariants for the dedicated public path.
- D001/D079 already select a modular monolith and source ownership. Season & Regulations supplies seasonal metadata; Registry & Registration supplies accepted seasonal facts; Scheduling supplies published allocations/stable Match identity; Match Results supplies current Official Result sources; Statistics & Reporting owns interpretation/projections; Public Queries composes UC21/UC23/dashboard. UC15 remains Scheduling-owned. Shared Media retains delivery authority.
- `backend/src/scheduling/schedule-projection.ts:408` provides `readPublicSeasonSchedule` and the safe Match projection. The helper is available for PHASE 6 composition; the separate existing HTTP published-schedule reader remains internal and lacks complete public filters. Preserve explicit postponed/reconciled historical-slot semantics.
- `backend/src/statistics-reporting/statistics-query.service.ts:16-31` already requires one shared seasonal lock; `snapshot` reuses the owning interpretation under admitted transaction/lock coverage. `ProjectionIntegrityService.verify` rejects incomplete/unverified sources with 503. `rebuild` is separate and must never be called by public lookup.
- D083's writer transaction already commits official pointer, full-season projections/revision and required dependent effects together. PHASE 6 must reuse that synchronization and safe current-basis interpretation. Do not invent a second statistics engine, event bus, CQRS infrastructure, external data source or cache to solve an unmeasured problem.
- Internal snapshots contain current master descriptions and report-source references; a public seasonal DTO requires D059-approved snapshot labels and D032 field filtering. Club contribution data already exists in the common achievement interpretation; do not infer per-stint figures from a season total.

  For an official statistical participant with multiple permitted recorded descriptions, retain their official source context rather than silently selecting a new single canonical scorer name. The Plan can present contextual official descriptions without adding a public roster/profile/media grant, including the D116 statistics-only case. D119's representative remains a player-season lookup view and does not overwrite official source descriptions. No additional scalar winner-precedence rule for conflicting official report names is approved or required by this assessment; if a later design insists on such a rule, return that substantive choice to review rather than use the live-master DTO.
- D117 now requires a viewer-visible notification and page-1 restart with filters retained when a relevant source basis changes. Retain D085 offset shape/default20/max100/total/deterministic order, coherent current responses and no long-lived frozen public dataset. Scoped detection/transport/lock mechanics remain Plan; statisticsRevision alone cannot cover registration/name/schedule changes. Stable pagination on unchanged data remains mandatory.
- Reuse NFC/whitespace normalization and existing case-insensitive, accent-sensitive literal search, escaping LIKE wildcards (`accounts.dto.ts:85`; `players.service.ts:200`). D092's duplicate comparisons retain accents; TT-04 does not mandate accent folding. This is an existing-convention elaboration, not approval of a new accent-insensitive feature. Apply search to approved seasonal names, not unapproved latest master names.
- D113-D120 settle every currently identified discovery, membership, descriptor/search/count, traversal and time-filter choice. Other deterministic sort keys, valid bounds, AND composition, D024 day conversion and D085 error mappings are existing-contract elaboration unless independent review exposes a substantive new choice. D117 basis detection includes relevant D119 time-boundary effects, not only writes; do not exclude ended-by-correction membership solely from a broad internal REVOKED UI label.

## Dashboard, UI scope and later-Phase boundaries

D068's audience, counter definitions, five upcoming fixtures, five recent Official Results, postponed area, first-five standings and tied-leader-safe previews, profile navigation, mobile single column, explicit refresh, successful-load time and independent block feedback are already approved. Do not re-interview or imply new layout approval. With complete valid upstream sources/regulations, zero Official Results yields approved clubs with zero totals/shared rank 1 and no positive individual leaders; a failed integrity check is an error, not zero.

| Surface | Scope and reuse | Remaining work |
|---|---|---|
| Season overview/selection | D068/BM4.1/D113/D115; shared theme/client/feedback | New public surface; approved default and news staging, later visual design |
| Schedule and Match lookup/detail | UC15/UC21; Scheduling projection and common result source | New public routes/filters/detail composition; safe published fields only |
| Seasonal club/player lists and details | UC23/BM4.2/4.3/D114/D116/D119/D120; snapshots/current media | Approved policy, new public response/screen-family implementation and later visual approval required |
| Standings and official statistical views | UC23; existing Statistics ranks/ties/leaders | Public pagination/full-view navigation and descriptive snapshot mapping |
| Shared controls/media | App ConfigProvider; AdminLists ListFeedback/Pagination; ClubLogo/PlayerPortrait; Fetch layer | Audit affected final CSS/callers and anonymous lifecycle before reuse; management-action components remain internal |
| Internal navigation | Existing AdministrationLayout and AuthRoute workspaces | Preserve responsibility-based controls; do not publish operational workspaces |

The [build-ui-ux skill](../.agents/skills/build-ui-ux/SKILL.md) was consulted for architecture constraints. Its new-layout approval gate applies before later UI implementation; this audit creates no mockup, screen implementation or implicit visual approval.

PHASE 7 retains UC22, XLSX official reports, summary confirmation and playoff/ranking-resolution workflow. Public previews do not confirm final awards. PHASE 8 retains UC24/UC25 and supplies actual published news; D115 owns approved staging and retains PHASE 8/10 integration. PHASE 9 retains data exchange; public viewing grants no bulk export. PHASE 10 retains full-system acceptance/final human usability and applicable integrated operational evidence. INT-01/LS-01 retain external-media gates and exclude Live Score.

## Performance and verification architecture

HQ-01/HQ-03 are already testable: >=95% of ordinary requests within 2 seconds; one full season and >=10 seasons/3,800 matches; 20 concurrent users; 1-minute warm-up followed by 10 measured minutes, each lookup group separately. D097 reference is 4 vCPU/8 GiB/SSD with actual software/hardware recorded; API and browser evidence remain separate. D090 includes 20 clubs/38 rounds/380 matches/>=600 Player Profiles, real managed logos for all 20 clubs and hundreds-scale portrait/fallback verification, declared regulations, expected outcomes and authorized asset provenance. Controlled fixture simulation is permitted; production dashboard facts must come from actual stored business sources.

The [D097 reference runtime](design/architecture.md#d097---pnpm-toolchain-development-quality-and-reference-operations) also requires Ubuntu Server 24.04 LTS, Docker Engine, Compose v2 and Caddy 2. No PHASE 4 or D105 PHASE 5 host/timing waiver applies. Do not lower thresholds to suit local hardware. Public dashboard aggregation, full-source integrity checks, payloads, query counts/indexes, repeated snapshots and shared-read/exclusive-write contention require measured attention. An exception, if later needed, must remain a separate explicit Team Leader decision and retain the original unmet obligation.

| Verification group | Required evidence after separately authorized implementation |
|---|---|
| Unit/contract | Field allowlists, filters/defaults, literal Vietnamese search, stable sort/ties, counters, error/empty/insufficient-basis distinctions |
| PostgreSQL integration | Same-season scoped relationships, approved snapshots/corrections, pointer/projection freshness, shared read versus UC18/UC19, rollback and source-unavailable behavior |
| Security | >=10 unauthorized UI/API cases, anonymous/signed-in parity, direct URL/media bypass, private nested/search/error/pagination fields, unofficial score/correction leakage |
| History | Transfers, repeated memberships, future/cancelled plans, discontinued masters, closed seasons, two-season identity reuse, current images with historical descriptive facts |
| Pagination | >20 records; expected complete sets, stable ordering without changes, reset/refresh on changed filters/basis; no invented cross-request frozen snapshot guarantee |
| Browser | Actual Chrome and Edge; 360x800/768x1024/1366x768; Vietnamese, keyboard/focus/labels, accessible navigation, Loading/Empty/Error/Forbidden/Not Found, fallback and retries |
| Load | Per-family one-season and >=10-season campaigns, correct-response oracle, unchanged HQ-01/HQ-03 thresholds and D097 workload; dashboard cost not concealed by fast groups |
| Regression | PHASE 1 session/permissions and internal endpoint denial, PHASE 2 references/lifecycle, PHASE 3 corrected snapshots/media, PHASE 4 changes/postponement, PHASE 5 official correction/statistical interpretation |
| Human/operational | PHASE 6 navigation evidence; final 5-user x4-task TD-01 observation, actual handover/deployment/assets in their owning gate; automated tests do not close real-human inputs |

These are verification methods and obligations, not executed PASS results.

## Upstream dependency assessment

The accepted scopes below are historical software evidence, not a fresh runtime certification. Read the source contracts with their owning acceptance limitations. No acceptance status is changed by this review.

| Upstream | Reviewed contract/source evidence | Reuse and mandatory PHASE 6 extension | Retained limits / disposition |
|---|---|---|---|
| PHASE 1 foundation | specs/001-phase-1-operational-foundation/contracts/rest.md:29-45,81-87; http-business-execution.ts:94-104,148-159; business-execution.ts:10-13; docs/verification/phase-1/acceptance.md:79-90 | Reuse session/error/role/client primitives and internal enforcement. Add explicit anonymous public GET admission and safe transaction/source scope; protected adapter currently requires a live session. Do not impersonate SYSTEM/operator or unprotect internal routes. | Operational credential handoff, deployment/operator and later datasets/measurements stay open. Public Viewer is not an assigned internal business role. No Specification blocker; mandatory Plan extension. |
| PHASE 2 seasons/catalogs | specs/002-phase-2-season-regulations/contracts/rest.md:38-59; seasons.service.ts:194,247; docs/verification/phase-2/acceptance.md:61-72 | Reuse season/master identity, lifecycle and regulations. Add D113-safe all-season metadata projection; current season selectors remain internal. Closed lookup does not reopen a season. Use approved seasonal references, not current discontinued/master status to erase history. | Real calendars/assets/runtime and PHASE 6 historical/public load evidence are not supplied by prior acceptance. No optional storage/deployment profile is selected here. |
| PHASE 3 profiles/registration | specs/003-phase-3-player-registration/data-model.md:9-20; spec.md:113,125,129-138; contracts/media.md:7; player-registrations/registration-plans/registration-corrections services; docs/verification/phase-3/acceptance.md:86-89 | Reuse current validated/accepted pointers, corrected intervals and frozen descriptors. Compose D114/D116/D119/D120 instead of exposing live-master DTOs/BM1 proposed count. Reuse controlled current-image delivery primitives while adding public membership eligibility. | Prior internal scale/portrait evidence is not PHASE 6 public acceptance. Real assets/configuration, live five-human TD-01 and later HQ-01/HQ-03/full-system gates remain open. |
| PHASE 4 Scheduling | specs/004-phase-4-scheduling/contracts/rest.md:88-90; data-model.md:39-41; research.md R02-R04; schedule-projection.ts; docs/verification/phase-4/acceptance.md | Reuse stable Match, atomic publication/current schedule pointer, historical descriptors and safe public projection. Full UC15 public filters/navigation remain PHASE 6. Apply D118 null-slot semantics and preserve D109 reconciliation provenance. | PHASE 4 demo waiver is not PHASE 6 HQ-01/HQ-03 acceptance. No Match regeneration, backdated schedule, source migration rewrite or hidden proposal publication. |
| PHASE 5 Results/Statistics | specs/005-phase-5-results-statistics/spec.md FR-036-FR-044; data-model.md:63-74,97-106,128-139; research.md R02-R06; StatisticsQueryService/ProjectionIntegrityService/SeasonStatistics; docs/verification/phase-5/acceptance.md | Reuse current Official Result pointers, common ranks/awards, locked coherent snapshot, full-season atomic correction and player/club contributions. Public adapter must filter internal IDs and choose permitted seasonal/official-source descriptions; lookup never rebuilds projections. | Accepted lecturer-demo scope only; original HQ-02 timing FAIL retained in O13. No inherited host/timing exception or fresh application/benchmark PASS. Internal Statistics DTO is not the public contract. |

Tracked executable/schema/migration paths remain identical to the review baseline. The published PHASE 5 evidence retains its 33-migration identity proof in docs/verification/phase-5/t068-t069-publication.md; this session does not rerun migrations or claim a new deployment/restore/test result. Existing snapshots/current pointers suffice as source contracts for Specification; exact public read seams and query designs remain the later Plan.

## Domain model and invariant review

The [glossary](GLOSSARY.md) owns definitions and [D095](design/architecture.md#detailed-relational-dictionary) owns the typed dictionary/ERDs. This assessment adds no competing authoritative model.

| Relationship / scenario | Required interpretation |
|---|---|
| Season versus shared Club/Player/Stadium identity | Stable identity spans seasons; each selected season retains its approved descriptive/registration/regulation facts. Discontinuation does not erase old-season lookup. |
| Player versus seasonal membership | One person can have several sequential memberships; D056 interval exclusivity and D114/D116 inclusion are distinct from workflow history. Public lookup has one player-season entry, not a new entity to write. |
| Representative versus contextual descriptors | D119 selects a lookup representative; each membership and current Official Result/statistical context retains its own approved description. Choosing a representative is not a historical correction. |
| Match versus published schedule/report | Match UUID survives adjustment/postponement/reconciliation. Current approved allocation and historical slots are separate; report creation is not publication of an Official Result. |
| Current Official Result versus report/correction history | Only current official pointers feed common statistics. Pending UC19 preserves prior official output; source eligibility review does not invent a sporting sanction or delete an appearance. |
| Stored projection versus authoritative sporting source | Statistics projections are regenerable derivatives, never manual public edits or a second engine. Integrity failure is unavailable/error, not empty/zero. |
| Historical facts versus media | Historical descriptions/registration facts remain snapshot-based; logos/portraits deliberately use current managed images with current eligibility/no-store/fallback. |
| Public Viewer versus internal actor | Anonymous and signed-in public views share the safe projection. Internal roles, season assignment and System Administrator authority do not widen that public response or implicitly grant every business read. |

## Expected-result scenarios for later verification

These are controlled fixture oracles derived from approved contracts, not real EPL data or executed tests. D090 fixture tools must preserve isolation/provenance; operational defaults are not inferred.

| Scenario | Expected outcome and owning evidence |
|---|---|
| Same player at A until instant T, B from T; approved names differ | At T choose B's snapshot as representative under D056/D119; retain A's contextual facts. A club filter still matches the player once, including an approved name match recorded at B, with explanatory name context. No superseded/master/other-season alias qualifies. |
| Player scores2 for A,3 for B, then returns to A and scores1 | Seasonal total6; combined A contribution3/B contribution3. Repeated A stints remain distinguishable but do not each receive the full A total. Count player once at A and once at B; per-club counts are not a competition-wide distinct-person sum. |
| One included confirmed future plan, no official appearance | Player remains in season lookup/count and uses earliest-future representative; future context is not current playing eligibility. With complete verified statistical sources, absent contribution means no official personal achievement; unavailable statistics do not become successful zeros. |
| Only a cancelled-before-effectivity or recorded-in-error membership | No roster/filter/count/profile/media grant from it. If a current Official Result still includes the player, retain permitted official statistical output pending UC19, omit out-of-scope profile links and use fallback; do not expose internal review status/reason. Another valid membership can independently qualify. |
| Ended-by-correction versus recorded-in-error | Apply actual D114/D116 disposition and corrected interval, not the internal REVOKED UI bucket that can represent both. Retain valid historical membership contexts and protect internal correction reasons. |
| A future/transfer boundary occurs between pages without a write | If D119 representative/order materially changes, D117 detects the relevant changed basis, informs the viewer and restarts page1 with filters retained. A database-write revision alone is insufficient. |
| UC19 moves a scorer/club between pages | One coherent old-or-new response; no silent next-page continuation on a changed basis. Unchanged-basis traversal returns the complete distinct expected set with correct total/order. |
| Club has30 distinct included players over a season, some U21/repeated stints | D120 count30, label seasonal registered players. Repeated stints do not inflate it; it is not evidence of30 simultaneously in the quota-controlled squad. Equals the season+club result total before extra narrowing filters on the same basis. |
| Empty season versus failed/incomplete source | D113 keeps the season selectable; successful no-data is Empty, incomplete/unavailable source is truthful unavailable/error. Never substitute configured club/fixture counts for actual approved/published counts. |
| Complete valid sources, approved clubs, no Official Results | Common interpretation gives zero club totals/shared rank1 and no positive scorer/clean-sheet recipient. Public lookup does not award everyone a zero-total award or hide registered nonappearing players. |
| Fixture postponed from a searched date without replacement | D118 time filter does not match the historical slot. Without time bounds, or by round/club, show the fixture with no current slot and explicitly historical previous schedule. Pending replacements remain private. |
| Reconciled released erroneous future allocation, retained Official Result | Old slot does not masquerade as a current scheduled fixture; Official Result remains searchable and D068 recent-result ordering uses actual match time. Stable Match ID/provenance survive. |
| Dashboard has380 published fixtures:100 official,270 Not started,5 Postponed,2 In progress,3 Ended unofficial | Unplayed275, with postponed5 as a subset; separate in-progress/ended-unofficial counts. No unofficial scores and no erroneous sum treating postponed as an extra disjoint group. |
| Tied leaders exceed a five-item preview | Preserve common shared ranks/awards, disclose truncation/remaining entries and link full lists; preview omission does not deny equal sporting status. No final season-summary confirmation in PHASE 6. |
| News absent versus implemented-empty/error | D115 unavailable capability while source absent; successful implemented-empty is Empty; implemented failure is Error/retry. Never fake news/zero or break successful neighboring blocks. Actual preview integration remains PHASE 8/10. |
| Master renamed/discontinued or image replaced after historical records | Descriptive facts remain season/official-source snapshots unless their owning correction approves change. Current permitted image updates/fallback apply; old media identifiers cannot bypass reference/access checks. |

Security fixtures include public representative/contact/evidence denial, unqualified player/master/media direct URLs, draft schedules and pending replacements, unofficial reports/scores, pending UC19 data, internal no-play/discrepancy evidence, private audit/history payloads, removed images, cross-season IDs and nested/search/pagination/error leakage. BM-05 requires at least10 unauthorized UI/API cases, all rejected without sensitive data. Public all-season metadata is intentionally permitted by D113; do not accidentally test internal season-assignment restrictions as public discovery policy.

## Risk register and workflow disposition

| Risk | Severity | Evidence / consequence | Required mitigation and owner gate | Blocks Specification now? |
|---|---|---|---|---|
| R01 Public adapter accidentally reuses internal DTO/session/system assumptions | MAJOR | P6-F04/F05/F13; anonymous admission absent; nested snapshots/source IDs may be private | Plan safe anonymous admission, operation-specific projection and response/direct-access tests; implement before acceptance | No unresolved policy; mandatory design/implementation obligation |
| R02 Full-source integrity reads/locks miss HQ-01/HQ-03 | MAJOR | P6-F06; whole-season verification and PHASE 5 writer contention; no PHASE 6 benchmark | Plan query/payload/index/batching analysis; preserve integrity; run actual unchanged D097 campaigns per group | No performance PASS/waiver claimed; acceptance evidence outstanding |
| R03 Changed basis or clock boundary causes duplicates/omissions | MAJOR | D117/D119; write revisions alone miss time-driven representative changes | Scoped basis/transport design and source/time-boundary pagination oracles; no frozen store selected | Approved behavior; mechanism remains Plan |
| R04 Historical labels/counts/eligibility drift from current masters or BM1 proposed list | MAJOR | D059/D114/D116/D119/D120; repeated/erroneous/future cases | Source-specific safe composition, distinct-count and official-context regression | Approved contracts; implement/verify later |
| R05 Media gate/fallback differs from current public membership | MAJOR | D094/D114/D116; internal-only delivery seam | Per-request current eligibility/reference enforcement, no-store, direct URL/fallback tests and authorized assets | Approved policy; acceptance inputs remain open |
| R06 Qualified earlier performance acceptance is mistaken for current PASS | MAJOR | PHASE 4 waiver, D105 original HQ-02 FAIL, O13 | Retain exact scopes; use PHASE 6 4vCPU/8GiB/SSD/reference runtime and unchanged load/thresholds; any future exception requires explicit separate approval | No exception proposed; not a Specification ambiguity |
| R07 Fresh PDF cross-check cannot be performed in this checkout | INFORMATIONAL evidence limitation | Original PDF intentionally absent; sources.md preserves hash/pages and approved English extraction/history | Report direct reinspection UNVERIFIED; retain source hierarchy; any actually discovered source conflict must reopen review before freezing affected requirements | No source conflict evidenced; this report relies on approved English owners/recorded refinements, not a new PDF inspection |
| R08 Real-human/runtime/assets/handover evidence remains incomplete | MAJOR at its owning acceptance/operational gate | O08/O12/O13/O14 and prior accepted-scope limits | Supply authorized fixtures/assets/runtime and actual human/operational measurements in their proper workflow; do not close by automated personas | No invented business approval dependency before Specification |
| R09 Staged news is forgotten after core dashboard acceptance | MAJOR at later integration gate | D115 retains full D068 first-version preview | PHASE 8/10 real published/empty/error/withdrawal/direct-access/navigation checks | Approved staged boundary; remains an explicit later obligation |

Risk severity is not reduced to achieve readiness. A policy-resolved MAJOR can remain a mandatory Plan/implementation/acceptance obligation without being an unresolved Specification blocker. Any new unresolved business/source conflict discovered by final review returns to grilling.

## Decision tree and interview frontiers

The initial scan found Q121/D112/ADR 0025. Three rounds explicitly confirm Q122-Q129 as D113-D120. Final review/corrections/recheck left no remaining identified unvisited business branch; the Team Leader then explicitly confirmed Q130-A. The frontier is empty and grilling is complete. Q130 is the final shared-understanding/readiness gate, not another D-series policy decision.

```text
Settled source, module, privacy, statistics, media and original quality roots
|
+-- Q122-A -> D113 public season discovery/date-aware default [CONFIRMED]
+-- Q123-A -> D114 player-season row/memberships/filter/goals [CONFIRMED]
|   +-- Q125-A -> D116 recorded-in-error public disposition [CONFIRMED]
|       +-- Q128-A -> D119 approved representative/name search [CONFIRMED]
|       +-- Q129-A -> D120 distinct seasonal club count [CONFIRMED]
+-- Q124-A -> D115 absent-news staging/later integration [CONFIRMED]
+-- Q126-A -> D117 changed-basis notification/restart [CONFIRMED]
+-- Q127-A -> D118 current-slot schedule time filter [CONFIRMED]
|
+-- Independent final business/traceability, architecture/security/regression,
|   and quality/specification-readiness reviews [COMPLETE after correction/recheck]
|   +-- No remaining actionable Specification BLOCKER/MAJOR identified
|
+-- Q130-A final Team Leader shared understanding/readiness [CONFIRMED 2026-12-16]
    +-- READY_FOR_SPECIFICATION for preparation; interview COMPLETE
    +-- /speckit.specify remains unexecuted under the explicit current instruction
```

### Exact approval register

- Round1: "Tôi đồng ý Q122-A, Q123-A và Q124-A. Hãy cập nhật tài liệu và tiếp tục vòng grilling tiếp theo."
- Round2: "Tôi đồng ý Q125-A, Q126-A và Q127-A. Hãy cập nhật tài liệu và tiếp tục vòng grilling tiếp theo."
- Round3: "Tôi đồng ý Q128-A và Q129-A. Hãy cập nhật tài liệu và tiếp tục vòng grilling tiếp theo."
- Final human gate, 2026-12-16: "Tôi đồng ý Q130-A, xác nhận shared understanding và chốt READY_FOR_SPECIFICATION cho PHASE 6. Hãy cập nhật tài liệu và hoàn tất báo cáo; chưa chạy /speckit.specify."

| Question | Approved owner | Status / evidence | Outstanding work, not reopened policy |
|---|---|---|---|
| Q122-A | [D113](use-cases/publication.md#d113---public-season-discovery-and-default-selection) | CONFIRMED 2026-12-15; Round1 | Safe public selector and date/empty oracles |
| Q123-A | [D114](use-cases/publication.md#d114---seasonal-player-lookup-membership-and-row-semantics) | CONFIRMED incl.future plans; Round1 | Safe membership/row/contribution composition |
| Q124-A | [D115](use-cases/publication.md#d115---staged-dashboard-news-availability) | CONFIRMED; Round1 | Actual news preview PHASE 8/10; no present acceptance |
| Q125-A | [D116](use-cases/publication.md#d116---public-lookup-after-a-registration-is-recorded-in-error) | CONFIRMED; Round2 | Direct profile/media denial/fallback and retained official output |
| Q126-A | [D117](use-cases/publication.md#d117---public-lookup-pagination-after-a-source-change) | CONFIRMED; Round2 | Scoped source/time-basis detection/transport design and tests |
| Q127-A | [D118](use-cases/scheduling.md#d118---schedule-time-filtering-without-a-current-slot) | CONFIRMED; Round2 | Exact D024/D085 bounds/allowlists and matching tests |
| Q128-A | [D119](use-cases/publication.md#d119---representative-seasonal-player-descriptors-and-name-search) | CONFIRMED; Round3 | Snapshot selection/alias/correction/boundary implementation and oracles |
| Q129-A | [D120](use-cases/publication.md#d120---distinct-seasonal-registered-player-count) | CONFIRMED; Round3 | Distinct same-basis count and equivalence with un-narrowed club filter |
| Q130-A | [Final approval provenance](README.md#q130---phase-6-final-shared-understanding) | CONFIRMED 2026-12-16; preparation READY_FOR_SPECIFICATION | No new Decision ID; Spec Kit execution remains separately authorized and expressly unexecuted |

## ADR register and glossary changes

| ADR | Decision IDs | Decision summary | Status | Approval evidence | Affected documents |
|---|---|---|---|---|---|
| [0008](../docs/adr/0008-public-information-and-player-birth-dates.md#phase-6-preparation-extension---q128-q129) | D113-D116/D119/D120; existing D032/D033/D068/D077 preserved | Seasonal public scope/defaults/membership/news staging/error disposition/descriptor/search/count | Individual choices accepted; Q130 final preparation confirmed | Three exact round answers plus Q130 final confirmation; per-question alternatives/consequences retained; no standalone ADR for the count metric | publication.md; business/media/results references; GLOSSARY; approval/index/ledger/readiness |
| [0023](../docs/adr/0023-shared-rest-contract.md#q126---public-lookup-pagination-after-a-source-change) | D117; D085/D096 preserved | Current coherent public traversal with explicit changed-basis restart | Accepted Q126 | Exact Round2 answer; frozen-dataset alternative and privacy/compatibility/verification rationale | publication.md; architecture/scheduling references; provenance/index |
| No new ADR for Q127 | D118 | Minor schedule-time filter elaboration | Confirmed | [Exact Q127 approval](README.md#phase-6-preparation-decisions---q125-q127); Scheduling canonical owner | scheduling.md; traceability/provenance/index |
| [0009](../docs/adr/0009-stable-identities-and-selective-business-snapshots.md), [0011](../docs/adr/0011-registration-windows-and-receipt-exceptions.md) | D035/D036/D059/D056/D075/D092 | Existing identity/snapshot/registration/text contracts | Accepted, unchanged | Historical approvals/Q98 | business.md; registration.md |
| [0013](../docs/adr/0013-match-report-and-official-result-lifecycles.md), [0014](../docs/adr/0014-shared-ranks-and-individual-awards.md) | D063-D066/D083/D104-D112 | Existing official results/statistics/correction/review/ranks | Accepted, unchanged | Q83; Q112-Q120; Q121 PHASE 5 human gate | results.md; publication.md; quality.md |
| [0001](../docs/adr/0001-modular-layered-backend.md), [0021](../docs/adr/0021-relational-identifiers-and-snapshots.md), [0022](../docs/adr/0022-targeted-locks-and-idempotent-commands.md) | D001/D079/D082/D084/D095/D096 | Existing ownership/typed sources/coordination | Accepted, unchanged | Historical individual approvals/Q98 | architecture.md and owning UC execution matrices |
| [0015](../docs/adr/0015-managed-club-logos-in-first-version.md), [0024](../docs/adr/0024-react-frontend-tooling-and-ui.md), [0025](../docs/adr/0025-required-ci-and-protected-branches.md) | LOGO-01/D069/D086/D094/D098 | Existing current media, UI/tooling and CI governance | Accepted, unchanged | Individual approvals; Q98 where applicable; D098 separately approved | media.md; architecture.md |

No new ADR file was created. Existing records retain historical approval scope; current owner documents hold rules. Glossary adds five resolved business concepts: Seasonal player membership, Player-season lookup entry, Registration recorded in error, Representative seasonal player information and Seasonal registered-player count. None introduces API/SQL/lock details or a new authoritative entity.

## Independent review and convergence

Final reviews assessed the synchronized D113-D120 package, changed owners/glossary/provenance/ADRs and relevant baseline contracts/evidence. Prior round-fidelity results were not inherited as final PASS. An initial business reviewer ended without a verdict after a workspace-credit tool error; that attempt is not counted as completed. A replacement independent reviewer explicitly reread and completed business/domain/traceability coverage after the corrections. The quality and replacement business passes were performed by the same non-author reviewer in separate review turns; architecture/security/regression was completed by another independent reviewer. No claim of three distinct final reviewers is made.

| Review | Coverage | Current result |
|---|---|---|
| Business/domain/traceability | BM4.1-BM4.4, UC15/21/23, QĐ4, approved-answer fidelity, actor/alternative/exception flows, domain terms, source hierarchy and exclusions | PASS for document readiness; replacement quality_ui_audit independently completed coverage; no remaining actionable BLOCKER/MAJOR/MINOR |
| Architecture/security/privacy/regression | Module/read admission/transaction/source ownership, official/historical consistency, field/media/direct-access boundaries, migrations/upstream contracts and later-Phase compatibility | PASS for document readiness; official_stats_audit corrected/rechecked both MINOR findings and reported no remaining actionable findings |
| Specification-readiness/quality/UI | Testability, exact HQ/TT/BM/TH/TD contracts, screen inventory/approval stage, evidence limits, open-input disposition, Phase preservation and no premature readiness | PASS for document readiness; quality_ui_audit completed original and correction re-review; no actionable findings |

| Final-review finding | Severity | Resolution | Recheck evidence |
|---|---|---|---|
| P6-R01 Club/logo matrix could imply validated player membership was required for approved-club visibility | MINOR | Club metadata/logo now explicitly qualify by approved seasonal participation even with zero validated players; portrait is a separate membership-scoped row | Both architecture reviewer and replacement business reviewer confirmed the correction |
| P6-R02 Blank line separated P6-F13 from the Impact Register table | MINOR | Removed the gap, retaining F13 within the same table | Both reviewers confirmed the table correction |
| P6-R03 Official statistical participant can have multiple permitted recorded names | INFORMATIONAL clarification | Preserve contextual official-source descriptions; no new scalar scorer-name precedence/master fallback and no new profile/media scope. D119 does not rewrite official source descriptions | Both reviewers confirmed no unresolved scalar decision is required by the present scope |

Findings retain BLOCKER/MAJOR/MINOR/INFORMATIONAL severity with evidence and disposition. Any actionable Specification BLOCKER/MAJOR must be resolved or returned to a new frontier. A final review PASS concerns document readiness only, not application tests, browsers, benchmarks or software acceptance.

## Open decisions and inputs by required stage

| Required stage | Remaining work | Disposition / owner |
|---|---|---|
| Blocking Specification | None identified in the reviewed scope | CLOSED for preparation through Q130-A; final reviews and actual human confirmation complete; newly discovered source/business conflicts must still be reviewed |
| During Planning | Public GET admission/transaction scope; safe source-specific DTOs; D117 relevant write/time-basis detection; exact allowlists/order/day/error/route contracts; query/index/payload/performance analysis; fixture/evidence and component audit strategy | Mandatory Plan elaboration under existing owners; no code or technology selection authorized now |
| Before Implementation | Separately approved Specification, reviewed Plan, approved Tasks and linked Issues; affected new-layout approval; isolated environment/authorized fixtures | Separate workflow; this interview does not grant those approvals |
| Before Acceptance | Actual public API/PostgreSQL/browser/security/load/regression and race/alias/count/media evidence; unchanged thresholds; required runtime and authorized-asset inputs | UNEXECUTED; applicable O09/O13 and selected-profile inputs remain open |
| Operational handover/deployment | Actual confidential recipient/accountable operator O08; real calendars/configuration/assets and applicable O12/O14 recovery/host/provider evidence | Retain original owner gates, not new pre-Specification business questions |
| Later Phase | PHASE 7 UC22/report/export/summary/playoff resolution; PHASE 8/10 real news preview integration under D115; PHASE 9 exchange; PHASE 10 final human/full-system evidence; original HQ-02 operational timing after D105 exception | Legitimately retained scope; no early implementation or automatic closure |

O04 public source ambiguity is now resolved by D032/D033/D113-D120 for the identified scope; its security enforcement remains actual implementation/verification work. O08/O09/O13 do not disappear merely because no new business decision is known. Direct PDF reinspection remains UNVERIFIED as stated above; an actually discovered source conflict is never treated as implicitly resolved.

## Specification readiness checklist and verdict

- [x] PHASE 6 scope is identified in the Phase ledger and this report, without a new UC for BM4.1/dashboard.
- [x] UC/BM/QĐ/quality requirements and source pages are traceable to existing owners and approved refinements; fresh PDF inspection is explicitly not claimed.
- [x] Actors/public-private fields and identified membership/media visibility semantics are approved.
- [x] PHASE 1-5 dependency contracts are statically reviewed with explicit extension/evidence limits; no full runtime certification is claimed.
- [x] Official-statistics ownership, historical attribution and retained-official-result correction behavior are approved.
- [x] Dashboard and PHASE 7-10 boundaries, including staged news, are explicit.
- [x] Search/filter/default/time/paging semantics are sufficient for Specification derivation; exact technical DTO/transport details stay Plan.
- [x] UI screen-family inventory, reuse constraints and later new-layout approval gate are identified.
- [x] HQ-01/HQ-03 workload/datasets/environment/thresholds and verification method have existing authoritative sources.
- [x] Currently identified requirement-semantic edge cases are resolved through Q122-Q129/D113-D120 and fixture oracles.
- [x] Qualifying consequential decisions have actual Team Leader approval evidence; minor filter/count elaborations do not create unnecessary standalone ADRs.
- [x] Resolved business terms and current owning Context documents are synchronized with approval provenance.
- [x] Final independent review confirms no conflicting approved rules or unresolved Specification-blocking business/source decision in the reviewed scope.
- [x] No actionable Specification BLOCKER/MAJOR remains after final review and correction recheck.
- [x] Operational inputs are classified by their actual planning/implementation/acceptance/later gates and remain open.
- [x] Team Leader explicitly confirms final shared understanding and readiness through Q130-A after review, 2026-12-16.

**Final verdict: READY_FOR_SPECIFICATION.** Q130-A explicitly completed the human gate on 2026-12-16 after final independent convergence/correction/recheck. No actionable Specification BLOCKER/MAJOR remains identified. READY_FOR_SPECIFICATION does not imply READY_FOR_PLAN, READY_FOR_IMPLEMENTATION, IMPLEMENTED or ACCEPTED. PHASE 6 implementation remains NOT_STARTED, with all original Phase ledger checkboxes unchanged. The Team Leader expressly instructed that /speckit.specify not be run now.

### Q130 - Final shared understanding and specification readiness

**Status:** CONFIRMED, Q130-A. **Approver:** Team Leader. **Date:** 2026-12-16 (Asia/Bangkok). **Actual answer:** "Tôi đồng ý Q130-A, xác nhận shared understanding và chốt READY_FOR_SPECIFICATION cho PHASE 6. Hãy cập nhật tài liệu và hoàn tất báo cáo; chưa chạy /speckit.specify." **No new Decision ID.** This final human gate is distinct from Q122-Q129's individual business approvals.

The confirmed shared understanding is: PHASE 6 specifies read-only BM4.1-BM4.4, UC15/UC21/UC23 and DASHBOARD-01 using D032/D033 and approved D113-D120; it consumes upstream official/approved sources without a duplicate statistics engine, business writes or premature PHASE 7-10 features. It includes public season discovery/defaults, seasonal membership/error privacy, source-preserving descriptors/name search/counts, current-slot time matching, explicit changed-basis restart and honest staged news. Public admission/DTOs/query mechanisms/UI layouts and actual security/browser/load/regression/operational evidence remain their separate later gates. Original thresholds and all prior accepted-scope limits remain unchanged; fresh PDF reinspection remains UNVERIFIED.

**Approval effect:** This actual answer confirms the complete synchronized understanding, closes the preparation interview and establishes READY_FOR_SPECIFICATION only. It authorizes final documentation/report synchronization and expressly leaves /speckit.specify unexecuted. Plan/Tasks/Issues, implementation, migration, commit/push and software acceptance are not authorized. No original quality threshold or operational/later-Phase obligation is waived.

## Changed files, publication state and recommended next steps

| Changed file | Reason |
|---|---|
| context/use-cases/publication.md | Canonical D113-D117/D119-D120, UC/default/dashboard/membership/descriptor/search/count/traversal references |
| context/use-cases/scheduling.md | Canonical D118 and UC15 default/traversal references |
| context/business.md | D059 cross-reference to approved lookup refinements; no master/snapshot rewrite |
| context/design/media.md | Public future/cancelled/erroneous membership eligibility cross-reference, unchanged current-reference/no-store boundary |
| context/use-cases/results.md | Explicit preserved official/statistical source authority despite excluded public registration |
| context/design/architecture.md | D085 cross-reference to public D117 behavior, not a new pagination shape or infrastructure |
| context/GLOSSARY.md | Five resolved business concepts, no implementation details |
| docs/adr/0008-public-information-and-player-birth-dates.md | Three exact round answers and final Q130 approval, coherent public-information alternatives/rationale/consequences; prior history preserved |
| docs/adr/0023-shared-rest-contract.md | Actual Q126 approval and consequential traversal trade-off |
| context/README.md; context/sources.md; context/design/README.md | Approval provenance, navigation and D113-D120 index |
| context/progress-checker.md | D113-D120 preparation links only; status/checklist/software evidence preservation |
| context/open-decisions.md | Closed preparation gate removed from unresolved work; Plan/implementation/acceptance and operational/later inputs preserved |
| context/phase-6-readiness.md | This single-context assessment, all matrices/registers/oracles/readiness/review limits |

All changes are uncommitted/unpushed documentation; HEAD remains the fixed baseline. No source/migration, new ADR file, Specification/Plan/Tasks/Issue, PR/commit/push/merge or software acceptance is produced. Prior-round artifact checks (62 then103 links, 90 preserved ledger rows and unchanged quality) retain only their own historical scope; current final checks must be recorded after execution.

**Pre-approval local artifact checks, 2026-12-15:** All 137 added/review local links and anchors passed. All 90 original Phase status/checklist rows remained identical to HEAD; quality.md was unchanged; D001-D120 were indexed once each in order; all 15 changed/new files were documentation under context/ or docs/adr/. Tracked executable/schema/migration paths and HEAD were unchanged. Impact Register continuity and the then-pending Q130/NOT_READY_FOR_SPECIFICATION state were explicitly checked; git diff --check passed. These results retain their historical scope. No application/browser/load/migration test ran, and fresh PDF inspection remains UNVERIFIED.

**Post-Q130 finalization checks, 2026-12-16:** All 150 added/review local links and anchors passed. All 90 original Phase status/checklist rows remain identical to HEAD; quality.md is unchanged; D001-D120 remain unique/in order, with no new Decision ID for Q130. Exact approval text is present in the canonical README record, this report and ADR 0008. The preparation checklist is complete, the current verdict is READY_FOR_SPECIFICATION, and closed Q130 is absent from the unresolved-work register. All 15 changed/new files are documentation; tracked executable/schema/migration paths and HEAD remain unchanged. Git diff --check passed. These are document-integrity checks only: /speckit.specify, application/browser/load/migration tests and software acceptance remain unexecuted, and fresh PDF inspection remains UNVERIFIED.

Recommended next step: retain this approved preparation package for the separately authorized Specification workflow. Under the actual Q130 instruction, /speckit.specify remains unexecuted. Required Plan/implementation/acceptance work above remains open. This final report completes the requested architecture/readiness engagement; it does not claim implemented or accepted software.


## Subsequent authorized draft authoring - 2026-12-17

This report's preparation verdict and no-Spec-execution statements record the completed Q130 milestone. Afterwards, the Team Leader explicitly invoked the five Spec Kit skills to author the detailed PHASE 6 package, then requested continuation. [Canonical request provenance](README.md#phase-6-draft-specification-package---2026-12-17) and the [draft package index](../specs/006-phase-6-competition-lookup/README.md) distinguish that later authorization. The original Q130 answer, approval scope, reviewed source evidence and dated checks above are preserved. Specification/Plan/Tasks drafts do not establish their human approval, implementation, browser/load/regression PASS or acceptance. No new rule/Decision ID, source/migration change, Issue or Git publication is created by that authoring; PHASE 6 remains NOT_STARTED with unchanged software checkboxes and quality/operational gates.

## Later package approval - 2026-12-17

After the separately authorized Specification workflow and comprehensive draft review/repair, the Team Leader explicitly approved the Specification/Plan/69 Tasks and requested their Issues. [Canonical actual reply](README.md#phase-6-package-approval-and-issue-publication---2026-12-17) and the [approval/Issue register](../specs/006-phase-6-competition-lookup/approval.md) record that later milestone. This supersedes the generated-drafts-pending-approval state, without rewriting Q130, changing business decisions/thresholds or establishing implementation, layout approval, operational inputs or software acceptance. Only document/Issue gates advanced at that milestone.
