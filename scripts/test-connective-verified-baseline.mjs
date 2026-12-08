import test from 'node:test';
import assert from 'node:assert/strict';
import {selectBaseline,verifyCritical} from './prepare-connective-verified-baseline.mjs';
const sha='a'.repeat(40),runUrl='https://github.com/NovapharmHealthacre/novapharm-website/actions/runs/123';
function api(overrides={}){
 const data={
  'deployments?environment=github-pages&per_page=100':[{id:1,sha}],
  'deployments/1/statuses?per_page=100':[{id:2,state:'success',log_url:runUrl}],
  'actions/runs/123':{id:123,head_sha:sha,head_branch:'main',status:'completed',conclusion:'success',name:'Oncology V3 scoped publication'},
  'actions/runs/123/artifacts?per_page=100':{total_count:1,artifacts:[{id:3,name:'github-pages',expired:false}]},...overrides};
 return p=>{assert.ok(Object.hasOwn(data,p),'Unexpected API path: '+p);return data[p];};
}
test('exact successful deployed artifact is selected',()=>assert.deepEqual(selectBaseline(api()),{deploymentId:1,statusId:2,sourceSha:sha,runId:123,artifactId:3}));
test('expired exact artifact blocks fallback',()=>assert.throws(()=>selectBaseline(api({'actions/runs/123/artifacts?per_page=100':{total_count:1,artifacts:[{id:3,name:'github-pages',expired:true}]}})),/unavailable or expired/));
test('pending deployment blocks preparation',()=>assert.throws(()=>selectBaseline(api({'deployments/1/statuses?per_page=100':[{id:2,state:'in_progress'}]})),/in progress/));
test('untrusted publisher or source mismatch denied',()=>{for(const run of [{id:123,head_sha:sha,head_branch:'main',status:'completed',conclusion:'success',name:'Untrusted publisher'},{id:123,head_sha:'b'.repeat(40),head_branch:'main',status:'completed',conclusion:'success',name:'Oncology V3 scoped publication'}])assert.throws(()=>selectBaseline(api({'actions/runs/123':run})));});
test('every critical path is mandatory',()=>{const r={path:'index.html',bytes:1,sha256:'a'};assert.deepEqual(verifyCritical([r],['index.html']),[r]);assert.throws(()=>verifyCritical([r],['oncology/index.html']));});
