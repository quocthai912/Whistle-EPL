# Whistle-EPL - Business glossary

One business context with a single English-only glossary in the sole current Context Package; maintain no parallel current-language documents. Definitions describe domain meaning; normative rules and decision evidence are linked to their owners. [Sources](sources.md).

## Competition and organization

**Premier League / EPL**: The English Premier League whose seasonal management is simulated by the system (§1.1 pp.4-5).

**Season**: An organizational unit with a code, name, dates, status, and data/regulations kept distinct from other seasons (§1.3.4.1 p.37).

**Organizing Committee / Season Manager**: The actor managing seasons, supervising business activities, and granting approvals within their authority (§2.1 p.53). “Competition Manager” in UC01 is source terminology, not a seventh actor.

**Club (CLB)**: A football organization with shared identifying information, linked to participation applications for individual seasons (§1.3.4.1 p.37; UC07 pp.82-84). “Team” is the label retained in source forms; use club in explanatory text.

**Stadium**: A match venue with managed information and usage status; multiple clubs may use it (p.37; QĐ2.5).

**Club/stadium discontinuation**: Withdrawal of a club or stadium master from new use while preserving its identity, history and existing approved commitments ([D099](business.md#d099---club-and-stadium-discontinuation-with-controlled-resumption)).

**Club/stadium resumption**: Return of a discontinued club or stadium master to availability for new use under the same identity, distinct from restoring earlier cancelled or rejected business records ([D099](business.md#d099---club-and-stadium-discontinuation-with-controlled-resumption)).

**Home ground**: The stadium registered in a club's seasonal application, used by default when the club is the home team unless the Organizing Committee approves a change (BM1, QĐ2.3).

**Seasonal regulation version**: A distinct full set of regulations for one season whose approved content is retained unchanged as a business reference; changing approved content requires a newly approved version ([D042](use-cases/registration.md#d042---immutable-approved-versions-of-seasonal-regulations), confirmed 2026-10-25).

## Profiles and registration

**Player / Player profile**: An individual and their basic identity record, distinct from registration for a particular club/season (UC09 pp.88-90).

**Club registration application**: A club's participation application for a season, including its representative, coach, home ground, and player list under BM1 (p.37; UC08 pp.85-88). _Avoid_: equating it with the club's master record.

**Seasonal player registration**: A player's registration for a club in a particular season, with a shirt number, registration category, status, and effective period (p.37; UC10 pp.91-94).

**Seasonal player membership**: A club-specific, validated registration context within a player's selected-season lookup, including its recorded period and temporal status ([D114](use-cases/publication.md#d114---seasonal-player-lookup-membership-and-row-semantics)). _Avoid_: equating every membership with current playing eligibility or a separate player identity.

**Registration recorded in error**: A previously validated registration subsequently established through approved correction to have been recorded erroneously, distinct from cancellation of a prospective plan ([D057](use-cases/registration.md#d057---independently-approved-correction-of-validated-registrations); [D116](use-cases/publication.md#d116---public-lookup-after-a-registration-is-recorded-in-error)). _Avoid_: treating retained validation history as valid public membership or an automatic change to an Official Result.

**Player-season lookup entry**: One player's public information in one selected season, bringing together the included club memberships and the explicitly seasonal official goal total ([D114](use-cases/publication.md#d114---seasonal-player-lookup-membership-and-row-semantics)). _Avoid_: treating a club filter as reassignment of the player's whole-season goals to that club.

**Representative seasonal player information**: The approved membership-specific name, birth date, nationality and position used to summarize a player-season lookup entry, while other memberships and Official Results retain their own descriptive context ([D119](use-cases/publication.md#d119---representative-seasonal-player-descriptors-and-name-search)). _Avoid_: a new master identity or a correction of all historical records.

**Seasonal registered-player count**: The number of distinct players with an included registration membership at one club in one season ([D120](use-cases/publication.md#d120---distinct-seasonal-registered-player-count)). _Avoid_: equating this with the current squad, quota occupancy, proposed player list or number of playing stints.

**Official squad list**: The player list subject to default limits of 25 players and 17 players who do not meet the homegrown criteria; eligible U21 players register outside the 25-player limit (QĐ1.2-1.4).

**Player meeting homegrown criteria (Home Grown Player)**: A player satisfying the season’s qualifying training conditions, independent of nationality; source defaults are three seasons or 36 months in the prescribed age period with English/Welsh association clubs (QĐ1.3).

**U21**: A registration category determined by the season's date-of-birth cutoff; do not infer it from age on the current date (QĐ1.4).

**Active registration**: A playing registration effective during the period being examined; a player may have only one such registration at a time in the same competition (QĐ1.5).

**Validated-registration correction**: An independently approved correction of erroneous confirmed registration content, classification or playing intervals, distinct from initial validation and ordinary termination/transfer ([D057](use-cases/registration.md#d057---independently-approved-correction-of-validated-registrations), confirmed 2026-10-25).

**Playing-effective interval**: The period from a validated registration's start, inclusive, to its end, exclusive, which may remain unspecified until termination; confirmed intervals for the same player and competition must not overlap ([D056](use-cases/registration.md#d056---playing-effective-intervals-and-consistent-club-transfers), confirmed 2026-10-25).

**Validated player registration**: A registration confirmed as meeting applicable checks by a Registration Officer under UC10; this confirmation alone does not establish that its playing-effective period includes a particular instant ([D055](use-cases/registration.md#d055---versioned-club-application-and-player-registration-workflows), confirmed 2026-10-25).

**Homegrown verification basis**: The evidence and recorded staff assessment supporting a player's qualifying seasons or months under the season's homegrown conditions, distinct from nationality or U21 status ([D054](use-cases/registration.md#d054---automatic-u21-assessment-and-evidence-based-staff-verification-of-homegrown-status), confirmed 2026-10-25).

**Registration intake window**: A seasonal opening/closing interval for receipt of club applications or player registration/squad changes, maintained separately for those groups ([D053](use-cases/registration.md#d053---registration-windows-receipt-deadlines-and-individual-exceptions), confirmed 2026-10-25).

**Receipt-deadline exception**: An approved waiver of receipt timing for one specified application version, without waiving eligibility, squad limits or conflicting-registration rules ([D053](use-cases/registration.md#d053---registration-windows-receipt-deadlines-and-individual-exceptions)).

## Matches and results

**Match round**: A group of matches identified by season and round number (p.37).

**Match / Match schedule**: A match is associated with a season, round, home team, away team, date/time, stadium, and status; the schedule organizes matches according to the competition format (QĐ2; p.37).

**Match report**: BM3 data containing player appearances, goals, cards, and information supporting result validation; creating a match report does not make the result official (UC16 pp.109-112).

**Recorded match progression**: The recorded fact that a Match has actually begun or ended, distinct from the completeness of its report and the official recognition of its result ([D104](use-cases/results.md#d104---explicit-recording-of-actual-match-progression)). _Avoid_: treating report submission as proof that actual progression was recorded.

**Match progression correction**: A correction of mistakenly recorded actual start/end information, distinct from changing an Official Result or reversing an event that really occurred ([D106](use-cases/results.md#d106---correction-of-mistakenly-recorded-match-progression)).

**Match schedule discrepancy**: An inconsistency between a Match's recorded actual play and its approved schedule history ([D107](use-cases/results.md#d107---actual-time-and-approved-schedule-discrepancy-evidence)).

**Schedule reconciliation**: An explicitly approved disposition of an erroneous later schedule amendment for a Match that actually played under a valid approved schedule basis ([D109](use-cases/scheduling.md#d109---result-approved-reconciliation-of-erroneous-later-schedules)).

**Result eligibility-impact review**: Examination of whether corrected registration or source information affects a recorded Match report or Official Result ([D110](use-cases/publication.md#d110---unresolved-eligibility-impact-review-and-finalization-readiness)). _Avoid_: treating every review as an approved UC19 correction.

**Verified no impact**: An independently decided, evidence-backed finding that corrected source information does not invalidate the assessed report, appearance or sporting facts ([D111](use-cases/results.md#d111---evidence-backed-eligibility-impact-review-disposition)). _Avoid_: an eligibility waiver or a generic completed-review checkbox.

**Eligibility review hold**: A restriction on season-summary and closure readiness caused by unresolved result eligibility impact ([D110](use-cases/publication.md#d110---unresolved-eligibility-impact-review-and-finalization-readiness)).

**Player appearance list**: Players participating in a match, belonging to its two clubs and having valid registrations, with their match positions and shirt numbers (QĐ3.2; p.37).

**Official result / Confirmed result**: A result confirmed by an authorized person after the match ends, used for public information and official statistics (UC18 pp.115-118). _Avoid_: treating a saved match report or UC17 as confirmation.

**Correction of a confirmed result**: A change to an official result with a valid basis, authority, reason, before/after history, and recalculation of dependent data (UC19 pp.118-121).

**Goal event**: An event identifying a player, club, type, and time including regulation/stoppage-time minutes; defaults are A ordinary, B penalty, C own goal, D direct free kick (QĐ3.3-3.4).

**Own goal**: Type C, credited to the opposing team's score and excluded from the player's individual goals tally (QĐ3.4; QĐ5.4).

**Card event**: A yellow or red card associated with a match, player, club, and time; it does not include a separate disciplinary/suspension system (QĐ3.5; pp.38-39).

**Match-event minute**: The main minute plus any separately recorded added time identifying when a goal/card occurred; first-half added time remains part of the first half rather than a second-half minute ([D065](use-cases/results.md#d065---structured-event-minutes-score-checks-and-referee-signature-references), confirmed 2026-10-25).

**Match report version**: A recorded revision within a match's single report case; a submitted revision is preserved unchanged while awaiting confirmation, independently of whether an earlier result remains official ([D063](use-cases/results.md#d063---separate-match-report-version-and-official-result-lifecycles), confirmed 2026-10-25).

**Planned match interval**: The half-open period from scheduled kickoff to planned end, used to check club scheduling conflicts under the season's planning duration ([D061](use-cases/scheduling.md#d061---seasonal-planning-intervals-and-system-wide-schedule-conflict-checks), confirmed 2026-10-25).

**Stadium occupancy interval**: The half-open planned match period extended by the season's preparation and release buffers, used to check stadium allocation conflicts ([D061](use-cases/scheduling.md#d061---seasonal-planning-intervals-and-system-wide-schedule-conflict-checks)).

**Approved stadium allocation**: A published Match's approved use of a Stadium and its planned occupancy interval. An allocation released by approved postponement remains historical evidence rather than a continuing venue commitment ([D103](use-cases/scheduling.md#d103---continuity-of-discontinued-stadium-allocations)).

**Actual kickoff**: The recorded instant when a match actually begins, distinct from its scheduled start and the time its report is entered; it determines the applicable goal/card catalog under [D047](use-cases/results.md#d047---bind-match-event-catalogs-to-recorded-actual-kickoff), confirmed 2026-10-25.

## Aggregation and publication

**Standings (BXH)**: Seasonal club performance calculated from official results, including matches, wins, draws, losses, goals for, goals against, goal difference, points, and rank (BM5.1; QĐ5).

**Initial standings**: The standings of approved clubs before the season's first Official Result, with all totals at zero and every club sharing rank 1 ([D125](use-cases/publication.md#d125---initial-bm51-standings)).

**BT / BB / HS**: BM5.1 source labels for goals for, goals against, and goal difference respectively; goal difference equals goals scored minus goals conceded (QĐ5.2).

**Goalscorers List entry**: One player's positive season total of valid individual goals, with each scoring club paired with the player's recorded U21 status for the corresponding registration ([D122](use-cases/publication.md#d122---bm52-scorer-rows-across-clubs), [D123](use-cases/publication.md#d123---bm52-historical-u21-category), [D124](use-cases/publication.md#d124---bm52-empty-exports)).

**Top scorer**: The award for players with the highest valid seasonal goal total; players tied for the highest total share it, excluding own goals (QĐ5.4).

**Clean sheet**: An official match in which the club concedes no goals, credited to the goalkeeper identified from the appearance list; goalkeeper substitutions are not considered in the current scope (QĐ5.7).

**Golden Glove**: The seasonal award for the highest positive goalkeeper clean-sheet total; equal highest totals share the award ([D066](use-cases/publication.md#d066---shared-standings-ranks-and-shared-individual-awards); QĐ5.7).

**Season summary report**: BM5.3, confirmable only after all match results are available and necessary ranking decisions are resolved (QĐ5.5).

**Competition news and announcements**: Content managed by the Organizing Committee; only published content is publicly visible (UC24-UC25 pp.134-139).

**Season regulations**: Business conditions applicable to a season, with approval authority and effective dates (QĐ6; UC06).

**Change history / Activity log**: Traceability information identifying the person, time, action/object, and before/after content of important changes, accessible only with appropriate permissions (p.38; BM-06). The two source terms have related scopes but do not necessarily require a single technical mechanism.

**Shared standings rank**: A sporting rank held jointly by clubs equal on all applicable main criteria, with subsequent ranks skipped according to group size; display order within the group does not break the tie ([D066](use-cases/publication.md#d066---shared-standings-ranks-and-shared-individual-awards), confirmed 2026-10-25).

## Authority and information scope

**Business delegation**: Authority for a specified business operation, season and validity period, distinct from assigning an entire role ([D013](design/access-control.md#d013---action-scoped-seasonal-and-time-bounded-business-delegation)).

**Direct business authority**: Authority held directly through the applicable seasonal role rather than received through delegation ([D015](design/access-control.md#d015---single-level-delegation-based-on-direct-role-authority)).

**Personal internal account**: The single account assigned to one internal staff member across the system, carrying their applicable roles and seasonal assignments rather than being shared with others ([D031](use-cases/administration.md#d031---one-personal-internal-account-per-person), confirmed 2026-10-25).

**Public competition information**: Competition information approved for unauthenticated viewing within the seasonal/publication scope, including player dates of birth under the Team Leader's v2 decision ([D032](use-cases/publication.md#d032---public-information-boundary-including-player-dates-of-birth), confirmed 2026-10-25).

**Internal competition information**: Competition administration, application and personal information outside the approved public scope, accessible only with the applicable authority ([D032](use-cases/publication.md#d032---public-information-boundary-including-player-dates-of-birth)). Viewing follows the responsible role and season rather than login alone ([D033](use-cases/publication.md#d033---internal-viewing-follows-business-responsibility)).

## Managed media

**Club logo**: The current visual identity managed with the shared club master, displayed consistently even in old-season views with fallback when unavailable; other historical club facts remain independently preserved ([LOGO-01](design/media.md#logo-01---approved-logo-design)).

**Player profile image / Portrait**: The current managed image associated with a player master, displayed even in old-season views alongside the applicable seasonal registration information, with fallback when unavailable ([D069](design/media.md#d069---managed-player-portraits-with-current-image-display)).

## Season presentation

**Postponed match**: A not-yet-started match recorded as unable to proceed under its published schedule, distinct from a started/interrupted or permanently cancelled match ([POSTPONE-01](use-cases/scheduling.md#postpone-01---first-version-match-postponement)).

**Season Overview Dashboard**: A shared public overview of a selected season, its official competition statistics and related navigation ([DASHBOARD-01](use-cases/publication.md#dashboard-01---season-overview-dashboard)).

**Head-to-head tied group**: Clubs equal after the main ranking criteria whose mutual match results provide the basis for additional season-end ranking comparisons ([D070](use-cases/publication.md#d070---fixed-group-season-end-head-to-head-calculation)).

**Playoff scope**: The season, clubs still tied after head-to-head comparison, positions to decide and stakes that together identify one required playoff ([D130](use-cases/publication.md#d130---ranking-resolution-case-identity)).

**Ranking-resolution case**: The history of proposed and approved orders and review decisions for one playoff scope. A playoff can be required before anyone opens its case ([D130](use-cases/publication.md#d130---ranking-resolution-case-identity)).

**Playoff evidence**: The recorded facts and original report or decision reference supporting the outcome of a real playoff for specific clubs, positions and stakes ([D071](use-cases/publication.md#d071---approved-playoff-based-ranking-resolutions-within-uc22), [D129](use-cases/publication.md#d129---reuse-of-playoff-evidence)).

**No longer required**: An independently approved conclusion that a suspended playoff order is no longer needed because the corresponding consequential tie has disappeared ([D128](use-cases/publication.md#d128---ranking-resolution-no-longer-required)).

**Sporting basis of a ranking resolution**: The seasonal rules, official match facts, tied groups, ranking values, positions and stakes that establish the need for a particular playoff order ([D127](use-cases/publication.md#d127---sporting-basis-of-approved-ranking-resolutions)).

**Pending ranking resolution**: A season-end tie that still prevents determining the champion, qualification or relegation after the applicable head-to-head criteria, with no approved order currently applicable ([D070](use-cases/publication.md#d070---fixed-group-season-end-head-to-head-calculation), [D126](use-cases/publication.md#d126---bm51-pending-playoff-disclosure)).

**Playoff-based ranking resolution**: An evidenced, approved ordering of a club group still tied at consequential season-end positions, based on a real playoff outcome and distinct from regular-season match statistics ([D071](use-cases/publication.md#d071---approved-playoff-based-ranking-resolutions-within-uc22)).

**Qualification place**: A position within a season's configured leading group qualifying by league rank; it does not establish eligibility under external cup, licensing or competition rules ([D072](use-cases/registration.md#d072---seasonal-qualification-and-relegation-counts)).

**Relegation place**: A position within a season's configured bottom group designated for relegation ([D072](use-cases/registration.md#d072---seasonal-qualification-and-relegation-counts)).

**Stale summary Draft**: An unsubmitted season summary whose recorded official basis has changed since preparation. A temporary review hold alone does not make it stale ([D134](use-cases/publication.md#d134---stale-summary-drafts)).

**Summary Draft withdrawal**: The recorded end of an unsubmitted season summary Draft, preserving its contents and original preparer without creating a replacement ([D133](use-cases/publication.md#d133---controlled-summary-draft-withdrawal)).

**Season summary preparer**: The Season Manager who created a particular summary Draft and is responsible for preparing and submitting that version ([D132](use-cases/publication.md#d132---single-active-summary-version-and-preparer)).

**Season summary Draft**: A prepared, unconfirmed version of BM5.3 containing the season outcomes derived from official sources at preparation time ([D131](use-cases/publication.md#d131---season-summary-draft-readiness)).

**Report preview basis**: The selected season, report type, reviewed information and official sources that identify the report a user agreed to export ([D137](use-cases/publication.md#d137---preview-consistency-and-xlsx-release)).

**Competition report date**: The Vietnam calendar date of preview aggregation for standings and goalscorers, or of Draft creation for a particular season summary version ([D136](use-cases/publication.md#d136---competition-report-dates)).

**Current valid confirmed summary**: The season's designated confirmed summary whose official basis remains current and whose use is free of outstanding review or reconfirmation requirements ([D135](use-cases/publication.md#d135---season-summary-viewing-and-xlsx-export)).

**Confirmed season summary**: An independently confirmed, versioned snapshot of a season's final competition outcomes and supporting official sources ([D073](use-cases/publication.md#d073---versioned-season-summary-confirmation-and-reconfirmation)).

**Summary needing reconfirmation**: A previously confirmed summary whose content or official basis has changed, retained as outdated history pending confirmation of a newly aggregated version ([D073](use-cases/publication.md#d073---versioned-season-summary-confirmation-and-reconfirmation)).

**Open season**: A season whose seasonal business operations are available subject to their existing permissions, milestones and validation rules; this state does not imply a match is in progress ([D074](use-cases/registration.md#d074---independently-approved-season-closure-and-reopening)).

**Closed season**: A season explicitly closed after its completion prerequisites, preserving authorized reading/export and history while gating seasonal business writes until approved reopening ([D074](use-cases/registration.md#d074---independently-approved-season-closure-and-reopening)).

**Prospective registration plan**: A confirmed registration or linked transfer whose playing-effective start is still in the future ([D075](use-cases/registration.md#d075---prospective-registration-plan-changes-and-interval-quota-checks)).

**Cancelled before effectivity**: A prospective registration plan whose playing effect was cancelled before its start, with the prior validation decision and history retained ([D075](use-cases/registration.md#d075---prospective-registration-plan-changes-and-interval-quota-checks)).

**Create Season permission**: A separately granted authority to create a season that does not yet exist, without automatically receiving seasonal management roles or access to other seasons ([D076](use-cases/registration.md#d076---separate-season-creation-authority-and-initial-regulation-gate)).

**Seasonal news/announcement**: A season-associated item with versioned text content whose current published version is publicly viewable ([D077](use-cases/publication.md#d077---season-scoped-versioned-news-publication)).

**Withdrawn news**: Previously published news removed from current public viewing through an explicit withdrawal, with its content/history retained internally ([D077](use-cases/publication.md#d077---season-scoped-versioned-news-publication)).

**Create-only data import**: A confirmed batch operation creating new master records from a validated file, without overwriting existing records or replacing seasonal approval workflows ([D078](business.md#d078---xlsx-create-only-import-and-controlled-export)).

**Server-side session**: A login session whose current state and validity are held by the server, identified by an opaque browser token rather than client-held business authority ([D080](design/architecture.md#d080---postgresql-server-side-sessions-with-protected-cookies)).

**Temporary password**: A time-limited initial/reset credential requiring a personal password change before business access ([D081](use-cases/administration.md#d081---password-hashing-and-managed-credential-lifecycle)).

**Login throttling**: A temporary restriction on authentication attempts after repeated failures, distinct from administrator-managed account locking ([D081](use-cases/administration.md#d081---password-hashing-and-managed-credential-lifecycle)).

**Official statistical projection**: Regenerable season/club or season/player aggregates derived from current Official Results, serving statistics, lookup and reporting without becoming a manually editable sporting source ([D083](use-cases/results.md#d083---stored-official-statistics-with-full-season-recalculation)).

**Technical revision**: A record/aggregate change marker used to detect stale edits, distinct from an immutable business content-version number ([D084](design/architecture.md#d084---revision-checks-idempotent-commands-and-targeted-transaction-locks)).

**Command receipt**: A recorded outcome associated with an account, operation and request key, allowing a repeated matching request to recover its outcome without executing the business operation twice ([D084](design/architecture.md#d084---revision-checks-idempotent-commands-and-targeted-transaction-locks)).

**Request trace identifier / requestId**: An identifier for one HTTP attempt used to correlate processing and feedback, distinct from a business command's idempotency key ([D085](design/architecture.md#d085---shared-rest-transport-and-response-contract)).

**Media storage provider**: The environment-selected location retaining the image content associated with managed club logos and player portraits ([media storage](design/media.md#environment-specific-media-storage)).

**Coordinated backup set**: A complete recovery unit representing one consistent point of Whistle-EPL database state and its referenced media, identified by an accompanying inventory ([D088](design/architecture.md#d088---coordinated-backup-sets-and-controlled-restore)).

**Actual activation processing time**: The instant when the system processes a due approved regulation version, distinct from that version's approved effective instant ([D089](design/architecture.md#d089---periodic-jobs-and-overdue-regulation-activation)).

**Season test configuration**: Explicit seasonal parameter values attached to a controlled acceptance dataset, distinct from operational regulations approved for a real season ([D090](quality.md#d090---reproducible-acceptance-datasets-and-season-fixtures)).

**Import preview**: An account-bound, temporary assessment of one uploaded master-data file before explicit confirmation, without reserving authority or guaranteeing that a later commit remains valid ([D091](business.md#d091---fixed-xlsx-templates-and-bounded-data-exchange)).

**Internal personnel code**: A unique stable identifier assigned to a verified internal person for their personal account, distinct from the login username ([D092](business.md#d092---shared-field-validation-identifiers-and-reference-catalogs)).

**Schedule draft item**: A version-owned proposed fixture used before initial schedule approval, distinct from the stable Match created when that schedule is approved ([D093](use-cases/scheduling.md#d093---deterministic-fixture-generation-and-stable-published-match-identity)).

**Business audit record**: Protected traceability evidence of an important business operation and its required changes, distinct from ordinary operational diagnostic logs ([audit policy](use-cases/administration.md#audit-access-and-retention---d094)).

**Acceptance baseline**: The declared environment, data and measurement conditions used to evaluate Whistle-EPL requirements, distinct from evidence that the software has passed those requirements ([D097](quality.md#d097-test-season-and-measurement-baseline)).
