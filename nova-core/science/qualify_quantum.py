"""Explicit offline qualification on a separately approved, pinned local environment."""
import argparse
import json
import subprocess
import sys
from importlib.metadata import version
from pathlib import Path

from reference import CIRCUITS, openqasm, probabilities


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
        if len(actual) != len(expected) or any(abs(a-b) > 1e-12 for a, b in zip(actual, probabilities(name))):
            raise RuntimeError(f"{name}: statevector mismatch")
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
    args = parser.parse_args()
    if args.mode == "qasm":
        qualify_qasm(args.qiskit_version, args.importer_version)
    else:
        qualify_qdk(args.qdk_version)
