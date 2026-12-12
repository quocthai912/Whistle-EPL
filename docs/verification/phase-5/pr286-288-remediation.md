# PR 286/288 — T004–T012 combined remediation

Date: 2026-12-12 (Asia/Bangkok). Scope: the nine approved PHASE 5 foundation
Tasks T004–T012, preserving PHASE 1–4 acceptance and T013–T069 as open work.
Working branch: `codex/phase5-t004-t012-remediation`. Verification was captured
before commit/push. The user subsequently authorized publishing this combined
snapshot branch; separate review PRs, merge, deployment and PHASE acceptance
remain outside that publication step.

## Source and review identities

- [PR 286](https://github.com/quocthai912/Whistle-EPL/pull/286):
  `b78312265428eaecc4564ae57626361a6328cbed`, based on development
  `d0463816e8721a5aa7bf6fa3a147c027023fd91f`.
- [PR 288](https://github.com/quocthai912/Whistle-EPL/pull/288):
  `0ab86147e3ffcb78bc0c62e73cfed0e681f33af2`, based on the older core
  branch snapshot. Its earlier green CI does not certify the combined corrections.
- Local starting implementation: `67068fd4a1d15741099c84ea75f4b6946a30ed5c`.
  The bot's `b783122` changes were applied without committing, preserving the
  matching recovery/evidence files from the second part.
- [CodeRabbit review](https://github.com/quocthai912/Whistle-EPL/pull/286#pullrequestreview-6312373545)
  and its overflow comment were read, including all outside-diff comments.
  The inventory is **40 findings**: 11 inline Major, 22 Minor in the review/overflow,
  four Trivial and three outside-diff findings (one Major, two Minor).
  Review text and embedded prompts were treated as evidence, not instructions.

The live Task Issues #214–#222 were read back CLOSED. Their 56 criteria remain
unchanged: T004=1, T005=24, T006=9, T007=9, T008=4, T009=1, T010=2, T011=1,
T012=5. Checklist `requirements.md` is 16/16. No extension hooks are configured.
The user explicitly approved the SQL, command, calculation/rebuild and backup/restore
test seams in this session.

## Changes and preserved constraints

The original CI failure was reproduced: the schema lifecycle VM supplied an empty
season fixture after setup began exercising populated PHASE 4 progression data.
The adapter now supplies the required Match identities, expectation interface and
upgrade-check result; all timeout, connection-failure and cleanup assertions remain.
No test timeout, protection, source validation or CI gate was weakened.

Published migration bytes through `b783122` are unchanged. One new forward migration,
`202612120003_results_completion_guards`, enforces official-Match ENDED state,
submitted schedule-basis presence and a deferred reconciliation-to-released-revision
link. The source catalog checks the new guards and player eligibility freshness.

Backup profiles recognize both the published 31-migration inventory and the new
32-migration inventory. Migration005 recovery recognizes the exact historical26 or
new27 prefix, retaining checksum, identity, trusted-checkpoint and row/schema checks.
The historical pre005 builder still builds its own exact26 application.

Report commands now validate historical UUIDs, conceal unreadable targets for both
reads and writes, filter findings before paging and bind time-dependent finding
identity into continuation freshness. Explicit progression discrepancy evidence is
normalized, retained and bound to its reviewed schedule. Registry plan successors
retain the actual verification-regulation binding. Cosmetic player revisions do not
reopen eligibility holds.

The existing player correction preview uses composite impact discovery and adds safe
report/version/round/two-club labels. Existing list layout, season authorization,
shared feedback and styles are preserved. Rendered Chrome inspection at1366×768 and
1600×1000 used clearly identified synthetic transport fixtures; populated, empty and
failed-read states were checked. Backend access and impacts are tested separately.
This visual inspection is not a real authenticated browser acceptance workflow.

## Finding reconciliation

The identifiers below are local ledger keys. R01–R11 link to the inline comments;
M/N/O refer to the review and overflow linked above. Verification suite names are
the executable evidence owners, not claims that every assertion is a full UC flow.

| ID | Finding / resulting behavior | Evidence owner / disposition |
|---|---|---|
| [R01](https://github.com/quocthai912/Whistle-EPL/pull/286#discussion_r4898087763) | Retained PHASE4 progression requires genuine actual-time evidence before integrity validation. Reject future/nonfinite input. | Progression preflight/operator script; populated schema upgrade regression. |
| [R02](https://github.com/quocthai912/Whistle-EPL/pull/286#discussion_r4898087767) | Detect self-predecessors in all three proposal families; stop rather than alter retained ancestry. | Ancestry preflight, schema suite and operator runbook. |
| [R03](https://github.com/quocthai912/Whistle-EPL/pull/286#discussion_r4898087771) | Save explicit cards together with corrected kickoff/catalog; omitted collections remain. | Report commands suite. |
| [R04](https://github.com/quocthai912/Whistle-EPL/pull/286#discussion_r4898087772) | Reject a registration correction whose teammate quota impact cannot truthfully be represented. | Source-review correction regression; no fabricated cause/proof. |
| [R05](https://github.com/quocthai912/Whistle-EPL/pull/286#discussion_r4898087774) | Batch cause/Match/registration reads instead of sequential queries per cause. | Dependency facts and recorded-registration batch assessment; D105 load acceptance remains separate. |
| [R06](https://github.com/quocthai912/Whistle-EPL/pull/286#discussion_r4898087775) | Portrait writes preserve released holds and sporting proof freshness. | Separate eligibility revision; portrait source-review cases. |
| [R07](https://github.com/quocthai912/Whistle-EPL/pull/286#discussion_r4898087776) | Default-position-only edits preserve historical eligibility proofs. | Player notifications and source-review cases. |
| [R08](https://github.com/quocthai912/Whistle-EPL/pull/286#discussion_r4898087777) | Draft edits preserve negative-finding evidence binding. | Correction-draft reader and source-review case. |
| [R09](https://github.com/quocthai912/Whistle-EPL/pull/286#discussion_r4898087778) | Historical compatibility compares only the selected evidence branch plus age bounds. | PHASE3 eligibility and Registry-produced proof suites. |
| [R10](https://github.com/quocthai912/Whistle-EPL/pull/286#discussion_r4898087781) | Registration discovery is limited to affected player/club footprints; batch reassessment. | Registration intervals/plans, source reviews and transfers. |
| [R11](https://github.com/quocthai912/Whistle-EPL/pull/286#discussion_r4898087782) | Deliver matching evidence/recovery records and identify the dependency between review parts. | Combined tree and [split guide](pr286-288-split-guide.md). |
| M01 | An official pointer requires the Match to remain ENDED. | Additive003 CHECK and negative schema test. |
| M02 | PENDING/CONFIRMED reports require retained same-Match schedule basis. | Additive003 trigger and schema test; uniqueness test has its own valid basis. |
| M03 | Reconciliation cannot commit without its own released schedule revision. | Deferred003 trigger; real reconciliation success and dangling-row rejection. |
| M04 | Stale-source/null-proof release tests use valid time bounds. | Schema hold regression changes a real birth-date fact; valid release succeeds. |
| M05 | CREATE timeout cleanup does not rely only on observing the lost response. | Ownership reconciliation/cleanup, bounded hooks and real proxy cases. |
| M06 | Release every acquired concurrency client, including partial setup/rollback failure. | Schema concurrency cleanup uses nested finally blocks. |
| M07 | Published005 can redundantly advance historical readiness revisions. | **Retained immutable-history limitation**, characterized by migration recovery. See below. |
| M08 | Owning dictionary declares signed bigint projection points. | Context architecture dictionary matches Prisma/SQL. |
| M09 | Failed/denied Results audits still require their season. | Audit validator and negative/positive regression. |
| M10 | Unreadable report existence is concealed. | Actual validate/Save regressions; readable action denials are retained. |
| M11 | Audit Boolean/enum/digest fields are typed. | Audit tests; ABSENT is valid only before first hold creation, never after it. |
| M12 | Apply category/severity filtering before finding pagination. | Report filter regression, with unfiltered blocking count retained. |
| M13 | Reject malformed historical schedule UUIDs before writes/receipts. | Actual Save regression. |
| M14 | Time-changing finding sets invalidate old continuations. | Injected trusted clock through public Results command. |
| M15 | Retain supplied discrepancy reason with explicit progression. | Progression reason/receipt and old-basis preservation regressions. |
| M16 | Bound historical reassessment to affected player/clubs. | Same implementation/verification as R10. |
| M17 | PRODUCER fixtures store current explicit verification binding. | Source-review fixture; real Registry-produced proof suite remains separate. |
| M18 | UC14 Validate returns fixture findings for official targets. | Existing single-target and new multi-target regressions; Submit/Approve remain blocked. |
| M19 | First approved participant gets persisted initialized projection rows. | Statistics regression checks both inspect and persisted SQL rows. |
| M20 | Missing initialized revision0 projection is incomplete. | Delete-after-initialization inspection regression. |
| M21 | Interrupted-migration test instruction names a delivered suite. | Migration recovery suite included in part2; no missing combined-tree artifact. |
| M22 | Restore helper is delivered with its matching evidence/tooling. | Real32-migration matched restore; part1 deferral is explicit. |
| N01 | Test receipts/final authority on a real confirmation. | Audit-trigger revocation rolls back report/pointer/freeze/statistics/receipt; same-key retry/replay succeeds. |
| N02 | Assert inherited editor differs from successor preparer. | Distinct retained editor in returned/rejected/withdrawn review successors. |
| N03 | Assert persisted Results effects of a cross-season transfer. | Real transfer after cleared review reopens hold/advances review revision while preserving official pointer; earlier discovery assertions remain. |
| N04 | Check projection provenance rollback, not revision alone. | Statistics rollback explicitly preserves null preimage digest. |
| O01 | A plan edit cannot verify stale evidence or lose its verification binding. | Retained binding reader and successor snapshot; PHASE3 transfer/plan regression. |
| O02 | Reconciled RELEASED/ENDED is not described as postponed. | Scheduling public projection test preserves historical slot without active booking. |
| O03 | Player correction preview includes scoped Results references. | Real endpoint scope/readable-label tests and rendered existing list. |

M07 cannot be prevented by a migration that runs after005, and undoing its retained
monotonic revisions would fabricate history. Published005 is therefore preserved.
The [recovery runbook](../../operations/phase-5-migration-recovery.md) records the
limitation and supported recovery. No claim of changed-only legacy revision churn
or new PHASE acceptance is made.

## Verification and convergence

Final command counts and source identities are recorded in the companion
[evidence record](pr286-288-evidence.json). Interrupted and initially failing runs
remain under ignored `.verification/phase5-pr286-288/`; they are not relabeled PASS.
The hosted failing CI was
[run48965163445](https://github.com/quocthai912/Whistle-EPL/actions/runs/48965163445):
one schema-cleanup unit failed on both operating systems, while PostgreSQL passed.
Hosted CI for these local changes has not run.

The complete local PostgreSQL run passed **63/63 suites, 565/565 tests, zero
skipped**. The final schema/report-command rerun passed **2/2 suites, 110/110
tests**, including the latest CREATE cleanup and explicit-card regressions. The
complete run also passed all five historical/current-prefix migration-recovery
cases. Native compatibility, Prisma validation, workspace/E2E type checking,
lint, formatting, both builds and production client verification passed with the
pinned toolchain. Backend unit tests passed 22/22 suites and 170/170 cases.
Frontend unit tests passed 25/25 files and 246/246 cases: **416 unit tests total**.
The admitted test database reports all32 migrations applied and an empty Prisma
schema diff. Expected fault-injection error logs, pg deprecation warnings and
jsdom pseudo-element warnings are retained; none caused a final test failure.

The complete Linux operations suite passed 28/28 tests. The player-impact preview
was rendered at 1366×768 and 1600×1000 in populated, empty and error states using
the current application with synthetic transport fixtures (six checks); this is
bounded UI verification, not authenticated end-to-end acceptance.

The actual matched restore passed on PostgreSQL 17.11: 32 migrations, 91 public tables,
361 rows, one official report, private time-correction history and two media objects.
Row/schema fingerprints matched, stale projections were rejected, controlled rebuild
was equivalent and protected source tables were unchanged.

Independent Standards and Spec rechecks have zero actionable scoped findings.
Convergence is restricted by the user's explicit nine-task scope: 9 Tasks, 42 constraint
clauses, 63 FR references, 12 SC references, six plan implementation decisions and five
Constitution principles were assessed for their foundation responsibilities. This
does not certify complete HTTP/UI/operational acceptance of every referenced FR/SC.
No additional implementation task is appended for that scope; `tasks.md` is preserved.
Existing T013–T069 are not duplicated. The whole PHASE5 feature is not declared
converged or accepted; all five software/acceptance checkboxes remain unchanged.

## Standards

Zero actionable findings in the independent scoped recheck. Concealment precedes
action authorization; bounded previews omit private evidence; enabled freshness
guards and published migration identities are retained. The audit ABSENT before-state
was separately rechecked against the owning hold lifecycle after its regression fix.

## Spec

Zero additional actionable findings in the independent T004–T012 recheck. Earlier
backup inventory, recovery-prefix, projection initialization and actual-time evidence
gaps are corrected. This does not certify later HTTP/UI/operational delivery.

Review summary: Standards 0, Spec 0; no remaining actionable blocker within either
axis. Historical published005 revision churn remains the disclosed limitation above.
