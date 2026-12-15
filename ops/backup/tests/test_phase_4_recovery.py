"""Phase 4 scheduling backup/restore profile and guard tests (T038)."""
from contextlib import contextmanager
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import unittest

from test_set_format import module


@contextmanager
def phase4_recovery_fixture():
    with tempfile.TemporaryDirectory() as directory:
        root = Path(directory).resolve()
        media = root / 'media'
        media.mkdir()
        sentinel = media / 'untouched.webp'
        sentinel.write_bytes(b'protected sentinel')
        app = root / 'app'
        verifier = app / 'ops/backup/verify-target.cjs'
        verifier.parent.mkdir(parents=True)
        verifier.write_text(
            "require('node:assert/strict').equal(process.argv[2], 'isolated');\n"
            "require('node:fs').appendFileSync(process.env.RECOVERY_VERIFIER_PROBE, 'verified\\n');\n"
        )
        backend = app / 'backend'
        (backend / 'dist').mkdir(parents=True)
        (backend / 'package.json').write_text('{}')
        (backend / 'dist/main.js').write_text(
            "require('node:fs').writeFileSync(process.env.RECOVERY_APPLICATION_PROBE, 'loaded');\n"
            "process.exit(0);\n"
        )
        uid = '11111111-1111-4111-8111-111111111111'
        fixture = root / 'fixture.json'
        fixture.write_text(json.dumps({
            'seasonId': uid,
            'scheduleVersionId': uid,
            'adjustedMatchId': uid,
            'adjustedRevisionId': uid,
            'postponedMatchId': uid,
            'postponedRevisionId': uid,
            'assetId': uid,
            'objectKey': uid + '.webp',
        }))
        yield {
            **os.environ, 'NODE_ENV': 'test', 'OPS_PROFILE': 'test', 'OPS_ISOLATED': 'yes',
            'OPS_APP_DIR': str(app), 'OPS_DB_NAME': 'whistle_test_phase4_restore_guard',
            'DATABASE_URL': 'postgresql://synthetic:synthetic@127.0.0.1:1/whistle_test_phase4_restore_guard',
            'OPS_MEDIA_ROOT': str(media), 'MEDIA_ROOT': str(media),
            'PHASE4_RECOVERY_FIXTURE': str(fixture),
            'RECOVERY_VERIFIER_PROBE': str(root / 'verifier-probe'),
            'RECOVERY_APPLICATION_PROBE': str(root / 'application-probe'),
        }, sentinel


class Phase4SchedulingRecoverySets(unittest.TestCase):
    def test_historical_phase4_release_selects_its_original_profile(self):
        app = Path(__file__).resolve().parents[3]
        with tempfile.TemporaryDirectory() as directory:
            historical = Path(directory)
            for name in module.PHASE4_MIGRATIONS:
                target = historical / 'backend/prisma/migrations' / name / 'migration.sql'
                target.parent.mkdir(parents=True)
                shutil.copyfile(app / 'backend/prisma/migrations' / name / 'migration.sql', target)
            self.assertEqual(module.schema_profile(historical), 'available-phase-4')

    def test_phase4_inventory_matches_all_owned_migrations_tables(self):
        app = Path(__file__).resolve().parents[3]
        tables = {'_prisma_migrations'}
        for name in module.PHASE4_MIGRATIONS:
            migration = app / 'backend/prisma/migrations' / name / 'migration.sql'
            tables.update(re.findall(r'CREATE TABLE\s+"?([a-z_]+)"?\s*\(', migration.read_text(encoding='utf-8')))
        self.assertEqual(module.expected_tables('available-phase-4'), tables)
        self.assertIn('match', tables)
        self.assertIn('match_schedule_revision', tables)
        self.assertIn('schedule_change_decision_evidence', tables)

    def test_phase4_recovery_preflight_rejects_unsafe_targets(self):
        script = Path(__file__).with_name('phase-4-recovery-preflight.cjs')
        with phase4_recovery_fixture() as (environment, sentinel):
            baseline = subprocess.run(['node', str(script)], env=environment,
                                      capture_output=True, text=True, timeout=10)
            self.assertEqual(baseline.returncode, 0, baseline.stderr)
            cases = [
                {'NODE_ENV': 'production'},
                {'OPS_PROFILE': 'local'},
                {'OPS_ISOLATED': 'no'},
                {'OPS_DB_NAME': 'whistle_prod', 'DATABASE_URL': 'postgresql://synthetic:synthetic@127.0.0.1:1/whistle_prod'},
                {'DATABASE_URL': 'postgresql://synthetic:synthetic@remote.invalid:1/whistle_test_phase4_restore_guard'},
                {'MEDIA_ROOT': str(Path(environment['MEDIA_ROOT']) / 'other')},
            ]
            for override in cases:
                with self.subTest(override=override):
                    result = subprocess.run(['node', str(script)], env={**environment, **override},
                                            capture_output=True, text=True, timeout=10)
                    self.assertNotEqual(result.returncode, 0)
                    self.assertIn('isolated Phase 4 restore test target', result.stderr)
                    self.assertNotIn('synthetic', result.stderr)
                    self.assertEqual(sentinel.read_bytes(), b'protected sentinel')

    def test_phase4_recovery_preflight_rejects_app_dir_and_redirected_media_roots(self):
        script = Path(__file__).with_name('phase-4-recovery-preflight.cjs')
        with phase4_recovery_fixture() as (environment, sentinel):
            # 1. Media root inside OPS_APP_DIR/.verification MUST be rejected (aligns with set-format.py).
            ver_media = Path(environment['OPS_APP_DIR']) / '.verification' / 'p4-rec'
            ver_media.mkdir(parents=True)
            in_app = subprocess.run(
                ['node', str(script)],
                env={**environment, 'OPS_MEDIA_ROOT': str(ver_media), 'MEDIA_ROOT': str(ver_media)},
                capture_output=True, text=True, timeout=10,
            )
            self.assertNotEqual(in_app.returncode, 0)
            self.assertEqual(sentinel.read_bytes(), b'protected sentinel')

            # 2. Media root overlapping OPS_BACKUP_DIR or OPS_STATE_DIR MUST be rejected.
            overlap = subprocess.run(
                ['node', str(script)],
                env={**environment, 'OPS_BACKUP_DIR': str(Path(environment['OPS_MEDIA_ROOT']).parent)},
                capture_output=True, text=True, timeout=10,
            )
            self.assertNotEqual(overlap.returncode, 0)

            # 3. Symlinked / redirected media root MUST be rejected (when platform allows symlinks).
            symlink_media = Path(environment['OPS_MEDIA_ROOT']).parent / 'redirected-media'
            try:
                symlink_media.symlink_to(Path(environment['OPS_MEDIA_ROOT']), target_is_directory=True)
            except OSError:
                pass
            else:
                redirected = subprocess.run(
                    ['node', str(script)],
                    env={**environment, 'OPS_MEDIA_ROOT': str(symlink_media), 'MEDIA_ROOT': str(symlink_media)},
                    capture_output=True, text=True, timeout=10,
                )
                self.assertNotEqual(redirected.returncode, 0)

    def test_phase4_recovery_verifier_sets_local_media_profile_before_init(self):
        script = Path(__file__).with_name('phase-4-recovery.cjs')
        with phase4_recovery_fixture() as (environment, _sentinel):
            app = Path(environment['OPS_APP_DIR'])
            (app / 'backend/dist/main.js').write_text(
                "module.exports = { createApplication: async () => {\n"
                "  require('node:fs').writeFileSync(process.env.RECOVERY_APPLICATION_PROBE, process.env.MEDIA_STORAGE_PROFILE || 'missing');\n"
                "  process.exit(0);\n"
                "} };\n"
            )
            env = {k: v for k, v in environment.items() if k != 'MEDIA_STORAGE_PROFILE'}
            result = subprocess.run(['node', str(script)], env=env, capture_output=True, text=True, timeout=10)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertEqual(Path(environment['RECOVERY_APPLICATION_PROBE']).read_text(), 'local')

    def test_phase4_recovery_script_captures_primary_set_and_installs_symlink_cleanup_trap(self):
        script_text = Path(__file__).with_name('phase-4-recovery.sh').read_text(encoding='utf-8')
        self.assertIn("set_id=$(bash \"$OPS_SCRIPT_DIR/backup.sh\" 'T038 isolated Phase 4 scheduling backup' | tail -1)", script_text)
        self.assertNotIn('find "$OPS_BACKUP_DIR"', script_text)
        trap_pos = script_text.index('trap cleanup_drill_symlink EXIT')
        unlink_pos = script_text.index('unlink "$drill_symlink"')
        ln_pos = script_text.index('ln -s /dev/null "$drill_symlink"')
        self.assertLess(trap_pos, unlink_pos)
        self.assertLess(unlink_pos, ln_pos)
        self.assertIn("$(readlink \"$drill_symlink\") == '/dev/null'", script_text)
        self.assertNotIn('rm -f -- "$OPS_STATE_DIR/maintenance.json"', script_text)


if __name__ == '__main__':
    unittest.main()
