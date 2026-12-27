# Lookup, reports, and news: UC21-UC25

[Entry point](../README.md) · [Business/BM/QĐ](../business.md) · [Quality](../quality.md) · [Open decisions](../open-decisions.md)

Current UC flows retain source codes/pages and incorporate explicitly approved refinements. The authoritative rules for this domain are linked below; approval/source/rationale evidence is in English ADRs. These are Context documents, not generated feature Specifications. Analysis figures are not approved API/schema designs. See [sources](../sources.md).

## UC21

Current rules: [D032](publication.md#d032---public-information-boundary-including-player-dates-of-birth), [D033](publication.md#d033---internal-viewing-follows-business-responsibility).

**Look up match information**

Source: §2.4.1.21, pp.123-126 (description, specification table, and analysis figures). See [PDF cross-check guidance](../sources.md#pdf).

**Business context:** Allows users to search match information by season, round, or club, including the pairing, time, stadium, and corresponding result. Information follows access rights; a score becomes public only after official confirmation.

**Description:**

Look up matches by season, round, or club; publish the score only after result confirmation.

**Actors:**

Public Viewer; Results Officer; Organizing Committee / Season Manager.

**Preconditions:**

The system has match data for the requested season.

**Postconditions:**

Display data matching search conditions without modifying business data.

**Main flow:**

1. The user opens match-information lookup.
2. The system requests a season or filter conditions.
3. The user enters conditions.
4. The system retrieves corresponding data.
5. The system checks publication status and access rights.
6. The system displays results.

**Alternative flow:**

No detailed conditions: display data within the default scope. Season discovery and default selection follow [D113](#d113---public-season-discovery-and-default-selection); explicit season selection is retained.

**Exceptions:**

1. No matching data: report no results.
2. Unconfirmed result: do not publish the score; published match information may still be shown.
3. Query failure: report that data cannot be loaded.

## UC22

[D136](#d136---competition-report-dates) defines Date for BM5.1/BM5.2 and Report date for BM5.3.
[D137](#d137---preview-consistency-and-xlsx-release) governs export from a reviewed preview.

**Historical names in BM5.2 and BM5.3.** Apply D035/D059, D083 and the
[D119 context boundary](#d119---representative-seasonal-player-descriptors-and-name-search).
Group by player identity. When the same scorer or award recipient has distinct
official names across contributing appearances, retain those names together
in the existing player or award field for that person. Keep BM5.2 names aligned
with their scoring club and registration contexts. Preserve one total or award
recipient per identity, even when another player has the same name. Use no
latest-master or lookup-name substitution. Exact formatting belongs to Plan.

BM5.1 preview and the first-result export threshold follow
[D125](#d125---initial-bm51-standings). For unresolved season-end ties see
[D126](#d126---bm51-pending-playoff-disclosure).

BM5.2 follows [D122](#d122---bm52-scorer-rows-across-clubs) for scorer rows,
[D123](#d123---bm52-historical-u21-category) for Registration category and
[D124](#d124---bm52-empty-exports) for empty lists.

Current ranking-resolution and summary rules: [D070](#d070---fixed-group-season-end-head-to-head-calculation), [D071](#d071---approved-playoff-based-ranking-resolutions-within-uc22), [D073](#d073---versioned-season-summary-confirmation-and-reconfirmation).

Current rules: [D066](publication.md#d066---shared-standings-ranks-and-shared-individual-awards).

**Generate and export competition reports**

Source: §2.4.1.22, pp.127-130 (description, specification table, and analysis figures). See [PDF cross-check guidance](../sources.md#pdf).

**Business context:** Allows authorized users to generate reports from confirmed data and applicable seasonal regulations. The function must provide BM5.1, BM5.2, and BM5.3. It must not fabricate unsupported data or substitute draft results for official ones.

**Description:**

Aggregate, display, and export competition reports in required business forms.

**Actors:**

Organizing Committee / Season Manager.

**Preconditions:**

1. The user has report-generation permission.
2. The target season exists.
3. Necessary source data is accessible.

**Postconditions:**

Aggregate reports from valid sources, with preview and XLSX export under [D078](../business.md#d078---xlsx-create-only-import-and-controlled-export).

**Main flow:**

1. The user opens report generation.
2. The system requests the season and report type.
3. The user selects a supported report type.
4. The system checks permissions and source-data completeness.
5. The system aggregates data using the relevant rules.
6. The system displays a preview.
7. The user confirms XLSX export under [D078](../business.md#d078---xlsx-create-only-import-and-controlled-export).
8. The system creates the report file and provides it for download.

**Alternative flow:**

1. Season-summary conditions are unmet: report missing data or conditions.
2. The user changes report type: aggregate again for the selected type.

**Exceptions:**

1. Insufficient permissions: deny report generation.
2. Inconsistent source data: do not export it as official data.
3. Aggregation/export failure: report the error and do not return an incomplete file as a successful report.

## UC23

Current rules: [D032](publication.md#d032---public-information-boundary-including-player-dates-of-birth), [D033](publication.md#d033---internal-viewing-follows-business-responsibility), [D066](publication.md#d066---shared-standings-ranks-and-shared-individual-awards).

**Look up club and player information and statistics**

Source: §2.4.1.23, pp.130-133 (description, specification table, and analysis figures). See [PDF cross-check guidance](../sources.md#pdf).

**Business context:** Allows users to search club/player information and statistics by season and access scope. Statistics must be aggregated from valid business data, particularly confirmed results and related events.

**Description:**

Search and view club/player information and statistics by season and filters.

**Actors:**

Public Viewer; Registration Officer; Organizing Committee / Season Manager.

**Preconditions:**

Club/player data exists for the requested season; statistics are aggregated from valid sources.

**Postconditions:**

Display information/statistics according to search conditions and access rights.

**Main flow:**

1. The user selects club/player information or statistics lookup.
2. The system requests the season and filters.
3. The user enters or selects conditions.
4. The system retrieves club/player information and related official results when statistics must be aggregated.
5. The system aggregates information and calculates or retrieves supported statistics.
6. The system checks permitted access and publication scope.
7. The system displays appropriate information and statistics.

**Alternative flow:**

No detailed filters: display statistics within the default scope. Season defaults follow [D113](#d113---public-season-discovery-and-default-selection); seasonal player membership, club-filter scope and row semantics follow [D114](#d114---seasonal-player-lookup-membership-and-row-semantics).

**Exceptions:**

1. No data: report no results.
2. Insufficient data for aggregation: report data limitations.
3. Query failure: report that statistics cannot be loaded.

## UC24

Current news policy: [D077](#d077---season-scoped-versioned-news-publication).

**Manage competition news and announcements**

Source: §2.4.1.24, pp.134-136 (description, specification table, and analysis figures). See [PDF cross-check guidance](../sources.md#pdf).

**Business context:** Allows the Organizing Committee to create, update, and manage news/announcement statuses for the Premier League. Content may be saved as draft or published with appropriate authority; only published content is public.

**Description:**

Create, update, manage status, and publish competition news and announcements.

**Actors:**

Organizing Committee / Season Manager.

**Preconditions:**

The operator is logged in and has permission to manage competition news and announcements.

**Postconditions:**

Save content in an appropriate status; only published content is publicly visible.

**Main flow:**

1. The user opens competition news/announcement management.
2. The system displays existing announcements.
3. The user creates or updates content for the assigned season; editing published content prepares a successor draft under D077.
4. The system checks management permission and required information.
5. The user confirms saving.
6. The system saves content and reports the result.

**Alternative flow:**

1. List only: display announcements according to permissions.
2. The user publishes saved content: check publication permission, change status to published, and record the action.

**Exceptions:**

1. No management permission: reject.
2. Missing required content information: request correction.
3. No publication permission: reject publication and preserve content status.

## UC25

Current public version/visibility rules: [D077](#d077---season-scoped-versioned-news-publication).

**View competition news and announcements**

Source: §2.4.1.25, pp.136-139 (description, specification table, and analysis figures). See [PDF cross-check guidance](../sources.md#pdf).

**Business context:** Allows users to search and view news/announcement lists and content published by the Organizing Committee. Only published content is publicly visible.

**Description:**

Display published competition news/announcement lists and content.

**Actors:**

Public Viewer.

**Preconditions:**

The news/announcement viewing function is operational.

**Postconditions:**

The user can view content permitted for publication.

**Main flow:**

1. The user opens competition news and announcements.
2. The system displays published news and announcements.
3. The user selects an item to view.
4. The system checks that the requested content is the current permitted published version under D077.
5. The system displays the content.

**Alternative flow:**

No published news or announcements: display an empty-list state.

**Exceptions:**

1. Content is no longer permitted for publication: do not display it.
2. Query failure: report that data cannot be loaded.
## Current managed media behavior

Use [media policy](../design/media.md) for current logos, player portraits and fallback. These displays do not change the UC business authority or calculations.

## Current confirmed rules

The rules below are the authoritative current policy for this domain. The UC flows/source clauses above are read with these explicit refinements, not as a separate version. Approval evidence and interview-time notes are in the linked English ADR records; outstanding work is in [open decisions](../open-decisions.md).

### D032 - Public information boundary including player dates of birth

**Confirmed policy.** [Approval, source and rationale](../../docs/adr/0008-public-information-and-player-birth-dates.md#d032-english-evidence).

- **Source:** O04; BM4.1-BM4.4, PDF pp.8-9; QĐ4.1-QĐ4.6, p.9; BM-05 and §1.2.5.3, pp.21/23; UC15/UC21/UC23/UC25.

- **Decision:** Publish the seasonal lookup information in the table below, including the player's full calendar date of birth. Retain the other proposed A restrictions. The birth-date exception concerns players in the public seasonal lookup scope, not unrestricted access to all player/application records.

| Group | Public information |
|---|---|
| Season | Competition/season name, club count, round count, total matches, start/end dates |
| Participating club | Name, abbreviation, coach, home ground, valid registered-player count |
| Player in the season | Full name, date of birth, nationality, position, club, shirt number, registration category (U21 only under D121) |
| Schedule/results | Published schedule: round, clubs, date/time and stadium; score only after official confirmation |
| Statistics | Standings, goalscorers and clean-sheet statistics from official results |
| News | Current published title/body/season/publication time under D077 |

- **Internal boundary:** Club representative information, contact details, training/homegrown evidence, application/review content, drafts, unconfirmed results, change reasons and system logs remain internal with appropriate access. Fields not approved for publication remain internal. Player date of birth is the explicit exception to Q32 A's original proposed internal list.

- **Source-default change:** V1 BM-05 records dates of birth as requiring appropriate authority. The Team Leader explicitly changes that default for player birth dates in v2. Preserve the source PDF and v1 approval in Git; future specifications/acceptance must trace this approved exception rather than claim public birth dates were already the v1 default. This does not make contact information or other internal data public.

- **Delivery boundary:** The backend must enforce the public scope consistently for public UI/API data and any files intended for public use. This does not itself authorize a public file-export feature. D033/D094 own internal/history access and D078/D091/D096 own controlled export/execution; public viewing alone does not grant bulk export.

- **PHASE 6 refinements:** [D113](#d113---public-season-discovery-and-default-selection) owns public season discovery/defaults; [D114](#d114---seasonal-player-lookup-membership-and-row-semantics) owns seasonal player membership and row scope, including validated future plans. These separately approved refinements do not expose complete master/application records or public fields outside their stated membership context.

### D033 - Internal viewing follows business responsibility

**Confirmed policy.** [Approval, source and rationale](../../docs/adr/0008-public-information-and-player-birth-dates.md#d033-english-evidence).

- **Source:** O04/O08; BM-02/BM-05/BM-06, PDF pp.23-24; UC03/UC04, registration/scheduling/results UCs; [D003](administration.md#d003---season-scoped-business-permissions)/[D004](administration.md#d004---multiple-business-roles-in-the-same-season)/[D019](../design/access-control.md#d019---first-version-delegation-operation-and-recipient-role-matrix)/[D032](publication.md#d032---public-information-boundary-including-player-dates-of-birth).

- **Decision:** Login and assignment to a season do not themselves authorize viewing all internal information. Apply the following responsibility-based viewing scope.

| Internal data group | Authorized role in the assigned season |
|---|---|
| Club participation applications, representative and contact information | Organizing Committee / Season Manager; Registration Officer |
| Player registration records and homegrown evidence | Organizing Committee / Season Manager; Registration Officer |
| Draft schedules and unapproved adjustment proposals | Organizing Committee / Season Manager; Scheduling Officer |
| Match reports, unofficial results and correction proposals | Organizing Committee / Season Manager; Results Officer |
| Proposed regulation changes | Organizing Committee / Season Manager; staff holding the corresponding delegation under [D019](../design/access-control.md#d019---first-version-delegation-operation-and-recipient-role-matrix) |
| Account administration and system-wide activity-log search | System Administrator under UC03/UC04 |

- **Multiple roles and delegation:** A person holding multiple roles may view according to the roles actually assigned in the season. Delegation adds only the data needed for its operation. A function needing eligibility checks may receive the result and necessary reasons without automatically receiving the whole underlying source record.

- **Administration and history:** System Administrators do not automatically gain every business-profile screen; business work requires the corresponding role. Object-specific history is viewed within the object's access scope; system-wide log search remains UC04. [D094 audit policy](administration.md#audit-access-and-retention---d094) defines filtered traceability access, protected business history and no first-version audit export; UC04 is not an implicit grant to every business screen or unrestricted log payload.

### D066 - Shared standings ranks and shared individual awards

**Confirmed policy.** [Approval, source and rationale](../../docs/adr/0014-shared-ranks-and-individual-awards.md#d066-english-evidence).

- **Source:** O05/O06/O12; QĐ5.3-QĐ5.5/QĐ5.7, BM5.1-BM5.3; [D045](registration.md#d045---freeze-points-and-ranking-priority-after-the-first-official-result)/[D064](results.md#d064---kickoff-based-appearance-eligibility-and-report-defined-goalkeepers).

- **In-season ranks:** Clubs equal on all applicable main ranking criteria share competition ranks, e.g. 1, 2, 2, 4. Do not use head-to-head criteria reserved for end-of-season resolution during the season. Use stable club-code order within a tied group only for presentation, without a sporting advantage or distinct rank.

- **Season-end stakes:** Mark unresolved tied groups affecting championship, qualification or relegation for the source's additional-criteria/playoff process. Do not resolve sporting outcomes by club name/code. Head-to-head calculation follows [D070](#d070---fixed-group-season-end-head-to-head-calculation); playoff-based resolution follows [D071](#d071---approved-playoff-based-ranking-resolutions-within-uc22). Qualification/relegation parameters follow [D072](registration.md#d072---seasonal-qualification-and-relegation-counts); season-summary lifecycle follows [D073](#d073---versioned-season-summary-confirmation-and-reconfirmation).

- **Individual awards:** Retain shared top-scorer awards under the source, without implicit assists/appearances/minutes tiebreakers. Goalkeepers tied for the highest clean-sheet total share the Golden Glove, without extra ratios, appearances or goals-conceded tiebreakers.

- **Positive achievement:** Identify top-scorer recipients only with at least one valid personal goal, and Golden Glove recipients only with at least one clean sheet. Otherwise show no recipient yet, not a shared award for all zero totals.

- **Recalculation/finalization:** Valid official-result corrections update tied groups and award leaders. Final awards are confirmed through season summary.

### D070 - Fixed-group season-end head-to-head calculation

**Status:** CONFIRMED by the Team Leader, Q70 option A and the common package. [Approval and rationale](../../docs/adr/0014-shared-ranks-and-individual-awards.md#q70---fixed-group-season-end-head-to-head).

- **Source and scope:** QĐ5.3/QĐ5.5, O05; D045/D066. Retain points, overall goal difference and overall goals scored as the main ranking criteria. Apply the additional head-to-head criteria only at season end where a remaining tie affects the championship, qualification or relegation. In-season shared ranks remain governed by D066.
- **Readiness and input:** Automatically calculate from the current season's Official Results only. Apply season-end resolution only after every fixture in the season schedule has an Official Result; an Ended or Postponed match without one does not satisfy readiness.
- **Fixed group:** Form the tied group after the three main criteria. For two or more clubs, use all official matches between members of that original group to calculate head-to-head points and head-to-head away goals. Keep that original group as the basis for both criteria even if some clubs separate after the first criterion; do not recursively recalculate for the remaining subgroup.
- **Order and values:** Compare head-to-head points first, using the approved seasonal win/draw/loss points, then goals scored while the club was the away team in those group matches. Do not add head-to-head goal difference, head-to-head total goals, fair play or name/code order as sporting criteria.
- **Unresolved stakes:** If the automatic criteria leave a consequential tie unresolved, mark it Pending ranking resolution/playoff and block finalization of the affected conclusion. Playoff recording, authority and application follow [D071](#d071---approved-playoff-based-ranking-resolutions-within-uc22). Qualification/relegation configuration follows [D072](registration.md#d072---seasonal-qualification-and-relegation-counts); season-summary lifecycle follows [D073](#d073---versioned-season-summary-confirmation-and-reconfirmation).
- **Interpretation:** Fixed-group handling explicitly fills the source's unspecified multi-club calculation detail; it does not claim that the original report defined this algorithm.

### D071 - Approved playoff-based ranking resolutions within UC22

**Status:** CONFIRMED by the Team Leader, Q71 option A and its full package. [Approval and rationale](../../docs/adr/0014-shared-ranks-and-individual-awards.md#q71---playoff-based-ranking-resolution-records).

- **Eligibility:** Open a ranking-resolution case only for a group still tied after D070 where important positions require resolution. This is not an arbitrary standings editor. The playoff takes place in reality; UC22 records its evidenced ranking outcome.
- **Record:** Retain season, affected club group and positions, resulting order, playoff-result summary, date played and original report/decision reference. A scanned attachment is not mandatory.
- **Authority:** One authorized Season Manager prepares/submits the proposal; a different authorized Season Manager approves it. The approver must not have prepared/edited that version. This approval is not delegable in the first version.
- **Validation:** The proposed order must cover exactly the group requiring resolution, with no duplicate/missing clubs or changes to established positions outside the group. Recheck authority and source-data validity at approval.
- **Effect:** Only an approved version resolves ranking and supports season summary. Keep regular-season points, goal difference, goals and player statistics unchanged; playoff outcomes are not added to those aggregates.
- **Versions/corrections:** Submitted content is immutable. Withdrawal/return and a new submitted version support changes. Correcting an approved resolution also requires independent preparation/approval and preserved history.
- **Changed basis:** If an official regular-season result correction changes the tied group or resolution basis, mark the resolution Needs review, stop applying it to finalize the affected conclusions and block season-summary confirmation until resolved. Retain history rather than silently treating the old resolution as current.
  [D127](#d127---sporting-basis-of-approved-ranking-resolutions) defines the comparison for each applied order after UC19.
  [D128](#d128---ranking-resolution-no-longer-required) governs review when the corresponding consequential tie disappears.
  [D129](#d129---reuse-of-playoff-evidence) governs evidence reuse when the same playoff is still required.
  [D130](#d130---ranking-resolution-case-identity) distinguishes a changed playoff scope from a changed basis within one case.
- **First-version boundary:** Reuse UC22 without a new UC. No detailed playoff scheduling, lineup or event management is required. D063/D065 remain the regular match/report scope; a resolution record does not create another regular-season fixture/result. Qualification/relegation configuration follows [D072](registration.md#d072---seasonal-qualification-and-relegation-counts); season-summary lifecycle follows [D073](#d073---versioned-season-summary-confirmation-and-reconfirmation).

### D073 - Versioned season-summary confirmation and reconfirmation

**Status:** CONFIRMED by the Team Leader, Q73 option A and its full common package. [Approval and rationale](../../docs/adr/0014-shared-ranks-and-individual-awards.md#q73---versioned-season-summary-confirmation).

- **Case and workflow:** One summary case per season contains historical versions, with Draft -> Pending confirmation -> Confirmed and at most one pending version. Submitted content is immutable; withdraw/return it before preparing and submitting a new version.
  [D131](#d131---season-summary-draft-readiness) governs read-only readiness checks and creation of initial and successor Drafts.
  [D132](#d132---single-active-summary-version-and-preparer) governs concurrent creation, preparation and submission.
  [D133](#d133---controlled-summary-draft-withdrawal) governs ending an unsubmitted Draft.
  [D134](#d134---stale-summary-drafts) distinguishes a changed Draft basis from a temporary submission block.
  [D135](#d135---season-summary-viewing-and-xlsx-export) governs internal viewing and XLSX eligibility by version and review state.
- **Authority:** One authorized Season Manager prepares/submits; a different authorized Season Manager confirms. A preparer/editor cannot confirm that version. Confirmation and reconfirmation are nondelegable in the first version.
- **Readiness:** Every regular-season scheduled match has an Official Result, consequential rankings are resolved under D070-D072, and no official-result or ranking-resolution correction proposal remains pending in the season. Recheck these conditions, current rights and source versions at confirmation.

  [D130](#d130---ranking-resolution-case-identity) requires checking both current ranking obligations and outstanding historical reviews, even before any new Draft exists.

  [D110](#d110---unresolved-eligibility-impact-review-and-finalization-readiness)
  additionally gates finalization on unresolved historical eligibility-impact review,
  including review with no pending UC19 proposal.
- **Source snapshot:** Derive and retain BM5.3's rank/leading-club information, champion, R relegated clubs, shared top-scorer/Golden Glove recipients and total goals from system records, with regulation/result/resolution basis. No manual aggregate override is allowed. D066's positive-achievement rules still apply.
- **Shared podium ranks:** Present runner-up/third according to established ranks, including multiple clubs sharing a rank. A skipped rank, e.g. no rank 3 in 1, 2, 2, 4, is stated explicitly rather than forcing three distinct club names or adding a playoff solely for podium presentation.
- **Preservation/revision:** Do not directly edit/delete a confirmed version. Revising a summary creates a successor with a reason and history, under the same independent confirmation rules. A pending proposal does not replace an existing still-valid confirmed summary.
- **Changed official basis:** If a valid official source change alters summary content or basis, mark the current summary Needs reconfirmation. Preserve its snapshot for history and clearly label it outdated, rather than presenting it as the current confirmed summary. Reaggregate into a new version for preparation and confirmation; do not silently rewrite the confirmed snapshot.
- **Season boundary:** Confirming a summary does not itself close the season or prohibit UC19. Season closure/reopening follows [D074](registration.md#d074---independently-approved-season-closure-and-reopening), consistent with approved correction workflows.

### D110 - Unresolved eligibility-impact review and finalization readiness

**Status:** CONFIRMED by the Team Leader on 2026-12-10 (Asia/Bangkok), Q118-A. [Approval, alternatives and rationale](../../docs/adr/0013-match-report-and-official-result-lifecycles.md#q118---eligibility-impact-review-finalization-gate).

- **Additional readiness gate:** An unresolved historical eligibility-impact review blocks new season-summary confirmation/reconfirmation and season closure even if no UC19 proposal is pending. D036/D057 source correction can create such a review without changing the current Official Result.
- **Preservation:** Keep current Official Results/statistics unchanged until a valid owning correction changes them. Preserve an existing confirmed summary snapshot but mark it as requiring review; it cannot establish closure readiness while the hold is unresolved. A review hold does not authorize editing the snapshot or manually changing statistics.
- **Owning contributions:** Match Results supplies genuine affected-result review facts; Statistics & Reporting incorporates them into summary readiness; Season & Regulations enforces the same gate at final closure. Review freshness must be represented independently of statistical freshness; an unchanged statistics revision is not proof that no review hold exists.
- **Disposition and restoration:** [D111](results.md#d111---evidence-backed-eligibility-impact-review-disposition) owns independent review authority and evidence-backed outcomes; [D112](#d112---restoring-unchanged-summary-eligibility-after-no-impact-review) owns narrow restoration after verified no impact. No generic RESOLVED flag, eligibility waiver, forfeiture or removal of a real appearance/event is approved by this gate.
- **Verification implications:** Exercise unresolved review without pending UC19, concurrent review creation versus summary/closure, preserved official projections, retained summary snapshots and current final readiness checks. Phase implementation/acceptance remains unchanged.

### D112 - Restoring unchanged summary eligibility after no-impact review

**Status:** CONFIRMED by the Team Leader on 2026-12-10 (Asia/Bangkok), Q120-A. [Approval, alternatives and rationale](../../docs/adr/0013-match-report-and-official-result-lifecycles.md#q120---unchanged-summary-eligibility-after-no-impact-review).

- **Narrow restoration:** After a valid independently decided D111 verified-no-impact outcome, clear only the corresponding review hold with audit. An existing confirmed summary may again establish readiness only if every review hold is resolved, its exact regulation/current-official-report/ranking-resolution/statistics-revision basis is unchanged and every other D073/D074 gate holds.
- **Immutable snapshot and other holds:** Do not edit the confirmed snapshot, create a fictitious new confirmation or clear an unrelated Needs reconfirmation condition. Preserve the review/hold and restoration history. Restoring eligibility does not close the season or bypass the separate independent closure approval.
- **Changed basis:** Any changed official basis still requires a successor summary and independent reconfirmation under D073, even if totals happen to be identical. Replacing report V1 with V2 is a basis change; comparing only points/goals or a subset of fields is insufficient.
- **Current final checks:** Recheck source identity/revisions, remaining holds and current authority/state in the synchronized readiness transaction. A concurrent new review/source change must not be hidden by a stale no-impact result. Statistical source revision is not incremented merely to clear review metadata.
- **Verification implications:** Cover exact unchanged-basis restoration, another open hold, an unrelated reconfirmation marker, equal totals with changed official references, concurrent hold creation, immutable snapshots and rollback. This decision governs future behavior, not executed summary or closure acceptance.

### D077 - Season-scoped versioned news publication

**Status:** CONFIRMED by the Team Leader, Q77 option A and its full common package. [Approval and rationale](../../docs/adr/0008-public-information-and-player-birth-dates.md#q77---season-scoped-news-and-announcements).

- **Scope/content:** Every news/announcement item belongs to exactly one season. Require title and plain-text body with line breaks; retain creator/editor and timestamps. The first version requires no rich-text editor or attachments and introduces no season-independent news permission.
- **Lifecycle and authority:** Draft -> Published -> Withdrawn. The authorized Season Manager in the assigned season may prepare/edit drafts, publish and withdraw, including publishing their own preparation without an independent approval step. Publication/withdrawal remains nondelegable under D019. Apply current session/authority checks and audit.
- **Published revisions:** Editing public content prepares a successor draft rather than overwriting the published version. The existing published version stays visible until explicit publication of a replacement or withdrawal of the item. Preserve version history.
- **Withdrawal/republication:** Require a withdrawal reason and log. Republishing requires an explicit action on the chosen version, with no automatic restoration. Do not hard-delete previously published versions/history.
- **Visibility/order:** Public lists, details and D068 show only the current permitted published version, never drafts/withdrawn content. Public fields are title, body, season and the current version's publication time. Staff-account details, logs and withdrawal reasons remain internal. Order newest current-version publication first; D068's five-item preview follows this order.
- **Closed seasons:** Appropriately authorized managers may still publish/revise/withdraw seasonal news when the season is Closed. This exception does not reopen the season or change official regulations/results/statistics/summaries. D074 continues to gate those other writes.
- **Remaining contracts:** Title/body/reason length and text normalization follow [D092](../business.md#d092---shared-field-validation-identifiers-and-reference-catalogs); identifier/version/storage/API/error/concurrency and audit payload mappings remain technical elaboration without changing this policy.

## DASHBOARD-01 - Season Overview Dashboard

**Scope:** CONFIRMED mandatory first-version functionality by Team Leader instruction on 2026-10-26 (Asia/Bangkok). Existing UC15/UC21/UC23 and appropriate UC22 previews/UC24-UC25 supply the read-only overview; no new actor or UC is introduced.

The confirmed component/metric/layout contract is owned by [D068](#d068---public-season-overview-dashboard).

### D068 - Public season overview dashboard

**Confirmed policy:** Q68 option A and the entire proposed package, explicitly approved by the Team Leader. [Approval and rationale](../../docs/adr/0008-public-information-and-player-birth-dates.md#q68---shared-public-season-dashboard).

- **Audience:** Guests and signed-in users share a dashboard for the selected season, containing only public information under D032. Internal users may follow links to functions their permissions allow; drafts, pending requests and sensitive data remain in business screens. No separate internal work-queue dashboard is required by this decision.
- **Counters:** Show season name/status, approved participating club count, total fixtures in the published schedule, fixtures with Official Results and unplayed fixtures. Unplayed means Not started plus Postponed. Show the postponed count separately and explicitly as a subset of unplayed, not an additional disjoint total. Identify In progress and Ended without an Official Result separately; count neither as unplayed nor as an Official Result. Do not expose unconfirmed scores or internal approval details.
- **Schedule/results:** Show up to five upcoming Not started fixtures with approved schedules, ordered by scheduled time ascending. Give postponed fixtures a separate area stating that no replacement schedule is determined, following D067. Show five most recent Official Results, ordered by actual match time descending. Provide logos, appropriate status/time/venue/score fields and full-view navigation, respecting the public field boundary.
- **Standings/achievements:** Preview the first five clubs and scorer/clean-sheet leader lists under D066. Truncated previews disclose remaining entries and link to full lists; truncation must not suggest that omitted tied leaders lack the same rank/award. A preview is not final award confirmation.
- **Profiles/news:** Clearly link to club/player lists with search/filter there; do not load hundreds of profiles onto the dashboard. Show up to five latest published news/announcements, newest first. Unpublished drafts stay internal. [D115](#d115---staged-dashboard-news-availability) owns the explicitly approved PHASE 6 staging while the PHASE 8 source is absent; the full first-version preview obligation is retained.
- **Layout:** Start with the season overview, then upcoming fixtures/recent results, standings/achievements, and profile navigation/news. Use a single column on mobile. This establishes the baseline arrangement; visual details remain for UI design without selecting a new framework/library.
- **Freshness/failure:** Load on page opening, season selection changes or an explicit refresh action; continuous updates are not required. Show successful-load time. Each block provides Loading, Empty, Error and retry independently; a failed block does not remove successful blocks or turn an error into zero/mock data. Preserve official-only statistics and external-API independence.

### D113 - Public season discovery and default selection

**Status:** CONFIRMED by the Team Leader on 2026-12-15 (Asia/Bangkok), Q122-A. [Approval, alternatives and rationale](../../docs/adr/0008-public-information-and-player-birth-dates.md#q122---public-season-discovery-and-default-selection).

- **Source and scope:** BM4.1, QĐ4.1/QĐ4.6, UC15/UC21/UC23 default flows, D024/D032/D068/D074/D077. All created seasons are discoverable through a D032-safe public projection, including empty, future and Closed seasons. No approved-participation/published-schedule discovery prerequisite or new season-publication workflow is added.
- **Independent source gates:** Metadata visibility does not publish drafts, proposed fixtures, unofficial scores or private fields. Each child collection/block retains its own approved source/publication/integrity rules. Counts distinguish actual approved/published facts from configured size; unavailable sources are not successful zero counts.
- **Explicit selection:** A season explicitly selected in the URL takes precedence. Invalid/non-discoverable targets follow D085 rather than silently selecting another season. Lookup changes neither lifecycle nor business data.
- **Default:** Without explicit selection, choose the season with the latest startDate not after today's D024 calendar date in Asia/Ho_Chi_Minh. If every season is future-dated, choose the earliest startDate. Break equal dates by ascending season code, then stable identity. Do not substitute Open/Closed state for these rules or automatically open/close a season.
- **Empty/history:** No seasons yields an authentic Empty state. An empty season remains selectable with truthful child empty/unavailable states. Closed seasons retain historical descriptive facts and the approved current-image exceptions.
- **Verification:** Multiple past/current/future/Closed/empty seasons, equal starts, D024 date boundaries, explicit URL precedence, absent targets and child publication gates. This is preparation approval, not executed verification or Phase acceptance.

### D114 - Seasonal player lookup membership and row semantics

**Status:** CONFIRMED by the Team Leader on 2026-12-15 (Asia/Bangkok), Q123-A. [Approval, alternatives and rationale](../../docs/adr/0008-public-information-and-player-birth-dates.md#q123---seasonal-player-membership-and-row-semantics).

- **Source and row:** BM4.3, QĐ4.1/QĐ4.3/QĐ4.5/QĐ4.6, UC23, D032/D035/D056/D057/D059/D075/D083. Use one row per distinct player in the selected season, not per version, club or stint. Do not omit an eligible registered player without an official appearance merely because PlayerSeasonStats has no row.
- **Included memberships:** Use validated seasonal registrations and current approved corrections, including ended/transferred memberships and confirmed future-effective plans. Exclude unvalidated content, plans cancelled before effectivity and registrations established as recorded in error under [D116](#d116---public-lookup-after-a-registration-is-recorded-in-error). Exclusion does not delete internal validation/history evidence. Do not substitute latest master values or unapproved corrections.
- **Membership context:** Distinguish each included membership's club, shirt, registration category (D121), period and temporal status from its approved seasonal facts. Label future membership as a confirmed future plan, not current playing eligibility. These contextual public facts do not expose workflow actors, contacts/evidence, internal reasons or full version/history payloads.
- **Club filter:** Match included memberships of the selected club/season, including ended/transferred and confirmed future memberships; return each matching player once. Preserve club contexts and distinguish repeated stints without duplicate player rows.
- **Goals:** Explicitly label the row total as the whole-season official goal total even under a club filter. Separately displayed club contributions use Statistics & Reporting's existing interpretation and explicit club scope. Transfers never reassign old goals. Repeated same-club stints share a combined player/club contribution; do not copy that total into every stint or invent per-stint calculations in PHASE 6.
- **Visibility/media:** Retain D032-safe descriptive fields and the approved membership context only. D094 public media eligibility follows this seasonal scope, including validated future plans. A cancelled membership alone cannot retain public eligibility; another included membership can independently qualify. No unrestricted master/history access is granted.
- **Dependent refinements:** [D116](#d116---public-lookup-after-a-registration-is-recorded-in-error) resolves recorded-in-error public disposition; workflow validity alone is not valid membership. [D119](#d119---representative-seasonal-player-descriptors-and-name-search) owns representative descriptors/name-search across included snapshots; [D120](#d120---distinct-seasonal-registered-player-count) owns BM4.2's distinct seasonal count. These refinements neither withdraw current Official Results nor redefine squad quotas.
- **Verification:** Nonappearing/zero-goal players, old/new clubs, repeated stints, future/cancelled plans, approved corrections and Closed seasons; compare unique rows, club-filter sets and labelled seasonal/club totals. Preserve official statistics ownership; no execution PASS is implied.

### D115 - Staged dashboard news availability

**Status:** CONFIRMED by the Team Leader on 2026-12-15 (Asia/Bangkok), Q124-A. [Approval, alternatives and rationale](../../docs/adr/0008-public-information-and-player-birth-dates.md#q124---staged-dashboard-news-availability).

- **Source/scope:** DASHBOARD-01/D068, D032/D077 and the PHASE 6/8/10 allocation. PHASE 6 core lookup/dashboard may be accepted independently of PHASE 8 once its own approved requirements/evidence pass. This preparation decision grants no current software acceptance or quality waiver.
- **Absent capability:** While the PHASE 8 news source is unimplemented, represent an unavailable capability using appropriate product language. Do not claim a successful empty published-news query, invent news, expose drafts or offer broken links. Product wording does not expose internal Phase identifiers; exact visual arrangement remains later design work.
- **Available source:** Once the source exists, retain D068's up-to-five latest published items and D077 access/withdrawal rules. A successful empty query is Empty; a failed implemented source is Error with applicable retry, not an absent capability. Other successful dashboard blocks remain available independently.
- **Later obligation:** Retain the full first-version news preview and actual published-news integration/direct-access verification in PHASE 8 and the applicable PHASE 10 integrated check. Do not implement UC24/UC25 early or move ownership by implication.
- **Verification:** Absent capability versus implemented-empty/populated/failed/withdrawn/draft news; no fake data, unchanged source/publication rules, HQ thresholds and unrelated Phase statuses/checklists.

### D116 - Public lookup after a registration is recorded in error

**Status:** CONFIRMED by the Team Leader on 2026-12-15 (Asia/Bangkok), Q125-A. [Approval, alternatives and rationale](../../docs/adr/0008-public-information-and-player-birth-dates.md#q125---public-lookup-after-a-registration-is-recorded-in-error).

- **Source/scope:** BM4.2/BM4.3, QĐ4.3/QĐ4.5/QĐ4.6, BM-05, UC23 and D032/D033/D057/D059/D063/D083/D094/D110/D111/D114. A registration established through approved correction as recorded in error is not an included valid public membership. A retained workflow VALID/currentValidatedVersion pointer is not sufficient: the corrected business disposition also matters.
- **Roster/profile/media:** Exclude that membership as a basis for roster rows, club-filter matches, player counts and public profile/media eligibility. Another independently qualifying membership may still supply its own permitted scope. An excluded membership alone must not open unrestricted master/history access, a new public historical-profile feature or media access.
- **Official statistics preserved:** Current Official Results and their derived statistics remain effective under D063/D083/D110/D111 until a valid UC19 approval changes them. Do not remove an official appearance, goal or player statistic merely because public roster eligibility changed. Use the permitted descriptions of the official statistical source context; do not replace those with arbitrary current master facts or treat official statistical presence as valid registration.
- **Navigation/fallback:** Where no other membership qualifies, retain permitted official statistical output but omit profile links outside the allowed scope and use existing media fallback. A result/statistics row does not itself create a new profile/media exception. Recheck scope at direct resource/media access, not only while rendering links.
- **Privacy/history:** Review status, correction reasons, actors and evidence remain internal under D033/D094. No public notice revealing the eligibility review is introduced. Preserve correction/history and source relationships; no automatic statistical repair, sanction, outcome withdrawal or exception to playing eligibility is added.
- **Verification:** Only erroneous membership versus another included membership; no official appearance versus retained official goals; profile/media direct access and fallback; cross-season target scope; approved correction versus pending proposal; valid UC19 refresh and unchanged owner/statistics formulas. These are future verification obligations, not execution evidence.

### D117 - Public lookup pagination after a source change

**Status:** CONFIRMED by the Team Leader on 2026-12-15 (Asia/Bangkok), Q126-A. [Approval, alternatives and rationale](../../docs/adr/0023-shared-rest-contract.md#q126---public-lookup-pagination-after-a-source-change).

- **Source/scope:** TD-04, QĐ4.1/QĐ4.5, UC15/UC21/UC23, D024/D059/D083/D085/D113/D114. Retain D085 page/pageSize, default 20, maximum 100, total count and deterministic ordering. Each response uses a coherent valid source basis; separate requests do not silently constitute a frozen dataset.
- **Changed traversal:** When relevant source data changes during traversal, inform the viewer and restart from page 1 while retaining their filters. Do not silently continue with a next page from a different basis or combine it with the previous traversal as if unchanged. Filter changes also start a new traversal under their selected scope.
- **No retained frozen dataset:** The selected first-version behavior uses coherent current reads and an explicit refresh/restart, not a long-lived frozen public dataset. Repeated changes may require another restart; preserve the user's filter intent and truthful successful-load/failure feedback rather than implying uninterrupted snapshot browsing.
- **Detection remains technical design:** The Plan defines scoped source-change detection, request/response signaling and synchronization. Cover sources relevant to each collection, including registration/name and schedule changes as well as official statistics; statisticsRevision alone is not a universal lookup basis. D119 can change a representative at an effective-interval boundary without a database write: cover such time-driven changes when they affect the collection/order. This does not mean every clock tick changes the basis. Do not disclose private source IDs/payloads, adopt cursor pagination, introduce infrastructure or import the separate report-validation paging contract by implication.
- **Verification:** Correct totals/stable complete traversal on unchanged data; UC19 ranking moves, registration/name corrections, inserts/removals and approved schedule changes between pages; changed-basis notification/restart with filters retained; direct invalid requests and refresh failure. No new quality waiver or executed test result is established.

### D119 - Representative seasonal player descriptors and name search

**Status:** CONFIRMED by the Team Leader on 2026-12-15 (Asia/Bangkok), Q128-A. [Approval, alternatives and rationale](../../docs/adr/0008-public-information-and-player-birth-dates.md#q128---representative-seasonal-player-descriptors-and-name-search).

- **Source/scope:** BM4.3, QĐ4.1/QĐ4.3/QĐ4.5/QĐ4.6, UC23, D024/D035/D056/D059/D092/D114/D116. This selects representative name, birth date, nationality and position for one player-season lookup entry, not a new master identity or universal replacement of historical descriptors.
- **Candidate set:** First restrict to the selected season's D114/D116-included memberships and each registration's current approved successor. Exclude unvalidated/cancelled/recorded-in-error memberships, superseded correction versions, other seasons and unrestricted master/internal aliases. Retain each included membership's own approved descriptive facts, club/shirt/category, period and context.
- **Representative:** At one consistently sampled read instant, choose an included membership whose corrected half-open playing interval contains that instant. If none is effective then, choose the membership with the latest start not after that instant. If all are future-effective, choose the earliest start. Use the chosen membership's approved snapshot for the representative scalar fields. Exact deterministic tie-break keys remain technical elaboration; inconsistent/missing source data fails closed rather than selecting an arbitrary master fallback.
- **Temporal meaning:** D056 [start,end) applies: at an adjacent transfer boundary the destination membership is effective and the old one is not. Read corrected intervals/dispositions, not a broad internal UI status label that also groups ended-by-correction records. Representative selection does not approve/cancel membership, mutate registration or change eligibility.
- **Name matching:** Search all current-approved included membership names in the selected season using the existing literal NFC/whitespace, case-insensitive and accent-sensitive convention. Club and name predicates are independent: a player qualifies by an included membership at club A and can match an approved name recorded at club B in that same season. Return that player once; explain the matched-name context when it differs from the representative, without exposing private version/review data.
- **Context boundary:** A selected representative is for player-season lookup only. Preserve per-membership fields and descriptions belonging to current Official Result/statistical source contexts; do not overwrite them with this representative or latest master values. No new as-of selector, accent-folding feature, master correction or search through superseded/internal history is added.
- **Verification:** Differing approved names/birth dates/positions across stints; active/latest-begun/earliest-future and exact transfer boundary; Closed seasons; case-specific approved correction versus pending/superseded aliases; club-A filter plus club-B name; one row and explained match; fail-closed missing/overlapping sources and unchanged official statistical names. Tests remain unexecuted in this preparation review.

### D120 - Distinct seasonal registered-player count

**Status:** CONFIRMED by the Team Leader on 2026-12-15 (Asia/Bangkok), Q129-A. [Approval, alternatives and rationale](../../docs/adr/0008-public-information-and-player-birth-dates.md#q129---distinct-seasonal-registered-player-count).

- **Source/scope:** BM4.2, QĐ4.1/QĐ4.2/QĐ4.3, UC23, D032/D059/D114/D116. A club's public registered-player count is distinct players with at least one included membership for that club in the selected season. Include ended/transferred, confirmed future and U21 memberships under the existing inclusion rules. Repeated same-club stints count that person once.
- **Label/reference:** Clearly identify this as players registered in the season, not the currently playing-effective squad or simultaneous quota usage. It may exceed 25 through seasonal changes without establishing a squad-limit breach. A transferred player may count once for each club for which they have an included membership; those per-club counts are not a distinct competition-wide people total.
- **Consistency:** On the same valid source basis, the count equals UC23's distinct player result total with only season and club selected, before extra name/other narrowing filters. Do not substitute BM1's proposedPlayerCount, number of versions/stints, current quota occupancy or the existence of an official statistical row.
- **Exclusions/failure:** Unvalidated, cancelled-before-effectivity and recorded-in-error memberships do not supply count eligibility. A player with only retained official statistics and no included club membership does not count. Another included membership can qualify independently. Source unavailability is an error/unavailable state under D113, not a successful zero.
- **Verification:** Zero versus unavailable, U21, past/current/future/Closed, repeated stints, transfer between two clubs, corrections/cancellation/recorded-in-error, more than25 distinct seasonal players and equivalence with the un-narrowed club-filter result on the same basis. Preserve D117 changed-basis behavior and existing squad/registration constraints. No executed acceptance evidence is implied.

### D121 - Public U21 category

Approved by the Team Leader on 2026-12-18 under [Q131-A](../README.md#q131---public-u21-category). This refines D032 and D114 for PHASE 6.

- For each included membership, publish only the confirmed seasonal U21 boolean as the registration category. Apply the same boundary to representative and matched contexts, list and detail, anonymous and signed-in public reads.
- Keep the homegrown determination, assessment state and evidence internal. Omit these fields entirely, including null placeholders and derived labels.
- Under D054, a VALID U21 registration can have no homegrown assessment. Preserve that distinction from a negative determination internally. It does not disqualify membership or change D120 counts. Existing registration validation and squad quotas are unchanged.

### D122 - BM5.2 scorer rows across clubs

**Confirmed** by the Team Leader on 2026-12-27 under [Q132-A](../README.md#q132---bm52-scorer-rows-across-clubs).
[ADR 0014](../../docs/adr/0014-shared-ranks-and-individual-awards.md#q132---bm52-scorer-rows-across-clubs)
records the rationale for this UC22 interpretation of BM5.2 and QĐ5.4/5.6.

- Each listed scorer appears once per season by stable player identity.
  Order by descending valid individual season goals across all clubs.
  Count each such goal once and exclude own goals.
- In the existing Team name and Registration category columns, list only
  clubs for which the player scored valid individual goals. Align each club
  with the corresponding historical registration category from the official
  scoring appearance. Preserve the association when category values repeat.
  Use D035/D059 snapshots and D064/D083 attribution throughout.
- Preview and XLSX preserve the same rows, associations, order and totals.
  A transfer alone never moves goals. Recompute from current official sources
  after UC19. No extra column, split player total or latest-club substitution.

### D123 - BM5.2 historical U21 category

**Confirmed** under [Q133-A](../README.md#q133---bm52-historical-u21-category)
on 2026-12-28. [ADR 0014](../../docs/adr/0014-shared-ranks-and-individual-awards.md#q133---bm52-historical-u21-category)
records the alternatives and rationale.

- For each D122 scoring context, read the confirmed U21 finding from the
  historical registration version linked to the current official scoring
  appearance (D054/D059/D064/D083). Preview and XLSX use exactly the same
  Vietnamese labels: true maps to `U21` and false maps to `Không thuộc U21`.
- Never recalculate from current age, the reporting date or another season's
  cutoff. Follow the replacement official appearance after an approved UC19
  correction. Preserve the association with each scoring club.
- Exclude homegrown findings, assessment status and supporting evidence from
  BM5.2. An absent homegrown assessment alone does not invalidate a valid U21
  registration. A missing required U21 finding is incomplete source data.
  Report the condition and block official export without inferring a value
  or silently dropping the scorer.

### D124 - BM5.2 empty exports

**Confirmed** under [Q134-A](../README.md#q134---bm52-empty-exports)
on 2026-12-28. [ADR 0014](../../docs/adr/0014-shared-ranks-and-individual-awards.md#q134---bm52-empty-exports)
records the rationale. This rule applies only to BM5.2.

Include only players with a positive valid individual season goal total.
Apply UC22 authorization and source checks to both preview and download.

| Selected season at reporting time | Preview | XLSX |
|---|---|---|
| Missing, inconsistent or unavailable required sources | Explain the source problem | Block |
| Valid sources, no current Official Result | Explain that no result is official yet | Block |
| Valid sources, at least one current Official Result, no personal goals | Show an empty Goalscorers List | Allow the report title, Season, Date and all original column headers with zero player rows |
| Valid sources, at least one current Official Result and positive personal goals | Show D122/D123 rows | Export the matching full list |

Do not add a placeholder player, message row or business field. Apply the
same rule after UC19 removes the last personal goal. Own goals still count
in official scores and competition totals. D066 awards no Top Scorer at zero.

### D125 - Initial BM5.1 standings

**Confirmed** under [Q135-A](../README.md#q135---initial-bm51-standings)
on 2026-12-28. [ADR 0014](../../docs/adr/0014-shared-ranks-and-individual-awards.md#q135---initial-bm51-standings)
records the rationale.

- With UC22 authority, approved participants and complete valid sources,
  preview all approved clubs before the first Official Result. Set matches,
  wins, draws, losses, BT, BB, HS and points to zero. All clubs share rank 1
  under D066. Club code determines presentation order only. Clearly state
  that no result is official yet.
- Block BM5.1 XLSX until at least one match in the selected season has a
  current Official Result. Draft and pending reports do not qualify. Once
  this threshold is met, allow the current standings export subject to
  applicable UC22 checks. Include clubs yet to play with zero totals and
  their actual calculated ranks.
- Check access and sources independently for preview and download. Missing,
  inconsistent or unavailable required sources must never produce synthetic
  zero standings or a successful export. PHASE 6 public behavior is unchanged.

### D126 - BM5.1 pending playoff disclosure

**Confirmed** on 2026-12-28 under [Q136-A](../README.md#q136---bm51-pending-playoff-disclosure).
[ADR 0014](../../docs/adr/0014-shared-ranks-and-individual-awards.md#q136---bm51-pending-playoff-disclosure)
records the alternatives and rationale.

- With authorized access, valid current sources and D125 satisfied, allow
  both preview and XLSX of the current standings while a D070 consequential
  tie awaits an applicable D071 decision. Preserve shared ranks and all
  original BM5.1 columns. Do not assign a champion, qualification or
  relegation outcome that the current ranks cannot establish.
- Display a prominent notice in the preview and in the workbook itself.
  Identify every unresolved group, the clubs, the affected positions and
  each stake still undecided. The notice must remain understandable without
  the application. It adds no business column or sporting criterion.
  Ordinary shared ranks with no consequential tie need no playoff notice.
- Draft and pending orders have no effect. Apply an approved, applicable
  order on the next report and clear only the corresponding notice.
  Stop applying an order marked Needs review. If a consequential tie remains,
  show the notice again using the current group and positions.
- D073 still blocks summary confirmation while a required ranking decision
  remains outstanding. Missing, inconsistent or unavailable sources still
  block official export under UC22.

### D127 - Sporting basis of approved ranking resolutions

**Confirmed** under [Q137-A](../README.md#q137---sporting-basis-of-approved-ranking-resolutions)
on 2026-12-28. [ADR 0014](../../docs/adr/0014-shared-ranks-and-individual-awards.md#q137---sporting-basis-of-approved-ranking-resolutions)
records the alternatives and rationale. This refines D071 for approved
orders already in effect. Exact-version checks for new approvals remain mandatory.

1. On every approved UC19 correction, use the D083 full-season recalculation
   to recheck every applied ranking resolution in that season.
2. A changed statistics revision triggers revalidation. It alone cannot
   establish that the sporting basis changed.
3. Compare each order's approved sporting basis with the recalculated facts
   before applying playoff orders. Include all of the following.
   - Season, frozen scoring and ranking rules, Q/R, relevant boundaries and
     completeness of regular-season Official Results.
   - Original tied group under the main criteria, remaining tied group after
     D070, positions to resolve and stakes affected.
   - Points, goal difference and goals scored for each original group member.
   - Identities, home/away sides and scores of the original group's mutual
     matches, plus D070 head-to-head points and away goals for each member.
4. Keep the order effective when all these facts are unchanged, even if
   official report versions changed. A scorer-only correction is one example.
5. If any sporting fact changes, including disappearance of the tie, mark
   the resolution Needs review, stop applying it and preserve history.
   Apply the D071 confirmation block and D126 disclosure rules.
6. Assess each order independently. A change affecting one group need not
   suspend another order in the same season.
7. Record the recheck, old and new source references and conclusion even
   when the order remains effective. Preserve the approved version intact.
8. If technical failure or inconsistent data prevents a complete comparison,
   roll back UC19. A verified change and a failed check are distinct.
9. Commit the correction, rebuilt statistics, resolution decisions and
   evidence, summary markers and audit together under D083/D084/D096.
10. D073/D112 still require a successor summary and independent reconfirmation
    when the official report version changes, even if the score and every
    playoff order remain unchanged.

### D128 - Ranking resolution no longer required

**Confirmed** on 2026-12-28 under [Q138-A](../README.md#q138---ranking-resolution-no-longer-required).
[ADR 0014](../../docs/adr/0014-shared-ranks-and-individual-awards.md#q138---ranking-resolution-no-longer-required)
records the alternatives. Statistics & Reporting owns this disposition within
the existing UC22 ranking-resolution case.

- **Eligibility.** Require an Open season, a D127-suspended order under
  Needs review, complete valid Official Results and a fresh D070 calculation
  showing no corresponding consequential tie under [D130](#d130---ranking-resolution-case-identity). A surviving consequential tie
  cannot be bypassed through this action. No manual ranks or fictional playoff
  results are accepted.
- **Workflow.** An assigned Season Manager prepares and submits a versioned
  proposal for No longer required. Submission enters Pending review disposition
  and freezes its content. Return or withdrawal restores Needs review. Preserve
  the prior submission and use a new version for any replacement. A different
  assigned Season Manager independently approves the exact submitted version.
  Exclude every preparer and editor of that proposal. Approval is nondelegable.
- **Evidence.** Retain the affected case and approved version, triggering
  UC19 correction, before and after sporting bases, system recalculation,
  reason, preparer, approver, timestamps and action history.
- **Final checks.** Recheck current authority, Open state, case and proposal
  versions, exact source basis and continued absence of the relevant tie
  in the synchronized approval transaction. Reject stale decisions even if
  the latest totals look unchanged. Preserve history and require fresh review
  against current sources. A returning tie precludes this disposition.
- **Effect.** During review the old order remains suspended and the D071
  confirmation block remains. Approval concludes the case as No longer
  required and releases only this case's block. Preserve the original approved
  version and history. BM5.1 uses recalculated standings throughout. The
  disposition does not change BM5.2, restore a prior summary, waive any
  other readiness condition or close the season. D073/D112 still require
  independent confirmation of a successor to an outdated summary.
- **Recurrence.** If the tie returns after disposition, reassess it under
  D070/D071. Never automatically reactivate the historical order.

### D129 - Reuse of playoff evidence

**Confirmed** on 2026-12-28 under [Q139-A](../README.md#q139---reuse-of-playoff-evidence).
[ADR 0014](../../docs/adr/0014-shared-ranks-and-individual-awards.md#q139---reuse-of-playoff-evidence)
records the alternatives. This rule concerns a D127 suspension within UC22.

- **Eligibility.** Require the same Open season, an order under Needs review,
  complete valid current Official Results and a fresh D070 calculation.
  Compare the clubs still requiring a playoff after D070, the exact positions
  to decide and the stakes with the original playoff. All three sets must
  match. The original group used for head-to-head calculation may have
  changed. Never extract a partial order from a playoff for a different group.
- **Evidence.** Verify that the original real playoff evidence remains valid,
  applicable and neither cancelled, withdrawn nor superseded. The proposed
  order must agree with that evidence. Retain the prior resolution version
  reference, original D071 evidence, new D127 sporting basis, differences
  from the previous basis, reason and finding of applicability, preparer,
  approver and timestamps. No new external reconfirmation document or
  scanned attachment is mandatory.
- **Workflow.** Prepare a successor Draft in the same case. Submit an
  immutable version for independent, nondelegable approval by a different
  assigned Season Manager who neither prepared nor edited that version.
  Recheck eligibility, authority and exact current sources at submission
  and approval. Reject stale approval even when the three sets still match.
  Return or withdrawal preserves the submission and permits a new version.
- **Effect.** Preserve the suspended version without alteration or automatic
  reactivation. Until the successor is approved, keep the D126 notice and
  block D073 confirmation. Only the approved successor supplies the order.
  Clear only the corresponding block and notice. Preserve all other gates,
  the need to reconfirm an outdated summary and regular-season statistics.
  D128 cannot dispose of a continuing playoff requirement.

### D130 - Ranking-resolution case identity

**Confirmed** on 2026-12-28 under [Q140-A](../README.md#q140---ranking-resolution-case-identity).
[ADR 0014](../../docs/adr/0014-shared-ranks-and-individual-awards.md#q140---ranking-resolution-case-identity)
records the alternatives and rationale. This defines the corresponding tie
in D128 and the case boundary for D129.

- **Scope.** Identify a playoff obligation by season and the exact sets of
  clubs still requiring a playoff after D070, positions to decide and stakes
  affected. Compare stable identities without regard to display order, names
  or codes. The original head-to-head group is part of the D127 sporting
  basis and may change without changing this scope.
- **Same scope.** Continue an existing case under Needs review with a
  successor version. Apply D129 when reusing evidence. Never automatically
  reactivate a concluded case. Prevent duplicate active cases for the same
  scope, including concurrent creation.
- **Changed scope.** Re-evaluate obligations on every approved UC19 change.
  Recognize each new D070 obligation immediately, even before a manager
  creates a Draft. Use a separate D071 case for each new scope with real
  evidence covering exactly that scope. Do not reuse an old order or a
  subset of its evidence across scopes. This creates no playoff fixture,
  schedule or match result in the system.
- **Old scope.** Keep a suspended order under Needs review. Once current
  sources establish that its exact scope has disappeared, allow independent
  D128 disposition for that old scope alone, even if another scope now
  covers the same championship or boundary. Preserve every previous approval.
  An unchanged outstanding scope cannot be dismissed this way.
- **Traceability.** Record the triggering correction and the relationship
  from each affected old case to the new scopes even before their cases
  exist. Preserve case links as they become available for replacements,
  splits and mergers. Never infer that all cases in a season are related.
- **Independence.** Process old reviews and new cases in either order.
  Recheck exact sources at submission and approval, including intervening
  corrections. Approval or disposition of one case never resolves another.
  Preserve season isolation, audit, history and atomicity under D084/D096.
- **Readiness.** Block D073 confirmation until every current obligation
  has an applicable approved order and every outstanding historical review
  is resolved. Pending case counts alone are insufficient. D126 notices
  track current unresolved groups. Retain other summary and closure gates.

### D131 - Season summary Draft readiness

**Confirmed** on 2026-12-28 under [Q141-A](../README.md#q141---season-summary-draft-readiness).
[ADR 0014](../../docs/adr/0014-shared-ranks-and-individual-awards.md#q141---season-summary-draft-readiness)
records the alternatives and rationale.

**Read-only assessment.** An authorized Season Manager may inspect readiness
at any time, including before results exist and while Closed. Show the count
of Official Results against scheduled regular-season matches, unresolved
ranking obligations and reviews, pending corrections, eligibility holds and
missing or unavailable sources. Distinguish unavailable facts from verified
zero counts. A read creates neither a case nor a version and performs no
business mutation.

**Creation gates.** Require all ten conditions for an initial or successor
BM5.3 Draft at the time of the write.

1. The actor currently holds Season Manager authority for the selected season.
2. The season is Open.
3. Every scheduled regular-season match has a valid current Official Result.
4. All current consequential ties are resolved, including obligations detected
   before a case is opened.
5. No historical ranking-resolution review remains open under D127–D130.
6. No official-result or ranking-resolution correction proposal is pending.
7. No unresolved D110 eligibility-impact review exists, even without pending UC19.
8. Required sources and statistical projections are available, complete,
   consistent and scoped to this season.
9. The system can derive every BM5.3 field. No positive award recipient,
   a skipped podium rank and zero relegations under R=0 are valid outcomes.
10. The season's summary case has no version Pending confirmation. Apply
    [D132](#d132---single-active-summary-version-and-preparer) as well to prevent duplicate active Drafts.

**Creation and later checks.** In a synchronized, season-scoped write,
derive the summary on the server and retain its snapshot, exact D073 source
basis, creator and creation time. Reject manual aggregate overrides. A Draft
has no confirmed effect. D073 successor reasons and history still apply.
Recheck authority, applicable readiness conditions and source basis at
submission, confirmation and reconfirmation. At confirmation check the
exact pending version itself. Reject stale sources and competing changes.

**Closure boundary.** D074 closure-only prerequisites, including ended
playing-registration intervals, do not gate Draft creation. Summary creation
or confirmation never closes the season.

### D132 - Single active summary version and preparer

**Confirmed** on 2026-12-28 under [Q142-A](../README.md#q142---single-active-summary-version-and-preparer).
[ADR 0014](../../docs/adr/0014-shared-ranks-and-individual-awards.md#q142---single-active-summary-version-and-preparer)
records the alternatives and rationale.

- **Concurrency limit.** Each season's single D073 summary case may contain
  at most one version across Draft and Pending confirmation combined. A
  submitted version occupies the same place until decided or withdrawn.
  Retain confirmed, returned, withdrawn and other concluded versions.
  A still-valid confirmation remains effective alongside an eligible D073/D131
  successor Draft or pending proposal.
- **Preparation.** The creator is the sole preparer of that Draft. Only
  that person may perform permitted preparation actions and submit it, and
  only with current authority for the season and the applicable D131 checks.
  Other assigned Season Managers may view it within scope. Viewing adds no
  editor membership and grants no right to edit or submit on another's behalf.
  No preparer can override server-derived aggregates.
- **Independence.** Preserve D095 editor history. Exclude the preparer and
  every editor of the version from confirming it. A viewer who meets all
  other conditions may independently confirm after submission. Confirmation
  and reconfirmation remain nondelegable.
- **Creation and retry.** Synchronize the season and case, including first
  creation, and recheck authority, Open state, D131 and active versions
  within the transaction. Concurrent or repeated creation must never
  overwrite another Draft, create duplicates or consume an extra business
  version number. Report a competing creation as a conflict with permitted
  access to the existing Draft. Preserve isolation between seasons.
- **Interrupted preparation.** Loss of authority blocks further actions.
  Preserve the Draft, preparer and history. No automatic reassignment,
  in-place preparer substitution, silent deletion or submission by a
  replacement is permitted. Follow [D133](#d133---controlled-summary-draft-withdrawal) for controlled recovery.

### D133 - Controlled summary Draft withdrawal

**Confirmed** on 2026-12-28 under [Q143-A](../README.md#q143---controlled-summary-draft-withdrawal).
[ADR 0014](../../docs/adr/0014-shared-ranks-and-individual-awards.md#q143---controlled-summary-draft-withdrawal)
records alternatives and rationale.

- **Authority.** In an Open season, the preparer or another currently
  assigned Season Manager may end an unsubmitted BM5.3 Draft. The preparer
  need not have lost access. This action is nondelegable and requires no
  independent approval. Administrative authority alone grants no access.
  It does not permit editing or submitting another person's Draft.
- **Intent.** Identify the exact Draft and original preparer, require a
  reason from every actor and obtain explicit confirmation. A cancellation
  of the prompt leaves the Draft unchanged.
- **Execution.** Synchronize with submission, other withdrawals, authority
  changes and season closure. Recheck current authority, Open state, season,
  case, version, expected revision and unsubmitted Draft state at the write.
  Allow only one transition. If submission wins, reject Draft withdrawal.
  If withdrawal wins, reject submission. Roll back on required audit failure.
- **History.** Record withdrawal of the Draft separately from withdrawal
  after submission, even if both use Withdrawn. Retain the actor, time,
  reason, original preparer, version number, snapshot, sources and editor
  history. Preserve any valid current confirmation. Do not rewrite content,
  transfer ownership or alter a Pending confirmation through this action.
- **Independent gates.** Ending the Draft does not require D131 readiness.
  A stale source or pending UC19 need not prevent withdrawal. Never create
  a replacement automatically. An authorized manager must explicitly request
  a new version under D131/D132, with a fresh server calculation from current
  official sources, a new version number, its own preparer and editor history.
- **Independence by version.** Preparing or ending an earlier Draft alone
  does not make someone an editor of its successor. Check current rights and
  exclude the successor's preparer and all its editors from confirming it,
  including a withdrawing manager who subsequently prepares that successor.

### D134 - Stale summary Drafts

**Confirmed** on 2026-12-28 under [Q144-A](../README.md#q144---stale-summary-drafts).
[ADR 0014](../../docs/adr/0014-shared-ranks-and-individual-awards.md#q144---stale-summary-drafts)
records the alternatives. This rule applies to unsubmitted BM5.3 Drafts.

- **Compare exact sources.** Check the stored D073 regulation version,
  current Official Result version references, applicable ranking-resolution
  versions and statistics revision against the selected season's current
  basis. Check outstanding proposals and review holds separately. Equal
  displayed totals cannot establish an unchanged basis.
- **Changed basis.** Identify the Draft as stale and reject submission,
  including when UC19 replaces an official report without changing the score
  or an approved ranking version changes without altering the order. Preserve
  the snapshot. Neither a manual refresh nor an automatic rebuild may replace
  the basis in that version. The Draft still occupies the D132 active slot.
  Withdraw it explicitly under D133 before requesting a newly aggregated
  successor under D131/D132. Never create the successor automatically.
- **Temporary block.** Keep the Draft and block submission during a pending
  correction or unresolved eligibility review. Once all blockers clear,
  the original preparer may submit the same Draft only after a fresh check
  of authority, applicable D131/D132 conditions and exact unchanged sources.
  A withdrawn or rejected proposal or verified no-impact finding alone
  neither makes the Draft stale nor establishes that all gates pass.
- **Unavailable sources.** Block operations requiring verification while
  the basis cannot be checked. Preserve the snapshot and report the problem.
  An unavailable read proves neither change nor equality. Recheck on recovery.
  D133 withdrawal remains independent of summary creation readiness.
- **Other states.** Submitted content remains immutable under D073. D110
  and D112 continue to govern confirmed summaries.

### D135 - Season summary viewing and XLSX export

**Confirmed** on 2026-12-28 under [Q145-A](../README.md#q145---season-summary-viewing-and-xlsx-export).
[ADR 0014](../../docs/adr/0014-shared-ranks-and-individual-awards.md#q145---season-summary-viewing-and-xlsx-export)
records the alternatives. Apply UC22 seasonal authority to each view and
download, including direct requests and Closed seasons.

| BM5.3 version or condition | Authorized internal view | XLSX for that version |
|---|---|---|
| No version yet | D131 readiness | Block |
| Draft or Pending confirmation | Preview with state for preparation or review | Block |
| Stale Draft | Preserved snapshot with warning | Block |
| Returned, Withdrawn or superseded confirmation | Labeled history with traceability | Block |
| Current valid Confirmed version, Open or Closed | Confirmed snapshot | Allow |
| Needs reconfirmation | Outdated snapshot with warning | Block |
| Unresolved D110 eligibility review | Preserved snapshot with review warning | Block |

- **Source.** Export only the current valid Confirmed version from its exact
  immutable snapshot. Verify its current identity, official basis, integrity
  and holds. Reject a request for an ineligible version. Never substitute
  another version or publish recalculated values under an old confirmation.
  Fail closed if required verification is unavailable or inconsistent.
- **Pending work.** A successor Draft or pending summary proposal leaves a
  still-valid current confirmation exportable. Pending UC19 alone does not
  replace an Official Result or invalidate the confirmed snapshot. Check
  independent blockers even while those proposals are pending.
- **Recovery.** A changed official basis blocks export until independent
  confirmation of a valid successor, even with equal totals. An unresolved
  eligibility review blocks export even without pending UC19. Restore export
  of the unchanged confirmation only when D112 permits restoration and all
  other export checks pass. Retain the D074 right to export a valid current
  confirmation while Closed.

### D136 - Competition report dates

**Confirmed** on 2026-12-28 under [Q146-A](../README.md#q146---competition-report-dates).
[ADR 0014](../../docs/adr/0014-shared-ranks-and-individual-awards.md#q146---competition-report-dates)
records the alternatives and rationale.

- **Common rule.** The server determines the calendar date of the relevant
  event in Asia/Ho_Chi_Minh under D024. Preserve that date across preview
  and XLSX under TT-04 without device-zone conversion or manual override.
  Presentation formatting belongs to Plan. Add no business fields.
- **BM5.1 and BM5.2 Date.** Use the date the system aggregates the selected
  report for preview. A download requested on a later Vietnam calendar day
  requires a new preview, even if the statistics have not changed. Do not
  silently change the date on export. UC22 adds no historical date selector
  for reconstructing past standings or goalscorer lists.
- **BM5.3 Report date.** Set the version's report date on successful Draft
  creation under D131. Preserve it through submission, confirmation and
  every download of that eligible version under D135. Reopening the season
  alone leaves the date intact. Each successor takes its own Draft creation
  date. Retain confirmation time and action history separately under
  D073/D094. The BM5.1/BM5.2 midnight rule does not redetermine this date.

### D137 - Preview consistency and XLSX release

**Confirmed** on 2026-12-28 under [Q147-A](../README.md#q147---preview-consistency-and-xlsx-release).
[ADR 0018](../../docs/adr/0018-xlsx-create-only-data-exchange.md#q147---preview-consistency-and-xlsx-release)
records the alternatives and rationale. This applies to all three UC22 reports.

Bind the user's export confirmation to the selected season, report type,
reviewed content and official basis. Verify the basis on the server.
Changes unrelated to this report's content, official basis or eligibility,
including changes in another season, do not invalidate it.

| Report | Relevant basis beyond season and type |
|---|---|
| BM5.1 | D136 Date, current official references, statistics revision, ranking rules, applicable orders, affected groups and D126 notices |
| BM5.2 | D136 Date, current official references, statistics revision, historical scoring and registration contexts under D122–D124 |
| BM5.3 | Exact current confirmed version, immutable snapshot including Report date, official basis, validity and review holds under D135 |

1. Before generation, check current session, seasonal authority, the reviewed
   basis and the applicable D124–D126, D135 and D136 conditions.
2. Generate the complete authorized workbook from one consistent view.
   Preserve all rows, fields, associations and notices. Use literal safe cells,
   bounded memory and resources, protected temporary storage if needed and
   cleanup on success or failure. Never expose internal files at public URLs.
3. Immediately before releasing any XLSX bytes, make a final synchronized
   decision against current authority, basis, eligibility, date and workbook
   completeness. A preview or earlier successful check reserves no access.
   Crossing Vietnam midnight before release requires a new BM5.1/BM5.2
   preview. BM5.3 retains its version date.
4. Withhold the workbook on failure. Deny expired or revoked access without
   revealing protected data. On relevant change, require a fresh preview
   and explicit export confirmation once eligible. Never silently substitute
   a version, refresh the file or serve stale output. Unavailable sources
   and generation errors must be reported without partial success.
5. The final decision is the release boundary. Later changes do not recall
   a valid release or require business locks throughout network transfer.
   Retain HQ-04 including consistency checks and generation. D091's import
   row limit and 30-minute import preview lifetime do not apply.

## Derived REST and DTO contract map

This table derives routes/input groups from approved D001-D085 and this document's owning UCs; it is a technical design draft, not controller/DTO code or a generated feature Specification. Routes are relative to /api/v1. Braced segments are path parameters, not unrestricted operations: every action is explicitly allowlisted. Unspecified field lengths, enum spellings and detailed per-role/error mappings remain in the open register.

| UC | Route/operation family | Input/output contract | Binding checks |
|---|---|---|---|
| UC21 | GET /public/seasons/{seasonId}/matches; GET /public/matches/{matchId} | Allowlisted season/round/club filters and public match fields; internal report views stay in the results module. | D032/D063; unofficial score/report data is not exposed. |
| UC22 | GET /seasons/{seasonId}/reports/{reportType}; GET /seasons/{seasonId}/reports/{reportType}/export; POST /seasons/{seasonId}/ranking-resolutions; POST /seasons/{seasonId}/summary-versions | reportType allowlists BM5.1-BM5.3. Bind export to the reviewed report, exact applicable version and server-verified preview basis. Explicit version-scoped submit/approve/confirm/return/withdraw commands. Distinguish D071 orders from D128 dispositions. | D070-D073/D078/D128. Apply D135–D137 before generation and at release. Withhold XLSX bytes on failed verification or relevant change. Authorized success is binary. Summary and disposition calculations are server-derived. No aggregate override or disposition rank input. |
| UC23 | GET /public/seasons/{seasonId}/clubs; GET /public/seasons/{seasonId}/players; GET /public/seasons/{seasonId}/standings; GET /public/seasons/{seasonId}/player-statistics; GET /public/seasons/{seasonId}/dashboard | Permitted filters/pagination and seasonal profile/statistical views; dashboard DTO has D068 counters, preview blocks and successful-load metadata. | D032/D066/D068/D069/D083; exact detail-route names can be elaborated without changing access/snapshot rules. |
| UC24 | GET/POST /seasons/{seasonId}/news; POST /news/{newsId}/versions; PATCH /news-versions/{versionId}; POST /news/{newsId}/{action} | title/bodyText, season, draft revision and chosen content version; PATCH accepts Draft versions only. Editing Published content requires a successor Draft through POST /news/{newsId}/versions; publication and withdrawal remain explicit actions, with required withdrawal reason. | D077; managers can self-publish within assigned season, including Closed seasons; no season-independent news. |
| UC25 | GET /public/seasons/{seasonId}/news; GET /public/news/{newsId} | Current permitted published version only: title/bodyText/season/publishedAt; newest current publication first. | D077; drafts, withdrawn history, staff-account details and internal reasons remain restricted. |

All mutations validate their operation-specific allowlist; editable aggregates use expectedRevision, approval targets identify submittedVersionId as appropriate, and critical commands carry Idempotency-Key under D084. JSON replies follow D085; file bytes are the documented exception. requestId identifies an HTTP attempt, not a business command. These names elaborate the approved contract without adding business permissions or exposing CLI bootstrap/recovery over HTTP.

## D096 execution authority and transaction matrix

Read this with the existing route/DTO map and [shared D096 contract](../design/architecture.md#d096---api-execution-synchronized-csrf-and-transaction-contracts). The rows derive existing rights, not new grants. Each handler binds its exact action/version/revision, field allowlist and safe response to these gates. R denotes a critical D084 receipt-bearing command; ordinary draft edits still use expectedRevision. System Administrator is not implicit business authority; Season Manager means the assigned-season role.

| UC | Authority and permitted action family | Final state/scope checks and atomic effects |
|---|---|---|
| UC21 | Public Viewer for published match/result lookup; internal report data uses owning results permissions | GET safe field projection. Explicit published match state and current Official Result only; no pending score/correction/reference leak. |
| UC22 | Assigned Season Manager for report/export and ranking, disposition or summary preparation. Only the D132 preparer may prepare and submit an existing summary Draft. D133 permits a separate controlled withdrawal by any assigned Season Manager. Independent assigned Season Manager for approval or confirmation. | R for resolution approval (including D128 disposition) and summary confirmation. Check exact sources, D071 group eligibility or D128 absence of the corresponding tie, D131/D132 summary gates, editor exclusion and nondelegability. Apply D133 withdrawal checks independently of creation readiness. Commit disposition, scoped block release, history, audit and receipt atomically. BM5 XLSX under D078/D091. Public lookup grants no internal bulk export. |
| UC23 | Public Viewer for permitted club/player/standings/statistical lookup; internal profile/history reads follow D033/D034 | GET field projection and D094 current media scope; D068 Dashboard reuses permitted official data and explicit Loading/Empty/Error. Date of birth remains the approved public exception, not full registration/evidence access. |
| UC24 | Assigned Season Manager prepares/publishes/revises/withdraws seasonal news | R for publication/withdrawal. D077 explicitly allows self-publication and Closed-season news work; no independent approver or delegation is added. Exact version/current-publication/audit updates remain atomic. |
| UC25 | Public Viewer reads current published news | GET current published version/title/body/season/publication time only. Draft/withdrawn/internal actor/reason/history content is excluded. |
