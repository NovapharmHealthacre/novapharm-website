"""Synthetic SQL grain/duplicate regression, not an Athena production query."""
import pathlib
import sqlite3
import unittest

SQL = (pathlib.Path(__file__).resolve().parents[2] /
       "docs/intelligence/sql/uk-historical-resource-reconciliation.sql").read_text()

class HistoricalResourceReconciliation(unittest.TestCase):
    def test_exact_join_and_conflicting_versions(self):
        with sqlite3.connect(":memory:") as db:
            db.execute("ATTACH DATABASE ':memory:' AS novapharm_intelligence_analytics_review")
            db.executescript("""
            CREATE TABLE novapharm_intelligence_analytics_review.publisher_resource_metadata_v1 (
              source_id TEXT, reporting_period TEXT, resource_id TEXT, dataset_slug TEXT,
              publisher_advertised_sha256 TEXT, publisher_hash_independently_verified INTEGER,
              source_file_downloaded INTEGER);
            CREATE TABLE novapharm_intelligence_analytics_review.source_review_candidates_v1 (
              source_id TEXT, reporting_period TEXT, resource_id TEXT, independent_sha256 TEXT,
              snapshot_verified INTEGER, accepted_observation_count INTEGER);
            INSERT INTO novapharm_intelligence_analytics_review.publisher_resource_metadata_v1 VALUES
              ('epd','2026-08','a','english-prescribing-dataset-epd-with-snomed-code','hash1',0,1),
              ('epd','2026-08','a','english-prescribing-dataset-epd-with-snomed-code','hash1',0,1),
              ('epd','2026-09','b','english-prescribing-dataset-epd-with-snomed-code','hash2',0,0),
              ('epd','2026-09','b','english-prescribing-dataset-epd-with-snomed-code','hash3',0,0),
              ('hospital','2026-08','a','hospital-prescribing-dispensed-in-the-community','hash4',0,0),
              ('foreign','2026-08','x','unrelated-dataset','hash5',0,0);
            INSERT INTO novapharm_intelligence_analytics_review.source_review_candidates_v1 VALUES
              ('epd','2026-08','a','hash1',1,0),
              ('epd','2026-08','a','hash1',1,0),
              ('epd','2026-09','a','wrong-period',1,999),
              ('unrelated','2026-08','a','wrong-source',1,999);
            """)
            db.row_factory = sqlite3.Row
            rows = [dict(row) for row in db.execute(SQL)]
            self.assertEqual(len(rows), 3)
            a,b,c = rows
            self.assertEqual(a["publisher_metadata_rows"], 2)
            self.assertEqual(a["review_rows"], 2)
            self.assertEqual(a["rows_claiming_accepted_observations"], 0)
            self.assertEqual(a["reconciliation_state"], "review-evidence-present-not-admission")
            self.assertEqual(b["reconciliation_state"], "conflicting-revision-evidence")
            self.assertEqual(c["reconciliation_state"], "no-exact-review-match")

if __name__ == "__main__":
    unittest.main()
