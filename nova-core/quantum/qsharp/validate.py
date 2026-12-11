"""Bounded, offline Q# qualification. Reference tests do not execute Q#."""
import json
import sys
import unittest
from collections import Counter
from importlib.metadata import version
from pathlib import Path

SHOTS = 256


def check_bell(rows):
    if len(rows) != SHOTS:
        raise ValueError("unexpected shot count")
    counts = Counter()
    for row in rows:
        if not isinstance(row, (tuple, list)) or len(row) != 2 or any(type(x) is not bool for x in row):
            raise ValueError("invalid measurement shape")
        if row[0] != row[1]:
            raise ValueError("unexpected anticorrelation")
        counts["11" if row[0] else "00"] += 1
    if not 64 <= counts["11"] <= 192:
        raise ValueError("unexpected ideal Bell marginal")
    return dict(counts)


def check_deterministic(rows, expected):
    if len(rows) != SHOTS or any(type(x) is not bool or x != expected for x in rows):
        raise ValueError("deterministic reference mismatch")


class ReferenceTests(unittest.TestCase):
    def test_bell_balanced(self):
        self.assertEqual(check_bell([(False, False)] * 128 + [(True, True)] * 128), {"00": 128, "11": 128})

    def test_bell_anticorrelation(self):
        with self.assertRaises(ValueError):
            check_bell([(False, False)] * 255 + [(False, True)])

    def test_bell_degenerate(self):
        with self.assertRaises(ValueError):
            check_bell([(False, False)] * SHOTS)

    def test_shape(self):
        for rows in ([], [(0, 0)] * SHOTS, [(False,)] * SHOTS):
            with self.assertRaises(ValueError):
                check_bell(rows)

    def test_deterministic(self):
        check_deterministic([True] * SHOTS, True)
        check_deterministic([False] * SHOTS, False)
        with self.assertRaises(ValueError):
            check_deterministic([True] * 255 + [False], True)


def run_qsharp():
    from qdk import qsharp
    qsharp.init(project_root=str(Path(__file__).resolve().parent))
    check_deterministic(qsharp.run("NovaQuantum.BitFlip()", shots=SHOTS), True)
    check_deterministic(qsharp.run("NovaQuantum.HadamardRoundTrip()", shots=SHOTS), False)
    z = check_bell(qsharp.run("NovaQuantum.BellZ()", shots=SHOTS))
    x = check_bell(qsharp.run("NovaQuantum.BellX()", shots=SHOTS))
    for mode in range(4):
        check_deterministic(qsharp.run(f"NovaQuantum.TeleportCheck({mode})", shots=SHOTS), True)
    check_deterministic(qsharp.run("NovaQuantum.QftPhaseCheck()", shots=SHOTS), True)
    check_deterministic(qsharp.run("NovaQuantum.QftRoundTrip()", shots=SHOTS), True)
    check_deterministic(qsharp.run("NovaQuantum.GroverCheck()", shots=SHOTS), True)
    check_deterministic(qsharp.run("NovaQuantum.PhaseQuarterCheck()", shots=SHOTS), True)
    for mode in range(4):
        for error in range(3):
            check_deterministic(qsharp.run(f"NovaQuantum.RepetitionCheck({mode}, {error})", shots=SHOTS), True)
    check_deterministic(qsharp.run("NovaQuantum.VariationalGroundCheck()", shots=SHOTS), True)
    print(json.dumps({"schema": 4, "backend": "local_qdk_simulator", "qdk_version": version("qdk"), "shots_per_circuit": SHOTS, "bit_flip": "pass", "hadamard_round_trip": "pass", "bell_z": z, "bell_x": x, "teleport_states": 4, "qft_checks": 2, "grover": "pass", "phase_quarter": "pass", "repetition_cases": 12, "variational_ground": "pass"}, sort_keys=True))


if __name__ == "__main__":
    if sys.argv[1:] == ["--reference-tests"]:
        unittest.main(argv=[sys.argv[0]])
    elif sys.argv[1:] == ["--simulate"]:
        run_qsharp()
    else:
        raise SystemExit("usage: validate.py --reference-tests | --simulate")
