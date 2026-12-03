# Hybrid Optimization Lab — bounded offline reference

Advances #886 and #176; does not replace the existing seven-module quantum contract.

The deliberately synthetic fixed three-bit problem chooses two of three hypothetical suppliers with costs 2, 3, 5. The objective is sum of selected costs plus 8 times the squared deviation from two selected items. Classical exhaustive enumeration gives optimum 5 (basis index 3). A depth-one QAOA-style cost phase and independent X mixers are evaluated by exact classical complex state-vector simulation over a fixed 16-by-16 angle grid. No vendor, actual supplier, clinical record, network, package installation, hardware, or paid job is used.

Local observed Node 22.16.0 reference: 256 grid evaluations, uniform expected penalized cost 13, best expected cost 7.2928932188134485, optimal-state probability 0.7285533905932737. The three numerical tests passed locally; CI and private routing regression acceptance are still required. This is not quantum advantage: exhaustive enumeration is exact and cheaper at this scale. No independent replication, scientific discovery, clinical utility or production certification is claimed.

The existing Cirq Bell, molecular H2, noise and resource references remain separate. Qualtran, qsim, TensorFlow Quantum, external hardware and operational optimization require their own qualification. All owner production and spending restrictions remain unchanged.
