# PR #283 second-round remediation

Status: **14 findings addressed (including guarded recovery); 1 blocked by published
migration immutability**. Both Outside diff findings are addressed. Local verification
is complete; the remaining blocker is not relabeled fixed or waived.

Baseline: `c8774c901983143617783738662d6be242cb0283` on
`feat/phase-5-results-foundation`. Review: [6303036348](https://github.com/quocthai912/Whistle-EPL/pull/283#pullrequestreview-6303036348),
submitted 2026-12-11T17:11:13Z. Rechecked 2026-12-12 (Asia/Bangkok): same review
and HEAD; GitHub currently reports the PR closed. No GitHub mutation was performed.

All 13 inline comments and both Outside diff comments were inspected, along with
paginated review/thread/conversation history. The previous44-finding report is a
historical first-round milestone, not evidence for this changed tree. All 15 latest
findings were valid against the current HEAD. Raw API pages and execution logs are
private ignored artifacts under `.verification/pr283-r2/`.

## Finding-by-finding reconciliation

The file names below are relative to the repository. `schema` means
`backend/tests/integration/phase-5-schema.spec.ts`; `migration recovery` means
`backend/tests/integration/phase-5-migration-recovery.spec.ts`.
The final results below are bound to the [source/check identities](pr283-round-2-evidence.json).
Resolution status for rows1 and3–15 is **ADDRESSED**; row2 is **BLOCKED**.
Row1's guarded recovery conditions remain operator prerequisites, not a claim that
the unchanged migration can be blindly retried after an interruption.

| # | Finding / severity | Root cause | Changed files | Resolution and regression evidence | Remaining blocker |
|---|---|---|---|---|---|
| 1 | [Interrupted005 cannot retry](https://github.com/quocthai912/Whistle-EPL/pull/283#discussion_r4891153398), Major | DDL commits before validation; retry drops an already missing unique key. | `backend/scripts/phase5-migration-recovery.cjs`, `backend/scripts/phase5-migration-recovery.d.cts`, migration recovery test, `docs/operations/phase-5-migration-recovery.md` | Recovery implemented without editing005. Real Prisma failures at first/second validation restore the trusted preimage, then standard `resolve --rolled-back` and unchanged deploy succeed. A failure after repair but before bookkeeping refuses schema-only rollback without further mutation. Initial three recovery cases PASS. | No schema-only recovery without a trusted pre005 checkpoint or when business rows changed; use a verified matched pre005 backup and its matching recovery profile/target. |
| 2 | [Repeated no-op revision increments](https://github.com/quocthai912/Whistle-EPL/pull/283#discussion_r4891153409), Minor | Published005 selects every current approved null-proof decision, including rows already repaired by003. | Migration recovery characterization test; migration recovery runbook. Product SQL unchanged. | **BLOCKED by migration immutability.** The added already-repaired case characterizes this behavior; it does not claim it fixed. No revisions are decremented or invented. | Editing published005 conflicts with the explicit migration policy. A later migration cannot prevent005's earlier execution. Requires an approved policy/release decision; no exception is assumed. |
| 3 | [UUID spelling duplicates in lock discovery](https://github.com/quocthai912/Whistle-EPL/pull/283#discussion_r4891153419), Minor | Set deduplication ran before lowercasing UUIDs. | `backend/src/scheduling/schedule-changes.service.ts`, `backend/tests/integration/phase-4-adjustments.spec.ts` | Normalize before discovery Set; true duplicate input remains400. Actual edit/submit/return/successor regression: baseline500, focused GREEN PASS. | None identified. |
| 4 | [Old Match identity function passes catalog](https://github.com/quocthai912/Whistle-EPL/pull/283#discussion_r4891153429), Minor | Named enabled trigger was accepted without checking its function/body. | `backend/src/season-regulations/results-schema-catalog.ts`, schema test | Verify exact owning function OID and normalized published Results body fingerprint. Replacing it with the actual Phase4 body changes verification from true to false. Focused PG PASS. | None identified. |
| 5 | [Appearance missing from review prerequisites](https://github.com/quocthai912/Whistle-EPL/pull/283#discussion_r4891153442), Minor | Zero-cause provider did not require an Appearance relation. | `backend/src/season-regulations/season-dependencies.port.ts`, schema test | Appearance is required. Transactionally renaming it produces UNAVAILABLE instead of KNOWN. Focused PG PASS. | None identified. |
| 6 | [Setup/teardown deadline mismatch](https://github.com/quocthai912/Whistle-EPL/pull/283#discussion_r4891153452), Minor | Default teardown budget was shorter than pending setup; ownership could arrive late. | Schema test; `backend/tests/unit/phase-5-schema-cleanup.spec.ts` | Bound connection/query/statement times, setup deadline and exact owned-backend cancellation; wait for ownership and cleanup with an explicit180s budget. Real hook VM tests cover both setup-failure modes and expiry during CREATE. Three unit cases PASS. | Native wall-clock timeout injection is not claimed. |
| 7 | [Upgrade regression misses post003 released hold](https://github.com/quocthai912/Whistle-EPL/pull/283#discussion_r4891153462), Minor | Existing test reran003, never released a null-proof hold using the old guard before005. | Migration recovery test | Deploy real prefix through002; create legacy approved decision; deploy003/004; release with the actual old guard; close Season; deploy005. Hold reopens, opening/decision history and statistics revision survive; retry after success is a no-op. Initial interruption/retry variants PASS. | None identified for upgrade preservation; finding2 remains separate. |
| 8 | [Combined stale goal/card test masks a missing guard](https://github.com/quocthai912/Whistle-EPL/pull/283#discussion_r4891153474), Minor | Either stale event could make the combined assertion pass. | Schema test | Independent goal-only and card-only cases each prove a valid submission first, then reject the stale catalog with23514. Both focused PG cases PASS. | None identified. |
| 9 | [Unsafe shell configuration credentials](https://github.com/quocthai912/Whistle-EPL/pull/283#discussion_r4891153481), Minor | Raw values were emitted into sourced assignments and pgpass fields. | `docs/verification/phase-5/pr283-media-drill.sh`, `ops/backup/tests/test_phase_5_shell_config.py` | Bash `%q` for user/URL; escape pgpass delimiters; avoid raw user in service config. Real Bash round-trip: plain control passes on baseline, seven metacharacter cases fail there; all eight pass after fix. | None identified. |
| 10 | [Undocumented Docker prerequisite](https://github.com/quocthai912/Whistle-EPL/pull/283#discussion_r4891153496), Major | Recovery relied on a locally constructed image with undocumented workspace dependencies. | `ops/backup/tests/Dockerfile.phase5-recovery`, `docs/verification/phase-5/t005-t007-t012-restore.cjs`, completion reproduction instructions | Tracked pinned-base Dockerfile copies root/backend dependencies from the pinned backend build. Both images actually built; helper checks tools/dependencies before DB creation and uses resolved image ID. | Final actual restore verification is recorded below. |
| 11 | [Aggregate cleanup failure hides original](https://github.com/quocthai912/Whistle-EPL/pull/283#discussion_r4891153505), Minor | Terminal catch logged only aggregate message. | Restore helper; `backend/tests/unit/phase-5-restore-guards.spec.ts` | Bounded, cycle-safe nested diagnostics retain original and cleanup messages while redacting URLs/credentials. Baseline RED; updated unit PASS. | None identified. |
| 12 | [Healthy backup blocked by stale live projections](https://github.com/quocthai912/Whistle-EPL/pull/283#discussion_r4891153511), Major | Pre-install admission used full live source/projection checks. | `ops/backup/{set-format.py,common.sh,restore.sh,verify-results.cjs}`, `ops/backup/tests/phase-5-recovery.cjs` | Structural-only admission before installation; full projection/inventory/media checks afterward. Backup creation, ordinary verification and maintenance release retain full checks. Real stale-live RED captured; GREEN drill recorded below. | No weakened post-restore gate is permitted. |
| 13 | [Accepted participation leaves incomplete statistics](https://github.com/quocthai912/Whistle-EPL/pull/283#discussion_r4891153527), Major | Registry changed accepted clubs without rebuilding initialized Results projections. | `backend/src/registry-registration/club-applications.service.ts`, `backend/src/statistics-reporting/season-statistics.service.ts`, `backend/src/app.module.ts`, `backend/tests/fixtures/phase-5-schema.ts`, `backend/tests/integration/phase-5-participation.spec.ts` | Owner rebuild and summary invalidation run inside approval transaction with Season/summary locks and final authority recheck. Both actual projection/audit failures roll back pointers, receipt and statistics; same-key retry creates zero-club row, increments revision once, preserves official reports and replays unchanged. Two PG cases PASS. | None identified. |
| 14 | Outside diff: duplicate regulation type lookups, Minor | Every retained report repeated the same regulation/kind/type/code lookup. | `backend/src/season-regulations/regulation-activation.service.ts`, `backend/tests/integration/phase-5-dependencies.spec.ts` | Memoize by all four identity fields within one compatibility verification; retain report references and reject missing/changed meanings. Real PG duplicate-report case: four lookups RED, two GREEN. | None identified. |
| 15 | Outside diff: summary eligibility freshness missing, Minor | Stored summary facts carried only reconfirmation state, so a retained snapshot could appear usable under an eligibility hold. | `backend/src/season-regulations/season-dependencies.{port,service}.ts`, `backend/tests/unit/phase-2-ports.spec.ts`, `backend/tests/integration/phase-2-seasons.spec.ts` | Explicit `needsEligibilityReview` field, validated contract and provider selection; usability requires false. Snapshot retained separately. Actual provider unit switches hold false→true and proves unusable without reconfirmation. PASS. Full closure remains deferred. | None identified. |

## Standards

Independent read-only review against `c8774c9`: **0 actionable findings**.
Published migration005 remains unchanged. Recovery guards, caller-owned transaction
coordination, structural restore admission and full post-install verification follow
the documented boundaries. No actionable Fowler heuristic was identified. Static
review is separate from the execution evidence below.

## Spec

Independent read-only review: **1 existing requirement blocker**, finding2. No new
implementation defect was identified. The pre005 recovery runbook was clarified to
require the backup's matching recovery application/profile and compatible target;
the current release cannot admit an older migration inventory automatically.
Finding2's changed-only requirement cannot be fulfilled by editing published005
under the explicit immutability requirement. No policy exception is assumed.

Axis totals: Standards0; Spec1, the published005 revision-churn/policy conflict.

## Verification and limits

Final results: **187 distinct PostgreSQL cases across13 real suites PASS;160 backend
unit tests PASS;27 backup unit tests PASS**. The187 includes the explicit
characterization of finding2's unresolved revision churn, not a changed-only guarantee.
The first broad run's109 successful cases and the corrected run's82 successful cases
overlap in four migration cases:109+82−4=187. Focused RED/GREEN runs overlap these
totals and are not counted again. The final four-case migration suite verifies both
validation interruptions, recovery retry before resolution, all four validated FKs,
ordinary deploy retry/no-op, post-repair refusal, and the separate no-op limitation.

The first broad run executed **109 PG cases successfully across seven real suites**,
but failed overall because of three nonexistent suite paths. Root lint, typecheck,
format check and build PASS. Prisma validate/status/diff PASS:27 migrations up to
date and no schema difference. Both tracked Docker prerequisites were built locally.
The actual healthy matched-set restore over stale live projections PASS:27 migrations,
90 tables/355 rows,692 constraints,120 triggers,267 functions,438 indexes, equal
schema/rows, two recovered media objects, stale-projection rejection and equivalent
rebuild. Its real negative guards still reject weakened Pending uniqueness, disabled
Results triggers, missing scoped/simple FKs and stale projections.

The corrected remaining command PASS: seven suites,82 cases,294.313s. The final
backend typecheck and recovery-interface lint/format checks also PASS. All27
published migration Git contents match the baseline (existing LF/CRLF mappings are
retained); the evidence binds29 changed source/test/verifier files. No hosted CI
result is inferred from local execution. The older pre005 matched-backup fallback
is an operator recovery prerequisite, not a production restoration performed here.
An initial broad command named three nonexistent test files; that command is not a
passing verification claim. The corrected suite names are used for final checks.
The first restore attempt after moving round2 artifacts failed on the old media
fixture path; the path was corrected and the actual successful retry is recorded
above. Earlier MSYS/WSL sandbox failures are environment failures, not
functional RED evidence; the final authentic shell negative control has a passing
plain case and seven actual interpretation failures.

Published migrations remain unchanged. PHASE1–4 acceptance and all Phase statuses,
Task checkboxes and T013+ scope remain unchanged. No Results HTTP/UI or future Task
was added. No commit, push, merge, Issue closure or review-thread resolution was run.
