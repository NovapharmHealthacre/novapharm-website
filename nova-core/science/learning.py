"""Bounded synthetic learning and sequence references; no clinical use."""
import math
import unittest


def check(values):
    if any(not math.isfinite(v) or abs(v) > 1e6 for v in values):
        raise ValueError('outside numerical domain')


def principal_axis(points):
    if not 2 <= len(points) <= 1024 or any(len(p) != 2 for p in points):
        raise ValueError('shape')
    check(v for p in points for v in p)
    n = len(points)
    mx, my = (math.fsum(p[i] for p in points)/n for i in range(2))
    a = math.fsum((x-mx)**2 for x,y in points)/(n-1)
    b = math.fsum((x-mx)*(y-my) for x,y in points)/(n-1)
    d = math.fsum((y-my)**2 for x,y in points)/(n-1)
    radius = math.hypot((a-d)/2,b)
    if radius <= 1e-12:
        raise ValueError('nonunique principal axis')
    theta = .5*math.atan2(2*b,a-d)
    return (a+d)/2+radius, (math.cos(theta),math.sin(theta))


def sigmoid(z):
    return 1/(1+math.exp(-z)) if z >= 0 else math.exp(z)/(1+math.exp(z))


def logistic_fit(x, y, steps=200):
    if not 2 <= len(x) <= 1024 or len(x)!=len(y) or set(y)!={0,1} or type(steps) is not int or not 1 <= steps <= 512:
        raise ValueError('invalid sample')
    if any(not math.isfinite(v) or abs(v)>1 for v in x):
        raise ValueError('predictor must be scaled to [-1,1]')
    w=b=0.
    for _ in range(steps):
        errors=[sigmoid(w*v+b)-t for v,t in zip(x,y)]
        w-=.5*math.fsum(e*v for e,v in zip(errors,x))/len(x)
        b-=.5*math.fsum(errors)/len(x)
    return w,b


def confusion(scores, labels, threshold=.5):
    if not 1 <= len(scores) <= 4096 or len(scores)!=len(labels) or not 0<=threshold<=1 or any(t not in (0,1) for t in labels) or any(not 0<=p<=1 for p in scores):
        raise ValueError('invalid classification inputs')
    return tuple(sum((p>=threshold)==pred and t==truth for p,t in zip(scores,labels)) for pred,truth in [(True,1),(True,0),(False,0),(False,1)])


def backprop(x,w,v,target):
    check((x,w,v,target))
    h=math.tanh(w*x)
    error=v*h-target
    return .5*error**2, (error*v*(1-h*h)*x,error*h)


def attention(query,keys,values):
    if not 1 <= len(query) <= 32 or not 1 <= len(keys) <= 64 or len(keys)!=len(values) or any(len(k)!=len(query) for k in keys) or not 1<=len(values[0])<=32 or any(len(v)!=len(values[0]) for v in values):
        raise ValueError('shape')
    check([*query,*(v for k in keys for v in k),*(v for row in values for v in row)])
    logits=[math.fsum(a*b for a,b in zip(query,k))/math.sqrt(len(query)) for k in keys]
    weights=[math.exp(z-max(logits)) for z in logits]
    den=math.fsum(weights)
    return tuple(math.fsum(w*v for w,v in zip(weights,col))/den for col in zip(*values))


def alignment_score(a,b):
    if not 1<=len(a)<=128 or not 1<=len(b)<=128 or set(a+b)-set('ACGT'):
        raise ValueError('bounded DNA alphabet')
    prev=[-j for j in range(len(b)+1)]
    for i,x in enumerate(a,1):
        row=[-i]
        for j,y in enumerate(b,1):
            row.append(max(prev[j-1]+(2 if x==y else -1),prev[j]-1,row[-1]-1))
        prev=row
    return prev[-1]


class Tests(unittest.TestCase):
    def test_pca(self):
        value,axis=principal_axis([(-1,-1),(0,0),(1,1)])
        self.assertAlmostEqual(value,2)
        self.assertAlmostEqual(abs(axis[0]),2**-.5)
        self.assertAlmostEqual(axis[0],axis[1])
    def test_pca_degenerate(self):
        with self.assertRaises(ValueError): principal_axis([(1,1),(1,1)])
    def test_logistic(self):
        w,b=logistic_fit([-1,-.5,.5,1],[0,0,1,1])
        self.assertGreater(w,2)
        self.assertAlmostEqual(b,0)
        self.assertEqual(confusion([sigmoid(w*x+b) for x in [-1,-.5,.5,1]],[0,0,1,1]),(2,0,2,0))
    def test_classification(self):
        self.assertEqual(confusion([.9,.8,.2,.1],[1,0,1,0]),(1,1,1,1))
    def test_gradient(self):
        x,w,v,t=.7,.3,.4,.2
        _,g=backprop(x,w,v,t)
        eps=1e-5
        self.assertAlmostEqual(g[0],(backprop(x,w+eps,v,t)[0]-backprop(x,w-eps,v,t)[0])/(2*eps),places=9)
        self.assertAlmostEqual(g[1],(backprop(x,w,v+eps,t)[0]-backprop(x,w,v-eps,t)[0])/(2*eps),places=9)
    def test_attention(self):
        self.assertEqual(attention([1,0],[[1,0],[1,0]],[[2,4],[4,6]]),(3,5))
    def test_alignment(self):
        self.assertEqual(alignment_score('ACGT','ACGT'),8)
        self.assertEqual(alignment_score('ACGT','AGT'),5)
    def test_denials(self):
        for fn,args in [(attention,([1],[],[])),(alignment_score,('X','A')),(logistic_fit,([0,0],[1,1])),(confusion,([math.nan],[1]))]:
            with self.assertRaises(ValueError): fn(*args)


if __name__=='__main__':
    unittest.main()
