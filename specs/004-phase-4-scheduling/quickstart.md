# PHASE 4 Validation Guide

**Status**: T001–T004 are published. See [setup publication](../../docs/verification/phase-4/t001-t002-publication.md) and [T003–T004 persistence publication](../../docs/verification/phase-4/t003-t004-publication.md). The latter verifies schema/migrations only, using temporary isolated schemas; the original publication did not include live source registration/writers; current local T005–T007 evidence is below and T008–T040 remain future work. Issues #151/#152 are verified CLOSED/COMPLETED with all seven criteria checked; the latest publication/tracker synchronization documents remain local until separately committed/pushed. See [Plan](plan.md), [verification](verification.md) and [contracts](contracts/execution.md).

**Local T003–T007 verification, 2026-11-30:** All five foundation tasks are locally complete: full PostgreSQL integration 44/44 suites and 286/286 tests; root unit tests 199/199; lint, typecheck, build and format PASS. See [foundation evidence](../../docs/verification/phase-4/t003-t007-foundation.md). Only T001–T004 are published; T005–T007 await review/publication, and T008–T040 remain unimplemented. No hosted CI success or Phase acceptance is claimed.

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

## Load and recovery entry points to implement

The current root `test:load` measures authentication, not scheduling. Plan a guarded `backend/scripts/prepare-phase4-scheduling.cjs` fixture and `tests/performance/phase-4-scheduling.js` load scenario; they do not exist yet. After implementation run the fixture only against its positively identified isolated target and run `k6 run tests/performance/phase-4-scheduling.js` with protected origin/fixture/CA configuration documented by that tool. Report each scheduling group independently under SC-010; preserve exact fixture/reset manifest and time windows.

Use existing `pnpm test:ops` and Linux reference backup/restore runbooks against designated isolated restore targets to verify scheduling identity/version/current pointers/audit restoration. Never run operational backup/restore blindly from this guide. Full-system/media/off-host recovery and human-usability inputs retain owning later gates.

## Completion

Reconcile all [FR/SC verification rows](verification.md), actual environment/results, regression, failures and independent review. Record defects and explicit Team Leader PHASE acceptance before any implementation-status change. Successful setup, fixtures or green documentation alone do not establish acceptance.
