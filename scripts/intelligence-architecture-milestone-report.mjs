import { readFileSync } from 'node:fs';
import { reconcileMilestoneEvidence } from './intelligence-milestone-evidence.mjs';
import { parseMilestoneGaps,attachMilestoneGaps } from './intelligence-milestone-gap-register.mjs';
export function parseHistoricalRegister(tsv) {
  const [header,...lines] = tsv.trimEnd().split('\n');
  if (header !== 'id\ttitle\tstate\ttracker\tregisterPr\trelatedPrs') throw new TypeError('Invalid historical header');
  // Preserve empty trailing cells even on the last row.
  const rows = tsv.split('\n').slice(1).filter(line=>line.length).map(line=>{
    const cells=line.split('\t');
    if(cells.length!==6) throw new TypeError('Invalid historical row');
    const [id,title,state,tracker,registerPr,relatedPrs]=cells;
    const positive=s=>/^[1-9][0-9]*$/.test(s)&&Number.isSafeInteger(Number(s));
    if(!positive(tracker)||(registerPr&&!positive(registerPr))||(relatedPrs&&!relatedPrs.split(',').every(positive))) throw new TypeError('Invalid historical reference');
    return {id,title,state,tracker:Number(tracker),registerPr:registerPr?Number(registerPr):null,relatedPrs:relatedPrs?relatedPrs.split(',').map(Number):[]};
  });
  return rows;
}
export function buildMilestoneReport(canonical, historical, snapshot={rows:[]}) {
  const expected = [...Array.from({length:65},(_,i)=>'CORE-'+String(i+1).padStart(2,'0')),...Array.from({length:40},(_,i)=>'AI-'+String(i+1).padStart(2,'0')),...Array.from({length:120},(_,i)=>'NPI-'+String(i+1).padStart(3,'0'))];
  if(!Array.isArray(canonical?.milestones)||!Array.isArray(historical)||historical.length!==105||canonical.milestones.length!==120) throw new TypeError('Invalid register coverage');
  if(historical.some(m=>!(/^(CORE|AI)-\d{2}$/.test(m.id)))||canonical.milestones.some(m=>!(/^NPI-\d{3}$/.test(m.id)))) throw new TypeError('Invalid register namespace');
  const items=[...historical.map(m=>({...m,mappingBasis:m.gap?'reviewed gap disposition; partial source links only':'historical-dashboard; candidate links only'})),...canonical.milestones.map(m=>({...m,relatedPrs:[...new Set([...m.relatedPrs,...(['NPI-017','NPI-019'].includes(m.id)?[1509]:[])])],mappingBasis:['NPI-017','NPI-019'].includes(m.id)?'PR 1509 synthetic policy source; no runtime authority':'canonical architecture register'}))];
  const ids=new Set(items.map(m=>m.id));
  if(ids.size!==expected.length||expected.some(id=>!ids.has(id))) throw new TypeError('Incomplete or duplicate milestone identities');
  const rows=reconcileMilestoneEvidence(items,snapshot).map((row,i)=>({...row,mappingBasis:items[i].mappingBasis,tracker:items[i].tracker??items[i].workPackage,registerPr:items[i].registerPr??null,gap:items[i].gap??null}));
  return {schemaVersion:1,observedAt:snapshot.observedAt??null,evidenceNotice:'Candidate links and registered CI are not functional or production acceptance.',total:rows.length,linked:rows.filter(r=>r.releases.length>0).length,unmapped:rows.filter(r=>r.releases.length===0).length,gapDispositions:rows.filter(r=>r.gap!==null).length,productionAccepted:0,rows};
}
export function readMilestoneRegisters() {
  const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
  return {canonical:JSON.parse(read('docs/intelligence/unified-architecture-register-v1.json')),historical:attachMilestoneGaps(parseHistoricalRegister(read('docs/intelligence/historical-milestone-evidence-v1.tsv')),parseMilestoneGaps(read('docs/intelligence/milestone-evidence-gaps-v1.tsv')))};
}
