#!/usr/bin/env python3
"""Offline, fail-closed Project 912 stock reconciliation preflight.

Usage: python3 scripts/project-912-inventory-preflight.py REGISTER SCAN DECLARATION
SCAN: unmodified DynamoDB Scan JSON, obtained with ConsistentRead=True; retain
Count and LastEvaluatedKey. DECLARATION: private JSON with attestedOn (ISO date),
and unitsBySku (map of each SKU to its latest owner-declared integer quantity).
A successful check is a comparison only, not permission to write, physical
stock evidence, available-to-promise stock, or a release/checkout decision.
No AWS SDK, network, database calls, customer data, or write path.
"""
import argparse
import datetime
import json
import sys


def require(ok, message):
    if not ok:
        raise ValueError(message)


def date(value):
    require(isinstance(value, str), "missing attestation date")
    return datetime.date.fromisoformat(value)


def integer(value):
    require(type(value) is int and value >= 0, "invalid nonnegative integer")
    return value


def number(row, key):
    raw = row[key]["N"]
    require(isinstance(raw, str) and raw.isascii() and raw.isdigit(), "invalid DynamoDB number")
    return integer(int(raw))


def preflight(register, scan, declaration):
    skus = [p["sku"] for p in register["products"]]
    require(len(skus) == 19 and len(set(skus)) == 19 and all(
        isinstance(s, str) and s.startswith("NUT-UK-") for s in skus
    ), "expected exactly 19 unique Nutraxin register SKUs")
    require(not scan.get("LastEvaluatedKey"), "incomplete scan: pagination remains")
    rows = scan["Items"]
    require(scan["Count"] == len(rows) == 19, "expected complete 19-row scan")
    by_sku = {r["sku"]["S"]: r for r in rows}
    require(set(by_sku) == set(skus) and len(by_sku) == len(rows),
            "unexpected, missing or duplicate inventory SKU")
    units = declaration["unitsBySku"]
    require(set(units) == set(skus), "owner declaration SKU coverage mismatch")
    as_of = date(declaration["attestedOn"])
    require(as_of <= datetime.date.today(), "future owner declaration")
    report = []
    for sku in sorted(skus):
        row = by_sku[sku]
        old = number(row, "declaredOnHandUnits")
        owner = integer(units[sku])
        prior = date(row["ownerConfirmedAt"]["S"])
        require(as_of >= prior, "owner declaration older than recorded attestation")
        require(row["reconciliationRequired"]["BOOL"] is True,
                "unexpected reconciliation state; stop and review")
        require(number(row, "ownerConfirmedUnits") == old
                and number(row, "ownerConfirmedAvailableUnits") == old,
                "recorded quantity fields disagree; stop and review")
        counters = {k: number(row, k) for k in
                    ("reservedUnits", "fulfilledUnits", "returnedUnits")}
        require(not any(counters.values()),
                "nonzero inventory lifecycle counters; manual reconciliation required")
        report.append({"sku": sku, "recordedDeclaration": old,
                       "latestOwnerDeclaration": owner, "difference": old - owner})
    return {"mode": "read_only_comparison", "dispatchReady": False,
            "physicalStockVerified": False, "writeAuthorized": False,
            "skuCount": len(report),
            "recordedTotal": sum(r["recordedDeclaration"] for r in report),
            "ownerDeclaredTotal": sum(r["latestOwnerDeclaration"] for r in report),
            "difference": sum(r["difference"] for r in report),
            "recordsDiffering": sum(r["difference"] != 0 for r in report),
            "rows": report,
            "remainingGates": ["independent warehouse, batch and expiry evidence",
                               "private order and fulfilment reconciliation",
                               "approved conditional write and rollback plan",
                               "separate release acceptance"]}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("register")
    parser.add_argument("scan")
    parser.add_argument("declaration")
    args = parser.parse_args()
    try:
        docs = []
        for path in (args.register, args.scan, args.declaration):
            with open(path, encoding="utf-8") as handle:
                docs.append(json.load(handle))
        result = preflight(*docs)
    except (ValueError, KeyError, TypeError, OSError) as exc:
        print("BLOCKED: " + str(exc), file=sys.stderr)
        return 1
    print(json.dumps(result, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
