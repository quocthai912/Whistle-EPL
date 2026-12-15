# ADR 0013 - Match, report and official-result lifecycles

Current package approval: [Q98 approved v2](../../context/README.md#q98---whole-package-approval). Earlier pending/open statements below are historical interview evidence; current rules remain in their linked owners.

**Scope supersession, 2026-10-26:** [LS-01 / ADR 0017](0017-live-score-excluded-from-first-version.md) excludes Live Score from the first version and cancels its interview/design/acceptance work. Earlier mentions below are historical, not an active backlog or future implementation commitment. The independent-core acceptance gate remains for media APIs only.

This ADR records decisions and rationale; authoritative current rules are owned by [D063](../../context/use-cases/results.md#d063---separate-match-report-version-and-official-result-lifecycles), [D064](../../context/use-cases/results.md#d064---kickoff-based-appearance-eligibility-and-report-defined-goalkeepers), [D065](../../context/use-cases/results.md#d065---structured-event-minutes-score-checks-and-referee-signature-references). Historical open-point notes do not reopen subsequently confirmed policy.

## PHASE 5 preparation extension - Q112-Q113

**Status:** accepted for the two individual decisions below. **Approver:** Team Leader. **Date:** 2026-12-10 (Asia/Bangkok). **Approval evidence:** After the first evidence-based PHASE 5 grilling round, the Team Leader stated: "Tôi đồng ý Q112-A và Q113-A. Hãy ghi nhận các quyết định, cập nhật tài liệu liên quan và tiếp tục vòng grilling tiếp theo." This explicitly approves both recommended packages and their documentation. Final shared understanding and the remaining interview are not complete; no Specification, implementation or publication is authorized by these answers.

### Q112 - Explicit actual Match progression

**Decision:** D104. **Current owner:** [results progression policy](../../context/use-cases/results.md#d104---explicit-recording-of-actual-match-progression).

D063 separates actual Match progression from report preparation and official recognition, but did not name the recording trigger. UC14 uses Match state to prohibit adjustments of started/ended Matches. Choose explicit actual-progress recording by the existing Results Officer within UC16/UC17 over progression as an incidental draft-save effect or deferral until report submission. Keep actual recording and its report/Match/audit effects atomic, support after-match entry of both transitions, and do not undo actual progression merely because a report is returned/withdrawn.

The explicit action makes sporting facts and scheduling gates reviewable without requiring live operation or another kickoff-approval workflow. It adds an intentional recording step and requires a later policy for mistakes. Draft-save inference risks unintended scheduling locks; submission-only recording leaves a known played Match looking unstarted during preparation. This extension preserves D063, D048/D049, Postponed/Closed gates, existing actors and official correction authority. It does not approve reverse transitions or bypass immutable submitted/official versions.

Cross-phase consequences: PHASE 4 consumes accurate Match state and preserves revision checks; PHASE 5 coordinates progression/report/audit, while PHASE 6/PHASE 10 retain applicable public-state and integrated verification. No schema, layout or production code is implemented here. Mistaken-fact correction and late-entry schedule-discrepancy policy remain open.

### Q113 - Result-write performance protocol

**Decision:** D105. **Current owner:** [quality measurement protocol](../../context/quality.md#d105---result-write-performance-measurement-protocol).

D083 accepts full-season recalculation in the initiating transaction, making season-lock contention part of result-update latency. D097's 20-user load was explicitly a lookup setting; it did not settle write workload. The Team Leader now separately approves 20 concurrent authorized users, one-minute warm-up/ten-minute measurement, distinct confirmation/correction groups and a same-season contention campaign on the reference host/full-season fixtures. Each command group retains at least 95% valid updates within two seconds, including waiting and the complete synchronous commit path. Valid confirmation waves must be prepared rather than replaying an already official Match as a new update; setup/reset and rejected/failed outcomes are disclosed separately.

The alternative was single-writer HQ-02 measurement with concurrency only as a diagnostic stress test. The selected protocol exposes realistic contention and prevents one fast command group from hiding another. It requires more fixture orchestration and may reveal performance work beyond the isolated aggregation algorithm. It preserves the transactional architecture, source threshold, accuracy and atomicity rather than selecting incremental/asynchronous processing or extending PHASE 4's local-demo waiver. The protocol is approved design, not executed acceptance evidence. Detailed reproducible manifests and measurements belong to later authorized verification.

## PHASE 5 preparation extension - Q114-Q115

**Status:** accepted for these two individual decisions. **Approver:** Team Leader. **Date:** 2026-12-10 (Asia/Bangkok). **Approval evidence:** After reviewing Round 2, the Team Leader stated: "Tôi đồng ý Q114-A và Q115-A." This accepts both recommended packages; it does not approve the explicitly deferred pending-report or contradictory-schedule disposition branches. Final shared understanding and readiness remain unfinished.

### Q114 - Mistaken progression correction authority

**Decision:** D106. **Current owner:** [mistaken-fact correction](../../context/use-cases/results.md#d106---correction-of-mistakenly-recorded-match-progression).

An erroneously recorded started/ended fact can lock UC14 even though the Match has not actually begun or ended. Choose a Results Officer proposal with reason/evidence and independent assigned Season Manager approval for a correction that reverses progression. Timestamp changes preserving the occurrence retain existing preparation rights and exact-version gates. Considered alternatives were Results Officer self-correction with audit, and prohibiting every reverse transition. The selected policy prevents unilateral reopening of scheduling while providing a repair path; it adds review effort and needs a specific pending-report disposition.

The path corrects a wrongly recorded fact before an Official Result, not a real interruption/cancellation or an official sporting outcome. It neither edits immutable submitted content nor changes the published schedule. Closed-season and post-official gates remain; UC19 retains post-official actual-time authority. PHASE 4 consumes the corrected Match gate, PHASE 5 coordinates review/version/history, and PHASE 10 verifies races and rollback. The interaction with a pending initial report remains a separate decision.

### Q115 - Actual-time discrepancy evidence and review

**Decision:** D107. **Current owner:** [schedule-discrepancy evidence](../../context/use-cases/results.md#d107---actual-time-and-approved-schedule-discrepancy-evidence).

D048 allows late entry and distinguishes actual from scheduled kickoff, while QĐ3.1 requires a validly scheduled Match. Choose explicit reason/source evidence for an earlier kickoff, a different local kickoff date or a contradictory later approved revision, with independent review in UC18. Retain the reviewed schedule basis/history and block official confirmation while validity remains unresolved. Same-day delay uses existing report evidence/display without a new reason for every late minute.

Alternatives were requiring UC14 correction for every discrepancy, or accepting actual times without extra discrepancy evidence. Mandatory prior UC14 can be impossible after play or under the future-kickoff gate; unconstrained acceptance hides mistaken Match selection or erroneous schedule decisions. The selected policy supports factual late entry while adding evidence/review and a need to reconcile a later erroneous amendment. It does not silently restore an old revision, release a future allocation, authorize retroactive scheduling or bypass Postponed. PHASE 4/PHASE 5 allocation reconciliation remains the next explicit branch, preserving D061/D062/D067 and module ownership until then.

## PHASE 5 preparation extension - Q116-Q118

**Status:** accepted for these three individual decisions. **Approver:** Team Leader. **Date:** 2026-12-10 (Asia/Bangkok). **Approval evidence:** The Team Leader explicitly stated: "Tôi đồng ý Q116-A, Q117-A và Q118-A." This approves the complete recommended packages from Round 3, not the deferred eligibility-review authority/outcomes or no-impact summary-restoration choice. Preparation and final shared understanding remain incomplete.

### Q116 - Pending progression correction and report disposition

**Decision:** D108. **Current owner:** [pending correction/report policy](../../context/use-cases/results.md#d108---pending-progression-correction-and-report-disposition).

Choose one pending progression-correction proposal per Match coexisting with one pending report, with a submitted-proposal gate on initial confirmation/new submission/reviewed fact changes. On approved reversal, atomically return the pending initial report, preserve its immutable content and require a validated successor. Draft proposals do not block; rejection/withdrawal does not undo progression or alter the report. Alternatives were requiring manual report withdrawal first, or allowing first valid commit to win. The selected package avoids official recognition while a submitted factual dispute exists and removes a manual coordination step, accepting cross-workflow transaction complexity and linked processing history. Typed proposals, exact basis, editor exclusion, receipts and rollback elaborate D095/D096; they do not create a generic workflow engine or UC19 shortcut.

### Q117 - Result-approved schedule reconciliation

**Decision:** D109. **Current owner:** [Scheduling reconciliation](../../context/use-cases/scheduling.md#d109---result-approved-reconciliation-of-erroneous-later-schedules).

Choose explicit evidence-backed reconciliation within independent UC18, or UC19 when correction newly exposes the anomaly, over keeping every case blocked until a separate scheduling-correction capability is approved. Recognizing valid historical play alone is insufficient: current ALLOCATED future revisions would continue to occupy club/stadium capacity. Scheduling therefore creates a current-time reconciliation record/revision that releases the erroneous future commitment, preserving historical approvals/no-play evidence and stable identity rather than silently restoring an earlier pointer.

The release commits with the official source/statistics/history/audit under caller-owned orchestration. This is an explicitly approved narrow extension of D061/D062, not an automatic schedule change caused by actual kickoff. It adds typed origins, history/read-projection and migration/restore regression obligations to PHASE 4/PHASE 5/PHASE 10. Invalid historical validity, unresolved identity/conflict or a Postponed bypass remains rejected. The authorizing report version is immutable historical provenance; later unrelated corrections use the new current official pointer for statistics without rewriting that origin.

### Q118 - Eligibility-impact review finalization gate

**Decision:** D110. **Current owner:** [summary/closure readiness](../../context/use-cases/publication.md#d110---unresolved-eligibility-impact-review-and-finalization-readiness).

Choose an unresolved-review gate on summary confirmation/reconfirmation and closure even without a pending UC19 proposal, instead of finalizing solely from unchanged current Official Results. Retain current official outcomes/statistics; an existing confirmed summary snapshot is preserved but held for review and cannot establish closure readiness. This prevents final conclusions from ignoring a known unresolved source impact, accepting that a real violation outside first-version remedies may keep that season unfinalized. It does not introduce forfeits, eligibility waivers or fabricated event removal. Review authority/outcomes and restoration versus reconfirmation after true no-impact remain separate questions. PHASE 3/PHASE 5 supply real impacts, PHASE 7 consumes them and PHASE 2 enforces the final gate; review freshness must not be disguised as a statistical source change.

## PHASE 5 preparation extension - Q119-Q120

**Status:** accepted for these two individual decisions. **Approver:** Team Leader. **Date:** 2026-12-10 (Asia/Bangkok). **Approval evidence:** The Team Leader explicitly stated: "Tôi đồng ý Q119-A và Q120-A." This approves the full Round 4 recommendations. Independent final review and final shared-understanding confirmation remain separate gates; these individual decisions do not authorize Specification, implementation or publication.

### Q119 - Eligibility-impact review authority and outcomes

**Decision:** D111. **Current owner:** [Match Results review disposition](../../context/use-cases/results.md#d111---evidence-backed-eligibility-impact-review-disposition).

Choose Results Officer preparation and independent assigned Season Manager decision, excluding every review preparer/editor, over allowing the Results Officer to self-resolve no-impact findings. Bind exact affected report/corrected-source basis and evidence. Verified no impact can resolve the hold; UC19 required stays held until valid approved correction and fresh reassessment; unresolved/out-of-scope stays blocked. Return/reject/withdraw is not resolution of the underlying cause.

This prevents a generic checkbox from legitimizing an actual eligibility violation, at the cost of independent staffing/review. No forfeiture, sanction, fabricated event removal or expanded delegation is selected. Open/reopening is required for seasonal resolution; permitted shared-master work can expose Closed-season impacts without reopening or rewriting history. An explicit unresolved remedy is an operational exception for that season, not a reason to leave the intended first-version behavior undefined or declare all Specification work blocked. PHASE 3 retains source authority, PHASE 5 owns sporting review and PHASE 2/PHASE 7 consume its exact readiness effects.

### Q120 - Unchanged summary eligibility after no-impact review

**Decision:** D112. **Current owner:** [summary eligibility restoration](../../context/use-cases/publication.md#d112---restoring-unchanged-summary-eligibility-after-no-impact-review).

Choose clearing only the review hold after valid no-impact disposition and exact unchanged-basis checks, rather than always requiring a successor summary/reconfirmation after every hold. Preserve the existing confirmed snapshot; restore eligibility only when no other hold remains, regulation/current official-report/ranking-resolution/statistical basis is identical and all D073/D074 gates pass. Never clear unrelated Needs reconfirmation state. Changed official references still require a successor and independent reconfirmation even when aggregate totals are equal.

The choice avoids redundant confirmation of an unchanged snapshot while requiring complete source identity/freshness and concurrency checks. Audit preserves the hold and its removal. Restoration does not close the season, alter official results or manufacture a new confirmation. This is a narrow extension of D110; it does not weaken D073's changed-source rule or D074's separate closure authority.

## Q121 - Final shared understanding

**Status:** confirmed. **Approver:** Team Leader. **Date:** 2026-12-10 (Asia/Bangkok). After three independent final reviews passed and minor documentation findings were corrected, the Team Leader replied: "Q121 — Đúng." ("Correct") to the consolidated shared understanding and agreement to end grilling.

This confirms the synchronized approved D104-D112 packages, unchanged underlying sporting rules, UC16-UC20 scope/exclusions, transactional/authority contracts, cross-phase extensions, operational inputs and evidence limits. The [readiness report](../../context/phase-5-readiness.md#readiness-and-change-inventory) is READY FOR SPECIFICATION at the preparation level. Q121 is not another architecture decision and does not establish implementation, performance or software acceptance. It does not authorize creating Specifications, Plans, Tasks, Issues, production code, migrations or Git publication. Historical round-specific pending statements above describe their actual interview milestones; Q121 closes the final preparation gate.

## Event minutes, scores and referee basis

**Status:** accepted. **Approver:** Team Leader. **Date:** 2026-10-25 (Asia/Bangkok). **Interview:** grouped Q65, option A; Context decision [D065](../../context/use-cases/results.md#d065---structured-event-minutes-score-checks-and-referee-signature-references).

Record integer main minute 1-90 and nonnegative added time, positive only at 45/90. Preserve 45+2 and 90+5 notation; first-half added time precedes minute 46 rather than turning 45+2 into 47. This first-version report scope excludes extra-time/shootout events and is separate from [D061](../../context/use-cases/scheduling.md#d061---seasonal-planning-intervals-and-system-wide-schedule-conflict-checks) planning duration.

Require appearing player, correct club, applicable-catalog type and valid time. Retain source default types without implicit additions. Derive score from valid goals with own goals credited to the opponent and excluded from personal totals; entered final score must match before submission/confirmation. Record yellow/red cards without automatic discipline, suspensions or forfeiture.

Before submission require referee name, original-report identifier/reference and inputter confirmation of checking the original signature, with verifier/time retained and approver review. Confirmed versions preserve events/referee basis; corrections use UC19. This specifies BM3 signature-basis representation without removing the source field.

Mandatory scanned signed-report attachment was considered with the same event/score rules. The Team Leader chose reference-based traceability without mandatory signature images/scans/digital signatures, accepting staff verification and original-document retrieval. Detailed schema/lengths, reference format, duplicate feedback, snapshots/display/API and concurrency remain open. No upload or signature technology is selected. See [Context v2 D065](../../context/use-cases/results.md#d065---structured-event-minutes-score-checks-and-referee-signature-references).

## Appearance eligibility and goalkeeper basis

**Status:** accepted. **Approver:** Team Leader. **Date:** 2026-10-25 (Asia/Bangkok). **Interview:** grouped Q64, option A; Context decision [D064](../../context/use-cases/results.md#d064---kickoff-based-appearance-eligibility-and-report-defined-goalkeepers).

Assess appearance eligibility at actual kickoff using a validated registration for the correct club-season whose effective interval contains that instant. Late entry must not replace this with the current club. Each team has a nonempty list; each player appears once per match for one of its teams. Add no mandatory eleven-player, tactical-formation or substitution-management rule. Take shirt number from the applicable registration and record match position separately from profile position.

Require exactly one report-position goalkeeper per team before submission/confirmation. Missing/multiple goalkeepers block progression rather than selecting one or omitting statistics. For official results, credit one clean sheet to that goalkeeper when the team concedes no goals, without goalkeeper-substitution calculations. At confirmation retain registration basis, name, shirt and match position; subsequent transfers/master changes do not rewrite reports. Official corrections remain UC19.

Deriving goalkeepers from registered profile position was considered with the same exact-one gate. The Team Leader chose actual match roles and consistent historical entry, accepting staff position entry and resolution of incomplete/conflicting lists. Goal/card/time/referee validation, Golden Glove ties and detailed schema/correction/concurrency contracts remain open. See [Context v2 D064](../../context/use-cases/results.md#d064---kickoff-based-appearance-eligibility-and-report-defined-goalkeepers).

## Match, report and official-result lifecycles

**Status:** accepted. **Approver:** Team Leader. **Date:** 2026-10-25 (Asia/Bangkok). **Interview:** grouped Q63, option A; Context decision [D063](../../context/use-cases/results.md#d063---separate-match-report-version-and-official-result-lifecycles).

Separate match states (Not started -> In progress -> Ended), report-version states (Draft -> Pending confirmation -> Confirmed, with return/withdrawal before decision) and result status (Unofficial -> Official). Manage official-result correction proposals separately. The Results Officer records actual start/end; require both before submission with end after start, rather than inferring completion from scheduled time or planned duration. After-match entry of both is permitted.

Keep one report case per match, historical versions and at most one version pending confirmation or correction. Submitted content is immutable; changes require withdrawal/return and a new submitted version. UC18 requires an ended match and a complete validated report under existing authority/separation rules; saving a report or score is insufficient.

The existing official result remains public and feeds statistics while a UC19 correction is pending. Return/rejection/withdrawal does not invalidate it. Confirmation/correction updates result, statistics and history consistently under UC18-UC20, without partial official/statistical changes on failure.

A combined match/result state chain was considered. The Team Leader chose accurate independent representation of match completion, pending versions and still-effective results, accepting inter-state checks. Appearance/event validation, actual-time precision, detailed transitions/errors, fields, snapshots and technical contracts remain open. These are internal business states; the deferred Live Score design is not selected.

See [Context v2 D063](../../context/use-cases/results.md#d063---separate-match-report-version-and-official-result-lifecycles).

### D063 english evidence

Current policy owner: [D063](../../context/use-cases/results.md#d063---separate-match-report-version-and-official-result-lifecycles). Historical interview metadata follows; earlier open-point notes are evidence of that interview round, not the current unresolved-work register.

- **Status:** CONFIRMED by Team Leader on 2026-10-25 (Asia/Bangkok).

- **Confirmation evidence:** In response to grouped Q63, the Team Leader selected option A: “Tôi chọn A.” (“I choose A.”), confirming the lifecycle package.

- **Source:** O08/O09/O12; UC16-UC20; [D005](../../context/use-cases/administration.md#d005---separate-preparation-and-approval-responsibilities)/[D047](../../context/use-cases/results.md#d047---bind-match-event-catalogs-to-recorded-actual-kickoff)-[D049](../../context/use-cases/results.md#d049---revalidate-events-when-corrected-kickoff-changes-the-applicable-catalog)/[D062](../../context/use-cases/scheduling.md#d062---schedule-approval-publishes-immediately-and-adjustments-are-versioned).

- **Alternatives/basis:** Separate linked business states versus one combined match/result state chain. The Team Leader chose accurate representation of completion, pending versions and still-effective official results, accepting checks between multiple state groups.

- **Record:** [ADR 0013](0013-match-report-and-official-result-lifecycles.md); [glossary](../../context/GLOSSARY.md#authority-and-information-scope).

- **Affected Phases:** PHASE 5 report/result workflow, PHASE 4 match-state adjustment checks, PHASE 6/PHASE 7 official outputs and PHASE 10 lifecycle/concurrency verification. No Phase status changes.

- **Still open:** Appearance/event validation, actual-time precision, detailed transitions/errors and supporting fields, snapshots and transaction/API contracts. These internal business states do not select or approve the deferred Live Score design.

### D064 english evidence

Current policy owner: [D064](../../context/use-cases/results.md#d064---kickoff-based-appearance-eligibility-and-report-defined-goalkeepers). Historical interview metadata follows; earlier open-point notes are evidence of that interview round, not the current unresolved-work register.

- **Status:** CONFIRMED by Team Leader on 2026-10-25 (Asia/Bangkok).

- **Confirmation evidence:** In response to grouped Q64, the Team Leader selected option A: “Tôi chọn A.” (“I choose A.”), confirming the appearance/goalkeeper package.

- **Source:** O02/O06/O09/O12; QĐ3.2/QĐ5.7, BM3, UC16/UC18/UC20; [D047](../../context/use-cases/results.md#d047---bind-match-event-catalogs-to-recorded-actual-kickoff)/[D048](../../context/use-cases/results.md#d048---record-actual-kickoff-in-the-report-and-confirm-it-with-the-official-result)/[D056](../../context/use-cases/registration.md#d056---playing-effective-intervals-and-consistent-club-transfers).

- **Alternatives/basis:** Match-position goalkeeper designation versus deriving goalkeeper from registered profile position with the same exact-one validation. The Team Leader chose actual match roles and consistent late-entry history, accepting staff entry and resolution of incomplete/conflicting lists.

- **Record:** [ADR 0013](0013-match-report-and-official-result-lifecycles.md#appearance-eligibility-and-goalkeeper-basis).

- **Affected Phases:** PHASE 3 registration-history integration, PHASE 5 reports/clean sheets, PHASE 6/PHASE 7 historical outputs and PHASE 10 temporal/goalkeeper verification. No Phase status changes.

- **Still open:** [D065](../../context/use-cases/results.md#d065---structured-event-minutes-score-checks-and-referee-signature-references) below settles goal/card/time/referee policy. Golden Glove ties, detailed appearance/snapshot schema and correction/concurrency contracts. No disciplinary or substitution subsystem is selected.

### D065 english evidence

Current policy owner: [D065](../../context/use-cases/results.md#d065---structured-event-minutes-score-checks-and-referee-signature-references). Historical interview metadata follows; earlier open-point notes are evidence of that interview round, not the current unresolved-work register.

- **Status:** CONFIRMED by Team Leader on 2026-10-25 (Asia/Bangkok).

- **Confirmation evidence:** In response to grouped Q65, the Team Leader selected option A: “tôi chọn A.” (“I choose A.”), confirming the event/referee package.

- **Source:** O09/O12; BM3, QĐ3.3-QĐ3.5, UC16-UC19; [D046](../../context/use-cases/registration.md#d046---preserve-codes-and-meanings-of-referenced-goal-and-card-types)-[D049](../../context/use-cases/results.md#d049---revalidate-events-when-corrected-kickoff-changes-the-applicable-catalog)/[D063](../../context/use-cases/results.md#d063---separate-match-report-version-and-official-result-lifecycles)/[D064](../../context/use-cases/results.md#d064---kickoff-based-appearance-eligibility-and-report-defined-goalkeepers).

- **Alternatives/basis:** Original-report reference and recorded signature cross-check versus mandatory scanned signed-report attachment with the same event/score rules. The Team Leader chose traceability without file/signature infrastructure, accepting reliance on staff verification and access to the original.

- **Record:** [ADR 0013](0013-match-report-and-official-result-lifecycles.md#event-minutes-scores-and-referee-basis); [glossary](../../context/GLOSSARY.md#authority-and-information-scope).

- **Affected Phases:** PHASE 5 report validation, PHASE 6/PHASE 7 official output/history and PHASE 10 boundary/evidence verification. No Phase status changes.

- **Still open:** Exact event/referee schema/lengths, source-reference format, duplicate-event feedback, detailed snapshot/display/API and concurrency contracts. No upload or digital-signature technology is selected.

## Q83 - Stored statistics and full-season recalculation

**Status:** accepted. **Decision:** D083. The Team Leader selected Q83 option A ("Tôi chọn A."), approving the full common package. Current policy is owned by [D083](../../context/use-cases/results.md#d083---stored-official-statistics-with-full-season-recalculation).

Choose full recalculation of the affected season after each official confirmation/correction instead of incrementally subtracting the old contribution and adding the new one. Persist season/club and season/player projections while keeping current confirmed report versions authoritative. Full recalculation simplifies manual comparison and correction testing, accepting the need to measure the complete transaction against HQ-02 and reporting against HQ-04. Official references, projections, audit and required ranking/summary review flags change atomically; draft/pending versions do not affect them. Historical registration/appearance attribution and shared formula ownership remain binding. No new infrastructure, manual statistics editor or performance acceptance is implied.

## PHASE 5 lecturer-demo execution exception — 2026-12-14

**Status:** explicitly approved by the Team Leader in the T068–T069 implementation
session (Asia/Bangkok). Current policy owner:
[D105 demo exception](../../context/quality.md#phase-5-lecturer-demo-execution-exception--2026-12-14).

After disclosure that D097 names Ubuntu Server 24.04 LTS while the available
machine uses Docker Desktop/WSL2 and Debian containers, the Team Leader selected:
“Phê duyệt profile Docker/WSL2, giữ nguyên ngưỡng HQ-02”. This approves this concrete
T068 execution profile; it does not change the general D097 reference deployment.
Earlier in the same session, the Team Leader selected “Cho phép nâng RAM và khởi
động lại Docker”, authorizing the WSL 8-GiB setting and temporary container restart.

After the actual confirmation campaign completed with 300/300 correct results but
60/300 within two seconds (p95 9,343.65 ms), the Team Leader then instructed:
“Ngưỡng 2s thì không cần đâu, mấy giây cũng được, tại chúng tôi chỉ demo cho giảng
viên thôi”. This later direct instruction supersedes the preceding two-second
condition for the lecturer-demo scope only. It supplies no replacement numerical
SLA. Raw original-threshold failures remain visible; correctness, atomicity,
authority and the remaining verification obligations stay binding.

The exception belongs to PHASE 5 and is not inherited from PHASE 4. It does not
assert an HQ-02 source PASS, operational readiness, publication/Issue closure or
explicit Team Leader Phase acceptance of the eventual evidence package.


**Subsequent acceptance, 2026-12-15 (Asia/Bangkok):** the Team Leader separately
accepted the PHASE 5 lecturer-demo package with the above exceptions. The
[exact statement and accepted scope](../verification/phase-5/acceptance.md#team-leader-acceptance---2026-12-15)
record that later milestone; original HQ-02 failure and other retained gates remain.
