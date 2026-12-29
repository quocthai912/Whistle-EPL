# PHASE 7 — Reports and Season Summary

## 1. Executive summary

**READY_FOR_SPECIFICATION** · Approved 2026-12-28 under Q148-A. UC22 consumes
the existing official statistics engine. Q132-A through Q147-A settle scorer
rows, historical U21 categories, first-result thresholds and BM5.1 notices
while a playoff is pending, as well as UC19 revalidation of approved orders.
D128 covers disappearance of a tie. D129 covers evidence reuse for an
unchanged playoff scope. D130 separates changed scopes and historical reviews.
D131 separates read-only readiness from BM5.3 Draft creation. D132 limits
concurrent versions and preparers. D133 permits controlled Draft withdrawal.
D134 separates changed official sources from temporary submission blocks.
D135 restricts BM5.3 export to the current valid confirmed snapshot.
D136 establishes report dates. D137 binds release to the reviewed basis.
The independent review record is in §16. Section 17 records final Team Leader approval.
[PHASE 7](progress-checker.md) is IN_PROGRESS through [T036](../docs/verification/phase-7/t024-t036-publication.md).

## 2. Baseline and evidence limits

Initial clean branch `phase-7/specs`, HEAD, local development, origin/development
and live `git ls-remote origin refs/heads/development` agreed at
`c6bce91600ff51a78579829e5e2820f3a76d2abc`. Static review only. No runtime,
browser, workbook, CI or performance result was produced in this audit.
At Q135 on 2026-12-28 the working branch was `phase7-8/specs`, with HEAD
and local development still at the recorded SHA and preparation edits present.
The review remains limited to PHASE 7.
The approved Vietnamese PDF was absent. Direct visual/text comparison is
unverified. Retain [source provenance](sources.md), O16, BM5 pp.9–10,
QĐ5 pp.10–11 and §2.4.1.22 pp.127–130, figures 2.48–2.49.
See [constitution](../.specify/memory/constitution.md), [PHASE 5](phase-5-readiness.md)
and [PHASE 6](phase-6-readiness.md) for evidence discipline. Prior demo
exceptions do not transfer. See [PHASE 5 acceptance](../docs/verification/phase-5/acceptance.md)
and [PHASE 6 acceptance](../docs/verification/phase-6/acceptance.md).

## 3. Scope and requirements traceability

[UC22 and D096](use-cases/publication.md#uc22) require an assigned Season
Manager, existing target season, generation permission and accessible sources.
Check each preview and download separately. Reaggregate on type/season change.
Show missing conditions and distinguish access denial, inconsistent sources
and generation failure. Success yields a preview and, on request, a matching
complete XLSX. Never promote a draft result or a public preview to official data.

| [Form fields](business.md#qđ5) | Official derivation and checks | Verification notes |
|---|---|---|
| BM5.1 and BM5.2 Season, Date | Selected season and Vietnam calendar date of preview aggregation under D024/D136. QĐ5.1/5.6 | A later-day request requires a new preview |
| BM5.1 Rank, Team | Shared engine rank and approved seasonal club snapshot, D035/045/059/066/070–072. Show equal ranks in code order only | [D126 notices](use-cases/publication.md#d126---bm51-pending-playoff-disclosure) in both outputs |
| Matches, Wins, Draws, Losses | Each current official match once per club. Matches = W + D + L | [D125 initial standings](use-cases/publication.md#d125---initial-bm51-standings) |
| BT, BB, HS, Points | Official goals for and against including own goals for the beneficiary. HS = BT − BB. Apply frozen W/D/L values, source 3/1/0. QĐ5.2–3 | No extra criteria |
| BM5.2 No., Player name | One row per listed player-season under D122. Preserve official contextual names under D035/059/083. QĐ5.4 | Stable presentation within equal totals |
| Team name, Registration category | Pair each scoring club with its historical U21 finding under D064/083/122/123. Exclude homegrown information. | Missing U21 blocks official export |
| Total goals | Descending positive personal season totals excluding type C. QĐ5.4/5.6 | [D124 empty exports](use-cases/publication.md#d124---bm52-empty-exports) |
| BM5.3 Season, Report date | Selected season and that version's successful Draft creation date under D073/D095/D136. Export the [D135 eligible snapshot](use-cases/publication.md#d135---season-summary-viewing-and-xlsx-export) | Preserve the date through approval and subsequent downloads |
| Champion, Runner-up, Third place | Established ranks 1, 2, 3 including shared and skipped ranks. QĐ5.3/5.5 | No artificial podium tie-break |
| Relegated No., Standings position, Club name | Sequence, actual rank, season club for bottom R. Three for default 20-club R=3. D072 | Layout for variable R including zero |
| Top scorer, Golden Glove | All positive joint leaders by goals and goalkeeper clean sheets respectively. QĐ5.4/5.7 | Preserve multiple names and explicit absence |
| Total competition goals | Sum both official scores once per match including own goals, excluding playoff. QĐ5.5–7 | Compare to sum of BT and sum of BB |

Qualification informs ranking. It adds no BM5 field. [Quality](quality.md)
and [Phase gates](progress-checker.md) govern the verification matrix in §11.

## 4. Business rules and invariants

- [D045/072/074](use-cases/registration.md) freeze points, priority and Q/R
  at first Official Result. Validate explicit Q including zero, R < N,
  both nonnegative, Q + R ≤ N. Use approved seasonal parameters.
- [D064/065/083](use-cases/results.md) use current official pointers and
  appearances. A later transfer never moves goals. Credit the recorded goalkeeper
  once per zero conceded, without substitution logic.
- [D066/070/071](use-cases/publication.md#d066---shared-standings-ranks-and-shared-individual-awards)
  retain competition ranks. Only when every scheduled match is official and
  rank 1 or a Q/R boundary is at stake, compare original-group H2H points,
  then away goals within that same group. Only remaining consequential ties
  require real playoff evidence. No recursive subgroup or code tie-break.
- D073 confirmation requires complete results, resolved rankings, no pending
  official-result or resolution corrections and no D110 hold. A pending
  successor alone leaves a valid confirmation intact. Changed official basis
  requires a new version even with equal totals. D111 verified no impact can
  release its own hold only. D112 restoration requires all holds cleared,
  unchanged exact basis and all other gates. Preserve the audit trail.
- Confirmation leaves the season Open. UC05/06 separately check valid current
  confirmation, no other pending seasonal requests, no waiting effects, ended playing
  intervals and no future plans or holds at independent closure approval.
  Closed permits authorized reads/exports and blocks UC22 writes. Independent
  reopening alone changes neither sources nor frozen milestones.
  Under D074 and PHASE 2 FR-036, the deciding closure request excludes
  itself. The baseline season-lifecycle.service.ts:180–188 checks SUBMITTED
  summaries. A successor Draft alone is not a pending request. If closure
  commits first, retain the Draft and reject its submission or withdrawal
  while Closed. If submission wins, the pending request blocks closure.

## 5. Upstream dependencies and integration

Paths below are relative to [backend/src](../backend/src/) unless specified.
Compare the corresponding [spec, plan and tasks](../specs/) with
[verification records](../docs/verification/) and the code at the baseline.

| Boundary | Classification and evidence |
|---|---|
| PHASE 1 | Reuse session, seasonal authority, audit and receipt infrastructure. Extend action and lock coverage. See identity-access/authority.policy.ts:5–42 and platform/transaction-context.ts:124–178. |
| PHASE 2 | Reuse season-regulations/season-lifecycle.service.ts:95–221,583–590,697–710. Extend season-dependencies.port.ts:194–204 and season-dependencies.service.ts:594–598 together. Current request kinds cover regulation and lifecycle only. Preserve self-proposal exclusion and real contributor identities. |
| PHASE 3 | Reuse registry-registration/registration-dependency-facts.ts:252–396 for pending work, intervals and effects. Extend report read using match-results/match-reports.service.ts:801–849 and Appearance.registrationVersionId. D119 lookup representative cannot replace scoring history. |
| PHASE 4 | Reuse scheduling/scheduling-dependency-facts.ts:120–168 and stable Match identity. Reconcile published schedule membership with current pointers and D109 adjustments. Postponement or Ended alone supplies no result. |
| PHASE 5 | Reuse UC20 and review facts. Extend UC19 effects, ranking and summary consistency as in §6. New PHASE 7 responsibility for real seasonClosingReadiness. |
| PHASE 6 | Reuse common interpretation. Extend final rank consumption and regress public reads. public-queries/dashboard-query.service.ts:214–230,268–288 supplies limited previews. No public award confirmation or UC22 export. |
| PHASE 8–10 | Deferred to owners per progress-checker. No news prerequisite. Master exchange belongs to PHASE 9. Preserve PHASE 10 integration, scale, recovery and human trials. |

## 6. Existing implementation and reuse

Under `statistics-reporting/`, season-statistics.service.ts:215–360 reads
accepted participants, season matches, confirmed versions and frozen rules.
Its club query at lines 221–224 reads live labels. Use approved seasonal
snapshots for historical output. See [PHASE 6 descriptor analysis](phase-6-readiness.md).
standings-calculation.ts:113–176 checks N(N−1) distinct directed fixtures and
official coverage. achievement-calculation.ts:15–95 supplies individual and
club totals. Validate schedule identity as well as cardinality. See
scheduling/published-schedule-counts.ts:4–23 for publication checks and
schedule-reconciliation.service.ts:262 for revision changes on existing matches.
Projection completeness alone does not establish completeRegularSeason.

statistics-query.service.ts:27–75 provides revision, IDs, player totals and
club contributions without registration categories. It exposes UNRESOLVED or
NOT_REQUIRED only. statistics-public-read.service.ts:140–187,397–445 retains
official description contexts and positive leaders. Never derive exports from
a paginated response. Extend shared interpretation so approved orders reach
all consumers without changing regular aggregates.

match-results/result-decisions.service.ts:214–220 and results-dependency-facts.ts:191–245
provide correction and review integration. statistics-dependency-facts.ts:116–164
lists resolution references but does not compare them with current approvals.
summary-eligibility.service.ts:96–107 assumes zero resolution IDs for restoration.
Extend both paths, including correction invalidation and independent review
freshness. The deferred provider and tests with substitutes in
backend/tests/integration/phase-5-summary-readiness.spec.ts:277 do not prove
real closure. These are extension points. No standalone upstream defect is
established by absent future functionality.

## 7. Architecture and domain model

[D079/082–084/095/096](design/architecture.md) place UC22 in Statistics &
Reporting. Scheduling owns fixture identity, Match Results owns official
versions and review facts, Season & Regulations owns closure. Use synchronous
owner calls in one transaction. Preserve the existing UC22 contract map.

- Ranking case scope includes season, affected clubs, positions and stakes.
  Enforce one active case per scope. Trace each old case to recalculated
  obligations even before new cases exist. Draft, submit
  immutable version, independently approve or return, or withdraw before
  replacement. Validate exact permutation, played date, evidence summary
  and original reference. Correct through a successor. Only approved applicable
  order affects rank. Changed basis suspends use and retains Needs review history.
- D128 uses the existing case for a versioned disposition when the tie
  disappears. Preserve immutable proposals and independent approval evidence
  separately from playoff orders. Plan must cover editor history, exact
  sources and atomic release of only the affected block.
- D129 requires a successor in the same case when reusing evidence.
  Preserve the evidence link and comparison of the prior and current
  sporting bases. A new version requires its own approval.
- One summary case per season, at most one Draft or Pending confirmation
  combined. Only its creator may prepare and submit the Draft. Draft → Pending
  confirmation → Confirmed. Return/withdraw before replacement. Preserve reason,
  editor history, exact regulation, result versions, statistics revision,
  resolution IDs and server-derived BM5.3 snapshot. Preserve outdated history.
- D131 requires complete official outcomes and source evidence at creation.
  Reading readiness must never create a case or version. Physical nullability
  in backend/prisma/schema.prisma:833–841 does not relax this business rule.
- [Prisma](../backend/prisma/schema.prisma) lines 801–863, 1775–1790,
  2144–2160 already contain summary, appearance and hold structures. Inspect
  migrations 202612100001_phase5_results_foundation and
  202612110005_results_integrity_remediation before additive ranking changes.
  Protect season/case/version links, pending uniqueness, editor exclusions and
  existing snapshots. Physical migration details belong to Plan.

## 8. UI scope and reuse

Use the D096 season reports workspace, report selector, preview/download,
case preparation, independent review, history, stale and missing-condition
states. Compare [StandingsLookup](../frontend/src/features/public-lookup/StandingsLookup.tsx)
and [StatisticsLookup](../frontend/src/features/public-lookup/StatisticsLookup.tsx)
for table patterns. Compare [SeasonLifecycleReview](../frontend/src/features/seasons/SeasonLifecycleReview.tsx)
and [OfficialCorrectionReview](../frontend/src/features/results/OfficialCorrectionReview.tsx)
for independent decisions, confirmation dialogs and recovery after conflicts.
Reuse internal seasonal navigation and approval controls.
Audit screen families and obtain approval for substantial layouts before UI
implementation. D121 governs public disclosure. D123 independently governs
the BM5.2 field in the internal preview and workbook.

## 9. Security, concurrency and consistency

Recheck current session, season assignment, Open state for writes, version,
all preparers/editors and exact basis at decision time. D071/D073/D074
approvals are nondelegable. Reject cross-season references, stale commands
and self-approval. Follow D096 lock order for applicable resources from
maintenance, guards, account/session, sorted seasons, players, clubs,
stadiums, cases/versions to receipts. Restart acquisition on earlier resources.
Commit changes, markers, history, audit and required receipt together or
roll back. Replay same intent once, reject changed intent. Cover revocation,
concurrent correction, duplicate approval and rollback after marker creation.

For reads use one consistent source view. Check download permission anew.
Fail closed on unavailable or inconsistent data. Do not return partial bytes
as success. Revalidate access, reviewed basis, date and eligibility before
generation and immediately before release under [D137](use-cases/publication.md#d137---preview-consistency-and-xlsx-release).
Apply [D078/091/092](business.md)
and D097 ExcelJS, complete dataset, literal safe strings, Vietnamese Unicode,
calendar dates, exact numeric values, no formulas from inputs, external links,
macros or images. Import limits and preview expiry do not govern UC22.
Bound memory and concurrency without silent truncation. Binary success and
safe structured errors follow D096.

## 10. Edge cases and expected outcomes

| Fixture or race | Expected under existing rules unless marked open |
|---|---|
| 379/380 official, last fixture postponed | Current regular totals only, no final H2H or confirmation. Missing pointer to a purported confirmed version is an integrity error. |
| 1,2,2,4 with Q=4 and no other stakes | Two runners-up, explicitly absent third. No playoff. |
| Equal first, A–B 1–0 and B–A 2–1, main criteria equal | H2H 3 each, A wins on away goals 1–0. |
| A,B,C equal main criteria across places 1–3, Q=2. A–B 2–1, B–A 0–1, A–C 1–0, C–A 0–1, B–C and C–B 0–0 | A 12, B and C 2 H2H points each. B takes second on 1 away goal against A. Restarting B/C would incorrectly leave a tie. |
| Places 17–18 of 20, R=3, both meetings 0–0 and equal main criteria | Pending playoff. Approved order B,A relegates A. No points or goals added. Duplicate B,B fails. |
| Player P scores as “Nguyễn An” for A and “Nguyễn Văn An” for B and wins with five goals | Retain both official names in one BM5.2 row aligned with A/B contexts and together for one BM5.3 recipient. Another player with the same name remains distinct. Verify preview and XLSX against the contributing appearances. |
| P scores 2 for A and 3 for B, Q scores 4 | P appears once above Q with 5 and aligned A/B categories in preview and XLSX. A later transfer to C without scoring adds no C entry. |
| Separate fixture set. P scores twice for A and once for B. UC19 reattributes B's goal to an opposing defender as an own goal. Q has 4. | Remove B and its category from P's row. P has 2 and follows Q on 4. Keep the own goal in the official competition total. |
| 1–0 solely by own goal, then 0–0 with same keepers | One competition goal, zero personal goals, winning keeper 2 clean sheets, other 1. All-zero personal totals yield no scorer. |
| Official appearance references a valid U21 registration, homegrown unassessed | Both outputs use the D123 positive label. No homegrown assessment or evidence appears. |
| U21 finding is false, a later season changes its cutoff | Both outputs preserve the original negative label. A missing finding instead reports incomplete data and blocks export. |
| Approved UC19 replaces a scoring appearance | Trace the new official registration version. Compare the resulting D122 club/category pairs in preview and XLSX. |
| 20 approved clubs, valid sources, only draft or pending reports | Both previews explain that no result is official yet. BM5.1 shows 20 zero-total clubs sharing rank 1 in code order. Block both downloads, including direct requests. |
| First official match 0–0, 3/1/0 scoring | BM5.1 exports 20 rows. Two clubs share rank 1 with one point, 18 unplayed clubs share rank 3 with zero points. |
| First official match 2–0, 3/1/0 and standard criterion order | Winner ranks first with 3 points. The 18 unplayed clubs share rank 2 ahead of the losing club at rank 20 on goal difference. |
| First confirmed match 0–0 or 1–0 solely by own goal | BM5.2 preview is empty. Export preserves the title, season, date and headers with zero player rows. |
| UC19 reattributes the season's only personal goal to an opposing defender as an own goal | BM5.2 becomes exportable with zero rows. Preserve the competition goal and remove the scorer award. |
| Official source read fails | Explain the failure and block export even if the last successful list was empty. |
| Two players on 7, two keepers on 4, all others lower | Two recipients for each award. No positive clean sheets means no Golden Glove. |
| N=20, Q=4, R=3. Unresolved groups at 4–5 and 17–18 | Both outputs identify both groups, positions and stakes. Approval for 4–5 clears only the qualification notice. Relegation still blocks summary confirmation. |
| Tied leaders awaiting approval, plus an ordinary tie at 10–11 | Preserve shared ranks. Warn only for the championship. A draft order cannot remove the notice. |
| Approved order enters Needs review and a consequential tie persists | Stop applying the order. Restore the notice for the current affected clubs in both outputs. |
| UC19 V1→V2 changes only the scorer, confirmed summary S1 | Recheck and retain each unchanged order with old/new references. Preserve S1 as outdated and independently confirm a successor. |
| Mid-table score changes from 2–0 to 3–0 without affecting any playoff basis | Recheck each applied order and retain all with evidence. A confirmed summary still requires reconfirmation. |
| Title and relegation orders applied. Correction drops one title contender from 90 to 88 points while the other stays on 90. Relegation basis unchanged. | Suspend the title order, preserve its history and use recalculated ranks. No remaining title tie means no pending playoff notice. D071 review still blocks summary confirmation pending disposition. Retain the relegation order with evidence. |
| D128 proposal returned or withdrawn, or a preparer tries to approve | Preserve the submission. Return or withdrawal restores Needs review. Deny self-approval. No release. |
| Another UC19 changes the submitted disposition basis | Reject stale approval. If the tie returns, D128 is unavailable. |
| Independent D128 approval while another case remains unresolved | Conclude only this case. Keep the other block and outdated summary. No change to BM5.2 or season state. |
| Tie recurs after No longer required | Reassess under D070/D071. No automatic revival of the historical order. |
| Original A/B/C group becomes A/B. Same two playoff clubs, places 1–2 and championship stake | Suspend the old order. If the original evidence remains applicable, allow a D129 successor in the same case. Retain notice and block until independent approval. |
| A/B becomes A/B/C, or the positions or stakes change | Reject reuse of the A/B evidence. Trace the new obligation immediately, use a separate case and independently dispose of the old scope under D128. |
| Old case concluded, new obligation has no Draft or is pending | Block summary confirmation and retain the current D126 notice. |
| New case approved first, old case still under review | Clear the resolved group's notice. Block confirmation until the old review concludes. Both approvals satisfy only the corresponding ranking gates. |
| A group splits or several merge | Trace each affected case to its successor scopes. Never clear another case by implication. |
| Concurrent creation for identical scope in different club display orders | Permit one active case. Ignore ordering and display labels when comparing scope. |
| Original evidence withdrawn or proposed order contradicts it | Reject reuse even if the clubs, positions and stakes match. |
| Another UC19 changes exact sources during successor approval | Reject stale approval. Keep the old order suspended and re-evaluate the current situation. |
| A required comparison fails after another group was processed | Roll back the entire UC19 transaction, including the official pointer, statistics, prior recheck effects, summary markers and success audit. |
| No pending UC19, two eligibility holds | No confirmation or closure. Clearing one cannot restore readiness. Clearing both with verified no impact and exact unchanged basis may restore eligibility only. |
| Read readiness twice with 379/380 results and one postponed match | Show the shortfall each time. Create no case or version. Reject a direct Draft creation request. |
| 380/380, pending UC19, outstanding ranking review or D110 hold without a proposal | Each independently prevents Draft creation. A pending summary also prevents creating a replacement. |
| Valid skipped third rank, no positive scorer or R=0 with all other gates met | Permit a complete server-derived Draft with the applicable explicit absences. |
| Open season meets D131 but a playing interval ends tomorrow | Allow Draft creation. D074 closure remains blocked. |
| UC19 races Draft creation | Require one consistent snapshot. If UC19 commits later, reject stale submission. Recheck current basis at confirmation and reconfirmation. |
| Managers A and B concurrently create the first Draft or a successor | One creation succeeds. The competing request sees a scoped conflict. Retries never create extra versions or consume additional version numbers. |
| A prepares, B views | B cannot edit or submit A's version. Viewing alone leaves B eligible to confirm after submission. A cannot confirm. |
| A loses authority before submission | Deny submission. Preserve the Draft, original preparer and history. No automatic transfer. |
| A valid confirmation coexists with a successor Draft | Retain the valid confirmation. Reject another Draft during preparation or pending confirmation. Other seasons remain independent. |
| A is absent but still authorized. B withdraws A's Draft while UC19 is pending | Require reason and confirmation. Preserve A's snapshot and record B's action. No replacement until a separate request meets D131 and D132. |
| A submits while B withdraws the same Draft | Only the first valid transition commits. Never apply Draft withdrawal to a pending version. Audit failure rolls the operation back. |
| B later prepares a successor | B cannot confirm it. A's earlier preparation alone does not disqualify A if currently authorized and independent of this successor. |
| UC19 replaces a report at the same score or a different ranking version preserves the order | Reject Draft submission. Preserve the snapshot, withdraw under D133 and explicitly create a new version once D131/D132 permit it. |
| Pending UC19 is rejected or withdrawn, or a D111 no-impact decision clears the last hold | Retain the Draft. Permit the preparer to submit only after all gates and exact unchanged sources are verified. |
| Review ends but a second hold remains | Keep the Draft and block submission. No automatic replacement. |
| Source unavailable during submission | Block submission without inferring a changed basis. Recheck after recovery. |
| Current valid confirmed V1 with a successor Draft, pending summary or pending UC19 alone | Allow V1 export from its immutable snapshot. Deny direct download of an unconfirmed successor. |
| Eligibility review without pending UC19 | Show V1 with a warning and block export. Restore only after all D112 and export checks pass. |
| UC19 changes the official basis but totals stay equal | Block V1. After V2 confirmation, export V2 only. Retain labeled V1 history and reject direct V1 downloads. |
| Closed season, current valid confirmed version | Allow authorized preview and XLSX. Compare every field against the stored snapshot. |
| BM5.1 or BM5.2 preview 20 May at 23:58 Vietnam time, export request 21 May at 00:02, unchanged data | Require a new preview dated 21 May regardless of device zone. A request on 20 May retains 20 May. |
| BM5.3 Draft 25 May, submitted 26 May, confirmed 28 May, downloaded 15 August | Preserve 25 May on the eligible version. Reopening alone changes nothing. A successor prepared 2 June has its own 2 June date. |
| UC19 changes a report version, D071 changes BM5.1 notices or V2 replaces confirmed V1 during generation | Withhold the affected workbook. Require a fresh preview and confirmation once eligible. Never substitute V2. |
| Session expires, authority is revoked, verification fails or ExcelJS fails before release | No XLSX bytes released. Return the appropriate safe error and clean up temporary data. |
| Vietnam midnight during generation | Withhold BM5.1/BM5.2 until a fresh preview. An eligible BM5.3 retains its original Report date. |
| Unrelated season changes, or UC19 commits after valid release | Unrelated data does not invalidate a preview. No recall of a valid release. |
| Concurrent closure wins before stale edit | Reject edit. Pending reopening changes nothing. Approved reopening permits fresh authorized actions. |

## 11. Performance and verification strategy

HQ-04 requires aggregation, generation and export of **each** BM5 report in
≤5 seconds with 380 completed matches. Use D090/D097 reproducible environment,
20 clubs, Q=4/R=3 test configuration and the [reference host](quality.md)
of 4 vCPU, 8 GiB RAM and SSD. Measure the actual API and browser separately.
Record timing boundaries, raw durations,
environment, fixture identity, versions, file bytes and independently calculated
oracles. Include aggregation through complete file delivery, exclude human
decision time and retain preview timings. No percentile substitution or demo
waiver. Reopen files and compare every field and row with preview and sources.

| Requirements | Later proof |
|---|---|
| TH-03/05/06, AT-01–04, CN-02 | Alternate approved rules, 10 seasons/3,800 matches, corrections and before/after history. PostgreSQL rollback, linkage, isolation and race tests. |
| BM-01/02/04/05/06 | Session expiry, direct API/URL denial, malformed input, scope and editor checks, searchable protected audit. Test formula-like names and export failure. Preserve the system suite of at least ten unauthorized cases. |
| TT-01/02/04, TD-01–04 | Chrome/Edge, desktop workflow, Vietnamese names, pagination above 20, guidance, cancel and conflict recovery. Regress lookup at 360×800, 768×1024 and 1366×768. PHASE 10 retains at least 20 trials with five representative users × four authorized tasks. At least 80% must find the function within 30 seconds and at most three navigation actions. |
| HQ-01–03, TH-01/02/04 | Regress public and historical reads, full-season correction latency, seasonal registration, fixture coverage and retained catalog meaning. Preserve original thresholds and workload allocation in quality.md. |
| TT-03/05, BM-03/07, CN-01/03/04 | Preserve the 100-record and 100% field-value exchange checks, offline core, credential protection, full-season recovery, fresh setup and modular boundaries in owning Phases. No import cap applies to BM5. |

Start from backend/tests/integration/phase-5-statistics.spec.ts and
phase-6-statistics{,-races}.integration.spec.ts. Add real provider tests,
manual field comparison, fault injection, authorization loss during export
and timing evidence before acceptance.

## 12. Risks and mitigations

Misattribution requires historical fixtures. Stale approvals require exact
source identity and separate review freshness. False closure requires real
owner contributions and a final synchronized check. Excessive export work
requires bounded generation and measurement. Wrong public ranks require
shared interpretation and cross-consumer regression.

## 13. Decision and ADR register

Inherited [ADR 0010](../docs/adr/0010-immutable-approved-season-regulation-versions.md),
[0013](../docs/adr/0013-match-report-and-official-result-lifecycles.md),
[0014](../docs/adr/0014-shared-ranks-and-individual-awards.md) and
[0018](../docs/adr/0018-xlsx-create-only-data-exchange.md) retain approval history.
[Q132-A](README.md#q132---bm52-scorer-rows-across-clubs) approved
[D122](use-cases/publication.md#d122---bm52-scorer-rows-across-clubs)
on 2026-12-27. ADR 0014 records the choice. The [design index](design/README.md)
and glossary now cover the Goalscorers List entry.
[Q133-A](README.md#q133---bm52-historical-u21-category) approved
[D123](use-cases/publication.md#d123---bm52-historical-u21-category)
on 2026-12-28 in the same ADR. The baseline schema supports this mapping
through Appearance.registrationVersion and RegistrationVersion.u21Finding
(backend/prisma/schema.prisma:1790,1126). A nullable finding must be checked.
[Q134-A](README.md#q134---bm52-empty-exports) approved
[D124](use-cases/publication.md#d124---bm52-empty-exports) on 2026-12-28
in ADR 0014. Use the current official references independently of scorer count.
[Q135-A](README.md#q135---initial-bm51-standings) approved
[D125](use-cases/publication.md#d125---initial-bm51-standings) on 2026-12-28
in ADR 0014. Reuse the initial standings from season-statistics.service.ts:288–300
and preserve PHASE 6 FR-061/062.
[Q136-A](README.md#q136---bm51-pending-playoff-disclosure) approved
[D126](use-cases/publication.md#d126---bm51-pending-playoff-disclosure)
on 2026-12-28 in ADR 0014. Pending playoff disclosure applies to both
BM5.1 outputs without authorizing finalization.
[Q137-A](README.md#q137---sporting-basis-of-approved-ranking-resolutions)
approved all ten [D127 rules](use-cases/publication.md#d127---sporting-basis-of-approved-ranking-resolutions)
on 2026-12-28 in ADR 0014. result-decisions.service.ts:210–220 advances the
statistics revision and season-statistics.service.ts:345–353 includes exact
official version IDs in its digest. Use these for change detection and
traceability. D127 determines continued applicability separately for each order.
[Q138-A](README.md#q138---ranking-resolution-no-longer-required) approved
[D128](use-cases/publication.md#d128---ranking-resolution-no-longer-required)
on 2026-12-28 in ADR 0014. No longer required concludes the affected review
only after independent approval.
[Q139-A](README.md#q139---reuse-of-playoff-evidence) approved
[D129](use-cases/publication.md#d129---reuse-of-playoff-evidence)
on 2026-12-28 in ADR 0014. Evidence can support a new independently
approved version without reviving the historical order.
[Q140-A](README.md#q140---ranking-resolution-case-identity) approved
[D130](use-cases/publication.md#d130---ranking-resolution-case-identity)
on 2026-12-28 in ADR 0014. Check current D070 obligations and historical
reviews independently of the number of pending proposals.
[Q141-A](README.md#q141---season-summary-draft-readiness) approved
[D131](use-cases/publication.md#d131---season-summary-draft-readiness)
on 2026-12-28 in ADR 0014. Draft creation uses summary gates independently
of D074 closure-only prerequisites.
[Q142-A](README.md#q142---single-active-summary-version-and-preparer) approved
[D132](use-cases/publication.md#d132---single-active-summary-version-and-preparer)
on 2026-12-28 in ADR 0014. Existing version-number uniqueness alone does
not enforce the combined limit across Draft and Pending confirmation.
[Q143-A](README.md#q143---controlled-summary-draft-withdrawal) approved
[D133](use-cases/publication.md#d133---controlled-summary-draft-withdrawal)
on 2026-12-28 in ADR 0014. Distinguish withdrawal before and after submission
in retained history. The PHASE 2 migration permits WITHDRAWN and protects
version history. The physical mapping remains a Plan decision.
[Q144-A](README.md#q144---stale-summary-drafts) approved
[D134](use-cases/publication.md#d134---stale-summary-drafts)
on 2026-12-28 in ADR 0014. The baseline summary-eligibility.service.ts:15–28
checks a current confirmed version. Draft verification needs its own exact
basis check even before the first confirmation.
[Q145-A](README.md#q145---season-summary-viewing-and-xlsx-export) approved
[D135](use-cases/publication.md#d135---season-summary-viewing-and-xlsx-export)
on 2026-12-28 in ADR 0014. Export eligibility is distinct from D131 creation
readiness. Check the confirmed pointer, exact basis and independent holds.
[Q146-A](README.md#q146---competition-report-dates) approved
[D136](use-cases/publication.md#d136---competition-report-dates)
on 2026-12-28 in ADR 0014. D024 supplies the Vietnam time zone. The PHASE 2
relational schema migration (202611150002, lines 687–706 and 840–841)
protects report_date after submission.
[Q147-A](README.md#q147---preview-consistency-and-xlsx-release) approved
[D137](use-cases/publication.md#d137---preview-consistency-and-xlsx-release)
on 2026-12-28 in ADR 0018. Both verification steps count toward HQ-04.

## 14. Open decisions by required stage

- **Blocking Specification** — none. Q148-A closed the final gate after
  the independent review and correction checks in §16.
- **Before Plan** — agree observable behavior, consistency boundaries,
  owner contracts and acceptance examples. Resolve any source contradiction.
- **Before implementation** — approve technical mapping, migration compatibility,
  workbook layout, resource controls, test fixtures and affected UI designs.
- **Before acceptance** — real XLSX files, manual comparison, HQ-04,
  integration, security, concurrency, browser and regression evidence.
- **Operational/later** — [open register](open-decisions.md) O05 real
  parameters, O11 artifacts, O13 measurements, O16 source access. Preserve
  historical Phase references without reopening settled decisions.

## 15. Specification readiness checklist

- [x] Baseline, evidence limits and form inventory recorded.
- [x] Resolve field interpretation, workflow and export boundaries.
- [x] Synchronize approved rules, terminology and decision evidence.
- [x] Complete independent reviews and recheck actionable findings.
- [x] Obtain explicit final Team Leader confirmation (Q148-A, 2026-12-28).

## 16. Final independent review

Three separate read-only reviewers examined the working tree after Q147-A.
Initial discovery is excluded. Findings below record initial severity.

| Review | Initial findings | Disposition |
|---|---|---|
| Business and requirements | MAJOR B1 multiple official names for one scorer or recipient. MINOR B2 Draft versus closure and B3 obsolete table heading. | Clarified contextual names in UC22 using D035/D059/D083/D119 and PHASE 6 FR-063. Added a two-name example in §10. Applied PHASE 2 FR-036 and the existing submitted-request predicate in §4. Relabeled §3. |
| Architecture and integration | MINOR A1 incomplete export binding in the UC22 route map. INFORMATIONAL remaining provider, approval-equality and public regression work. | Cross-referenced D135–D137 at generation and release. Keep synchronization, source contributors, nonempty resolution IDs and public regression in §§5–11. |
| Documentation and readiness | MINOR R1 inconsistent preparation wording and R2 outdated PHASE 6 remaining work. INFORMATIONAL approval links and evidence limits. | Aligned the README, preparation ledger, checklist and open register. Retained actual PHASE 6 operational limits. |

On 2026-12-28 each reviewer rechecked the corrections in their scope.
Business confirmed B1–B3 resolved, architecture confirmed A1 resolved and
documentation confirmed R1–R2 resolved. No BLOCKER was reported and no
actionable Specification finding remains. Exact formatting is a Plan choice.
These were static reviews. No software tests or performance measurements ran.

## 17. Team Leader shared understanding and approval

**Q148-A — READY_FOR_SPECIFICATION.** On 2026-12-28 the
[Team Leader](README.md#q148---phase-7-final-shared-understanding) confirmed the shared understanding
of UC22, D122–D137 and inherited rules, the three BM5 forms, ranking and
summary workflows, independent closure, integration obligations, verification
boundaries and retained evidence limits. [ADR 0014](../docs/adr/0014-shared-ranks-and-individual-awards.md#q148---phase-7-final-shared-understanding)
records the approval. This gate does not authorize Spec Kit
execution, implementation, publication or software acceptance.

**Subsequent decision · 2026-12-28.** The Team Leader separately approved the
[Specification, Plan and 57 Tasks](../specs/007-phase-7-season-reports/approval.md)
and requested Issue publication with dependencies. This preserves the scope
of Q148-A above. Implementation was NOT_STARTED at that decision.
