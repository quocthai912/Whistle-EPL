# PHASE 5 REST Contract

**Status:** APPROVED design under the Team Leader's Plan approval on 2026-12-10; see [approval evidence](../approval.md). Generated under the authorized Specification → clarification → Plan → Tasks → analysis workflow; implementation is incremental: the T013–T019 report/preparation/progression HTTP surface is [published at `7f63ecc5`](https://github.com/quocthai912/Whistle-EPL/commit/7f63ecc5ef77a2bf283e8a72f4d7c1950d10d5ed); other workflow routes remain assigned to their open Tasks. See [publication evidence](../../../docs/verification/phase-5/t013-t019-publication.md).

Apply the [Specification](../spec.md), [research decisions R01–R07](../research.md), [data model](../data-model.md), [execution contract](execution.md), D012/D019/D024/D030/D063–D065/D083–D085/D095–D096 and D104–D112. Business ownership remains in the linked English Context owners; this document fixes transport, target and validation details for this feature.

## Transport, values and common input

All routes are relative to `/api/v1`. Every operation below is explicitly registered; action notation in a table is an enumeration of separate handlers, not an arbitrary action dispatcher. There is no generic Match state PATCH, public mutation, statistics editor, browser rebuild endpoint or standalone schedule-reconciliation write endpoint. FR-001–004, FR-033–035, FR-058–063; SC-005–007/010/014.

| Item | Contract |
|---|---|
| Session and integrity | Existing cookie session, trusted Origin and synchronized `X-CSRF-Token` for mutations and POST validation. Protected GET uses current session/object access without mutation CSRF. Never accept actor/role/grant/decider from input. |
| IDs | UUID v4 strings; normalize case. Path/body target disagreement, unrelated existing IDs and unknown fields reject. Server generates persistent IDs for cases, versions, appearances, events and reconciliation records. |
| Revisions | Positive decimal strings for bigint aggregate/version revisions. `statisticsRevision` and `resultReviewRevision` allow `"0"`. Never coerce through a JavaScript number. Content `versionNumber` is a distinct positive integer. |
| Times | ISO 8601 UTC instants ending `Z`; date-only fields use `YYYY-MM-DD`. Vietnamese UI uses `Asia/Ho_Chi_Minh`. Server derives recording/decision times; client supplies sporting actual instants only where allowlisted. |
| Reasons/evidence | NFC and existing multiline normalization under D092. Reasons/evidence/rationale use the existing 2,000-character business-text bound; referee name 200, original-report reference 500. Do not place evidence/credentials in URLs, logs or receipt acknowledgements. |
| Command key | Receipt-bearing operations require client UUID v4 `Idempotency-Key`, retained with the frozen normalized payload for exact retry. A new reviewed intent gets a new key. HTTP `requestId` is only the current attempt trace. |
| Success | `{ data, requestId }`; collection response additionally has shared `meta: { page, pageSize, total }`. 201 for new case/version; 200 for edits, validation and transitions. Mutation acknowledgement is bounded `{ id, revision, relatedId? }`; use authorized GET for full detail. |
| Failure | Existing `{ error: { code, message, details? }, requestId }`; safe Vietnamese messages and bounded field details. No SQL, stack, hidden source data or session/CSRF values. Business failure never uses HTTP 200. |
| Pagination | `page` positive integer default 1; `pageSize` 1–100 default 20. Unknown filters reject. Stable secondary ordering by UUID; permitted ordering is stated per collection. No unbounded all-season report-history response. |

`expectedRevision` always names the route's version unless expressly named otherwise. `expectedCaseRevision`, `expectedMatchRevision`, `expectedStatisticsRevision` and `expectedResultReviewRevision` are separate named values; the server never guesses which aggregate a revision represents. Creation of a child in an existing case supplies its case revision. An absent case is protected by the Match/season lock and unique constraint, not a fabricated case revision. Returned details identify every revision required by permitted commands.

## Authority and safe projections

| Code | Current authority and response boundary |
|---|---|
| RR | Assigned Results Officer or assigned Season Manager in the target season may read internal report/result work under D033. Object concealment applies outside that scope. |
| RP | Assigned Results Officer prepares initial report/progression/D106 proposals and D111 review proposals. Rights over another season are never inferred. |
| RC | Assigned Season Manager or current D019 delegated Results Officer prepares UC19 correction. Delegation is only `PREPARE_OFFICIAL_RESULT_CORRECTION` in that season/time interval. |
| RM | Assigned Season Manager decides the exact initial result, UC19 correction, D106 proposal or D111 review; exclude every preparer/editor of that proposal/version. These decisions are not delegated. |

Preparation/readability do not imply approval. System Administrator alone has no seasonal business authority. Returned/rejected/withdrawn successor processing must preserve actual contributor history; copying a proposal cannot erase a preparer/editor exclusion. An old confirmed report referenced as official source is not, merely by being referenced, a new correction's preparation event.

Details include server-computed `allowedActions` and safe `blockedReasons` for UI guidance, current Match state/actual times, version/case/Match revisions, source digests, official versus candidate version IDs and necessary reviewer evidence. These hints never replace backend authorization. Internal referee/signature-check references, discrepancy evidence, correction reasons, personnel/editor identities and eligibility evidence do not enter public DTOs. Public lookup/dashboard routes remain PHASE 6; their internal source interface receives only permitted current official facts. Managed current images/fallbacks remain media-owned; no image payload or external API is added. FR-002–004/014/028/053/060–063; SC-007/008/014.

Session view must project the existing direct/delegated correction-preparation capability coherently: extend `backend/src/identity-access/session.service.ts` (`SESSION_PREPARATION_ACTIONS` and `projectSessionPreparationCapabilities`), its DTO/tests and corresponding frontend SessionView types with `PREPARE_OFFICIAL_RESULT_CORRECTION`. Direct capability belongs to Season Manager; delegated capability requires an eligible Results Officer with a current grant. Do not add approval delegation or disclose all grants to unrelated users. The existing regulation-preparation projection must remain correct. Navigation is a hint; every request rechecks live authority.

## Selection, reports and history

| Method and route | Authority/input allowlist | Result and gates |
|---|---|---|
| GET `/results-seasons` | RR in at least one returned season; `page,pageSize,search,state` | Scoped season choices, code/name/state and allowed result responsibilities; never unrelated season internals. Sort code, ID. |
| GET `/seasons/{seasonId}/result-matches` | RR; `page,pageSize,roundNumber,clubId,matchState,resultState,search` | Published stable Match rows with teams/round/current approved allocation, separately labelled actual times, official score if any and scoped work status. Sort round/home code/away code/ID. Draft fixture IDs are excluded. |
| GET `/matches/{matchId}/report` | RR | Match/report case summary, current editable/pending/official references, recorded facts and available actions. Absent case is an explicit empty state, not an invented report. |
| GET `/matches/{matchId}/report-versions` | RR; `page,pageSize,state` | Historical versions ordered number descending/ID; approved history is not current authority by itself. |
| GET `/match-report-versions/{versionId}` | RR, or RC for a correction it may prepare | Saved content, exact report/case/Match revisions, `contentDigest`, `currentBasisDigest`, pending/official distinction and appropriate private evidence. Goals/cards carry their distinct server IDs and resolved appearance IDs. |
| GET `/matches/{matchId}/result-history` | RR; `page,pageSize,action` from published action allowlist | Scoped history, exact before/after source versions, decisions, progression/report-return links and Scheduling reconciliation lineage. Full event traversal, preserving historical labels. |
| POST `/matches/{matchId}/report-versions` | RP; `expectedMatchRevision,expectedCaseRevision?,predecessorVersionId?`; receipt | Create initial Draft or a successor after Returned/Withdrawn/Rejected. Existing Official Result requires UC19. A successor belongs to the existing case and copies identifiable prior content into new child IDs, preserving ancestry/contributor evidence. No state inference. |
| PATCH `/match-report-versions/{versionId}` | RP for initial Draft, RC for correction Draft; `expectedRevision,expectedCaseRevision,reviewedScheduleRevisionId?,content`; receipt on explicit Save | Sparse scalar edits; a supplied child collection replaces that collection as one atomic saved version. Submitted/confirmed versions cannot edit. Return new revision acknowledgement; reload saved detail to obtain generated child IDs. |
| POST `/match-report-versions/{versionId}/validate` | RR/eligible RC; `expectedRevision` and validation paging/filter input below | Saved-content validation only. No auto-submit, progression, official contribution, reservation or approval token. POST retains integrity checks without granting edit rights. |
| POST `/match-report-versions/{versionId}/submit` | RP for initial Draft; `expectedRevision,expectedCaseRevision,expectedMatchRevision,reviewedContentDigest,reviewedBasisDigest` | Server revalidates ended current Match, fact agreement, complete report and no pending D108 gate, then exact saved version → Pending. Stale digests reject. |
| POST `/match-report-versions/{versionId}/withdraw` | Currently authorized originating preparer; `expectedRevision,expectedCaseRevision,submittedVersionId,reason` | Pending initial version → Withdrawn before decision, retaining content. Does not reverse Match progression. |
| POST `/match-report-versions/{versionId}/return` | RM; same target/revision fields plus `reason` | Pending initial version → Returned for supplementation. Content immutable; successor required. |
| POST `/match-report-versions/{versionId}/reject` | RM; same target/revision fields plus `reason` | Pending initial version → Rejected under permitted decision flow; preserve history. No official update. |

`submittedVersionId` must equal the route's version UUID. Every creation/edit uses Open-season and same-Match/version/season gates. Drafts may be incomplete at business milestones, but existing values/relationships must be structurally valid; incomplete does not permit malformed minutes, nonexistent/wrong-scope references or unknown fields. FR-001–022/034/060–063; SC-001/005–008.

Filter enums are explicit: `matchState` is `NOT_STARTED|POSTPONED|IN_PROGRESS|ENDED`; `resultState` is `NONE|UNOFFICIAL|OFFICIAL`; report `state` is `DRAFT|PENDING|CONFIRMED|RETURNED|WITHDRAWN|REJECTED`; correction/review proposal state uses its own typed lifecycle (`APPROVED` instead of report `CONFIRMED`). Season `state` is `OPEN|CLOSED`. `roundNumber` is a positive integer present in that season. Review `sourceKind` is `REGISTRATION_CORRECTION|PLAYER_MASTER_CORRECTION`; `holdState` is the read-only derived `OPEN|RESOLVED`. Empty permitted lists return 200 with an empty array and metadata, not 404. Sorting by a hidden/private field is not allowed.

### Saved report content DTO

| Field | Input/read semantics |
|---|---|
| `actualKickoff,actualEnd` | Nullable draft candidate instants. Actual end greater than kickoff whenever both supplied. Ordinary Save changes only candidates. Effective recorded instants require explicit progression command; no future sporting occurrence can be recorded/submitted. |
| `enteredHomeScore,enteredAwayScore` | Nullable nonnegative integer candidates. Derived scores are read-only and must match before submit/decision. |
| `refereeName,originalReportReference,signatureCrossChecked` | Editable Draft content. A true cross-check records trusted acting account/time; client cannot name verifier/time. Required name/reference/cross-check before submission. Unchecking removes draft confirmation, not historical signed evidence. |
| `discrepancyReason,historicalScheduleRevisionId,reconciliationRequested` | D107/D109 proposal content. When editing any of these fields, pass the reviewed Match detail’s `match.currentScheduleRevisionId` as the top-level `reviewedScheduleRevisionId`. A newer schedule yields `BASIS_CHANGED`; other draft edits do not require the Match revision. Historical reference must be same Match and evidenced. `reconciliationRequested` is an explicit proposal, not release authority. |
| `appearances[]` | Each row: `id?` for an existing row in this version, `playerId,clubId,registrationVersionId,matchPositionCode`. IDs for new rows are server generated. Correct team/season/player/registration; one row/player. Server derives shirt/recorded identity from assessed historical registration/source basis. No client override of official snapshots/name/shirt. |
| `goals[]` | `id?`, `appearancePlayerId,goalTypeId,mainMinute,addedMinute`. Resolve player to the unique appearance in the resulting same-version appearance set; response exposes actual `appearanceId`. This permits one atomic Save of new appearances plus goals without client-generated database IDs. |
| `cards[]` | `id?`, `appearancePlayerId,cardTypeId,mainMinute,addedMinute`; same-version resolution as goals. |

Any supplied child `id` must already belong to this exact version and row family; no cross-version move/reuse. Omitted collection means unchanged, explicit `[]` removes its draft rows subject to the resulting draft's referential coherence. New duplicate-looking goal/card rows get distinct IDs; no player/minute/type uniqueness or content-based merging. Removing a Draft row is an explicit candidate edit, never an implicit remapping/deletion of incompatible events. A correction cannot fictitiously remove a real appearance/event to waive invalidity. Submitted/history child rows are retained. Report event fields do not create suspensions, substitutions, live clock or extra-time/shootout semantics. FR-010–020/031/039/046/054/062.

### Full validation and paged findings

POST validation input is `expectedRevision,page?,pageSize?,category?,severity?,reviewedContentDigest?,reviewedBasisDigest?`; categories are `MATCH,ACTUAL_TIME,SCHEDULE,REGISTRATION,APPEARANCE,GOAL,CARD,SCORE,REFEREE,AUTHORITY,REVIEW`. Result has `versionId,validatedRevision,contentDigest,basisDigest,totalFindings,countsByCategory,countsBySeverity,blockingCount,findings[]` with shared pagination meta. Each finding has stable deterministic `findingId,category,severity,field,code,message,entityId?,playerId?`; show only scoped readable references.

The server computes the complete finding set on the saved version; paging never means only the visible page was validated. For page 2 and later, copy `contentDigest` and `basisDigest` from page 1 into `reviewedContentDigest` and `reviewedBasisDigest`, respectively. If those change while traversing, reject/reload with `BASIS_CHANGED`; do not concatenate incompatible pages or claim full completeness. UI must reach every finding and navigate back to its row/section. No invented business cap on legitimate event count; transport/resource bounds use existing platform policy and visible request errors. Shared bounded `error.details` is for immediate errors, not the authoritative full findings list. Submitting or deciding recomputes all required checks; a previous validation response is not permission. FR-006/021/031/034/060/063; SC-001/005/008.

## Explicit recorded progression and pre-official correction

`Match.actualKickoff/actualEnd` are current typed Results-owned facts under research R01. Valid states are Not started with neither actual instant, In progress with kickoff only, and Ended with both ordered instants. Postponed follows Scheduling's existing released-allocation/approved-return rules. These invariants do not infer progression from a timestamp candidate or clock.

| POST route | RP input; each explicit command uses a receipt | Effect |
|---|---|---|
| `/matches/{matchId}/progression/start` | `expectedMatchRevision,reportVersionId,expectedReportRevision,reviewedScheduleRevisionId,actualKickoff,discrepancyReason?` | Not started → In progress; same editable report receives matching candidates and source basis atomically with Match/history/audit. |
| `/matches/{matchId}/progression/end` | Same revisions/basis plus `actualEnd` | In progress → Ended; uses existing recorded kickoff, never a silent replacement. |
| `/matches/{matchId}/progression/record-completed` | Same revisions/basis plus `actualKickoff,actualEnd,discrepancyReason?` | Late entry records both approved forward transitions in one transaction, with both history facts; no UI/live operation at the original instant required. |
| `/matches/{matchId}/progression/correct-times` | Same revisions/basis plus `actualKickoff,actualEnd?`, mandatory `correctionReason,supportingBasis` and applicable `discrepancyReason` | Before official recognition, correct timestamps while retaining true recorded occurrences; Draft/edit rights and current validation apply. Ended requires both instants; In progress forbids end. Cannot remove a real start/end or change state; use D106 for a false fact. |

Use an editable same-Match report version; submitted content first requires permitted return/withdrawal and successor. Record facts cannot be future at the final trusted-time check; end must follow kickoff. State-preserving time correction revalidates affected kickoff catalog/eligibility; it never silently remaps/deletes events. A pending progression correction blocks changes to reviewed facts. No Official Result or statistics are created. FR-007–011/021–022/033–035/045–048; SC-001/004–008/013.

| Progression-correction route | Input and authority | Effect |
|---|---|---|
| GET `/matches/{matchId}/progression-corrections` | RR; pagination/state | Separate typed proposal history. |
| POST `/matches/{matchId}/progression-corrections` | RP; `expectedMatchRevision,reviewedScheduleRevisionId,reviewedReportVersionId?,proposedState,proposedKickoff?,proposedEnd?,correctionReason,supportingBasis`; receipt | Create Draft in the typed Match progression case. Server captures before-facts; proposed state is only a permitted factual-reversal target. |
| GET/PATCH `/progression-correction-versions/{versionId}` | RR/RP; PATCH `expectedRevision,expectedCaseRevision` and editable proposal fields | Same-Match exact basis; no current facts change. |
| POST `/progression-correction-versions/{versionId}/versions` | RP; `expectedCaseRevision,predecessorVersionId` and explicit revised content; receipt | Successor after returned/rejected/withdrawn processing. |
| POST `/progression-correction-versions/{versionId}/submit` | RP; exact version/case/Match revisions, reviewed content/basis digests | One pending progression correction per Match, independently of report pending limit; begins D108 gates. |
| POST `/progression-correction-versions/{versionId}/approve` | RM; `expectedRevision,expectedCaseRevision,expectedMatchRevision,submittedVersionId,reviewedContentDigest,reviewedBasisDigest`; receipt | Exact independent decision, no Official Result, valid factual reversal and Open state. Match actual facts + pending initial report Returned with typed reason link + revisions/history/audit commit together. |
| POST `/progression-correction-versions/{versionId}/return`, `/reject`, `/withdraw` | RM for return/reject; currently authorized originating RP for withdraw; exact version/case revisions, `submittedVersionId,reason` | Only Pending before decision; no reversal/report-content mutation. Return/withdraw/reject ends pending gate but future work still revalidates current basis. |

Factual reversal permits false Ended → In progress or false started/ended → Not started, never undoing real play. Proposal before/after content is immutable once submitted. Reject post-official/Closed/mismatched basis and self/editor approval. Approval returns any still-pending initial report as a processing transition; new submission requires a validated successor. FR-045–048; SC-001/004–007.

## Initial recognition, UC19 and embedded reconciliation

| Route | Input/authority | Effect |
|---|---|---|
| POST `/match-report-versions/{versionId}/confirm` | RM; `expectedRevision,expectedCaseRevision,expectedMatchRevision,submittedVersionId,reviewedContentDigest,reviewedBasisDigest`; receipt | Initial Pending complete report only, ended Match/no official/no pending reversal. Revalidate current facts, sources and all-editor exclusion; first-freeze, official pointer, full season rebuild/source revision, review effects and audit commit together. |
| POST `/matches/{matchId}/result-corrections` | RC; `expectedMatchRevision,expectedCaseRevision,baseOfficialReportVersionId,correctionReason`; receipt | New correction Draft in existing report case. Copy official content as candidates with new child IDs; explicit current official baseline and reason are proposal content. Old official output stays effective. |
| GET/PATCH `/result-corrections/{requestId}` | RR/RC; PATCH uses report Save shape with exact version/case revisions | `requestId` is the proposed MatchReportVersion UUID, not case ID or HTTP trace. Immutable baseline changes require a genuinely reviewed successor/new intent, never automatic rebase. |
| POST `/result-corrections/{requestId}/versions` | RC; `expectedCaseRevision,predecessorVersionId,baseOfficialReportVersionId,correctionReason`; receipt | Successor after Returned/Rejected/Withdrawn; exact current official basis and ancestry remain distinct. |
| POST `/result-corrections/{requestId}/validate` | RR/RC; saved-version validation paging | Full corrected kickoff/catalog/appearance/score/schedule/source assessment; no current official change. |
| POST `/result-corrections/{requestId}/submit` | RC; exact version/case/Match revisions, `baseOfficialReportVersionId,reviewedContentDigest,reviewedBasisDigest` | Full corrected validation; one pending report version per Match; explicit baseline must still be current. |
| POST `/result-corrections/{requestId}/approve` | RM; exact version/case/Match revisions, `submittedVersionId,baseOfficialReportVersionId,reviewedContentDigest,reviewedBasisDigest`; receipt | Independent exact-baseline recognition; full-season rebuild and all dependent effects atomic. Delegated RC can never approve. |
| POST `/result-corrections/{requestId}/return`, `/reject`, `/withdraw` | RM for return/reject; currently authorized originating RC for withdraw; exact version/case revisions, `submittedVersionId,reason` | Preserve historical content/current official pointer and statistics; successor needed for revisions. |

Reconciliation references/reason are saved and submitted report content, not an unreviewed last-click override. When requested, the independent confirmer must see the exact historical approved revision, erroneous later current revision/decision/no-play evidence and actual times. Valid D109 invokes Scheduling internally, creating current-time reconciliation/release with the exact authorizing report. Failure anywhere rolls back the release and official effects. Ordinary same-day delay does not release allocation. Postponed/unproved validity/wrong Match stays blocked. A later ordinary UC19 reviews current reconciliation revision R3, retains historical R1/R2 and original authorizing V1; it does not treat V1 as current statistical input or silently restore R1. FR-023–044/049–051/059; SC-001–007/010/013/014.

## Persistent eligibility impacts and disposition proposals

Source correction hooks create actual affected causes through owner services, not client-supplied result IDs alone. No browser route creates a fake generic `RESOLVED` flag. Registration keeps source eligibility ownership; Results reviews sporting impact. Closed seasons may receive genuine discovery/hold facts from permitted shared-master correction, but resolving them requires approved reopening.

| Route | Allowlist/authority | Effect |
|---|---|---|
| GET `/seasons/{seasonId}/result-eligibility-reviews` | RR; pagination, `matchId,sourceKind,holdState` | Cause list distinguishes unresolved impact from Draft/Pending/Approved review proposals. Order creation descending/ID. |
| GET `/result-eligibility-reviews/{caseId}` | RR | Typed correction cause, original affected report, current report/source revisions, historical dispositions and current hold reason. No generic audit locator as business identity. |
| POST `/result-eligibility-reviews/{caseId}/versions` | RP; `expectedCaseRevision,predecessorVersionId?,assessedReportVersionId,proposedDisposition,evidence,rationale`; receipt | Draft exact-source review proposal. Source FK/basis comes from case/owning facts; caller cannot create a substitute source. |
| GET/PATCH `/result-eligibility-review-versions/{versionId}` | RR/RP; PATCH exact version/case revisions and editable proposed disposition/evidence/rationale | Draft only; server re-assesses and binds exact source/registration bases. |
| POST `/result-eligibility-review-versions/{versionId}/validate` | RR; saved-version validation paging | Evidence/source/independence/current-basis findings; no disposition. |
| POST `/result-eligibility-review-versions/{versionId}/submit` | RP; exact version/case revisions and reviewed content/source digests | Immutable review proposal; underlying impact already exists independently. |
| POST `/result-eligibility-review-versions/{versionId}/decide` | RM; `expectedRevision,expectedCaseRevision,submittedVersionId,reviewedContentDigest,reviewedBasisDigest`; receipt | Exact independently decided submitted disposition; no new disposition from last-click input. `VERIFIED_NO_IMPACT`, `UC19_REQUIRED` or `UNRESOLVED_OUT_OF_SCOPE`. |
| POST `/result-eligibility-review-versions/{versionId}/return`, `/reject`, `/withdraw` | RM for return/reject, currently authorized originating RP for withdraw; exact version/case revisions, `submittedVersionId,reason` | Proposal processing only. Underlying cause/hold remains unresolved. |

Verified no impact requires evidence that corrected facts do not invalidate the assessed appearance/report/sporting facts. UC19 required remains held after UC19 until a fresh evidenced reassessment. An actual violation without approved remedy remains unresolved; no eligibility waiver, forfeit, sanctions or fictitious appearance/event removal. A current report/source change invalidates an old proposal/no-impact basis. Resolving a cause advances `resultReviewRevision`, not statisticsRevision merely for metadata. D112 restoration requires all holds resolved, exact unchanged summary source identity and every other gate; unrelated `needsReconfirmation` survives. Full summary preparation/confirmation remains PHASE 7. FR-052–058; SC-004–007/009/011/014.

## UC20 internal query shape and freshness

No public/manual UC20 mutation route exists. `StatisticsQueryService` supplies an in-process typed season snapshot for authorized workflow displays and future Public Queries/Reporting adapters: `seasonId,statisticsRevision,currentOfficialReportVersionIds,completeRegularSeason,clubRows,playerRows,standingGroups,consequentialTieGroups,positiveScoringLeaders,positiveCleanSheetLeaders`. Player rows have historical club contribution breakdown from official appearances, no current-club reattribution. Regular-season totals exclude playoff records.

Queries see a coherent revision/source set, not a mixture of report pointer before commit and projections after another commit. `CURRENT` is only returned after current pointer/season/projection sourceRevision checks agree; mismatches fail closed as `DEPENDENCY_UNAVAILABLE` until an admitted controlled restore validation/rebuild resolves them. No GET silently writes projections. PHASE 6/public REST and PHASE 7 report/export/resolution/summary endpoints are not implemented by this contract. FR-036–044/055–058; SC-002/009–012.

## Error and recovery families

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:2aec75abc35d9dd5602ceb8462f72d5e1ee622c55af522c19f4d101db502535b -->

| HTTP/code family | Observable handling |
|---|---|
| 400 `INVALID_INPUT`, `VALIDATION_FAILED` | Malformed/unknown fields, wrong typed values, invalid identifiers/minutes or local structural validation. Keep valid input; request full validation for saved business findings. |
| 401 `AUTH_REQUIRED`, `SESSION_EXPIRED`, `PERMISSION_CHANGED` | Clear all internal in-memory data, including unsent form data and stale session/view capability hints; require login. No automatic write retry after relogin. |
| 403 `ACCESS_DENIED`, existing CSRF/Origin rejection | Valid identity lacks action/independence/integrity. No mutation or private disclosure; reload capabilities when appropriate. |
| 404 existing concealed-not-found family | Missing/unreadable object; do not confirm existence in another season. |
| 409 `REVISION_CONFLICT`, `BASIS_CHANGED`, `STATE_CONFLICT` | Reload/review exact changed target; never silently rebase/reapprove. Distinguish current official baseline change, pending-reversal gate and changed reviewed source with safe blocked reasons. |
| 409 `IDEMPOTENCY_KEY_REUSED` | Same account/action/key with changed normalized intent; do not retry it or mutate its stored outcome. New reviewed intent requires new key. |
| 413/415 | Existing transport/type bounds; explicit corrective feedback, no partial Save. |
| 429 | Existing throttling; no auto-approval retry. |
| 500 `INTERNAL_ERROR` | Safe message/request trace. A transport/response failure can be an unknown outcome; do not promise rollback without evidence. |
| 503 `TRANSACTION_UNAVAILABLE`, `DEPENDENCY_UNAVAILABLE`, `MAINTENANCE` | Unresolved technical outcome/source/maintenance. Preserve intent; use exact same-key reconciliation only when permitted, never infer rollback from one empty receipt read. |

<!-- /coderabbit-ai-generated:v1 -->

Client freezes target/body/key while a receipt-bearing outcome is uncertain, disables conflicting edits and offers explicit same-intent retry or authorized reload/reconciliation. Acknowledged success followed by refresh failure is a refresh recovery state, not failed command. Re-read committed revision/history before allowing a new intent; validation/basis/session conflict stops automatic replay. GET/creation/list absence alone is not proof of rollback. The execution contract defines settlement of in-flight receipts and safe same-intent replay. FR-033–035/060/063; SC-004–008.

## Planned implementation ownership and contract verification

New handlers/services live in `backend/src/match-results/` (`match-reports.controller.ts`, `match-reports.dto.ts`, `match-reports.service.ts`, `match-progression.service.ts`, `progression-corrections.service.ts`, `result-decisions.service.ts`, `eligibility-reviews.service.ts`, `results-execution.ts`, `report-validation.ts`, `report-projection.ts`, `results-dependency-facts.ts`). Statistics lives in `backend/src/statistics-reporting/` (`season-statistics.service.ts`, `statistics-query.service.ts`, `standings-calculation.ts`, `achievement-calculation.ts`, `statistics-dependency-facts.ts`). Scheduling's `schedule-reconciliation.service.ts` owns D109 effects. These are planned paths, not existing files.

Extend existing platform receipt/lock/error/audit allowlists, `app.module.ts`, session preparation projection and typed frontend API/session shapes; preserve PHASE 1–4 behavior. Contract tests must exercise strict field/path/season bindings, current authority and all-editor exclusion, each explicit route/state, full findings traversal, safe public/internal projections, direct API attacks, same-intent replay after changed business state and lost response, delegated preparation versus denied approval, and genuine later-capability unavailability. Actual Chrome/Edge/viewport and unknown-outcome UI evidence follows [quickstart](../quickstart.md) and FR-060/064–066; these written contracts claim no executed PASS.
