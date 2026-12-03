import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseHistoricalRegister,buildMilestoneReport} from './intelligence-architecture-milestone-report.mjs';
const historic=parseHistoricalRegister(readFileSync(new URL('../docs/intelligence/historical-milestone-evidence-v1.tsv',import.meta.url),'utf8'));
const canonical={milestones:Array.from({length:120},(_,i)=>({id:'NPI-'+String(i+1).padStart(3,'0'),title:'Milestone '+(i+1),state:'unreconciled',relatedPrs:[16,18].includes(i)?[]:[1492]}))};
test('historical source contains exactly 65 CORE and 40 AI records with their historical labels',()=>{
 assert.equal(historic.length,105);assert.equal(historic.filter(m=>m.id.startsWith('CORE')).length,65);assert.equal(historic.filter(m=>m.id.startsWith('AI')).length,40);
 assert.equal(historic.find(m=>m.id==='AI-25').state,'Reference tested');assert.equal(historic.find(m=>m.id==='AI-25').registerPr,1483);
 assert.equal(historic.filter(m=>m.relatedPrs.length>0).length,47);
});
test('full report retains all 225 exact identities, adds two explicit policy links and never promotes maturity',()=>{
 const r=buildMilestoneReport(canonical,historic);assert.equal(r.total,225);assert.equal(r.linked,167);assert.equal(r.unmapped,58);assert.equal(r.productionAccepted,0);
 for(const id of ['NPI-017','NPI-019']){const row=r.rows.find(m=>m.id===id);assert.equal(row.sourceState,'unreconciled');assert.deepEqual(row.releases,[{number:1509,state:'unknown'}]);}
 assert.ok(r.rows.every(m=>!m.milestoneAccepted&&!m.productionAccepted));assert.equal(r.rows.find(m=>m.id==='CORE-47').protectedHold,true);
});
test('wrong identities and duplicate records fail closed',()=>{
 const duplicate=[...historic];duplicate[1]=duplicate[0];assert.throws(()=>buildMilestoneReport(canonical,duplicate));assert.throws(()=>buildMilestoneReport(canonical,historic.slice(1)));assert.throws(()=>parseHistoricalRegister('bad\n'));
});
