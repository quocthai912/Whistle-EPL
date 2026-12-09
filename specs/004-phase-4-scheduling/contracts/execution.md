# PHASE 4 Execution and Integration Contract

**Status**: Proposed design. Apply [spec](../spec.md), [model](../data-model.md), D030/D079/D084/D089/D095/D096 and D101-D103. Existing code paths are evidence of reusable seams, not already implemented PHASE 4 handlers.

## Ordered transaction protocol

1. Reuse `HttpBusinessExecutionAdapter` and `BusinessExecutionService`; mutation Origin/CSRF/current session and operation-specific seasonal rights remain mandatory. Reads reuse the current authorized read seam, not mutation CSRF.
2. Discover the whole static/dynamic lock set before mutation, then acquire existing total order: maintenance admission -> applicable system guards -> account/security -> Seasons -> Players if genuinely needed -> Clubs -> Stadiums -> typed cases/versions/Matches -> receipt. Sort deterministic type/ID within groups. Scheduling alone does not add player locks/roster eligibility.
3. Reuse/extract the existing Season & Regulations-owned semantics of `discoverSeasonWithDueRules` and `resolveEffectiveRegulationWithInstant` from `registry-registration/registration-execution.ts`; do not make Scheduling depend on registration workflow internals or invent a second due-rule algorithm. Scheduling writes take exclusive target Season, including waiting-regulation resource discovery. Read-only operations may share applicable guards.
4. Lock selected/affected Club identities and old/proposed Stadium identities exclusively, plus typed group-8 `scheduleCase`, `scheduleVersion`, `scheduleChangeCase`, `scheduleChangeVersion`, `match`. Initial Match rows do not yet exist; exclusive Season plus unique case protects initial creation. Match guard serializes mutable state/current pointer for UC14 and later actual progression.
5. Re-read topology after acquisition and assert coverage. A new earlier resource requires whole acquisition restart/known rollback, never taking it out of order. Cross-season occupancy queries use common Club/Stadium guards; never acquire another Season after Club/Stadium acquisition. Same-season serialization does not replace cross-season resource guards.
6. For critical approvals, resolve the normalized request's receipt now, after current session/action access checks and before first-execution business checks. A matching receipt returns its currently permitted outcome without due-regulation activation, PENDING/current-basis/future-time or source-availability business checks. Discovery/intent construction must not perform those first-execution predicates. Only an absent receipt proceeds to the remaining steps; reused key with changed intent fails.
7. On first execution only, resolve due regulations in the same caller-owned transaction. On business incompatibility respect existing terminal activation semantics; on technical unavailability fail closed and roll back. Re-sample trusted time and authority after waits and before final effects; a pre-wait timestamp cannot prove future kickoff/delegation validity.
8. For new execution, verify exact content/version/revision/source basis, current Open state, full independent authority/all-editor exclusion, Match eligibility, D101 future rules, no-play evidence, D103 continuous/new venue use and all conflicts. Failure applies no requested sporting effect.
9. Commit all business rows/current pointers/publication effects, decision evidence/history, required audit and receipt in the same transaction. No called module independently commits. A failure after an intermediate item rolls back the whole proposal.

Fresh final checks use trusted current time. At most three total attempts for confirmed rolled-back transient errors; no retry on stale/state/auth/input conflicts. Uncertain commit outcome uses same-intent receipt lookup before considering execution again. Existing foundation maintenance admission covers all writers and restore consistency.

## Idempotency contract

Extend existing strict receipt action map with `SCHEDULE_INITIAL_APPROVED` and `SCHEDULE_CHANGE_APPROVED`; target exact submitted version UUID. Bind expected version revision, reviewed content/basis digests, canonical normalized no-play evidence/acknowledgement digest and exact action. Raw evidence remains private in the decision record; receipt response is the existing bounded acknowledgement.

Compute intent only from immutable validated request/reviewed target, never changing decidedAt/now/new publication state. After current-access/session checks, resolve matching receipt before new-execution state/future/basis checks. Otherwise replay would fail merely because the first approval changed state or time passed. Same account/action/key/content within 24 hours returns the stored result without new effects; changed-content reuse rejects. After retention, business version/state constraints still prevent duplicate approval. Duplicate ordinary submit/edit uses state/expectedRevision, with no second transition/audit.

Returning a receipt requires current relevant read/operation scope; role loss or season removal cannot disclose old private evidence. Receipt recovery is not a new sporting decision and does not require the already-approved target still to be PENDING. Existing response allowlists and auth-revision semantics remain intact.

## Allocation algorithm and race handling

- Load every candidate item/current revision under affected Match guards. Reject wrong-season/stale/noneligible item before mutation. Collect the old affected allocation set A and proposed allocation set B.
- Validate B internally and against unaffected approved current ALLOCATED revisions excluding A as a complete set. Compare half-open Club and buffered Stadium intervals from each owning season's frozen parameters; never apply the candidate season's duration/buffers to another season's allocation.
- Club conflict keys are the same Club UUID regardless home/away or season. Stadium conflict keys are the same shared Stadium UUID. Exact endpoint adjacency passes. Current RELEASED revisions and historical superseded allocations reserve nothing.
- Pending competing proposals reserve neither capacity nor workflow priority. First successful approval changes affected Match revisions; stale competing requests return BASIS_CHANGED/REVISION_CONFLICT and apply none. Disjoint unchanged Match basis survives unrelated edits but receives current conflict/source checks.
- Time-only same-venue continuation at a discontinued Stadium is permitted only from current unreleased approved commitment. Different venue or any post-postponement return needs current available Stadium. Discontinued approved Club identity remains; no replacement Club permission is inferred.
- Started/ended/official-result predicates come from current authoritative Match/Results-owned facts when available. PHASE 4 does not introduce results tables. If a results capability is truly absent, do not invent official results; positive no-play evidence for overdue time is still mandatory. If introduced eligibility facts are unavailable, block the decision.

## Source discovery and adapters

Replace descriptors' single undifferentiated relation list with static owned introduction relations, required shared prerequisites, writer/provider signals. Use one evaluator for startup/runtime; relation names never come from requests.

| Observed source | Required outcome |
|---|---|
| Successful catalog; no report-owned relation/writer/provider; Scheduling Match exists | Official-result capability VERIFIED_NOT_INTRODUCED; no fake empty provider. |
| Any report-owned relation/writer/provider exists | Complete owned report schema plus shared Match and actual functioning provider required. |
| Partial introduced schema, missing provider/prerequisite, malformed result or provider failure | UNAVAILABLE; dependent writes reject, never downgrade to absence. |
| Catalog failure or unrecognized/duplicate relations | UNAVAILABLE; no positive absence inference. |
| Scheduling source introduced with real provider, before initial approval | KNOWN with null initialApprovalVersionId/frozenAt/structure/planning and empty affectedScheduleVersionIds. |
| Scheduling initial approval exists | Actual exact approved milestone, immutable structure/planning and basis/version list. |

Register actual Scheduling provider/writer in `app.module.ts` alongside schema exposure. Expand typed master-impact references and scheduling pending-work contributions using owner contracts; do not claim complete season-summary/closure/public readiness before later required owners exist. Preserve accepted registration provider behavior. Make future-owner FK addition with PHASE 5 explicit rather than creating stub source tables.

## Audit, snapshots and downstream reads

Audit generation/replacement/submission/withdrawal/return/rejection/initial approval/adjustment/postponement/return with exact target, actor/time, reason and allowed before/after. Bind D094 object-read scope and safe metadata; no audit export or general audit editing. No-play evidence and personnel/contact metadata never enter public projection.

Current schedule reads use Match.currentScheduleRevision; initial approved version supplies historical structural basis. Retain exact approved BM1/regulation references and selective names/venue descriptors. BM1 correction affects new reviewed basis, never silently rewrites previous Match venue. Current managed logos/fallbacks remain media-owned and are not copied into frozen historical image blobs.

Required integration evidence includes real freeze versus Draft, due activation/freeze race, discontinued-master race, independent readers observing no half-applied publication and dependency source introduction/failure. All are planned checks, not results claimed by these contracts.
