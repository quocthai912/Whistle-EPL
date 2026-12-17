# PHASE 6 read model and validation design

**Package approval:** Approved as supporting design with the Specification/Plan/69-Task package on 2026-12-17; see [approval](approval.md). Historical draft labels below describe the authoring stage; current package approval does not establish implementation, concrete UI layout approval or acceptance.

**Status**: DRAFT FOR REVIEW; no schema/migration/entity implementation. [Specification](spec.md), [research R01-R07](research.md), [Context dictionary](../../context/design/architecture.md#detailed-relational-dictionary) and D113-D121 own the design basis.

## Persistence and ownership

No new authoritative sporting entity, persistent lookup snapshot, cache table or migration is selected. Existing typed relationships/current pointers remain authoritative. The objects below are query projections or client state; they are not tables to create. Existing source snapshots keep their owning capture/correction rules.

| Source owner | Existing entities/current basis | Read use |
|---|---|---|
| Season & Regulations | Season, effective regulations, seasonCollection guard | Discover all seasons, metadata/state/dates, deterministic default; no read-triggered activation |
| Registry & Registration | ClubApplication.currentAcceptedVersionId → approved snapshot; PlayerRegistration.currentValidatedVersionId → current approved RegistrationVersion | Safe club descriptors, included membership relation, representative/name search/count; never whole snapshot JSON |
| Scheduling | Match, Round, current MatchScheduleRevision, immutable approved schedule origin | Stable pairing/status/current allocation and historical previous slot; null slot under postponement/release |
| Match Results | Current official report pointer; approved report/appearance snapshots | Official score/current participant descriptions without referee/evidence/review payload |
| Statistics & Reporting | Season statistical basis/revision/digest, ClubSeasonStats, PlayerSeasonStats, verified interpretation | Common numeric facts/ranks/leaders/contributions; internal source IDs stay inside digest/verification |
| Master/media owners | Current logo/portrait pointer and MediaAsset metadata, selected storage | Current safe URL/reference and access-checked validated bytes; historical text remains separate |

All seasonal projections receive caller-owned TransactionContext and one trusted `asOf` instant sampled after canonical shared locks. Snapshot missingness or wrong-owner/current-pointer/season/interval inconsistency is DEPENDENCY_UNAVAILABLE; absent/non-discoverable public targets are 404. A VALID workflow value alone does not establish included/public/playing membership.

## Constraint catalog

These exact clauses are implementation/test obligations and are quoted verbatim by the relevant Tasks. Catalog constraints describe new read shapes and required source validation, not permission to edit existing historical records.

| ID | Verbatim constraint |
|---|---|
| C01 | Public identifiers are canonical lowercase UUID v4 strings; inputs accept case-insensitive UUID v4 and normalize to lowercase; other UUID versions are invalid. No private source identifiers are serialized. |
| C02 | page is an integer from 1 through 20000000; pageSize is an integer from 1 through 100, default 20. |
| C03 | readBasis matches ^v1\.[0-9a-f]{64}$; it is required when page > 1. |
| C04 | Normalized name queries contain at most 200 Unicode code points and preserve accents and literal punctuation. |
| C05 | roundNumber is an integer from 1 through 2147483647; a valid unmatched round yields Empty. |
| C06 | Instants are ISO 8601 UTC strings ending in Z; date-only values are YYYY-MM-DD without timezone conversion. |
| C07 | A bounded scheduled range requires scheduledFrom < scheduledBefore; each omitted bound remains open. |
| C08 | Membership intervals are [playingStart, playingEnd); null playingEnd means no recorded end. |
| C09 | Only current approved VALID memberships qualify; CANCELLED_BEFORE_EFFECTIVITY and RECORDED_ERRONEOUS never qualify. |
| C10 | Shirt numbers are integers 1 through 99. Confirmed u21 is a required boolean. A VALID U21 registration may have an unassessed homegrownFinding (null, distinct from false). Keep the finding internal and publish only u21 in registrationCategory. |
| C11 | Required public names contain 1 through 200 Unicode code points and abbreviations 1 through 20, with non-whitespace content; live-master fallback is forbidden. |
| C12 | Counts, goals and clean sheets are nonnegative integers; points are signed decimal integer strings. |
| C13 | Media references are null or exact same-origin application URLs bound to the returned seasonId and assetId. |
| C14 | Invalidated current schedule time and stadium are null; previousSchedule never substitutes for a current allocation. |
| C15 | Public DTOs never contain contacts, evidence, preparers, approvers, report-version IDs or private reasons. |
| C16 | Each player appears once per season; repeated club stints never multiply the seasonal player count. |
| C17 | A successful current statistical view has a verified source basis; legitimate insufficient basis and unavailable/corrupt sources are distinct and cannot become zero totals. |
| C18 | Dashboard UI states are loading, ready, empty, error or unavailable; completed responses do not claim loading. |
| C19 | Position values reuse GK, LB, CB, RB, CDM, CM, CAM, LW, LM, RW, RM, ST and CF; nationality codes reuse the approved catalog. |
| C20 | No write endpoint, new sporting entity, persistent lookup snapshot or schema migration is introduced. |

String source limits are D092/D059 values, not new truncation rules. Snapshot parsing rejects malformed required facts; optional images remain nullable. Counts are people/fixtures/rounds, not private case/version counts. D121 permits only the confirmed seasonal U21 flag. Never serialize the homegrown result, its absence, verification state or evidence. Existing owner checks for non-U21 registrations remain in force.

## Query value objects

### PublicListQuery

`page`, `pageSize`, endpoint-allowlisted `sort`, optional `readBasis`, and domain filters in [REST contract](contracts/rest.md). C01-C07 apply where fields are present. Query normalization preserves literal Unicode/punctuation; SQL escaping is separate from the semantic query and digest. Unknown/duplicate/non-string scalar parameters are invalid. Page1 without token starts a fresh current traversal; later pages require it. The token is not authority.

### PublicReadMeta

`asOf`, `loadedAt`, optional `nextChangeAt`; lists add `page`, `pageSize`, `total`, `readBasis`. C02/C03/C06/C12 apply. `asOf` is sampled once after locks, `loadedAt` is successful completion and `nextChangeAt` is advisory only. Never place these changing timestamps into the fingerprint. requestId remains the existing transport attempt identifier.

### ReadBasisInput (server-internal, never serialized)

Version1, collection kind, explicit season/scope, normalized filters, sort/pageSize, relevant CURRENT approved/published/official source identities, collection semantic metadata and complete ordered safe qualifying population. For season discovery include derived defaultSeasonId (including null) and the resulting stable season-ID order after approved ties, not raw undisclosed code values; a Vietnam midnight which changes that value invalidates a supplied basis, while an unchanged default does not. Explicit selected-season collections do not depend on the unrelated discovery default. C15 applies to public output, including errors. Digest source identity detects equal-value official replacement; private drafts/generic case.updatedAt/audit changes are excluded. Derived representative/status/order captures relevant clock-boundary change without invalidation on every tick. No stored historical dataset or token registry is created. Sort set-like nested arrays before serialization/hash: memberships by playingStart ascending then club/registration/current-version UUID, matched-name contexts by club UUID/fullName code-point order/start/end, official contexts by club UUID/fullName code-point order, contributions by club UUID. Omit internal tie keys from public serialization. Null interval end sorts after finite ends for an otherwise equal context. Preserve top-level endpoint order; unordered database iteration cannot change a digest.

## Public response projections

### SeasonSummary and SeasonOverview

- SeasonSummary: `id`, `competitionName`, `name`, `state` (`OPEN|CLOSED`, Vietnamese labels in UI), `startDate`, `endDate`. Public metadata includes no actor/capability/regulation-review payload. Internal code can break default/sort ties without returning an unapproved code field.
- Discovery meta supplies nullable `defaultSeasonId`, computed over all created seasons before paging under collection/season guards. All-future/past/default rules follow D113, not first displayed row.
- Overview adds actual `approvedClubCount`, `publishedRoundCount`, `publishedFixtureCount` from the selected source. Configured size, if shown, is separately labelled and never used to manufacture published records. Failure is not a count 0 success.

Constraints: C01/C06/C11/C12/C15/C20. Closed/future/empty are lifecycle/data combinations, not hidden publication states.

### PublicClub

`id`, recorded `name`, `abbreviation`, `coach` (approved coachName string), `homeGround:{id,name}`, `seasonalRegisteredPlayerCount`, nullable `logo:PublicMediaReference`. Source is the accepted application/current approved correction. Count uses the distinct included membership relation, not proposedPlayers or quota. Club metadata/logo qualifies through approved seasonal participation even when count 0. Never expose representative/contact/proposed list/evidence.

Constraints: C01/C11-C13/C15/C16. Club detail can navigate to season+club player lookup; it adds no master management operation.

### IncludedMembership and PlayerSeasonEntry

- Membership internal source: current validated version with workflow VALID, included disposition, valid corrected interval, same player/club/season relations, non-null approved classification and source snapshot. ENDED_BY_CORRECTION remains eligible historical context unless separately recorded erroneous; do not reuse broad UI REVOKED filtering.
- Public membership: `club:{id,name,abbreviation}`, `playingStart`, nullable `playingEnd`, temporal `status` (upcoming/active/ended from corrected interval), `shirtNumber`, `registrationCategory:{u21:boolean}` and contextual approved player descriptors. No case/version/approval/review fields.
- Entry: `id` (stable player), representative `{fullName,birthDate,nationality:{code,label},position:{code,label}}`, included `memberships`, safe `matchedNameContexts` when needed, `seasonGoals` and combined `clubContributions` from the verified Statistics owner, nullable `portrait`.
- Select representative from ALL included memberships before club filtering. Temporal effective → latest begun → earliest future, with exact half-open boundary. Candidate ordering is start descending (future-only ascending), then club UUID, registration UUID and current validated-version UUID ascending; these stable internal tie keys never become public fields. Conflicting overlaps/invalid owning-source intervals fail closed instead of hiding corruption with a tie key. Name match is independent of club predicate; do not discard B name before matching A club. Deduplicate by player before sort/hash/page.
- For a required successful goals-bearing player view, verify Statistics first; a missing individual row means 0 only on a verified complete source. An empty roster population does not manufacture statistical rows. Required source failure is 503 DEPENDENCY_UNAVAILABLE; positively identified legitimate insufficient statistical basis is 503 STATISTICS_NOT_READY, never null/zero disguised as current success.

Constraints: C01/C04/C06/C08-C13/C15-C17/C19/C20. All public descriptors come from approved snapshots; corrections do not rewrite other contexts. Alias output is not a general private history browser.

### PublicMatch

`id`, `roundNumber`, safe contextual `homeClub`/`awayClub`, published `state`, nullable current `scheduledAt`/`stadium`, optional explicitly historical `previousSchedule`, nullable `officialResult:{homeScore,awayScore,actualKickoff,actualEnd}`. A score absence is null/no result, not0-0. No report IDs, referee signature, full appearances/events, no-play/reconciliation evidence, proposed values or private reasons.

Constraints: C01/C05-C07/C11-C15/C20. Stable Match identity/pairing survives schedule changes. POSTPONED/released reconciliation has null current allocation; actual official result time remains distinct from scheduled time.

### PublicOfficialStatistics

- Standings row: contextual seasonal club, `rank`, `played`, `wins`, `draws`, `losses`, `goalsFor`, `goalsAgainst`, `goalDifference` (signed integer), `points` (signed decimal integer string), common tie context and the common engine's stable club-code presentation within tied rank. GoalDifference may be negative; C12 nonnegative rule applies counts/goals/cleanSheets, not goalDifference.
- Player row: stable player ID, deduplicated allowed `officialDescriptionContexts` from current official report/appearance sources, seasonal `goals`/`cleanSheets`, combined labelled `clubContributions`, safe profile/media link only if independently qualified. There is no new canonical scorer-name scalar overriding those contexts.
- Current positive tied leaders use the same interpretation; zero positive total yields no recipient. Standings preview can truncate positions but must disclose remaining tied leaders/status and full navigation.
- Public projection omits internal statistical revision/digest, current report/version IDs, private eligibility holds and corrections. No read calls rebuild/repair. Current report sources, projection integrity and numeric formulas remain Statistics-owned.

Constraints: C01/C11-C13/C15/C17/C20. Shared rank is sporting meaning; display tie-breaks do not assign advantage. Final summary/awards/ranking-resolution workflows are excluded.

### Public statistical readiness

This is a query-only owner classification, not a new sporting calculation or persisted status. It uses the same sampled instant and shared Season lock as the subsequent verified snapshot.

| Existing source situation | Classification / public outcome |
|---|---|
| No current Official Result; owning Season/Regulations facts positively establish that required approved calculation rules are not yet available | INSUFFICIENT -> 503 STATISTICS_NOT_READY; informational data limitation, no private workflow explanation |
| No Official Result; complete valid approved calculation rules and coherent approved participants, including zero participants or no published fixtures | READY -> common verified zero club totals/shared rank 1 for participating clubs and empty positive achievement list; no fabricated clubs/results |
| Current Official Results and valid owning frozen ranking/source basis, including a Closed season | READY -> one common verified snapshot; do not require season Open, new current rules or private-review closure |
| Dangling/mismatched approved or official pointers, incomplete frozen official basis, corrupt projection, catalog/database/provider failure or unclassified verification failure | SOURCE_UNAVAILABLE -> 503 DEPENDENCY_UNAVAILABLE; no guessed insufficiency, zeros or read repair |

A missing individual PlayerSeasonStats row becomes zero only inside a verified complete player-goals view. A verified empty qualifying roster need not request numeric facts it will not display; empty roster alone does not classify standalone statistics readiness. The new public adapter may call the existing SeasonStatistics query-only classification, but cannot change protected read semantics, official formulas, activation or projection write paths.

### PublicMediaReference

`id` (asset), `seasonId`, exact `url=/api/v1/public/seasons/{seasonId}/media/{id}`, positive stored `width`/`height`; null means fallback. The delivery path rechecks current pointer, owner qualification, deletion/reference and bounded/checksummed bytes under Season/owner/mediaAsset shared locks. Existing images are normalized by owning media; no upload/resize/format workflow is added here. Existing protected media route stays protected.

Constraints: C01/C13/C15/C20. A URL is not authority, and profile qualification cannot be inferred from statistical presence. Never serialize a provider/objectKey/path/public or signed storage URL. Retain application file response/no-store.

### PublicDashboard and client state

Server blocks are completed `ready|empty|error|unavailable` results with safe data/error and independent successful-load metadata; client hook additionally has `loading`. Groups: season/counters, upcoming/postponed/recent, standings/scorers/cleanSheets, profile navigation and unavailable news capability. Statistical widgets share one verified read bundle; independent source bundles may have distinct asOf/loadedAt and survive neighbors' failures.

Counters use a disjoint partition for official/notStarted/postponed/inProgress/endedUnofficial; unplayed is notStarted+postponed and postponed is explicitly a subset. D068 preview limits/ordering apply. News absent is unavailable, not completed empty/error; PHASE 8 later supplies published previews without adding news implementation now.

Constraints: C01/C06/C11-C15/C17/C18/C20. Scope keys contain season/filter intent; old-selection responses cannot become new-selection data. Required absent season fails404 before block orchestration.

## Nested field/type completeness

All IDs and required source names must satisfy C01/C11; no truncation substitutes for validation. Club/Match club references are `{id,name,abbreviation,logo}` with the same approved seasonal text and nullable qualified PublicMediaReference. Stadium/homeGround references are `{id,name}`. Official descriptive contexts are deduplicated `{fullName,club:{id,name,abbreviation}}` from current official source snapshots. MatchedNameContexts are deduplicated `{fullName,club:{id,name,abbreviation},playingStart,playingEnd}` from included memberships which match q; return `[]` when no differing name context needs explanation. Membership contextual descriptors use the same fullName/birthDate/nationality/position shape as representative. ClubContributions are `{club:{id,name,abbreviation},goals,cleanSheets}` combined per club across stints. `seasonGoals` is a required nonnegative integer only on successful verified goals-bearing player responses. Memberships/contributions/official contexts are arrays, empty only when truthful under the owning qualification rules; a qualifying roster entry has at least one membership.

PublicMatch state is the existing `NOT_STARTED|POSTPONED|IN_PROGRESS|ENDED` progression; Official Result presence is an independent nullable fact, not another invented progression value. Scores are nonnegative integers; actualKickoff/actualEnd in an Official Result are required source UTC instants. `previousSchedule` is absent when none exists, otherwise `{scheduledAt,stadium}` with prior approved allocation explicitly historical, without review reason/actor. It never replaces null current fields. Required source strings/calendar dates and interval order are validated under their owning D092/source contracts; calendar/instant formatting follows C06.

Dashboard server block shape is `{state,data,meta}` for ready/empty, `{state:'error',error:{code,message},requestId}` on failure and `{state:'unavailable',reason:'CAPABILITY_NOT_IMPLEMENTED'}` for staged news or `{state:'unavailable',reason:'STATISTICS_NOT_READY',requestId}` for a positively identified insufficient statistical basis. The latter allows refresh and explains a data limitation; an outage/corrupt projection remains error, never insufficient/capability absence. No private exception data enters error. Empty data uses the block's typed empty array/zero only after valid source verification; metadata identifies its actual successful read. The client adds loading locally. Blocks are season, counters, upcoming, postponed, recentResults, standings, scoringLeaders, cleanSheetLeaders, profileNavigation and news. Upcoming/recent and standings previews have at most five rows; individual leader previews show at most five positive tied leaders and disclose remaining count/equal status/full navigation. Both profile navigation destinations retain selected season; they do not preload profiles. Every preview includes truthful `{total,remainingCount,fullViewPath}` metadata; these are counts and same-origin allowlisted application routes, never private source links.

## Existing indexes and query shape

Reuse PlayerRegistration season/club and player/season indexes, RegistrationVersion season/state/effectivity, Match season/round/club, MatchScheduleRevision season/match and stadium/time, Appearance/GoalEvent report keys and projection season composites. Existing master-name indexes do not index JSON snapshot aliases. Start with batch selected-season projection and Maps; no N+1 or fetch-all-ten-seasons shortcut. Record EXPLAIN/query counts and actual campaigns later; any measured new index proposal is reviewed separately, not hidden in this draft as an assumed migration.

## State transitions

There are no new business transitions. Read presentation changes are source-driven: explicit selected season, valid current membership/correction, current schedule/official pointer, image replacement or temporal boundary. D117 transitions traversal from current basis to `changed → clear invalid data → page 1 fresh load`, retaining filters. Endpoint contracts and UI tests must prove this behavior without modifying upstream business state.
