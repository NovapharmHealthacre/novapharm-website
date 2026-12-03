import register from "../../docs/intelligence/global-data-masterplan-20261202.json" with {type:"json"};
import {assertInternalEvaluationPermit,buildEvaluationEnvelope,EVIDENCE_STATE} from "./intelligence-global-evidence-contract.mjs";

// Fixed indicator contracts, not an arbitrary URL proxy. All are internal preview only.
const specs=Object.freeze({
 "wb-population":{source:"S122",provider:"world-bank",indicator:"SP.POP.TOTL",domain:"demographics",unit:"persons"},
 "wb-gdp":{source:"S122",provider:"world-bank",indicator:"NY.GDP.MKTP.CD",domain:"macroeconomics",unit:"current USD"},
 "wb-health-expenditure":{source:"S122",provider:"world-bank",indicator:"SH.XPD.CHEX.GD.ZS",domain:"healthcare-expenditure",unit:"percent of GDP"},
 "who-life-expectancy":{source:"S008",provider:"who",indicator:"WHOSIS_000001",domain:"epidemiology",unit:"years"}
});
const deny=()=>{throw new Error("Statistical evaluation denied");};
const year=v=>Number.isInteger(v)&&v>=1960&&v<=2100;
const id=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{2,64}$/.test(v);
const maxBytes=262144;
export function planStatisticalRead({adapterId,iso2,from,to}={}){
 if(!Object.hasOwn(specs,adapterId)||!year(from)||!year(to)||to<from||to-from>9)deny();
 const spec=specs[adapterId],market=register.markets.find(m=>m.iso2===iso2);
 // Kosovo and non-ISO provider mappings require separate verification.
 if(!market||market.iso2==="XK"||!/^[A-Z]{3}$/.test(market.iso3))deny();
 let url;
 if(spec.provider==="world-bank"){
  url=new URL("https://api.worldbank.org/v2/country/"+market.iso3+"/indicator/"+spec.indicator);
  for(const [k,v] of Object.entries({format:"json",source:"2",date:from+":"+to,per_page:"10",page:"1"}))url.searchParams.set(k,v);
 }else{
  url=new URL("https://ghoapi.azureedge.net/api/"+spec.indicator);
  url.searchParams.set("$filter","SpatialDim eq '"+market.iso3+"' and SpatialDimType eq 'COUNTRY' and Dim1 eq 'BTSX' and TimeDim ge "+from+" and TimeDim le "+to);
  url.searchParams.set("$top","11");
 }
 return Object.freeze({sourceId:adapterId,registerSourceId:spec.source,country:iso2,iso3:market.iso3,domain:spec.domain,indicator:spec.indicator,unit:spec.unit,provider:spec.provider,from,to,url:url.href});
}
export function normalizeStatisticalRead(plan,raw){
 const spec=specs[plan?.sourceId];if(!spec)deny();
 const expected=planStatisticalRead({adapterId:plan.sourceId,iso2:plan.country,from:plan.from,to:plan.to});
 if(Object.keys(expected).some(k=>expected[k]!==plan[k]))deny();
 let records;
 if(spec.provider==="world-bank"){
  // Accept only explicit nonnegative integer JSON numbers or canonical decimal strings.
  // Number(null), Number(true) and Number([]) must never certify paging evidence.
  const pagingInteger=v=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0?v:typeof v==="string"&&/^(?:0|[1-9][0-9]*)$/.test(v)&&Number.isSafeInteger(Number(v))?Number(v):null;
  if(!Array.isArray(raw)||raw.length!==2||pagingInteger(raw[0]?.page)!==1||pagingInteger(raw[0]?.pages)!==1||!Array.isArray(raw[1])||pagingInteger(raw[0]?.total)!==raw[1].length)deny();
  records=raw[1].map(row=>{
   if(row?.countryiso3code!==plan.iso3||row.indicator?.id!==plan.indicator||typeof row.date!=="string"||!/^\d{4}$/.test(row.date))deny();
   return {year:Number(row.date),value:row.value,low:null,high:null,dimensions:{},status:row.value===null?"missing":"reported"};
  });
 }else{
  if(!Array.isArray(raw?.value)||raw["@odata.nextLink"]!=null||raw["odata.nextLink"]!=null)deny();
  records=raw.value.map(row=>{
   if(row?.IndicatorCode!==plan.indicator||row.SpatialDim!==plan.iso3||row.SpatialDimType!=="COUNTRY"||row.Dim1!=="BTSX"||row.Dim1Type!=="SEX"||row.TimeDimType!=="YEAR"||row.Dim2!=null||row.Dim3!=null)deny();
   return {year:row.TimeDim,value:row.NumericValue,low:row.Low??null,high:row.High??null,dimensions:{sex:"BTSX"},status:row.NumericValue===null?"missing":"reported"};
  });
 }
 if(records.length>10||new Set(records.map(r=>r.year)).size!==records.length)deny();
 const number=v=>v===null||(typeof v==="number"&&Number.isFinite(v)&&v>=0);
 for(const row of records){
  if(!year(row.year)||row.year<plan.from||row.year>plan.to||!number(row.value)||!number(row.low)||!number(row.high))deny();
  if(row.value===null&&(row.low!==null||row.high!==null))deny();
  if(row.value!==null&&((row.low!==null&&row.low>row.value)||(row.high!==null&&row.high<row.value)))deny();
 }
 return {sourceId:plan.sourceId,registerSourceId:plan.registerSourceId,jurisdiction:plan.country,indicator:plan.indicator,unit:plan.unit,records,dataState:EVIDENCE_STATE,canPublish:false};
}
async function bounded(response){
 if(!response?.ok||!/^application\/(?:[a-z0-9.+-]*\+)?json(?:\s*;|$)/i.test(response.headers.get("content-type")??""))deny();
 const len=response.headers.get("content-length");
 if(len!==null&&(!/^\d+$/.test(len)||Number(len)>maxBytes))deny();
 const reader=response.body?.getReader();if(!reader)deny();
 let size=0,body="";const decoder=new TextDecoder("utf-8",{fatal:true});
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>maxBytes)deny();body+=decoder.decode(value,{stream:true});}body+=decoder.decode();return JSON.parse(body);}
 finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
}
export function createStatisticalReader({authorize,transport=globalThis.fetch,now=Date.now}={}){
 if(typeof authorize!=="function"||typeof transport!=="function"||typeof now!=="function")deny();
 return Object.freeze({async read({adapterId,iso2,from,to,tenantId}={}){
  if(!id(tenantId))deny();
  const plan=planStatisticalRead({adapterId,iso2,from,to});
  const scope={sourceId:plan.sourceId,tenantId,country:iso2,domain:plan.domain,purpose:"internal-evaluation"};
  const permitBefore=await authorize({...scope});
  const before=now();
  const grant=assertInternalEvaluationPermit({...scope,permit:permitBefore,now:before});
  const response=await transport(plan.url,{method:"GET",redirect:"error",cache:"no-store",credentials:"omit",headers:{accept:"application/json"},signal:AbortSignal.timeout(6000)});
  const raw=await bounded(response),completed=now();
  if(!Number.isSafeInteger(completed)||completed<before||completed>=Date.parse(grant.validUntil))deny();
  const permit=await authorize({...scope});const after=now();
  if(!Number.isSafeInteger(after)||after<completed||after>=Date.parse(grant.validUntil))deny();
  const current=assertInternalEvaluationPermit({...scope,permit,now:after});
  if(Object.keys(grant).some(k=>grant[k]!==current[k]))deny();
  return buildEvaluationEnvelope({plan,normalized:normalizeStatisticalRead(plan,raw),raw,grant:current,capturedAt:after});
 }});
}
