# PHASE 6 setup publication · T001–T003

**2026-12-19 (Asia/Bangkok) · IN_PROGRESS · 3/69 Tasks complete.** [PR #376](https://github.com/quocthai912/Whistle-EPL/pull/376) merged at 14:53:25 UTC. [Tasks](../../../specs/006-phase-6-competition-lookup/tasks.md) T004–T069 remain open. Setup satisfies no additional software acceptance checkbox.

## Publication and provenance

| Evidence | Verified identity |
|---|---|
| Original review base and first parent | `f5706c133a9499e402220c5bdf9a617a854498ed` |
| Tested fixture changes | [a63a824](https://github.com/quocthai912/Whistle-EPL/commit/a63a82406654e0cac3a81a242a7bf507f1f4b0a9) |
| Published PR head and second parent | [5db3ea5](https://github.com/quocthai912/Whistle-EPL/commit/5db3ea57de2f9e58b0e945f35096f5f5fa7d2b39) |
| Live `refs/heads/development` | [0b01270](https://github.com/quocthai912/Whistle-EPL/commit/0b0127005f5826920172a8bed10d12ecdfb56a81) |
| Identical Git tree at head and merge | `25678a6a52ec21ec8113b1c05a32bff8f6048d50` |

The GitHub commit API and local Git tree comparison cover all ten changed paths. Only the evidence README changed between the tested fixture commit and PR head. Application source, Prisma schema and migration tree match the inspected baseline. [Hosted CI](https://github.com/quocthai912/Whistle-EPL/actions/runs/50497211391) passed both source/unit jobs, PostgreSQL integration and the required gate. CodeRabbit passed. Generic CI skips the dedicated PHASE 6 seed suite.

## Acceptance mapping

| Task and Issue | Sole criterion and supporting evidence |
|---|---|
| T001 [#306](https://github.com/quocthai912/Whistle-EPL/issues/306) | [Baseline and evidence schema](README.md) records source and working tree, migration inventory, approved quality provenance, C20 exclusions, fixture/runtime fields and outstanding human and operational gates. No waiver inherited. |
| T002 [#307](https://github.com/quocthai912/Whistle-EPL/issues/307) | [Audit and explicit approval](ui-review.md) covers TSX, final CSS, shared media, lists and session callers. The user approved [12 desktop/mobile pairs](mockups.html) before rendering. No browser acceptance is claimed. |
| T003 [#308](https://github.com/quocthai912/Whistle-EPL/issues/308) | [Guarded source preparation](../../../backend/tests/fixtures/phase-6-lookup.ts), [independent oracle](../../../backend/tests/fixtures/phase-6-expected-results.ts), [guard tests](../../../backend/tests/unit/phase-6-fixture-guards.spec.ts) and [seed tests](../../../backend/tests/integration/phase-6-fixture-seed.spec.ts) cover isolated clock, barriers, resets, normalized cases, D121 null/false/true plus non-U21 control, eight venues, keepers and verified statistics. [Local checks](README.md) include 19/19 targeted unit tests across PHASE 5–6 and 4/4 dedicated seed tests. The PHASE 5 schema timeout and successful rerun remain recorded. |

The oracle uses no production calculations. The setup uses the existing statistics owner to prepare persisted projections. Synthetic terminal states do not prove workflows. After process interruption, verify database and media ownership before reuse or allocate a fresh isolated pair. T019 and T058 retain browser wiring and full/historical preparation. Operational evidence, public functionality and human acceptance remain pending.

## GitHub reconciliation

The user confirmed exclusive Issue body editing for #306–#308 through the completion notice. No API compare-and-swap guarantee is assumed. The original approval and five source snapshots on #306 remain historical evidence.

**Verified 2026-12-19 21:58 (+07).** [#306](https://github.com/quocthai912/Whistle-EPL/issues/306#issuecomment-7869243257), [#307](https://github.com/quocthai912/Whistle-EPL/issues/307#issuecomment-7869247932) and [#308](https://github.com/quocthai912/Whistle-EPL/issues/308#issuecomment-7869252301) are CLOSED with reason COMPLETED. Each has 1/1 criterion checked, one commit-pinned evidence comment, `completed` present and `ready-for-agent` absent. Original titles, body text outside checkbox state, prior comments, assignees and both directions of native dependencies were verified unchanged. PHASE 6 totals are 3 closed and 66 open. Final development tree and SHA match the publication above. This tracker reconciliation follows the implementation merge.
