# Design navigation and decision index

Package metadata/approval: [current Context](../README.md). D001-D097 are confirmed under [Q98 whole-package approval](../README.md#q98---whole-package-approval). Rules have one owner; this page only routes readers. D001-D066 retain their original approval/source/options/rationale in their English ADR evidence; no new business choice is made by reorganization.

D098 is a separately approved extension on 2026-10-28, not part of Q98's historical approval. See [the extension approval](../README.md#phase-1-preparation-approval---q99-q103).

D099 is a separately approved PHASE 2 preparation extension on 2026-11-10. See [the extension approval](../README.md#phase-2-preparation-approval---d099); Q98's historical scope remains unchanged.

## Read by topic

PHASE 4 preparation Q107-Q110 individually confirmed D101-D103 on 2026-11-29;
[approval provenance](../README.md#phase-4-preparation-decisions---q107-q110) is separate
from Q98. [Q111](../README.md#q111---final-shared-understanding) separately confirms
the final shared understanding; the [readiness report](../phase-4-readiness.md) owns
the final gate assessment, without authorizing Specification or implementation.

| Topic | Owner |
|---|---|
| Architecture, stack, time, final authorization | [Architecture](architecture.md) |
| Toolchain, pnpm root commands and reference operation defaults | [D097](architecture.md#d097---pnpm-toolchain-development-quality-and-reference-operations) |
| Required CI, Ubuntu/Windows coverage and protected integration branches | [D098](architecture.md#d098---required-ci-and-protected-integration-branches) |
| Test season and measurement environment | [D097 baseline](../quality.md#d097-test-season-and-measurement-baseline) |
| Shared API security, command execution and lock/error contract | [D096](architecture.md#d096---api-execution-synchronized-csrf-and-transaction-contracts) |
| Shared fields, code formats and controlled catalogs | [D092](../business.md#d092---shared-field-validation-identifiers-and-reference-catalogs) |
| XLSX templates, file limits and preview lifetime | [D091](../business.md#d091---fixed-xlsx-templates-and-bounded-data-exchange) |
| Acceptance dataset and seasonal test configuration | [D090](../quality.md#d090---reproducible-acceptance-datasets-and-season-fixtures) |
| Periodic jobs, missed runs and activation recovery | [D089](architecture.md#d089---periodic-jobs-and-overdue-regulation-activation) |
| Coordinated backup and controlled restore | [D088](architecture.md#d088---coordinated-backup-sets-and-controlled-restore) |
| Deployment, HTTPS and persistent storage | [D087](architecture.md#d087---docker-compose-reference-deployment); [media storage](media.md#environment-specific-media-storage) |
| Frontend tooling and screen navigation | [D086 and screen map](architecture.md#derived-frontend-screen-map) |
| Relational model, typed dictionary and ERDs | [D082 initial map](architecture.md#derived-relational-model-map); [D095 dictionary](architecture.md#detailed-relational-dictionary) |
| Accounts, roles and shared-master permissions | [UC01-UC04](../use-cases/administration.md) |
| Action/season/time delegation | [Business delegation](access-control.md) |
| Master identity, corrections, required fields and snapshots | [Business rules](../business.md) |
| Regulation and registration workflows | [UC05-UC11](../use-cases/registration.md) |
| Schedule generation, intervals and publication | [UC12-UC15](../use-cases/scheduling.md) |
| Report, result, appearance and event rules | [UC16-UC20](../use-cases/results.md) |
| Public/internal viewing, ranks and awards | [UC21-UC25](../use-cases/publication.md) |
| Club/player media | [Media](media.md) |
| Media API gates and closed scope history | [Integration](integrations.md) |

## Confirmed decisions

| ID | Current rule owner | Approval/rationale |
|---|---|---|
| D001 | [Modular, layered monolithic backend](architecture.md#d001---modular-layered-monolithic-backend) | [0001](../../docs/adr/0001-modular-layered-backend.md#d001-english-evidence) |
| D002 | [Approved technology stack and API style](architecture.md#d002---approved-technology-stack-and-api-style) | [0002](../../docs/adr/0002-approved-technology-stack.md#d002-english-evidence) |
| D003 | [Season-scoped business permissions](../use-cases/administration.md#d003---season-scoped-business-permissions) | [0003](../../docs/adr/0003-season-scoped-business-permissions.md#d003-english-evidence) |
| D004 | [Multiple business roles in the same season](../use-cases/administration.md#d004---multiple-business-roles-in-the-same-season) | [0003](../../docs/adr/0003-season-scoped-business-permissions.md#d004-english-evidence) |
| D005 | [Separate preparation and approval responsibilities](../use-cases/administration.md#d005---separate-preparation-and-approval-responsibilities) | [0003](../../docs/adr/0003-season-scoped-business-permissions.md#d005-english-evidence) |
| D006 | [System Administrator manages seasonal role assignments](../use-cases/administration.md#d006---system-administrator-manages-seasonal-role-assignments) | [0003](../../docs/adr/0003-season-scoped-business-permissions.md#d006-english-evidence) |
| D007 | [Invalidate sessions after permission changes or account locking](../use-cases/administration.md#d007---invalidate-sessions-after-permission-changes-or-account-locking) | [0003](../../docs/adr/0003-season-scoped-business-permissions.md#d007-english-evidence) |
| D008 | [First System Administrator bootstrap through a server CLI](../use-cases/administration.md#d008---first-system-administrator-bootstrap-through-a-server-cli) | [0004](../../docs/adr/0004-first-administrator-cli-bootstrap.md#d008-english-evidence) |
| D009 | [Protect administrator access and prohibit self-locking](../use-cases/administration.md#d009---protect-administrator-access-and-prohibit-self-locking) | [0003](../../docs/adr/0003-season-scoped-business-permissions.md#d009-english-evidence) |
| D010 | [Prohibit administrator self-granting of seasonal business permissions](../use-cases/administration.md#d010---prohibit-administrator-self-granting-of-seasonal-business-permissions) | [0003](../../docs/adr/0003-season-scoped-business-permissions.md#d010-english-evidence) |
| D011 | [Emergency recovery CLI for existing administrators](../use-cases/administration.md#d011---emergency-recovery-cli-for-existing-administrators) | [0004](../../docs/adr/0004-first-administrator-cli-bootstrap.md#d011-english-evidence) |
| D012 | [Season-wide Results Officer scope without per-match assignments](../use-cases/administration.md#d012---season-wide-results-officer-scope-without-per-match-assignments) | [0003](../../docs/adr/0003-season-scoped-business-permissions.md#d012-english-evidence) |
| D013 | [Action-scoped, seasonal and time-bounded business delegation](access-control.md#d013---action-scoped-seasonal-and-time-bounded-business-delegation) | [0005](../../docs/adr/0005-action-scoped-business-delegation.md#d013-english-evidence) |
| D014 | [Season Manager proposes delegation; System Administrator records grants/revocations](access-control.md#d014---season-manager-proposes-delegation-system-administrator-records-grantsrevocations) | [0005](../../docs/adr/0005-action-scoped-business-delegation.md#d014-english-evidence) |
| D015 | [Single-level delegation based on direct role authority](access-control.md#d015---single-level-delegation-based-on-direct-role-authority) | [0005](../../docs/adr/0005-action-scoped-business-delegation.md#d015-english-evidence) |
| D016 | [Recipient cannot propose or record their own delegation grant](access-control.md#d016---recipient-cannot-propose-or-record-their-own-delegation-grant) | [0005](../../docs/adr/0005-action-scoped-business-delegation.md#d016-english-evidence) |
| D017 | [Three different people for a delegation grant](access-control.md#d017---three-different-people-for-a-delegation-grant) | [0005](../../docs/adr/0005-action-scoped-business-delegation.md#d017-english-evidence) |
| D018 | [Delegation recipients must already hold a business role in the target season](access-control.md#d018---delegation-recipients-must-already-hold-a-business-role-in-the-target-season) | [0005](../../docs/adr/0005-action-scoped-business-delegation.md#d018-english-evidence) |
| D019 | [First-version delegation operation and recipient-role matrix](access-control.md#d019---first-version-delegation-operation-and-recipient-role-matrix) | [0005](../../docs/adr/0005-action-scoped-business-delegation.md#d019-english-evidence) |
| D020 | [Terminate delegation permanently when required eligibility is lost](access-control.md#d020---terminate-delegation-permanently-when-required-eligibility-is-lost) | [0005](../../docs/adr/0005-action-scoped-business-delegation.md#d020-english-evidence) |
| D021 | [Direct administrative revocation of business delegation](access-control.md#d021---direct-administrative-revocation-of-business-delegation) | [0005](../../docs/adr/0005-action-scoped-business-delegation.md#d021-english-evidence) |
| D022 | [Invalidate recipient sessions when delegation starts or ends](access-control.md#d022---invalidate-recipient-sessions-when-delegation-starts-or-ends) | [0005](../../docs/adr/0005-action-scoped-business-delegation.md#d022-english-evidence) |
| D023 | [Explicit delegation start/end instants with an exclusive end](access-control.md#d023---explicit-delegation-startend-instants-with-an-exclusive-end) | [0005](../../docs/adr/0005-action-scoped-business-delegation.md#d023-english-evidence) |
| D024 | [UTC instants and a single Vietnam display/input time zone](architecture.md#d024---utc-instants-and-a-single-vietnam-displayinput-time-zone) | [0006](../../docs/adr/0006-utc-instants-and-vietnam-time-zone.md#d024-english-evidence) |
| D025 | [Finite delegation periods without a fixed numerical duration cap](access-control.md#d025---finite-delegation-periods-without-a-fixed-numerical-duration-cap) | [0005](../../docs/adr/0005-action-scoped-business-delegation.md#d025-english-evidence) |
| D026 | [Delegation periods may extend beyond season start/end dates](access-control.md#d026---delegation-periods-may-extend-beyond-season-startend-dates) | [0005](../../docs/adr/0005-action-scoped-business-delegation.md#d026-english-evidence) |
| D027 | [Reject overlapping delegation grants for the same recipient, operation and season](access-control.md#d027---reject-overlapping-delegation-grants-for-the-same-recipient-operation-and-season) | [0005](../../docs/adr/0005-action-scoped-business-delegation.md#d027-english-evidence) |
| D028 | [Lock submitted delegation versions and grant exactly the submitted content](access-control.md#d028---lock-submitted-delegation-versions-and-grant-exactly-the-submitted-content) | [0005](../../docs/adr/0005-action-scoped-business-delegation.md#d028-english-evidence) |
| D029 | [Separate delegation proposal and granted-authority lifecycles](access-control.md#d029---separate-delegation-proposal-and-granted-authority-lifecycles) | [0005](../../docs/adr/0005-action-scoped-business-delegation.md#d029-english-evidence) |
| D030 | [Recheck current session and authority at the final decision point of writes](architecture.md#d030---recheck-current-session-and-authority-at-the-final-decision-point-of-writes) | [0007](../../docs/adr/0007-final-authorization-check-for-writes.md#d030-english-evidence) |
| D031 | [One personal internal account per person](../use-cases/administration.md#d031---one-personal-internal-account-per-person) | [0003](../../docs/adr/0003-season-scoped-business-permissions.md#d031-english-evidence) |
| D032 | [Public information boundary including player dates of birth](../use-cases/publication.md#d032---public-information-boundary-including-player-dates-of-birth) | [0008](../../docs/adr/0008-public-information-and-player-birth-dates.md#d032-english-evidence) |
| D033 | [Internal viewing follows business responsibility](../use-cases/publication.md#d033---internal-viewing-follows-business-responsibility) | [0008](../../docs/adr/0008-public-information-and-player-birth-dates.md#d033-english-evidence) |
| D034 | [Separately assigned shared master-record management permissions](../use-cases/administration.md#d034---separately-assigned-shared-master-record-management-permissions) | [0003](../../docs/adr/0003-season-scoped-business-permissions.md#d034-english-evidence) |
| D035 | [Stable master identity with selective snapshots of official business information](../business.md#d035---stable-master-identity-with-selective-snapshots-of-official-business-information) | [0009](../../docs/adr/0009-stable-identities-and-selective-business-snapshots.md#d035-english-evidence) |
| D036 | [Correct erroneous master data with separate review of affected business records](../business.md#d036---correct-erroneous-master-data-with-separate-review-of-affected-business-records) | [0009](../../docs/adr/0009-stable-identities-and-selective-business-snapshots.md#d036-english-evidence) |
| D037 | [Prohibit administrator self-granting of shared master-management permissions](../use-cases/administration.md#d037---prohibit-administrator-self-granting-of-shared-master-management-permissions) | [0003](../../docs/adr/0003-season-scoped-business-permissions.md#d037-english-evidence) |
| D038 | [End shared master-management permission after loss of the last corresponding role assignment](../use-cases/administration.md#d038---end-shared-master-management-permission-after-loss-of-the-last-corresponding-role-assignment) | [0003](../../docs/adr/0003-season-scoped-business-permissions.md#d038-english-evidence) |
| D039 | [Invalidate sessions after shared master-management permission changes](../use-cases/administration.md#d039---invalidate-sessions-after-shared-master-management-permission-changes) | [0003](../../docs/adr/0003-season-scoped-business-permissions.md#d039-english-evidence) |
| D040 | [Allow administrator self-reduction of business permissions](../use-cases/administration.md#d040---allow-administrator-self-reduction-of-business-permissions) | [0003](../../docs/adr/0003-season-scoped-business-permissions.md#d040-english-evidence) |
| D041 | [Retain shared master-management assignments while an account is locked](../use-cases/administration.md#d041---retain-shared-master-management-assignments-while-an-account-is-locked) | [0003](../../docs/adr/0003-season-scoped-business-permissions.md#d041-english-evidence) |
| D042 | [Immutable approved versions of seasonal regulations](../use-cases/registration.md#d042---immutable-approved-versions-of-seasonal-regulations) | [0010](../../docs/adr/0010-immutable-approved-season-regulation-versions.md#d042-english-evidence) |
| D043 | [Immediate or future regulation effectivity without backdating](../use-cases/registration.md#d043---immediate-or-future-regulation-effectivity-without-backdating) | [0010](../../docs/adr/0010-immutable-approved-season-regulation-versions.md#d043-english-evidence) |
| D044 | [Freeze competition structure after initial schedule approval](../use-cases/registration.md#d044---freeze-competition-structure-after-initial-schedule-approval) | [0010](../../docs/adr/0010-immutable-approved-season-regulation-versions.md#d044-english-evidence) |
| D045 | [Freeze points and ranking priority after the first official result](../use-cases/registration.md#d045---freeze-points-and-ranking-priority-after-the-first-official-result) | [0010](../../docs/adr/0010-immutable-approved-season-regulation-versions.md#d045-english-evidence) |
| D046 | [Preserve codes and meanings of referenced goal and card types](../use-cases/registration.md#d046---preserve-codes-and-meanings-of-referenced-goal-and-card-types) | [0010](../../docs/adr/0010-immutable-approved-season-regulation-versions.md#d046-english-evidence) |
| D047 | [Bind match event catalogs to recorded actual kickoff](../use-cases/results.md#d047---bind-match-event-catalogs-to-recorded-actual-kickoff) | [0010](../../docs/adr/0010-immutable-approved-season-regulation-versions.md#d047-english-evidence) |
| D048 | [Record actual kickoff in the report and confirm it with the official result](../use-cases/results.md#d048---record-actual-kickoff-in-the-report-and-confirm-it-with-the-official-result) | [0010](../../docs/adr/0010-immutable-approved-season-regulation-versions.md#d048-english-evidence) |
| D049 | [Revalidate events when corrected kickoff changes the applicable catalog](../use-cases/results.md#d049---revalidate-events-when-corrected-kickoff-changes-the-applicable-catalog) | [0010](../../docs/adr/0010-immutable-approved-season-regulation-versions.md#d049-english-evidence) |
| D050 | [At most one approved future regulation version per season](../use-cases/registration.md#d050---at-most-one-approved-future-regulation-version-per-season) | [0010](../../docs/adr/0010-immutable-approved-season-regulation-versions.md#d050-english-evidence) |
| D051 | [Controlled cancellation, replacement and activation of waiting regulations](../use-cases/registration.md#d051---controlled-cancellation-replacement-and-activation-of-waiting-regulations) | [0010](../../docs/adr/0010-immutable-approved-season-regulation-versions.md#d051-english-evidence) |
| D052 | [Compatible registration-rule changes and revalidation of pending records](../use-cases/registration.md#d052---compatible-registration-rule-changes-and-revalidation-of-pending-records) | [0010](../../docs/adr/0010-immutable-approved-season-regulation-versions.md#d052-english-evidence) |
| D053 | [Registration windows, receipt deadlines and individual exceptions](../use-cases/registration.md#d053---registration-windows-receipt-deadlines-and-individual-exceptions) | [0011](../../docs/adr/0011-registration-windows-and-receipt-exceptions.md#d053-english-evidence) |
| D054 | [Automatic U21 assessment and evidence-based staff verification of homegrown status](../use-cases/registration.md#d054---automatic-u21-assessment-and-evidence-based-staff-verification-of-homegrown-status) | [0011](../../docs/adr/0011-registration-windows-and-receipt-exceptions.md#d054-english-evidence) |
| D055 | [Versioned club-application and player-registration workflows](../use-cases/registration.md#d055---versioned-club-application-and-player-registration-workflows) | [0011](../../docs/adr/0011-registration-windows-and-receipt-exceptions.md#d055-english-evidence) |
| D056 | [Playing-effective intervals and consistent club transfers](../use-cases/registration.md#d056---playing-effective-intervals-and-consistent-club-transfers) | [0011](../../docs/adr/0011-registration-windows-and-receipt-exceptions.md#d056-english-evidence) |
| D057 | [Independently approved correction of validated registrations](../use-cases/registration.md#d057---independently-approved-correction-of-validated-registrations) | [0011](../../docs/adr/0011-registration-windows-and-receipt-exceptions.md#d057-english-evidence) |
| D058 | [Stable business codes, duplicate review and temporal shirt-number uniqueness](../business.md#d058---stable-business-codes-duplicate-review-and-temporal-shirt-number-uniqueness) | [0009](../../docs/adr/0009-stable-identities-and-selective-business-snapshots.md#d058-english-evidence) |
| D059 | [Required registration data and official snapshot milestones](../business.md#d059---required-registration-data-and-official-snapshot-milestones) | [0009](../../docs/adr/0009-stable-identities-and-selective-business-snapshots.md#d059-english-evidence) |
| D060 | [Automatic fixture pairing with manually completed schedule drafts](../use-cases/scheduling.md#d060---automatic-fixture-pairing-with-manually-completed-schedule-drafts) | [0012](../../docs/adr/0012-schedule-generation-scope-and-drafts.md#d060-english-evidence) |
| D061 | [Seasonal planning intervals and system-wide schedule conflict checks](../use-cases/scheduling.md#d061---seasonal-planning-intervals-and-system-wide-schedule-conflict-checks) | [0012](../../docs/adr/0012-schedule-generation-scope-and-drafts.md#d061-english-evidence) |
| D062 | [Schedule approval publishes immediately and adjustments are versioned](../use-cases/scheduling.md#d062---schedule-approval-publishes-immediately-and-adjustments-are-versioned) | [0012](../../docs/adr/0012-schedule-generation-scope-and-drafts.md#d062-english-evidence) |
| D063 | [Separate match, report-version and official-result lifecycles](../use-cases/results.md#d063---separate-match-report-version-and-official-result-lifecycles) | [0013](../../docs/adr/0013-match-report-and-official-result-lifecycles.md#d063-english-evidence) |
| D064 | [Kickoff-based appearance eligibility and report-defined goalkeepers](../use-cases/results.md#d064---kickoff-based-appearance-eligibility-and-report-defined-goalkeepers) | [0013](../../docs/adr/0013-match-report-and-official-result-lifecycles.md#d064-english-evidence) |
| D065 | [Structured event minutes, score checks and referee-signature references](../use-cases/results.md#d065---structured-event-minutes-score-checks-and-referee-signature-references) | [0013](../../docs/adr/0013-match-report-and-official-result-lifecycles.md#d065-english-evidence) |
| D066 | [Shared standings ranks and shared individual awards](../use-cases/publication.md#d066---shared-standings-ranks-and-shared-individual-awards) | [0014](../../docs/adr/0014-shared-ranks-and-individual-awards.md#d066-english-evidence) |
| D067 | [Postponement approval and return](../use-cases/scheduling.md#d067---approved-postponement-and-return-through-uc14) | [0012](../../docs/adr/0012-schedule-generation-scope-and-drafts.md#q67---postponement-approval-and-allocation) |
| D068 | [Public season overview dashboard](../use-cases/publication.md#d068---public-season-overview-dashboard) | [0008](../../docs/adr/0008-public-information-and-player-birth-dates.md#q68---shared-public-season-dashboard) |
| D069 | [Managed player portraits](media.md#d069---managed-player-portraits-with-current-image-display) | [0015](../../docs/adr/0015-managed-club-logos-in-first-version.md#q69---managed-player-portraits) |
| D070 | [Fixed-group season-end head-to-head](../use-cases/publication.md#d070---fixed-group-season-end-head-to-head-calculation) | [0014](../../docs/adr/0014-shared-ranks-and-individual-awards.md#q70---fixed-group-season-end-head-to-head) |
| D071 | [Playoff-based ranking-resolution records](../use-cases/publication.md#d071---approved-playoff-based-ranking-resolutions-within-uc22) | [0014](../../docs/adr/0014-shared-ranks-and-individual-awards.md#q71---playoff-based-ranking-resolution-records) |
| D072 | [Seasonal qualification/relegation counts](../use-cases/registration.md#d072---seasonal-qualification-and-relegation-counts) | [0014](../../docs/adr/0014-shared-ranks-and-individual-awards.md#q72---seasonal-qualification-and-relegation-counts) |
| D073 | [Versioned season-summary confirmation](../use-cases/publication.md#d073---versioned-season-summary-confirmation-and-reconfirmation) | [0014](../../docs/adr/0014-shared-ranks-and-individual-awards.md#q73---versioned-season-summary-confirmation) |
| D074 | [Season closure and reopening](../use-cases/registration.md#d074---independently-approved-season-closure-and-reopening) | [0010](../../docs/adr/0010-immutable-approved-season-regulation-versions.md#q74---season-closure-and-reopening) |
| D075 | [Prospective registration plans and quotas](../use-cases/registration.md#d075---prospective-registration-plan-changes-and-interval-quota-checks) | [0011](../../docs/adr/0011-registration-windows-and-receipt-exceptions.md#q75---prospective-registration-plan-changes) |
| D076 | [Season creation and initial regulation gate](../use-cases/registration.md#d076---separate-season-creation-authority-and-initial-regulation-gate) | [0003](../../docs/adr/0003-season-scoped-business-permissions.md#q76---separate-season-creation-authority) |
| D077 | [Season-scoped news and announcements](../use-cases/publication.md#d077---season-scoped-versioned-news-publication) | [0008](../../docs/adr/0008-public-information-and-player-birth-dates.md#q77---season-scoped-news-and-announcements) |
| D078 | [XLSX create-only import and controlled export](../business.md#d078---xlsx-create-only-import-and-controlled-export) | [0018](../../docs/adr/0018-xlsx-create-only-data-exchange.md) |
| D079 | [Backend module ownership and coordination](architecture.md#d079---backend-module-ownership-and-synchronous-coordination) | [0001](../../docs/adr/0001-modular-layered-backend.md#q79---module-ownership-and-coordination) |
| D080 | [PostgreSQL cookie sessions](architecture.md#d080---postgresql-server-side-sessions-with-protected-cookies) | [0019](../../docs/adr/0019-postgresql-cookie-sessions.md) |
| D081 | [Password and credential lifecycle](../use-cases/administration.md#d081---password-hashing-and-managed-credential-lifecycle) | [0020](../../docs/adr/0020-password-and-account-lifecycle.md) |
| D082 | [Relational identity and snapshot foundations](architecture.md#d082---relational-identity-version-and-snapshot-foundations) | [0021](../../docs/adr/0021-relational-identifiers-and-snapshots.md) |
| D083 | [Stored statistics and full-season recalculation](../use-cases/results.md#d083---stored-official-statistics-with-full-season-recalculation) | [0013](../../docs/adr/0013-match-report-and-official-result-lifecycles.md#q83---stored-statistics-and-full-season-recalculation) |
| D084 | [Concurrency, command receipts and targeted locks](architecture.md#d084---revision-checks-idempotent-commands-and-targeted-transaction-locks) | [0022](../../docs/adr/0022-targeted-locks-and-idempotent-commands.md) |
| D085 | [Shared REST transport and response contract](architecture.md#d085---shared-rest-transport-and-response-contract) | [0023](../../docs/adr/0023-shared-rest-contract.md) |
| D086 | [Frontend tooling and shared UI](architecture.md#d086---react-spa-tooling-and-shared-ui-approach) | [0024](../../docs/adr/0024-react-frontend-tooling-and-ui.md) |
| D087 | [Docker Compose reference deployment](architecture.md#d087---docker-compose-reference-deployment) | [0001](../../docs/adr/0001-modular-layered-backend.md#q87---docker-compose-reference-deployment); [0015 storage amendment](../../docs/adr/0015-managed-club-logos-in-first-version.md#q87---environment-specific-media-storage-amendment) |
| D088 | [Coordinated backup and controlled restore](architecture.md#d088---coordinated-backup-sets-and-controlled-restore) | [0001](../../docs/adr/0001-modular-layered-backend.md#q88---coordinated-backup-and-restore) |
| D089 | [Periodic jobs and overdue activation](architecture.md#d089---periodic-jobs-and-overdue-regulation-activation) | [0001](../../docs/adr/0001-modular-layered-backend.md#q89---periodic-jobs-and-overdue-activation); [0010 follow-up](../../docs/adr/0010-immutable-approved-season-regulation-versions.md#q89---technical-activation-recovery-follow-up) |
| D090 | [Reproducible acceptance datasets](../quality.md#d090---reproducible-acceptance-datasets-and-season-fixtures) | [0015](../../docs/adr/0015-managed-club-logos-in-first-version.md#q90---acceptance-dataset-and-demonstration-boundary) |
| D091 | [Fixed XLSX templates and bounded exchange](../business.md#d091---fixed-xlsx-templates-and-bounded-data-exchange) | [0018](../../docs/adr/0018-xlsx-create-only-data-exchange.md#q91---fixed-templates-and-bounded-processing) |
| D092 | [Shared fields, identifiers and reference catalogs](../business.md#d092---shared-field-validation-identifiers-and-reference-catalogs) | [0009](../../docs/adr/0009-stable-identities-and-selective-business-snapshots.md#q92---shared-fields-and-reference-catalogs) |
| D093 | [Deterministic generation and stable Match identity](../use-cases/scheduling.md#d093---deterministic-fixture-generation-and-stable-published-match-identity) | [0012](../../docs/adr/0012-schedule-generation-scope-and-drafts.md#q93---deterministic-generation-and-draft-replacement) |
| D094 | [Controlled media delivery/cleanup](media.md#d094---backend-mediated-media-delivery-and-safe-cleanup); [audit access/retention](../use-cases/administration.md#audit-access-and-retention---d094) | [0015](../../docs/adr/0015-managed-club-logos-in-first-version.md#q94---controlled-delivery-cleanup-and-audit-boundaries) |
| D095 | [Domain-specific relational design](architecture.md#d095---domain-specific-relational-tables-and-exact-version-references); [dictionary/ERDs](architecture.md#detailed-relational-dictionary) | [0021](../../docs/adr/0021-relational-identifiers-and-snapshots.md#q95---domain-specific-tables-and-detailed-dictionary) |
| D096 | [API execution/security/lock contracts](architecture.md#d096---api-execution-synchronized-csrf-and-transaction-contracts); per-UC execution matrices in owning UC files | [0023](../../docs/adr/0023-shared-rest-contract.md#q96---execution-security-and-concurrency-contracts) |
| D097 | [Pnpm toolchain/development/operations](architecture.md#d097---pnpm-toolchain-development-quality-and-reference-operations); [fixture/measurement baseline](../quality.md#d097-test-season-and-measurement-baseline) | [0002](../../docs/adr/0002-approved-technology-stack.md#q97---compatible-baseline-and-pnpm-development-contract) |
| D098 | [Required CI and protected integration branches](architecture.md#d098---required-ci-and-protected-integration-branches) | [0025](../../docs/adr/0025-required-ci-and-protected-branches.md) |
| D099 | [Club/stadium discontinuation and resumption](../business.md#d099---club-and-stadium-discontinuation-with-controlled-resumption) | [0009](../../docs/adr/0009-stable-identities-and-selective-business-snapshots.md#d099---club-and-stadium-discontinuation-and-resumption) |
| D100 | [Correction of approved club participation applications](../use-cases/registration.md#d100---correction-of-approved-club-participation-applications) | [0009](../../docs/adr/0009-stable-identities-and-selective-business-snapshots.md#d100---correction-of-approved-club-participation-applications) |
| D101 | [Schedule date boundaries and future kickoff validation](../use-cases/scheduling.md#d101---schedule-date-boundaries-and-future-kickoff-validation) | [0012 / Q107-Q108](../../docs/adr/0012-schedule-generation-scope-and-drafts.md#q107-q108---season-dates-and-new-kickoff-validation) |
| D102 | [Competing pending schedule-adjustment proposals](../use-cases/scheduling.md#d102---competing-pending-schedule-adjustment-proposals) | [0012 / Q109](../../docs/adr/0012-schedule-generation-scope-and-drafts.md#q109---competing-pending-adjustment-proposals) |
| D103 | [Continuity of discontinued-stadium allocations](../use-cases/scheduling.md#d103---continuity-of-discontinued-stadium-allocations) | [0012 / Q110](../../docs/adr/0012-schedule-generation-scope-and-drafts.md#q110---discontinued-stadium-allocation-continuity) |

## Other confirmed instructions

| ID | Owner | Evidence |
|---|---|---|
| LOGO-01 | [Approved logo policy](media.md#logo-01---approved-logo-design) | [ADR 0015](../../docs/adr/0015-managed-club-logos-in-first-version.md) |
| INT-01 | [Acceptance before API research](integrations.md#int-01---acceptance-before-api-research-and-integration) | [ADR 0016](../../docs/adr/0016-core-acceptance-before-external-integration.md) |
| POSTPONE-01 | [Match postponement](../use-cases/scheduling.md#postpone-01---first-version-match-postponement) | Scope confirmed; Q67 details governed by D067. |
| DASHBOARD-01 | [Season dashboard](../use-cases/publication.md#dashboard-01---season-overview-dashboard) | Scope and Q68 package confirmed; D068 owns details. |
| LS-01 | [First-version exclusion](integrations.md#v2-ext-01---live-match-tracking--live-score) | [ADR 0017](../../docs/adr/0017-live-score-excluded-from-first-version.md); interview cancelled. |
| DOCS-01 | [Package maintenance](../README.md#current-package-maintenance) | Team Leader approved reorganization after LOGO-01, with this index kept here and open-decisions limited to unresolved work. |

## Resume checkpoint

Q98 option A remains the 2026-10-26 whole-package baseline for D001-D097, all 25 Use Cases and the 253-key nationality catalog. The separately approved [Q99-Q103 extension](../README.md#phase-1-preparation-approval---q99-q103) adds D098 and clarifies PHASE 1 verification allocation without reopening that baseline. The preparation interview is complete; no Specifications or implementation were authorized by that documentation approval alone. D092 retains the 13-position amendment; D097 retains pnpm-only root quality commands and EPL-TEST-2026. [Constitution v1.0.0 was separately ratified](../README.md#constitution-v100-ratification) on 2026-10-28. Subsequent Plan checks, pins and shared-foundation execution evidence are recorded in the [current Phase ledger](../progress-checker.md#phase-1-audit-and-verification-evidence---2026-11-06), which also records PHASE 1 acceptance and links the hosted CI and branch protection evidence. LS-01 remains excluded.

## Whole-package review - Q98

**Status:** APPROVED. The explicit Team Leader confirmation covers the current English owner documents, D001-D097, LOGO-01/INT-01/POSTPONE-01/DASHBOARD-01/LS-01/DOCS-01, 25 UC flows/execution matrices, D095 dictionary/ERDs and its 253-key nationality catalog, and D097 toolchain/fixture/quality contract. [Root approval metadata](../README.md#q98---whole-package-approval) is the source of truth.

The [remaining register](../open-decisions.md) now contains real deployment inputs and unexecuted implementation/verification only. Package approval establishes the Chapter 3/design baseline and does not complete a Phase, supply runtime evidence or authorize prohibited implementation work.
