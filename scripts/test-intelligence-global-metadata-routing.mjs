import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {dispatchGlobalResearchMetadata,isGlobalResearchMetadataRoute} from "../src/core/intelligence-global-metadata-routing.mjs";
const prefix="/api/v1/intelligence";
async function exercise(path, overrides={}) {
 const pathname=path.split("?")[0], calls=[], responses=[];
 const send=(status,body,headers)=>responses.push({status,body,headers});
 const handled=await dispatchGlobalResearchMetadata({request:{method:"GET",url:path},pathname,enabled:true,allowRate:()=>{calls.push("rate");return true;},authorizeBoard:()=>{calls.push("auth");return true;},send,...overrides});
 return {handled,calls,responses};
}
test("only four candidate route templates are intercepted",async()=>{
 for(const p of ["/geography/countries","/geography/GB/overview","/geography/XK/coverage","/atlas/layers"])assert.equal(isGlobalResearchMetadataRoute(prefix+p),true);
 for(const p of ["/medicines/search","/geographies/nearby","/geography/GB/regions","/geography/GB/institutions","/regulatory/us/fda-labels","/readiness","/atlas/tiles","/nova/research","/geography/gb/coverage","/atlas/layers/"]) {
  const result=await exercise(prefix+p);assert.equal(result.handled,false);assert.deepEqual(result.calls,[]);assert.deepEqual(result.responses,[]);
 }
});
test("disabled route and malformed method/target remain closed before auth",async()=>{
 const path=prefix+"/geography/countries";
 for(const [overrides,status] of [[{enabled:false},404],[{enabled:"true"},404],[{request:{method:"POST",url:path}},405],[{request:{method:"GET",url:prefix+"/medicines/search"}},400]]) {
  const result=await exercise(path,overrides);assert.equal(result.responses[0].status,status);assert.deepEqual(result.calls,[]);assert.equal(result.responses[0].headers["Cache-Control"],"no-store");
 }
});
test("rate and board permission precede any response metadata",async()=>{
 const path=prefix+"/geography/countries?limit=2";
 const limited=await exercise(path,{allowRate:()=>false});assert.equal(limited.responses[0].status,429);assert.deepEqual(limited.calls,[]);
 for(const denied of [false,null,{accessScopes:["customer"]},{authorized:true}]) {
  const result=await exercise(path,{authorizeBoard:()=>denied});assert.equal(result.handled,true);assert.deepEqual(result.responses,[]);
 }
 const result=await exercise(path);assert.deepEqual(result.calls,["rate","auth"]);const r=result.responses[0];assert.equal(r.status,200);assert.equal(r.headers["Cache-Control"],"no-store");assert.equal(r.body.markets.length,2);assert.equal(r.body.productionAccepted,false);assert.equal(r.body.liveObservationsAvailable,false);
});
test("server binding uses existing scoped authentication and explicit API-only flag",async()=>{
 const source=await readFile(new URL("../server.mjs",import.meta.url),"utf8");
 const start=source.indexOf("if (await dispatchGlobalResearchMetadata({");
 const end=source.indexOf('if (pathname === "/api/v1/intelligence/readiness"',start);
 assert.ok(start>0&&end>start);
 const binding=source.slice(start,end);
 assert.ok(binding.includes('isApiOnly && process.env.NPI_GLOBAL_RESEARCH_METADATA_ENABLED === "true"'));
 assert.ok(binding.includes('scopedAuthentication(request, response, ["board"])'));
 assert.ok(binding.includes('hasScope(session, ["board"])'));
 assert.ok(binding.includes('json(response, status, body, headers)'));
});
