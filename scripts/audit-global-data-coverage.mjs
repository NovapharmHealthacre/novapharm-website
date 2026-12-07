// Offline research coverage audit; no network, cloud SDK, rights grants or production changes.
// node scripts/audit-global-data-coverage.mjs <register.json> [--self-test]
// Candidate references are not proof of domain applicability or availability.
import { readFileSync } from "node:fs";
function auditRegister(d){
  const fail=m=>{throw new Error(m)};
  if(d?.schema!=="novapharm.intelligence.global-data-masterplan.v1"||d.status!=="research-candidate-only"||d.productionAccepted!==false)fail("Expected research-only v1 register");
  const unique=(a,k,label,count)=>{if(!Array.isArray(a)||a.length!==count)fail("Unexpected "+label+" count");const s=new Set();for(const x of a){if(typeof x?.[k]!=="string"||!x[k].trim()||s.has(x[k]))fail("Duplicate or invalid "+label+" identifier");s.add(x[k]);}return s;};
  const markets=unique(d.markets,"iso2","market",250),sources=unique(d.sources,"id","source",160),domains=unique(d.domains,"id","domain",30);
  const bySource=new Map(d.sources.map(s=>[s.id,s]));
  const refs=(ids,label)=>{if(!Array.isArray(ids)||new Set(ids).size!==ids.length||ids.some(id=>!sources.has(id)))fail("Invalid source references: "+label);};
  const privateSources=[];
  for(const s of d.sources){
    if(s.rights!=="not-reviewed"||s.admission!=="not-admitted"||s.ingestion!=="not-tested"||!Array.isArray(s.allowedUses)||s.allowedUses.length)fail("Unexpected source state: "+s.id);
    if(s.id==="S160"&&s.mode==="Private tenant-only"&&s.url===""){privateSources.push(s.id);continue;}
    if(typeof s.url!=="string"||!/^https?:\/\//i.test(s.url))fail("Invalid source URL: "+s.id);
  }
  if(privateSources.length!==1)fail("Expected private tenant-only source");
  const rows=[],regions=new Map(),gaps=[];
  for(const m of d.markets){
    if(!/^[A-Z]{2}$/.test(m.iso2)||typeof m.region!=="string"||!m.region.trim()||m.production!=="not-verified")fail("Invalid market state: "+m.iso2);
    refs(m.nationalSourceIds,m.iso2);
    for(const id of m.nationalSourceIds)if(bySource.get(id).scope!==m.iso2)fail("National scope mismatch: "+m.iso2+" "+id);
    const reg=regions.get(m.region)||{region:m.region,markets:0,nationalCandidates:0};
    reg.markets++;reg.nationalCandidates+=Number(m.nationalSourceIds.length>0);regions.set(m.region,reg);
    if(!m.nationalSourceIds.length)gaps.push({marketCode:m.iso2,name:m.name,region:m.region,action:"assess-publisher-or-jurisdictional-coverage"});
    for(const domain of d.domains){
      refs(domain.globalSourceIds,domain.id);
      if(typeof domain.assessNational!=="boolean")fail("Missing national applicability: "+domain.id);
      rows.push({marketCode:m.iso2,domainId:domain.id,globalCandidateIds:domain.globalSourceIds.filter(id=>!privateSources.includes(id)),privateTenantCandidateIds:domain.globalSourceIds.filter(id=>privateSources.includes(id)),nationalScopeCandidateIds:domain.assessNational?[...m.nationalSourceIds]:[],coverage:"unverified",admission:"not-admitted",modelRetrieval:"blocked",training:"blocked"});
    }
  }
  return {schema:"novapharm.intelligence.coverage-audit.v1",markets:markets.size,sources:sources.size,domains:domains.size,requirements:rows.length,nationalCandidateMarkets:markets.size-gaps.length,nationalCandidateGaps:gaps.length,privateSources,productionVerified:0,modelRetrievalEligible:0,regions:[...regions.values()].map(x=>({...x,gap:x.markets-x.nationalCandidates})).sort((a,b)=>a.region.localeCompare(b.region)),gaps,requirementsByMarketDomain:rows};
}
function selfTest(data){
  const result=auditRegister(data);
  const cases=[["duplicate market",d=>d.markets[1].iso2=d.markets[0].iso2],["unresolved reference",d=>d.domains[0].globalSourceIds.push("unknown")],["unapproved source",d=>d.sources[0].allowedUses.push("training")],["production claim",d=>d.markets[0].production="live"],["scope mismatch",d=>d.markets[0].nationalSourceIds.push("S001")],["private source exposed",d=>d.sources.find(s=>s.id==="S160").url="https://example.com"]];
  for(const [name,change] of cases){const copy=JSON.parse(JSON.stringify(data));change(copy);let rejected=false;try{auditRegister(copy)}catch{rejected=true}if(!rejected)throw new Error("Failed rejection: "+name);}
  if(result.requirements!==7500||result.nationalCandidateGaps!==153||result.productionVerified!==0||result.requirementsByMarketDomain.some(x=>x.globalCandidateIds.includes("S160")))throw new Error("Unexpected baseline");
  return result;
}
const args=process.argv.slice(2);
if(args.length<1||args.length>2||(args.length===2&&args[1]!=="--self-test"))throw new Error("Usage: node scripts/audit-global-data-coverage.mjs <register.json> [--self-test]");
const data=JSON.parse(readFileSync(args[0],"utf8"));
const result=args[1]==="--self-test"?selfTest(data):auditRegister(data);
if(args[1]==="--self-test")console.error("7/7 baseline and rejection checks passed");
console.log(JSON.stringify(result,null,2));
