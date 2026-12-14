"""Synthetic-only computational kernels, bounded local CPU execution."""
import math
import unittest
from advanced import matmul, decay_rk4
from learning import attention, logistic_fit, sigmoid, confusion
from ml import symmetric_eigen
from quantum_reference import grover


def pharmaceutical():
    # Dimensionless one-compartment decay fixture; no dose or patient input.
    samples = [decay_rk4(1., .5, .1, n) if n else 1. for n in (0, 10, 20, 40)]
    return {'time': [0, 1, 2, 4], 'normalised_amount': samples,
            'half_life': math.log(2)/.5, 'units': 'synthetic dimensionless'}


def tiled(a, b):
    # Validate with bounded integer fixtures, not accelerator performance claims.
    if not 1 <= len(a) <= 32 or not 1 <= len(b) <= 32 or not 1 <= len(b[0]) <= 32 or any(len(r) != len(b) for r in a) or any(len(r) != len(b[0]) for r in b):
        raise ValueError('matrix shape')
    if any(type(x) is not int or abs(x)>1000 for m in (a,b) for r in m for x in r):
        raise ValueError('bounded integer input')
    c = [[0]*len(b[0]) for _ in a]
    for ii in range(0,len(a),4):
        for kk in range(0,len(b),4):
            for jj in range(0,len(b[0]),4):
                for i in range(ii,min(ii+4,len(a))):
                    for k in range(kk,min(kk+4,len(b))):
                        for j in range(jj,min(jj+4,len(b[0]))):
                            c[i][j] += a[i][k]*b[k][j]
    return c


def cpu_reference():
    a=[[i-j for j in range(7)] for i in range(5)]
    b=[[i+j for j in range(6)] for i in range(7)]
    result=tiled(a,b)
    if result!=matmul(a,b):
        raise RuntimeError('CPU parity failed')
    return {'shape':[5,7,6],'operations':5*7*6,'checksum':sum(map(sum,result)),
            'gpu_executed':False,'backend':'python_cpu_tiled'}


def model_lifecycle():
    train=[-1.,-.5,.5,1.]
    holdout=[-.8,-.2,.2,.8]
    if set(train)&set(holdout):
        raise RuntimeError('split overlap')
    w,b=logistic_fit(train,[0,0,1,1])
    predictions=[sigmoid(w*x+b) for x in holdout]
    tp,fp,tn,fn=confusion(predictions,[0,0,1,1])
    return {'model':'synthetic-logistic-v1','parameters':[w,b], 'train_count':4,
            'evaluation_count':4,'scores':predictions,'confusion':[tp,fp,tn,fn],
            'accuracy':(tp+tn)/4,'persistent':False,'external_inference':False}


def norm(x):
    mean=math.fsum(x)/len(x)
    var=math.fsum((v-mean)**2 for v in x)/len(x)
    return [(v-mean)/math.sqrt(var+1e-5) for v in x]


def transformer_reference():
    # Fixed identity Q/K/V and output projections, two heads, post-norm, ReLU FFN.
    tokens=[[1.,0.,0.,1.],[0.,1.,1.,0.]]
    out=[]
    for token in tokens:
        joined=[]
        for start in (0,2):
            head=[r[start:start+2] for r in tokens]
            joined.extend(attention(token[start:start+2],head,head))
        residual=norm([a+b for a,b in zip(token,joined)])
        out.append(norm([x+max(0.,x) for x in residual]))
    return {'heads':2,'output':out,'width':4,'projection':'identity','feed_forward':'identity_relu_identity'}


def quantum_learning():
    # Analytic single-qubit feature map Ry(x) and Z expectation, not trained QML.
    angles=[0.,math.pi/2,math.pi]
    return {'angles':angles,'z_expectation':[math.cos(x) for x in angles], 'backend':'analytic_cpu'}


def chemistry():
    # Synthetic two-site tight-binding Hamiltonian, arbitrary units, no real molecule.
    low,high=symmetric_eigen(0.,-1.,0.)
    return {'hamiltonian':[[0.,-1.],[-1.,0.]],'energies':[low,high],
            'gap':high-low,'units':'arbitrary','molecular_validation':False}


def quantum_benchmark():
    # Classical search with the marked item last versus ideal Grover reference.
    comparisons=0
    for index in range(4):
        comparisons+=1
        if index==3:
            break
    probs=grover()
    return {'classical_comparisons':comparisons,'ideal_grover_iterations':1,
            'ideal_marked_probability':probs[3],'hardware_executed':False,
            'speedup_claim':False}


class Tests(unittest.TestCase):
    def test_pharma(self):
        r=pharmaceutical()
        for t,y in zip(r['time'],r['normalised_amount']):
            self.assertAlmostEqual(y,math.exp(-.5*t),places=6)
    def test_cpu(self):
        self.assertFalse(cpu_reference()['gpu_executed'])
        self.assertEqual(tiled([[1,2]],[[3],[4]]),[[11]])
    def test_cpu_invalid(self):
        with self.assertRaises(ValueError): tiled([[1]],[[2],[3]])
        with self.assertRaises(ValueError): tiled([[1001]],[[2]])
    def test_model(self):
        r=model_lifecycle()
        self.assertEqual(r['confusion'],[2,0,2,0])
        self.assertFalse(r['persistent'])
    def test_transformer(self):
        r=transformer_reference()
        self.assertEqual(len(r['output']),2)
        for row in r['output']:
            self.assertEqual(len(row),4)
            self.assertAlmostEqual(sum(row),0)
            self.assertAlmostEqual(sum(x*x for x in row)/4,1,places=4)
        self.assertAlmostEqual(r['output'][0][0],r['output'][1][1])
        self.assertGreater(r['output'][0][0],0)
    def test_qml(self):
        for x,y in zip(quantum_learning()['z_expectation'],[1,0,-1]):
            self.assertAlmostEqual(x,y)
    def test_chemistry(self):
        self.assertEqual(chemistry()['energies'],[-1,1])
    def test_benchmark(self):
        r=quantum_benchmark()
        self.assertEqual(r['classical_comparisons'],4)
        self.assertEqual(r['ideal_marked_probability'],1)
        self.assertFalse(r['speedup_claim'])


if __name__=='__main__':
    unittest.main()
