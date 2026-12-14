"""Synthetic quantum reference mathematics, no simulator or hardware claims."""
import math
import unittest


def energy(theta):
    if not math.isfinite(theta) or not -math.pi<=theta<=math.pi:
        raise ValueError('bounded angle')
    # H = 2I + X, state Ry(theta)|0>.
    return 2+math.sin(theta)


def vqe_grid():
    candidates=[-math.pi+2*math.pi*i/256 for i in range(257)]
    theta=min(candidates,key=energy)
    return theta,energy(theta)


def repetition_decode(bits):
    if len(bits)!=3 or any(type(x) is not int or x not in (0,1) for x in bits):
        raise ValueError('three binary bits required')
    return int(sum(bits)>=2)


def qft_resources(n):
    if type(n) is not int or not 1<=n<=64:
        raise ValueError('bounded qubit count')
    # Textbook exact QFT: logical gate counts, not fault-tolerant estimates.
    return {'logical_qubits':n,'hadamard':n,'controlled_phase':n*(n-1)//2,'swap':n//2}


class Tests(unittest.TestCase):
    def test_vqe(self):
        theta,e=vqe_grid()
        self.assertAlmostEqual(theta,-math.pi/2)
        self.assertAlmostEqual(e,1)
    def test_repetition(self):
        for bit in (0,1):
            for i in range(3):
                bits=[bit]*3
                bits[i]^=1
                self.assertEqual(repetition_decode(bits),bit)
    def test_two_errors(self):
        self.assertEqual(repetition_decode([1,1,0]),1)
    def test_resources(self):
        self.assertEqual(qft_resources(4),{'logical_qubits':4,'hadamard':4,'controlled_phase':6,'swap':2})
    def test_invalid(self):
        for fn,arg in [(energy,math.nan),(repetition_decode,[0,1]),(qft_resources,65)]:
            with self.assertRaises(ValueError): fn(arg)


if __name__=='__main__':
    unittest.main()
