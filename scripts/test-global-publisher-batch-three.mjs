// Offline validation only; no live requests, rights grants or publication.
import {readFileSync} from "node:fs";
function validateThird(master,first,second,third){
const marketCodes=new Set(master.markets.map(m=>m.iso2)),domainCodes=new Set(master.domains.map(x=>x.id)),seen=new Set(master.markets.filter(m=>m.nationalSourceIds.length).map(m=>m.iso2)),start=seen.size;
if(marketCodes.size!==250||master.productionAccepted!==false||start!==97)throw Error("Unexpected master");
for(const [index,b] of [first,second,third].entries()){
if(b.status!=="discovery-only"||b.productionAccepted!==false||b.candidates.length!==[10,10,5][index])throw Error("Invalid batch");
for(const x of b.candidates){
if(seen.has(x.marketCode)||!marketCodes.has(x.marketCode)||x.candidateId!==`B00${index+1}-${x.marketCode}`||!/^https:\/\/[^/\s]+/i.test(x.url)||!x.domainCandidates.length||x.domainCandidates.some(k=>!domainCodes.has(k))||x.rights!=="not-reviewed"||x.transport!=="not-tested"||x.admission!=="not-admitted"||!Array.isArray(x.allowedUses)||x.allowedUses.length!==0||x.externalAI!==false||x.training!==false)throw Error("Invalid candidate");
seen.add(x.marketCode);
}}
if(third.publisherTermsPreScreen.length!==3||new Set(third.publisherTermsPreScreen.map(x=>x.sourceId)).size!==3||third.publisherTermsPreScreen.some(x=>!["S122","S008","S123"].includes(x.sourceId)||x.rights!=="not-approved"))throw Error("Invalid prescreen");
return {markets:marketCodes.size,baseSources:master.sources.length,candidateMarkets:seen.size,remaining:marketCodes.size-seen.size,newCandidates:seen.size-start,productionAccepted:false};
}
const load=p=>JSON.parse(readFileSync(p,"utf8"));
if(process.argv.length!==3)throw Error("Supply merged master register");
const master=load(process.argv[2]);
const batches=[1,2,3].map(n=>load(new URL(`../docs/intelligence/global-publisher-discovery-batch-00${n}-20261207.json`,import.meta.url)));
const result=validateThird(master,...batches);if(result.candidateMarkets!==122||result.remaining!==128)throw Error("Unexpected coverage");
for(const mutate of [b=>b.candidates[0].marketCode="HK",b=>b.candidates[0].externalAI=true,b=>b.publisherTermsPreScreen[0].rights="approved",b=>b.candidates[0].allowedUses=["training"],b=>b.productionAccepted=true]){const c=structuredClone(batches[2]);mutate(c);let denied=false;try{validateThird(master,batches[0],batches[1],c)}catch{denied=true}if(!denied)throw Error("Negative test failed");}
console.log(JSON.stringify({checks:6,...result}));
