# PHASE 4 T003–T004 publication and tracker reconciliation

**Current publication follow-up, 2026-11-30:** The repair and T005–T007 are published at [dca3752](https://github.com/quocthai912/Whistle-EPL/commit/dca37522cd4e1d59a347df615b6869225cdbde0a) on "feat/phase-4-scheduling-foundation". All original T003–T004 tested identities remain unchanged; existing closure remains valid. See [current publication evidence](t003-t007-publication.md). This report retains its original assessment/history; current tracker synchronization is verified: #153–#155 CLOSED/COMPLETED with all eight criteria checked; #151–#152 retain verified closure and supplemental evidence.

Verified on 2026-11-30 (Asia/Bangkok), using the explicitly invoked [close-issues skill](../../../.agents/skills/close-issues/SKILL.md). Scope is T003/T004 only, mapped by canonical Task/specification identity to Issues [#151](https://github.com/quocthai912/Whistle-EPL/issues/151) and [#152](https://github.com/quocthai912/Whistle-EPL/issues/152). The worktree was clean at the start of this synchronization.

## Published revisions and source preservation

- Review base: `87af518cb6eb186181a302da68d003484e759e30`.
- Implementation: [`76c35e6eae89bc3f069ae2e07990083f43f7839b`](https://github.com/quocthai912/Whistle-EPL/commit/76c35e6eae89bc3f069ae2e07990083f43f7839b).
- Original verification/task documentation: [`c7f3f535f39b012f5a1435ec8cef3b0f19d92990`](https://github.com/quocthai912/Whistle-EPL/commit/c7f3f535f39b012f5a1435ec8cef3b0f19d92990).
- Live remote ref: `refs/heads/feat/phase-4-scheduling-persistence`, resolved through `git ls-remote` to `c7f3f535f39b012f5a1435ec8cef3b0f19d92990`.

Implementation is an ancestor of the published documentation commit. GitHub's live recursive Git tree was compared with all seven pinned file blobs: schema, both new migrations, persistence tests, original evidence, task ledger and Phase ledger. All four implementation files also match the original tested SHA-256 values. The [publication manifest](t003-t004-publication.json) retains file identities and all seven complete Acceptance Criteria texts. Accepted migration preservation was checked separately: the migration diff from the review base contains only the two new files, with no changes/removals to the 16 accepted migrations.

The original synchronization was subsequently published at `63d787a`. This report retains its original source pins; the current T003–T007 tracker/documentation synchronization is local until separately committed/pushed. No commit/push, merge, hosted-CI pass or deployment is claimed by this workflow.

## Acceptance criteria mapping

The full live criteria, including continuations, were captured before edits. The following mapping covers each criterion without changing its wording or weakening scope. Source/test references are pinned to the verified implementation; [the original execution report](https://github.com/quocthai912/Whistle-EPL/blob/c7f3f535f39b012f5a1435ec8cef3b0f19d92990/docs/verification/phase-4/t003-t004-persistence.md) records actual commands, results, reviews and retained owners.

| Issue / criterion | Evidence and supported outcome |
| --- | --- |
| #151 / AC1: initial structures and additive migration | Six initial scheduling models in [schema](https://github.com/quocthai912/Whistle-EPL/blob/76c35e6eae89bc3f069ae2e07990083f43f7839b/backend/prisma/schema.prisma), [initial migration](https://github.com/quocthai912/Whistle-EPL/blob/76c35e6eae89bc3f069ae2e07990083f43f7839b/backend/prisma/migrations/202611300001_phase4_initial_schedule/migration.sql); all accepted migrations preserved. Supported. |
| #151 / AC2: quoted identity, revision, version, uniqueness, round and Draft constraints | UUID v4, positive/default revisions and version numbers, per-Season case/round and per-version Club/directed-pair constraints, no self-pairing, nullable Draft allocations, local 1–38 round bounds. The exact N-dependent `1..2(N-1)` obligation remains with T011/T012/T017, as the approved model assigns nonlocal invariants to the caller transaction; persistence does not claim the unbuilt generator/whole-set validator. Quotes and this allocation are explicit in the execution report. Supported for T003's persistence scope. |
| #151 / AC3: scoped relationships, pointers, NFC and deletion protection | Compound FKs bind Season/case/predecessor/current pointers and exact application/version/Club/home-ground context. SQL checks/retention guards and [persistence tests](https://github.com/quocthai912/Whistle-EPL/blob/76c35e6eae89bc3f069ae2e07990083f43f7839b/backend/tests/integration/phase-4-schema.spec.ts) verify valid/incomplete round-trip, wrong-context rejection, immutable submitted structure and protected history. Supported. |
| #152 / AC1: Match/change structures and structural constraints | Seven additional models and [Match/change migration](https://github.com/quocthai912/Whistle-EPL/blob/76c35e6eae89bc3f069ae2e07990083f43f7839b/backend/prisma/migrations/202611300002_phase4_match_changes/migration.sql). Directed pairing/approved item/revision/item uniqueness, XOR typed origin and ALLOCATED completeness, same-Match current/expected pointers, one combined active-state partial index per case. Competing distinct cases remain allowed. Supported. |
| #152 / AC2: Unicode text/reference limits | NFC checks count PostgreSQL Unicode characters: reasons/bases/summaries at most 2000, optional references at most 500. Boundary cases include astral characters, non-NFC, blank and excessive values; quotes retained in the execution report. Supported. |
| #152 / AC3: actions/envelopes/nullability, exact origins, evidence and descriptor snapshots | Immutable ALLOCATE/POSTPONE action, explicit state/decision/submission checks, POSTPONE replacement-field prohibition, exact typed origin/current pointer FKs, separate immutable decision evidence, selective schema-v1 initial/Match snapshots with identity binding and private-key rejection. Both independent P2 findings were reproduced and corrected; Standards and Spec re-reviews each report 0 remaining. Supported. |
| #152 / AC4: defer report FK without stubs | No report/result stub tables, official-report FK or score fields were introduced. The real FK remains a PHASE 5 obligation. Supported. |

Reused verification: **23/23 PostgreSQL tests** (14 scheduling persistence + 9 schema replay/parity/drift/upstream migration cases), **88/88 backend unit tests**, repository lint/typecheck/build/format and Prisma validation/generation passed. The live tree preserves those tested files, so no application regression rerun was needed for this documentation/tracker-only operation. The Windows/temporary-schema seam does not establish operational migration, HTTP/browser workflow acceptance, load, later providers/writers or hosted CI. At that original milestone PHASE 4 remained `IN_PROGRESS`, with T001–T004 published and T005–T040 pending; no Phase checklist or human-acceptance gate is advanced.

## Coordinated edits and tracker outcome

The user explicitly confirmed a coordinated edit window for Issues #151/#152: other contributors will not edit their bodies until this run reports completion. No API revision-precondition guarantee is claimed. Before each body update, completion label and closure, the workflow re-resolves the live ref, verifies preserved source identities and freshly compares the complete criteria snapshot, normalizing only checkbox states. Body replacements change only the acceptance-section checkboxes and are read back before labels/closure. Unrelated notes, source pins, title, labels, assignees and native dependencies are preserved. Completion comments link already-published evidence, with one stable Task/implementation marker for idempotency.

Initial state was OPEN for both Issues, with 0/3 and 0/4 criteria checked, `ready-for-agent` and no completion comments. Final independent read-back verified both **CLOSED**, reason **COMPLETED**, all seven criteria checked, original criterion text/out-of-section body preserved, `completed` present, `ready-for-agent` absent and exactly one pinned completion comment each. The live ref was resolved again after both closures and still preserved all seven pinned blobs at `c7f3f535f39b012f5a1435ec8cef3b0f19d92990`. Tracker synchronization is **VERIFIED COMPLETE**.


| Issue | Task | Checked criteria | State / reason | Evidence comment |
| --- | --- | --- | --- | --- |
| #151 | T003 | 3/3 | CLOSED / COMPLETED | [Verified comment](https://github.com/quocthai912/Whistle-EPL/issues/151#issuecomment-7281063683) |
| #152 | T004 | 4/4 | CLOSED / COMPLETED | [Verified comment](https://github.com/quocthai912/Whistle-EPL/issues/152#issuecomment-7281072691) |

The coordinated body-edit window is complete. Seven local documentation/manifest files were synchronized; no application source changed. Relative Markdown links and source-manifest identities were verified, and `git diff --check` passed. These synchronization changes are not yet committed or pushed.
