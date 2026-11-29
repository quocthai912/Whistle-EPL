# PHASE 4 readiness review

**Post-readiness implementation update, 2026-11-29:** T001–T002 are published; PHASE 4 is `IN_PROGRESS`. See the [Phase ledger](progress-checker.md#phase-4---schedule-creation-and-adjustment) and [publication evidence](../docs/verification/phase-4/t001-t002-publication.md). Readiness statements below are historical milestones, not a current assertion that implementation has not started.

**Review date:** 2026-11-29 (Asia/Bangkok). **Stage:** COMPLETE for preparation; Q107-Q110 and final shared understanding Q111 confirmed; independent reviews reconciled.

This is a readiness assessment and navigation aid, not a Specification, implementation
plan, policy owner or software acceptance. The [approval record](README.md#phase-4-preparation-decisions---q107-q110)
and [ADR 0012](../docs/adr/0012-schedule-generation-scope-and-drafts.md#phase-4-preparation-extension---q107-q110)
preserve the actual four confirmed answers. The three independent final review passes
are reconciled; [Q111](README.md#q111---final-shared-understanding) explicitly confirms
Team Leader final shared understanding. PHASE 4 remains `NOT_STARTED`; its existing
checkboxes are unchanged. The final verdict is recorded in the gate assessment below.

## Executive assessment

The four identified business ambiguities are resolved by explicit Team Leader choices.
No additional material business question emerged from their selected A branches or
the three independent final reviews.
The owning documents now define temporal gates, concurrency, allocation continuity,
identity/lifecycles, authorization and failure behavior for an unambiguous handoff.
The material current-code source-catalog incompatibility has a documented technical
resolution under D079/D096; actual code and regression verification remain PHASE 4
engineering work. All three final independent reviews found no material documentation
or design blocker; their minor precision/coverage corrections are incorporated.
The Team Leader explicitly confirmed the complete shared understanding with
`Q111 - Đúng` ("Correct") on 2026-11-29 after reviewing this reconciled package.
Preparation is complete and no material business/design/documentation blocker remains
for writing the Specification. Remaining physical implementation, operational inputs
and execution evidence have owners and release conditions at their later gates; none
leaves the Specification's intended behavior ambiguous.

As of the preparation review at Q111 on 2026-11-29, implementation was not ready
to start: a separately approved Specification, reviewed Plan, approved Tasks/linked
Issues and new-screen design approval were future gates. The
[Phase ledger](progress-checker.md#phase-4---schedule-creation-and-adjustment) records
subsequent Specification/Task approvals, Plan review and Issue publication; use it
for current approval status rather than treating this historical assessment as current.
Operational and full-system acceptance inputs are separately retained below.

## Baseline and evidence limits

- Checkout: `phase-4-architecture-and-spectification`, HEAD
  `ea61197a3979c5e6324c9bd04c8dbbf40805519d`; working tree clean before this review.
- Live `git ls-remote --heads origin` on the review date returned that same commit
  for `main` and the current branch, and
  `2cc2dfa74ffb30aae6cd37182f4b963055a62c14` for `development`.
- Accepted PHASE 1 `e35ccef`, PHASE 2 `d3023cc` and PHASE 3 `10452f6` snapshots
  are ancestors of HEAD (`git merge-base --is-ancestor`, exit 0 each).
  The [Phase ledger](progress-checker.md) owns their `COMPLETED` statuses.
- The approved requirements baseline is English Context v2, Q98, with subsequent
  [D098](README.md#phase-1-preparation-approval---q99-q103),
  [D099](README.md#phase-2-preparation-approval---d099) and
  [D100](README.md#phase-3-preparation-approval---d100) extensions.
  The [Constitution](../.specify/memory/constitution.md) is ratified v1.0.0.
- The original [hash-identified PDF](sources.md#pdf) is intentionally absent from
  this checkout. This review checks the approved owning transcriptions and their
  page/figure references; it does not claim a fresh visual comparison with the PDF.
- Three focused read-only agents independently inspected upstream integration,
  technical contracts and the business decision frontier. These are initial
  discovery audits, not the final post-interview Review A/B/C passes.
- No application tests, browser checks, hosted CI, deployment or operational drills
  were executed for this review. Existing acceptance evidence is historical evidence
  for its declared scope, not a new test result for HEAD.

## Scope and dependencies

The [PHASE 4 ledger](progress-checker.md#phase-4---schedule-creation-and-adjustment)
owns scope and acceptance. [UC13/UC14 and scheduling decisions](use-cases/scheduling.md)
own behavior; [BM2/QĐ2](business.md#qđ2) retain source form/rule traceability.

- UC13: deterministic double round-robin generation for even N=4..20, manual
  time/venue completion, incomplete drafts, immutable submission, independent
  whole-schedule approval and immediate atomic publication.
- UC14: same-season single/multi-match time/venue adjustments, independently
  approved postponement and approved return, conflict checks, exact basis,
  stable Match identity and complete history.
- PHASE 1 supplies identity/access, delegation, final authorization, CSRF/session,
  receipts, transactions, audit and the shared UI foundation.
- PHASE 2 supplies Open/Closed seasons, effective regulations, planning parameters,
  shared Club/Stadium masters and D099 availability. PHASE 4 must integrate real
  freeze and scheduling-impact facts into these existing contracts.
- PHASE 3 supplies current approved participation application versions, registered
  home grounds and D100 corrections. Its accepted pointer/snapshot implementation
  exists; it does not authorize automatic editing of existing fixtures.
- PHASE 5 owns actual match progression/report times, reports and Official Results.
  PHASE 4 must preserve the read/lock integration seam and cannot infer unplayed
  status merely from missing reports or elapsed scheduled time.
- PHASE 6 owns complete UC15/public lookup. PHASE 4 owns correct publication state,
  safe publication effects and verification of permitted exposure, without building
  the full lookup workflow.
- PHASE 9 owns master XLSX exchange, not an extra schedule-import workflow.
  PHASE 10 owns final cross-phase, full historical/recovery and system acceptance.
- Exclusions remain official results/statistics, standings, external football APIs,
  unsupported formats, full calendar optimization, travel/rest rules, forfeits,
  permanent cancellation and interruption of started matches.

## Finding ledger and resolution

Each row retains its primary discovery classification and current resolution.
No conflicting source business requirement has yet been established; historical
interview-time open notes and dated acceptance snapshots are not current contradictions.

| ID / classification | Source and decisions | Affected UC / impact | Resolution or recommendation |
|---|---|---|---|
| F01 CONFIRMED | [Ledger](progress-checker.md); PHASE [1](../docs/verification/phase-1/acceptance.md), [2](../docs/verification/phase-2/acceptance.md), [3](../docs/verification/phase-3/acceptance.md) acceptance; verified Git ancestry | UC13/14: accepted upstream snapshots are integrated | Reuse them; do not reopen accepted scope or claim fresh tests/CI. |
| F02 CONFIRMED | [D060/D093](use-cases/scheduling.md#d093---deterministic-fixture-generation-and-stable-published-match-identity), [ADR 0012](../docs/adr/0012-schedule-generation-scope-and-drafts.md) | UC13: supported inputs, circle algorithm, replacement history and identity | Keep exact algorithm, N=4..20 invariants and atomic creation of Match UUIDs only at approval; no extra optimization requirement. |
| F03 CONFIRMED | [D061](use-cases/scheduling.md#d061---seasonal-planning-intervals-and-system-wide-schedule-conflict-checks), D024/D044/D067 | UC13/14: resource correctness | Half-open club/venue intervals, exact adjacency, cross-season checks, no pending reservations, frozen seasonal parameters; replace the entire affected allocation set when checking multi-match swaps. |
| F04 CONFIRMED | [D005](use-cases/administration.md#d005---separate-preparation-and-approval-responsibilities), [D019](design/access-control.md#d019---first-version-delegation-operation-and-recipient-role-matrix), D062/D067/D095/D096 | UC13/14: approval authority and history | Nondelegable initial approval; valid delegated UC14 approval includes venue changes/postponement. Whole initial approval can approve explicit venue deviations. Preserve all editors, including inherited editors of copied content. No new permission decision is needed. |
| F05 CONFIRMED | [D099](business.md#d099---club-and-stadium-discontinuation-with-controlled-resumption), [D100](use-cases/registration.md#d100---correction-of-approved-club-participation-applications); `schema.prisma` current accepted BM1 FK/snapshot | UC13/14: current eligibility and home-ground basis | Select exactly configured clubs with approved applications; no new full-player-roster/intake-window gate. Corrections do not silently relocate approved Matches. New-use/continuous-allocation edge remains F10. |
| F06 CONTRACT_GAP, BEHAVIOR ELABORATED | D062 immutable pending content and overdue-kickoff evidence; [D095 ScheduleChangeVersion](design/architecture.md#scheduling-dictionary); D063 late actual-time entry | UC14: submission can precede kickoff while decision follows it | Execution owner places current approver evidence in decision metadata, separate from submitted content, identifying affected Matches with retained audit. Missing/contradictory evidence blocks approval; absence of a result/report does not prove that play has not occurred. No new live operation/upload or policy approval is needed for this contract alone. |
| F07 AMBIGUITY, RESOLVED | QĐ2.3/2.6, Season date dictionary, D061/D074/D101 | UC13/14: Season dates versus allocation bounds | Q107-A: advisory dates with explicit warning/review; D101 owns the approved policy. |
| F08 AMBIGUITY, RESOLVED | QĐ2.6, D060/D062/D067/D101 | UC13/14: newly approved kickoff values versus trusted now | Q108-A: future initial/changed/return kickoff at submission and approval; unchanged overdue values retain D062 safeguards. |
| F09 AMBIGUITY, RESOLVED | D062/D102; D095 per-item expectedScheduleRevisionId | UC14: competing pending cases for the same Match | Q109-A: allowed with exact-basis checks and stale review/resubmission; no reservation. |
| F10 AMBIGUITY, RESOLVED | D099/D103 new use/existing commitment; D067 release | UC14: unchanged discontinued venue versus reallocation after postponement | Q110-A: continuous unreleased venue commitment may continue; new/re-established allocation requires current availability. |
| F11 OUT_OF_SCOPE | QĐ2.2/2.3, D060/D093 rounds, D061 conflicts | UC13/14: strict round-date ordering would add an unapproved calendar constraint | Keep structural round/pairing identity and existing conflict checks. Do not introduce strict chronological round order, minimum rest or calendar optimization. No fresh question is needed to preserve existing scope. |
| F12 CONTRACT_GAP, DESIGN RESOLVED | `season-dependencies.port.ts:267-275`; `season-dependencies.service.ts:813-855`; `regulation-activation.service.ts:192-197`; D044/D061/D079/D089/D096 | UC13/14 and UC06: introducing `match` alone would make officialResultFreeze partially present | [Incremental source availability](design/architecture.md#incremental-domain-source-availability) distinguishes owned source introduction from shared prerequisites, retaining fail-closed partial/failed sources. Current-code change and real regression remain unexecuted. This is inferred future behavior, not an observed current failure. |
| F13 CONTRACT_GAP | `app.module.ts:65-68`; season dependency ports; D074/D089/D096; PHASE 3 execution contract | UC13/14 and UC05/06/07/12: real scheduling facts/providers are absent | Introduce real scheduleFreeze and scheduling contributions to impact/pending-work contracts with writers/schema. Preapproval KNOWN freeze facts have null milestone fields and an empty affected-version list. Full result/summary/public composites remain with later owners. |
| F14 CONTRACT_GAP, BEHAVIOR ELABORATED | D035/D059/D062/D082/D095/D101-D103; [dictionary](design/architecture.md#scheduling-dictionary); [execution owner](use-cases/scheduling.md#phase-4-execution-elaboration) | UC13/14: snapshots, transitions, stale-basis decisions and safe projections | Execution owner defines reviewed BM1/rule/Match basis, selective snapshots, decision evidence, publication and one action family per proposal. Concrete SQL/DTO/enum spelling remains engineering detail without new business rights. |
| F15 CONTRACT_GAP | D084/D096; `transaction-context.ts`; `command-receipt.service.ts`; shared HTTP client | UC13/14: schedule-specific locks/actions and 380-item feedback are unbuilt | Map complete deterministic lock sets, current-time/security checks, receipt actions/replay, rollback and affected-item feedback; global field-error projection is bounded to 64 entries. Do not rely on season-only locks for cross-season shared resources. |
| F16 DEPENDENCY_GAP | `backend/prisma/schema.prisma`; current `backend/src/scheduling`; PHASE 2 simulated freeze tests | UC13/14: no scheduling workflow schema/controllers or real scheduling acceptance exist | Expected PHASE 4 deliverable. Existing stadium management and injected freeze tests do not prove real generation, publication, allocations or races. |
| F17 CONTRACT_GAP | [build-ui-ux](../.agents/skills/build-ui-ux/SKILL.md) and component map; D024/D085/D086; [quality](quality.md) | UC13/14: new screen family and workflow acceptance remain undesigned | Reuse dense editor/review/diff/dialog/list/HTTP owners; approve new layouts later before implementation. Define validation, Loading/Empty/Error/no-access, postponed/before-after/history, focus/accessibility and responsive states. DateTimePicker wall time needs explicit Asia/Ho_Chi_Minh conversion. |
| F18 OPERATIONAL_INPUT | [Open register](open-decisions.md), [D090/D097 test baseline](quality.md#d097-test-season-and-measurement-baseline), source PDF provenance | UC13/14: operational parameters/evidence and later measurements remain missing | See owners/release conditions below. Fixture planning 120/30/30 is test-only; no operational defaults. |
| F19 OUT_OF_SCOPE | [Phase ledger](progress-checker.md), D063/D067/D068/D078/INT-01/LS-01 | UC13/14 interfaces must not absorb UC15, results, standings or import/API scope | Preserve downstream read/identity/state seams and verify publication effects without implementing later workflows. |

Paths abbreviated as source filenames in this ledger are under
`backend/src/season-regulations/`, `backend/src/platform/`, or the explicitly named
root/module directory; the detailed review findings and owning contracts identify
their role. Relevant implementation entry points include
[dependency discovery](../backend/src/season-regulations/season-dependencies.service.ts),
[source catalog](../backend/src/season-regulations/season-dependencies.port.ts),
[regulation compatibility](../backend/src/season-regulations/regulation-activation.service.ts),
[application composition](../backend/src/app.module.ts) and
[schema](../backend/prisma/schema.prisma).

## Design tree and decision frontier

```text
Approved scope / upstream baseline
|-- A. Competition: approved BM1 clubs -> even N / algorithm -> structure / freeze
|   `-- Governed: D044/D060/D093; no fresh business question
|-- B. Allocation: seasonal minutes / UTC -> half-open global resources
|   |-- Q107-A -> D101 advisory Season dates, explicit review
|   |-- Q108-A -> D101 future initial/changed/return kickoff
|   |-- Governed: round identity does not add strict calendar ordering
|   `-- Derived: equality/lock-wait/out-of-range/unchanged-overdue scenarios
|-- C. Lifecycle: draft / immutable pending / independent atomic publication
|   |-- Q109-A -> D102 competing exact-basis pending UC14 proposals
|   `-- Derived: stale contender resubmission and whole-set atomicity
|-- D. Adjustment / postponement: stable Match / replace or release allocations
|   |-- Contract: approval-time evidence after reviewed current kickoff
|   |-- Q110-A -> D103 continuous versus released venue commitment
|   `-- Derived: evidence ownership, final checks and return scenarios
|-- E. Authority/security: D005/D019/D030/D074/D080/D084/D094/D096
|   `-- Governed; map actual handlers and response/audit filters
|-- F. Integrity/architecture: D079/D082/D095/D096
|   `-- Source adapters / exact-version snapshots / locks / receipts / rollback
`-- G. UX/acceptance: approved components / quality / D090/D097
    `-- Workflow criteria and later design approval; no UI implementation now
```

All four independent frontier questions were explicitly answered A by the Team Leader
on 2026-11-29. No hard-bound/retrospective-allocation/exclusive-pending alternative
was selected, so those alternatives' dependent questions are not required. The
business-question frontier is empty after reconciliation of the three independent reviews.
Earlier Q1/Q2 local PHASE 2/3 and Q1-Q106 global history is preserved.

| Question / decision | Confirmed policy (current owners are authoritative) | Status |
|---|---|---|
| Q107-A / D101 | Advisory Season dates with explicit out-of-range review; existing Open/eligibility/conflict gates. | CONFIRMED |
| Q108-A / D101 | Future initial/changed/return kickoff at submission and approval; unchanged overdue venue-only and postponement retain D062 basis gates. | CONFIRMED |
| Q109-A / D102 | Competing pending proposals, exact basis, first valid approval changes revision, stale competitors require successor review/resubmission. | CONFIRMED |
| Q110-A / D103 | Continuous unreleased Stadium commitment may continue; different or post-release allocation needs an available Stadium. | CONFIRMED |

## Requirements traceability and acceptance obligations

AC-R identifiers are review acceptance obligations for later specification handoff,
not generated feature FR/SC identifiers, tasks or executed test results. Source pages
are retained in [sources](sources.md) and the owning UC/rule documents.

| Source requirement | UC | Business rule | Decision / ADR | Expected behavior | Measurable acceptance criterion | Verification obligation |
|---|---|---|---|---|---|---|
| BM2/QĐ2.1-2.2 p.7; TH-02 p.13 | UC13 | Supported double round-robin | D060/D093 / ADR 0012 | Deterministic complete pairing | AC-R01: every even N=4..20 has 2(N-1) rounds, N/2 fixtures/round, one appearance/club/round, N(N-1) fixtures and reversed legs; N=20 gives 38/380 | Repeat same sorted input/algorithm; verify directed-pair uniqueness, N-1 home/away per club, unsupported/duplicate/ineligible inputs and failed regeneration preserving all old values. |
| BM2/QĐ2.3 p.7; UC13 pp.100-103 | UC13 | Required allocation, registered home ground or approved deviation | D005/D059/D060/D062/D093/D095 / ADR 0003/0009/0012/0021 | Incomplete draft; complete independent initial approval | AC-R02: all BM2 fields exist at submission/approval; no Match before approval and all initial Matches/pointers/history appear atomically on success | Missing fields, wrong season, invalid structure, venue deviation review, pending/private visibility, withdrawal/return/rejection, successor editors and injected save/approval failure. |
| QĐ2.4-2.5 p.7 | UC13/14 | Club and stadium conflict prohibition | D024/D061/D084/D096 / ADR 0006/0012/0022/0023 | Half-open global intervals with seasonal buffers | AC-R03: exact adjacency passes; any positive overlap for shared Club/Stadium fails; no concurrent approvals both acquire conflicting allocation | Test self-set/unaffected-set overlaps, shared venues, cross-season identities, buffered boundaries, complete-set swaps and concurrent resource races with real database/independent readers. |
| QĐ2.6 p.7; UC14 pp.103-106; TH-06 p.14 | UC14 | Versioned adjustment and historical preservation | D005/D019/D062/D082/D095 / ADR 0003/0005/0012/0021 | Whole same-season request applies atomically | AC-R04: all valid items update together, invalid/stale item updates none; same Match UUID/round/pairing; old publication persists pending decision | Single/multi-match, wrong-season item, forbidden field, before/after comparison, withdrawal/return/reject, loss/failure/replay, late state change and revision races. |
| QĐ2.6/UC13/14 source context; Q107-A/Q108-A explicit refinement | UC13/14 | Advisory Season dates and future new kickoff | D101 / ADR 0012 | Reviewed out-of-range dates; trusted-now gates | AC-R05: outside dates warn and require explicit review; initial/changed/return kickoff <= current decision time fails; unchanged overdue venue-only uses positive no-play basis | Before/on/after dates; equal-now; lock wait crossing; successor correction; closed/reopened season; pending time boundary preserves current publication. |
| UC14 source context; Q109-A explicit refinement | UC14 | Competing pending proposals with exact basis | D102/D084/D095/D096 / ADR 0012/0021/0022/0023 | No per-Match workflow reservation | AC-R06: competing cases can submit; first valid approval changes affected basis; stale contender applies zero items and requires review/resubmission | Same-Match and overlapping sets, disjoint changes, shared-resource contenders, no automatic retarget/partial apply, idempotent double approval and stale feedback. |
| POSTPONE-01/Q67; UC14 source context | UC14 | Approved release and approved return only | D062/D063/D067/D101 / ADR 0012/0013 | Not started -> Postponed -> Not started | AC-R07: pending retains allocation; effective postponement releases it; return has complete future conflict-checked allocation; no direct Postponed -> In progress or result/statistic creation | Original kickoff passed with/without current positive basis; started/ended/official-result rejection; competing postpone/return; mistaken postponement restoration through approval. |
| TH-04/TH-06 pp.13-14; AT-04 p.32; Q110-A refinement | UC13/14 with UC07/12 | D099 new use versus continuous approved commitment | D099/D103 / ADR 0009/0012 | Preserve existing Club identity; distinguish retained/released venue use | AC-R08: time-only same unreleased discontinued venue may pass all other checks; changed or post-release venue must be available, including historical same UUID | Discontinue before submission/approval, time-only conflict, approved release, same-venue return, resumption and concurrent master/approval locks. |
| BM1/QĐ1.1 p.6; TH-06; UC08 | UC13/14 with UC08 | Current approved participation basis and separately corrected fixtures | D035/D036/D059/D100 / ADR 0009 | Use exact approved BM1; retain schedule history | AC-R09: selected N clubs have current approved applications; a corrected home-ground basis never silently relocates an approved fixture | Real UC08/D100 integration, pending stale basis, selective historical names/venues, no roster/intake replay gate and restricted contact/evidence projection. |
| QĐ6 p.11; UC05/06; TH-04/06 | UC13/14 with UC05/06 | Freeze, Open-state and due-rule correctness | D044/D061/D074/D079/D089/D096 / ADR 0001/0010/0012/0023 | Live owned source facts and lifecycle integration | AC-R10: Draft presence does not freeze; first approval freezes exact structure/planning; closed write fails; shared Match alone does not introduce result capability | Real provider/absent-owner/partial-schema/missing-provider/catalog-error cases, regulation activation/approval races, reopen preserving freezes and no fabricated full closure readiness. |
| BM-01/02/04/05/06 pp.23-24; AT-01-04 p.32 | UC13/14 | Server authority, safe inputs, audit and atomic failure | D005/D019/D030/D080/D084/D094/D096 / ADR 0003/0005/0007/0019/0022/0023 | Current scoped independent authority, replay and rollback | AC-R11: at least 10 unauthorized cases all reject without change/leak; business/history/receipt publication effects remain consistent | Origin/CSRF/session/expiry/revocation/delegation races; every editor; wrong role/season/version; current-access replay; three known-rollback attempts maximum; unknown-outcome recovery; audit read filtering. |
| HQ-01/03 p.16; TT-01/02/04 p.19; TD-01-04 p.29; D090/D097 | UC13/14; full UC15 PHASE 6 | Usable real-data workflow, unchanged quality thresholds | D086/D090/D097 / ADR 0002/0015/0024 | Reused UI foundation with actionable feedback | AC-R12: actual Chrome/Edge scoped workflows; applicable viewports; complete 380-fixture validation feedback and real-data publication; relevant lookup groups meet existing >=95% within 2s at declared 20-user load | Record browser/environment/fixtures; API and UI separately; Loading/Empty/Error/no-access/uncertain outcomes, keyboard/focus/readable contrasts; TD-03 confirmation identifies changes/objects and cancellation preserves saved data; TD-04 lists >20 paginate with no omitted/duplicate records; retain >=10-season/3800-match and 5-human TD-01 owning gates. No generation-time target is invented. |

The [source-quality owner](quality.md) and Phase ledger determine which measurements
are mandatory in PHASE 4 versus full public/historical/system evidence in later
Phases. AC-R12 does not move complete UC15 or PHASE 10 acceptance into PHASE 4.

## Lifecycle and invariant navigation

The [scheduling owner](use-cases/scheduling.md#phase-4-execution-elaboration) defines
current identity, reviewed bases and transaction behavior; the table below is a
review map, not a second enum/API dictionary.

The [relational dictionary](design/architecture.md#scheduling-dictionary) and
[supporting ERD](design/architecture.md#supporting-erd-views) remain the conceptual
model reference: Season -> ScheduleCase -> ScheduleVersion -> ScheduleDraftItem;
approved items become stable Matches, each with MatchScheduleRevisions. A same-season
ScheduleChangeCase versions its items against those exact revisions. Club/Stadium
identity is shared, approved BM1 supplies home-ground basis, and decision/editor
relationships preserve independent authority. D101-D103 refine behavior without
introducing another competition format, workflow engine or replacement Match identity.

| Starting business state | Authorized transition | Observable result / invariant |
|---|---|---|
| Initial editable Draft | Save/validate or explicit regenerate | Missing/conflicting allocation may remain Draft; generator structure stays valid. Regeneration preserves read-only predecessor and clears manual values; failure preserves original. |
| Complete valid initial Draft | Scheduling Officer submits | Exact content Pending, private and immutable; no Match/official allocation yet. |
| Pending initial version | Independent Season Manager approves | Whole schedule published immediately, all stable Matches/initial revisions and freezes commit together. Initial approval is nondelegable. |
| Pending initial/change version | Preparer withdraws; approver returns/rejects | Current publication unchanged; historical content retained. Edited resubmission uses successor with actual contributors preserved. |
| Published Not started | Valid independent UC14 allocation approval | Same Match/round/home-away, new current schedule revision and full history; entire proposal or none. |
| Published Not started | Valid independent postponement approval | Postponed, allocation released, old time historical, no official score/statistics effects. |
| Postponed | Approved complete D101/D103-valid return | Not started with future kickoff and available venue; no unapproved replacement displayed. |
| In progress / Ended / Official Result present | UC14 change attempt | Reject; elapsed planned time is not the source of these actual states. PHASE 5 owns actual progression/report data. |

Structural counts, pairing/round identity, global half-open conflict semantics,
independent authority, immutable decisions, exact references and full rollback are
mandatory across every transition where applicable. Drafts/pending proposals reserve
neither venue capacity nor new-use eligibility.

## Edge-case and failure-scenario matrix

| Scenario | Required outcome | Acceptance obligation |
|---|---|---|
| N=4/20 and every intervening supported even count; odd/duplicate/unapproved selection | Correct deterministic structure or explicit rejection, never partial generated replacement | AC-R01/02 |
| Shared venue or Club in different seasons; touching endpoints; buffer-only overlap | System-wide interval comparison, adjacency passes, actual overlap fails | AC-R03 |
| Two-match venue/time swap | Validate final whole set after excluding affected old set; apply all or none | AC-R03/04 |
| New kickoff crosses now while approver waits | Final recheck fails; pending immutable content and old publication preserved | AC-R05 |
| Season dates exceeded while Open; later metadata edit | Warn/review current bounds; no auto relocate/unpublish or date-only closure | AC-R05/10 |
| Old kickoff passed, no report exists | Require positive current no-play basis; absence is insufficient | AC-R04/07 |
| Same-Match or overlapping-set proposals | Both may be pending; first valid approval changes revisions; stale contender changes nothing | AC-R06 |
| Proposal is disjoint but competes for another approved venue/Club interval | Final resource conflicts still block; unrelated revision alone is not a blanket stale gate | AC-R03/06 |
| Postponement pending versus effective; old venue reused by another Match | Pending keeps allocation; successful postponement releases it; return revalidates all current allocations | AC-R07 |
| Discontinued Stadium, continuous time-only change versus post-release same UUID return | Continuation may pass; re-established allocation requires available master | AC-R08 |
| Approved BM1 venue corrected while fixture/proposal exists | Preserve original fixture and exact history; subsequent work reviews corrected basis via owning UC14 | AC-R09 |
| Match introduced before report module; partial/missing/failed installed source | Verified absent capability only when truly unintroduced; installed incomplete/failed source blocks dependent writes | AC-R10 |
| Authority revoked/delegation expires/season closes/Match starts while awaiting locks | Current final checks reject without state leak or partial effects | AC-R04/10/11 |
| Duplicate submit/approval, response lost, receipt replay after access loss | Version/state/revision prevents duplicate submission effects; critical approval reuses receipt; stored sensitive data not replayed without current access | AC-R04/06/11 |
| Failure after some in-transaction item effects; repeated transient/unknown outcome | Roll back all business/history/publication/receipt effects; existing bounded retries or receipt recovery, never blind duplicate application | AC-R04/11 |
| 380-item validation, session loss or stale view | Actionable counts/item identification, preserved correction context and explicit result recovery; no truncated global error list masquerading as full validation | AC-R02/12 |

## Remaining inputs, owners and release conditions

| Item | Owner / prerequisite | Impact / release condition |
|---|---|---|
| F12-F15 concrete engineering artifacts | PHASE 4 designer/implementer; [execution semantics](use-cases/scheduling.md#phase-4-execution-elaboration) and [source availability](design/architecture.md#incremental-domain-source-availability) now documented | Physical schema/DTO/provider/locking mapping and actual regression verification remain required at later authorized engineering gates. They do not leave the specification's business behavior open. |
| O03 real minutes and seasonal dates/applications | Operational Season Manager through UC06/UC08; actual season and authoritative data | Required before real operational allocation/freeze; D097 isolated fixtures permit specification and controlled verification without pretending to supply operational values. |
| O08 confidential handoff | Accountable operator and intended recipient; existing credential runbook | Required at actual staff onboarding; never put credentials into review documents. |
| O09 physical schema/DTOs | PHASE 4 engineering; D092-D096 | Required at implementation, with typed identities, exact-version references, nullability and safe projections; absent code is not a new policy question. |
| O12-O14 environment/assets/measurements | Deployment/acceptance owners and Team Leader; declared profile, authorized assets and reproducible fixtures | Required at corresponding deployment/acceptance gates; retain live five-human TD-01 input and later full-system/historical/recovery checks. |
| O16 original PDF visual comparison | Team Leader/document owner holding hash-checked original | Required if a source discrepancy emerges or original figures are reproduced; no fresh PDF verification claimed here. |
| Later match/report/public/summary source facts | PHASE 5-7 owners; their separately approved work | Keep honest availability and safe interfaces now; actual workflows and complete composite readiness remain later-phase release conditions. |

## ADR and documentation disposition

[ADR 0012](../docs/adr/0012-schedule-generation-scope-and-drafts.md#phase-4-preparation-extension---q107-q110)
now preserves Q107-Q110/D101-D103, context/drivers, alternatives, rationale, positive
and negative consequences, cross-phase boundaries and verification duties. Its original
D060/D061/D062/D067/D093 approval evidence remains intact. ADR 0009 links the later
D103 refinement without rewriting D099's approval history. No new ADR file was needed.

The scheduling owner contains approved D101-D103 and execution/lifecycle clarification;
business D099 links its UC14 refinement; architecture contains relational and incremental
source-availability elaboration. The glossary adds only the business meaning of Approved
stadium allocation. README/design index/sources/open register are synchronized, with
Phase/quality references allocating verification without changing thresholds, statuses
or existing checkboxes. This review file holds traceability, scenario and dependency
navigation rather than a second policy copy. No Context version is created.

## Spec Kit handoff context

When separately authorized, use this report to navigate to the owning English documents,
the ratified Constitution and the existing `.specify/templates/` conventions. Preserve
UC13/UC14/BM2/QĐ2/quality identifiers and approved D101-D103; assign feature requirements
and success criteria in the later authorized Specification. Keep project PHASE 4 distinct
from Spec Kit's internal phases. No executable specification/planning command has been run.

The later Plan must assess the Constitution, reuse actual PHASE 1-3 contracts and
account for owner-based source presence, real scheduling adapters, future-owner FK
introduction, complete resource locks, atomic publication and receipt recovery.
Later Tasks/Issues must trace approved artifacts. New scheduling UI requires an analogue
audit and layout approval before implementation, not a new theme or calendar library
selected by assumption. None of those future artifacts is approved or generated here.

## Independent final review passes

| Pass | Reviewer and scope | Result / reconciliation |
|---|---|---|
| A - Business and requirements integrity | Independent read-only business reviewer (`business_frontier`); UC/source/rule coverage, approvals, glossary, boundaries and acceptance | PASS; no material blocker. No source-PDF visual comparison or application execution claimed. |
| B - Architecture and technical integrity | Independent read-only technical reviewer (`technical_contracts`); identity, lifecycle, source introduction, security, transactions/concurrency and PHASE 1-3 compatibility | PASS; no material blocker. Clarified current reviewed/last pre-postponement kickoff rather than first historical kickoff; no policy change. |
| C - Documentation and specification readiness | Independent read-only documentation reviewer (`upstream_evidence`); owners, ADRs, links, gate fidelity, unresolved work and handoff | PASS; no material blocker. Restored canonical QĐ identifiers, clarified the no-play evidence sentence and made existing TD-03/TD-04 verification explicit. The final confirmation pending at review time was subsequently provided through Q111. |

These are separate post-interview reviews, distinct from initial discovery. A passing
documentation review is not application test, operational or hosted CI evidence. Local
Final integrity verification after Q111 covered 13 changed/added Markdown files and 927 local links/
anchors with no broken targets; all existing Phase statuses/checkboxes and source-quality
table rows matched HEAD. git diff --check passed. No application tests were run.

## Specification readiness gate

**Final verdict: `READY_FOR_SPECIFICATION`.** Assessed on 2026-11-29 (Asia/Bangkok)
after Q111 confirmed the reconciled package. This is requirements/design/documentation
readiness, not approval of a generated feature Specification or authority to execute it.

| Gate condition | Assessment and evidence |
|---|---|
| PHASE 4 scope is unambiguous | PASS: UC13/UC14 and exclusions follow the Phase ledger and owning scheduling rules. |
| UC13/UC14 main, alternative and exception paths covered | PASS: AC-R01-12, lifecycle and edge/failure matrices; independent Review A. |
| Upstream dependencies verified or explicitly classified | PASS: accepted PHASE 1-3 ancestry/evidence, actual contract inspection and owned later-source/operational classifications. |
| All material business decisions approved | PASS: Q107-A/Q108-A -> D101; Q109-A -> D102; Q110-A -> D103; historical approved policies remain intact. |
| Domain terms and lifecycle transitions consistent | PASS: glossary, D095 relational/ERD references and owning lifecycle interpretation; Reviews A/B. |
| Scheduling invariants and conflict semantics defined | PASS: D060/D061/D093/D101, whole-set replacement, cross-season resources and supported-count verification. |
| Authority/delegation unambiguous | PASS: D005/D019/D030/D074/D096, nondelegable initial approval, eligible delegated UC14 approval and all-editor exclusion. |
| Versioning, concurrency and failure behavior defined | PASS: D062/D084/D095/D096/D102, exact reviewed basis, stable identity, atomic publication/history/receipts and rollback. |
| ADRs and owning Context synchronized | PASS: ADR 0012/0009, D101-D103 owners/index/approval/source/open-register links; Review C and local integrity checks. |
| Acceptance criteria measurable and traceable | PASS: explicit source -> UC -> rule -> decision/ADR -> behavior -> AC-R -> verification matrix; preserved quality thresholds. |
| No material unresolved decision prevents specification | PASS: decision frontier empty after three independent reviews; remaining engineering/operational inputs have explicit later release conditions. |
| Final shared understanding explicitly confirmed | PASS: Team Leader's exact `Q111 - Đúng`, 2026-11-29; [approval record](README.md#q111---final-shared-understanding). |

Operational values, concrete implementation artifacts and future execution evidence
are not conditions on an unresolved business interpretation. They therefore do not
require conditional specification readiness. Their release gates remain mandatory
for the corresponding implementation, deployment or acceptance work.

## Separate implementation-readiness assessment and stop boundary

As of the preparation review at Q111 on 2026-11-29, implementation was not ready
to start or authorized by this preparation. A separately approved feature Specification,
reviewed Plan/Constitution Checks, approved Tasks with linked Issues and applicable
new-screen design approval were still required. For subsequent approvals and current
gates, see the [Phase ledger](progress-checker.md#phase-4---schedule-creation-and-adjustment). Actual
SQL/Prisma/DTO/provider/lock/receipt/UI work and execution evidence remain unbuilt.
The known source-catalog incompatibility is documented rather than fixed in code.
Operational/system acceptance, including retained human-usability and full-system
measurements, is neither established nor waived.

Q111 confirmed shared understanding only. At that preparation milestone, separate
explicit authorization was required before writing the PHASE 4 Specification with
Spec Kit; Q111 did not trigger execution automatically. Subsequent authorizations
and approval status are recorded in the Phase ledger linked above.

This preparation review itself did not authorize `spec.md`, `plan.md`, `tasks.md`,
Issues, PRs, application code, commit, push or merge; later explicit instructions
and approvals govern subsequent work.
