# ADR 0014 - Shared ranks and individual awards

Current package approval: [Q98 approved v2](../../context/README.md#q98---whole-package-approval). Earlier pending/open statements below are historical interview evidence; current rules remain in their linked owners.

This ADR records decisions and rationale; authoritative current rules are owned by [D066](../../context/use-cases/publication.md#d066---shared-standings-ranks-and-shared-individual-awards). Historical open-point notes do not reopen subsequently confirmed policy.

**Status:** accepted. **Approver:** Team Leader. **Date:** 2026-10-25 (Asia/Bangkok). **Interview:** grouped Q66, option A; Context decision [D066](../../context/use-cases/publication.md#d066---shared-standings-ranks-and-shared-individual-awards).

During a season, clubs equal on all applicable main ranking criteria share competition ranks (1, 2, 2, 4). Stable club-code order within a tie is presentation only. Do not use head-to-head criteria reserved for season-end resolution during the season. At season end, flag unresolved ties affecting championship, qualification or relegation for the source's additional-criteria/playoff process; names/codes do not decide sporting outcomes.

Retain source shared top-scorer awards without extra assists/appearances/minutes criteria. Goalkeepers with the equal highest clean-sheet total share the Golden Glove. Require at least one valid personal goal or one clean sheet, respectively, to identify award recipients; otherwise show no recipient yet rather than awarding every zero total. Official-result corrections update ties/leaders; final awards go through season summary.

Using fewer goalkeeper appearances to break Golden Glove ties was considered, with otherwise identical club/top-scorer policy. The Team Leader chose transparent equal-achievement treatment without unsupported extra criteria, accepting shared awards and nonunique in-season ranks. Head-to-head/multi-club calculation was subsequently settled by D070 below. Qualification/relegation parameter design is subsequently confirmed by D072 below; concrete seasonal values and technical contracts remain open; D073 below settles summary confirmation/reconfirmation; D071 below settles playoff-based resolution recording.

See [Context v2 D066](../../context/use-cases/publication.md#d066---shared-standings-ranks-and-shared-individual-awards).

### D066 english evidence

Current policy owner: [D066](../../context/use-cases/publication.md#d066---shared-standings-ranks-and-shared-individual-awards). Historical interview metadata follows; earlier open-point notes are evidence of that interview round, not the current unresolved-work register.

- **Status:** CONFIRMED by Team Leader on 2026-10-25 (Asia/Bangkok).

- **Confirmation evidence:** In response to grouped Q66, the Team Leader selected option A: “Tôi chọn A.” (“I choose A.”).

- **Source:** O05/O06/O12; QĐ5.3-QĐ5.5/QĐ5.7, BM5.1-BM5.3; [D045](../../context/use-cases/registration.md#d045---freeze-points-and-ranking-priority-after-the-first-official-result)/[D064](../../context/use-cases/results.md#d064---kickoff-based-appearance-eligibility-and-report-defined-goalkeepers).

- **Alternatives/basis:** Shared Golden Glove versus fewer appearances as an additional tiebreaker, then a shared award if still tied. Both retained the proposed club-ranking/top-scorer policies. The Team Leader chose transparent equal-achievement treatment without extra unsupported criteria, accepting multiple Golden Glove recipients and nonunique in-season ranks.

- **Record:** [ADR 0014](0014-shared-ranks-and-individual-awards.md); [glossary](../../context/GLOSSARY.md#authority-and-information-scope).

- **Affected Phases:** PHASE 5 standings/statistics, PHASE 6 public lookup, PHASE 7 reports/summary and PHASE 10 tie/award verification. No Phase status changes.

- **Still open:** Concrete seasonal Q/R values and technical contracts. D074 in ADR 0010 settles season closure/reopening. D073 below settles summary confirmation/reconfirmation. D072 below settles qualification/relegation parameter design. D071 below settles playoff-based resolution recording. D070 below settles the head-to-head/multi-club calculation. [D066](../../context/use-cases/publication.md#d066---shared-standings-ranks-and-shared-individual-awards) does not settle those remaining season-end choices.

## Q70 - Fixed-group season-end head-to-head

**Status:** accepted. **Decision:** D070. The Team Leader selected Q70 option A ("Tôi chọn A."), confirming the fixed-group algorithm and common package. The authoritative rule is [D070](../../context/use-cases/publication.md#d070---fixed-group-season-end-head-to-head-calculation).

Choose head-to-head points followed by head-to-head away goals computed over the original tied group, rather than recursively recomputing criteria for subgroups after some clubs separate. The source specifies the criterion sequence but not the multi-club algorithm. Fixed groups simplify explanation and SE104 testing, accepting that matches against already-separated group members still affect comparisons of clubs remaining tied. Apply only for consequential season-end ties after all scheduled fixtures have Official Results; retain D066 shared ranks during the season. No extra sporting tiebreakers are selected, and unresolved stakes block finalization pending the playoff-based resolution subsequently decided in D071. D072 subsequently settles qualification/relegation parameter design; summary lifecycle is subsequently settled by D073.

## Q71 - Playoff-based ranking-resolution records

**Status:** accepted. **Decision:** D071. The Team Leader selected Q71 option A ("Tôi chọn A."), approving the full proposed package. The current owner is [D071](../../context/use-cases/publication.md#d071---approved-playoff-based-ranking-resolutions-within-uc22).

Record evidenced real-playoff ranking outcomes within UC22 instead of implementing detailed playoff fixtures, appearances and match events as a separate match type. This satisfies the source's necessary ranking-resolution step with a smaller SE104 scope, accepting that playoff match detail is not available like regular-season match detail. Independent Season Manager approval is mandatory and nondelegable; only approved outcomes apply, without altering regular-season points/goals/player aggregates. Submitted versions and corrections preserve history, and changed official-result bases require review and block affected finalization. No new UC, arbitrary manual standings editing, file-upload requirement or whole-v2 approval is introduced.

## Q72 - Seasonal qualification and relegation counts

**Status:** accepted. **Decision:** D072. The Team Leader selected Q72 option A ("Tôi chọn A."), approving the full proposed package. Current policy is owned by [D072](../../context/use-cases/registration.md#d072---seasonal-qualification-and-relegation-counts).

Choose a single generic top-Q qualification group and bottom-R relegation group rather than multiple named competition/rank-band groups. This keeps first-version configuration and consequential-tie detection simple, accepting no modeling of external cup/licensing/destination-competition rules. Q is explicit, including zero; the interview example Q = 4 is not a selected seasonal value. R defaults to three for twenty clubs; other supported club counts require explicit R. UC06 approves the parameters and freezes them at the first Official Result, explicitly extending the D045 milestone. This records approved configuration design, not concrete season setup; D073 subsequently settles season-summary lifecycle.

## Q73 - Versioned season-summary confirmation

**Status:** accepted. **Decision:** D073. The Team Leader selected Q73 option A ("Tôi chọn A."), approving the full common package. Current policy is owned by [D073](../../context/use-cases/publication.md#d073---versioned-season-summary-confirmation-and-reconfirmation).

Choose independent preparation/confirmation by two authorized Season Managers instead of one manager self-confirming; confirmation/reconfirmation is nondelegable. This adds a review step and staffing requirement for final season conclusions. One versioned case preserves immutable confirmed snapshots, official source bases and shared podium ranks rather than overwriting history or forcing distinct podium names. Full official-result/ranking readiness and no pending correction proposals are required at confirmation. Source changes mark the existing summary outdated/Needs reconfirmation and require a newly aggregated confirmed version, while pending proposals alone do not replace a still-valid summary. Summary confirmation does not itself close the season or remove UC19 correction capability; closure/reopening is governed separately by [D074](../../context/use-cases/registration.md#d074---independently-approved-season-closure-and-reopening).

## Q132 - BM5.2 scorer rows across clubs

**Accepted · D122 · 2026-12-27.** The Team Leader selected
[Q132-A](../../context/README.md#q132---bm52-scorer-rows-across-clubs)
in the preparation interview. The [UC22 rule](../../context/use-cases/publication.md#d122---bm52-scorer-rows-across-clubs)
defines the preview and workbook contract.

**Problem and drivers.** BM5.2 has one Team name and one Registration category
column. QĐ5.4 orders scorers by seasonal achievement. D035/D059/D064/D083
preserve historical attribution. A transfer can produce multiple scoring clubs
for the same player without changing the player's identity.

**Options.** A keeps one scorer row with aligned historical club and category
values. B splits contributions into club rows, which can place a four-goal
scorer above a five-goal scorer split 2 + 3. C lists only the latest club,
which loses earlier attribution and can even name a club with no goals.

**Consequences.** A preserves the award comparison, form columns and complete
season total. It requires the PHASE 7 read contract to retain the association
between each scoring club and its historical registration in both renderings.
Reuse PHASE 5 totals and official appearances. PHASE 6 lookup descriptors
remain scoped to lookup. No new statistics formula or master-data fallback.
Verify transfers, subsequent non-scoring clubs and UC19 changes against both
outputs. The category vocabulary was expressly left for further discussion.

## Q133 - BM5.2 historical U21 category

**Accepted · D123 · 2026-12-28.** The Team Leader explicitly selected
[Q133-A](../../context/README.md#q133---bm52-historical-u21-category).
[UC22](../../context/use-cases/publication.md#d123---bm52-historical-u21-category)
owns the field mapping and failure behavior.

**Context and drivers.** BM5.2 p.10 provides a single Registration category
field. QĐ1.2–1.4 and D054 distinguish U21 status from homegrown assessment.
A valid U21 registration can lack a homegrown assessment. D121 governs public
lookup only. D122 requires historical attribution for each scoring club.

**Decision and alternatives.** A uses the recorded U21 finding alone. B would
combine both findings and disclose additional assessment status in the workbook.
C would collapse them into quota groups and introduce a precedence rule.
A preserves the form, keeps historical meaning stable and avoids both costs.

**Consequences and verification.** PHASE 7 must resolve the exact PHASE 3
registration version referenced by the PHASE 5 official appearance. The
aggregate player total alone cannot supply this field. Missing required U21
data prevents official export. Test both boolean values, an unassessed U21
player, transfers, later cutoff changes and UC19 replacement in both outputs.
No change to registration eligibility, PHASE 6 disclosure or scoring formulas.

## Q134 - BM5.2 empty exports

**Accepted · D124 · 2026-12-28.** The Team Leader explicitly selected
[Q134-A](../../context/README.md#q134---bm52-empty-exports).
[UC22](../../context/use-cases/publication.md#d124---bm52-empty-exports)
owns the preview and export rule.

**Problem and drivers.** An empty scorer list alone cannot distinguish a
season without Official Results from one with confirmed goalless draws or
only own goals. QĐ5.1/5.4/5.6, D066 and D122 require accurate reporting
without fabricated achievements. D091's empty input restriction concerns
master imports. PHASE 6 public reads confer no UC22 export permission.

**Decision and alternatives.** A requires at least one current Official Result
and valid sources to issue BM5.2, even when no player scored. B would allow
issuance before any confirmed match, making the two states indistinguishable
in the form. C would require a scorer, preventing a truthful report after
valid matches with no individual goals.

**Consequences.** PHASE 7 must inspect PHASE 5 official references and
source integrity independently of the number of positive scorers. Use the
same reporting basis for both checks. Verify the first confirmation, a
0–0 draw, own goals only, UC19 removing the final personal goal and a
failed source read. Inspect actual workbook headers and row counts.
No changes to awards, public lookup, BM5.1, BM5.3 or PHASE 9 import rules.

## Q135 - Initial BM5.1 standings

**Accepted · D125 · 2026-12-28.** The Team Leader explicitly selected
[Q135-A](../../context/README.md#q135---initial-bm51-standings).
[UC22](../../context/use-cases/publication.md#d125---initial-bm51-standings)
owns the preview and first-result download rule.

**Context and drivers.** Under QĐ5.1, D066 and D083 the common engine can
show every approved club before any match is official. PHASE 6 FR-061/062
already distinguish verified zero statistics from source failure. D124 sets
the first-result threshold for BM5.2 only. BM5.1 has actual club rows even
before the first result, so its download policy required separate approval.

**Choice.** A allows the initial preview and requires at least one current
Official Result for XLSX. B would support preseason workbook distribution
but could imply that competition results already exist. C would block both
outputs and hide standings that managers can already inspect publicly.

**Consequences.** A preserves a common interpretation and aligns the two
download thresholds at the cost of preseason file availability. PHASE 7
can reuse PHASE 5 official references and rows. Check authorization, source
integrity and the first result separately. Verify drafts, pending results,
a confirmed draw, unplayed clubs and direct download denial. Public reads
remain unchanged. The decision leaves unresolved playoff exports open.

## Q136 - BM5.1 pending playoff disclosure

**Accepted · D126 · 2026-12-28.** The Team Leader explicitly selected
[Q136-A](../../context/README.md#q136---bm51-pending-playoff-disclosure).
[UC22](../../context/use-cases/publication.md#d126---bm51-pending-playoff-disclosure)
owns the current rule.

**Problem and drivers.** Under QĐ5.1/5.3, D066 and D070, all matches may be
official while a consequential tie remains. D071 withholds the affected
conclusion until an applicable decision is approved. BM5.1 has no status
column and the workbook can circulate separately from the preview.

**Choice.** A permits the current standings with a visible notice in both
outputs. B would withhold the entire workbook even when only two positions
are unsettled. C would warn only in the UI, leaving recipients of the file
unable to distinguish an ordinary shared rank from a pending playoff.

**Consequences.** Organizers can use the standings while awaiting a decision.
PHASE 7 must carry all affected positions, clubs and stakes from the common
PHASE 5 interpretation through both renderings. Preserve original fields,
regular statistics and D073 confirmation gates. Verify multiple groups,
ordinary shared ranks, pending approval, independent resolution of one group,
and renewed disclosure after a D071 review marker. Check the downloaded
workbook independently of the UI. The threshold for that marker is a
separate question.

## Q137 - Sporting basis of approved ranking resolutions

**Accepted · D127 · 2026-12-28.** The Team Leader selected
[Q137-A](../../context/README.md#q137---sporting-basis-of-approved-ranking-resolutions)
including all ten [UC22 rules](../../context/use-cases/publication.md#d127---sporting-basis-of-approved-ranking-resolutions).

**Context and drivers.** D071 suspends an order when its basis changes.
UC19 replaces an official version and advances the statistics revision even
when only the scorer changes. D073/D112 require exact source identity for
summary validity. Applying that same test to every playoff could suspend
an unrelated title decision. QĐ5.3/5.6 require correct ranks and traceable
corrections. D070 uses the full original group throughout both comparisons.

**Alternatives.** A rechecks every applied order against its full sporting
basis and suspends only affected orders. B suspends all orders on every
revision, simplifying detection but imposing unrelated reviews. C compares
only remaining clubs and positions, overlooking changed original groups,
mutual scores or ranking inputs. A preserves independent decisions while
detecting changes that a comparison of final ranks alone would miss.

**Consequences.** PHASE 7 needs reproducible comparison evidence alongside
immutable versions. PHASE 5 must include the comparison in the UC19
transaction using the shared engine. This increases work under the season
lock and requires HQ-02 regression checks. Public reads and BM5.1 must
reflect only applicable orders. Summary reconfirmation remains independent.
Storage and comparison mechanics belong to Plan.

**Verification.** Check scorer-only replacement, unrelated score changes,
changes within the original group, two simultaneous groups with only one
affected, disappearance of a tie, immutable history and rollback on failure
after the first comparison. Verify the old and new references even when
an order stays effective. Disposition of a suspended case remains separate.

## Q138 - Ranking resolution no longer required

**Accepted · D128 · 2026-12-28.** The Team Leader explicitly selected
[Q138-A](../../context/README.md#q138---ranking-resolution-no-longer-required).
[UC22](../../context/use-cases/publication.md#d128---ranking-resolution-no-longer-required)
owns the workflow, authority, evidence and final checks.

**Problem and drivers.** After UC19 removes a consequential tie, D127
suspends the prior order. D071 blocks summary confirmation until review is
resolved, yet D070 leaves no eligible group for a replacement playoff.
QĐ5.3/5.5/5.6 require correct standings, a path to finalization and history.

**Decision and alternatives.** A requires two assigned Season Managers to
prepare and independently approve a No longer required disposition on the
existing case. B would let UC19 automatically release a UC22 review block.
C would permit a single manager to release it. Both reduce delay but lose
independent scrutiny of the disposition of a previously approved order.
A retains separation of duties without creating a fictional playoff.

**Consequences.** PHASE 7 needs a distinct versioned proposal and review
history. Two eligible managers must be available. PHASE 5 supplies current
facts and PHASE 2 closure still requires a valid confirmed summary. Standings
reflect current sources during review. The disposition changes no sporting
values. Preserve D073/D074 and D110–D112 gates.

**Verification.** Test unauthorized, delegated and editor approvals, return,
withdrawal, stale basis, recurrence before and after approval, concurrent UC19,
failed atomic release, unrelated holds and preserved historical decisions.
Verify only the corresponding block clears and the old summary remains outdated.

## Q139 - Reuse of playoff evidence

**Accepted · D129 · 2026-12-28.** The Team Leader explicitly selected
[Q139-A](../../context/README.md#q139---reuse-of-playoff-evidence).
[UC22](../../context/use-cases/publication.md#d129---reuse-of-playoff-evidence)
owns the eligibility, evidence, approval and effect rules.

**Context and drivers.** A UC19 correction can change the D070 original
group while leaving the same clubs competing for the same positions and
stakes. D127 suspends the prior order. D128 cannot release the block while
that tie persists. QĐ5.3/5.6 and D071 require an evidenced, traceable outcome.

**Decision and alternatives.** A permits an independently reviewed successor
to rely on still-applicable real playoff evidence. B would require an extra
external reconfirmation document. C would require a new playoff result even
when the original evidence fully covers the current contest. Both introduce
external obligations without an established source requirement. D would
automatically restore the old order, bypassing scrutiny of the changed basis.

**Consequences.** Organizers can retain the value of a real event but must
justify continued applicability. PHASE 7 preserves evidence links, comparison
history and independent approval in the same case. PHASE 5 calculations
remain authoritative. No regular-season event or playoff scheduling is added.
Keep standings notices and the summary block until valid approval.

**Verification.** Exercise a changed original group with the same final pair,
changed participants, positions or stakes, partial group reuse, revoked
evidence, incompatible order, self-approval and a concurrent UC19. Confirm
that only the approved successor applies and no other block is cleared.

## Q140 - Ranking-resolution case identity

**Accepted · D130 · 2026-12-28.** The Team Leader explicitly selected
[Q140-A](../../context/README.md#q140---ranking-resolution-case-identity).
[UC22](../../context/use-cases/publication.md#d130---ranking-resolution-case-identity)
owns case identity, transitions, traceability and readiness.

**Context and drivers.** UC19 can change the clubs, positions or stakes
remaining after D070. D127 suspends the affected order and D129 precludes
evidence reuse across different scopes. D128 needs an exact meaning for
the corresponding tie. QĐ5.3/5.5/5.6 require correct outcomes, history and
protection against premature finalization.

**Decision and alternatives.** A separates new playoff scopes from old cases
and retains independent disposition for each suspended case. B would change
scope through a version in one case, obscuring who was covered and leaving
no clear continuation when groups split or merge. C would close old cases
on approval of a new one, bypassing D128 scrutiny and risking release of
unrelated blocks. A preserves the distinct meaning of each approval.

**Consequences.** Separate workflows can proceed in either order but may
require more approvals. PHASE 5 recalculation must expose current obligations
to PHASE 7 before any proposal exists. UC22 must trace replacements, splits
and mergers and prevent concurrent duplicate active cases. PHASE 2 closure
still requires valid summary readiness. Physical links, constraints and
transaction mechanics belong to Plan.

**Verification.** Exercise changed membership, positions and stakes, display
reordering, no Draft yet, both approval orders, splits, mergers, duplicate
creation, stale sources and recurrence. Verify D126 notices independently
of outstanding D128 reviews and retain every other D073/D074 gate.

## Q141 - Season summary Draft readiness

**Accepted · D131 · 2026-12-28.** The Team Leader explicitly selected
[Q141-A](../../context/README.md#q141---season-summary-draft-readiness).
[UC22](../../context/use-cases/publication.md#d131---season-summary-draft-readiness)
owns the ten creation gates, read contract and milestone checks.

**Context and drivers.** QĐ5.5 and D073 govern confirmation. D095 permits
nullable Draft payloads across workflows. Neither sets the earliest point
to persist BM5.3. UC22 must explain missing conditions, preserve exact sources
and avoid premature conclusions. All summary outcomes are server-derived.

**Decision and alternatives.** A permits readiness inspection throughout the
season and persists a Draft only once all summary conditions are met. B would
allow creation after the final Official Result despite unresolved rankings,
corrections or eligibility reviews. C would allow creation throughout play.
Both permit advance preparation but create incomplete or rapidly outdated
snapshots with little manual preparation to preserve.

**Consequences.** Managers lose early saved summaries but can diagnose
blockers without creating records. PHASE 7 needs fresh PHASE 4 schedule
and PHASE 5 result, projection and review facts at each applicable milestone.
D110 and D130 prevent gaps when proposals or cases do not yet exist.
PHASE 2 closure-only checks stay separate. Drafts can still become stale
after creation. This decision does not set the concurrent Draft limit.

**Verification.** Exercise repeated reads, 379/380, all results with outstanding
reviews, valid absent awards, skipped ranks, R=0, pending confirmation,
UC19 races, Closed writes and creation before playing intervals end.
Verify exact snapshots, no aggregate override and fresh subsequent checks.

## Q142 - Single active summary version and preparer

**Accepted · D132 · 2026-12-28.** The Team Leader explicitly selected
[Q142-A](../../context/README.md#q142---single-active-summary-version-and-preparer).
[UC22](../../context/use-cases/publication.md#d132---single-active-summary-version-and-preparer)
owns the complete rule.

**Context and drivers.** D073 limits pending confirmations and D131 gates
creation. Neither alone prevents two managers creating parallel Drafts.
D005/D095 exclude every preparer and editor from confirmation. If both
managers in a two-manager season edit the same version, neither can confirm.
BM5.3 outcomes are derived from the same official facts.

**Decision and alternatives.** A allows one Draft or pending version per
season with a single preparer. B would permit co-editing at the cost of
potentially exhausting independent confirmers. C would permit parallel
Drafts, requiring reconciliation of competing snapshots and stale versions.
A keeps responsibility clear while allowing other managers to inspect the
Draft without forfeiting their eligibility to confirm.

**Consequences.** PHASE 7 must coordinate creation with PHASE 1 authority,
D084 concurrency controls and D131 source checks. Preserve the current
confirmation and all version history. A preparer's absence or loss of
authority requires controlled recovery. This decision grants no takeover
right. Physical uniqueness and retry mechanics belong to Plan.

**Verification.** Race the first creation and successor creation, replay
creation, attempt cross-season access, edit or submit as a viewer, revoke
the preparer, and try self-confirmation. Verify independent confirmation by
a qualified viewer, no extra version number and isolation between seasons.

## Q143 - Controlled summary Draft withdrawal

**Accepted · D133 · 2026-12-28.** The Team Leader explicitly selected
[Q143-A](../../context/README.md#q143---controlled-summary-draft-withdrawal).
[UC22](../../context/use-cases/publication.md#d133---controlled-summary-draft-withdrawal)
owns the authority, evidence, transaction and replacement rules.

**Problem and drivers.** D132 reserves the sole active Draft for its preparer.
Absence or revocation can prevent all further preparation. A Draft has no
confirmed effect. D073, D074, D094 and D131 require preserved history,
seasonal authority and fresh evidence for a replacement.

**Decision and alternatives.** A allows any currently assigned Season Manager
to withdraw an unsubmitted Draft with explicit confirmation, reason and audit.
B requires the preparer to lose authority first, leaving ordinary absences
unresolved. C requires another approval and can deadlock a two-manager season.
D expires Drafts on a timer without a business deadline and could interrupt
legitimate work. A permits prompt recovery without changing account access.

**Consequences.** Another manager could interrupt active preparation.
Showing the affected Draft and preparer, checking the revision and preserving
attribution make intervention deliberate and traceable. No new role, job
or approval workflow is needed. PHASE 1 authority checks and PHASE 2
season/history protections still apply. PHASE 7 separates withdrawal from
new creation so a pending UC19 cannot trap an obsolete Draft.

**Verification.** Test both actors, absent but authorized preparer, revocation,
missing reason, Closed season, concurrent submit or withdrawal, failed audit,
stale sources, pending corrections and independent confirmation of a successor.
Check that the previous valid confirmation and original Draft evidence survive.

## Q144 - Stale summary Drafts

**Accepted · D134 · 2026-12-28.** The Team Leader explicitly selected
[Q144-A](../../context/README.md#q144---stale-summary-drafts).
[UC22](../../context/use-cases/publication.md#d134---stale-summary-drafts)
owns the comparison, replacement and resumption rules.

**Context and drivers.** D131 captures an official basis when a Draft is
created. A UC19 correction can change the authoritative version even with
identical totals. A proposal or D110 review can instead block submission
without changing the underlying facts. QĐ5.6 requires traceable corrections.

**Decision and alternatives.** A preserves the original snapshot, requires
withdrawal and a fresh version after a basis change, and allows resumption
after temporary holds with the exact basis intact. B would refresh the same
version on request, requiring additional snapshot history within a Draft.
C would automatically replace the preparer's reviewed content during an
upstream correction. A keeps one evidentiary basis per version at the cost
of extra versions and explicit preparation after actual changes.

**Consequences.** PHASE 7 must distinguish PHASE 5 official references and
statistics revisions from review freshness and failed reads. D132 prevents
parallel replacement. D133 permits withdrawal before readiness returns.
No automatic replacement or new confirmation authority follows.

**Verification.** Test same-score report replacement, a new ranking version
with unchanged order, rejected UC19, multiple holds, verified no impact,
read failure and a concurrent correction at submission. Check that each
snapshot remains intact and a successor uses current sources.

## Q145 - Season summary viewing and XLSX export

**Accepted · D135 · 2026-12-28.** The Team Leader explicitly selected
[Q145-A](../../context/README.md#q145---season-summary-viewing-and-xlsx-export)
including all ten proposed rules. [UC22](../../context/use-cases/publication.md#d135---season-summary-viewing-and-xlsx-export)
owns the version matrix and restoration conditions.

**Context and drivers.** Under QĐ5.5/5.6 and D073, managers can inspect
several versions while only one confirmation represents current outcomes.
A downloaded BM5.3 can circulate independently of the application. Preserve
the D078 form, D074 Closed-season access and D110/D112 review safeguards.

**Decision and alternatives.** A restricts XLSX to the immutable snapshot of
the current valid confirmation. B would export earlier confirmed versions
with warnings, simplifying offline comparison but risking use of obsolete
results. C would also export unconfirmed work, increasing the risk that
pending outcomes circulate as final. A preserves internal history while
limiting offline access to the current official version.

**Consequences.** PHASE 7 must distinguish export eligibility from readiness
to prepare another summary. Check current PHASE 5 source and review facts
independently of pending proposals. PHASE 2 closure preserves valid downloads.
Retain version-specific internal access and reject historical download requests.

**Verification.** Compare workbook values to the confirmed snapshot. Exercise
an unconfirmed successor, pending UC19 alone, a hold without UC19, verified
no impact, equal totals after source replacement, supersession, direct access
to a prior version, Closed seasons and unavailable verification.

## Q146 - Competition report dates

**Accepted · D136 · 2026-12-28.** The Team Leader explicitly selected
[Q146-A](../../context/README.md#q146---competition-report-dates).
[UC22](../../context/use-cases/publication.md#d136---competition-report-dates)
owns the event-to-date mapping for the three forms.

**Context and drivers.** BM5.1–BM5.3 pp.9–10 name the fields. QĐ5.1
requires current results for standings and scorers. D024 and TT-04 govern
time and date preservation. D073/D131/D135 require the confirmed summary
to reproduce the prepared version. The PHASE 2 submitted-content guard
protects report_date after submission.

**Decision and alternatives.** A dates current reports at preview aggregation
and each summary at Draft creation. B uses download and confirmation dates,
risking a preview mismatch and a post-submission change. C dates every file
at download, making repeated copies of a confirmed summary inconsistent.
D allows manual dates, introducing unsupported backdating and historical
reconstruction. A retains the date seen during review without changing
submitted content.

**Consequences.** BM5.1/BM5.2 require another preview after local midnight
even when PHASE 5 statistics are unchanged. BM5.3 may predate confirmation.
Keep the approval instant in audit history and reuse the existing PHASE 2
calendar-date field. No new reporting field or historical engine is needed.

**Verification.** Exercise clients in other zones, a preview and request
straddling Vietnam midnight, later submission and confirmation, repeated
downloads, reopening, and a successor created on another day. Compare
calendar values in preview and workbook.

## Q148 - PHASE 7 final shared understanding

**Approved 2026-12-28.** The Team Leader selected [Q148-A](../../context/README.md#q148---phase-7-final-shared-understanding).
Original approval statement preserved verbatim for traceability:

> Tôi chọn Q148-A. Tôi xác nhận toàn bộ shared understanding và phê duyệt PHASE 7 đạt READY_FOR_SPECIFICATION.

**Decision.** PHASE 7 is READY_FOR_SPECIFICATION. UC22 covers BM5.1–BM5.3,
ranking resolution and revalidation, independent summary confirmation,
the separate season closure gate and [D137 export consistency](0018-xlsx-create-only-data-exchange.md#q147---preview-consistency-and-xlsx-release).
The approval preserves D122–D137 and inherited rules without adding a new domain rule.

**Rationale and consequences.** The alternative was to reopen unresolved
requirements. All three [independent reviews](../../context/phase-7-readiness.md#16-final-independent-review)
confirmed the corrections. No actionable Specification finding remains.
Later design choices, source access, quality thresholds and acceptance evidence
remain as recorded. This approval closes preparation only. It grants no authority
to run Spec Kit, implement, publish or accept software.
