# Unresolved decisions

This register contains only unresolved work. O identifiers retain their source provenance. Each row is OPEN for the remaining scope shown. Use the [decision index](design/README.md#confirmed-decisions) and the owning documents for current rules, including [D100](use-cases/registration.md#d100---correction-of-approved-club-participation-applications). Contract elaboration does not automatically require another business approval.

The separately approved [D099 PHASE 2 preparation extension](README.md#phase-2-preparation-approval---d099), 2026-11-10, resolves club/stadium discontinuation and resumption. It is indexed with the confirmed decisions and is not remaining open work; operational inputs and unexecuted evidence below remain open.

The [D100 PHASE 3 preparation extension](README.md#phase-3-preparation-approval---d100) resolves the correction path for descriptive errors in an approved BM1 application; its implementation and verification are completed under accepted PHASE 3 (`T019`–`T020`, `T023`, `T026`, `2026-11-28`). Operational inputs and later-Phase evidence below remain open.

## PHASE 4 retained release and later-scope verification

Q107-Q110 are individually confirmed in [D101-D103](use-cases/scheduling.md#d101---schedule-date-boundaries-and-future-kickoff-validation)
and are no longer open business questions. Final shared understanding was explicitly
confirmed through [Q111](README.md#q111---final-shared-understanding) after all three
independent reviews passed and their minor findings were reconciled. The
[final report](phase-4-readiness.md) owns the resulting readiness assessment; the
closed preparation interview is not unresolved work.

PHASE 4 schema/DTO/provider/locking implementation and the 40 Tasks are published
through merged PR #207 at `d1616b1` on `development` (2026-12-09 verification).
The [publication and pre-main review](../docs/verification/phase-4/t039-t040-publication.md)
records completed final verification and the 2026-12-09 explicit Team Leader PHASE 4
acceptance. PHASE 4 is `COMPLETED`; O09/O12/O13 retain only their applicable operational,
human-usability and later-Phase scope. The T037 local-demo waiver does not establish
production performance acceptance. The 2026-12-10 live verification confirms finalization
publication through PR #208 and development-to-main merge through PR #209, with four
successful main CI gates; [baseline evidence](phase-5-readiness.md#baseline-and-evidence-limits)
records the exact revisions. Those are no longer open release steps. Applicable
operational/human-usability/later-Phase inputs remain open; later Phase statuses are unchanged.

## Actual inputs and unexecuted preparation

**PHASE 6 remaining execution work:** Public GET admission/DTO/source composition, scoped pagination detection and queries, public screen implementation and the remaining security/browser/load/regression checks are pending at their [owning workflow stages](phase-6-readiness.md#open-decisions-and-inputs-by-required-stage). Applicable operational inputs below remain OPEN. Preparation approval does not close them or approve software; the subsequent [Specification/Plan/69-Task package approval](../specs/006-phase-6-competition-lookup/approval.md) authorizes Issue publication but does not execute this work, and [T001–T003](../docs/verification/phase-6/t001-t003-publication.md) have since completed setup and layout approval.

These items track operational inputs and implementation or verification deliverables. The [Phase ledger](progress-checker.md#phase-1-audit-and-verification-evidence---2026-11-06) records completed PHASE 1 foundation acceptance. The open portions of O08, O12, O13 and O14 apply to production deployment or later verification in their owning Phases. Future Specifications and Plans elaborate approved contracts when separately authorized. Source identifiers remain traceable through sources, ADRs and the owning documents.

PHASE 2's [accepted and published verification](../docs/verification/phase-2/acceptance.md), 2026-11-18, records its completed isolated security/browser/load and twenty-logo/two-season recovery scope. These checks, synthetic-asset authorization and explicit human acceptance do not supply real operational calendars/configuration/assets or complete the later integrated/profile-specific evidence in the rows below; their remaining scope stays open.

PHASE 3's [accepted and published verification](../docs/verification/phase-3/acceptance.md), 2026-11-28 (published at [`10452f65c481c3300bb94e31ca0b139d924a563a`](https://github.com/quocthai912/Whistle-EPL/commit/10452f65c481c3300bb94e31ca0b139d924a563a), Issues `#103`–`#130` Closed Completed, explicitly approved by the Team Leader on 2026-11-28), records its completed BM1/UC08–UC11/D057/D100 functional, security, recovery, scale (`20` clubs / `600` players / `300` real WebP portraits), and automated TD-01 scope. Real operational inputs (`O01`, `O02`, `O08`, `O09`, `O12`–`O14`), the Team-Leader-confirmed open live 5-human-participant TD-01 usability observation (under `O13`), and later-Phase gates (PHASE 4–10) remain open in the rows below.

| ID | Source | Remaining input or evidence |
|---|---|---|
| O01 | QĐ1.3-1.4 p.6; UC11 p.95 | Real operational-season cutoff/qualifying-age values and evidence. D097 fixes the isolated test values only; operational values still need UC06 approval. |
| O02 | QĐ1.5-1.6 p.7; UC08/10/11 | Real operational intake calendars and individual case evidence. D053/D055/D056/D075/D096 settle receipt/lifecycle/execution; D097 supplies test windows. |
| O03 | QĐ2.4-2.5 p.7; UC13 p.101 | Real operational planning duration/buffers approved through UC06 before the D061 freeze. D097 fixes test values; no silent operational defaults. |
| O05 | QĐ5.3/5.5 p.10; BM5.3 | Real operational Q/R configuration/source basis and UC06 approval. D070-D074 settle ranking/summary/lifecycle; D097 fixes Q=4/R=3 for tests. |
| O08 | PDF pp.42-46/60, UC03/08/13/14/17-19 | Complete the actual confidential credential handoff under D081/D096/D097. Supply the recipient and accountable operator. |
| O09 | BM1-BM3; PDF pp.37-38; UC07-UC20 | Physical SQL/Prisma and DTO implementations must preserve D092-D096 typed fields, snapshots, identity and scope. |
| O11 | TT-03 p.19; HQ-04 p.16; UC22 p.128 | Produce actual versioned XLSX template/report artifacts and executable bounded-parser/field-preservation verification using D078/D091/D097. Formats/limits/libraries/authority are selected; outputs are not implemented. |
| O12 | CN-01-CN-04 p.26, BM-03 p.23, TT-04 p.19 | Verify the selected deployment configuration and handover under D095-D097. |
| O13 | HQ-01-04 p.16, TT-01 p.19, BM-01 p.23, TD-01 p.29 | Supply the remaining operational and later-Phase workflow, dataset and authorized-asset measurements under their owning criteria. |
| O14 | BM-06/BM-07 p.24; TH-06 p.14 | Supply actual deployment domain/certificates/trusted proxy/credentials/off-host destination and provider configuration; run remaining reference-host interrupted-restore/reboot/elapsed-timer/rotation/off-host drills under D087-D089/D094/D097. The [foundation recovery evidence](../docs/verification/phase-1/recovery.md) records completed isolated recovery, including interruption and restart. Production verification applies to the selected deployment. No provider/domain is implicitly purchased or selected. |
| O16 | Figs.2.27/2.28 p.97; 2.42/2.44/2.45/2.49/2.51 | Chapter 3 writers retain figure/page traceability using their original hash-checked PDF. Current design treats UC11 as UC10 validation and includes source clean sheets; original analysis figures are not implementation APIs/schema. The PDF is intentionally not in this checkout. |

The original operational HQ-02 timing evidence remains outstanding after the
PHASE 5 lecturer-demo exception; retain it within O13. The
[D105 exception owner](quality.md#phase-5-lecturer-demo-execution-exception--2026-12-14)
and [actual campaign evidence](../docs/verification/phase-5/performance.md) distinguish
the approved demo scope from an original-threshold performance PASS. PHASE 5
lecturer-demo acceptance on 2026-12-15 does not close this O13 operational gate
or the remaining real-human/deployment/later-Phase work.

## Later external-media gate

Authorized asset sources/usage rights, actual fixture contents and optional selected-storage runtime settings must be supplied before their acceptance checks. Football/media-data API provider research and selection remain intentionally deferred under INT-01 until independent core acceptance; Highlightly is preferred and API-FOOTBALL/football-data.org remain references, not approved providers. This later research is not a missing first-version core API dependency. LS-01 is closed/excluded and creates no future implementation commitment.

## Resolution and evidence

Use the [confirmed decision index](design/README.md#confirmed-decisions) and owning rules, rather than reopening earlier interview-time uncertainty. Record operator values, future approved changes and real implementation/acceptance evidence in their owning documents when available. Preserve PDF/Git provenance and Phase status; do not mark unexecuted work complete or treat package approval as authorization to create code/Specs/Tasks/Issues in this interview.
