// One-time recovery of the exact successfully published Oncology baseline.
// The retained approved review manifest, not a new build or an older artifact,
// determines every byte. This module never grants publication authority.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const hash=b=>createHash('sha256').update(b).digest('hex');
export const approvedRecovery=Object.freeze({runId:47656809534,reviewArtifactId:15990448814,sourceSha:'8595ab6796af6dafa7d8022a06324bbdcc640bce',receiptDigest:'8b382a13cb3bd12a7aa59af26505e6f98ab95cd1ac2dcaf118b8e1719b00d624'});
const sha64=/^[a-f0-9]{64}$/;
export function checkManifest(receipt,records,authorization,baseline,anchor=approvedRecovery){
 assert.equal(baseline.runId,anchor.runId);assert.equal(baseline.sourceSha,anchor.sourceSha);
 assert.equal(receipt.schema,'novapharm.oncology.scoped-exact-artifact.v12');
 assert.equal(receipt.sourceSha,anchor.sourceSha);assert.deepEqual(receipt.scope,['/oncology/']);
 const {digest,...unsigned}=receipt;
 assert.equal(digest,anchor.receiptDigest);assert.equal(hash(JSON.stringify(unsigned)),digest);
 assert.equal(authorization.sourceSha,anchor.sourceSha);assert.equal(authorization.digest,digest);
 assert.deepEqual(authorization.scope,['/oncology/']);assert.equal(authorization.owner,'NovapharmHealthacre');
 assert.equal(authorization.ownerAcceptance?.mode,'sole-owner-corporate-editorial-acceptance');
 assert.equal(authorization.ownerAcceptance?.independentReviewPerformed,false);
 assert.ok(Array.isArray(records)&&records.length>0&&records.length<=50000);
 assert.equal(hash(JSON.stringify(records)),receipt.artifactDigest,'Full manifest digest mismatch');
 let last='',total=0;
 for(const r of records){
  assert.deepEqual(Object.keys(r).sort(),['bytes','path','sha256']);
  assert.ok(typeof r.path==='string'&&/^[A-Za-z0-9._/-]+$/.test(r.path)&&r.path.split('/').every(p=>p&&p!=='.'&&p!=='..'),'Unsafe manifest path');
  assert.ok(r.path>last,'Duplicate or unordered manifest path');last=r.path;
  assert.match(r.sha256,sha64);assert.ok(Number.isSafeInteger(r.bytes)&&r.bytes>=0);total+=r.bytes;
  assert.ok(total<=1024**3,'Baseline byte budget exceeded');
 }
 return records;
}
// Pinned successful, read-only archive preparation from the exact verified baseline.
export const sealedArchive=Object.freeze({
 runId:48218806924,workflowId:445647804,artifactId:16244986450,
 sourceSha:'4486b9b27fdbba40836ff31ca3495b9eecc6e3ed',
 name:'connective-original-baseline-review-1947',
 digest:'sha256:1080ed3e7b32393e8617bb4841c49f4f137cf6ba3ac90cc6667587e3b0d0b4e9',
 baselineDigest:'43681f786b8cb7be996f7cd41bfad059ba5d5b2105794158f889c278e5fa5a8d',
 files:1947
});
const repo='NovapharmHealthacre/novapharm-website';
export function selectSealedArchive(api){
 const a=sealedArchive,run=api('actions/runs/'+a.runId);
 assert.equal(run.id,a.runId);assert.equal(run.workflow_id,a.workflowId);
 assert.equal(run.path,'.github/workflows/connective-verified-pages-baseline.yml');
 assert.equal(run.head_sha,a.sourceSha);assert.equal(run.head_branch,'feat/connective-verified-pages-baseline-20261208');
 assert.equal(run.event,'pull_request');assert.equal(run.repository?.full_name,repo);assert.equal(run.head_repository?.full_name,repo);
 assert.equal(run.status,'completed');assert.equal(run.conclusion,'success');
 const list=api('actions/runs/'+a.runId+'/artifacts?per_page=100');
 assert.ok(list.total_count<100);
 const matches=list.artifacts.filter(x=>x.name===a.name&&x.expired===false);
 assert.equal(matches.length,1,'Exact sealed baseline archive unavailable or expired');
 assert.equal(matches[0].id,a.artifactId);assert.equal(matches[0].digest,a.digest);
 return a;
}
export function verifyRecoveredManifest(observed,expected,anchor=sealedArchive){
 assert.equal(observed.length,anchor.files,'Incorrect recovered file count');
 assert.equal(hash(JSON.stringify(observed)),anchor.baselineDigest,'Sealed baseline digest mismatch');
 const ordered=[...observed].sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
 assert.deepEqual(ordered,expected,'Recovered archive differs from historical approved manifest');
}
