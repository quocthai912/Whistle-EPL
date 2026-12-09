# Feature Specification: PHASE 4 - Schedule Creation and Adjustment

**Feature Branch**: `phase-4-architecture-and-spectification`
**Created**: 2026-11-29 (Asia/Bangkok)
**Status**: Approved by the Team Leader on 2026-11-29 (Asia/Bangkok)
**Approval evidence**: The Team Leader answered "Đã phê duyệt" after reviewing this concrete Specification and its 16/16 quality checklist, authorizing the next Planning step.
**Input**: Build the complete PHASE 4 Specification from the approved readiness package, UC13/UC14, BM2/QĐ2 and Q107-Q111.

## Context and Scope

The [Context](../../context/README.md), [Phase ledger](../../context/progress-checker.md#phase-4---schedule-creation-and-adjustment), [readiness report](../../context/phase-4-readiness.md), [glossary](../../context/GLOSSARY.md) and [Constitution](../../.specify/memory/constitution.md) govern this feature. Source: BM2/QĐ2.1-2.6 p.7, scheduling process pp.44-45, UC13 pp.100-103, UC14 pp.103-106; TH-02/04/06, BM-02/04/06, TD-02/03 and AT-01-04. [PDF provenance](../../context/sources.md#pdf) identifies the original intentionally absent from this checkout; no new visual PDF verification is claimed.

PHASE 4 owns deterministic double round-robin generation, incomplete/editable drafts, validation, immutable submission, independent whole-schedule approval/immediate publication; single/multi-match adjustment, postponement/approved return; global conflicts and history. Policies remain in [scheduling](../../context/use-cases/scheduling.md), [access control](../../context/design/access-control.md) and the [decision index](../../context/design/README.md#confirmed-decisions).

| Actor | Responsibility |
|---|---|
| Assigned Scheduling Officer | Generate/complete/validate/submit initial schedules; prepare UC14 adjustment/postponement/return; withdraw own submitted work before decision. |
| Independent assigned Season Manager | Approve/return/reject exact submitted initial schedules and UC14 proposals, excluding all preparers/editors. Initial approval is nondelegable. |
| Valid delegated Scheduling Officer | Independently decide UC14 within the existing action/season/validity scope; cannot approve initial schedules through delegation. |
| Authorized internal reader | Read work, comparisons, decisions/history within responsibility and season scope. |
| Public Viewer | Receive only permitted published Match facts/status/media; full UC15 is PHASE 6. |

Administrator status alone grants no scheduling authority. PHASE 1 owns account/delegation administration; PHASE 2 owns seasons/regulations/master availability; PHASE 3 supplies approved participation/home-ground basis. PHASE 5 owns actual progression/reports/results; PHASE 6 complete UC15; PHASE 9 master XLSX; PHASE 10 system acceptance.

Excluded: official results, standings/statistical calculation, full UC15 screens, new schedule import/export workflow, external football APIs, unsupported formats, complete calendar/venue optimization, strict chronological round ordering, minimum rest/travel, forfeits, permanent cancellation and started-match interruption. No new permission or scheduled publication service is introduced.

## Confirmed Preparation Decisions

Q107-A/Q108-A approve D101 (advisory Season dates and future initial/changed/return kickoff); Q109-A approves D102 (competing exact-basis proposals); Q110-A approves D103 (continuous versus released venue commitments); Q111 confirms shared understanding. [ADR 0012](../../docs/adr/0012-schedule-generation-scope-and-drafts.md) retains evidence/alternatives. These binding inputs do not approve this newly written feature Specification.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Prepare valid schedule drafts (Priority: P1)

As a Scheduling Officer, I select approved clubs, generate reproducible fixtures, complete time/venue and resolve identified problems before submission.

**Why this priority**: Valid preparation precedes official identity/publication.

**Independent Test**: From approved effective season configuration/applications, generate every supported count and save/reload/complete the default 380-fixture draft without publication.

**Acceptance Scenarios**:

1. **Given** 20 eligible clubs, **When** generated, **Then** exactly 38 rounds/380 fixtures have reversed legs and identical inputs reproduce identical structure.
2. **Given** missing time/shared-venue conflicts, **When** saved/reloaded, **Then** valid values remain with identifiable findings and submission blocked.
3. **Given** an unapproved editable Draft, **When** regeneration is confirmed, **Then** a successor clears manual allocations, re-suggests home grounds and preserves read-only predecessor actor/time/reason; failure preserves the entire predecessor.
4. **Given** odd N, duplicate/ineligible clubs, unsupported format or wrong count, **When** generated, **Then** reject without partial replacement.
5. **Given** kickoff outside Season dates, **When** reviewed, **Then** warn without hard containment rejection; other gates remain mandatory.

### User Story 2 - Independently approve and publish (Priority: P1)

As an independent Season Manager, I approve the complete reviewed initial schedule for immediate publication, or return/reject it with reasons.

**Why this priority**: Establishes trustworthy official Matches and frozen structure.

**Independent Test**: From US1, distinct staff submit/withdraw/return/reject/approve while observing publication and failure preservation.

**Acceptance Scenarios**:

1. **Given** complete valid fixtures, **When** submitted, **Then** exact content becomes immutable/private Pending with no official Matches yet.
2. **Given** independent current authority and unchanged valid basis, **When** approved, **Then** every Match/allocation/history/publication appears together without separate publish.
3. **Given** a preparer, inherited editor or delegated-only approver, **When** initial approval is attempted, **Then** reject without publication.
4. **Given** Pending work, **When** withdrawn or returned/rejected with reason, **Then** publication remains absent; correction uses successor/contributor history.
5. **Given** required kickoff passes while Pending, **When** approved, **Then** reject without changing submitted/current data.
6. **Given** initial approval, **When** regulations change or season reopens, **Then** structure and all three planning parameters remain frozen.

### User Story 3 - Apply approved schedule adjustments (Priority: P1)

As scheduling staff, I propose reasoned time/venue changes, compare before/after and obtain independent approval while the published schedule remains effective.

**Why this priority**: Implements UC14 with preserved identity/resource integrity.

**Independent Test**: From a published schedule, approve a valid multi-match swap and reject conflicting/stale sets; compare current/public/history results.

**Acceptance Scenarios**:

1. **Given** eligible same-season Matches, **When** changes are submitted, **Then** reviewed revisions/proposed values/reasons stay private and old published allocations remain effective.
2. **Given** a valid swap, **When** approved, **Then** validate/apply the entire resulting set without false conflict against replaced allocations.
3. **Given** competing pending proposals for one Match, **When** one valid approval changes its revision, **Then** stale competitors apply nothing and require review/resubmission; pending proposals held no capacity.
4. **Given** overdue current kickoff, **When** a venue-only proposal retains it, **Then** the independent approver records positive current no-play basis; missing reports alone are insufficient.
5. **Given** a started, wrong-season, stale or conflicting item, **When** the batch is approved, **Then** no item changes.
6. **Given** valid delegated UC14 authority, **When** independently decided, **Then** the same final checks/history apply as direct manager authority.

### User Story 4 - Postpone and return a Match (Priority: P1)

As scheduling staff, I obtain approval that an unstarted Match cannot proceed, then arrange its approved return.

**Why this priority**: POSTPONE-01 is mandatory first-version scope.

**Independent Test**: Postpone a published Match, reuse released capacity and attempt invalid/valid returns.

**Acceptance Scenarios**:

1. **Given** pending postponement, **When** viewed, **Then** current status/allocation remains unchanged until approval.
2. **Given** eligible no-play basis, **When** postponement is approved, **Then** status is Postponed, allocation releases and public wording says new schedule undetermined; old time is historical.
3. **Given** Postponed, **When** complete future conflict-free return to available Stadium is approved, **Then** Not started resumes with same identity/round/pairing.
4. **Given** historical Stadium discontinued, **When** return selects that same Stadium, **Then** reject new use despite historical identity.
5. **Given** unreleased approved commitment at discontinued Stadium, **When** a time-only change retains it, **Then** continuity may pass with every other gate satisfied.
6. **Given** mistaken postponement, **When** restored, **Then** ordinary return approval/conflicts apply; no undo/direct Postponed-to-In progress bypass.

### User Story 5 - Inspect history and recover operations (Priority: P2)

As an authorized user, I distinguish draft/pending/current/history, understand findings and recover uncertain commands without duplication/disclosure.

**Why this priority**: Makes the workflows usable and accountable.

**Independent Test**: Against earlier stories, exercise scoped reads, cancellation, lost responses, revocation, keyboard feedback, pagination and real browsers.

**Acceptance Scenarios**:

1. **Given** approved change, **When** authorized history opens, **Then** before/after/reason/person/time/source versions are available; unauthorized viewers see no internal evidence.
2. **Given** lost approval response, **When** same command is retried within retention, **Then** recover its outcome without a second effect, subject to current access.
3. **Given** confirmation, **When** cancelled, **Then** saved data is unchanged; validation retains correction context and identifies fields/fixtures.
4. **Given** loading/empty/failure/no-access, **When** displayed, **Then** show distinct meaningful states and permitted recovery/navigation.
5. **Given** over 20 records, **When** all pages are traversed against stable data/filters, **Then** no omissions/duplicates occur.

### Edge Cases

- Exact adjacency, zero/buffer-only overlap, cross-season shared identities and valid whole-set swaps.
- Every supported count, self-match, duplicate pair and wrong-season/version selection.
- Overlapping pending sets and disjoint proposals competing for shared resources.
- Current versus first historical kickoff after repeated changes; current positive evidence at approval.
- Equality with now, crossing during waits, past drafts and unchanged overdue venue-only changes.
- Season-date deviations/metadata edits, Closed writes and reopening without unfreezing.
- Discontinuation during Pending, continuous/released commitment, same historical venue return/resumption.
- BM1 correction while fixture/proposal exists; prior official schedule preserved pending UC14.
- Authority revocation, delegated expiry, inherited editor or Match-state change during waits.
- Duplicate submit/approval, uncertain response and audit/save failure midway through a batch.
- Scheduling introduced beside absent results; introduced incomplete/failed sources cannot masquerade as absence.
- Complete validation feedback for 380 fixtures despite bounded general message lists.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Enforce assigned-season preparation, independent direct initial approval and direct/valid D019 delegated UC14 decisions; exclude all actual/inherited preparers/editors. Administrator status alone grants no business right. (D005/D019/D095/D096)
- **FR-002**: Permit seasonal writes only while Open with approved effective initial regulations; resolve due changes before dependent commitment. Reopening preserves freezes and does not restore rights. (D074/D076/D089)
- **FR-003**: Select configured N distinct clubs with current approved same-season applications/reviewed home grounds; no full-player-roster or repeated intake-window prerequisite. Recheck new-use availability. (D060/D099/D100)
- **FR-004**: Support only double round-robin/two legs/even N=4..20, default 20; reject unsupported input without partial fixtures. (D060)
- **FR-005**: Reproduce pairings from normalized-code-sorted inputs using approved D093 circle/index rules and corresponding reversed second-leg rounds; retain ordered inputs/method version without random/time-based pairing. (D093)
- **FR-006**: Require 2(N-1) rounds, N/2 fixtures/round, one appearance/club/round, N(N-1) fixtures, reversed meetings per pair and N-1 home/away per club; reject self/duplicate directed fixtures. (QĐ2.1-2.2/D093)
- **FR-007**: Let staff complete time/Stadium with home-ground suggestions and independently reviewed deviations; save/reload private incomplete/conflicting allocation drafts with identifiable feedback. (QĐ2.3/D060)
- **FR-008**: Regenerate only an editable unapproved initial Draft after replacement confirmation; successor clears manual allocations/re-suggests grounds and preserves read-only predecessor actor/time/reason. Failure preserves the complete predecessor. (D062/D093)
- **FR-009**: Submit only complete BM2/structurally valid/eligible/conflict-free initial schedules as a whole; preserve immutable Pending content and prohibit partial initial approval. (D060/D062)
- **FR-010**: Allow preparer withdrawal before decision and approver return/rejection with reason; corrected resubmission uses successors retaining actual contributor history and earlier content. (D005/D062/D095)
- **FR-011**: Initial approval immediately publishes all stable Matches/allocations/exact approved-item links/decision/history/audit together. Draft-item identity is distinct from official Match identity. (D062/D093)
- **FR-012**: Freeze count/format/legs, positive planned duration and nonnegative preparation/release buffers at initial approval; require season-approved parameters without silent defaults. (D044/D061)
- **FR-013**: Compare Club use [kickoff,kickoff+duration) and Stadium occupancy [kickoff-preparation,kickoff+duration+release); reject overlap for shared identities system-wide across seasons, permit exact adjacency. (QĐ2.4-2.5/D061)
- **FR-014**: Validate draft self/approved conflicts; pending/draft work reserves no capacity/eligibility. Validate the complete proposed adjustment set after replacing the entire old affected set, permitting valid swaps. (D061/D062)
- **FR-015**: Use consistent exact instants and clearly labelled Asia/Ho_Chi_Minh input/display independent of device timezone; preserve date-only meaning. Actual times never automatically change approved planning. (D024/D048/D061)
- **FR-016**: Season dates are advisory, with out-of-range warning/explicit existing approval review, without separate exception or automatic metadata/fixture changes; add no strict round-date order. (D101)
- **FR-017**: Every initial/changed/return kickoff must be strictly after trusted current time at submission/final approval, rechecked after waits; equality fails. Past/missing draft values may remain for correction. (D101)
- **FR-018**: Reject approval if required new time expires while Pending, preserving submitted/current data until successor correction. Unchanged overdue venue-only and postponement without replacement retain positive no-play gates. (D062/D101)
- **FR-019**: After publication prohibit regeneration or round/pairing/home-away/Club identity changes through UC14; all later changes retain Match identity. (D062/D093)
- **FR-020**: Permit same-season single/multi-match UC14 versions with reason, exact reviewed allocation/state/source basis and before/after. One action family per version: allocation including return, or postponement; no mixed-action batch. (D062/D095)
- **FR-021**: Allow competing pending cases per Match; first valid approval changes affected revisions, stale competitors apply nothing and require review/successor resubmission. Unrelated changes alone do not invalidate unaffected basis; final source/conflict checks remain. (D102)
- **FR-022**: Recheck all items' current authority/state/reviewed basis/eligibility/time/conflicts before approval. Any failure blocks the whole set; never silently retarget newer content or apply a valid subset. (D062/D084/D096)
- **FR-023**: Reject UC14 for started/ended Matches or Official Results. If current reviewed kickoff, or last approved pre-postponement kickoff, passed, require independent approver's positive current no-play basis; missing reports/results or Not started flag alone is insufficient. (D062/D063/D067)
- **FR-024**: Preserve affected Matches, actor/time/checked no-play basis as restricted decision evidence separate from immutable proposal content. No attachment/live-entry workflow is required. (D062/D095/D096)
- **FR-025**: Only approved postponement changes Not started to Postponed/releases allocations; Pending preserves current status/allocation. Show new schedule undetermined and label retained previous time historical. (D067)
- **FR-026**: Return only by approved complete future conflict-checked allocation, including mistaken postponement restoration. Prohibit direct Postponed-to-In progress/undo bypass and result/statistical side effects. (D067/D101)
- **FR-027**: Keep discontinued Club identity in approved Matches. Time-only adjustment may retain same continuously approved unreleased discontinued Stadium after other checks; different/post-release venue allocation requires current availability even for historical same identity. Resumption restores no allocation automatically. (D099/D103)
- **FR-028**: Retain exact approved application/rule basis and selective historical Club names/abbreviations/Stadium code/name; current logos follow media policy. BM1 correction does not silently relocate approved fixtures; changed material Pending basis needs review/resubmission. (D035/D059/D100)
- **FR-029**: Protect scoped relationships/exact version origins/current allocations; reject wrong-season/version links and destructive history removal. Immutable initial structure differs from current approved allocations. (D082/D095)
- **FR-030**: Commit complete business/current-reference/publication/decision/history/audit/critical-command outcome together. Faults preserve prior complete state; concurrent approvals cannot both consume conflicting shared resources across seasons. (D084/D096)
- **FR-031**: Reject stale edits/duplicate submission effects. Recover same account/action/request-key critical approval outcomes for 24 hours without repeat effects; changed-content key reuse fails and replay checks current access. State constraints remain after retention. (D084)
- **FR-032**: Enforce current session/authority/delegation/Open state and predicates at final write after waits, protected requests and server validation. Retry only confirmed rolled-back transient errors, at most three total executions; uncertain outcomes require recovery before reexecution. (D030/D080/D084/D096)
- **FR-033**: Keep protected searchable important-operation audit with person/time/object/reason/before-after; ordinary users cannot edit/delete. Public data excludes Pending values, internal reasons/personnel details/no-play evidence/BM1 contacts. (BM-05/06/D032/D033/D094)
- **FR-034**: Supply genuine scheduling freeze/impact/Pending facts. Draft presence does not freeze. Scheduling's Match alone must not falsely introduce results capability; verified absence differs from introduced partial/failed sources, which block dependent writes. Never fabricate result/summary/public readiness. (D079/D089/D096)
- **FR-035**: Show Vietnamese labels, readable names/codes, distinct Draft/Pending/published/Postponed/history, before/after and complete validation counts/affected fixtures for 380 fixtures; truncation must not masquerade as successful validation. (TD-02/D086)
- **FR-036**: Provide distinct Loading/Empty/Error/no-access, labelled keyboard-accessible controls/visible focus/text alternatives/non-color-only state. Confirmation identifies changes/objects; cancel preserves saved data, unsaved edits can be discarded, and correction/uncertain-outcome recovery remains available. (TD-02/03/D086)
- **FR-037**: Support actual Chrome/Edge and relevant TT-01/02 responsive states, table-contained horizontal scroll and stable clear pagination for lists over 20 without omissions/duplicates. (TT-01/02/04/TD-04)
- **FR-038**: Verify real registration/source/schedule integration, security/concurrency/failure/publication/history/regression with isolated reproducible fixtures and actual acceptance workflows. Fixtures are not operational defaults or proof of skipped flows. (D090/D097/D098)

### Key Entities *(include if feature involves data)*

- **Season / regulation version**: Open/Closed context with approved effective structure/planning, frozen at initial approval.
- **Participation application/version**: Approved seasonal participation/home-ground basis distinct from master and playing registration.
- **ScheduleCase / ScheduleVersion**: One initial case per season, generation/content history, reviewed basis, contributors and immutable submissions/decisions.
- **ScheduleDraftItem**: Proposed round/home-away/time/venue, incomplete allocation permitted in Draft; distinct from Match.
- **Round / Match**: Seasonal round and stable official fixture identity created only at initial approval, pairing/home-away immutable afterward.
- **MatchScheduleRevision**: Approved allocation/release history, exact initial/change origin and current published reference.
- **ScheduleChangeCase / Version / Item**: Same-season proposal/version and affected Matches bound to reviewed revisions, desired allocation/postponement and decision.
- **Approved stadium allocation**: Planned venue commitment whose release preserves history but ends continuity.
- **Contributor / decision evidence**: Actual preparer/editor and restricted exact decision actor/time/basis supporting independent approval.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: All nine even counts pass structure/repeatability; N=20 has 38 rounds/380 Matches/38 appearances per Club, 19 home/19 away. Every declared invalid input rejects without partial replacement. (FR-003-008)
- **SC-002**: Every initial lifecycle case has expected state, zero draft-public leakage/partial publication and stable identity/history for 100% of approved Matches through changes. (FR-009-012/019/028-029)
- **SC-003**: Every declared adjacency/overlap/buffer/shared-resource/cross-season/swap case yields expected outcome; zero conflicting concurrent approvals succeed together. (FR-013-015/022/030)
- **SC-004**: All temporal/competitor cases pass: equal/past required new time fails, outside dates warn/review, stale sets change zero items and unchanged overdue venue-only decisions require positive basis. (FR-016-024)
- **SC-005**: Every postpone/return/continuity case passes, including release only on approval, unavailable historical venue rejection after release and zero result/statistical effects. (FR-025-027)
- **SC-006**: At least 10 distinct unauthorized access/action cases all reject without change/disclosure; all declared revocation/expiry/editor/Closed-state races pass. (FR-001-002/032-033)
- **SC-007**: Every duplicate/stale/mid-operation fault/lost-response case preserves expected complete state; replay creates zero extra decisions/Matches/revisions and history/publication agree. (FR-029-032)
- **SC-008**: Actual BM1/correction/freeze/activation/source-availability cases all pass without false later capability or silent fixture relocation. (FR-028/034/038)
- **SC-009**: Actual Chrome/Edge pass scoped workflows, Vietnamese/time semantics, confirmation/cancel, accessible full-fixture feedback and pagination. Applicable views at 360x800, 768x1024 and 1366x768 keep required content/operations accessible; desktop administration remains prioritized. (FR-035-037)
- **SC-010**: At one-season scale, >=95% of in-scope ordinary scheduling list/detail reads in each measured group finish within 2 seconds at 20 concurrent users, 1-minute warm-up/10-minute measurement in declared reference environment. User-visible/service measurements are separate; no generation-time target is added. (HQ-01/D097)
- **SC-011**: Acceptance maps every requirement/scenario to actual revision/environment/fixture/expected-and-actual result/defect disposition, executes required integration/security/concurrency/regression checks, resolves acceptance blockers and records explicit Team Leader acceptance. Document checkmarks never replace execution. (FR-038/Constitution V)

## Assumptions

- Accepted PHASE 1-3 snapshots are integrated at preparation HEAD `ea61197`; historical acceptance is not a fresh feature test run.
- Approved existing access/master/regulation/participation responsibilities are reused; generic templates do not add sporting rules or permissions.
- D090/D097 isolated EPL-TEST-2026 fixtures may use planned duration 120 and buffers 30/30 minutes with a controlled clock; operational values require UC06 approval and are never silently seeded.
- The original PDF is outside checkout; English traceability/approved refinements govern and new source conflicts must be reported.

## Dependencies and Release Conditions

| Owner | Dependency / release condition |
|---|---|
| PHASE 1 | Accepted access/shared execution reused; PHASE 4 proves its own protected commands, audit/replay and final checks. |
| PHASE 2 | Effective regulations/current master availability; actual scheduling milestone/impact integration and activation/discontinuation/lifecycle races verified. |
| PHASE 3 | Current approved BM1/D100/home-ground basis and preserved history; real integrated acceptance. |
| PHASE 5 | Compatible stable Match/state/report boundary and later-owner integration when introduced, without implementing reports/results here. |
| PHASE 6/10 | Full UC15 and >=10-season/3800-Match historical lookup remain later gates. Retain TD-01 5 humans x4 trials: >=80% within 30 seconds/<=3 navigation actions; PHASE 4 contributes scoped evidence without claiming whole-system completion. |
| O03 / Season Manager | Real planning/Season/application data before operational allocation/freeze; isolated test parameters only for verification. |
| O08/O12-O14 / operators and acceptance owners | Confidential handoff, selected deployment/assets/measurements at onboarding/deployment/acceptance; full-system recovery remains mandatory. |
| PHASE 4 engineering | Concrete interfaces/storage/synchronization/provider mapping belongs in the approved Plan; preserve honest source presence/failure and upstream successful work. |

## Requirements Traceability and Verification Allocation

AC-R refers to the [readiness matrix](../../context/phase-4-readiness.md#requirements-traceability-and-acceptance-obligations). All verification below is required future work, not an executed result.

| Requirements | Source / decisions | Stories | Outcomes / obligations | Verification |
|---|---|---|---|---|
| FR-001-003 | UC13/14, BM-02, D005/D019/D074/D076/D099/D100 | US1-5 | SC-001/006/008; AC-R02/08-11 | Participation, role/scope/editor/Closed/final authority. |
| FR-004-008 | BM2/QĐ2.1-2.3, TH-02, D060/D093 | US1 | SC-001; AC-R01/02 | All counts, repeatability, invalid/incomplete/replacement failure. |
| FR-009-012 | UC13, D044/D061/D062/D093/D095 | US2 | SC-002/008; AC-R02/10 | Whole lifecycle/publication, real freeze, successor/fault history. |
| FR-013-015 | QĐ2.4-2.5, D024/D061/D084/D096 | US1-4 | SC-003; AC-R03 | Global intervals/resources/races and swaps. |
| FR-016-018 | Q107-A/Q108-A, D101 | US1-4 | SC-004; AC-R05 | Date review, equal-now/waits, late immutable proposal. |
| FR-019-024 | QĐ2.6, D062/D063/D093/D095/D102 | US3/5 | SC-002/004/007; AC-R04/06 | Stable identity, whole-set stale rejection/competitors/evidence. |
| FR-025-027 | POSTPONE-01, D067/D099/D101/D103 | US4 | SC-005; AC-R07/08 | Release/return/continuity/resumption. |
| FR-028-029 | TH-04/06, AT-04, D035/D059/D082/D095/D100 | US2-5 | SC-002/008; AC-R09 | Real correction/snapshots/scoped relationships/history. |
| FR-030-034 | BM-01/02/04/05/06, AT-01-04, D079/D080/D084/D089/D094/D096 | US2-5 | SC-006-008; AC-R10/11 | Atomic failure/replay/security and real source availability. |
| FR-035-038 | HQ-01, TT-01/02/04, TD-01-04, D086/D090/D097/D098 | US1-5 | SC-009-011; AC-R12 | Browsers/viewports/load, feedback/cancel/pagination/regression. |

## Clarification Coverage

No critical ambiguity warrants a new question. Functional scope, domain/lifecycle, interaction/UX, quality, integrations, edge/failure cases, constraints/trade-offs, terminology, completion criteria and placeholders are Clear against approved Context. Reuse Q107-Q111 rather than ask again. Physical implementation method and task decomposition belong to Planning, not unresolved business behavior.

## Approval and Workflow Boundary

The user authorized this Specification and then explicitly approved it on 2026-11-29 with "Đã phê duyệt". Constitution II's Specification approval gate is satisfied for Planning. The Plan and supporting design must be reviewed before Task generation; Tasks require separate approval before Issues/implementation. Read-only speckit-analyze requires complete spec/plan/tasks artifacts. Specification approval does not establish software acceptance or change PHASE 4 implementation status/checklists; no application code/commit/push/merge is authorized by it.
