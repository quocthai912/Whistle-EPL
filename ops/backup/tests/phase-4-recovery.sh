#!/usr/bin/env bash
set -Eeuo pipefail
source "$(dirname -- "$0")/../common.sh"
: "${PHASE4_RECOVERY_FIXTURE:?Explicit isolated Phase 4 recovery fixture required}"
node "$OPS_SCRIPT_DIR/tests/phase-4-recovery-preflight.cjs"
asset=$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["objectKey"])' "$PHASE4_RECOVERY_FIXTURE")
adjusted_match=$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["adjustedMatchId"])' "$PHASE4_RECOVERY_FIXTURE")
adjusted_rev=$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["adjustedRevisionId"])' "$PHASE4_RECOVERY_FIXTURE")
expected_audits=$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["auditCount"])' "$PHASE4_RECOVERY_FIXTURE")
[[ $asset =~ ^[0-9a-f-]{36}\.webp$ ]]

# 1. Create and verify primary & alternate same-set DB+media backup sets
set_id=$(bash "$OPS_SCRIPT_DIR/backup.sh" 'T038 isolated Phase 4 scheduling backup' | tail -1)
[[ $set_id =~ ^[0-9]{8}T[0-9]{6}Z-[0-9a-f-]{36}$ ]]
bash "$OPS_SCRIPT_DIR/verify-set.sh" "$set_id"
alternate_set=$(bash "$OPS_SCRIPT_DIR/backup.sh" 'T038 alternate complete set' | tail -1)
[[ $alternate_set != "$set_id" && $alternate_set =~ ^[0-9]{8}T[0-9]{6}Z-[0-9a-f-]{36}$ ]]
bash "$OPS_SCRIPT_DIR/verify-set.sh" "$alternate_set"

# 2. Negative verification: incomplete, corrupt media, wrong profile MUST be rejected
python3 - "$OPS_BACKUP_DIR/$set_id" "$OPS_APP_DIR" <<'PY'
import hashlib, importlib.util, json, shutil, sys, tempfile
from pathlib import Path
source, app = map(Path, sys.argv[1:])
spec = importlib.util.spec_from_file_location('sets', app / 'ops/backup/set-format.py')
sets = importlib.util.module_from_spec(spec)
spec.loader.exec_module(sets)
for failure in ('incomplete', 'corrupt', 'wrong-profile'):
    with tempfile.TemporaryDirectory() as directory:
        target = Path(directory) / 'set'
        shutil.copytree(source, target)
        if failure == 'incomplete':
            (target / 'database.dump').unlink()
        elif failure == 'corrupt':
            next((target / 'media').iterdir()).write_bytes(b'corrupt media')
        else:
            manifest = json.loads((target / 'manifest.json').read_text())
            manifest['scope'] = 'available-phase-3'
            raw = json.dumps(manifest).encode()
            (target / 'manifest.json').write_bytes(raw)
            (target / 'manifest.sha256').write_text(hashlib.sha256(raw).hexdigest())
        try:
            sets.verify(app, target)
        except (ValueError, FileNotFoundError):
            print('Rejected ' + failure + ' Phase 4 set')
        else:
            raise AssertionError('Accepted ' + failure + ' Phase 4 set')
PY

# 3. Simulate post-backup mutation & forced interrupted restore (symlink at media destination)
drill_symlink="$OPS_MEDIA_ROOT/$asset"
drill_symlink_created=0
cleanup_drill_symlink() {
  if [[ $drill_symlink_created -eq 1 && -L $drill_symlink && $(readlink "$drill_symlink") == '/dev/null' ]]; then
    rm -f -- "$drill_symlink"
  fi
}
trap cleanup_drill_symlink EXIT
psql -Xv ON_ERROR_STOP=1 -qc "UPDATE match SET state='POSTPONED' WHERE id='${adjusted_match}'"
unlink "$drill_symlink"
ln -s /dev/null "$drill_symlink"
drill_symlink_created=1
if bash "$OPS_SCRIPT_DIR/restore.sh" "$set_id" "RESTORE:$OPS_DB_NAME:$set_id"; then
  echo 'Unsafe media destination was accepted.' >&2; exit 1
fi
[[ -f $OPS_STATE_DIR/maintenance.json ]]
[[ $(psql -XAtqc 'SELECT closed FROM maintenance_state WHERE singleton_id=1') = t ]]
[[ $(psql -XAtqc "SELECT current_schedule_revision_id FROM match WHERE id='${adjusted_match}'") = "$adjusted_rev" ]]

# 4. Alternate set --resume MUST be rejected by selected-set guard while maintenance stays closed
if bash "$OPS_SCRIPT_DIR/restore.sh" "$alternate_set" "RESTORE:$OPS_DB_NAME:$alternate_set" --resume; then exit 1; fi
[[ -f $OPS_STATE_DIR/maintenance.json ]]
[[ $(psql -XAtqc 'SELECT closed FROM maintenance_state WHERE singleton_id=1') = t ]]

# 5. Clear unsafe symlink and complete same-set --resume
unlink "$drill_symlink"
drill_symlink_created=0
bash "$OPS_SCRIPT_DIR/restore.sh" "$set_id" "RESTORE:$OPS_DB_NAME:$set_id" --resume
cmp -- "$OPS_BACKUP_DIR/$set_id/media/$asset" "$OPS_MEDIA_ROOT/$asset"
[[ $(psql -XAtqc 'SELECT count(*) FROM session WHERE revoked_at IS NULL') = 0 ]]
[[ $(psql -XAtqc "SELECT count(*) FROM match WHERE current_schedule_revision_id IS NOT NULL") = 12 ]]
[[ $(psql -XAtqc "SELECT count(*) FROM audit_record WHERE action_code IN ('SCHEDULE_INITIAL_APPROVED','SCHEDULE_CHANGE_APPROVED')") -ge "$expected_audits" ]]
[[ ! -e $OPS_STATE_DIR/maintenance.json ]]

# 6. Independent HTTP verification of restored schedule, descriptors, pointers, history, media, fresh login
node "$OPS_APP_DIR/ops/backup/tests/phase-4-recovery.cjs"
echo 'T038 same-set scheduling+media restore, interrupted maintenance guard and fresh HTTP verification PASS.'
