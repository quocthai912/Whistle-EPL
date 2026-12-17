# Public execution and ownership contract

**Package approval:** Approved as supporting design with the Specification/Plan/69-Task package on 2026-12-17; see [approval](../approval.md). Historical draft labels below describe the authoring stage; current package approval does not establish implementation, concrete UI layout approval or acceptance.

**Status:** DRAFT FOR REVIEW. [Research](../research.md) records inspected baseline paths and alternatives. All named new source files here are planned, not implemented.

## Admission and transaction boundary

Add `backend/src/platform/public-read-execution.ts` with `PublicReadExecutionService.read(request, scope, work)`. Only server-constructed read scopes enter. Reuse DatabaseService.write as the existing transaction/maintenance/admission/lock primitive with executionActor undefined. It must not synthesize an actor, resolve/touch a session, create receipts/audit, activate a season, rebuild projections or mutate business state. Narrow owner ports accept TransactionContext and expose query-only operations. Integration tests compare business/audit/session/receipt state before/after success and every denial/failure path.

Keep current ReadCommitted and canonical resource discovery/recheck, maintenance marker admission and at most three known-rollback attempts. Do not add RepeatableRead or SET TRANSACTION READ ONLY: baseline writers' exclusive Season lock provides coherent seasonal protection, and shared locking SELECTs must remain legal. Protected HttpExecutionAdapter retains its authority behavior. Translate MissingLockResource for a genuinely absent requested public target into safe NOT_FOUND after scope rediscovery; a missing required referenced source is DEPENDENCY_UNAVAILABLE (existing missing admission guards retain MAINTENANCE), not Empty or a private existence distinction. Malformed UUIDs are rejected before the locking primitive. Do not swallow all lock/transaction exceptions as 404. Every relevant writer, including paired plans/registration/correction/schedule/result/media paths, must be verified against canonical locks in race tests; this is a verification obligation, not an assumption that any new writer is safe.

Discover, lock and recheck resources in existing global order: maintenance/admission, seasonCollection when needed, Season, Player, Club, Stadium and MediaAsset at their canonical levels. Use the existing sort/lock abstractions, not ad-hoc SQL ordering. All selected-season facts are read under shared Season. Discovery locks seasonCollection against insertion/metadata changes and relevant Seasons. Match detail discovers owner season then rechecks publication/optional expected-season after locks. Current media pointers add canonical Player/Club and MediaAsset protection. Capture the post-lock asOf passed by DatabaseService.write's authority callback and pass it immutably to every public owner/work callback for this read. Owners must not independently resample business time; retry gets a new captured asOf. loadedAt is separately sampled successful completion metadata and does not drive membership/default selection. No application-device clock for interval selection.

## Owner ports and projection

| Planned path under backend/src | Responsibility |
|---|---|
| `season-regulations/seasons-public-read.service.ts` | All-created discovery, default season, safe metadata/count labels |
| `registry-registration/registry-public-facts.ts` | Batch current approved snapshot parsing and included membership facts; no media dependency |
| `registry-registration/public-player-membership.ts` | Pure half-open representative/alias/distinct-count derivation, stable ties and next semantic boundary |
| `registry-registration/registry-public-read.service.ts` | Safe club/player projections using those facts and verified season totals |
| `scheduling/schedule-public-read.service.ts` | Published fixture/current allocation/status and historical previous-slot facts; Scheduling retains Match ownership |
| `match-results/results-public-read.service.ts` | Current Official Result/approved report contextual facts only; Public Queries joins the two owner ports |
| `statistics-reporting/statistics-public-read.service.ts` | One common verified numeric snapshot and batched current official description contexts |
| `public-queries/public-query.dto.ts`, `public-page-basis.ts` | Strict normalization/allowlists and stateless change detection |
| `public-queries/public-queries.service.ts`, `public-queries.controller.ts` | Query composition/joins over Scheduling and Results facts and transport; no direct ownership of sporting rules |
| `public-queries/dashboard-query.service.ts` | Independent admitted bundles, maximum two in flight, block mapping |
| `media/public-media-read.service.ts`, `public-media.controller.ts` | Scope/current-reference-qualified managed delivery |

Current accepted club application snapshots include private fields and must never be spread into DTOs. Current validated registration versions additionally require approved disposition; cancelled-before-effectivity and erroneous are excluded, corrected ended memberships remain included. Group all included memberships per player before club/name predicates; derive representative and aliases from the whole included group. Use active interval, else latest begun, else earliest future. Within a candidate tier order start descending (future-only ascending), then club UUID, registration UUID and current validated-version UUID ascending; these internal tie keys never become public fields. Validate owning no-overlap/source invariants and fail inconsistent qualifying intervals rather than using a tie key to hide corruption. A club filter never narrows representative selection or seasonGoals.

Statistics & Reporting first positively classifies public calculation readiness through a query-only addition to existing SeasonStatistics, under the same shared Season lock; it must distinguish legitimate missing approved prerequisites from inconsistent or failed sources. Insufficient basis becomes STATISTICS_NOT_READY. A valid Closed-season frozen basis remains readable; public reads never activate regulations. StatisticsQueryService.snapshot then verifies under that shared Season lock. Invoke once per related view/bundle, not once per player/widget. Numeric ranks/goals/contributions/clean sheets stay in that engine. Existing raw live master labels and report/version IDs are not safe public DTOs. Batch descriptions from approved seasonal clubs and only current official appearance/report contexts; preserve distinct official name/club contexts without inventing one canonical scorer name. Stats-only participants retain permitted achievement facts but gain no roster/profile/image authority. Invalid basis returns unavailable, never repair or zeros.

## Media linearization

Extract bounded validated-byte reading from MediaService into a shared internal primitive; retain protected route behavior and existing validated-file response marker/interceptor. Public media acquires shared Season, sorted owner and MediaAsset locks, rechecks current pointer/reference, undeleted asset and selected-season qualification after waits, then validates checksum/size/bytes while locks remain held. Approved participating club qualifies even with zero players; player needs an included membership. Statistical appearance alone does not qualify. Removal/replacement/cleanup races must return valid old-or-new outcomes, never stale unauthorized bytes. Storage provider URLs/keys/credentials never leave the backend.

Frontend strict media validator accepts only the exact legacy asset URL for existing protected references or exact public season/asset URL matching returned reference IDs. Shared ClubLogo/PlayerPortrait callers require regression tests. No arbitrary URL, query, fragment, alternate origin or mismatched ID is accepted.

## Dashboard isolation

First establish selected season existence. Independently admit (a) season/general metadata, (b) published Match/status/counter/upcoming/postponed/recent bundle and (c) verified statistics bundle. Limit to two concurrent bundles. Use all-settled orchestration; one aborted PostgreSQL transaction cannot poison unrelated bundles. Map the single statistical snapshot to standings/scorer/clean-sheet blocks. Each successful block has its actual asOf/loadedAt; no global snapshot claim. Errors are safe block-local errors. News is completed `unavailable` capability, without a News API/service/fake dataset. Profile sections are navigation, not mass preloads.

## Query budget and schema

Batch selected-season facts and current pointers; use Maps/sets for joins, aliases, distinct counts and contributions. No per-row SQL/media/statistics loop, full cross-season scan for one season, new cache, migration, index or external service is selected. Record query counts/EXPLAIN and actual load results. Measured optimization requiring schema/architecture changes returns for review. Existing migrations remain unchanged.
