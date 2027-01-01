# PHASE 7 · T055–T056 · Local lecturer demo

The initial lookup and export runs used the working tree based on 9b21811 on 2027-01-01 (+07). The subsequent HQ-02 run used the same application code at 2706e31. The user requested a practical local run with explicit limits. [T055 and T056](../../../specs/007-phase-7-season-reports/tasks.md) trace to [SC-001, SC-002 and SC-006](../../../specs/007-phase-7-season-reports/spec.md). **T056 is complete for the local lecturer demo only** under the [approved exception](../../../context/quality.md#phase-7-lecturer-demo-exception-for-t056). Original timing failures and unverified reference workloads remain recorded below. The [T057 decision](acceptance.md) covers the local demo only.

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

## PR #460 retest on 2027-01-01 (+07)

For T056 only, the [lecturer demo exception](../../../context/quality.md#phase-7-lecturer-demo-exception-for-t056) accepts the recorded evidence despite timing failures, the different host and incomplete reference workloads. Full qualification retains all HQ-01–04 thresholds, the D097 host, the D105 protocol and PHASE 10 obligations. The separate T057 decision preserves these limits.

HQ-01 had only 9/15 timely responses in the earlier probe and was not repeated. HQ-03 remains unmeasured. HQ-02 and HQ-04 ran concurrently on separate databases on the same Windows host with other checks running. These samples cannot isolate a regression or establish reference capacity.

| HQ-04 total ms | BM5.1 | BM5.2 | BM5.3 | Within 5 s |
| --- | ---: | ---: | ---: | ---: |
| k6 first after preparation only | 10754 | 3134 | 5149 | 1/3 |
| k6 warm | 3201 | 4391 | 5150 | 2/3 |
| Chrome | 4337 | 6455 | 7384 | 1/3 |
| Edge | 5173 | 8137 | 12080 | 0/3 |

The retest used the same confirmed V1 for both browsers via a local config after k6. All 12 files reopened with 24, 24 and 39 rows by form. Both k6 runs exited 99 and both browser tests failed on time alone. A separate invalid-password control exited 99 with zero deliveries and three failed checks. Offline probes rejected a changed summary date, missing dates and duplicate bodies. Local evidence under ignored `.verification/pr460/` includes `prep3.log`, `raw/first.log`, `raw/warm.log`, `bad-k6.log`, `browser.log` and `hq/seed.json.csv`. The initial setup was retried after migrations finished and the Node client was configured to trust the test CA.

The [HQ-02 rerun](hq02-rerun.csv) includes two excluded warm-ups. All 48 measured decisions returned the expected version and reconciled. Neither group met 95% within 2 seconds.

| HQ-02 decision | 1 user | 2 users | 3 users | All within 2 s | p95 ms | Max ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Confirmation | 1/4 | 0/8 | 0/12 | 1/24 | 8378.55 | 9166.12 |
| Correction | 0/4 | 0/8 | 2/12 | 2/24 | 7531.55 | 9141.20 |

Both archived CSVs record hundredths of a millisecond. No elapsed value rounds to 2000.00. The reviewed driver retains unrounded times for future comparisons. Its revised column aliases were checked separately on all 760 matches after the run started. Run `node --test tests/performance/phase-7-evidence.test.mjs` to check both published CSVs.

## Sequential HQ-04 diagnostic on 2027-01-01 (+07)

Application revision `182902a`, same 380-match fixture and local Windows host. No concurrent HQ-02 campaign. A fresh API and a single confirmed V1 served three sequential k6 runs followed by Chrome and Edge, one browser at a time. Only the first BM5.1 export started with an empty workbook pool. The first setup attempt stopped before login because the test proxy lacked the frontend mount. The corrected setup confirmed V1 without an export.

All times below are milliseconds, rounded independently. Preview is client time. A temporary local Node probe measured the two server-side report and authorization checks, workbook generation including worker startup, the interval from generation to the final check (including opening and verifying the file), and server time after the final check through response finish. The client total also includes remaining request overhead and, for browsers, the dialog and download completion. It excludes human wait. Server finish alone does not measure client receipt.

| Run | Form | Preview | First check | Generate | File check interval | Final check | Server send | Client total |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| k6 first | BM5.1 | 476 | 494 | 2928 | 34 | 396 | 9 | 4355 |
| k6 first | BM5.2 | 543 | 818 | 50 | 25 | 521 | 3 | 1972 |
| k6 first | BM5.3 | 893 | 1164 | 48 | 25 | 863 | 2 | 3009 |
| k6 warm 1 | BM5.1 | 2150 | 770 | 102 | 29 | 630 | 4 | 3724 |
| k6 warm 1 | BM5.2 | 1192 | 785 | 69 | 27 | 905 | 2 | 3007 |
| k6 warm 1 | BM5.3 | 902 | 983 | 42 | 21 | 2664 | 2 | 4643 |
| k6 warm 2 | BM5.1 | 475 | 619 | 71 | 30 | 440 | 2 | 1651 |
| k6 warm 2 | BM5.2 | 665 | 802 | 112 | 39 | 597 | 1 | 2230 |
| k6 warm 2 | BM5.3 | 940 | 1180 | 68 | 28 | 997 | 2 | 3229 |
| Chrome | BM5.2 | 1538 | 671 | 51 | 22 | 700 | 1 | 3746 |
| Chrome | BM5.3 | 2061 | 708 | 35 | 22 | 728 | 2 | 4168 |
| Chrome | BM5.1 | 822 | 474 | 45 | 26 | 379 | 2 | 2397 |
| Edge | BM5.2 | 1341 | 896 | 50 | 24 | 484 | 2 | 3952 |
| Edge | BM5.3 | 3137 | 1912 | 70 | 38 | 1590 | 3 | 7776 |
| Edge | BM5.1 | 1075 | 617 | 64 | 30 | 446 | 1 | 3060 |

**HQ-04 still missed the per-form limit.** All 15 XLSX files reopened and reconciled. All nine k6 checks for complete reports and the three Chrome exports met 5000 ms. Edge BM5.3 was the only timing failure. Its preview and two report checks accounted for about 6.64 s of 7.78 s. Workbook generation took 70 ms on that request. The 2928 ms first generation includes worker startup, compared with 35–112 ms for subsequent generations. k6 measured 0.50–6.79 ms receiving export bodies. These measurements do not isolate individual SQL costs or establish the cause of earlier overruns. Both checks remain necessary to enforce the authorization and data consistency requirements.

No application changes were made for this diagnostic. The different workload prevents attributing the shorter times to a code change. The T056 exception and full qualification criteria remain unchanged. Local artifacts under ignored `.verification/forms460/` include `probe.cjs`, `profile.jsonl`, `raw/`, `browser.log` and the three offline check logs.

## Reproduction

Follow the guarded browser setup in [quickstart](../../../specs/007-phase-7-season-reports/quickstart.md). Create a writable private staging directory before starting the API. Run only the timing spec in this mode. Use a private working directory for test artifacts. The optional k6 handoff writes an exclusive, temporary synthetic credential file in ignored .verification. Keep it local, never upload it, and remove it after the run. Use a fresh console output path for every run.

~~~powershell
$env:PHASE7_TIMING='1'
$env:PHASE7_K6='1'
$env:NODE_EXTRA_CA_CERTS=$testCaPath # absolute path to the trusted test CA
pnpm exec playwright test phase-7-timing --project chrome
if ($LASTEXITCODE) { throw 'Preparation failed' }
$env:PHASE7_ISOLATED='ISOLATED_PHASE7_REPORTS'
$env:PHASE7_ORIGIN=$env:E2E_BASE_URL
$env:PHASE7_FIXTURE='.verification/phase-7-k6.json'
foreach ($run in 'first','warm') {
  $log=".verification/hq04-$run.log"
  if (Test-Path $log) { throw 'Use fresh artifact paths' }
  k6 run --console-output=$log --out json=".verification/hq04-$run.json" tests/performance/phase-7-reports.js
  $timing=$LASTEXITCODE
  python tests/e2e/phase-7-timing.py $log
  if ($LASTEXITCODE) { throw 'Missing or invalid workbook' }
  Write-Output "$run k6 exit $timing (nonzero means failure)"
}
Remove-Item -LiteralPath $env:PHASE7_FIXTURE
Remove-Item Env:PHASE7_K6
pnpm exec playwright test phase-7-timing
~~~

With both flags set, Chrome only prepares and confirms V1. It returns before any export. Start with a fresh API and fixture and run k6 first. Repeat on the same service for the warm sample. The final browser command runs normal guarded setup again, so use only a disposable environment. The historical browser samples above reused V1. On interruption remove the temporary handoff before another setup. Trust the test CA in the browser and k6 too. The Docker run shared Caddy's network namespace for localhost and mounted the trusted test CA, script and manifest read-only.

Keep both exit codes per run. A nonzero k6 exit remains a failure even when Python succeeds. If the shell stops on native errors, run the reader separately on the captured log. Require three successful deliveries, all checks, no HTTP errors and **every** total ≤5000 ms. Failed authentication records zero deliveries and three failed checks. Offline verification uses the date saved with each body, from the aggregation preview for BM5.1/2 and checked against the confirmed V1 ID and report date for BM5.3. For individual archived files use `python tests/e2e/phase-7-timing.py FORM FILE YYYY-MM-DD` with trusted metadata. Undated logs cannot be replayed automatically.

## Regression and limits

The PHASE 5 and PHASE 6 workload controls initially passed 16/19. Three PHASE 6 cases failed because their mock pagination token violated the existing readBasis format. Correcting only the synthetic token restored 19/19. These are harness checks, not throughput samples.

HQ-03 has no ten-season or unrelated-season isolation measurement here. A D097 run still requires the PHASE 5 and PHASE 6 scripts, one minute of warm-up and ten measured minutes with 20 authorized users, separate same-season confirmation and full-season correction campaigns under D105, fresh valid waves, excluded setup and recorded resets, and independent 95% within 2 s gates for each write type and lookup group. The separate T057 decision preserves these limits.

### HQ-02 local confirmation and correction measurements

**Both groups missed the original 95% within 2 seconds target.** Initial confirmations reached 10/24 (41.7%) and correction approvals reached 12/24 (50%). All 48 measured writes returned HTTP 200 with the expected version. None conflicted or failed. Timings below are milliseconds, with nearest-rank p95. The small samples describe this machine only.

| Decision | Concurrent users | Successful | Conflicts | Other failures | Within 2 s | Median | p95 | Maximum |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Initial confirmation | 1 | 4 | 0 | 0 | 3/4 | 1085.3 | 2909.5 | 2909.5 |
| Initial confirmation | 2 | 8 | 0 | 0 | 3/8 | 2065.7 | 4385.9 | 4385.9 |
| Initial confirmation | 3 | 12 | 0 | 0 | 4/12 | 2679.4 | 7795.2 | 7795.2 |
| Initial confirmation | All | 24 | 0 | 0 | 10/24 | 2267.4 | 5233.6 | 7795.2 |
| Correction approval | 1 | 4 | 0 | 0 | 4/4 | 1214.2 | 1375.2 | 1375.2 |
| Correction approval | 2 | 8 | 0 | 0 | 4/8 | 1940.0 | 3297.5 | 3297.5 |
| Correction approval | 3 | 12 | 0 | 0 | 4/12 | 2371.6 | 3888.1 | 3888.1 |
| Correction approval | All | 24 | 0 | 0 | 12/24 | 1940.0 | 3790.5 | 3888.1 |

The follow-up ran on 2027-01-01 (+07) at [2706e31](https://github.com/quocthai912/Whistle-EPL/commit/2706e31538d266aae0dfc4cb4de671f351b0ea61) on the Windows host above, with a separate PostgreSQL 17.11 database on loopback port 5582 and trusted Caddy HTTPS on 8582. A local Node driver adapted the PHASE 5 fixture and decision workflow. It used the unchanged backend and two synthetic seasons of 20 clubs, 600 players and 380 matches each. Each match had two goalkeepers and no cards. Initial confirmations added fresh 0–0 results to 80 official matches. Corrections started with all 380 official at 0–0, changed distinct matches to 1–0 and credited the home keeper at minute 25. Preparation and approval used separate accounts.

Each group began with one excluded write (1,563.99 ms confirmation and 1,604.62 ms correction). Twelve measured waves followed in the order 1, 2, 3, 3, 2, 1 repeated twice. Each wave sent the specified number of decisions concurrently on distinct matches in one season. Timing covered the HTTPS decision request through the full committed response including any lock waits. Login, preparing and submitting proposals, checks between waves and browser rendering were outside the timer. There were no resets between waves. Lock waits were not measured separately.

After every wave, the driver checked the official version set, match scores, club records, points, goals for and against, individual goals and clean sheets against independent calculations. Both warm-ups also reconciled. The first season ended with 105 official draws. The second retained 380 official results and reached 25 goals. This validates the tested updates, with a sparse event profile and no 20-user D105 claim.

The [original sanitized CSV](hq02.csv) contains all 50 requests checked against the original local wave log `.verification/hq02demo/events.jsonl`. Exclude wave 0 in each group, count acknowledged and verified responses within 2000 ms, and take the value at sorted rank ceil(0.95 × N) for p95. Raw logs and credential files stay private.

#### Repeating the small HQ-02 workload

The [demo driver](../../../backend/scripts/phase7-hq02-demo.cjs) packages the local workload using the guarded PHASE 5 fixture builder. Use a new, isolated PostgreSQL database at `127.0.0.1:5582/whistle_test_phase5_results`. Build the project, provision a trusted HTTPS proxy at `https://localhost:8582` to the test API on port 30582 for /api, and set TEST_DATABASE_URL privately to that database. In both shells from the repository root use the same new private directory under ignored .verification and the following settings.

~~~powershell
$d="$PWD/.verification/hq02-repeat"
New-Item -ItemType Directory "$d/media","$d/stage" -Force | Out-Null
$env:NODE_ENV='test'
$env:MEDIA_STORAGE_PROFILE='local'
$env:MEDIA_ROOT="$d/media"
$env:REPORT_STAGING_ROOT="$d/stage"
$env:AUTH_ORIGIN='https://localhost:8582'
$env:PORT='30582'
~~~

Only in the isolated API shell set `$env:DATABASE_URL=$env:TEST_DATABASE_URL`, run `pnpm db:migrate` and then `node backend/dist/main.js`. In the driver shell leave DATABASE_URL unset and supply the trusted CA path.

~~~powershell
$env:NODE_EXTRA_CA_CERTS=$testCaPath
$env:PHASE5_RESET_ACK='RESET_ISOLATED_PHASE5_RESULTS'
$env:PHASE5_CAMPAIGN='confirmation'
$env:PHASE5_FIXTURE="$d/seed.json"
node backend/scripts/phase7-hq02-demo.cjs
~~~

A zero exit indicates successful decisions and reconciliation. Evaluate latency separately from `seed.json.csv` using the rules above. Discard partial runs. Remove the private `.measured` and `.warmup` credential files and dispose of the isolated services after testing. The two fixture namespaces represent different operations here. This driver never writes a D105 campaign manifest.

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
