// Offline metadata-only acceptance; no upstream requests or rights grants.
import {readFileSync} from "node:fs";
function validateExpansion(master,first,second){
const fail=m=>{throw Error(m)};
if(master?.schema!=="novapharm.intelligence.global-data-masterplan.v1"||master.productionAccepted!==false||master.markets.length!==250||master.sources.length!==160||master.domains.length!==30)fail("Unexpected master register");
const existing=new Set(master.markets.filter(m=>m.nationalSourceIds.length).map(m=>m.iso2)),markets=new Set(master.markets.map(m=>m.iso2)),domains=new Set(master.domains.map(d=>d.id)),seen=new Set(),ids=new Set(),validUrl=s=>typeof s==="string"&&/^https:\/\/[^/\s]+/i.test(s);
const blocked=x=>x.rights==="not-reviewed"&&x.transport==="not-tested"&&x.admission==="not-admitted"&&Array.isArray(x.allowedUses)&&x.allowedUses.length===0&&x.externalAI===false&&x.training===false;
for(const [i,b] of [first,second].entries()){
if(b.schema!=="novapharm.intelligence.publisher-discovery.v1"||b.status!=="discovery-only"||b.productionAccepted!==false||b.baseline.head!=="bbf41b43487addb38c591b668ec48df8d46c0996"||b.baseline.nationalCandidateMarkets!==existing.size||b.candidates.length!==10)fail("Invalid batch");
for(const x of b.candidates){if(!markets.has(x.marketCode)||existing.has(x.marketCode)||seen.has(x.marketCode)||ids.has(x.candidateId)||x.candidateId!==("B00"+(i+1)+"-"+x.marketCode)||!validUrl(x.url)||!Array.isArray(x.domainCandidates)||!x.domainCandidates.length||x.domainCandidates.some(k=>!domains.has(k))||!blocked(x))fail("Invalid candidate "+x.candidateId);seen.add(x.marketCode);ids.add(x.candidateId);}
}
const reviewed=new Set();
if(second.priorBatchPageReview.length!==first.candidates.length)fail("Incomplete page review");
for(const x of second.priorBatchPageReview){if(reviewed.has(x.candidateId)||!first.candidates.some(f=>f.candidateId===x.candidateId&&f.marketCode===x.marketCode)||!validUrl(x.url)||x.review!=="public-documentation-only"||!blocked(x))fail("Invalid review");reviewed.add(x.candidateId);}
return {markets:markets.size,baseSources:master.sources.length,newCandidates:seen.size,proposedTotalSources:master.sources.length+seen.size,proposedNationalMarkets:existing.size+seen.size,remainingGaps:markets.size-existing.size-seen.size,reviewedPages:reviewed.size,productionAccepted:false};
}
function testExpansion(master,first,second){
const summary=validateExpansion(master,first,second);if(summary.proposedNationalMarkets!==117||summary.remainingGaps!==133||summary.reviewedPages!==10)throw Error("Unexpected coverage");
const tests=[b=>b.candidates[0].marketCode="HK",b=>b.candidates[0].domainCandidates=["D99"],b=>b.candidates[0].externalAI=true,b=>b.candidates[0].allowedUses=["training"],b=>b.priorBatchPageReview[0].admission="admitted",b=>b.priorBatchPageReview.pop(),b=>b.productionAccepted=true,b=>b.candidates[0].url="file:///private",b=>b.baseline.head="wrong"];
for(const mutate of tests){const copy=JSON.parse(JSON.stringify(second));mutate(copy);let rejected=false;try{validateExpansion(master,first,copy)}catch{rejected=true}if(!rejected)throw Error("Expected rejection");}
return {checks:tests.length+1,...summary};
}
if(process.argv.length!==3)throw Error("Supply the pinned #1445 master register");
const load=p=>JSON.parse(readFileSync(p,"utf8"));
const master=load(process.argv[2]);
const first=load(new URL("../docs/intelligence/global-publisher-discovery-batch-001-20261207.json",import.meta.url));
const second=load(new URL("../docs/intelligence/global-publisher-discovery-batch-002-20261207.json",import.meta.url));
console.log(JSON.stringify(testExpansion(master,first,second)));
