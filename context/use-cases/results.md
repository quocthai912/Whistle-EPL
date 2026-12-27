# Match reports, results, and statistics: UC16-UC20

[Entry point](../README.md) · [Business/BM/QĐ](../business.md) · [Quality](../quality.md) · [Open decisions](../open-decisions.md)

Current UC flows retain source codes/pages and incorporate explicitly approved refinements. The authoritative rules for this domain are linked below; approval/source/rationale evidence is in English ADRs. These are Context documents, not generated feature Specifications. Analysis figures are not approved API/schema designs. See [sources](../sources.md).

## UC16

Current rules: [D047](results.md#d047---bind-match-event-catalogs-to-recorded-actual-kickoff), [D048](results.md#d048---record-actual-kickoff-in-the-report-and-confirm-it-with-the-official-result), [D063](results.md#d063---separate-match-report-version-and-official-result-lifecycles), [D064](results.md#d064---kickoff-based-appearance-eligibility-and-report-defined-goalkeepers), [D065](results.md#d065---structured-event-minutes-score-checks-and-referee-signature-references).

**Create a match report**

Source: §2.4.1.16, pp.109-112 (description, specification table, and analysis figures). See [PDF cross-check guidance](../sources.md#pdf).

**Business context:** Allows authorized users to create a report for a validly scheduled match. It records player appearances and match events, including goals, scoring times, goal types, and cards. Data must provide sufficient basis for score validation and result confirmation.

**Description:**

Create a match report and record match information and events.

**Actors:**

Results Officer.

**Preconditions:**

1. The match has a valid schedule.
2. The operator has permission to create match reports.
3. Related player and registration data can be checked.

**Postconditions:**

The match report is saved in a status appropriate to the process; creating it alone does not make the result official.

**Main flow:**

1. The user selects the match.
2. The system checks that the match has a valid schedule.
3. The system displays match information and related registered players.
4. When recording that actual play has begun or ended, the Results Officer uses the explicit progression action and actual times under [D104](#d104---explicit-recording-of-actual-match-progression), including after-match entry. Preparing an incomplete report does not require asserting that play has occurred; ordinary draft saving does not infer progression.
5. The user enters both teams' appearance lists.
6. Check club-season registration at actual kickoff and report-position goalkeeper completeness under [D064](results.md#d064---kickoff-based-appearance-eligibility-and-report-defined-goalkeepers).
7. The user records goals, goal types, regulation/stoppage-time minutes, yellow/red cards, and related players/clubs.
8. The system checks event completeness and consistency.
9. The user saves the match report.
10. The system records report status and reports the result.

**Alternative flow:**

An unfinished report can continue to be updated before proceeding to confirmation under the process.

**Exceptions:**

1. Player belongs to the wrong club or lacks valid registration: reject that player's inclusion in the appearance list.
2. Event lacks a required type or time: request completion.
3. Score does not match recorded goals: do not allow the report to be confirmed as valid.
4. Data-save failure: do not leave an inconsistent match report.

## UC17

**Update a match result**

Actual progression recording also remains available within UC17 under [D104](#d104---explicit-recording-of-actual-match-progression), separately from ordinary result edits or submission. Neither saving unofficial content nor submitting it is an implicit progression command.

Source: §2.4.1.17, pp.112-114 (description, specification table, and analysis figures). See [PDF cross-check guidance](../sources.md#pdf).

**Business context:** Allows authorized users to update result data from a match report. The updated result is not automatically official; official recognition is performed through UC18 - Confirm a match result.

**Description:**

Update the score and result data based on the match report.

**Actors:**

Results Officer.

**Preconditions:**

1. The match exists and is validly scheduled.
2. A match report or result data is available for updating.
3. The operator has update permission.

**Postconditions:**

Save the result pending confirmation or in the corresponding agreed status; do not use it as an official result before UC18.

**Main flow:**

1. The user selects the match.
2. The system loads the report and existing result.
3. The user updates the score or result information using match data.
4. The system checks consistency between the score and goal events.
5. The system checks match status and update permission.
6. The user confirms saving the updated data.
7. The system saves the result in the appropriate status.
8. The system records the log and reports the result.

**Alternative flow:**

No data changed: retain the existing result.

**Exceptions:**

1. Score does not match goal events: reject saving it as a valid result.
2. Result already officially confirmed: do not use the ordinary update process; use UC19 - Correct a confirmed match result within approved scope and authority.
3. Insufficient permissions or concurrently changed data: reject or require reload.
4. Data-save failure: preserve the previous state.

## UC18

Current rules: [D063](results.md#d063---separate-match-report-version-and-official-result-lifecycles), [D064](results.md#d064---kickoff-based-appearance-eligibility-and-report-defined-goalkeepers), [D065](results.md#d065---structured-event-minutes-score-checks-and-referee-signature-references).

**Confirm a match result**

Source: §2.4.1.18, pp.115-118 (description, specification table, and analysis figures). See [PDF cross-check guidance](../sources.md#pdf).

**Business context:** Allows authorized users to validate and confirm an official result after the match ends. The system must ensure consistency with the match report, prevent repeated confirmation, and avoid partial updates to dependent data. After successful confirmation, standings, statistics, and related reports must reflect the recognized result.

**Description:**

Validate and transition a match result to official status.

**Actors:**

Organizing Committee / Season Manager.

**Preconditions:**

1. The match has ended.
2. The match report and result have been updated.
3. The operator has confirmation permission.
4. The match result has not yet been officially confirmed.

**Postconditions:**

1. The result is marked official.
2. Standings and related statistics are recalculated or synchronized.
3. The confirmation log is recorded.
4. Reports based on official results can use the new data.

**Main flow:**

1. The confirmer selects the match.
2. The system loads match status, report, and result.
3. The system checks confirmation permission.
4. The system checks that the match has ended and is not yet confirmed.
5. The system validates the appearance list, player registrations, and match events.
6. The system checks goal types, times, own goals, cards, and score consistency.
7. The system displays the data to confirm.
8. The user confirms.
9. The system saves official result status.
10. The system updates standings and related statistics and records the log in a consistent process.
11. The system reports the result.

**Alternative flow:**

1. The confirmer finds data requiring correction: cancel confirmation and return to authorized data updating.
2. Result already confirmed: report its current status and do not confirm again.

**Exceptions:**

1. Match not ended or invalid report: reject confirmation.
2. Insufficient permissions: reject.
3. Result data changed concurrently: require reload and review.
4. Failure while updating the result, standings, or statistics: do not leave an official result with stale dependent data.

## UC19

Current rules: [D005](administration.md#d005---separate-preparation-and-approval-responsibilities), [D049](results.md#d049---revalidate-events-when-corrected-kickoff-changes-the-applicable-catalog), [D063](results.md#d063---separate-match-report-version-and-official-result-lifecycles).

**Correct a confirmed match result**

Source: §2.4.1.19, pp.118-121 (description, specification table, and analysis figures). See [PDF cross-check guidance](../sources.md#pdf).

**Business context:** Allows authorized users to correct an officially confirmed result on a valid basis. Because the result affects standings, statistics, and reports, preserve before/after history, check permissions, and process the change consistently. Direct updates that leave dependent data incorrect are not permitted.

**Description:**

Correct an official result with valid authority and basis while updating dependent data.

**Actors:**

Organizing Committee / Season Manager; Results Officer (if authorized).

**Preconditions:**

1. The match has an official result.
2. The operator has correction permission.
3. A basis and reason for the correction exist under the approved process.

**Postconditions:**

1. The new result is validly saved.
2. Before/after history and the correction reason are recorded.
3. Standings, statistics, and related reports are updated consistently.
4. The operation log is saved.

**Main flow:**

1. The user selects a match with a confirmed result.
2. The system loads the current result and correction history.
3. The user enters corrected data and a reason.
4. The system checks permissions, match status, and current data.
5. The system validates the report, goal/card events, and score consistency.
6. The system detects whether data changed after the user opened it.
7. The system displays before/after data.
8. Submit the correction version for another authorized person to approve under [D005](administration.md#d005---separate-preparation-and-approval-responsibilities)/[D049](results.md#d049---revalidate-events-when-corrected-kickoff-changes-the-applicable-catalog)/[D063](results.md#d063---separate-match-report-version-and-official-result-lifecycles).
9. After valid approval, save the new result and correction history; keep the previous official result while pending.
10. The system recalculates standings, statistics, and affected report data.
11. The system records the log and reports the result.

**Alternative flow:**

1. The user cancels before confirmation: leave data unchanged.
2. Supporting evidence for a correction is incomplete: request completion before processing.

**Exceptions:**

1. Insufficient permissions: reject.
2. Current result changed concurrently: require reload and confirmation against the latest data.
3. Invalid correction data: reject the update.
4. Failure saving the result or updating dependent data: do not leave partial updates.
5. Effective regulations cannot be identified: do not infer correction rules.

## UC20

Current storage/recalculation policy: [D083](#d083---stored-official-statistics-with-full-season-recalculation).

Current rules: [D064](results.md#d064---kickoff-based-appearance-eligibility-and-report-defined-goalkeepers), [D066](publication.md#d066---shared-standings-ranks-and-shared-individual-awards).

**Update standings and statistics**

Source: §2.4.1.20, pp.121-123 (description, specification table, and analysis figures). See [PDF cross-check guidance](../sources.md#pdf).

**Business context:** Status: Internal processing, not an independent function allowing users to change points arbitrarily.

**Description:**

Calculate and synchronize seasonal standings and player statistics from confirmed match results.

**Actors:**

No separate initiating actor; the system runs automatically after UC18 - Confirm a match result or UC19 - Correct a confirmed match result.

**Preconditions:**

1. An official result has been validly confirmed or corrected.
2. The season's points and ranking regulations have been identified.

**Postconditions:**

Standings and player statistics accurately reflect the related official results.

**Main flow:**

1. UC18 or UC19 triggers updates to standings and related statistics.
2. The system retrieves related official results.
3. The system calculates matches, wins, draws, losses, goals for, goals against, goal difference, and points.
4. The system applies ranking criteria and configured seasonal tiebreakers.
5. The system updates player goals from valid goal events, excluding own goals from individual totals.
6. The system calculates goalkeeper clean sheets from official results and appearance lists under QĐ5.7.
7. The system saves or synchronizes standings and player statistics.
8. The system reports processing results to the calling business operation.

**Alternative flow:**

A pending, returned or rejected correction leaves the current Official Result and statistics unchanged, as does withdrawal before a decision; a successful confirmation/correction follows D083's full-season recalculation.

**Exceptions:**

1. Effective ranking regulations cannot be identified: do not apply another season's rules.
2. Calculation or storage failure: do not leave standings/player statistics partially updated.
## Current managed media behavior

Use [media policy](../design/media.md) for current logos, player portraits and fallback. These displays do not change the UC business authority or calculations.

## Current confirmed rules

The rules below are the authoritative current policy for this domain. The UC flows/source clauses above are read with these explicit refinements, not as a separate version. Approval evidence and interview-time notes are in the linked English ADR records; outstanding work is in [open decisions](../open-decisions.md).

### D047 - Bind match event catalogs to recorded actual kickoff

**Confirmed policy.** [Approval, source and rationale](../../docs/adr/0010-immutable-approved-season-regulation-versions.md#d047-english-evidence).

- **Source:** O07/O09/O12; QĐ6.4, UC16/UC19; [D042](registration.md#d042---immutable-approved-versions-of-seasonal-regulations)/[D043](registration.md#d043---immediate-or-future-regulation-effectivity-without-backdating)/[D046](registration.md#d046---preserve-codes-and-meanings-of-referenced-goal-and-card-types).

- **Decision:** Use the goal/card catalog effective at the match's recorded actual kickoff, rather than the data-entry or correction time. Record that actual-start instant and the applicable regulation-version basis. Late entry or correction does not by itself switch the match to a newer catalog.

- **Withdrawal boundary:** A type withdrawn in a later regulation version remains available for a match whose applicable catalog included it. The withdrawal affects matches starting when the new version is effective, while preserving historical event interpretation.

- **Official corrections:** Corrections to official results still require the confirmed authorized approval process; no automatic historical data modification is authorized.

### D048 - Record actual kickoff in the report and confirm it with the official result

**Confirmed policy.** [Approval, source and rationale](../../docs/adr/0010-immutable-approved-season-regulation-versions.md#d048-english-evidence).

- **Source:** O07/O09/O12; UC16-UC19; [D005](administration.md#d005---separate-preparation-and-approval-responsibilities)/[D047](results.md#d047---bind-match-event-catalogs-to-recorded-actual-kickoff).

- **Decision:** The Results Officer enters actual kickoff from the match's business basis within UC16/UC17. Distinguish scheduled and actual start in the UI; do not silently treat the scheduled time as confirmed actual kickoff. Actual kickoff is mandatory before submitting the result for official confirmation.

- **Confirmation/correction:** The authorized confirmer reviews this instant together with the report under UC18 and [D005](administration.md#d005---separate-preparation-and-approval-responsibilities)'s separation rule. After official confirmation, changing actual kickoff must use the approved UC19 correction process. There is no separate actual-kickoff approval workflow.

- **Operational scope:** Entry may occur after the match; staff are not required to operate the system at kickoff. If actual kickoff changes across a catalog-version boundary, revalidate all events against the corrected instant's catalog and block submission or approval until incompatible events are corrected under [D049](#d049---revalidate-events-when-corrected-kickoff-changes-the-applicable-catalog).

### D049 - Revalidate events when corrected kickoff changes the applicable catalog

**Confirmed policy.** [Approval, source and rationale](../../docs/adr/0010-immutable-approved-season-regulation-versions.md#d049-english-evidence).

- **Source:** O07/O09/O12; UC16-UC20; [D005](administration.md#d005---separate-preparation-and-approval-responsibilities)/[D036](../business.md#d036---correct-erroneous-master-data-with-separate-review-of-affected-business-records)/[D047](results.md#d047---bind-match-event-catalogs-to-recorded-actual-kickoff)/[D048](results.md#d048---record-actual-kickoff-in-the-report-and-confirm-it-with-the-official-result).

- **Decision:** Permit correction of actual kickoff across a catalog-version boundary. Determine the catalog for the proposed corrected instant and revalidate all events in the proposed report. Identify incompatible events; the preparer must correct them using the business basis. Do not automatically remap event types or delete events.

- **Validation gate:** Block submission or approval until all such errors are resolved.

- **Official boundary:** For an already official result, keep all changes in the UC19 correction proposal. Existing official kickoff, catalog and result remain unchanged while approval is pending. After a valid proposal is approved by a different authorized person, apply all related changes consistently, recalculate statistics where necessary and retain history.

### D063 - Separate match, report-version and official-result lifecycles

**Confirmed policy.** [Approval, source and rationale](../../docs/adr/0013-match-report-and-official-result-lifecycles.md#d063-english-evidence).

- **Source:** O08/O09/O12; UC16-UC20; [D005](administration.md#d005---separate-preparation-and-approval-responsibilities)/[D047](results.md#d047---bind-match-event-catalogs-to-recorded-actual-kickoff)-[D049](results.md#d049---revalidate-events-when-corrected-kickoff-changes-the-applicable-catalog)/[D062](scheduling.md#d062---schedule-approval-publishes-immediately-and-adjustments-are-versioned).

- **Postponement extension:** [POSTPONE-01](scheduling.md#postpone-01---first-version-match-postponement) requires a distinct Postponed branch; authority and return transitions follow [D067](scheduling.md#d067---approved-postponement-and-return-through-uc14). This does not turn postponement into an Official Result.

- **State groups:** Normal match progression: Not started -> In progress -> Ended. Report version: Draft -> Pending confirmation -> Confirmed, with return for supplementation or withdrawal before a decision. Result: Unofficial -> Official, with correction proposals managed separately.

- **Actual times:** The Results Officer records actual kickoff and actual end in the report. Require both before submission; end must be after start. Scheduled time or planned duration alone cannot establish completion. Both actual instants may be entered after the match; live operation at start/end is not required.

- **Version control:** Keep one report case per match with historical versions, and at most one version pending confirmation or correction at a time. Submitted content is immutable; withdrawal/return and a new submitted version are required for changes.

- **Initial confirmation:** UC18 requires an ended match and a complete validated report, with previously confirmed authority/separation rules. Saving the report or entering a score does not make it official.

- **Corrections/consistency:** The current official result remains public and feeds statistics pending UC19 approval. Return/rejection/withdrawal of a correction does not invalidate it. Successful confirmation/correction consistently updates result, statistics and history under UC18-UC20 and [D083](#d083---stored-official-statistics-with-full-season-recalculation); failure must not leave partial official/statistical updates.

### D104 - Explicit recording of actual Match progression

**Status:** CONFIRMED by the Team Leader on 2026-12-10 (Asia/Bangkok), Q112-A. [Approval, alternatives and rationale](../../docs/adr/0013-match-report-and-official-result-lifecycles.md#q112---explicit-actual-match-progression). This refines D063 after Q98; it does not replace the separate report/result lifecycles.

- **Recording authority and intent:** The assigned Results Officer explicitly records that the Match has actually begun or ended within UC16/UC17, together with the corresponding actual times. Saving ordinary draft content or submitting a report is not itself this progression command. No new role, separate kickoff-approval workflow, Live Score capability or timer-based inference is introduced.
- **Late entry and atomicity:** Staff may record start then end after the Match in one transaction. Record the report basis, Match state/revision and required audit consistently; failure leaves none of those effects partially applied. Existing D084/D096 authorization, revision and ordered-lock contracts remain applicable.
- **Report lifecycle independence:** Return or withdrawal of a report does not automatically undo recorded actual progression or assert that the Match never took place. Initial report progression does not create an Official Result or statistical contribution. Existing Postponed/approved-return and Closed-season gates remain effective.
- **Correction/discrepancy boundary:** [D106](#d106---correction-of-mistakenly-recorded-match-progression) owns mistaken-fact correction authority, [D107](#d107---actual-time-and-approved-schedule-discrepancy-evidence) owns discrepancy evidence, and [D108](#d108---pending-progression-correction-and-report-disposition) owns pending-report effects. [D109](scheduling.md#d109---result-approved-reconciliation-of-erroneous-later-schedules) permits only its explicit, independently approved scheduling reconciliation. No generic reverse-state operation or override of immutable submitted/official content is authorized. Post-official actual-time changes still use UC19 under D048/D049/D063.
- **Verification allocation:** PHASE 5 verifies explicit versus ordinary-save/submit behavior, atomic late entry, unchanged state after report return/withdrawal and revision-based races with UC14. PHASE 4 regression retains its target-Match eligibility checks; PHASE 10 verifies integrated lifecycle behavior.

### D106 - Correction of mistakenly recorded Match progression

**Status:** CONFIRMED by the Team Leader on 2026-12-10 (Asia/Bangkok), Q114-A. [Approval, alternatives and rationale](../../docs/adr/0013-match-report-and-official-result-lifecycles.md#q114---mistaken-progression-correction-authority).

- **Two distinct changes:** Before an Official Result, correcting timestamps while preserving the already recorded start/end facts retains existing report-preparation rights and exact-version gates. A correction that reverses recorded progression requires a reasoned, evidence-backed proposal by the assigned Results Officer and approval by an assigned Season Manager who is not any preparer/editor of that proposal. This approval requirement is a new explicit refinement; it is not an inferred extension of D005 to ordinary progression recording.
- **Permitted factual correction:** Ended may return to In progress if the end was mistakenly recorded and the Match had not ended. In progress or Ended may return to Not started only if the Match had actually not begun. The approved correction repairs erroneous recording; it must not undo a real occurrence, model an interruption/cancellation or directly change a published schedule.
- **Official and seasonal boundaries:** The path is available only before an Official Result and remains subject to Open-season, current authority and reviewed-basis checks. Actual-time changes after official recognition use UC19; this policy does not authorize invalidating an Official Result or resetting an officially recognized Match to unplayed.
- **Version/history protection:** Preserve reason, evidence and before/after history; do not edit immutable submitted report content. Report return/withdrawal alone still does not reverse progression. [D108](#d108---pending-progression-correction-and-report-disposition) defines proposal/report coexistence, blocking and atomic return after approval.
- **Verification implications:** Exercise mistaken end versus mistaken start, authorized independent approval, editor/self-approval rejection, Closed-season and post-official rejection, stale basis and complete rollback. Preserve D064/D065 eligibility/event checks whenever corrected actual times affect their basis.

### D108 - Pending progression correction and report disposition

**Status:** CONFIRMED by the Team Leader on 2026-12-10 (Asia/Bangkok), Q116-A. [Approval, alternatives and rationale](../../docs/adr/0013-match-report-and-official-result-lifecycles.md#q116---pending-progression-correction-and-report-disposition).

- **Separate pending limits:** At most one submitted pending D106 progression-correction proposal exists per Match. It may coexist with the one pending initial report permitted by D063; these are distinct typed workflows, not a shared pending-version constraint. A draft correction proposal does not block ordinary work.
- **Pending gate:** Once the correction proposal is submitted, block initial UC18 confirmation, new report submission and changes to the recorded progression facts forming its reviewed basis. Allow withdrawal, return and rejection under their owning authority; pending alone does not reverse the Match or change official statistics.
- **Successful approval:** In the same transaction, apply the independently approved factual correction and return any pending initial report for supplementation. Record the linked correction decision as the processing reason, preserve submitted content/history, advance affected revisions and audit consistently. A successor must be prepared and revalidated before resubmission. Draft report content is retained for comparison and revalidation, without automatic event deletion or submission.
- **Other outcomes:** Rejection or withdrawal of the correction proposal does not change recorded progression or report content. Subsequent report work still requires current authorization, exact state/revision and validation. If an Official Result was committed before a valid correction submission, the pre-official correction path is no longer available; use the existing UC19 boundary.
- **Execution/verification:** Submission, UC18 and correction approval synchronize under D084/D096. Verify draft-versus-pending gates, coexistence limits, automatic return without content mutation, successor validation, concurrent submission/confirmation, rollback and same-key replay without duplicate return effects.

### D107 - Actual-time and approved-schedule discrepancy evidence

**Status:** CONFIRMED by the Team Leader on 2026-12-10 (Asia/Bangkok), Q115-A. [Approval, alternatives and rationale](../../docs/adr/0013-match-report-and-official-result-lifecycles.md#q115---actual-time-discrepancy-evidence-and-review).

- **Actual versus planned:** Do not require actual kickoff to equal scheduled kickoff or invent a numerical tolerance. Record actual times as sporting facts distinct from approved planning. Preserve the reviewed approved schedule basis and all schedule history; do not silently select a historical revision, overwrite the current schedule or manufacture a retroactive UC14 change.
- **Additional evidence triggers:** Require a discrepancy reason and original-report basis when actual kickoff is earlier than scheduled, is on a different local date under D024, or a later approved schedule revision contradicts reported actual play. A later kickoff on the same local date needs the existing scheduled/actual display and report evidence, without an additional reason for every minute of delay.
- **Independent confirmation review:** The existing independent UC18 confirmer must review the discrepancy and its source evidence. Block official confirmation while a validity conflict remains unresolved or a valid scheduled Match cannot be established. This is review within UC18, not a separate kickoff-approval workflow.
- **Retained exclusions:** No direct Postponed-to-In-progress transition, retroactive UC14, automatic schedule overwrite, new actual-venue field, forfeit or interruption/cancellation capability is introduced. D067 still requires approved return from Postponed.
- **Approved disposition:** [D109](scheduling.md#d109---result-approved-reconciliation-of-erroneous-later-schedules) now governs the narrowly evidenced reconciliation of a contradictory later amendment and its active allocation. D107 alone remains an evidence/review rule, not a generic release or schedule-rewrite authority.
- **Verification implications:** Cover earlier kickoff, different local date, same-day delay, later contradictory approval, missing evidence, unresolved validity, wrong Match identity and Postponed bypass attempts; preserve source/history under failure and concurrent changes.

### D111 - Evidence-backed eligibility-impact review disposition

**Status:** CONFIRMED by the Team Leader on 2026-12-10 (Asia/Bangkok), Q119-A. [Approval, alternatives and rationale](../../docs/adr/0013-match-report-and-official-result-lifecycles.md#q119---eligibility-impact-review-authority-and-outcomes).

- **Preparation and independent decision:** The assigned Results Officer prepares the review with exact affected report/source basis, evidence and rationale. An assigned Season Manager who is not any preparer/editor of that review decides its disposition. No new role, implicit System Administrator business right or delegation beyond D019 is introduced. Registry & Registration retains ownership of source eligibility decisions; Match Results reviews their sporting impact.
- **Verified no impact:** Resolve the review hold only on evidence that corrected source facts do not make the assessed report/appearance or sporting facts invalid. This is not an eligibility waiver or permission to disregard an actual violation. Bind the exact current assessed report and corrected source basis; changed basis requires fresh review under D084/D096.
- **UC19 required:** Keep the hold until an independently approved, valid UC19 correction has completed and the review is reassessed on the resulting basis. A successful request or projection rebuild alone does not resolve review. The reassessment must establish an evidenced valid disposition rather than silently close the issue.
- **Unresolved/out of scope:** Keep the hold when the factual issue has no valid remedy in approved first-version scope. Do not invent forfeiture, sanctions, eligibility exceptions or deletion of a real appearance/event. A defined unresolved case is an operational exception blocking that season's finalization, not automatically a global Specification blocker.
- **Proposal versus impact:** Return, rejection or withdrawal of a review proposal does not resolve the underlying impact. Preserve proposals, evidence, decisions, before/after status and current unresolved causes; do not use a generic RESOLVED toggle or overwrite history.
- **Seasonal boundary:** Seasonal review resolution requires Open state or successful approved reopening under D074. A permitted shared-master correction may discover/flag impacts involving a Closed season, but does not automatically reopen it or alter official outcomes/summary snapshots. Internal review facts remain subject to D033/D094 visibility and current authorization.
- **Atomicity and verification:** Coordinate disposition and applicable D110/D112 holds/readiness/audit under the caller's ordered season transaction. Verify self/editor approval denial, truthful no-impact evidence, UC19-required persistence, unresolved scope, rejected/withdrawn proposals, stale sources, Closed-season gates, rollback and concurrent finalization.

### D064 - Kickoff-based appearance eligibility and report-defined goalkeepers

**Confirmed policy.** [Approval, source and rationale](../../docs/adr/0013-match-report-and-official-result-lifecycles.md#d064-english-evidence).

- **Source:** O02/O06/O09/O12; QĐ3.2/QĐ5.7, BM3, UC16/UC18/UC20; [D047](results.md#d047---bind-match-event-catalogs-to-recorded-actual-kickoff)/[D048](results.md#d048---record-actual-kickoff-in-the-report-and-confirm-it-with-the-official-result)/[D056](registration.md#d056---playing-effective-intervals-and-consistent-club-transfers).

- **Eligibility instant:** Each appearing player needs a validated registration for the correct club-season whose playing-effective interval contains actual kickoff. Late report entry does not substitute the player's current club for the historical basis.

- **Appearance lists:** Each team has a nonempty list. A player appears at most once per match and belongs to one of its two teams. First-version scope adds no mandatory eleven-player count, tactical formation or substitution management.

- **Shirt/position:** Take shirt number from the applicable registration at the assessment instant. Record match position separately; it may differ from profile position. Both use the [D092 controlled position catalog](../business.md#d092---shared-field-validation-identifiers-and-reference-catalogs).

- **Goalkeeper validation:** Before submission/confirmation, each team's report list must identify exactly one goalkeeper by match position. Missing or multiple goalkeepers block submission/confirmation until corrected; do not automatically choose one or skip statistics.

- **Clean sheets:** For official results, a team conceding no goals credits one clean sheet to its report-defined goalkeeper. Goalkeeper substitutions remain outside source scope.

- **History:** At confirmation preserve registration basis, name, shirt number and match position. Subsequent transfer/master updates do not automatically change the report; official corrections still follow UC19.

### D065 - Structured event minutes, score checks and referee-signature references

**Confirmed policy.** [Approval, source and rationale](../../docs/adr/0013-match-report-and-official-result-lifecycles.md#d065-english-evidence).

- **Source:** O09/O12; BM3, QĐ3.3-QĐ3.5, UC16-UC19; [D046](registration.md#d046---preserve-codes-and-meanings-of-referenced-goal-and-card-types)-[D049](results.md#d049---revalidate-events-when-corrected-kickoff-changes-the-applicable-catalog)/[D063](results.md#d063---separate-match-report-version-and-official-result-lifecycles)/[D064](results.md#d064---kickoff-based-appearance-eligibility-and-report-defined-goalkeepers).

- **Event minutes:** Store integer main minute 1-90 and nonnegative integer added time; positive added time is allowed only with main minute 45 or 90. Display 45+2 or 90+5 without converting 45+2 to minute 47. First-half added time sorts before minute 46.

- **Scope:** This is the first-version report convention, without extra-time or penalty-shootout events. [D061](scheduling.md#d061---seasonal-planning-intervals-and-system-wide-schedule-conflict-checks) planning duration remains separate.

- **Event validity:** Require an appearing player, the player's correct club, a valid type from the match's applicable catalog and a valid event time. Retain source default types; add no types implicitly.

- **Score:** Derive scores from valid goals; own goals benefit the opposing team and do not count toward personal goals. The entered final score must match; mismatch blocks submission/confirmation.

- **Cards:** Record yellow/red cards from the report, without automatic suspensions, forfeitures or a disciplinary subsystem.

- **Referee basis:** Before submission require referee full name, original-report identifier/reference and the inputter's confirmation of cross-checking the signature on the original. Retain verifier/time; the approver reviews this basis with the report.

- **History/attachments:** Preserve events and referee basis in the confirmed version; corrections use UC19. First version requires no signature image, scanned attachment or digital-signature implementation. This specifies v2 representation of BM3's signature basis, not deletion of the source field.

### D083 - Stored official statistics with full-season recalculation

**Status:** CONFIRMED by the Team Leader, Q83 option A and its full common package. [Approval and rationale](../../docs/adr/0013-match-report-and-official-result-lifecycles.md#q83---stored-statistics-and-full-season-recalculation).

- **Authoritative input:** Calculate from the currently referenced confirmed report/Official Result version of each match. Drafts, pending confirmations and unapproved corrections are excluded.
- **Derived storage:** Persist ClubSeasonStats by season/club and PlayerSeasonStats by season/player as regenerable derived data, not manually editable sporting outcomes.
- **Transaction synchronization:** Season-scoped locking and retry/idempotency follow [D084](../design/architecture.md#d084---revision-checks-idempotent-commands-and-targeted-transaction-locks).
- **Recalculation strategy:** After each successful result confirmation/correction, aggregate the complete affected season from its current Official Results and update its derived statistics in the same transaction. Do not use incremental subtraction/addition as the selected first-version strategy.
- **Atomic effects:** Commit the official report-version pointer, D083 full-season statistics rebuild and source revision, history, required D071/D073 review/reconfirmation markers and D094 audit record in the same transaction under D030/D063/D079/D096. Failure rolls back the complete operation.
  Include [D127 revalidation and evidence](publication.md#d127---sporting-basis-of-approved-ranking-resolutions) for each applied ranking order in the UC19 transaction.
  Preserve [D130](publication.md#d130---ranking-resolution-case-identity) traceability between the correction, affected cases and recalculated obligations, including those without a Draft.
- **Historical basis:** Use match reports, appearances and their registration basis for player/club attribution. A later club transfer does not move historical goals to the new club.

- **Public roster versus official source:** [D116](publication.md#d116---public-lookup-after-a-registration-is-recorded-in-error) excludes a recorded-in-error registration as public roster/profile/media eligibility; it does not remove current Official Results, appearances or statistical contributions. Preserve D063/D110/D111 and the official source context until a valid UC19 correction changes it.
- **One interpretation:** Statistics & Reporting owns formulas, ties and awards; Dashboard, lookup and XLSX use that common data/interpretation. Multiple historical versions cannot double-count a match.
- **Verification:** Preserve HQ-02 update and HQ-04 reporting thresholds and verify them on representative datasets; selecting full-season recalculation is not evidence of performance acceptance.
- **Remaining contracts:** Exact aggregate columns, source/revision markers, indexes, concurrency and recovery/rebuild mechanics remain technical elaboration. Official reports and version snapshots remain authoritative; projections do not replace them.

## Derived REST and DTO contract map

This table derives routes/input groups from approved D001-D085 and this document's owning UCs; it is a technical design draft, not controller/DTO code or a generated feature Specification. Routes are relative to /api/v1. Braced segments are path parameters, not unrestricted operations: every action is explicitly allowlisted. Unspecified field lengths, enum spellings and detailed per-role/error mappings remain in the open register.

| UC | Route/operation family | Input/output contract | Binding checks |
|---|---|---|---|
| UC16 | GET /matches/{matchId}/report; POST /matches/{matchId}/report-versions | Match identity and new draft basis; return the authorized case/version view. | D063 one report case per match; scheduling alone does not create an Official Result. |
| UC17 | PATCH /match-report-versions/{versionId}; POST /match-report-versions/{versionId}/submit | Actual start/end, appearance entries, goal/card events, score and referee/original-signature basis; expectedRevision. Nested entries use identifiers and typed mainMinute/addedMinute values. | D047-D049/D063-D065; submitted content immutable; appearances/catalog/score gates required. |
| UC18 | POST /match-report-versions/{versionId}/confirm | Exact submitted version, expected aggregate revision and D084 command key; source/permission/state validation is server-side. | D005/D063/D083; ended match and independent confirmation; result/statistics/history commit together. |
| UC19 | POST /matches/{matchId}/result-corrections; POST /result-corrections/{requestId}/{action} | requestId identifies the proposed corrected MatchReportVersion.id in the existing report case. Bind baseOfficialReportVersionId and correctionReason as proposal content under the [D095 correction mapping](../design/architecture.md#results-and-projections-dictionary); explicit submit/approve/return/reject/withdraw commands target that exact version. | D005/D049/D063/D083; baseline belongs to the same match and must still be its current official version at submission/approval; previous official result remains effective while pending. |
| UC20 | Internal transaction operation called by UC18/UC19; no public statistics-edit endpoint | Consume current official report references and seasonal rules; regenerate the affected season's approved projections. | D083/D084; lock/recalculate/commit with the initiating business operation. |

All mutations validate their operation-specific allowlist; editable aggregates use expectedRevision, approval targets identify submittedVersionId as appropriate, and critical commands carry Idempotency-Key under D084. JSON replies follow D085; file bytes are the documented exception. The response-envelope requestId identifies an HTTP attempt, distinct from UC19's correction-version path parameter and the command's Idempotency-Key. These names elaborate the approved contract without adding business permissions or exposing CLI bootstrap/recovery over HTTP.

[D104](#d104---explicit-recording-of-actual-match-progression) additionally requires explicit start/end recording commands within UC16/UC17, distinct from PATCH/save/submit and protected by reviewed Match/schedule basis and the shared execution contract. [D106](#d106---correction-of-mistakenly-recorded-match-progression) adds independently approved mistaken-fact correction and [D107](#d107---actual-time-and-approved-schedule-discrepancy-evidence) adds discrepancy evidence/review. Exact route/DTO mapping remains technical elaboration; a generic state PATCH is not authorized. D108 governs proposal/report coexistence and D109 governs explicit Scheduling reconciliation; their exact route/DTO mapping remains engineering elaboration, rather than a generic writable state API.

## D096 execution authority and transaction matrix

Read this with the existing route/DTO map and [shared D096 contract](../design/architecture.md#d096---api-execution-synchronized-csrf-and-transaction-contracts). The rows derive existing rights, not new grants. Each handler binds its exact action/version/revision, field allowlist and safe response to these gates. R denotes a critical D084 receipt-bearing command; ordinary draft edits still use expectedRevision. System Administrator is not implicit business authority; Season Manager means the assigned-season role.

| UC | Authority and permitted action family | Final state/scope checks and atomic effects |
|---|---|---|
| UC16 | Assigned Results Officer prepares unofficial match report/appearances under D012 and explicitly records actual progression under D104 | Version/revision/season/match-state checks; D064 kickoff-based registration and separate report position. D095 same-version child relationships; D104 report/Match/audit recording is atomic, without an implicit official score/statistics write. |
| UC17 | Assigned Results Officer records report goal/card events and explicitly records actual progression under D104 | D065 actual catalog/minute/appearance/own-goal/score checks; event IDs/revision avoid replay without content-based merging. D104 report/Match/audit recording remains atomic and separate from ordinary edits/submission. Submitted versions are immutable. |
| UC18 | Independent assigned Season Manager confirms initial Official Result | R. Exact submitted complete ended-match report; exclude all preparers/editors. Final authority/version/eligibility/score/referee checks; official pointer, full-season projections/revisions, review markers and audit commit together. |
| UC19 | Assigned Season Manager or valid D019 delegated Results Officer prepares correction; independent assigned Season Manager approves | R for correction approval. D019 delegation only prepares/edits, never approves. Bind the exact proposed report version, immutable correctionReason and same-match baseOfficialReportVersionId under D095; preserve old current Official Result while pending. Validate corrected kickoff/catalog/events and require the current official pointer to equal that baseline; otherwise return BASIS_CHANGED. Apply D083/D071/D073/audit effects atomically. |
| UC20 | Internal Statistics & Reporting operation invoked by UC18/UC19 orchestration | No public/manual statistics-edit endpoint or independent user permission. Use caller transaction/season lock and only current official sources; update both projections with sourceRevision, preserving history and own-goal/clean-sheet attribution. |
| UC16/UC17 supporting D106/D108 correction | Assigned Results Officer prepares; independent assigned Season Manager decides exact submitted mistaken-progression proposal | R for approval. Before Official Result/Open only; exclude all proposal preparers/editors. Submitted pending proposal gates UC18/new submission/reviewed facts. Approval and pending-report return/history/audit commit together; no edit of submitted report content. |
| UC18/UC19 D109 reconciliation | Existing independent result approver reviews exact proposed evidence; Scheduling executes the approved internal effect | R within result approval. Same-Match historical/current schedule bases, immutable typed origin, full resource locks and atomic release/result/statistics/history/audit. No ordinary discrepancy auto-release or Postponed bypass. |
| Affected-result review under D111 | Assigned Results Officer prepares; independent assigned Season Manager decides | R for disposition. Exact report/source basis, all-editor exclusion, Open-season gate, D111 outcomes and D110/D112 readiness effects. Return/reject/withdraw does not resolve the impact; no new delegated approval or generic RESOLVED action. |
