// Read-only, public GitHub metadata. No cloud, deployment, secrets or write access.
const origin = 'https://api.github.com/repos/NovapharmHealthacre/novapharm-website';
export function classifyRuns(runs, head) {
  const newest = new Map();
  for (const r of runs) {
    if (r.head_sha !== head || !Number.isSafeInteger(r.workflow_id) || !Number.isSafeInteger(r.id)) continue;
    const prev = newest.get(r.workflow_id);
    if (!prev || r.id > prev.id || (r.id === prev.id && (r.run_attempt ?? 0) > (prev.run_attempt ?? 0))) newest.set(r.workflow_id, r);
  }
  const items = [...newest.values()];
  return {total:items.length,passed:items.filter(r=>r.status==='completed'&&r.conclusion==='success').length,failed:items.filter(r=>r.status==='completed'&&['failure','timed_out','action_required','startup_failure'].includes(r.conclusion)).length,running:items.filter(r=>r.status!=='completed').length,other:items.filter(r=>r.status==='completed'&&!['success','failure','timed_out','action_required','startup_failure'].includes(r.conclusion)).length};
}
export async function readReleaseSnapshot(numbers, fetcher=fetch) {
  const get = async path => {
    const response = await fetcher(origin+path,{headers:{Accept:'application/vnd.github+json'},signal:AbortSignal.timeout(15000),redirect:'error'});
    if (!response.ok) throw new Error('GitHub HTTP '+response.status);
    return response.json();
  };
  const rows=[];
  // Limit requests: one open-PR listing and at most one workflow query per selected head.
  let open;
  try {open=await get('/pulls?state=open&per_page=100');if(!Array.isArray(open))throw new Error('Invalid PR list');}
  catch(e){return {observedAt:new Date().toISOString(),error:String(e.message),rows:[]};}
  for (const number of [...new Set(numbers)].sort((a,b)=>b-a)) {
    if(!Number.isSafeInteger(number)||number<1)continue;
    const pr=open.find(x=>x.number===number);
    if(!pr||!(/^[a-f0-9]{40}$/.test(pr.head?.sha??''))){rows.push({number,state:'unknown-not-in-open-list'});continue;}
    const head=pr.head.sha;
    const base=pr.base?.sha;
    const baseRef=pr.base?.ref;
    if(!/^[a-f0-9]{40}$/.test(base??'')||typeof baseRef!=='string'||!baseRef){rows.push({number,head,state:'unknown-base'});continue;}
    try {
      const result=await get('/actions/runs?event=pull_request&head_sha='+head+'&per_page=100');
      if(!Array.isArray(result.workflow_runs))throw new Error('Invalid workflow list');
      const counts=classifyRuns(result.workflow_runs,head);
      rows.push({number,head,base,baseRef,draft:pr.draft===true,state:counts.total?'observed':'unknown-no-exact-head-runs',partial:!Number.isSafeInteger(result.total_count)||result.total_count!==result.workflow_runs.length,...counts,mergeBaseVerified:false});
    } catch(e){rows.push({number,head,state:'unknown',error:String(e.message)});}
  }
  // Recheck all observed heads after the scan; changed/vanished heads cannot be displayed as current.
  try {
    const after=await get('/pulls?state=open&per_page=100');
    if(!Array.isArray(after))throw new Error('Invalid recheck list');
    for(let i=0;i<rows.length;i++){
      const row=rows[i];
      if(row.state!=='observed')continue;
      const current=after.find(p=>p.number===row.number);
      if(current?.head?.sha!==row.head){
        rows[i]={number:row.number,head:row.head,state:'unknown-head-changed'};
      } else if(current.base?.sha!==row.base||current.base?.ref!==row.baseRef){
        rows[i]={number:row.number,head:row.head,base:row.base,state:'unknown-base-changed'};
      } else if((current.draft===true)!==row.draft){
        rows[i]={number:row.number,head:row.head,base:row.base,state:'unknown-review-state-changed'};
      }
    }
  } catch(e) {
    for(let i=0;i<rows.length;i++)if(rows[i].state==='observed')rows[i]={number:rows[i].number,head:rows[i].head,state:'unknown-recheck-failed',error:String(e.message)};
  }
  return {observedAt:new Date().toISOString(),rows};
}

// Monitoring includes engineering evidence releases that do not own a product milestone.
// Keep this explicit list independent of milestone status or production acceptance.
export function monitoredReleaseNumbers(milestones, extra = [495, 1506, 1509, 1511, 1523, 1524, 1525, 1526, 1527, 1528, 1531, 1532, 1533, 1534, 1535, 1537, 1538, 1541, 1545, 1548]) {
  if (!Array.isArray(milestones) || !Array.isArray(extra)) throw new TypeError('Invalid release register');
  const numbers = [1492, ...extra, ...milestones.flatMap(m => {
    if (!Array.isArray(m.relatedPrs)) throw new TypeError('Invalid milestone release links');
    return m.relatedPrs;
  })];
  if (numbers.some(n => !Number.isSafeInteger(n) || n < 1)) throw new TypeError('Invalid release number');
  return [...new Set(numbers)].sort((a, b) => b - a);
}
