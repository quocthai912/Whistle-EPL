# PHASE 4 T027–T028 publication and Issue completion

Verified 2026-12-06 (Asia/Bangkok) using
[close-issues](../../../.agents/skills/close-issues/SKILL.md). The starting
working tree was clean at the published implementation commit. The user
authorized closure of the existing related Task Issues after commit and push;
this workflow does not commit or push synchronization edits.

## Verified publication

Implementation commit:
[`cba884fef70856fefcb5c77c6b4cb95ede0afe9f`](https://github.com/quocthai912/Whistle-EPL/commit/cba884fef70856fefcb5c77c6b4cb95ede0afe9f).
The live `refs/heads/feat/phase-4-match-postponement` resolves to that same SHA.
All **6 published blobs** and **6 tested source SHA-256 identities** match the
live tree; see [publication manifest](t027-t028-publication.json). Original
review base: `b6cd5665fcc3745041cf25e359aa16759d0a1134`.

Existing [implementation verification](t027-t028-postponement.md) is reused
because publication preserves the verified source. The **9/9 postponement/return
PostgreSQL cases**, **29/29 UC14 regression PostgreSQL cases** (combined
**38/38**), **129/129 backend unit cases**, **221/221 frontend unit cases**
(after stabilizing the pre-existing `phase-4-schedule-drafts.spec.tsx` wait/test
timeout with assertions unchanged), root `lint`/`typecheck`/`build`
(`verify:client`)/`format:check`, independent Standards/Spec rechecks and scoped
convergence support these Tasks. Full multi-suite integration, Playwright E2E,
hosted CI, PR merge, deployment and PHASE 4 acceptance remain separate gates.

## Per-criterion verification

### T027 / Issue #175 / AC1 — satisfied

Criterion snapshot: Write test-first postpone/return/discontinuation races in
`backend/tests/integration/phase-4-postponement.spec.ts`, including
started/result gates, no-play evidence, new time equality, released same
discontinued UUID, resumption, continuous time-only commitment and no
statistical effect.

[Published tests](https://github.com/quocthai912/Whistle-EPL/blob/cba884fef70856fefcb5c77c6b4cb95ede0afe9f/backend/tests/integration/phase-4-postponement.spec.ts)
exercise all named cases through real upstream UC06/BM1/UC13 and UC14/master
HTTP workflows against PostgreSQL 17.11, including independent readers,
`FOR UPDATE` Season/Stadium lock waits, concurrent races and mid-transaction
fault triggers. Vertical red → green TDD provenance and actual results are
retained in [t027-t028-postponement.md](t027-t028-postponement.md). All 9/9
cases pass; the final independent Standards/Spec rechecks have 0 hard
violations and 0 Spec findings.

### T028 / Issue #176 / AC1 — satisfied

Criterion snapshot: Extend `backend/src/scheduling/schedule-changes.service.ts`/DTOs
for approved NOT_STARTED -> POSTPONED RELEASED revisions and approved future
complete return with currently available Stadium; no direct start/undo/mixed
batch; preserve identity/descriptors/history and pass T027.

[Published orchestration](https://github.com/quocthai912/Whistle-EPL/blob/cba884fef70856fefcb5c77c6b4cb95ede0afe9f/backend/src/scheduling/schedule-changes.service.ts)
implements approved `NOT_STARTED -> POSTPONED` (`RELEASED`) transitions with
immutable historical descriptors and approved `POSTPONED -> NOT_STARTED`
(`ALLOCATED`) future returns enforcing D101 strict future kickoff (`> now`),
D103 current stadium availability after release (while retaining continuous
time-only commitments at discontinued stadiums), single-action batch enforcement,
atomic rollback and 24-hour receipt replay, reusing existing strict DTOs/routes
in `schedule-changes.dto.ts` and `schedule-changes.controller.ts` and T004
schema/triggers. All 9/9 T027 cases, 29/29 UC14 regression cases, 350/350 root
unit tests and all root quality gates pass.

## Tracker synchronization

The user explicitly confirmed “Xác nhận” for the coordinated body-edit window
covering `#175`–`#176` on 2026-12-06 (Asia/Bangkok). Earlier windows for other
Issues were not reused. No server-enforced revision precondition is claimed.
This window protected the checkbox-only body replacements; timestamp/read-back
checks alone are not represented as atomic revision protection.

| Task / Issue | Final state / reason | Criteria | Labels | Evidence |
| --- | --- | --- | --- | --- |
| T027 / [#175](https://github.com/quocthai912/Whistle-EPL/issues/175) | CLOSED / COMPLETED | 1/1 checked | `completed`; no `ready-for-agent` | [Verified comment](https://github.com/quocthai912/Whistle-EPL/issues/175#issuecomment-7447791103) |
| T028 / [#176](https://github.com/quocthai912/Whistle-EPL/issues/176) | CLOSED / COMPLETED | 1/1 checked | `completed`; no `ready-for-agent` | [Verified comment](https://github.com/quocthai912/Whistle-EPL/issues/176#issuecomment-7447791493) |

Fresh live-ref and complete-criteria comparisons preceded body/comment, label
and closure mutations. Body replacements preserved all out-of-section text,
criterion wording/source links and unrelated metadata. Every mutation was read
back; stable Task/commit comment markers prevented duplicates. An independent
final read-back verified both bodies/criteria, states/reasons, labels and
comments, then resolved the live ref again. It remained
`cba884fef70856fefcb5c77c6b4cb95ede0afe9f`; all 6 published blobs and 6 tested
source identities remained preserved. No criterion drift or concurrent-edit
conflict was detected.

## Handoff

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:245955f54243ad513e162ecf263c735edbaf61a7715bc0bf57b03c826ca930a4 -->

T001–T028 are implemented and verified published (**28/40**); T029–T040 remain
open. PHASE 4 remains `IN_PROGRESS`; no Phase Progress Checklist or acceptance
checkbox is advanced. The documentation synchronization was committed in `3e29604`. Its push status is unverified.

<!-- /coderabbit-ai-generated:v1 -->
