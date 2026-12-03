import test from "node:test";
import assert from "node:assert/strict";
import {planUNPopulationQualification,qualifyUNPopulationFixture} from "../src/core/intelligence-un-population-qualification.mjs";
// All provider IDs and numbers below are invented test inputs, not publisher facts.
const scope={iso2:"GB",indicatorId:123,locationId:456,sourceId:7,revision:2024,variantId:4,sexId:3,categoryId:1,ageId:1,ageStart:0,ageEnd:100,estimateTypeId:2,estimateMethodId:1,unit:"fixture unit",unitScaling:1000,from:2020,to:2021};
const {iso2,indicatorId,locationId,sourceId,revision,variantId,sexId,categoryId,ageId,ageStart,ageEnd,estimateTypeId,estimateMethodId}=scope;
const row={iso2,iso3:"GBR",indicatorId,locationId,sourceId,revision,variantId,sexId,categoryId,ageId,ageStart,ageEnd,estimateTypeId,estimateMethodId,timeId:99,timeLabel:"2020",value:0};
test("offline fixed provider path and explicit filters; no bearer or network access",()=>{
 const p=planUNPopulationQualification(scope),u=new URL(p.url);
 assert.equal(u.origin,"https://population.un.org");assert.equal(u.pathname,"/dataportalapi/api/v1/data/indicators/123/locations/456");
 assert.equal(u.searchParams.get("variants"),"4");assert.equal(u.searchParams.get("sexes"),"3");
 assert.equal(p.requiresBearer,true);assert.equal(p.networkEnabled,false);assert.equal(p.canPublish,false);
 for(const patch of [{indicatorId:"1,2"},{iso2:"ZZ"},{to:2030},{ageEnd:-1},{unitScaling:0}])assert.throws(()=>planUNPopulationQualification({...scope,...patch}));
});
test("strict source dimensions and no fabricated zero or projections",()=>{
 const o=qualifyUNPopulationFixture(scope,[row]);assert.equal(o.records[0].sourceValue,0);assert.equal(o.records[0].unitScaling,1000);assert.equal(o.canPublish,false);
 for(const patch of [{iso3:"USA"},{sourceId:8},{revision:2025},{variantId:5},{estimateTypeId:3},{timeLabel:"2020-2025"},{timeLabel:"2022"},{value:null},{value:"0"}])assert.throws(()=>qualifyUNPopulationFixture(scope,[{...row,...patch}]));
 assert.throws(()=>qualifyUNPopulationFixture(scope,[row,row]));assert.throws(()=>qualifyUNPopulationFixture(scope,{data:[row]}));
});
