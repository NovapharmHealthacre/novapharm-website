"""Synthetic acceptance tests; no AWS access or production data required."""
import copy
import datetime
import pathlib
import runpy
import unittest

preflight = runpy.run_path(str(pathlib.Path(__file__).with_name(
    "project-912-inventory-preflight.py")))["preflight"]


class InventoryPreflightTest(unittest.TestCase):
    def setUp(self):
        self.skus = ["NUT-UK-TEST-%02d" % i for i in range(19)]
        self.register = {"products": [{"sku": s} for s in self.skus]}
        self.declaration = {"attestedOn": datetime.date.today().isoformat(),
                            "unitsBySku": dict.fromkeys(self.skus, 1000)}
        self.scan = {"Count": 19, "Items": [
            {"sku": {"S": s}, "declaredOnHandUnits": {"N": "10000"},
             "ownerConfirmedUnits": {"N": "10000"},
             "ownerConfirmedAvailableUnits": {"N": "10000"},
             "ownerConfirmedAt": {"S": "2026-01-01"},
             "reconciliationRequired": {"BOOL": True},
             "reservedUnits": {"N": "0"}, "fulfilledUnits": {"N": "0"},
             "returnedUnits": {"N": "0"}} for s in self.skus]}

    def run_preflight(self):
        return preflight(self.register, self.scan, self.declaration)

    def test_discrepancy_and_no_write(self):
        r = self.run_preflight()
        self.assertEqual((r["recordedTotal"], r["ownerDeclaredTotal"],
                          r["difference"], r["recordsDiffering"]),
                         (190000, 19000, 171000, 19))
        for key in ("dispatchReady", "physicalStockVerified", "writeAuthorized"):
            self.assertIs(r[key], False)

    def test_partial_scan(self):
        self.scan["LastEvaluatedKey"] = {"sku": {"S": self.skus[-1]}}
        with self.assertRaises(ValueError):
            self.run_preflight()

    def test_duplicate_row(self):
        self.scan["Items"][-1] = copy.deepcopy(self.scan["Items"][0])
        with self.assertRaises(ValueError):
            self.run_preflight()

    def test_missing_declaration(self):
        del self.declaration["unitsBySku"][self.skus[0]]
        with self.assertRaises(ValueError):
            self.run_preflight()

    def test_nonzero_reservation(self):
        self.scan["Items"][0]["reservedUnits"]["N"] = "1"
        with self.assertRaises(ValueError):
            self.run_preflight()

    def test_stale_attestation(self):
        self.declaration["attestedOn"] = "2025-01-01"
        with self.assertRaises(ValueError):
            self.run_preflight()

    def test_inconsistent_quantity(self):
        self.scan["Items"][0]["ownerConfirmedAvailableUnits"]["N"] = "9999"
        with self.assertRaises(ValueError):
            self.run_preflight()

    def test_unexpected_reconciliation_state(self):
        self.scan["Items"][0]["reconciliationRequired"]["BOOL"] = False
        with self.assertRaises(ValueError):
            self.run_preflight()

    def test_negative_or_boolean_declaration(self):
        for amount in (-1, True):
            self.declaration["unitsBySku"][self.skus[0]] = amount
            with self.assertRaises(ValueError):
                self.run_preflight()


if __name__ == "__main__":
    unittest.main()
