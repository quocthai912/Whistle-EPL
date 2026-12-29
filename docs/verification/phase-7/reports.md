# PHASE 7 · US1 competition reports

[Published at e6f3862](t011-t023-publication.md) on 2026-12-29. Local review on 2026-12-28–29 by Codex used the working tree based on
`ee89a9dcb7857bd6fd8c2676348bd45e7e70fd86`. Scope covers T011–T023.
See [UC22](../../../specs/007-phase-7-season-reports/contracts/uc22.md),
[quickstart](../../../specs/007-phase-7-season-reports/quickstart.md)
and [UI decisions](ui-review.md). Phase acceptance remains open.

## Environment and reproduction

Windows, Node 24.14.0, pnpm 10.33.2, PostgreSQL 17.11 UTC, local HTTPS
on localhost:8473. The browser runner used the public Caddy root via
`NODE_EXTRA_CA_CERTS` with TLS verification enabled. Use Python 3.10+
as `python` for the independent standard-library OOXML reader.
Use the quickstart guards and separate migrated loopback targets
`whistle_test_phase7_integration` and `whistle_test_browser_phase7`.
Supply only the selected test connection to each runner. The browser
setup resets the isolated target and seeds synthetic accounts on each run.

Equivalent scoped commands from the repository root, each in its own
test environment per quickstart:

```sh
pnpm format:check
pnpm lint
pnpm typecheck
pnpm build
pnpm --filter @whistle-epl/backend test:unit --runTestsByPath tests/unit/phase-7-reports.spec.ts tests/unit/phase-5-standings.spec.ts tests/unit/phase-7-target.spec.ts
pnpm --filter @whistle-epl/backend test:integration --runTestsByPath tests/integration/phase-7-export.spec.ts tests/integration/phase-7-season.spec.ts tests/integration/phase-7-authority.spec.ts
pnpm --filter @whistle-epl/frontend test:unit --run --pool=threads --maxWorkers=1 tests/phase-7-reports.test.tsx tests/phase-2-http.spec.tsx
pnpm exec playwright test phase-7
```

The local Jest run combined these six paths in-band with isolated
ts-jest transforms and a 120 s default timeout to fit available memory.
The test worker loads the TypeScript writer in a separate Node thread.
Browser tests exercise the built JavaScript worker. Vitest ran with one worker
and a 30 s test timeout. Playwright ran serially without retries.

## Results

Final local checks on 2026-12-29, Vietnam time (UTC+07). Times are log
completion or last write. Logs are under the ignored `.verification/`
directory. Earlier attempts in `g723-results.log` include the failing
regressions and a Compose check with an invalid bind variable. The
corrected Compose check supplied the IP without a port.

| Check | Result | Time | Log |
| --- | --- | --- | --- |
| Compose config | Pass | 00:05:25 | `g723-results.log` |
| Jest | 71/71 | 00:12:43 | `g723-final-back.log` |
| Typecheck | Pass | 00:14:41 | `g723-typecheck.log` |
| Vitest | 26/26 | 00:15:37 | `g723-final-ui.log` |
| Format | Pass | 00:16:38 | `g723-final-format-check.log` |
| Build and client verification | Pass | 00:19:45 | `g723-build.log` |
| Lint | Pass | 00:20:26 | `g723-final-lint.log` |
| Playwright | 6/6 | 00:22:55 | `g723-pw.log` |

- Backend 71/71 across six suites, including the database target guard,
  calendar and authorization suites. Projections include first results,
  transfer and namesake ordering, missing U21, own goals, frozen rules,
  all pending stakes and a 200-character workbook label. The HTTP suite
  holds generation to simulate changed sources, correction, midnight,
  revocation and write failure. Denials yielded no workbook bytes.
  An unrelated change still allowed release. Both readers rejected a
  different season's lock. Other cases covered a closed season, a
  non-scoring transfer, ordinary ties, missing and inconsistent U21
  findings, session and role revocation, a truncated file, saturation,
  slot reuse and removal of staged directories after each HTTP test.
  The authority suite intentionally rejects an audit insert to exercise
  HTTP 500 and rollback. The safe filter logs an unexpected exception.
- React and shared HTTP 26/26. Covered page replacement, late responses,
  blocked exports, cancellation, explicit confirmation, invalid content,
  fresh review after 409 BASIS_CHANGED, URL cleanup and protected images.
  Added explicit refresh request counts, changed basis while paging,
  aligned multi-registration cells, cancel focus, expired session
  handling and safe 500 and 503 codes.
- Playwright 6/6, covering bootstrap, environment isolation and the
  manager journey in each browser. The empty season P7_1 blocked export
  when entered using an uppercase UUID. Cancel restored keyboard focus
  to the export button. The staging root was empty after both journeys.
  Switching to P7_0 exposed the complete standings, all pending stakes
  and two pages of scorers. Cancel preceded explicit download. Both
  browsers downloaded all 40 scorers from page two at 390 px.
  Desktop review used 1440 × 900. Horizontal scrolling stayed in the table.

Fixture plan SHA-256 `16442ceb45e1a7c8624606a8a8ed0e2272a4ea96edc4f4a3da70c03fdd16ca4d`.
P7_0 uses the paginated profile with 20 clubs and 380 home wins by 1–0.
Each club has 38 matches, 19 wins, 0 draws, 19 losses, 19 BT, 19 BB,
0 HS and 57 points. BT and BB both sum to 380. Rank 1 is shared
across positions 1–20 with title, qualification and relegation pending.
Shirt 3 scores on the first home date of each club, shirt 2 on the
other 18. The independent expectation orders equals by fixture identity.
All 20 standings and 40 scorer rows matched the DOM and downloaded cells.
The reader also checked sheet names, headings, season, Vietnam date,
notice text, numeric types and literal names beginning with `=Nguyễn`.
There were no missing rows, mismatches, formulas or worksheet hyperlinks.

| Browser | Form | Bytes | Dialog through saved download (ms) |
| --- | --- | ---: | ---: |
| Chrome 159.0.8154.113 | BM5.1 | 7532 | 5084 |
| Chrome 159.0.8154.113 | BM5.2 | 7762 | 2261 |
| Edge 159.0.4402.78 | BM5.1 | 7533 | 1879 |
| Edge 159.0.4402.78 | BM5.2 | 7763 | 1491 |

These local intervals include confirmation and exclude preview aggregation.
HQ-04 timing and reference-host qualification remain with T055–T056.
Full regression, all SC scenarios and Team Leader acceptance remain with T057.

## Defects and reruns

The new failing cases reproduced a second GET on explicit refresh, lost
500 and 503 codes, sorting by club name and an export allowed when the
stored registration snapshot lacked the U21 finding. See the local
`g723-red-ui2.log` and `g723-red-back.log`. A manual refresh now accepts
the new basis. Pagination still discards stale pages. A missing finding
on either side blocks export, while contradictory findings fail source
verification. BM5.2 orders contexts by historical club code and keeps
registration versions distinct per UC22. The download client permits
only BM5.1 and BM5.2 in US1. BM5.3 needs its own US3 coverage.

Two concurrent releases occupy the available slots through delivery.
The worker streams each workbook into a private directory with a 32 MiB
limit. The server checks length, ZIP markers and digest before repeating
authorization and source checks and streaming from the same descriptor.
Compose configures an 80 MiB private tmpfs. Local runs use temporary
directories on Windows. Compose validation checks configuration only.
At publication the writer rejected BM5.2 label groups exceeding 23 aligned
lines. See the [PR 456 regression record](pr-456.md) for the subsequent
local changes to workbook layout, delivery and recovery.

Two BM5.1 regression cases reproduced a worksheet height failure with 20
tied clubs whose names have 150 or 200 characters. The writer now splits
long notices between club names and repeats the affected positions and
stakes on each row. Both reopened workbooks preserved every club in order,
all three stakes and all 20 standings rows. The checks inspect workbook
values and row heights without automating the Excel desktop application.

The React tests reproduced the misplaced season lookup retry and a scroll
hint on an empty BM5.2. They now verify that retry is in the season
selector group, the preview survives recovery and the hint accompanies
the table only when it exists.

The initial UI tests used a placeholder module lookup and click-only
selection. Direct import and the existing AdminSelect mouse-down pattern
exercised the actual component. An overlapping build exhausted local
memory, so reruns used serial execution. Browser setup first hit a DTO
decorator during fixture import. Moving the published version read to a
separate scheduling module removed that dependency. Both download journeys
then passed, but two bootstrap requests lacked the issuing CA. Supplying
the local root resolved both. Visual review caught a wrapped rank heading.
Widening that column and removing duplicate season text preceded the final
6/6 run. The menu belongs to AdministrationLayout behind AuthRoute.
App.tsx retains the theme and session providers.

Earlier local evidence includes `.verification/f723-red.log`,
`.verification/f723-uired2.log`, `.verification/f723-ui.log`,
`.verification/f723-back.log`, `.verification/p723-pw2.log`,
`.verification/f723-pw.log`. Current screenshots are under
`.verification/browser-results/`.
