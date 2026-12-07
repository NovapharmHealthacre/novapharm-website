import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {loadModuleEvidenceStatus} from "../apps/portal/lib/module-evidence-service.mjs";
import {decodeModuleEvidenceStatus} from "../apps/portal/lib/module-evidence-wire.mjs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const cases=JSON.parse(read("apps/portal/lib/module-evidence-wire-fixtures.json"));
test("all 45 wire cases and all 22 module identities",()=>{
 const slugs=[...read("apps/portal/data/intelligence-workspaces.ts").matchAll(/\{ slug: "([^"]+)"/g)].map(m=>m[1]);
 assert.equal(cases.length,45);assert.deepEqual(cases.slice(0,22).map(c=>c.expected),slugs);
 for(const c of cases)assert.equal(Boolean(decodeModuleEvidenceStatus(c.data,c.expected)),c.valid,c.label);
});
test("Swift and Kotlin tests use the exact shared fixture payloads",()=>{
 const swift=read("native/novapharm-intelligence-ios/CoreTests/ModuleEvidenceStatusTests.swift");
 const kotlin=read("native/novapharm-intelligence-android/app/src/test/java/com/novapharm/intelligence/research/ModuleEvidenceStatusTest.kt");
 for(const c of cases){
  assert.ok(swift.includes('Data(#"'+JSON.stringify(c.data)+'"#.utf8),expectedModule:"'+c.expected+'") != nil,'+c.valid));
  assert.ok(kotlin.includes('ModuleEvidenceStatus.decode("""'+JSON.stringify(c.data)+'""","'+c.expected+'")!=null'));
 }
 const ui=read("apps/portal/components/module-functional-reference.tsx");
 assert.ok(ui.includes("decodeModuleEvidenceStatus(data,slug)"));
});

const moduleSlugs=cases.slice(0,22).map(c=>c.expected);
const fixture=(i)=>({contract:"novapharm.intelligence.release-readiness.v1",access:"board-admin-only",production:{status:"not-certified"},sourceRegister:{total:1,truncated:false,sources:[{sourceId:"source."+i,licenceRecorded:true,nonSampleAcceptedRuns:i,nonSampleAcceptedRows:i*10,productionRightsCertified:false}]}});
const boardUser=(i)=>({username:"board-"+i,accessType:"board",accessScopes:["board"],mustChangePassword:false});
const cookie=(i)=>"synthetic-session-"+String(i).padStart(2,"0")+"."+"a".repeat(64);
const options=(slug,i)=>({slug,cookieValue:cookie(i),apiOrigin:"https://api.example.test",enabled:true,verifySession:async value=>{assert.equal(value,cookie(i));return boardUser(i);},fetchImpl:async()=>Response.json(fixture(i))});
test("all 22 modules concurrently round-trip service to client without cross-module authority",async()=>{
 let started=0,active=0,peak=0,release;
 const barrier=new Promise(resolve=>{release=resolve;});
 const tasks=moduleSlugs.map(async(slug,i)=>{
  const result=await loadModuleEvidenceStatus({...options(slug,i),fetchImpl:async(url,init)=>{
   assert.equal(String(url),"https://api.example.test/api/v1/intelligence/readiness");
   assert.equal(init.headers.Cookie,"np_session="+cookie(i));assert.equal(init.redirect,"manual");assert.equal(init.cache,"no-store");
   active++;peak=Math.max(peak,active);if(++started===moduleSlugs.length)release();
   await barrier;active--;return Response.json(fixture(i));
  }});
  assert.equal(result.status,200);assert.equal(result.body.module,slug);
  assert.equal(result.body.inventory.sources[0].sourceId,"source."+i);
  const decoded=decodeModuleEvidenceStatus(result.body,slug);
  assert.ok(decoded);assert.equal(decoded.productionAccepted,false);assert.equal(decoded.decisionAuthority,false);
  assert.equal(decodeModuleEvidenceStatus(result.body,moduleSlugs[(i+1)%22]),null);
 });
 // Bound the barrier so a regression fails rather than hanging CI.
 let timer;try{await Promise.race([Promise.all(tasks),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("Concurrent module barrier timed out")),3000);})]);}finally{clearTimeout(timer);release();}
 assert.equal(peak,22);assert.equal(active,0);
});
test("concurrent revocation, malformed session and invalid response media type fail independently",async()=>{
 const results=await Promise.all(moduleSlugs.map(async(slug,i)=>{
  let sessions=0,calls=0;
  const result=await loadModuleEvidenceStatus({...options(slug,i),
   verifySession:async()=>{sessions++;if(i===0&&sessions===2)return null;if(i===1)return {...boardUser(i),username:undefined};return boardUser(i);},
   fetchImpl:async()=>{calls++;return i===2?new Response(JSON.stringify(fixture(i)),{headers:{"content-type":"application/jsonp"}}):Response.json(fixture(i));}
  });
  return {result,calls};
 }));
 for(const [i,{result,calls}] of results.entries()){
  assert.equal(result.status,i===0||i===1?403:i===2?503:200);
  assert.equal(calls,i===1?0:1);
  assert.equal(Boolean(decodeModuleEvidenceStatus(result.body,moduleSlugs[i])),i>=3);
  assert.equal(result.body.productionAccepted,false);assert.equal(result.body.decisionAuthority,false);
 }
});

test("an unavailable evidence response releases its unread body",async()=>{
 for(const [status,contentType,code] of [[503,"application/json","registry_unavailable"],[200,"text/plain","registry_unavailable"]]){
  let discarded=false;
  const stream=new ReadableStream({cancel(){discarded=true;}});
  const result=await loadModuleEvidenceStatus({...options(moduleSlugs[0],0),
    fetchImpl:async()=>new Response(stream,{status,headers:{"content-type":contentType}})});
  assert.equal(result.status,503);
  assert.equal(result.body.code,code);
  assert.equal(result.body.productionAccepted,false);
  assert.equal(discarded,true);
  assert.equal(stream.locked,false);
 }
});
