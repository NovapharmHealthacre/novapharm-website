import test from "node:test";
import assert from "node:assert/strict";
import { reconcile } from "./project-912-aggregate-acquisition.mjs";
const fixture=()=>({schema:"novapharm.project-912.aggregate.v1",period:{start:"2026-12-01",end:"2026-12-03",market:"UK"},searchConsole:{state:"reported",impressions:7,clicks:1},analytics:{state:"no_rows",consentedSessions:null,organicSearchSessions:null},stripe:{state:"reported",paidOrders:2,paidGrossPence:10000,refundedPence:1000,netPaidUnits:4}});
test("separate sources and preserve missing analytics",()=>{const r=reconcile(fixture());assert.equal(r.analytics.consentedSessions,null);assert.equal(r.netGrossAfterRefundsPence,9000);assert.equal(r.deterministicPurchaseAttribution,null);assert.equal(r.conversionRate,null);assert.equal(r.externalTransmission,false);assert.equal(r.productionWrites,false);});
for(const [name,change] of Object.entries({
 "raw order identifier":x=>x.stripe.orderId="synthetic",
 "user or health selection":x=>x.analytics.product="synthetic",
 "invented zero for missing rows":x=>x.analytics.consentedSessions=0,
 "negative sales":x=>x.stripe.paidOrders=-1,
 "invalid period":x=>x.period.start="2026-02-30",
 "invalid market":x=>x.period.market="US",
 "excess refunds":x=>x.stripe.refundedPence=11000,
 "clicks exceed impressions":x=>x.searchConsole.clicks=8,
 "unavailable stripe with fabricated totals":x=>x.stripe.state="unavailable"
})){test("rejects "+name,()=>{const x=fixture();change(x);assert.throws(()=>reconcile(x));});}
