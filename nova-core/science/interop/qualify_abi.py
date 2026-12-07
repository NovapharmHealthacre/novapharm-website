"""Actual C ABI via ctypes, fixed synthetic spend workload only."""
import ctypes as c
import json
import statistics
import sys
import time
from pathlib import Path

MAX = (1 << 64) - 1


def main(path):
    lib = c.CDLL(str(Path(path).resolve()))
    for name, args, result in [('nova_reset', [], c.c_uint32), ('nova_set_line', [c.c_uint32, c.c_uint64, c.c_uint64], c.c_uint32), ('nova_spend', [c.c_uint32], c.c_uint32), ('nova_result', [], c.c_uint64)]:
        fn = getattr(lib, name)
        fn.argtypes, fn.restype = args, result
    cases = [([], 0, 0), ([(2, 150), (3, 20)], 0, 360), ([(1, MAX)], 0, MAX), ([(2, MAX)], 2, 0), ([(1, MAX), (1, 1)], 2, 0)]
    for rows, status, expected in cases:
        assert lib.nova_reset() == 0
        for i, (q, p) in enumerate(rows):
            assert lib.nova_set_line(i, q, p) == 0
        assert lib.nova_spend(len(rows)) == status and lib.nova_result() == expected
    assert lib.nova_reset() == 0
    assert lib.nova_spend(1) == 1 and lib.nova_result() == 0
    assert lib.nova_set_line(1000, 1, 1) == 1
    assert lib.nova_set_line(0xffffffff, 1, 1) == 1
    assert lib.nova_spend(1001) == 1 and lib.nova_result() == 0
    assert lib.nova_reset() == 0
    for i in range(1000):
        assert lib.nova_set_line(i, i + 1, 2) == 0
    def batch():
        for _ in range(100):
            assert lib.nova_spend(1000) == 0 and lib.nova_result() == 1001000
    batch()
    times = []
    for _ in range(31):
        start = time.perf_counter_ns()
        batch()
        times.append(time.perf_counter_ns() - start)
    print(json.dumps(dict(backend='cpp_ctypes', fixed_checks=9, workload='synthetic_spend_v1', rows=1000, repeats=100, samples=31, expected=1001000, median_ns=statistics.median(times), p95_ns=sorted(times)[29], productionAccepted=False)))


if __name__ == '__main__':
    main(sys.argv[1])
