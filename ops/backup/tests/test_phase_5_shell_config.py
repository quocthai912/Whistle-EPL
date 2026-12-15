"""Execute the delivered Bash configuration emitter, including shell metacharacters."""
import os
from pathlib import Path
import subprocess
import shutil
import unittest


class Phase5ShellConfiguration(unittest.TestCase):
    def test_connection_url_and_user_round_trip_without_shell_evaluation(self):
        source = (Path(__file__).resolve().parents[3] / 'docs/verification/phase-5/pr283-media-drill.sh').read_text(encoding='utf-8')
        start = source.index('cat > "$root/ops.conf"')
        stop = source.index('chown 0:1000 "$root/ops.conf"', start)
        emitter = source[start:stop].replace('>> "$root/ops.conf"', '').replace('> "$root/ops.conf"', '')
        command = 'set -Eeuo pipefail\nexport PATH=/usr/bin:/bin:$PATH\nconfig=$(\n' + emitter + '\n)\nsource /dev/stdin <<< "$config"\nprintf "%s\\0%s" "$DATABASE_URL" "$PGUSER"'
        bash = os.environ.get('OPS_TEST_BASH')
        if not bash and os.name == 'nt':
            bash = next((str(candidate) for candidate in [Path(os.environ.get('ProgramFiles', 'C:/Program Files')) / 'Git/bin/bash.exe', Path('C:/msys64/usr/bin/bash.exe')] if candidate.is_file()), None)
        if not bash and os.name != 'nt':
            bash = shutil.which('bash')
        if not bash:
            self.skipTest('Bash is required; set OPS_TEST_BASH or run the Linux ops suite.')
        variants = [('tester', password) for password in ('plain', 'p&ss', '$word', '$(printf UNEXPECTED)', '`printf UNEXPECTED`', "quote'and\\slash")]
        variants += [('test$user', 'plain'), ('user&name', 'plain')]
        for username, password in variants:
            url = 'postgresql://tester:' + password + '@127.0.0.1:5432/whistle_test_config'
            with self.subTest(password=password):
                environment = {**os.environ, 'root': '/tmp/isolated-config', 'DB_NAME': 'whistle_test_config', 'DB_URL': url, 'DB_USER': username}
                result = subprocess.run([bash, '-c', command], env=environment, capture_output=True, timeout=10)
                self.assertEqual(result.returncode, 0, result.stderr.decode(errors='replace'))
                self.assertEqual(result.stdout, (url + '\0' + username).encode())
