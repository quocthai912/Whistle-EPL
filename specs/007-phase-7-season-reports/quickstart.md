# PHASE 7 validation guide

See [T004–T010 evidence](../../docs/verification/phase-7/t004-t010-publication.md) for the completed foundation checks. See the [US1 checks](../../docs/verification/phase-7/reports.md) and [T011–T023 publication](../../docs/verification/phase-7/t011-t023-publication.md) for the competition reports, and the [US2 checks](../../docs/verification/phase-7/ranking.md) and [T024–T036 publication](../../docs/verification/phase-7/t024-t036-publication.md) for ranking resolutions and UC19 rechecks. The commands below describe reproduction and later validation. Follow [contract](contracts/uc22.md), [model](data-model.md), [quality](../../context/quality.md) and the complete [fixture matrix](../../context/phase-7-readiness.md#10-edge-cases-and-expected-outcomes).

## Environment

Use an absolute, private, writable `REPORT_STAGING_ROOT` on a local
filesystem. Keep one root per PID namespace and one staging module per
backend process. Never share it across containers or hosts. Compose
provides a separate 80 MiB tmpfs. Local fallback uses the OS temporary
directory. Reserve room for two 32 MiB workbooks. The 120-second delivery
deadline starts after the final authorization check. An interrupted
download requires a new request.

At startup the application checks versioned report directories for
abandoned workbooks. It retries failed recovery before allowing an export.
If storage remains unavailable, export returns 503. Live or unverifiable
owners, unexpected contents and legacy directories without ownership
metadata are left alone. Inspect legacy files during maintenance with
all writers stopped. Never clear a shared temporary directory.

Use D097 versions from [Plan](plan.md), PostgreSQL 17 UTC, trusted loopback HTTPS, isolated database and media/temp roots. Provision test-only managers A and B, another season manager, administrator-only, public and revoked identities. Use synthetic data and deterministic clocks. Record seed, fixture digest and independent expected values. Never print secrets or bootstrap production. Use existing test guards with dedicated loopback whistle_test_phase7_integration and separate browser targets. Refuse unverified targets before any reset. Run from repository root.

```powershell
node --version
pnpm --version
pnpm install --frozen-lockfile
pnpm db:validate
pnpm db:generate
```

Only in a disposable, independently verified migration shell with its isolated DATABASE_URL run `pnpm db:migrate` and `pnpm db:status`. In a separate integration shell supply the guarded TEST_DATABASE_URL. The integration fixture helper builds and resets each scenario. For Playwright set trusted E2E_BASE_URL and isolated E2E_TEST_DATABASE_URL per tests/e2e/global-setup.ts, run matching HTTPS apps and select the PHASE7_BROWSER=1 mode. Use test-only secrets from protected environment.

For integration and browser runs set NODE_ENV=test. Use explicit loopback ports, no URL query or fragment and no operational connection. Use whistle_test_browser_phase7 for the dedicated browser target, isolated from integration and restore. Set E2E_RESET_ACK to RESET_ISOLATED_TEST_DATABASE only after checking the disposable target.

Before enabling `PHASE7_BROWSER=1`, use a clean shell or unset every variable prefixed with `PHASE6_`, including `PHASE6_TEST_DATABASE_URL` and `PHASE6_MEDIA_ROOT`. Playwright rejects mixed modes even when a variable has an empty value. T010 must reset first, seed the PHASE 7 fixture second and run its bootstrap smoke test in both browsers. Never rely on a fixture seeded before global setup.

```powershell
pnpm format:check
pnpm lint
pnpm typecheck
pnpm build
pnpm test:unit
pnpm --filter @whistle-epl/backend run test:integration --testPathPatterns=phase-7
pnpm test:e2e phase-7
```

Check discovery counts before claiming a pass. Run the existing full `pnpm test:integration` and upstream suites in their own guarded environments, including separate PHASE 6 jobs. Preserve D098 required CI. No test-only bypass in business flows.

## Scenarios and evidence

1. US1 · Select each season and type. Exercise no official results, 0–0, 2–0, transfer 2+3 vs 4, namesakes, different historical labels, missing U21, own goal only, alternative frozen points, >20 rows and literal formula-like names. Reopen downloads using an independent reader. Compare every field including notices, row counts and exact Vietnamese text to manual source totals. Check total BT = BB summed across teams.
2. US2 · At complete coverage test the fixed A/B/C example in §10, unresolved title and simultaneous Q/R stakes, rejected duplicate order, independent approval, unaffected and affected orders after UC19, reuse, disposition in both orders and split/merge. Read UC20, public standings and dashboard after each. Fault after one recheck and verify complete rollback.
3. US3 · Repeat readiness at 379/380, race creators at 380, race submit against withdrawal and closure, confirm as B, retain V1 through pending work, correct and reconfirm V2. Verify 1,2,2,4, R=0, all joint and absent awards, two holds cleared separately, nonempty ranking IDs, actual closure and reopening. Validate history with before/after references.
4. All · Exercise anonymous, expired, revoked, password-only, admin-only, other season, forged parent, delegated approval, preparer and editor attempts, CSRF, bad Origin and stale revision. Pause between preview, build and release to change basis, revoke access, cross Vietnam midnight and exhaust storage. Expect safe error and zero workbook bytes before release. Force audit failure, retry identical and altered commands and inspect receipts and protected logs.
5. For the original qualification workload, use the following protocol. The [T056 demo exception](../../context/quality.md#phase-7-lecturer-demo-exception-for-t056) applies only to the recorded local run. Follow the [T055 fixture, browser and k6 instructions](../../docs/verification/phase-7/performance.md#reproduction) to prepare and verify all three downloads. Run `k6 run tests/performance/phase-7-reports.js` with the documented output flags on D097 reference 4 vCPU, 8 GiB RAM, SSD with its isolated origin, credentials and prepared 20-club Q=4/R=3 fixture. Time fresh aggregation/preview plus generation through final byte for each form separately without human wait. Repeat in Chrome and Edge with real downloads. Retain raw segments and total. Every complete 380-match form must meet ≤5 s with correct contents. For HQ-01/03 use 20 concurrent users on one season and ten seasons/3,800 matches respectively, ≥95% within 2 s. HQ-02 requires ≥95% of valid updates within 2 s with immediate accurate statistics. Preserve unrelated-season data. Never average away a failure.

Apply [D105](../../context/quality.md#d105---result-write-performance-measurement-protocol). Use 20 concurrent authorized users, one minute warm-up and ten measured minutes. Gate initial confirmations and corrections separately at ≥95% within 2 seconds each. Include same-season contention and time request through committed response, including lock waits, rebuild, review and audit. Use fresh valid confirmation waves and full-season corrections. Exclude setup and resets from samples and record workload, gaps and resets. Report valid successes, conflicts and failures separately with latency distributions. Rejected attempts cannot count as fast updates. Apply the same warm-up and duration to HQ-01/03 and evaluate each lookup group independently.

Store sanitized evidence under docs/verification/phase-7/ with revision, environment and versions, commands, fixture identities, raw durations, bytes and comparisons, rollback observations, defects, reruns and reviewer. Distinguish simulated faults from actual workflows. Record pending later obligations separately. No automatic Phase acceptance.
