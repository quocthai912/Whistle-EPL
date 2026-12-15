# PR #283 CodeRabbit remediation

Status: **REMEDIATED_WITH_RELEASE_CONSTRAINTS** — 41 fixes implemented and verified; findings 15/20/22 remain intrinsic published-upgrade constraints. Reviewed commit: `d4619603ca980b44dc3c18981918902de16358c9`; branch: `feat/phase-5-results-foundation`. Changes remain local/uncommitted. No hosted CI, publication, deployment or Phase acceptance is inferred. T013+ and all acceptance checkboxes are unchanged.

## Retrieval and scope

All **44 findings** were retrieved from the [PR review and conversation](https://github.com/quocthai912/Whistle-EPL/pull/283): 12 actionable, two outside-diff, 20 supplemental Minor in the review body, seven further Minor in conversation and three Nitpick. All 12 review threads were unresolved/non-outdated at retrieval. REST lists and GraphQL thread pages were paginated; every thread comment page had hasNextPage=false. The [machine-readable ledger](pr283-remediation-findings.json) preserves individual IDs, links, severity and disposition. Raw retrieval/red-green logs remain in ignored .verification/pr283.

## Finding ledger

| Finding | Severity | Validity | Root Cause | Fix | Regression Test | Status |
|---|---|---|---|---|---|---|
| [1. Reopen the summary hold when a successor makes the cause unresolved.](https://github.com/quocthai912/Whistle-EPL/pull/283#discussion_r4888608542) | Major | Valid | Successor approval changed disposition without reopening the released summary hold. | Open the exact hold in the approval transaction for unresolved dispositions. | source-reviews unresolvedSuccessor and rollback/replay lifecycles | Fixed; regression verification PASS |
| [2. A corrected report that removes a player's only appearance cannot close its eligibility hold.](https://github.com/quocthai912/Whistle-EPL/pull/283#discussion_r4888608556) | Major | Valid | Empty appearance assessment was treated as ineligible after an official correction. | Allow the empty assessment only within the complete fresh no-impact review contract. | source-reviews officialRemoval: real UC19 approval, fresh review, hold release, retained reconfirmation flag | Fixed; regression verification PASS |
| [3. Clear the signature check when the original-report reference changes.](https://github.com/quocthai912/Whistle-EPL/pull/283#discussion_r4888608568) | Major | Valid | Original reference changes retained verification for the previous document. | Clear verification on changed reference unless replacement verification is explicit. | report-commands reference replacement regression | Fixed; regression verification PASS |
| [4. Reject reversal submission when a new Pending report was not reviewed.](https://github.com/quocthai912/Whistle-EPL/pull/283#discussion_r4888608580) | Major | Valid | Reversal submit did not recheck the exact Pending report basis. | Shared check rejects an unreviewed newly Pending initial report before transition. | report-commands stale reversal submit | Fixed; regression verification PASS |
| [5. Pass the catalog's regulation ID to regulation compatibility.](https://github.com/quocthai912/Whistle-EPL/pull/283#discussion_r4888608593) | Major | Valid | Catalog references conflated report and owning regulation IDs and omitted type identity. | Carry regulation/report/kind/type IDs separately and compare the exact owning type. | dependencies real providers + activation: unchanged accepted, altered goal/card meanings rejected | Fixed; regression verification PASS |
| [6. Use the verification binding written by normal registration confirmation.](https://github.com/quocthai912/Whistle-EPL/pull/283#discussion_r4888608606) | Major | Valid | Results expected a verification field the normal Registry producer omits. | Share the Registry binding reader; preserve explicit null/stale bindings. | registry-proof genuine HTTP registration confirmation; source-reviews stale/null binding rejection | Fixed; regression verification PASS |
| [7. Recognize a reconciliation that the current official report already authorized.](https://github.com/quocthai912/Whistle-EPL/pull/283#discussion_r4888608613) | Major | Valid | Retained R3 authorizer was evaluated as an unreviewed new request. | Recognize exact retained authorizing report and historical lineage without repointing provenance. | report-commands D109 reconciliation + successor UC19 | Fixed; regression verification PASS |
| [8. Store season points in a column that can hold valid totals.](https://github.com/quocthai912/Whistle-EPL/pull/283#discussion_r4888608620) | Major | Valid | Valid signed-integer scoring rules overflowed int32 projection totals. | Forward migration to bigint, Prisma BigInt, exact calculation/comparison/persistence and decimal-string JSON. | standings six cases; statistics positive/negative >int32 persistence/rebuild/JSON | Fixed; regression verification PASS |
| [9. Test the duplicate pending transition, not a direct pending insert.](https://github.com/quocthai912/Whistle-EPL/pull/283#discussion_r4888608628) | Minor | Valid | Direct Pending insertion failed on milestone guards before uniqueness. | Transition a complete second Draft and require 23505 from match_report_pending. | schema exact duplicate Pending constraint probe | Fixed; regression verification PASS |
| [10. Check all owned Results relations in the complete-catalog test.](https://github.com/quocthai912/Whistle-EPL/pull/283#discussion_r4888608640) | Minor | Valid | Complete source-catalog test omitted Results-owned relations. | Assert all21 owned relations and actual complete discovery. | schema complete-catalog inventory | Fixed; regression verification PASS |
| [11. Exercise the Registry snapshot that the no-impact review receives in production.](https://github.com/quocthai912/Whistle-EPL/pull/283#discussion_r4888608649) | Major | Valid | Synthetic no-impact fixtures did not prove the real Registry confirmation snapshot. | Exercise ordinary Player/receive/confirm HTTP workflow followed by official Results and fresh no-impact decision. | registry-proof full workflow | Fixed; regression verification PASS |
| [12. Use a platform-specific migration launcher.](https://github.com/quocthai912/Whistle-EPL/pull/283#discussion_r4888608659) | Major | Valid | cmd.exe was unconditional on POSIX. | Select native Windows or POSIX migration launcher. | restore-guards Windows/POSIX process boundary; native Linux matched ops drill | Fixed; launcher boundary + native Windows/Linux operator PASS; full POSIX pnpm helper unavailable |
| [13. Keep the documented backup command working after the Phase 5 upgrade.](https://github.com/quocthai912/Whistle-EPL/pull/283#pullrequestreview-6299786364) | Major | Valid | No matched PHASE 5 release profile existed; media shell gates and restore checks were incomplete. | Add exact migration chains, all90 tables, matched media backup, 76 FK protections, Pending indexes, owning schema/projection verification. | ops profile/historical tests; real Linux backup.sh/restore.sh with Results + logo + portrait and negative gates | Fixed; regression verification PASS |
| [14. Use target-match facts for the UC14 result gate.](https://github.com/quocthai912/Whistle-EPL/pull/283#pullrequestreview-6299786364) | Major | Valid | UC14 consumed a season-wide official-result block for unrelated targets. | Discover/read only target Match facts with the same lock scope and strict availability. | Actual UC14: unstarted B200/isValid=true, official A409; started/ended full validation preserved; clock-boundary/immutability/Postponement reruns PASS | Fixed; regression verification PASS |
| [15. Separate digest validation from the column-add lock.](https://github.com/quocthai912/Whistle-EPL/pull/283#pullrequestreview-6299786364) | Minor | Valid; immutable published-upgrade conflict | Published ADD-column/check transaction retains an upgrade-time lock through validation. | Preserve immutable published SQL; document maintenance upgrade or separately approved baseline strategy. | published migration identity check; intrinsic conflict | Reported intrinsic release constraint; published SQL preserved |
| [16. Prevent a legacy null proof from releasing a reopened hold.](https://github.com/quocthai912/Whistle-EPL/pull/283#pullrequestreview-6299786364) | Minor | Valid | Legacy NULL eligibility proof could release a reopened hold. | Forward nonnull release guard and re-quarantine legacy missing-proof decisions without changing history. | schema legacy NULL/nonNULL proof paths | Fixed; regression verification PASS |
| [17. Recheck existing events against the report catalog when submitting.](https://github.com/quocthai912/Whistle-EPL/pull/283#pullrequestreview-6299786364) | Minor | Valid | Catalog checks ran on event edits but not submit of retained events. | Forward submit milestone validates every existing event against the report regulation. | schema stale event catalog submit rejection | Fixed; regression verification PASS |
| [18. Allow checked cleanup of an otherwise deletable Draft.](https://github.com/quocthai912/Whistle-EPL/pull/283#pullrequestreview-6299786364) | Minor | Valid | Editor Restrict FKs prevented otherwise admitted Draft deletion. | Guarded editor cascade only when parent deletion is admitted; retain independent editor/history protections. | schema deletable Draft editor cleanup and retained history guards | Fixed; regression verification PASS |
| [19. Check appearance uniqueness by UUID, not by input spelling.](https://github.com/quocthai912/Whistle-EPL/pull/283#pullrequestreview-6299786364) | Minor | Valid | Snapshot uniqueness compared UUID spellings rather than canonical UUID identities. | Canonicalize appearance IDs during validation. | schema duplicate UUID spelling alias rejection | Fixed; regression verification PASS |
| [20. Validate populated-table checks outside the DDL transaction.](https://github.com/quocthai912/Whistle-EPL/pull/283#pullrequestreview-6299786364) | Minor | Valid; immutable published-upgrade conflict | Published CHECK validation occurs inside populated-table DDL transaction. | Preserve published checksum; document upgrade conflict and safe maintenance strategy; new FKs validate after DDL commit. | published identity; new migration catalog validated | Reported intrinsic release constraint; published SQL preserved |
| [21. Require JSON strings for snapshot names.](https://github.com/quocthai912/Whistle-EPL/pull/283#pullrequestreview-6299786364) | Minor | Valid | JSON name coercion accepted numeric scalar names. | Forward guard requires actual JSON strings for appearance/referee names and references. | schema numeric snapshot-name rejection | Fixed; regression verification PASS |
| [22. Build the reconciliation index without blocking reads of schedule history.](https://github.com/quocthai912/Whistle-EPL/pull/283#pullrequestreview-6299786364) | Minor | Valid; immutable published-upgrade conflict | Earlier ALTER TABLE locks remain held through the reconciliation index build in the same published transaction. | Report immutable upgrade conflict; retain safe maintenance/baseline options. | published migration identity check | Reported intrinsic release constraint; published SQL preserved |
| [23. Reuse the existing summary case key for the hold foreign key.](https://github.com/quocthai912/Whistle-EPL/pull/283#pullrequestreview-6299786364) | Minor | Valid | A new duplicate season-summary unique key/index had been introduced for an existing key. | Rebind hold FK to existing key, then drop redundant key/index in forward migration. | schema FK semantics + Prisma schema diff | Fixed; regression verification PASS |
| [24. Use a Match club in the wrong-season registration probe.](https://github.com/quocthai912/Whistle-EPL/pull/283#pullrequestreview-6299786364) | Minor | Valid | Wrong-season FK test also used a club outside the Match. | Use an actual Match club with a registration belonging to another season. | schema orthogonal wrong-season registration probe | Fixed; regression verification PASS |
| [25. Test an approved ranking regulation that has expired.](https://github.com/quocthai912/Whistle-EPL/pull/283#pullrequestreview-6299786364) | Minor | Valid | Expired-regulation test used an unapproved Draft. | Use a genuinely approved superseded same-season ranking rule. | schema expired approved ranking regulation freeze | Fixed; regression verification PASS |
| [26. Wait for database creation before deciding whether to drop it.](https://github.com/quocthai912/Whistle-EPL/pull/283#pullrequestreview-6299786364) | Minor | Valid | afterAll could run before CREATE DATABASE ownership was established. | Await setup promise; bound connection/query time; clean all positively owned resources. | schema-cleanup actual hook VM probes and reviewed-source negative control | Fixed; regression verification PASS |
| [27. Check the relations returned by real source discovery.](https://github.com/quocthai912/Whistle-EPL/pull/283#pullrequestreview-6299786364) | Minor | Valid | Catalog test checked constants instead of returned discovery evidence. | Assert actual presentRelations including result freeze. | schema actual source discovery | Fixed; regression verification PASS |
| [28. Reject a blank eligibility disposition before receipt work.](https://github.com/quocthai912/Whistle-EPL/pull/283#pullrequestreview-6299786364) | Minor | Valid | Blank normalized disposition bypassed enum validation before receipt work. | Always validate normalized disposition before admission/receipt locks. | results-receipt-validation sentinel-before-lock regression | Fixed; regression verification PASS |
| [29. Release the lock-test clients when setup fails.](https://github.com/quocthai912/Whistle-EPL/pull/283#pullrequestreview-6299786364) | Minor | Valid | Lock-test setup failures occurred outside protected cleanup regions. | Protect acquisition/setup and release both clients in finally. | report-commands real Save/admission and reversal race tests | Fixed; regression verification PASS |
| [30. Test eligibility at the exclusive end of the interval.](https://github.com/quocthai912/Whistle-EPL/pull/283#pullrequestreview-6299786364) | Minor | Valid | Exclusive end test ended a minute before kickoff rather than exactly at it. | Set registration playingEnd equal to actual kickoff. | report-commands half-open boundary validation | Fixed; regression verification PASS |
| [31. Hash the normalized correction reason and supporting basis.](https://github.com/quocthai912/Whistle-EPL/pull/283#pullrequestreview-6299786364) | Minor | Valid | Correction receipt digest used raw reason/evidence before normalization. | Hash normalized reason/supporting basis. | report-commands whitespace/NFC idempotent replay regression | Fixed; regression verification PASS |
| [32. Do not attach an old discrepancy reason to a new schedule revision.](https://github.com/quocthai912/Whistle-EPL/pull/283#pullrequestreview-6299786364) | Minor | Valid | Recording actual times silently advanced an old discrepancy reason to a new schedule basis. | Preserve reviewed revision until explicit discrepancy review. | report-commands stale schedule evidence after progression update | Fixed; regression verification PASS |
| [33. Successor reports drop an unreleased reconciliation request.](https://github.com/quocthai912/Whistle-EPL/pull/283#pullrequestreview-6299786364) | Minor | Valid | Successor copy discarded a still-valid unreleased reconciliation proposal. | Copy request/historical evidence only on unchanged current basis; preserve released lineage rules. | report-commands successor reconciliation proposal regression | Fixed; regression verification PASS |
| [34. Assert that the zero-result rebuild writes a row.](https://github.com/quocthai912/Whistle-EPL/pull/283#pullrequestreview-6299786364) | Minor | Valid | Zero-result rebuild assertion passed if no row was written. | Require the persisted zero row inside transaction and after commit. | statistics zero-result actual-row test | Fixed; regression verification PASS |
| [35. Exercise the production Results admission path.](https://github.com/quocthai912/Whistle-EPL/pull/283#pullrequestreview-6299786364) | Nitpick | Valid | Generic adapter fixture did not prove production Results admission and mutable intent handling. | Validate actual acquired lock context; strengthen real Save wait/frozen intent/replay/current authority. | execution suite plus report-commands production Save lock-wait regression | Fixed; regression verification PASS |
| [36. Derive Registry locks from one appearance query.](https://github.com/quocthai912/Whistle-EPL/pull/283#pullrequestreview-6299786364) | Nitpick | Valid | Lock discovery queried appearances repeatedly for every player. | Read one appearance list and derive pure per-player lock descriptors. | affected Registry/Results PostgreSQL regression | Fixed; regression verification PASS |
| [37. Index season source rows by report version before rebuilding.](https://github.com/quocthai912/Whistle-EPL/pull/283#pullrequestreview-6299786364) | Nitpick | Valid | Rebuild repeatedly scanned all report source arrays. | Index reports/type rows and group appearances/goals once by report. | statistics full rebuild/oracle regressions | Fixed; regression verification PASS |
| [38. Use only the resolved destination season for transfer impact.](https://github.com/quocthai912/Whistle-EPL/pull/283#issuecomment-7622602994) | Minor | Valid | Linked transfer used a redundant caller destination season in addition to resolved case season. | Use only the linked case resolved destination. | phase-3-transfers actual unavailable redundant-season negative control then PASS | Fixed; regression verification PASS |
| [39. Keep portrait changes and eligibility freshness consistent.](https://github.com/quocthai912/Whistle-EPL/pull/283#issuecomment-7622602994) | Minor | Valid | Portrait revision changes invalidated eligibility digests without matching hold coordination. | Use existing conservative Player revision policy and coordinate upload/remove impact atomically; recheck final authority. | source-reviews portrait upload/remove + expiry rollback | Fixed; regression verification PASS |
| [40. Exclude future-only intervals from the kickoff digest.](https://github.com/quocthai912/Whistle-EPL/pull/283#issuecomment-7622602994) | Minor | Valid | Kickoff digest included future-only registrations that cannot affect that kickoff. | Hash only half-open overlapping intervals while preserving overlapping changes. | source-reviews futureInterval and overlapping registration/plan freshness | Fixed; regression verification PASS |
| [41. Do not complete the last hold release when impact facts are unavailable.](https://github.com/quocthai912/Whistle-EPL/pull/283#issuecomment-7622602994) | Minor | Valid | Unavailable impact facts allowed the last hold release and receipt to commit. | Reject with dependency-unavailable so decision/hold/audit/receipt roll back together. | source-reviews unavailableImpact same-key retry | Fixed; regression verification PASS |
| [42. Normalize UUIDs before comparing the requested match set.](https://github.com/quocthai912/Whistle-EPL/pull/283#issuecomment-7622602994) | Minor | Valid | Match-set comparison treated uppercase UUID spelling as different identity. | Canonicalize requested/observed UUID sets. | dependencies actual uppercase Match request | Fixed; regression verification PASS |
| [43. Synchronize the Phase overview with the new status.](https://github.com/quocthai912/Whistle-EPL/pull/283#issuecomment-7622602994) | Minor | Valid | Current Phase overview still reported pre-implementation status. | Synchronize current overview; mark old snapshots historical; preserve all acceptance checkboxes. | progress checklist/status diff review | Fixed; regression verification PASS |
| [44. `TEST_DATABASE_URL` query strings can redirect DDL to another host.](https://github.com/quocthai912/Whistle-EPL/pull/283#issuecomment-7622602994) | Minor | Valid | pg URL query/fragment could override the admitted host before destructive verification. | Reject search/hash before any connection or Docker action. | restore-guards reject query/fragment and admit exact loopback | Fixed; regression verification PASS |

## Verification

[Durable evidence, commands, log hashes and source identities](pr283-remediation-evidence.json) records actual results under Node **24.14.0**, pnpm **10.33.2**, PostgreSQL **17.11**. Raw logs remain in ignored .verification/pr283. Activate the pinned toolchain and admitted isolated profile first; never print the database URL:

```powershell
. .verification/tools/activate.ps1
. .verification/foundation/environment.ps1
```

| Executed check | Actual result | Qualification |
|---|---|---|
| `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, `pnpm build` | Each exit0 | Final backend lint/typecheck/build and explicit new ops-CJS lint also exit0. Final formatting/diff check PASS. |
| `pnpm db:validate`, `pnpm db:status` | PASS;27 migrations up to date | Isolated database only. |
| `pnpm --filter @whistle-epl/backend exec prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code` | exit0; No difference detected | DATABASE_URL scoped to the admitted TEST_DATABASE_URL only for this read-only check. |
| Complete PHASE 5 seven-suite integration run | 115/116 PASS, exit1 | Orthogonal wrong-season fixture lacked a VALID playing interval. Corrected; schema43/43 PASS in the subsequent affected run. |
| Twelve-suite affected PHASE 2–5 integration run | 141/144 PASS, exit1 | Three failures: old clock-injection capability, premature started/ended response, and one timeout. Fixed the capability/response contract; preserved deadlines. |
| Final scheduling/UC14 focused run | 3 suites;6/6 selected PASS (59 skipped), exit0 | All three waiting-regulation boundary variants, immutable successor, postponement/state gate and actual same-season UC14 targets. |
| Strengthened real UC14 case | 1/1 selected PASS (24 skipped), exit0 | Unstarted B returns200 with isValid=true; actual official A returns409 BASIS_CHANGED. |
| Combined PostgreSQL coverage | **217 distinct cases PASS across18 suites** | PHASE 5:116; earlier Phases:101. Broad and corrected/focused runs are combined; this is not a claim that either initial broad invocation exited0. |
| `pnpm test:unit` | Backend22 suites/158 PASS; frontend235/246 PASS with11 failures; root exit1 | Ran concurrently with PostgreSQL and retained the actual failure result. |
| Three unchanged frontend files rerun alone | **46/46 PASS**, exit0 | All11 initial failures pass without frontend changes, assertion edits or increased deadlines. Combined frontend coverage:246 distinct passing cases. Root invocation itself remains recorded as FAIL. |
| `pnpm test:ops` | **26/26 PASS**, exit0 | Includes exact PHASE 5 inventory and preserved historical PHASE 3/4 profiles. Earlier hardcoded-profile/Windows text-decoding test failures were corrected with explicit profile expectations and UTF-8. |
| `node docs/verification/phase-5/t005-t007-t012-restore.cjs` | **PASS**, exit0 | Real Windows native migration/deploy/restore and disposable Linux matched backup.sh/restore.sh with two media assets. |
| Published migration/checklist identities | PASS | All25 published migration contents unchanged; all progress checkbox lines and approved task ledger unchanged. PHASE 5 retains8 markers, five unchecked. |

<details>
<summary>Initial broad PostgreSQL invocations (their failing exit codes are preserved above)</summary>

```powershell
pnpm --filter @whistle-epl/backend test:integration "--runTestsByPath" "tests/integration/phase-5-schema.spec.ts" "tests/integration/phase-5-report-commands.spec.ts" "tests/integration/phase-5-source-reviews.spec.ts" "tests/integration/phase-5-statistics.spec.ts" "tests/integration/phase-5-dependencies.spec.ts" "tests/integration/phase-5-execution.spec.ts" "tests/integration/phase-5-registry-proof.spec.ts"
pnpm --filter @whistle-epl/backend test:integration "--runTestsByPath" "tests/integration/phase-5-schema.spec.ts" "tests/integration/phase-2-regulations.spec.ts" "tests/integration/phase-3-bm1-corrections.spec.ts" "tests/integration/phase-3-registration-corrections.spec.ts" "tests/integration/phase-3-transfers.spec.ts" "tests/integration/phase-3-portraits.spec.ts" "tests/integration/phase-3-portrait-recovery.spec.ts" "tests/integration/phase-3-portrait-races.spec.ts" "tests/integration/phase-4-adjustments.spec.ts" "tests/integration/phase-4-postponement.spec.ts" "tests/integration/phase-4-source-availability.spec.ts" "tests/integration/phase-4-registration-integration.spec.ts"
```

</details>

Reproduce the final targeted PostgreSQL correction check:

```powershell
pnpm --filter @whistle-epl/backend test:integration --runTestsByPath tests/integration/phase-4-adjustments.spec.ts tests/integration/phase-4-postponement.spec.ts tests/integration/phase-5-source-reviews.spec.ts --testNamePattern 'waiting regulation becomes due|returns immutable submitted content|rejects postponement and adjustment|validates UC14'
pnpm --filter @whistle-epl/backend test:integration --runTestsByPath tests/integration/phase-5-source-reviews.spec.ts --testNamePattern 'validates UC14'
```

The isolated frontend retry used:

```powershell
pnpm --filter @whistle-epl/frontend test:unit tests/phase-4-schedule-drafts.spec.tsx tests/phase-4-postponement.spec.tsx tests/phase-4-pr197-review.spec.tsx --reporter=default --reporter=json --outputFile=../.verification/pr283/frontend-retry.json
```

### Recovery evidence and limits

The delivered [guarded restore helper](t005-t007-t012-restore.cjs) and [Linux setup](pr283-media-drill.sh) use freshly admitted temporary databases, a read-only workspace mount and a disposable verifier container networked only to the isolated foundation PostgreSQL. Actual restoration covers **27 migrations, 90 tables, 355 rows, 692 constraints, 120 triggers, 267 functions and438 indexes**. All row digests/schema identities match, official pointers remain exact, stale projections are rejected, controlled rebuild reproduces the initial projection, and both normalized WebP Club logo/Player portrait bytes match. Five actual negative operator probes reject a weakened Pending index, disabled Results trigger, missing composite FK, missing simple FK and stale projection. All owned temporary recovery databases were subsequently confirmed absent.

Initial drill failures (fixture maintenance timestamp and unsupported PostgreSQL catalog char output) were diagnosed and corrected before the successful run. The last recovery-CJS change imported the same built-in URL constructor explicitly for ESLint; it changes no behavior. Windows/POSIX migration-launcher unit tests substitute only process execution. A complete native POSIX pnpm migration-helper run is **unavailable** in the installed verifier image because pnpm/Prisma CLI are absent; actual Linux operator backup/restore is separately verified.

Initial red-green logs preserve the specific signature, reversal, source-proof, hold, catalog identity, bigint overflow, SQL guard, digest, schedule basis, portrait/authority, future-interval, last-hold availability, UUID and receipt failures. Setup cleanup uses the actual Jest hooks in a controlled asynchronous DB-boundary probe; it is not mislabeled a native PostgreSQL deadline experiment. The reviewed-source negative control omits DROP while the corrected hook performs it.

## New migrations and release constraints

- `202612110004_results_review_remediation`: widen projection points to signed bigint. This conversion may rewrite the table; schedule an explicit read-maintenance window and size/rehearse the upgrade on production-like data. Scoring-rule range remains unchanged; exact point totals cross JSON boundaries as decimal strings.
- `202612110005_results_integrity_remediation`: additive/replacement integrity guards for proof, submitted catalogs, snapshots and admitted Draft cleanup; rebind the hold to the existing summary key; quarantine legacy missing-proof release state. New FKs are installed NOT VALID in a short DDL transaction, then validated after COMMIT.

All **25 previously published migration files are preserved**. Findings15/20/22 are valid **intrinsic upgrade-time conflicts**: a forward migration cannot retroactively release locks taken while the older digest/check/index migrations are running. The safe existing-chain strategy is a declared read-maintenance upgrade window with drained writers, restore-capable matched backup, measured rehearsal, bounded lock acquisition and explicit operator recovery. An alternative new-install baseline/squash and tested history-resolution procedure requires separate approval; it is not implemented or silently applied here. These three findings remain release constraints, not claimed code fixes. No business-spec conflict has been identified; points storage/decimal-string refinement is recorded in the owning data model without changing business ranges.

## Remaining release and verification limits

Findings15/20/22 require the explicit migration rollout strategy below; their published SQL remains immutable. The bigint rewrite also needs a measured read-maintenance window. The full native POSIX migration-helper limitation is recorded above. All functional failing cases have passing corrected/isolated evidence, but the initial root unit invocation still exited1; obtain a clean isolated root/hosted-CI run before treating that single invocation as a green release gate. No assertion or deadline was relaxed, and no unrelated frontend implementation was changed.

## Independent review

### Standards

Read-only review against d4619603ca980b44dc3c18981918902de16358c9: zero remaining actionable findings in the reviewed changes. Portrait final authority, shell media profiles, actual migration counts, aggregate cleanup and maintenance-safe operator reads were corrected. This static review does not replace execution evidence.

### Spec

Read-only review: zero remaining actionable findings in the reviewed changes after adding matched Results schema/projection verification, all 76 FK descriptors/actions, exact single-key Pending uniqueness and corresponding negative probes. The review does not waive the three immutable-migration release conflicts.

Per-axis result: **Standards 0 open; Spec 0 open**. Earlier portrait authority, explicit-null proof, recovery-gate and UC14 response-contract findings were fixed before these final rechecks.

## Modified files

- `backend/prisma/schema.prisma`
- `backend/src/app.module.ts`
- `backend/src/match-results/eligibility-reviews.service.ts`
- `backend/src/match-results/match-progression.service.ts`
- `backend/src/match-results/match-reports.service.ts`
- `backend/src/match-results/progression-corrections.service.ts`
- `backend/src/match-results/report-content.ts`
- `backend/src/match-results/results-access.ts`
- `backend/src/match-results/results-dependency-facts.ts`
- `backend/src/match-results/results-execution.ts`
- `backend/src/platform/command-receipt.service.ts`
- `backend/src/registry-registration/player-portraits.service.ts`
- `backend/src/registry-registration/registration-corrections.service.ts`
- `backend/src/registry-registration/registration-plans.service.ts`
- `backend/src/registry-registration/registration-results-eligibility.ts`
- `backend/src/scheduling/schedule-changes.service.ts`
- `backend/src/scheduling/schedule-reconciliation.service.ts`
- `backend/src/season-regulations/regulation-activation.service.ts`
- `backend/src/season-regulations/results-schema-catalog.ts`
- `backend/src/season-regulations/season-dependencies.port.ts`
- `backend/src/season-regulations/season-dependencies.service.ts`
- `backend/src/statistics-reporting/season-statistics.service.ts`
- `backend/src/statistics-reporting/standings-calculation.ts`
- `backend/src/statistics-reporting/summary-eligibility.service.ts`
- `backend/tests/fixtures/phase-5-schema.ts`
- `backend/tests/integration/phase-3-transfers.spec.ts`
- `backend/tests/integration/phase-4-adjustments.spec.ts`
- `backend/tests/integration/phase-4-postponement.spec.ts`
- `backend/tests/integration/phase-5-dependencies.spec.ts`
- `backend/tests/integration/phase-5-report-commands.spec.ts`
- `backend/tests/integration/phase-5-schema.spec.ts`
- `backend/tests/integration/phase-5-source-reviews.spec.ts`
- `backend/tests/integration/phase-5-statistics.spec.ts`
- `backend/tests/unit/phase-5-standings.spec.ts`
- `context/README.md`
- `context/progress-checker.md`
- `docs/operations/media-recovery.md`
- `docs/verification/phase-5/t005-t007-t012-restore.cjs`
- `ops/backup/backup.sh`
- `ops/backup/set-format.py`
- `ops/backup/tests/test_phase_3_portraits.py`
- `ops/backup/tests/test_phase_4_recovery.py`
- `specs/005-phase-5-results-statistics/data-model.md`
- `backend/prisma/migrations/202612110004_results_review_remediation/migration.sql`
- `backend/prisma/migrations/202612110005_results_integrity_remediation/migration.sql`
- `backend/src/registry-registration/registration-verification-basis.ts`
- `backend/tests/integration/phase-5-registry-proof.spec.ts`
- `backend/tests/unit/phase-5-restore-guards.spec.ts`
- `backend/tests/unit/phase-5-schema-cleanup.spec.ts`
- `backend/tests/unit/results-receipt-validation.spec.ts`
- `docs/verification/phase-5/pr283-media-drill.sh`
- `docs/verification/phase-5/pr283-remediation-evidence.json`
- `docs/verification/phase-5/pr283-remediation-findings.json`
- `docs/verification/phase-5/pr283-remediation.md`
- `ops/backup/results-scoped-keys.json`
- `ops/backup/tests/phase-5-recovery.cjs`
- `ops/backup/tests/test_phase_5_profile.py`
- `ops/backup/verify-results.cjs`

## Suggested commit groups

1. `fix(results): enforce fresh report, progression and eligibility decisions`
2. `fix(registry): align Results proof and impact coordination`
3. `fix(scheduling): scope result gates and retain reconciliation provenance`
4. `fix(statistics): preserve signed 64-bit points across projections`
5. `fix(db): harden Results snapshots and retained workflow integrity`
6. `fix(ops): support matched Phase 5 Results and media recovery`
7. `docs(results): record PR 283 remediation and verification`

Keep each regression test with its owning fix and stage the two forward migrations with their corresponding schema/integrity change. Shared schema.prisma/integration-test hunks may require patch staging or combining the coupled schema/statistics groups. No commit/push/merge, GitHub reply/thread resolution or Issue mutation was performed.
