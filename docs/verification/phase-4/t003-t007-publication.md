# PHASE 4 T003–T007 publication and tracker reconciliation

**Later local review remediation, 2026-12-01:** [PR #192 evidence](pr-192-remediation.md) records the eight corrected findings and final 45-suite / 295-test pass. The publication/source identities below retain their original historical meaning; the new correction is uncommitted and has no hosted result.

Verified 2026-11-30 (Asia/Bangkok), using [close-issues](../../../.agents/skills/close-issues/SKILL.md). The initial worktree was clean. The user explicitly authorized completion of the related Issues and confirmed a coordinated body-edit window for #153–#155.

## Publication and preserved provenance

Implementation and original test evidence are published at [dca37522cd4e1d59a347df615b6869225cdbde0a](https://github.com/quocthai912/Whistle-EPL/commit/dca37522cd4e1d59a347df615b6869225cdbde0a), verified through the live `refs/heads/feat/phase-4-scheduling-foundation`. The previous persistence branch is historical, not the current publication ref. GitHub's live recursive tree matched 38 selected blobs: 17 tested source files, all 18 migrations, Prisma schema and both foundation evidence files. All 17 source SHA-256s and all 18 migration SHA-256s matched the tested manifest.

Original review base remains `87af518cb6eb186181a302da68d003484e759e30`; original test starting HEAD remains `63d787aee4e3b66e9fa4f75f4f2c0152bc072c1a`. Original T003–T004 implementation `76c35e6eae89bc3f069ae2e07990083f43f7839b` is an ancestor of the live commit and all four of its tested identities remain unchanged. No source, migration or CI-gate fix is performed during this closure workflow.

The complete local run passed **44 suites / 286 tests**, including 14 persistence and 9 replay/parity/drift/preservation cases. Root unit tests passed **199/199**, and lint/typecheck/build/format/Prisma validation passed. Sampled peak heap **1464.7 MiB** under the unchanged **2240 MiB** limit; no OOM. See the published [foundation report](https://github.com/quocthai912/Whistle-EPL/blob/dca37522cd4e1d59a347df615b6869225cdbde0a/docs/verification/phase-4/t003-t007-foundation.md) and [tested manifest](https://github.com/quocthai912/Whistle-EPL/blob/dca37522cd4e1d59a347df615b6869225cdbde0a/docs/verification/phase-4/t003-t007-foundation.json). Source preservation makes application regression reruns unnecessary for these documentation/tracker updates. The branch run inventory returned no hosted runs; no hosted success, merge or deployment is claimed.

## Acceptance mapping

Full criteria, including continuations and original source pins, are retained in the companion [publication manifest](t003-t007-publication.json). Each row below maps the unchanged criterion to actual evidence.

| Issue / criterion | Supported evidence |
| --- | --- |
| #151 / AC1–AC3 | All original schema/initial migration/source identities preserved; initial constraints, scoped FKs, text and retention cases pass within 14 persistence tests and 9 schema cases. Existing closure remains valid. |
| #152 / AC1–AC4 | All original Match/change migration and persistence identities preserved; allocation/origin/current pointers, immutable snapshots, private evidence and deferred real-PHASE-5 FK are verified. No result stubs. Existing closure remains valid. |
| #153 / AC1 | `transaction-context.ts` has five typed Scheduling/Match group-8 guards; `command-receipt.service.ts` registers both exact approval actions. |
| #153 / AC2 | `phase-4-execution.spec.ts`: 10 PostgreSQL cases cover actual ordering/contention, restart, rollback/retry maximum, normalized evidence/intent, authority replay and 24-hour retention. Full 286-case run passes. |
| #153 / AC3 | Season-owned `season-write-context.ts` contains the unchanged due-rule algorithm; Registration re-exports preserve existing callers. Upstream regression passes. |
| #154 / AC1 | `phase-4-source-availability.spec.ts`: 15 actual/fault-injected catalog/provider cases establish owned/shared introduction and fail-closed behavior, plus the complete upstream regression. Batched catalog reads preserve semantics. |
| #155 / AC1 | `scheduling-dependency-facts.ts`, `app.module.ts` and the existing typed owner port provide registered freeze, pending-work and exact master-impact contributions. |
| #155 / AC2 | Actual empty/draft reads have null milestones/planning and empty affected list; two retained-facts cases prove original frozen basis despite later rules/drafts and actual master references. |
| #155 / AC3 | Composite master-impact/closing/public readiness stays unavailable until required later owners exist; tests assert this. No successful fake Results adapter or report tables. |
| #155 / AC4 | The 15-case T006 matrix and complete 44-suite run pass before any Scheduling workflow controller is introduced. Controlled Scheduling states do not claim UC13/UC14 workflow acceptance. |

## Tracker synchronization

Final read-back verified **#153–#155 CLOSED/COMPLETED**, with **3/3, 1/1 and 4/4** checked criteria, `completed` present and `ready-for-agent` absent. Each has one reconciled pinned completion comment. **#151–#152 remain CLOSED/COMPLETED**, with unchanged bodies/criteria, 3/3 and 4/4 checked boxes, valid labels and one supplemental published-regression comment each in addition to the original completion comment. All 15 criteria retain their original wording. The live ref remained unchanged during final read-back. The companion manifest retains each comment URL and observed state.

Seven of 40 tasks are published. PHASE 4 remains `IN_PROGRESS`; T008–T040 and Phase acceptance are outstanding. The documentation synchronization prepared here is local until separately committed/pushed; no commit/push is performed by this workflow.
