// Read-only audit of the exact Pages deployment that succeeded before receipt
// re-download failed. This never republishes or authorizes checkout.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {manifest,verifyDelta} from './prepare-connective-scoped-price-guide.mjs';
import {validateReview,verifyLiveRecords} from './connective-guarded-price-guide-publication.mjs';
import {verifyCritical} from './prepare-connective-verified-baseline.mjs';
const repo='NovapharmHealthacre/novapharm-website',runId=48227899605,sourceSha='559724aa4bafc53a0c47de08888a9996b0ec2722',preparedRun=48225600203;
const expectedDigest='093f2440b5b70a0fc34d51e0522b48dfb5fed8e014b108d4c608751501e6d09f';
const priorBaseline='8595ab6796af6dafa7d8022a06324bbdcc640bce';
const api=p=>JSON.parse(execFileSync('gh',['api','repos/'+repo+'/'+p],{encoding:'utf8',timeout:60000,maxBuffer:32*1024*1024}));
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const json=p=>JSON.parse(fs.readFileSync(p,'utf8'));
// An environment job can be marked failed after its Pages deployment step
// succeeds. Never skip a newer failed attempt and assume its predecessor is live.
function latest(){
 const ds=api('deployments?environment=github-pages&per_page=100');
 assert.ok(Array.isArray(ds)&&ds.length);
 const d=ds[0];assert.ok(Number.isSafeInteger(d.id));
 const ss=api('deployments/'+d.id+'/statuses?per_page=100');
 assert.ok(Array.isArray(ss)&&ss.length>0&&ss.length<100);
 const status=ss[0];assert.ok(Number.isSafeInteger(status.id));
 assert.ok(['success','failure','error'].includes(status.state),'Latest deployment is not terminal; refresh audit');
 console.error('Latest Pages environment attempt',d.id,d.sha,status.state,status.id);
 return {deployment:d,status,statuses:ss};
}
function artifact(id,name,expectedId,expectedDigest){
 const list=api('actions/runs/'+id+'/artifacts?per_page=100');
 assert.ok(list.total_count<100);
 const matches=list.artifacts.filter(a=>a.name===name&&a.expired===false);
 assert.equal(matches.length,1,'Exact retained evidence unavailable: '+name);
 assert.equal(matches[0].id,expectedId);assert.equal(matches[0].digest,expectedDigest);return matches[0];
}
function download(id,name,dir){
 fs.mkdirSync(dir,{recursive:false});
 execFileSync('gh',['run','download',String(id),'--repo',repo,'--name',name,'--dir',dir],{stdio:'inherit',timeout:300000});
}
async function audit(dir){
 assert.equal(process.env.GITHUB_REPOSITORY,repo);
 const current=latest();
 assert.equal(current.deployment.sha,sourceSha,'Different latest deployment attempt; audit refused');
 const link='https://github.com/'+repo+'/actions/runs/'+runId;
 assert.ok(current.statuses.some(s=>[s.log_url,s.target_url].some(u=>u===link||typeof u==='string'&&u.startsWith(link+'/'))),'Latest deployment attempt is not the pinned dispatch');
 const run=api('actions/runs/'+runId);
 assert.equal(run.id,runId);assert.equal(run.repository?.full_name,repo);assert.equal(run.head_repository?.full_name,repo);
 assert.equal(run.head_sha,sourceSha);assert.equal(run.head_branch,'main');assert.equal(run.event,'workflow_dispatch');assert.equal(run.actor?.login,'NovapharmHealthacre');
 assert.equal(run.workflow_id,446403391);assert.equal(run.path,'.github/workflows/connective-scoped-price-guide-publication.yml');assert.equal(run.status,'completed');assert.equal(run.conclusion,'failure');
 const jobs=api('actions/runs/'+runId+'/jobs?per_page=100');assert.equal(jobs.total_count,2);
 const candidate=jobs.jobs.find(j=>j.name==='candidate'),publish=jobs.jobs.find(j=>j.name==='publish');
 assert.equal(candidate?.conclusion,'success');assert.equal(publish?.conclusion,'failure');
 for(const name of ['Recheck exact uploaded Pages bytes, authorization and deployment ancestry','Publish approved static guide only'])assert.equal(publish.steps.find(s=>s.name===name)?.conclusion,'success');
 assert.equal(publish.steps.find(s=>s.name==='Verify exact changed and protected live bytes')?.conclusion,'failure');
 artifact(runId,'connective-publication-evidence',16247529819,'sha256:500a660de2172495242b105fcecb5599558a69532023f179d8b8edc31a2c87c0');
 artifact(runId,'github-pages',16247504782,'sha256:9102e1aa0bb1a4f560bee14733f1dde55ff33787f53ed14ba4a3d66a3ba9f76e');
 const priorRun=api('actions/runs/'+preparedRun);assert.equal(priorRun.id,preparedRun);
 const a=api('actions/runs/'+preparedRun+'/artifacts?per_page=100');assert.ok(a.total_count<100);
 const matches=a.artifacts.filter(x=>x.name==='connective-baseline-review'&&x.expired===false);assert.equal(matches.length,1);
 fs.mkdirSync(dir,{recursive:false});
 const prior=path.join(dir,'prior'),review=path.join(dir,'review'),archive=path.join(dir,'archive'),site=path.join(dir,'candidate');
 download(preparedRun,'connective-baseline-review',prior);download(runId,'connective-publication-evidence',review);download(runId,'github-pages',archive);
 const receipt=json(path.join(prior,'receipt.json')),browser=json(path.join(prior,'browser-acceptance.json'));
 validateReview({receipt,browser,run:priorRun,artifact:matches[0],sourceSha,approvedDigest:expectedDigest});
 assert.deepEqual(json(path.join(review,'receipt.json')),receipt);assert.deepEqual(json(path.join(review,'browser-acceptance.json')),browser);
 const e=json(path.join(review,'publication-evidence.json'));
 assert.equal(e.schema,'novapharm.connective.static-guide-publication.v1');assert.equal(e.sourceSha,sourceSha);assert.equal(e.approvedDigest,expectedDigest);
 assert.equal(e.preparedRun,preparedRun);assert.equal(e.preparedArtifactId,matches[0].id);assert.equal(e.owner,'NovapharmHealthacre');assert.equal(e.checkoutAuthority,false);
 assert.deepEqual(e.baseline,receipt.baseline);assert.equal(digest(e.baselineManifest),receipt.overlay.baselineDigest);
 assert.deepEqual(e.baselineRecords,verifyCritical(e.baselineManifest,receipt.verifiedLivePaths));
 assert.deepEqual(fs.readdirSync(archive),['artifact.tar']);
 execFileSync('python3',['scripts/unpack-oncology-v3-baseline.py',path.join(archive,'artifact.tar'),site],{stdio:'inherit',timeout:120000});
 const records=manifest(site);assert.equal(records.length,1949);assert.equal(digest(records),expectedDigest);
 verifyDelta(e.baselineManifest,records);
 assert.deepEqual(e.deliveryRecords,records.filter(r=>e.scope.includes(r.path)));
 const live=[...e.baselineRecords.filter(r=>!e.scope.includes(r.path)),...e.deliveryRecords];
 await verifyLiveRecords(live,'published');
 assert.deepEqual(latest(),current,'Deployment changed during audit');
 fs.writeFileSync(path.join(review,'post-publication-audit.json'),JSON.stringify({schema:'novapharm.connective.read-only-live-audit.v1',sourceSha,runId,preparedRun,candidateDigest:expectedDigest,files:records.length,liveVerified:live.map(r=>r.path),deploymentId:current.deployment.id,statusId:current.status.id,environmentStatus:current.status.state,pagesStepSucceeded:true,checkoutAuthority:false,publicationPerformed:false},null,2)+'\n');
 console.log('PASS read-only audit: 1949 exact artifact files, 15 exact live routes; no redeployment or payment changes.');
}
const [mode,dir]=process.argv.slice(2);
if(mode==='select'){
 const current=latest(),d=current.deployment;
 if(d.sha===sourceSha)console.log('audit');
 else if(d.sha===priorBaseline&&current.status.state==='success')console.log('prepare');
 else throw Error('Unexpected deployment; no automatic preparation or audit');
}else if(mode==='audit'){assert.ok(path.isAbsolute(dir||''));await audit(dir);}
else throw Error('Expected select or audit');
