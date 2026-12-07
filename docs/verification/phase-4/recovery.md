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
| Operator backup/restore unit & guard suite | `python -m unittest discover -s ops/backup/tests` (`pnpm test:ops`) | **PASS** — `20/20` tests (`3.58 s`) |

## Remaining operator drill gate

- **T038 verification status: PENDING** — Full Linux container execution of `ops/backup/tests/phase-4-recovery.sh` (same-set DB+media restore and safe failed/interrupted restore) has not yet completed end-to-end; **T038 remains incomplete (`[ ]`)** until executed restore-drill evidence exists.
- PR #206 remediation aligned export/preflight isolated media-root policy strictly to canonical `tmpdir()` outside `OPS_APP_DIR` (consistent with `ops/backup/set-format.py`), captured primary `set_id` directly from `backup.sh`, set `MEDIA_STORAGE_PROFILE=local` before HTTP verifier initialization, and installed an `EXIT` trap reclaiming only the drill's `/dev/null` symlink while preserving closed maintenance state.
- PHASE 4 remains `IN_PROGRESS`; no Phase acceptance checkbox is advanced.
