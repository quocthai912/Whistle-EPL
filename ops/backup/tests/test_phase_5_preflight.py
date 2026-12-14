"""Exercise recovery admission through the actual Linux CLI, before any DB connection."""
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest


class Phase5RecoveryPreflight(unittest.TestCase):
    @unittest.skipUnless(hasattr(os, 'mkfifo') and shutil.which('node'), 'Linux Node CLI required')
    def test_private_fifo_is_rejected_without_blocking_on_read(self):
        script = Path(__file__).with_name('phase-5-recovery-preflight.cjs').resolve()
        with tempfile.TemporaryDirectory(prefix='whistle-preflight-') as directory:
            root = Path(directory).resolve()
            for name in ('media', 'app', 'backups', 'state'):
                (root / name).mkdir(mode=0o700)
            fixture = root / 'fixture.json'
            os.mkfifo(fixture, 0o600)
            environment = {
                **os.environ, 'NODE_ENV': 'test', 'OPS_PROFILE': 'test', 'OPS_ISOLATED': 'yes',
                'DATABASE_URL': 'postgresql://synthetic@127.0.0.1:1/whistle_test_phase5_restore_guard',
                'OPS_DB_NAME': 'whistle_test_phase5_restore_guard',
                'MEDIA_ROOT': str(root / 'media'), 'OPS_MEDIA_ROOT': str(root / 'media'),
                'OPS_APP_DIR': str(root / 'app'), 'OPS_BACKUP_DIR': str(root / 'backups'),
                'OPS_STATE_DIR': str(root / 'state'), 'PHASE5_RECOVERY_FIXTURE': str(fixture),
            }
            result = subprocess.run(['node', str(script)], env=environment, text=True,
                                    capture_output=True, timeout=2, check=False)
            self.assertEqual(result.returncode, 1)
            self.assertIn('recovery admission refused', result.stderr)
            self.assertNotIn('postgresql://', result.stderr)


if __name__ == '__main__':
    unittest.main()
