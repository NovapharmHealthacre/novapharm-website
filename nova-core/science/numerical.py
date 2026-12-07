"""Independent checked i64 arithmetic for synthetic parity fixtures."""
import subprocess
import sys
from pathlib import Path

LO, HI = -(1 << 63), (1 << 63) - 1


def checked(x):
    if not LO <= x <= HI:
        raise OverflowError
    return x


def calculate(op, a, b):
    if not 1 <= len(a) <= 1024 or (op == 'dot' and len(a) != len(b)):
        raise ValueError
    total = 0
    for i, x in enumerate(a):
        checked(x)
        if op == 'dot':
            term = checked(x * checked(b[i]))
        elif op == 'squares':
            term = checked(x * x)
        elif op == 'sum':
            term = x
        else:
            raise ValueError
        total = checked(total + term)
    return total


def reference():
    lines = []
    for row in Path(__file__).with_name('numerical.tsv').read_text().splitlines():
        name, op, a, b, expected = row.split('\t')
        try:
            result = str(calculate(op, [int(x) for x in a.split(',') if x], [int(x) for x in b.split(',') if x]))
        except OverflowError:
            result = 'OVERFLOW'
        except ValueError:
            result = 'INVALID'
        if result != expected:
            raise RuntimeError(f'{name}: {result} != {expected}')
        lines.append(f'{name}\t{result}')
    return '\n'.join(lines) + '\n'


if __name__ == '__main__':
    result = reference()
    if sys.argv[1:] == ['--parity']:
        core = Path(__file__).resolve().parents[1]
        actual = subprocess.check_output(['cargo', 'run', '--quiet', '--locked', '--offline', '-p', 'nova-analytics', '--example', 'numerical_parity'], cwd=core, text=True, timeout=120)
        if actual != result:
            raise RuntimeError('Rust/Python parity mismatch')
    elif sys.argv[1:] != ['--reference']:
        raise SystemExit('usage: numerical.py --reference | --parity')
    print(result, end='')
