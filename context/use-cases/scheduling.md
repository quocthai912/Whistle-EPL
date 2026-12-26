# Stadiums and scheduling: UC12-UC15

[Entry point](../README.md) · [Business/BM/QĐ](../business.md) · [Quality](../quality.md) · [Open decisions](../open-decisions.md)

Current UC flows retain source codes/pages and incorporate explicitly approved refinements. The authoritative rules for this domain are linked below; approval/source/rationale evidence is in English ADRs. These are Context documents, not generated feature Specifications. Analysis figures are not approved API/schema designs. See [sources](../sources.md).

## UC12

Stadium discontinuation/resumption follows [D099](../business.md#d099---club-and-stadium-discontinuation-with-controlled-resumption), under the existing shared Stadium master-management authority. UC14 retains ownership of postponement and stadium changes.

Create-only XLSX import and authorized stadium-list export follow [D078](../business.md#d078---xlsx-create-only-import-and-controlled-export).

**Manage stadiums**

Source: §2.4.1.12, pp.97-99 (description, specification table, and analysis figures). See [PDF cross-check guidance](../sources.md#pdf).

**Business context:** Allows management of stadiums used in the match schedule. Stadium data must identify the selected venue for a match and support venue-use conflict checks.

**Description:**

Create, update, and look up stadium information.

**Actors:**

Scheduling Officer.

**Preconditions:**

The user is logged in and authorized to manage stadiums.

**Postconditions:**

Valid stadium information is saved and can be used in scheduling.

**Main flow:**

1. The user opens stadium management.
2. The system displays the stadium list.
3. The user selects create, update, or lookup.
4. The system receives the information.
5. The system checks required data and duplicates.
6. The user confirms.
7. The system saves or displays the data.
8. The system reports the result.

**Alternative flow:**

The user searches stadiums: display matching stadiums.

**Exceptions:**

1. Invalid stadium information: reject saving.
2. A stadium is referenced by the schedule: check constraints before allowing changes affecting that schedule.
3. Data-save failure: preserve existing information.

## UC13

Current rules: [D060](scheduling.md#d060---automatic-fixture-pairing-with-manually-completed-schedule-drafts), [D061](scheduling.md#d061---seasonal-planning-intervals-and-system-wide-schedule-conflict-checks), [D062](scheduling.md#d062---schedule-approval-publishes-immediately-and-adjustments-are-versioned), [D101](#d101---schedule-date-boundaries-and-future-kickoff-validation).

**Create the match schedule**

Source: §2.4.1.13, pp.100-103 (description, specification table, and analysis figures). See [PDF cross-check guidance](../sources.md#pdf).

**Business context:** Allows authorized users to build the season schedule. It supports a configurable even club count from 4 through 20 under D060, with defaults of 20 clubs, 38 rounds and 380 matches, and each club pair meeting twice at home and away. The system must check club and stadium schedule conflicts.

**Description:**

Create and validate a season schedule under the approved competition format.

**Actors:**

Scheduling Officer; Organizing Committee / Season Manager.

**Preconditions:**

1. The season exists.
2. Participating clubs have been identified.
3. Required stadium data is available.
4. The season format is configured.

**Postconditions:**

1. A valid schedule is saved pending approval before official publication.
2. Each match is linked to its season, round, clubs, time, and stadium.
3. Operation history is recorded.

**Main flow:**

1. The officer selects the season to schedule.
2. The system loads clubs, format, and stadiums.
3. The officer enters or sets up the schedule using the implemented functionality.
4. The system checks round and match counts against the format.
5. The system checks each club pair's home/away legs.
6. The system checks whether a club is scheduled for two matches at the same time.
7. The system checks stadium-use conflicts.
8. The system displays validation results.
9. The officer corrects invalid items and requests revalidation.
10. Once valid, the officer confirms saving and submits the schedule for approval by an authorized Organizing Committee / Season Manager who did not prepare or edit it, under [D005](administration.md#d005---separate-preparation-and-approval-responsibilities)/[D062](#d062---schedule-approval-publishes-immediately-and-adjustments-are-versioned).
11. The system saves the schedule as pending approval and records the log.

**Alternative flow:**

1. The user enters the schedule in parts: validate entered matches and overall schedule consistency.
2. Insufficient schedule data: save an incomplete draft under [D060](scheduling.md#d060---automatic-fixture-pairing-with-manually-completed-schedule-drafts); it is not an official schedule.
3. The authorized independent approver approves the submitted schedule: publish immediately under [D062](scheduling.md#d062---schedule-approval-publishes-immediately-and-adjustments-are-versioned); return/rejection keeps it unpublished for revision.

**Exceptions:**

1. Incorrect round or match count: reject schedule confirmation.
2. Overlapping club matches or stadium conflicts: identify the affected matches.
3. A club pair lacks the required home/away legs: request correction.
4. Data-save failure: do not leave an official schedule only partially saved.

## UC14

Current rules: [D061](scheduling.md#d061---seasonal-planning-intervals-and-system-wide-schedule-conflict-checks), [D062](scheduling.md#d062---schedule-approval-publishes-immediately-and-adjustments-are-versioned), [D067](#d067---approved-postponement-and-return-through-uc14), [D101-D103](#d101---schedule-date-boundaries-and-future-kickoff-validation).

**Adjust the match schedule**

Source: §2.4.1.14, pp.103-106 (description, specification table, and analysis figures). See [PDF cross-check guidance](../sources.md#pdf).

**Business context:** Allows authorized users to change a match's time or stadium under the regulations. Recheck conflicts, retain history, and avoid distorting matches already played or confirmed result data.

**Description:**

Change schedule information for a match eligible for adjustment.

**Actors:**

Scheduling Officer; Organizing Committee / Season Manager.

**Preconditions:**

1. The match is in the schedule.
2. The user has adjustment permission.
3. The match meets the conditions for changes under the regulations.

**Postconditions:**

1. The new schedule is validly saved.
2. Before/after adjustment history is preserved.
3. Current schedule information reflects the new values.

**Main flow:**

1. The user finds and selects the match to adjust.
2. The system displays its current schedule and match status.
3. The user enters the new time or stadium and reason information under the defined process.
4. The system checks authority and adjustment conditions.
5. The system checks club and stadium conflicts.
6. The system displays before/after information.
7. Submit the versioned adjustment; another authorized approver, including eligible delegated authority, approves under [D005](administration.md#d005---separate-preparation-and-approval-responsibilities)/[D019](../design/access-control.md#d019---first-version-delegation-operation-and-recipient-role-matrix)/[D062](scheduling.md#d062---schedule-approval-publishes-immediately-and-adjustments-are-versioned).
8. The system saves the new schedule and adjustment history.
9. The system reports the result.

**Alternative flow:**

1. The user cancels before confirmation: do not change the schedule.
2. Approval required: record a pending request and retain the current schedule until a valid decision.

**Exceptions:**

1. Match already played or otherwise ineligible: reject.
2. New schedule conflicts: request another time or stadium.
3. Schedule changed concurrently: require reload and review before saving.
4. Storage failure: preserve the previous schedule.

## UC15

**Look up the match schedule**

Source: §2.4.1.15, pp.106-108 (description, specification table, and analysis figures). See [PDF cross-check guidance](../sources.md#pdf).

**Business context:** Allows users to search published schedules by season, club, round, or time. This function only reads schedule data permitted for publication and does not change the schedule.

**Description:**

Search and view the schedule using filters.

**Actors:**

Public Viewer; Scheduling Officer; Organizing Committee / Season Manager.

**Preconditions:**

The system has schedule data permitted for publication.

**Postconditions:**

Display the schedule matching search conditions.

**Main flow:**

1. The user opens schedule lookup.
2. The system displays filters.
3. The user selects a season and search conditions.
4. The system checks access rights if any data is non-public.
5. The system finds matching schedule data.
6. The system displays matches and schedule information permitted for publication.

**Alternative flow:**

Without detailed filters: display the schedule within the defined default scope. Season discovery/defaults follow [D113](publication.md#d113---public-season-discovery-and-default-selection); explicit season selection is retained. [D118](#d118---schedule-time-filtering-without-a-current-slot) defines time matching; [D117](publication.md#d117---public-lookup-pagination-after-a-source-change) defines changed-source traversal.

**Exceptions:**

1. No results: display an appropriate message.
2. Schedule data cannot be loaded: report the error without changing data.
## Current managed media behavior

Use [media policy](../design/media.md) for current logos, player portraits and fallback. These displays do not change the UC business authority or calculations.

## Current confirmed rules

The rules below are the authoritative current policy for this domain. The UC flows/source clauses above are read with these explicit refinements, not as a separate version. Approval evidence and interview-time notes are in the linked English ADR records; outstanding work is in [open decisions](../open-decisions.md).

### D060 - Automatic fixture pairing with manually completed schedule drafts

**Confirmed policy.** [Approval, source and rationale](../../docs/adr/0012-schedule-generation-scope-and-drafts.md#d060-english-evidence).

- **Source:** O10/O12; QĐ2, UC13, TH-02; [D005](administration.md#d005---separate-preparation-and-approval-responsibilities)/[D044](registration.md#d044---freeze-competition-structure-after-initial-schedule-approval).

- **Supported scope:** First-version double round-robin with an even club count from 4 through 20, default 20. The 4-20 range is a confirmed v2 scope choice. Report odd counts, single-leg and other unsupported formats explicitly rather than generate an invalid schedule.

- **Input/generation:** The Scheduling Officer selects exactly the configured number of clubs, all with approved participation applications. Generate all rounds and pairings automatically under [D093](#d093---deterministic-fixture-generation-and-stable-published-match-identity), reversing home/away roles between legs: 2*(N-1) rounds and N*(N-1) matches; the default produces 38 rounds and 380 matches.

- **Completion:** Staff enter dates/times; suggest the registered home ground. Stadium substitutions remain subject to source approval conditions. No automatic complete calendar/venue optimization is required.

- **Drafts/approval:** Persist incomplete drafts with missing-field/conflict feedback; drafts are not public. Submit the entire initial schedule only after complete data, correct structure and successful club/stadium checks. Publication requires [D005](administration.md#d005---separate-preparation-and-approval-responsibilities) approval; do not approve the initial schedule in separate partial sections.

### D061 - Seasonal planning intervals and system-wide schedule conflict checks

**Confirmed policy.** [Approval, source and rationale](../../docs/adr/0012-schedule-generation-scope-and-drafts.md#d061-english-evidence).

- **Source:** O03/O07/O10/O12; QĐ2.4-QĐ2.6, UC13/UC14; [D024](../design/architecture.md#d024---utc-instants-and-a-single-vietnam-displayinput-time-zone)/[D044](registration.md#d044---freeze-competition-structure-after-initial-schedule-approval)/[D060](scheduling.md#d060---automatic-fixture-pairing-with-manually-completed-schedule-drafts).

- **Parameters:** Require season-approved planned match duration, pre-match stadium preparation buffer and post-match release buffer, all in minutes. Duration is positive; buffers are nonnegative. Do not silently default to 90 minutes or any buffer. Lock all three from initial schedule approval in first-version scope.

- **Intervals:** Club use is [scheduled start, scheduled start + planned duration). Venue occupancy is [scheduled start - preparation buffer, planned end + release buffer). Reject overlapping club or stadium intervals; exact adjacency is permitted.

- **Scope:** Approved postponement releases allocations under [D067](#d067---approved-postponement-and-return-through-uc14). Check the same club or stadium system-wide, including other seasons. Validate a draft against itself and approved schedules; drafts and pending requests do not reserve capacity.

- **Approval/adjustment:** Recheck conflicts before successful approval, including concurrent requests. An adjustment replaces its own match's old allocation rather than conflicting with itself. Date/time/stadium changes still follow UC14.

- **Operational boundary:** These intervals support planning; actual kickoff remains recorded under [D047](results.md#d047---bind-match-event-catalogs-to-recorded-actual-kickoff)/[D048](results.md#d048---record-actual-kickoff-in-the-report-and-confirm-it-with-the-official-result) and does not automatically edit the approved schedule. First-version scope adds no minimum between-match rest or club travel-time constraint.

### D062 - Schedule approval publishes immediately and adjustments are versioned

**Confirmed policy.** [Approval, source and rationale](../../docs/adr/0012-schedule-generation-scope-and-drafts.md#d062-english-evidence).

- **Source:** O08/O09/O10/O12; UC13-UC15; [D005](administration.md#d005---separate-preparation-and-approval-responsibilities)/[D019](../design/access-control.md#d019---first-version-delegation-operation-and-recipient-role-matrix)/[D044](registration.md#d044---freeze-competition-structure-after-initial-schedule-approval)/[D060](scheduling.md#d060---automatic-fixture-pairing-with-manually-completed-schedule-drafts)/[D061](scheduling.md#d061---seasonal-planning-intervals-and-system-wide-schedule-conflict-checks).

- **Initial lifecycle:** The Scheduling Officer drafts and submits a complete schedule; an authorized person other than its preparers/editors approves it. Successful approval publishes immediately, without a separate publication step.

- **Pending versions:** Submitted content is immutable. Before a decision the preparer may withdraw the submitted version; the approver may return it for supplementation or reject it with reasons. Changes and resubmission create a new version with history.

- **Regeneration:** Regenerate only while the initial schedule is still unapproved and in draft, with confirmation of replacement and traceability of the previous version; [D093](#d093---deterministic-fixture-generation-and-stable-published-match-identity) defines clearing manual values, version replacement and Match creation at approval. After publication, prohibit whole-schedule regeneration and changes to pairings, rounds or home/away roles.

- **Adjustments:** Propose date/time or stadium changes with reasons and before/after values. One proposal may cover several matches in the same season; approve/apply the entire proposal or none. The old schedule remains public pending approval.

- **Match eligibility:** Adjust only matches not yet started. If scheduled kickoff has passed, the approver must establish with supporting basis that the match has not taken place; elapsed scheduled time alone proves neither played nor unplayed status.

- **Final checks/publication:** Recheck match state, authority, schedule version and [D061](scheduling.md#d061---seasonal-planning-intervals-and-system-wide-schedule-conflict-checks) conflicts on adjustment approval. Changed underlying data requires review/resubmission. Successful approval updates the public schedule and preserves history. Retain [D005](administration.md#d005---separate-preparation-and-approval-responsibilities)/[D019](../design/access-control.md#d019---first-version-delegation-operation-and-recipient-role-matrix) authority and separation rules, including delegated adjustment approvers.

- **PHASE 4 preparation refinements:** [D101](#d101---schedule-date-boundaries-and-future-kickoff-validation) owns calendar boundaries and new kickoff validation; [D102](#d102---competing-pending-schedule-adjustment-proposals) owns competing pending proposals; [D103](#d103---continuity-of-discontinued-stadium-allocations) refines D099 for continuous versus released stadium allocations.

### D101 - Schedule date boundaries and future kickoff validation

**Status:** CONFIRMED by the Team Leader on 2026-11-29 (Asia/Bangkok), Q107-A and Q108-A. [Approval, alternatives and rationale](../../docs/adr/0012-schedule-generation-scope-and-drafts.md#q107-q108---season-dates-and-new-kickoff-validation). This is a separately approved extension after Q98; final PHASE 4 shared understanding is separately confirmed through [Q111](../README.md#q111---final-shared-understanding).

- **Season dates:** Season start/end dates are advisory for fixture allocation, not hard containment bounds. Display an out-of-range warning and explicitly review the deviation within the existing independent initial/UC14 approval. Do not add a separate exception workflow or silently change Season dates. D024 defines the Vietnam-local calendar comparison; Open-season, eligibility and D061 conflict gates remain mandatory. Editing season dates does not automatically relocate or unpublish existing Matches.
- **Future initial/new kickoff:** At submission and again at the final approval decision, every initial fixture kickoff, changed kickoff and return from Postponed must be strictly later than trusted current server time. Equality fails. Incomplete/unsubmitted drafts may retain missing or past values with actionable feedback; they cannot pass those milestones until corrected.
- **Crossing the time boundary:** A pending proposal whose required new kickoff is no longer future cannot be approved. Preserve its submitted content and the current published schedule; use withdrawal/return and a successor version for corrected content, under D062. Recompute current time after lock waits; do not reuse a submission-time timestamp as final evidence.
- **Unchanged overdue kickoff:** A venue-only adjustment retaining an existing kickoff is not a newly assigned kickoff. Its eligibility still requires D062's positive current basis that play has not occurred. Postponement needs no invented replacement time; its approved return does require a future kickoff. Neither missing reports/results nor an unchanged Not started flag proves that a match was unplayed.
- **Scope:** No strict calendar ordering between numbered rounds, minimum rest, travel or optimization rule is added. Preserve D093 structural round/pairing identity and D048/D063 ownership of actual match times.

### D102 - Competing pending schedule-adjustment proposals

**Status:** CONFIRMED by the Team Leader on 2026-11-29 (Asia/Bangkok), Q109-A. [Approval, alternatives and rationale](../../docs/adr/0012-schedule-generation-scope-and-drafts.md#q109---competing-pending-adjustment-proposals).

- Different UC14 cases may have pending proposals targeting the same Match, including overlapping multi-match sets. Pending work reserves no club/stadium capacity and gives no priority or approval entitlement.
- Each item binds the exact reviewed current MatchScheduleRevision and relevant state/source basis. The first valid successful approval changes the affected current revisions; a competing proposal with a changed affected basis fails as stale and requires review and successor resubmission. Do not silently retarget its content or automatically apply the unaffected subset.
- Unrelated same-season changes do not alone invalidate an unaffected item's exact basis, but all final authority, current source, eligibility, time and cross-season conflict checks still run. A proposal with any failing item applies none of its items.
- D084/D096 compatible ordered resource/Match synchronization, exact version checks, receipt replay and atomic history/publication govern both ordinary adjustments and postponement/return races. Approval failure does not itself invent a new terminal business state for the competing proposal.

### D103 - Continuity of discontinued-stadium allocations

**Status:** CONFIRMED by the Team Leader on 2026-11-29 (Asia/Bangkok), Q110-A. [Approval, alternatives and rationale](../../docs/adr/0012-schedule-generation-scope-and-drafts.md#q110---discontinued-stadium-allocation-continuity). This owns the UC14 application of [D099](../business.md#d099---club-and-stadium-discontinuation-with-controlled-resumption); D099 continues to own master discontinuation/resumption.

- A discontinued Club retains its identity in an already approved Match; discontinuation neither replaces that Club nor automatically cancels/postpones the Match.
- A time-only UC14 adjustment may retain the same discontinued Stadium when it continues that Match's currently approved, unreleased stadium commitment. This preserves the existing-commitment branch of D099; all current eligibility, independent approval and D061 conflict checks still apply to the proposed interval.
- Selecting a different Stadium requires current availability. After approved postponement releases an allocation, returning to any Stadium establishes a new allocation and requires current availability, even when selecting the same Stadium UUID shown in history. Pending proposals reserve neither availability nor capacity.
- Retaining historical venue information never establishes a live allocation. Same-identity master resumption only makes subsequent new use eligible for current checks; it does not automatically restore a released allocation, approve a pending return or bypass UC14.
- Independent approval must recheck availability/continuity after acquiring the relevant locks shared with D099 transitions. An active resource conflict or other failed gate blocks the entire proposal, including a time-only continuation.

## POSTPONE-01 - First-version match postponement

**Scope:** CONFIRMED by Team Leader instruction on 2026-10-26 (Asia/Bangkok), after the initial specification. **Detailed authority/lifecycle:** CONFIRMED in D067, Q67 option A and the entire common package. This is an explicit current-package improvement, not a source Chapter 1-2 requirement.

- UC14 must support recording and displaying Postponed for a match unable to take place under its published schedule, distinctly from Not started, In progress and Ended.
- A business record, not elapsed scheduled time, establishes postponement. Require authorized recording, reason, operator, recording time and before/after history.
- Show the status on published schedules, match details and related lookup views. Do not expose internal reasons/operator details merely because status is public.
- New date/time/stadium use UC14, D062 approval/separation and D061 conflict checks. Unapproved proposed dates must not be presented as official. The previous time is historical context when shown for a postponed match, not a newly confirmed arrangement.
- Postponement does not create an Official Result or change standings/statistics. D063 report/result separation and ended-match confirmation gates remain binding.
- Do not expand to forfeits, permanent cancellation or interruption of an already-started match.
Authority, transitions and allocation follow [D067](#d067---approved-postponement-and-return-through-uc14).

### D067 - Approved postponement and return through UC14

**Confirmed policy:** Q67 option A and the entire common package, explicitly approved by the Team Leader. [Approval and rationale](../../docs/adr/0012-schedule-generation-scope-and-drafts.md#q67---postponement-approval-and-allocation).

- **Authority:** The Scheduling Officer prepares/submits a UC14 postponement request. The Season Manager or a valid delegated approver under D019 approves; the approver must differ from all preparers/editors. The existing delegated UC14 schedule-adjustment approval operation includes postponement; all other delegation conditions remain unchanged. No direct-manager exception to D005 is introduced.
- **Eligibility and pending work:** Only a not-yet-started match may be postponed; recheck at approval. Reject postponement for a started/ended match or a match with an Official Result. Pending requests do not establish the official Postponed state; retain D062 version, separation and final-check rules, including supporting basis when scheduled kickoff has passed.
- **Effective postponement:** Successful approval changes Not started to Postponed and records reason, preparer/operator, approver, time and before/after history. Public views show "Postponed - new schedule not yet determined"; any old date/time is clearly the pre-postponement schedule, not a confirmed replacement.
- **Allocation:** Effective postponement releases the old club-use and stadium-occupancy intervals from D061 conflict checking while retaining history. Until approval the old allocation remains effective. An unapproved replacement proposal reserves no capacity.
- **Approved return:** Only an approved UC14 date/time/stadium adjustment returns Postponed to Not started, after D061/D062 authority, state, version and conflict checks. Retain match identity, round, pairing and home/away roles. Postponed does not directly progress to In progress without this approved return.
- **Return refinements:** [D101](#d101---schedule-date-boundaries-and-future-kickoff-validation) requires a future return kickoff; [D103](#d103---continuity-of-discontinued-stadium-allocations) requires an available Stadium after allocation release, including the historical venue. Competing proposals follow [D102](#d102---competing-pending-schedule-adjustment-proposals).
- **Mistaken postponement:** Restoration also follows UC14 approval and conflict checks; no undo bypasses approval. Postponement or rescheduling creates no Official Result and changes no standings/statistics. Forfeits, permanent cancellation and interruption of an already-started match remain outside this addition.

### D118 - Schedule time filtering without a current slot

**Status:** CONFIRMED by the Team Leader on 2026-12-15 (Asia/Bangkok), Q127-A. [Exact approval provenance](../README.md#phase-6-preparation-decisions---q125-q127). This is an elaboration of UC15/D067/D109 rather than a separate consequential architecture choice; no new ADR is needed for the filter detail.

- **Source/scope:** UC15, BM4.4, QĐ4.4, D024/D032/D062/D067/D109. A schedule time filter matches only the current approved scheduled time. A postponed or reconciled fixture without a current scheduled slot does not match that time filter; its historical previous slot is not a current allocation.
- **Discovery/history:** Such a fixture remains discoverable without time bounds or by applicable round/club filters. Display any previous slot explicitly as historical; do not introduce an implicit historical-date search mode or make a pending replacement proposal public. Match identity and official-result visibility remain unchanged.
- **Separate actual time:** D068's recent Official Result ordering by actual match time is unchanged. This schedule-filter rule does not hide an Official Result or substitute scheduled time for actual kickoff. D024 controls calendar-day input/display and UTC comparison; precise bounds/transport remain contract elaboration.
- **Verification:** Null current slot, historical date inside a searched range, round/club discovery without time bounds, approved return/new allocation, released erroneous future allocation and real match/result lookup. Preserve no business mutation and no new execution/acceptance claim.

## Derived REST and DTO contract map

This table derives routes/input groups from approved D001-D085 and this document's owning UCs; it is a technical design draft, not controller/DTO code or a generated feature Specification. Routes are relative to /api/v1. Braced segments are path parameters, not unrestricted operations: every action is explicitly allowlisted. Unspecified field lengths, enum spellings and detailed per-role/error mappings remain in the open register.

| UC | Route/operation family | Input/output contract | Binding checks |
|---|---|---|---|
| UC12 | GET/POST /stadiums; GET/PATCH /stadiums/{stadiumId} | Master code/name/location and allowed status fields as defined by the source; expectedRevision/basis for changes. | D034/D036/D058/D059/D078; exact source field dictionary remains to be completed. |
| UC13 | GET/POST /seasons/{seasonId}/schedule-versions; POST /schedule-versions/{versionId}/{action} | Selected approved clubs, draft schedule entries, revision and explicit generate/submit/approve/withdraw/return/reject commands. | D060-D062; whole initial schedule approval; dates/stadiums may be missing only in draft. |
| UC14 | POST /seasons/{seasonId}/schedule-adjustment-requests; GET /schedule-adjustment-requests/{requestId}; POST /schedule-adjustment-requests/{requestId}/{action} | Affected match identifiers, proposed date/time/stadium or postponement operation, reason, source versions and expected revisions; separate submit/approve/return/reject/withdraw actions. | D061/D062/D067; one same-season all-or-none request, approved resumption and cross-season resource checks. |
| UC15 | GET /public/seasons/{seasonId}/schedule | Allowlisted round/club/time filters, stable pagination and public match identifiers/status/time/stadium/media references. | Published records only; postponed historical times cannot masquerade as a replacement schedule. |

All mutations validate their operation-specific allowlist; editable aggregates use expectedRevision, approval targets identify submittedVersionId as appropriate, and critical commands carry Idempotency-Key under D084. JSON replies follow D085; file bytes are the documented exception. requestId identifies an HTTP attempt, not a business command. These names elaborate the approved contract without adding business permissions or exposing CLI bootstrap/recovery over HTTP.

### D093 - Deterministic fixture generation and stable published match identity

**Status:** CONFIRMED by the Team Leader, Q93 option A and the entire proposed package ("Tôi chọn A."). [Approval and rationale](../../docs/adr/0012-schedule-generation-scope-and-drafts.md#q93---deterministic-generation-and-draft-replacement). D060-D062 retain supported scope, approval and adjustment ownership; this decision owns the generation/replacement/identity contract.

- **Deterministic pairing:** Sort the approved selected clubs by normalized business code to establish the input order. Use circle rotation: fix one club, rotate the others and pair opposite ends for each first-leg round. Assign home/away through a fixed round/pair-index rule; the second leg repeats corresponding round order with home/away reversed. Store input order and algorithm version with the generated version; do not use randomness or current time for pairings.
- **Derived algorithm v1:** For zero-based rounds r = 0..N-2 and pairs i = 0..N/2-1, pair array[i] with array[N-1-i], choosing the former as home when (r+i) is even and the latter otherwise. After each round keep array[0] fixed and move the last element to array[1], shifting the others right. Append the reversed-home/away copy as zero-based rounds N-1 through 2*(N-1)-1. This spells out the approved fixed circle/index rules for implementation review, without adding first-leg streak/fairness constraints or calendar optimization.
- **Structural verification:** Require 2*(N-1) rounds, N/2 matches per round and one appearance per club in each round. Every unordered club pair meets twice with reversed roles; every club has N-1 home and N-1 away matches over the season. Reject self-matches and duplicate directed pairs. A generation failure must not persist an incomplete/invalid replacement. Verify every supported even N from 4 through 20, including 38 rounds/380 matches for N=20.
- **Regeneration:** Only regenerate a Draft of the still-unapproved initial schedule under D062. Explicit confirmation warns that pairings/rounds and entered dates/times/stadiums will be replaced. On confirmation create a new draft version, retain its predecessor read-only and record actor/time/reason. Clear dates/times and only suggest the registered home ground anew; do not transfer manually entered values. Failure preserves the complete current draft rather than replacing it partially.
- **Draft versus Match identity:** Before initial approval, version-owned draft items have their own identifiers for editing/history, distinct from published Match records. Successful initial approval atomically creates stable UUID Match records and links them to the approved items. Enforce one directed (season, home club, away club) Match. Draft regeneration must not create official Match/report/result records or reuse draft row positions as Match identity.
- **After publication:** UC14 adjustments, postponements, reports and results retain the same Match UUID. Date/time/stadium changes do not create another Match. Prohibit whole-schedule regeneration and changes to pairings, rounds or home/away roles under D062. Retain complete initial approval, independent authority, D061 final conflict checks and all approved history/transaction rules. No broadcast/travel/rest optimization, actual-EPL schedule matching or new performance threshold is added.

Technical reference: [FIDE Berger round-robin tables](https://old.fide.com/fide/handbook.html?id=184&view=article) illustrate round-robin pairing; D093 defines the project's football algorithm rather than importing chess rules. This is approved Context design, not code, Phase completion or whole-v2 approval.

## PHASE 4 execution elaboration

This section elaborates existing D005/D035/D061/D062/D067/D079/D084/D095/D096 and
the individually confirmed D101-D103. It defines review obligations and observable
semantics, not physical enum spellings, migrations, a generated Specification or an
Implementation Plan.

### Lifecycle and identity interpretation

- The initial ScheduleCase retains one season's generation/submission history.
  Its approved initial ScheduleVersion is immutable structural evidence; UC14 does
  not rewrite that version or regenerate its pairings. Current published allocations
  come from each stable Match's current MatchScheduleRevision, with exact initial
  or change-version origin. Initial approval creates all Matches/revisions and the
  approved pointer atomically; failure exposes none of them.
- An editable initial draft may be incomplete/conflicting in time/venue allocation;
  generation itself must retain D093's complete valid fixture structure. Submission
  is complete and valid; immutable Pending permits approve, withdraw, return or reject.
  Returned/withdrawn/rejected content remains historical, and corrected resubmission
  uses a successor rather than editing the decided/submitted version. Regeneration
  uses explicit replacement confirmation and cleared manual values under D093.
- UC14 versions contain one action family: allocation adjustment (including eligible
  return from Postponed) or postponement, with several same-season items permitted.
  The version-level action in D095 does not introduce a mixed postpone/reallocate batch.
  Withdraw/return/reject preserve the published allocation. Approval checks every item,
  applies all effects or none, and records the originating version for every revision.
- Postponement changes Not started to Postponed and releases occupancy only on
  approval; retained previous timing is historical. Approved return changes Postponed
  to Not started with complete D101/D103-valid allocation. In progress/Ended and
  official-report references are read gates owned by PHASE 5, not UC14-editable fields.
  [D104](results.md#d104---explicit-recording-of-actual-match-progression) owns their
  explicit actual-progression recording; report return/withdrawal alone does not reset
  that recorded fact. [D106](results.md#d106---correction-of-mistakenly-recorded-match-progression)
  owns mistaken-fact correction authority; [D107](results.md#d107---actual-time-and-approved-schedule-discrepancy-evidence)
  owns discrepancy evidence. [D109](#d109---result-approved-reconciliation-of-erroneous-later-schedules)
  owns the narrowly evidenced reconciliation of a contradictory later revision/allocation;
  no generic schedule rewrite or retroactive UC14 is authorized.
  Late data entry under D063 means missing reports cannot prove no play occurred.

### D109 - Result-approved reconciliation of erroneous later schedules

**Status:** CONFIRMED by the Team Leader on 2026-12-10 (Asia/Bangkok), Q117-A. [Approval, alternatives and rationale](../../docs/adr/0013-match-report-and-official-result-lifecycles.md#q117---result-approved-schedule-reconciliation).

- **Narrow eligibility:** During independent UC18 approval, or UC19 approval when a correction newly exposes the anomaly, permit explicit reconciliation when evidence proves that the same Match actually played under a valid approved historical schedule basis and a later amendment wrongly treated it as unplayed. Bind the historical basis, erroneous later current revision, its decision/no-play evidence, actual times and discrepancy reason. Unproved validity, wrong Match identity or an unresolved conflict still blocks approval.
- **Scheduling-owned effect:** Through its protected internal service, Scheduling creates a reconciliation record/revision at the current processing time and releases the erroneous future planning commitment. Preserve all prior revisions and decision evidence. Do not backdate a schedule, delete/rewrite the erroneous revision, silently restore the old pointer or treat the Match as Postponed/cancelled. Ordinary kickoff discrepancies do not automatically release allocations.
- **Atomic coordination:** The result use-case transaction commits the explicit reconciliation, resulting current schedule revision, official report pointer, full-season statistics, affected history/review effects and audit together, or none. Include all affected season/Match/club/stadium resources under D096. Match identity, clubs, round and initial approved fixture remain unchanged; Results does not write Scheduling tables directly.
- **Historical provenance versus current sources:** Retain the exact approved report version that authorized a reconciliation. A later ordinary UC19 change may replace the current official pointer without changing that immutable origin. Revalidate corrected actual-time/discrepancy facts against retained reconciliation evidence; do not create another reconciliation, repoint its origin or treat its historical report as current statistical input merely because the official pointer changed.
- **Preserved boundaries:** No direct Postponed-to-In-progress path, generic historical schedule editor, automatic override of no-play evidence or new UC/role is added. The explicit approved reconciliation is the limited exception to ordinary D061 actual-time/schedule independence, not an implicit side effect of entering actual kickoff.
- **Verification implications:** Prove that an erroneous future commitment stops blocking other eligible fixtures, all old revisions/decisions remain readable, missing/invalid evidence rejects, failed statistics/audit rolls back release, wrong-Match references reject, and later score/card corrections retain original reconciliation provenance.

### Reviewed basis, evidence and projection

- Bind selected clubs to their current approved BM1 versions/home-ground basis and
  the effective seasonal regulation. Retain exact references and the selective
  descriptive snapshot needed to reproduce the approved schedule, including Club
  names/abbreviations and Stadium code/name. Do not expose BM1 contacts or copy its
  entire private payload into public schedule history. Current managed logos/fallbacks
  retain their separate media policy.
- For each UC14 item retain its reviewed Match state/current schedule revision and
  proposed values. Record relevant current rule/master/application basis for final
  review. Changed material basis requires conflict feedback and review/resubmission;
  never switch the approval to a newer source invisibly. A later BM1 home-ground
  correction does not mutate an existing Match's approved venue.
- If the reviewed current scheduled kickoff (or last approved pre-postponement kickoff)
  has passed by approval, the independent approver records the
  current positive non-occurrence basis for the affected Match(es), including what
  was checked, alongside actor/time/target in immutable decision evidence. A proposal's
  supportingBasis is input to this review, not a substitute for a current check. Keep
  decision evidence separate from immutable submitted content. Missing/contradictory
  basis blocks approval. No attachment service, live operator or separate kickoff
  approval workflow is required by this contract.
- Public projection contains only permitted published Match facts and current
  approved allocations; postponed historical times are labelled accordingly. Internal
  reasons, no-play evidence, preparer/approver identities, contacts and pending values
  remain access-scoped. Current Match rows do not expose a proposal's replacement
  before its atomic approval. Full UC15 navigation/filter workflows remain PHASE 6.

### Final transaction and integration obligations

- Share the D096 maintenance/security/season/club/stadium/case-version/receipt order
  with all competing writers. Discover all affected resources before mutation; include
  old and proposed clubs/venues needed to replace/release/check allocations. Shared
  Club/Stadium guards must cover cross-season contenders; season-only locking is
  insufficient. Include compatible per-Match/current-revision synchronization.
- Check the complete proposed set against itself and unaffected approved allocations
  after removing the affected old allocations as one set. This permits valid venue/time
  swaps and prevents partial multi-match acceptance. Pending proposals reserve nothing.
- After waits, resolve due regulations and recheck current session/authority/delegation,
  every preparer/editor exclusion, Open state, reviewed versions, D101 time, Match
  eligibility, D103 continuity/availability and D061 conflicts. Inherit actual prior
  content contributors into copied successors; copying cannot enable self-approval.
- Approval creates decision/history, Match revisions/current pointers, publication
  effects, required audit and D084 receipt in the same caller-owned transaction.
  No called module commits independently. Unknown outcomes use the same command key
  and receipt recovery; replay rechecks current access. Known-rollback retries retain
  the existing three-total-attempt bound. Failure preserves the prior complete state.
- Install actual scheduleFreeze facts and scheduling impact/pending-work contributions
  with the scheduling schema/writers. Apply the [incremental source contract](../design/architecture.md#incremental-domain-source-availability)
  so a shared Match table does not pretend PHASE 5 sources were introduced. An installed
  source with unavailable/incomplete facts fails closed rather than returning empty facts.
- Reuse shared UI controls and HTTP/session recovery. Provide whole-schedule validation
  counts and identifiable affected items; the shared bounded field-error list alone
  cannot represent every possible error in 380 fixtures. Preserve unsaved corrections,
  saved-version review and uncertain-command recovery without exposing technical IDs
  as ordinary business labels. New screen layouts still require later design approval.

## D096 execution authority and transaction matrix

Read this with the existing route/DTO map and [shared D096 contract](../design/architecture.md#d096---api-execution-synchronized-csrf-and-transaction-contracts). The rows derive existing rights, not new grants. Each handler binds its exact action/version/revision, field allowlist and safe response to these gates. R denotes a critical D084 receipt-bearing command; ordinary draft edits still use expectedRevision. System Administrator is not implicit business authority; Season Manager means the assigned-season role.

| UC | Authority and permitted action family | Final state/scope checks and atomic effects |
|---|---|---|
| UC12 | Separately granted shared Stadium master-management authority | D034/D036/D058/D059/D092 and D099 discontinuation/resumption; preserve historical references. Dates/occupancy remain UC13/UC14 scope. |
| UC13 | Assigned Scheduling Officer prepares/submits; independent assigned Season Manager approves initial schedule | R for initial approval. D093 Draft-only regeneration/whole replacement, D060 structure and D061 cross-season conflict checks. Create stable Match records/initial revisions, publish complete schedule and audit in one transaction; no delegated initial approval. |
| UC14 | Assigned Scheduling Officer prepares adjustment/postponement/return; independent assigned Season Manager or valid D019 delegated Scheduling Officer approves | R for approval/application. Exact proposal/current schedule revision, all-preparer/editor exclusion, not-started basis, D061 allocations and D067 return rules; apply entire affected set or none and retain Match UUIDs. |
| UC15 | Public Viewer for published schedule/results; internal draft work uses its owning authorized UC13/UC14 routes | GET projections only. D032/D067 field/status/timing boundaries; unapproved proposals and unofficial scores never become public; no write endpoint or occupancy reservation. |
