import test from 'node:test';
import assert from 'node:assert/strict';
import {runForecastReference} from './intelligence-architecture-forecast-reference.mjs';
function fixture(){return {mode:"synthetic-offline",sourceRightsApproved:false,productionAccepted:false,metricId:"dispensing_units",unit:"units",seriesId:"synthetic",observations:Array.from({length:36},(_,i)=>({metricId:"dispensing_units",unit:"units",seriesId:"synthetic",synthetic:true,period:String(2023+Math.floor(i/12))+"-"+String(i%12+1).padStart(2,"0"),value:100+i%12*7}))}}
test('seasonal oracle uses disjoint calibration and test windows',()=>{
 const r=runForecastReference(fixture());assert.equal(r.model,'seasonal-naive-12');assert.deepEqual(r.windows,{training:12,calibration:12,test:12});assert.equal(r.testMae,0);assert.ok(r.baselineTestMae>0);assert.equal(r.empiricalTestCoverage,1);assert.deepEqual(r.next,{period:'2026-01',point:100,lower:100,upper:100});assert.equal(r.productionAccepted,false);assert.equal(r.decisionAuthority,false);
});
test('test outcomes cannot change model selection or calibration radius',()=>{
 const p=fixture(),a=runForecastReference(p);p.observations[35].value=1000;const b=runForecastReference(p);assert.equal(a.model,b.model);assert.equal(a.calibrationMae,b.calibrationMae);assert.equal(a.next.upper-a.next.point,b.next.upper-b.next.point);assert.ok(b.testMae>a.testMae);
});
test('constant series and deterministic replay',()=>{
 const p=fixture();p.observations.forEach(x=>x.value=0);const r=runForecastReference(p);assert.equal(r.testMae,0);assert.equal(r.empiricalTestCoverage,1);assert.deepEqual(r,runForecastReference(p));
});
test('rejects forged authority, mixed identity, incomplete series and invalid numbers',()=>{
 for(const change of [p=>p.observations[2].period=p.observations[1].period,p=>p.observations[0].synthetic=false,p=>p.observations[1].unit="GBP",p=>p.productionAccepted=true,p=>p.observations[3].value=Infinity,p=>p.sourceRightsApproved=true,p=>p.mode="live",p=>p.observations[1].seriesId="other",p=>p.observations.splice(1,1),p=>p.observations[0].value=-1,p=>p.observations[0].period="2023-13",p=>p.testCount=1]){const p=fixture();change(p);assert.throws(()=>runForecastReference(p));}
});
