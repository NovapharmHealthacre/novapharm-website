// Pure aggregate evidence projection. No network, credentials, customer data, or write paths.
// Source adapters must independently establish completeness, provenance and access scope.
export function buildCommerceControlCentre(input, now, maxAgeMs=3600000) {
  const exact=(v,keys)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
  const count=v=>Number.isSafeInteger(v)&&v>=0;
  const instant=v=>{
    if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(v)||!Number.isFinite(Date.parse(v)))return false;
    const canonical=v.length===20?v.slice(0,-1)+".000Z":v;
    return new Date(v).toISOString()===canonical;
  };
  if(!instant(now)||!count(maxAgeMs)||maxAgeMs===0||maxAgeMs>86400000)throw new Error("invalid evidence clock");
  const clock=Date.parse(now);
  const brands=["nutraxin","connective","esco"];
  const counts=v=>exact(v,brands)&&brands.every(k=>count(v[k]));
  const sources={};
  const assess=(name,keys,validate,project)=>{
    const value=input?.[name];
    if(!exact(value,["observedAt","complete",...keys])||!instant(value.observedAt)||typeof value.complete!=="boolean"||!validate(value)){
      sources[name]={status:"invalid_or_missing",observedAt:null,data:null};return;
    }
    const age=clock-Date.parse(value.observedAt);
    const status=age<0?"future":!value.complete?"partial":age>maxAgeMs?"stale":"fresh";
    sources[name]={status,observedAt:value.observedAt,data:status==="fresh"?project(value):null};
  };
  assess("catalogue",["totals"],v=>counts(v.totals),v=>({totals:Object.fromEntries(brands.map(k=>[k,v.totals[k]]))}));
  assess("offers",["configured","connectiveEarliestExpiry"],v=>counts(v.configured)&&(v.configured.connective===0?v.connectiveEarliestExpiry===null:instant(v.connectiveEarliestExpiry)),v=>({configured:Object.fromEntries(brands.map(k=>[k,v.configured[k]])),connectiveEarliestExpiry:v.connectiveEarliestExpiry}));
  assess("payments",["currency","successfulCount","successfulMinor","matchedCount","matchedMinor"],v=>v.currency==="GBP"&&[v.successfulCount,v.successfulMinor,v.matchedCount,v.matchedMinor].every(count)&&v.matchedCount<=v.successfulCount&&v.matchedMinor<=v.successfulMinor&&(v.successfulCount!==0||v.successfulMinor===0)&&(v.matchedCount!==0||v.matchedMinor===0),v=>({currency:"GBP",successfulCount:v.successfulCount,successfulMinor:v.successfulMinor,matchedCount:v.matchedCount,matchedMinor:v.matchedMinor}));
  assess("fulfilment",["paidCount","reservedCount","shipmentMatchedCount","notificationSentCount"],v=>[v.paidCount,v.reservedCount,v.shipmentMatchedCount,v.notificationSentCount].every(count)&&[v.reservedCount,v.shipmentMatchedCount,v.notificationSentCount].every(x=>x<=v.paidCount),v=>({paidCount:v.paidCount,reservedCount:v.reservedCount,shipmentMatchedCount:v.shipmentMatchedCount,notificationSentCount:v.notificationSentCount}));
  const issues=[];
  for(const [name,source] of Object.entries(sources))if(source.status!=="fresh")issues.push(name+":"+source.status);
  const cat=sources.catalogue.data,off=sources.offers.data,pay=sources.payments.data,ful=sources.fulfilment.data;
  let coverage=null,financialReconciled=null,fulfilmentAligned=null;
  if(cat&&off){
    if(brands.some(k=>off.configured[k]>cat.totals[k]))issues.push("catalogue:configured_exceeds_total");
    else {
      const total=brands.reduce((s,k)=>s+cat.totals[k],0),configured=brands.reduce((s,k)=>s+off.configured[k],0);
      if(Number.isSafeInteger(total)&&Number.isSafeInteger(configured))coverage={total,configured,remaining:total-configured};
      else issues.push("catalogue:unsafe_sum");
    }
  }
  // Offer expiry is independently observable even when the catalogue is missing.
  if(off&&off.connectiveEarliestExpiry!==null&&Date.parse(off.connectiveEarliestExpiry)<=clock)issues.push("offers:connective_expired");
  if(pay){
    financialReconciled=pay.successfulCount===pay.matchedCount&&pay.successfulMinor===pay.matchedMinor;
    if(!financialReconciled)issues.push("payments:unmatched");
  }
  if(pay&&ful){
    fulfilmentAligned=pay.successfulCount===ful.paidCount&&ful.reservedCount===ful.paidCount&&ful.shipmentMatchedCount===ful.paidCount&&ful.notificationSentCount===ful.paidCount;
    if(!fulfilmentAligned)issues.push("fulfilment:incomplete_or_unmatched");
  }
  return {schema:"novapharm.commerce-control-centre.v1",asOf:now,sources,coverage,financialReconciled,fulfilmentAligned,issues,completeEvidence:issues.length===0,productionAuthorized:false};
}
