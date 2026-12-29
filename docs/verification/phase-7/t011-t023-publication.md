# PHASE 7 · T011–T023 publication

On 2026-12-29 the GitHub ref refs/heads/feat/phase-7-competition-reports
resolved to [e6f386217a506072ca06b97813ab3c2e560728fc](https://github.com/quocthai912/Whistle-EPL/commit/e6f386217a506072ca06b97813ab3c2e560728fc).
Its tree a2f2cbe28dcbfdc5ac5d157a0f086b7126db151e matched the local publication.
Review started at ee89a9dcb7857bd6fd8c2676348bd45e7e70fd86.
The tested working files were committed as
[projections](https://github.com/quocthai912/Whistle-EPL/commit/7b092afd7dbc26ba02c1e1b17b8acba46627d071),
[export](https://github.com/quocthai912/Whistle-EPL/commit/f36e9ed0561e2f2e1229ab66e676740902dc6af4),
[workspace](https://github.com/quocthai912/Whistle-EPL/commit/e8b739c5caa1543bef787c17208d82ea445b1411) and
[browser checks](https://github.com/quocthai912/Whistle-EPL/commit/0ff4f82fc086c3521af44f47426beb0614e2990e).
Only the Task checklist and [verification record](reports.md) changed between
the browser commit and publication. No hosted run was listed for this SHA.

Local format, lint, typecheck and build passed. See the [approved layout](ui-review.md)
and [UC22 contract](../../../specs/007-phase-7-season-reports/contracts/uc22.md).
The 103 passing tests include shared regression suites. HQ-04 and full
acceptance remain open. Publication does not establish merge or deployment.

## Criterion evidence

| Task and Issue | Source | Verified result |
| --- | --- | --- |
| T011 · [#406](https://github.com/quocthai912/Whistle-EPL/issues/406) | [phase-7-reports.spec.ts](https://github.com/quocthai912/Whistle-EPL/blob/e6f386217a506072ca06b97813ab3c2e560728fc/backend/tests/unit/phase-7-reports.spec.ts) | Aggregation tests cover 0–0 and 2–0, original groups, own goals, transfers, missing U21, repeated labels and alternative rules. Jest passed 71/71. |
| T012 · [#407](https://github.com/quocthai912/Whistle-EPL/issues/407) | [phase-7-export.spec.ts](https://github.com/quocthai912/Whistle-EPL/blob/e6f386217a506072ca06b97813ab3c2e560728fc/backend/tests/integration/phase-7-export.spec.ts) | Held generation covered fresh and stale keys, changed and unrelated sources, midnight, revocation, faults and denial without file bytes. Jest passed 71/71. |
| T013 · [#408](https://github.com/quocthai912/Whistle-EPL/issues/408) | [phase-7-reports.test.tsx](https://github.com/quocthai912/Whistle-EPL/blob/e6f386217a506072ca06b97813ab3c2e560728fc/frontend/tests/phase-7-reports.test.tsx) | Vitest passed 26/26 including pagination, late responses, empty and failure states, confirmation, focus, invalid MIME and protected images. |
| T014 · [#409](https://github.com/quocthai912/Whistle-EPL/issues/409) | [standings-calculation.ts](https://github.com/quocthai912/Whistle-EPL/blob/e6f386217a506072ca06b97813ab3c2e560728fc/backend/src/statistics-reporting/standings-calculation.ts) | The season engine verifies directed fixtures and frozen rules and retains unplayed clubs and original-group facts. Standings and projection tests passed within Jest 71/71. |
| T015 · [#410](https://github.com/quocthai912/Whistle-EPL/issues/410) | [match-reports.service.ts](https://github.com/quocthai912/Whistle-EPL/blob/e6f386217a506072ca06b97813ab3c2e560728fc/backend/src/match-results/match-reports.service.ts) | Official appearances and registration snapshots share a season lock. Jest verified wrong-season locks, transfers, missing U21 on either side and conflicting findings. |
| T016 · [#411](https://github.com/quocthai912/Whistle-EPL/issues/411) | [report-projection.service.ts](https://github.com/quocthai912/Whistle-EPL/blob/e6f386217a506072ca06b97813ab3c2e560728fc/backend/src/statistics-reporting/report-projection.service.ts) | Manual fixtures matched first-result gates, paired labels, totals and pending stakes. Browser checks covered Vietnam dates and all 20 standings and 40 scorers. |
| T017 · [#412](https://github.com/quocthai912/Whistle-EPL/issues/412) | [report-preview.service.ts](https://github.com/quocthai912/Whistle-EPL/blob/e6f386217a506072ca06b97813ab3c2e560728fc/backend/src/statistics-reporting/report-preview.service.ts) | HTTP tests verified account and form binding, one key across pages, fresh release decisions, stale rejection and unrelated changes. |
| T018 · [#413](https://github.com/quocthai912/Whistle-EPL/issues/413) | [report-workbook.service.ts](https://github.com/quocthai912/Whistle-EPL/blob/e6f386217a506072ca06b97813ab3c2e560728fc/backend/src/statistics-reporting/report-workbook.service.ts) | Reopened workbooks preserved literal names, long paired labels, headings, standalone notices and empty scorer lists. The height limit still applies above 23 aligned lines. |
| T019 · [#414](https://github.com/quocthai912/Whistle-EPL/issues/414) | [report-release.service.ts](https://github.com/quocthai912/Whistle-EPL/blob/e6f386217a506072ca06b97813ab3c2e560728fc/backend/src/statistics-reporting/report-release.service.ts) | Two private staging slots, size and digest checks and fresh release review were exercised with saturation, truncation, denial and directory cleanup after every HTTP test. |
| T020 · [#415](https://github.com/quocthai912/Whistle-EPL/issues/415) | [reports.controller.ts](https://github.com/quocthai912/Whistle-EPL/blob/e6f386217a506072ca06b97813ab3c2e560728fc/backend/src/statistics-reporting/reports.controller.ts) | Controller and application wiring passed authorized binary, no-store, typed JSON and direct denial checks for both forms, including closed seasons. |
| T021 · [#416](https://github.com/quocthai912/Whistle-EPL/issues/416) | [client.ts](https://github.com/quocthai912/Whistle-EPL/blob/e6f386217a506072ca06b97813ab3c2e560728fc/frontend/src/shared/http/client.ts) | Vitest passed 26/26 including scoped preview headers, MIME checks, JSON failures, expired sessions, URL cleanup and protected images. |
| T022 · [#417](https://github.com/quocthai912/Whistle-EPL/issues/417) | [ReportsWorkspace.tsx](https://github.com/quocthai912/Whistle-EPL/blob/e6f386217a506072ca06b97813ab3c2e560728fc/frontend/src/features/reports/ReportsWorkspace.tsx) | The approved selector, notices, pagination, cancellation, focus and explicit export passed in Chrome and Edge. Routing uses router.tsx and the existing AdministrationLayout menu. App.tsx retains the providers. |
| T023 · [#418](https://github.com/quocthai912/Whistle-EPL/issues/418) | [phase-7-reports.spec.ts](https://github.com/quocthai912/Whistle-EPL/blob/e6f386217a506072ca06b97813ab3c2e560728fc/tests/e2e/phase-7-reports.spec.ts) | Chrome and Edge passed 6/6. The independent reader checked every field for 20 standings and 40 scorers from page two, including literal names. Jest passed 71/71 and Vitest 26/26. |

## GitHub reconciliation

On 2026-12-29 GitHub confirmed all 13 Issues CLOSED with reason COMPLETED,
13/13 acceptance boxes checked, the completed label present and ready-for-agent
absent. Each Issue had one verified evidence comment. Only the acceptance
markers changed in the descriptions during the coordinated edit window.
Titles, assignees and native blockers matched the initial snapshot.
The feature ref and tree still matched the published implementation during read-back.

[#406](https://github.com/quocthai912/Whistle-EPL/issues/406#issuecomment-8159313242) · [#407](https://github.com/quocthai912/Whistle-EPL/issues/407#issuecomment-8159329693) · [#408](https://github.com/quocthai912/Whistle-EPL/issues/408#issuecomment-8159335052) · [#409](https://github.com/quocthai912/Whistle-EPL/issues/409#issuecomment-8159341210) · [#410](https://github.com/quocthai912/Whistle-EPL/issues/410#issuecomment-8159347383) · [#411](https://github.com/quocthai912/Whistle-EPL/issues/411#issuecomment-8159352684) · [#412](https://github.com/quocthai912/Whistle-EPL/issues/412#issuecomment-8159358867) · [#413](https://github.com/quocthai912/Whistle-EPL/issues/413#issuecomment-8159364481) · [#414](https://github.com/quocthai912/Whistle-EPL/issues/414#issuecomment-8159370131) · [#415](https://github.com/quocthai912/Whistle-EPL/issues/415#issuecomment-8159376281) · [#416](https://github.com/quocthai912/Whistle-EPL/issues/416#issuecomment-8159381548) · [#417](https://github.com/quocthai912/Whistle-EPL/issues/417#issuecomment-8159386947) · [#418](https://github.com/quocthai912/Whistle-EPL/issues/418#issuecomment-8159392258)

GitHub verified 23 CLOSED / 34 OPEN across #396–#452.
T001–T023 are complete. PHASE 7 remains IN_PROGRESS with T024–T057 open.
