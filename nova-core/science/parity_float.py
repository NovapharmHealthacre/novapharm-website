"""Compare fixed scientific fixtures on the qualified Rust toolchain."""
import math
import subprocess
import sys
from pathlib import Path
from ml import symmetric_eigen, cholesky, gradient, regression, neuron


def expected():
    return {
        'eigen': symmetric_eigen(2,1,2),
        'cholesky': cholesky(4,2,2),
        'gradient': (gradient(3),),
        'regression': regression([0,1,2],[1,3,5]),
        'neuron': (neuron([1,2],[2,-1],0),),
    }


def compare(output):
    target = expected()
    for line in output.splitlines():
        name, *values = line.split('\t')
        reference = target.pop(name)
        if len(values)!=len(reference) or not all(math.isclose(float(a),b,rel_tol=1e-10,abs_tol=1e-10) for a,b in zip(values,reference)):
            raise ValueError(f'{name}: parity mismatch')
    if target:
        raise ValueError('missing cases')


if __name__=='__main__':
    if sys.argv[1:]==['--reference']:
        for name,values in expected().items():
            print(name,*values,sep='\t')
    elif sys.argv[1:]==['--parity']:
        output=subprocess.check_output(['cargo','run','--quiet','--locked','--offline','-p','nova-analytics','--example','float_parity'],cwd=Path(__file__).resolve().parents[1],text=True,timeout=120)
        compare(output)
        print('5/5 floating-point parity fixtures passed')
    else:
        raise SystemExit('usage: parity_float.py --reference | --parity')
