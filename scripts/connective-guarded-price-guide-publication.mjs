// Exact reviewed static price guide only. No authority over checkout or customer services.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {manifest,verifyDelta} from './prepare-connective-scoped-price-guide.mjs';
import {selectBaseline,verifyCritical} from './prepare-connective-verified-baseline.mjs';
const repo='NovapharmHealthacre/novapharm-website';
const owner='NovapharmHealthacre';
const scope=['assets/css/connective-price-guide-scoped.css','products/health-and-wellbeing/index.html','products/health-and-wellbeing/price-guide/index.html'];
const sha40=/^[a-f0-9]{40}$/,sha64=/^[a-f0-9]{64}$/;
const hash=x=>createHash('sha256').update(x).digest('hex');
const digest=x=>hash(JSON.stringify(x));
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const api=p=>JSON.parse(execFileSync('gh',['api','repos/'+repo+'/'+p],{encoding:'utf8',timeout:60000,maxBuffer:32*1024*1024}));
const git=(...a)=>execFileSync('git',a,{encoding:'utf8',timeout:15000}).trim();
export function validateReview({receipt,browser,run,artifact,sourceSha,approvedDigest}){
 assert.match(sourceSha,sha40);assert.match(approvedDigest,sha64);
 assert.equal(run.repository?.full_name,repo);assert.equal(run.head_repository?.full_name,repo);
 assert.equal(run.workflow_id,445647804);assert.equal(run.path,'.github/workflows/connective-verified-pages-baseline.yml');
 assert.equal(run.head_sha,sourceSha);assert.equal(run.head_branch,'main');assert.equal(run.event,'push');
 assert.equal(run.status,'completed');assert.equal(run.conclusion,'success');
 assert.equal(artifact.name,'connective-baseline-review');assert.equal(artifact.expired,false);
 assert.equal(receipt.schema,'novapharm.connective.verified-baseline-candidate.v1');
 assert.equal(receipt.status,'PREPARED_NOT_AUTHORIZED_FOR_PUBLICATION');assert.equal(receipt.sourceSha,sourceSha);assert.equal(receipt.baseSha,sourceSha);
 assert.equal(receipt.overlay.rows,297);assert.equal(receipt.overlay.candidateDigest,approvedDigest);
 assert.deepEqual(receipt.overlay.changed.map(x=>x.path).sort(),scope);
 assert.equal(browser.sourceSha,sourceSha);assert.equal(browser.candidateDigest,approvedDigest);assert.equal(browser.collectionLink,true);assert.equal(browser.productionAuthorization,false);
 assert.deepEqual(browser.checks.map(c=>[c.engine,c.width,c.rows,c.pass]),[['chromium',1440,297,true],['chromium',390,297,true],['webkit',1440,297,true],['webkit',390,297,true]]);
 return receipt;
}
function exactOwner(){
 assert.equal(process.env.GITHUB_REPOSITORY,repo);assert.equal(process.env.GITHUB_EVENT_NAME,'workflow_dispatch');
 assert.equal(process.env.GITHUB_REF,'refs/heads/main');assert.equal(process.env.GITHUB_ACTOR,owner);assert.equal(process.env.GITHUB_TRIGGERING_ACTOR,owner);
 const s=process.env.EXPECTED_SHA;assert.match(s||'',sha40);
 assert.equal(process.env.GITHUB_SHA,s);assert.equal(git('rev-parse','HEAD'),s);assert.equal(api('git/ref/heads/main').object.sha,s,'Main advanced');
 assert.match(process.env.PREPARED_RUN||'',/^\d+$/);assert.match(process.env.APPROVED_DIGEST||'',sha64);
 return s;
}
function prior(dir,s){
 const runId=Number(process.env.PREPARED_RUN);
 assert.ok(Number.isSafeInteger(runId)&&runId>0);
 const run=api('actions/runs/'+runId);assert.equal(run.id,runId);
 const a=api('actions/runs/'+runId+'/artifacts?per_page=100');
 assert.ok(a.total_count<100);
 const items=a.artifacts.filter(x=>x.name==='connective-baseline-review'&&x.expired===false);
 assert.equal(items.length,1,'Missing reviewed preparation');
 const d=path.join(dir,'prior-review');fs.mkdirSync(d,{recursive:true});
 execFileSync('gh',['run','download',String(runId),'--repo',repo,'--name','connective-baseline-review','--dir',d],{stdio:'inherit',timeout:120000});
 const receipt=read(path.join(d,'receipt.json')),browser=read(path.join(d,'browser-acceptance.json'));
 return {receipt:validateReview({receipt,browser,run,artifact:items[0],sourceSha:s,approvedDigest:process.env.APPROVED_DIGEST}),browser,artifactId:items[0].id};
}
function baselineWithoutOwnPending(p){
 const data=api(p);
 if(p!=='deployments?environment=github-pages&per_page=100')return data;
 const s=process.env.EXPECTED_SHA,runId=process.env.GITHUB_RUN_ID;
 return data.filter(d=>{
  if(d.sha!==s)return true;
  const statuses=api('deployments/'+d.id+'/statuses?per_page=100');
  const top=statuses[0];const run='https://github.com/'+repo+'/actions/runs/'+runId;
  const own=top&&[top.log_url,top.target_url].some(u=>u===run||typeof u==='string'&&u.startsWith(run+'/'));
  return !(own&&['queued','pending','in_progress'].includes(top.state));
 });
}
// The HTTP targets are fixed source-code constants, never constructed from
// manifest or receipt data. Only expected sizes and digests come from files.
const liveTargets=Object.freeze([
 ['index.html','https://novapharmhealthcare.com/'],
 ['technology/index.html','https://novapharmhealthcare.com/technology/'],
 ['oncology/index.html','https://novapharmhealthcare.com/oncology/'],
 ['contact/index.html','https://novapharmhealthcare.com/contact/'],
 ['account-application/index.html','https://novapharmhealthcare.com/account-application/'],
 ['products/index.html','https://novapharmhealthcare.com/products/'],
 ['products/health-and-wellbeing/index.html','https://novapharmhealthcare.com/products/health-and-wellbeing/'],
 ['products/marketplace/index.html','https://novapharmhealthcare.com/products/marketplace/'],
 ['products/nutraxin/bag/index.html','https://novapharmhealthcare.com/products/nutraxin/bag/'],
 ['portal/index.html','https://novapharmhealthcare.com/portal/'],
 ['legal/privacy/index.html','https://novapharmhealthcare.com/legal/privacy/'],
 ['shopping/nutraxin-uk.tsv','https://novapharmhealthcare.com/shopping/nutraxin-uk.tsv'],
 ['assets/js/nutraxin-retail-store.js','https://novapharmhealthcare.com/assets/js/nutraxin-retail-store.js'],
 ['products/health-and-wellbeing/price-guide/index.html','https://novapharmhealthcare.com/products/health-and-wellbeing/price-guide/'],
 ['assets/css/connective-price-guide-scoped.css','https://novapharmhealthcare.com/assets/css/connective-price-guide-scoped.css']
].map(Object.freeze));
export function validateLiveRecords(records,stage){
 assert.ok(['baseline','published'].includes(stage));
 const required=liveTargets.filter(([p])=>stage==='published'||!scope.includes(p)||p==='products/health-and-wellbeing/index.html');
 const by=new Map(records.map(r=>[r.path,r]));
 assert.equal(by.size,records.length,'Duplicate live verification record');
 assert.equal(by.size,required.length,'Missing or additional live verification records');
 for(const [p] of required){
  const r=by.get(p);assert.ok(r,'Missing approved public verification route: '+p);
  assert.match(r.sha256,sha64);assert.ok(Number.isSafeInteger(r.bytes)&&r.bytes>=0);
 }
 return by;
}
async function verifyLiveRecords(records,stage){
 const by=validateLiveRecords(records,stage);
 for(const [p,url] of liveTargets){
  // Only the fixed allowlist determines outbound URLs. No file data is sent.
  if(stage==='baseline'&&scope.includes(p)&&p!=='products/health-and-wellbeing/index.html')continue;
  const res=await fetch(url+'?connective-release='+Date.now(),{method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(30000)});
  assert.equal(res.status,200,p);
  const b=Buffer.from(await res.arrayBuffer()),r=by.get(p);
  assert.equal(b.length,r.bytes,p);assert.equal(hash(b),r.sha256,'Live bytes differ: '+p);
 }
}
function verifyCandidate(dir,receipt){
 const before=manifest(path.join(dir,'baseline')),after=manifest(path.join(dir,'candidate'));
 assert.equal(digest(before),receipt.overlay.baselineDigest);assert.equal(digest(after),receipt.overlay.candidateDigest);
 verifyDelta(before,after);
 assert.deepEqual(after.filter(r=>scope.includes(r.path)).sort((a,b)=>a.path.localeCompare(b.path,'en')), [...receipt.overlay.changed].sort((a,b)=>a.path.localeCompare(b.path,'en')));
 return {before,after};
}
async function main(){
 const [mode,dir]=process.argv.slice(2);assert.ok(path.isAbsolute(dir||''));
 const s=exactOwner();
 // The general production hold and every customer permission must remain unchanged.
 const constraints=read('config/intelligence/owner-production-constraints.json');
 assert.equal(constraints.productionSignoff,'not_granted');
 assert.equal(constraints.publicBrandingRelease?.enabled,true);
 assert.equal(constraints.publicBrandingRelease?.scope,'public-static-with-preserved-contact');
 assert.equal(constraints.publicBrandingRelease?.signoff,'granted');
 assert.equal(Object.keys(constraints.productionPermissions).length,11);
 assert.ok(Object.values(constraints.productionPermissions).every(v=>v===false));
 const review=prior(dir,s),receipt=review.receipt;
 const local=read(path.join(dir,'review','receipt.json'));
 assert.deepEqual(local,receipt,'Prepared receipt differs from exact-main review');
 const browser=read(path.join(dir,'review','browser-acceptance.json'));assert.deepEqual(browser,review.browser);
 if(mode==='authorize'){
  const {before,after}=verifyCandidate(dir,receipt);
  const baselineRecords=verifyCritical(before,receipt.verifiedLivePaths);
  assert.deepEqual(selectBaseline(api),receipt.baseline);
  await verifyLiveRecords(baselineRecords,'baseline');
  fs.writeFileSync(path.join(dir,'review','publication-evidence.json'),JSON.stringify({schema:'novapharm.connective.static-guide-publication.v1',sourceSha:s,approvedDigest:receipt.overlay.candidateDigest,preparedRun:Number(process.env.PREPARED_RUN),preparedArtifactId:review.artifactId,baseline:receipt.baseline,baselineManifest:before,baselineRecords,deliveryRecords:after.filter(r=>scope.includes(r.path)),unchangedCount:before.length-1,owner,scope,checkoutAuthority:false},null,2)+'\n');
 }else if(mode==='prepublish'){
  const e=read(path.join(dir,'review','publication-evidence.json'));
  assert.equal(e.sourceSha,s);assert.equal(e.approvedDigest,receipt.overlay.candidateDigest);assert.equal(e.preparedArtifactId,review.artifactId);assert.equal(e.owner,owner);assert.deepEqual(e.scope,scope);assert.equal(e.checkoutAuthority,false);
  assert.deepEqual(e.baseline,receipt.baseline);
  assert.equal(digest(e.baselineManifest),receipt.overlay.baselineDigest);
  assert.deepEqual(e.baselineRecords,verifyCritical(e.baselineManifest,receipt.verifiedLivePaths));
  const candidate=manifest(path.join(dir,'candidate'));
  assert.equal(digest(candidate),e.approvedDigest);
  verifyDelta(e.baselineManifest,candidate);
  assert.deepEqual(candidate.filter(r=>scope.includes(r.path)),e.deliveryRecords);
  assert.deepEqual(selectBaseline(baselineWithoutOwnPending),receipt.baseline,'Baseline advanced after acceptance');
  await verifyLiveRecords(e.baselineRecords,'baseline');
 }else if(mode==='live'){
  const e=read(path.join(dir,'review','publication-evidence.json'));assert.equal(e.approvedDigest,receipt.overlay.candidateDigest);assert.equal(e.sourceSha,s);
  const records=[...e.baselineRecords.filter(r=>!scope.includes(r.path)),...e.deliveryRecords];
  let err;for(let attempt=0;attempt<12;attempt++){try{await verifyLiveRecords(records,'published');err=null;break;}catch(e){err=e;await new Promise(r=>setTimeout(r,5000));}}if(err)throw err;
  console.log('Verified exact live guide, collection, stylesheet and preserved reference routes. No checkout activation.');
 }else throw Error('Unsupported publication operation');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)main().catch(e=>{console.error(e.message);process.exitCode=1;});
