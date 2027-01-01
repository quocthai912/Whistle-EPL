# PHASE 7 · T052–T054 publication

On 2026-12-31 the live GitHub ref `refs/heads/test/phase-7-security-regression-recovery` resolved to
[ff66d5c38ab8ac3dc00b7ecf9b6561728f653ca1](https://github.com/quocthai912/Whistle-EPL/commit/ff66d5c38ab8ac3dc00b7ecf9b6561728f653ca1).
Its tree `27e9728318ad4a0e53ecbbc341677280b2bb1e93` matched the tested working files committed after review base `b76ff8f` (`Merge pull request #458 from quocthai912/feat/phase-7-season-summary`).
The implementation and verification evidence span `b237eb6` (T052), `51e4c76` (T053) and `f13f660` (T054); `ff66d5c` updated `specs/007-phase-7-season-reports/tasks.md`.
No hosted Actions run was listed for the publication SHA. Publication on this branch establishes neither merge nor deployment.

## Evidence by acceptance criterion

The [Task definitions](../../../specs/007-phase-7-season-reports/tasks.md) govern this work.
Local verification records retain honest run outcomes and pre-existing limits without secrets: [security.md](security.md), [regression.md](regression.md) and [upgrade.md](upgrade.md). These checks do not establish reference-host HQ-04 performance or full-season operational backup profile expansion.

| Task | Issue | Pinned source | Evidence |
| --- | --- | --- | --- |
| T052 | [#447](https://github.com/quocthai912/Whistle-EPL/issues/447) · [result](https://github.com/quocthai912/Whistle-EPL/issues/447#issuecomment-8259690993) | [phase-7-security.spec.ts](https://github.com/quocthai912/Whistle-EPL/blob/ff66d5c38ab8ac3dc00b7ecf9b6561728f653ca1/backend/tests/integration/phase-7-security.spec.ts) | 10/10 integration checks passed (`165.307 s`) for release barriers, malformed inputs, `U01–U12` (zero added `SUCCESS` audits), cross-scope `404`/`403` and D094 UC04 isolation, audit rollback/replay/conflict/revocation, `CLOSED` season reads/exports, resource faults and staging recovery. |
| T053 | [#448](https://github.com/quocthai912/Whistle-EPL/issues/448) · [result](https://github.com/quocthai912/Whistle-EPL/issues/448#issuecomment-8259695609) | [phase-7-regression.spec.ts](https://github.com/quocthai912/Whistle-EPL/blob/ff66d5c38ab8ac3dc00b7ecf9b6561728f653ca1/tests/e2e/phase-7-regression.spec.ts) | Chrome & Edge E2E passed 2/2 (`9.8 m`) for unrelated season isolation, `V1 → UC19 → V2`, D099 club and stadium discontinue/resume preservation, UC05/06 closure and `360×800`/`768×1024`/`1366×768` public viewports with visual inspection. Backend unit 40/40, frontend Vitest 48/48 unique files (5-file sequential retry recorded), Phase 7 14/14, Phase 6 16/16. Pre-existing limits disclosed: Phase 1–5 72/73 (`phase-5-schema.spec.ts` `DROP DATABASE` statement timeout; solo retry 59/60) and untouched `ops/backup/set-format.py` `available-phase-5` profile. |
| T054 | [#449](https://github.com/quocthai912/Whistle-EPL/issues/449) · [result](https://github.com/quocthai912/Whistle-EPL/issues/449#issuecomment-8259699550) | [phase-7-upgrade.spec.ts](https://github.com/quocthai912/Whistle-EPL/blob/ff66d5c38ab8ac3dc00b7ecf9b6561728f653ca1/backend/tests/integration/phase-7-upgrade.spec.ts) | 3/3 integration checks passed (`145.917 s`) for clean install, staged pre-Phase-7 upgrade preserving legacy nullable snapshots, scoped editors and holds, preflight `23514` diagnostics, and D088 `pg_dump -Fc`/`pg_restore --exit-on-error` matching 12 table counts and SHA-256 `09dcecf151fb3b4f1956cd2528cc375c021aba26e01676457dc7a4afdcd8aa34` with empty `search_path` guards. Untouched `ops/backup/set-format.py` `available-phase-5` profile limit disclosed. |

## Tracker verification

On 2026-12-31 GitHub read-back confirmed 3/3 Issues (#447–#449) CLOSED with reason COMPLETED. Each had its single acceptance criterion checked, one linked evidence comment, the `completed` label and no `ready-for-agent` label. Only the acceptance checkbox markers changed in the descriptions. Titles, out-of-section text and assignees were unchanged.

Across #396–#452, 54 Issues are CLOSED and three remain OPEN (#450–#452, T055–T057). PHASE 7 remains `IN_PROGRESS`. The publication ref still resolved to `ff66d5c38ab8ac3dc00b7ecf9b6561728f653ca1` at final Issue verification, before this documentation commit.

## PR #459 CodeRabbit Remediation

All 9 review findings on PR #459 were addressed in tests, `.github/workflows/ci.yml` (`PHASE7_PG_CONTAINER` + `PHASE7_REQUIRE_PG_RESTORE: '1'`), and verification docs with zero production code or migration changes. Re-verification passed: `phase-7-security.spec.ts` **10/10** (9/10 full run + 1/1 targeted rerun after path fix), `phase-7-upgrade.spec.ts` **3/3 (`79.398 s`)** with D088 digest `7c32e4481a1ef938a3634acacb08366634a54087fcbd1abbdb9783f90a834dcf`, and `phase-7-regression.spec.ts` **2/2 (`10.1 m`)** in Chrome (`5.0 m`) and Edge (`4.8 m`). Issues `#447–#449` remain `CLOSED`/`COMPLETED`; `T055–T057` (`#450–#452`) and Phase acceptance remain open.
