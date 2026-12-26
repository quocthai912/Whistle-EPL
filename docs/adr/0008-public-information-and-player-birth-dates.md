# ADR 0008 - Public information boundary including player dates of birth

Current package approval: [Q98 approved v2](../../context/README.md#q98---whole-package-approval). Earlier pending/open statements below are historical interview evidence; current rules remain in their linked owners.

This ADR records decisions and rationale; authoritative current rules are owned by [D032](../../context/use-cases/publication.md#d032---public-information-boundary-including-player-dates-of-birth), [D033](../../context/use-cases/publication.md#d033---internal-viewing-follows-business-responsibility). Historical open-point notes do not reopen subsequently confirmed policy.

**Status:** accepted. **Approver:** Team Leader. **Date:** 2026-10-25 (Asia/Bangkok). **Interview:** Q32, modified option A; Context decision [D032](../../context/use-cases/publication.md#d032---public-information-boundary-including-player-dates-of-birth).

O04 highlights the tension between lookup forms BM4.2/BM4.3 (PDF pp.8-9) and BM-05/section 1.2.5.3 (pp.21/23). The Team Leader selected Q32 option A with the explicit addition that players' full dates of birth are public. Public seasonal lookup therefore includes season information, participating club name/abbreviation/coach/home ground/valid player count, player name/birth date/nationality/position/club/shirt number/registration category, published schedules, confirmed scores, official standings/goalscorers/clean-sheet statistics and published news. Detailed fields are listed in [D032](../../context/use-cases/publication.md#d032---public-information-boundary-including-player-dates-of-birth).

Representative information, contacts, training/homegrown evidence, application/review content, drafts, unconfirmed results, change reasons and system logs remain internal with appropriate access. Unapproved fields remain internal. The approved exception covers birth dates within public seasonal player lookup, not access to all underlying profiles/applications. Q32's alternative of publishing representative names was not selected.

V1 BM-05 records birth dates as requiring appropriate authority. This is an explicit Team Leader-approved v2 change to that source-derived default, not an assertion that v1 already authorized public birth dates. Preserve v1's source transcription and approval; subsequent specifications and acceptance must trace the exception while retaining other protection requirements and thresholds. Backend public UI/API data and any files intended for public use must follow the same scope. No public-export feature is implicitly approved. [D033](../../context/use-cases/publication.md#d033---internal-viewing-follows-business-responsibility) below settles responsibility-based internal viewing; field/API/export schemas, log payloads, news fields, publication defaults and lookup eligibility details remain open.

## Responsibility-based internal viewing

**Status:** accepted. **Approver:** Team Leader. **Date:** 2026-10-25 (Asia/Bangkok). **Interview:** Q33, option A; Context decision [D033](../../context/use-cases/publication.md#d033---internal-viewing-follows-business-responsibility).

| Internal group | Authorized role in the assigned season |
|---|---|
| Club participation applications, representatives and contacts | Season Manager; Registration Officer |
| Player registration records and homegrown evidence | Season Manager; Registration Officer |
| Draft schedules and unapproved adjustments | Season Manager; Scheduling Officer |
| Match reports, unofficial results and correction proposals | Season Manager; Results Officer |
| Proposed regulation changes | Season Manager; staff with corresponding [D019](../../context/design/access-control.md#d019---first-version-delegation-operation-and-recipient-role-matrix) delegation |
| Account administration and system-wide log search | System Administrator under UC03/UC04 |

Multiple roles contribute only their assigned seasonal viewing scopes. Delegation adds data necessary for its operation. Eligibility-dependent functions can receive the check result and necessary reasons without receiving all source records. System administrators do not automatically receive every business-profile screen. Object history follows object access scope; UC04 remains the system-wide log-search function, with detailed payload fields still to be decided.

Allowing every seasonal business role to view all internal data was considered. The Team Leader chose responsibility-based data access with server-side UI/API checks. Shared master-record management, detailed fields/API/export schemas, log/history payload filtering and remaining read/write action permissions remain open. [D032](../../context/use-cases/publication.md#d032---public-information-boundary-including-player-dates-of-birth)'s public player-birth-date exception is retained. See [Context v2 D033](../../context/use-cases/publication.md#d033---internal-viewing-follows-business-responsibility).

### D032 english evidence

Current policy owner: [D032](../../context/use-cases/publication.md#d032---public-information-boundary-including-player-dates-of-birth). Historical interview metadata follows; earlier open-point notes are evidence of that interview round, not the current unresolved-work register.

- **Status:** CONFIRMED by Team Leader on 2026-10-25 (Asia/Bangkok).

- **Confirmation evidence:** In response to Q32, the Team Leader selected option A with the explicit addition that player dates of birth are public information.

- **Source:** O04; BM4.1-BM4.4, PDF pp.8-9; QĐ4.1-QĐ4.6, p.9; BM-05 and §1.2.5.3, pp.21/23; UC15/UC21/UC23/UC25.

- **Alternatives/basis:** Q32 A kept representative information and birth dates internal; B would additionally publish representative names. The Team Leader instead approved modified A with player birth dates public while representative information stays internal. No other exception was approved.

- **Record:** [ADR 0008](0008-public-information-and-player-birth-dates.md).

- **Affected Phases:** PHASE 1 data-access boundaries, PHASE 3 profiles/registration, PHASE 6 public lookup, PHASE 7/PHASE 9 file scopes, PHASE 8 publication and PHASE 10 verification. No Phase status changes.

- **Follow-up:** [D033](../../context/use-cases/publication.md#d033---internal-viewing-follows-business-responsibility) settles the internal viewing groups by responsibility. Field-level API/export schemas, log payloads, detailed news fields, publication defaults and public lookup eligibility details remain open. O04 is only partially settled.

### D033 english evidence

Current policy owner: [D033](../../context/use-cases/publication.md#d033---internal-viewing-follows-business-responsibility). Historical interview metadata follows; earlier open-point notes are evidence of that interview round, not the current unresolved-work register.

- **Status:** CONFIRMED by Team Leader on 2026-10-25 (Asia/Bangkok).

- **Confirmation evidence:** In response to Q33, the Team Leader selected option A: “Tôi chọn A.” (“I choose A.”), including the matrix and accompanying limits.

- **Source:** O04/O08; BM-02/BM-05/BM-06, PDF pp.23-24; UC03/UC04, registration/scheduling/results UCs; [D003](../../context/use-cases/administration.md#d003---season-scoped-business-permissions)/[D004](../../context/use-cases/administration.md#d004---multiple-business-roles-in-the-same-season)/[D019](../../context/design/access-control.md#d019---first-version-delegation-operation-and-recipient-role-matrix)/[D032](../../context/use-cases/publication.md#d032---public-information-boundary-including-player-dates-of-birth).

- **Alternatives/basis:** Responsibility-based viewing versus all business roles seeing all internal seasonal data while writes/approvals remain separate. The Team Leader chose data scope aligned with responsibilities and server-side UI/API checks.

- **Record:** [ADR 0008](0008-public-information-and-player-birth-dates.md#responsibility-based-internal-viewing).

- **Affected Phases:** PHASE 1 authorization/log access, PHASE 2-PHASE 5 business records, PHASE 6 lookup, PHASE 7-PHASE 9 internal output and PHASE 10 access verification. No Phase status changes.

- **Follow-up:** [D034](../../context/use-cases/administration.md#d034---separately-assigned-shared-master-record-management-permissions) settles separate shared-master management permissions. Detailed field/API/export schemas, log/history payload filtering and remaining read/write action matrices stay open. Existing [D032](../../context/use-cases/publication.md#d032---public-information-boundary-including-player-dates-of-birth) public player birth dates remain public.

## Q68 - Shared public season dashboard

**Status:** accepted. **Decision:** D068 / DASHBOARD-01. **Approval evidence:** The Team Leader explicitly approved option A and the entire proposed package: "Tôi chọn A cùng toàn bộ gói trên." The current owner is [D068](../../context/use-cases/publication.md#d068---public-season-overview-dashboard).

Choose one public season overview for guests and signed-in users, retaining internal work in authorized business screens, rather than adding a separate internal work-queue dashboard. This reduces first-version authorization/UI/testing scope while preserving operational links. The approved package defines state-aware counters, official-only results/statistics, schedule/result/standings/leader/news previews, profile navigation, responsive baseline layout, explicit refresh and per-block loading/empty/error/retry behavior. Continuous updates and external football APIs are unnecessary. Final visual details and implementation contracts do not imply a new UI library or whole-package approval.

## Q77 - Season-scoped news and announcements

**Status:** accepted. **Decision:** D077. The Team Leader selected Q77 option A ("Tôi chọn A."), approving the full common package. Current policy is owned by [D077](../../context/use-cases/publication.md#d077---season-scoped-versioned-news-publication).

Choose mandatory season association instead of adding season-independent news and a global publication permission. This reuses seasonal Manager authority and public lookup/Dashboard scope, accepting no general unscoped news in the first version. Managers may publish their own preparation; publication/withdrawal remains nondelegable. Use plain text and versioned publication, retaining the current public version while a replacement is draft, requiring explicit withdrawal/republication, and preserving previously published history. Authorized news management remains possible in Closed seasons without reopening or changing sporting records. Exact technical contracts remain open; no rich-text/image-upload library, new UC or whole-v2 approval is selected.

## PHASE 6 preparation extension - Q122-Q124

**Status:** accepted for these individual decisions only. **Approver:** Team Leader. **Date:** 2026-12-15 (Asia/Bangkok). **Actual approval:** "Tôi đồng ý Q122-A, Q123-A và Q124-A. Hãy cập nhật tài liệu và tiếp tục vòng grilling tiếp theo."

This extension records separately approved public lookup scope choices after Q98/Q121. It neither retroactively expands those approvals nor completes the PHASE 6 preparation interview. Rules are owned by D113-D115 in Publication, not this evidence record. The user expressly authorized documenting these decisions and continuing grilling; no Specification, Plan, Tasks, source implementation, migration, Git publication or software acceptance follows.

The three choices extend this existing public-information/dashboard ADR because they define consequential public discoverability, personal-data timing/seasonal identity presentation and staged acceptance boundaries. They are costly to change once clients/acceptance depend on them, require rationale and reflect real alternatives. This does not create one ADR per filter or other minor implementation detail, and does not supersede D032/D033/D059/D068/D077/D083/D094 outside the explicitly approved refinements.

### Q122 - Public season discovery and default selection

**Decision:** D113; Q122-A accepted. **Canonical owner:** [D113](../../context/use-cases/publication.md#d113---public-season-discovery-and-default-selection).

**Context/problem:** BM4.1 and UC15/UC21/UC23 require season-scoped lookup/default flows. D032 permits season metadata, D074 retains Closed lookup, and D077 permits news before participation/schedule availability. Internal season selectors are access-scoped and cannot simply be exposed. Neither a public season hiding gate nor the date-based default had been selected.

**Alternatives:** A exposes only D032-safe metadata for all created seasons and uses the approved date-aware default; B always chooses the newest startDate, including an empty future season; C hides seasons until participation approval. The Team Leader chose A. It avoids a new publication workflow and pre-participation news discoverability conflict, while accepting that empty/future seasons can be publicly selected.

**Decision/rationale:** Explicit URL selection wins. Otherwise use latest startDate not after today's D024 date, or earliest future startDate when none has begun, with code/stable-identity ties. All created seasons, including empty and Closed, remain discoverable; child sources retain their own publication/integrity rules. An invalid explicit target is not replaced silently. Dates used for lookup do not change Open/Closed business lifecycle.

**Consequences/constraints:** Public selection needs a dedicated safe read projection; no internal capability, contact, application or unpublished source payload may leak. Empty metadata is visible intentionally, but missing/unavailable sources must not produce false zero counts. This preserves internal selector permissions and requires no operational migration, new service or library. It changes PHASE 6 discovery/default contracts and must remain compatible with PHASE 8 news discovery and PHASE 10 integration.

**Verification implications:** Date-boundary and equal-start oracles, past/future/Closed/empty seasons, explicit URL precedence, absent-target errors and independently gated child sources. D024/D032/D074/D077/D085 remain applicable; these checks have not been executed by this approval.

### Q123 - Seasonal player membership and row semantics

**Decision:** D114; Q123-A accepted, explicitly including public confirmed future-effective memberships. **Canonical owner:** [D114](../../context/use-cases/publication.md#d114---seasonal-player-lookup-membership-and-row-semantics).

**Context/problem:** BM4.3 has singular Club/Shirt/Goals columns, while D056/D075 permit transfers, repeated stints, future plans and cancellation; D059 freezes seasonal descriptors and D083 owns player-season totals/historical club contributions. Existing rules did not select the public collection grain or future-plan exposure. A player scoring two goals for A and three for B must not appear to have scored all five for A when filtering A.

**Alternatives:** A uses one player-season entry with included membership contexts and labelled seasonal/club totals; B keeps that grain but hides future plans until effectivity; C returns registration-context rows with separately defined contribution semantics. A avoids duplicated identities/season totals and reuses the existing statistical interpretation. Its cost is public visibility of confirmed plans before playing effectivity and a richer membership presentation.

**Decision/rationale:** Include validated seasonal memberships/current approved corrections, including ended/transferred and confirmed future plans, excluding unvalidated and cancelled-before-effectivity plans. Distinguish clubs, shirt/category, periods/status; do not imply a future plan permits playing now. Club filters select matching distinct players; seasonal official goals stay explicitly seasonal, with separately scoped available club contributions. Repeated stints do not split or duplicate a combined player/club total.

**Security/privacy/invariants:** D032's full-birth-date exception remains limited to approved seasonal lookup. Membership context does not publish evidence, contacts, review actors/reasons, unrestricted master/history payloads or unapproved corrections. D094 public media qualification follows the approved membership scope, including future plans, with current-reference/per-request checks and no-store retained. A cancelled membership alone does not confer access. Historical images remain current by explicit exception; descriptions/statistical facts retain their own snapshots.

**Compatibility/cross-phase effects:** PHASE 3 registration writers/validation/interval quotas and internal APIs are unchanged. PHASE 5 formulas/source ownership and transfer attribution are unchanged. PHASE 6 adds the safe seasonal composition; PHASE 10 retains integrated verification. A membership is not a new persisted authoritative entity or new UC. Representative descriptor/name-search precedence and BM4.2 count timing remain open dependent choices, not implied acceptance of latest master or latest capturedAt.

**Verification implications:** No-appearance players; multiple/adjacent/repeated-club stints; future plans and cancellation; approved correction versus pending proposal; public fields/media; unique pagination rows; five seasonal versus two/three club goals; no invented per-stint statistics. No runtime verification is claimed.

### Q124 - Staged dashboard news availability

**Decision:** D115; Q124-A accepted. **Canonical owner:** [D115](../../context/use-cases/publication.md#d115---staged-dashboard-news-availability).

**Context/problem:** D068 requires up to five published news previews, while PHASE 8 owns UC24/UC25 and the Phase graph allows PHASE 6 after PHASE 5 without PHASE 8. Neither falsely reporting an absent source as empty nor silently implementing news early resolves that boundary honestly.

**Alternatives:** A allows core PHASE 6 acceptance with an explicit unavailable-news capability and retains later preview integration; B blocks PHASE 6 completion until PHASE 8; C brings news-reading scope forward. The Team Leader chose A to retain Phase ownership and avoid an unnecessary dependency, accepting the explicit staged feature/verification obligation.

**Decision/rationale:** The unimplemented source is an unavailable capability, not a successful empty query. Use product wording without internal Phase identifiers and no fake news/broken links. When implemented, apply real published/empty/error/withdrawal rules; preserve independently successful blocks. Full D068 preview and real integration/direct-access checks remain with PHASE 8/10.

**Consequences/security/compatibility:** No UC24/UC25 implementation is authorized in PHASE 6; no published/draft access rule or final first-version requirement is deleted. Later integration must distinguish absent capability from a failing implemented module. Exact visual arrangement still requires later design work. This stages only the news dependency; it neither grants current acceptance nor waives performance/browser/privacy criteria or unrelated operational inputs.

**Verification implications:** Absent/implemented-empty/populated/error states and draft/withdrawal denial, no fabricated data, independent dashboard failures and later real preview navigation. Related decisions: D032/D068/D077/D086 and the Phase ledger; full readiness/shared understanding is still pending.

## PHASE 6 preparation extension - Q125-Q127

**Individual approvals:** CONFIRMED by the Team Leader on 2026-12-15 (Asia/Bangkok). **Actual answer:** "Tôi đồng ý Q125-A, Q126-A và Q127-A. Hãy cập nhật tài liệu và tiếp tục vòng grilling tiếp theo."

Q125-A approves D116 below; Q126-A approves [D117 traversal](../../context/use-cases/publication.md#d117---public-lookup-pagination-after-a-source-change), with its architectural rationale in [ADR 0023](0023-shared-rest-contract.md#q126---public-lookup-pagination-after-a-source-change); Q127-A approves [D118 schedule time matching](../../context/use-cases/scheduling.md#d118---schedule-time-filtering-without-a-current-slot), a minor existing-scope elaboration recorded directly with approval provenance rather than a new ADR. These are individual approvals, not final shared understanding, new software acceptance, implementation or Git publication authority.

### Q125 - Public lookup after a registration is recorded in error

**Status:** accepted. **Decision:** D116. **Owner:** [D116](../../context/use-cases/publication.md#d116---public-lookup-after-a-registration-is-recorded-in-error). **Approval:** Q125-A, the exact answer above. Related: D032/D033/D057/D059/D063/D083/D094/D110/D111/D114 and BM4.2/BM4.3/QĐ4.5/QĐ4.6/BM-05.

**Context/problem:** An approved registration correction can retain workflow VALID/currentValidatedVersion while recording that the registration was erroneous. The playing-validity helper excludes that disposition; result-impact review can meanwhile retain current Official Results/statistics under D063/D111. D114 had not explicitly disposed of this distinct state. Treating workflow validity as public registration validity would expose an invalid membership; deleting official statistics would instead bypass the owning correction process.

**Alternatives:** A excludes that membership as public roster/profile/media eligibility while preserving official statistical output under its existing source authority. B additionally creates a minimal public historical statistical profile with a separate visibility/read contract. The Team Leader chose A, keeping the narrower scope and avoiding an extra profile feature. Silently hiding current official totals was not a valid alternative under unchanged D063/D083/D111.

**Decision/rationale:** Exclude recorded-in-error membership from roster/filter/count/profile/media qualification. A separate qualifying membership can confer its own scope. Preserve current official results/appearances/contributions until valid UC19, with permitted official-source descriptions. Where no membership qualifies, omit out-of-scope profile links and use existing media fallback; statistical presence grants no new profile/media right.

**Security/privacy and invariants:** D033/D094 keep review status/reasons/actors/evidence internal. Do not publish a new eligibility-review notice, repair projections on GET, waive sporting eligibility, erase source/history or reassign goals. Direct profile/media access must enforce the same boundary as UI navigation. Preserve current-image policy for otherwise permitted scope.

**Consequences/compatibility:** PHASE 3 correction behavior and PHASE 5 sporting/statistical authority remain intact. PHASE 6 implements a deliberate distinction between registration-based public lookup and retained official statistics; this can leave an official statistical row without a profile link/image, which is accepted rather than misrepresented as missing statistics. PHASE 10 retains cross-phase verification. Public clients/acceptance depend on this consequential visibility rule; extending ADR 0008 records its non-obvious rationale without creating a standalone ADR for every detail.

**Verification implications:** Erroneous-only versus another valid membership, absent versus retained official appearances, approved versus pending correction, direct-access/media fallback, internal review redaction and UC19 refresh. No source code, migration, new profile, executed test or software acceptance is produced by this record. Q128/Q129 still need answers on representative descriptors/search and count basis.

## PHASE 6 preparation extension - Q128-Q129

**Individual decisions:** CONFIRMED by the Team Leader on 2026-12-15 (Asia/Bangkok). **Actual answer:** "Tôi đồng ý Q128-A và Q129-A. Hãy cập nhật tài liệu và tiếp tục vòng grilling tiếp theo."

These separately accepted refinements extend D114/D116 and the public-information contract; historical Q98/Q121 approvals retain their scope. The reply authorizes documentation and continued review, not final shared understanding, Specification execution, source changes, software acceptance or Git publication. Existing snapshot writers, sporting/statistical interpretation, role boundaries, quotas and original quality requirements remain unchanged.

### Q128 - Representative seasonal player descriptors and name search

**Status:** accepted. **Decision:** D119. **Owner:** [D119](../../context/use-cases/publication.md#d119---representative-seasonal-player-descriptors-and-name-search). **Approval:** Q128-A, exact answer above. Related: BM4.3/QĐ4.1/QĐ4.3/QĐ4.5/QĐ4.6, UC23, D024/D035/D056/D059/D092/D114/D116.

**Context/problem:** A single player-season entry can combine approved memberships with different frozen names/birth dates/nationalities/positions. D059 forbids substituting latest master values but did not select a representative. Termination/plan successors can update capturedAt while keeping old player facts, so latest timestamp is not reliable identity freshness. An approved name from a different club stint can still be the name by which a viewer searches.

**Alternatives:** A selects a temporally relevant included membership and searches current-approved included names; B chooses the most recently confirmed/corrected membership; C adds a membership/as-of selector. The Team Leader chose A to keep a deterministic default and historical-name findability without adding a new control or treating recent bookkeeping as descriptive authority. The cost is that the representative and matched name can differ and require contextual explanation.

**Decision/rationale:** In the selected season, choose an included membership effective at the sampled read instant; otherwise latest begun; if all future, earliest future. Use its current approved snapshot for representative scalar fields and preserve every membership's own facts. Apply D056's half-open interval so the destination is effective at an adjacent transfer boundary. Exact tie-breaks are technical elaboration; invalid source/overlap must not trigger a master fallback.

**Search/privacy/invariants:** Match names across all current-approved included memberships of that season with existing literal NFC/case-insensitive/accent-sensitive semantics. Club-filter membership and name match are independent predicates: filter A can match a name recorded at B. Explain the matched context without exposing private workflow/version data. Exclude superseded/internal/master/other-season and cancelled/recorded-in-error-only aliases. No accent-folding or unrestricted history-search feature is selected.

**Compatibility/consequences:** This representative is a lookup view, not a master rewrite or universal correction of Official Result/statistical-source descriptors. Preserve D059 capture/correction and D116 official-source context. PHASE 3 sources and PHASE 5 formulas remain unchanged; PHASE 6 needs safe snapshot composition and tests, and PHASE 10 retains integration. The representation/search contract is consequential to clients and historical identity interpretation, with real alternatives, so its rationale belongs in this existing public-information ADR rather than a new umbrella ADR.

**Verification implications:** Past/current/future/Closed selection, exact transfer boundary, differing approved descriptors, corrected versus pending/superseded records, A-filter/B-name, explained matched alias, missing/invalid basis and unchanged official-source labels. No implementation/testing/acceptance is implied.

### Q129 - Distinct seasonal registered-player count

**Status:** accepted. **Decision:** D120. **Owner:** [D120](../../context/use-cases/publication.md#d120---distinct-seasonal-registered-player-count). **Approval:** Q129-A, exact answer above. Related: BM4.2/QĐ4.2/UC23, D032/D059/D114/D116/D117.

**Context/alternatives:** The source requires a player count without specifying its time basis. A counts distinct included club-season members, while B counts currently effective squad members and can show zero for Closed seasons. BM1 proposedPlayerCount is neither measure. The Team Leader chose A, aligning with the accepted seasonal club-filter population and preserving historical/future registrations, at the cost of a clearly labelled count that can exceed25 over a season.

**Decision/consequences:** Count each person once for the selected club-season over included ended/transferred/future/U21 memberships; exclude unvalidated/cancelled/recorded-in-error-only bases and statistics-only presence. Label as seasonal registered players, never simultaneous quota usage. Repeated stints do not duplicate a person; a transfer can contribute one person to each relevant club. Compare with UC23 season+club total before additional narrowing filters on the same valid basis. Source failure is not a successful zero. Preserve squad quotas, registration writers, D117 restart semantics and the official statistical boundary.

**Verification/security/compatibility:** Distinct-count oracle, repeated stints, more-than25 seasonal members, U21, Closed/future/ended, cancellation/error correction, valid alternate membership and retained statistics without roster eligibility. No new fields outside the public boundary, migration or quota change is selected. This metric refinement is recorded within the coherent existing lookup approval/rationale; it does not warrant a new standalone ADR. Final independent review/shared understanding remain required.

## Q130 - Final PHASE 6 shared understanding

**Status:** CONFIRMED, Q130-A. **Approver:** Team Leader. **Date:** 2026-12-16 (Asia/Bangkok). **Actual answer:** "Tôi đồng ý Q130-A, xác nhận shared understanding và chốt READY_FOR_SPECIFICATION cho PHASE 6. Hãy cập nhật tài liệu và hoàn tất báo cáo; chưa chạy /speckit.specify."

Following final independent document review, correction and recheck, this confirms the complete synchronized PHASE 6 scope and D113-D120, preserved existing contracts, public/private/source/historical boundaries, unchanged quality requirements and retained operational/later-Phase evidence limits. [Canonical provenance](../../context/README.md#q130---phase-6-final-shared-understanding) and the [final report](../../context/phase-6-readiness.md#specification-readiness-checklist-and-verdict) record READY_FOR_SPECIFICATION for preparation. The frontier is empty and the interview is complete; earlier pending statements in this ADR retain their historical round scope.

This is a human preparation gate, not a new Decision ID or retroactive Q98 approval. It authorizes final documentation/report synchronization only and explicitly requires /speckit.specify to remain unexecuted. It does not approve generated Specification/Plan/Tasks/Issues, implementation/migration, commit/push, Phase completion or software acceptance. PHASE 6 remains NOT_STARTED with original Phase checkboxes/statuses, thresholds and operational/later obligations preserved.

## Q131 - Public U21 category

Accepted 2026-12-18 by the Team Leader under [Q131-A](../../context/README.md#q131---public-u21-category). [D121](../../context/use-cases/publication.md#d121---public-u21-category) refines D032/D114.

The original lookup design grouped homegrown with U21. D054 treats them independently and permits U21 confirmation without a homegrown assessment. Requiring both booleans would reject valid registrations. Publishing even a nullable determination would disclose an internal assessment. The U21-only category satisfies seasonal lookup while keeping the assessment private and preserving the existing registration workflow.
