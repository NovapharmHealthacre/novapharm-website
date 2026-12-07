"""Bounded synthetic scientific reference algorithms, not clinical models."""
import math
import unittest


def finite(x):
    if not math.isfinite(x):
        raise ValueError('nonfinite')
    return x


def matmul(a, b):
    for m in (a, b):
        if not 1 <= len(m) <= 32 or not 1 <= len(m[0]) <= 32 or any(len(r) != len(m[0]) for r in m):
            raise ValueError('matrix shape')
        for r in m:
            for v in r:
                finite(v)
    if len(a[0]) != len(b):
        raise ValueError('incompatible matrices')
    return [[finite(math.fsum(x*y for x, y in zip(r, c))) for c in zip(*b)] for r in a]


def trapezoid(y, h):
    if not 2 <= len(y) <= 4097 or finite(h) <= 0:
        raise ValueError('invalid grid')
    return finite(h * math.fsum(finite(v) * (.5 if i in (0, len(y)-1) else 1) for i, v in enumerate(y)))


def decay_rk4(y, rate, h, steps):
    if finite(rate) < 0 or finite(y) < 0 or finite(h) <= 0 or type(steps) is not int or not 1 <= steps <= 4096 or rate*h > 1:
        raise ValueError('invalid decay parameters')
    for _ in range(steps):
        k1 = -rate*y
        k2 = -rate*(y+h*k1/2)
        k3 = -rate*(y+h*k2/2)
        k4 = -rate*(y+h*k3)
        y = finite(y+h*(k1+2*k2+2*k3+k4)/6)
    return y


def mean_variance(values):
    if not 2 <= len(values) <= 4096:
        raise ValueError('sample size')
    mean = finite(math.fsum(finite(v) for v in values)/len(values))
    variance = finite(math.fsum((v-mean)**2 for v in values)/(len(values)-1))
    return mean, variance


def wilson(successes, n):
    if type(n) is not int or type(successes) is not int or not 1 <= n <= 10**9 or not 0 <= successes <= n:
        raise ValueError('invalid binomial counts')
    z = 1.959963984540054
    p = successes/n
    d = 1+z*z/n
    mid = (p+z*z/(2*n))/d
    half = z*math.sqrt(p*(1-p)/n+z*z/(4*n*n))/d
    return max(0., mid-half), min(1., mid+half)


def quadratic_minimum(center, lo, hi):
    if finite(lo) > finite(hi):
        raise ValueError('invalid bounds')
    return min(hi, max(lo, finite(center)))


class Tests(unittest.TestCase):
    def test_matrix(self):
        self.assertEqual(matmul([[1,2],[3,4]], [[5,6],[7,8]]), [[19,22],[43,50]])

    def test_matrix_denials(self):
        for a,b in [([],[[1]]), ([[1,2]],[[3]]), ([[1],[2,3]],[[1]]), ([[math.nan]],[[1]])]:
            with self.assertRaises(ValueError):
                matmul(a,b)

    def test_integration(self):
        self.assertAlmostEqual(trapezoid([i/100 for i in range(101)], .01), .5)
        self.assertAlmostEqual(trapezoid([(i/100)**2 for i in range(101)], .01), 1/3, places=4)

    def test_integration_denial(self):
        with self.assertRaises(ValueError):
            trapezoid([1,2], 0)

    def test_rk4(self):
        self.assertAlmostEqual(decay_rk4(1, 1, .01, 100), math.exp(-1), places=8)

    def test_rk4_denial(self):
        with self.assertRaises(ValueError):
            decay_rk4(1, 1, 2, 100)

    def test_stats(self):
        self.assertEqual(mean_variance([1,2,3,4,5]), (3,2.5))

    def test_stats_denial(self):
        with self.assertRaises(ValueError):
            mean_variance([1])

    def test_wilson(self):
        lo,hi = wilson(50,100)
        self.assertAlmostEqual(lo,.4038315,places=6)
        self.assertAlmostEqual(hi,.5961685,places=6)
        self.assertAlmostEqual(wilson(0,100)[0],0)

    def test_wilson_denial(self):
        with self.assertRaises(ValueError):
            wilson(101,100)

    def test_optimization(self):
        self.assertEqual(quadratic_minimum(4,0,3),3)
        self.assertEqual(quadratic_minimum(2,0,3),2)
        self.assertEqual(quadratic_minimum(-1,0,3),0)

    def test_optimization_denial(self):
        with self.assertRaises(ValueError):
            quadratic_minimum(0,2,1)


if __name__ == '__main__':
    unittest.main()
