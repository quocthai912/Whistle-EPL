# T062 — Real Registry correction and eligibility review

Published implementation: [`026be5d3`](https://github.com/quocthai912/Whistle-EPL/commit/026be5d329a940b5e018fdc0dc012c385b37c210) on `refs/heads/feat/phase-5-t062-t067`. [Publication/Issue reconciliation](t062-t067-publication.md) owns the verified publication and tracker outcome; original local test results and review base remain below. The synchronization edits in this checkout are local until separately committed/pushed.

Date: 2026-12-14 (Asia/Bangkok). Review base: `08afc7c66b6f08125eab5347923e0bede68a0c80`.
Scope: FR-052–057; SC-001/007/008/011. Qualified local verification is now published; Phase acceptance remains separate.

The real Chrome/Edge scenario in `tests/e2e/phase-5-results.spec.ts` independently
confirms a pending report, corrects Player birth-date facts through authenticated
Registry HTTP, discovers the resulting causes, and submits/independently decides
verified-no-impact, UC19-required and unresolved/out-of-scope reviews through the UI.
No fake cause, mocked response or caller-provided affected-report list supplies discovery.
Each decision checks its actual public review state and hold, and the original
official result remains visible. The preparing Officer has no approval action.

D090 fixtures supply accepted upstream registrations, the initial pending report,
roles and an existing immutable summary-consumer snapshot. They do not establish
upstream workflow acceptance or implement PHASE 7 summary generation. Later source
changes may reopen formerly resolved evidence; UC19-required/unresolved decisions
retain their causes. The existing T060/T061 PostgreSQL suites own correction plus
fresh reassessment, multiple holds and equal-total/different-source restoration.

Both installed browsers exercise 1366×768, 768×1024 and 360×800, long evidence,
read-only review, focus, cancellation and page-width assertions. Trusted HTTPS,
real PostgreSQL and separate browser contexts are used. The first Chrome attempt
failed on a test locator shared by the page and dialog; it was scoped to its
region. The following two-browser attempt passed 2/2.

Final browser and cross-suite outcomes are reconciled in [browser.md](browser.md)
and [regression.md](regression.md). Protected recovery handoff files use canonical
isolated parents, unique names and exclusive creation; passwords/cookies stay in
ignored local files and never enter this report.
