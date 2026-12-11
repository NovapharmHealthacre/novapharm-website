"""Bounded synthetic numerical and quantum references; no external execution."""
import math
import sys
import unittest

CIRCUITS = {
    'bit_flip': (1, [('x', 0)], [0.0, 1.0]),
    'hadamard_round_trip': (1, [('h', 0), ('h', 0)], [1.0, 0.0]),
    'bell_z': (2, [('h', 0), ('cx', 0, 1)], [0.5, 0.0, 0.0, 0.5]),
    'bell_x': (2, [('h', 0), ('cx', 0, 1), ('h', 0), ('h', 1)], [0.5, 0.0, 0.0, 0.5]),
    'superposition': (1, [('h', 0)], [0.5, 0.5]),
}


def probabilities(name):
    n, gates, _ = CIRCUITS[name]
    state = [1.0] + [0.0] * ((1 << n) - 1)
    for gate, *args in gates:
        mask = 1 << args[0]
        if gate == 'cx':
            target = 1 << args[1]
            for i in range(len(state)):
                if i & mask and not i & target:
                    j = i | target
                    state[i], state[j] = state[j], state[i]
        else:
            for i in range(len(state)):
                if not i & mask:
                    j = i | mask
                    a, b = state[i], state[j]
                    if gate == 'h':
                        state[i], state[j] = (a+b)/math.sqrt(2), (a-b)/math.sqrt(2)
                    elif gate == 'x':
                        state[i], state[j] = b, a
                    else:
                        raise ValueError('unsupported gate')
    return [v*v for v in state]


def openqasm(name):
    n, gates, _ = CIRCUITS[name]
    lines = ['OPENQASM 3.0;', 'include "stdgates.inc";', f'qubit[{n}] q;', f'bit[{n}] c;']
    for gate, *args in gates:
        lines.append(gate + ' ' + ', '.join(f'q[{i}]' for i in args) + ';')
    lines.extend(f'c[{i}] = measure q[{i}];' for i in range(n))
    return '\n'.join(lines) + '\n'


def dot(a, b):
    if len(a) != len(b) or not 1 <= len(a) <= 1024:
        raise ValueError('invalid vector shape')
    if not all(math.isfinite(x) for x in (*a, *b)):
        raise ValueError('nonfinite vector')
    result = math.fsum(x*y for x, y in zip(a, b))
    if not math.isfinite(result):
        raise ValueError('nonfinite result')
    return result


def bayes(prior, likelihood, alternative):
    if not all(math.isfinite(x) and 0 <= x <= 1 for x in (prior, likelihood, alternative)):
        raise ValueError('invalid probability')
    denominator = prior*likelihood + (1-prior)*alternative
    if denominator <= 0:
        raise ValueError('undefined conditional probability')
    return prior*likelihood / denominator


class Tests(unittest.TestCase):
    def test_quantum_probabilities(self):
        for name, (_, _, expected) in CIRCUITS.items():
            actual = probabilities(name)
            self.assertAlmostEqual(sum(actual), 1.0)
            for a, b in zip(actual, expected):
                self.assertAlmostEqual(a, b)

    def test_qasm_bell(self):
        self.assertEqual(openqasm('bell_z'), 'OPENQASM 3.0;\ninclude "stdgates.inc";\nqubit[2] q;\nbit[2] c;\nh q[0];\ncx q[0], q[1];\nc[0] = measure q[0];\nc[1] = measure q[1];\n')

    def test_unknown_circuit(self):
        with self.assertRaises(KeyError):
            openqasm('unknown')

    def test_dot(self):
        self.assertEqual(dot([1, 2, 3], [4, 5, 6]), 32)
        self.assertEqual(dot([1, -1], [1, 1]), 0)

    def test_dot_denials(self):
        for a, b in [([], []), ([1], [1, 2]), ([math.inf], [1]), ([1]*1025, [1]*1025)]:
            with self.assertRaises(ValueError):
                dot(a, b)

    def test_bayes(self):
        self.assertAlmostEqual(bayes(.2, .8, .1), 2/3)
        self.assertEqual(bayes(0, .8, .1), 0)

    def test_bayes_denials(self):
        for args in [(-.1, .5, .5), (.5, 0, 0), (.5, math.nan, .5)]:
            with self.assertRaises(ValueError):
                bayes(*args)


if __name__ == '__main__':
    if len(sys.argv) == 3 and sys.argv[1] == '--emit-qasm':
        print(openqasm(sys.argv[2]), end='')
    elif sys.argv[1:] == ['--test']:
        unittest.main(argv=[sys.argv[0]])
    else:
        raise SystemExit('usage: reference.py --test | --emit-qasm NAME')
