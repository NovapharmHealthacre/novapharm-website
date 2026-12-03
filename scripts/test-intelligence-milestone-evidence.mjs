import test from 'node:test';
import assert from 'node:assert/strict';
import {reconcileMilestoneEvidence as reconcile} from './intelligence-milestone-evidence.mjs';
const milestone = (relatedPrs=[1273], id='NPI-001') => ({id,title:'Reference milestone',state:'unreconciled',relatedPrs});
const row = (number=1273, patch={}) => ({number,head:'a'.repeat(40),base:'b'.repeat(40),baseRef:'main',draft:false,state:'observed',partial:false,total:2,passed:2,failed:0,running:0,other:0,...patch});
const one = (m,r) => reconcile([m],{rows:r})[0];
test('all registered passes never promote a milestone or grant production authority',()=>{
 const r=one(milestone(),[row()]);
 assert.equal(r.evidenceState,'related-registered-ci-passed');
 assert.equal(r.sourceState,'unreconciled');
 assert.equal(r.requiredChecksVerified,false);assert.equal(r.milestoneAccepted,false);assert.equal(r.productionAccepted,false);
});
test('unmapped historical records and absent PR evidence remain distinct',()=>{
 assert.equal(one(milestone([],'CORE-01'),[]).evidenceState,'unmapped');
 assert.equal(one(milestone(),[]).evidenceState,'unknown-related-evidence');
});
test('truncated, invalid and stale evidence never counts as passed',()=>{
 for(const patch of [{partial:true},{partial:undefined},{state:'unknown-head-changed'},{head:'abc'},{base:undefined},{draft:undefined},{total:3},{passed:-1},{total:0,passed:0},{baseRef:''}]) assert.equal(one(milestone(),[row(1273,patch)]).evidenceState,'unknown-related-evidence');
});
test('failures, queued and cancelled/skipped checks remain outstanding',()=>{
 for(const [patch,expected] of [[{passed:1,failed:1},'failed-related-release'],[{passed:1,running:1},'incomplete-related-ci'],[{passed:1,other:1},'incomplete-related-ci']]) assert.equal(one(milestone(),[row(1273,patch)]).evidenceState,expected);
});
test('protected releases cannot be promoted by green workflows',()=>{
 for(const n of [1467,495]) {const r=one(milestone([n]),[row(n)]);assert.equal(r.evidenceState,'protected-review-required');assert.equal(r.protectedHold,true);assert.equal(r.productionAccepted,false);}
});
test('duplicate or invalid identities fail closed; duplicate links are deduplicated',()=>{
 assert.throws(()=>reconcile([milestone(),milestone()],{rows:[]}));
 assert.throws(()=>reconcile([milestone()],{rows:[row(),row()]}));
 assert.throws(()=>one(milestone(['1273']),[]));
 assert.throws(()=>one(milestone([1273],'invalid'),[]));
 assert.equal(one(milestone([1273,1273]),[row()]).releases.length,1);
});
test('225 records reconcile without dropping identities or promoting any maturity state',()=>{
 const ms=[...Array.from({length:65},(_,i)=>milestone([],`CORE-${String(i+1).padStart(2,'0')}`)),...Array.from({length:40},(_,i)=>milestone([],`AI-${String(i+1).padStart(2,'0')}`)),...Array.from({length:120},(_,i)=>milestone([1273],`NPI-${String(i+1).padStart(3,'0')}`))];
 const rs=reconcile(ms,{rows:[row()]});assert.equal(rs.length,225);assert.equal(rs.filter(r=>r.evidenceState==='unmapped').length,105);assert.equal(rs.filter(r=>r.evidenceState==='related-registered-ci-passed').length,120);assert.ok(rs.every(r=>r.productionAccepted===false&&r.milestoneAccepted===false));
});
