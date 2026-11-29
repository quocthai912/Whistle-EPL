# PHASE 4 dependency baseline — T001

## Current outcome — T001/T002 implementation resumed, 2026-11-29

The earlier setup stop recorded below has been resolved for this increment. Accepted ancestry/source inspection, actual migrated PostgreSQL schema and upstream contract/media regression are verified. The selected increment is verified published at `a5bb0910d8221af9a900c43c1c416529850176cd` on live `refs/heads/chore/phase-4-implementation-setup`; all seven published blobs preserve the tested implementation. Issues #149/#150 are verified CLOSED/COMPLETED, with 3/3 AC checked and labels reconciled; see [publication evidence](t001-t002-publication.md). PHASE 4 acceptance and all later tasks remain separate.

Current environment: Windows, Node `24.14.0`, pnpm `10.33.2`, Prisma `7.10.1`, PostgreSQL `17.11` Debian image pinned to `sha256:839fbb5a4942a7758dd93e18b42ea5649807491a0545b5eeeb8f0b8bb11857a5`. Container `whistle-phase4-tests`, label `whistle.environment=isolated-phase4-test`, volume `whistle-phase4-test-data` on Docker's D-drive storage, bind `127.0.0.1:55444`. Dedicated databases: `whistle_test_phase4_integration`, `whistle_test_browser_phase4`, `whistle_test_phase4_restore`; 16 accepted migrations applied independently to all three. Credentials are omitted, held in ignored local configuration with the password file restricted to the current user. No operational target was used.

Fixture interface: `setupPhase4SchedulingFixture()` registers per-test database/media reset, the fixed trusted clock `2026-08-10T10:00:00.000Z`, and existing distinct staff roles through the guarded PHASE 3 harness. `prepareSeason(N)` performs actual UC06 regulation creation/submission/independent approval, creates player/club/stadium masters and performs UC08 BM1 receipt/submission/independent approval over HTTP. `resetPhase4Fixtures` exports the existing guarded reset requiring explicit acknowledgement. These fixtures are test-only imports, never startup seeds; the small four-club smoke dataset is not the D090 20-club/600-player scale dataset assigned to later verification.

Commands run from repo root with protected `NODE_ENV=test`, `TEST_DATABASE_URL`, `E2E_TEST_DATABASE_URL`, `RESTORE_TEST_DATABASE_URL` configured as above:

```powershell
# Once per isolated target, set DATABASE_URL to that verified target for these commands only.
pnpm db:migrate
pnpm db:status
# Unset DATABASE_URL before integration tests to avoid overlap with the operational-target guard.
pnpm --filter @whistle-epl/backend exec jest --config jest.integration.config.cjs --runInBand --runTestsByPath tests/integration/schema.spec.ts tests/integration/phase-3-phase-2-contracts.spec.ts
pnpm --filter @whistle-epl/backend exec jest --runInBand --runTestsByPath tests/unit/local-media-store.spec.ts
pnpm --filter @whistle-epl/backend exec jest --config jest.integration.config.cjs --runInBand --runTestsByPath tests/integration/phase-4-fixtures.spec.ts
pnpm --filter @whistle-epl/backend exec jest --runInBand --runTestsByPath tests/unit/phase-4-fixture-guards.spec.ts
pnpm --filter @whistle-epl/backend exec tsc --noEmit
pnpm exec tsc -p tests/e2e/tsconfig.json
```

Schema/upstream contracts: **21/21 PASS** (196.501 s). Media regression: **2/2 PASS** (8.704 s). Final PHASE 4 fixture suite: **2/2 PASS** (18.929 s); reset admission guards: **2/2 PASS** (22.514 s). Backend and E2E TypeScript checks passed. Scoped ESLint and Prettier checks of all five new/changed TypeScript files passed (exit 0). The unchanged pg client emitted its existing concurrent-query deprecation warning; it was not suppressed. Independent Standards and Spec reviewers reported **0 remaining findings** for this increment; the current-outcome documentation reconciliation was also reviewed. T001/T002 are checked in tasks.md and published. Issues #149/#150 are verified CLOSED/COMPLETED, with 3/3 AC checked and labels reconciled; see [publication evidence](t001-t002-publication.md).

Verified implementation SHA-256 identities:

| File | SHA-256 |
| --- | --- |
| `backend/tests/fixtures/phase-4-scheduling.ts` | `8195e6081b4efd99a5af79a469b1fb88d5b9664e6b01bd8a88ea460d5bc40ab3` |
| `backend/tests/integration/phase-4-fixtures.spec.ts` | `54fa761d7cb2503709ba3fe6db426e57fc844a3c9811c6575232a1025fddbfaf` |
| `backend/tests/unit/phase-4-fixture-guards.spec.ts` | `63e2e60470e79f63ab4321bc52a149cdccea3e834563baf2d0bfc29fd17019b2` |
| `playwright.config.ts` | `b010b7c09eb24100c3d4f7d66e6fa5fe81b611cb7c206cad15dc27528375a2ea` |
| `tests/e2e/phase-4-environment.spec.ts` | `24994480d6a65a870873412172523285878db6bc7ed021904f6c28930738d7df` |

Browser runner verification used `NODE_ENV=test`, the dedicated browser database, `E2E_BASE_URL=https://localhost:55443` and `E2E_RESET_ACK=RESET_ISOLATED_TEST_DATABASE`:

```powershell
pnpm exec playwright test tests/e2e/phase-4-environment.spec.ts --list
pnpm exec playwright test tests/e2e/phase-4-environment.spec.ts
```

Test-first evidence: before fixture implementation the integration suite failed with missing module TS2307; after implementation its first actual workflow case passed. An initial assertion mistakenly used `approvedVersionId`; it was corrected to the existing HTTP contract's `currentAcceptedVersionId`, with no production-code change. Before adding `**/phase-4-*.spec.ts`, discovery returned `No tests found` (exit 1); after registration the runner executed **2/2 PASS** on installed Chrome and Edge (13.9 s), verifying their channels and disabled trace/screenshot/video/credential-DOM capture. This smoke launches browsers without navigating to the configured origin; it does not claim a running trusted HTTPS application or any Scheduling UI journey. Actual HTTPS/UI, scale, recovery drills and full regression remain with later tasks.

Scoped reconciliation: T001/T002 were checked against their task obligations, FR-038 and SC-009/011; T003–T040 remain existing planned work. No whole-feature convergence or duplicate convergence tasks are claimed. No extension hooks exist (`.specify/extensions.yml` absent). All historical Phase checklist markers and operational/later-Phase inputs are preserved.

## Historical setup assessment and provisioning record

Everything below records the earlier blocked state and its remediation chronologically. Its STOP/pending statements are historical and are superseded by the current outcome above.

Assessment: 2026-11-29 (Asia/Bangkok). Task: [T001](../../../specs/004-phase-4-scheduling/tasks.md), Issue [#149](https://github.com/quocthai912/Whistle-EPL/issues/149). Trace: FR-002/003/034/038, SC-008/011.

**Provisioning follow-up, same date:** The user authorized downloading tools and explicitly approved Administrator installation of Docker/WSL, including system services and WSL/network changes. Node `24.14.0` was downloaded from the official distribution as a workspace-local ZIP and checked against its published SHA-256 list; pnpm `10.33.2` was installed under ignored `.verification/tools/`. Run `. ./.verification/tools/activate.ps1` from the repository root to select this toolchain for the current PowerShell process. `pnpm install --frozen-lockfile` completed successfully (808 packages, exit 0); manifests and lockfile remain unchanged. Prisma Client `7.10.1` generation subsequently succeeded. The original host observations below describe the initial gate assessment; workspace toolchain/dependency absence has now been remedied, while the isolated database/HTTPS gate remains unresolved. Chrome and Edge executable paths were found on this host. Docker Desktop's official installer was downloaded and its Authenticode signature verified as Valid, signer Docker Inc; installation attempts returned exit 1 and no installed Docker directory was found. No successful Docker/WSL or database provisioning is claimed.

**Outcome: STOP — environment drift; dependency gate not cleared.** Source inspection is recorded below, but this host cannot currently reproduce the accepted isolated baseline. T001 remains unchecked pending environment reconciliation and scoped execution. T002 depends on T001 and has not been implemented. No test, migration, fixture reset, application startup, commit, push, Issue completion or PHASE acceptance is claimed.

Follow-up tool checks: `pnpm verify:native` passed on Windows x64 / Node `24.14.0`; backend `pnpm --filter @whistle-epl/backend run build` and subsequent `pnpm verify:client` passed (CommonJS PrismaClient / PrismaPg / pg construction, no database connection). An earlier client check failed because compiled output did not yet exist; building resolved it. The initial generation attempt overlapped final dependency linking and could not find `prisma`; the post-install generation succeeded. A sandbox build attempt failed on `realpath` with EPERM; execution outside that restriction succeeded. These are toolchain checks, not upstream integration acceptance.

WSL provisioning subsequently completed with installer exit 0; `wsl --version` reports WSL `3.0.5.0`, kernel `6.18.58.1-1`. `wsl --status` reports that WSL 2 cannot start because virtualization is not enabled and requests Virtual Machine Platform / firmware virtualization. The subsequent elevated `wsl --install --no-distribution` returned 0. `Win32_Processor` reports `VirtualizationFirmwareEnabled=False` on the Intel Core i5-8250U host. No reboot or BIOS change was performed. Docker retry still returned exit 1. Its verified installer is retained at ignored `.verification/tools/Docker-Desktop-Installer.exe` for a subsequent attempt after the virtualization prerequisites are satisfied. T001/T002 remain incomplete pending the actual isolated database environment.

Final host check: `HypervisorPresent=True`, Component Based Servicing `RebootPending=True`, Docker installed path absent, saved Docker installer signature Valid, manifest diff exit 0. Because a hypervisor is already present, the processor firmware flag alone does not establish that BIOS virtualization is disabled. Reboot first, then reassess WSL 2 before recommending firmware changes. The automatic approval reviewer initially rejected elevated Docker installation for missing explicit system-wide authorization; the user subsequently supplied that authorization, allowing the attempts recorded above.

**Post-reboot provisioning, 2026-11-29:** The user rebooted and requested downloads/storage on D because C was nearly full. Installer logs established the earlier failures were disk-space failures: extraction on C left less than the required 3278 MiB for installation. Setting TEMP/TMP only in the calling process did not propagate through elevation. A workspace-local ignored installation script set TEMP/TMP inside the elevated process to `D:\Docker\Temp`, with `--installation-dir=D:\Docker\Desktop --wsl-default-data-root=D:\Docker\wsl --backend=wsl-2 --no-windows-containers`. Installation then returned exit 0. Docker Desktop `4.100.1 (247138)`, Engine `29.9.3` (Linux amd64), Compose `v5.7.1` were observed. `docker desktop status` reports `running`; `wsl --list --verbose` reports `docker-desktop` Running / version 2. Both `D:\Docker\wsl\disk\docker_data.vhdx` and `D:\Docker\wsl\main\ext4.vhdx` exist, confirming large Docker disks reside on D. Configuration/log files still use Windows user directories on C.

After prepending `D:\Docker\Desktop\resources\bin` to PATH, `docker run --rm hello-world` pulled the official image, printed "Hello from Docker!" and exited 0; Compose version check also exited 0. The first run without the new PATH could not locate `docker-credential-desktop`; PATH correction resolved this. `.verification/tools/activate.ps1` now includes the Docker directory when installed. The historical duplicate installer at `C:\Users\Admin\AppData\Local\Temp\Whistle-Docker-Desktop-Installer.exe` was already absent when checked; no deletion was performed. Final free space was 1,820,831,744 bytes on C and 27,865,165,824 bytes on D. No application database, migration, fixture reset or upstream integration was performed by this installation check. T001's isolated database/HTTPS and current-tree regression obligations, and T002 implementation, remain pending.

## Execution identity and approved inputs

- Branch: `chore/phase-4-implementation-setup`.
- Initial HEAD / user-confirmed review base: `03ed148f1586b8f80f2ebabb9d14aed36b5b2003` (merge of PHASE 4 specification PR #189).
- Initial `git status --porcelain=v1`: empty.
- Prerequisite command: `.specify/scripts/powershell/check-prerequisites.ps1 -Json -RequireTasks -IncludeTasks` resolved `D:\SE104\Project\Whistle-EPL\specs\004-phase-4-scheduling`; available research, model, contracts, quickstart and tasks.
- `checklists/requirements.md`: 16 total, 16 checked, 0 unchecked. Checklist markers were read only.
- `.specify/extensions.yml`: absent; no before/after implementation hooks registered in that file.
- Issues #149 and #150 were read through `gh issue view 149 --json number,title,body,state` and `gh issue view 150 --json number,title,body,state`. Both are OPEN with unchecked Acceptance Criteria and match T001/T002, including T002's T001 blocker. The initial sandbox network attempt failed; the escalated read succeeded. No tracker writes were made.

The [approved specification](../../../specs/004-phase-4-scheduling/spec.md), [plan](../../../specs/004-phase-4-scheduling/plan.md), [verification matrix](../../../specs/004-phase-4-scheduling/verification.md), [quickstart](../../../specs/004-phase-4-scheduling/quickstart.md), [Context navigation](../../../context/README.md), [Phase ledger](../../../context/progress-checker.md), glossary and constitution govern this assessment. Document readiness does not clear this execution gate.

## Accepted ancestry

`git merge-base --is-ancestor <revision> HEAD` returned exit 0 for every revision below. These are local ancestry checks, not a fresh remote-publication verification or a rerun of historical tests.

| Phase | Accepted evidence revision | Evidence owner |
| --- | --- | --- |
| PHASE 1 | `ee5da91b1b8b8fdece641ed6b6790f7df9280093` application; `d9522fa4b7304151db0aecb928ac5a33759ae78b` test sources; `e35cceffd060440629af8a59df882d1a4af643a0` final viewport evidence | [PHASE 1 acceptance](../phase-1/acceptance.md), approved T048 on 2026-11-06 |
| PHASE 2 | `d3023cccfba28cd7c0b2e6946ab9f1b051ee6c59` | [PHASE 2 acceptance](../phase-2/acceptance.md), Team Leader acceptance on 2026-11-18 |
| PHASE 3 | `10452f65c481c3300bb94e31ca0b139d924a563a`; subsequent acceptance/tracker synchronization `65c3497d90305824a4ae3badaaae52ed91193013` | [PHASE 3 acceptance](../phase-3/acceptance.md), Team Leader acceptance on 2026-11-28 |

## Manifests, schema and post-acceptance differences

Direct SHA-256 comparison of current files against the historical manifests found:

- [PHASE 2 T025–T030 manifest](../phase-2/t025-t030-source.json): 3/9 exact matches; 6 changed files (`backend/scripts/prepare-phase2-lookup.cjs`, `backend/scripts/prepare-phase2-recovery.cjs`, `backend/tests/integration/phase-2-security.spec.ts`, `ops/backup/tests/phase-2-recovery.sh`, `tests/e2e/phase-2-masters.spec.ts`, `tests/performance/phase-2-club-lookup.js`). Subsequent history includes `2b77d82`, `cbe78e5`, `66f63dc`, `8d20e93` and `ac8cc10`; these historical hashes must not be represented as current-tree matches.
- [PHASE 3 T024–T026 manifest](../phase-3/t024-t026-source.json): 20/28 exact byte matches, 1 line-ending-only difference (`.npmrc`, historical CRLF versus current LF), and 7 changed files (`backend/tests/fixtures/committed-race.ts`, `backend/tests/integration/phase-3-cross-workflow.spec.ts`, `backend/tests/integration/phase-3-phase-2-contracts.spec.ts`, `ops/backup/tests/phase-3-recovery.cjs`, `ops/backup/tests/phase-3-recovery.sh`, `ops/backup/tests/test_phase_3_portraits.py`, `specs/003-phase-3-player-registration/tasks.md`). Later history includes `d4657f8`, `06b5370`, `75493df`, `a2e2644`, `65c3497` and `fc8bc50`. The older manifest is a milestone, not an assertion that these later changes were tested in its original run.

Compared with the final PHASE 3 publication `10452f6`, current manifests/lockfile, Prisma schema/migrations, Season & Regulations, Registry & Registration, Identity & Access, Platform, Scheduling and `app.module.ts` are unchanged (`git diff --exit-code ...` returned 0 for those paths). There are 16 migration directories, from `202610280001_identity_security` through `202611240001_phase3_correction_segment_nullable_regulation`. No scheduling or result tables have been added yet. Database installation/catalog parity remains unverified because no isolated database is configured.

Exact compatibility command, executed from the repository root with exit 0 and empty diff:

```powershell
git diff --exit-code 10452f6 HEAD -- backend/prisma package.json backend/package.json frontend/package.json pnpm-lock.yaml backend/src/season-regulations backend/src/registry-registration backend/src/platform backend/src/identity-access backend/src/scheduling backend/src/app.module.ts
```

The bounded executable/test change inventory below was obtained with:

```powershell
git diff --name-only 10452f6 HEAD -- backend/src backend/prisma backend/tests tests/e2e tests/performance ops package.json backend/package.json frontend/package.json pnpm-lock.yaml
```

The bounded executable/test diff after `10452f6` consists of four files: `backend/src/media/local-media.store.ts`, `backend/tests/unit/local-media-store.spec.ts`, `tests/e2e/phase-3-scale-usability.spec.ts`, and `tests/performance/phase-3-lookups.js`. Commit `8c66f3c` changes media `put` failure cleanup and verification suites; `a7f911b` and `495a78d` subsequently adjust the media test. Static inspection shows cleanup only targets a path created by the current exclusive `wx` write. This affects the upstream media implementation and requires regression evidence on the current tree before claiming accepted-tree equivalence; ancestry alone does not prove it passes.

Current working-file SHA-256 identities (recorded with `Get-FileHash -Algorithm SHA256`):

| File | SHA-256 |
| --- | --- |
| `backend/prisma/schema.prisma` | `e2586cae3a27faaa4cc60e415f12b2c451a78def8b5863e24fb9e58bc0c7d9f2` |
| `pnpm-lock.yaml` | `91bcea47dca2dd170074d0cebae012ab55aba62243ad7f266d2bb18f7be7e33c` |
| `package.json` | `8626c148a9cf3be79d35c911ceb75314cb7885a17f60086c40837fce1bee3d20` |
| `backend/package.json` | `014873416637bd4b017e4486b3f86f10936fa16b15b98250f0842eafad609565` |
| `frontend/package.json` | `ddea8183497c1d46c1852677e4495e07b3d1c64c0e7eb7561f1a4d58a4f66536` |

## Contract and source ownership inspection

| Seam / owner | Current source evidence and PHASE 4 obligation |
| --- | --- |
| Season lifecycle and due regulation basis | `season-regulations` owns Open/Closed, effective rule versions and activation. Existing registration execution uses these owners. T005 must reuse/extract that coordination without making Scheduling depend on registration workflow internals. Current files match the final PHASE 3 source. Runtime compatibility has not been exercised here. |
| Approved BM1 / corrected home ground | `registry-registration/club-applications.service.ts`, `club-application-corrections.service.ts`, typed case/version/editor relationships and `registration-dependency-facts.ts` retain PHASE 3 ownership. PHASE 4 must read current approved same-season participation and ground, without inventing a roster/intake prerequisite or silently moving existing Matches. |
| Shared Club/Stadium availability | Existing masters, `platform/master-availability.ts` and ordered `TransactionContext` resources own identity, discontinuation and new-use guards. Stadium master code already lives in `scheduling`; it does not implement UC13/UC14. |
| Dependency introduction | `app.module.ts` currently registers only `registryRegistrationDependencyModule`. `scheduleFreeze` expects `schedule_case`, `schedule_version`, `match` and writer `scheduling`. `officialResultFreeze` currently includes `match` with report-owned relations. T006/T007 must correct owned introduction versus shared prerequisite detection before adding/exposing actual scheduling capability. The absence of PHASE 4/5 providers is expected at this stage, not proof of complete closure/public readiness. |
| Transaction / receipt / clock | Existing Platform execution, ordered locks, receipts and trusted clock are reusable. Scheduling-specific group-8 lock kinds and receipt actions are absent, as expected until T005. No existing registration or delegation kind may stand in for them. |
| Reusable isolated fixtures | `isolated-target.guard.ts` requires test mode, explicit loopback port/name and separation from operations. `phase-3-fixtures.ts` supplies distinct targets, media isolation, reset and clock hooks. `phase-3-workflows.ts` supplies actual HTTP rule and BM1 decisions. T002 should reuse these rather than treat seeded approved rows as workflow acceptance. |
| Browser runner | `playwright.config.ts` explicitly discovers PHASE 2/3 but not PHASE 4. It retains `chrome`/`msedge`, serial workers, disabled trace/screenshot/video and the credential-DOM safeguard. Registering PHASE 4 belongs to T002 after this gate clears. |

## Current host and material blockers

| Check | Actual observation | Consequence |
| --- | --- | --- |
| Runtime / package manager | `node --version`: `v24.22.3`; `pnpm --version`: `11.25.0`. Both resolve from the Codex bundled runtime. Repo engines/packageManager require Node `24.14.0` and pnpm `10.33.2`; `.npmrc` has `engine-strict=true`. | Material toolchain drift; do not disable engine enforcement or change approved pins to make this host pass. |
| Installed dependencies | Root `node_modules` and `backend/src/generated/prisma/client.ts` both absent. | No installed-stack, generated-client, build or Jest result can be claimed. |
| Isolated environment | No `TEST_DATABASE_URL`, `E2E_TEST_DATABASE_URL`, `RESTORE_TEST_DATABASE_URL`, `E2E_BASE_URL`, `MEDIA_ROOT`, `DATABASE_URL` or `NODE_ENV` variables present; only the root `.env.example` was found by root/backend `.env*` inspection. | No positively identified integration/browser/restore target or media root; do not migrate/reset an inferred target. No URL/credential is recorded. |
| Database/container commands | `docker` and `psql` unavailable through `Get-Command`; `docker ps` could not execute. Standard `C:/Program Files/PostgreSQL` / `Docker` paths were not found. Service enumeration was denied by the host, so this does not prove no installation exists elsewhere. | PostgreSQL version, migration status, container readiness and actual isolation remain unverified. |
| Browser environment | No isolated HTTPS origin configured. Browser versions were not inspected or executed. | No Chrome/Edge workflow/discovery result. |

Ignore review: existing `.gitignore`, `.dockerignore`, `.prettierignore` and flat ESLint ignores cover dependencies, generated output, verification storage and environment secrets as applicable. Workspace packages are private; no publishing `.npmignore` is needed. No ignore file was changed.

## Resume conditions and retained gates

1. Make the pinned Node `24.14.0` and pnpm `10.33.2` available for this workspace, preserving manifests and lockfile. Install with `pnpm install --frozen-lockfile` and verify the actual installed stack/native client using the repository commands.
2. Configure positively identified disposable PostgreSQL `17.11` targets and protected test environment; integration, browser and restore targets must remain distinct. Provide isolated media/reset acknowledgement and trusted local HTTPS for browser work. Never derive a production target from this report.
3. Verify migration/schema state against the selected isolated database. Run the relevant current-tree upstream contract/media regression checks, recording exact commands/results and resolving failures before clearing T001. Follow the [validation guide](../../../specs/004-phase-4-scheduling/quickstart.md) for the wider gates when their scope is implemented.
4. Resume T002 with the user-confirmed seams: fixture guard/reset/clock and real upstream BM1 preparation; Playwright suite discovery with actual Chrome/Edge and disabled credential-bearing capture. The user confirmed review of uncommitted changes against `03ed148`. No new tests were written before the stop.

Keep both task checkboxes and Issue Acceptance Criteria unchecked while this gate is unresolved. Whole-feature convergence was not run: implementation stopped in setup, with T003–T040 already describing unbuilt work. No duplicate convergence tasks are appended. Operational O03/O07/O08/O10 and the retained O12–O14, live human TD-01 and later-Phase release/acceptance inputs remain owned by Context; this report does not resolve them or change any Phase status/checklist.
