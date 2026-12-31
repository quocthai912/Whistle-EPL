# PHASE 7 · T054 Disposable migration upgrade and D088 restore

This record covers [T054](../../../specs/007-phase-7-season-reports/tasks.md) (Issue [#449](https://github.com/quocthai912/Whistle-EPL/issues/449))
executed in [`backend/tests/integration/phase-7-upgrade.spec.ts`](../../../backend/tests/integration/phase-7-upgrade.spec.ts).
Phase acceptance remains open.

## Environment & Execution

- **Branch / Base**: `test/phase-7-security-regression-recovery` from `b76ff8f`.
- **Runtime**: Windows, Node `24.14.0`, pnpm `10.33.2`, PostgreSQL `17.11` (disposable container `whistle-p7-t052-pg` on loopback port `55754`, isolated test database `whistle_test_phase7_integration`; credentials redacted).
- **Command**:
  ```powershell
  $env:NODE_ENV = 'test'
  $env:REQUIRE_PHASE7_INTEGRATION = 'true'
  $env:PHASE7_PG_CONTAINER = 'whistle-p7-t052-pg'
  $env:PHASE7_REQUIRE_PG_RESTORE = '1'
  # TEST_DATABASE_URL points to isolated /whistle_test_phase7_integration; DATABASE_URL and E2E_TEST_DATABASE_URL unset
  pnpm.cmd --filter @whistle-epl/backend run test:integration --runTestsByPath tests/integration/phase-7-upgrade.spec.ts --testTimeout=240000
  ```
- **Final Result**: **PASS — 3/3 tests (79.398 s on PR #459 remediation rerun; initial run 145.917 s)**. Zero production source or migration changes were needed.

## Verified Cases

| # | Test | Duration | Status |
| --- | --- | ---: | --- |
| 1 | Clean install and staged pre-Phase-7 upgrade preserve legacy rows, scoped editors and holds | `45,796 ms` | PASS |
| 2 | Preflight halts cleanly on duplicate active summary, malformed snapshot, and orphan ranking reference | `35,744 ms` | PASS |
| 3 | D088 `pg_dump -Fc` / `pg_restore --exit-on-error` preserves ranking, nonempty order IDs, scoped editors, legacy rows, holds and empty `search_path` guards | `15,971 ms` | PASS |

### Preflight Diagnostics

Direct SQL execution of `backend/prisma/migrations/202612280002_phase7_summary/migration.sql` against each seeded fault database emitted exact SQLSTATE `23514` matching `/Preflight failed:/`, and `prisma migrate deploy` halted without deleting existing `season_summary_version` rows:

- `duplicate-live`: rejected two concurrent active (`DRAFT` + `SUBMITTED`) versions for the same summary case.
- `malformed-snapshot`: rejected non-conforming `source_snapshot` JSON payload.
- `orphan-ranking-ref`: rejected nonexistent `rankingResolutionVersionIds` entry.

### D088 `pg_dump` / `pg_restore` Before & After Reconciliation

Exact output emitted by the passing D088 run (`pg_dump -Fc` and `pg_restore --exit-on-error` executed via disposable PostgreSQL 17.11 container):

- **SHA-256 Digest (PR #459 remediation rerun, before & after)**: `7c32e4481a1ef938a3634acacb08366634a54087fcbd1abbdb9783f90a834dcf` (exact match; initial run digest was `09dcecf151fb3b4f1956cd2528cc375c021aba26e01676457dc7a4afdcd8aa34` on a separate disposable seed)

| Table | Before Restore | After Restore |
| --- | ---: | ---: |
| `ranking_obligation` | 1 | 1 |
| `ranking_resolution_case` | 1 | 1 |
| `ranking_resolution_version` | 1 | 1 |
| `ranking_resolution_version_editor` | 2 | 2 |
| `ranking_resolution_club` | 2 | 2 |
| `ranking_recheck` | 1 | 1 |
| `ranking_scope_link` | 1 | 1 |
| `season_summary_case` | 2 | 2 |
| `season_summary_version` | 2 | 2 |
| `season_summary_version_editor` | 3 | 3 |
| `season_summary_eligibility_hold` | 1 | 1 |
| `audit_record` | 0 | 0 |

### Post-Restore Guard & Data Integrity Checks

- `SET LOCAL search_path TO ''` succeeded for `public.is_valid_summary_snapshot('{}'::jsonb)` (`false`), `public.is_valid_summary_snapshot(source_snapshot)` (`true`), and `ALTER TABLE public.season_summary_version VALIDATE CONSTRAINT summary_snapshot_object`.
- Inserting a malformed `source_snapshot` (`{"foo":1}`) into the restored database was still rejected by guard trigger with SQLSTATE `23514`.
- Nonempty `basis.rankingResolutionVersionIds` length (`1`) and released eligibility hold (`released_at IS NOT NULL`) survived restore intact (`{ rk_count: 1, hold_released: true }`).

## Fixture Adjustments During Authoring

- Hold-release seed setup was updated to pass `player.eligibility_revision` and a 64-hex `eligibility_basis_digest` required by `guard_summary_hold()` (`202612120002_player_eligibility_revision`).
- Re-enabling `summary_version_guard` trigger in the legacy nullable Draft seed was moved to `finally` after `COMMIT`/`ROLLBACK` to avoid PostgreSQL's `cannot ALTER TABLE "season_summary_version" because it has pending trigger events`.

## PR #459 CodeRabbit Remediation

- **Staged upgrade value preservation**: replaced count-only checks with full ordered row comparisons across `season_summary_case`, `season_summary_version` (explicit pre-upgrade columns excluding newly added `reason`), `season_summary_version_editor`, and `season_summary_eligibility_hold` before and after `prisma migrate deploy`.
- **Preflight diagnostics & exact retention**: matched each fault's exact `Preflight failed:` diagnostic regex (`duplicate active`, `malformed source_snapshot`, `orphan or cross-season source_snapshot references`) and asserted exact ordered row equality before/after both failed migration attempts (including both seeded rows for `duplicate-live`).
- **Trigger-specific post-restore guard**: inserted a new Draft with `NULL` `report_date`, `basis_statistics_revision`, and `source_snapshot` (permitted by `CHECK summary_snapshot_object`, rejected solely by `summary_version_guard` trigger) and asserted the trigger-specific `23514` message.
- **Mandatory D088 restore (no silent fallback)**: removed the source-only `else` branch in `phase-7-upgrade.spec.ts`, added `timeout` and `try/finally` dump cleanup for `pg_dump`/`pg_restore`, and added `PHASE7_PG_CONTAINER: ${{ job.services.postgres.id }}` and `PHASE7_REQUIRE_PG_RESTORE: '1'` to `.github/workflows/ci.yml`.
- Re-verification passed **3/3 (`79.398 s`)** with exact matching D088 digest `7c32e4481a1ef938a3634acacb08366634a54087fcbd1abbdb9783f90a834dcf`.

## Known Scope Limit (`ops/backup/` Unchanged)

- Existing `ops/backup/set-format.py` intentionally pins the `available-phase-5` migration profile and does not recognize Phase 7's 8 `ranking_*` tables (`ranking_scope_link`, `ranking_resolution_version`, `ranking_resolution_version_editor`, `ranking_recheck`, `ranking_obligation`, `ranking_evidence_cancellation`, `ranking_resolution_case`, `ranking_resolution_club`).
- Per plan scope, `ops/backup/` was **not** modified in T054; full-season operational backup profile expansion remains outside T054 and is recorded honestly as a pre-existing gap from `pnpm.cmd test:ops`.
