# PHASE 6 local lecturer demo · 2026-12-25

The Team Leader approved the [HQ-01 and HQ-03 demo exception](../../../context/quality.md#phase-6-lecturer-demo-exception-for-hq-01-and-hq-03) and asked for the unexpected HTTP 400/503 errors to be fixed and retested. The demo checks below apply to valid local use with one to three viewers. On 2026-12-25 (+07) the Team Leader explicitly approved using this exception to complete T064 (#369) and T065 (#370) for the local lecturer demo. The original [HQ-01](hq01.md) and [HQ-03](hq03.md) failures remain recorded. No repeat 20-VU campaign, D097 host qualification, Phase acceptance or deployment is claimed.

## What changed

- A burst of public requests previously failed immediately once nine of ten pool slots were occupied. The [shared queue](../../../backend/src/platform/public-read-queue.ts) now admits public reads in arrival order outside transactions, with at most 20 pending and 10 seconds of admission wait. It preserves one connection for protected work. The existing separate media limit remains four active and 320 waiting. Real overload, maintenance and unavailable data still fail safely.
- All 46,457 measured HTTP 400s in the prior local campaigns occurred on requests requiring a continuation token. A controlled reproduction confirmed that [k6](../../../tests/performance/phase-6-lookups.js) sent later pages without a token after a prerequisite failure. It now makes one counted recovery request to the matching first page before a missing-token continuation. If recovery fails, that failure remains counted and the invalid continuation is not sent. Browser pagination already resets to page one without a token. Server validation is unchanged.

## Before and after

| Probe | Before | After |
|---|---|---|
| Two bursts, three viewers × seven public reads per burst | 18 HTTP 200, 24 HTTP 503 TRANSACTION_UNAVAILABLE | 42 HTTP 200 |
| k6 one-cycle recovery with five deliberate first-page failures | 9 HTTP 200, 6 HTTP 400, 5 HTTP 503, exit 99 | 20 HTTP 200, 0 HTTP 400, 5 injected HTTP 503, exit 0 |
| Admission and media unit suites | 1 failed, 15 passed under the updated burst assertion | 16 passed |
| PostgreSQL seasons, dashboard and media | Separate isolated test database | 12 passed across 3 suites, including a protected write during saturation |

For the burst, issue the MAIN season detail, players, clubs, schedule, matches, standings and dashboard together per viewer. The [fault probe](../../../tests/performance/phase-6-recovery.js) uses the full synthetic manifest and the same PHASE6 variables as HQ-01. Use a fresh isolated HTTPS proxy in front of the test backend. For each collection path, return 503 on its first GET with page=1 exactly once, then forward every request normally. Run `k6 run tests/performance/phase-6-recovery.js`. This is an intentional error test. All six later pages carried a token on the successful run.

## Functional browser checks

The [Playwright suite](../../../tests/e2e/phase-6-lookup.spec.ts) passed 8/8 with zero retries from 12:31:16 to 12:32:57 UTC. Chrome and Edge each ran the six primary journeys at 360×800, 768×1024 and 1366×768, then three simultaneous isolated contexts using one viewport each. Checks covered the dashboard, switching seasons, filters, literal search, page two and back, profiles, result detail, standings, statistics and rapid route changes.

The final run recorded 400 successful public responses (199 Chrome, 201 Edge) and zero unexpected HTTP errors. The fixture deliberately includes two damaged files. Only 503s on those exact season and asset paths were counted separately (36 across the run). The complete valid-media scenario below has no exclusions.

The initial monitored pass was 7/8. Edge at 768 did not display the result. Caddy logged two 502 dial timeouts on the Windows bridge during that case. With 2-second upstream keep-alive instead of disabled reuse in the temporary proxy, the same eight tests passed without changing assertions or timeouts. This observation does not establish a permanent Windows networking fix. Local reports are `demo-final.json` and `demo-reuse.json`.

## Full-season browser checks

The production frontend and rebuilt backend used synthetic EPL-TEST-2026 with 20 clubs, 600 players, 380 matches and 320 valid managed WebPs. From 12:26:50 to 12:27:53 UTC, isolated contexts at 1366×768 opened the overview, verified all 20 club links, browsed pages 1 and 2 of 30 player pages, searched for the manifest's first player and opened the matching profile. All 621 observed public responses were HTTP 200.

| Browser | Concurrent viewers | HTTP 200 | Distinct managed media URLs |
|---|---:|---:|---:|
| Chrome 159.0.8154.113 | 2 | 122 | 45 |
| Chrome | 3 | 186 | 45 |
| Edge 159.0.4402.78 | 2 | 126 | 46 |
| Edge | 3 | 187 | 45 |

The first two-viewer Chrome trial used a test proxy with keep-alive off forwarding to a Windows process through host.docker.internal. Seven image connections hit its 3 s dial timeout (115 HTTP 200 and 7 HTTP 502). We retained that failure and switched to the [demo routing](../../../ops/Caddyfile) on a private Docker network with a trusted loopback endpoint on port 9469. A startup probe returned 502 before readiness. Measurements began after HTTPS 200. The successful result applies to the Docker route. The alternate Windows bridge configuration was not repaired.

## Reproduction and scope

Local working tree based on `e512be2f0390db9cde5ffa17355d50da6817a212`, Windows 11 Pro, Docker Desktop, PostgreSQL 17.11, Node 24.14.0, pnpm 10.33.2, Caddy 2.11.7, k6 1.6.1. Use the [isolated target and reset instructions](../../../specs/006-phase-6-competition-lookup/quickstart.md). The browser, integration and full-season targets used distinct databases and private media roots. No schema or migration changed. The pg driver emitted its existing concurrent-query deprecation warning.

```sh
pnpm --filter @whistle-epl/backend build
pnpm --filter @whistle-epl/backend test:unit --runTestsByPath tests/unit/phase-6-public-execution.spec.ts tests/unit/phase-6-media-capacity.spec.ts
pnpm --filter @whistle-epl/backend test:integration --runTestsByPath tests/integration/phase-6-seasons.integration.spec.ts tests/integration/phase-6-media.integration.spec.ts tests/integration/phase-6-dashboard.integration.spec.ts
pnpm exec tsc -p tests/e2e/tsconfig.json
pnpm exec playwright test tests/e2e/phase-6-lookup.spec.ts --project=chrome --project=edge -g 'six public journeys|three local viewers'
```

Backend build, E2E TypeScript, ESLint and Prettier on the eight edited source/test files passed. Ignored evidence under `.verification/phase-6/` includes `demo-red.log`, `demo-green.log`, `demo-after.log`, `demo-int.log`, `demo-k6-red.log`, `demo-k6-final.log`, `demo-real.log`, `demo-docker.log` and `demo-final.json`.

Tested working files, SHA-256 before commit

| File | Digest |
|---|---|
| public-read-execution.ts | `40615e9c6f56104c2270610d24d498cd5950f143350e714c4a084395ed123444` |
| public-read-queue.ts | `10ed690a3af7db08fd7cf10416fd46ee5d43b975e762321925e6b2e936087b36` |
| public-media-read.service.ts | `299dac7aaa6f4204933d8a53c373512d9173f79f0c5ff5cb6345339986971492` |
| phase-6-public-execution.spec.ts | `4e366a49dff02606174a2a39cb74cc6df5026512a900f360f73e1b95acf1f50f` |
| phase-6-seasons.integration.spec.ts | `0880209f4fbd74f71dd5c86bbd5f2fea43c18b691de9bf12f1acd217277e3143` |
| phase-6-lookup.spec.ts | `e4bcb6da34bd0b5f4f8459411cd36297c1ec9961fe719cb493e07799ae4134fb` |
| phase-6-lookups.js | `339206da66eacc0fdac7015fe4569631d0046d66362e7c39e397154035bf6d5c` |
| phase-6-recovery.js | `56fdaf7e51771c2cc871678f7c32c67d0294d2647683a9c8be9a2c6e2c443648` |
