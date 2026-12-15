# T005, T006, T007 and T012 completion verification

Date: 2026-12-11 (Asia/Bangkok). Review base: `7140c9be79a3c8943c38427d24839db624895a50`. Scope: the four selected Tasks and their full 47 Task acceptance criteria (39 distinct C01–C39 clauses plus four Task-level model clauses and repeated C28–C31). The implementation verification was executed before publication; the publication update below now verifies its pushed source without claiming hosted CI or PHASE 5 acceptance.

Status: **PASS — T005, T006, T007 and T012 are fully implemented and verified locally.** The cumulative local Task count is **12/69 (T001–T012)**. [Machine-readable checks](t005-t007-t012-completion-checks.json) bind the passing 16 PostgreSQL suites / 181 cases, 148 backend and 246 frontend unit cases, root quality/build gates, restore/rebuild evidence and independent zero-finding reviews to the [tested source snapshot](t005-t007-t012-completion-identities.json). Implementation and this evidence are published at `b2610527cf64ea6169c573926faca0ccdc1cd357`; [publication reconciliation](t005-t007-t012-publication.md) records live-source and tracker checks. New synchronization edits remain local until separately committed/pushed.

**T005/T006/T007/T012 publication verified, 2026-12-11 (Asia/Bangkok):** Implementation and completion evidence are published at [`b2610527`](https://github.com/quocthai912/Whistle-EPL/commit/b2610527cf64ea6169c573926faca0ccdc1cd357) on `refs/heads/feat/phase-5-results-foundation`, against review base `7140c9be79a3c8943c38427d24839db624895a50`. The live tree preserves all 45 tested source files, the delivered restore script, all 45 changed blobs and the contents of 22 previously published migrations; three new additive migrations bring the total to 25. [Publication and criterion reconciliation](t005-t007-t012-publication.md) maps all **47/47 criteria** (T005: 24, T006: 9, T007: 9, T012: 5) to the [completion evidence](t005-t007-t012-completion.md): 181 PostgreSQL + 148 backend unit + 246 frontend unit tests PASS, root quality/build and actual restore/rebuild PASS, Standards/Spec zero open findings. **T001–T012 are complete and published (12/69)**. GitHub #215/#216/#217/#222 are verified CLOSED/COMPLETED, all 47/47 criteria checked, with one pinned evidence comment each, `completed` present and `ready-for-agent` absent. Titles, criterion wording, other body sections, assignees and native dependencies are preserved. Overall PHASE 5 Task Issues: **12 CLOSED / 57 OPEN**. No hosted CI run was returned for this branch. T013–T069 and the five software/acceptance checkboxes remain open; PHASE 5 stays `IN_PROGRESS`. No new Results HTTP/UI, merge/deployment or Phase acceptance is inferred. These new publication/tracker synchronization edits are local until separately committed/pushed.

## Takeover and completed behavior

The Antigravity handoff retained the uncommitted implementation, added report-case/current-baseline/pending-report lock discovery, and fixed clearing a Draft's actual kickoff: stored events prevent clearing; an event-free Draft clears its regulation binding. Its two regression cases pass. It marked T005/T006/T007/T012 complete, but no final recorded regression/evidence artifact or new commit was available. The takeover therefore verified the code and completed the outstanding review work.

The application modules now support saved-report assessment, exact submit/independent confirmation, explicit actual progression/time correction, terminal processing and contributor-preserving successors, UC19 corrections and explicit reviewed Draft baseline recovery. Ordinary report save/processing does not change Match facts. First-result freeze, current official pointer, full-season projections, D109 release, source-review/summary effects, typed history, audit and critical receipt effects share one transaction.

Eligibility causes retain genuine typed Registry provenance. Registry evaluates historical kickoff eligibility; review content stores a protected semantic digest. Source mutations coordinate direct and quota/competition dependencies, reopen relevant holds and advance review revisions without changing sporting statistics or fabricating another cause. Explicit Draft review refresh recovers stale eligibility and progression proposals while preserving contributors. UC19 does not resolve a source cause automatically. Summary source eligibility and unrelated reconfirmation remain distinct projections.

The final review exposed four additional gaps, each reproduced and corrected at the approved seams: invalid goal-catalog UUIDs leaking native persistence errors; stale reversal Drafts with no recovery path; late locking of an existing reversal case; and descriptive club approval identity unnecessarily staling an eligibility proof. Real PostgreSQL tests cover the late-lock counterexample and whole-effect rollback after D109 has created R3 but the statistics rebuild fails.

## Scope and evidence limits

The confirmed seams are migrated SQL on PostgreSQL, the source catalog, command/receipt execution, independent calculators/full rebuild, Results application commands, existing Player/registration commands, and source/summary eligibility decisions. No new Results HTTP endpoint or UI is introduced. Controlled SQL setup, approved-pointer swaps and minimal schema fixtures establish source states; they do not establish upstream UC05/UC11/UC14 acceptance. No full browser, load, operator deployment or end-user acceptance claim is made.

PHASE 5 remains `IN_PROGRESS`; its five acceptance checkboxes and T013–T069 remain open. UC22 generation/finalization and other later capabilities remain unavailable until their owning Tasks implement them. Clearing `needsEligibilityReview` projects genuine source causes/holds; it does not waive other readiness gates or the independent `needsReconfirmation` flag. Closed seasons may receive source-review flags without automatic reopening. GitHub #215/#216/#217/#222 are verified CLOSED/COMPLETED, all 47/47 criteria checked, with one pinned evidence comment each, `completed` present and `ready-for-agent` absent. Titles, criterion wording, other body sections, assignees and native dependencies are preserved. Overall PHASE 5 Task Issues: **12 CLOSED / 57 OPEN**.

## Source and migration identities

[Source identities](t005-t007-t012-completion-identities.json) bind 45 relevant implementation/test files. All 22 previously published migrations retain their contents. The two foundation SQL files retain their already-documented CRLF worktree/LF Git mappings and original tested hashes; they were not rewritten. Three additive migrations supply the SQL alias correction, typed semantic digest and legacy readiness reconciliation, for 25 total migrations. Prisma validation passes and its database-to-schema diff is empty.

A legacy null digest never becomes an invented proof. Migration 003 preserves the approved decision and original hold opening time, reopens applicable holds, sets the eligibility flag and advances case/review revisions. Its SQL test verifies the season stays Closed and sporting revisions stay unchanged.

## Verification gates

| Gate | Result |
|---|---|
| Initial takeover PostgreSQL check | 6 suites / 89 cases PASS; includes the two Antigravity kickoff-clearing regressions |
| Final PHASE 5 PostgreSQL contracts/application/source/calculation checks | 6 suites / 93 cases PASS |
| Affected Registry and Scheduling PostgreSQL regression | 10 suites / 88 cases PASS |
| Backend typecheck and lint after final production fixes | PASS |
| Prisma validate / schema diff | PASS / empty |
| Root lint/typecheck/format/build | PASS, all four commands exit 0 |
| Backend unit | 19 files / 148 cases PASS |
| Frontend unit, run separately after PostgreSQL/backend unit work | 25 files / 246 cases PASS |
| Actual isolated PostgreSQL dump/restore/rebuild identity | PASS: 25 deployed migrations, 90 tables / 351 rows, 693 constraints, 120 triggers, 267 functions and 439 indexes; drift rejected and rebuilt projections identical |

The affected regression covers Players, registration correction/confirmation/transfers/cross-workflow, dependency facts, season and registration integration, schedule adjustments and postponement. PostgreSQL groups run serially; frontend unit tests run after heavy database work. Injected audit/rebuild failures deliberately produce safe-error log entries; final suite assertions and exit codes determine their outcomes.

Restore uses fresh, positively guarded source/target databases in the pinned isolated PostgreSQL 17.11 container; both are dropped after verification. Every public-table digest matches after restore and again after deliberate projection drift/rebuild. Trigger, function and index definitions compare exactly. PostgreSQL rewrites ten BETWEEN-derived CHECK expressions into equivalent AND syntax during dump/restore; their native parse/deparse forms compare exactly, with constraint type, validation and inheritance flags retained. This is semantic SQL normalization, not omitted checks or erased parentheses.

Initial operational attempts are retained honestly in the check record: the sandbox denied the Docker pipe before database creation; an incomplete controlled fixture omitted accepted participant pointers and was rejected by rebuild; raw CHECK text required native PostgreSQL normalization. The fixture/comparator were corrected before the final PASS. Product migrations were not rewritten, and no acceptance is inferred from these fixture setup operations.

## Reproduction

The counts above describe the published completion milestone. For the current
PR #283 script, first build both tracked prerequisites from the repository root:

```powershell
docker build -f backend/Dockerfile -t whistle-pr283-backend-verifier:local .
docker build -f ops/backup/tests/Dockerfile.phase5-recovery --build-arg BACKEND_IMAGE=whistle-pr283-backend-verifier:local -t whistle-t038-ops:latest .
docker run --rm --network none whistle-t038-ops:latest sh -c 'test -d /app/node_modules && test -d /app/backend/node_modules && node --version && python3 --version && pg_restore --version'
```

The [recovery Dockerfile](../../../ops/backup/tests/Dockerfile.phase5-recovery)
uses the pinned PostgreSQL17.11 base and the backend's pinned Node24.14.0 / pnpm10.33.2
frozen-lockfile install. It includes both root and backend workspace dependencies.
The restore helper checks prerequisites before creating databases and runs the Linux
drill by the resolved immutable image ID. No undocumented pre-existing image is required.

Use the pinned Node/pnpm toolchain from the repository root and the admitted, already migrated PHASE 5 PostgreSQL integration profile. Run database suites serially; run frontend unit checks separately from heavy database work.

- PHASE 5: `pnpm --filter @whistle-epl/backend test:integration --runTestsByPath` with `tests/integration/phase-5-{schema,report-commands,source-reviews,execution,dependencies,statistics}.spec.ts` expanded to the six actual paths.
- Affected suites are the ten explicitly named in the gate description above; [check results](t005-t007-t012-completion-checks.json) preserve their aggregate outcomes.
- Quality: `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, `pnpm build`.
- Units, one after the other: `pnpm --filter @whistle-epl/backend test:unit`, then `pnpm --filter @whistle-epl/frontend test:unit`.
- Restore: after `pnpm build` and the prerequisite builds above, set `NODE_ENV=test`, `TEST_DATABASE_URL` to the admitted loopback `whistle_test_phase5_integration` database, leave `DATABASE_URL` unset, and set `PHASE5_TEST_CONTAINER` to the existing pinned `whistle-foundation-<8 hex digits>` container. Run `node docs/verification/phase-5/t005-t007-t012-restore.cjs`. The [delivered verification script](t005-t007-t012-restore.cjs) deploys the tracked migration chain (currently27) into a fresh source, seeds controlled official data, restores into a second fresh database, checks all rows/schema, tests drift/rebuild and removes both databases. The Linux drill also verifies a healthy matched backup can replace stale live projections while retaining full post-restore checks. Current results go only to ignored `.verification/pr283-r2/restore/` artifacts. It does not run a production restore.

## Per-criterion mapping

`SQL` means `backend/tests/integration/phase-5-schema.spec.ts` (38 actual-schema cases). `Reports` means `phase-5-report-commands.spec.ts` (33 cases). `Sources` means `phase-5-source-reviews.spec.ts` (15 cases). `Kernel`, `Catalog` and `Rebuild` mean the existing PHASE 5 execution, dependencies and statistics integration suites. Pure calculation cases use the independent T011 manual expected-result fixtures.

| Criterion | Implementation and independent evidence |
|---|---|
| T005 model clause | Prisma Match/report/appearance/event models; immutable/scoped SQL guards; saved application commands; SQL + Reports |
| C01 | Server-generated identities/revisions/actors; strict UTC parser; SQL type/milestone rejection; impossible-calendar and admitted-actor lock-wait cases |
| C02 | Shared normalized business text, bounded names/references/reasons/evidence; SQL normalization/text checks and protected metadata |
| C03 | Positive counters, scoped parent/predecessor/current-pointer keys and case version uniqueness; SQL wrong-context cases; complete known typed lock discovery |
| C04 | Submitted content/children immutable; processing reasons/metadata, inherited editor membership and contributors-excluded approval; SQL + report/reversal/review terminal/successor/refresh cases |
| C05 | Stable published Match identity and four progression states; retained legacy identity guards; actual recording rejects Postponed bypass; Scheduling regression |
| C06 | State-consistent actual nullability, strictly ordered end and trusted current-time checks; SQL + explicit start/end/completed/correct-times cases |
| C07 | Explicit progression/approved reversal/UC19 own fact changes; save/submit/return/withdraw preserve facts; typed forward/reversal/correction history; Reports |
| C08 | One report case, same-context selected Draft/current Official Result and unique Pending slot; SQL and unselected-Draft save/submit/record rejection |
| C09 | Retained report history, terminal processing and new-identity successors; current pointer alone selects official input; Reports + Rebuild |
| C10 | Partial Draft storage, valid stored children and full ended-report revalidation at submit/decision; incomplete Registry proof blocks; safe catalog/minute rejection |
| C11 | Kickoff-effective approved catalog and explicit revalidation without remapping; Antigravity kickoff-clearing regressions; safe event catalog checks |
| C12 | Same-Match confirmed pointer and exact Pending/current baseline checks; independent exact confirmation/UC19; SQL + Reports |
| C13 | Protected submitted baseline/reason, `BASIS_CHANGED` before stale generic revisions, explicit reviewed Draft baseline refresh; competing UC19 case |
| C14 | Immutable reviewed schedule/discrepancy/historical proof; missing no-play evidence blocks submission; D109 current/historical same-Match checks |
| C15 | Exact report/player/team/registration FKs and appearance uniqueness; SQL wrong-player/club/season/case checks |
| C16 | Shared Registry assessment at actual kickoff, half-open historical playing intervals and retained attribution; Sources + Reports + independent historical calculators |
| C17 | Shirt and position catalog constraints, nonempty appearances and one report GK per team; SQL + complete application validation and Registry proof checks |
| C18 | Same-report event appearance and kickoff catalog; safe pre-DML goal-type membership; immutable type meaning drives attribution; SQL + Reports + calculators |
| C19 | Integer 1–90 main minute and nonnegative Int32 added minute only at 45/90; invalid-minute cases; legitimate 45+1000; independent chronology fixtures |
| C20 | Separate equal-looking event identities, retained identified update and receipt replay of anonymous addition without duplication; SQL + Reports |
| C21 | Nonnegative entered scores revalidated against derived totals; own-goal club/personal treatment; Reports + independent calculator fixtures |
| C22 | Referee/reference/signature facts and protected signature actor/time; submit/decision requirements and selective confirmed history; SQL + Reports |
| C23 | Fixed selective snapshots with typed core references and server confirmation metadata; immutable historical descriptors; SQL + Reports |
| T006 model clause | Immutable freeze, club/player projections, distinct progression case/version/return slot and signed points; SQL + Kernel + Rebuild + Reports |
| C24 | One reversal case/Pending slot, exact Match/report/schedule facts and required evidence/reason; SQL + explicit reviewed Draft recovery + typed lock-order counterexample |
| C25 | Pre-official proved false-start/end reversal, role/independence/history and terminal successors; Reports + SQL |
| C26 | Pending reversal blocks report submit/confirm/reviewed fact mutation; approval returns only the exact still-Pending initial report with unchanged content/link; no-Pending successor and replay cases |
| C27 | Exact first-confirmation timestamp/ranking freeze, never reset by correction; SQL + confirmation/UC19/competing-baseline cases |
| C28 | First historical freeze retained; current official pointers alone feed full rebuild; superseded/Draft/Pending/playoff exclusion; Rebuild + independent fixtures |
| C29 | All approved club keys, one source revision, valid nonnegative counts and signed points/difference; SQL + Rebuild + independent negative-points/arithmetic cases |
| C30 | Official appearance player domain, own-goal exclusion and one report-GK clean sheet per Match; Rebuild + independent historical/zero/shared-leader fixtures |
| C31 | One statistical revision per successful official change; all owner effects/receipt atomic; injected confirmation audit, source audit, UC19 audit and post-R3 rebuild failures; retry/replay |
| T007 model clause | Typed D109 origin, immutable Registry provenance, persistent cause/review/editor/registration basis and summary holds; SQL + Sources + Reports |
| C32 | New current-time RELEASED R3 with one origin, exact historical/erroneous/authorizing references and retained approvals; D109 positive/negative/rollback cases |
| C33 | Later UC19 consumes current R3, keeps original authorizing report and superseded history out of current input; Reports |
| C34 | Genuine Player and registration source commands create exact immutable typed provenance; SQL wrong-source context guards; Sources |
| C35 | Genuine current-official source causes deduplicate while distinct causes and superseded original impact persist; current-pointer source case and mixed registration/Player case |
| C36 | All review states, explicit fresh Draft revision/successor, typed assessed registrations/digest and independent contributors-excluded decision; Sources + SQL |
| C37 | Exact fresh truthful no-impact only; unresolved decision remains unresolved; UC19 reopens/preserves cause until reassessment; terminal processing cannot erase/waive it; Sources |
| C38 | Separate review revisions, no-summary causes, direct/indirect owning Registry mutation coordination, provider freshness and Closed-safe legacy quarantine; Sources + SQL migration case |
| C39 | Same-cause holds, exact decision release, repeated open/release history, exact stored summary basis and independent reconfirmation; ordinary/Pending/UC19/source metadata cases |
| T012 model clause | Pure independent calculators plus context-owned full rebuild; current-pointer-only source and complete owner effects; calculators + Rebuild + C28–C31 |

C28–C31 are shared by T006 and T012; their repeated Issue criteria use the same evidence above. C40–C42 dependency obligations remain verified through restrictive/immutable guards, honest source availability, unchanged published migrations, additive migration checks and the restore/rebuild gate; later UC22 capability is not fabricated.

## Standards

Independent final recheck: **0 remaining findings**. Safe pre-DML catalog validation and complete known reversal case/predecessor locking resolve the D096 findings. No additional documented-standard breach or independent Fowler heuristic finding remains.

## Spec

Independent final recheck: **0 open findings**. Explicit reviewed reversal Draft recovery resolves FR-034/FR-047. The semantic Registry digest keeps approved participation truth while excluding descriptive approval identity, resolving the C38 mismatch. No additional specification defect or scope creep was identified.

## Scoped convergence and completion boundary

The four selected Tasks, their C01–C39 obligations, relevant C40–C42 dependency safeguards and all five Constitution principles are assessed together. Source authority/traceability, approved task scope, owning-module coordination, seam-based test discipline and evidence/publication separation remain intact. **Scoped outcome: CONVERGED — 0 actionable gaps and 0 appended Tasks.** All 47 Task criteria / 39 distinct clauses are mapped above. The plan checks cover the pinned stack, additive typed storage, synchronous owning-module boundaries, ordered transaction/receipt/audit coordination, pure frozen-basis calculations, truthful dependency adapters, independent fixtures, and deferred later capabilities. The five Constitution principles are satisfied within this scope. Convergence leaves `tasks.md` byte-for-byte unchanged; its four selected checkmarks already came from the handoff and are now supported by the completed evidence. T013–T069 already own the remaining HTTP/UI/story/operational work; none is duplicated or marked complete here. Full-feature or PHASE acceptance convergence is not claimed.
