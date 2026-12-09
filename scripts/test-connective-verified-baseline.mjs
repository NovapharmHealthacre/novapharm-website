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
import {approvedRecovery,checkManifest,exactBytes,recoverExact,integrityFor} from './lib/connective-exact-baseline-recovery.mjs';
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
 assert.equal(exactBytes(record,Buffer.from('a')).toString(),'a');assert.throws(()=>exactBytes(record,Buffer.from('b')));
});

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
test('recovery rejects mismatched remote bytes and never follows a local symlink',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'connective-recovery-'));
 try{
  const root=path.join(dir,'source');fs.mkdirSync(root);
  const record={path:'index.html',bytes:1,sha256:createHash('sha256').update('a').digest('hex')};
  const local=path.join(root,'index.html');const outside=path.join(dir,'outside');fs.writeFileSync(outside,'a');fs.symlinkSync(outside,local);
  const bad=path.join(dir,'bad');let remote=0;
  await assert.rejects(recoverExact([record],root,bad,async()=>{remote++;return Buffer.from('b');}),/Unverified recovery content/);
  assert.equal(remote,1);assert.equal(fs.existsSync(path.join(bad,'index.html')),false);
  const good=path.join(dir,'good');await recoverExact([record],root,good,async()=>Buffer.from('a'));
  assert.equal(fs.readFileSync(path.join(good,'index.html'),'utf8'),'a');
  assert.equal(fs.readFileSync(outside,'utf8'),'a');
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('HTTP fetch enforces approved response integrity before consumption',async()=>{
 const r={sha256:createHash('sha256').update('approved').digest('hex')};
 const ok=await fetch('data:text/plain,approved',{integrity:integrityFor(r)});
 assert.equal(await ok.text(),'approved');
 await assert.rejects(fetch('data:text/plain,changed',{integrity:integrityFor(r)}));
 assert.throws(()=>integrityFor({sha256:'invalid'}));
});
