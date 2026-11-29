# PHASE 4 Data Model

**Status**: Proposed design with the Plan; no schema/migration is implemented here.
Read [D095 dictionary](../../context/design/architecture.md#scheduling-dictionary), [spec](spec.md) and [execution](contracts/execution.md) together. SQL names use snake_case and Prisma names use the logical names below.

## Common identity, envelope and constraints

- UUID v4 identity for rows; UTC timestamptz(6) for instants, date for Season calendar dates. Technical revisions are positive bigint, start 1, increment on successful mutation; API revisions are decimal strings. Version numbers are positive integers unique within their case.
- Every independent row has id/createdAt. Mutable aggregates add revision/updatedAt. Every version has seasonId/caseId/versionNumber/preparedBy/state/submittedAt?/decidedAt?/decidedBy?/decisionReason?/predecessorVersionId?/revision. Nullable timestamps do not infer a transition.
- Text follows D092 NFC normalization/Unicode length. reason/decisionReason/supportingBasis/evidence summary: at most 2000 Unicode characters; reason required and nonblank for UC14 submission, regeneration and return/rejection. A no-play basis must be positive evidence, not a placeholder statement inferred from no report. Optional references use at most 500 characters. Actor IDs/timestamps are server-produced.
- Each independently approved family has typed Editor(versionId,accountId,firstEditedAt) with composite PK and Account FK. Include preparer and inherited contributors when copying content. These are never client writable.
- Use composite FK contexts (seasonId,id), (caseId,id), (matchId,id) with supporting unique keys; preserve referenced accounts/masters/history through RESTRICT/NO ACTION. No destructive cascade of approved data. UUID existence alone never proves correct season/case.
- Enforce local constraints using DB PK/FK/UNIQUE/CHECK and nonlocal business invariants in the caller transaction with complete guard coverage. Do not use cross-table CHECKs or select a new extension.

## Initial scheduling

| Model | Fields beyond envelope | Keys / milestone constraints |
|---|---|---|
| ScheduleCase | seasonId; currentDraftVersionId?; currentApprovedVersionId?; revision | Unique seasonId. Current pointers composite to same case. Season lock serializes first creation; unique key is final guard. Approved pointer identifies initial approved version, never merely highest number. |
| ScheduleVersion | regulationVersionId?; algorithmVersion?; inputOrderSnapshot?; officialSnapshot? | Same-season regulation FK. Ordered input snapshot is ordered club UUIDs, not replacement of relational fixtures. Method value CIRCLE_V1 denotes exact D093 algorithm. Submitted/approved payload immutable. Snapshot exists at approval and contains only required historical Club/Stadium descriptors and exact source references. |
| ScheduleVersionParticipationBasis | scheduleVersionId; clubId; clubApplicationId; approvedApplicationVersionId; homeStadiumId | Typed relational supporting join, not a new business case. Unique(version,club); exact same-season application/version/club context. Generation binds current approved BM1; final rechecks compare current accepted pointer, regulation and relevant master basis. |
| ScheduleDraftItem | scheduleVersionId; roundNumber; homeClubId; awayClubId; scheduledAt?; stadiumId? | Unique(version,home,away), home != away; both clubs in the selected version basis; round within 1..2(N-1). Generation creates full structure; only allocation nullable in Draft. Submission requires complete allocation. Version-owned item UUID is not a Match UUID. |
| ScheduleVersionEditor | versionId; accountId; firstEditedAt | Composite PK; actual/inherited contributors exclude approval. |

The supporting basis join stores exact references and supplements D095's logical dictionary. inputOrderSnapshot alone cannot carry relational eligibility. Master descriptive snapshot data is selective and schema-versioned; no contact/private BM1 payload is copied into public facts.

officialSnapshot is protected approval-processing metadata populated once in the successful approval transaction, not editable submitted content. Submitted generation/basis/item payload remains byte-for-byte logically unchanged; newly recorded decision snapshot/actor/time do not rewrite it. The submitted reviewedContentDigest excludes these later processing fields.

## Published identity and revisions

| Model | Fields | Keys / invariants |
|---|---|---|
| Round | id, seasonId, number, createdAt | Unique(seasonId,number); 1..2(N-1), created with initial approval. |
| Match | id, seasonId, roundId, homeClubId, awayClubId, approvedDraftItemId, state, currentScheduleRevisionId?, revision, timestamps | Unique(seasonId,home,away), unique approvedDraftItemId, home != away, scoped Round/item/clubs. NOT_STARTED at initial approval. Same-match current revision FK. Stable identity/round/pairing after publication. |
| MatchScheduleRevision | id, matchId, number, scheduledAt?, stadiumId?, allocationState, initialVersionId?, changeVersionId?, officialSnapshot, createdAt | Unique(matchId,number), exactly one typed origin. ALLOCATED requires complete time/Stadium. RELEASED records postponement and retains old allocation as historical context; never reserves capacity. Current pointer belongs to Match. |

Match state codes: NOT_STARTED, POSTPONED, IN_PROGRESS, ENDED. PHASE 4 writes only initial NOT_STARTED and approved NOT_STARTED <-> POSTPONED. PHASE 5 owns actual progression. Do not add official score columns. Defer officialReportVersionId and its actual FK until PHASE 5 creates the referenced report schema; no stub report table or dangling UUID.

Initial approval creates every Round/Match/initial revision, version approval, case pointer, milestone facts, audit and receipt in one transaction. Circular current pointers are inserted after their target rows within that transaction; no incomplete state becomes public. Match currentRevision is physically nullable for insertion but mandatory for a successfully published Match. Read current public time/venue from that pointer, not original DraftItem.

Each approved MatchScheduleRevision has an immutable schema-versioned selective officialSnapshot containing its historical Club names/abbreviations and Stadium code/name plus exact source references. A UC14 allocation to a newly chosen Stadium captures that Stadium's reviewed descriptors in the new revision at approval. Postponement preserves the previous approved descriptors as explicitly historical context. Do not rewrite prior snapshots or substitute current mutable master names to reproduce history; current managed logos retain their separate media policy.

Planning parameters come from the exact initial approval regulation version and stay frozen. Derive occupancy rather than store independently editable duplicate intervals. Only current ALLOCATED revision participates in approved occupancy; historical revisions and current RELEASED allocation do not. Compare historical approved allocations when relevant to the requested interval; actual completion alone does not rewrite their planned boundaries.

## Adjustment and postponement

| Model | Fields | Keys / milestone constraints |
|---|---|---|
| ScheduleChangeCase | seasonId, currentDraftVersionId?, currentAcceptedVersionId?, revision/timestamps | Many cases per season; pointers same case. No unique pending Match constraint across cases. |
| ScheduleChangeVersion | envelope; action; reason?; supportingBasis?; reviewedBasisSnapshot? | Action ALLOCATE or POSTPONE. Submission requires reason and nonempty items; ALLOCATE includes eligible normal change/return. Single action per version; content immutable Pending. Snapshot records relevant source IDs/revisions, not arbitrary authority. |
| ScheduleChangeItem | changeVersionId, matchId, expectedScheduleRevisionId, expectedMatchRevision, proposedAt?, proposedStadiumId? | Unique(version,match); same season. Expected schedule revision belongs to Match. ALLOCATE submission has complete resulting allocation; unchanged existing values are explicitly copied into saved content, never defaulted silently during approval. POSTPONE has no proposed replacement allocation. |
| ScheduleChangeVersionEditor | versionId,accountId,firstEditedAt | Composite PK, actual/inherited contributors. |
| ScheduleChangeDecisionEvidence | versionId,matchId,approverId,checkedAt,summary,reference? | Supporting protected decision child; unique(version,match) for successful decision. Binds same-version item. Current approver evidence for overdue current/last pre-postponement kickoff is mandatory; no uploaded file or separate business workflow. Append with decision; never mutate submitted supportingBasis. |

Decision evidence is technical persistence of existing approved evidence obligations, not an extra domain approval. Failed attempts do not persist success evidence or mutate history/publication. Out-of-range acknowledgement records the exact reviewed item set/current Season date revision in protected decision metadata; a flag cannot acknowledge a different saved version.

## Lifecycle mapping

| Family / source state | Action | Target / restrictions |
|---|---|---|
| Initial DRAFT | edit/validate | DRAFT; revision advances on saved edit; generator structure remains valid. |
| Initial DRAFT | regenerate | Old REPLACED read-only; successor DRAFT with cleared manual values and replacement reason. |
| Initial or change DRAFT | submit | PENDING after current completeness/basis/time/conflict checks. |
| Initial or change PENDING | withdraw | WITHDRAWN by current authorized preparer, before decision. |
| Initial or change PENDING | return/reject | RETURNED/REJECTED by eligible independent approver with reason. |
| RETURNED/WITHDRAWN/REJECTED | revise | Create successor DRAFT; old payload retained. No edit of old submitted content. |
| Initial PENDING | approve | APPROVED and whole publication/freeze; no successor generation after initial approval. |
| Change PENDING | approve | APPROVED and all items applied; affected Match revision advances. |
| Match NOT_STARTED | approved ALLOCATE | NOT_STARTED, complete revised allocation, new time must be future only when changed; overdue unchanged-time venue-only uses positive evidence. |
| Match NOT_STARTED | approved POSTPONE | POSTPONED, current RELEASED revision. |
| Match POSTPONED | approved ALLOCATE | NOT_STARTED, complete future allocation and currently available Stadium, including historical same UUID. |
| Match IN_PROGRESS/ENDED or official result | UC14 decision | Reject. Actual state is not inferred from planned time. |

At most one active version per case, whether DRAFT or PENDING, is enforced through case serialization/partial uniqueness over those states, following its current work pointer. A successor requires ending the Pending transition first. This does not restrict competing distinct change cases per Match. Stale approval returns a conflict and does not automatically terminalize another proposal. No-op allocation proposals with no time/venue/status transition fail validation as not an adjustment.

## Index and migration obligations

- Index child FKs, case/state/version lists, season/round/current Match selection, directed pairing uniqueness, selected Club/application/version joins and MatchScheduleRevision origin references.
- Occupancy queries select current ALLOCATED revisions by shared club/venue and candidate interval. Index relevant Match club/season/current pointers and revision venue/time joins; verify query plans against 380/full-season and declared historical fixtures without premature extension selection.
- Add scheduling tables/guard maps/provider registration together before exposing writers; preserve accepted migrations. Source-presence tests run with actual empty/draft/approved schema, missing provider and injected failures.
- Test wrong-season/case/version/FK origin, deletion rejection, exact pointer ownership and full transaction rollback. Operational/client inputs must not directly assign protected state/editor/actor/current pointers or bypass their owning workflow.
- Explicit isolated fixture tools may prepare controlled states directly under Constitution IV and D090/D097, including protected state, contributor/decision metadata and current pointers needed for tests. Enforce test-environment isolation, database constraints and coherent relationships; this permission never applies to operational startup seeds or production approval bypasses. Prepared states are not evidence that omitted Use Case flows passed: acceptance scenarios requiring real workflows must execute those workflows.
