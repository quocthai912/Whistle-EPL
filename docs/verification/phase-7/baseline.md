# PHASE 7 · UC22 setup baseline

T001 · #396 · FR-001, FR-022, SC-005 · 2026-12-28

## Decision and revision

Setup may proceed on `chore/phase-7-implementation-setup` at
`459a862d468ba1d271f75b485fec83f6145a07ab` (PR #453). The Team Leader's
implementation request covers T001–T003 only. The tree was clean at entry.

- [G0 and dependencies](../../../context/progress-checker.md) record v1 approval
  on 2026-10-24 and v2 through Q98 on 2026-10-26. [Q148-A](../../../context/README.md#q148---phase-7-final-shared-understanding)
  settled UC22 preparation through D137. The separate [approval register](../../../specs/007-phase-7-season-reports/approval.md)
  records approval of the Specification, reviewed Plan and 57 Tasks on
  2026-12-28, with #396–#452 and 68 dependency links. T001 has no task
  predecessor. T002 and T003 each depend only on T001.
- The reviewed drafts included changes outside base `c6bce91`. Before
  marking tasks, `git diff --stat 539f8106679097b0ac6a5f40387d8465d6634564 HEAD -- specs/007-phase-7-season-reports`
  showed only additions to approval.md. All ten delivered files match the
  registered delivery revision. The requirements checklist passed 16/16.
- PHASE 1 (session, authorization and audit), PHASE 2 (season, regulations
  and lifecycle) and PHASE 5 (official pointers, D083 statistics and
  correction holds) are COMPLETED. Retain the PHASE 5 demo limits. PHASE 6
  supplies public regression surfaces and has local demo evidence only.
  Neither demo establishes reference performance for UC22.

## Limits and subsequent gates

The [open register](../../../context/open-decisions.md), [readiness §§10–14](../../../context/phase-7-readiness.md)
and [approved plan](../../../specs/007-phase-7-season-reports/plan.md) leave no
unresolved business decision blocking these setup tasks.

| Reference | Limit |
| --- | --- |
| O05 | Q=4 and R=3 are test values. Require actual approved UC06 seasonal configuration for operations. |
| O06 | Historical reference settled by the [result rules](../../../context/use-cases/results.md) and [publication rules](../../../context/use-cases/publication.md). Verify personal goals, goalkeeper eligibility, clean sheets and ties against independent examples. |
| O07 | Historical authority question settled by [access rules](../../../context/design/access-control.md) and UC22. Require an active assigned Season Manager in scope even for downloads. Closed allows eligible reads and exports only. Recheck Open, authority, scope, revision and sources on writes. Exclude preparers, editors and delegates from approval. |
| O11 | Actual versioned BM5 workbooks, safe values and preservation checks remain due. Dependency installation proves no report. |
| O13 | Keep real workload and asset measurements open, including HQ-04 ≤5 s for each complete 380-match report. |
| O16 | Original PDF unavailable locally. Preserve [provenance](../../../context/sources.md), BM5 pp.9–10 and UC22 p.128. No fresh PDF comparison. |

Use the approved model, workbook contract, resource controls and fixture
plan for subsequent tasks. Upgrade/restore proof and isolated fixtures remain
outstanding. Require T002 layout approval before UI implementation and both
T002 and T003 before T004. SC-005 still requires direct denial, revocation,
retry, concurrency, audit rollback and zero partial download evidence.

## D098

[Policy](../../../context/design/architecture.md#d098---required-ci-and-protected-integration-branches)
and [workflow](../../../.github/workflows/ci.yml) checked locally. No workflow
diff from PHASE 6 `fb5d1ba`. PRs to development/main and pushes to main
retain Ubuntu 24.04 and Windows 2025 source/unit jobs (frozen dependencies,
native checks, Prisma, lint, types, nonmutating formatting, tests and builds),
PostgreSQL 17 integration including isolated PHASE 6 suites, and Required CI
gate. Preserve protected branches and authorized human merge. See the
[protection record](../phase-1/branch-protection.md) for historical evidence.
No live ruleset or hosted run verified here. Local setup checks do not
establish CI, browser, security, load, recovery or Phase acceptance.

## T003 · #398 · FR-012 / SC-002

Local Windows x64, Node 24.14.0, pnpm 10.33.2. Before the backend pin,
CommonJS `require('exceljs')` failed with MODULE_NOT_FOUND. After adding
exactly 4.4.0 to backend dependencies and updating pnpm-lock.yaml:

| Check | Observed result |
| --- | --- |
| `pnpm install --frozen-lockfile --store-dir D:/.pnpm-store` | Passed using the existing workspace store. Resolution skipped, lockfile up to date. |
| `pnpm verify:native` | Passed for argon2 and sharp. |
| `pnpm --filter @whistle-epl/backend build` | TypeScript CommonJS build passed. |
| Backend Node CommonJS smoke check | Loaded 4.4.0, wrote “Mùa giải” to BM5.1!A1 using xlsx.writeBuffer(), loaded the bytes into a second Workbook and asserted the original string twice across two runs. |

pnpm reported deprecated transitive dependencies and skipped build scripts for
@parcel/watcher and unrs-resolver. No script permissions changed. This smoke
check covers library compatibility only. Report correctness and HQ-04 remain open.
