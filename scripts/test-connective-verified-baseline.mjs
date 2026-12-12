import test from 'node:test';
import assert from 'node:assert/strict';
import {selectBaseline,verifyCritical,trustedPublisher} from './prepare-connective-verified-baseline.mjs';
const sha='a'.repeat(40),runUrl='https://github.com/NovapharmHealthacre/novapharm-website/actions/runs/123';
function api(overrides={}){
 const data={
  'deployments?environment=github-pages&per_page=100':[{id:1,sha}],
  'deployments/1/statuses?per_page=100':[{id:2,state:'success',log_url:runUrl}],
  'actions/runs/123':{id:123,head_sha:sha,head_branch:'main',status:'completed',conclusion:'success',name:'Oncology V12 publish owner-v126-publish-1796564714435330000',workflow_id:442964978,path:'.github/workflows/oncology-v3-scoped-publication.yml',event:'workflow_dispatch',actor:{login:'NovapharmHealthacre'},repository:{full_name:'NovapharmHealthacre/novapharm-website'}},
  'actions/runs/123/artifacts?per_page=100':{total_count:1,artifacts:[{id:3,name:'github-pages',expired:false}]},...overrides};
 return p=>{assert.ok(Object.hasOwn(data,p),'Unexpected API path: '+p);return data[p];};
}
test('exact successful deployed artifact is selected',()=>assert.deepEqual(selectBaseline(api()),{deploymentId:1,statusId:2,sourceSha:sha,runId:123,artifactId:3}));
test('expired exact artifact blocks fallback',()=>assert.throws(()=>selectBaseline(api({'actions/runs/123/artifacts?per_page=100':{total_count:1,artifacts:[{id:3,name:'github-pages',expired:true}]}})),/unavailable or expired/));
test('pending deployment blocks preparation',()=>assert.throws(()=>selectBaseline(api({'deployments/1/statuses?per_page=100':[{id:2,state:'in_progress'}]})),/in progress/));
test('untrusted publisher or source mismatch denied',()=>{for(const run of [{id:123,head_sha:sha,head_branch:'main',status:'completed',conclusion:'success',name:'Untrusted publisher'},{id:123,head_sha:'b'.repeat(40),head_branch:'main',status:'completed',conclusion:'success',name:'Oncology V3 scoped publication'}])assert.throws(()=>selectBaseline(api({'actions/runs/123':run})));});
test('every critical path is mandatory',()=>{const r={path:'index.html',bytes:1,sha256:'a'};assert.deepEqual(verifyCritical([r],['index.html']),[r]);assert.throws(()=>verifyCritical([r],['oncology/index.html']));});

test('dynamic Oncology publish run accepted only with exact workflow provenance',()=>{
 const run=api()('actions/runs/123');assert.equal(trustedPublisher(run),true);
 for(const patch of [{name:'Oncology V12 prepare candidate'},{workflow_id:1},{path:'.github/workflows/untrusted.yml'},{actor:{login:'another-user'}},{repository:{full_name:'other/repo'}}])assert.equal(trustedPublisher({...run,...patch}),false);
});

import {createHash} from 'node:crypto';
import {approvedRecovery,checkManifest,sealedArchive,selectSealedArchive,verifyRecoveredManifest} from './lib/connective-exact-baseline-recovery.mjs';
test('review recovery is restricted to exact approved run and artifact',()=>{
 const b=approvedRecovery,run={...api()('actions/runs/123'),id:b.runId,head_sha:b.sourceSha};
 const base='https://github.com/NovapharmHealthacre/novapharm-website/actions/runs/';
 const fixture={'deployments?environment=github-pages&per_page=100':[{id:1,sha:b.sourceSha}],'deployments/1/statuses?per_page=100':[{id:2,state:'success',log_url:base+b.runId}],['actions/runs/'+b.runId]:run,['actions/runs/'+b.runId+'/artifacts?per_page=100']:{total_count:1,artifacts:[{id:b.reviewArtifactId,name:'oncology-v12-review',expired:false}]}};
 assert.equal(selectBaseline(api(fixture)).reviewArtifactId,b.reviewArtifactId);
 assert.throws(()=>selectBaseline(api({...fixture,['actions/runs/'+b.runId+'/artifacts?per_page=100']:{total_count:1,artifacts:[{id:999,name:'oncology-v12-review',expired:false}]}})));
});
test('manifest digest, scope, path and byte validation fail closed',()=>{
 const h=x=>createHash('sha256').update(x).digest('hex');
 const record={path:'index.html',bytes:1,sha256:h('a')};
 const records=[record],anchor={runId:123,sourceSha:sha};
 const unsigned={schema:'novapharm.oncology.scoped-exact-artifact.v12',sourceSha:sha,scope:['/oncology/'],artifactDigest:h(JSON.stringify(records))};
 const receipt={...unsigned,digest:h(JSON.stringify(unsigned))};anchor.receiptDigest=receipt.digest;
 const authorization={sourceSha:sha,digest:receipt.digest,scope:['/oncology/'],owner:'NovapharmHealthacre',ownerAcceptance:{mode:'sole-owner-corporate-editorial-acceptance',independentReviewPerformed:false}};
 assert.deepEqual(checkManifest(receipt,records,authorization,anchor,anchor),records);
 assert.throws(()=>checkManifest(receipt,[{...record,path:'../index.html'}],authorization,anchor,anchor));
 assert.throws(()=>checkManifest(receipt,records,{...authorization,digest:'wrong'},anchor,anchor));
});

test('sealed archive source is pinned to exact successful workflow, run, artifact and digest',()=>{
 const a=sealedArchive,repo='NovapharmHealthacre/novapharm-website';
 const run={id:a.runId,workflow_id:a.workflowId,path:'.github/workflows/connective-verified-pages-baseline.yml',head_sha:a.sourceSha,head_branch:'feat/connective-verified-pages-baseline-20261208',event:'pull_request',repository:{full_name:repo},head_repository:{full_name:repo},status:'completed',conclusion:'success'};
 const item={id:a.artifactId,name:a.name,digest:a.digest,expired:false};
 const fixture=(r=run,i=item)=>api({['actions/runs/'+a.runId]:r,['actions/runs/'+a.runId+'/artifacts?per_page=100']:{total_count:1,artifacts:[i]}});
 assert.deepEqual(selectSealedArchive(fixture()),a);
 for(const patch of [{expired:true},{id:1},{digest:'sha256:wrong'}])assert.throws(()=>selectSealedArchive(fixture(run,{...item,...patch})));
 for(const patch of [{head_sha:sha},{workflow_id:1},{conclusion:'failure'},{head_repository:{full_name:'other/repo'}}])assert.throws(()=>selectSealedArchive(fixture({...run,...patch})));
});
test('sealed archive rejects any changed, missing or additional file',()=>{
 const h=x=>createHash('sha256').update(x).digest('hex');
 const records=[{path:'index.html',bytes:1,sha256:h('a')}];
 const anchor={files:1,baselineDigest:h(JSON.stringify(records))};
 assert.doesNotThrow(()=>verifyRecoveredManifest(records,records,anchor));
 assert.throws(()=>verifyRecoveredManifest([{...records[0],sha256:h('b')}],records,anchor));
 assert.throws(()=>verifyRecoveredManifest([],records,anchor));
 assert.throws(()=>verifyRecoveredManifest([...records,{path:'other.html',bytes:1,sha256:h('a')}],records,anchor));
 assert.throws(()=>verifyRecoveredManifest(records,[{...records[0],path:'different.html'}],anchor));
});
