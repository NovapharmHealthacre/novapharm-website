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


def parse_canonical_u64(value):
    """Decode a canonical decimal string without coercion or floating point."""
    if not isinstance(value, str) or not re.fullmatch(r"0|[1-9][0-9]*", value):
        return "INVALID"
    if len(value) > 20:
        return "OVERFLOW"
    number = int(value)
    return "OVERFLOW" if number > (1 << 64) - 1 else str(number)


class CanonicalU64Vectors(unittest.TestCase):
    def test_wire_vectors(self):
        with Path(__file__).with_name("canonical-u64-v1.tsv").open(encoding="utf-8", newline="") as source:
            for row in csv.DictReader(source, delimiter="\t"):
                with self.subTest(case=row["case"]):
                    self.assertEqual(parse_canonical_u64(row["input"]), row["expected"])

    def test_type_confusion_and_controls(self):
        for invalid in (1, True, None, {}, [], "1\n", "1\r", "1\t", "1\0"):
            self.assertEqual(parse_canonical_u64(invalid), "INVALID")

if __name__ == "__main__":
    unittest.main()
