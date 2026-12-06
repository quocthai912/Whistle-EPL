# PHASE 4 T027–T028 — match postponement, return and D103 continuity

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:b0aceabab949d410898ad31c3237ee2221ece5e59f6b1aa9fae0eeb6326f1153 -->

Date: 2026-12-06 (Asia/Bangkok). Review baseline:
`b6cd5665fcc3745041cf25e359aa16759d0a1134`; current checkout:
`feat/phase-4-match-postponement`. Status: locally implemented and verified for
T027–T028, plus a follow-up test-wait stabilization in an unrelated pre-existing
frontend draft unit test (`frontend/tests/phase-4-schedule-drafts.spec.tsx`).
Source publication is now verified at
[cba884f](https://github.com/quocthai912/Whistle-EPL/commit/cba884fef70856fefcb5c77c6b4cb95ede0afe9f)
on `refs/heads/feat/phase-4-match-postponement`; Issues `#175` and `#176` were
freshly read back `CLOSED`/`COMPLETED` with 1/1 Acceptance Criterion checked
each, `completed` present, `ready-for-agent` absent and one pinned evidence
comment each (see [publication and per-criterion evidence](t027-t028-publication.md)).
The documentation synchronization was committed in `3e29604`. Its push status is unverified. Complete full-integration, E2E, hosted CI and PHASE 4 acceptance are
not established by this record.

<!-- /coderabbit-ai-generated:v1 -->

## Scope and authorization

The user requested T027 and T028 with Spec Kit implementation/convergence, TDD,
codebase-design and independent Standards/Spec review. Before writing any test,
the user explicitly approved both test seams and the review baseline `b6cd566`:

- **Seam 1**: Protected UC14, published-schedule and master-availability HTTP
  interfaces (`POST/PATCH/GET /api/v1/seasons/:seasonId/schedule-adjustment-requests`,
  `/api/v1/schedule-adjustment-requests/:requestId/{draft,versions,validate,submit,withdraw,return,reject,approve,history}`,
  `GET /api/v1/seasons/:seasonId/schedule`, `POST/PATCH /api/v1/stadiums/:id`,
  `POST /api/v1/stadiums/:id/{discontinue,resume}`, `POST /api/v1/clubs/:id/discontinue`)
  with real PostgreSQL 17.11, real upstream UC06/BM1/UC13 workflows and isolated
  `ClockService`.
- **Seam 2**: Existing `HttpBusinessExecutionAdapter` / `TransactionContext`
  execution seam with concurrent PostgreSQL connections, real `FOR UPDATE`
  Season/Stadium lock waits and temporary test-only PostgreSQL fault triggers
  observed through independent authorized HTTP readers.

The requirements checklist (`specs/004-phase-4-scheduling/checklists/requirements.md`)
passed 16/16; `.specify/extensions.yml` is absent. Intent remains owned by the
[approved specification](../../../specs/004-phase-4-scheduling/spec.md),
[plan](../../../specs/004-phase-4-scheduling/plan.md),
[tasks](../../../specs/004-phase-4-scheduling/tasks.md),
[REST contract](../../../specs/004-phase-4-scheduling/contracts/rest.md),
[execution contract](../../../specs/004-phase-4-scheduling/contracts/execution.md)
and [data model](../../../specs/004-phase-4-scheduling/data-model.md).

## Implementation and traceability

| Task / requirements | Implementation and observable behavior |
| --- | --- |
| T027; FR-023–027, SC-005/008 | Nine real-workflow PostgreSQL cases in `backend/tests/integration/phase-4-postponement.spec.ts` exercise pending non-release vs approved release and slot reuse, historical descriptor preservation across HTTP stadium renames, zero `statisticsRevision` effect, approved future return, `proposedAt === now` rejection at submit and final approval, mistaken-postponement restoration, started/ended/`officialResultFreeze` gates (including Season lock wait), overdue positive no-play evidence for both postponement and return, idempotent `POSTPONE` drafts/successors with inherited editor exclusion and D019 delegated UC14 approval, D103 discontinued-club preservation, continuous discontinued-stadium time-only retention vs post-release same-UUID rejection vs resumption non-auto-restore, concurrent stadium-discontinuation and competing-proposal races, atomic fault rollback and 24-hour same-key receipt replay. |
| T028; FR-025–027/030 | Extended `backend/src/scheduling/schedule-changes.service.ts` with `normalizeItems`, `assertFutureAllocations`, `POSTPONE` validation/approval (`NOT_STARTED -> POSTPONED` with `RELEASED` revision retaining prior `scheduledAt`/`stadiumId`/historical `officialSnapshot`), `POSTPONED -> NOT_STARTED` return approval with strict D101 future kickoff and D103 current stadium availability, single-action batch enforcement, and `allocationState` visibility on `detail` `current`/`before`. Existing strict DTOs/routes in `schedule-changes.dto.ts` and `schedule-changes.controller.ts` and T004 schema/triggers required no migration or controller edits. |
| Follow-up test stabilization (outside T027–T028 backend diff) | `frontend/tests/phase-4-schedule-drafts.spec.tsx` (`returning to a version after a successful detail read clears its old error`, lines 517–527) previously timed out at 1,515 ms waiting on the default 1,000 ms `findByRole` while initial workspace loading was still in progress. Updated its wait options (`{ timeout: 10000 }`) and test timeout (`15000`) to match neighboring `harness(...)` tests in the same file, keeping every assertion unchanged. |

## Environment and TDD provenance

- Windows checkout; Node **24.14.0**, pnpm **10.33.2**, PostgreSQL
  **17.11 (Debian 17.11-1.pgdg12+2)** in container `whistle-phase4-tests`,
  guarded target `whistle_test_phase4_integration` on loopback port **55444**.
- Vertical TDD red → green cycles:
  - **Slice 1 (Red → Green)**: Core `POSTPONE` lifecycle test initially failed
    with HTTP `400 Bad Request` (`normalize()` rejected `action: 'POSTPONE'`);
    extending `ScheduleChangesService` for `POSTPONE` turned it green (1/1 PASS).
  - **Slice 2 (Red → Green)**: `POSTPONED -> NOT_STARTED` return and
    mistaken-postponement restoration test initially failed with HTTP `409 Conflict`
    on submit (`validation()` rejected `POSTPONED` as `STATE_CONFLICT` and
    same-time/venue return as `NO_ADJUSTMENT`); adding `isReturnFromPostponed`
    and `POSTPONED -> NOT_STARTED` state updates turned it green (2/2 PASS).
  - **Slice 3**: Started/ended/`officialResultFreeze` gates, overdue no-play
    evidence for both postponement and return, delegated UC14 approval and
    idempotent `POSTPONE` draft edits/mixed-batch rejection (5/5 PASS).
  - **Slice 4**: D103 discontinued Club/Stadium continuity, post-release same
    discontinued UUID rejection, master resumption non-auto-restore, concurrent
    stadium-discontinuation and competing-proposal races, atomic fault rollback
    and 24-hour receipt replay (9/9 PASS).
  - **Frontend draft test follow-up (Red → Green)**: Isolated run of
    `returning to a version after a successful detail read clears its old error`
    reproduced the timeout at `1515ms` (`<p role="status">Đang tải dữ liệu…</p>`);
    aligning wait/test timeouts turned both the isolated test (`1/1 PASS`, `3561ms`)
    and the full file (`24/24 PASS`, `132.6s`) green.

## Verification

| Check | Actual result |
| --- | --- |
| T027–T028 PostgreSQL suite (`phase-4-postponement.spec.ts`) | **9/9 PASS** (108.6 s, post-remediation) |
| UC14 PostgreSQL regression (`phase-4-adjustments.spec.ts`) | **29/29 PASS** (296.6 s; combined **38/38 PASS**, 2/2 suites) |
| Backend unit tests (`pnpm --filter @whistle-epl/backend run test:unit`) | **129/129 PASS** (15/15 suites, post-remediation) |
| Frontend unit tests (`pnpm --filter @whistle-epl/frontend run test:unit`) | **221/221 PASS** (23/23 files, 616.3 s; including `phase-4-schedule-drafts.spec.tsx` 24/24 PASS and isolated 1/1 PASS after wait/timeout fix) |
| Root `pnpm lint` / `pnpm typecheck` / `pnpm build` (`verify:client`) / `pnpm format:check` | **PASS** after final edits |

Full multi-suite PostgreSQL integration (`pnpm test:integration`) and Playwright
E2E (`pnpm test:e2e`) were not run in this scoped T027–T028 increment. Source
checksums are pinned in [t027-t028-postponement.json](t027-t028-postponement.json).

## Standards

Independent review against `b6cd566` reported **0 hard violations** and
judgement calls for duplicated item/time validation in `schedule-changes.service.ts`,
a direct DB stadium rename and repeated test helpers in
`phase-4-postponement.spec.ts`. All actionable smells were remediated
(`normalizeItems`, `assertFutureAllocations`, `mappedItems`, HTTP `PATCH /stadiums/:id`,
`submitChangeProposal`, `expectInvalidDraft`, `holdLockWhileApproving`). The
independent Standards recheck confirmed **0 hard violations** and 3 non-blocking
judgement calls (empty-findings sort comparator for `POSTPONE`, 5 remaining
2-action branches, and prototype spies for injected source unavailability per
`data-model.md` and `phase-4-adjustments.spec.ts` precedent).

## Spec

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:dfbf03059a2abc7699b5ff17bf1da44cc351e2034c81d284e0baca49c8b8276f -->

Independent review against `b6cd566` reported **0 T028 backend defects**,
**0 scope creep**, and 3 partial T027 test-coverage gaps. The final independent
Spec recheck reported **0 remaining findings**. The added cases cover
started/ended Matches for postponement and allocation adjustment on the initial
`ALLOCATED` revision. The official-result gate separately covers a pending
return submitted while the Match is `POSTPONED` with a `RELEASED` revision.
The suite does not exercise return approval after that Match moves to
`IN_PROGRESS` or `ENDED`. The suite also covers pending return
`proposedAt === now` expiry at final `/approve` and `POSTPONE` successor
`POST /versions` with inherited editor exclusion.

<!-- /coderabbit-ai-generated:v1 -->

## Scoped convergence

Scoped convergence checked US4 AC1–AC6, FR-023–027, FR-030, SC-005/008, D067,
D101–D103, plan/contract obligations and Constitution I–V. Result: **0 missing /
0 partial / 0 contradicts / 0 unrequested** within T027–T028. Existing T029–T040
remain open planned tasks and are not duplicated as convergence tasks. Pre-mark
`tasks.md` SHA-256: `40a7340bc9a37f77d3e2810aab04a7fcf70178050dfc0c2f0e9f96be6ef490bc`;
after marking T027–T028 `[X]`: `1c041e5a9d496f1089bbf8d658bf4c2c0c75ee4e67f8021809b2c24d7c3aac50`.
PHASE 4 remains `IN_PROGRESS`; no Phase acceptance checkbox is advanced.
