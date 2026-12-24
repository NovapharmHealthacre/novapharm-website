"""Offline reference benchmark for synthetic_spend_v1. No network or live data."""
import json
import time
import unittest

ROWS, REPEATS, SAMPLES = 1000, 100, 31
EXPECTED = 1_001_000
MAX_U64 = (1 << 64) - 1


def spend_total(lines):
    total = 0
    for quantity, price in lines:
        if not (0 <= quantity <= MAX_U64 and 0 <= price <= MAX_U64):
            raise ValueError("outside u64 domain")
        total += quantity * price
        if total > MAX_U64:
            raise OverflowError("u64 overflow")
    return total


def checked_batch(lines):
    for _ in range(REPEATS):
        if spend_total(lines) != EXPECTED:
            raise RuntimeError("reference mismatch")


def benchmark():
    lines = tuple((q, 2) for q in range(1, ROWS + 1))
    checked_batch(lines)
    samples = []
    for _ in range(SAMPLES):
        start = time.perf_counter_ns()
        checked_batch(lines)
        samples.append(time.perf_counter_ns() - start)
    samples.sort()
    return {
        "schema": 1, "workload": "synthetic_spend_v1", "language": "python",
        "metric": "wall_ns_per_batch", "rows": ROWS, "repeats": REPEATS,
        "samples": SAMPLES, "expected": EXPECTED,
        "median_ns": samples[SAMPLES // 2],
        "p95_ns": samples[(95 * SAMPLES + 99) // 100 - 1],
    }


class ReferenceTests(unittest.TestCase):
    def test_known(self):
        self.assertEqual(spend_total(((2, 150), (3, 20))), 360)

    def test_synthetic(self):
        self.assertEqual(spend_total((q, 2) for q in range(1, ROWS + 1)), EXPECTED)

    def test_empty(self):
        self.assertEqual(spend_total(()), 0)

    def test_overflow(self):
        for lines in (((2, MAX_U64),), ((1, MAX_U64), (1, 1))):
            with self.assertRaises(OverflowError):
                spend_total(lines)

    def test_invalid(self):
        with self.assertRaises(ValueError):
            spend_total(((-1, 1),))


if __name__ == "__main__":
    import sys
    if sys.argv[1:] == ["--test"]:
        unittest.main(argv=[sys.argv[0]])
    elif not sys.argv[1:]:
        print(json.dumps(benchmark(), sort_keys=True))
    else:
        raise SystemExit("usage: benchmark_spend.py [--test]")
