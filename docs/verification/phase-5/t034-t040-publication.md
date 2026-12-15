# T034–T040 publication and Issue reconciliation

Verified 2026-12-13 (Asia/Bangkok), repository `quocthai912/Whistle-EPL`.
Implementation and its verification documents are published at
[`3f06db37c76535a6d532ec2cfd27fd23b91a4fd5`](https://github.com/quocthai912/Whistle-EPL/commit/3f06db37c76535a6d532ec2cfd27fd23b91a4fd5)
on live `refs/heads/feat/phase5-t034-t040`. Original review base:
`b345ca3676d985a76ae623fd7498d3d73b528a4f`. The live ref equals that implementation
commit; the remote compare reports one commit ahead of the review base.

The complete live tree preserves **27/27 changed/added blobs**, **20/20 tested
implementation/test/style identities** and **32/32 migration identities**.
The tested SHA-256 working-file identities and Git blob identities both match the
live tree, accounting for the repository's normal Git clean filters. No application
change or regression rerun is needed for this documentation/tracker operation.
The GitHub Actions query returned no runs for this branch/commit; the local test
results below do not establish hosted CI, merge or deployment.

## Verified Acceptance Criteria snapshot

All criteria below were fetched in full from their actual Acceptance criteria
sections, including T037's continuation clauses. Canonical Task identity and
`specs/005-phase-5-results-statistics/tasks.md` were checked in every Issue.

| Task / Issue | ACs | Evidence supporting every criterion |
|---|---:|---|
| T034 / [#244](https://github.com/quocthai912/Whistle-EPL/issues/244) | 1 | [Real correction/delegation browser evidence](https://github.com/quocthai912/Whistle-EPL/blob/3f06db37c76535a6d532ec2cfd27fd23b91a4fd5/docs/verification/phase-5/corrections.md): Chrome/Edge 2/2, real delegated preparation, direct approval 403, independent decision, old result while pending |
| T035 / [#245](https://github.com/quocthai912/Whistle-EPL/issues/245) | 1 | [Statistics evidence](https://github.com/quocthai912/Whistle-EPL/blob/3f06db37c76535a6d532ec2cfd27fd23b91a4fd5/docs/verification/phase-5/statistics.md): 12 PostgreSQL statistics cases; independent N4/N6, zero/shared leaders, transfer, no manual editor |
| T036 / [#246](https://github.com/quocthai912/Whistle-EPL/issues/246) | 1 | [Query owner](https://github.com/quocthai912/Whistle-EPL/blob/3f06db37c76535a6d532ec2cfd27fd23b91a4fd5/backend/src/statistics-reporting/statistics-query.service.ts): authorized shared-lock snapshot, current-source verification, shared ranks, complete leader lists and unresolved stakes; actual UC22 owner stays deferred |
| T037 / [#247](https://github.com/quocthai912/Whistle-EPL/issues/247) | 3 | Historical report-club contribution joins, no `currentClubId`, missing projection fails closed. C29: all club equations/counts and exact signed bigint points are covered by schema/rebuild/manual-oracle tests. C30: official appearances, own-goal exclusion and report-GK clean sheets are covered by the calculation owner, transfer HTTP case and real 2–0→1–1 browser assertions. See [published statistics tests](https://github.com/quocthai912/Whistle-EPL/blob/3f06db37c76535a6d532ec2cfd27fd23b91a4fd5/backend/tests/integration/phase-5-statistics.spec.ts) and [statistics evidence](https://github.com/quocthai912/Whistle-EPL/blob/3f06db37c76535a6d532ec2cfd27fd23b91a4fd5/docs/verification/phase-5/statistics.md) |
| T038 / [#248](https://github.com/quocthai912/Whistle-EPL/issues/248) | 1 | [Published statistics/history evidence](https://github.com/quocthai912/Whistle-EPL/blob/3f06db37c76535a6d532ec2cfd27fd23b91a4fd5/docs/verification/phase-5/statistics.md): workflow-local read-only views, denied-access clearing, current/history distinction, tied recipients, 11 focused rendered tests and inspected desktop captures; no PHASE 6 dashboard |
| T039 / [#249](https://github.com/quocthai912/Whistle-EPL/issues/249) | 1 | [Integrity owner](https://github.com/quocthai912/Whistle-EPL/blob/3f06db37c76535a6d532ec2cfd27fd23b91a4fd5/backend/src/statistics-reporting/projection-integrity.service.ts) and PostgreSQL tests: exact-revision exclusive-lock recovery, caller rollback, same sporting revision and GET non-repair |
| T040 / [#250](https://github.com/quocthai912/Whistle-EPL/issues/250) | 1 | [Published statistics evidence](https://github.com/quocthai912/Whistle-EPL/blob/3f06db37c76535a6d532ec2cfd27fd23b91a4fd5/docs/verification/phase-5/statistics.md): Chrome/Edge read/history/shared-rank feedback; independent 20-club/38-round/380-Match/600-profile oracle and a second season that leaves the first unchanged |

Total: **9/9 supported Acceptance Criteria**. Existing results are reused without
relabelling failures: 12 statistics PostgreSQL cases pass; corrections have 6/9 at
the configured 20-second budget plus 3/3 qualified retries with a 60-second runner
budget. All assertions remain intact. Root quality/build, 182 backend units,
55 PHASE 5 frontend tests and the final 11 focused frontend tests pass. Final
Chrome/Edge 2/2 pass and desktop renderings were inspected. Independent Standards /
Spec review and selected-scope convergence have zero open findings.

## Tracker synchronization

**Verified complete: 7/7 Issues, 9/9 checked Acceptance Criteria.**
Fresh final read-back: `2026-12-13T14:11:00.870506+00:00`.

| Task / Issue | Checked ACs | Final read-back | Commit-pinned evidence comment |
|---|---:|---|---|
| T034 / [#244](https://github.com/quocthai912/Whistle-EPL/issues/244) | 1/1 | `CLOSED/COMPLETED`, `completed`, no `ready-for-agent` | [Evidence](https://github.com/quocthai912/Whistle-EPL/issues/244#issuecomment-7673809340) |
| T035 / [#245](https://github.com/quocthai912/Whistle-EPL/issues/245) | 1/1 | `CLOSED/COMPLETED`, `completed`, no `ready-for-agent` | [Evidence](https://github.com/quocthai912/Whistle-EPL/issues/245#issuecomment-7673815237) |
| T036 / [#246](https://github.com/quocthai912/Whistle-EPL/issues/246) | 1/1 | `CLOSED/COMPLETED`, `completed`, no `ready-for-agent` | [Evidence](https://github.com/quocthai912/Whistle-EPL/issues/246#issuecomment-7673820871) |
| T037 / [#247](https://github.com/quocthai912/Whistle-EPL/issues/247) | 3/3 | `CLOSED/COMPLETED`, `completed`, no `ready-for-agent` | [Evidence](https://github.com/quocthai912/Whistle-EPL/issues/247#issuecomment-7673826450) |
| T038 / [#248](https://github.com/quocthai912/Whistle-EPL/issues/248) | 1/1 | `CLOSED/COMPLETED`, `completed`, no `ready-for-agent` | [Evidence](https://github.com/quocthai912/Whistle-EPL/issues/248#issuecomment-7673832209) |
| T039 / [#249](https://github.com/quocthai912/Whistle-EPL/issues/249) | 1/1 | `CLOSED/COMPLETED`, `completed`, no `ready-for-agent` | [Evidence](https://github.com/quocthai912/Whistle-EPL/issues/249#issuecomment-7673837760) |
| T040 / [#250](https://github.com/quocthai912/Whistle-EPL/issues/250) | 1/1 | `CLOSED/COMPLETED`, `completed`, no `ready-for-agent` | [Evidence](https://github.com/quocthai912/Whistle-EPL/issues/250#issuecomment-7673843299) |

Every original title, criterion wording/list structure, assignee, unrelated label,
out-of-acceptance body section and native blocking relationship was preserved.
Only the verified Acceptance Criteria checkboxes changed in each Issue body.
Every Issue has exactly one matching completion comment for this implementation.
The existing `completed` label was added and `ready-for-agent` removed.

The user explicitly confirmed a coordinated exclusive body-edit window for
#244–#250 until completion is reported. No API revision precondition was assumed.
The live ref and full criteria were checked before each completion stage and again
after all closures; the final live SHA remains `3f06db37c76535a6d532ec2cfd27fd23b91a4fd5`.

PHASE 5 Task Issues: **40 CLOSED / 29 OPEN**, across all 69 canonical Task Issues.
T001–T040 are complete and published (40/69); T041–T069 are unchanged.
[Machine-readable read-back](t034-t040-publication.json) records the observed
states/counts/comments and criteria fingerprints. Raw payloads and initial/final
snapshots remain under ignored `.verification/close-t034-t040/`.

## Retained limits

Publication on the feature branch does not establish merge, deployment, hosted CI,
whole-feature convergence or PHASE 5 human acceptance. T041–T069 and all Phase
acceptance checkboxes are unchanged; PHASE 5 remains `IN_PROGRESS`. No benchmark,
full operational restore or human-usability gate is inferred. These new publication
and tracker synchronization documents remain local until separately committed/pushed.
