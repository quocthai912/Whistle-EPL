# PHASE 4 T016–T018 and T021 initial approval

Follow-up: [local review remediation and scoped verification](initial-approval-review-remediation.md) records five later findings and their corrections separately from this original milestone.

Assessment date: 2026-12-03 (Asia/Bangkok). Review base: `78dacf3bbae5ef8aedcea0944194da81619a01ab`; branch: `feat/phase-4-initial-approval`. The Team Leader requested exactly T016, T017, T018 and T021 and explicitly confirmed both test seams and working-tree review against that base. The tested implementation is now verified published at [bcb5bc6](https://github.com/quocthai912/Whistle-EPL/commit/bcb5bc63c35b46f4def7cb3c17a28c55b204fdb3) on `refs/heads/feat/phase-4-initial-approval`; [publication and criterion evidence](t016-t018-t021-publication.md) owns current tracker synchronization. The documentation synchronization was subsequently committed in [af3e97f](https://github.com/quocthai912/Whistle-EPL/commit/af3e97f764079095b4cee9e2b32da24dcfb73f6a). PHASE 4 remains `IN_PROGRESS`.

**Status: implemented, verified and published.** T016–T018 and T021 are checked in the Task ledger; 19/40 tasks are published and 21 remain unimplemented. Issues #164–#166 and #169 were read back CLOSED/COMPLETED with all 5/5 criteria checked, `completed` present, `ready-for-agent` absent and one verified evidence comment per Issue; the linked publication record retains criterion and closure evidence.

## Scope and interfaces

- HTTP lifecycle through the real NestJS application and isolated PostgreSQL: strict DTOs, current direct authority, exact revisions/content/basis, transitions, read-only validation, publication, audit and receipt recovery. This does not establish UI behavior.
- Real `scheduleFreeze` dependency interface and Season-owned regulation/reopening workflows, with controlled clock, PostgreSQL fault injection and an independent HTTP reader. This does not establish full PHASE 4 acceptance.

The existing requirements checklist passed 16/16 without marker changes. Issues [#164](https://github.com/quocthai912/Whistle-EPL/issues/164), [#165](https://github.com/quocthai912/Whistle-EPL/issues/165), [#166](https://github.com/quocthai912/Whistle-EPL/issues/166) and [#169](https://github.com/quocthai912/Whistle-EPL/issues/169) were initially fetched read-only and matched their approved Task definitions; their subsequently verified completion is recorded in the publication report. No `.specify/extensions.yml` exists, so implementation/convergence hooks are not registered. Existing Git/Docker/ESLint/Prettier ignore rules cover this setup; private packages do not require publishing ignores.

## Implemented behavior

| Task | Trace | Behavior and evidence |
| --- | --- | --- |
| T016 | FR-001/009–012/017–018/030–034; scoped SC-002/006–008 | Test-first lifecycle, inherited contributor exclusion, valid UC14 delegation denied for initial approval, current-access receipt recovery, expired duplicate protection, real lock-wait future equality and five intermediate failure stages. |
| T017 | FR-009–012/017–019/028–032 | Immutable whole Pending version; preparer withdrawal and independent reasoned return/rejection; copied successors retain contributors. Initial approval creates all Rounds/Matches/initial allocation revisions, selective descriptor snapshots, decision, initial case pointer, audit and receipt in one caller-owned transaction. No separate publish step. |
| T018 | FR-001/016/030–035 | Explicit strict decision routes/DTOs; server-issued content/basis digests; complete validation for current readers without preparation rights; exact out-of-Season item acknowledgements with reviewed Season dates/revision in protected history; direct nondelegable independent authority shared with capability projection. Published reads use current revisions and stable round/home Club code/ID ordering. |
| T021 | FR-002/012/034/038; scoped SC-008 | Actual empty/Draft/Pending/approved freeze facts; exact frozen structure and all three planning parameters; due activation and successor review; compatible later rules and independent reopening preserve the original freeze; each planning parameter change rejects. Full 20-Club/380-Match publication is atomic to an independent HTTP reader paused during the final transaction. Match alone does not introduce Results capability. |

Submission and approval resolve due rules before validation and again at commitment. The final pass checks the exact retained regulation, current authority, unresolved due basis and strictly future kickoff. Saved content digest excludes later approval-processing metadata, so snapshot/decision recording preserves reviewed content identity. Receipt intent uses immutable request data and the normalized acknowledgement digest; receipt replay precedes first-execution state/time/source predicates and still requires current access. Public Match facts are selected from schema-constrained descriptor snapshots and current allocation revisions.

Required audit and receipt faults occur after intermediate Match rows, allocation revisions, case pointer, approval audit and receipt completion respectively. Independent HTTP reads verify no publication and unchanged Pending revision/content/items/history after each failure; the same key succeeds after the fault is removed. The 380-Match case holds approval immediately before its final audit and proves a separate reader waits and then receives all 380 complete current allocations across four pages.

## Environment and fixtures

Windows; Node `24.14.0`, pnpm `10.33.2`, Prisma/client `7.10.1`, PostgreSQL `17.11` (Debian `17.11-1.pgdg12+2`) in existing `whistle-phase4-tests`, isolated target `127.0.0.1:55444/whistle_test_phase4_review_938a1690`. The existing isolation/reset/clock guards remain enabled. Docker and the existing test container were started because the database was initially unavailable; that setup failure is excluded from behavioral red/green evidence. Credentials remain in ignored local configuration and are not reproduced.

UC06 and BM1 preparation use real HTTP decisions with distinct synthetic staff. Test-only values are approved through those workflows: default 90/30/30 minutes and an alternate 120/0/15 basis. Both four-Club and 20-Club data are exercised. These datasets do not claim the full 600-profile acceptance baseline. Reopening uses a real prepare/submit/independent-approve path from an explicitly prepared isolated Closed state; complete season-closing readiness remains with its existing later owners.

## Verification

| Check | Result |
| --- | --- |
| Full PostgreSQL regression, final source | PASS — 48/48 suites, 323/323 tests, 743.165 seconds; exit 0, no OOM |
| Selected new PostgreSQL cases | PASS — 13 initial-approval cases and 6 Season-integration cases, included in the full run |
| Root lint/typecheck/build/Prisma/native/client/format gates | PASS — all final commands exit 0 |
| Root unit regression, final isolated rerun | PASS — 262/262 tests: backend 127/127 (15 suites), frontend 135/135 (20 files, 397.74 seconds); root command exit 0 |

The initial root unit attempt reported two timeout failures in the unchanged frontend Draft suite while CPU-intensive checks overlapped. Its Vitest process was stopped after those failures to release resources, and that attempt is not counted as a passing gate. The final root rerun passed every case, including both affected tests, with the original source and timeout values after PostgreSQL and build finished. The observed evidence supports resource contention as the cause of that failed attempt; no frontend or timeout change was made.

The [machine-readable record](t016-t018-t021-initial-approval.json) contains all seven tested source SHA-256 identities; all remained unchanged through the final PostgreSQL run.

Safe raw logs are retained under ignored `.verification/phase4-initial-approval/`. Entry environment: `.verification/phase4-review-remediation/environment.ps1`. The full PostgreSQL run uses the established `--max-old-space-size=2240`, `--expose-gc`, serial execution and heap reporting. No mutable database suites run concurrently.

```powershell
pnpm --filter @whistle-epl/backend test:integration --runTestsByPath tests/integration/phase-4-initial-approval.spec.ts tests/integration/phase-4-season-integration.spec.ts tests/integration/phase-4-drafts.spec.ts
pnpm --filter @whistle-epl/backend exec node --expose-gc node_modules/jest/bin/jest.js --config jest.integration.config.cjs --runInBand --logHeapUsage
pnpm lint
pnpm typecheck
pnpm build
pnpm db:validate
pnpm verify:native
pnpm format:check
pnpm test:unit
```

## Standards

Independent Standards review found zero hard violations and two judgement findings: duplicate fixture preparation and duplicate independent-approver predicates. Review-stage refactoring reuses `prepareInitialSchedule()` and `isIndependentInitialApprover()` respectively. Independent recheck confirmed zero remaining findings.

## Spec

Independent Spec review found three issues, all reproduced and remediated: due regulation crossing during validation (both submit and approve incorrectly returned 200), false self-conflicts after approval (24 false errors for 12 fixtures), and current Match ordering by random ID before home Club code. Real table-lock/clock regression now rejects both late-basis commands without publication; approved read-only validation returns zero errors; the literal four-Club expected ordering passes. Independent recheck confirmed zero remaining findings in the selected tasks.

## Scoped convergence

Checked the four selected tasks, applicable portions of 19 FRs (FR-001/002/009–012/016–019/028–035/038), all six US2 acceptance scenarios, six scoped SCs (SC-002/004/006/007/008/011), seven buildable Plan decisions and all five Constitution principles. Findings: missing 0, partial 0, contradicts 0, unrequested 0; all severity counts 0. No convergence tasks or empty phase header were appended. The task ledger is byte-for-byte unchanged during the final convergence pass, after the implementation-owned completion markers and evidence note are recorded.

**Converged within T016–T018/T021.** This is not a claim that the entire PHASE 4 specification is implemented. The existing 21 unselected tasks, publication and full-Phase acceptance retain their own obligations. No further implementation pass is needed for the selected task scope.

## Delivery boundary

Implementation publication was performed separately by the user and verified by this workflow. Issue synchronization is recorded in the linked publication report. The documentation synchronization was subsequently committed in [af3e97f](https://github.com/quocthai912/Whistle-EPL/commit/af3e97f764079095b4cee9e2b32da24dcfb73f6a). No hosted CI, deployment or PHASE acceptance is claimed. T019–T020 initial-review UI, UC14 and later cross-cutting/browser/load/recovery/acceptance tasks retain their existing owners and gates. Historical publication and approval records remain unchanged.
