import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyRuns,readReleaseSnapshot} from './intelligence-architecture-live.mjs';
const head='a'.repeat(40);
test('stale head and older attempt excluded; skipped never success',()=>{
 const base={head_sha:head,status:'completed',workflow_id:1,id:10};
 assert.deepEqual(classifyRuns([{...base,conclusion:'success'},{...base,run_attempt:2,conclusion:'failure'},{...base,workflow_id:2,id:11,conclusion:'skipped'},{...base,workflow_id:3,id:12,head_sha:'b'.repeat(40),conclusion:'success'}],head),{total:2,passed:0,failed:1,running:0,other:1});
});
test('live read reports unavailable PRs and HTTP failure as unknown',async()=>{
 const mock=async url=>url.includes('/pulls?')?{ok:true,json:async()=>[{number:1492,head:{sha:head},draft:true}]}:{ok:false,status:403};
 const r=await readReleaseSnapshot([1492,1491],mock);
 assert.equal(r.rows[0].state,'unknown');assert.equal(r.rows[1].state,'unknown-not-in-open-list');
});

test('a head changed during collection invalidates prior success',async()=>{
 let reads=0;
 const mock=async url=>url.includes('/pulls?')?{ok:true,json:async()=>[{number:1492,head:{sha:++reads===1?head:'b'.repeat(40)},draft:true}]}:{ok:true,json:async()=>({total_count:1,workflow_runs:[{head_sha:head,workflow_id:1,id:10,status:'completed',conclusion:'success'}]})};
 const r=await readReleaseSnapshot([1492],mock);
 assert.equal(r.rows[0].state,'unknown-head-changed');assert.equal(r.rows[0].passed,undefined);
});
