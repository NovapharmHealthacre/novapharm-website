import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyRuns,readReleaseSnapshot,monitoredReleaseNumbers} from './intelligence-architecture-live.mjs';
const head='a'.repeat(40);
test('stale head and older attempt excluded; skipped never success',()=>{
 const base={head_sha:head,status:'completed',workflow_id:1,id:10};
 assert.deepEqual(classifyRuns([{...base,conclusion:'success'},{...base,run_attempt:2,conclusion:'failure'},{...base,workflow_id:2,id:11,conclusion:'skipped'},{...base,workflow_id:3,id:12,head_sha:'b'.repeat(40),conclusion:'success'}],head),{total:2,passed:0,failed:1,running:0,other:1});
});
test('live read reports unavailable PRs and HTTP failure as unknown',async()=>{
 const mock=async url=>url.includes('/pulls?')?{ok:true,json:async()=>[{number:1492,head:{sha:head},base:{sha:'c'.repeat(40),ref:'main'},draft:true}]}:{ok:false,status:403};
 const r=await readReleaseSnapshot([1492,1491],mock);
 assert.equal(r.rows[0].state,'unknown');assert.equal(r.rows[1].state,'unknown-not-in-open-list');
});

test('a head changed during collection invalidates prior success',async()=>{
 let reads=0;
 const mock=async url=>url.includes('/pulls?')?{ok:true,json:async()=>[{number:1492,head:{sha:++reads===1?head:'b'.repeat(40)},base:{sha:'c'.repeat(40),ref:'main'},draft:true}]}:{ok:true,json:async()=>({total_count:1,workflow_runs:[{head_sha:head,workflow_id:1,id:10,status:'completed',conclusion:'success'}]})};
 const r=await readReleaseSnapshot([1492],mock);
 assert.equal(r.rows[0].state,'unknown-head-changed');assert.equal(r.rows[0].passed,undefined);
});

function reply(body){return {ok:true,json:async()=>body};}
const pr=(base='c'.repeat(40),draft=true)=>({number:1492,head:{sha:head},base:{sha:base,ref:'parent'},draft});
const run={head_sha:head,workflow_id:1,id:10,status:'completed',conclusion:'success'};
test('parent base changes with unchanged head invalidate observed counts',async()=>{
 let reads=0;const mock=async url=>url.includes('/pulls?')?reply([pr(++reads===1?'c'.repeat(40):'d'.repeat(40))]):reply({total_count:1,workflow_runs:[run]});
 const {rows}=await readReleaseSnapshot([1492],mock);assert.equal(rows[0].state,'unknown-base-changed');assert.equal(rows[0].passed,undefined);
});
test('draft change during scan invalidates counts',async()=>{
 let reads=0;const mock=async url=>url.includes('/pulls?')?reply([pr('c'.repeat(40),++reads===1)]):reply({total_count:1,workflow_runs:[run]});
 const {rows}=await readReleaseSnapshot([1492],mock);assert.equal(rows[0].state,'unknown-review-state-changed');assert.equal(rows[0].passed,undefined);
});
test('stable parent snapshot never implies tested merge base or production acceptance',async()=>{
 const mock=async url=>url.includes('/pulls?')?reply([pr()]):reply({total_count:1,workflow_runs:[run]});
 const {rows}=await readReleaseSnapshot([1492],mock);assert.equal(rows[0].passed,1);assert.equal(rows[0].base,'c'.repeat(40));assert.equal(rows[0].mergeBaseVerified,false);
});
test('empty or stale workflow list does not imply successful CI',async()=>{
 const mock=async url=>url.includes('/pulls?')?reply([pr()]):reply({total_count:1,workflow_runs:[{...run,head_sha:'d'.repeat(40)}]});
 const {rows}=await readReleaseSnapshot([1492],mock);assert.equal(rows[0].state,'unknown-no-exact-head-runs');assert.equal(rows[0].passed,0);
});

test('engineering-only releases are monitored alongside all milestone links', () => {
  assert.deepEqual(monitoredReleaseNumbers([{relatedPrs:[1273,1492,1273]}]), [1548,1545,1541,1538,1537,1535,1534,1533,1532,1531,1528,1527,1526,1525,1524,1523,1511,1509,1506,1492,1273,495]);
  assert.deepEqual(monitoredReleaseNumbers([{relatedPrs:[1506]}], [1506,1509,1510]), [1510,1509,1506,1492]);
});
test('both dashboard modes share the complete reporting chain monitor defaults', () => {
  const base = monitoredReleaseNumbers([]);
  for (const n of [495, 1523, 1524, 1525, 1526, 1527, 1528, 1531, 1532, 1533, 1534, 1535, 1537, 1538, 1541, 1545, 1548]) assert.ok(base.includes(n));
  assert.equal(new Set(base).size, base.length);
});
test('malformed release links fail closed rather than silently disappearing', () => {
  for (const bad of [null, [{relatedPrs:null}], [{relatedPrs:[0]}], [{relatedPrs:['1273']}], [{relatedPrs:[1.5]}]]) {
    assert.throws(() => monitoredReleaseNumbers(bad), TypeError);
  }
});

// Include milestone-level negative acceptance checks in the existing architecture workflow.
import './test-intelligence-milestone-evidence.mjs';

import './test-intelligence-architecture-milestone-report.mjs';

import './test-intelligence-architecture-review-evidence.mjs';
