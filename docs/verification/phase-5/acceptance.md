# PHASE 5 — Acceptance reconciliation (T069)

Date: 2026-12-14 (Asia/Bangkok). **Status: ACCEPTED by the Team Leader on 2026-12-15 — lecturer-demo scope only.**
User-confirmed review base: `faf56a6e0a500b62df25ea18483354cfbe5b8d48`.
The implementation/evidence is published at `de319582f1a23e0735c3667a8d7db8b25363fa3a` on live
`refs/heads/feat/phase-5-t068-t069`, verified against all 14 changed blobs and 79 tested source identities.
All 69 Tasks are complete and published. The Team Leader's separate acceptance is
recorded below. PHASE 5 is `COMPLETED` for this lecturer-demo scope, with all five
software/acceptance boxes checked. Tracker synchronization is VERIFIED: #278/#279 CLOSED/COMPLETED, 2/2 criteria checked;
the new acceptance/publication/tracker metadata remains local until a later commit/push.
No new application regression, hosted CI PASS, merge or deployment is claimed.

## Team Leader acceptance - 2026-12-15

The Team Leader explicitly approved this concrete package in the current chat:

> Được, tôi chính thức phê duyệt nghiệm thu PHASE 5 cho bản demo với các ngoại lệ đã thống nhất. Giờ hãy cho tôi commit message trước đã

Approval covers PHASE 5 for the lecturer demo with the previously disclosed and
approved Docker Desktop/WSL2/Debian profile and waived two-second timing gate.
It accepts neither original operational HQ-02 timing as PASS nor later-Phase,
production, real-human usability or deployment inputs. The five PHASE 5 checklist
items are complete within that recorded scope. PHASE 1–4 and PHASE 6–10 remain unchanged.
[Publication/criterion reconciliation](t068-t069-publication.md) records the live
tree proof and the actual tracker outcome; that new synchronization report is local.

The [approved Specification](../../../specs/005-phase-5-results-statistics/spec.md),
[Plan](../../../specs/005-phase-5-results-statistics/plan.md),
[Tasks](../../../specs/005-phase-5-results-statistics/tasks.md) and
[verification design](../../../specs/005-phase-5-results-statistics/verification.md)
own intent. The original Vietnamese PDF is absent; this assessment uses the approved
English package and does not claim a fresh PDF inspection. PHASE 1–4 acceptance is
already recorded by the owning ledger and is not reopened by historical notices.

## Decision prerequisites and actual execution

Requirements checklist: **16/16 checked, 0 unchecked**, read-only PASS. No
`.specify/extensions.yml` exists: before/after implement and converge hooks are absent.
The user confirmed campaign-accounting and existing Results HTTP verification seams,
and the review base, before any new test. No application UI or layout changes are
required; existing T002 approval and T065 visual evidence retain their scope.

T068 completed both separate D105 campaigns, including a retained failed correction
attempt and a fresh-target corrected run. The local Docker VM initially had
6,144,286,720 bytes available. The user explicitly authorized raising WSL memory to
8 GiB and restarting Docker. A new `.wslconfig` sets `memory=8GB`; the restarted
Docker reports 8 CPUs and 8,329,527,296 usable bytes (kernel overhead disclosed).
The physical SSD is a SATA3 240GB SSD (240,057,409,536 bytes). Each isolated server
stack allocates exactly 4 vCPU / 8 GiB in cgroup limits across PostgreSQL (2/4),
backend (1.5/3), and HTTPS proxy (0.5/1). Usable VM memory, nominal cgroup limits and
actual campaign outcomes are separately reported in [performance.md](performance.md).
The actual host is Windows with Docker Desktop/WSL2; PostgreSQL/backend containers
are Debian-based. D097 names Ubuntu Server 24.04 LTS. The user selected the local
resource-profile execution and explicitly approved the disclosed OS difference.
The later [D105 lecturer-demo exception](../../../context/quality.md#phase-5-lecturer-demo-execution-exception--2026-12-14)
waives the two-second threshold for this demo only, with no replacement numerical
SLA. Original-threshold failure remains visible and operational HQ-02 remains in
O13. No Ubuntu host execution is claimed. The load generator is outside those
server cgroups. Each group gets a fresh database,
separate volume, full measured/warm-up seasons, trusted HTTPS and the current built
backend. No measured campaign resets or modifies the demo database.

## Evidence index and interpretation

`EVIDENCED` below means the cited retained, qualified execution demonstrates that
requirement's functional behavior; it is not a new whole-suite PASS or Phase acceptance.
An explicitly waived demo timing criterion is reported separately from a source
PASS. Complete campaign outcomes and review/convergence are reconciled below.

| Key | Evidence and actual scope |
|---|---|
| R | [T013–T019](t013-t019.md), [T020–T026](t020-t026.md), [report workflows](reports.md): report/progression HTTP, validation, immutable content and real US1 browser actions. |
| C | [Confirmation](confirmation.md): 14 PostgreSQL cases, 7 initial race cases, 4 Chrome/Edge US1/US2 checks; independent readers, audit/receipt/freeze/projection fault rollback. |
| O | [Corrections](corrections.md), [statistics](statistics.md), [T027–T033 publication](t027-t033-publication.md): old 2–0 pending/new 1–1 after approval, exact delegation/baseline/history, kickoff revalidation and transfer isolation. |
| S | [Statistics](statistics.md): independent own-goal/clean-sheet, complete N4/N6 and N20/380-Match/600-profile comparisons; freshness and controlled rebuild. Qualified initial timeout and retry remain explicit. |
| P | [Progression corrections](progression-corrections.md): 10 PostgreSQL cases, 11 race cases, fault probes and actual Chrome/Edge reversal with atomic report return. |
| Q | [Reconciliation](reconciliation.md): 4 integration cases, 5 target-Match scheduling cases, real browser reconciliation and immutable original authorizing provenance. |
| E | [T055–T061](t055-t061.md), [real Registry/review browser](eligibility-reviews.md): genuine source discovery, 3 dispositions, multiple holds, Closed discovery/Open resolution, exact D112 restoration and equal-total/new-reference reconfirmation. |
| D | [T055–T061](t055-t061.md), [T067 regression](regression.md): complete/absent/partial/failed source truth, installed UC20 versus deferred UC22 and official-A/unstarted-B UC14. |
| B | [Browser](browser.md): actual Chrome 158.0.8127.108 / Edge 159.0.4402.55; 360×800, 768×1024, 1366×768, alternate device timezones, dirty/unknown outcomes, focus/overflow. Initial 9 PASS/1 FAIL; focused 4/4 retry and 4/4 US5/6 append pass are separate runs. |
| H | [Linux recovery](recovery.md), [foundation completion](t005-t007-t012-completion.md): 18 exact relational families, same-set media, corrupt/incomplete/profile rejection, interrupted restore/resume and session invalidation/fresh login. |
| X | [T067 regression](regression.md), [safe PostgreSQL result](t067-postgres-result.json): 20 suites/302 PostgreSQL cases PASS; 183 backend unit cases; initial frontend root failures plus unchanged 18/18 retry; quality/build/ops, 12 denied-access cases. |
| L | [D105 performance](performance.md): 10 accounting/callback tests PASS. Both selected groups completed 300/300 correct decisions, 60/60 correct warm-up decisions, 20 warm-up actors, 20 measured-window actors, 20 final source proofs and independent exact HTTPS oracles, with no helper/valid/oracle failures. The first interrupted correction attempt remains separate. Original timing failures are retained under the approved demo exception. |

[PR #302 remediation](pr302-remediation.md) and its [source pin](pr302-sources.json)
supersede the historical benchmark timing/classification/final-pointer defects. Its
focused accounting, fixture, Linux, quality and collection checks do not claim a
rerun of the historical 302 PostgreSQL cases or browser workflows.

## Functional requirements — complete inventory

Each row names the exact requirement, observed behavior, owning test family and
retained evidence. The cited reports contain revision/commands and qualified outcomes.

| Requirement | Required behavior | Evidence key / test family | Assessment |
|---|---|---|---|
| FR-001 | Work MUST target a valid published stable Match, season, round and two clubs; draft fixtures/wrong-season objects cannot substitute. | R / `reports` | EVIDENCED |
| FR-002 | Preparation MUST require assigned-season Results Officer authority; independent decisions require the owning assigned Manager authority, excluding every preparer/editor of the exact proposal as applicable. | R / `reports` | EVIDENCED |
| FR-003 | Seasonal report/result/review writes MUST be blocked while Closed and rechecked at final recording; reopening does not waive other gates. | R / `reports` | EVIDENCED |
| FR-004 | Internal report/proposal/evidence visibility MUST follow current responsibility/object/season access; public consumers receive only permitted official information, not drafts/sensitive evidence. | R / `reports` | EVIDENCED |
| FR-005 | Each Match MUST have at most one report case, preserved historical versions and at most one pending report version; submitted content is immutable. | R / `reports` | EVIDENCED |
| FR-006 | Incomplete drafts MUST retain valid input/milestone feedback without official contributions or implied actual progression. | R / `reports` | EVIDENCED |
| FR-007 | Officers MUST explicitly record actual start/end within UC16/UC17, including both after play, with consistent report/Match/history effects. | R / `reports` | EVIDENCED |
| FR-008 | Actual instants MUST not be future; end MUST follow kickoff. Clock/scheduled time/planned duration cannot infer completion or impose an unsupported actual-duration cap. | R / `reports` | EVIDENCED |
| FR-009 | Planned/actual times MUST remain distinct; earlier kickoff/different local date/contradictory later revision require discrepancy reason/original-report basis. Same-day delay alone needs no reason for every late minute. | R / `reports` | EVIDENCED |
| FR-010 | Event types MUST use the catalog effective at actual kickoff and retain its basis; changed kickoff requires revalidation without automatic remapping/deletion. | R / `reports` | EVIDENCED |
| FR-011 | Each appearance MUST use validated correct-club/season registration containing kickoff, considering corrected sources and inclusive-start/exclusive-end intervals. | R / `reports` | EVIDENCED |
| FR-012 | Each team MUST have a nonempty appearance list; a player appears at most once per Match for one team. No mandatory eleven-player/formation/substitution rule is added. | R / `reports` | EVIDENCED |
| FR-013 | Shirt MUST come from applicable historical registration within 1–99; match position uses the approved 13-position catalog, with exactly one goalkeeper per team before submission/confirmation. | R / `reports` | EVIDENCED |
| FR-014 | Official recording MUST preserve selective identity/name/shirt/position/registration/schedule facts needed to reproduce history; later transfer/master changes do not silently overwrite it. | R / `reports` | EVIDENCED |
| FR-015 | Goals MUST reference appearing players/correct clubs/applicable types, preserving A ordinary/B penalty/C own-goal/D direct-free-kick meanings and referenced history. | R / `reports` | EVIDENCED |
| FR-016 | Event minutes MUST use main minute 1–90 and nonnegative added time, positive only at 45/90; preserve 45+2 notation and ordering before 46. | R / `reports` | EVIDENCED |
| FR-017 | Yellow/red cards MUST identify valid report appearances/types/times, without automatic disciplinary consequences. | R / `reports` | EVIDENCED |
| FR-018 | Entered final scores MUST be nonnegative and equal valid goal-derived totals; own goals benefit the opponent and never personal scoring. | R / `reports` | EVIDENCED |
| FR-019 | Distinct legitimate events with identical-looking content MUST keep separate identity; repeated changes of one intent cannot create another event. | R / `reports` | EVIDENCED |
| FR-020 | Before submission, reports MUST contain referee full name, original-report reference and signature cross-check person/time; scans/digital signatures are not mandatory. | R / `reports` | EVIDENCED |
| FR-021 | Submission MUST require complete ended-Match content and all validation/pending gates; its exact version becomes immutable and remains unofficial until confirmation. | R / `reports` | EVIDENCED |
| FR-022 | Return/withdrawal/rejection MUST preserve content/history; corrected resubmission uses a successor. Ordinary updates cannot overwrite official content or undo actual play. | R / `reports` | EVIDENCED |
| FR-023 | Initial confirmation MUST target the exact current submitted complete ended-Match report with independent current authority and final scope/source checks. | C / `confirmation` | EVIDENCED |
| FR-024 | Repeated/concurrent confirmation MUST never double-count Match contributions or decision effects. | C / `confirmation` | EVIDENCED |
| FR-025 | Official outcome, full statistical update and required history/review/reconfirmation/audit effects MUST be one all-or-nothing change. | C / `confirmation` | EVIDENCED |
| FR-026 | Current official outcome MUST derive from the one referenced confirmed report version, not a separately editable score. | C / `confirmation` | EVIDENCED |
| FR-027 | First official confirmation MUST freeze approved points/ranking/Q/R; later correction/reopening cannot unfreeze/reselect it. | C / `confirmation` | EVIDENCED |
| FR-028 | Official correction MUST be prepared by assigned Manager or validly delegated Results Officer and approved by a different assigned Manager excluding all proposal preparers/editors; delegation never grants approval. | O / `corrections` | EVIDENCED |
| FR-029 | Correction MUST identify the exact same-Match current official baseline and mandatory reason/basis; changed baseline requires renewed review, not silent rebasing. | O / `corrections` | EVIDENCED |
| FR-030 | Pending/returned/rejected/withdrawn corrections MUST leave the previous official outcome/statistics effective until approval. | O / `corrections` | EVIDENCED |
| FR-031 | Corrected content MUST satisfy actual-time/catalog/eligibility/appearance/event/score/referee gates on corrected source facts; obsolete validation cannot legitimize violations. | O / `corrections` | EVIDENCED |
| FR-032 | Approved correction MUST preserve before/after versions/reason and recalculate every affected output with initial-confirmation consistency guarantees. | O / `corrections` | EVIDENCED |
| FR-033 | Session/authority, seasonal state, applicable regulations and trusted time MUST be rechecked at the final decision, including after waiting/revocation. | C/O/X / `execution` | EVIDENCED |
| FR-034 | Writes MUST bind reviewed content/relevant revisions; concurrent change requires safe conflict feedback/fresh review, never silent overwrite. | C/O/X / `execution` | EVIDENCED |
| FR-035 | During the approved 24-hour retry window, one exact decision intent MUST have one effect after lost response. Changed content is a different intent; reconciliation respects current access and never automatically replays after session/authority/basis conflict. | C/O/X / `execution` | EVIDENCED |
| FR-036 | Every official confirmation/correction MUST recalculate the complete affected season using current official versions only, excluding drafts/pending/history and manual statistical edits. | S / `statistics` | EVIDENCED |
| FR-037 | Club totals MUST include played/wins/draws/losses, goals for/against/difference, configured points and ranking; played equals wins+draws+losses and difference equals for minus against. | S / `statistics` | EVIDENCED |
| FR-038 | Personal goals MUST exclude own goals; an official clean sheet credits the report-defined goalkeeper once per qualifying Match. | S / `statistics` | EVIDENCED |
| FR-039 | Player/club contributions MUST use each Match's historical report/registration basis after transfer; seasonal player totals cannot use current-club attribution. | S / `statistics` | EVIDENCED |
| FR-040 | Main ranking MUST use the approved frozen points/difference/goals-for priority; equal in-season clubs share competition ranks, with club-code ordering only for presentation. | S / `statistics` | EVIDENCED |
| FR-041 | Additional head-to-head MUST apply only after all scheduled fixtures are official and a season-end tie affects championship/qualification/relegation. Both points then away-goals criteria use the original tied group, without recursion/extra criteria. | S / `statistics` | EVIDENCED |
| FR-042 | Unresolved consequential ties MUST block affected final conclusions pending the owning approved playoff-based resolution, whose records do not affect regular-season totals. Complete resolution workflow remains PHASE 7. | S / `statistics` | EVIDENCED |
| FR-043 | Scorer/Golden-Glove recipients MUST share equal highest positive totals without extra tie-breakers; zero totals yield no recipient yet. | S / `statistics` | EVIDENCED |
| FR-044 | Statistics MUST retain official source identity/freshness and one consumer interpretation; restored mismatches cannot be presented as current until controlled validation/rebuild. | S / `statistics` | EVIDENCED |
| FR-045 | Pre-official factual reversal MUST require reasoned Results Officer proposal and independent Manager decision; timestamp-only changes preserving occurrences retain existing preparation/version gates. | P / `progression-corrections` | EVIDENCED |
| FR-046 | Reversal MAY repair false Ended to In progress or false started/ended to Not started only on true facts. It cannot reverse real play, cancel/interrupt a Match, change schedule or invalidate an Official Result. | P / `progression-corrections` | EVIDENCED |
| FR-047 | At most one submitted progression correction per Match MAY coexist with one pending report. It blocks UC18/new submission/reviewed-fact changes; draft alone does not block and permitted withdraw/return/reject remains possible. | P / `progression-corrections` | EVIDENCED |
| FR-048 | Approved reversal MUST atomically repair facts and return a pending initial report with linked reason/history, preserving content/draft events for revalidation. Resubmit through a successor; rejected/withdrawn reversal leaves facts/content unchanged. | P / `progression-corrections` | EVIDENCED |
| FR-049 | UC18/UC19 reconciliation MUST independently review proved historical schedule validity, erroneous later current amendment/no-play evidence, actual times and reason; unresolved validity or Postponed bypass remains rejected. | Q / `reconciliation` | EVIDENCED |
| FR-050 | Scheduling MUST perform approved reconciliation as a current-time recorded release of the erroneous future commitment, atomically with official effects. Preserve all revisions/decisions/identity without backdating/restoring old pointer silently. | Q / `reconciliation` | EVIDENCED |
| FR-051 | Exact authorizing report MUST remain reconciliation provenance after later corrections. New review uses the current schedule/official source without copying a stale former-current revision or counting old authorizing content. | Q / `reconciliation` | EVIDENCED |
| FR-052 | Source correction MUST identify/discover genuine affected reports/results with exact causes; it cannot automatically change official outcomes/statistics or resolve impact. | E / `eligibility-reviews` | EVIDENCED |
| FR-053 | Assigned Results Officer MUST prepare impact review; independent assigned Manager excluding every review preparer/editor decides. Source eligibility authority remains with its owner. | E / `eligibility-reviews` | EVIDENCED |
| FR-054 | True no impact MAY resolve only an evidenced current cause. UC19-required persists until valid correction/fresh assessment; unresolved/out-of-scope persists. Proposal return/reject/withdraw is not resolution; no waiver/forfeit/fictitious removal is allowed. | E / `eligibility-reviews` | EVIDENCED |
| FR-055 | Unresolved eligibility review MUST block new summary/reconfirmation/closure even without pending UC19, retaining official statistics and existing summary snapshot under review hold. | E / `eligibility-reviews` | EVIDENCED |
| FR-056 | No-impact hold removal MAY restore old summary eligibility only with all holds resolved, exact regulation/current-report/ranking-resolution/statistical basis unchanged and every other gate met. Changed references require successor/reconfirmation even with equal totals; unrelated reconfirmation cannot clear. | E / `eligibility-reviews` | EVIDENCED |
| FR-057 | Review freshness MUST be separate from statistical freshness; concurrent new causes invalidate readiness. Permitted master work can flag Closed-season impacts without reopening; seasonal resolution requires Open/reopening. | E / `eligibility-reviews` | EVIDENCED |
| FR-058 | Introduced capabilities MUST provide complete real sources; partial/unavailable cannot masquerade as empty/not introduced. UC20 introduction cannot fabricate later UC22 capabilities. | D / `dependencies` | EVIDENCED |
| FR-059 | Official Match A MUST NOT prohibit otherwise valid UC14 work on unstarted Match B. Started/ended/official target Matches and unavailable required evidence remain blocked. | D / `dependencies` | EVIDENCED |
| FR-060 | Workflows MUST show Vietnamese required-field/rule guidance, loading/empty/error/stale/pending/official distinctions, retained valid input and accessible confirmation/cancel/dirty-navigation behavior; cancellation preserves saved state. | B / `browser` | EVIDENCED |
| FR-061 | Important changes MUST retain searchable authorized actor/time/action/object/before-after/reason/source history; audit is protected against unauthorized edits/deletion and secret/restricted disclosure. | X/H / `security/history` | EVIDENCED |
| FR-062 | Historical season/club/player/Match/version relationships MUST resist destructive alteration; managed media/fallbacks remain supported without external-football dependency or automatic historical identity replacement. | X/H / `security/history` | EVIDENCED |
| FR-063 | Authorization/input validity/safe disclosure MUST apply to every access path; direct access, forged/unknown fields or unsafe content cannot bypass rules or reveal protected internals. | X/H / `security/history` | EVIDENCED |
| FR-064 | Confirmation/correction performance MUST follow D105 separate full-season campaigns, 20 concurrent authorized users, one-minute warm-up/ten-minute measurement, complete request-to-result timing and disclosed valid waves/setup/conflicts/errors; no PHASE 4 waiver applies. | L / `load` | EVIDENCED: complete groups; separate approved demo timing exception |
| FR-065 | Delivery MUST include reproducible domain/manual, security, real relational/transaction, concurrency/rollback/response-loss/recovery/browser/performance and applicable cross-phase regression evidence. No universal test-first mandate or lower source threshold is introduced. | X/H/L / `cross-cutting` | EVIDENCED for approved demo scope |
| FR-066 | Controlled fixtures MUST be isolated/reproducible with explicit seasonal settings/expected outputs; actual workflow acceptance cannot be replaced by preloaded terminal states or operational approval bypasses. | X/H/L / `cross-cutting` | EVIDENCED |

## Success criteria — expected versus retained actual

| Criterion | Expected | Actual evidence / assessment |
|---|---|---|
| SC-001 | All UC16–20/story flows and exceptions; unofficial work contributes zero. | R/C/O/S/P/Q/E/B/X; all seven story families have execution evidence. See exact scenario inventory below. |
| SC-002 | Exact manual N4/N6/N20, attribution, 380 Matches/600 profiles. | S plus T067 separate full-season HTTP oracle; final load oracle comparisons remain part of L. |
| SC-003 | Each group ≥285/300 correctly committed within 2 seconds on D105 host. | Original source timing criterion remains unmet; explicitly waived for the lecturer demo. Both complete groups and exact oracles are in L. |
| SC-004 | Every injected critical-effect failure rolls back all dependent state. | C/O/P/Q/E/X: pointer, freeze, projections, source/hold, report return, reconciliation, audit and receipt probes use independent readers. |
| SC-005 | Declared races reject stale authority/bases and prevent lost/duplicate effects. | C/P/Q/E/D/X: same/different Match, UC14, due activation, closure, permission/session/delegation/source/transfer/review families. |
| SC-006 | Lost response, exact-key one effect, changed key intent/current-access denial. | C/O/B/X; frozen request recovery with one history contribution and revoked access replay denial. |
| SC-007 | ≥10 denied requests and every editor/preparer exclusion. | X records 12 explicit 403 cases; C/O/P/E cover independent-decider exclusion and concealed objects. |
| SC-008 | Actual Chrome/Edge and all 3 viewports, reachable controls/input retention. | B; final passing scenario evidence and initial failed run retained separately. This is not human TD-01. |
| SC-009 | Two-season transfer/correction isolation with preserved history. | O/S/E/H; ≥10-season/3,800-Match acceptance stays with its later owning workflow. |
| SC-010 | Truthful source introduction/failure; official A permits valid B adjustment. | D/X and Q: complete-empty versus unavailable/installed-partial/startup failure, exact target gating. |
| SC-011 | Three dispositions, exact holds/readiness, equal-total new references. | E: multiple/no-summary causes, all-holds requirement, preserved unrelated reconfirmation, V1→V2 and independent review freshness. |
| SC-012 | Same-set restore/rebuild preserves exact current source and totals. | H/S: exact restored source/pointer/projection families, mismatch refusal and controlled rebuild oracle. |
| SC-013 | Reconciliation releases false future occupancy with preserved provenance/rollback. | Q/B/H: R1/R2/R3, new current-time release, later UC19 retains original authorizing report. |
| SC-014 | Applicable prior-Phase regressions; no weakened thresholds/capabilities. | X/D/H and PR #302 focused follow-up; root initial failures/retries and local-versus-hosted scopes remain distinct. |

## Story acceptance scenarios — exhaustive mapping

Expected behavior is copied from the approved scenario. The evidence keys resolve
to the actual tests/reports above; scenario coverage does not imply human acceptance.

| Scenario | Expected observable behavior | Evidence |
|---|---|---|
| US1/AC1 | **Given** a published unstarted Match, **When** a partial report is saved, **Then** valid input/milestone feedback is retained without implying actual progression or official statistics. | R/B/X |
| US1/AC2 | **Given** play already occurred, **When** start/end are explicitly recorded together, **Then** both transitions/history are consistent, end follows kickoff and no future actual instant is accepted. | R/B/X |
| US1/AC3 | **Given** transfer after kickoff, **When** report entry occurs later, **Then** club/eligibility/shirt use the registration valid at kickoff rather than today's club. | R/B/X |
| US1/AC4 | **Given** wrong-club players, missing/multiple goalkeepers or invalid events, **When** submission is attempted, **Then** it is blocked with corrective feedback and valid values retained. | R/B/X |
| US1/AC5 | **Given** an own goal and 45+2 event, **When** the report is reviewed, **Then** the opponent receives the goal and 45+2 sorts before minute 46. | R/B/X |
| US1/AC6 | **Given** a complete ended-Match report, **When** submitted, **Then** its exact content becomes immutable and remains unofficial. | R/B/X |
| US1/AC7 | **Given** Postponed state or closure while a form was open, **When** progression/submission is attempted, **Then** the applicable gate rejects without a bypass. | R/B/X |
| US2/AC1 | **Given** a valid ended-Match submission, **When** an independent authorized manager confirms, **Then** one official version and all statistical/history/review effects appear together. | C/X |
| US2/AC2 | **Given** a confirmer who prepared/edited the version, **When** confirmation is attempted, **Then** it is denied despite additional manager roles. | C/X |
| US2/AC3 | **Given** changed data/authority/regulations during review, **When** deciding, **Then** obsolete decisions are rejected and review must refresh. | C/X |
| US2/AC4 | **Given** failure in a required dependent effect, **When** confirmation fails, **Then** no partial official/statistical state remains. | C/X |
| US2/AC5 | **Given** competing confirmations or a lost successful response, **When** the intent is reconciled, **Then** the Match/contributions are counted once. | C/X |
| US2/AC6 | **Given** first official confirmation, **When** subsequent corrections/reopening occur, **Then** frozen points/ranking/Q/R remain on that original milestone, separately from kickoff catalogs. | C/X |
| US3/AC1 | **Given** an official result, **When** ordinary report editing is attempted, **Then** it cannot overwrite official content and must use the authorized correction path. | O/S/B |
| US3/AC2 | **Given** a valid correction, **When** submitted/returned/rejected/withdrawn, **Then** the prior current official outcome remains effective until approval. | O/S/B |
| US3/AC3 | **Given** another correction replaced the baseline, **When** submitting/approving the stale proposal, **Then** changed basis is reported without silent rebasing. | O/S/B |
| US3/AC4 | **Given** corrected kickoff crosses catalog/registration boundaries, **When** validated, **Then** all affected appearances/events/snapshots must be corrected validly without automatic remapping/deletion. | O/S/B |
| US3/AC5 | **Given** a delegated Results Officer, **When** preparing a permitted correction, **Then** exact current delegation is required and cannot grant approval. | O/S/B |
| US3/AC6 | **Given** affected ranking/summary bases, **When** correction succeeds, **Then** required review/reconfirmation effects commit with the result. | O/S/B |
| US4/AC1 | **Given** historical report versions, **When** recalculated, **Then** only each Match's current official version contributes. | S/H |
| US4/AC2 | **Given** equal in-season main criteria, **When** ranked, **Then** ranks are shared as 1,2,2,4 and club-code order is presentation only. | S/H |
| US4/AC3 | **Given** all fixtures official and a consequential tie, **When** calculating head-to-head, **Then** both criteria use the original tied group without recursion/extra sporting criteria. | S/H |
| US4/AC4 | **Given** an unresolved consequential tie, **When** read, **Then** affected finalization awaits the owning approved resolution; playoff records do not enter regular-season totals. | S/H |
| US4/AC5 | **Given** 0–0, **When** achievements update, **Then** both report-defined goalkeepers receive a clean sheet; zero personal goals create no scorer award. | S/H |
| US4/AC6 | **Given** restored projection/source mismatch, **When** requested as current, **Then** it is not presented as current pending controlled validation/rebuild. | S/H |
| US5/AC1 | **Given** a draft reversal, **When** other work continues, **Then** the draft alone creates no gate. | P/B/X |
| US5/AC2 | **Given** submitted pending reversal, **When** UC18/new submission/reviewed-fact mutation is attempted, **Then** it is blocked while allowed withdraw/return/reject remains possible. | P/B/X |
| US5/AC3 | **Given** proved false started/ended facts, **When** a distinct authorized manager approves, **Then** facts and pending-report return/history change together. | P/B/X |
| US5/AC4 | **Given** rejected/withdrawn reversal, **When** decided, **Then** recorded progression/report content is unchanged. | P/B/X |
| US5/AC5 | **Given** real play, Official Result, another pending reversal or Closed season, **When** misusing this path, **Then** it is rejected without cancellation/interruption or UC19 bypass. | P/B/X |
| US6/AC1 | **Given** earlier kickoff/different local date/contradictory later revision, **When** reviewing, **Then** reason/original-report basis and exact schedule history are required. | Q/B/H |
| US6/AC2 | **Given** proved valid historical play and erroneous R2, **When** independent UC18/UC19 approves, **Then** a current-time Scheduling release and official effects commit together without backdating/restoring R1 silently. | Q/B/H |
| US6/AC3 | **Given** combined failure, **When** rolled back, **Then** neither allocation release nor official effects survive alone. | Q/B/H |
| US6/AC4 | **Given** a later ordinary correction, **When** approved, **Then** review binds the current schedule while old reconciliation keeps its original authorizing report. | Q/B/H |
| US6/AC5 | **Given** unproved validity/identity, ordinary delay or Postponed bypass, **When** reconciliation is attempted, **Then** no exception or automatic release is invented. | Q/B/H |
| US7/AC1 | **Given** source correction affecting official appearances, **When** discovered, **Then** genuine causes remain traceable separately from proposals and old official results do not automatically change. | E/B/X |
| US7/AC2 | **Given** unresolved impact without pending UC19, **When** summary/reconfirmation/closure is attempted, **Then** it is blocked and the existing snapshot remains under review hold. | E/B/X |
| US7/AC3 | **Given** true no-impact evidence, **When** independently decided, **Then** only that cause resolves; other causes continue blocking. | E/B/X |
| US7/AC4 | **Given** UC19-required or excluded remedy, **When** decided, **Then** hold persists until valid correction/fresh assessment or remains an explicit operational exception without waiver/forfeit/fictitious removal. | E/B/X |
| US7/AC5 | **Given** returned/rejected/withdrawn review proposal, **When** processed, **Then** underlying impact is not resolved. | E/B/X |
| US7/AC6 | **Given** all holds resolved and exact summary basis/gates unchanged, **When** clearing the last hold, **Then** old confirmed-summary eligibility may restore without snapshot editing. | E/B/X |
| US7/AC7 | **Given** V1 replaced by V2 with equal totals, or another reconfirmation condition, **When** a hold clears, **Then** successor/reconfirmation remains required. | E/B/X |
| US7/AC8 | **Given** Closed season or concurrent new cause, **When** resolving/finalizing, **Then** reopening/current-basis gates apply and stale readiness cannot pass. | E/B/X |

43 acceptance scenarios are mapped: US1 7; US2 6; US3 6; US4 6; US5 5; US6 5;
US7 8. Edge cases are represented by these scenario families plus the declared
fault/race/source/security inventories in X and the verification design. L cannot
substitute fixture setup or successful-response-only accounting for valid updates.

## Edge cases — complete inventory

| Case | Expected behavior | Evidence |
|---|---|---|
| EC1 | At transfer T, old interval excludes T and new interval includes T; late entry cannot use current club. | R/O/S |
| EC2 | Corrected source may make an actual historical appearance invalid; never fabricate removal or an unapproved sporting remedy. | E |
| EC3 | Actual times cannot describe future occurrences; planned duration or advisory season dates cannot infer completion. | R/P |
| EC4 | Historical catalog withdrawal, corrected kickoff and same-version appearance/event references require complete revalidation. | R/O |
| EC5 | 45+2 precedes 46; positive added time is valid only at 45/90; identical-looking distinct events must not merge. | R/S |
| EC6 | Missing regulations/wrong-season references/partial or unavailable sources fail closed without borrowing another season or claiming empty. | D/X |
| EC7 | Pending report plus reversal are separate workflows; approval returns but never rewrites submitted content. | P/B |
| EC8 | Race families: same-Match confirmations/corrections, different Matches in one season, UC14/progression, transfer/source correction, activation/closure and permission revocation while waiting. | C/P/Q/E/X |
| EC9 | Lost success response preserves intent; no automatic write replay after session/authority/basis change. | C/O/B |
| EC10 | First-confirmation freeze and reconciliation provenance remain historical after replacement of the current official version. | C/Q/H |
| EC11 | Incomplete seasons exclude season-end head-to-head; playoff records exclude regular totals; zero achievement creates no recipient. | S |
| EC12 | Review freshness can change without statistical change; rejected/withdrawn proposals cannot clear causes. | E/D |

## Plan and constitution reconciliation

| Buildable plan obligation | Current implementation and evidence |
|---|---|
| Typed scoped immutable data / additive migrations | Results schema, typed causes/versions/holds and Scheduling reconciliation; foundation, migration recovery and X/H. No published migration is rewritten. |
| Caller-owned ordered transaction / receipts / current authority | `results-execution.ts`, `result-decisions.service.ts` and shared platform; C/O/P/Q/E/X fault and race evidence. |
| Complete full-season current-pointer calculation | Statistics-owned rebuild/query and pure standings/achievements; S and L final oracle. |
| Genuine source discovery and independent freshness | Registry coordination, `eligibility-reviews.service.ts`, `statistics-dependency-facts.ts`, lifecycle; E/D/X. |
| Reused approved UI / safe recovery / Vietnamese behavior | Results feature family, shared request/session owners, T002 approval and B; no new layout is introduced here. |
| Real PostgreSQL / browser / load / Linux restore / regression | X/B/H complete retained qualified evidence; L complete under the approved demo exception; explicit Team Leader acceptance remains required. |

Constitution I–V were checked against these obligations: approved English ownership
and source traceability; approved SDD/task/Issue scope; module ownership and pinned
stack; server authority/atomicity/private credentials; actual risk-based evidence.
The direct Team Leader demo exception is recorded in the owning D105 section and
ADR 0013; no underlying source threshold is silently rewritten. No other business
or architecture decision is changed.

## Actual campaign reconciliation

All latency values are milliseconds. Original-threshold outcomes remain failures;
the selected groups qualify only for the explicitly approved lecturer-demo scope.

| Group | Planned/launched/completed | ≤2 seconds | Median/p95/max ms | Helper/valid/oracle failures | Warm-up launched/correct | Final actor proofs |
|---|---|---|---|---|---|---|
| Confirmation | 300/300/300 | 60/300 | 4,243.50/9,343.65/12,812.00 | 0/0/0 | 60/60 | 20 |
| Correction — corrected warm-up | 300/300/300 | 66/300 | 4,005.00/9,260.25/12,059.00 | 0/0/0 | 60/60 | 20 |

The first correction attempt completed 300/300 correct measured writes but had
58 warm-up launches / 57 verified warm-up outcomes, one interrupted warm-up actor
and 60 helper/pacing failures. It is INCOMPLETE independently of the timing waiver.
The failed attempt is [retained](t068-correction.json); the corrected run uses a
fresh database/volume and is [reported separately](t068-correction-warmup-fixed.json).
The fix was tested RED→GREEN before its real rerun, without modifying application
transactions, authority, statistics or measured-window accounting. Confirmation's
legacy runner lacks the new completed-actor counter; its 40 completed iterations,
20 measured proofs and 60 correct warm-up outcomes independently establish 20
completed warm-up actors. This is recorded as derived evidence, not a fabricated
raw counter.

## Retained implementation checks and source identity

Root `format:check`, `lint`, `typecheck`, backend units (24 suites / 185 tests),
and root `build`/`verify:client` passed in this session. The source optimizations
were exploratory and fully reverted. The final backend/frontend/ops/schema/migration
diff is empty against the review base; historical PostgreSQL/browser/recovery
results retain their recorded scope and are not claimed as new reruns.
The early root source gates ran during the temporary query-reduction trial;
backend units and the final root build ran after its reversal. The later delivered
runner changes have their own focused formatting, callback and native/real k6 checks.
The delivered application is unchanged. The benchmark runner and its public tests
are the only changed executable files. Final focused formatting and 10/10 callback
tests pass; native k6 inspection and the corrected real campaign use this runner.

The [source identity manifest](t068-t069-source-identities.json) records current
source/test hashes and the baseline runner identity used by the earlier campaigns.
Raw per-wave intents/outcomes, exact configuration, safe actor assignments, resource
limits, environment, latency metrics and independent oracles are in the three
safe evidence files; private credentials and bulk transient samples
remain under ignored `.verification/t068-t069/` with protected fixture volumes.

## Standards

Independent Standards final recheck: **0 findings**. All 79 current source hashes,
the baseline runner identity and all nine raw artifact hashes match. Recomputed
latency distributions and counts agree with the evidence. Context ownership,
approval history, privacy and unchanged Phase acceptance status conform; no
code-smell finding was substantiated.

## Spec

Independent Spec final recheck: **0 actionable findings**. Warm-up uses 60 distinct
prepared Matches outside its clock; measured correction preserves fresh same-Match
baselines and independent partner preparation within the same 20 users. The new
completed-actor metric prevents interrupted warm-up from qualifying.

## Convergence

Inventory: 66 FRs, 14 SCs, 43 story acceptance scenarios, 12 explicit edge cases, six buildable Plan
obligations, all five Constitution principles and all 69 existing Tasks, including
checked Tasks. The current mapped modules and retained qualified evidence were
assessed; checkboxes alone were not treated as proof. The direct D105 exception
waives only demo timing/host parity; original HQ-02 remains an O13 operational gate.
No new buildable gap remains for the approved lecturer-demo scope. No duplicate
Convergence task or empty phase is appended. This is qualified demo convergence,
not an assertion that original operational HQ-02 passed.

Historical convergence on 2026-12-14 ran after implementation. `tasks.md` SHA-256 before
and after the read-only convergence assessment is identical:
`b8aa68f3dbd49d6dd9576ea088c7f09f36afbcf16e3b13d2100ddcef15f766d2`.
All 69 Task checkboxes are checked; no task or phase was appended or rewritten
by convergence. Before/after implement/converge extension hooks are absent.

## Final verification ledger

| Check | Actual outcome |
|---|---|
| Selected confirmation / corrected correction | 300/300 correct each; 60/60 warm-up decisions and 20 actors each; all windows/source proofs/oracles complete, zero helper/valid/oracle failures. |
| Original source HQ-02 | FAIL: 60/300 and 66/300 timely; raw status/exit 99 retained. Demo completion uses the explicit D105 exception. |
| First correction attempt | INCOMPLETE: 58 warm-up launches / 57 correct and one interrupted actor. Kept separately with its complete measured result and oracle. |
| Public callback/accounting tests | Final 10/10 PASS on pinned Node 24.14.0; distinct-target/pre-clock preparation and interrupted-actor acceptance were RED before the fix. |
| Native k6 / final source formatting | k6 1.6.1 inspect PASS; final root `pnpm format:check` PASS after the delivered runner/test changes. |
| Root checks / backend unit | This-session lint/typecheck/build/verify:client PASS; 24 suites / 185 backend units PASS. Chronological scope is stated above. |
| Source and privacy | 79 current source identities / nine raw hashes match; application/schema/migrations unchanged; no credential, CSRF, session-cookie or token fields in safe artifacts. |
| Independent review / convergence | Standards 0 / Spec 0; qualified demo convergence has zero new buildable gaps; tasks byte-identical during convergence. |
| Environment cleanup | All temporary campaign application/proxy/database containers stopped, data retained; the previously running foundation container restored and demo containers left running. WSL remains at the user-approved 8-GiB setting. |

An initial sandboxed build was refused with `EPERM` before compilation; its authorized
pinned retry passed. The first supplemental oracle used plain HTTP and was rejected
with 400; switching to the existing trusted HTTPS profile passed without a TLS bypass.
These infrastructure/control outcomes are not silently relabelled successful runs.
The initial callback tests exposed the two warm-up defects; the final ten-case run
passes with the complete real rerun separately recorded.

## Retained limits and accepted scope

Operational inputs O01/O02/O03/O05/O08/O09/O11/O12/O13/O14 and their owning Phase
scopes remain in [open-decisions](../../../context/open-decisions.md). Fixture
3/1/0/Q4/R3/calendar values are test settings, not operational approval. Protected
credential handoff, deployment/domain/proxy/off-host/full elapsed-timer drills stay
with their owners. The five-human TD-01 observation remains open; automated trials
invent no participants. ≥10-season/3,800-Match historical lookup and HQ-04 ≤5-second
report evidence retain their later owning boundaries.

UC22 generation/finalization, playoff-resolution authoring, PHASE 6 full lookup,
PHASE 7 reporting/XLSX and later deployment/integration remain deferred. Readiness
adapter tests and summary-consumer fixtures do not install those workflows.
Live Score/external football APIs and unapproved sporting remedies stay excluded.

T068/T069 Issues #278/#279 were read back OPEN before the authorized closure
operation. Their criteria are fully mapped to published evidence and the actual
human acceptance above. **Tracker synchronization: VERIFIED** — #278/#279 are CLOSED/COMPLETED, 2/2 criteria
checked, `completed` added, `ready-for-agent` removed, one pinned comment each and
all unrelated metadata/dependencies preserved. All 69 PHASE 5 Task Issues are closed.
These outcomes were freshly read from GitHub, not inferred from document edits. The [publication report](t068-t069-publication.md) owns the
current observed tracker result and preserved dependency/metadata checks.

Both selected groups satisfy complete/correct workload checks under the direct
demo exception. The Team Leader has explicitly accepted this concrete package;
**PHASE 5 is `COMPLETED` for the lecturer demo**. Original operational HQ-02 and
the stated human/operational/later-Phase gates remain open. These acceptance and
tracker synchronization edits are local until separately committed and pushed.
