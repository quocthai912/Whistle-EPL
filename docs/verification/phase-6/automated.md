# PHASE 6 automated verification · T059–T062

Local run on 25 December 2026 (+07). Baseline `312a31434e7388af01dbcd29eadc18eb36b8ba91` on `test/phase-6-integration-verification`, initially clean. Windows, Node 24.14.0, pnpm 10.33.2, Vitest 5.0.5, PostgreSQL 17.11 via Docker. The fixture database, browser database and media roots are separate. No operational migration or acceptance status change.

## Publication and Issue verification

On 2026-12-25 (+07), the live ref "refs/heads/test/phase-6-integration-verification" resolved to [4bbb64a1805275ef28aa67373936eda4608475e6](https://github.com/quocthai912/Whistle-EPL/commit/4bbb64a1805275ef28aa67373936eda4608475e6). The published application, migration and frontend test trees match the baseline. The only backend test tree difference is the workflow fixture listed below. The publication includes the original local evidence. This follow-up records tracker synchronization separately from implementation, hosted CI and Phase acceptance.

| Task | Commit | Criterion evidence |
| --- | --- | --- |
| [T059](https://github.com/quocthai912/Whistle-EPL/issues/364) | [a0e72b3](https://github.com/quocthai912/Whistle-EPL/commit/a0e72b3090f425369c08247e6603fa97115f9a96) | Six journeys, three viewports and N1–N4 are defined for Chrome and Edge. Chrome 360 passed navigation in 2/1/3/2 actions, feedback and the actual publication and UC19 workflow. Full matrix execution remains in T063. |
| [T060](https://github.com/quocthai912/Whistle-EPL/issues/365) | [204f401](https://github.com/quocthai912/Whistle-EPL/commit/204f40154ff8a1a8dec8479ffaf4a53feba87d46) | U01–U12 cover direct requests, sessions, logout, authority and media at three widths. After an isolated 502, the 360 px repeat passed on Chrome and Edge with 63 direct probes each. Full matrix execution remains in T063. |
| [T061](https://github.com/quocthai912/Whistle-EPL/issues/366) | [b10c7be](https://github.com/quocthai912/Whistle-EPL/commit/b10c7be332ed1e6f268da45c80b3e347ae410887) | The guarded k6 driver cycles 20 entries per VU across five groups with separate correctness, latency and interruption accounting. Offline inspection confirmed 20 VUs and 1 + 10 minutes. Profile mismatch, traversal and HTTP were rejected. Load measurements remain in T064–T065. |
| [T062](https://github.com/quocthai912/Whistle-EPL/issues/367) | [4bbb64a](https://github.com/quocthai912/Whistle-EPL/commit/4bbb64a1805275ef28aa67373936eda4608475e6) | Across local runs and retries, 102 backend unit, 51 frontend and 45 PostgreSQL tests passed, including oracle and race checks. The report retains timeouts and source identities. No failed write, repair or privacy assertion remained. |

At the T062 checkpoint, GitHub verified 62 CLOSED / 7 OPEN, including #364–#367 with 4/4 criteria checked. During the coordinated edit window, only the four acceptance marks changed in the descriptions. Final read-back confirmed CLOSED/COMPLETED, the `completed` label, removal of `ready-for-agent`, unchanged titles and assignees, all 26 expected native dependencies and one evidence comment each on [#364](https://github.com/quocthai912/Whistle-EPL/issues/364#issuecomment-8056871873), [#365](https://github.com/quocthai912/Whistle-EPL/issues/365#issuecomment-8056878124), [#366](https://github.com/quocthai912/Whistle-EPL/issues/366#issuecomment-8056882871), [#367](https://github.com/quocthai912/Whistle-EPL/issues/367#issuecomment-8056887396).

## Tested sources

Git objects at the baseline, reproducible with `git rev-parse 312a314:<path>`.

| Path | Object |
| --- | --- |
| backend/src | `8eae1c44368d3441084e9603df75e68eccbcfeb6` |
| frontend/src | `aaa957cb0042e4b30b238ac1ff07982833840117` |
| backend/tests | `065592f593d6043babcbd0abf368f0a2ec34922d` |
| frontend/tests | `a9c4f907a94b16bb2d39e272567de2aee6c70641` |
| backend/prisma/migrations | `e262b11a6caa1affd6c97a4cb59172bd68e58bdd` |
| backend/prisma/schema.prisma | `23d96a2756f8b1143119385d78f33f0e08e502fa` |

The public workflow option in `backend/tests/fixtures/phase-5-workflow.ts` was added during verification. Only the browser driver opts in. T062 exercises the existing PostgreSQL workflows and [independent expected results](../../../backend/tests/fixtures/phase-6-expected-results.ts). The published drivers match the eight blobs below. No software PASS follows from scripts being present.

Original driver identities at `4bbb64a` from `git hash-object` after formatting. The browser checks preceded the final Prettier pass.

| File | Git blob |
| --- | --- |
| `backend/tests/fixtures/phase-5-workflow.ts` | `32e32b4b5ce5e9e575d707ec61765ee6e8bbd5af` |
| `tests/e2e/phase-5-results.spec.ts` | `94462cbdcfd6254f9e99adbd98777c9557863a15` |
| `tests/e2e/phase-6-fixture.ts` | `668912f83cd7d332a55a2b4770abc9ad43db9b17` |
| `tests/e2e/phase-6-lookup.spec.ts` | `85f57c8f8e58b07386d46d05adb8d7ece2647067` |
| `tests/e2e/phase-6-security.spec.ts` | `f91195eed5949e9faaed9c98de5a9c05921c854e` |
| `tests/e2e/phase-6-viewports.ts` | `519c551510f21b58cb9303934e664f5091920120` |
| `tests/e2e/publish-and-correct.ts` | `c5c0b3200e5aee0dde15a1d20353df44fac627e9` |
| `tests/performance/phase-6-lookups.js` | `332c4549dff25a406fb499eae6d18f32797fc513` |

## Commands and retained outcomes

From the repository root, use the [isolated environment](../../../specs/006-phase-6-competition-lookup/quickstart.md). Set NODE_ENV=test. The integration target was a fresh `whistle_test_phase6_integration_t062`. Apply migrations only to that target and unset DATABASE_URL in the test process. Each integration case resets its own foundation. No pre-seeded CLI data is needed.

```sh
pnpm -C backend test:unit --verbose phase-6-
pnpm -C backend test:unit --runTestsByPath tests/unit/phase-6-fixtures.spec.ts -t 'replays the real CLI'
pnpm -C frontend test:unit --run --no-file-parallelism --reporter=verbose tests/phase-6
pnpm -C frontend test:unit --run --no-file-parallelism --reporter=verbose tests/phase-6-clubs.test.tsx tests/phase-6-dashboard.test.tsx
pnpm -C backend test:integration --verbose phase-6-
pnpm -C backend test:integration --runTestsByPath tests/integration/phase-6-players.integration.spec.ts
```

| Attempt | Sanitized output | Interpretation |
| --- | --- | --- |
| Backend unit | 10 suites passed, 101 passed, 1 skipped, 183.454 s | Separate opt-in CLI reset cycle excluded |
| Guarded CLI replay | 1 passed, 3 filtered out, 110.492 s | Repeated reset, refusal, interruption recovery and normalized facts passed. 102 distinct backend unit tests |
| Frontend initial | 6 files, 32 passed, 2 worker startup errors, 519.21 s | FAIL. Vitest timed out starting clubs and dashboard workers |
| Frontend retry | 2 files, 19 passed, 127.70 s | Both missing files passed. 51 distinct tests across 8 files |
| PostgreSQL initial | 20,000 ms timeout in player transfer and two basis race cases | Interrupted under concurrent build and test load. No pass inferred |
| PostgreSQL repeat | 15 passed, 1 failed of 16 suites. 44 passed, 1 failed of 45 tests, 957.875 s | Player and basis races passed. The seasonal player literal-predicate test exceeded 20,000 ms |
| PostgreSQL player file retry | 3 passed, 3 total, 186.145 s | Same test timeout, fixture and assertions. 45 distinct tests passed across the repeat and retry |
| Build | Both packages built, CommonJS PrismaClient / PrismaPg / pg construction PASS | No database connection in the construction check |

Only the second unit command uses PHASE6_CYCLE_TEST=true, the dedicated migrated functional target `whistle_test_phase6_functional_cycle58`, `.verification/phase-6/media-functional-cycle58` and the [acknowledged fixture reset](t055-t058.md). The integration retry had REQUIRE_PHASE6_INTEGRATION=true. The interrupted run and timeout failures are retained. No assertion failed on returned facts, writes, read repair or privacy. Host contention coincided with the timeouts. The reruns do not establish a single underlying cause.

Raw local outputs in ignored `.verification/phase-6/` include `62-unit.log`, `62-cycle.log`, `62-front.log`, `62-front-rerun.log`, `62-int.log`, `62-serial.log`, `62-player-rerun.log` and `59-build.log`. The PostgreSQL client warned about concurrent query calls on one client, deprecated for pg 9. No dependency change here.

## Verification scope

- US1–US4 cover explicit/default discovery, published and absent match identities, effective membership and alias boundaries, distinct counts, current image pointers, and pagination restarts.
- US5–US6 compare official rows, ranks, contributions, clean sheets and dashboard partitions against independent fixture facts. Readiness, legitimate zero and unavailable sources have separate assertions. Dashboard diagnostics in the repeat run recorded 768.03 ms HTTP total, 96.26 ms precheck, 650.24 ms source wall time and 0.18 ms aggregation. These are local observations only.
- Security and race tests cover nested public fields, identical signed/anonymous reads, no mutation, no read repair, and old-or-new outcomes with PostgreSQL barriers. The [verification design](../../../specs/006-phase-6-competition-lookup/verification.md) defines the expected cases.

## Browser and load implementation checks

Keep the [browser and load bindings](../../../specs/006-phase-6-competition-lookup/quickstart.md) separate. Run only the PHASE 6 specs with the post-reset browser profile. The public journey uses its MAIN season. The live publication case prepares an additional season with a published schedule, then exercises protected report submission, return, confirmation and UC19, observing public results before and after each decision. Injected transport responses test feedback only.

### Local driver checks

The initial build inherited NODE_ENV=test and included the React development runtime. Build the frontend with NODE_ENV=production before starting the isolated application and Playwright with NODE_ENV=test. Keep the browser reset acknowledgement, media path and database confined to the driver environment.

| Local check | Observed outcome |
| --- | --- |
| Initial E2E compile and lint | Sandbox Playwright declarations failed to resolve. A check during Prisma generation had incomplete generated types. ESLint reported five undefined references to k6 globals. Repeated with resolved dependencies after generation and declared the runtime globals in the script |
| Chrome iterations 1–4 | A match label used schedule names while the test expected registry names. Switched to the fixture Match ID. The initial attempt to edit a submitted registry snapshot was refused. The workflow now supplies the public facts at creation. Also saw timeouts on report UI and logout, and 503s on overlapping public reads |
| Chrome iterations 5–10 | One proxy startup failed before Playwright. Other runs reproduced public admission rejections, missing correction authority on a previously authenticated page, and a timeout waiting for network idle. A separate U01–U12 run passed but had ancillary 503s. The test waits for visible outcomes, establishes a new officer session after delegation and reopens the same Match through the public list. No application limit was changed |
| Chrome iteration 11 | Chrome 159.0.8154.113, 360×800. Journeys, injected states and real UC19 passed. N1–N4 took 2/1/3/2 actions and 1448/867/1424/1060 ms from the ready dashboard. The security case stopped at login. Driver instrumentation exposed the public admission ceiling during overlapping reads. The fixture also deliberately includes corrupt media for fallback checks |
| Chrome production bundle, 360×800 and live UC19 | 3 passed, 1 failed in 1.7 min. Journeys, feedback and UC19 passed. N1–N4 used 2/1/3/2 actions in 1056/719/1865/764 ms after dashboard readiness. U01–U12 encountered a 502 and displayed the retry state instead of the expected missing player. The cause of this 502 is unresolved |
| Production bundle, separate security repeat at 360×800 | Chrome 159.0.8154.113 passed in 29.2 s and Edge 159.0.4402.78 passed in 25.9 s. Each produced 63 direct request annotations and no observed public 5xx on the monitored page. Both retained the same denial assertions. The repeat does not establish full matrix stability |

Reproduce the two production bundle checks with separate browser fixture resets.

```sh
pnpm exec playwright test tests/e2e/phase-6- --project=chrome -g "360|UC19"
pnpm exec playwright test tests/e2e/phase-6- --project=chrome --project=edge -g "U01.*360" --workers=1
```

k6 1.6.1 inspected the historical manifest offline with 20 VUs, 11 minutes and five measured group thresholds. Wrong campaign, traversal and plaintext HTTP each exited 107. The first inspect without environment forwarding failed closed. Use `inspect --include-system-env-vars` with only the three campaign variables supplied to the isolated container. For campaigns retain the summary, stderr, exit status and a protected local time-series output with `--out json=...`. Keep TLS verification enabled. Missing summaries, interruptions, preflight failures and incomplete time windows cannot qualify. HTTP waiting is a driver observation. Backend source costs, browser timings and dashboard/media diagnostics remain separate.

After Prettier, `pnpm exec tsc -p tests/e2e/tsconfig.json` and `pnpm exec eslint` on the eight driver and fixture files exited 0. The final offline k6 inspections returned 0/107/107/107 for historical, profile mismatch, traversal and HTTP respectively. The backend emitted a pg deprecation warning for overlapping queries on one client. No runtime code was changed.

## PR #389 follow-up · 2026-12-25 (+07)

Review base `543b312d688244e0a05f941b5698857821cfb3a1`. The [updated driver](../../../tests/performance/phase-6-lookups.js) has blob `81f810b93e482505824189488e79eff1d38882b3`. The [Node regression tests](../../../tests/performance/phase-6-lookups.test.mjs) have blob `64d36079cd22fef64df520fd4eb61c9016a4ef20`.

Run `node --test tests/performance/phase-6-lookups.test.mjs`. Five of the original six cases failed before the fix. Standings already passed without a row ID. The explicit standings branch now checks season club identity and uniqueness before comparing numeric facts. All nine final cases passed under Node 24.14.0, including nested field rejection across all five groups and dashboard preflight. Prettier and ESLint passed. The checks use synthetic responses. Unexpected fields fail correctness and increment `public_shape_violations` without recording response values.

Offline k6 1.6.1 inspection with the historical manifest retained 20 VUs and 11 minutes. A separate temporary clock harness used two VUs, simulated reads, 1.1 s setup and a 1.5 s target including 0.2 s warm-up. The full scenario returned `complete=true` (exit 0). A 0.7 s executor configuration was refused (exit 104). A 1 s scenario returned false (exit 99). An intentional abort after 0.7 s returned false (exit 108) despite balanced counts and 1.842 s total runtime. All harness traffic was simulated with networking disabled.

For acceptance, require a zero process exit, passing thresholds, a complete window and no interruptions. The window marker requires a finished iteration at full scenario progress and elapsed time. Missing end evidence fails closed. A complete window alone does not certify correctness or successful process termination.

At that checkpoint T063–T069 remained open. See the [T063–T066 update](t063-t066-publication.md) for subsequent results. The reference-host campaigns and PHASE 10 human study remain open.
