# PHASE 7 · T024–T036 publication

On 2026-12-29 the GitHub ref refs/heads/feat/phase-7-ranking-resolution
resolved to [6c9edfe070029400ee901ac21b84cfc458360cc1](https://github.com/quocthai912/Whistle-EPL/commit/6c9edfe070029400ee901ac21b84cfc458360cc1).
Its tree 7965428a6404fd11708a8bc73f87050cad352f0a matched the local publication.
Review started at b235f5623f0686e33f31a41985a622caf627ff7c.
The tested working files were committed as
[database invariants](https://github.com/quocthai912/Whistle-EPL/commit/efa5338b2fbc94df85445836807dc6628e8d0553),
[playoff basis](https://github.com/quocthai912/Whistle-EPL/commit/6ff67150c28430fbca9c210704291df1d2118bd6),
[review and history](https://github.com/quocthai912/Whistle-EPL/commit/2d6467633031f3ae1b2e1978b13ae530caf0b7e8),
[correction rechecks](https://github.com/quocthai912/Whistle-EPL/commit/ce23bed705be049d10219d9e19fa16dade46dd67),
[ranking UI](https://github.com/quocthai912/Whistle-EPL/commit/4541e6e85b01bc944ea8c293a28b406374f63cec) and
[browser checks](https://github.com/quocthai912/Whistle-EPL/commit/6c9edfe070029400ee901ac21b84cfc458360cc1).
No hosted run was listed for this SHA.

Local format, lint, typecheck and production builds passed.
Local verification passed 8/8 unit tests, 75/75 PHASE 7 integration tests
across 7 suites (plus 11/11 focused rerun), 28/28 frontend component tests,
8/8 Chrome 159 and Edge 159 E2E checks, and clean plus PostgreSQL 17.11 upgrade
verification (`P7_UPGRADE`). See [ranking verification](ranking.md),
the [approved layout](ui-review.md) and the
[UC22 contract](../../../specs/007-phase-7-season-reports/contracts/uc22.md).
US3 (T037–T051), qualification/security/upgrade/load checks (T052–T057, HQ-04)
and PHASE 7 acceptance remain open. Publication does not establish merge or deployment.

## Criterion evidence

| Task and Issue | Source | Verified result |
| --- | --- | --- |
| T024 · [#419](https://github.com/quocthai912/Whistle-EPL/issues/419) | [phase-7-ranking.spec.ts](https://github.com/quocthai912/Whistle-EPL/blob/6c9edfe070029400ee901ac21b84cfc458360cc1/backend/tests/integration/phase-7-ranking.spec.ts) | Integration tests covered simultaneous case creation, exact permutations, evidence edits, editor separation, returns, withdrawals, stale approvals, both disposition orders, scoped sourceKey checks, revision conflicts, temporary block recovery, exact retries, and evidence reuse with distinct predecessor and original evidence. PHASE 7 integration passed 75/75 across 7 suites (plus 11/11 focused rerun). |
| T025 · [#420](https://github.com/quocthai912/Whistle-EPL/issues/420) | [phase-7-correction.spec.ts](https://github.com/quocthai912/Whistle-EPL/blob/6c9edfe070029400ee901ac21b84cfc458360cc1/backend/tests/integration/phase-7-correction.spec.ts) | UC19 correction integration tests verified unchanged scorer-only edits, changed mutual sporting facts, split and merged scopes, failed second-comparison rollback, and public/official atomicity within Jest 75/75 (plus 11/11 focused rerun). |
| T026 · [#421](https://github.com/quocthai912/Whistle-EPL/issues/421) | [phase-7-ranking.test.tsx](https://github.com/quocthai912/Whistle-EPL/blob/6c9edfe070029400ee901ac21b84cfc458360cc1/frontend/tests/phase-7-ranking.test.tsx) | Vitest passed 28/28 across ranking, reports, and UC20 component suites, covering independent review, changed evidence, warning removal, stale conflicts, and historical access. |
| T027 · [#422](https://github.com/quocthai912/Whistle-EPL/issues/422) | [schema.prisma](https://github.com/quocthai912/Whistle-EPL/blob/6c9edfe070029400ee901ac21b84cfc458360cc1/backend/prisma/schema.prisma) | Extended Prisma schema with ranking case, scoped version, club assignment, editor, comparison, and obligation models, D095 text length bounds (playoffSummary 2,000; originalReference 500), and separate predecessor/original-evidence links. Verified by prisma validate, clean/upgrade migrations, and phase-7-ranking-schema.spec.ts. |
| T028 · [#423](https://github.com/quocthai912/Whistle-EPL/issues/423) | [migration.sql](https://github.com/quocthai912/Whistle-EPL/blob/6c9edfe070029400ee901ac21b84cfc458360cc1/backend/prisma/migrations/202612280001_phase7_ranking/migration.sql) | Enforced model check constraints, composite foreign keys, partial uniqueness, and append-only recheck/scope-edge guards. Verified on clean PostgreSQL 17.11, upgrade over an existing pre-migration season (P7_UPGRADE), and invalid-insert tests in phase-7-ranking-schema.spec.ts within Jest 75/75. |
| T029 · [#424](https://github.com/quocthai912/Whistle-EPL/issues/424) | [ranking-basis.ts](https://github.com/quocthai912/Whistle-EPL/blob/6c9edfe070029400ee901ac21b84cfc458360cc1/backend/src/statistics-reporting/ranking-basis.ts) | Implemented fixed-group head-to-head calculations, stake intersections, sorted scope sets, and FR-018 sporting-basis comparisons. Unit tests in phase-7-ranking-basis.spec.ts and PHASE 5 standings passed 8/8, including the readiness §10 nonrecursive A/B/C example and disjoint groups. |
| T030 · [#425](https://github.com/quocthai912/Whistle-EPL/issues/425) | [ranking-resolutions.service.ts](https://github.com/quocthai912/Whistle-EPL/blob/6c9edfe070029400ee901ac21b84cfc458360cc1/backend/src/statistics-reporting/ranking-resolutions.service.ts) | Implemented scoped case creation, evidence edits, immutable submission, return, withdrawal, independent approval, and correction with preserved editor sets and stale Draft/submission recovery without requiring source equality. Verified within Jest 75/75 (plus 11/11 focused rerun). |
| T031 · [#426](https://github.com/quocthai912/Whistle-EPL/issues/426) | [ranking-review.service.ts](https://github.com/quocthai912/Whistle-EPL/blob/6c9edfe070029400ee901ac21b84cfc458360cc1/backend/src/statistics-reporting/ranking-review.service.ts) | Implemented per-order review projections, append-only scope edges, stale decision rejection, same-scope evidence reuse validation across returned predecessors, and independent No longer required disposition. Verified within Jest 75/75 (plus 11/11 focused rerun). |
| T032 · [#427](https://github.com/quocthai912/Whistle-EPL/issues/427) | [result-decisions.service.ts](https://github.com/quocthai912/Whistle-EPL/blob/6c9edfe070029400ee901ac21b84cfc458360cc1/backend/src/match-results/result-decisions.service.ts) | Integrated atomic ranking rechecks after UC19 standings rebuild under covered season/ranking locks, persisting unchanged comparisons, suspending changed orders, and invalidating confirmed summaries before audit. Ranking recheck rollback and confirmed-summary invalidation/rollback are covered by `phase-7-correction.spec.ts` alongside PHASE 5 suites (`phase-5-corrections.spec.ts`, `phase-5-source-reviews.spec.ts`). |
| T033 · [#428](https://github.com/quocthai912/Whistle-EPL/issues/428) | [statistics-query.service.ts](https://github.com/quocthai912/Whistle-EPL/blob/6c9edfe070029400ee901ac21b84cfc458360cc1/backend/src/statistics-reporting/statistics-query.service.ts) | Applied effective ranking orders across official standings, public standings, BM5.1 projections, and dashboard queries via effective-standings.ts, recomputing ranks, groups, shared flags, pending state, and BM5.1 digest together while preserving BM5.2 and regular totals. Verified by phase-7-ranking-views.spec.ts within Jest 75/75 and E2E 8/8. |
| T034 · [#429](https://github.com/quocthai912/Whistle-EPL/issues/429) | [ranking-resolutions.controller.ts](https://github.com/quocthai912/Whistle-EPL/blob/6c9edfe070029400ee901ac21b84cfc458360cc1/backend/src/statistics-reporting/ranking-resolutions.controller.ts) | Registered explicit scoped ranking actions, version detail, history filtering, and scoped sourceKey issuance/revalidation in ranking-resolutions.controller.ts and backend/src/app.module.ts, rejecting cross-case, delegated, and stale requests. Verified within Jest 75/75 (full security campaign remains tracked in T052). |
| T035 · [#430](https://github.com/quocthai912/Whistle-EPL/issues/430) | [RankingReview.tsx](https://github.com/quocthai912/Whistle-EPL/blob/6c9edfe070029400ee901ac21b84cfc458360cc1/frontend/src/features/reports/RankingReview.tsx) | Built ranking preparation, independent review, separate disposition, history, and warning recovery screens (RankingReview.tsx, RankingDraft.tsx, RankingHistory.tsx), integrated into ReportsWorkspace.tsx and aligned with OfficialStatisticsPanel.tsx with revision/sourceKey binding and stale-action clearing. Verified by Vitest 28/28 and Chrome/Edge E2E 8/8. |
| T036 · [#431](https://github.com/quocthai912/Whistle-EPL/issues/431) | [phase-7-ranking.spec.ts](https://github.com/quocthai912/Whistle-EPL/blob/6c9edfe070029400ee901ac21b84cfc458360cc1/tests/e2e/phase-7-ranking.spec.ts) | Chrome 159 and Edge 159 passed 8/8 across PHASE 7 E2E suites, verifying real independent playoff approval, UC19 correction revalidation, history filtering, and cross-surface agreement across dashboard, public standings, UC20, and reopened XLSX exports without evidence leakage, recorded in docs/verification/phase-7/ranking.md. |

## GitHub reconciliation

On 2026-12-29 GitHub confirmed all 13 Issues CLOSED with reason COMPLETED,
13/13 acceptance boxes checked, the completed label present and ready-for-agent
absent. Each Issue had one verified evidence comment. Only the acceptance
markers changed in the descriptions during the coordinated edit window.
Titles, assignees and native blockers matched the initial snapshot.
The feature ref and tree still matched the published implementation during read-back.

[#419](https://github.com/quocthai912/Whistle-EPL/issues/419#issuecomment-8187420334) · [#420](https://github.com/quocthai912/Whistle-EPL/issues/420#issuecomment-8187426591) · [#421](https://github.com/quocthai912/Whistle-EPL/issues/421#issuecomment-8187432694) · [#422](https://github.com/quocthai912/Whistle-EPL/issues/422#issuecomment-8187438679) · [#423](https://github.com/quocthai912/Whistle-EPL/issues/423#issuecomment-8187444628) · [#424](https://github.com/quocthai912/Whistle-EPL/issues/424#issuecomment-8187449945) · [#425](https://github.com/quocthai912/Whistle-EPL/issues/425#issuecomment-8187456427) · [#426](https://github.com/quocthai912/Whistle-EPL/issues/426#issuecomment-8187462300) · [#427](https://github.com/quocthai912/Whistle-EPL/issues/427#issuecomment-8187468109) · [#428](https://github.com/quocthai912/Whistle-EPL/issues/428#issuecomment-8187473734) · [#429](https://github.com/quocthai912/Whistle-EPL/issues/429#issuecomment-8187479469) · [#430](https://github.com/quocthai912/Whistle-EPL/issues/430#issuecomment-8187485306) · [#431](https://github.com/quocthai912/Whistle-EPL/issues/431#issuecomment-8187491216)

GitHub verified 36 CLOSED / 21 OPEN across #396–#452.
T001–T036 are complete. PHASE 7 remains IN_PROGRESS with T037–T057 open.
