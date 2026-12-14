# T062–T067 — Implementation and verification

Published implementation: [`026be5d3`](https://github.com/quocthai912/Whistle-EPL/commit/026be5d329a940b5e018fdc0dc012c385b37c210) on `refs/heads/feat/phase-5-t062-t067`. [Publication/Issue reconciliation](t062-t067-publication.md) owns the verified publication and tracker outcome; original local test results and review base remain below. The synchronization edits in this checkout are local until separately committed/pushed.

Date: 2026-12-14 (Asia/Bangkok). Review base:
`08afc7c66b6f08125eab5347923e0bede68a0c80`; branch `feat/phase-5-t062-t067`.
Qualified local evidence is published; hosted CI and Phase acceptance remain separate.

| Requirements checklist | Total | Checked | Unchecked | Status |
|---|---:|---:|---:|---|
| `requirements.md` | 16 | 16 | 0 | PASS |

The user confirmed the four public verification seams (browser/HTTP, fixture CLI,
HTTP benchmark and Linux recovery) and the working-tree review base before new
tests. The approved T002 design is reused; no application UI/CSS or production
business behavior changed. Existing fixture admission tests are preserved.

The increment delivers real Registry→eligibility-review browser coverage, guarded
full-season/warm-up/correction/recovery manifests, an executable finite D105 runner,
actual browser/viewport checks, and complete isolated Linux recovery. Details:
[eligibility](eligibility-reviews.md), [performance tooling](performance.md),
[browser](browser.md), [recovery](recovery.md).

## Verification ledger

PR #302 follow-up fixes and their focused revalidation are recorded separately in
[the remediation report](pr302-remediation.md). The historical results below retain
their original revision/scope; they are not relabelled as reruns of the follow-up.

| Check | Actual result |
|---|---|
| Native dependencies / Prisma validation | PASS on pinned Node 24.14.0 / pnpm 10.33.2 / Prisma 7.10.1. |
| Root formatting / lint / typecheck | PASS. Initial lint found two undeclared CommonJS `__dirname` uses; repository-compatible path resolution fixed them. Final root formatting and all touched-source/tooling ESLint also PASS after the last changes. |
| Backend unit | Root run: 24 suites / 183 tests PASS. Final focused fixture guards: 6/6 PASS, including the added IPv6 alias case. These combined runs cover the additional guard without relabelling the earlier root command. |
| Frontend unit | Initial root run: 35 files PASS, 2 FAIL; 322 PASS / 2 FAIL / 324 total. Auth greeting lookup and the existing PHASE 4 postponement case timed out. Both complete files then PASS **18/18** in 149.40 seconds with unchanged assertions/deadlines after the PostgreSQL job ended. All 324 distinct cases have passing evidence; the original root command remains FAIL. |
| PostgreSQL / security / prior-Phase regression | **20 suites / 302 tests PASS**, 1290.693 seconds. Normal 20-second Jest per-test limits retained. |
| Benchmark accounting | 2/2 PASS: incomplete 299-intent work cannot pass; a complete 285/300 threshold can pass while a valid timeout stays in its denominator. |
| Fixture CLI | Confirmation and correction measured/warm-up datasets actually built: each season 20 clubs / 600 profiles and registrations / 38 rounds / 380 Matches / 20 generated logos. Recovery manifest also actually built from real workflow sources. |
| Independent full-season HTTP oracle | PASS on a separate diagnostic clone: 380 official results, twenty club rows each 38 draws/points and zero goals, twenty report goalkeepers each 38 clean sheets. A real partner-prepared/independently approved UC19 changed the exact current pointer and retained 380 sources. This is not a performance campaign. |
| Native k6 1.6.1 configuration | `inspect` PASS for confirmation and final correction runner in a network-disabled container; no timed campaign executed. |
| Actual Chrome / Edge | Initial full run 9 PASS / 1 FAIL; unchanged Edge validation-message retry plus final US7 coverage 4/4 PASS. Appended real US5/US6 flows 4/4 PASS. All required scenarios have passing evidence; the initial full command remains a failed run. |
| Linux recovery | PASS: exact 18 relational families, pointers/projections/freeze/reconciliation/review holds, same-set media, maintenance interruption and selected-set resume, live pre-backup session→revoked session and fresh login. |
| Root build | PASS in 76.1 seconds, including frontend/backend and CommonJS Prisma Client verification. |
| Root ops / final formatting / final scoped lint | **28/28 ops PASS** in 6.834 seconds; root formatting PASS; final ESLint of every touched source and new recovery helper PASS. |

The PostgreSQL command selects `security-regression`, `auth-session`, PHASE 2
seasons/security, PHASE 3 players, PHASE 4 adjustments/security, and PHASE 5
dependencies/execution/report-commands/confirmation/corrections/statistics/
progression-corrections/reconciliation/source-reviews/eligibility-reviews/
summary-readiness/races/scheduling-regression. It exercises truthful installed
sources, authority after lock waits, receipts, rollback, Registry discovery,
summary holds, equal totals with changed references and prior-Phase behavior.

The committed [sanitized PostgreSQL result](t067-postgres-result.json) preserves
the exact argv, all 20 suite paths, isolated database name, non-secret environment,
exit code and safe Jest summary for that historical run. To reproduce from the repo
root after installing dependencies and migrating a **separate test target** with
the recorded name, supply its credentialed URL privately as `TEST_DATABASE_URL`,
set `NODE_ENV=test`, unset `DATABASE_URL`, then run:

```powershell
$run = Get-Content docs/verification/phase-5/t067-postgres-result.json -Raw | ConvertFrom-Json
$jestArgs = @($run.command | Select-Object -Skip 1)
pnpm @jestArgs
```

The argv pins `jest.integration.config.cjs`, `--runInBand`, `--runTestsByPath` and
the complete selector; no timeout override or demo database is used. The command
does not obtain secrets from the sanitized artifact. Do not run it against an
occupied demo target; the integration fixtures perform isolated resets.
Injected failure logs are expected tests, not undisclosed operational successes.

## Denied-access evidence

`security-regression.spec.ts` actually rejected all twelve representative commands
below with HTTP 403 / `ACCESS_DENIED`, no response data, and unchanged account,
audit, receipt and authority snapshots. PHASE 5 suites additionally cover concealed
objects, role/season scope, contributor exclusion and revoked-authority receipt replay.

| # | Unauthorized direct request | Result |
|---:|---|---|
| 1 | GET `/accounts` | 403, no mutation/disclosure |
| 2 | GET `/audit-logs` | 403, no mutation/disclosure |
| 3 | GET `/delegation-proposals` | 403, no mutation/disclosure |
| 4 | GET `/delegation-grants` | 403, no mutation/disclosure |
| 5 | POST `/accounts` | 403, no mutation/disclosure |
| 6 | PATCH `/accounts/{id}` | 403, no mutation/disclosure |
| 7 | POST `/accounts/{id}/lock` | 403, no mutation/disclosure |
| 8 | POST `/accounts/{id}/unlock` | 403, no mutation/disclosure |
| 9 | POST `/accounts/{id}/reset-password` | 403, no mutation/disclosure |
| 10 | POST `/accounts/{id}/role-assignments` | 403, no mutation/disclosure |
| 11 | POST `/accounts/{id}/system-role-assignments` | 403, no mutation/disclosure |
| 12 | POST `/accounts/{id}/permission-grants` | 403, no mutation/disclosure |

## Failures and corrections retained

- The new CLI guard and benchmark accounting tests were RED before their tools
  existed. A later IPv6 operational-alias test was RED before canonical loopback,
  port and encoded-database comparison fixed admission; final six guards PASS.
- An initial fixture trial lacked required `grantedAt` metadata; the transaction
  rolled back and the field was supplied before successful construction.
- A live correction diagnostic correctly refused submission after changing the
  original reference without a fresh signature cross-check. The helper now explicitly
  records that required check; the unchanged submit/approval assertions PASS.
- First T062 browser trial used an ambiguous page/dialog locator; scoping it fixed
  the test. The full-run Edge timeout and its unchanged retry remain distinct.
- Two early Linux trials failed before backup because the expected-output file's
  parent was not writable by uid 1000. Expectations now live in the protected
  state directory. The complete third drill PASS includes deliberately rejected
  corrupt sets and interrupted/wrong-set restores.
- Existing pg concurrent-query deprecation and jsdom pseudo-element style notices
  remain qualified; no unrelated library upgrade or source threshold change was made.

An additional `verify:commands` propagation campaign was started, then deliberately
cancelled because it repeats whole root commands with synthetic failures and the
D098 gate definitions were unchanged. It is **CANCELLED, not PASS**. Its process
tree was stopped and its exact content-verified synthetic probe removed. This does
not replace any required positive root gate; source/unit/build/integration/ops and
final formatting/lint results are recorded independently. No workflow or gate was
weakened to obtain completion.

Final-source confirmation preparation also PASS: truthful 80 official / 300 pending
sources, three serialized receipt windows, complete regulation settings and a distinct
full warm-up season. Earlier confirmation/correction fixtures were preserved under
explicit test-only archival database names outside any measured campaign. No reset
or diagnostic correction altered benchmark input during a measured window.

Safe raw logs, screenshots, manifests and transient launchers remain ignored under
`.verification/t062-t067/`. Synthetic passwords/session cookies are confined to
canonical protected files created exclusively; they are excluded from this report
and source-identity evidence. All 33 baseline migration files (32 SQL files plus
the lock file), Prisma schema and D098 workflows remain unchanged.

## Standards

Independent Standards review found one credential-export guard issue. Canonical
isolated paths and exclusive protected output resolved it; focused recheck found
**0 residual findings**. Windows-only case folding was retained for Linux safety.

## Spec

Independent Spec review found recovery-manifest/source-identity, warm-up workload
and pre-decision-ledger gaps. The actual recovery adapter, three warm-up waves with
separate correctness accounting and exact pre-decision records resolved them;
focused recheck found **0 residual source findings**. Later HTTP verification also
corrected the mandatory signature cross-check described above.

## Scope and retained limits

Scoped convergence checked the six selected Tasks, their 28 FR / 13 SC references,
six buildable Plan obligations (owned reuse, isolated manifests, finite D105,
approved UI verification, controlled recovery and cross-phase checks), the relevant
US7 acceptance scenarios and all five ratified Constitution principles. It found
zero actionable gaps in T062–T067; no task was appended. Convergence left `tasks.md`
byte-for-byte unchanged after implementation updated the six completion markers.
This is not a whole-feature convergence claim: T068/T069 remain planned work.
There is no `.specify/extensions.yml`; implementation/convergence hooks are absent.

T062–T067 are checked complete, bringing local completion to **67/69**. The current
published milestone is **67/69**; #272–#277 are freshly verified CLOSED/COMPLETED,
all 6/6 criteria checked, completed labels present, ready-for-agent absent and
one commit-pinned comment each. PHASE 5 Task Issues are 67 CLOSED / 2 OPEN. [Source and migration identities](t062-t067-sources.json)
pin this local evidence. Standards: **0 residual findings**; Spec: **0 residual findings**.

T068 actual reference-host load campaigns and T069 full acceptance remain outside
this request. No HQ-02 PASS, PHASE 4 waiver extension, full UC22 implementation,
live five-human TD-01 observation, deployment/off-host BM-07 acceptance or PHASE 5
acceptance is inferred. Git publication is verified separately; Issue synchronization
is recorded in the publication report. No new commit/push is performed by this closure run. PHASE 1–4 acceptance and
all five PHASE 5 acceptance checkboxes remain unchanged. O02/O05/O08 and applicable
operational/later-Phase inputs remain with their current Context owners.
