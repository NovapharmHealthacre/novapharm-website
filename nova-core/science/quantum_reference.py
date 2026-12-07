"""Independent analytic references, not Q# execution."""
import cmath
import math
import unittest


def grover():
    initial=[.5]*4
    marked=[*initial[:3],-initial[3]]
    mean=sum(marked)/4
    return [(2*mean-a)**2 for a in marked]


def phase_estimation(phase):
    if not math.isfinite(phase) or not 0<=phase<1:
        raise ValueError('phase outside [0,1)')
    return [abs(sum(cmath.exp(2j*math.pi*k*(phase-j/4)) for k in range(4))/4)**2 for j in range(4)]


class Tests(unittest.TestCase):
    def test_grover(self):
        self.assertEqual(grover(),[0,0,0,1])
    def test_phase(self):
        for j in range(4):
            for i,p in enumerate(phase_estimation(j/4)):
                self.assertAlmostEqual(p,float(i==j),places=12)
    def test_non_grid_phase(self):
        self.assertAlmostEqual(sum(phase_estimation(.1)),1,places=12)
    def test_invalid_phase(self):
        with self.assertRaises(ValueError): phase_estimation(1)


if __name__=='__main__':
    unittest.main()
