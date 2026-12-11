# T004–T012 Results foundation verification

Date: 2026-12-11 (Asia/Bangkok). Review baseline: `3901ae912bc730ec106e0a517c0cf2aca0c167c8`. Implementation is local on `feat/phase-5-results-foundation`; this report does not establish publication or hosted CI success.

## Authorized scope and seams

The Team Leader requested T004–T012 and confirmed the SQL/PostgreSQL and source-catalog seams, command/receipt execution including rollback/retry, independent standings/achievement fixtures, and `rebuildSeason` in a real caller-owned transaction. HTTP/UI and the story coordinators from T013 onward remain outside this delivery. The fixed review baseline was explicitly confirmed.

The [approved Tasks](../../../specs/005-phase-5-results-statistics/tasks.md), [data-model clauses C01–C42](../../../specs/005-phase-5-results-statistics/data-model.md), and [execution contract](../../../specs/005-phase-5-results-statistics/contracts/execution.md) own intent. Earlier [T004 RED evidence](t004-schema-tests.md) and [publication evidence](t004-publication.md) remain historical milestones.

## Implementation and criterion mapping

| Task | Delivered foundation | Verification |
|---|---|---|
| T004 | Expanded scoped SQL tests; a generic isolated CI connection controls a separately admitted, randomly named PHASE 5 test database | 38 schema cases, including populated PHASE 4 upgrade and legacy Match identity guards; 38/38 also run with `whistle_test_ci` control |
| T005 | Typed report case/version/editor/schedule basis, Appearance, goal/card events, Match actual fields and own confirmed official pointer | Wrong season/Match/case/player/catalog rejection, submitted content/children retention, selective snapshots and lifecycle metadata |
| T006 | First-result freeze, signed club/player projections, separate review revision, progression correction and report-return link | Immutable applicable freeze, separate pending slots, evidenced ENDED→NOT_STARTED reversal, final accepted/returned pointer states |
| T007 | Third schedule origin, immutable player-correction basis, persistent typed causes, review contributors/registration bases and same-season summary holds | Scope/retention, independent contributors-excluded decisions, exact fresh no-impact release and stale-source rejection |
| T008 | Additive integrity migration, restrictive FK/delete/update rules, scoped indexes and restore-safe function search paths | Schema suite; Prisma schema diff is empty; scoped restore/rebuild check below |
| T009 | Results action locks/intents/acknowledgements/audit policies and execution interface over the existing execution module | Real current-access-before-replay, changed-intent conflict, frozen client intent, SQLSTATE 40001 rollback/retry, bounded audit allowlists |
| T010 | Static capability registration and actual Results/catalog/impact/projection providers with actual column/type/enabled-trigger checks | Absent/partial/failed/missing-column/known-empty distinctions; installed schema without adapter is unavailable; deferred UC22 readiness stays unavailable |
| T011 | Independent standings/achievement expectations using the approved N4/N6/N20 fixtures | Negative configured points, original-group H2H, competition rank, zero/shared leaders, own goals, duplicate-looking event identities and historical club attribution |
| T012 | Pure calculators and full affected-season rebuild inside the caller transaction, using only current official pointers | Zero approved-club rows, current correction replacement without historical duplication, first freeze retention, stale numeric projection detection, rollback and controlled rebuild |

The two new migrations add 21 typed tables and extend existing tables; none of the 20 published migrations is edited. SQL enforces persistent invariants. Authority, genuine source discovery, all write/history/receipt effects and full UC16–UC19 orchestration are delivered by their later owning Tasks; SQL fixtures are not evidence that those workflows already exist. In particular, a source provider does not enable UC22 generation/finalization.

## Environment and reproducible checks

Windows, Node 24.14.0, pnpm 10.33.2, PostgreSQL 17.11 in task-created disposable containers. Image: `sha256:839fbb5a4942a7758dd93e18b42ea5649807491a0545b5eeeb8f0b8bb11857a5`. Containers have no host bind mounts and expose a dynamic loopback port. Connection secrets remain only in ignored local verification files. No demo or operational database is used.

Set `NODE_ENV=test`, `TEST_DATABASE_URL` to a positively admitted loopback `whistle_test_*` target, and keep operational `DATABASE_URL` unset while running tests. Deploy migrations with an explicitly selected disposable target. The schema suite requires CREATE DATABASE permission and replays all published migrations against populated earlier-Phase fixtures before applying the two new migrations.

| Check | Result |
|---|---|
| Schema SQL contracts | PASS — 38/38 |
| Generic CI control profile | PASS — 38/38; suite creates/drops its own PHASE 5 database |
| Fresh deploy / Prisma migration diff | PASS — 22 migrations deployed; empty diff |
| Root lint / typecheck / build | PASS |
| Root units | PASS — `pnpm test:unit` exits 0: 19 backend suites / 148 cases and 25 frontend files / 246 cases. The original concurrent-run failures remain below |
| Full PostgreSQL integration | First broad run: 53/58 suites, 437/443 cases PASS; isolated remediation recheck: 14/14 suites, 163/163 cases PASS. Final coverage across both runs: 58/58 suites, 443/443 cases; all 45 PHASE 5 integration cases pass |
| Scoped dump/restore, stale rejection and rebuild identity | PASS — 90 public tables / 369 rows identical after restore; 120 enabled triggers retained; current correction rebuild at revision 2 equivalent |

Reproduction: `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, `pnpm build`, `pnpm test:unit`, and `pnpm test:integration`. The focused source/execution/rebuild suites can be selected with `--runTestsByPath tests/integration/phase-5-dependencies.spec.ts tests/integration/phase-5-execution.spec.ts tests/integration/phase-5-statistics.spec.ts`; select `phase-5-schema.spec.ts` separately for its database-owning migration tests. Local raw logs/results are retained under ignored `.verification/foundation/`.

The C42 check used a separately admitted `whistle_test_phase5_integration_restore_source` database, seeded through the statistics suite with a historical confirmed report, first-result freeze and current confirmed correction. `pg_dump -Fc` and `pg_restore --exit-on-error` copied it into a new randomly named `whistle_test_phase5_restore_*` database in the same isolated container. Counts and canonical sorted-JSON row digests match for all 90 public tables (369 rows). The restored module detects deliberately stale projection revisions and rebuilds the exact current-official output (one current report, two clubs, two players, statistics revision 2). Every protected non-projection table remains identical after rebuild; the restore target is dropped in cleanup. This scoped schema/source round trip does not execute the later T066 same-set media/maintenance/session-invalidation operational drill.

## Failures and review disposition

The published T004-only CI run `48595176402` failed at profile admission: CI supplies `whistle_test_ci`, while the former test required a PHASE 5 control name. The revised test admits the generic isolated control connection and independently guards its newly created PHASE 5 database. A real local run under that CI control name passes. This is not a claim that a new hosted run has passed.

Initial expected T004 failures were followed by implementation and vertical RED→GREEN checks for source schema shape, actual projection sources and review findings. Intermediate runs exposed an incorrect shared trigger-record field access, an audit test expecting silent redaction instead of documented rejection, and a duplicate relation inventory entry; all were corrected. Early runs with an aliased `DATABASE_URL` were correctly rejected by the isolation guard. An earlier broad diagnostic run was interrupted; a later broad run was stopped when the final integrity migration changed. Neither interrupted run is counted as PASS.

Broad regression also identified earlier-Phase fixtures that set IN_PROGRESS/ENDED without actual instants, plus assumptions that Results/master-impact sources were not installed. Fixtures now retain the intended started/ended state with coherent actual times. Installed sources are asserted KNOWN; deferred publication remains UNAVAILABLE. Explicit pre-Results catalog injection still proves absence, and complete-schema missing-adapter/provider-failure probes retain distinct expected causes. The old three-table inventory produced four observed REDs before this adjustment. No rejection, transaction timeout, polling deadline or performance threshold is relaxed.

The first completed broad PostgreSQL run recorded six failures: three former source-availability expectations, one state fixture missing actual instants, and two timing failures (the 380-Match publication-lock observation and an existing 20-second adjustment test). All 45 PHASE 5 integration cases passed in that run. The isolated 14-suite rerun passes all 163 cases with unchanged timeouts, including both timing failures and every changed legacy suite; final coverage across the broad and recheck runs is 58 suites / 443 passing cases. The broad command's original exit 1 remains recorded. Concurrent root units passed 148 backend cases; frontend had 237/246 passing with nine timing failures in `phase-4-postponement.spec.tsx` and `phase-4-schedule-drafts.spec.tsx`. No frontend source/test code is changed by this delivery. After PostgreSQL completed, the same full `pnpm test:unit` command passed with exit 0: all 148 backend and 246 frontend cases, with the same assertions/time limits (frontend duration 818.49 s versus 1688.22 s during the concurrent run). Initial failures remain recorded rather than relabeled PASS.

Independent review against the confirmed baseline found and resolved: freeze rule/time/first-report coherence; direct Draft decision bypass; ENDED→NOT_STARTED reversal; stale no-impact hold release; final progression accepted-pointer/returned-link integrity; and misleading Prisma relation names. The last two SQL findings each have an observed RED run followed by 38/38 GREEN. Final rechecks report **Standards: 0 open findings; Spec: 0 open findings**. Tooling-only checks remain separate from review.

## Standards

The independent final rechecks report **0 open findings**. Semantic Prisma relation names now identify Appearance and report versions correctly. Final regression corrections preserve the intended behavior-sensitive tests; no documented-standard breach or actionable heuristic smell remains. Pending test reruns are not treated as PASS by the review.

## Spec

The independent final rechecks report **0 open findings** for T004–T012. The freeze, transition, reversal, snapshot, fresh-hold and final-pointer/link corrections are verified in SQL. The final legacy source expectations preserve wrong-season concealment, unauthorized-access rejection, immutable identity and exact affected-source checks. Later story coordinators and acceptance evidence remain assigned to their approved Tasks.

Review summary: Standards **0** open; Spec **0** open. Neither axis has a remaining severity finding.

## Convergence and evidence limits

Scoped convergence assesses the nine selected Tasks, their two migrations, execution/source/calculation modules, the applicable foundation obligations of C01–C42 and all five Constitution principles. Full story acceptance, HTTP/UI, performance/security/browser campaigns and operational recovery are already assigned to T013–T069. They are neither duplicated as new convergence Tasks nor marked complete. No Phase acceptance checklist item is satisfied by foundation-only evidence.

Scoped outcome: **converged for T004–T012** — 9 selected Tasks, applicable foundation responsibilities across 42 data-model clauses, and 5 Constitution principles assessed; 0 remaining scoped findings (missing/partial/contradicts/unrequested), 0 new convergence Tasks. The assessment leaves `tasks.md` unchanged (SHA-256 `416ac21d1df043ead070ae615d7d9c28679f424501a46085799fcc4240128858` at that checkpoint). The implementation step separately checks T005–T012; T001–T012 are locally complete (12/69). Whole-feature/story acceptance still requires T013–T069.

[Source identities](t004-t012-source-identities.json) pin all 37 changed/added backend implementation and test files and verify 20/20 published migrations unchanged. [Machine-readable check results](t004-t012-check-results.json) retain the failed broad run, passing 14-suite recheck, final per-suite coverage, passing full-unit rerun, scoped restore result and local raw-log SHA-256 identities. The five verified task-created PostgreSQL containers and their anonymous volumes are removed after the database checks; demo containers and operational databases are untouched. The implementation is committed locally in the four groups below; this evidence/Context/Task record is a separate fifth commit. No push or GitHub Issue update is performed in this commit-splitting step.

## Grouped local commits

| Commit | Scope | Files |
|---|---|---|
| `d357faf` | feat(results): add typed schema and integrity guards | 8 |
| `f265c05` | feat(results): add command execution and audit safeguards | 7 |
| `3b021d9` | feat(statistics): add standings and achievement calculators | 4 |
| `b2e731b` | feat(results): wire sources and transactional statistics rebuild | 18 |
| This record | Task completion, Context and verification evidence | 6 |

All 37 committed backend blobs match the tested sources after CRLF normalization. Git normalizes line endings in the two new SQL migration files; the original tested `sha256` values are preserved, and `gitBlob` / `committedSha256` record the repository bytes. Commit grouping does not change application behavior; the earlier verification results apply to the combined implementation tree. Intermediate commits are not claimed to have passed the full integration suite independently.
