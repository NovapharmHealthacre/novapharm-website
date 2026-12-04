import assert from "node:assert/strict";
import test from "node:test";
import { createCommerceEvidenceReader } from "../src/core/commerce-control-centre-provider.mjs";
import { readBoardCommerceEvidence } from "../src/core/commerce-control-centre-board.mjs";
const now="2026-12-03T10:00:00Z";
const board={accessType:"board",accessScopes:["board"],userId:"fixture-board"};
const id="NUT-00000000-0000-4000-8000-000000000001";
const base=()=>({
  readCatalogue:async()=>({observedAt:now,complete:true,totals:{nutraxin:19,connective:395,esco:373}}),
  readOffers:async()=>({observedAt:now,complete:true,configured:{nutraxin:19,connective:86,esco:2},connectiveEarliestExpiry:"2026-12-06T10:45:56Z"}),
  readPaymentSnapshot:async()=>({observedAt:now,intentsComplete:true,sessionsComplete:true,ordersComplete:true,intents:[{id:"pi_fixture",status:"succeeded",currency:"gbp",amountReceivedMinor:1848}],sessions:[{id:"cs_fixture",intentId:"pi_fixture",paymentStatus:"paid",currency:"gbp",totalMinor:1848,shippingMinor:449,orderId:id,metadataOrderId:id}],orders:[{orderId:id,sessionId:"cs_fixture",status:"PAID",currency:"GBP",totalMinor:1848,shippingMinor:449}]}),
  readFulfilment:async()=>({observedAt:now,complete:true,paidCount:1,reservedCount:0,shipmentMatchedCount:0,notificationSentCount:1})
});
const run=(readers,context=board)=>readBoardCommerceEvidence("executive.command-centre",context,createCommerceEvidenceReader(readers),now);
test("composes independent authorities and reports genuine outstanding fulfilment",async()=>{
  const result=await run(base());assert.deepEqual(result.coverage,{total:787,configured:107,remaining:680});
  assert.equal(result.financialReconciled,true);assert.equal(result.fulfilmentAligned,false);
  assert.equal(result.productionAuthorized,false);assert.ok(!JSON.stringify(result).includes(id));
});
test("provider exception isolated and redacted",async()=>{
  const r=await run({...base(),readOffers:async()=>{throw Error("secret fixture");}});
  assert.equal(r.coverage,null);assert.equal(r.financialReconciled,true);
  assert.equal(r.sources.offers.status,"invalid_or_missing");assert.ok(!JSON.stringify(r).includes("secret fixture"));
});
test("incomplete payment pagination never becomes a zero balance",async()=>{
  const b=base();const p=await b.readPaymentSnapshot();p.sessionsComplete=false;
  const r=await run({...b,readPaymentSnapshot:async()=>p});
  assert.equal(r.sources.payments.status,"partial");assert.equal(r.financialReconciled,null);
});
test("stale source remains unavailable",async()=>{
  const b=base();const p=await b.readCatalogue();p.observedAt="2026-12-03T08:00:00Z";
  const r=await run({...b,readCatalogue:async()=>p});assert.equal(r.sources.catalogue.status,"stale");assert.equal(r.coverage,null);
});
test("missing adapters do not produce positive results",async()=>{
  const r=await run({});assert.equal(r.completeEvidence,false);assert.equal(r.coverage,null);assert.equal(r.financialReconciled,null);
});
test("unauthorized context rejected before all source access",async()=>{
  let reads=0;const readers=Object.fromEntries(Object.keys(base()).map(k=>[k,async()=>{reads++;}]));
  await assert.rejects(run(readers,{accessType:"employee",accessScopes:["employee"],userId:"fixture"}),{statusCode:403});assert.equal(reads,0);
});
test("invalid paid order link does not reconcile",async()=>{
  const b=base();const p=await b.readPaymentSnapshot();p.sessions[0].metadataOrderId="wrong";
  const r=await run({...b,readPaymentSnapshot:async()=>p});assert.notEqual(r.financialReconciled,true);
});
test("untrusted arbitrary fields never appear in board projection",async()=>{
  const b=base();const p=await b.readCatalogue();p.privateField="redact-me";
  const r=await run({...b,readCatalogue:async()=>p});assert.equal(r.sources.catalogue.status,"invalid_or_missing");assert.ok(!JSON.stringify(r).includes("redact-me"));
});

test("mismatched persisted session is not reconciled in Board projection",async()=>{
  const b=base();const p=await b.readPaymentSnapshot();p.orders[0].sessionId="cs_wrong";
  const r=await run({...b,readPaymentSnapshot:async()=>p});assert.notEqual(r.financialReconciled,true);
});

test("overdue authority aborts without hiding independent evidence", async () => {
  let signal;
  const readers = {
    ...base(),
    readOffers: (options) => {
      signal = options?.signal;
      return new Promise(() => {});
    }
  };
  let watchdog;
  try {
    const outcome = readBoardCommerceEvidence(
      "executive.command-centre", board,
      createCommerceEvidenceReader(readers, { readerTimeoutMs: 20 }), now
    );
    const result = await Promise.race([outcome, new Promise((_, reject) => {
      watchdog = setTimeout(() => reject(new Error("Board evidence hung")), 1000);
    })]);
    assert.equal(signal?.aborted, true);
    assert.equal(result.sources.offers.status, "invalid_or_missing");
    assert.equal(result.sources.catalogue.status, "fresh");
    assert.equal(result.financialReconciled, true);
    assert.equal(result.coverage, null);
    assert.equal(result.completeEvidence, false);
    assert.equal(result.productionAuthorized, false);
  } finally {
    clearTimeout(watchdog);
  }
});
test("reader deadline accepts only bounded server configuration", () => {
  for (const readerTimeoutMs of [0, -1, 1.2, 30001, NaN, Infinity, "20"]) {
    assert.throws(() => createCommerceEvidenceReader({}, { readerTimeoutMs }), RangeError);
  }
});
