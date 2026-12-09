# PHASE 4 T038 — Guarded Backup/Restore & Scheduling Recovery Regression

Date: `2026-12-07` (Asia/Bangkok). Review baseline: `ebc5fbe` (`Merge pull request #205 from quocthai912/refactor/phase-4-ui-polish`). Task: **T038** (Issue `#186`). Trace: `FR-029`, `FR-030`, `FR-038`, `SC-007`, `SC-011`.

## Scope and boundary

This verification extends the existing guarded backup/restore framework (`ops/backup/`) and integration suite to cover PHASE 4 scheduling rows, immutable venue descriptor snapshots, `Match.currentScheduleRevisionId` pointers, scheduling `AuditRecord` entries, and same-set DB/media restoration. It does **not** claim complete PHASE 10 BM-07 disaster-recovery acceptance or off-host deployment readiness.

## Test-first evidence & `ops/backup` extensions

1. **RED baseline observed before edits**: Running `python -m unittest discover -s ops/backup/tests` failed with `ValueError: Unsupported application/schema migration profile.` and reported all 13 PHASE 4 scheduling tables (`schedule_case`, `schedule_version`, `schedule_version_participation_basis`, `schedule_draft_item`, `schedule_version_editor`, `round`, `match`, `match_schedule_revision`, `schedule_change_case`, `schedule_change_version`, `schedule_change_item`, `schedule_change_version_editor`, `schedule_change_decision_evidence`) missing from `expected_tables`.
2. **Extensions implemented**:
   - `ops/backup/set-format.py`: Added `PHASE4_MIGRATIONS` (19 migrations), `PHASE4_TABLES` (59 tables), `available-phase-4` profile in `MEDIA_SCOPES`/`PORTRAIT_SCOPES`, `match.currentScheduleRevisionReferences` inventory validation, and archive-level verification in `verify_archive()` confirming every `match.current_schedule_revision_id` points to a valid `match_schedule_revision` row for that match.
   - `ops/backup/backup.sh`: Extended media-scope handling to `available-phase-4`.
   - `ops/backup/tests/test_phase_4_recovery.py`: Verifies `available-phase-4` profile selection, exact 59-table inventory matching `backend/prisma/migrations`, and fail-closed target guards in `ops/backup/tests/phase-4-recovery-preflight.cjs`.
   - `ops/backup/tests/phase-4-recovery.sh` & `ops/backup/tests/phase-4-recovery.cjs`: Full same-set DB+media backup, negative rejection (incomplete, corrupt media, wrong profile), forced interrupted restore (symlink destination keeping host `maintenance.json` and DB `maintenance_state.closed = t` closed, alternate-set `--resume` rejected), same-set `--resume`, session revocation, and independent HTTP verification of restored matches, descriptors, pointers, history, and media bytes.
   - `backend/tests/integration/phase-4-recovery.spec.ts`: Verifies real HTTP initial approval, UC14 `ALLOCATE` revision #2 with `Sân Phục Hồi Dữ Liệu` `officialSnapshot`, UC14 `POSTPONE` `RELEASED` revision #2, `currentScheduleRevisionId` pointers, `AuditRecord` entries, public projection consistency, protected FK deletion rejection (`matchScheduleRevision.delete` and `stadium.delete` rejected), and guarded recovery basis export (`PHASE4_RECOVERY_ROOT`).

## Executed verification results

| Check | Exact command | Actual result |
| --- | --- | --- |
| T038 Scheduling recovery & FK protection integration | `pnpm --filter @whistle-epl/backend exec jest --config jest.integration.config.cjs --runInBand tests/integration/phase-4-recovery.spec.ts` | **PASS** — `1/1` suite, `1/1` test (`46.50 s`) |
| T038 Guarded isolated recovery basis export (`whistle_test_phase4_restore`) | `pnpm --filter @whistle-epl/backend exec jest --config jest.integration.config.cjs --runInBand tests/integration/phase-4-recovery.spec.ts -t "exports an isolated"` | **PASS** — `1/1` test (`23.56 s` / `32.93 s`) |
| Operator backup/restore unit & guard suite | `python -m unittest discover -s ops/backup/tests` (`pnpm test:ops`) | **PASS** — `23/23` tests |
| T038 Isolated Linux restore drill (`ops/backup/tests/phase-4-recovery.sh` in `whistle-t038-ops:latest` as UID 1000 `opsuser`) | `bash /app/ops/backup/tests/phase-4-recovery.sh` against isolated `whistle_test_phase4_restore` + `/tmp/p4-rec-media` | **PASS** (exit `0`) — `BACKUP_SUCCESS` (2 sets), negative rejection (`incomplete`/`corrupt`/`wrong-profile`), forced symlink `RESTORE_FAILED` (maintenance closed), alternate `--resume` rejected, same-set `--resume` `RESTORE_SUCCESS`, fresh HTTP/media verification PASS; log `.verification/t038/recovery-drill-gate-b.log` |

## Completed operator drill & root-cause fixes

- **T038 verification status: PASS** — End-to-end Linux execution of `ops/backup/tests/phase-4-recovery.sh` passed on `whistle-t038-ops:latest` (non-root UID `1000` `opsuser`, isolated `whistle_test_phase4_restore`, private `/tmp/p4-rec-media`, separate state/backup roots).
- **Root-cause defects caught and fixed during live drill**:
  1. `ops/backup/set-format.py` `verify_live_media()` previously called full 59-table `inventory()` inside `MaintenanceService.verify()`'s 5s Prisma transaction; updated to query `media_asset` directly with `validate_media_inventory()` + `read_media()` checksum verification.
  2. Added additive migration `backend/prisma/migrations/202612070001_phase4_restore_search_path/migration.sql` setting `search_path = public, pg_catalog` on 9 Phase 4 SQL check/trigger functions so `pg_restore` succeeds under its empty `search_path`, and registered it in `PHASE4_MIGRATIONS` (20 migrations, 59 tables).
- **Boundary**: This does **not** claim complete PHASE 10 BM-07 disaster-recovery acceptance or off-host deployment readiness. PHASE 4 remains `IN_PROGRESS`; no Phase acceptance checkbox is advanced.
