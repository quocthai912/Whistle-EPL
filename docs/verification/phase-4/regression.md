# PHASE 4 Final Regression, Independent Review & Convergence — T039

Date: `2026-12-08` (Asia/Bangkok); PR `#207` CodeRabbit remediation recorded `2026-12-08` (Asia/Bangkok).
Branch: `chore/phase-4-final-acceptance` (base `4ae7de06914b9ce06ac73b739eaa3e733b259b08`, PR `#207` commit `73cf7ae44a9711daa31d73a72ab7fb3dc4e5d859` + local `backend/tests/integration/phase-4-drafts.spec.ts` FR-009 assertions; review base `ebc5fbe`).
Task: **T039** (Issue `#187`). Trace: `FR-038`, `SC-011`.

## Post-acceptance PR #209 Windows CI investigation — 2026-12-09

Run `48323184309` failed the recovery test at original `phase-4-workspace-recovery.spec.tsx:1004`: the test clicked the adjustment tab while the parent recovery guard still disabled it, then waited for a control in a tab it never opened. `Required CI gate` correctly failed its source dependency. Development and the simulated main merge have identical trees; this is a test synchronization defect, with a separate cold lazy-route bootstrap issue exposed during local regression. The [diagnosis and actual verification report](pr-209-windows-ci.md) records the minimal fixture/guard synchronization fix, final-source checks, intermediate failures and remaining publication/hosted-CI gates. PHASE 4 acceptance remains unchanged; local checks do not establish a new hosted PASS.

## Publication and hosted final-tree regression — 2026-12-09

PR #207 is merged into `development` at `d1616b10b7a737057ea5c00b15b46d831eb682ff`. Its tree is identical to final remediation `20dbb49` and automatic PR CI checkout `698ca4a` (`a4d9ac3023bf9186064a88a593cc382912719f74`). [CI run 48094783713](https://github.com/quocthai912/Whistle-EPL/actions/runs/48094783713) logs and job steps were read back: Ubuntu 24.04 and Windows 2025 native/schema/lint/typecheck/format/root-unit/build all PASS (16 backend suites / 135 tests and 25 frontend files / 246 tests per OS); full PostgreSQL 17 integration PASS (54 suites / 398 tests). `Required CI gate` succeeded. This closes the final-tree root-unit/integration evidence gap through hosted execution; the failed local command and historical results below remain unchanged.

Local `pnpm build` reran on the same candidate on 2026-12-09: PASS, including Prisma generation, both workspaces and `verify:client`. Fresh browser and independent review outcomes, publication identities and tracker read-back are maintained in [t039-t040-publication.md](t039-t040-publication.md). The two historical Windows `verify:commands` timeouts remain recorded limitations; hosted CI does not run that probe command. The eventual main PR still needs its own automatic required gate.

Final-tree browser regression on 2026-12-09: **6/6 PASS, 5.6 minutes, exit 0**, using root `pnpm test:e2e` (including E2E TypeScript checking) for the workspace, scheduling BM1/D100 and postponement suites on real Chrome and Edge. Isolated database `whistle_test_browser_phase4_finish`, trusted `https://localhost:9445`, current build, no credential-bearing captures. This supersedes the post-`3b5ce0a` browser evidence gap while preserving the original PENDING entry as historical. Fresh independent main-to-development Standards and Spec reviews found **0 hard standards findings / 0 new production-spec findings**; two non-blocking maintainability observations remain in the linked publication report.

## 1. Execution environment

- **Host**: Windows x64, workspace-local toolchain (`.verification/tools/`): Node `v24.14.0`, pnpm `10.33.2`, Prisma `7.10.1`, Python `3.13`.
- **Docker / PostgreSQL (`2026-12-08` PR `#207` remediation)**: Docker Desktop was started and isolated container `whistle-phase4-tests` (`127.0.0.1:55444->5432/tcp`, database `whistle_test_phase4_integration`) was used to apply migration `202612070001_phase4_restore_search_path` (`20/20` migrations) and execute the 5 targeted PostgreSQL integration suites affected by `ebc5fbe..4ae7de0`. Unrelated historical suites and post-`3b5ce0a` live browser E2E are explicitly separated below and never claimed PASS without execution.

## 2. Executed repository verification commands (`quickstart.md`)

### A. Freshly executed on `2026-12-08` (revision `4ae7de0` + local doc sync)

| Command | Outcome | Actual Evidence / Notes |
| --- | --- | --- |
| `pnpm db:validate` | **PASS** | `The schema at prisma\schema.prisma is valid` (exit `0`) |
| `pnpm verify:native` | **PASS** | `Native compatibility PASS: win32/x64, v24.14.0` (exit `0`) |
| `pnpm verify:client` | **PASS** | `CommonJS PrismaClient / PrismaPg / pg construction PASS (no database connection)` (exit `0`) |
| `pnpm lint` | **PASS** | Backend + frontend + root ESLint (`eslint.config.mjs`, `ops/backup/*.cjs`, `playwright.config.ts`, `tests/e2e/*.ts`) exited `0` |
| `pnpm typecheck` | **PASS** | Backend + frontend TypeScript checks exited `0` |
| `pnpm format:check` | **PASS** | `All matched files use Prettier code style!` (exit `0`) |
| `pnpm build` | **PASS** | Prisma Client `7.10.1` generated, backend `tsc -p tsconfig.build.json` PASS, frontend `tsc --noEmit && vite build` (`1670` modules, `2.22 s`) PASS, `verify:client` PASS (exit `0`) |
| `pnpm test:unit` | **FAIL (`exit 1`, PENDING clean rerun)** | Post-probe-removal rerun on `73cf7ae` + local `phase-4-drafts.spec.ts` edit: Backend **PASS** (`16/16` suites, `135/135` tests, `34.293 s`); Frontend **24/25 files, 245/246 tests PASS, 1 failed** (`665.69 s`) due to 1 transient `1000 ms` `findByRole` timeout in `frontend/tests/phase-4-workspace-recovery.spec.tsx:778` (`Slice 3a`) while `pnpm -r` ran Jest and Vitest concurrently (`Slice 3a` passed and `Slice 3b` timed out under earlier PG contention, confirming CPU-contention flakiness rather than a deterministic defect). Not marked PASS until `pnpm test:unit` exits `0`. |
| `pnpm verify:commands` | **8/10 PASS, 2/10 `ETIMEDOUT` (`600 s`)** | All 8 `lint`, `typecheck`, `format:check`, and `build` root-failure probes passed for both frontend and backend (`15.4–37.1 s`). Both `test` probes timed out at `root-commands.test.mjs`'s hardcoded `600,000 ms` limit because single-worker Windows Vitest (`25` files / `246` tests) takes `714.73 s`. *(See Failure & Resolution #2 below.)* |
| `python -m unittest discover -s ops/backup/tests` (`pnpm test:ops`) | **PASS** | **23/23 tests PASS** (`5.299 s`, exit `0`), including `available-phase-4` 20-migration / 59-table inventory and fail-closed target preflight guards |

### B. Targeted PostgreSQL 17.11 regression executed against final baseline (`73cf7ae` + FR-009 test edit, `2026-12-08`)

Code/migration diff between `ebc5fbe` and `4ae7de0` touched 5 source/migration files: `backend/prisma/migrations/202612070001_phase4_restore_search_path/migration.sql`, `backend/src/scheduling/schedules.service.ts`, `frontend/src/features/scheduling/InitialScheduleReview.tsx`, `frontend/src/features/scheduling/ScheduleChangesPage.tsx`, and `frontend/src/features/scheduling/scheduling-model.ts`.

| Command | Outcome | Actual Evidence / Notes |
| --- | --- | --- |
| `pnpm db:migrate` (against isolated `whistle_test_phase4_integration`, `127.0.0.1:55444`) | **PASS** (exit `0`) | Applied `202612070001_phase4_restore_search_path` (`20/20` migrations applied) |
| `pnpm --filter @whistle-epl/backend exec jest --config jest.integration.config.cjs --runInBand --runTestsByPath tests/integration/schema.spec.ts tests/integration/phase-4-drafts.spec.ts tests/integration/phase-4-initial-approval.spec.ts tests/integration/phase-4-history-projection.spec.ts tests/integration/phase-4-recovery.spec.ts` | **PASS** (exit `0`) | **5/5 suites, 40/40 tests PASS** (`548.258 s`): `phase-4-initial-approval.spec.ts` (`360.044 s`), `phase-4-drafts.spec.ts` (`105.692 s`, including explicit FR-009 / US1 Scenario 2 `POST /schedule-versions/:id/submit` `409 BASIS_CHANGED` rejection for missing kickoff times and `STADIUM_CONFLICT`), `phase-4-history-projection.spec.ts` (`57.396 s`), `phase-4-recovery.spec.ts` (`13.999 s`), `schema.spec.ts` (`10.07 s`) |
| `pnpm exec prettier --check backend/tests/integration/phase-4-drafts.spec.ts` & `pnpm --filter @whistle-epl/backend exec eslint tests/integration/phase-4-drafts.spec.ts` | **PASS** (exit `0`) | Verified clean formatting and lint on updated `phase-4-drafts.spec.ts` |
| Post-`3b5ce0a` live Chrome & Edge browser E2E (`ScheduleChangesPage.tsx` / `InitialScheduleReview.tsx` changes vs `ebc5fbe..4ae7de0`) | **PENDING** | Not rerun against `4ae7de0` due to remaining agent quota; frontend unit tests covering both views (`phase-4-adjustment-review.spec.tsx` `53/53`, `phase-4-initial-review.spec.tsx`) passed on `73cf7ae`. |

### C. Historical live PostgreSQL 17.11, Chrome/Edge E2E, Linux Ops & HQ-01 evidence (pre-final-baseline commits)

The following runs were executed on earlier commits and are preserved as historical evidence (distinct from the final-baseline runs in Section B above):

| Suite / Gate | Executed Commit / Source Record | Outcome |
| --- | --- | --- |
| T034 HTTP Security & Races (`phase-4-security.spec.ts`) | `9c84545` ([browser-workflows.md](browser-workflows.md)) | **22/22 PASS** (historical) on isolated PostgreSQL `17.11` |
| T035 Real Chrome & Edge Full Workspace (`phase-4-workspace.spec.ts`) | `9c84545` ([browser-workflows.md](browser-workflows.md)) | **2/2 PASS** (historical: Chrome `158.0.8127.108` & Edge `158.0.4370.61`, `ignoreHTTPSErrors: false`, 380/380 findings across 19 pages, 3 viewports, HCM timezone, `>20` pagination) |
| T036 Upstream BM1/D100 Integration (`phase-4-registration-integration.spec.ts`) + Live E2E (`phase-4-scheduling.spec.ts`) | `7d10386` / `1ca7cc1` ([integration.md](integration.md)) | **3/3 PASS** (`40.61 s`) + **2/2 Chrome & Edge E2E PASS** (`53.1 s`, CA-trusted `https://localhost:9443`) — historical pre-`3b5ce0a` |
| T037 D090 Scale Fixture (`prepare-phase4-scheduling.cjs`) + HQ-01 20-VU 10-min k6 (`tests/performance/phase-4-scheduling.js`) | `1ca7cc1` ([scale-and-usability.md](scale-and-usability.md)) | Fixture **PASS** (20 clubs, 20 logos, 600 players/registrations, 380 matches, 25 adjustment requests); k6 `17,504` reqs, `0.00%` HTTP errors, `100%` correctness/paging (2/6 groups PASS at `100%`, 4/6 raw groups FAIL `>=95% <=2s` at `p95 = 2.35s–3.23s`) — **MARKED PASS BY EXPLICIT TEAM LEADER LOCAL-DEMO WAIVER (`2026-12-08`)** |
| T038 Scheduling Recovery Integration (`phase-4-recovery.spec.ts`) + Isolated Linux Restore Drill (`ops/backup/tests/phase-4-recovery.sh`) | `1ca7cc1` ([recovery.md](recovery.md)) | Integration re-verified PASS in Section B above; Linux UID `1000` drill **PASS** (exit `0` on `1ca7cc1`: same-set backup, negative probes, forced interrupted symlink restore, alternate-set reject, same-set `--resume`, fresh HTTP/media verification) |
| Prior PHASE 1–4 PostgreSQL & Browser Suites (`T001`–`T033`) | PR `#190`–`#203` ([t003-t007-foundation.md](t003-t007-foundation.md) through [t032-t033-history-recovery-ui.md](t032-t033-history-recovery-ui.md)) | Historical **PASS** (all impacted PHASE 1–3 contracts and PHASE 4 US1–US5 suites) |

## 3. Failures observed and resolutions

1. **Untracked leftover `frontend/tests/__setup_gate_probe__.spec.ts` and subsequent `pnpm test:unit` CPU-contention timeout**:
   - *Symptom*: Initial run had 25/25 real frontend files passing alongside the untracked leftover probe (`expect(true).toBe(false)`). After removing the leftover probe file, rerunning root `pnpm test:unit` exited `1` (`16/16` backend `135/135` PASS; `24/25` frontend `245/246` PASS, `1` transient `1000 ms` `findByRole` timeout in `phase-4-workspace-recovery.spec.tsx:778` `Slice 3a` while Jest and Vitest ran concurrently).
   - *Resolution*: Leftover probe removed; root `pnpm test:unit` is recorded honestly as **FAIL (`exit 1`) / PENDING clean `exit 0` rerun** (not PASS).
2. **`pnpm verify:commands` 2/10 `ETIMEDOUT` at `600,000 ms` on Windows**:
   - *Symptom*: `test rejects a frontend failure at the root` and `test rejects a backend failure at the root` hit `root-commands.test.mjs`'s hardcoded `600,000 ms` `spawnSync` timeout because single-worker Vitest on Windows (`--maxWorkers=1`) now runs 25 files / 246 tests in `714.73 s` (~11.9 min).
   - *Resolution*: Recorded honestly without altering `root-commands.test.mjs` out of scope; failure propagation of root `pnpm test:unit` was directly observed in item #1 above (`exit 1` on synthetic frontend failure), and all 8/8 `lint`/`typecheck`/`format:check`/`build` root probes passed.

## 4. Independent two-axis code review (`/code-review`) & convergence (`/speckit-converge`)

Review fixed point: `ebc5fbe` (`Merge pull request #205`) through `HEAD` (`4ae7de0`) + local working-tree diff. Two independent read-only `research` sub-agents ran in parallel without sharing context.

### Standards (`Standards Code Reviewer`)

- **Production/ops/test documented-standard compliance**: **0 violations** across `backend/src/scheduling/schedules.service.ts`, `backend/prisma/migrations/202612070001_phase4_restore_search_path/migration.sql`, `frontend/src/features/scheduling/*`, `ops/backup/*`, and T036–T038 test/fixture files.
- **Documented-standard sync finding (resolved in this increment)**:
  1. *(Hard — resolved)* Working-tree T037 waiver in `scale-and-usability.md` was initially ahead of `specs/004-phase-4-scheduling/tasks.md`, `context/README.md`, and `context/progress-checker.md`. **Resolved** in this same increment by synchronizing `tasks.md`, `context/README.md`, and `context/progress-checker.md` with the `2026-12-08` Team Leader local-demo waiver.
  2. *(Minor doc hygiene)* Historical committed status paragraphs in `context/*` retained `"local until committed/pushed"` wording; superseded by the new top-level T039–T040 status entry.
- **Fowler baseline smells (non-blocking judgement calls, recorded for future cleanup)**:
  1. *Duplicated Code*: Isolated path / symlink / `/var/lib/whistle` guard helpers repeated across `backend/scripts/prepare-phase4-scheduling.cjs`, `backend/tests/integration/phase-4-recovery.spec.ts`, and `ops/backup/tests/phase-4-recovery-preflight.cjs`.
  2. *Duplicated Code*: `SchedulesService.detail()` and `items()` share default `orderBy` and 5-field `stadium` select shapes.
  3. *Mysterious Name* & *Repeated Switches*: `ops/backup/set-format.py` `validate_phase3_inventory()` and repeated `scope` checks now cover `available-phase-4`.

### Spec (`Spec and Convergence Reviewer`)

- **Missing / partial**:
  1. `SC-010` (`specs/004-phase-4-scheduling/spec.md:199`): Raw 20-VU k6 failed 4/6 groups (`p95 = 2.35s–3.23s`); marked PASS under explicit `2026-12-08` Team Leader local-demo waiver with raw metrics preserved.
  2. `T037` waiver sync in `tasks.md` / `context/*` and `T039`–`T040` docs: **Resolved** in this increment.
- **Scope creep**: **None.**
- **Implemented but wrong**: **None.**

### Convergence (`/speckit-converge`)

- **Outcome**: **Converged — zero buildable codebase gaps** (`tasks.md` has no appended Convergence phase).
- **Summary metrics**:
  - Functional Requirements checked: **38 / 38** (`FR-001`–`FR-038`) — 0 buildable gaps.
  - Success Criteria checked: **11 / 11** (`SC-001`–`SC-011`) — 9 PASS, 1 PASS with Team Leader local-demo waiver (`SC-010`), 1 ready for Team Leader acceptance (`SC-011`).
  - User Stories / Scenarios checked: **5 / 5 stories, 28 / 28 scenarios** (`US1`–`US5`) — 28 covered.
  - Plan decisions & source areas checked: **9 / 9 areas + D101–D103** — all verified present.
  - Constitution Principles checked: **5 / 5** (Principles I–V) — satisfied.
  - Findings by gap type / severity: **0 buildable gaps** (`CRITICAL: 0`, `HIGH: 0`, `MEDIUM: 0`, `LOW: 0`).
