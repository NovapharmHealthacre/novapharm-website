import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {prepareIndependentReview} from './intelligence-architecture-review-evidence.mjs';
const packet=JSON.parse(readFileSync(new URL('../docs/intelligence/independent-review-evidence-20261204.json',import.meta.url),'utf8'));
test('thirty exact-head review packets remain non-authorizing',()=>{
 const r=prepareIndependentReview(packet);assert.equal(r.length,30);
 assert.equal(r.filter(x=>x.blockers.includes("registered-ci-incomplete")).length,1);
 assert.equal(r.filter(x=>x.blockers.includes("draft")).length,24);
 assert.equal(r.filter(x=>x.blockers.includes("parent-promotion-unverified")).length,20);
 assert.ok(r.every(x=>!x.mergeAuthorized&&!x.productionAccepted&&x.blockers.includes("independent-approval-unverified")));
});
test('duplicates, special holds and asserted authority fail closed',()=>{
 for(const mutate of [p=>{p.rows[1].number=p.rows[0].number},p=>{p.rows[0].number=1467},p=>{p.rows[0].mergeAuthorized=true},p=>{p.rows[0].head="stale"},p=>{p.rows[0].requiredChecksVerified=true},p=>{p.rows.pop()}]){
 const p=structuredClone(packet);mutate(p);assert.throws(()=>prepareIndependentReview(p),TypeError);
 }
});

test('commit evidence must contain literal string SHAs, not a coercible value',()=>{
 for(const field of ['head','base']){
  const p=structuredClone(packet);
  p.rows[0][field]=[p.rows[0][field]];
  assert.throws(()=>prepareIndependentReview(p),TypeError);
 }
});
test('cyclic review dependencies are not an actionable review packet',()=>{
 const p=structuredClone(packet);
 const [a,b,c]=p.rows;
 a.parentPr=b.number;
 b.parentPr=c.number;
 c.parentPr=a.number;
 assert.throws(()=>prepareIndependentReview(p),/Cyclic review dependency/);
});
