"""Independent offline Python reference; no production or model authority."""
from pathlib import Path
import csv
import re
import unittest

class SpendVectors(unittest.TestCase):
    def test_vectors(self):
        with Path(__file__).with_name("spend-v1.tsv").open(encoding="utf-8", newline="") as source:
            for row in csv.DictReader(source, delimiter="\t"):
                with self.subTest(case=row["case"]):
                    total = int(row["quantity"]) * int(row["unit_minor"])
                    actual = ("INVALID" if not re.fullmatch("[A-Z]{3}", row["currency"])
                              else "OVERFLOW" if total > (1 << 64) - 1 else str(total))
                    self.assertEqual(actual, row["expected_minor"])

if __name__ == "__main__":
    unittest.main()
