# Feature Specification: PHASE 6 — Competition Information Lookup

The [approved local demo exception](../../context/quality.md#phase-6-lecturer-demo-exception-for-hq-01-and-hq-03) allows T064 and T065 completion for the demonstration independently of SC-004/SC-005 verification. The original requirements and reference platform remain in force for formal evidence.

**Feature Branch**: `chore/phase-6-architecture-setup`

**Created**: 2026-12-16 (Asia/Bangkok)

**Status**: APPROVED by the Team Leader on 2026-12-17 (Asia/Bangkok), after comprehensive review/repair and repeated read-only analyze. [Actual approval and Issue register](approval.md) distinguish this package approval from historical Q130 preparation readiness. See [setup evidence](../../docs/verification/phase-6/t001-t003-publication.md) for subsequent work. Software acceptance remains open.

**Input**: Build the complete detailed PHASE 6 document package through specify → clarify → plan → tasks → read-only analyze, using the Q130-confirmed Context and D113-D120.

## Overview and Scope

One project-Phase acceptance boundary covers BM4.1 Competition Information Lookup, BM4.2 Team Information Lookup, BM4.3 Player Information Lookup and BM4.4 Schedule and Results Lookup through UC15 Look up the match schedule, UC21 Look up match information and UC23 Look up club and player information and statistics. DASHBOARD-01 is the existing shared Season Overview Dashboard within these UCs; neither it nor BM4.1 introduces another UC or actor.

Public Viewers include anonymous visitors and signed-in users reading the same public information. Scheduling Officers/Results Officers/Registration Officers and Organizing Committee / Season Managers retain responsibility-based internal work. Login, season assignment or System Administrator status never expands a public view into a private business record.

Canonical owners: [BM4/QĐ4](../../context/business.md), [UC15/D118](../../context/use-cases/scheduling.md), [UC21/UC23/D032-D033/D068/D113-D117/D119-D121](../../context/use-cases/publication.md), [official results/statistics](../../context/use-cases/results.md), [registration](../../context/use-cases/registration.md), [media](../../context/design/media.md), [quality](../../context/quality.md), [glossary](../../context/GLOSSARY.md), [design navigation](../../context/design/README.md) and [Q130 readiness](../../context/phase-6-readiness.md). Source trace: BM4.1-4.4/QĐ4.1-4.6 pp.8-9; UC15 pp.106-108, UC21 pp.123-126, UC23 pp.130-133; HQ-01/HQ-03, TT-01/02/04/05, BM-05, TH-05, TD-01/04. BM-05 is a security code, distinct from form BM5.

Baseline: `7c83b27c14995c40539039931a10b3d9b03b00b0` plus approved local Context through Q130. Upstream accepted scopes are dependencies, not proof of PHASE 6 functionality. The original PDF is intentionally absent: fresh direct comparison remains UNVERIFIED; approved English extraction, source pages and explicit refinements remain traceable.

Excluded: business preparation/approval/correction writes; another statistics engine/manual sporting override; full report/lineup/event/referee evidence publication; Live Score; external football-data integration; news implementation before PHASE 8; UC22 reports/export/summary/playoff-resolution; general data exchange; historical-date search, a new as-of selector, accent folding, bulk public export or an internal work-queue dashboard. Actual first-version news preview remains a PHASE 8/10 integration obligation. Full-system/human/operational acceptance stays in its owning Phase.

## User Scenarios & Testing *(mandatory)*

The scenarios, negative cases, correctness/load/browser/media checks and relevant PHASE 1-5 regressions below are required delivery evidence, not optional examples. Valid isolated sources can independently exercise a story, but Phase acceptance includes every story and all cross-cutting requirements. Fixtures do not prove omitted upstream workflows passed.

### User Story 1 - Discover seasons and general competition information (Priority: P1)

Public Viewers select a season and read BM4.1 with truthful publication/empty-source states.

**Why this priority**: All lookup depends on one explicit seasonal context, including history/future seasons.

**Independent Test**: Compare anonymous/signed-in discovery, defaults, metadata and actual counts with approved sources across past/future/empty/Closed seasons.

**Acceptance Scenarios**:

1. **Given** created seasons of different states/data availability, **When** discovery opens, **Then** all are selectable through safe metadata across the complete paginated discovery set without private operational fields or a first-page-only selector.
2. **Given** no explicit season and seasons that have begun, **When** lookup opens, **Then** latest start not after today's Vietnam date is chosen, with stable code/identity ties.
3. **Given** only future seasons, **When** lookup opens, **Then** earliest future start is chosen; no seasons instead yields authentic Empty.
4. **Given** an explicit season, **When** a different default exists, **Then** selection is retained even when outside the first discovery page; an absent target does not fall back silently.
5. **Given** an empty season or incomplete source, **When** blocks load, **Then** successful no-data differs from unavailable/error and configured counts are not published facts.
6. **Given** a Closed season/discontinued master, **When** historical lookup opens, **Then** permitted historical facts remain without reopening or business mutation.

### User Story 2 - Find published fixtures and official match information (Priority: P1)

Viewers search schedules/matches by season, round, club and applicable scheduled time, then open permitted details.

**Why this priority**: Published fixtures must remain discoverable while drafts/unofficial scores stay protected.

**Independent Test**: Compare expected filtered fixture/detail sets through postponement/resumption, reconciliation and official correction.

**Acceptance Scenarios**:

1. **Given** published fixtures/unapproved proposals, **When** no detailed filters apply, **Then** the season's full published scope returns in stable round/pairing order and proposals are absent.
2. **Given** combined round/club/time conditions, **When** searching, **Then** they are conjunctive, home or away qualifies the club and other seasons never leak.
3. **Given** postponed/reconciled match without current slot, **When** old timing lies within a date filter, **Then** it does not match; round/club lookup without time bounds still finds explicitly historical timing.
4. **Given** a published match without an Official Result, **When** detail opens, **Then** permitted fixture/status fields appear and score is absent, not invented as 0-0.
5. **Given** pending UC19 and a current Official Result, **When** read, **Then** current official score remains and report/correction payloads stay private.
6. **Given** an approved schedule/result change, **When** freshly read, **Then** stable Match identity yields current coherent allocation/outcome, without half-old/half-new facts.
7. **Given** changed data between pages, **When** advancing, **Then** notify and restart page 1 retaining filters.
8. **Given** no matches, invalid filters, source failure or absent media, **When** read, **Then** distinct feedback/fallback preserves scope without writes or diagnostics leakage.

### User Story 3 - Inspect seasonal clubs and registered-player counts (Priority: P1)

Viewers find a participating club and read approved identity, coach, home ground and seasonal registered-player count.

**Why this priority**: BM4.2 must reflect approved sources instead of private applications/proposed squads.

**Independent Test**: Compare snapshots/counts with included memberships across zero-player, transfer, future and repeated-stint fixtures.

**Acceptance Scenarios**:

1. **Given** approved participation and a pending correction, **When** displayed, **Then** current approved seasonal fields appear and representative/contact/review fields stay internal.
2. **Given** an approved club without validated players, **When** metadata/logo load, **Then** the club remains public with successful count 0 when sources are complete.
3. **Given** repeated same-club stints, **When** counting, **Then** each person counts once, including U21/future members but excluding unvalidated/cancelled/recorded-in-error bases.
4. **Given** transfers yield more than 25 distinct seasonal members, **When** shown, **Then** label seasonal registered players, not current quota occupancy.
5. **Given** only season+club conditions on one valid basis, **When** comparing count/player total, **Then** they agree before name/other narrowing filters.
6. **Given** master renaming/discontinuation or approved seasonal correction, **When** historical details open, **Then** season facts/corrections remain contextual while current media follows its separate rule.

### User Story 4 - Find players across seasonal memberships and approved names (Priority: P1)

Viewers search players by name/club and see one entry per person with membership contexts and explicit official goal scope.

**Why this priority**: BM4.3 preserves identity, temporal registration and historical attribution through transfers/corrections.

**Independent Test**: Use differing approved names at two clubs, repeated stints, future/cancelled/erroneous cases and manual goals/count oracles.

**Acceptance Scenarios**:

1. **Given** included registration but no official appearance, **When** listed, **Then** player appears once without invented achievement or failed-source-as-zero success.
2. **Given** past/current/future memberships, **When** summarized, **Then** current effective supplies representative; otherwise latest begun, otherwise earliest future.
3. **Given** adjacent intervals at transfer instant T, **When** read at T, **Then** destination snapshot is representative under [start,end).
4. **Given** membership at A and an approved name at B in the same season, **When** filtering A/searching B name, **Then** return once with explanatory name context.
5. **Given** Vietnamese names/literal wildcard characters, **When** searched, **Then** use normalized case-insensitive/accent-sensitive literal matching, without superseded/internal/master/other-season aliases.
6. **Given** goals 2 at A, 3 at B, 1 on return to A, **When** filtered A, **Then** explicitly seasonal total 6, club A 3/B 3, and no duplicate per-stint combined total.
7. **Given** recorded-in-error registration with retained Official Result, **When** lookup/statistics run, **Then** no membership-based profile/media/count grant while permitted current statistics remain.
8. **Given** approved source correction, **When** refreshed, **Then** current approved lookup replaces superseded facts without overwriting other membership/official contexts.
9. **Given** write/time boundary changes representative/order between pages, **When** advancing, **Then** explained restart prevents mixed traversal even without a business write.

### User Story 5 - Read common official standings and achievements (Priority: P1)

Viewers read standings, goalscorers and clean sheets from common current official sources/interpretation.

**Why this priority**: Public facts must agree with recognized results and historical contributions.

**Independent Test**: Compare manual expected ranks/points/goals/clean sheets through zero-result, tie and concurrent correction cases.

**Acceptance Scenarios**:

1. **Given** draft/pending/current official reports, **When** statistics load, **Then** only current Official Results contribute and history does not double-count.
2. **Given** equal applicable criteria, **When** standings display, **Then** shared competition ranks e.g. 1, 2, 2, 4 remain; display order neither breaks ties nor confirms season-end outcomes.
3. **Given** complete valid sources without Official Results, **When** loaded, **Then** approved clubs have zero totals/shared rank 1 and no positive individual award recipient.
4. **Given** own goals/transferred scorer or goalkeeper, **When** calculated facts are read, **Then** common formulas and match-time club attribution remain without today's-club reassignment.
5. **Given** concurrent official correction, **When** returned, **Then** view is a coherent old-or-new outcome with valid dependent statistical basis.
6. **Given** corrupt/unverified/incomplete sources, **When** read, **Then** legitimate insufficient statistical basis is reported separately from corrupt/unverified source Error; neither causes read-triggered repair, an alternate engine or fabricated zeros.
7. **Given** multiple permitted official descriptions or no public membership, **When** a statistical participant appears, **Then** contextual descriptions grant no new canonical-name/profile/media right and private reviews stay hidden.

### User Story 6 - Use the shared Season Overview Dashboard (Priority: P2)

Guests/signed-in viewers navigate detailed lookup from one selected-season overview with independent block feedback.

**Why this priority**: Composition follows source lookup capabilities; dashboard remains mandatory Phase scope, not an optional acceptance extension.

**Independent Test**: With valid source fixtures and independently empty/failing blocks, compare counters/previews/links and absent-news state.

**Acceptance Scenarios**:

1. **Given** 380 fixtures: 100 official, 270 Not started, 5 Postponed, 2 In progress, 3 Ended unofficial, **When** loaded, **Then** unplayed 275 includes postponed 5 and unofficial progression groups are separate without scores.
2. **Given** upcoming/recent fixtures, **When** previews load, **Then** up to five upcoming Not started use ascending approved scheduled time, 5 recent Official Results use descending actual time, and postponed fixtures have separate context.
3. **Given** tied leaders beyond a five-entry preview, **When** truncated, **Then** remaining entries/full navigation/equal status are explicit without final award confirmation.
4. **Given** news source absent, **When** overview opens, **Then** unavailable capability rather than fake Empty/news/broken link; implemented-empty/error remain distinct.
5. **Given** one block fails/retries, **When** others succeed, **Then** successful blocks survive with truthful load times and independent feedback, not a false simultaneous snapshot.
6. **Given** opening/season change/explicit refresh, **When** loaded, **Then** only selected-season real sources appear; old-selection responses cannot overwrite them and continuous polling is not implied.
7. **Given** mobile/desktop and optional internal rights, **When** navigating, **Then** public content is identical, mobile uses approved single-column order, internal links follow existing authority.

### Edge Cases

- **EC01** No/empty/future/Closed seasons; discovery beyond one page and explicit selection outside page 1; equal starts; explicit missing target; Vietnam midnight.
- **EC02** Valid unmatched conjunction versus unsupported/malformed filter, malformed resource identifier, wrong-season identifier, reversed time bounds, excessive/out-of-range page.
- **EC03** Postponed/reconciled null slot, historical slot in range, pending replacement, approved return/stable Match identity.
- **EC04** Ended unofficial, pending UC19, official replacement, integrity failure and no read repair.
- **EC05** Person across clubs/seasons; repeated/adjacent/future/ended memberships; cancelled/recorded-in-error versus ended-by-correction.
- **EC06** Differing approved descriptors, misleading capturedAt; NFC/NFD, accents/punctuation/wildcards, excluded aliases.
- **EC07** Statistics-only participant without profile/media grant; another qualifying membership and direct target scope.
- **EC08** Shared ranks, zero-positive leaders, truncation, own goals, match-time goalkeeper attribution.
- **EC09** Write/time-basis changes, more-than-20 records, independent dashboard ages and selection races.
- **EC10** Replaced/removed/unavailable image, old reference denial, approved club with zero players and protected storage.
- **EC11** News absent/empty/error/published/withdrawn/draft; actual news integration remains later.
- **EC12** Timeout/error, nested/search/count/pagination/error leakage and internal gate regressions.

## Requirements *(mandatory)*

### Functional Requirements

#### Public boundary and safe reads

- **FR-001**: Lookup MUST read permitted competition information without changing business state, approving work, reserving allocations or repairing sources.
- **FR-002**: Anonymous and signed-in Public Viewers MUST receive the same public projection without requiring an internal role or login.
- **FR-003**: Existing internal session, role, season and object authority MUST remain enforced; public viewing MUST NOT widen internal rights.
- **FR-004**: The system MUST enforce public fields on the server, including nested values, search/filter results, counts, pagination and errors; UI hiding alone is insufficient.
- **FR-005**: Representative/contact details, homegrown determinations, assessment states, training/homegrown evidence, review/workflow actors/reasons, drafts, unofficial results and private audit/history MUST remain outside public outputs.
- **FR-006**: Direct references to absent/non-discoverable resources MUST produce safe not-found behavior without revealing protected records or silently switching scope.
- **FR-007**: Core lookup and managed media MUST operate independently of external football/media APIs and MUST NOT introduce Live Score or mock production football facts.
- **FR-008**: Successful Empty, legitimate insufficient statistical basis, unavailable capability, source Error, forbidden internal access and missing resource MUST remain distinct through safe response signaling and product feedback where applicable; insufficient basis cannot be inferred from every source failure.
- **FR-009**: Each successful result or independently refreshed block MUST have truthful freshness context; separate blocks MUST NOT claim one simultaneous page-wide snapshot.
- **FR-010**: PHASE 6 MUST preserve stated exclusions/PHASE 7-10 ownership, with no bulk public export or new business write workflow.

#### Season discovery and BM4.1

- **FR-011**: All created seasons, including empty, future and Closed, MUST be discoverable and selectable across the complete paginated safe metadata set; participation/schedule approval is not a discovery prerequisite.
- **FR-012**: General information MUST include competition/season name, state/dates and permitted club/round/match counts; actual approved/published counts MUST be distinguishable from labelled configured competition size.
- **FR-013**: Without explicit selection, choose latest season start not after today's Vietnam date; if all are future, choose earliest start; equal dates use ascending code then stable identity.
- **FR-014**: Explicit valid season selection MUST take precedence and remain consistent through links/filters/navigation; invalid explicit targets MUST NOT fall back silently.
- **FR-015**: Exact times MUST use approved Vietnam input/display consistently; birth dates/date-only values MUST retain calendar meaning without device-zone conversion.
- **FR-016**: Season existence and child-source availability MUST be separate; created seasons MUST NOT disappear because a child collection is empty/unavailable.
- **FR-017**: No seasons MUST yield Empty; existing empty seasons MUST remain selectable without fabricated participating clubs, published rounds/fixtures, scores or failed-source-as-zero statistics.
- **FR-018**: Closed seasons and historical references to discontinued masters MUST remain readable within scope without reopening, restoring rights or changing history.
- **FR-019**: Lookup references MUST retain stable person/club/Match identity through approved changes while descriptive historical facts retain approved context.
- **FR-020**: Season discovery MUST have deterministic ordering/stable ties; selection/default ordering MUST NOT change lifecycle.

#### UC15/UC21 and BM4.4

- **FR-021**: Schedule/match lookup MUST expose only published round/pairing/current approved time/stadium/status and permitted contextual club descriptions/current media, retaining Match identity.
- **FR-022**: Supported season/round/club/time conditions MUST be conjunctive; either home or away qualifies a club; filters MUST NOT pull another season's records.
- **FR-023**: Time matching MUST use current approved scheduled time; date-only conditions mean whole Vietnam days with clear inclusive start/exclusive end, rejecting invalid ranges.
- **FR-024**: Without detailed filters, schedule lookup MUST cover full selected-season published scope in stable round/pairing order, not silently select only upcoming/current round.
- **FR-025**: Fixtures without a current slot MUST NOT match a schedule time filter; without time bounds/by round/club they MUST remain discoverable with former timing labelled historical.
- **FR-026**: Scores MUST come only from current Official Results; absent official scores MUST NOT become 0-0, and unconfirmed/pending-correction scores MUST remain private.
- **FR-027**: Public match detail MUST stay within approved published/official fields; report existence MUST NOT publish full appearances/events/referee evidence, correction reasons or private report references.
- **FR-028**: Approved schedule/result changes MUST appear in fresh coherent reads under stable Match identity without mixed pre/post-change facts inside a returned view.
- **FR-029**: Unapproved schedule adjustment/postponement/return/correction proposals MUST NOT change public current facts or establish public business effects.
- **FR-030**: No-match/query-error feedback MUST remain distinct, retain selected filters and allow appropriate retry without business mutation.
- **FR-031**: Historical fixture descriptions/approved venue MUST use seasonal/schedule sources; current permitted logos/fallback MUST NOT rewrite descriptive history.
- **FR-032**: Published status MUST distinguish Not started, Postponed, In progress and Ended without implying live scores or confirmation from time/status alone.

#### UC23 clubs and BM4.2

- **FR-033**: Clubs MUST use approved seasonal participation/current approved correction rather than draft/pending/private application content.
- **FR-034**: Public club fields MUST include seasonal name, abbreviation, coach and home ground; representative/contact/evidence/review fields MUST remain internal.
- **FR-035**: Registered-player count MUST be distinct people with an included club-season membership, including ended/transferred/future/U21 and repeated stints once.
- **FR-036**: Unvalidated/cancelled-before-effectivity/recorded-in-error memberships or statistical presence alone MUST NOT supply count eligibility; unavailable sources MUST NOT become zero counts.
- **FR-037**: Labelled seasonal count MUST equal season+club player total before extra narrowing on the same valid basis, not current squad/quota usage or BM1 proposed count.
- **FR-038**: Approved club metadata/logo MUST remain public with zero validated players; later master changes MUST NOT erase approved seasonal lookup.
- **FR-039**: Club list/detail and related player navigation MUST retain selected season and the same approved snapshot/visibility boundary.
- **FR-040**: Club-name lookup MUST search approved seasonal names under existing literal normalized case-insensitive/accent-sensitive conventions, with stable pagination.

#### UC23 players and BM4.3

- **FR-041**: Return one entry per distinct selected-season player, including eligible registered players without an official appearance/statistical row.
- **FR-042**: Memberships MUST use current-approved validated seasonal registrations/corrections, including ended/transferred/future plans and excluding unvalidated/cancelled/recorded-in-error memberships.
- **FR-043**: Under [D121](../../context/use-cases/publication.md#d121---public-u21-category), registration category MUST expose only the confirmed seasonal U21 boolean. A VALID U21 membership with no homegrown assessment MUST remain eligible for lookup and distinct counting. Preserve each membership's permitted club, shirt, category, period and temporal context; future plans MUST NOT imply current playing eligibility or expose internal review status.
- **FR-044**: Representative name/birth date/nationality/position MUST use included membership effective at sampled read time, otherwise latest begun, otherwise earliest future; corrected half-open intervals/stable ties apply.
- **FR-045**: Descriptors MUST use current approved membership snapshots, never arbitrary live master, latest bookkeeping timestamp or superseded corrections; missing/inconsistent basis MUST fail truthfully.
- **FR-046**: Match names across current-approved included memberships of the selected season with literal NFC/whitespace, case-insensitive/accent-sensitive matching; wildcards MUST NOT broaden authority.
- **FR-047**: Club/name predicates MUST be independent: club-A membership may match a B-recorded name in the same season; explain a differing matched-name context and return player once.
- **FR-048**: Full calendar birth date, nationality, position, shirt and category MUST preserve representative/membership-specific meaning without private verification basis.
- **FR-049**: Explicitly label seasonal goals even under club filter; club contributions MUST retain historical attribution/separate labels without invented per-stint totals.
- **FR-050**: Repeated same-club stints MUST remain distinct contexts without duplicate player entries/counts/combined contributions.
- **FR-051**: Erroneous-only membership MUST NOT grant roster/profile/media rights; current official statistics MUST remain under official authority until valid correction, without out-of-scope profile links/images.
- **FR-052**: Direct player/profile access MUST enforce selected-season qualification/public fields; other independently qualifying membership supplies only its scope, not unrestricted master/history access.
- **FR-053**: Player ordering MUST be deterministic on the public descriptor basis with stable identity ties; relevant temporal changes MUST participate in changed-basis handling.
- **FR-054**: Player no-match, insufficient statistical basis and source failure MUST remain distinct, without cross-season fallback or invented achievement.

#### Common official statistics

- **FR-055**: Statistics MUST reuse owning official interpretation/current Official Results, without another engine, manual edits or historical-version double counting.
- **FR-056**: Standings MUST include rank, club, played/wins/draws/losses, goals for/against/difference and points from common interpretation.
- **FR-057**: Equal applicable criteria MUST preserve shared competition ranks/stable tied presentation, without sporting advantage from display order or premature summary/playoff resolution.
- **FR-058**: Goalscorer totals MUST exclude own goals personally, preserve opposing score credit/match-time club attribution and historical combined contributions through transfers.
- **FR-059**: Clean sheets MUST use common official appearance/goalkeeper interpretation without adding substitutions, ratios or new tiebreakers.
- **FR-060**: Positive tied scoring/clean-sheet leaders MUST have equal status; no positive total means no recipient yet; truncation MUST disclose omitted equal leaders.
- **FR-061**: Complete valid sources/regulations without Official Results MUST produce common zero club totals/shared rank 1 and empty positive leaders; incomplete basis MUST NOT masquerade as that state.
- **FR-062**: Unverified/corrupt/incomplete projections MUST return unavailable/error, without read repair, stale-as-current success or fake zeros.
- **FR-063**: Each statistical view MUST be coherent on one valid basis and preserve permitted official descriptions; lookup representatives MUST NOT overwrite official contexts or create canonical scorer-name/profile rights.
- **FR-064**: Pending result/eligibility reviews MUST NOT silently withdraw current statistics or reveal reasons; final awards/summary/ranking-resolution work remains outside this Phase.

#### DASHBOARD-01

- **FR-065**: Guests/signed-in viewers MUST share selected-season overview, following D068 overview → fixtures/results → standings/achievements → profile navigation/news and mobile single column.
- **FR-066**: Counters MUST show approved clubs, published fixtures, Official Results and unplayed = Not started + Postponed; postponed is a stated subset, and In progress/Ended unofficial are separate.
- **FR-067**: Upcoming preview MUST show up to five Not started fixtures with approved schedules ordered ascending scheduled time/stable ties/full navigation; postponed undetermined fixtures have separate context.
- **FR-068**: Recent preview MUST show up to five current Official Results by actual match time descending with permitted score/club/time/venue/media and full navigation.
- **FR-069**: Standings/achievement previews MUST follow first-five/leader scope with explicit truncation/full navigation and equal rank/award status, without confirming final awards.
- **FR-070**: Profile sections MUST link searchable lists rather than load hundreds of profiles; absent news capability MUST differ from implemented empty/error, without fake news/broken links, retaining later real preview integration.
- **FR-071**: Each block MUST provide independent Loading/Empty/Error/retry/successful-load context; one failure MUST NOT remove successful blocks or become mock/zero success.
- **FR-072**: Overview MUST load on opening, season change or explicit refresh using stored business sources; continuous polling/external APIs are not prerequisites.
- **FR-073**: Public/internal navigation MUST follow existing authority, with identical public fields and protected internal in-memory data on session invalidation.
- **FR-074**: Season changes MUST prevent old-selection responses/links from overwriting or mixing new-season blocks/navigation.

#### Cross-cutting quality and verification

- **FR-075**: Lists MUST use clear page/pageSize navigation, default 20/maximum 100, total and allowlisted deterministic sort/filter behavior.
- **FR-076**: More-than-20 lists MUST paginate without omission/duplication on unchanged basis; memberships/aliases MUST NOT duplicate player rows.
- **FR-077**: Relevant basis changes during traversal MUST notify/restart page 1 retaining filters instead of silently combining bases or retaining a long-lived frozen public dataset.
- **FR-078**: Change handling MUST cover relevant registration/name/schedule/statistical changes and time-driven default-selection/representative/order boundaries, not solely one statistical revision or every clock tick.
- **FR-079**: Unsupported/invalid filters, sorts, pages or contradictory time ranges MUST fail safely; valid unmatched conditions yield Empty; filter changes start new traversal.
- **FR-080**: Images MUST have application-controlled current-reference/per-request scope checks, no-store/fallback; club participation and player membership qualify independently; old/deleted/statistics-only references MUST NOT bypass checks or reveal storage information.
- **FR-081**: Primary flows MUST work in Vietnamese on actual Chrome/Edge at 360×800, 768×1024 and 1366×768, with unobscured controls, keyboard access/labels/alt text and table-contained horizontal scrolling.
- **FR-082**: Feedback/diagnostics MUST provide safe traceability without secrets/private fields/storage/database errors/stack traces; failed reads MUST NOT mutate business state.
- **FR-083**: Acceptance MUST use isolated reproducible full-season/historical fixtures, declared regulations/oracles/reset, actual business/media paths, 20 managed logos and hundreds-scale optional portraits with authorized provenance; simulation MUST NOT be presented as real EPL facts.
- **FR-084**: Required verification MUST include at least 10 unauthorized UI/direct-access cases, season/history/correction/basis/media tests, real-browser/load checks and relevant PHASE 1-5 regressions; planned checks MUST NOT be reported as executed PASS.
- **FR-085**: Automated checks of source selection/privacy/counts/filters/order/paging/coherent correction MUST be explicit delivery work alongside browser/load/regression evidence; no universal TDD/coverage percentage is introduced.
- **FR-086**: Original HQ-01/HQ-03 thresholds/workload/reference environment MUST remain unchanged; PHASE 4/D105 demo exceptions MUST NOT be inherited; real operator/human/asset/runtime inputs stay at owning gates.

### Key Entities *(include if feature involves data)*

- **Season**: Selected competition scope, dates/state and independent regulations/sources; discovery differs from child publication.
- **Participating club**: Stable identity plus approved seasonal participation/home ground and distinct seasonal registered-player count.
- **Player / Player-season lookup entry**: Person represented once per season with representative approved descriptors, contextual memberships and explicitly seasonal official goals.
- **Seasonal player membership**: Club-specific validated/current correction with period/shirt/category; public inclusion differs from current effectivity/history retention.
- **Published Match / schedule**: Stable Match identity, round/pairing/current approved allocation/status and historical former slot.
- **Official Result**: Current confirmed outcome, distinct from draft/pending/internal evidence; authoritative common statistical source.
- **Standings / official player statistics**: Derived seasonal ranks/goals/clean sheets/contributions, never manually editable public sporting sources.
- **Current logo/portrait**: Optional current managed media, independently access-checked with fallback; descriptions retain historical context.
- **Season Overview Dashboard**: Composition/navigation over permitted independent sources, not another authoritative sporting dataset.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Every permitted BM4 field and all six journeys match declared oracles; excluded fields appear in zero public outputs and lookup changes zero business records.
- **SC-002**: At least 10 unauthorized UI/direct-resource cases are all rejected without sensitive data, including nested/error/media cases, while anonymous public journeys require no internal rights.
- **SC-003**: Every declared membership/representative/alias/count case yields the exact distinct set/contextual values/seasonal and club totals, including transfer-time/future/cancelled/erroneous cases.
- **SC-004**: Each HQ-01 club/player/schedule/result/standings group meets at least 95% of ordinary requests within 2 seconds, one full season, 20 concurrent users, 1-minute warm-up then 10 measured minutes; report each group separately.
- **SC-005**: At least 10 seasons/3,800 matches with meaningful related data meet the same HQ-03 >=95%/2-second/load criterion for each historical seasonal group with correct isolation.
- **SC-006**: Every executed correction/coherent-read case yields correct old-or-new outcomes and expected ranks/goals/clean sheets without double counting or club reassignment.
- **SC-007**: Unchanged-basis traversals above 20 records return each expected item once with correct total/order; write/time-basis changes cause explained page-1 restart retaining filters.
- **SC-008**: All primary flows/required states pass actual Chrome and Edge at the three TT-02 viewports with Vietnamese/keyboard usability.
- **SC-009**: Full-season verification demonstrates actual logos for 20 clubs and hundreds-scale portraits/fallback; every tested scope/current-reference denial exposes zero private storage information.
- **SC-010**: Dashboard counter/preview/tie/source-stage oracles pass; successful blocks survive neighbors' failure with zero fabricated news/scores/source success.
- **SC-011**: Verified zero-result, legitimate insufficient-basis and missing/corrupt/unavailable-source cases have distinct safe outcomes, with zero read-triggered projection repair or failed-source-as-zero success.
- **SC-012**: Isolated fixture preparation/reset reproduces declared normalized expected lookup/statistical outcomes for full-season/historical campaigns with provenance/configuration and expected-case identities.
- **SC-013**: PHASE 6 records four reproducible lookup navigation tasks against TD-01's 30-second/three-action criterion; the final five-user×four-task, >=80% real-human observation remains the separately owned PHASE 10/open operational gate, not automated personas.
- **SC-014**: Required prior-Phase regression/Phase acceptance records revision/environment/data/commands/outcomes and retained failures. Dashboard aggregation cost and browser versus source-read timing are reported separately so fast groups cannot hide slow named lookups; earlier waivers/document review/closed Tasks replace no unexecuted check.

## Assumptions

- The later Team Leader approval in approval.md approves this repaired package and authorizes the 69 Task Issues; implementation and software acceptance require separate action and evidence. Historical five-command drafting did not itself supply approval.
- Q130/D113-D120, Q131-A/D121 and English owners are the requirements foundation. Missing operational values/assets or future executable evidence do not reopen settled business decisions.
- Valid upstream fixtures exist as prerequisites, but anonymous public admission, safe seasonal composition and public screens still need implementation; internal DTOs are not assumed safe.
- Literal normalized case-insensitive/accent-sensitive search and existing user paging are retained. Exact fields/error signaling/source synchronization/indices/workload tooling belong in design artifacts.
- Filter conjunction, stable complete no-filter scope, whole Vietnam-day bounds and page reset on changed filters elaborate existing contracts without historical-date/as-of/live-polling/persistent-snapshot features.
- D090/D097 fixtures are test parameters, not operational approvals. Authorized media, actual host/configuration, confidential handoff and human observations remain owning-gate inputs.
- HQ-01/HQ-03 use approved workload/environment; no new exception. Original operational HQ-02 FAIL is not recast as PHASE 6 PASS or changed sporting correctness.
