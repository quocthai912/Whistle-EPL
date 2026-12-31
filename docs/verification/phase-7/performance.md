# PHASE 7 · T055–T056 · Local lecturer demo

Measured 2027-01-01 (+07) on the working tree based on 9b21811. The user requested a practical local run with explicit limits. [T055 and T056](../../../specs/007-phase-7-season-reports/tasks.md) trace to [SC-001, SC-002 and SC-006](../../../specs/007-phase-7-season-reports/spec.md). No Phase acceptance or waiver of D097, D105 or HQ thresholds is implied.

## Environment and fixture

Windows, 8 logical processors, 12,742,979,584 bytes of RAM, SSD. Docker Desktop reported 8 CPUs and 8,329,527,296 bytes with other local services present. This differs from the [reference configuration and protocol](../../../specs/007-phase-7-season-reports/quickstart.md). Node 24.14.0, pnpm 10.33.2, PostgreSQL 17.11, 34 migrations, Caddy 2.11.7, k6 1.6.1, HTTPS localhost port 8555, isolated whistle_test_browser_phase7 on loopback port 5577. Local backend and built frontend, private test staging. No production data. Browser setup, database seeding, login and two-manager confirmation precede measurements.

Seed P7_0, 2024–25, 20 clubs, 600 players, Q=4, R=3, 38 rounds, 380 official matches. Plan SHA-256 a02922f7e014142f3367d4b342294363720cd173cb44fbd78a5da8e3250ed5e4. For zero-based club i, every home game is a win, 2–0 against higher indices and 1–0 otherwise. Thus 19 wins and 19 losses, 57 points, 38−i goals scored and 19+i conceded, 570 goals in total. Shirt 2 scores all goals for each team. All 20 keepers share 19 clean sheets. Database identifiers and credentials vary randomly. The check normalizes tied keeper order while checking serials and every recipient pair.

## HQ-04

Times in milliseconds. Each complete form must take ≤5000 including generation, integrity checks and final delivery. No averaging or percentile substitution. k6 measures fresh preview through the final response body with zero human wait. Browser totals include preview and dialog opening plus download confirmation through Playwright file completion. Workbook parsing and copying follow the timer.

| Run | Form | Preview | Dialog | Excluded wait | Delivery | Total | Timing |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| k6 first successful delivery | BM5.1 | 615 | 0 | 0 | 32826 | 33441 | FAIL |
| k6 first successful delivery | BM5.2 | 798 | 0 | 0 | 1618 | 2416 | PASS |
| k6 first successful delivery | BM5.3 | 1492 | 0 | 0 | 2692 | 4184 | PASS |
| k6 warm | BM5.1 | 596 | 0 | 0 | 1235 | 1831 | PASS |
| k6 warm | BM5.2 | 554 | 0 | 0 | 1384 | 1938 | PASS |
| k6 warm | BM5.3 | 1678 | 0 | 0 | 2077 | 3755 | PASS |
| Chrome A | BM5.1 | 1366 | 148 | 6 | 1918 | 3432 | PASS |
| Chrome A | BM5.2 | 3503 | 238 | 13 | 7018 | 10760 | FAIL |
| Chrome A | BM5.3 | 3833 | 121 | 6 | 5102 | 9055 | FAIL |
| Edge A | BM5.1 | 1403 | 117 | 7 | 1845 | 3365 | PASS |
| Edge A | BM5.2 | 1325 | 212 | 8 | 3852 | 5389 | FAIL |
| Edge A | BM5.3 | 3422 | 137 | 6 | 3768 | 7327 | FAIL |
| Chrome B | BM5.1 | 688 | 108 | 4 | 1481 | 2277 | PASS |
| Chrome B | BM5.2 | 1542 | 281 | 6 | 2661 | 4484 | PASS |
| Chrome B | BM5.3 | 2248 | 156 | 6 | 2293 | 4697 | PASS |
| Edge B | BM5.1 | 583 | 105 | 4 | 1750 | 2438 | PASS |
| Edge B | BM5.2 | 827 | 127 | 5 | 3928 | 4882 | PASS |
| Edge B | BM5.3 | 4526 | 144 | 7 | 3263 | 7933 | FAIL |

**Local HQ-04 failed.** Chrome 159.0.8154.113 and Edge 159.0.4402.78 used 1440×900. A ran with Playwright API diagnostics and other local work. B repeated without API diagnostics. Both reused the same confirmed V1 through a local Playwright config after the guarded setup, without another reset. Both used the timing spec, one worker, BM5.2 then BM5.3 then BM5.1. The early browser and build jobs overlapped some samples. These are shared-machine observations. Times rounded independently. All 12 browser downloads and all six successful k6 downloads reopened correctly. Both browsers matched the 20 displayed rows for each competition form and 570 goals for the summary. The only assertions failing in A and B were time limits. Edge BM5.3 exceeded 5 s twice. For a demo, allow time for this preview and export, especially on the first run. Do not assume a warm run guarantees compliance.
The independent OOXML reader reopened all three k6 bodies (7459, 7168 and 7585 bytes) and reconciled 24, 24 and 39 rows respectively. The first successful BM5.1 export exceeded the limit. The measurement does not isolate a cause.

## Reproduction

Follow the guarded browser setup in [quickstart](../../../specs/007-phase-7-season-reports/quickstart.md). Create a writable private staging directory before starting the API. Run only the timing spec in this mode. Use a private working directory for test artifacts. The optional k6 handoff writes an exclusive, temporary synthetic credential file in ignored .verification. Keep it local, never upload it, and remove it after the run. Use a fresh console output path for every run.

~~~powershell
$env:PHASE7_TIMING='1'
$env:PHASE7_K6='1'
pnpm exec playwright test phase-7-timing
$env:PHASE7_ISOLATED='ISOLATED_PHASE7_REPORTS'
$env:PHASE7_ORIGIN=$env:E2E_BASE_URL
$env:PHASE7_FIXTURE='.verification/phase-7-k6.json'
k6 run --console-output=.verification/hq04.log --out json=.verification/hq04.json tests/performance/phase-7-reports.js
python tests/e2e/phase-7-timing.py .verification/hq04.log
~~~

Both the k6 exit code and the Python check are required. Run the reader even on a timing failure. The local Docker run shared Caddy's network namespace for localhost and mounted the trusted test CA, script and manifest read-only. No TLS bypass.

## Regression and limits

The PHASE 5 and PHASE 6 workload controls initially passed 16/19. Three PHASE 6 cases failed because their mock pagination token violated the existing readBasis format. Correcting only the synthetic token restored 19/19. These are harness checks, not throughput samples.

HQ-02 confirmation and correction have no valid measured waves here. No reset, lock-wait, immediate-statistics or separate success/conflict/failure distributions can be claimed. HQ-03 has no ten-season or unrelated-season isolation measurement here. A D097 run still requires the PHASE 5 and PHASE 6 scripts, one minute of warm-up and ten measured minutes with 20 authorized users, separate same-season confirmation and full-season correction campaigns under D105, fresh valid waves, excluded setup and recorded resets, and independent 95% within 2 s gates for each write type and lookup group. T056 remains partial. T057 and Team Leader acceptance remain open.

### Three concurrent local viewers

One k6 iteration per viewer, no warm-up, same full season, first 20 items for each public list. All 15 requests returned 200, expected total counts and page lengths. Standings also matched all ranks, goals for and against. Other fields were not exhaustively reconciled in this probe. Only 9 of 15 were within 2 s. This small sample cannot establish HQ-01.

| List | Range in ms | Within 2 s |
| --- | ---: | ---: |
| Clubs | 2982–3067 | 0/3 |
| Players | 3277–3312 | 0/3 |
| Schedule | 905–933 | 3/3 |
| Results | 761–796 | 3/3 |
| Standings | 1363–1375 | 3/3 |

### Failures and local evidence

All paths below are relative to ignored .verification/t055/. No credentials belong in published evidence.

- Setup used migrate.log and status.log. The sandbox build failed writing dist (EPERM, build.log). A permitted pnpm build rerun passed including Prisma client verification. A PostgreSQL client deprecation warning appeared in api.log.
- Initial browser assertion exceeded 5 s waiting for submission (first.log). Setup waits were separated from the timed gate. Missing staging directory caused three 503 responses (initial/files.log, initial/k6.log) and a Chrome download timeout. Creating the configured private directory restored delivery. The first Edge run waited for a disabled successor button (browsers.log). An intermediate repeat was stopped. The corrected test selects only an enabled create action or confirmed V1. Refused exports now report HTTP status.
- raw/files.log contains both the initial refusals and the first complete k6 run. raw/metrics.json, k6.log and reopen.log cover that complete run. raw/warm.log, raw/warm.json, warm-k6.log and warm-reopen.log cover the second. k6-guard.log records refusal of missing isolation settings.
- Browser A timing records are in verified-timings.jsonl, workbooks in verified/. B uses final.log and final/. Local three-viewer probe uses demo.js, raw/demo.log and raw/demo.json. The script is local to the demonstration origin and synthetic season.
- Environment guards use red.log, green.log, red2.log and green2.log. Harness controls use regression-harness.log and controls.log. Static checks used lint-final.log and types-final.log after correcting a transient fixture syntax error.
