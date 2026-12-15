# PHASE 5 T004 publication and Issue reconciliation

Verified 2026-12-10 (Asia/Bangkok) using
[close-issues](../../../.agents/skills/close-issues/SKILL.md).
Scope: canonical `specs/005-phase-5-results-statistics/tasks.md#T004`, existing
[#214](https://github.com/quocthai912/Whistle-EPL/issues/214). Initial working tree
was clean. Issue mutation is authorized by the user's explicit close-issues
request; commit/push, merge, deployment and Phase acceptance are outside it.

## Live publication and tested provenance

- Repository: `quocthai912/Whistle-EPL`.
- Implementation/publication commit: [`0ca104824cf96c7dba9901662140f495d1bb133c`](https://github.com/quocthai912/Whistle-EPL/commit/0ca104824cf96c7dba9901662140f495d1bb133c).
- Live ref: `refs/heads/feat/phase-5-results-foundation-t004`. GitHub resolved this ref directly to that SHA.
- Root tree: `6b1bedee584b52c83800aa375c6d87864dcf4e72`, equal to the local committed tree.
  The live recursive tree is not truncated; all three implementation blobs below
  match. All 20 existing migration files retain their baseline SHA-256 identities
  and match their live-tree blob IDs. No migration was added or rewritten by T004.
- Fixed review base: `d0463816e8721a5aa7bf6fa3a147c027023fd91f`. This remains distinct from the later
  implementation/publication commit. User-confirmed SQL/source-catalog seams and
  original working-tree review are retained in [test evidence](t004-schema-tests.md).
- Tested source SHA-256: `4ea6613e46ae048ad472617cdd0c5d3f0c0333dcbc167e8a00ad341c21605440`.
  The working file still matches this recorded test identity; its Git blob below
  also matches the live tree. No material mismatch requires rerunning the tests.
- GitHub check-runs: **0** for this commit. Reused local tests/reviews do not
  establish hosted CI, merge, deployment or green full-feature integration.

| Published file | Live Git blob |
|---|---|
| `backend/tests/integration/phase-5-schema.spec.ts` | `6307e17a6410303133b39c5986c01270908b1676` |
| `docs/verification/phase-5/t004-schema-tests.md` | `25a01da513be2b924ba975fe7952b46617b965e2` |
| `specs/005-phase-5-results-statistics/tasks.md` | `a02d8a33187a3b4d00f650bcbc7e120aba8a8d82` |

The [baseline migration manifest](baseline.md#migration-file-identities-sha-256)
owns the 20 original migration SHA-256 values. Local verification snapshots,
API responses and raw logs are retained in ignored `.verification/t004-closure/`
and `.verification/t004/`; credentials are not included here.

## Full Acceptance Criterion and supported outcome

| Task / Issue | Full criterion (wording preserved) | Evidence and result |
|---|---|---|
| T004 / [#214](https://github.com/quocthai912/Whistle-EPL/issues/214) | Write failing scoped-FK/immutable-content/source-catalog migration tests in `backend/tests/integration/phase-5-schema.spec.ts`; include wrong Match/season/case/player/catalog and legacy identity-guard behavior. | [Published test](https://github.com/quocthai912/Whistle-EPL/blob/0ca104824cf96c7dba9901662140f495d1bb133c/backend/tests/integration/phase-5-schema.spec.ts), [published test evidence](https://github.com/quocthai912/Whistle-EPL/blob/0ca104824cf96c7dba9901662140f495d1bb133c/docs/verification/phase-5/t004-schema-tests.md). PostgreSQL 17.11: 32 tests, 22 expected RED, 10 PASS, zero runtime-error suites; correct missing schema/future catalog failures, preserved legacy guards, valid setup/cleanup. ESLint/TypeScript/format and 4/4 profile guards PASS. Independent Standards and Spec rechecks: zero open findings. |

The criterion explicitly requires failing migration tests. Authoring and observing
that RED state satisfies T004; implementing the schema/guards/providers remains
T005–T010. This does not convert expected failing tests into working functionality.
Prerequisite T001 / #211 was freshly read CLOSED/COMPLETED. No additional layout
approval is needed for this backend test-authoring scope.

## Tracker reconciliation

#214 is verified CLOSED/COMPLETED, 1/1 criterion checked, `completed` present and `ready-for-agent` absent, with [one evidence comment](https://github.com/quocthai912/Whistle-EPL/issues/214#issuecomment-7592990378).
The full criterion and all non-acceptance text were preserved. The user explicitly
confirmed the exclusive edit window: “Xác nhận, không ai khác sửa #214”.
GraphQL `UpdateIssueInput` has no expected-version/revision precondition; this
workflow used that coordinated edit window, not a timestamp-only substitute.
The live ref and full criteria (normalizing checkbox states only) were reread
before body replacement, labels, comment and completed closure, then at final
read-back. The final live SHA remains `0ca104824cf96c7dba9901662140f495d1bb133c`.

- Acceptance criteria: **1 checked / 0 unchecked**, original wording retained.
- State/reason: **CLOSED / COMPLETED**.
- Labels: added existing `completed`, removed `ready-for-agent`; unrelated labels
  and title/source text/native dependencies were not changed.
- Evidence: exactly one [pinned completion comment](https://github.com/quocthai912/Whistle-EPL/issues/214#issuecomment-7592990378).
  A read-back comparison initially encountered GitHub comment CRLF normalization;
  a fresh read verified identical text and the existing comment was reused,
  avoiding duplicate publication. No content conflict was found.
- Task totals: **4/69 published and complete**, 65 remaining unchecked. Earlier
  #211–#213 completions are retained; this run modifies only #214.

## Documentation and retained scope

Current Context navigation/Phase ledger/readiness and feature Task/approval/
verification/quickstart owners are synchronized with this publication, together
with the T004 authoring evidence. Historical approvals and earlier source pins
are preserved. T001–T004 are complete and published (4/69); T005–T069 remain open.
PHASE 5 UC16–UC20 business software stays NOT_STARTED; all five software/acceptance
checkboxes and later operational/Phase gates are preserved. New documentation
synchronization edits are local until separately committed/pushed. No application
code or migration changes or full regression rerun occur in this closure workflow.
