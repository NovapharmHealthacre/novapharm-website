"""Synthetic, bounded numerical reference models; no clinical use."""
import math
import unittest


def bounded(*values):
    if any(not math.isfinite(x) or abs(x) > 1e6 for x in values):
        raise ValueError('outside numerical domain')


def symmetric_eigen(a, b, d):
    bounded(a, b, d)
    mid = (a+d)/2
    radius = math.hypot((a-d)/2,b)
    return mid-radius, mid+radius


def cholesky(a,b,d):
    bounded(a,b,d)
    if a <= 0:
        raise ValueError('not positive definite')
    l = math.sqrt(a)
    m = b/l
    residual = d-m*m
    if residual <= 0:
        raise ValueError('not positive definite')
    return l,m,math.sqrt(residual)


def gradient(x):
    bounded(x)
    h = 1e-4
    return (((x+h)-2)**2-((x-h)-2)**2)/(2*h)


def descent(x, steps=32):
    bounded(x)
    if type(steps) is not int or not 1 <= steps <= 128:
        raise ValueError('step count')
    for _ in range(steps):
        x -= .25*gradient(x)
    return x


def regression(x,y):
    if len(x)!=len(y) or not 2<=len(x)<=1024:
        raise ValueError('sample shape')
    bounded(*x,*y)
    mx,my=math.fsum(x)/len(x),math.fsum(y)/len(y)
    den=math.fsum((v-mx)**2 for v in x)
    if den<1e-12:
        raise ValueError('degenerate predictor')
    slope=math.fsum((a-mx)*(b-my) for a,b in zip(x,y))/den
    return my-slope*mx,slope


def sigmoid(z):
    bounded(z)
    if z>=0:
        return 1/(1+math.exp(-z))
    e=math.exp(z)
    return e/(1+e)


def neuron(x,w,b):
    if len(x)!=len(w) or not 1<=len(x)<=1024:
        raise ValueError('shape')
    bounded(*x,*w,b)
    return sigmoid(math.fsum(a*c for a,c in zip(x,w))+b)


def two_level_energy(a,b,d):
    return symmetric_eigen(a,b,d)[0]


class Tests(unittest.TestCase):
    def test_eigen(self):
        self.assertEqual(symmetric_eigen(2,1,2),(1,3))
    def test_cholesky(self):
        self.assertEqual(cholesky(4,2,2),(2,1,1))
    def test_nonpositive(self):
        with self.assertRaises(ValueError): cholesky(1,2,1)
    def test_gradient(self):
        self.assertAlmostEqual(gradient(3),2,places=8)
    def test_descent(self):
        self.assertAlmostEqual(descent(-1),2,places=7)
    def test_regression(self):
        self.assertEqual(regression([0,1,2],[1,3,5]),(1,2))
    def test_degenerate(self):
        with self.assertRaises(ValueError): regression([1,1],[1,2])
    def test_sigmoid(self):
        self.assertEqual(sigmoid(0),.5)
        self.assertEqual(sigmoid(-1000),0)
    def test_neuron(self):
        self.assertEqual(neuron([1,2],[2,-1],0),.5)
    def test_energy(self):
        self.assertEqual(two_level_energy(2,1,2),1)
    def test_denials(self):
        with self.assertRaises(ValueError): symmetric_eigen(math.nan,0,0)
        with self.assertRaises(ValueError): neuron([],[],0)
        with self.assertRaises(ValueError): descent(0,129)


if __name__=='__main__':
    unittest.main()
