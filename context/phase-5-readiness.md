# PHASE 5 architecture and domain readiness review

<!-- phase5-t034-t040-publication-status -->
**T034–T040 publication and closure verified, 2026-12-13 (Asia/Bangkok):**
Implementation/evidence is published at `3f06db37c76535a6d532ec2cfd27fd23b91a4fd5` on live
`refs/heads/feat/phase5-t034-t040`; original review base `b345ca3` is retained.
[Publication and criterion reconciliation](../docs/verification/phase-5/t034-t040-publication.md) verifies all 27 changed blobs,
20 tested source identities and 32 migration identities. #244–#250 were freshly
read back **CLOSED/COMPLETED**, all **9/9 criteria** checked, `completed` present,
`ready-for-agent` absent and one commit-pinned evidence comment each.
**T001–T040 are complete and published (40/69)**; PHASE 5 Task Issues:
**40 CLOSED / 29 OPEN**. Local quality/build, 182 backend units, qualified
PostgreSQL retry and final Chrome/Edge 2/2 results remain explicit; hosted CI is
separate. PHASE 5 stays `IN_PROGRESS`; T041–T069 and all Phase acceptance
checkboxes are unchanged. These new synchronization edits are local until
separately committed/pushed; earlier dated milestones retain their historical scope.
<!-- /phase5-t034-t040-publication-status -->

**T013–T019 publication verified, 2026-12-12 (Asia/Bangkok):**
Implementation and tested evidence are published at [`7f63ecc5`](https://github.com/quocthai912/Whistle-EPL/commit/7f63ecc5ef77a2bf283e8a72f4d7c1950d10d5ed) on
`refs/heads/feat/phase-5-t013-t019`. The live tree preserves all 28 changed blobs, 23 tested source
identities and all 32 migration identities. [Publication/criterion reconciliation](../docs/verification/phase-5/t013-t019-publication.md) maps all **11/11 criteria**
for #223–#229 to existing verification. **T001–T019 are complete and published
(19/69)**. GitHub #223–#229 are verified **CLOSED/COMPLETED**, with all 11 criteria
checked, one pinned evidence comment each, `completed` present and `ready-for-agent`
absent. Titles, criterion wording, other body sections, assignees and native
dependencies are preserved. Overall PHASE 5 Task Issues: **19 CLOSED / 50 OPEN**.
No hosted CI run was
returned for this branch. Initial test failures, passing unchanged-assertion retries
and incomplete final independent review remain explicit. T020–T069, PHASE 1–4
acceptance and all five PHASE 5 software/acceptance checkboxes are unchanged;
PHASE 5 stays `IN_PROGRESS`. These synchronization edits are local and uncommitted.

Earlier dated milestones below retain their execution-time status and source pins;
the current snapshot above supersedes their Task totals and publication status.

**Historical T005/T006/T007/T012 publication milestone, 2026-12-11 (Asia/Bangkok):** Implementation and completion evidence are published at [`b2610527`](https://github.com/quocthai912/Whistle-EPL/commit/b2610527cf64ea6169c573926faca0ccdc1cd357) on `refs/heads/feat/phase-5-results-foundation`, against review base `7140c9be79a3c8943c38427d24839db624895a50`. The live tree preserves all 45 tested source files, the delivered restore script, all 45 changed blobs and the contents of 22 previously published migrations; three new additive migrations bring the total to 25. [Publication and criterion reconciliation](../docs/verification/phase-5/t005-t007-t012-publication.md) maps all **47/47 criteria** (T005: 24, T006: 9, T007: 9, T012: 5) to the [completion evidence](../docs/verification/phase-5/t005-t007-t012-completion.md): 181 PostgreSQL + 148 backend unit + 246 frontend unit tests PASS, root quality/build and actual restore/rebuild PASS, Standards/Spec zero open findings. **T001–T012 are complete and published (12/69)**. GitHub #215/#216/#217/#222 are verified CLOSED/COMPLETED, all 47/47 criteria checked, with one pinned evidence comment each, `completed` present and `ready-for-agent` absent. Titles, criterion wording, other body sections, assignees and native dependencies are preserved. Overall PHASE 5 Task Issues: **12 CLOSED / 57 OPEN**. No hosted CI run was returned for this branch. T013–T069 and the five software/acceptance checkboxes remain open; PHASE 5 stays `IN_PROGRESS`. No new Results HTTP/UI, merge/deployment or Phase acceptance is inferred. These new publication/tracker synchronization edits are local until separately committed/pushed.

**Historical published criterion audit before the T005/T006/T007/T012 completion, 2026-12-11 (Asia/Bangkok):** Published implementation/evidence is verified at [`d61cd4d6d85c1f1c8ff44815c0c137481e4168dc`](https://github.com/quocthai912/Whistle-EPL/commit/d61cd4d6d85c1f1c8ff44815c0c137481e4168dc) on live `refs/heads/feat/phase-5-results-foundation`: all 43 changed blobs, 37 tested implementation blobs and 20 unchanged published migrations match. [Publication/criterion audit](../docs/verification/phase-5/t004-t012-publication.md) supersedes the earlier 12/69 completion claim: T001–T004 and T008–T011 have supported criteria (8/69); T005/T006/T007/T012 remain incomplete because their full Issue criteria include missing validation/decision/reconciliation/eligibility coordination. Their existing foundation code and passing tests are retained. #214 was already CLOSED/COMPLETED; #218–#221 are freshly verified CLOSED/COMPLETED, all 8/8 criteria checked, `completed` present and `ready-for-agent` absent, with one evidence comment each and unchanged native dependencies. Overall PHASE 5 Task Issues: 8 CLOSED / 61 OPEN. #215/#216/#217/#222 stay OPEN. PHASE 5 stays IN_PROGRESS with all five software/acceptance checkboxes unchecked. No hosted CI run was returned for this branch; local PASS evidence is kept separate. These documentation synchronization edits are local and uncommitted.

**Review date:** 2026-12-10 (Asia/Bangkok). **Stage:** COMPLETE for preparation; Q112-Q120 and final shared understanding Q121 confirmed; all three final independent reviews PASS. **Verdict:** READY FOR SPECIFICATION.

This review records evidence, confirmed decisions and verification obligations. It is not a Specification, implementation plan, new policy owner or software acceptance. Rules remain in their canonical owners. All nine individual decisions Q112-Q120 are confirmed; the Team Leader separately confirmed final shared understanding through Q121. No Phase status or acceptance checkbox is changed.

## Baseline and evidence limits

- Checkout: phase-5-architecture-and-spectification. Initial working tree: clean.
- Review HEAD: 221cb20c627fe10a99f814cb36586d31826aa4f0. Live origin development and the current branch resolve to this SHA.
- Live main: 1d6d558538e49069694478b339f738db87ea96d1. GitHub comparison reports one additional merge commit and no missing baseline commits; both revisions have tree ea77a68b77c85274479160e0d1d7e8624e4828d8. Local main is stale and was not used as the integration baseline.
- [PR 207](https://github.com/quocthai912/Whistle-EPL/pull/207), [PR 208](https://github.com/quocthai912/Whistle-EPL/pull/208), [PR 210](https://github.com/quocthai912/Whistle-EPL/pull/210) and the development-to-main [PR 209](https://github.com/quocthai912/Whistle-EPL/pull/209) are merged. Main merge occurred on 2026-12-09 at 23:32:44 Asia/Bangkok. The main [CI run 48350410966](https://github.com/quocthai912/Whistle-EPL/actions/runs/48350410966) has four successful required gates: Ubuntu, Windows, PostgreSQL 17 and Required CI.
- PR 209's own [pre-merge CI run 48348382695](https://github.com/quocthai912/Whistle-EPL/actions/runs/48348382695) also has four successful gates; Required CI completed on 2026-12-09 at 23:29:51 Asia/Bangkok, before merge at 23:32:44. This directly verifies the D098 PR gate separately from the subsequent main push run.
- Live Issues 149-188: 40/40 CLOSED with reason COMPLETED and completed labels. Final Issues [187](https://github.com/quocthai912/Whistle-EPL/issues/187) and [188](https://github.com/quocthai912/Whistle-EPL/issues/188) each have 2/2 checked Acceptance Criteria. These are tracker observations, not substitutes for acceptance.
- PHASE 1-4 have explicit accepted scopes: [PHASE 1](../docs/verification/phase-1/acceptance.md), [PHASE 2](../docs/verification/phase-2/acceptance.md), [PHASE 3](../docs/verification/phase-3/acceptance.md), [PHASE 4](../docs/verification/phase-4/acceptance.md). Their publication, testing, human acceptance and retained limits are distinct facts.
- Three read-only discovery agents examined business/domain rules, implementation/contracts and dependency/quality evidence. These are initial discovery passes, not the final independent review after the interview.
- The original PDF is intentionally absent from this checkout. Its name, SHA-256 and page interpretation remain in [sources](sources.md#pdf). No fresh visual PDF comparison is claimed.
- No application tests, browser checks or performance benchmarks were run during discovery. Hosted CI was inspected remotely; it is not a newly executed local test result.

## Scope and rule ownership

The [PHASE 5 ledger](progress-checker.md#phase-5---official-results-and-statistics) owns the common UC16-UC20 acceptance boundary. [Results](use-cases/results.md) owns their actors, preconditions, flows, alternatives and exceptions. [Business](business.md#qđ3) owns BM3/QĐ3; [QĐ5](business.md#qđ5) supplies statistical/report requirements.

| UC | Official name and responsibility | Existing binding contracts |
|---|---|---|
| UC16 | Create a match report | Assigned Results Officer; valid published Match; appearances, actual times, events and referee basis; incomplete preparation does not create an Official Result |
| UC17 | Update a match result | Results Officer; unofficial version edits, validation and submission; ordinary updates cannot overwrite an Official Result |
| UC18 | Confirm a match result | Independent assigned Season Manager; exact submitted complete ended-match version; final authority and atomic statistical effects |
| UC19 | Correct a confirmed match result | Season Manager or eligible delegated Results Officer prepares; independent Season Manager approves; exact current official baseline, reason, history and preserved old official result while pending |
| UC20 | Update standings and statistics | Automatic internal operation within UC18/UC19; no manual points editor or independent user grant |

Excluded scope remains Live Score, automatic external-football-data changes, forfeits, interruption/permanent cancellation, disciplinary sanctions, substitutions, extra-time/shootout events and detailed playoff matches. PHASE 7 owns UC22 report/export, ranking-resolution records and season-summary workflows; PHASE 5 supplies calculations and atomic integration effects.

## Decisions and ADRs to reuse

| Concern | Current owner / decision | Existing ADR rationale |
|---|---|---|
| Module ownership, synchronous caller-owned transaction | [D079](design/architecture.md#d079---backend-module-ownership-and-synchronous-coordination) | [0001](../docs/adr/0001-modular-layered-backend.md) |
| Season authority, editor exclusion and correction delegation | D003-D007/D012 in [administration](use-cases/administration.md), D019 in [delegation](design/access-control.md) | [0003](../docs/adr/0003-season-scoped-business-permissions.md), [0005](../docs/adr/0005-action-scoped-business-delegation.md) |
| Final authorization and current-time checks | [D030](design/architecture.md#d030---recheck-current-session-and-authority-at-the-final-decision-point-of-writes) | [0007](../docs/adr/0007-final-authorization-check-for-writes.md) |
| Stable identities, snapshots and upstream corrections | D035/D036/D099 in [business](business.md), D056/D057 in [registration](use-cases/registration.md) | [0009](../docs/adr/0009-stable-identities-and-selective-business-snapshots.md), [0011](../docs/adr/0011-registration-windows-and-receipt-exceptions.md) |
| Applicable kickoff catalog, first-result freeze and Closed-season gates | D042-D049/D074 in [registration](use-cases/registration.md) and [results](use-cases/results.md) | [0010](../docs/adr/0010-immutable-approved-season-regulation-versions.md) |
| Stable Match, approved allocations, postponement/return | D062/D067/D093/D101-D103 in [scheduling](use-cases/scheduling.md) | [0012](../docs/adr/0012-schedule-generation-scope-and-drafts.md) |
| Match/report/result lifecycles, eligibility, events and full-season rebuild | D063-D065/D083 in [results](use-cases/results.md) | [0013](../docs/adr/0013-match-report-and-official-result-lifecycles.md) |
| Shared ranks/awards, fixed-group head-to-head, resolution and summary review | D066/D070/D071/D073 in [publication](use-cases/publication.md), D072 in registration | [0014](../docs/adr/0014-shared-ranks-and-individual-awards.md) |
| Typed relational references and exact correction baseline | D082/D095 [dictionary](design/architecture.md#detailed-relational-dictionary) | [0021](../docs/adr/0021-relational-identifiers-and-snapshots.md) |
| Locks, revisions, receipts, transport and atomic execution | D084/D085/D096 in [architecture](design/architecture.md) | [0022](../docs/adr/0022-targeted-locks-and-idempotent-commands.md), [0023](../docs/adr/0023-shared-rest-contract.md) |
| Frontend reuse and later design approval | D086 and [screen map](design/architecture.md#derived-frontend-screen-map) | [0024](../docs/adr/0024-react-frontend-tooling-and-ui.md) |
| Toolchain, fixtures, measurements and CI | D090/D097 in [quality](quality.md), D098 in architecture | [0025](../docs/adr/0025-required-ci-and-protected-branches.md) |

D104-D112 / Q112-Q120 are confirmed. [ADR 0013](../docs/adr/0013-match-report-and-official-result-lifecycles.md#phase-5-preparation-extension---q119-q120) retains all four rounds' rationale and exact approval evidence; it is the only ADR file changed, with no new umbrella ADR. The existing ADRs in the table are reused. The [glossary](GLOSSARY.md#matches-and-results) adds seven agreed progression/discrepancy/reconciliation/review terms, including verified no impact and eligibility review hold; no implementation concepts were added as business terms.

## Initial finding ledger

Line references below refer to the fixed review HEAD, before this review document was added.

| ID / classification | Evidence | Impact and disposition |
|---|---|---|
| P5-F01 / Resolved lifecycle decisions | results.md:322-328; scheduling.md:374-376; spec 004 FR-023 at spec.md:157 | D104/D106/D108 resolve recording, mistaken-fact authority, pending gates and report return. D107/D109 resolve discrepancy evidence and narrow schedule/allocation reconciliation. Actual engineering verification remains future work; revision/lock races reuse D084/D096. |
| P5-F02 / Implementation inconsistency | backend/src/scheduling/schedule-changes.service.ts:990-1002 versus spec 004 FR-023:157 and scheduling.md:261-263,313-316 | A KNOWN season-wide nonempty confirmedReportVersionIds list rejects all UC14 validation with 503, including another unstarted Match. Required integration fix: assess target Matches and preserve unavailable-source rejection. No production edit is authorized here. |
| P5-F03 / Backward-compatible extension required | schema.prisma:223-252; architecture.md:371-390,849-880; season-dependencies.port.ts:323-335 | Install report schema, official pointer, writer and actual providers together. Current absence is intentional future work, not a PHASE 4 defect. Partial introduction must fail closed. |
| P5-F04 / Cross-module integration obligation | season-dependencies.port.ts:335-368; season-dependencies.service.ts:777-799 | Adding Results/Statistics writers changes composite source availability. Supply real master-impact/closure contributions; do not fabricate missing PHASE 7 summary or public readiness. Enumerate capabilities separately from installing a module. |
| P5-F05 / Resolved business policy; integration extension required | registration-corrections.service.ts:1245-1251,1582-1589,2276-2283; registration.md:604-610; publication.md:336 | D110-D112 define unresolved-review finalization gates, independent exact-source disposition and narrow unchanged-summary restoration. Actual report-impact discovery, typed causes/providers and readiness integration are future work. No official outcome changes automatically. |
| P5-F06 / Engineering elaboration | transaction-context.ts:6-47,78-188; command-receipt.service.ts:8-160; business-execution.ts:29-104 | Extend typed locks, receipt actions and safe projections using the existing execution seam; no replacement transaction architecture. |
| P5-F07 / Documentation inconsistency corrected locally | README.md:3; progress-checker.md:3; open-decisions.md:18-25; phase-4/acceptance.md:13; t039-t040-publication.md:30 versus live PRs 208-210/main CI | Dated publication/merge notes now supersede the stale local/pending statements, retaining historical approval, raw failures and limits. No PHASE 5 dependency blocker. These new synchronization edits are not yet published. |
| P5-F08 / Resolved verification-method decision | quality.md:21,153-160 | Q113-A approves D105 as a separate write-measurement extension. No benchmark has run. Valid confirmation waves, sample accounting and reproducible manifests remain engineering obligations under that approved protocol. |
| P5-F09 / Missing direct source evidence | sources.md:45-48; no PDF in repository inventory | This review uses approved transcriptions/page traceability; direct source-PDF reinspection remains unavailable. No source contradiction has been established. |
| P5-F10 / Engineering contract elaboration | registration.md:441-453; season-dependencies.service.ts:339-365 | Preserve the immutable first-confirmation freeze milestone independently of current official statistical pointers. The fact validator requires firstOfficialReportVersionId in confirmedReportVersionIds; a provider returning only current pointers would fail after correction of that first report. Distinguish historical confirmed references from current D083 input and test catalog-boundary correction without unfreezing points/ranking/Q/R. No new business exception is proposed. |
| P5-F11 / Resolved policy; compatibility extension required | schedule-changes.service.ts:937-949; schedules.service.ts:852; schema.prisma:255-280,303-390 | D109 explicitly authorizes Scheduling-owned reconciliation/release with immutable history and atomic official effects. Future additive migrations must extend typed origins/snapshot guards/Match write allowlists and history/restore reads; the existing implementation is not claimed to support it. |

## Dependency classification

| Input | Current state and effect |
|---|---|
| PHASE 1-4 | Accepted scopes are present in the baseline and integrated into main. Retained operational limits still apply. No automatic blanket block on discovery. |
| O02 | Real operational calendars/case evidence remain open; historical registration semantics and isolated test windows are settled. Operational input, not a reason to re-ask D056/D064. |
| O05 | Real operational Q/R values and UC06 approval remain open; D070-D074 settle semantics, and D097 supplies test Q=4/R=3. |
| O06/O07 | Not unresolved rows in the current register. Historical dependency references do not reopen approved goalkeeper, ranking or authority decisions. |
| O08 | Confidential handoff still needs recipient/operator; no credentials are requested for architecture review. |
| O09 | Physical SQL/Prisma/DTO obligations remain for owning future Phases. Implement D092-D096 after authorized Specification work. |
| O12-O14 | Applicable deployment, performance, human usability and recovery evidence retain their owners. PHASE 4 local-demo HQ-01 waiver does not waive PHASE 5 HQ-02. |

## Decision tree and initial frontier

Existing approved scope, independent approval, Closed-season rules and transactional architecture are settled roots. Questions continue from Q111 without renumbering historical records. The Team Leader explicitly accepted Q112-Q120 in four rounds on 2026-12-10; D104-D112 record those decisions. The completed independent final reviews identified no further substantive decision frontier. Q121 separately confirmed final shared understanding on 2026-12-10; it is not a new sporting/architecture decision.

1. Q112-A -> D104: explicit actual progression is confirmed; report return/withdrawal does not undo it.
   - Q114-A -> D106: mistaken-fact reversal requires independent approval before an Official Result.
     - Q116-A -> D108: separate pending limits, UC18/new-submission gates and atomic report return are confirmed.
   - Q115-A -> D107: discrepancy evidence and UC18 review are confirmed.
     - Q117-A -> D109: Scheduling-owned current-time reconciliation and release of an erroneous later allocation are confirmed.
2. Q113-A -> D105: the write-measurement protocol is confirmed.
   - Dataset/event-density and workload manifests, valid confirmation waves, faults and performance reports are engineering elaboration. If the approved protocol cannot be executed meaningfully, present concrete evidence before proposing an amendment.
3. Q118-A -> D110: unresolved eligibility-impact review blocks summary/closure readiness and holds existing summary eligibility.
   - Q119-A -> D111: independent review authority and truthful outcomes are confirmed. Unresolved out-of-scope remedies remain operational exceptions for the affected season, not invented sporting waivers.
   - Q120-A -> D112: clear only the applicable review hold and restore eligibility on exact unchanged basis/all other gates; changed official references still require reconfirmation.
4. Complete the state-transition matrix; reconcile source-provider, PHASE 7 review-marker and cross-phase contracts against the selected answers.
5. Independently review the updated owners, evidence, invariants and unresolved work.
6. Final shared understanding and agreement to end grilling: CONFIRMED through Q121. Specification authorization remains separate.

| Question | Decision or pending recommendation | Status |
|---|---|---|
| Q112 | A accepted; [D104](use-cases/results.md#d104---explicit-recording-of-actual-match-progression) owns the complete approved package. | CONFIRMED 2026-12-10 |
| Q113 | A accepted; [D105](quality.md#d105---result-write-performance-measurement-protocol) owns the complete approved package. | CONFIRMED 2026-12-10 |
| Q114 | A accepted; [D106](use-cases/results.md#d106---correction-of-mistakenly-recorded-match-progression) owns authority and factual correction boundaries. | CONFIRMED 2026-12-10 |
| Q115 | A accepted; [D107](use-cases/results.md#d107---actual-time-and-approved-schedule-discrepancy-evidence) owns discrepancy evidence/review and retained exclusions. | CONFIRMED 2026-12-10 |
| Q116 | A accepted; [D108](use-cases/results.md#d108---pending-progression-correction-and-report-disposition) owns the approved pending/report package. | CONFIRMED 2026-12-10 |
| Q117 | A accepted; [D109](use-cases/scheduling.md#d109---result-approved-reconciliation-of-erroneous-later-schedules) owns the narrow reconciliation/release package. | CONFIRMED 2026-12-10 |
| Q118 | A accepted; [D110](use-cases/publication.md#d110---unresolved-eligibility-impact-review-and-finalization-readiness) owns the unresolved-review finalization gate. | CONFIRMED 2026-12-10 |
| Q119 | A accepted; [D111](use-cases/results.md#d111---evidence-backed-eligibility-impact-review-disposition) owns the complete independent review/outcome package. | CONFIRMED 2026-12-10 |
| Q120 | A accepted; [D112](use-cases/publication.md#d112---restoring-unchanged-summary-eligibility-after-no-impact-review) owns exact unchanged-basis hold removal. | CONFIRMED 2026-12-10 |
| Q121 | Team Leader answered "Q121 — Đúng." after all three final reviews passed; shared understanding and agreement to end grilling confirmed. No Specification execution or software acceptance is implied. | CONFIRMED 2026-12-10 |

## State-transition review

| Object / transition | Established policy or remaining question |
|---|---|
| Not started -> Postponed -> Not started | Approved UC14 postponement/return only; no direct Postponed -> In progress. |
| Not started -> In progress -> Ended | D063/D104 approved chain and explicit recording trigger. Late entry is permitted; ordinary save/submit and the clock do not infer progression. |
| Ended -> In progress; In progress/Ended -> Not started | Only D106 independently approved correction of falsely recorded facts before an Official Result, with D108 pending gate/atomic report return. No generic reversal or cancellation. |
| Draft -> Pending confirmation -> Confirmed | Validated immutable exact submission and independent confirmation; return/withdrawal preserve historical submitted content. |
| Unofficial -> Official | Only UC18; completed actual match and full D064/D065 validation. |
| Official v1 + pending correction v2 | v1 remains authoritative and feeds statistics; pending/returned/rejected/withdrawn v2 does not replace it. |
| Official v1 -> approved corrected v2 | Exact same-match baseline, independent UC19 approval, atomic rebuild/history/review/audit. |
| Closed-season write | Block report/result/correction writes until valid approved reopening; opening a form earlier is insufficient. |
| Submitted progression correction | D108 blocks initial UC18/new report submission and reviewed fact changes; draft proposal alone does not block. |
| Result-approved schedule reconciliation | D109 creates the Scheduling-owned current revision/release with the approved result transaction; never restores an old pointer silently. |
| Unresolved eligibility-impact review | D110 holds summary/closure readiness without changing current official statistics; D111 defines independent disposition. |
| Review -> verified no impact | Resolve only the evidenced current cause; D112 may remove the hold if all other holds/gates and exact unchanged summary basis pass. |
| Review -> UC19 required / unresolved out of scope | Hold remains; approved correction plus fresh assessment is required, or the affected season remains unfinalizable. Return/reject/withdraw of a proposal is not resolution. |
| Changed summary official basis | D073 successor and independent reconfirmation, even if totals are identical. Review-only no-impact restoration cannot clear this condition. |

### Derived execution checks under existing contracts

Actual progression records an event that has occurred: effective actual instants cannot be in the future at the final trusted-time check, and actual end must follow kickoff. Do not impose equality with the schedule, the D061 planning duration as an actual-duration cap, or a fabricated clock-skew tolerance. Incomplete draft candidates do not establish progression; exact validation feedback belongs to contract elaboration.

For concurrent UC14/progression, reuse compatible Match/resource locks, expected Match revision and reviewed current schedule basis. Whichever valid command commits first advances the revision; the stale contender reloads/reviews rather than silently rebasing. UC14 winning with Postponed blocks progression until approved return. These are D084/D096 consequences, not new approvals. Late discovery that a different actual event occurred before an already approved adjustment is the Q115 business anomaly, not merely a stale HTTP request.

## Ownership, invariants and atomic effects

Reuse the [results dictionary](design/architecture.md#results-and-projections-dictionary), [module ownership](design/architecture.md#d079---backend-module-ownership-and-synchronous-coordination) and [D096 transaction protocol](design/architecture.md#shared-transaction-and-lock-protocol); these remain the policy owners.

- Match Results validates exact report versions, same-version appearance/event references, historical registration at actual kickoff, catalog basis, referee evidence and derived-score equality. Duplicate-looking events keep distinct identities; content is not silently merged.
- Scheduling retains stable Match identity and approved schedule revisions. PHASE 5 may not create a substitute Match or use a draft fixture as a published Match.
- Statistics & Reporting rebuilds the complete affected season from current official pointers, excluding pending versions and playoff records. Player-club contributions use report/registration basis, never current membership.
- One caller-owned PostgreSQL transaction commits official pointer, statisticsRevision, both projection sourceRevisions, history, required D071/D073 review markers, audit and receipt outcome. A failed rebuild or audit rolls back all effects.
- Preserve D096 lock order, current authorization/time checks after waits, exact revision/baseline checks, at most three executions only for known-rollback transient failures and same-intent receipt reconciliation after uncertain commit.
- PHASE 7 entities not yet introduced must be handled as genuinely absent capabilities; installed but partial sources are unavailable. A successful future UC19 must never skip an existing applicable summary/resolution invalidation.

## Cross-phase impact matrix

| Phase | Classification | Required work or retained boundary |
|---|---|---|
| PHASE 1 | Existing contract reused; backward-compatible extension | Typed result locks/receipt actions, final authority, CSRF/session, safe errors, audit and command recovery; preserve existing security/receipt regressions. |
| PHASE 2 | Existing contract reused; backward-compatible extension | Actual result freeze/catalog/impact providers, regulation activation and Closed-season checks; preserve existing first-result freeze/lifecycle behavior. |
| PHASE 3 | Backward-compatible extension | Historical registration/transfer validation and discovered report review references; preserve paired intervals, correction independence and old official outcomes. |
| PHASE 4 | Existing implementation fix required | P5-F02 target-Match result gate; Match progression integration and exact schedule basis. Re-run eligible B-after-official-A, forbidden target A, unavailable source and UC14/result races. |
| PHASE 6 | Existing contract reused; deferred to owning Phase | Official-only public reads, common rankings/achievements and safe historical labels; no duplicate formulas. |
| PHASE 7 | Existing contract reused; integration contract elaboration | Ranking/summary source revisions and review markers; UC22 workflows/export remain PHASE 7. |
| PHASE 8 | No change identified in discovery | No evidence requiring news changes. |
| PHASE 9 | Deferred to owning Phase | General XLSX exchange remains there; no new PHASE 5 import route. |
| PHASE 10 | Deferred integrated acceptance | Cross-phase regressions, multi-season isolation, recovery/rebuild, human usability and full-system quality evidence. |

## Derived business-invariant inventory

This is an assertion index for verification, not another policy owner.

| Invariant | Canonical decisions / owning contract |
|---|---|
| Stable Match identity survives adjustment, postponement and reconciliation | D093/D109, Scheduling |
| Current official pointer targets a confirmed version of the same Match/case | D063/D095, Results/dictionary |
| Pending correction never replaces current official sporting input | D063/D083, Results |
| Appearance validity uses corrected historical eligibility at actual kickoff, not current club | D056/D057/D064/D111 |
| Events bind exact version/appearance/catalog; own goals and minute ordering use one interpretation | D047-D049/D065/D095 |
| Each team's complete report has exactly one report-position goalkeeper | D064 |
| Independent approvals exclude every preparer/editor of their proposal version | D005/D106/D111 and typed editor membership |
| Projections rebuild the full affected season from current official versions | D083 |
| Official, applicable reconciliation, statistical, history/review/audit effects are atomic | D079/D083/D096/D109 |
| First official freeze is immutable and distinct from actual-kickoff catalog selection | D045/D047/D072 |
| Pending progression correction gates confirmation; approval returns but does not edit submitted content | D108 |
| Historical reconciliation origin is not a competing current official source | D095/D109 |
| Readiness sees genuine unresolved causes even when statistics revision stays unchanged | D110/D111 |
| Hold removal checks exact unchanged basis and cannot clear unrelated reconfirmation | D112/D073 |
| Closed-season writes require approved reopening; permitted master work does not reopen it | D074/D111 |
| Same-intent receipt recovery prevents duplicate effects and rechecks current access | D084/D096 |

## Requirements-to-decisions traceability

Original source pages and approved refinement provenance remain in [sources](sources.md); owner links above retain the full clauses/flows.

| Requirement/form | Decisions and Phase 5 responsibility | Expected verification evidence |
|---|---|---|
| BM3, UC16/UC17 | D048/D063-D065/D092/D104/D107 report/times/appearance/events/referee basis | Complete/incomplete report, exact submitted content, event/score/manual comparisons |
| QĐ3.1 | D093/D101/D104/D107/D109 valid published Match and explicit schedule-discrepancy handling | Stable identity, valid historical/current basis, reconciliation release/history and wrong-Match rejection |
| QĐ3.2 | D056/D057/D064/D106/D108/D111 kickoff eligibility and completed-match confirmation | Transfers/interval boundaries, corrected sources, one-GK gate, factual reversal and pending gates |
| QĐ3.3-QĐ3.5 | D046-D049/D065/D095 applicable types/minutes/cards/own goals | Catalog boundary, same-version FKs, score derivation, duplicate-looking event identities |
| QĐ3.6 | D063/D083/D084/D096 consistent official effects and history | Concurrent confirmation/correction, exact baseline, rollback and receipt recovery |
| QĐ5.1-QĐ5.2 | D045/D083 current confirmed sources and approved seasonal points | Full-season manual standings, season isolation and frozen points basis |
| QĐ5.3 | D066/D070-D072 main ranks and consequential fixed-group resolution | In-season shared ranks, two/multi-club ties, incomplete season, boundary ties and playoff exclusion |
| QĐ5.4 | D064/D066/D083 individual goals and shared positive-achievement leaders | Own-goal exclusion, transfer attribution, shared/zero-goal awards |
| QĐ5.5 | D073/D074/D110-D112 summary/closure input readiness | Unresolved review with no UC19, no-impact restoration, changed-reference reconfirmation |
| QĐ5.6 | D063/D083/D095/D109/D111 reasoned correction and dependent review effects | Before/after history, full recalculation, provenance and genuine impact sources |
| QĐ5.7 | D064/D066/D083 goalkeeper clean sheets | 0-0/both GK, conceded goal, corrected result, shared/zero achievement |
| HQ-02 | D083/D090/D097/D105 full synchronous result-write measurement | Approved full-season/reference-host write campaigns, valid waves, latency/error/accuracy reports |
| TH-03/TH-05/TH-06, AT-01-AT-04 | D035/D036/D082/D095/D111 configurable, historical and protected relationships | Source/configuration boundaries, two-season regression, applicable later multi-season/recovery evidence |
| BM-02/BM-04/BM-06, CN-02/CN-04 | D003/D005/D007/D030/D079/D094/D096/D097 | Server-enforced scope/current authority, safe payload/audit and real PostgreSQL transaction paths |
| TD-02/TD-03, TT-01 and related source UI criteria | D086/D092/D096, approved UI conventions | Form feedback/loading/stale/recovery states; actual Chrome/Edge and required viewport/accessibility evidence |

## Manual expected-result scenarios

These are proposed verification fixtures derived from approved rules, not executed tests or new sporting policy.

| Scenario | Expected result |
|---|---|
| A-B: one A ordinary goal plus one B own goal | Score 2-0. A: played 1, win 1, GF 2, GA 0, GD 2, points 3. B: played 1, loss 1, GF 0, GA 2, GD -2, points 0. A scorer personal goals 1; own-goal scorer personal goals 0; A report-GK clean sheets 1. |
| Pending correction of that result to 1-1 | Keep official 2-0 and all its statistics. After valid approval, each team has one draw, one point, GD 0; neither goalkeeper receives a clean sheet; count the Match once. |
| Official 0-0, no other personal goals | Each report-defined GK receives one clean sheet. No top-scorer recipient exists at zero goals. |
| Transfer at T with old interval ending T and new starting T | At kickoff exactly T, use the new interval. For kickoff before T, late entry retains old club/shirt basis; later transfer does not move historical contributions. |
| Equal in-season main criteria | Use shared competition ranks, e.g. 1,2,2,4; club-code presentation order creates no sporting advantage. |
| Conditional D070 subcalculation: original tied group A/B/C, A-B 3-2, B-A 0-1, A-C 1-0, C-A 0-1, B-C 0-0, C-B 0-0 | Head-to-head points A12/B2/C2; away goals over the original group A2/B2/C0, so B outranks C. Recomputing only B/C would be wrong. This illustrates the head-to-head stage assuming equal overall criteria; it is not a complete season fixture proving those overall ties. |
| Same player/type/minute in two separately identified events | Retain both events and count both if valid; retries of the same event identity must not create an extra event. |

### Complete six-club head-to-head fixture

The following isolated six-club, 3/1/0, Q=0/R=1 double round-robin calculation fixture makes the preceding conditional example globally feasible. These are explicit scenario parameters, not the 20-club D097 baseline or operational defaults. Rows are home clubs and columns away clubs; the calculation assumes all 30 directed fixtures have valid Official Results. Full report/registration/schedule manifests belong to later executable fixtures.

| Home / Away | A | B | C | D | E | F |
|---|---|---|---|---|---|---|
| A | - | 3-2 | 1-0 | 3-0 | 0-1 | 0-2 |
| B | 0-1 | - | 0-0 | 2-0 | 2-1 | 2-1 |
| C | 0-1 | 0-0 | - | 3-1 | 2-1 | 2-1 |
| D | 0-3 | 1-2 | 1-2 | - | 0-0 | 0-0 |
| E | 1-0 | 1-2 | 1-2 | 0-0 | - | 0-0 |
| F | 2-0 | 0-0 | 1-1 | 0-0 | 0-0 | - |

| Club | Played | W | D | L | GF | GA | GD | Points |
|---|---|---|---|---|---|---|---|---|
| A | 10 | 6 | 0 | 4 | 12 | 8 | 4 | 18 |
| B | 10 | 5 | 3 | 2 | 12 | 8 | 4 | 18 |
| C | 10 | 5 | 3 | 2 | 12 | 8 | 4 | 18 |
| F | 10 | 2 | 6 | 2 | 7 | 5 | 2 | 12 |
| E | 10 | 2 | 4 | 4 | 6 | 8 | -2 | 10 |
| D | 10 | 0 | 4 | 6 | 3 | 15 | -12 | 4 |

A/B/C tie on all three main criteria for the championship. The original-group head-to-head values above yield A, then B, then C; recursive B/C-only comparison would wrongly preserve a tie. The input matrix and aggregate arithmetic were checked by independent calculation scripts during documentation review; this is an expected-result rehearsal, not execution of application calculation code or performance acceptance.

## Verification obligations after authorized implementation

### Additional complete two-club tie scenario

Use a separate four-club, 3/1/0, Q=0/R=1 double round-robin calculation fixture:
A-B 1-0; B-A 2-1; both A and B beat C and D 1-0 at both venues;
C-D 1-0; D-C 0-0. These specify all 12 directed fixtures.
A/B each have played 6, W5/D0/L1, GF6/GA2/GD4 and 15 points.
Their head-to-head points are 3 each; A has one head-to-head away goal and B zero,
so A ranks above B at consequential season-end. C has 4 points, GF1/GA4/GD-3;
D has 1 point, GF0/GA5/GD-5. This makes the championship resolution feasible in
a complete season and uses no unsupported head-to-head goal-difference criterion.

### Required future evidence

No PASS is asserted here. Future Specification/Plan must trace tests to the owning requirements.

- Domain/manual comparisons: all goal types, own goals, stoppage ordering, goalkeeper completeness, transfers, two-club and multi-club ties, consequential boundaries, incomplete seasons, zero/shared awards and exclusion of playoffs.
- PostgreSQL integration: same-case/version/season FKs, exact official pointer, partial-pending uniqueness, event identities, destructive-deletion rejection and immutable submitted content.
- Concurrency: two confirmations, two corrections of one baseline, two Matches in one season, result versus UC14, transfer/registration correction, closure, regulation activation and permission revocation while waiting.
- Rollback faults: source pointer update followed by rebuild/history/review/audit/receipt failure must leave no partial official state.
- Timeout after commit: reconcile the same receipt and current permitted response; no second revision or double counting. Reused key with changed payload conflicts.
- Source introduction: absent owner, complete empty provider, installed partial source, provider failure and startup/runtime agreement; preserve upstream operations that should remain available.
- Recovery: verify regenerated projections/source revisions against current official pointers after restore; retain historical versions and report review state.
- API/frontend: existing safe errors, loading/empty/stale/unknown-outcome states, retained input after validation errors, exact-version review and no automatic write replay after session/basis changes. Actual Chrome/Edge and required viewports/accessibility remain applicable.
- Performance: HQ-02 >=95% valid updates within 2 seconds with accurate committed statistics. D090/D097 full-season/reference-host baseline applies. HQ-04 remains unchanged for owning reporting work. Historical >=10-season/3,800-match evidence retains its applicable later scope; one season is not its substitute.
- UI design: later use build-ui-ux, audit existing screen families and obtain required new-layout approval. No UI implementation or complete mockup is part of this review.

## Readiness and change inventory

Q112-Q120 are confirmed and documented. No further substantive business choice was identified by the completed independent final artifact checks. The Team Leader explicitly confirmed Q121 after those checks, completing the human preparation gate. The verdict is READY FOR SPECIFICATION. A real case requiring an excluded sporting remedy remains an explicitly handled operational exception for the affected season; no remedy/waiver or global Specification block is invented.

| Preparation condition | Evidence / current disposition |
|---|---|
| Scope, exclusions, lifecycle, authority, invariants and source owners | Established in the canonical owners and indexes above |
| All discovered business/architecture decision branches | Q112-Q120 individually confirmed; no proposed answer remains in that register |
| Typed data, atomic effects, cross-phase impacts and compatibility risks | Dictionary/contracts and finding/impact tables; implementation remains future work |
| Requirements traceability and manual expected results | Matrix and calculation fixtures above; original PDF not re-inspected |
| Feasible verification strategy without premature PASS claims | D105 and the verification obligations above; detailed fixture/API/SQL design belongs to authorized Spec/Plan work |
| Independent Business, Architecture and Documentation review | Completed; findings and resolution recorded below; no substantive decision frontier identified |
| Final human shared understanding and agreement to end grilling | CONFIRMED Q121, Team Leader, 2026-12-10 |
| Authority to create Specification/Plan/Tasks/Issues or implementation | NOT GRANTED by preparation; separate explicit authorization required |

Nonblocking deferrals have owners: O02/O05/O08 operational inputs; O09 physical implementation;
D105 fixture/workload manifests and detailed API/SQL/index/recovery design in Spec/Plan;
new-layout approval under build-ui-ux before later UI implementation; PHASE 6/PHASE 7
full lookup/report workflows and PHASE 10 integrated/historical/human/operational evidence.
Preserve the PHASE 4 HQ-01 local-demo limit; no PHASE 5 HQ-02 waiver exists.

Current review changes are local documentation only: this assessment; D104/D106-D108/D111 in Results, D105 in Quality, D109 in Scheduling and D110/D112 in Publication; typed dictionary/transaction elaboration; ADR 0013 approval/rationale; agreed domain glossary terms; approval/source provenance and decision navigation; registration/closure and Phase verification cross-references; the completed decision tree; and dated PHASE 4 publication synchronization. No new ADR file, Specification, Plan, Tasks, Issue, production code, migration, Phase status, acceptance checkbox, commit, push or merge is produced by this review.

Interim approval-fidelity review inspected the exact accepted Q112/Q113 packages and current documentation. A minor UC17 execution-matrix omission was corrected; the review is not the final independent review of the unfinished interview. Local link/anchor checks, unchanged Phase/checkbox/source-quality comparisons and the six-club expected-result arithmetic were checked separately; no application acceptance is implied.

A second interim review compared D106/D107 with the exact accepted Q114/Q115 packages and reported no actionable findings. The reviewer compared 100 Phase status/checklist rows with HEAD and found them unchanged. Q116-Q118 remained proposals. This is approval-fidelity verification, not the final independent readiness review.

A third interim review compared D108-D110 and typed dictionary additions with the exact accepted Q116-Q118 packages. It found no approval-fidelity error; two stale current-open statements in the ledger/REST map were corrected. At that interim review, Q119/Q120 were still proposed; they were subsequently confirmed. Source-quality/Phase/checklist preservation checks passed. This is not the final independent review.

## Final independent review and resolution

Three actual read-only reviewers independently re-examined the synchronized approved
package after Q119/Q120. No additional business/architecture decision requiring grilling
was identified. Their results are bounded by approved English owners, this fixed code
baseline and the unavailable original PDF; they do not establish implementation acceptance.

| Review / agent task | Evidence inspected | Result and resolution |
|---|---|---|
| Business/Domain / domain_rules | UC16-UC20, D104-D112, original owning rules, lifecycle/eligibility/calculations, expected results, cross-phase gates | PASS. One stale quality paragraph was corrected to D111/D112; final recheck found no actionable business/domain finding. |
| Architecture/Data/Security / contracts_impl | Typed dictionary/provenance, correction/report interplay, reconciliation origins/current basis, source adapters, final authority/locks/receipts/rollback, readiness freshness | PASS after whole-artifact recheck. Technical source-provenance/current-schedule clarifications were incorporated; no further substantive human choice. |
| Approval/Documentation/Readiness / phase_dependencies | All nine approved packages/four exact quotes, source hierarchy, IDs/links/glossary, Phase/quality preservation, evidence limits, final human gate | FINAL PASS after rechecking both corrected stale-current sentences and the concrete final inventory. No actionable finding remains. |

No open actionable review finding remains after those local corrections. The Team Leader
subsequently confirmed the final human shared-understanding gate through Q121. No claim of source-PDF reinspection, new
implementation tests, performance PASS, deployment or software acceptance is made.

## Q121 final preparation approval

**Status:** CONFIRMED. **Approver:** Team Leader. **Date:** 2026-12-10 (Asia/Bangkok). The actual reply was "Q121 — Đúng." ("Correct"). [Canonical approval provenance](README.md#q121---phase-5-final-shared-understanding) and [ADR evidence](../docs/adr/0013-match-report-and-official-result-lifecycles.md#q121---final-shared-understanding) record the completed final gate. Grilling is complete; preparation is READY FOR SPECIFICATION. PHASE 5 software implementation remains NOT_STARTED, with all Phase/checklist and operational/later-acceptance boundaries preserved. The next step is separately authorized Specification work; no Spec/Plan/Tasks/Issues or implementation is created here.

## Subsequent Specification, Plan and Tasks approval

**Subsequent T004 publication, 2026-12-10:** Schema test-first authoring is published
at `0ca104824cf96c7dba9901662140f495d1bb133c` on `refs/heads/feat/phase-5-results-foundation-t004`;
[publication/criterion evidence](../docs/verification/phase-5/t004-publication.md)
verifies the live tree and preserved tested source. T001–T004 are complete and
published (4/69), while T005–T069 remain open. #214 is verified CLOSED/COMPLETED, 1/1 criterion checked, `completed` present and `ready-for-agent` absent, with [one evidence comment](https://github.com/quocthai912/Whistle-EPL/issues/214#issuecomment-7592990378).
The expected 22 RED/10 PASS PostgreSQL result establishes the authoring criterion
only. UC16–UC20 software remains NOT_STARTED; no Phase checklist or acceptance
advances. These synchronization edits are local.

**Subsequent setup publication, 2026-12-10:** T001–T003 are complete and published
at `01123f808db055dc09df7f5c73382eb337a9ef53` on live
`refs/heads/chore/phase-5-implementation-setup`; see
[publication/criteria evidence](../docs/verification/phase-5/t001-t003-publication.md).
This includes the separately approved T002 concrete design and independent test
oracles, not Results business functionality. Implementation remains NOT_STARTED
for the Phase's UC16–UC20 software scope; remaining checkboxes/gates are preserved.
Issues #211–#213 are verified CLOSED/COMPLETED with all3 criteria checked and completed labels; these synchronization edits are local.

After this preparation report was completed, the requested five-step Spec Kit document workflow produced the PHASE 5 package. On 2026-12-10 (Asia/Bangkok), the Team Leader separately approved its Specification, Plan and all 69 Tasks and authorized one GitHub Issue per Task. The [approval and Issue register](../specs/005-phase-5-results-statistics/approval.md) records the exact instruction, current artifact status and verified publication. This subsequent milestone supersedes the preparation-era pending Specification approval without changing Q121's historical scope. Implementation remains NOT_STARTED; only fulfilled document/tracker checklist items may advance.

## Historical preparation changed-file inventory and publication state

The sixteen-file inventory below records the completed preparation milestone. HEAD remains the fixed review baseline; this preparation work is uncommitted in Git. Later Specification documents and GitHub Issue snapshots are tracked by the separate approval register above, rather than retroactively counted as preparation deliverables.

| File | Rationale |
|---|---|
| [phase-5-readiness.md](phase-5-readiness.md) | Consolidated audit, decisions/evidence navigation, models/invariants, impacts, traceability, expected results, verification/readiness and review record |
| [README.md](README.md) | Navigation, four individual approval records and verified PHASE 4 publication note |
| [GLOSSARY.md](GLOSSARY.md) | Seven resolved business terms only |
| [design/README.md](design/README.md) | D104-D112 canonical owner and ADR index |
| [design/architecture.md](design/architecture.md) | Typed provenance/proposals/reconciliation/review dictionary and shared transaction elaboration |
| [open-decisions.md](open-decisions.md) | Remove resolved preparation questions; retain actual operational/engineering inputs |
| [progress-checker.md](progress-checker.md) | Verification allocation/decision provenance and publication correction; no status/checkbox change |
| [quality.md](quality.md) | D105 protocol and approved lifecycle/review verification obligations; source rows unchanged |
| [sources.md](sources.md) | Separate post-Q98 approval/source provenance |
| [use-cases/results.md](use-cases/results.md) | D104/D106-D108/D111 plus UC flows and execution authority |
| [use-cases/scheduling.md](use-cases/scheduling.md) | D109 and progression/discrepancy ownership cross-references |
| [use-cases/publication.md](use-cases/publication.md) | D110/D112 and summary-readiness integration |
| [use-cases/registration.md](use-cases/registration.md) | D057 impact and D074 closure cross-references |
| [ADR 0013](../docs/adr/0013-match-report-and-official-result-lifecycles.md) | Nine consequential decisions, alternatives/rationale and four exact approval quotes; existing ADR reused |
| [PHASE 4 acceptance](../docs/verification/phase-4/acceptance.md) | Dated finalization publication/main integration correction; acceptance/waiver preserved |
| [PHASE 4 publication](../docs/verification/phase-4/t039-t040-publication.md) | Dated finalization/PR/main CI evidence correction; historical failures preserved |

Pre-Q121 final local integrity checks: 197 added local link/anchor targets valid, 100 original Phase/status/checklist rows unchanged, 34 source-quality rows unchanged, D001-D112 indexed once each, Q112-Q120 confirmed and Q121 then pending; Q121 was subsequently confirmed explicitly. Both complete H2H calculation examples were independently checked; no application tests were run. git diff --check passed; the final Git inventory is 15 modified tracked Markdown files plus this new review document, with HEAD unchanged at 221cb20c627fe10a99f814cb36586d31826aa4f0.

Post-Q121 final checks: preparation is READY FOR SPECIFICATION; Q112-Q121 are all confirmed. All 208 added local links/anchors passed; 100 original Phase/status/checklist rows and all 34 source-quality rows remain unchanged. D001-D112 are indexed uniquely; HEAD and the 16-file local-only publication state are unchanged. git diff --check passed. No Specification, application test, implementation, commit, push or merge was performed.
