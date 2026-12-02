import register from "../../docs/intelligence/global-data-masterplan-20261202.json" with {type:"json"};

// Offline qualification only. No transport, credential access, rights grant or publication.
// IDs are source-native, independently reconciled inputs, not guessed ISO/M49 mappings.
const id=v=>Number.isInteger(v)&&v>=0&&v<=2147483647;
const positive=v=>id(v)&&v>0;
const year=v=>Number.isInteger(v)&&v>=1950&&v<=2100;
const text=v=>typeof v==="string"&&v.length>0&&v.length<=160&&!/[\p{Cc}\p{Cf}\p{Cs}]/u.test(v);
const fail=()=>{throw new Error("UN population qualification rejected");};
export function planUNPopulationQualification(input={}){
 const {iso2,indicatorId,locationId,sourceId,revision,variantId,sexId,categoryId,ageId,ageStart,ageEnd,estimateTypeId,estimateMethodId,unit,unitScaling,from,to}=input;
 const m=register.markets.find(x=>x.iso2===iso2);
 if(!m||!year(from)||!year(to)||to<from||to-from>9||
 ![indicatorId,locationId,sourceId,revision].every(positive)||
 ![variantId,sexId,categoryId,ageId,ageStart,ageEnd,estimateTypeId,estimateMethodId].every(id)||
 ageEnd<ageStart||!text(unit)||typeof unitScaling!=="number"||!Number.isFinite(unitScaling)||unitScaling<=0)fail();
 const url=new URL("https://population.un.org/dataportalapi/api/v1/data/indicators/"+indicatorId+"/locations/"+locationId);
 for(const [k,v] of Object.entries({startYear:from,endYear:to,startAge:ageStart,endAge:ageEnd,variants:variantId,sexes:sexId,categories:categoryId,pageNumber:1,pageSize:10,pagingInHeader:true,format:"json"}))url.searchParams.set(k,String(v));
 return Object.freeze({registerSourceId:"S123",iso2,iso3:m.iso3,indicatorId,locationId,sourceId,revision,variantId,sexId,categoryId,ageId,ageStart,ageEnd,estimateTypeId,estimateMethodId,unit,unitScaling,from,to,url:url.href,requiresBearer:true,providerRateLimit:"5 requests per 10 seconds per IP",networkEnabled:false,canPublish:false});
}
export function qualifyUNPopulationFixture(input,rows){
 const plan=planUNPopulationQualification(input);
 // Swagger advertises array DTO. Other response wrappers/paging require real acceptance.
 if(!Array.isArray(rows)||rows.length===0||rows.length>10)fail();
 const keys=["locationId","indicatorId","sourceId","revision","variantId","sexId","categoryId","ageId","ageStart","ageEnd","estimateTypeId","estimateMethodId"];
 const seen=new Set();
 const records=rows.map(r=>{
  if(!r||r.iso2!==plan.iso2||r.iso3!==plan.iso3||keys.some(k=>r[k]!==plan[k])||
   typeof r.timeLabel!=="string"||!/^\d{4}$/.test(r.timeLabel)||!id(r.timeId)||
   typeof r.value!=="number"||!Number.isFinite(r.value)||r.value<0)fail();
  const y=Number(r.timeLabel);
  if(y<plan.from||y>plan.to||seen.has(y))fail();
  seen.add(y);
  return Object.freeze({year:y,timeId:r.timeId,sourceValue:r.value,sourceUnit:plan.unit,unitScaling:plan.unitScaling,estimateTypeId:plan.estimateTypeId,estimateMethodId:plan.estimateMethodId,variantId:plan.variantId});
 });
 // No unit conversion, no estimate/projection relabeling, no implied completeness.
 return Object.freeze({registerSourceId:"S123",dataState:"offline-fixture-only",canPublish:false,networkEnabled:false,records:Object.freeze(records)});
}
