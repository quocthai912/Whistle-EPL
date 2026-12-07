"""Phase 4 scheduling backup/restore profile and guard tests (T038)."""
from contextlib import contextmanager
import json
import os
from pathlib import Path
import re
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
    def test_current_application_migrations_select_phase4_profile(self):
        app = Path(__file__).resolve().parents[3]
        self.assertEqual(module.schema_profile(app), 'available-phase-4')

    def test_phase4_inventory_matches_all_owned_migrations_tables(self):
        app = Path(__file__).resolve().parents[3]
        tables = {'_prisma_migrations'}
        for migration in (app / 'backend/prisma/migrations').glob('*/migration.sql'):
            tables.update(re.findall(r'CREATE TABLE\s+"?([a-z_]+)"?\s*\(', migration.read_text()))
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


if __name__ == '__main__':
    unittest.main()
