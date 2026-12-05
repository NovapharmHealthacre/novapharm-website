import assert from "node:assert/strict";
import test from "node:test";
import { intelligenceWorkspaceSlugs } from "../data/intelligence-workspaces";
import { loadModuleEvidenceStatus } from "../lib/module-evidence-service.mjs";

const user={username:"board-review",accessType:"board",accessScopes:["board"],mustChangePassword:false};
const cookieValue="session-identifier-12345."+"a".repeat(64);
const source={sourceId:"nhsbsa.epd",licenceRecorded:true,nonSampleAcceptedRuns:2,nonSampleAcceptedRows:100,productionRightsCertified:false};
const fixture=()=>({contract:"novapharm.intelligence.release-readiness.v1",access:"board-admin-only",production:{status:"not-certified"},sourceRegister:{total:1,truncated:false,sources:[source]}});
test("all 22 module identities read the fixed authenticated registry and abstain on source rights",async()=>{
 for(const slug of intelligenceWorkspaceSlugs){
  let sessions=0,calls=0;
  const result=await loadModuleEvidenceStatus({slug,cookieValue,apiOrigin:"https://api.example.test",enabled:true,verifySession:async()=>{sessions++;return user;},fetchImpl:async(url,init)=>{calls++;assert.equal(String(url),"https://api.example.test/api/v1/intelligence/readiness");assert.equal(init?.redirect,"manual");assert.equal(init?.cache,"no-store");assert.deepEqual(init?.headers,{Cookie:"np_session="+cookieValue,Accept:"application/json"});return Response.json(fixture());}});
  assert.equal(result.status,200);assert.equal(result.body["module"],slug);assert.equal(result.body["sourceRightsCertified"],false);assert.equal(result.body["tenantEvidenceReturned"],false);assert.equal(result.body["evidenceStatus"],"abstain_pending_independent_source_rights");assert.equal(sessions,2);assert.equal(calls,1);
 }
});
test("disabled, forged, non-board, password-change and untrusted origins deny before registry fetch",async()=>{
 let calls=0;const base={slug:"evidence",cookieValue,apiOrigin:"https://api.example.test",enabled:true,verifySession:async()=>user,fetchImpl:async()=>{calls++;return Response.json(fixture());}};
 for(const change of [{enabled:false},{cookieValue:"forged"},{apiOrigin:"https://example.test/private"},{apiOrigin:"http://example.test"},{apiOrigin:"https://a:b@example.test"},{slug:"unknown"},{verifySession:async()=>({...user,accessType:"customer",accessScopes:["customer"]})},{verifySession:async()=>({...user,mustChangePassword:true})}])assert.notEqual((await loadModuleEvidenceStatus({...base,...change})).status,200);
 assert.equal(calls,0);
});
test("malformed, duplicate, redirected, oversize and revoked registry responses fail closed",async()=>{
 const base={slug:"evidence",cookieValue,apiOrigin:"https://api.example.test",enabled:true,verifySession:async()=>user};
 for(const response of [new Response(null,{status:302}),Response.json({}),Response.json({...fixture(),sourceRegister:{total:2,truncated:false,sources:[source,source]}}),Response.json({...fixture(),sourceRegister:{total:1,truncated:false,sources:[{...source,productionRightsCertified:true}]}}),new Response(JSON.stringify({padding:"x".repeat(525000)}),{headers:{"content-type":"application/json"}})])assert.notEqual((await loadModuleEvidenceStatus({...base,fetchImpl:async()=>response})).status,200);
 let sessions=0;assert.equal((await loadModuleEvidenceStatus({...base,verifySession:async()=>++sessions===1?user:null,fetchImpl:async()=>Response.json(fixture())})).status,403);
});
