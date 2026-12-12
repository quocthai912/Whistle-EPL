# PHASE 5 Data Model

**Status:** APPROVED technical design as part of the Team Leader's Plan approval on 2026-12-10; see [approval evidence](approval.md). No schema, SQL or migration was executed. Read with [spec](spec.md), [research](research.md), [Results](../../context/use-cases/results.md), [D095 dictionary](../../context/design/architecture.md#results-and-projections-dictionary), [Scheduling D109](../../context/use-cases/scheduling.md#d109---result-approved-reconciliation-of-erroneous-later-schedules) and [Publication D110/D112](../../context/use-cases/publication.md#d110---unresolved-eligibility-impact-review-and-finalization-readiness). D104–D112 remain the approved policy owners.

This document selects physical-model details under those policies. Logical names map to snake_case PostgreSQL relations. Constraint IDs C01–C42 below are the finite verification registry: model-table references identify their coverage; task descriptions must reproduce the applicable quoted clauses rather than infer a second rule set.

## Types, envelopes and enforcement

`U` = UUID v4; `Z` = UTC timestamptz(6); `D` = calendar date; `B` = boolean; `I` = PostgreSQL integer; `L` = bigint; `T(n)` = normalized text of at most n Unicode code points; `J` = schema-versioned JSONB with an explicit allowlist. `?` means physically nullable. References are typed foreign keys, not unrestricted JSON object IDs. Decimal-string revisions at the API boundary represent the same bigint values. No score, added-time or actual-duration business maximum is inferred from a storage type. [C01–C03]

Independent rows have `id U, createdAt Z`; mutable aggregates add `revision L = 1, updatedAt Z`. Each version has `seasonId U, caseId U, versionNumber I, preparedBy U, state, submittedAt Z?, decidedAt Z?, decidedBy U?, decisionReason T(2000)?, predecessorVersionId U?, revision L = 1`. DRAFT has no submit/decision metadata; submission records submittedAt once; authorized decision/return/reject/withdraw processing records its server actor/time, retaining earlier submission. Return/reject requires a reason. Server recording times and actors are protected. Each version family has its own typed `Editor(versionId U, accountId U, firstEditedAt Z)` composite primary key, including the preparer and inherited content contributors. [C01–C04]

Text uses D092 NFC and Unicode-code-point length; names use name whitespace normalization, while multiline reasons/evidence preserve line breaks. Required text is nonblank: names 1–200, references 1–500, reasons/evidence/rationale 1–2000 at their required milestone. Optional text is absent/null rather than a fake required value. Draft content may be incomplete; any child row that exists must already have valid types and local references. [C02, C10, C22]

Use PK/FK/UNIQUE/CHECK for local invariants; partial uniqueness for pending slots; protected immutable-content guards and deferred final-state constraint triggers for cross-row pointer/origin coherence where needed. Owning-service validation and the D096 caller-owned transaction enforce temporal eligibility, score aggregation, independent people, current authority and source freshness. A cross-table CHECK or plain UUID FK cannot establish those facts. No new database extension is selected. [C03–C04, C16, C31, C40]

## Current Match facts and immutable report content

| Model / owner | Planned fields and persistence | Coverage |
|---|---|---|
| Existing Match / shared stable identity; Results owns actual fields | Retain `seasonId, roundId, homeClubId, awayClubId, approvedDraftItemId, initialVersionId, state, currentScheduleRevisionId?, revision`. Add `actualKickoff Z?, actualEnd Z?, officialReportVersionId U?`. Existing Match revision binds schedule and actual-fact changes. Scoped official FK `(id, officialReportVersionId)` targets `(matchId,id)` on MatchReportVersion. | C03, C05–C07, C12 |
| MatchReportCase / Results | `seasonId U, matchId U`, `currentDraftVersionId U?`, revision/timestamps; unique Match. Case supplies immutable Match/season context. A current-draft pointer selects the editable work; it is not the official pointer or a pending-state inference. | C03, C08 |
| MatchReportVersion / Results | Version envelope plus `matchId U`, `baseOfficialReportVersionId U?`, `correctionReason T(2000)?`, `actualKickoff Z?, actualEnd Z?`, `regulationVersionId U?`, `enteredHomeScore I?, enteredAwayScore I?`, `refereeName T(200)?`, `originalReportReference T(500)?`, `signatureCheckedBy U?, signatureCheckedAt Z?`, `officialSnapshot J?`. State codes below. Unique `(caseId,versionNumber)`, `(caseId,id)`, `(matchId,id)`, `(seasonId,id)`; scoped case and predecessor/baseline references. | C02–C04, C08–C13, C22–C23 |
| MatchReportScheduleBasis / Results | `reportVersionId U` PK, `matchId U`, `reviewedScheduleRevisionId U`, `historicalScheduleRevisionId U?`, `discrepancyReason T(2000)?`, `reconciliationRequested B = false`. Mandatory reviewed revision whenever the row exists; create with the report's known published context. Historical basis becomes mandatory for requested D109 reconciliation. All schedule references belong to the Match. | C03, C09–C10, C14, C23, C32–C33 |
| MatchReportVersionEditor / Results | Typed editor join using the common definition. Server records contributors on real edits and carries inherited contributors into copied successors. | C04 |

Match current actual times are the sole recorded occurrence source. Report times are candidates until explicit actual recording; saving or submitting ordinary content does not assign Match times. Pre-official explicit recording uses an editable Draft basis and never edits a submitted report. Initial submission/confirmation requires candidate times to agree with current recorded facts. An approved UC19 candidate may change them, but changes current Match facts only within the official approval transaction. Typed action-specific before/after history/audit records old/new state and times, affected Match/report/correction references, actor, recording time and reason where required. No second current progression pointer or event-sourced aggregate is added. [C04, C06–C07, C10, C31]

| Recorded Match state | Current actualKickoff | Current actualEnd | Meaning |
|---|---|---|---|
| NOT_STARTED or POSTPONED | null | null | No recorded actual occurrence; postponement remains Scheduling-owned. |
| IN_PROGRESS | required | null | Explicitly recorded start. |
| ENDED | required | required, strictly after kickoff | Explicitly recorded end; still not an Official Result. |

These combinations are C06. Future-time checks use trusted current time at the final decision; historical fact storage is not validated with a permanently moving database CHECK. Initial creation/backfill must not invent actual times for existing unplayed Matches. [C05–C07]

## Appearances, events and milestone completeness

| Model / owner | Planned fields and keys | Coverage |
|---|---|---|
| Appearance / Results | `reportVersionId U, playerId U, clubId U, registrationCaseId U, registrationVersionId U, shirtNumber I, matchPositionCode T, recordedName T(200)?, officialSnapshot J?`. Unique `(reportVersionId,playerId)` and `(reportVersionId,id)`. Exact registration version is scoped to its registration case; its case supplies player/club/season context for the nonlocal check. Position FK uses the existing controlled catalog. | C02–C04, C15–C17, C23 |
| GoalEvent / Results | `reportVersionId U, appearanceId U, goalTypeId U, mainMinute I, addedMinute I`. Composite `(reportVersionId,appearanceId)` FK; catalog-version coherence also enforced. UUID event identity remains stable while editing that Draft. | C03–C04, C18–C21 |
| CardEvent / Results | `reportVersionId U, appearanceId U, cardTypeId U, mainMinute I, addedMinute I`. Same-version Appearance FK and applicable card catalog. | C03–C04, C18–C20 |

An incomplete report can omit appearance/event rows and required scalar content. It cannot save an existing child row with missing mandatory IDs or invalid local values. Applicable registration is assessed using corrected historical facts at actual kickoff, with inclusive start/exclusive end. Later transfer does not substitute current membership or rewrite historical snapshots. [C10, C15–C17]

At submit/confirm require both actual instants, same-Match schedule basis, applicable kickoff catalog, entered scores, nonempty two-team appearance lists, exactly one report-position GK per team, valid events and referee/signature basis. For UC19 also require exact current official baseline and nonblank correction reason. No mandatory eleven-player count, formation, substitutions, disciplinary result, extra-time/shootout or scan is added. [C10–C13, C16–C22]

Own-goal credited club and personal-goal exclusion derive from the appearance's club and immutable applicable GoalType meaning. They are not separately editable competing columns. Event tuples are not uniqueness keys: two genuine equal-looking events retain different UUIDs; replay/edit of the same identified event cannot create another. [C18–C21]

## Progression-correction workflow

| Model / owner | Planned fields and keys | Coverage |
|---|---|---|
| MatchProgressionCorrectionCase / Results | `seasonId U, matchId U`, revision/timestamps, current work/accepted-version pointers as applicable; unique Match and scoped version pointers. Separate from report/UC19 cases. | C03, C24 |
| MatchProgressionCorrectionVersion / Results | Envelope plus `matchId U, expectedMatchRevision L, reviewedReportVersionId U?, reviewedScheduleRevisionId U`, `beforeState, proposedState`, `beforeKickoff Z?, beforeEnd Z?, proposedKickoff Z?, proposedEnd Z?`, `correctionReason T(2000)?, supportingBasis T(2000)?`. State/time combinations use C06; the reviewed existing Match/schedule context and before facts are bound when preparing. Reason/evidence mandatory at submission. | C02–C04, C06, C24–C26 |
| MatchActualTimeCorrection / Results (PR #285 implementation refinement) | Private append-only evidence for timestamp-only corrections preserving actual occurrences: `id U, matchId U, reportVersionId U, recordedBy U, recordedAt Z, beforeMatchRevision L, afterMatchRevision L, beforeKickoff Z, beforeEnd Z?, afterKickoff Z, afterEnd Z?, reason T(2000), supportingBasis T(2000)`. Scoped `(matchId,reportVersionId)` FK; Account FK; unique `(matchId,afterMatchRevision)`. After revision is before+1; end presence is preserved and each end follows its kickoff. UPDATE/DELETE is rejected. Audit/history exposes only `timeCorrectionId` with bounded before/after facts; raw evidence stays in Results. Created in the same transaction as report candidates, Match revision, audit and receipt. | C02–C04, C06, C23; D106; FR-004/045 |
| MatchProgressionCorrectionVersionEditor / Results | Typed editor membership; exclude all actual/inherited preparers/editors at decision. | C04, C25 |
| MatchReportProgressionReturn / Results | `reportVersionId U` PK, `correctionVersionId U`, `matchId U`, server `createdAt Z`; scoped same-Match links. The correction must be independently approved; this identifies the processing return, not new report content. | C03, C26 |

A PENDING reversal and PENDING initial report occupy different pending slots. Reversal approval updates Match facts/state, processes report return, links the reason, advances affected revisions and records history/audit atomically. Returned submitted content remains immutable; a successor Draft carries candidate content for revalidation. Clearing false start/end does not delete candidate events or assert they are true. Timestamp-only edits preserving occurrence still respect Draft/Pending/Official gates. [C07, C24–C26, C31]

## Official source, frozen rules and projections

| Model / owner | Planned fields and keys | Coverage |
|---|---|---|
| SeasonResultFreeze / Results publishes; Regulations consumes | `seasonId U` PK/FK, `firstOfficialReportVersionId U`, `firstConfirmedAt Z`, `rankingRegulationVersionId U`, `createdAt Z`. Same-season confirmed report and immutable approved regulation. Frozen win/draw/loss points, ranking order and Q/R derive from that exact regulation version, not a mutable copy. Insert once under season lock. | C03, C27–C28 |
| Existing Season / Statistics and review coordination | Retain `statisticsRevision L = 0`; add `resultReviewRevision L = 0`. Both nonnegative, independently advanced by their owning effects; neither is an approval flag. | C03, C31, C38 |
| ClubSeasonStats / Statistics & Reporting | Composite PK `(seasonId U,clubId U)`; `played I,wins I,draws I,losses I,goalsFor I,goalsAgainst I,goalDifference I,points L,sourceRevision L`. Signed 64-bit points preserve the approved signed-integer scoring-rule range; JSON boundaries use decimal strings for exact points. Full rebuild covers approved season participants, including zero-contribution clubs. | C03, C28–C29, C31 |
| PlayerSeasonStats / Statistics & Reporting | Composite PK `(seasonId U,playerId U)`; `goals I,cleanSheets I,sourceRevision L`. Rebuild covers players appearing in current official reports, including zero-contribution appearances. There is no currentClubId. Historical club breakdown queries exact report/registration sources. | C03, C28, C30–C31 |

The freeze provider returns all relevant historical CONFIRMED report references so its immutable first report remains included after correction. The calculator separately selects only Match current official pointers. Kickoff catalog regulation and first-confirmation ranking regulation are different explicit bases. [C11–C12, C27–C28]

After every official confirmation/correction, advance statisticsRevision once and rebuild both projection families with that sourceRevision in the same transaction. Expected source identity includes the current Match/report map and frozen ranking basis; projection revision equality alone does not prove post-restore correctness. An empty revision-zero season can derive genuine zero views from approved participants; after official sources exist, missing/stale rows cannot be silently coalesced into successful current statistics. Rank/award/tied-group values are derived through one Statistics interpretation, not independently editable outcome tables. [C28–C31]

## Scheduling reconciliation and lineage

| Model / owner | Planned fields and keys | Coverage |
|---|---|---|
| MatchScheduleReconciliation / Scheduling | `matchId U, seasonId U, historicalScheduleRevisionId U, erroneousScheduleRevisionId U, authorizingReportVersionId U, approvedBy U, reason T(2000), supportingBasis T(2000), createdAt Z`. All exact references same Match/season; historical and erroneous revisions are distinct. Authorizing report is the independently confirmed UC18/UC19 version. | C02–C03, C23, C32–C33 |
| Existing MatchScheduleRevision / Scheduling | Add `reconciliationId U?` with unique origin linkage. Retain existing initial/change origin fields, immutable selective snapshot, number/time/stadium/allocation fields. Exactly one of initialVersionId/changeVersionId/reconciliationId is present. A reconciliation-origin revision is current-time RELEASED; retained time/venue describes labelled history. | C03, C23, C32–C33 |

Initial approval of an anomalous report reviews the erroneous current revision and proved valid historical basis. Approval creates the reconciliation and its new released revision, then updates the current pointer within the same result transaction. A subsequent ordinary UC19 proposal reviews that new current revision; it does not copy the old report's formerly-current revision or replace the reconciliation's authorizing report. Final-state FK/state checks must support this atomic insertion order without relaxing completed-state invariants. [C14, C31–C33]

## Persistent eligibility causes, review versions and summary holds

| Model / owner | Planned fields and keys | Coverage |
|---|---|---|
| PlayerMasterCorrectionBasis / Registry & Registration | `playerId U, sourcePlayerRevision L, correctedFacts J, correctionReason T(2000), recordedBy U, recordedAt Z`. Immutable typed provenance created with a genuine D036 source correction. Unique `(playerId,sourcePlayerRevision)`; snapshot records before/after relevant source facts. Not a new source approval workflow. | C02–C03, C23, C34, C37 |
| ResultEligibilityReviewCase / Results | `seasonId U, matchId U, affectedReportVersionId U`, XOR `registrationCorrectionVersionId U?` / `playerMasterCorrectionBasisId U?`, `currentDecisionVersionId U?`, revision/timestamps. Preserve original affected report and cause; scoped same-case current approved decision pointer. Separate uniqueness per nonnull cause branch over `(matchId,affectedReportVersionId,sourceCauseId)`. | C03, C34–C38 |
| ResultEligibilityReviewVersion / Results | Envelope plus `assessedReportVersionId U?`, `disposition?`, `evidence T(2000)?, rationale T(2000)?, reviewedSourceBasis J?, eligibilityBasisDigest T(64)?`. Exact current assessed report and corrected source basis mandatory before independent decision; retain typed assessment registrations below. Disposition codes are separate from workflow state. | C02–C04, C23, C36–C38 |
| ResultEligibilityReviewRegistrationBasis / Results | Composite PK `(reviewVersionId U,registrationVersionId U)`, plus registration case/season context as needed for scoped FK; exact assessed versions must concern the affected player/club/season. | C03, C16, C34, C36 |
| ResultEligibilityReviewVersionEditor / Results | Typed editor membership including preparer/inherited contributors. | C04, C36 |
| SeasonSummaryEligibilityHold / Statistics & Reporting | Composite PK `(summaryCaseId U,reviewCaseId U)`; `openedAt Z, releasedAt Z?, releasedByReviewVersionId U?`. Same-season references; release identifies the evidenced approved decision of that exact review case. Keep the row/history after release. | C03, C38–C39 |
| Existing SeasonSummaryCase / Statistics & Reporting | Add `needsEligibilityReview B = false` as a protected projection from genuine current holds/causes. Keep existing `needsReconfirmation` independently. Summary sourceSnapshot remains immutable; current confirmed-version pointer is unchanged by a hold. | C23, C38–C39 |

**PR #285 source-provenance refinement, 2026-12-12:** Season additionally retains
nullable `statisticsBasisDigest` (64 lowercase SHA-256 hex characters). Statistics
owns the digest of sorted exact `(matchId, currentOfficialReportVersionId)` mappings
and the first-result frozen regulation/ranking basis. Rebuild writes it together
with all club/player projections and `statisticsRevision` in the caller transaction.
Value/revision equality alone cannot validate rows produced from superseded sources.
Existing initialized projections remain null/unknown after upgrade and require a
controlled owning rebuild; migration never guesses their provenance. Retained freeze
or confirmed history without required current pointers is incomplete, not an empty
unplayed season. This metadata implements C27–C31 / FR-044 without changing ranking
or sporting rules.

**Implementation refinement, 2026-12-11:** `eligibilityBasisDigest` is protected SHA-256 metadata for C36–C39, computed from Registry-owned historical eligibility inputs. It binds corrected Player facts/revision, retained and current registration sources, kickoff rules, playing intervals and quota inputs. Approved club participation remains a semantic fact; a descriptive successor's accepted-version identity alone does not invalidate eligibility. Draft creation or explicit reviewed revision stores the digest; submit, independent decision and readiness reads compare it with current sources. Submitted content remains immutable. Legacy null proofs are conservatively unresolved: the additive readiness reconciliation reopens applicable holds and advances case/review revisions without fabricating a digest, editing approved snapshots/statistics, or reopening a Closed season.

**PR #283 second-round refinement, 2026-12-12:** Registry's initial participation
approval coordinates an initialized Results projection rebuild and summary source
invalidation through their owners in the same caller transaction. Before Results
initialization it does not create projections. Stored summary dependency facts expose
`needsEligibilityReview` independently of `needsReconfirmation`; a held retained
snapshot is not usable for finalization. The [round-two reconciliation](../../docs/verification/phase-5/pr283-round-2.md)
records actual regression evidence and the unresolved published005 redundant-revision
limitation. This does not extend the approved lifecycle or implement full closure.

Discovery distinguishes genuine current impacts from discarded historical drafts. Draft/pending report candidates receive actual revalidation/freshness feedback; a list of arbitrary old IDs does not establish an unresolved official impact. A cause retains its originally affected official report after UC19, while reassessment targets the current official report. Registry-owned corrected facts remain authoritative; Match Results cannot waive them. Additional genuine source corrections create distinct causes rather than replacing the old cause's history. [C16, C34–C37]

`ResultEligibilityReviewVersion.state = APPROVED` records that an independent decision occurred. `disposition = VERIFIED_NO_IMPACT` can resolve a cause only on truthful exact current evidence. `UC19_REQUIRED` and `UNRESOLVED_OUT_OF_SCOPE` retain the hold; the former requires a valid UC19 plus fresh independent reassessment. Return/reject/withdraw proposal does not resolve the underlying cause. A generic writable resolved boolean is absent; resolution is derived from the current approved decision, its disposition and fresh basis. [C35–C38]

Season readiness queries genuine causes even when no SeasonSummaryCase/hold rows exist yet. If a summary exists, each current cause projects its own hold. Creating/invalidating a cause, changing its decided basis, releasing a hold or restoring readiness advances resultReviewRevision in the coordinated season transaction; it does not advance statisticsRevision unless an official result also changes. A shared-master correction may discover Closed-season causes, but seasonal review resolution still requires Open/reopening. [C37–C39]

D112 release checks all causes/holds and exact summary regulation, current official-report map, ranking-resolution IDs/revisions and statistics revision. Equal numeric totals with different report IDs fail unchanged-basis restoration. A separate needsReconfirmation condition remains. Clearing one hold neither changes a confirmed snapshot nor creates a new confirmation or closes the season. Each hold open/reopen/release appends typed before/after audit/history; updating the protected current hold row cannot erase earlier cycles. [C23, C38–C40]

## Snapshot shapes and provenance

Each J value has `schemaVersion` and a documented fixed shape, validated on writing and reading. Relational references below remain typed FKs where defined; snapshot IDs corroborate history and cannot replace them. [C03, C23]

| Shape | Retained facts; excluded content | Coverage |
|---|---|---|
| Report officialSnapshot | Exact Match/season/round/report/registration/schedule/catalog references; recorded club/player descriptors, actual times, score/referee/source basis. Populate once as protected successful-confirmation metadata; do not mutate submitted candidate content. | C10–C14, C22–C23 |
| Appearance officialSnapshot | Recorded player/club names/codes, registration ID/version, shirt and match position. Derive reviewed historical descriptors from applicable registration/report basis, not later current membership/media. | C15–C17, C23 |
| Player correctedFacts | Fixed before/after `playerCode,name,birthDate,nationalityCode,positionCode` relevant to assessment plus source revision; preserve D092 field types. No credentials/contact payload or inferred homegrown conclusion. | C02, C23, C34 |
| reviewedSourceBasis | Exact assessed source-cause identity, relevant typed registration references/revisions, correction facts and assessment instant; no arbitrary authority/status override. | C16, C23, C34, C36 |
| Summary basis / holds | Existing immutable summary sourceSnapshot supplies regulation/report/resolution IDs/revisions, statistical basis and derived conclusions; hold/restoration metadata is separate. | C23, C38–C39 |
| Action history/audit | Allowlisted old/new state/times/version pointers/revisions, actor/time/action/reason and exact source links needed for review; no raw request, session/CSRF/password secret or private public-response expansion. | C01–C04, C07, C31, C40 |

## State and transition registry

| Family | Permitted path / processing | Coverage |
|---|---|---|
| Match | Explicit NOT_STARTED → IN_PROGRESS → ENDED, optionally both in one after-match command. UC14 alone owns NOT_STARTED ↔ POSTPONED. No Postponed → In progress bypass. | C05–C07 |
| Initial report | DRAFT → PENDING → CONFIRMED; authorized PENDING return/withdraw/reject preserves content. RETURNED/WITHDRAWN/REJECTED → new successor DRAFT, never editing the old payload. | C04, C08–C12 |
| Official correction report | Same report family; baseline and reason distinguish UC19. Old official remains through pending/return/reject/withdraw; approval atomically points to the new CONFIRMED version. | C12–C13, C28, C31 |
| Progression correction | DRAFT → PENDING → APPROVED/RETURNED/REJECTED/WITHDRAWN. Successors retain ancestry/contributors. Only proved false ENDED → IN_PROGRESS or false begun/ended → NOT_STARTED, pre-official. | C04, C24–C26 |
| Eligibility review | DRAFT → PENDING → APPROVED/RETURNED/REJECTED/WITHDRAWN. Approved outcome and persistent-cause resolution are different dimensions. Stale assessment requires fresh review; no terminal proposal clears a cause by itself. | C04, C35–C38 |
| Summary hold | Open upon genuine impact; release only with same-cause verified-no-impact decision and D112 checks. New cause or changed basis is assessed independently; unrelated reconfirmation remains. | C38–C39 |

## Finite constraint registry

Each quoted clause is normative for this approved design, bounded by the cited approved owners and spec. Task generation may group clauses but must retain their literal wording and test coverage. No additional unstated model constraint is intended.

| ID | Verbatim constraint clause | Enforcement / evidence |
|---|---|---|
| C01 | "Use UUID-v4 identities, UTC instants, protected server actors/times and the declared integer/boolean/date types; revisions and version numbers are not client-assigned business facts." | DB types/defaults, DTO allowlists; FR-008/033/063. |
| C02 | "Apply D092 NFC/text normalization, names 1–200, references 1–500 and required reasons/evidence/rationale 1–2000 Unicode code points; required text is nonblank and optional missing text remains null." | Shared validation/local checks; FR-020/029/045/049/053. |
| C03 | "Require positive aggregate/version revisions and case-unique positive version numbers; enforce typed parent, predecessor and pointer context with scoped keys/FKs rather than UUID existence alone." | PK/FK/UNIQUE/CHECK; FR-001/005/014/034/062. |
| C04 | "Keep submitted/decided version content and children immutable, permit only authorized processing transitions with state-consistent submit/decision metadata and required return/reject reasons, preserve successor ancestry and every actual/inherited editor, and exclude all proposal contributors from independent approval." | Immutable-content guards, editor PK/FKs, final authority; FR-002/005/022/028/053. |
| C05 | "Preserve published Match identity/round/pairing and the four states NOT_STARTED, POSTPONED, IN_PROGRESS, ENDED; UC14 cannot edit actual progression or bypass the approved Postponed return." | Existing protected identity guards plus owner methods; FR-001/046/059. |
| C06 | "Current Match facts are null/null in NOT_STARTED or POSTPONED, kickoff-only in IN_PROGRESS and kickoff/end in ENDED; actual end is strictly after kickoff and newly recorded actual instants are not future." | Local state/time checks plus final trusted-time validation; FR-007/008. |
| C07 | "Only explicit actual recording, approved factual reversal or valid UC19 changes Match actual facts; ordinary Draft save, submit, return and withdrawal do not, and every fact change records typed before/after history atomically." | Owned commands/history and rollback; FR-006/007/022/045/048. |
| C08 | "Create at most one MatchReportCase per Match, same-context case/version pointers and at most one PENDING report version; the selected Draft and current Official Result are distinct references." | Unique Match, scoped FK, pending partial index; FR-005/026. |
| C09 | "Report states are DRAFT, PENDING, CONFIRMED, RETURNED, WITHDRAWN or REJECTED; corrected resubmission creates a successor and historical CONFIRMED versions do not become current by state alone." | State/transition guards and version history; FR-005/021/022/030. |
| C10 | "Allow incomplete Draft scalars or absent children, but validate every stored child and require complete ended-report content plus agreement with recorded Match facts at initial submit/confirm; UC19 applies changed facts only at approval." | Milestone validation, FK/check guards, transaction tests; FR-006/021/023/031. |
| C11 | "Bind report event catalogs to the same-season approved regulation effective at actual kickoff and revalidate corrected kickoff without automatic event remapping or deletion." | Catalog scoped references and owner temporal lookup; FR-010/015/017/031. |
| C12 | "Match officialReportVersionId references its own CONFIRMED report version; UC18 targets the exact current PENDING version with no prior official result and UC19 checks the exact same-case current official baseline." | Scoped pointers, final state/baseline checks; FR-023/026/029. |
| C13 | "Initial versions have no correction baseline/reason; UC19 submission requires immutable baseOfficialReportVersionId and nonblank correctionReason, and a changed baseline yields BASIS_CHANGED without silent rebasing." | Local shape checks and synchronized submit/approve gates; FR-028–032. |
| C14 | "Keep same-Match reviewed schedule basis and triggered discrepancy evidence in immutable submitted content; reconciliation requests additionally bind the proved historical basis and erroneous reviewed current revision." | Scoped schedule FKs, milestone/content guards; FR-009/014/049/051. |
| C15 | "Each Appearance has one report/player identity unique per report version, belongs to one of the Match's two clubs and has exact same-player/club/season registration context." | Unique/scoped FKs plus owning validation; FR-011/012. |
| C16 | "Assess corrected registration eligibility at actual kickoff using validated half-open playing intervals; later transfer/current membership cannot reattribute historical appearances or replace their retained basis." | Registry assessment and temporal/source regressions; FR-011/014/031/039. |
| C17 | "Use the applicable registration shirt in 1–99 and the approved match-position catalog; require a nonempty list and exactly one report-position goalkeeper per team at submit/confirm without extra lineup/substitution rules." | Local checks/catalog FK and milestone aggregation; FR-012/013. |
| C18 | "Goal/card events reference an Appearance in the exact same report version and a type in its applicable catalog; credited club and personal-goal treatment derive from Appearance and immutable type meaning." | Composite event/appearance FKs and catalog validation; FR-015/017/018. |
| C19 | "Event mainMinute is an integer 1–90 and addedMinute a nonnegative integer, positive only at mainMinute 45 or 90; 45+added sorts before minute 46 with no invented added-time cap." | Local CHECK/validation and calculation comparator; FR-016. |
| C20 | "Retain independent UUID identities for legitimate equal-looking events, impose no player/minute/type uniqueness, and update/replay an identified event without creating another event." | Event PK and intent/revision handling; FR-019/035. |
| C21 | "Entered scores are nonnegative and equal valid goal-derived totals before submit/confirm; own goals benefit the opponent and never the scorer's personal total." | Local score check plus domain calculation; FR-018/038. |
| C22 | "Require referee name, original-report reference and protected signature-check actor/time before submission; preserve their basis in confirmed history without mandatory scan/digital signature." | Required milestone/content and actor FKs; FR-020. |
| C23 | "Validate fixed schema-versioned selective snapshots, preserve historical descriptors and typed source references, and populate protected confirmation metadata without rewriting submitted content or using JSON in place of core FKs." | Shape validation, content/processing separation; FR-014/031/051/062. |
| C24 | "Keep one progression-correction case and at most one PENDING reversal per Match, separate from the report pending slot; bind exact reviewed Match/report/schedule facts and require reason/evidence at submission." | Unique/partial indexes, scoped refs and freshness checks; FR-045/047. |
| C25 | "Progression correction uses DRAFT/PENDING/APPROVED/RETURNED/REJECTED/WITHDRAWN and independent authorized approval only before an Official Result for proved false end/start reversal, never real interruption, cancellation or official invalidation." | State/transition/authority gates; FR-045/046. |
| C26 | "A PENDING reversal blocks UC18/new report submission/reviewed-fact mutation; approval atomically returns a pending initial report with one same-Match correction link and unchanged content, while rejection/withdrawal changes no facts/content." | D108 gate, return PK/FKs, atomic rollback/replay; FR-047/048. |
| C27 | "Create one immutable same-season SeasonResultFreeze from the first confirmed report/time and exact ranking regulation; corrections/reopening cannot reset its points/ranking/Q/R basis." | Season PK, protected FK/immutability and freeze race; FR-027. |
| C28 | "Historical confirmed references retain the first freeze report, while statistical input includes only each Match's current official version and excludes Drafts, pending proposals, superseded history and playoff outcomes." | Provider/source selector distinction; FR-026/036/041/042. |
| C29 | "Club projection keys are season/club, cover approved participants and carry one sourceRevision; counts/goals are nonnegative, played equals wins+draws+losses, goalDifference equals goalsFor−goalsAgainst, and points/difference remain signed." | Composite PK/local equations and full rebuild; FR-036/037. |
| C30 | "Player projection keys are season/player with nonnegative goals/cleanSheets and sourceRevision, include official appearances, exclude own goals from personal scoring and credit the report goalkeeper once per clean-sheet Match without currentClubId." | Composite PK/count checks and domain attribution; FR-038/039/043. |
| C31 | "Advance nonnegative statisticsRevision once per successful official change and atomically commit current facts/pointer, full-season projections/sourceRevision, required freeze/reconciliation/review/history/audit and receipt effects; failure leaves the prior complete state." | Caller transaction, receipts and fault/concurrency tests; FR-024/025/032–036/044/050. |
| C32 | "A schedule revision has exactly one initial/change/reconciliation origin; D109 creates one linked current-time RELEASED reconciliation revision with same-Match historical/erroneous/report references and preserves prior approvals without backdating or silent old-pointer restoration." | Additive three-origin guard, unique origin/scoped FKs; FR-049/050. |
| C33 | "Reconciliation keeps its immutable independently approved authorizing report after later corrections; a new UC19 reviews the current schedule basis and never repoints provenance or counts the historical authorizing report as current input." | Protected lineage and successor-basis checks; FR-051. |
| C34 | "Persist immutable typed player-correction provenance with unique player/source revision or exact registration-correction provenance, preserve fixed before/after facts and use exactly one typed cause branch with coherent player/club/season/report references." | Provenance unique keys, XOR CHECK and scoped FK/validation; FR-052/057. |
| C35 | "Deduplicate each genuine Match/affected-report/source cause within its typed branch while preserving distinct causes and the original impact independently of review proposals or later official replacement." | Partial cause uniqueness and protected lineage; FR-052/054/055. |
| C36 | "Review versions use DRAFT/PENDING/APPROVED/RETURNED/REJECTED/WITHDRAWN with exact assessed report/source/registration basis and independent contributors-excluded decision; APPROVED disposition is VERIFIED_NO_IMPACT, UC19_REQUIRED or UNRESOLVED_OUT_OF_SCOPE." | Typed envelope/editor keys, local codes and final assessment; FR-053/054. |
| C37 | "Resolve only a truthful fresh same-cause no-impact assessment; UC19_REQUIRED persists through valid correction until reassessment, unresolved scope stays held, and return/reject/withdraw cannot waive eligibility or erase a cause." | Derived cause status, source discovery/reassessment and history; FR-052/054/055. |
| C38 | "Advance nonnegative resultReviewRevision for readiness-changing cause/decision/hold effects independently of statisticsRevision, coordinate genuine causes even without summary rows, and recheck source/review freshness and Open-state resolution without auto-reopening Closed seasons." | Season lock, capability facts and readiness fingerprint; FR-003/055/057/058. |
| C39 | "Keep same-season per-summary/per-cause hold history and release only the exact verified-no-impact hold; restore eligibility only when every hold/gate passes and the exact regulation/report/resolution/statistical basis is unchanged, without snapshot edits or clearing unrelated reconfirmation." | Hold composite PK/scoped decision FK and D112 readiness transaction; FR-055/056. |
| C40 | "Protect accounts, masters, submitted/official versions, provenance and snapshots with restrictive deletion/update rules; permit only checked eligible Draft cleanup and redact action-specific history rather than storing secrets/raw requests." | Restrict/NoAction/immutability guards, safe audit schema; FR-004/061–063. |
| C41 | "Introduce each writable capability with complete actual schema/provider/guards, keep UC22 generation/finalization deferred, and report installed partial/unavailable sources honestly rather than fabricating empty ready facts." | Capability registration/startup/runtime validation; FR-058/059. |
| C42 | "Index declared PK/unique/scoped-FK, season/Match/case/version/state/source-cause/current-pointer and allocation/statistical joins, preserve published migrations, and verify additive guards plus restore/rebuild identity on real PostgreSQL." | Migration/catalog/query/restore verification; FR-044/058/062/065. |

## Indexes, additive compatibility and capability introduction

Index report `(seasonId,state)`, `(caseId,versionNumber desc)`, current Match/official lookup, all referenced FK columns and Appearance registration/player joins. Index reversal case/state, review source-branch uniqueness, review `(seasonId,matchId)`/decision/assessed-source joins and unresolved-hold lookups. Projection PKs and sourceRevision support exact season rebuild/freshness; schedule origin/venue/time joins remain covered. Additional performance indexes require measured query plans rather than indexing every field. [C42]

Preserve every published migration. Add actual-time/official-pointer columns with genuine null defaults for existing unplayed Matches; add source/child/projection/provenance tables and scoped unique keys. Extend PHASE 4 protected Match-update and two-origin schedule guards for exact allowed Results facts/third origin rather than disabling identity protection. Revalidate backfilled states/current schedule pointers; reject inconsistent preexisting fixture data instead of fabricating times. Existing confirmed summary snapshots remain immutable; initial review revision is zero only where no introduced historical review facts exist. [C03, C05–C07, C23, C32, C38–C42]

Capability installation separates official-results/catalog usage, result-impact review and UC20 projections from future UC22 ranking/summary preparation/finalization. Existing summary read tables can be read truthfully; their presence is not evidence of an installed PHASE 7 writer. Actual pending-work/master-impact/closure facts must include introduced owning contributions; a partial required capability fails closed. Match-target result facts must fix the season-wide UC14 gate so official A does not block unrelated eligible B. [C41]

Later migrations/verification must exercise local and scoped constraint violations, submitted-child mutation, one-pending races, source correction versus current decision, same-season rebuild contention, receipt replay, all required rollback boundaries, new-cause versus summary/closure and coordinated restore/rebuild. Isolated fixture tools retain D090/Constitution controls and cannot become operational bypasses or proof of omitted workflows. This model claims no executed schema, application test or benchmark result. [C04, C24–C42]
