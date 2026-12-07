"""Explicit offline qualification on a separately approved, pinned local environment."""
import argparse
import json
import math
import re
import unittest
import subprocess
import sys
from importlib.metadata import version
from pathlib import Path

from reference import CIRCUITS, openqasm, probabilities


def assert_probabilities(actual, expected, name):
    if len(actual) != len(expected) or any(
        not math.isfinite(a) or a < 0 or a > 1 or abs(a-b) > 1e-12
        for a, b in zip(actual, expected)
    ) or abs(math.fsum(actual)-1) > 1e-12:
        raise RuntimeError(f"{name}: statevector mismatch")


class QualificationTests(unittest.TestCase):
    def test_finite(self):
        assert_probabilities([.5, .5], [.5, .5], "fixture")
        for actual in ([float("nan"), .5], [float("inf"), 0], [-.1, 1.1], [.4, .5], [.5]):
            with self.assertRaises(RuntimeError):
                assert_probabilities(actual, [.5, .5], "fixture")

    def test_all_independent_references(self):
        for name, (_, _, expected) in CIRCUITS.items():
            assert_probabilities(probabilities(name), expected, name)


def qualify_lean(executable, expected_version):
    # Caller must provide approved locally installed compiler path; no download.
    compiler = Path(executable)
    if not compiler.is_absolute() or not compiler.is_file() or not re.fullmatch(r"\d+\.\d+\.\d+", expected_version):
        raise RuntimeError("approved absolute Lean executable and exact version required")
    report = subprocess.run([str(compiler), "--version"], capture_output=True, text=True, check=True, timeout=10)
    if not re.search(r"\bversion " + re.escape(expected_version) + r"(?:,|\s|$)", report.stdout):
        raise RuntimeError("unapproved Lean compiler version")
    proof = Path(__file__).resolve().parent / "formal/Dot.lean"
    subprocess.run([str(compiler), str(proof)], check=True, timeout=30)
    print(json.dumps({"lean": expected_version, "proof": "Dot.lean", "status": "passed"}))


def qualify_qasm(expected_version, expected_importer):
    if version("qiskit") != expected_version or version("qiskit-qasm3-import") != expected_importer:
        raise RuntimeError("unapproved installed version")
    from qiskit import qasm3
    from qiskit.quantum_info import Statevector
    for name, (n, _, expected) in CIRCUITS.items():
        circuit = qasm3.loads(openqasm(name))
        if circuit.num_qubits != n or circuit.num_clbits != n:
            raise RuntimeError("register mismatch")
        unitary = circuit.remove_final_measurements(inplace=False)
        actual = Statevector.from_instruction(unitary).probabilities()
        assert_probabilities(actual, expected, name)
        assert_probabilities(actual, probabilities(name), name)
    print(json.dumps({"qiskit": expected_version, "qasm3_import": expected_importer, "circuits": len(CIRCUITS), "status": "passed"}))


def qualify_qdk(expected_version):
    if version("qdk") != expected_version:
        raise RuntimeError("unapproved installed QDK version")
    root = Path(__file__).resolve().parents[1]
    subprocess.run([sys.executable, str(root / "quantum/qsharp/validate.py"), "--simulate"], check=True, timeout=120)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    subs = parser.add_subparsers(dest="mode", required=True)
    qasm = subs.add_parser("qasm")
    qasm.add_argument("--qiskit-version", required=True)
    qasm.add_argument("--importer-version", required=True)
    qdk = subs.add_parser("qdk")
    qdk.add_argument("--qdk-version", required=True)
    lean = subs.add_parser("lean")
    lean.add_argument("--executable", required=True)
    lean.add_argument("--lean-version", required=True)
    subs.add_parser("reference-tests")
    args = parser.parse_args()
    if args.mode == "qasm":
        qualify_qasm(args.qiskit_version, args.importer_version)
    elif args.mode == "qdk":
        qualify_qdk(args.qdk_version)
    elif args.mode == "lean":
        qualify_lean(args.executable, args.lean_version)
    else:
        unittest.main(argv=[sys.argv[0]])
