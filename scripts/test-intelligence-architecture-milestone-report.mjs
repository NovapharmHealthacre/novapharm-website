import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseHistoricalRegister,buildMilestoneReport} from './intelligence-architecture-milestone-report.mjs';
const historic=parseHistoricalRegister(readFileSync(new URL('../docs/intelligence/historical-milestone-evidence-v1.tsv',import.meta.url),'utf8'));
const canonical={milestones:Array.from({length:120},(_,i)=>({id:'NPI-'+String(i+1).padStart(3,'0'),title:'Milestone '+(i+1),state:'unreconciled',relatedPrs:[16,18].includes(i)?[]:[1492]}))};
test('historical source contains exactly 65 CORE and 40 AI records with their historical labels',()=>{
 assert.equal(historic.length,105);assert.equal(historic.filter(m=>m.id.startsWith('CORE')).length,65);assert.equal(historic.filter(m=>m.id.startsWith('AI')).length,40);
 assert.equal(historic.find(m=>m.id==='AI-25').state,'Reference tested');assert.equal(historic.find(m=>m.id==='AI-25').registerPr,1483);
 assert.equal(historic.filter(m=>m.relatedPrs.length>0).length,75);
});
test('full report retains all 225 exact identities, adds two explicit policy links and never promotes maturity',()=>{
 const r=buildMilestoneReport(canonical,historic);assert.equal(r.total,225);assert.equal(r.linked,195);assert.equal(r.unmapped,30);assert.equal(r.productionAccepted,0);
 for(const id of ['NPI-017','NPI-019']){const row=r.rows.find(m=>m.id===id);assert.equal(row.sourceState,'unreconciled');assert.deepEqual(row.releases,[{number:1509,state:'unknown'}]);}
 assert.ok(r.rows.every(m=>!m.milestoneAccepted&&!m.productionAccepted));assert.equal(r.rows.find(m=>m.id==='CORE-47').protectedHold,true);
});
test('wrong identities and duplicate records fail closed',()=>{
 const duplicate=[...historic];duplicate[1]=duplicate[0];assert.throws(()=>buildMilestoneReport(canonical,duplicate));assert.throws(()=>buildMilestoneReport(canonical,historic.slice(1)));assert.throws(()=>parseHistoricalRegister('bad\n'));
});

import {parseMilestoneGaps,attachMilestoneGaps} from './intelligence-milestone-gap-register.mjs';
const gaps=parseMilestoneGaps(readFileSync(new URL('../docs/intelligence/milestone-evidence-gaps-v1.tsv',import.meta.url),'utf8'));
test('all 33 historical gaps have reviewed dispositions, eight have partial source links',()=>{
 assert.equal(gaps.length,33);assert.equal(gaps.filter(g=>g.kind==='partial-source').length,8);
 const r=buildMilestoneReport(canonical,attachMilestoneGaps(historic,gaps));
 assert.equal(r.total,225);assert.equal(r.linked,203);assert.equal(r.unmapped,22);assert.equal(r.gapDispositions,33);
 assert.ok(r.rows.every(m=>!m.milestoneAccepted&&!m.productionAccepted));
 assert.equal(r.rows.find(m=>m.id==='AI-33').gap.kind,'not-demonstrated');
 assert.equal(r.rows.find(m=>m.id==='CORE-51').gap.kind,'infrastructure');
 assert.equal(r.rows.find(m=>m.id==='CORE-21').sourceState,'Blocked');
});
test('missing, duplicate or unrelated gap identities fail closed',()=>{
 assert.throws(()=>attachMilestoneGaps(historic,gaps.slice(1)));
 assert.throws(()=>attachMilestoneGaps(historic,[...gaps.slice(1),gaps[1]]));
 assert.throws(()=>attachMilestoneGaps(historic,[{...gaps[0],id:'CORE-01'},...gaps.slice(1)]));
 assert.throws(()=>parseMilestoneGaps('invalid\n'));
});

test('new parent evidence links do not erase prior gap dispositions or source maturity',()=>{
 const r=buildMilestoneReport(canonical,attachMilestoneGaps(historic,gaps));
 for(const [id,refs] of [['CORE-17',[1416]],['CORE-58',[1505,1507,1519,1520,1522]],['CORE-59',[504]]]){
  const row=r.rows.find(m=>m.id===id);assert.deepEqual(row.releases.map(x=>x.number),refs);assert.equal(row.sourceState,'Revalidate');assert.equal(row.gap.accepted,false);
 }
});

test('forecasting partial source does not grant acceptance',()=>{const r=buildMilestoneReport(canonical,attachMilestoneGaps(historic,gaps));const row=r.rows.find(m=>m.id==='CORE-36');assert.deepEqual(row.releases.map(x=>x.number),[1532]);assert.equal(row.sourceState,'Pending');assert.equal(row.gap.accepted,false);assert.equal(row.productionAccepted,false);});

test('governed retrieval partial source does not grant acceptance',()=>{const r=buildMilestoneReport(canonical,attachMilestoneGaps(historic,gaps));const row=r.rows.find(m=>m.id==='CORE-39');assert.deepEqual(row.releases.map(x=>x.number),[1534,1537,1538]);assert.equal(row.sourceState,'Blocked');assert.equal(row.gap.accepted,false);assert.equal(row.productionAccepted,false);});
