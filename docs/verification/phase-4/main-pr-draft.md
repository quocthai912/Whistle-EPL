# Proposed development → main pull request

Create this PR after the finalization branch is published and merged into `development`. Use a draft until the acceptance and verification gates in [the publication report](t039-t040-publication.md) are satisfied.

## Title

`feat(scheduling): deliver PHASE 4 schedule creation and adjustment`

## Description

Implement PHASE 4 schedule creation and adjustment (UC13–UC14): deterministic double round-robin drafts, validation, independent approval and publication, schedule adjustments, postponement and return, and protected history with stable Match identities.

Preserve PHASE 1–3 contracts, server-side authority checks, revision/idempotency handling, atomic changes, scheduling freezes and D100 stadium-correction behavior. Include Vietnamese workspace flows, conflict feedback and recovery states.

Validation and acceptance evidence:

- Reconcile all 40 Tasks, 38 functional requirements, 11 success criteria and 28 story scenarios in the PHASE 4 evidence package.
- PR #207 hosted Ubuntu/Windows quality, type, formatting, native compatibility, build and unit checks PASS: 135 backend and 246 frontend tests per OS.
- Full PostgreSQL 17 regression PASS: 54 suites / 398 tests.
- Final-tree Chrome/Edge browser regression PASS: 6/6 tests, no retries/skips, covering the full 380-fixture workspace, upstream BM1/D100 and postponement/return. Task Issue closure and pinned results: see `docs/verification/phase-4/t039-t040-publication.md`.
- Scheduling Linux recovery and backup/restore evidence are retained in `docs/verification/phase-4/recovery.md`; full-system BM-07 remains PHASE 10 scope.

Accepted scope and retained limitations:

- T037 / SC-010 uses the Team Leader's 2026-12-08 local-demo waiver. Original 20-VU results remain visible: 17,504 requests, 0% HTTP errors, 100% correctness, 2/6 latency groups passed and 4/6 missed the threshold (p95 2.35–3.23 s). This is not production performance acceptance.
- Live five-human TD-01 observation, production operator inputs and later-Phase obligations remain open in their owning scope.
- Two historical Windows `verify:commands` test probes timed out; they are not represented as PASS.
- The Team Leader explicitly approved PHASE 4 acceptance on 2026-12-09 for the documented scope and retained limitations. PHASE 4 is `COMPLETED`; Task closure and green CI remain supporting evidence.

Merge gates:

- [ ] Finalization documentation and tracker reconciliation are published through `development`.
- [x] Explicit Team Leader PHASE 4 acceptance is recorded with its scope limitations.
- [ ] Automatic `Required CI gate` on this main-targeted PR passes after the final update.
- [ ] Review is complete and the authorized human executes the merge under D098.

Use **Create a merge commit** to preserve the development/main ancestry and milestone history. Do not enable auto-merge or delete the long-lived `development` branch.
