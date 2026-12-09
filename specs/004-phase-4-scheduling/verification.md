# PHASE 4 Verification Matrix

**Current publication, 2026-12-09:** All 40 Tasks are published through merged PR #207 at `d1616b1` on live `development`. Hosted final-tree Ubuntu/Windows quality/build/unit checks and PostgreSQL integration (54 suites / 398 tests) PASS. [T039–T040 publication and pre-main review](../../docs/verification/phase-4/t039-t040-publication.md) owns the current tracker outcome and remaining gates; [acceptance reconciliation](../../docs/verification/phase-4/acceptance.md) maps all 38 FRs, 11 SCs and 28 scenarios. Earlier publication entries below are historical. The Team Leader explicitly approved PHASE 4 acceptance on 2026-12-09 with retained scope limits, so PHASE 4 is `COMPLETED`; these synchronization edits remain local on `end/phase-4/finish`.

**T031 publication, 2026-12-06:** Verified at [d1bff25](https://github.com/quocthai912/Whistle-EPL/commit/d1bff25f98e539bf5d609c36105feea79fff68a9) on `refs/heads/feat/phase-4-schedule-history`; all 11 published blobs and 11 tested-source/artifact SHA-256 identities match the live tree. T001–T031 are implemented and published (31/40); T032–T040 remain open. See [publication and per-criterion evidence](../../docs/verification/phase-4/t031-publication.md) and [verification report](../../docs/verification/phase-4/t031-history-projection.md) (3/3 history/audit PostgreSQL suites / 8/8 tests, impacted PHASE 4 PostgreSQL regression with isolated 2/2 adjustment rerun, 16/16 backend unit suites / 134/134 tests, 2/2 frontend audit unit files / 10/10 tests, root `format:check`/`lint`/`typecheck`/`build` (`verify:client`) PASS; independent Standards/Spec review remediations and scoped convergence have zero remaining gaps). Issue #179 was freshly read back CLOSED/COMPLETED with 1/1 criterion checked, `completed`, no `ready-for-agent`, and one pinned evidence comment. PHASE 4 remains `IN_PROGRESS`; acceptance checkboxes are unchanged. These synchronization edits are local until separately committed/pushed.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:20b50f6806130474b656909490c35bf7adfea955429875f14427111153c062f0 -->

**T027–T028 publication, 2026-12-06:** Verified at [cba884f](https://github.com/quocthai912/Whistle-EPL/commit/cba884fef70856fefcb5c77c6b4cb95ede0afe9f) on `refs/heads/feat/phase-4-match-postponement`; all 6 published blobs and 6 tested-source SHA-256 identities match the live tree. T001–T028 are implemented and published (28/40); T029–T040 remain open. See [publication and per-criterion evidence](../../docs/verification/phase-4/t027-t028-publication.md) and [verification report](../../docs/verification/phase-4/t027-t028-postponement.md) (9/9 postponement/return PostgreSQL, 29/29 UC14 regression, 129/129 backend units, 221/221 frontend units, root lint/typecheck/build/format PASS; full multi-suite integration and E2E remain later gates). Issues #175/#176 were freshly read back CLOSED/COMPLETED with 2/2 criteria checked, `completed`, no `ready-for-agent` and one pinned evidence comment each. PHASE 4 remains `IN_PROGRESS`; acceptance checkboxes are unchanged. The documentation synchronization was committed in `3e29604`. Its push status is unverified.

<!-- /coderabbit-ai-generated:v1 -->

**Adjustment UI review follow-up, 2026-12-06:** Local frontend fixes address eight supplied findings; two backend-dependent save-recovery findings remain explicitly open under the user's selected scope. [Remediation evidence](../../docs/verification/phase-4/adjustment-ui-review-remediation.md) owns the final follow-up results and limits; original T025–T026 publication/source pins and Issue closure are preserved. No Phase acceptance or publication of these fixes is claimed.

**T025–T026 publication, 2026-12-05:** Verified at [24bca9d](https://github.com/quocthai912/Whistle-EPL/commit/24bca9d8fe7462b9df9f589068fd16fc5396a602) on `refs/heads/feat/phase-4-schedule-adjustments-ui`; all 25 published blobs, 18 tested-source identities and seven configurations match the live tree. T001–T026 are implemented and published (26/40); T027–T040 remain open. See [publication and per-criterion evidence](../../docs/verification/phase-4/t025-t026-publication.md). Issues #173/#174 were freshly read back CLOSED/COMPLETED with 2/2 criteria checked, `completed`, no `ready-for-agent` and one pinned evidence comment each. PHASE 4 remains `IN_PROGRESS`; acceptance checkboxes are unchanged. These synchronization edits are local until separately committed/pushed.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:9248a2ee9fa757ba48c1267c7241b51ea3e7d19388c0d008c7b82b57b20d53e2 -->

**T022–T024 publication verification, 2026-12-04:** [Publication and per-criterion evidence](../../docs/verification/phase-4/t022-t024-publication.md) verify commit `533e49d6d1364d19be42ae0d7bd208460beea756` and all 18 live-tree blobs/11 recorded source identities. Existing 25/25 UC14 and 299/299 unit results, quality gates, independent review and scoped convergence are reused without rerunning unchanged application code. The full-run baseline timeout remains explicit. Issues #170–#172 were read back CLOSED/COMPLETED with 3/3 criteria checked, correct labels and one evidence comment each; no PHASE acceptance is claimed. The documentation synchronization was committed in `ffcca51`.

<!-- /coderabbit-ai-generated:v1 -->

**T019–T020 publication, 2026-12-04:** Implementation verified at [e26ed89](https://github.com/quocthai912/Whistle-EPL/commit/e26ed89b2bd2cc152ac7974b8f3c6bc629c24556) on `refs/heads/feat/phase-4-initial-approval-ui`. All 18 published blobs and 12 tested-source identities match the live tree. T001–T021 are implemented and published (21/40); T022–T040 remain open. See [publication and criteria evidence](../../docs/verification/phase-4/t019-t020-publication.md). Issues #167/#168 were read back CLOSED/COMPLETED, with 2/2 criteria checked, `completed` present, `ready-for-agent` absent and one verified evidence comment per Issue. PHASE 4 remains `IN_PROGRESS`; no acceptance checkbox is advanced. These documentation synchronization edits are local until separately committed/pushed.

**Historical status before T019–T020:** T001–T018 and T021 are implemented and published (19/40). Final PostgreSQL regression passed 48/48 suites / 323 tests and root units 262/262; independent Standards/Spec rechecks and scoped convergence have zero remaining findings. See [publication and criterion evidence](../../docs/verification/phase-4/t016-t018-t021-publication.md); Issues #164–#166 and #169 were read back CLOSED/COMPLETED with all 5/5 criteria checked, `completed` present, `ready-for-agent` absent and one verified evidence comment per Issue. The documentation synchronization was subsequently committed in [af3e97f](https://github.com/quocthai912/Whistle-EPL/commit/af3e97f764079095b4cee9e2b32da24dcfb73f6a). T019–T020/T022–T040 and full-Phase acceptance remain separate gates. Earlier [Draft UI results](../../docs/verification/phase-4/t013-t015-ui.md) and [publication evidence](../../docs/verification/phase-4/t013-t015-publication.md) retain their historical scope. [Approved spec](spec.md), [model](data-model.md), [execution](contracts/execution.md), [REST](contracts/rest.md), [UI](contracts/ui.md) and [quality owner](../../context/quality.md) govern.

**Follow-up review, 2026-12-03:** Five review findings are addressed in local changes; see [remediation and scoped verification](../../docs/verification/phase-4/initial-approval-review-remediation.md). Earlier publication/test results retain their historical scope. PHASE 4 remains `IN_PROGRESS`.

## Test discipline

Test-first for pure generation/interval boundaries, source-presence regression, independent authority/receipt recovery and atomic multi-item approval rollback. Other tests may accompany implementation. No blanket TDD/coverage percentage; mandatory security, integration, concurrency and regression checks cannot be optionalized by task templates.

| Requirements | Success criteria | Required cases / observable evidence |
|---|---|---|
| FR-001 | SC-006 | Direct initial/nondelegable authority, delegated UC14, every actual/inherited editor exclusion, role/season loss and separate personal accounts. |
| FR-002 | SC-006/008 | No effective initial rules, Closed state, due activation crossing while waiting and reopening without unfreeze. |
| FR-003 | SC-001/008 | Real approved BM1 set/current correction/ground basis, missing/wrong-season/ineligible/duplicate selections; no invented roster/intake gate. |
| FR-004-006 | SC-001 | Every even N=4..20 with full structural assertions, sorted-input repeatability, reversed corresponding legs, self/duplicate/unsupported rejection. |
| FR-007-008 | SC-001/009 | Saved missing/conflicting allocations, complete feedback, regeneration confirmation/clear manual values/read-only predecessor, injected replacement failure. |
| FR-009-011 | SC-002 | Submit/withdraw/return/reject/successor; no Match before approval; independent reader sees all official rows or none; no separate publish. |
| FR-012 | SC-002/008 | Positive/nonnegative parameters, missing real values rejected, first approval freezes count/format/legs/all three minutes, later rule/reopen preservation. |
| FR-013-015 | SC-003 | Adjacency, zero/buffer-only overlap, shared Club/Stadium cross-season with each season's own minutes, multi-match swap, wall-time/UTC under different device timezone. |
| FR-016-018 | SC-004 | Out-of-Season warning/explicit review; no hard containment, equal/past new kickoff, boundary crossing after waits, unchanged overdue venue-only evidence. |
| FR-019-020 | SC-002/004 | Stable Match/round/pairing; forbidden structural changes; same-season nonempty one-action batch and wrong-season/mixed-action rejection. |
| FR-021-022 | SC-003/004/007 | Same-Match/overlapping sets and disjoint-resource contention, first valid approval, stale contender zero changes, current final source recheck, no partial subset. |
| FR-023-024 | SC-004/006 | Actual started/ended/official predicate, current versus first historical kickoff; positive current approver evidence separate from proposal, omitted/contradictory evidence blocked, evidence private. |
| FR-025-026 | SC-005 | Pending allocation retained, approved release reused elsewhere, approved future return, mistaken-postpone restoration, no direct start/undo/result/statistical effects. |
| FR-027 | SC-005/008 | Discontinued Club preserved, unreleased same-Stadium time-only continuation, new/post-release same UUID venue rejected, resumption no automatic restore; discontinue/approve race. |
| FR-028-029 | SC-002/008 | Actual D100 correction never relocates old fixture; selective descriptors/safe private payload, scoped FK/pointer/origin and destructive deletion rejection. |
| FR-030 | SC-003/007 | Inject failure after intermediate item/Match/pointer/audit/receipt stages, verify complete rollback using independent reader; shared-resource contenders across seasons. |
| FR-031-032 | SC-006/007 | Duplicate submit/approval; same-key replay after successful state/time advance, changed evidence intent key-reuse rejection, current-access replay, 24-hour retention/state protection, known rollback <=3 attempts, uncertain result recovery. |
| FR-033 | SC-006/007 | Actual before/after audit, reason/person/time, current read filters, protected logs, public projection field allowlist and no private cross-season conflict leak. |
| FR-034 | SC-008 | Actual empty/draft/approved scheduling source; Match-only result absence; any report-owned signal requires full schema/provider/prerequisites; catalog/provider/shape failure remains unavailable; startup/runtime agree. |
| FR-035-037 | SC-009/010 | 380 reachable fixture findings despite 64 global errors, distinct states/confirmation/cancel/focus/keyboard, actual Chrome/Edge and three viewports, list>20 paging no omissions/duplicates and dirty switch/recovery. |
| FR-038 | SC-008/011 | Real UC08/UC13/UC14 integration, regression of accepted rules/masters/access/media, current identities/history and source truth; reproducible isolated fixtures, complete acceptance record. |

## Performance, recovery and later-Phase boundaries

- SC-010 measures each in-scope scheduling list/detail group at default 20 clubs/380 fixtures, 20 concurrent users, one-minute warm-up/ten measured minutes, >=95% <=2s. Report actual 4vCPU/8GiB/SSD reference environment and versions; no generation SLA or averaging-away of a slow group.
- Fixtures retain D090 full-season prerequisites (20 approved clubs, at least 600 profiles with valid declared registrations where relevant), authorized 20 logos/fallbacks and explicit test planning values. No production startup seed or backdated operational approval.
- Verify scheduling rows/version/current pointers/audit survive existing same-set database/media backup/restore, and failed/interrupted restore remains gated under existing owners. This scoped regression does not establish full PHASE 10 BM-07 recovery, off-host deployment, 10-season historical/public lookup or complete TD-01 human acceptance.
- PHASE 4 contributes scheduling navigation trials; retain five representative humans x4 tasks, >=80% within 30 seconds/<=3 navigation actions at its owning acceptance gate. Automated results never substitute for live human evidence.
- Future Results owner integration must share Match guard for progression/official-result eligibility and maintain stable Match identity. Current absent capability fixtures are honest absence, not proof of real PHASE 5 flows.

## Acceptance evidence

Record revision/tree checksums, approved artifacts, actual installed versions/environment/browser/viewport, isolated target identifiers, fixture manifest/clock/reset, exact commands, expected/actual outcomes and raw safe logs. Include source/contract/FR/SC mapping, defects/resolution, independent review and explicit Team Leader acceptance. No mock-only or injected-fact test establishes the real owned database workflow. No current check is claimed run by Planning.
