import test from "node:test";
import assert from "node:assert/strict";
import {authorize,BASE,ALLOWED,REQUIRED} from "./authorize-esco-withdrawal-release.mjs";
test("withdrawal release binds exact owner merge, previous publication, full CI and no widened authority",()=>{
 const head="a".repeat(40),candidate="b".repeat(40),owner={login:"NovapharmHealthacre",id:251874889};
 const pr={number:1674,merged:true,merge_commit_sha:head,user:owner,merged_by:owner,base:{ref:"main"},head:{ref:"withdraw/esco-anand-commercial-20261210",sha:candidate,repo:{full_name:"NovapharmHealthacre/novapharm-website"}}};
 const runs=REQUIRED.map((name,id)=>({id,name,head_sha:candidate,event:"pull_request",status:"completed",conclusion:"success"}));
 const manifest={schema:"novapharm.esco-commercial-withdrawal.v1",catalogueReferences:373,previousVerifiedPublication:BASE,allowNewOrders:false,allowNewCheckout:false,preserveHistoricalOrders:true,preserveConnective:true,preserveCanonicalDesigns:true};
 const x={event:"push",branch:"refs/heads/main",head,currentMain:head,parents:[BASE,candidate],paths:ALLOWED,pr,prior:{number:1673,merged:true,merge_commit_sha:BASE},runs,policy:{productionSignoff:"not_granted",productionPermissions:{activatePublicCustomerAccess:false}},config:{enabled:false,portfolio_withdrawn:true},manifest};
 assert(authorize(x));
 for(const bad of [{event:"workflow_dispatch"},{currentMain:candidate},{paths:[...ALLOWED,"server.mjs"]},{paths:ALLOWED.slice(1)},{pr:{...pr,merged_by:{login:"other",id:1}}},{runs:runs.slice(1)},{runs:runs.map((r,i)=>i===0?{...r,conclusion:"failure"}:r)},{runs:[...runs,{...runs[0],id:200,conclusion:"failure"}]},{config:{enabled:true}},{manifest:{...manifest,allowNewOrders:true}},{policy:{productionSignoff:"not_granted",productionPermissions:{activatePublicCustomerAccess:true}}}])assert.throws(()=>authorize({...x,...bad}));
});
