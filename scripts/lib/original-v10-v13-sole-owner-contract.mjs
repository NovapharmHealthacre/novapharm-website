import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";

export const scope=Object.freeze(["/","/technology/"]);
export const ownerLogin="NovapharmHealthacre";
export const ownerId=251874889;
export const requiredWorkflows=Object.freeze([
 "Original V10 V13 source-driven visual and interaction acceptance",
 "Production readiness",
 "CodeQL",
 "Supply chain",
 "NovaPharm unified cross-estate CI gate"
]);
const sha40=/^[a-f0-9]{40}$/,sha64=/^[a-f0-9]{64}$/;
const evidenceFields=["sourceIdentityEvidence","commercialLicenceEvidence","modelPropertyReleaseEvidence","creditAndDerivativeEvidence","placementAndProductUsageEvidence"];
const hash=b=>createHash("sha256").update(b).digest("hex");
const nonPlaceholder=s=>typeof s==="string"&&s.trim().length>=20&&s.length<=4000&&!/^(?:pending|unknown|tbd|n\/a|none|not verified|placeholder|approved|yes|no)(?:[.\s]*$)/i.test(s.trim());
export function expectedRightsRecords(ownerManifest,mediaAudit){
 assert.equal(ownerManifest.records.length,10);
 assert.equal(mediaAudit.remote.length,13);
 assert.equal(mediaAudit.embedded.length,6);
 assert.equal(mediaAudit.local.length,7);
 const owned=new Map(ownerManifest.records.map(x=>[x.url,x.sha256]));
 const result=[...mediaAudit.remote.map(x=>({key:"remote:"+x.source,sha256:owned.get(x.source)??x.sha256})),...mediaAudit.embedded.map(x=>({key:"embedded:"+x.sha256,sha256:x.sha256})),...mediaAudit.local.map(x=>({key:"local:"+x.path,sha256:x.sha256}))];
 assert.equal(new Set(result.map(x=>x.key)).size,result.length);
 for(const x of result)assert.match(x.sha256,sha64);
 return result;
}
export function validateRightsDossier(dossier,expected){
 assert.equal(dossier.schema,"novapharm.v10-v13.sole-owner-media-rights.v1");
 assert.deepEqual(dossier.scope,scope);
 assert.equal(dossier.status,"owner-verified");
 assert.equal(dossier.records.length,expected.length);
 const entries=new Map(dossier.records.map(x=>[x.key,x]));
 assert.equal(entries.size,expected.length);
 for(const x of expected){
  const rec=entries.get(x.key);
  assert.ok(rec,"Missing media rights record: "+x.key);
  assert.equal(rec.sha256,x.sha256);
  assert.equal(rec.approved,true,"Media rights evidence pending: "+x.key);
  for(const field of evidenceFields)assert.ok(nonPlaceholder(rec[field]),"Incomplete documentary evidence: "+field+" "+x.key);
 }
 return true;
}
export function ownerApprovalBody(sourceSha,digest,dossierSha){
 assert.match(sourceSha,sha40);assert.match(digest,sha64);assert.match(dossierSha,sha64);
 return "NOVAPHARM V10/V13 SOLE OWNER "+sourceSha+" "+digest+" "+dossierSha+" APPROVED: I personally reviewed the documented source identities, commercial rights, releases, credits, derivatives, product use and exact production artifact for / and /technology/ only; no wider permissions.";
}
export function evaluateSoleOwner({pr,comments,repositoryOwner,permission,actor,triggeringActor,sourceSha,digest,dossierSha,dossier,expectedRecords,runs}){
 assert.equal(repositoryOwner.type,"User");
 assert.equal(repositoryOwner.login,ownerLogin);assert.equal(repositoryOwner.id,ownerId);
 assert.equal(permission,"admin");assert.equal(actor,ownerLogin);assert.equal(triggeringActor,ownerLogin);
 assert.equal(pr.merged,true);assert.equal(pr.merge_commit_sha,sourceSha);assert.equal(pr.base?.ref,"main");
 assert.match(sourceSha,sha40);assert.match(digest,sha64);assert.match(dossierSha,sha64);
 validateRightsDossier(dossier,expectedRecords);
 const merged=Date.parse(pr.merged_at);assert.ok(Number.isFinite(merged));
 let completed=merged;
 for(const name of requiredWorkflows){
  const matches=runs.filter(x=>x.name===name&&x.head_sha===sourceSha&&x.head_branch==="main"&&x.event==="push").sort((a,b)=>b.run_number-a.run_number||b.run_attempt-a.run_attempt);
  assert.ok(matches.length,"Missing exact-main CI: "+name);
  const run=matches[0];
  assert.equal(run.status,"completed");assert.equal(run.conclusion,"success","CI not accepted: "+name);
  const updated=Date.parse(run.updated_at);assert.ok(Number.isFinite(updated)&&updated>=merged);completed=Math.max(completed,updated);
 }
 const body=ownerApprovalBody(sourceSha,digest,dossierSha);
 const matches=comments.filter(c=>c.user?.type==="User"&&c.user.login===ownerLogin&&c.user.id===ownerId&&c.created_at===c.updated_at&&Date.parse(c.created_at)>=completed&&c.body===body);
 assert.equal(matches.length,1,"One unedited authenticated owner approval after exact-main CI is required");
 return {login:ownerLogin,commentId:matches[0].id,dossierSha,scope};
}
export function verifySoleOwner({gh,pr,comments,repo,sourceSha,digest,actor,triggeringActor}){
 assert.equal(repo,ownerLogin+"/novapharm-website");
 const bytes=readFileSync("docs/original-v10-v13-sole-owner-rights.json");
 const dossier=JSON.parse(bytes);
 const expectedRecords=expectedRightsRecords(JSON.parse(readFileSync("src/content/original-v10-v13-owner-media.json","utf8")),JSON.parse(readFileSync("src/content/approved-v10-v13-media-audit.json","utf8")));
 validateRightsDossier(dossier,expectedRecords);
 const repositoryOwner=gh("repos/"+repo).owner;
 const permission=gh("repos/"+repo+"/collaborators/"+ownerLogin+"/permission").permission;
 const result=gh("repos/"+repo+"/actions/runs?head_sha="+sourceSha+"&branch=main&event=push&per_page=100");
 assert.ok(Array.isArray(result.workflow_runs)&&result.total_count===result.workflow_runs.length&&result.total_count<100,"Incomplete exact-main CI evidence");
 return evaluateSoleOwner({pr,comments,repositoryOwner,permission,actor,triggeringActor,sourceSha,digest,dossierSha:hash(bytes),dossier,expectedRecords,runs:result.workflow_runs});
}
