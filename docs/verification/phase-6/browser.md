# PHASE 6 browser verification

[T063 / #368](https://github.com/quocthai912/Whistle-EPL/issues/368) · 2026-12-25 (+07) · [verification design](../../../specs/006-phase-6-competition-lookup/verification.md)

**20 distinct cases passed across three invocations.** The first run passed 17/20 in 8.9 min. This establishes coverage with intermittent failures still visible. It does not establish a clean continuous run or human acceptance.

## Reproduction

Clean starting revision `e512be2f0390db9cde5ffa17355d50da6817a212`, Windows 11 Pro 26200, Node 24.14.0, pnpm 10.33.2, PostgreSQL 17.11 (32 migrations), Caddy 2.11.7. Production `pnpm build` passed. Use [browser bindings](../../../specs/006-phase-6-competition-lookup/quickstart.md) with NODE_ENV=test for the driver and backend, trusted https://localhost:9463, dedicated `whistle_test_browser_p663` and `.verification/phase-6/media-browser-t063`. The backend and driver use separate processes. Global setup seeds the synthetic functional profile after each isolated reset. The live workflow adds its own season. Chrome and Edge channels used one worker, zero retries, no screenshots, traces or video.

```sh
pnpm exec playwright test tests/e2e/phase-6-lookup.spec.ts tests/e2e/phase-6-security.spec.ts --project=chrome --project=edge
pnpm exec playwright test tests/e2e/phase-6-security.spec.ts --project=chrome -g 'at (768|1366)'
pnpm exec playwright test tests/e2e/phase-6-lookup.spec.ts --project=edge -g 'six public journeys.*1366'
```

## Navigation from the ready MAIN overview

UTC intervals from the Playwright reports were 06:06:11–06:15:07 for the matrix, 06:15:49–06:17:02 for Chrome and 06:17:06–06:17:29 for Edge.

Each cell shows overview load / navigation in ms. Actions were 2 for historical H100, 1 for schedule via Enter, 3 for the club's registered players and 2 for the current 1–0 Official Result. All 24 successful observations met ≤3 actions and ≤30 s. PHASE 10 still requires five representative humans × four tasks at ≥80%.

| Browser | Viewport | N1 | N2 | N3 | N4 |
|---|---|---:|---:|---:|---:|
| Chrome 159.0.8154.113 | 360×800 | 2780/1191 | 1444/649 | 1194/1097 | 1409/688 |
| Chrome | 768×1024 | 2040/991 | 912/538 | 952/934 | 868/712 |
| Chrome | 1366×768 | 1820/1275 | 1739/561 | 1007/1112 | 899/684 |
| Edge 159.0.4402.78 | 360×800 | 3403/2286 | 1053/626 | 1579/1289 | 1176/762 |
| Edge | 768×1024 | 2120/1310 | 1765/814 | 1673/1221 | 992/731 |
| Edge repeat | 1366×768 | 2635/1346 | 1547/604 | 923/1067 | 961/951 |

## Observations and failures

- Six journeys per viewport covered season selection, schedule and result, clubs, player search and aliases, standings and statistics, and dashboard navigation. Vietnamese labels, keyboard activation, image alt presence, document width and focusable table scrolling with ArrowRight on overflow were checked at the driver's checkpoints. These checks do not assess the quality of every alt description.
- All six feedback cases passed on the first run. Transport injection exercised loading, failure, retry, changed basis with retained filter, unavailable statistics and refresh failure preserving the preview. Empty search and the unsupported news notice were visible. Actual publication and UC19 passed once per browser (1.3 and 1.8 min respectively).
- Each successful U01–U12 case recorded 63 direct request annotations and no monitored public page 5xx. Anonymous/signed checks covered 401/403, safe 404 equivalence, malformed requests, private fields, image decoding and equal public facts.
- Chrome 768 initially showed a generic retry alert instead of the permission denial within 5 s. Chrome 1366 received 502 instead of 200 during U11. Both passed unchanged in 25.2 and 27.5 s. Edge 1366 initially recorded N1 1152 ms, N2 569 ms and a failed N3 after 5887 ms waiting for the profile link. N4 was unreached. The repeat passed in 22.7 s including setup.
- Separate fixture preparation shared host resources. No root cause is inferred. Before the run a proxy mount failed, a Windows curl revocation check was unavailable and a premature probe returned 502. Corrected the mount and waited for trusted HTTPS 200. Playwright TLS verification stayed enabled. The backend emitted the existing pg concurrent-query deprecation warning.

Local evidence under ignored `.verification/phase-6/` includes `63-build.log`, `63-suite.log`, `63-report.json`, `63-chrome.json` and `63-edge.json`. No credentials or raw DOM are included here.
