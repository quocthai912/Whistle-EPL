# T067 · Prior-Phase regression

[Issue #372](https://github.com/quocthai912/Whistle-EPL/issues/372) · 26 December 2026 (+07) · [reproduction](../../../specs/006-phase-6-competition-lookup/quickstart.md#regression-and-review)

## Revision and CI

The clean starting checkout was `2ae482568d1cdaa1662ec99f077660aaa9b14f78` on `chore/phase-6-final-acceptance`. No production, fixture, dependency or schema changes in this review. The whole `backend/prisma` diff from PHASE 5 `de319582` was empty. Both migration trees resolve to `e262b11a6caa1affd6c97a4cb59172bd68e58bdd` (32 migrations).

`gh run list --commit 2ae482568d1cdaa1662ec99f077660aaa9b14f78` returned no run. [PR #391 CI](https://github.com/quocthai912/Whistle-EPL/actions/runs/51909062780) succeeded on 26 December for head `2c88464ca8838dc5cf4d5c13b7417a9e5ba9442d`. Both commits resolve to Git tree `6d81da5fe791f032a59e3fb65fd2505621c62eb7`. Reproduce with `git rev-parse '2ae4825^{tree}' '2c88464^{tree}'`. This evidence predates the documentation edits here.

- Ubuntu 24.04 and Windows 2025 source/unit jobs and the required gate succeeded. CodeRabbit was skipped.
- [PostgreSQL 17 job](https://github.com/quocthai912/Whistle-EPL/actions/runs/51909062780/job/160489869542) passed 654 tests in 73 suites on the generic target (45 skipped in 16 suites, 462.212 s). The dedicated PHASE 6 target passed those 45 tests in 16 suites (43.243 s). This covers the additional required-mode command in the quickstart.

## Local execution

Windows, Node 24.14.0, pnpm 10.33.2, Prisma 7.10.1, local installed dependencies, Docker Desktop and PostgreSQL 17.11 on loopback. Logs are private under `.verification/t067/`. The first sandbox attempts at all eight root commands failed with EPERM resolving node_modules before checks began. Docker initially had no pipe, then timed out and returned 500. The first database creation hit startup recovery. After readiness, a fresh `whistle_test_t067` passed `pnpm db:validate`, `pnpm db:migrate` and `pnpm db:status`. The test process uses only TEST_DATABASE_URL for the database.

Codex ran the checks on Windows 11 Pro 26200 (eight logical processors, 12,444,316 KiB visible RAM), Docker Engine 29.9.3. The first local batch began 06:41 UTC. The built application and initial tests used the starting tree. The later UC19 test edit is identified below.

| Command | Local result |
|---|---|
| `pnpm lint`, `pnpm typecheck`, `pnpm format:check` | Passed at 06:49, 06:53 and 06:55 UTC respectively. Typecheck includes the browser project. |
| `pnpm test:unit` | Interrupted, exit 1. Backend passed 287 with one skipped in 34 suites. Frontend reported seven failures in 26 cases in phase-4-initial-review.spec.tsx. The frontend process was stopped before final diagnostics. |
| `pnpm test:integration` | Interrupted, exit −1. phase-4-adjustments.spec.ts reported 15 failures in 1,004.039 s, including 12 test deadlines at 20 s and three PostgreSQL 40P01 deadlocks. The log also contains five unexpected-exception events and a pg concurrent-query warning. |
| `pnpm build`, `pnpm verify:native` | Passed including client construction and Windows x64 native compatibility. |
| `pnpm test:ops` | 29 discovered, 28 passed and one skipped on Windows. |
| `pnpm verify:commands` | Optional negative probe interrupted, exit 1. Its synthetic source file was removed. Run this separately from all other checks. |

The two local runs overlapped. Both were stopped at 07:10 UTC to isolate the failures. Concurrency alone does not establish the cause. The [Windows CI log](https://github.com/quocthai912/Whistle-EPL/actions/runs/51909062780/job/160489869211) reports all 45 frontend files passing and the same backend skip.

### PHASE 4 diagnostic repeats

Use the original generic test target with the application database variable unset. The longer CLI deadlines below apply only to diagnostics. They do not replace the original test limits.

```powershell
pnpm --filter @whistle-epl/frontend exec vitest run --maxWorkers=1 --pool=threads --testTimeout=90000 tests/phase-4-initial-review.spec.tsx
pnpm --filter @whistle-epl/backend test:integration --testTimeout=150000 --runTestsByPath tests/integration/phase-4-adjustments.spec.ts
```

- 07:27–07:31 UTC. Frontend passed 24/26 in 244.10 s. The first case did not find the pending version 2 heading within ten seconds. Saved edits exceeded the file's own 20-second deadline. The separate E2E static checks overlapped part of this repeat.
- 07:31–07:39 UTC. PostgreSQL passed 32/32 in 480.18 s with the diagnostic deadline. The earlier deadlocks were at fixture TRUNCATE. The five logged exceptions and pg warning also appeared in this successful repeat. No cause is inferred from their presence.
- 07:47–07:49 UTC. `pnpm --filter @whistle-epl/frontend exec vitest run --maxWorkers=1 --pool=threads tests/phase-4-initial-review.spec.tsx -t "allocation history identifies|saved edits bind"` passed both outstanding cases under their original limits, with 24 filtered out. The complete local workspace run remains interrupted.

### Browser runs

Playwright 1.64.1, Chrome 159.0.8154.113 and Edge 159.0.4402.78 used one worker, no automatic retries, trusted HTTPS on localhost:9448 via Caddy 2.11.7 and the built application. Both targets use the isolated foundation reset. The lookup suite adds its synthetic functional profile. No TLS bypass, traces, video or DOM attachments. Use the [quickstart](../../../specs/006-phase-6-competition-lookup/quickstart.md) commands with the following bindings.

- 07:13–07:20 UTC including setup, `whistle_test_browser_p6_t067`, media under `.verification/t067/media`. **7/10 passed**. Both channels passed shared logo upload and registration. Chrome passed scheduling and Edge passed session isolation and result correction/statistics. Chrome stayed on login instead of reaching internal and missed the draft heading. Edge did not see the proposed ground control change state. All three failures hit five-second assertions. The optional probe overlapped part of this run.
- 07:20–07:27 UTC including setup, `whistle_test_browser_t067lookup`, `.verification/phase-6/media-browser-t067`. **20/22 passed**, including all three widths, six journeys, feedback/restart, three viewers and U01–U12 on both channels. The two UC19 attempts stopped before approval. Both matched two pending messages in the redesigned match detail. This is a strict locator failure, leaving downstream behavior unverified in this attempt.
- The authorized change to `tests/e2e/phase-6-lookup.spec.ts` scopes the pending message and official score to the named match summary. Git blob `12b97bf71741e4f4c7e6c8ebf3b9907bfd6db42c` passed `pnpm exec prettier --check` and `pnpm exec eslint` on that file and `pnpm exec tsc -p tests/e2e/tsconfig.json`. Hosted CI predates this change.

### UC19 repeat

07:39–07:43 UTC. On the same isolated lookup target, `pnpm exec playwright test phase-6-lookup.spec.ts -g "live publication" --project=chrome --project=edge` passed 2/2 in 3.5 minutes. Both channels reached the unchanged assertions for the approved 2–0 result, the pending correction, the replacement 1–1 result, standings, scorers and clean sheets. Combined coverage is 22 distinct cases across two invocations. No full 22-case repeat was performed.

### Prior workflow repeats

07:43–07:47 UTC. Repeat the prior quickstart browser command with `-g "same-session tabs|real upstream BM1|US2/US3/US4"` on the same foundation target with a fresh reset. 4/6 passed. Both browsers passed session and scheduling. Chrome missed the pending confirmation heading and Edge missed the draft save message in the result workflow, each after five seconds. Edge had passed that workflow on the first run.

07:50–07:52 UTC. With only `-g "US2/US3/US4"`, Chrome passed and Edge missed the draft save message at publish-and-correct.ts line 378 after five seconds. The earlier Edge failure was at line 119. A final reset and Edge-only run (`--project=edge`, 07:52–07:55 UTC) passed in 1.7 minutes. All ten distinct prior checks passed across attempts. The intermittent waits remain unresolved. No application or prior-Phase test changes were made.

## Limits

The [T066 drill](media.md) retains the isolated backup, rollback and recovery history. No production restore or live asset operation took place. [Original HQ-02](../phase-5/acceptance.md) remains FAIL against ≥95% of valid updates within two seconds. Functional correction and statistics checks cannot reclassify it. The PHASE 5 exception remains limited to its approved scope.

## Local follow-up after acceptance · 2026-12-26

The earlier results describe the tree before this follow-up. These follow-up changes and documentation are published in commits `44d2786`–`fb5d1ba` on `refs/heads/chore/phase-6-final-acceptance` ([T067–T069 publication](t067-t069-publication.md)), with no hosted CI run on `fb5d1ba`. The checks below use isolated local databases.

- The original reset blocked an active transaction from reading the account table while that transaction held a season lock. The new reset requests all locks with `NOWAIT`, rolls back on contention and retries for up to five seconds. The regression waits for an observed lock conflict, verifies that the active transaction can still read the account, then releases it and verifies cleanup.
- Backend integration passed 109/109 in 1,168.239 seconds across fixture isolation, schedule adjustments, report commands, confirmation and corrections. Jest ran in band with a 150-second per-test limit. This run does not establish a pass at the default integration timeout.
- [T072](us4.md#t072-local-verification) and the related PHASE 6 player, statistics and seed suites passed 18/18. Selected scheduling and report workspace UI checks passed 13/13 with one Vitest worker. Both application builds and ESLint on changed TypeScript files passed.
- Intermediate browser runs exposed a disabled venue selector, redundant reads on route changes and intermittent waits above five seconds on Edge. The scheduling test waits for the venue selector to become enabled. The original browser assertion timeout remains unchanged.

### Final browser run

The final local HTTPS run passed 4/4 in 3.9 minutes, one Playwright worker, Chrome and Edge. The two selected journeys were the [BM1/D100 scheduling adjustment](../../../tests/e2e/phase-4-scheduling.spec.ts) and [publication, recovery and correction](../../../tests/e2e/publish-and-correct.ts). PostgreSQL reported zero deadlocks on each of the three isolated test databases at the end of the run.

All values below are milliseconds. Browser time runs from the start of Playwright's click step until the next expected feedback is visible. It includes waiting for a dialog or button to become usable. HTTP time measures the corresponding write from the Node request event through response finish. It excludes previous validation and subsequent refreshes.

| Action | Chrome browser | Edge browser | Chrome HTTP | Edge HTTP |
| --- | ---: | ---: | ---: | ---: |
| Schedule adjustment · save | 1667 | 1084 | 300 | 256 |
| Schedule adjustment · submit | 2496 | 2543 | 648 | 785 |
| Schedule adjustment · approve | 1914 | 1917 | 564 | 521 |
| Report v1 · save | 1246 | 1341 | 911 | 780 |
| Report v1 · submit | 1756 | 2079 | 916 | 635 |
| Report v2 · save | 1123 | 1246 | 621 | 731 |
| Report v2 · submit | 1770 | 1456 | 870 | 594 |
| Confirm · deliberately lose acknowledgement | 1777 | 1237 | 1145 | 1040 |
| Verify the same confirmation | 1149 | 1103 | 317 | 247 |
| Correction · create | 2487 | 2672 | 594 | 571 |
| Correction · save | 1174 | 1343 | 699 | 951 |
| Correction · submit | 1822 | 1579 | 775 | 595 |
| Correction · approve | 1877 | 1748 | 999 | 777 |

21 of 26 browser steps and 26 of 26 corresponding HTTP writes finished within two seconds. Confirmation deliberately interrupted the response after a successful write, then verified the same decision without publishing twice. No uninterrupted confirmation timing is inferred. These observations describe a single functional run. They do not establish a percentile, a 20-user result or a change to any acceptance gate.
