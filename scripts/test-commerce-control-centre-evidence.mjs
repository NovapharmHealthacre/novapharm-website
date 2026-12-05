import assert from 'node:assert/strict';
import {buildCommerceControlCentre} from '../src/core/commerce-control-centre-evidence.mjs';
function testCommerceControlCentre(build,assert) {
 const now="2026-12-03T06:00:00Z",stamp="2026-12-03T05:55:00Z";
 const base=()=>({catalogue:{observedAt:stamp,complete:true,totals:{nutraxin:19,connective:395,esco:373}},offers:{observedAt:stamp,complete:true,configured:{nutraxin:19,connective:86,esco:2},connectiveEarliestExpiry:"2026-12-06T10:45:56Z"},payments:{observedAt:stamp,complete:true,currency:"GBP",successfulCount:2,successfulMinor:10170,matchedCount:2,matchedMinor:10170},fulfilment:{observedAt:stamp,complete:true,paidCount:2,reservedCount:0,shipmentMatchedCount:0,notificationSentCount:2}});
 const tests=[
 ["coverage and financial parity without false fulfilment",()=>{const r=build(base(),now);assert(r.coverage.total===787&&r.coverage.configured===107&&r.coverage.remaining===680);assert(r.financialReconciled===true&&r.fulfilmentAligned===false&&r.productionAuthorized===false);}],
 ["complete synthetic evidence never authorizes production",()=>{const b=base();b.fulfilment.reservedCount=2;b.fulfilment.shipmentMatchedCount=2;const r=build(b,now);assert(r.completeEvidence&&r.productionAuthorized===false);}],
 ["missing source is not zero",()=>{const b=base();delete b.offers;const r=build(b,now);assert(r.coverage===null&&r.sources.offers.status==="invalid_or_missing");}],
 ["partial payment source cannot reconcile",()=>{const b=base();b.payments.complete=false;const r=build(b,now);assert(r.financialReconciled===null&&r.sources.payments.data===null);}],
 ["stale and future evidence rejected",()=>{const b=base();b.catalogue.observedAt="2026-12-03T04:00:00Z";b.offers.observedAt="2026-12-03T06:01:00Z";const r=build(b,now);assert(r.sources.catalogue.status==="stale"&&r.sources.offers.status==="future"&&r.coverage===null);}],
 ["expiry is not an active offer guarantee",()=>{const b=base();b.offers.connectiveEarliestExpiry=now;assert(build(b,now).issues.includes("offers:connective_expired"));}],
 ["expiry warning survives unavailable catalogue",()=>{const b=base();delete b.catalogue;b.offers.connectiveEarliestExpiry=now;const r=build(b,now);assert(r.coverage===null&&r.issues.includes("offers:connective_expired"));}],
 ["invalid calendar timestamp is not normalized into valid evidence",()=>{const b=base();b.catalogue.observedAt="2026-11-31T05:55:00Z";b.offers.connectiveEarliestExpiry="2026-12-32T10:45:56Z";const r=build(b,now);assert(r.sources.catalogue.status==="invalid_or_missing"&&r.sources.offers.status==="invalid_or_missing");}],
 ["leap-day and millisecond timestamp accepted only when valid",()=>{const b=base();b.catalogue.observedAt="2028-02-29T05:55:00.000Z";const r=build(b,"2028-02-29T06:00:00Z");assert(r.sources.catalogue.status==="fresh");b.catalogue.observedAt="2027-02-29T05:55:00Z";assert(build(b,"2027-03-01T06:00:00Z").sources.catalogue.status==="invalid_or_missing");}],
 ["excess configured counts rejected",()=>{const b=base();b.offers.configured.connective=396;assert(build(b,now).coverage===null);}],
 ["currency and negative values denied",()=>{const b=base();b.payments.currency="USD";b.fulfilment.paidCount=-1;const r=build(b,now);assert(r.financialReconciled===null&&r.fulfilmentAligned===null);}],
 ["unexpected PII field fails without echo",()=>{const b=base();b.payments.email="private@example.invalid";const r=build(b,now);assert(r.sources.payments.status==="invalid_or_missing"&&!JSON.stringify(r).includes("private@example.invalid"));}],
 ["unmatched amount fails reconciliation",()=>{const b=base();b.payments.matchedMinor=10169;assert(build(b,now).financialReconciled===false);}],
 ["impossible fulfilment counts denied",()=>{const b=base();b.fulfilment.shipmentMatchedCount=3;assert(build(b,now).fulfilmentAligned===null);}],
 ["zero requires complete evidence",()=>{const b=base();b.payments.successfulCount=0;b.payments.successfulMinor=0;b.payments.matchedCount=0;b.payments.matchedMinor=0;b.fulfilment.paidCount=0;b.fulfilment.notificationSentCount=0;const r=build(b,now);assert(r.financialReconciled===true&&r.fulfilmentAligned===true);}]
 ];
 for(const [name,fn] of tests){try{fn()}catch(e){throw new Error(name+": "+e.message)}}
 return tests.length;
}
console.log('Synthetic controls passed:',testCommerceControlCentre(buildCommerceControlCentre,assert.ok));
