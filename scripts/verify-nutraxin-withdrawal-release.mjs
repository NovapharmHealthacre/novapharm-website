import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
import {sourceWithdrawal} from "./lib/verify-nutraxin-withdrawal.mjs";
export const MANIFEST="config/retail/owner-nutraxin-withdrawal-20261210.json";
const owner="NovapharmHealthacre",repo=owner+"/novapharm-website";
const sha=x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x);
export function verifyWithdrawalAuthority({manifest,constraints,pr,head,parents,changedPaths,runs,event,branch}){
 assert.equal(event,"push");assert.equal(branch,"refs/heads/main");
 assert.equal(manifest.schema,"novapharm.retail-withdrawal-release.v1");
 assert.equal(manifest.scope,"withdraw-19-existing-Nutraxin-offers-and-public-brand-material-only");
 assert.equal(manifest.pr,1672);assert.equal(manifest.ownerAccount,owner);assert.equal(manifest.ownerAccountId,251874889);
 for(const key of ["allowNewCustomerAccess","allowNewPaymentAuthority","allowExternalEmail","allowNewInfrastructure","allowPrivatePortalChanges"])assert.equal(manifest[key],false);
 assert.equal(constraints.productionSignoff,"not_granted");
 assert(Object.values(constraints.productionPermissions).every(v=>v===false));
 assert.equal(pr.number,1672);assert.equal(pr.merged,true);assert.equal(pr.base.ref,"main");
 assert.equal(pr.user.login,owner);assert.equal(pr.user.id,251874889);
 // An authenticated owner merge is separate from this source-side request record.
 assert.equal(pr.merged_by?.login,owner);assert.equal(pr.merged_by?.id,251874889);
 assert.equal(pr.head.repo.full_name,repo);assert.equal(pr.head.ref,"withdraw/nutraxin-commercial-20261210");
 assert(sha(head)&&sha(pr.head.sha)&&sha(pr.merge_commit_sha));
 assert.equal(pr.merge_commit_sha,head);
 // Require the reviewed branch head as the actual second parent, not a replay,
 // a squash of unrelated changes or a later unreviewed main commit.
 assert.equal(parents.length,2);assert.equal(parents[1],pr.head.sha);
 const allowed=new Set(manifest.allowedChangedPaths);
 assert.equal(allowed.size,manifest.allowedChangedPaths.length);
 assert(changedPaths.length>0&&changedPaths.every(x=>allowed.has(x)));
 assert(changedPaths.includes(MANIFEST));
 assert(changedPaths.includes("assets/data/nutraxin-retail-catalogue.json"));
 assert(changedPaths.includes("shopping/nutraxin-uk.tsv"));
 assert(!changedPaths.some(x=>/^(?:apps\/portal\/|config\/intelligence\/|infra\/aws\/(?!nutraxin-products-checkout-api\.json$))/i.test(x)));
 assert.equal(new Set(manifest.requiredPullRequestWorkflows).size,25);
 for(const name of manifest.requiredPullRequestWorkflows){
  const matching=runs.filter(r=>r.name===name&&r.head_sha===pr.head.sha&&r.event==="pull_request").sort((a,b)=>b.id-a.id);
  assert(matching.length&&matching[0].status==="completed"&&matching[0].conclusion==="success","Exact-head CI not accepted: "+name);
 }
 const latestByName=new Map();
 for(const run of runs.filter(r=>r.head_sha===pr.head.sha&&r.event==="pull_request").sort((a,b)=>a.id-b.id))latestByName.set(run.name,run);
 for(const run of latestByName.values())assert(run.status==="completed"&&["success","skipped","neutral"].includes(run.conclusion),"Additional exact-head workflow incomplete or failed: "+run.name);
 return true;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 try{
  const git=(...args)=>execFileSync("git",args,{encoding:"utf8",timeout:15000}).trim();
  const api=path=>JSON.parse(execFileSync("gh",["api",path],{encoding:"utf8",timeout:20000,maxBuffer:8*1024*1024}));
  const manifest=JSON.parse(readFileSync(MANIFEST,"utf8"));
  const constraints=JSON.parse(readFileSync("config/intelligence/owner-production-constraints.json","utf8"));
  const pr=api("repos/"+repo+"/pulls/1672");
  const runs=api("repos/"+repo+"/actions/runs?event=pull_request&head_sha="+pr.head.sha+"&per_page=100").workflow_runs;
  verifyWithdrawalAuthority({manifest,constraints,pr,head:git("rev-parse","HEAD"),parents:git("show","-s","--format=%P","HEAD").split(" "),changedPaths:git("diff","--name-only","HEAD^1","HEAD").split("\n").filter(Boolean),runs,event:process.env.RELEASE_EVENT,branch:process.env.GITHUB_REF});
  sourceWithdrawal(process.cwd());
  console.log("Owner-merged exact-head Nutraxin withdrawal scope accepted; broader customer-production permissions remain denied.");
 }catch(e){console.error("Withdrawal authorization held:",e.message);process.exitCode=1;}
}
