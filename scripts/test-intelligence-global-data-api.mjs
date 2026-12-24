import test from "node:test";
import assert from "node:assert/strict";
import register from "../docs/intelligence/global-data-masterplan-20261202.json" with {type:"json"};
import manifest from "../docs/intelligence/global-api-masterplan-20261202.json" with {type:"json"};
import {createGlobalResearchMetadataGateway} from "../src/core/intelligence-global-data-api.mjs";
const req=(path,method="GET")=>({url:"/api/v1/intelligence"+path,method});
test("all eighteen contracts and all twenty-two workspace dependencies remain unaccepted",()=>{
 assert.equal(manifest.routes.length,18);assert.equal(new Set(manifest.routes.map(r=>r.method+r.path)).size,18);
 assert.equal(manifest.workspaceDependencies.length,22);
 const ids=new Set(register.domains.map(d=>d.id));
 assert.ok([...manifest.routes,...manifest.workspaceDependencies].every(x=>x.productionAccepted===false&&x.domains.every(d=>ids.has(d))));
 assert.equal(manifest.routes.filter(r=>r.status==="candidate-metadata-handler").length,4);
});
test("board authorisation precedes metadata; deny on false or failure",async()=>{
 assert.throws(()=>createGlobalResearchMetadataGateway());
 for(const fn of [()=>false,()=>{throw new Error("unavailable")},()=>({authorized:true})]){
  const r=await createGlobalResearchMetadataGateway({authorizeBoardRequest:fn})(req("/geography/countries"));
  assert.equal(r.status,403);assert.equal(r.headers["Cache-Control"],"no-store");assert.equal(r.body.markets,undefined);
 }
});
test("bounded directory, exact country domains, null observations and layers",async()=>{
 const api=createGlobalResearchMetadataGateway({authorizeBoardRequest:()=>true});
 const list=await api(req("/geography/countries?limit=50"));assert.equal(list.status,200);assert.equal(list.body.total,250);assert.equal(list.body.markets.length,50);
 const coverage=await api(req("/geography/XK/coverage"));assert.equal(coverage.body.requirements.length,30);assert.equal(coverage.body.freshness,null);
 assert.equal((await api(req("/geography/GB/overview"))).body.observations,null);
 assert.equal((await api(req("/atlas/layers"))).body.layers.length,8);
 assert.equal((await api(req("/geography/ZZ/coverage"))).status,404);
 for(const path of ["/geography/countries?limit=51","/geography/countries?limit=1&limit=2","/geography/GB/coverage?extra=1"])assert.equal((await api(req(path))).status,400);
 for(const route of manifest.routes.filter(x=>x.status!=="candidate-metadata-handler")){
  const res=await api(req(route.path.replace("{iso2}","GB"),route.method));assert.equal(res.status,503);assert.equal(res.body.productionAccepted,false);
 }
});
