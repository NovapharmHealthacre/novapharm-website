import test from 'node:test';
import assert from 'node:assert/strict';
import {energy,evaluate,runHybridReference} from './quantum-hybrid-reference.mjs';
import {readFileSync} from 'node:fs';
test('fixed classical optimum and feasibility',()=>{
  assert.deepEqual(Array.from({length:8},(_,i)=>energy(i)),[32,10,11,5,13,7,8,18]);
  assert.throws(()=>energy(8)); assert.throws(()=>energy(0.1));
});
test('unitary simulation and zero-angle reference',()=>{
  const base=evaluate(0,0);
  assert.ok(base.probabilities.every(p=>Math.abs(p-0.125)<1e-12));
  assert.ok(Math.abs(evaluate(0.7,0.4).probabilities.reduce((a,p)=>a+p,0)-1)<1e-12);
  assert.throws(()=>evaluate(NaN,0)); assert.throws(()=>evaluate(0,Infinity));
});
test('bounded deterministic benchmark with no advantage or execution grant',()=>{
  const r=runHybridReference(); assert.deepEqual(r,runHybridReference());
  assert.equal(r.optimum,5); assert.deepEqual(r.optimalStates,[3]); assert.equal(r.gridEvaluations,256);
  assert.ok(r.bestExpectation>=r.optimum-1e-12 && r.bestExpectation<=r.uniformExpectation);
  assert.ok(r.optimalProbability>=0 && r.optimalProbability<=1);
  for(const key of ['hardwareUsed','productionApproved','independentlyReplicated','quantumAdvantageDemonstrated']) assert.equal(r[key],false);
});
test('research files stay on the exact private publication allowlists',()=>{
  for(const name of ['publish-aws-contact-production.yml','dispatch-approved-aws-contact-release.yml']){
    const source=readFileSync(new URL('../../.github/workflows/'+name,import.meta.url),'utf8');
    for(const path of ["scripts/research/quantum-hybrid-reference.mjs","scripts/research/test-quantum-hybrid-reference.mjs",".github/workflows/intelligence-quantum-hybrid-reference.yml","docs/intelligence/QUANTUM_HYBRID_REFERENCE_20261203.md"]) assert.ok(source.includes(path+'|'), name+' missing '+path);
    assert.ok(source.includes('private_only=true'));
  }
});
