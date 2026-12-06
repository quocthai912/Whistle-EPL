# PHASE 4 T029–T030 publication and Issue completion

Verified 2026-12-06 (Asia/Bangkok) using
[close-issues](../../../.agents/skills/close-issues/SKILL.md). The starting
working tree was clean at the published implementation commit. The user
explicitly authorized closure of the existing related Task Issues (`#177`, `#178`)
after commit and push; this workflow leaves the documentation synchronization
edits local until separately committed and pushed.

## Verified publication

Implementation commit:
[`15cfecf4587e93f2a6dfb4391dd4874f29fa6422`](https://github.com/quocthai912/Whistle-EPL/commit/15cfecf4587e93f2a6dfb4391dd4874f29fa6422).
The live `refs/heads/feat/phase-4-match-postponement-ui` resolves to that same
SHA. All **15 published blobs** and all **15 tested source/artifact SHA-256
identities** match the live tree; see
[publication manifest](t029-t030-publication.json). Original review baseline:
`dbea8d777d56157217dd752dcfa2c4bab8429a63`.

Existing [implementation verification](t029-t030-postponement-ui.md) is reused
because publication preserves the exact verified source. The **8/8 T029
postponement UI route tests**, **2/2 scheduling projection unit tests**,
**131/131 backend unit tests**, **229/229 frontend unit tests**, root
`format:check`/`lint`/`typecheck`/`build` (`verify:client`), **2/2 real Chrome
`158.0.8127.108` & Microsoft Edge `158.0.4370.61` E2E tests** on isolated
PostgreSQL 17.11 (`whistle_test_browser_t030`), visual captures across
`1600x1000`, `1366x768`, `768x1024`, and `360x800`, two-axis Standards/Spec
review remediations, and scoped convergence support these Tasks. Full UC15
endpoints/screens (`T031–T040`), hosted CI, PR merge, deployment, and whole-PHASE
4 acceptance remain separate gates.

## Per-criterion verification

### T029 / Issue #177 / AC1 — satisfied

Criterion snapshot: `Write postponement/history/return UI tests in frontend/tests/phase-4-postponement.spec.tsx before extending frontend/src/features/scheduling/ScheduleChangeEditor.tsx and ScheduleChangeReview.tsx; clearly distinguish pending/current/historical time and undetermined replacement.`

[Published tests](https://github.com/quocthai912/Whistle-EPL/blob/15cfecf4587e93f2a6dfb4391dd4874f29fa6422/frontend/tests/phase-4-postponement.spec.tsx)
and UI modules
([ScheduleChangeEditor.tsx](https://github.com/quocthai912/Whistle-EPL/blob/15cfecf4587e93f2a6dfb4391dd4874f29fa6422/frontend/src/features/scheduling/ScheduleChangeEditor.tsx),
[ScheduleChangeReview.tsx](https://github.com/quocthai912/Whistle-EPL/blob/15cfecf4587e93f2a6dfb4391dd4874f29fa6422/frontend/src/features/scheduling/ScheduleChangeReview.tsx),
[ScheduleChangesPage.tsx](https://github.com/quocthai912/Whistle-EPL/blob/15cfecf4587e93f2a6dfb4391dd4874f29fa6422/frontend/src/features/scheduling/ScheduleChangesPage.tsx),
[ScheduleChangeComparison.tsx](https://github.com/quocthai912/Whistle-EPL/blob/15cfecf4587e93f2a6dfb4391dd4874f29fa6422/frontend/src/features/scheduling/ScheduleChangeComparison.tsx),
[ScheduleChangeHistory.tsx](https://github.com/quocthai912/Whistle-EPL/blob/15cfecf4587e93f2a6dfb4391dd4874f29fa6422/frontend/src/features/scheduling/ScheduleChangeHistory.tsx),
[schedule-change-model.ts](https://github.com/quocthai912/Whistle-EPL/blob/15cfecf4587e93f2a6dfb4391dd4874f29fa6422/frontend/src/features/scheduling/schedule-change-model.ts),
[audit-filters.ts](https://github.com/quocthai912/Whistle-EPL/blob/15cfecf4587e93f2a6dfb4391dd4874f29fa6422/frontend/src/features/audit/audit-filters.ts),
[AuditPage.tsx](https://github.com/quocthai912/Whistle-EPL/blob/15cfecf4587e93f2a6dfb4391dd4874f29fa6422/frontend/src/features/audit/AuditPage.tsx))
pass 8/8 T029 route tests and 229/229 root frontend unit tests at `15cfecf`,
distinguishing pending non-mutation, current official allocations, historical
pre-postponement kickoff/venue, undetermined replacement
(`Chưa xác định lịch mới`), D103 discontinued-venue labeling and continuous
time-only retention, and single-page Vietnamese history with version context and
`403` access-loss reset (with history pagination and `404` handling implemented
in `ScheduleChangeHistory.tsx`; explicit page-2 pagination `Slice 4c`, `404`
access-loss `Slice 4d`, and saved-draft Emirates Stadium ID assertions were
subsequently added in the local PR #201 review follow-up, expanding the suite to
10/10).

### T030 / Issue #178 / AC1 — satisfied

Criterion snapshot: `Add actual approved postpone/return browser path in tests/e2e/phase-4-postponement.spec.ts, including cancelled decision, unavailable venue, valid return and public projection assertions without building full UC15.`

[Published browser suite](https://github.com/quocthai912/Whistle-EPL/blob/15cfecf4587e93f2a6dfb4391dd4874f29fa6422/tests/e2e/phase-4-postponement.spec.ts)
and scheduling-owned projection
([schedule-projection.ts](https://github.com/quocthai912/Whistle-EPL/blob/15cfecf4587e93f2a6dfb4391dd4874f29fa6422/backend/src/scheduling/schedule-projection.ts),
[phase-4-public-projection.spec.ts](https://github.com/quocthai912/Whistle-EPL/blob/15cfecf4587e93f2a6dfb4391dd4874f29fa6422/backend/tests/unit/phase-4-public-projection.spec.ts))
pass 2/2 on real Chrome `158.0.8127.108` and Microsoft Edge `158.0.4370.61`
against real built backend + isolated PostgreSQL 17.11
(`whistle_test_browser_t030`, `ignoreHTTPSErrors: false`), verifying upstream
UC06/BM1/UC13 setup, pending postponement, cancelled decision (`Hủy`), approved
postponement + history + public projection (`scheduledAt: null`, `stadium: null`,
`previousSchedule`, allowlisted public fields only), D103 historical venue
discontinuation rejection, valid future return approval, and zero horizontal
overflow at `1600x1000`, `1366x768`, `768x1024`, and `360x800` without adding
full UC15 endpoints or screens.

## Tracker synchronization

The user explicitly confirmed “Xác nhận” for the coordinated body-edit window
covering `#177`–`#178` on 2026-12-06 (Asia/Bangkok). Earlier windows for other
Issues were not reused. No server-enforced revision precondition is claimed on
GitHub Issues body edits; this coordinated edit window protected the
checkbox-only body updates.

| Task / Issue | Final state / reason | Criteria | Labels | Evidence |
| --- | --- | --- | --- | --- |
| T029 / [#177](https://github.com/quocthai912/Whistle-EPL/issues/177) | CLOSED / COMPLETED | 1/1 checked | `completed`; no `ready-for-agent` | [Verified comment](https://github.com/quocthai912/Whistle-EPL/issues/177#issuecomment-7455177052) |
| T030 / [#178](https://github.com/quocthai912/Whistle-EPL/issues/178) | CLOSED / COMPLETED | 1/1 checked | `completed`; no `ready-for-agent` | [Verified comment](https://github.com/quocthai912/Whistle-EPL/issues/178#issuecomment-7455179706) |

Fresh live-ref and full-criteria comparisons preceded body updates, label
changes, evidence comments, and closures. Every mutation was verified by remote
read-back; idempotent markers (`<!-- close-issues:T029:... -->`,
`<!-- close-issues:T030:... -->`) prevent duplicate comments. Final independent
read-back confirmed both Issues are `CLOSED`/`COMPLETED`, `1/1` checked with
`completed` label, `ready-for-agent` removed, exact preserved bodies, and live
`refs/heads/feat/phase-4-match-postponement-ui` still pointing to
`15cfecf4587e93f2a6dfb4391dd4874f29fa6422`.

## Handoff

T001–T030 are implemented, verified, published, and synchronized (**30/40**);
T031–T040 remain open. `PHASE 4` remains `IN_PROGRESS`; no Phase Progress
Checklist or acceptance checkbox is advanced. These documentation synchronization
edits are local until separately committed and pushed.
