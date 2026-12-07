import test from "node:test";
import assert from "node:assert/strict";
import register from "../docs/intelligence/global-data-masterplan-20261202.json" with {type:"json"};
import {globalResearchDirectory,globalResearchRequirements,globalResearchSummary} from "../src/core/intelligence-global-data-masterplan.mjs";
test("all 250 markets, 160 candidates and 7500 unique scoped requirements",()=>{
 const summary=globalResearchSummary();assert.deepEqual(summary,{markets:250,sources:160,domains:30,requirements:7500,nationalPublisherMarkets:97,productionAccepted:false});
 const sourceIds=new Set(register.sources.map(s=>s.id));assert.equal(sourceIds.size,160);
 const marketIds=new Set(register.markets.map(m=>m.iso2));assert.equal(marketIds.size,250);
 assert.equal(register.markets.find(m=>m.iso2==="XK").isoNumeric,null);
 assert.equal(register.markets.filter(m=>m.baseline==="publisher-candidates").length,77);
 assert.equal(register.markets.filter(m=>m.baseline==="geography-only").length,24);
 assert.equal(register.markets.filter(m=>m.baseline==="outside-directory").length,149);
 const rows=register.markets.flatMap(m=>globalResearchRequirements(m.iso2));assert.equal(new Set(rows.map(r=>r.marketCode+"/"+r.domainId)).size,7500);
 for(const r of rows){assert.equal(r.productionAccepted,false);assert.equal(r.rights,"not-reviewed");assert.equal(r.ingestion,"not-tested");assert.ok([...r.globalSourceIds,...r.nationalSourceIds].every(s=>sourceIds.has(s)));}
 assert.ok(register.sources.every(s=>s.admission==="not-admitted"&&s.allowedUses.length===0));
 assert.equal(globalResearchRequirements("GB").find(x=>x.domainId==="D01").nationalSourceIds.length,0);
 assert.deepEqual(globalResearchRequirements("GB").find(x=>x.domainId==="D10").nationalSourceIds,["S013","S014"]);
 assert.equal(globalResearchDirectory("Kosovo")[0].iso2,"XK");assert.throws(()=>globalResearchRequirements("ZZ"));
});
