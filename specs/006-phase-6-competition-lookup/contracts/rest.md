# Public lookup REST contract

**Package approval:** Approved as supporting design with the Specification/Plan/69-Task package on 2026-12-17; see [approval](../approval.md). Historical draft labels below describe the authoring stage; current package approval does not establish implementation, concrete UI layout approval or acceptance.

**Status:** DRAFT FOR REVIEW. This elaborates D032/D041/D092/D113-D121; it adds no business permission. All paths below are under `/api/v1/public`, GET only, same-origin and `Cache-Control: no-store`. No session or internal role is required. Protected routes and the legacy `/api/v1/media/{assetId}` remain protected.

## Transport and validation

JSON success is `{data, meta, requestId}` using the existing shared envelope. Add a narrowly validated public-meta response marker/helper to the existing interceptor for detail freshness and extended list metadata; plain object nesting must not accidentally produce data.data or drop meta. Preserve all protected response and validated-file behavior. Detail meta contains `asOf` and `loadedAt`; collection meta also contains `page`, `pageSize`, `total`, `readBasis`, and optionally `nextChangeAt`. Field shapes and constraints C01-C20 are defined in [data-model](../data-model.md). Dates are UTC Z instants or unchanged YYYY-MM-DD calendar dates as appropriate. No private source/version IDs occur in JSON, including nested fields or errors.

All collection endpoints accept `page` (default 1, 1..20000000), `pageSize` (default 20, 1..100), `readBasis` and endpoint-specific `sort`. Unknown, duplicate, malformed or non-scalar query parameters return 400 INVALID_INPUT. Absent optional filters remain open; empty `q` after normalization means no name condition. Names use literal NFC, trim/collapse whitespace, case-insensitive/accent-sensitive matching, maximum 200 Unicode code points. `%` and `_` are literal. Display name order uses Vietnamese accent-sensitive collation with stable UUID ties; record Node/ICU versions in evidence.

`roundNumber` is a positive 32-bit integer. A valid unmatched round or valid nonparticipating club UUID returns Empty in the selected season without probing private master records. A bounded `scheduledFrom`/`scheduledBefore` requires strict increasing UTC instants; start is inclusive and end exclusive. UI whole-day filters convert inclusive Vietnam dates into these bounds. Missing current scheduled time never matches either time bound. Unknown enum/sort values are invalid, not silently defaulted.

### Registration category (D121)

Where a category is returned, `registrationCategory` has exactly one key, `u21` (required boolean). Use the confirmed seasonal value, including false. Omit every homegrown field, assessment indicator and evidence even when null. An otherwise valid U21 membership without a homegrown finding remains in roster, count and detail results.

## Endpoints and allowed query keys

Every list accepts the four common keys above in addition to the listed filters. Detail routes accept no list keys. UUID path/query parameters accept UUID v4 only, case-insensitively, normalize to lowercase and serialize canonically; nil/other versions/malformed identities are 400 before lock acquisition. Private case/version identifiers are never serialized.

| GET path | Additional query keys | Sort values; default | Public data / story |
|---|---|---|---|
| `/seasons` | none | `startDateDesc`, `startDateAsc`; `startDateDesc` | Safe season metadata, including empty/future/Closed; meta.defaultSeasonId is computed across all created seasons before paging (US1) |
| `/seasons/{seasonId}` | none | n/a | Safe general info, approved/published counts, separately labelled configured size (US1) |
| `/seasons/{seasonId}/schedule` | `roundNumber`, `clubId`, `scheduledFrom`, `scheduledBefore` | `roundAsc`, `scheduledAsc`, `scheduledDesc`; `roundAsc` | Published fixtures with current allocation/status and official result if present (US2) |
| `/seasons/{seasonId}/matches` | same as schedule | same as schedule | Same selected-season match projection/filter semantics, for full results navigation; it does not silently hide nonofficial fixtures (US2) |
| `/matches/{matchId}` | optional `seasonId` expected scope | n/a | Safe published match detail, current Official Result only; supplied wrong season returns 404 (US2) |
| `/seasons/{seasonId}/clubs` | `q` | `nameAsc`, `nameDesc`; `nameAsc` | Approved seasonal clubs, distinct registered-player count, current eligible logo (US3) |
| `/seasons/{seasonId}/clubs/{clubId}` | none | n/a | Same allowlisted club fields, not application/workflow details (US3) |
| `/seasons/{seasonId}/players` | `q`, `clubId` | `nameAsc`, `nameDesc`; `nameAsc` | One player-season row, included memberships, representative/context, seasonal goals and club contributions (US4) |
| `/seasons/{seasonId}/players/{playerId}` | none | n/a | Same season-qualified player projection; statistics alone cannot qualify (US4) |
| `/seasons/{seasonId}/standings` | none | `rankAsc`; `rankAsc` | Verified common standings, shared ranks and safe seasonal club descriptions (US5) |
| `/seasons/{seasonId}/player-statistics` | `kind=scorers\|cleanSheets` (default scorers) | `totalDesc`; `totalDesc` | Positive achievement rows in descending common total with stable player UUID ties; all equal leaders have equal status, no positive total means Empty. Official contextual names/club contributions, independently qualified profile/media references only (US5) |
| `/seasons/{seasonId}/dashboard` | none | n/a | Completed independently sourced blocks, per-block metadata/errors, news capability unavailable (US6) |
| `/seasons/{seasonId}/media/{assetId}` | none | n/a | Validated managed bytes after current-reference and selected-season qualification; no JSON envelope (shared) |

Default season is latest start <= today's Asia/Ho_Chi_Minh date, else earliest future, equal-date code ascending then UUID. No seasons means `data=[]`, `meta.defaultSeasonId=null`. Season list presentation ties use code then UUID in both directions. Explicit selection never silently falls back. `roundAsc` uses round number, immutable pairing order then Match UUID. Scheduled sorts place null slots last in either direction and tie by round/pairing/UUID. Sort direction never changes sporting rank or leader status.

The player-statistics route is the positive-leader/full positive-achievement traversal, not a new all-registered-player roster. Players with no official achievement remain discoverable through the roster route. ClubContributions are combined club totals, not invented stint allocations. Standings use the common engine's stable club-code order within a shared-rank group, never a name/UUID tiebreak that changes its presentation. Standings preview truncates at five display rows with shared ranks preserved; leader previews disclose any omitted equal leaders and link the full positive list.

## Safe status and failure semantics

| HTTP / code | Meaning and required behavior |
|---|---|
| 200 | Valid current read, including Empty; zero statistics only after complete verified interpretation |
| 400 INVALID_INPUT | Invalid syntax/range/allowlist, missing readBasis on page > 1, or fresh page beyond `max(1, ceil(total/pageSize))` |
| 404 NOT_FOUND | Missing/non-discoverable target or supplied mismatched detail season; no private existence distinction |
| 409 BASIS_CHANGED | Traversal no longer has requested current basis; the code itself requires page-1 restart with filters retained; no arbitrary details object or stale rows |
| 503 STATISTICS_NOT_READY | The Statistics owner positively establishes legitimate insufficient approved calculation basis; safe data-limitation feedback, no partial/current numeric result, no private workflow reason |
| 503 DEPENDENCY_UNAVAILABLE | Required public source missing/inconsistent/unverified, unavailable storage, safe traceable retry, no read repair |
| 503 MAINTENANCE / TRANSACTION_UNAVAILABLE | Preserve existing admission/known-rollback-exhaustion codes and safe messages; do not remap them into a source-data error |
| 405 | Unsupported method, no alternate write handler or public mutation |

Statistics & Reporting exposes a query-only typed public-readiness preflight under the same Season lock before its one verified numeric snapshot. Before any official result, legitimately missing approved calculation prerequisites may produce STATISTICS_NOT_READY; complete valid prerequisites with no results produce verified zeros/empty positive leaders. Once official results exist, validate the owning frozen ranking basis rather than requiring an Open season or substituting current regulations. Missing official/frozen references, corrupt projections, database/provider faults and unclassified verification failures are DEPENDENCY_UNAVAILABLE. Never relabel every 503, empty roster, missing individual statistical row or pending private review as insufficient. No activation/rebuild/repair or public reason for a private review is added.

Existing protected endpoints retain their own 401/403 behavior. Unexpected failures use the existing safe error envelope and requestId, never SQL/storage details, contacts, tokens or private reasons. Media missing/deleted/replaced/nonqualifying references yield the same safe not-found behavior; operational storage failure is unavailable. An optional absent image reference is normal null/fallback; a required source failure is not fabricated absence.

## Stateless traversal protocol

1. Validate query syntax. Enter public admission, discover/recheck scope, acquire canonical shared locks and sample one trusted time.
2. Establish target qualification and all required source integrity. Missing target/invalid required source takes precedence over basis mismatch.
3. Derive complete qualifying population, representative/aliases, deterministic order and relevant current source pointers. Hash canonical versioned scope/filter/sort/pageSize, current public basis and full ordered population using existing contentDigest. Season discovery additionally hashes derived defaultSeasonId and its approved tie ordering; a semantic midnight default change is covered without hashing raw clocks or invalidating unrelated explicit-season collections. Exclude page, supplied token, requestId, raw sampled timestamps, private drafts/audit and generic bookkeeping revisions.
4. Optional page-1 token or required later-page token must match `v1.<64 lowercase hex>` and the computed digest. Mismatch returns 409 before semantic page bounds, including shrink-to-zero. Matching/current traversal then validates page bounds and slices.
5. Return current rows/meta. This token is a change detector, not authority or a stored snapshot. Filter/sort/pageSize changes discard the previous traversal. Relevant temporal boundaries change the derived basis; a clock tick with unchanged public meaning does not.

## Examples

`GET /api/v1/public/seasons/{seasonId}/players?clubId={clubId}&q=Nguy%E1%BB%85n&page=1&pageSize=20` searches all included approved names independently of the club predicate. A later page repeats normalized filters and returned readBasis. Changing source while paging yields BASIS_CHANGED; the UI retains club/name filters, explains the restart and requests fresh page 1.

`GET /api/v1/public/matches/{matchId}?seasonId={seasonId}` keeps explicit browser season scope. A postponed fixture may return `scheduledAt:null`, `stadium:null` and labelled previousSchedule; it cannot match a current time filter or publish an unconfirmed score.

See [execution](execution.md) for admission/coherence/media boundaries and [UI](ui.md) for state and navigation behavior.
