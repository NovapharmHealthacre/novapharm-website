import {createHash} from "node:crypto";
import {parseReportingPeriod} from "../../packages/medicines-intelligence/src/resource-discovery.ts";
import {FOUR_NATION_SOURCES,UK_MEDICINE_PRESENTATION_SOURCES} from "./uk-four-nation-source-metadata.mjs";

// Metadata only. No record queries, file downloads, admission, or publication.
const nhs=(sourceId,packageName,startPeriod=null,endPeriod=null)=>Object.freeze({sourceId,packageName,jurisdiction:"GB-ENG",kind:"ckan",expectedPeriodPrecision:"month",startPeriod,endPeriod,url:"https://opendata.nhsbsa.net/api/3/action/package_show?id="+packageName});
export const UK_HISTORY_SOURCES=Object.freeze([
 nhs("nhsbsa.epd-legacy","english-prescribing-data-epd","2014-01","2025-06"),
 nhs("nhsbsa.epd","english-prescribing-dataset-epd-with-snomed-code"),
 nhs("nhsbsa.scmd-legacy","secondary-care-medicines-data","2019-01","2022-12"),
 nhs("nhsbsa.scmd-provisional","secondary-care-medicines-data-indicative-price","2021-04"),
 nhs("nhsbsa.scmd-final","finalised-secondary-care-medicines-data-scmd-with-indicative-price","2019-04"),
 nhs("nhsbsa.pca","prescription-cost-analysis-pca-monthly-data"),
 nhs("nhsbsa.pharmacy-activity","pharmacy-and-appliance-contractor-dispensing-data"),
 nhs("nhsbsa.practice-dispensing","dispensing-practices-dispensing-data"),
 nhs("nhsbsa.hospital-community","hospital-prescribing-dispensed-in-the-community"),
 ...[...FOUR_NATION_SOURCES,...UK_MEDICINE_PRESENTATION_SOURCES].filter(x=>x.kind==="ckan"&&x.sourceId!=="nhsbsa.epd").map(x=>Object.freeze({...x,startPeriod:null,endPeriod:null}))
]);
const ID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const SHA=/^[a-f0-9]{64}$/;
const formats=new Set(["CSV","ZIP","XLS","XLSX"]);
const fail=m=>{throw Error("UK historical inventory refused: "+m)};
const hash=s=>createHash("sha256").update(s).digest("hex");
const dateOK=s=>typeof s==="string"&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
const specFor=id=>{const s=UK_HISTORY_SOURCES.find(x=>x.sourceId===id);if(!s)fail("unknown source");return s;};
const monthIndex=p=>/^\d{4}-(0[1-9]|1[0-2])$/.test(p)?Number(p.slice(0,4))*12+Number(p.slice(5))-1:null;
const monthKey=n=>String(Math.floor(n/12))+"-"+String(n%12+1).padStart(2,"0");
const qualityHold=(id,period)=>(id==="nhsbsa.epd"&&period==="2026-09")||(id==="nhsbsa.pharmacy-activity"&&period==="2026-08");
function readPeriod(r,s){
 const values=[r.name,r.title].filter(v=>typeof v==="string"&&v.length<=1024).map(parseReportingPeriod).filter(Boolean);
 const exact=values.filter(v=>v.precision===s.expectedPeriodPrecision);
 return exact.length&&new Set(exact.map(v=>v.key)).size===1&&values.every(v=>v.key===exact[0].key)?exact[0].key:null;
}
export function buildHistoryInventory(sourceId,envelope,{checkedAt,metadataSha256}={}){
 const s=specFor(sourceId);
 if(!dateOK(checkedAt)||!SHA.test(metadataSha256??"")||envelope?.success!==true||envelope.result?.name!==s.packageName||!Array.isArray(envelope.result.resources)||envelope.result.resources.length<1||envelope.result.resources.length>2048)fail("incomplete/wrong metadata");
 const resources=[],ids=new Set();
 for(const r of envelope.result.resources){
  if(!r||!ID.test(r.id??"")||ids.has(r.id.toLowerCase()))fail("malformed or duplicate resource identity");
  ids.add(r.id.toLowerCase());
  const format=String(r.format??"").toUpperCase(),period=readPeriod(r,s);
  const state=r.state==="deleted"?"publisher-deleted":(!r.state||r.state==="active")?"listed":"state-unresolved";
  const fingerprint=hash(JSON.stringify([r.id.toLowerCase(),r.name??null,r.title??null,format,r.url??null,r.zip_url??null,r.size??null,r.sha256??r.hash??null,r.last_modified??null,r.metadata_modified??null,r.created??null,r.schema??null]));
  resources.push({resourceId:r.id.toLowerCase(),period,format,publicationState:state,metadataFingerprint:fingerprint,publisherAdvertisedSha256:SHA.test(r.sha256??"")?r.sha256:SHA.test(r.hash??"")?r.hash:null,publisherAdvertisedBytes:((typeof r.size==="number"||typeof r.size==="string"&&/^[0-9]+$/.test(r.size))&&Number.isSafeInteger(Number(r.size))&&Number(r.size)>0)?Number(r.size):null,classification:state!=="listed"?state:!formats.has(format)||!period?"unclassified":qualityHold(sourceId,period)?"quality-hold":"dated-candidate"});
 }
 resources.sort((a,b)=>a.resourceId.localeCompare(b.resourceId));
 if(!resources.some(r=>["dated-candidate","quality-hold"].includes(r.classification)))fail("no dated resources; not a complete usable snapshot");
 const dated=resources.filter(r=>["dated-candidate","quality-hold"].includes(r.classification)),periods=[...new Set(dated.map(r=>r.period))].sort();
 const missingCalendarPeriods=[];
 // Only calculate a calendar gap inside a known monthly span; never predict unpublished periods.
 if(s.expectedPeriodPrecision==="month"){
  const first=monthIndex(s.startPeriod??periods[0]),last=monthIndex(s.endPeriod??periods.at(-1));
  if(first===null||last===null||last<first||last-first>1200)fail("invalid period span");
  const set=new Set(periods);for(let i=first;i<=last;i++)if(!set.has(monthKey(i)))missingCalendarPeriods.push(monthKey(i));
 }
 return {schema:"novapharm.uk.history-inventory.v1",sourceId,jurisdiction:s.jurisdiction,packageName:s.packageName,checkedAt,metadataSha256,resources,periods,missingCalendarPeriods,unclassifiedResourceCount:resources.filter(r=>r.classification==="unclassified").length,qualityHoldPeriods:[...new Set(dated.filter(r=>r.classification==="quality-hold").map(r=>r.period))].sort(),metadataOnly:true,canIngest:false,canPublish:false,sourceRightsApproved:false};
}
function validateSnapshot(x){
 const s=specFor(x?.sourceId);
 if(x.schema!=="novapharm.uk.history-inventory.v1"||x.packageName!==s.packageName||x.jurisdiction!==s.jurisdiction||!dateOK(x.checkedAt)||!SHA.test(x.metadataSha256??"")||x.metadataOnly!==true||x.canIngest!==false||x.canPublish!==false||x.sourceRightsApproved!==false||!Array.isArray(x.resources)||!x.resources.length||x.resources.length>2048||new Set(x.resources.map(r=>r.resourceId)).size!==x.resources.length||x.resources.some(r=>!ID.test(r.resourceId??"")||!SHA.test(r.metadataFingerprint??"")))fail("untrusted snapshot structure");
 return x;
}
export function compareHistoryInventories(previous,current){
 const c=validateSnapshot(current),p=previous===null?null:validateSnapshot(previous);
 if(p&&(p.sourceId!==c.sourceId||Date.parse(p.checkedAt)>=Date.parse(c.checkedAt)))fail("wrong or non-forward prior snapshot");
 const old=new Map((p?.resources??[]).map(r=>[r.resourceId,r])),next=new Map(c.resources.map(r=>[r.resourceId,r]));
 const changes=[];
 for(const r of c.resources){const before=old.get(r.resourceId);if(!before||before.period!==r.period||before.metadataFingerprint!==r.metadataFingerprint||before.publicationState!==r.publicationState||before.classification!==r.classification)changes.push({resourceId:r.resourceId,period:r.period,action:!before?"new-resource-review":"changed-resource-review",classification:r.classification});}
 for(const r of old.values())if(!next.has(r.resourceId))changes.push({resourceId:r.resourceId,period:r.period,action:"missing-resource-review",classification:"possible-withdrawal"});
 return {sourceId:c.sourceId,previousCheckedAt:p?.checkedAt??null,currentCheckedAt:c.checkedAt,changes,canIngest:false,canPublish:false,automaticAdmission:false};
}
export async function fetchHistoryInventory(sourceId,{transport=fetch,now=()=>new Date()}={}){
 const s=specFor(sourceId),response=await transport(s.url,{method:"GET",redirect:"error",credentials:"omit",cache:"no-store",headers:{accept:"application/json"},signal:AbortSignal.timeout(30000)});
 if(!response?.ok||response.redirected||!/^application\/json(?:\s*;|$)/i.test(response.headers.get("content-type")??"")||!response.body)fail("unexpected HTTP response");
 const limit=16*1024*1024,len=response.headers.get("content-length");
 if(len!==null&&(!/^\d+$/.test(len)||Number(len)>limit))fail("metadata too large");
 const reader=response.body.getReader(),chunks=[];let bytes=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>limit)fail("metadata too large");chunks.push(Buffer.from(value));}}finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
 const raw=Buffer.concat(chunks),checkedAt=now().toISOString();
 return buildHistoryInventory(sourceId,JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(raw)),{checkedAt,metadataSha256:hash(raw)});
}
export function reconcileEnglandEpd(legacy,current){
 validateSnapshot(legacy);validateSnapshot(current);
 if(legacy.sourceId!=="nhsbsa.epd-legacy"||current.sourceId!=="nhsbsa.epd")fail("wrong EPD series");
 const byPeriod=new Map();for(const snap of [legacy,current])for(const r of snap.resources){if(!["dated-candidate","quality-hold"].includes(r.classification))continue;const entries=byPeriod.get(r.period)??[];entries.push({sourceId:snap.sourceId,resourceId:r.resourceId,classification:r.classification});byPeriod.set(r.period,entries);}
 const periods=[...byPeriod.keys()].sort(),first=monthIndex("2014-01"),last=monthIndex(periods.at(-1)??"");if(last===null||last<first||last-first>1200)fail("invalid EPD range");
 const inventory=[];for(let i=first;i<=last;i++){const period=monthKey(i),candidates=byPeriod.get(period)??[];inventory.push({period,candidates,state:!candidates.length?"missing":candidates.some(r=>r.classification==="quality-hold")?"quality-hold":candidates.length>1?"overlap-requires-reconciliation":"candidate-only",acceptedResourceId:null});}
 return {firstPeriod:"2014-01",latestListedPeriod:periods.at(-1),calendarPeriods:inventory.length,inventory,acceptedPeriods:0,canPublish:false};
}
