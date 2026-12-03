import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

// Aggregate inputs only. No payment identifiers, visitors, products, URLs,
// cookies, customer or health-related data; no event collection or network I/O.
const exact=(x,keys)=>{
 assert(x!==null&&typeof x==="object"&&!Array.isArray(x),"Expected aggregate object");
 assert.deepEqual(Object.keys(x).sort(),[...keys].sort(),"Unexpected or missing aggregate field");
};
const int=x=>{assert(Number.isSafeInteger(x)&&x>=0,"Invalid nonnegative integer");return x;};
const day=x=>{assert(typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x),"Invalid date");
 const d=new Date(x+"T00:00:00Z");assert(Number.isFinite(+d)&&d.toISOString().slice(0,10)===x,"Invalid calendar date");return x;};
function reportMetrics(x,keys){
 exact(x,["state",...keys]);assert(["reported","no_rows","unavailable"].includes(x.state),"Invalid reporting state");
 for(const k of keys){if(x.state==="reported")int(x[k]);else assert.equal(x[k],null,"Missing reports must stay null");}
 return {...x};
}
export function reconcile(x){
 exact(x,["schema","period","searchConsole","analytics","stripe"]);
 assert.equal(x.schema,"novapharm.project-912.aggregate.v1");
 exact(x.period,["start","end","market"]);
 const start=day(x.period.start),end=day(x.period.end);assert(start<=end,"Invalid period");assert.equal(x.period.market,"UK");
 const search=reportMetrics(x.searchConsole,["impressions","clicks"]);
 if(search.state==="reported")assert(search.clicks<=search.impressions,"Search clicks exceed impressions");
 const analytics=reportMetrics(x.analytics,["consentedSessions","organicSearchSessions"]);
 if(analytics.state==="reported")assert(analytics.organicSearchSessions<=analytics.consentedSessions,"Organic sessions exceed all sessions");
 // Stripe totals must already be privately reconciled, not raw checkout exports.
 const stripe=reportMetrics(x.stripe,["paidOrders","paidGrossPence","refundedPence","netPaidUnits"]);
 if(stripe.state==="reported"){assert(stripe.refundedPence<=stripe.paidGrossPence,"Refund amount exceeds paid amount for cohort");}
 return {schema:"novapharm.project-912.aggregate-report.v1",period:{start,end,market:"UK"},searchConsole:search,analytics,stripe,
  netGrossAfterRefundsPence:stripe.state==="reported"?stripe.paidGrossPence-stripe.refundedPence:null,
  deterministicPurchaseAttribution:null,conversionRate:null,
  limitation:"Independent aggregate sources; no person-level joins or inferred sales attribution.",
  productionWrites:false,externalTransmission:false};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 try{assert.equal(process.argv.length,3,"Usage: node scripts/project-912-aggregate-acquisition.mjs PRIVATE_AGGREGATE_JSON");console.log(JSON.stringify(reconcile(JSON.parse(readFileSync(process.argv[2],"utf8"))),null,2));}
 catch{console.error("BLOCKED: invalid or non-aggregate input; no report emitted");process.exitCode=1;}
}
