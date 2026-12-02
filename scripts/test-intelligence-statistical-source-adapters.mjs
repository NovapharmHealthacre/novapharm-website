import test from "node:test";
import assert from "node:assert/strict";
import {planStatisticalRead,normalizeStatisticalRead,createStatisticalReader} from "../src/core/intelligence-statistical-source-adapters.mjs";
const input={adapterId:"wb-population",iso2:"GB",from:2020,to:2021,tenantId:"test-tenant"};
const plan=planStatisticalRead(input);
const fixture=[{page:1,pages:1,total:2},[{countryiso3code:"GBR",indicator:{id:"SP.POP.TOTL"},date:"2020",value:0},{countryiso3code:"GBR",indicator:{id:"SP.POP.TOTL"},date:"2021",value:null}]];
const at=Date.parse("2026-12-02T11:00:00.000Z");
const grant=scope=>({...scope,decision:"approved",rightsStatus:"approved",allowedUses:["internal-evaluation"],receiptId:"receipt-1",licenseId:"license-1",rightsVersion:"version-1",issuedAt:new Date(at-1000).toISOString(),validUntil:new Date(at+60000).toISOString(),revokedAt:null});
const reply=()=>new Response(JSON.stringify(fixture),{headers:{"content-type":"application/json"}});
test("fixed source/market/year scope and null is distinct from zero",()=>{
 assert.equal(new URL(plan.url).origin,"https://api.worldbank.org");assert.equal(new URL(plan.url).searchParams.get("source"),"2");
 assert.deepEqual(normalizeStatisticalRead(plan,fixture).records.map(r=>r.value),[0,null]);
 for(const extra of [{iso2:"XK"},{iso2:"ZZ"},{adapterId:"__proto__"},{to:2030},{from:2022}])assert.throws(()=>planStatisticalRead({...input,...extra}));
 for(const row of [{countryiso3code:"USA"},{date:"2022"},{value:"0"},{indicator:{id:"WRONG"}}]){const x=structuredClone(fixture);Object.assign(x[1][0],row);assert.throws(()=>normalizeStatisticalRead(plan,x));}
 const dup=structuredClone(fixture);dup[1][1].date="2020";assert.throws(()=>normalizeStatisticalRead(plan,dup));
});
test("WHO keeps source geography, sex and uncertainty; rejects other dimensions and pagination",()=>{
 const p=planStatisticalRead({...input,adapterId:"who-life-expectancy"});
 const row={IndicatorCode:p.indicator,SpatialDim:"GBR",SpatialDimType:"COUNTRY",Dim1:"BTSX",Dim1Type:"SEX",TimeDimType:"YEAR",TimeDim:2020,NumericValue:80,Low:79,High:81};
 assert.equal(normalizeStatisticalRead(p,{value:[row]}).records[0].low,79);
 for(const patch of [{Dim1:"MLE"},{Dim2:"x"},{Low:90},{SpatialDim:"USA"}])assert.throws(()=>normalizeStatisticalRead(p,{value:[{...row,...patch}]}));
 assert.throws(()=>normalizeStatisticalRead(p,{value:[row],"@odata.nextLink":"https://elsewhere.invalid"}));
});
test("independent rights before transport and recheck after; never publish",async()=>{
 let calls=0,checks=0;
 const transport=async(url,opts)=>{calls++;assert.equal(url,plan.url);assert.equal(opts.redirect,"error");return reply();};
 await assert.rejects(createStatisticalReader({authorize:()=>null,transport,now:()=>at}).read(input));assert.equal(calls,0);
 const result=await createStatisticalReader({authorize:s=>{checks++;return grant(s);},transport,now:()=>at}).read(input);
 assert.equal(checks,2);assert.equal(calls,1);assert.equal(result.canPublish,false);assert.equal(result.commercialDecisionReady,false);
 let n=0;await assert.rejects(createStatisticalReader({authorize:s=>++n===1?grant(s):null,transport,now:()=>at}).read(input));
 await assert.rejects(createStatisticalReader({authorize:grant,transport:()=>new Response("x".repeat(262145),{headers:{"content-type":"application/json"}}),now:()=>at}).read(input));
});

test("World Bank paging evidence rejects coercible non-integers; valid canonical numbers and strings remain supported",()=>{
 const rows=fixture[1];
 assert.equal(normalizeStatisticalRead(plan,[{page:"1",pages:"1",total:"2"},rows]).records.length,2);
 assert.equal(normalizeStatisticalRead(plan,[{page:1,pages:1,total:0},[]]).records.length,0);
 for(const v of [true,[1]," 1","01","1.0",null,{},undefined]){
  assert.throws(()=>normalizeStatisticalRead(plan,[{page:v,pages:1,total:2},rows]));
  assert.throws(()=>normalizeStatisticalRead(plan,[{page:1,pages:v,total:2},rows]));
 }
 for(const v of [null,false,[],""," ","00","0.0",undefined]) assert.throws(()=>normalizeStatisticalRead(plan,[{page:1,pages:1,total:v},[]]));
});
