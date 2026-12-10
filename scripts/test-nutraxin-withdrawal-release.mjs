import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {verifyWithdrawalAuthority,MANIFEST} from "./verify-nutraxin-withdrawal-release.mjs";
test("withdrawal authorization is exact, owner-merged, CI-gated and cannot admit unrelated changes",()=>{
 const manifest=JSON.parse(readFileSync(MANIFEST,"utf8"));
 const constraints=JSON.parse(readFileSync("config/intelligence/owner-production-constraints.json","utf8"));
 const head="a".repeat(40),candidate="b".repeat(40),parent="c".repeat(40);
 const user={login:"NovapharmHealthacre",id:251874889};
 const pr={number:1672,merged:true,base:{ref:"main"},head:{sha:candidate,ref:"withdraw/nutraxin-commercial-20261210",repo:{full_name:"NovapharmHealthacre/novapharm-website"}},user,merged_by:user,merge_commit_sha:head};
 const runs=manifest.requiredPullRequestWorkflows.map((name,i)=>({id:i+1,name,event:"pull_request",head_sha:candidate,status:"completed",conclusion:"success"}));
 const facts={manifest,constraints,pr,head,parents:[parent,candidate],changedPaths:[MANIFEST,"assets/data/nutraxin-retail-catalogue.json","shopping/nutraxin-uk.tsv"],runs,event:"push",branch:"refs/heads/main"};
 assert.equal(verifyWithdrawalAuthority(facts),true);
 for(const patch of [{event:"workflow_dispatch"},{branch:"refs/heads/test"},{parents:[parent]},{head:parent},{pr:{...pr,merged:false}},{pr:{...pr,merged_by:{login:"other",id:2}}},{runs:runs.slice(1)},{runs:runs.map((r,i)=>i===0?{...r,conclusion:"failure"}:r)},{changedPaths:[...facts.changedPaths,"apps/portal/index.ts"]},{manifest:{...manifest,allowNewPaymentAuthority:true}},{constraints:{...constraints,productionSignoff:"granted"}}])assert.throws(()=>verifyWithdrawalAuthority({...facts,...patch}));
});
