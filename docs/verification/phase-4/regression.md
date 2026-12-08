# PHASE 4 Final Regression, Independent Review & Convergence — T039

Date: `2026-12-08` (Asia/Bangkok).
Branch: `chore/phase-4-final-acceptance` (HEAD `4ae7de06914b9ce06ac73b739eaa3e733b259b08`, `Merge pull request #206 from quocthai912/test/phase-4-integration-verification`; review base `ebc5fbe`).
Task: **T039** (Issue `#187`). Trace: `FR-038`, `SC-011`.

## 1. Execution environment

- **Host**: Windows x64, workspace-local toolchain (`.verification/tools/`): Node `v24.14.0`, pnpm `10.33.2`, Prisma `7.10.1`, Python `3.13`.
- **Docker / PostgreSQL availability during `2026-12-08` run**: Docker Desktop daemon was not running on this host (`open //./pipe/dockerDesktopLinuxEngine: The system cannot find the file specified`). Zero backend, frontend, migration, or ops source files changed after merged `4ae7de0`; therefore, live PostgreSQL 17.11 integration, Chrome/Edge E2E, Linux `phase-4-recovery.sh` drill, and HQ-01 k6 evidence are cited directly from their executed `4ae7de0` / PR #204–#206 records without fabricating new database runs.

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
| `pnpm test:unit` | **PASS** (real suites) | Backend: **16/16 suites, 135/135 tests PASS**. Frontend: **25/25 real test files, 246/246 tests PASS** (**381/381 total real unit tests**). *(See Failure & Resolution #1 below regarding an untracked leftover probe file removed after the run.)* |
| `pnpm verify:commands` | **8/10 PASS, 2/10 `ETIMEDOUT` (`600 s`)** | All 8 `lint`, `typecheck`, `format:check`, and `build` root-failure probes passed for both frontend and backend (`15.4–37.1 s`). Both `test` probes timed out at `root-commands.test.mjs`'s hardcoded `600,000 ms` limit because single-worker Windows Vitest (`25` files / `246` tests) takes `714.73 s`. *(See Failure & Resolution #2 below.)* |
| `python -m unittest discover -s ops/backup/tests` (`pnpm test:ops`) | **PASS** | **23/23 tests PASS** (`5.299 s`, exit `0`), including `available-phase-4` 20-migration / 59-table inventory and fail-closed target preflight guards |

### B. Executed live PostgreSQL 17.11, Chrome/Edge E2E, Linux Ops & HQ-01 evidence (pinned to unchanged code at `4ae7de0` / PR #204–#206)

| Suite / Gate | Source Record | Outcome |
| --- | --- | --- |
| T034 HTTP Security & Races (`phase-4-security.spec.ts`) | [browser-workflows.md](browser-workflows.md) | **22/22 PASS** on isolated PostgreSQL `17.11` |
| T035 Real Chrome & Edge Full Workspace (`phase-4-workspace.spec.ts`) | [browser-workflows.md](browser-workflows.md) | **2/2 PASS** (Chrome `158.0.8127.108` & Edge `158.0.4370.61`, `ignoreHTTPSErrors: false`, 380/380 findings across 19 pages, 3 viewports, HCM timezone, `>20` pagination) |
| T036 Upstream BM1/D100 Integration (`phase-4-registration-integration.spec.ts`) + Live E2E (`phase-4-scheduling.spec.ts`) | [integration.md](integration.md) | **3/3 PASS** (`40.61 s`) + **2/2 Chrome & Edge E2E PASS** (`53.1 s`, CA-trusted `https://localhost:9443`) |
| T037 D090 Scale Fixture (`prepare-phase4-scheduling.cjs`) + HQ-01 20-VU 10-min k6 (`tests/performance/phase-4-scheduling.js`) | [scale-and-usability.md](scale-and-usability.md) | Fixture **PASS** (20 clubs, 20 logos, 600 players/registrations, 380 matches, 25 adjustment requests); k6 `17,504` reqs, `0.00%` HTTP errors, `100%` correctness/paging (2/6 groups PASS at `100%`, 4/6 raw groups FAIL `>=95% <=2s` at `p95 = 2.35s–3.23s`) — **MARKED PASS BY EXPLICIT TEAM LEADER LOCAL-DEMO WAIVER (`2026-12-08`)** |
| T038 Scheduling Recovery Integration (`phase-4-recovery.spec.ts`) + Isolated Linux Restore Drill (`ops/backup/tests/phase-4-recovery.sh`) | [recovery.md](recovery.md) | Integration **PASS** + Linux UID `1000` drill **PASS** (exit `0`: same-set backup, negative probes, forced interrupted symlink restore, alternate-set reject, same-set `--resume`, fresh HTTP/media verification) |
| Prior PHASE 1–4 PostgreSQL & Browser Suites (`T001`–`T033`) | [t003-t007-foundation.md](t003-t007-foundation.md) through [t032-t033-history-recovery-ui.md](t032-t033-history-recovery-ui.md) | All impacted PHASE 1–3 contracts and PHASE 4 US1–US5 suites **PASS** |

## 3. Failures observed and resolutions

1. **Untracked leftover `frontend/tests/__setup_gate_probe__.spec.ts` during `pnpm test:unit`**:
   - *Symptom*: All 25 real frontend test files (`246/246` tests) passed, while the untracked synthetic probe file (`expect(true).toBe(false)`) left by a prior interrupted `verify:commands` run failed as expected (simultaneously confirming that root `pnpm test:unit` propagates frontend failures with exit code `1`).
   - *Resolution*: Removed the untracked leftover file (`Remove-Item frontend\tests\__setup_gate_probe__.spec.ts -Force`); verified clean working tree.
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
