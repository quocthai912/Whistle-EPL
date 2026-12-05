# PHASE 4 REST Contract

**Status**: Proposed with [Plan](../plan.md); no endpoint is implemented by this file. Paths below are relative to `/api/v1`. Reuse D085/D096 and existing PHASE 1-3 transport contracts.

## Shared transport and visibility

- UUID v4 IDs, positive decimal-string revisions, integer content-version numbers, UTC Z instants; Vietnam wall-time conversion belongs at the UI boundary. Unknown properties/enums, invalid nested types, duplicate item IDs and excessive JSON reject under existing parser limits. Do not increase global limits silently.
- Protected reads require current session/object-season responsibility. Mutations require Origin/CSRF/session plus exact operation rights; no business mutation via GET. Use the existing response `{data,meta?,requestId}`, bounded safe errors, status mapping and no sensitive diagnostics.
- Lists: page default 1, pageSize default 20, allowed 20/50/100, max 100; stable sort with ID tie-break. Version ordering is by versionNumber then ID; fixture ordering roundNumber/homeClubCode/ID, current Matches roundNumber/homeClubCode/ID, change lists createdAt/ID. Filters/sorts are allowlisted and exact season scope enforced.
- 400 INVALID_INPUT/VALIDATION_FAILED, 401 missing/expired/changed session, 403 current disallowed actor, 404 absent/nondiscoverable target, 409 REVISION_CONFLICT/STATE_CONFLICT/BASIS_CHANGED/IDEMPOTENCY_KEY_REUSED, existing payload-too-large status, 503 MAINTENANCE/DEPENDENCY_UNAVAILABLE. No business failure is a successful decision response.
- Write acknowledgements use `{id,revision,relatedId?}` and subsequent authorized GET, not echoed raw evidence. Critical approvals marked R require Idempotency-Key and existing 24-hour replay behavior. Server requestId is unrelated to command key.
- Reject client state, identity/current-pointer edits, editor/actor/timestamp/permission/publication fields and forbidden pairing/round/home-away changes. Capabilities returned by GET are current UI hints, never final authority.

## Initial schedule routes

| Method/path | Actor / input | Response and checks |
|---|---|---|
| GET /schedule-seasons | Current Scheduling Officer/Season Manager or valid UC14 delegated seasonal scope | Readable permitted Season IDs/codes/names/state and workflow capabilities; no administrator-only business access. |
| GET /seasons/{seasonId}/schedule-references | Current responsible Scheduling Officer/Season Manager | Paged `data` array of approved-current, available BM1 Club selections `{id,code,name,homeStadium:{id,code,name}}`, with standard pagination metadata, code/ID ordering and pageSize 20/50/100. Excludes discontinued Club/registered-ground selections and all private BM1 content. Supports the approved UI selection without granting registration read authority. Added during T015 integration, 2026-12-02. |
| GET /seasons/{seasonId}/schedule-versions | Authorized internal seasonal reader; state/page/pageSize | Safe summaries/current Draft and initial-approved markers, never merely latest version as official. |
| POST /seasons/{seasonId}/schedule-versions | Scheduling Officer; selectedClubIds, optional predecessorVersionId, replacementReason when successor | Create/generate new initial Draft using approved algorithm/current source basis. Only while no initial approval; existing editable Draft conflicts unless explicit regenerate action. Predecessor must be same case eligible returned/withdrawn/rejected. |
| GET /schedule-versions/{versionId} | Internal responsibility | Exact saved revision, generation basis, contributors, content summary, permitted actions, source drift findings and safe descriptor metadata. |
| GET /schedule-versions/{versionId}/items | Same reader; round/club/validation-state filter and pagination | Allocation items with immutable fixture identity and BM2 names; filtered page is not full validation scope. |
| PATCH /schedule-versions/{versionId} | Scheduling Officer; expectedRevision, items array of itemId/scheduledAt-or-null/stadiumId-or-null | Save sparse allocation edits only in current editable Draft; changes apply atomically and advance version revision. Unknown/missing item IDs reject. Missing/conflicting allocation may persist Draft, but invalid field types/IDs never persist. |
| POST /schedule-versions/{versionId}/regenerate | Scheduling Officer; expectedRevision, selectedClubIds, replacementConfirmed=true, reason | Atomic successor generation/replacement, clear manual allocation/re-suggest grounds. Replaced version read-only; failed generation preserves old Draft. |
| POST /schedule-versions/{versionId}/validate | Current authorized object reader/eligible initial approver or preparer; expectedRevision | Full saved-content validation result; no capacity reservation, submission or publication. POST retains Origin/CSRF checks without granting edit/submit rights. |
| POST /schedule-versions/{versionId}/submit | Scheduling Officer; expectedRevision | Recompute complete validation, current basis/time; PENDING and private. Duplicate/stale state cannot submit twice. |
| POST /schedule-versions/{versionId}/withdraw | Current authorized preparer; expectedRevision, submittedVersionId | PENDING only, no decision yet; preserve immutable content/history. |
| POST /schedule-versions/{versionId}/return or /reject | Independent assigned Season Manager; expectedRevision, submittedVersionId, reason | PENDING only; reason nonblank; delegated initial authority not permitted. |
| POST /schedule-versions/{versionId}/approve (R) | Independent assigned Season Manager; decision input below | Exact whole version; current source/future/conflict/availability checks, atomic official Match creation/publication/freeze/audit/receipt. |
| GET /schedule-versions/{versionId}/history | Current object-read authority; pagination | Protected permitted transitions/reasons/people/time/version references; no history write/export endpoint. |

Generation response is a minimal acknowledgement; fetch detail/items afterward. Regeneration from a new club set always clears entered time/venue, not just changed pairs. All selected clubs must have approved current BM1 basis; no roster-count or intake-window replay gate.

For POST initial versions, selectedClubIds is required for first generation. With an eligible predecessorVersionId, create a copied successor retaining its allocation/structure for correction; reject selectedClubIds in this copy mode. A changed club set requires the explicit regeneration/replacement flow and confirmation, not silent loss or carry-forward of manual values. No successor can be created while that case still has a Pending version.

## UC14 routes

| Method/path | Actor / input | Response and checks |
|---|---|---|
| GET /seasons/{seasonId}/schedule | Authorized internal scheduling reader; round/club/state/date filters, pagination | Current published Matches/current revisions only, or explicit no-published-schedule state. Internal selector for UC14, not complete public UC15. |
| GET /seasons/{seasonId}/schedule-adjustment-requests | Current internal responsibility | Versioned cases/summaries and permitted actions; no resource reservation. |
| POST /seasons/{seasonId}/schedule-adjustment-requests | Scheduling Officer; action ALLOCATE/POSTPONE, reason, items, supportingBasis? | New typed Draft/case, permits same Match in other cases. Every item same season. |
| GET /schedule-adjustment-requests/{requestId} | Authorized seasonal reader/eligible approver | Exact versions and current Draft/PENDING/accepted pointers; private content/evidence as permitted. |
| PATCH /schedule-adjustment-requests/{requestId}/draft | Scheduling Officer; expectedRevision, versionId, action/reason/supportingBasis/items | Current Draft only; immutable submitted versions cannot be edited. Preserve entered valid corrections. |
| POST /schedule-adjustment-requests/{requestId}/versions | Scheduling Officer; predecessorVersionId, expectedRevision, revised draft content | Explicit successor after return/withdraw/reject, inherits actual contributors; stale approval alone does not automatically withdraw proposal. |
| POST /schedule-adjustment-requests/{requestId}/validate | Current authorized object reader/eligible UC14 approver or preparer; versionId, expectedRevision | Full proposed set findings; no reservation/public change. POST retains Origin/CSRF; delegated reviewers need currently valid scope and receive no preparation right. |
| POST /schedule-adjustment-requests/{requestId}/submit | Scheduling Officer; versionId, expectedRevision | Complete saved proposal/time/basis/conflict validation, then immutable PENDING. |
| POST /schedule-adjustment-requests/{requestId}/withdraw | Authorized preparer; submittedVersionId, expectedRevision | Withdraw pending before decision. |
| POST /schedule-adjustment-requests/{requestId}/return or /reject | Independent direct manager/valid delegated UC14 officer; submittedVersionId, expectedRevision, reason | Scope/current validity/all-editor separation checked. |
| POST /schedule-adjustment-requests/{requestId}/approve (R) | Same independent approver; decision input | All items or none; allocate/release and update same Match identities/current pointers, decision/audit/publication/receipt together. |
| GET /schedule-adjustment-requests/{requestId}/history | Authorized responsibility, pagination | Exact before/after/reason/decision evidence/source revision history, filtered by current read authority. |

Item input has matchId, expectedScheduleRevisionId, expectedMatchRevision; ALLOCATE also has complete resulting proposedAt/proposedStadiumId. POSTPONE has neither replacement field. The server binds current source/version context rather than trusting arbitrary source UUIDs from clients. Retaining a time explicitly is distinguishable from a missing required value.

`supportingBasis` is optional text: omission preserves an existing Draft value on PATCH;
explicit `null` clears it. Create/successor accept `null` as absent optional text. Non-null
values retain the existing nonblank/2000-character validation. This transport clarification
was verified during T025–T026 UI integration on 2026-12-05; it adds no evidence requirement.

UC14 create (`POST /seasons/{seasonId}/schedule-adjustment-requests`), Draft edit
(`PATCH /schedule-adjustment-requests/{requestId}/draft`) and successor creation
(`POST /schedule-adjustment-requests/{requestId}/versions`) also accept an optional
UUID v4 `Idempotency-Key` header using D084 24-hour exact-intent receipt replay
(`SCHEDULE_CHANGE_CREATED`, `SCHEDULE_CHANGE_EDITED`, `SCHEDULE_CHANGE_COPIED`),
allowing safe same-key retry after unknown save outcomes without creating duplicate
cases or versions. Their audit history records retain a canonical committed-revision
`contentDigest` in `after` (and `before` on edit) — plus `after.commandKey` when an
`Idempotency-Key` header was supplied — so read-only reconciliation can verify the exact
command and committed revision even after later edits advance the Draft.

## Exact approval intent

Initial approval carries expectedRevision, submittedVersionId, reviewedContentDigest and reviewedBasisDigest, plus acknowledgedOutsideSeasonItemIds (possibly empty). UC14 approval carries the same fields plus noPlayEvidence entries `{matchId,summary,reference?}`. Digests are server-issued saved-content/basis identifiers from the reviewed GET and must match that exact target; acknowledgement must cover every currently out-of-range affected item. Compare current relevant Season date/source revision; new deviations or drift require reload/review, not automatic acknowledgement.

At current approval time overdue items require positive evidence, even when submission happened before kickoff. Decision checkedAt/approver come from trusted execution, not the request. Raw evidence remains in protected decision storage; a canonical normalized digest enters the receipt intent. Never include dynamically generated current time/current publication in the command intent digest, so an exact post-success replay remains identical. Resolve receipt before first-execution state/time predicates; current access is checked before any receipt response.

If new evidence becomes necessary while reviewing, the approver can supply it as decision metadata without mutating submitted content. A changed submitted/source basis needs successor review/resubmission; a changed decision-input intent needs a new key only after any prior unknown outcome is resolved.

## Complete validation response

Validation endpoints return normal typed `data`: versionId/revision, currentBasisDigest, totalFixtures, errorCount/warningCount, isComplete/isValid, and fixture-grouped findings. Each group identifies itemId or Match ID plus round/club labels and findings `{field,code,message,severity,relatedItemIds?}`. Resource conflicts include authorized conflicting fixture labels and intervals; for another inaccessible season expose only a generic occupied-resource finding, never its private identity/content.

For the bounded full initial schedule return all up to 380 fixture groups in one result; UI may page/filter them locally. All findings remain reachable. Do not use the shared 64-entry error.details channel for whole validation. Findings bind exact saved revision and the current observed basis; they are informative and never proof that a later submission/approval remains valid. No persisted validation token or capacity reservation is introduced.

Internal saved version detail and item pages are paginated normally. A 409/400 submission error can return a bounded summary with version identity; the client refreshes complete validation through the dedicated endpoint. Whole-schedule validity never depends on a visible page or client-side checks.

## Public projection boundary

Provide a scheduling-owned projection function for published current Match identity/round/clubs/time/Stadium/status and existing permitted logos/fallbacks. Verify it against real data without building full UC15 routing/screens. Postponed old time is labelled previous schedule, never a proposed replacement. Restrict internal reasons/evidence/personnel/contacts. Later PHASE 6 public endpoints reuse this owned projection; no parallel source of schedule truth.
