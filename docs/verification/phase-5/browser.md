# T065 — Actual browser and viewport verification

Published implementation: [`026be5d3`](https://github.com/quocthai912/Whistle-EPL/commit/026be5d329a940b5e018fdc0dc012c385b37c210) on `refs/heads/feat/phase-5-t062-t067`. [Publication/Issue reconciliation](t062-t067-publication.md) owns the verified publication and tracker outcome; original local test results and review base remain below. The synchronization edits in this checkout are local until separately committed/pushed.

Date: 2026-12-14 (Asia/Bangkok). Local review base: `08afc7c`.
Real installed Google Chrome and Microsoft Edge use strict trusted HTTPS,
the built frontend, live backend/PostgreSQL and a dedicated
`whistle_test_browser_phase5_t062` target. Playwright keeps trace/video/automatic
screenshots disabled. Failed-context artifacts in these runs concern post-login
workflow states and remain ignored. Captures and protected handoffs remain
under ignored `.verification/t062-t067/`.

| Scenario | Required behavior and viewports |
|---|---|
| US1 | Incomplete Draft, explicit actual recording, input retention, dirty cancel, complete submit and independent confirmation; 1366×768 / 768×1024 / 360×800 |
| US2/3/4 | Return/successor, confirmation, delegated correction preparation, independent approval, old/current official visibility, coherent statistics/history and frozen same-intent lost-response recovery; all three viewports |
| US5 | Independent false-progression reversal, atomic pending-report return, retained content and validated successor; all three viewports |
| US6 | R1/R2/R3 reconciliation, released capacity, preserved exact original authorizing report through later UC19; all three viewports |
| US7 | Real Registry source correction, three independent dispositions, retained official visibility, source/decision separation, long evidence, keyboard focus and cancel; all three viewports |

The suite also uses America/New_York/UTC device zones while retaining operational
Vietnamese date/time formatting, checks page-wide overflow, and scrolls decision
controls into view. Dialog action trials prove actual hit targets. These checks
are scoped accessibility observations, not a complete WCAG audit or human TD-01
usability study. Automated participants do not replace the required human evidence.

Initial full run: **9 PASS / 1 FAIL** in 8.2 minutes. Edge US2/3/4 did not observe
the saved validation-success message within its existing five-second expectation.
That failure remains recorded; assertions/deadlines were not weakened.
Focused final-source retry of US7 and US2/3/4: **4/4 PASS** in 2.9 minutes.
Earlier T062-only final run: **2/2 PASS** in 1.9 minutes after a page/dialog locator
was scoped correctly. These outcomes are separate runs, not a rewritten full-suite
PASS. Real US5/US6 workflows are additionally appended to the already admitted
isolated dataset for the recovery clone; no benchmark reset or operational seed is involved.

The append run also PASS **4/4** in 2.1 minutes. Installed versions recorded by
the tests are Chrome **158.0.8127.108** and Edge **159.0.4402.55**.

Desktop/mobile review captures were inspected. The original full-page US7 capture
included a sticky shell mid-image and a transient header loader; final captures
wait for that loader and use the actual viewport. The accepted Results/shared CSS
is unchanged. Lower review actions, Vietnamese source facts and long evidence are
reachable without page-wide horizontal scrolling. Browser versions, final source
identities, append outcomes and remaining checks are retained in
[regression.md](regression.md) and the local raw logs.

Reproduce on a new admitted browser target with the normal guarded global setup:

```powershell
pnpm test:e2e tests/e2e/phase-5-results.spec.ts --project=chrome --project=edge
```

No hosted CI, deployment, human usability approval or PHASE 5 acceptance follows
from these local test outcomes. Publication is verified separately above.
