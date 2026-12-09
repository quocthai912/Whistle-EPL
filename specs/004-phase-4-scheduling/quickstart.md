# PHASE 4 Validation Guide

**T039–T040 publication verified, 2026-12-09:** PR #207 is merged at `d1616b10b7a737057ea5c00b15b46d831eb682ff` on live `refs/heads/development`. Final implementation `20dbb49` and CI checkout `698ca4a` have the same complete tree. Hosted Ubuntu/Windows quality/build/root units (135 backend + 246 frontend each) and full PostgreSQL integration (54 suites / 398 tests) PASS. All 40 Tasks are published and all 40 Task Issues are closed; #187/#188 were freshly read back CLOSED/COMPLETED, 2/2 criteria checked each, `completed` present, `ready-for-agent` absent and one pinned evidence comment each. Final-tree Chrome/Edge E2E PASS 6/6; independent Standards/Spec review has 0 blocking production findings. See [publication, criteria and pre-main review](../../docs/verification/phase-4/t039-t040-publication.md). Earlier local failures and historical milestones below are preserved. The Team Leader explicitly approved PHASE 4 acceptance on 2026-12-09 in this chat (“Chính thức phê duyệt nghiệm thu PHASE 4 theo phạm vi trên”), retaining the recorded waiver and operational/later-Phase inputs. PHASE 4 is `COMPLETED` for that accepted scope; its 8/8 Progress Checklist items are checked. These new synchronization edits are local on `end/phase-4/finish` until committed/pushed.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:5774f877eaf41f30d31514176eda167139771dd5739ed0b80c0606da1feb4183 -->

**T027–T028 publication, 2026-12-06:** Verified at [cba884f](https://github.com/quocthai912/Whistle-EPL/commit/cba884fef70856fefcb5c77c6b4cb95ede0afe9f) on `refs/heads/feat/phase-4-match-postponement`; all 6 published blobs and 6 tested-source SHA-256 identities match the live tree. T001–T028 are implemented and published (28/40); T029–T040 remain open. See [publication and scope](../../docs/verification/phase-4/t027-t028-publication.md). Issues #175/#176 were verified CLOSED/COMPLETED, with 2/2 checked criteria, correct labels and one evidence comment each. The existing commands and full-integration/E2E/operational gates remain unchanged. The documentation synchronization was committed in `3e29604`. Its push status is unverified.

<!-- /coderabbit-ai-generated:v1 -->

**T025–T026 publication, 2026-12-05:** Verified at [24bca9d](https://github.com/quocthai912/Whistle-EPL/commit/24bca9d8fe7462b9df9f589068fd16fc5396a602) on `refs/heads/feat/phase-4-schedule-adjustments-ui`; all 25 published blobs, 18 tested-source identities and seven configurations match the live tree. T001–T026 are implemented and published (26/40); T027–T040 remain open. See [publication and scope](../../docs/verification/phase-4/t025-t026-publication.md). Issues #173/#174 were verified CLOSED/COMPLETED, with 2/2 checked criteria, correct labels and one evidence comment each. The existing commands and fixture/operational gates remain unchanged; these new synchronization edits are local.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:fc17b7f0a3f44c8ee01a48560c29e787d34b81a8246b42f968f99c4313514bf3 -->

**T022–T024 publication, 2026-12-04:** [Verified publication](../../docs/verification/phase-4/t022-t024-publication.md) pins `533e49d6d1364d19be42ae0d7bd208460beea756` and the live feature ref, preserving original verification and its timing limitation. Issues #170–#172 were verified CLOSED/COMPLETED with 3/3 checked criteria, correct labels and one evidence comment each. The documentation synchronization was committed in `ffcca51`. PHASE acceptance is separate.

<!-- /coderabbit-ai-generated:v1 -->

**T019–T020 publication, 2026-12-04:** Implementation verified at [e26ed89](https://github.com/quocthai912/Whistle-EPL/commit/e26ed89b2bd2cc152ac7974b8f3c6bc629c24556) on `refs/heads/feat/phase-4-initial-approval-ui`. All 18 published blobs and 12 tested-source identities match the live tree. T001–T021 are implemented and published (21/40); T022–T040 remain open. See [publication and criteria evidence](../../docs/verification/phase-4/t019-t020-publication.md). Issues #167/#168 were read back CLOSED/COMPLETED, with 2/2 criteria checked, `completed` present, `ready-for-agent` absent and one verified evidence comment per Issue. PHASE 4 remains `IN_PROGRESS`; no acceptance checkbox is advanced. These documentation synchronization edits are local until separately committed/pushed.

**T016–T018 and T021 publication, 2026-12-03:** Implementation verified published at [bcb5bc6](https://github.com/quocthai912/Whistle-EPL/commit/bcb5bc63c35b46f4def7cb3c17a28c55b204fdb3) on `refs/heads/feat/phase-4-initial-approval`. All 13 published blobs and seven tested-source SHA-256 identities match the live tree. Nineteen of 40 tasks are implemented and published; T019–T020/T022–T040 remain outstanding. Verification: 323/323 PostgreSQL cases (48 suites), 262/262 root units and all quality gates PASS. Independent Standards/Spec rechecks and scoped convergence have zero remaining findings. Issues #164–#166 and #169 were read back CLOSED/COMPLETED with all 5/5 criteria checked, `completed` present, `ready-for-agent` absent and one verified evidence comment per Issue; see [publication and criterion evidence](../../docs/verification/phase-4/t016-t018-t021-publication.md). PHASE 4 stays `IN_PROGRESS`; no Phase acceptance checklist is advanced. The documentation synchronization was subsequently committed in [af3e97f](https://github.com/quocthai912/Whistle-EPL/commit/af3e97f764079095b4cee9e2b32da24dcfb73f6a).

**Follow-up review, 2026-12-03:** Five review findings are addressed in local changes; see [remediation and scoped verification](../../docs/verification/phase-4/initial-approval-review-remediation.md). The publication/test results above describe the earlier published milestone. PHASE 4 remains `IN_PROGRESS`.

**Historical T013–T015 publication, 2026-12-03:** Implementation verified published at [d003cdc](https://github.com/quocthai912/Whistle-EPL/commit/d003cdcb3f48cb95c2b81b46be996df6a61eacfb) on `refs/heads/feat/phase-4-scheduling-draft-ui`. All 23 published blobs and 16 tested source SHA-256 identities match the live tree. T001–T015 (15/40) are published; T016–T040 remain open. Verification: 259/259 root units, 9/9 focused Draft PostgreSQL cases, 8/8 Chrome/Edge viewport configurations and lint/typecheck/build/format PASS. Browser HTTP is simulated; full-backend E2E remains a later gate. Independent Standards/Spec review and scoped convergence have zero remaining findings. Issues #161–#163 were read back CLOSED/COMPLETED with all 6/6 criteria checked, `completed` present, `ready-for-agent` absent and one verified evidence comment per Issue; see [publication evidence](../../docs/verification/phase-4/t013-t015-publication.md). PHASE 4 stays `IN_PROGRESS`; no Phase acceptance checklist is advanced. These synchronization edits remain local until separately committed/pushed.

**Historical T008–T012 milestone, 2026-12-02:** T001–T012 (12/40) are published. T008–T012 publication is verified at [556e5b2](https://github.com/quocthai912/Whistle-EPL/commit/556e5b28bb87c7a208b55daffdc6d9f648c30f69) on `refs/heads/feat/phase-4-scheduling-drafts`; see [publication evidence](../../docs/verification/phase-4/t008-t012-publication.md). Final local regression passed 46/46 PostgreSQL suites / 303 tests and 238/238 root units, with all quality gates PASS. Issues #156–#160 were read back CLOSED/COMPLETED with 6/6 criteria checked, `completed` and no `ready-for-agent`, and one verified evidence comment each. T013–T040 and PHASE 4 acceptance remain outstanding; PHASE 4 is `IN_PROGRESS`. Earlier publication/test records below retain their historical meaning; new synchronization edits remain local.

**Published T003–T007 verification, 2026-11-30:** Full PostgreSQL integration 44/44 suites, 286/286 tests; unit regression 199/199 and lint/typecheck/build/format PASS. See [foundation evidence](../../docs/verification/phase-4/t003-t007-foundation.md). No hosted success is claimed.

**Historical PR #192 remediation, 2026-12-01:** All eight foundation findings have passing local evidence: 45/45 integration suites, 295/295 tests, unit tests 199/199 and all source quality checks PASS. The additive correction preserves all 18 published migrations. See [remediation evidence](../../docs/verification/phase-4/pr-192-remediation.md). At that milestone, these fixes were uncommitted/unpublished, with no review-thread or Issue changes and no Phase acceptance.

## Prerequisites and isolated setup

1. Verify accepted PHASE 1-3 ancestry/contracts and record the actual execution revision; resolve any material drift before implementation. Use existing locked Node/pnpm/browser/reference stack versions.
2. Select dedicated guarded integration/browser/restore databases and media/backup roots. Follow the [accepted PHASE 3 guide](../003-phase-3-player-registration/quickstart.md) and existing isolated-target guards; never migrate/reset a production or ambiguous target. Keep credentials only in protected environment/configuration, not evidence.
3. Prepare D090/D097 EPL-TEST-2026 configuration, authorized assets, 20 approved BM1 applications and distinct preparer/approver/delegated/restricted accounts. Use isolated controlled clock before first test kickoff and explicit reset; operational values do not default from fixtures.
4. Apply approved scheduling migrations and actual source adapters before exposing writers. No report/result stub tables. Register PHASE 4 integration/unit/browser suites with existing runners: current Playwright testMatch must be extended to include `phase-4-*.spec.ts` before focused/browser execution can prove coverage.

## Existing repository commands

Run from repository root with protected isolated environment configured, after implementation:

```powershell
pnpm install --frozen-lockfile
pnpm db:validate
pnpm db:generate
pnpm db:migrate
pnpm db:status
pnpm verify:native
pnpm verify:client
pnpm lint
pnpm typecheck
pnpm format:check
pnpm build
pnpm test:unit
pnpm test:integration
pnpm verify:commands
pnpm test:e2e
```

Migration commands require positively identified isolated targets. Browser execution requires existing E2E_BASE_URL trusted loopback HTTPS, dedicated E2E_TEST_DATABASE_URL, reset acknowledgement and matching isolated media root under the established guard. Use actual installed Chrome/Edge channels, not just bundled Chromium. Keep credential-bearing DOM/trace capture disabled as in current Playwright configuration.

## Reproducible workflow walkthrough

1. Real upstream flow: approve season rules and participating applications with separate people. Generate every even count; reject odd/duplicate/unapproved input. N=20 must produce exact 38/380 structure, reversed legs and repeatability.
2. Save incomplete/conflicting allocations, reload preserved values and inspect all fixture findings. Complete valid allocations, regenerate after confirmation and demonstrate cleared manual values/read-only predecessor/failure preservation.
3. Submit whole schedule, test withdrawal/return/rejection/successor and self/delegated initial rejection. Independently approve, observing complete publication/Match creation/freeze with an independent reader; inject failure and prove zero partial rows.
4. Propose two-match swap while old schedule stays public; approve the complete set. Race same-Match and cross-season shared-resource proposals; verify stale/conflicting requests apply nothing.
5. Exercise new kickoff equal/earlier than trusted now, crossing during approval waits, outside-Season warning review and unchanged overdue venue-only current positive evidence.
6. Approve postponement, show historical time/new schedule undetermined, reuse released capacity and reject invalid return. Return with future complete available venue. Verify discontinued continuous venue versus post-release same UUID and resumption behavior.
7. Change approved BM1 ground through D100; old fixture must not move automatically. Exercise actual freeze facts and rule activation before/after schedule approval, Match-only absent Results, introduced partial/missing/failed source and unchanged upstream operations.
8. Exercise at least ten unauthorized cases, CSRF/origin/session/delegation revocation races, every editor, public/private projections, exact receipt replay including state/time advance and lost response, changed-key intent failure, complete audit/rollback.
9. Use Chrome/Edge across three scoped viewports and another device timezone; test full 380-item feedback, dirty switching/pages, Loading/Empty/Error/no-access, confirmation/cancel, keyboard focus, stable pagination and same-intent recovery.

## Scheduling load and recovery entry points

The root `test:load` measures authentication. Scheduling uses the implemented guarded `backend/scripts/prepare-phase4-scheduling.cjs` fixture and `tests/performance/phase-4-scheduling.js` load scenario. Run the fixture only against its positively identified isolated target and run `k6 run tests/performance/phase-4-scheduling.js` with protected origin/fixture/CA configuration documented by that tool. Report each scheduling group independently under SC-010; preserve exact fixture/reset manifest and time windows.

Use existing `pnpm test:ops` and Linux reference backup/restore runbooks against designated isolated restore targets to verify scheduling identity/version/current pointers/audit restoration. Never run operational backup/restore blindly from this guide. Full-system/media/off-host recovery and human-usability inputs retain owning later gates.

## Completion

Reconcile all [FR/SC verification rows](verification.md), actual environment/results, regression, failures and independent review. Record defects and explicit Team Leader PHASE acceptance before any implementation-status change. Successful setup, fixtures or green documentation alone do not establish acceptance.
