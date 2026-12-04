// Offline disposition register. A requirement or source association cannot grant acceptance.
const header = 'id\ttracker\tgate\tkind\tpartialSourcePrs\trequirement';
const kinds = new Set(['partial-source','engineering','runtime','approval','infrastructure','scientific','proposed','not-demonstrated']);
const positive = s => /^[1-9][0-9]*$/.test(s) && Number.isSafeInteger(Number(s));
export function parseMilestoneGaps(tsv) {
  const [first,...lines] = tsv.split('\n');
  if(first!==header) throw new TypeError('Invalid gap header');
  const seen=new Set();
  return lines.filter(Boolean).map(line=>{
    const cells=line.split('\t');
    if(cells.length!==6) throw new TypeError('Invalid gap row');
    const [id,tracker,gate,kind,refs,requirement]=cells;
    const prs=refs?refs.split(','):[];
    if(!/^(CORE|AI)-\d{2}$/.test(id)||seen.has(id)||!positive(tracker)||!gate.trim()||!kinds.has(kind)||!requirement.trim()||!prs.every(positive)||new Set(prs).size!==prs.length||(kind==='partial-source')!==Boolean(prs.length)) throw new TypeError('Invalid gap evidence');
    seen.add(id);
    return {id,tracker:Number(tracker),gate,kind,partialSourcePrs:prs.map(Number),requirement,accepted:false};
  });
}
export function attachMilestoneGaps(historical,gaps) {
  if(!Array.isArray(historical)||!Array.isArray(gaps)) throw new TypeError('Invalid gap coverage');
  const missing=historical.filter(m=>Array.isArray(m.relatedPrs)&&m.relatedPrs.length===0);
  const index=new Map(gaps.map(g=>[g.id,g]));
  const ids=new Set(historical.map(m=>m.id));
  if(index.size!==gaps.length||gaps.some(g=>!ids.has(g.id))||missing.some(m=>!index.has(m.id))) throw new TypeError('Incomplete or unexpected gap coverage');
  return historical.map(m=>{
    const gap=index.get(m.id);
    return gap?{...m,relatedPrs:[...new Set([...m.relatedPrs,...gap.partialSourcePrs])],gap:{...gap,accepted:false}}:{...m};
  });
}
