// One-time recovery of the exact successfully published Oncology baseline.
// The retained approved review manifest, not a new build or an older artifact,
// determines every byte. This module never grants publication authority.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {constants} from 'node:fs';
import path from 'node:path';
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
export function exactBytes(record,bytes){assert.equal(bytes.length,record.bytes,'Size mismatch: '+record.path);assert.equal(hash(bytes),record.sha256,'Digest mismatch: '+record.path);return bytes;}
function sourceBytes(root,r){
 const p=path.join(root,r.path);let fd;try{fd=fs.openSync(p,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);const stat=fs.fstatSync(fd);if(!stat.isFile()||stat.size!==r.bytes)return null;const b=fs.readFileSync(fd);return b.length===r.bytes&&hash(b)===r.sha256?b:null;}catch(e){if(['ENOENT','ENOTDIR','ELOOP'].includes(e.code))return null;throw e;}finally{if(fd!==undefined)fs.closeSync(fd);}
}
// Require the pinned digest at the HTTP client boundary as well as at the disk
// boundary. A mismatched response must fail before it can be consumed.
export function integrityFor(r){assert.match(r.sha256,sha64);return 'sha256-'+Buffer.from(r.sha256,'hex').toString('base64');}
async function download(r){
 const p=r.path.split('/').map(encodeURIComponent).join('/');
 const urls=r.path==='index.html'?['/','/index.html']:r.path.endsWith('/index.html')?['/'+p.slice(0,-10),'/'+p]:['/'+p];
 let failure;
 for(const route of urls){try{
  const res=await fetch('https://novapharmhealthcare.com'+route,{redirect:'error',integrity:integrityFor(r),signal:AbortSignal.timeout(20000)});
  assert.equal(res.status,200,'HTTP status '+res.status);
  const chunks=[];let n=0;
  for await(const chunk of res.body){n+=chunk.length;assert.ok(n<=r.bytes,'Response exceeds approved size');chunks.push(Buffer.from(chunk));}
  return exactBytes(r,Buffer.concat(chunks,n));
 }catch(e){failure=e;}}
 throw Error('Cannot recover exact bytes: '+r.path+' ('+failure.message+')');
}
export async function recoverExact(records,root,out,fetchBytes=download){
 fs.mkdirSync(out,{recursive:false,mode:0o700});
 let local=0,remote=0;
 for(let i=0;i<records.length;i+=6)await Promise.all(records.slice(i,i+6).map(async r=>{
  let bytes=sourceBytes(root,r);
  if(bytes===null&&r.bytes===0&&r.sha256===hash(Buffer.alloc(0)))bytes=Buffer.alloc(0);
  if(bytes!==null)local++;else {bytes=await fetchBytes(r);remote++;}
  // Only content authenticated by the independently pinned full artifact manifest
  // may enter the candidate. No network-supplied filename, mode or executable is used.
  assert.ok(Buffer.isBuffer(bytes));
  if(bytes.length!==r.bytes||hash(bytes)!==r.sha256)throw Error('Unverified recovery content: '+r.path);
  const target=path.resolve(out,r.path);assert.ok(target.startsWith(path.resolve(out)+path.sep));
  fs.mkdirSync(path.dirname(target),{recursive:true,mode:0o700});
  const fd=fs.openSync(target,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW,0o600);
  try{fs.writeFileSync(fd,bytes);}finally{fs.closeSync(fd);}
 }));
 console.log('Recovered '+records.length+' manifest-verified files ('+local+' exact local/empty, '+remote+' exact public bytes)');
}
