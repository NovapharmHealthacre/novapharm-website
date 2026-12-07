import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {UK_HISTORY_SOURCES} from "../src/core/uk-historical-source-inventory.mjs";
const load=p=>JSON.parse(readFileSync(new URL(p,import.meta.url),"utf8"));
const plan=load("../docs/data/uk-infrastructure-execution-policy-20261207.json");
const register=load("../docs/data/uk-all-periods-requirements-20261207.json");
test("owner programme counts, priorities, identities and source mappings remain intact",()=>{
 assert.equal(register.requirements.length,80);
 assert.equal(register.workstreams.length,12);
 assert.deepEqual(register.requirements.map(x=>x.id),Array.from({length:80},(_,i)=>"UK"+String(i+1).padStart(2,"0")));
 assert.deepEqual([register.requirements.filter(x=>x.priority==="P0").length,register.requirements.filter(x=>x.priority==="P1").length,register.requirements.filter(x=>x.priority==="P2").length],[55,24,1]);
 const ids=new Set(UK_HISTORY_SOURCES.map(s=>s.sourceId));
 assert.equal(ids.size,13);
 for(const r of register.requirements){assert.equal(r.productionAccepted,false);assert.equal(r.externalAIApproved,false);assert.equal(r.trainingApproved,false);for(const id of r.historyDiscoverySourceIds)assert.ok(ids.has(id));}
 assert.ok(register.requirements.find(x=>x.id==="UK16").historyDiscoverySourceIds.includes("nhsbsa.scmd-legacy"));
 assert.deepEqual(register.requirements.find(x=>x.id==="UK18").historyDiscoverySourceIds,["nhsbsa.practice-dispensing"]);
 assert.deepEqual(register.requirements.find(x=>x.id==="UK19").historyDiscoverySourceIds,["nhsbsa.hospital-community"]);
});
test("schedule, database and execution policy cannot assert activation",()=>{
 assert.equal(plan.activation,false);
 assert.equal(plan.schedules.length,18);
 assert.equal(new Set(plan.schedules.map(x=>x.id)).size,18);
 assert.deepEqual(plan.schedules.map(x=>x.intervalHours),[1,4,4,24,24,24,24,24,24,24,24,168,24,24,24,24,168,null]);
 assert.equal(plan.schedules.at(-1).calendarCadence,"calendar-month");
 assert.ok(plan.schedules.every(x=>x.enabled===false&&x.sourceSpecificRateLimitReviewRequired===true));
 assert.equal(plan.logicalSchemas.length,15);
 assert.equal(new Set(plan.logicalSchemas.map(x=>x.name)).size,15);
 assert.ok(plan.logicalSchemas.every(x=>x.provisioned===false));
 assert.equal(plan.executionPhases.length,20);
 assert.equal(new Set(plan.executionPhases.map(x=>x.id)).size,20);
 assert.ok(plan.executionPhases.every(x=>x.productionAccepted===false));
 assert.deepEqual(plan.protectedPullRequests,[1467,495]);
 assert.equal(plan.awsMonthlyCeilingUSD,30);
 assert.equal(plan.existingBudgetConfigurationUSD,10);
 assert.equal(plan.historicalAcceptance.missingIsZero,false);
 assert.equal(plan.historicalAcceptance.automaticPublicationRequiresIndependentRightsAndQuality,true);
});
