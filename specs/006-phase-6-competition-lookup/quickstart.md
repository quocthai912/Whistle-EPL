# PHASE 6 quickstart validation guide

**Status:** T003 functional preparation is available. See [setup evidence](../../docs/verification/phase-6/t001-t003-publication.md) for executed checks and [fixture instructions](../../docs/verification/phase-6/README.md). [Browser wiring (T019)](../../docs/verification/phase-6/t013-t019-publication.md) is available. [T058 fixture preparation and reset checks](../../docs/verification/phase-6/t055-t058.md) are published. Load qualification remains open.

## Prerequisites

Approved Specification, reviewed Plan, approved Tasks and linked Issues precede implementation. The [approved T002 designs](../../docs/verification/phase-6/ui-review.md) cover the reviewed screen family. Use approved Node/pnpm and locked dependencies, PostgreSQL and trusted isolated HTTPS backend/frontend, dedicated test databases/media roots, authorized test assets and declared D097 reference host for qualifying load. Read [verification](verification.md) for guards, manifests, exact thresholds and evidence format; use [REST](contracts/rest.md) rather than internal management APIs for public assertions.

From repository root, dependency/tool checks are existing commands:

```powershell
node --version
pnpm --version
pnpm install --frozen-lockfile
pnpm db:validate
pnpm db:generate
```

Use the established environment-specific test database migration/setup instructions only against the explicitly isolated target. Do not run operational startup seeding. Supply confidential connection/configuration values through the approved environment mechanism, not committed examples, command output or this document.

## Required PostgreSQL integration checks

The PostgreSQL job runs the original integration command on `whistle_test_ci`.
It then creates and migrates `whistle_test_phase6_integration_ci` in the same
ephemeral PostgreSQL service. Each step uses its own connection environment.
A failed lookup suite fails the required PostgreSQL job.

For local reproduction, use a migrated, disposable loopback PostgreSQL database
in UTC whose name starts with `whistle_test_phase6_integration`. Tests reset its
contents. Set only `TEST_DATABASE_URL` for the connection, leave `DATABASE_URL`
unset during testing and run from the repository root.

```powershell
$env:NODE_ENV = 'test'
$env:REQUIRE_PHASE6_INTEGRATION = 'true'
pnpm --filter @whistle-epl/backend test:integration --testPathPatterns=tests/integration/phase-6-
```

The required mode rejects an incorrect database name before suite execution.
Scope that flag to the dedicated run. The generic job intentionally skips
lookup fixtures on its separate target. See [PR #383 verification](../../docs/verification/phase-6/us2.md#pr-383-follow-up).

## Functional fixture and automated tests

Keep the manual smoke fixture and the opt-in reset test separate. For each first run, use an empty migrated database, an empty or new private media directory and an unused manifest path. Reuse the same database, media directory and manifest only while the database and files still match the recorded fingerprint.

| Driver | Example database | PHASE6_MEDIA_ROOT | Manifest under .verification/phase-6/ |
|---|---|---|---|
| Manual smoke | `whistle_test_phase6_functional_manual` | `.verification/phase-6/media-functional` | `functional.json` |
| Opt-in cycle | `whistle_test_phase6_functional_cycle` | `.verification/phase-6/media-functional-cycle` | `functional-cycle.json` (fixed by the test) |

Leave `PHASE6_CYCLE_TEST` unset for the manual commands below. For the [opt-in test](../../docs/verification/phase-6/t055-t058.md#fixture-preparation), switch both the database URL and media root to the cycle row before setting `PHASE6_CYCLE_TEST=true`. The cycle refuses a nonempty manual target because its ownership record belongs to a different manifest.

Set `NODE_ENV=test` in the fixture/test-driver process. Leave its `DATABASE_URL` unset or set to a distinct operational reference, preserving the existing isolation guard. Set `PHASE6_TEST_DATABASE_URL` and `PHASE6_MEDIA_ROOT` to dedicated test locations, plus `PHASE6_RESET_ACK=RESET_PHASE6_ISOLATED_FIXTURES` only when intentionally resetting that target. Use a dedicated `whistle_test_phase6_functional*` database and `.verification/phase-6/media-functional`. The reset acknowledgement does not override the fingerprint check.

```powershell
node backend/scripts/prepare-phase6-lookup.cjs --profile functional --reset --manifest .verification/phase-6/functional.json
pnpm --filter @whistle-epl/backend exec jest --runInBand --testPathPatterns=phase-6
pnpm --filter @whistle-epl/frontend exec vitest run --maxWorkers=1 --pool=threads phase-6
pnpm --filter @whistle-epl/backend exec jest --config jest.integration.config.cjs --runInBand --testPathPatterns=phase-6
```

Before the integration command, bind its separate TEST_DATABASE_URL as specified by the verification runtime table; suites prepare their own functional facts after reset. The manual fixture target is for separate smoke checks. Integration tests additionally use the existing isolated `TEST_DATABASE_URL`/guard/reset conventions with a target separate from browser/performance/restore tests. Expected outcome: safe anonymous reads; exact source/field/set/count/order/temporal/statistical oracles; no writes/repair; direct-access denials; stable full traversal and 409 changed-basis behavior; deterministic race assertions. A successful fixture command alone is not a real-UC workflow result.

The approved correction below changes the database fingerprint. To repeat the smoke test after that correction or any other write, start with a fresh empty migrated database (for example, `whistle_test_phase6_functional_manual2`), a new media root (`.verification/phase-6/media-functional-manual2`) and an unused manifest (`.verification/phase-6/functional-manual2.json`). Update `PHASE6_TEST_DATABASE_URL`, `PHASE6_MEDIA_ROOT` and the `--manifest` argument together. Point the isolated application at the new database and media root and use the new IDs. Leave the previous ownership record intact.

For manual contract smoke checks, take season/club/player/Match IDs from the manifest and call the documented public endpoints through trusted HTTPS. Traverse more than 20 players, retaining returned token. Perform the designated approved correction via its real internal UC, then retry a later page: expect BASIS_CHANGED, preserved filters and fresh page 1. Confirm no unofficial score, contact/evidence/report ID, provider URL or unqualified profile/image is exposed. Compare explicit empty/future/Closed seasons and missing targets; test A-club+B-name and transfer time boundaries from independent expectations.

## Real browser journeys

Keep the browser driver in NODE_ENV=test and bind the application process to the same isolated database/media root. Set existing `E2E_BASE_URL`, `E2E_TEST_DATABASE_URL`, `E2E_MEDIA_ROOT` and `E2E_RESET_ACK` according to the protected browser harness. Use a dedicated `whistle_test_browser*` target, trusted HTTPS, actual installed Chrome/Edge and no shared integration target. Set `E2E_RESET_ACK=RESET_ISOLATED_TEST_DATABASE` and `PHASE6_MEDIA_ROOT=.verification/phase-6/media-browser` (optional lowercase alphanumeric suffix after a hyphen). Resolve `E2E_MEDIA_ROOT` to the same directory. On Unix, use the same account for the fixture and media reader. Setup creates the media directory with mode `0700` and refuses an existing root with a different owner or group/other permissions before reset. Use a filesystem supporting hard links to the parent directory. Interrupted writes can leave a private `.lookup-*.tmp` file outside the media root. A retry uses a fresh staging file and never deletes unknown files. Use UTC for the dedicated PostgreSQL database. Leave `PHASE6_MANIFEST` unset and omit `PHASE6_TEST_DATABASE_URL` or bind it to the same browser target. Global setup verifies the media directory, resets the foundation, replaces only recognized fixture bytes and seeds fresh bindings in memory. Playwright discovers `phase-6-*.spec.ts`. The journey and security commands below apply once those suites exist.

```powershell
pnpm exec tsc -p tests/e2e/tsconfig.json
pnpm exec playwright test tests/e2e/phase-6-lookup.spec.ts tests/e2e/phase-6-security.spec.ts --project=chrome --project=edge
```

Use `browserLookup()` from `phase-6-fixture.ts` for the current run’s post-reset bindings. The tests explicitly iterate 360×800, 768×1024 and 1366×768. Validate six journeys, all feedback/capability states, keyboard/labels/overflow, anonymous/signed-in equality, real correction/publication effects and U01-U12. Four navigation tasks record <=30 seconds/<=3 actions; retain final five-human PHASE 10 gate as pending. Do not replace actual browsers with bundled Chromium or publish secret-bearing DOM captures.

## Full-season and historical load

Read the manifest again after preparation and require `complete: true` before consuming any bindings. After ownership checks, the CLI atomically replaces the readiness record with `complete: false` before clearing data. An interrupted reset may leave a partial media directory even if PostgreSQL rolls back. If ownership no longer matches, use a fresh isolated target, media root and manifest. Never edit the ownership signature to force a retry.

`preparationClock` describes the fixture process, including initial statistics. The legacy `clockMode` and `trustedNow` fields retain that meaning. `applicationClock.defaultSource` describes the normal backend PostgreSQL clock. The CLI cannot sample the separately served application (`observed: false`). Record its actual clock source and campaign interval at preflight. A test harness may inject a separate clock. The 20 requests select explicit seasons and fixed time ranges and do not assert a time-relative membership status or default season.

Use separate dedicated guarded performance target/media root. Prepare `--profile full` then `--profile historical` in separate identified campaigns; intentional reset acknowledgement is required. Each command writes a manifest used by the load runner. Set PHASE6_TEST_DATABASE_URL to the dedicated load target and bind the application process DATABASE_URL/media root to that target (driver DATABASE_URL stays distinct/unset). Set PHASE6_BASE_URL to its trusted isolated HTTPS origin. Keep NODE_ENV=test and the reset acknowledgement in the fixture driver. Bind a separate migrated `whistle_test_phase6_load*` database per profile and set `PHASE6_MEDIA_ROOT` to `.verification/phase-6/media-full` or `.verification/phase-6/media-historical` respectively. Fixture commands are available. Both [local campaigns](../../docs/verification/phase-6/t063-t066-publication.md) ran and failed. Repeat both on D097 for reference results. Use the [local demo checks](../../docs/verification/phase-6/local-demo.md) for the approved lecturer demo.

```powershell
node backend/scripts/prepare-phase6-lookup.cjs --profile full --reset --manifest .verification/phase-6/full.json
k6 run -e PHASE6_CAMPAIGN=hq01 -e PHASE6_MANIFEST=.verification/phase-6/full.json tests/performance/phase-6-lookups.js
node backend/scripts/prepare-phase6-lookup.cjs --profile historical --reset --manifest .verification/phase-6/historical.json
k6 run -e PHASE6_CAMPAIGN=hq03 -e PHASE6_MANIFEST=.verification/phase-6/historical.json tests/performance/phase-6-lookups.js
```

Validate each manifest against actual served season IDs before measuring and follow verification.md's fixed 20-entry request cycle; all measured failures/recovery requests stay in group denominators. Expected qualifying result is each named group's >=95% correct-and-<=2s measured requests, 20 total VUs, one-minute warm-up + ten measured minutes on the reference host. Historical data is >=10 seasons/3,800 fixtures with meaningful related data. Record dashboard/media and browser/source timing separately, actual versions/manifests/failures. Root `pnpm test:load` currently runs authentication.js and does not execute this Phase 6 campaign.

## Regression and review

Use the [T068 run index](../../docs/verification/phase-6/README.md) to identify the tested revision before comparing results. The commands above are reproduction instructions. T003 and T058 own manual and reset fixtures, T062 owns the functional suite runs, T063 and the demo retest own the browser attempts, and T064–T065 own the original k6 runs. The current driver includes recovery changes made after both failed campaigns. Replaying it produces a new observation. [T066](../../docs/verification/phase-6/media.md) records separate delivery and restore checks.

For [T067](../../docs/verification/phase-6/regression.md), start from locked dependencies. Use an isolated loopback PostgreSQL test database with an explicit port whose name matches `whistle_test_[a-z0-9_]+`, connected as an isolated test role with `CREATE DATABASE` privilege (required by the PHASE 5 schema and fixture-isolation suites). In a migration process bind DATABASE_URL to that disposable test database, run `pnpm db:migrate` and `pnpm db:status`, then remove DATABASE_URL. In the test process use NODE_ENV=test and TEST_DATABASE_URL for that database. Leave REQUIRE_PHASE6_INTEGRATION unset. Run `pnpm build` with `NODE_ENV=production` (in a fresh shell or as shown below) so Vite does not bundle the React development runtime, then restore `NODE_ENV=test` before running tests and Playwright. Run the dedicated lookup command above separately on its own migrated target.

```powershell
pnpm verify:native
pnpm lint
pnpm typecheck
pnpm format:check
$env:NODE_ENV = 'production'
pnpm build
$env:NODE_ENV = 'test'
pnpm test:unit
pnpm test:ops
pnpm test:integration
```

The optional `pnpm verify:commands` deliberately injects failures. Run it separately from all other work. See [T067](../../docs/verification/phase-6/regression.md) for the interrupted attempt and the diagnostic commands used for the PHASE 4 failures.

For prior workflows, start the built application against a separate migrated `whistle_test_browser_*` target. Use the trusted HTTPS harness above with a fresh private media root shared by the backend and E2E_MEDIA_ROOT. Leave PHASE6_MEDIA_ROOT unset for this run so global setup uses only the foundation fixture. Set E2E_RESET_ACK only after verifying isolation.

```powershell
pnpm exec playwright test auth.spec.ts phase-2-masters.spec.ts phase-3-registration.spec.ts phase-4-scheduling.spec.ts phase-5-results.spec.ts -g "same-session tabs|creating a club|T015:|real upstream BM1|US2/US3/US4" --project=chrome --project=edge
```

Keep connection strings, TLS keys, credentials, restore material and raw logs with the operator. Share sanitized counts, revisions, manifest digests and failures in the index. The [decision record](../../docs/verification/phase-6/acceptance.md) distinguishes demonstration scope from reference qualification and software acceptance.

**Subsequent package approval / Issue publication, 2026-12-17:** [Actual approval and verified Task Issue register](approval.md) record the Team Leader's later approval and 69 OPEN Issues with 249 native dependencies. Earlier draft/review-stage pending-approval statements retain their historical scope. No implementation, concrete UI-layout approval, executed software verification or acceptance is implied.
