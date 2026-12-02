# PHASE 4 T008–T012 Draft preparation

Original assessment: 2026-12-02 (Asia/Bangkok), review base `0d34515a5326f50d40069712cf39a3925864976e` and the then-uncommitted/untracked candidate. That exact tested implementation is now verified published at [556e5b28bb87c7a208b55daffdc6d9f648c30f69](https://github.com/quocthai912/Whistle-EPL/commit/556e5b28bb87c7a208b55daffdc6d9f648c30f69) on `refs/heads/feat/phase-4-scheduling-drafts`. [Publication evidence](t008-t012-publication.md) distinguishes the original test snapshot, live publication and new local synchronization edits; no merge, deployment, hosted CI or PHASE acceptance is claimed.

**Status: implemented, locally verified and published.** T001–T012 (12/40) are published; PHASE 4 remains `IN_PROGRESS`, with T013–T040 pending. Issues #156–#160 were read back CLOSED/COMPLETED with all 6/6 criteria checked, `completed` present, `ready-for-agent` absent and one verified evidence comment per Issue. The [source and result manifest](t008-t012-drafts.json) preserves the original tested identities. New documentation synchronization edits remain local until separately committed/pushed.

## Scope and confirmed test interfaces

The Team Leader requested T008–T012 and explicitly confirmed these three seams on 2026-12-02: pure `generateFixtures`, pure `validateSchedule`, and Draft HTTP endpoints with actual PostgreSQL. The Team Leader also confirmed working-tree review against the base above without an automatic commit. Existing `requirements.md` passed 16/16; no checklist marker was edited. Issues #156–#160 were fetched read-only and matched the approved task definitions.

| Tasks | Requirements | Implemented behavior / evidence |
| --- | --- | --- |
| T008–T009 | FR-004–006; SC-001 | Pure CIRCLE_V1; normalized business-code order, retained ordered IDs, exact circle/index parity and rotation, corresponding reversed second-leg rounds. Every even N=4..20, full counts/appearances/home-away/directed-pair invariants, unsupported formats/counts, duplicate/invalid/sparse inputs. No calendar/fairness optimization. |
| T010–T011 | FR-006/007/009/013–018/035; scoped SC-003/004 | Complete structure/allocation findings; half-open Club and buffered Stadium intervals; each other season's own frozen parameters; whole affected-set replacement permits swaps. Missing/past Draft values remain correctable. Strict UTC parsing, Vietnam-local advisory date warnings, future equality rejection, stable ordering and all 380 fixture groups. Authorized conflicts include labels/intervals; inaccessible seasons expose only generic occupied-resource findings. |
| T012 | FR-001–010/014–018/028/029 | Authorized seasonal selector, version/detail/item/history reads, generation, sparse allocation-only patch, explicit regeneration, copied terminal-version successor and full saved-content validation. Reuses existing HTTP execution, due-rule resolution, ordered locks, final authority checks and caller transaction. No submission/decision/publication workflow is introduced. |

## Persistence and execution

Generation binds the current approved same-season BM1/application-version/home-ground references and effective regulation. It requires the configured number of distinct currently available Clubs and grounds, without replaying intake windows or requiring a full playing roster. Generation order and method are saved separately from typed fixture/basis rows.

Sparse patches preserve omitted fields; explicit null clears an allocation. Malformed fields, timestamps, IDs, duplicates and unknown items reject before effects. Missing/conflicting allocations remain saveable. Successful edits increment technical revision and retain actual contributors. Lists use stable ordering, allowlisted filters and page sizes 20/50/100; validation filtering observes the complete saved set before paging.

Regeneration requires an editable initial Draft, exact revision, replacement confirmation and normalized nonblank reason. It creates a successor with new item IDs, cleared entered time/venue and fresh home-ground suggestions, while the predecessor stays readable. Copy mode accepts an eligible Returned/Withdrawn/Rejected predecessor without selectedClubIds, retains structure/allocations and inherits actual contributors. An active Draft/Pending or initial approval blocks an incompatible successor. Existing history/schema/migrations are retained.

Audit records and business rows/current pointers share one transaction. Item updates retain safe before/after time/venue fields. Regeneration/copy history binds predecessor/successor and reason. Independent HTTP reads verify rollback after an injected PostgreSQL audit failure following new-item/pointer writes. Two competing initial generations yield one Draft and one state conflict.

## Verification

Actual runtime: Node `24.14.0`, pnpm `10.33.2`, PostgreSQL `17.11` on the existing Docker isolated test container. Target: `127.0.0.1/whistle_test_phase4_review_938a1690`. Existing isolation/reset/clock guards remain enabled. Upstream UC06/BM1 setup uses real HTTP workflows. Controlled Pending/Returned rows test T012 copying only; they do not prove the deferred T017 decision workflow. The 20-Club case explicitly permits 90 seconds for its complete upstream setup and 380-item operations; existing default integration timeouts are unchanged.

| Check | Result |
| --- | --- |
| Final pure generator/validator suites | PASS — 39/39 tests, 2 suites |
| Focused Draft PostgreSQL suite | PASS — 8/8 tests, including real 20-Club/380-fixture save/reload/replace/validate, 97.487 s |
| Complete PostgreSQL integration regression | PASS — 46/46 suites, 303/303 tests, 718.619 s; exit 0, no skipped cases or OOM |
| Root unit regression | PASS — backend 127/127 (15 suites), frontend 111/111 (19 files), total 238/238; exit 0 |
| Root lint/typecheck/build/Prisma/format/native gates | PASS — all six commands exit 0 |

Safe raw logs are retained under ignored `.verification/phase4-drafts/`. Commands use the existing `.verification/phase4-review-remediation/environment.ps1` to activate the pinned local toolchain and isolated target; credentials are neither printed nor copied here.

```powershell
pnpm --filter @whistle-epl/backend test:unit --runTestsByPath tests/unit/phase-4-fixture-generator.spec.ts tests/unit/phase-4-schedule-validation.spec.ts
pnpm --filter @whistle-epl/backend test:integration --runTestsByPath tests/integration/phase-4-drafts.spec.ts
# NODE_OPTIONS=--max-old-space-size=2240, unchanged baseline memory cap
pnpm --filter @whistle-epl/backend exec node --expose-gc node_modules/jest/bin/jest.js --config jest.integration.config.cjs --runInBand --logHeapUsage
pnpm lint
pnpm typecheck
pnpm build
pnpm db:validate
pnpm format:check
pnpm verify:native
pnpm test:unit
```

The red→green history includes initially absent modules/routes, unsupported/duplicate generator inputs, interval/buffer conflicts, cross-season occupancy, missing/full-set/time/structure validation, sparse patch, regeneration and returned copying. Independent review produced additional red regressions for partially sparse Club arrays, missing read/filter contracts and letter-containing UUID case comparisons; all are corrected. Earlier setup/placement/intermediate-format failures and overlapping exploratory focused invocations are excluded from final passing evidence. The final focused Draft run is serial; complete integration runs serially on the isolated mutable target. Expected injected-fault safe-error log entries are not successful business writes.

## Standards

Independent read-only Standards review: zero remaining findings. Dense Club traversal and UUID canonicalization fix both reported input-validation issues; the optional method-name suggestion is addressed by `createDraftVersion`. No reviewer ran database tests or changed candidate files.

## Spec

Independent read-only Spec review: zero remaining findings. Safe basis/descriptors/actions/drift in detail, the seasonal selector, complete validation-state filtering, page-size allowlists, authorized historical conflict labels and UUID comparisons resolve all reported gaps. T013–T040 are outside the implementation scope.

## Scoped convergence

Checked all five selected tasks, the in-scope portions of 19 FRs, three SCs, five US1 scenarios, seven buildable Plan decisions and all five Constitution principles. No remaining implementation gap was found for T008–T012. Convergence makes no task-file write and appends no empty or duplicate task section. This is a scoped result, not a claim that the entire PHASE 4 specification is implemented: submission/approval/publication/freeze, UC14, UI/browser/load/recovery and acceptance remain under the existing later tasks.

No `.specify/extensions.yml` exists, so before/after implementation and convergence hooks are not registered.
