"""PHASE 5 exact-profile and complete Results inventory contracts."""
from pathlib import Path
import re
import tempfile
import unittest

from test_set_format import module


class Phase5Profile(unittest.TestCase):
    def test_profile_includes_every_published_results_table(self):
        app = Path(__file__).resolve().parents[3]
        tables = {'_prisma_migrations'}
        for migration in (app / 'backend/prisma/migrations').glob('*/migration.sql'):
            tables.update(re.findall(r'CREATE TABLE\s+"?([a-z_]+)"?\s*\(', migration.read_text(encoding='utf-8')))
        self.assertEqual(module.expected_tables(module.schema_profile(app), app), tables)

    def test_old_profiles_do_not_claim_the_followup_private_evidence_table(self):
        self.assertNotIn('match_actual_time_correction', module.expected_tables('available-phase-5'))

    def test_published_results_application_has_a_matched_backup_profile(self):
        app = Path(__file__).resolve().parents[3]
        self.assertEqual(module.schema_profile(app), 'available-phase-7')

    def test_completed_phase5_and_partial_phase7_are_distinct(self):
        with tempfile.TemporaryDirectory() as root:
            app = Path(root)
            migrations = app / 'backend/prisma/migrations'
            for name in module.PHASE5_COMPLETION_MIGRATIONS:
                (migrations / name).mkdir(parents=True)
                (migrations / name / 'migration.sql').touch()
            scope = module.schema_profile(app)
            self.assertEqual(scope, 'available-phase-5')
            tables = module.expected_tables(scope, app)
            self.assertIn('match_actual_time_correction', tables)
            self.assertNotIn('ranking_obligation', tables)
            ranking = migrations / '202612280001_phase7_ranking'
            ranking.mkdir()
            (ranking / 'migration.sql').touch()
            with self.assertRaisesRegex(ValueError, 'Unsupported application'):
                module.schema_profile(app)


if __name__ == '__main__':
    unittest.main()
