# Feature Specification: PHASE 5 — Official Results and Statistics

**Feature Branch**: `phase-5-architecture-and-spectification`

**Created**: 2026-12-10 (Asia/Bangkok)

**Status**: APPROVED by the Team Leader on 2026-12-10 (Asia/Bangkok). See the [approval and Issue register](approval.md). Implementation and software acceptance remain separate.

**Input**: Build the complete detailed PHASE 5 specification/design/task package through specify, clarify, plan, tasks and read-only analyze, using the Q121-confirmed Context baseline.

## Overview and Scope

One acceptance boundary covers UC16 Create a match report, UC17 Update a match result, UC18 Confirm a match result, UC19 Correct a confirmed match result, and UC20 Update standings and statistics. UC20 is automatic processing after official confirmation/correction, never manual points entry.

Owners: [Results](../../context/use-cases/results.md), [BM3/QĐ3/QĐ5](../../context/business.md), [ranking/publication](../../context/use-cases/publication.md), [registration](../../context/use-cases/registration.md), [scheduling](../../context/use-cases/scheduling.md), [quality](../../context/quality.md), [delegation](../../context/design/access-control.md), [glossary](../../context/GLOSSARY.md). [Q121 readiness](../../context/phase-5-readiness.md) and [ADR 0013](../../docs/adr/0013-match-report-and-official-result-lifecycles.md) approve the preparation baseline, including D104–D112. Source: BM3/QĐ3.1–3.6/QĐ5.1–5.7 pp.8–11, UC16–UC20 pp.109–123, HQ-02 and applicable TH/BM/CN/TD/TT/AT requirements. The original PDF is absent; no fresh direct PDF inspection is claimed.

Review source: commit 221cb20c627fe10a99f814cb36586d31826aa4f0 plus approved local preparation documents. PHASE 1–4 accepted scopes are prerequisites, not exemptions from integration fixes. Include result-source integration into regulations, registration impacts, scheduling and later readiness. Full public lookup/dashboard remains PHASE 6; ranking-resolution and season-summary preparation/confirmation and report/XLSX workflows remain PHASE 7.

Excluded: Live Score, external football-data APIs, forfeits, disciplinary sanctions/automatic suspensions, interruption/permanent cancellation, substitutions, formations/mandatory eleven-player lists, extra-time/shootout events, detailed playoff Matches, mandatory scans/digital signatures, arbitrary statistics editing and unrelated foundation redesign.

## User Scenarios & Testing *(mandatory)*

The acceptance and edge-case verification below is required delivery evidence, not optional template material. Story increments are not separate project-Phase acceptance. Isolated valid prerequisite fixtures may isolate a story; real workflow acceptance must execute its actual actions.

### User Story 1 - Prepare unofficial reports and record actual play (Priority: P1)

Assigned Results Officers prepare BM3, explicitly record actual start/end and submit complete reports for independent confirmation.

**Why this priority**: Every official outcome depends on a valid historical report basis.

**Independent Test**: Prepare an incomplete report, record actual play, complete and submit it; verify no official/statistical contribution exists.

**Acceptance Scenarios**:

1. **Given** a published unstarted Match, **When** a partial report is saved, **Then** valid input/milestone feedback is retained without implying actual progression or official statistics.
2. **Given** play already occurred, **When** start/end are explicitly recorded together, **Then** both transitions/history are consistent, end follows kickoff and no future actual instant is accepted.
3. **Given** transfer after kickoff, **When** report entry occurs later, **Then** club/eligibility/shirt use the registration valid at kickoff rather than today's club.
4. **Given** wrong-club players, missing/multiple goalkeepers or invalid events, **When** submission is attempted, **Then** it is blocked with corrective feedback and valid values retained.
5. **Given** an own goal and 45+2 event, **When** the report is reviewed, **Then** the opponent receives the goal and 45+2 sorts before minute 46.
6. **Given** a complete ended-Match report, **When** submitted, **Then** its exact content becomes immutable and remains unofficial.
7. **Given** Postponed state or closure while a form was open, **When** progression/submission is attempted, **Then** the applicable gate rejects without a bypass.

### User Story 2 - Independently confirm an Official Result (Priority: P1)

An assigned Season Manager reviews the exact submitted report and recognizes an outcome whose dependent official information is immediately consistent.

**Why this priority**: Only recognized outcomes may feed official competition information.

**Independent Test**: Confirm another person's valid submitted report; compare complete statistics with manual expectations and repeat the intent without duplication.

**Acceptance Scenarios**:

1. **Given** a valid ended-Match submission, **When** an independent authorized manager confirms, **Then** one official version and all statistical/history/review effects appear together.
2. **Given** a confirmer who prepared/edited the version, **When** confirmation is attempted, **Then** it is denied despite additional manager roles.
3. **Given** changed data/authority/regulations during review, **When** deciding, **Then** obsolete decisions are rejected and review must refresh.
4. **Given** failure in a required dependent effect, **When** confirmation fails, **Then** no partial official/statistical state remains.
5. **Given** competing confirmations or a lost successful response, **When** the intent is reconciled, **Then** the Match/contributions are counted once.
6. **Given** first official confirmation, **When** subsequent corrections/reopening occur, **Then** frozen points/ranking/Q/R remain on that original milestone, separately from kickoff catalogs.

### User Story 3 - Correct an official result with preserved history (Priority: P1)

An authorized preparer proposes a reasoned exact-baseline correction; a different assigned manager approves it while the old official outcome remains effective pending review.

**Why this priority**: Correcting errors must not silently rewrite history or leave inconsistent totals.

**Independent Test**: Propose 1–1 over an official 2–0; verify old contributions pending approval and one corrected contribution plus full history afterward.

**Acceptance Scenarios**:

1. **Given** an official result, **When** ordinary report editing is attempted, **Then** it cannot overwrite official content and must use the authorized correction path.
2. **Given** a valid correction, **When** submitted/returned/rejected/withdrawn, **Then** the prior current official outcome remains effective until approval.
3. **Given** another correction replaced the baseline, **When** submitting/approving the stale proposal, **Then** changed basis is reported without silent rebasing.
4. **Given** corrected kickoff crosses catalog/registration boundaries, **When** validated, **Then** all affected appearances/events/snapshots must be corrected validly without automatic remapping/deletion.
5. **Given** a delegated Results Officer, **When** preparing a permitted correction, **Then** exact current delegation is required and cannot grant approval.
6. **Given** affected ranking/summary bases, **When** correction succeeds, **Then** required review/reconfirmation effects commit with the result.

### User Story 4 - Trust one interpretation of statistics and achievements (Priority: P1)

Authorized staff and downstream consumers obtain consistent official calculations, historical attribution, shared ranks and consequential ties. This adds no manual editor or full PHASE 6 lookup workflow.

**Why this priority**: UC20 is the common source for later lookup and reporting.

**Independent Test**: Compare own-goal/clean-sheet/transfer and complete four/six-club tie fixtures from readiness with every derived output.

**Acceptance Scenarios**:

1. **Given** historical report versions, **When** recalculated, **Then** only each Match's current official version contributes.
2. **Given** equal in-season main criteria, **When** ranked, **Then** ranks are shared as 1,2,2,4 and club-code order is presentation only.
3. **Given** all fixtures official and a consequential tie, **When** calculating head-to-head, **Then** both criteria use the original tied group without recursion/extra sporting criteria.
4. **Given** an unresolved consequential tie, **When** read, **Then** affected finalization awaits the owning approved resolution; playoff records do not enter regular-season totals.
5. **Given** 0–0, **When** achievements update, **Then** both report-defined goalkeepers receive a clean sheet; zero personal goals create no scorer award.
6. **Given** restored projection/source mismatch, **When** requested as current, **Then** it is not presented as current pending controlled validation/rebuild.

### User Story 5 - Repair falsely recorded progression (Priority: P2)

A Results Officer proposes correction of false actual start/end facts; an independent manager decides before an Official Result exists.

**Why this priority**: An input error must neither permanently lock a Match nor unilaterally reopen scheduling.

**Independent Test**: Submit a reversal alongside a pending report, verify blocking, then approve and verify atomic report return without submitted-content edits.

**Acceptance Scenarios**:

1. **Given** a draft reversal, **When** other work continues, **Then** the draft alone creates no gate.
2. **Given** submitted pending reversal, **When** UC18/new submission/reviewed-fact mutation is attempted, **Then** it is blocked while allowed withdraw/return/reject remains possible.
3. **Given** proved false started/ended facts, **When** a distinct authorized manager approves, **Then** facts and pending-report return/history change together.
4. **Given** rejected/withdrawn reversal, **When** decided, **Then** recorded progression/report content is unchanged.
5. **Given** real play, Official Result, another pending reversal or Closed season, **When** misusing this path, **Then** it is rejected without cancellation/interruption or UC19 bypass.

### User Story 6 - Reconcile erroneous later schedule commitments (Priority: P2)

The independent result approver reviews chronology evidence and resolves a false future planning commitment through Scheduling.

**Why this priority**: Historical recognition alone must not keep false future club/stadium occupancy.

**Independent Test**: Match played under valid R1, wrongly moved later to future R2: approve evidenced result/correction, release the commitment through a new record and preserve all history.

**Acceptance Scenarios**:

1. **Given** earlier kickoff/different local date/contradictory later revision, **When** reviewing, **Then** reason/original-report basis and exact schedule history are required.
2. **Given** proved valid historical play and erroneous R2, **When** independent UC18/UC19 approves, **Then** a current-time Scheduling release and official effects commit together without backdating/restoring R1 silently.
3. **Given** combined failure, **When** rolled back, **Then** neither allocation release nor official effects survive alone.
4. **Given** a later ordinary correction, **When** approved, **Then** review binds the current schedule while old reconciliation keeps its original authorizing report.
5. **Given** unproved validity/identity, ordinary delay or Postponed bypass, **When** reconciliation is attempted, **Then** no exception or automatic release is invented.

### User Story 7 - Review eligibility impacts and protect finalization (Priority: P2)

A Results Officer prepares corrected-source impact evidence; an independent manager decides truthful outcomes and downstream readiness retains unresolved causes.

**Why this priority**: Known source issues cannot disappear behind unchanged totals or completed proposals.

**Independent Test**: Correct a source affecting an official appearance; exercise all dispositions and exact unchanged-summary restoration versus changed-reference reconfirmation.

**Acceptance Scenarios**:

1. **Given** source correction affecting official appearances, **When** discovered, **Then** genuine causes remain traceable separately from proposals and old official results do not automatically change.
2. **Given** unresolved impact without pending UC19, **When** summary/reconfirmation/closure is attempted, **Then** it is blocked and the existing snapshot remains under review hold.
3. **Given** true no-impact evidence, **When** independently decided, **Then** only that cause resolves; other causes continue blocking.
4. **Given** UC19-required or excluded remedy, **When** decided, **Then** hold persists until valid correction/fresh assessment or remains an explicit operational exception without waiver/forfeit/fictitious removal.
5. **Given** returned/rejected/withdrawn review proposal, **When** processed, **Then** underlying impact is not resolved.
6. **Given** all holds resolved and exact summary basis/gates unchanged, **When** clearing the last hold, **Then** old confirmed-summary eligibility may restore without snapshot editing.
7. **Given** V1 replaced by V2 with equal totals, or another reconfirmation condition, **When** a hold clears, **Then** successor/reconfirmation remains required.
8. **Given** Closed season or concurrent new cause, **When** resolving/finalizing, **Then** reopening/current-basis gates apply and stale readiness cannot pass.

### Edge Cases

- At transfer T, old interval excludes T and new interval includes T; late entry cannot use current club.
- Corrected source may make an actual historical appearance invalid; never fabricate removal or an unapproved sporting remedy.
- Actual times cannot describe future occurrences; planned duration or advisory season dates cannot infer completion.
- Historical catalog withdrawal, corrected kickoff and same-version appearance/event references require complete revalidation.
- 45+2 precedes 46; positive added time is valid only at 45/90; identical-looking distinct events must not merge.
- Missing regulations/wrong-season references/partial or unavailable sources fail closed without borrowing another season or claiming empty.
- Pending report plus reversal are separate workflows; approval returns but never rewrites submitted content.
- Race families: same-Match confirmations/corrections, different Matches in one season, UC14/progression, transfer/source correction, activation/closure and permission revocation while waiting.
- Lost success response preserves intent; no automatic write replay after session/authority/basis change.
- First-confirmation freeze and reconciliation provenance remain historical after replacement of the current official version.
- Incomplete seasons exclude season-end head-to-head; playoff records exclude regular totals; zero achievement creates no recipient.
- Review freshness can change without statistical change; rejected/withdrawn proposals cannot clear causes.

## Requirements *(mandatory)*

### Functional Requirements

#### Scope, report and actual play

- **FR-001**: Work MUST target a valid published stable Match, season, round and two clubs; draft fixtures/wrong-season objects cannot substitute.
- **FR-002**: Preparation MUST require assigned-season Results Officer authority; independent decisions require the owning assigned Manager authority, excluding every preparer/editor of the exact proposal as applicable.
- **FR-003**: Seasonal report/result/review writes MUST be blocked while Closed and rechecked at final recording; reopening does not waive other gates.
- **FR-004**: Internal report/proposal/evidence visibility MUST follow current responsibility/object/season access; public consumers receive only permitted official information, not drafts/sensitive evidence.
- **FR-005**: Each Match MUST have at most one report case, preserved historical versions and at most one pending report version; submitted content is immutable.
- **FR-006**: Incomplete drafts MUST retain valid input/milestone feedback without official contributions or implied actual progression.
- **FR-007**: Officers MUST explicitly record actual start/end within UC16/UC17, including both after play, with consistent report/Match/history effects.
- **FR-008**: Actual instants MUST not be future; end MUST follow kickoff. Clock/scheduled time/planned duration cannot infer completion or impose an unsupported actual-duration cap.
- **FR-009**: Planned/actual times MUST remain distinct; earlier kickoff/different local date/contradictory later revision require discrepancy reason/original-report basis. Same-day delay alone needs no reason for every late minute.
- **FR-010**: Event types MUST use the catalog effective at actual kickoff and retain its basis; changed kickoff requires revalidation without automatic remapping/deletion.
- **FR-011**: Each appearance MUST use validated correct-club/season registration containing kickoff, considering corrected sources and inclusive-start/exclusive-end intervals.
- **FR-012**: Each team MUST have a nonempty appearance list; a player appears at most once per Match for one team. No mandatory eleven-player/formation/substitution rule is added.
- **FR-013**: Shirt MUST come from applicable historical registration within 1–99; match position uses the approved 13-position catalog, with exactly one goalkeeper per team before submission/confirmation.
- **FR-014**: Official recording MUST preserve selective identity/name/shirt/position/registration/schedule facts needed to reproduce history; later transfer/master changes do not silently overwrite it.
- **FR-015**: Goals MUST reference appearing players/correct clubs/applicable types, preserving A ordinary/B penalty/C own-goal/D direct-free-kick meanings and referenced history.
- **FR-016**: Event minutes MUST use main minute 1–90 and nonnegative added time, positive only at 45/90; preserve 45+2 notation and ordering before 46.
- **FR-017**: Yellow/red cards MUST identify valid report appearances/types/times, without automatic disciplinary consequences.
- **FR-018**: Entered final scores MUST be nonnegative and equal valid goal-derived totals; own goals benefit the opponent and never personal scoring.
- **FR-019**: Distinct legitimate events with identical-looking content MUST keep separate identity; repeated changes of one intent cannot create another event.
- **FR-020**: Before submission, reports MUST contain referee full name, original-report reference and signature cross-check person/time; scans/digital signatures are not mandatory.
- **FR-021**: Submission MUST require complete ended-Match content and all validation/pending gates; its exact version becomes immutable and remains unofficial until confirmation.
- **FR-022**: Return/withdrawal/rejection MUST preserve content/history; corrected resubmission uses a successor. Ordinary updates cannot overwrite official content or undo actual play.

#### Official decisions and safe change

- **FR-023**: Initial confirmation MUST target the exact current submitted complete ended-Match report with independent current authority and final scope/source checks.
- **FR-024**: Repeated/concurrent confirmation MUST never double-count Match contributions or decision effects.
- **FR-025**: Official outcome, full statistical update and required history/review/reconfirmation/audit effects MUST be one all-or-nothing change.
- **FR-026**: Current official outcome MUST derive from the one referenced confirmed report version, not a separately editable score.
- **FR-027**: First official confirmation MUST freeze approved points/ranking/Q/R; later correction/reopening cannot unfreeze/reselect it.
- **FR-028**: Official correction MUST be prepared by assigned Manager or validly delegated Results Officer and approved by a different assigned Manager excluding all proposal preparers/editors; delegation never grants approval.
- **FR-029**: Correction MUST identify the exact same-Match current official baseline and mandatory reason/basis; changed baseline requires renewed review, not silent rebasing.
- **FR-030**: Pending/returned/rejected/withdrawn corrections MUST leave the previous official outcome/statistics effective until approval.
- **FR-031**: Corrected content MUST satisfy actual-time/catalog/eligibility/appearance/event/score/referee gates on corrected source facts; obsolete validation cannot legitimize violations.
- **FR-032**: Approved correction MUST preserve before/after versions/reason and recalculate every affected output with initial-confirmation consistency guarantees.
- **FR-033**: Session/authority, seasonal state, applicable regulations and trusted time MUST be rechecked at the final decision, including after waiting/revocation.
- **FR-034**: Writes MUST bind reviewed content/relevant revisions; concurrent change requires safe conflict feedback/fresh review, never silent overwrite.
- **FR-035**: During the approved 24-hour retry window, one exact decision intent MUST have one effect after lost response. Changed content is a different intent; reconciliation respects current access and never automatically replays after session/authority/basis conflict.

#### Automatic statistics and shared meaning

- **FR-036**: Every official confirmation/correction MUST recalculate the complete affected season using current official versions only, excluding drafts/pending/history and manual statistical edits.
- **FR-037**: Club totals MUST include played/wins/draws/losses, goals for/against/difference, configured points and ranking; played equals wins+draws+losses and difference equals for minus against.
- **FR-038**: Personal goals MUST exclude own goals; an official clean sheet credits the report-defined goalkeeper once per qualifying Match.
- **FR-039**: Player/club contributions MUST use each Match's historical report/registration basis after transfer; seasonal player totals cannot use current-club attribution.
- **FR-040**: Main ranking MUST use the approved frozen points/difference/goals-for priority; equal in-season clubs share competition ranks, with club-code ordering only for presentation.
- **FR-041**: Additional head-to-head MUST apply only after all scheduled fixtures are official and a season-end tie affects championship/qualification/relegation. Both points then away-goals criteria use the original tied group, without recursion/extra criteria.
- **FR-042**: Unresolved consequential ties MUST block affected final conclusions pending the owning approved playoff-based resolution, whose records do not affect regular-season totals. Complete resolution workflow remains PHASE 7.
- **FR-043**: Scorer/Golden-Glove recipients MUST share equal highest positive totals without extra tie-breakers; zero totals yield no recipient yet.
- **FR-044**: Statistics MUST retain official source identity/freshness and one consumer interpretation; restored mismatches cannot be presented as current until controlled validation/rebuild.

#### Progression and schedule reconciliation

- **FR-045**: Pre-official factual reversal MUST require reasoned Results Officer proposal and independent Manager decision; timestamp-only changes preserving occurrences retain existing preparation/version gates.
- **FR-046**: Reversal MAY repair false Ended to In progress or false started/ended to Not started only on true facts. It cannot reverse real play, cancel/interrupt a Match, change schedule or invalidate an Official Result.
- **FR-047**: At most one submitted progression correction per Match MAY coexist with one pending report. It blocks UC18/new submission/reviewed-fact changes; draft alone does not block and permitted withdraw/return/reject remains possible.
- **FR-048**: Approved reversal MUST atomically repair facts and return a pending initial report with linked reason/history, preserving content/draft events for revalidation. Resubmit through a successor; rejected/withdrawn reversal leaves facts/content unchanged.
- **FR-049**: UC18/UC19 reconciliation MUST independently review proved historical schedule validity, erroneous later current amendment/no-play evidence, actual times and reason; unresolved validity or Postponed bypass remains rejected.
- **FR-050**: Scheduling MUST perform approved reconciliation as a current-time recorded release of the erroneous future commitment, atomically with official effects. Preserve all revisions/decisions/identity without backdating/restoring old pointer silently.
- **FR-051**: Exact authorizing report MUST remain reconciliation provenance after later corrections. New review uses the current schedule/official source without copying a stale former-current revision or counting old authorizing content.

#### Impact review, readiness and quality

- **FR-052**: Source correction MUST identify/discover genuine affected reports/results with exact causes; it cannot automatically change official outcomes/statistics or resolve impact.
- **FR-053**: Assigned Results Officer MUST prepare impact review; independent assigned Manager excluding every review preparer/editor decides. Source eligibility authority remains with its owner.
- **FR-054**: True no impact MAY resolve only an evidenced current cause. UC19-required persists until valid correction/fresh assessment; unresolved/out-of-scope persists. Proposal return/reject/withdraw is not resolution; no waiver/forfeit/fictitious removal is allowed.
- **FR-055**: Unresolved eligibility review MUST block new summary/reconfirmation/closure even without pending UC19, retaining official statistics and existing summary snapshot under review hold.
- **FR-056**: No-impact hold removal MAY restore old summary eligibility only with all holds resolved, exact regulation/current-report/ranking-resolution/statistical basis unchanged and every other gate met. Changed references require successor/reconfirmation even with equal totals; unrelated reconfirmation cannot clear.
- **FR-057**: Review freshness MUST be separate from statistical freshness; concurrent new causes invalidate readiness. Permitted master work can flag Closed-season impacts without reopening; seasonal resolution requires Open/reopening.
- **FR-058**: Introduced capabilities MUST provide complete real sources; partial/unavailable cannot masquerade as empty/not introduced. UC20 introduction cannot fabricate later UC22 capabilities.
- **FR-059**: Official Match A MUST NOT prohibit otherwise valid UC14 work on unstarted Match B. Started/ended/official target Matches and unavailable required evidence remain blocked.
- **FR-060**: Workflows MUST show Vietnamese required-field/rule guidance, loading/empty/error/stale/pending/official distinctions, retained valid input and accessible confirmation/cancel/dirty-navigation behavior; cancellation preserves saved state.
- **FR-061**: Important changes MUST retain searchable authorized actor/time/action/object/before-after/reason/source history; audit is protected against unauthorized edits/deletion and secret/restricted disclosure.
- **FR-062**: Historical season/club/player/Match/version relationships MUST resist destructive alteration; managed media/fallbacks remain supported without external-football dependency or automatic historical identity replacement.
- **FR-063**: Authorization/input validity/safe disclosure MUST apply to every access path; direct access, forged/unknown fields or unsafe content cannot bypass rules or reveal protected internals.
- **FR-064**: Confirmation/correction performance MUST follow D105 separate full-season campaigns, 20 concurrent authorized users, one-minute warm-up/ten-minute measurement, complete request-to-result timing and disclosed valid waves/setup/conflicts/errors; no PHASE 4 waiver applies.
- **FR-065**: Delivery MUST include reproducible domain/manual, security, real relational/transaction, concurrency/rollback/response-loss/recovery/browser/performance and applicable cross-phase regression evidence. No universal test-first mandate or lower source threshold is introduced.
- **FR-066**: Controlled fixtures MUST be isolated/reproducible with explicit seasonal settings/expected outputs; actual workflow acceptance cannot be replaced by preloaded terminal states or operational approval bypasses.

### Key Entities *(include if feature involves data)*

- **Match/schedule history**: Stable season/round/two-club identity, approved allocations and actual progression; postponement is not an outcome.
- **Report case/version**: One case, historical prepared/submitted/decided content with appearances/events/times/referee basis and all editors.
- **Appearance/event**: Historical player/club/registration/shirt/match-position facts and individually identified goals/cards.
- **Official Result**: Current recognized confirmed report, distinct from pending proposals and old approvals.
- **Progression correction**: Independent correction of false actual facts, with pending gates and linked report return.
- **Schedule reconciliation**: Result-approved historical valid basis, erroneous amendment and released commitment with preserved provenance.
- **Seasonal statistical projections**: Regenerable club/player totals with current official meaning; not authoritative manual outcomes.
- **Eligibility source basis/review**: Exact source correction cause and independent evidence-backed disposition proposals; processing a proposal does not erase its cause.
- **Summary review hold**: Restriction separate from changed-source reconfirmation, removed only under exact-basis rules.
- **Decision history/retry intent**: Reviewed sources/versions, editors, reasons and outcomes explaining one-effect decisions.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: All five UC flows/alternatives/exceptions and story acceptance scenarios pass with expected/actual evidence; unofficial work creates zero official contributions.
- **SC-002**: All declared manual statistical/ranking/attribution fixtures match exactly, including the full 20-club/38-round/380-Match/at-least-600-player baseline and complete four/six-club tie cases.
- **SC-003**: Each valid confirmation/correction group achieves at least 95% updates within two seconds under D105's 20-user/one-minute-warm-up/ten-minute protocol on the approved reference environment; include waiting/all committed effects and disclose setup/conflicts/errors separately.
- **SC-004**: Every injected failure between required effects leaves zero partial official/statistical/reconciliation/report-return/review/audit changes and preserves the prior valid state.
- **SC-005**: Every declared race family completes without silent overwrite, duplicate contributions or obsolete-authority acceptance; stale users receive actionable feedback.
- **SC-006**: Lost-response/same-intent retries produce exactly one business/history effect; changed-intent reuse or obsolete access cannot reapply/expose the outcome.
- **SC-007**: At least ten representative unauthorized role/season/object/direct-access attempts all reject without mutation/sensitive disclosure; every preparer/editor self-approval attempt rejects.
- **SC-008**: Critical workflows function on actual Chrome/Edge at 360×800, 768×1024 and 1366×768 without page-wide horizontal scrolling/inaccessible controls; table-local scrolling is allowed and valid input survives rejected edits.
- **SC-009**: Two-season correction/transfer scenarios preserve unrelated seasons/history. Ten-season/3,800-Match evidence retains its applicable later owning acceptance boundary.
- **SC-010**: All source-introduction/failure cases produce truthful availability; official A does not prevent otherwise valid adjustment of unstarted B.
- **SC-011**: All three review dispositions/hold-removal cases produce exact readiness; changed references with equal totals still require reconfirmation.
- **SC-012**: Controlled restore/rebuild reproduces current official totals/source identity and protected relationships; pending/history never add extra contributions.
- **SC-013**: Chronology reconciliation releases the erroneous future commitment and retains all original decisions; failure preserves the complete previous state.
- **SC-014**: Applicable PHASE 1–4 security/regulation/registration/scheduling/recovery regressions pass with result capability introduced; source thresholds/retained operational limits remain unchanged.

## Assumptions

- Q112–Q120 and Q121 approve Context preparation. The Team Leader separately approved this Specification, Plan and all 69 Tasks on 2026-12-10 and authorized their GitHub Issues; see [approval evidence](approval.md). This document/tracker approval does not establish implementation, Git publication or Phase acceptance.
- Existing accounts/roles, approved regulations, stable masters, registration histories and published Matches are reused. O02/O05/O08 actual calendars/Q/R/handoff remain operational inputs, not silent defaults or reopened design questions.
- A real violation with no approved sporting remedy stays an explicit unresolved operational exception for that season; this software does not promise to finalize every invalid real-world season.
- PHASE 5 supplies genuine sources/review/readiness contracts to PHASE 7. Absent later capabilities do not become fabricated summaries; installed partial sources fail closed.
- Detailed routes/data types/seams/workload manifests belong to Plan/contracts. New/substantially rearranged UI requires the later build-ui-ux approval gate; no complete layout is approved here.
- D090/D097 fixtures are isolated test settings. PHASE 4's local-demo HQ-01 waiver does not extend to HQ-02; human usability/deployment/final integrated recovery retain their owning evidence gates.

