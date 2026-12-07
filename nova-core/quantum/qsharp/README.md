# NOVA Q# local qualification V1
Refs #1491, #1498 (NPI-052/060 partial source evidence), #1485, #1624. No milestone completion or live runtime claim.
Four fixed synthetic circuits: X, H-H, Bell in Z and X measurement bases. Maximum 2 qubits per circuit, 256 shots each. Ideal expected outcomes: X true; H-H false; Bell 00/11 only, equal probabilities; broad acceptance band 64..192 occurrences of 11 out of 256. These are simulator sanity checks, not a Bell inequality experiment or hardware qualification.

Run from this directory:
- python3 validate.py --reference-tests (stdlib only)
- python3 validate.py --simulate (requires independently qualified and version-pinned Microsoft qdk in an isolated environment; no Azure extra or credentials).
The simulator command intentionally fails if QDK is absent. It records installed version and actual counts only after passing all checks. Reference tests are synthetic fixtures, not Q# execution. No auto-install or new hosted CI workflow. Before accepting: review dependency licence and lock hashes, install from approved offline wheelhouse, compile/run all circuits, record exact version/host/commit and JSON evidence, repeat on qualified host. Existing protected checks must remain intact.
Official API: https://learn.microsoft.com/en-us/azure/quantum/install-qdk-quantum-simulators
Project layout: https://learn.microsoft.com/en-us/azure/quantum/how-to-work-with-qsharp-projects

Q# remains an explicit research component of the existing conditional language register. No change to existing architecture weights; Q# shares the formal/quantum research allocation with Lean/OpenQASM. No new external calls, Azure/Braket resources, hardware execution, clinical inference, application endpoints, data rights, expenditure, deployment or emails. Existing #1485 optimisation candidate remains authoritative; no duplicated QAOA implementation. Preserve #1467/#495 and independent acceptance.
