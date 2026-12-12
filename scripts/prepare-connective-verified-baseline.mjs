// Read-only provenance and candidate preparation. No deployment or payment authority.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {manifest,buildCandidate} from './prepare-connective-scoped-price-guide.mjs';
import {verifyOriginalHtml} from './lib/original-v10-v13-production-contract.mjs';
import {approvedRecovery,checkManifest,selectSealedArchive,verifyRecoveredManifest} from './lib/connective-exact-baseline-recovery.mjs';
const repo='NovapharmHealthacre/novapharm-website';
const origin='https://novapharmhealthcare.com';
const sha40=/^[a-f0-9]{40}$/;
export function trustedPublisher(run){
 if(run.repository?.full_name!==repo)return false;
 if(run.workflow_id===410325381&&run.path==='.github/workflows/publish-aws-contact-production.yml')return run.name==='Publish verified AWS-backed contact form';
 if(run.workflow_id===442964978&&run.path==='.github/workflows/oncology-v3-scoped-publication.yml')return run.event==='workflow_dispatch'&&run.actor?.login==='NovapharmHealthacre'&&(/^Oncology V12 publish [A-Za-z0-9._-]+$/.test(run.name)||run.name==='Oncology V3 scoped publication');
 return false;
}
const critical=['index.html','technology/index.html','oncology/index.html','contact/index.html','account-application/index.html','products/index.html','products/health-and-wellbeing/index.html','products/marketplace/index.html','products/nutraxin/bag/index.html','portal/index.html','legal/privacy/index.html','shopping/nutraxin-uk.tsv','assets/js/nutraxin-retail-store.js'];
const hash=b=>createHash('sha256').update(b).digest('hex');
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',timeout:15000}).trim();
const gh=(endpoint)=>JSON.parse(execFileSync('gh',['api','repos/'+repo+'/'+endpoint],{encoding:'utf8',timeout:60000,maxBuffer:32*1024*1024}));
const id=v=>{assert.ok(Number.isSafeInteger(v)&&v>0,'Invalid GitHub identifier');return v;};
export function selectBaseline(api){
 const ds=api('deployments?environment=github-pages&per_page=100');
 assert.ok(Array.isArray(ds)&&ds.length,'No deployment history');
 for(const d of ds){
  id(d.id);assert.match(d.sha,sha40);
  const statuses=api('deployments/'+d.id+'/statuses?per_page=100');
  assert.ok(Array.isArray(statuses)&&statuses.length<100,'Incomplete deployment status history');
  if(['queued','pending','in_progress'].includes(statuses[0]?.state))throw Error('Pages deployment in progress');
  const ok=statuses.find(s=>s.state==='success');if(!ok)continue;
  const prefix='https://github.com/'+repo+'/actions/runs/';
  const url=[ok.log_url,ok.target_url,...statuses.map(s=>s.log_url)].find(x=>typeof x==='string'&&x.startsWith(prefix)&&/^\d+(?:\/|$)/.test(x.slice(prefix.length)));
  assert.ok(url,'Missing trusted Pages deployment run link');
  const runId=id(Number(url.slice(prefix.length).match(/^\d+/)[0]));
  const run=api('actions/runs/'+runId);
  assert.equal(run.id,runId);assert.equal(run.head_sha,d.sha);assert.equal(run.head_branch,'main');
  assert.equal(run.status,'completed');assert.equal(run.conclusion,'success');
  assert.ok(trustedPublisher(run),'Unrecognised deployment publisher for run '+runId);
  const artifacts=api('actions/runs/'+runId+'/artifacts?per_page=100');
  assert.ok(artifacts.total_count<100,'Incomplete artifact listing');
  const exact=artifacts.artifacts.filter(a=>a.name==='github-pages'&&a.expired===false);
  if(exact.length===0&&runId===approvedRecovery.runId&&d.sha===approvedRecovery.sourceSha){
   const review=artifacts.artifacts.filter(a=>a.name==='oncology-v12-review'&&a.id===approvedRecovery.reviewArtifactId&&a.expired===false);
   assert.equal(review.length,1,'Exact retained approved Oncology review unavailable');
   return {deploymentId:d.id,statusId:id(ok.id),sourceSha:d.sha,runId,artifactId:null,reviewArtifactId:review[0].id};
  }
  assert.equal(exact.length,1,'Exact latest deployed artifact unavailable or expired for run '+runId+'; no older substitute');
  return {deploymentId:d.id,statusId:id(ok.id),sourceSha:d.sha,runId,artifactId:id(exact[0].id)};
 }
 throw Error('No successful Pages deployment');
}
export function verifyCritical(records,selected){
 const by=new Map(records.map(r=>[r.path,r]));
 return selected.map(p=>{const r=by.get(p);assert.ok(r,'Missing baseline route: '+p);return r;});
}
async function liveHash(p){
 assert.ok(/^[A-Za-z0-9._/-]+$/.test(p)&&!p.split('/').includes('..'));
 const route=p==='index.html'?'/':p.endsWith('/index.html')?'/'+p.slice(0,-10):'/'+p;
 const res=await fetch(origin+route+'?connective-baseline='+Date.now(),{redirect:'error',cache:'no-store',headers:{'Cache-Control':'no-cache, no-store'},signal:AbortSignal.timeout(30000)});
 assert.equal(res.status,200,p);const b=Buffer.from(await res.arrayBuffer());return {bytes:b.length,sha256:hash(b)};
}
async function prepare(dir){
 assert.equal(process.env.GITHUB_REPOSITORY,repo);
 const sourceSha=git('rev-parse','HEAD'),baseSha=process.env.BASELINE_MAIN_SHA;
 assert.match(sourceSha,sha40);assert.match(baseSha||'',sha40);
 assert.equal(gh('git/ref/heads/main').object.sha,baseSha,'Main changed: refresh preparation');
 if(process.env.GITHUB_EVENT_NAME==='pull_request'){
  const event=JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH,'utf8'));
  assert.equal(event.pull_request.head.repo.full_name,repo);
  assert.equal(event.pull_request.base.ref,'main');assert.equal(event.pull_request.base.sha,baseSha);assert.equal(event.pull_request.head.sha,sourceSha);
 }else {assert.equal(process.env.GITHUB_REF,'refs/heads/main');assert.equal(sourceSha,baseSha);}
 const baseline=selectBaseline(gh);
 const lineage=execFileSync('gh',['api','repos/'+repo+'/compare/'+baseline.sourceSha+'...'+baseSha,'--jq','.status'],{encoding:'utf8',timeout:60000}).trim();
 assert.ok(['ahead','identical'].includes(lineage),'Non-forward baseline');
 const archive=path.join(dir,'archive'),base=path.join(dir,'baseline'),candidate=path.join(dir,'candidate');
 fs.mkdirSync(archive,{recursive:true});
 if(baseline.reviewArtifactId){
  execFileSync('gh',['run','download',String(baseline.runId),'--repo',repo,'--name','oncology-v12-review','--dir',archive],{stdio:'inherit',timeout:300000});
  const json=name=>JSON.parse(fs.readFileSync(path.join(archive,name),'utf8'));
  const receipt=json('receipt.json'),records=checkManifest(receipt,json('artifact-manifest.json'),json('authorization.json'),baseline);
  const sealed=selectSealedArchive(gh);
  const sealedDir=path.join(dir,'sealed-archive');fs.mkdirSync(sealedDir);
  execFileSync('gh',['run','download',String(sealed.runId),'--repo',repo,'--name',sealed.name,'--dir',sealedDir],{stdio:'inherit',timeout:300000});
  assert.deepEqual(fs.readdirSync(sealedDir),['original-baseline.tar'],'Unexpected sealed archive contents');
  const tar=path.join(sealedDir,'original-baseline.tar');assert.ok(fs.lstatSync(tar).isFile());
  execFileSync('python3',['scripts/unpack-oncology-v3-baseline.py',tar,base],{stdio:'inherit',timeout:120000});
  verifyRecoveredManifest(manifest(base),records,sealed);
  console.log('Verified sealed original baseline archive',sealed.artifactId,sealed.files,sealed.baselineDigest);
 }else{
 execFileSync('gh',['run','download',String(baseline.runId),'--repo',repo,'--name','github-pages','--dir',archive],{stdio:'inherit',timeout:300000});
 const files=fs.readdirSync(archive);assert.equal(files.length,1);assert.match(files[0],/^artifact\.tar(?:\.gz)?$/);
 const tar=path.join(archive,files[0]);assert.ok(fs.lstatSync(tar).isFile());
 execFileSync('python3',['scripts/unpack-oncology-v3-baseline.py',tar,base],{stdio:'inherit',timeout:120000});
 }
 const records=manifest(base);
 const reviewed=verifyCritical(records,critical);
 for(let i=0;i<reviewed.length;i+=4)await Promise.all(reviewed.slice(i,i+4).map(async r=>{const v=await liveHash(r.path);assert.equal(v.sha256,r.sha256,'Live bytes differ: '+r.path);assert.equal(v.bytes,r.bytes);}));
 for(const [p,design] of [['index.html','homepage-v10'],['technology/index.html','intelligence-v13']]){
  const html=fs.readFileSync(path.join(base,p),'utf8');const sha=html.match(/<meta name="novapharm-source-sha" content="([a-f0-9]{40})">/)?.[1];verifyOriginalHtml(html,design,sha);
 }
 const overlay=buildCandidate(base,candidate);
 assert.deepEqual(selectBaseline(gh),baseline,'Deployment changed during preparation');
 assert.equal(gh('git/ref/heads/main').object.sha,baseSha,'Main advanced during preparation');
 const receipt={schema:'novapharm.connective.verified-baseline-candidate.v1',status:'PREPARED_NOT_AUTHORIZED_FOR_PUBLICATION',sourceSha,baseSha,baseline,sealedArchive:baseline.reviewArtifactId?selectSealedArchive(gh):null,verifiedLivePaths:reviewed.map(x=>x.path),overlay};
 fs.mkdirSync(path.join(dir,'review'),{recursive:true});
 fs.writeFileSync(path.join(dir,'review','receipt.json'),JSON.stringify(receipt,null,2)+'\n');
 console.log(JSON.stringify(receipt,null,2));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
 assert.equal(process.argv.length,3,'Usage: node scripts/prepare-connective-verified-baseline.mjs NEW_WORK_DIRECTORY');
 prepare(path.resolve(process.argv[2])).catch(e=>{console.error(e.message);process.exitCode=1;});
}
