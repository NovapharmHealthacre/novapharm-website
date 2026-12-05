import assert from "node:assert/strict";
import test from "node:test";
import {
  planUnifiedCustomerCommerce,
  UNIFIED_COLLECTIONS,
} from "../src/core/unified-customer-commerce.mjs";

const request = "17cce49f-f6b7-452f-8f69-ed448075add0";
const customer = Object.freeze({
  customerId: "CUS_TEST-0001",
  status: "active",
  channel: "business",
  emailVerified: true,
  businessApproved: true,
  accessScopes: ["customer"],
});
const release = Object.freeze({
  productionAccepted: true,
  quoteRequestsEnabled: true,
  bindingOrdersEnabled: true,
  regulatedSalesApproved: false,
  taxVerified: true,
  fulfilmentVerified: true,
  paymentsVerified: true,
  inventoryReservationVerified: true,
});
function offer(sku, collection = "nutraxin", extra = {}) {
  return {
    sku, collection, customerId: customer.customerId, productClass: "consumer",
    entitled: true, rightsVerified: true, saleStatus: "approved",
    allowedChannels: ["business", "personal"], market: "GB",
    minQuantity: 1, maxQuantity: 10, currency: "GBP",
    unitPriceMinor: 1250, priceApproved: true,
    availableToPromiseVerified: true, availableQuantity: 30,
    fulfilmentVerified: true, ...extra,
  };
}
const input = (overrides = {}) => ({
  customer,
  basket: { idempotencyKey: request, lines: [{ sku: "NUT-UK-VD3-T120", quantity: 2 }] },
  offers: [offer("NUT-UK-VD3-T120")],
  release,
  ...overrides,
});

test("all three collections map into the same customer Products workspace, not independent checkout portals", () => {
  assert.deepEqual(Object.keys(UNIFIED_COLLECTIONS), ["nutraxin", "connective", "esco"]);
  for (const collection of Object.values(UNIFIED_COLLECTIONS)) {
    assert.match(collection.workspaceRoute, /^\/portal\/products\/\?collection=(?:nutraxin|connective|esco)$/u);
  }
});

test("a verified tenant customer can only be planned for server revalidation, never charged", () => {
  const planned = planUnifiedCustomerCommerce(input());
  assert.equal(planned.state, "checkout_review");
  assert.equal(planned.indicativeSubtotalMinor, 2500);
  assert.equal(planned.groups[0].collection, "nutraxin");
  assert.equal(planned.paymentStarted, false);
  assert.equal(planned.bindingOrderCreated, false);
  assert.equal(planned.stockReserved, false);
  assert.equal(planned.invoiceCreated, false);
});

test("the same customer basket groups Nutraxin and ESCO without pretending atomic settlement", () => {
  const plan = planUnifiedCustomerCommerce(input({
    basket: {
      idempotencyKey: request,
      lines: [{ sku: "NUT-UK-VD3-T120", quantity: 2 }, { sku: "ESCO-DRESS-0001", quantity: 1 }],
    },
    offers: [offer("NUT-UK-VD3-T120"), offer("ESCO-DRESS-0001", "esco", { unitPriceMinor: 2000 })],
  }));
  assert.equal(plan.state, "split_review_required");
  assert.deepEqual(plan.groups.map(x => x.collection), ["nutraxin", "esco"]);
  assert.equal(plan.paymentStarted, false);
});

test("the basket's client-side price and permission fields cannot change authoritative pricing", () => {
  const plan = planUnifiedCustomerCommerce(input({
    basket: { idempotencyKey: request, lines: [{
      sku: "NUT-UK-VD3-T120", quantity: 2, unitPriceMinor: 1,
      allowed: true, stockAvailable: 1000000, merchantApproved: true,
    }] },
  }));
  assert.equal(plan.state, "checkout_review");
  assert.equal(plan.indicativeSubtotalMinor, 2500);
});

test("release, price, tax, fulfilment and inventory gates default to non-binding outcomes", () => {
  assert.equal(planUnifiedCustomerCommerce(input({ release: {} })).state, "browse_only");
  assert.equal(planUnifiedCustomerCommerce(input({
    release: { ...release, productionAccepted: false },
  })).state, "browse_only");
  assert.equal(planUnifiedCustomerCommerce(input({
    release: { ...release, paymentsVerified: false, quoteRequestsEnabled: false },
  })).state, "browse_only");
  assert.equal(planUnifiedCustomerCommerce(input({
    offers: [offer("NUT-UK-VD3-T120", "nutraxin", { availableQuantity: 0 })],
  })).state, "request_quote");
  assert.equal(planUnifiedCustomerCommerce(input({
    offers: [offer("NUT-UK-VD3-T120", "nutraxin", { priceApproved: false })],
  })).state, "request_quote");
});

test("unverified email, missing linked customer, disabled account, workforce identity are denied", () => {
  for (const changed of [
    { emailVerified: false }, { customerId: null }, { status: "pending" },
    { accessScopes: ["board"] }, { accessScopes: ["employee"] },
    { accessScopes: ["admin"] }, { accessScopes: [] }, { channel: "unknown" },
  ]) {
    assert.equal(planUnifiedCustomerCommerce(input({
      customer: { ...customer, ...changed },
    })).state, "access_denied");
  }
});

test("cross-tenant offers, unknown SKUs and forged quote lines are not disclosed", () => {
  for (const offers of [
    [], [offer("NUT-UK-VD3-T120", "nutraxin", { customerId: "CUS_OTHER-9999" })],
    [offer("NUT-UK-VD3-T120", "unknown")],
    [offer("NUT-UK-VD3-T120", "nutraxin", { entitled: false })],
    [offer("NUT-UK-VD3-T120", "nutraxin", { rightsVerified: false })],
  ]) {
    const denied = planUnifiedCustomerCommerce(input({ offers }));
    assert.equal(denied.state, "blocked");
    assert.equal(denied.reason, "unavailable_or_unauthorised_product");
  }
});

test("unknown, duplicate, fractional, zero and excessive basket quantities fail", () => {
  for (const lines of [
    [], [{ sku: "NUT-UK-VD3-T120", quantity: 0 }],
    [{ sku: "NUT-UK-VD3-T120", quantity: 1.5 }],
    [{ sku: "NUT-UK-VD3-T120", quantity: 10001 }],
    [{ sku: "../../admin", quantity: 2 }],
    [{ sku: "NUT-UK-VD3-T120", quantity: 2 }, { sku: "NUT-UK-VD3-T120", quantity: 1 }],
  ]) {
    assert.equal(planUnifiedCustomerCommerce(input({
      basket: { idempotencyKey: request, lines },
    })).state, "invalid_basket");
  }
});

test("regulated medicines never become orderable without verified regulated approval and trade qualification", () => {
  const medicinal = offer("MED-UK-000001", "esco", { productClass: "medicine" });
  assert.equal(planUnifiedCustomerCommerce(input({
    basket: { idempotencyKey: request, lines: [{ sku: "MED-UK-000001", quantity: 1 }] },
    offers: [medicinal],
  })).reason, "regulated_authorisation_not_released");
  assert.equal(planUnifiedCustomerCommerce(input({
    customer: { ...customer, channel: "personal", businessApproved: false },
    basket: { idempotencyKey: request, lines: [{ sku: "MED-UK-000001", quantity: 1 }] },
    offers: [medicinal],
    release: { ...release, regulatedSalesApproved: true },
  })).state, "blocked");
});

test("only a valid idempotency key may reach checkout review", () => {
  assert.equal(planUnifiedCustomerCommerce(input({
    basket: { idempotencyKey: "untrusted", lines: [{ sku: "NUT-UK-VD3-T120", quantity: 2 }] },
  })).reason, "idempotency_key_required");
  assert.equal(planUnifiedCustomerCommerce(input({
    release: { ...release, bindingOrdersEnabled: false },
  })).state, "request_quote");
});

 test("three-supplier basket remains one review with separate governed legs and no financial side effects", () => {
 const lines=[{sku:"NUT-UK-VD3-T120",quantity:2},{sku:"NP-CP-5021265243518",quantity:1},{sku:"NP-ESCO-0003",quantity:1}];
 const offers=[offer(lines[0].sku),offer(lines[1].sku,"connective",{unitPriceMinor:1099}),offer(lines[2].sku,"esco",{productClass:"medical-device",unitPriceMinor:71000})];
 const plan=planUnifiedCustomerCommerce(input({basket:{idempotencyKey:request,lines},offers}));
 assert.equal(plan.state,"split_review_required");
 assert.deepEqual(plan.groups.map(g=>g.collection),["nutraxin","connective","esco"]);
 assert.deepEqual(plan.groups.map(g=>g.indicativeSubtotalMinor),[2500,1099,71000]);
 for(const key of ["paymentStarted","stockReserved","bindingOrderCreated","invoiceCreated"])assert.equal(plan[key],false);
 for(const extra of [{entitled:false},{customerId:"CUS_OTHER-9999"},{saleStatus:"held"}]){
  const invalid=offers.map((o,i)=>i===1?{...o,...extra}:o);
  assert.equal(planUnifiedCustomerCommerce(input({basket:{idempotencyKey:request,lines},offers:invalid})).state,"blocked");
 }
 const noAtp=offers.map((o,i)=>i===1?{...o,availableToPromiseVerified:false}:o);
 assert.equal(planUnifiedCustomerCommerce(input({basket:{idempotencyKey:request,lines},offers:noAtp})).state,"request_quote");
 assert.equal(planUnifiedCustomerCommerce(input({customer:{...customer,channel:"personal",businessApproved:false},basket:{idempotencyKey:request,lines},offers})).state,"blocked");
});

test("server-only review evidence binds exact tenant, offer revisions and release revision without financial effects", async () => {
 const {bindUnifiedCommerceReview,revalidateUnifiedCommerceReview}=await import("../src/core/unified-commerce-review-binding.mjs");
 const now=1796200000000;
 const rows=[{sku:"NUT-UK-VD3-T120",quantity:2},{sku:"NP-CP-5021265243518",quantity:1}];
 const offers=[{...offer(rows[0].sku),revision:"nut-1",expiresAt:now+600000},{...offer(rows[1].sku,"connective"),revision:"cp-1",expiresAt:now+120000}];
 const authority=input({basket:{idempotencyKey:request,lines:rows},offers,release:{...release,revision:"release-1"}});
 const reviewed=bindUnifiedCommerceReview(authority,now);
 assert.equal(reviewed.state,"review_bound");
 assert.equal(reviewed.reviewState,"split_review_required");
 assert.equal(reviewed.expiresAt,now+120000);
 assert.match(reviewed.fingerprint,/^[a-f0-9]{64}$/);
 const reorder={...authority,basket:{...authority.basket,lines:[...rows].reverse()},offers:[...offers].reverse()};
 assert.equal(bindUnifiedCommerceReview(reorder,now).fingerprint,reviewed.fingerprint);
 assert.equal(revalidateUnifiedCommerceReview(reviewed,reorder,now+1000).state,"review_revalidated");
 for(const changed of [
  {...authority,release:{...authority.release,revision:"release-2"}},
  {...authority,offers:[offers[0],{...offers[1],revision:"cp-2"}]},
  {...authority,offers:[offers[0],{...offers[1],unitPriceMinor:1300}]},
  {...authority,offers:[offers[0],{...offers[1],fulfilmentVerified:false}]},
  {...authority,basket:{...authority.basket,lines:[rows[0],{...rows[1],quantity:2}]}},
  {...authority,customer:{...customer,customerId:"CUS_OTHER-9999"},offers:offers.map(o=>({...o,customerId:"CUS_OTHER-9999"}))}
 ]) assert.equal(revalidateUnifiedCommerceReview(reviewed,changed,now+1000).state,"blocked");
 assert.equal(revalidateUnifiedCommerceReview(reviewed,authority,now+120000).state,"blocked");
 assert.equal(bindUnifiedCommerceReview({...authority,offers:[offers[0],{...offers[1],revision:null}]},now).state,"blocked");
 assert.equal(bindUnifiedCommerceReview({...authority,release:{}},now).state,"blocked");
 for (const key of ["bindingOrderCreated","paymentStarted","stockReserved","invoiceCreated"]) {
  assert.equal(reviewed[key],false);
  assert.equal(revalidateUnifiedCommerceReview(reviewed,authority,now+1000)[key],false);
 }
});

test("isolated SQLite transaction fixture commits once, rolls back partial stock and audit, and rejects cross-tenant or stale reviews", async () => {
 const {createUnifiedCommerceTransactionFixture}=await import("../src/core/unified-commerce-transaction-fixture.mjs");
 const {bindUnifiedCommerceReview}=await import("../src/core/unified-commerce-review-binding.mjs");
 const now=1796200000000;
 const rows=[{sku:"NUT-UK-VD3-T120",quantity:2},{sku:"NP-CP-5021265243518",quantity:1}];
 const offers=[{...offer(rows[0].sku),revision:"nut-1",expiresAt:now+600000},{...offer(rows[1].sku,"connective"),revision:"cp-1",expiresAt:now+600000}];
 const authority=input({basket:{idempotencyKey:request,lines:rows},offers,release:{...release,revision:"release-1"}});
 const review=bindUnifiedCommerceReview(authority,now);
 const fixture=createUnifiedCommerceTransactionFixture();
 try {
  fixture.seedInventory(rows[0].sku,4);
  const initial=fixture.snapshot();
  assert.equal(fixture.submit(review,authority,now).reason,"fixture_inventory_unavailable");
  assert.deepEqual(fixture.snapshot(),initial);
  fixture.seedInventory(rows[1].sku,2);
  const seeded=fixture.snapshot();
  assert.equal(fixture.submit(review,authority,now,{injectFailure:true}).reason,"fixture_transaction_rolled_back");
  assert.deepEqual(fixture.snapshot(),seeded);
  const committed=fixture.submit(review,authority,now);
  assert.equal(committed.state,"synthetic_intent_committed");
  assert.equal(committed.replayed,false);
  assert.deepEqual(fixture.submit(review,authority,now+1),{...committed,replayed:true});
  const snapshot=fixture.snapshot();
  assert.deepEqual(snapshot.inventory,[{sku:rows[1].sku,available:1},{sku:rows[0].sku,available:2}]);
  assert.equal(snapshot.intents,1);
  assert.equal(snapshot.audit,1);
  const changed={...authority,basket:{...authority.basket,lines:[{...rows[0],quantity:1},rows[1]]}};
  assert.equal(fixture.submit(bindUnifiedCommerceReview(changed,now),changed,now).reason,"idempotency_conflict");
  assert.equal(fixture.submit(review,authority,now+300000).reason,"review_expired_or_missing");
  const other={...authority,customer:{...customer,customerId:"CUS_TEST-9999"},offers:offers.map(o=>({...o,customerId:"CUS_TEST-9999"}))};
  assert.equal(fixture.submit(review,other,now).state,"blocked");
  assert.deepEqual(fixture.snapshot(),snapshot);
  for(const key of ["bindingOrderCreated","paymentStarted","stockReserved","invoiceCreated"])assert.equal(committed[key],false);
 } finally {fixture.close();}
});

test("persistent non-binding review and intent survive database reopen with original expiry and atomic audit", async () => {
 const {DatabaseSync}=await import("node:sqlite");
 const {mkdtempSync,rmSync,readFileSync}=await import("node:fs");
 const {tmpdir}=await import("node:os");
 const {join}=await import("node:path");
 const {createUnifiedCommerceReviewLedger}=await import("../src/core/unified-commerce-review-ledger.mjs");
 const directory=mkdtempSync(join(tmpdir(),"nova-review-ledger-"));
 let db, now=1796200000000, failAudit=false;
 const start=()=>{
  db=new DatabaseSync(join(directory,"review.sqlite"));
  db.exec("PRAGMA foreign_keys=ON");
  db.exec(readFileSync(new URL("../database/candidates/unified-commerce-review-ledger.sqlite.sql",import.meta.url),"utf8"));
  return createUnifiedCommerceReviewLedger({clock:()=>now,transaction:async work=>{
   db.exec("BEGIN IMMEDIATE");
   try {
    const value=await work({one:async(sql,params)=>db.prepare(sql).get(...params),run:async(sql,params)=>{
     if(failAudit&&sql.startsWith("INSERT INTO commerce_review_intent_audit_candidates"))throw Error("fixture failure");
     return db.prepare(sql).run(...params);
    }});
    db.exec("COMMIT");return value;
   } catch(e){db.exec("ROLLBACK");throw e;}
  }});
 };
 const authority=input({offers:[{...offer("NUT-UK-VD3-T120"),revision:"nut-1",expiresAt:now+600000}],release:{...release,revision:"release-1"}});
 try {
  let ledger=start();
  assert.equal((await ledger.recordIntent(authority)).state,"blocked");
  const review=await ledger.saveReview(authority);
  assert.equal(review.state,"review_persisted");
  assert.equal(review.expiresAt,now+300000);
  now+=500;
  assert.equal((await ledger.saveReview(authority)).expiresAt,review.expiresAt);
  failAudit=true;
  assert.equal((await ledger.recordIntent(authority)).reason,"intent_persistence_unconfirmed");
  assert.equal(db.prepare("SELECT intent_id FROM commerce_review_intent_candidates").get().intent_id,null);
  failAudit=false;
  const committed=await ledger.recordIntent(authority);
  assert.equal(committed.state,"non_binding_intent_recorded");
  assert.equal(committed.replayed,false);
  db.close();db=null;
  ledger=start();
  assert.deepEqual(await ledger.recordIntent(authority),{...committed,replayed:true});
  assert.equal(Number(db.prepare("SELECT count(*) AS n FROM commerce_review_intent_audit_candidates").get().n),1);
  const changed={...authority,offers:[{...authority.offers[0],unitPriceMinor:2000}]};
  assert.equal((await ledger.recordIntent(changed)).state,"blocked");
  const other={...authority,customer:{...customer,customerId:"CUS_TEST-9999"},offers:authority.offers.map(o=>({...o,customerId:"CUS_TEST-9999"}))};
  assert.equal((await ledger.recordIntent(other)).state,"blocked");
  now=review.expiresAt;
  assert.equal((await ledger.recordIntent(authority)).state,"blocked");
  for(const key of ["bindingOrderCreated","paymentStarted","stockReserved","invoiceCreated"])assert.equal(committed[key],false);
 } finally {db?.close();rmSync(directory,{recursive:true,force:true});}
});




test("coercible non-string request keys never reach review binding", async () => {
 const {bindUnifiedCommerceReview}=await import("../src/core/unified-commerce-review-binding.mjs");
 const now=1796200000000;
 const lines=[{sku:"NUT-UK-VD3-T120",quantity:2}];
 const offers=[{...offer(lines[0].sku),revision:"nut-1",expiresAt:now+600000}];
 for(const idempotencyKey of [[request],{toString:()=>request},null,42]) {
  const authority=input({basket:{idempotencyKey,lines},offers,release:{...release,revision:"release-1"}});
  assert.equal(planUnifiedCustomerCommerce(authority).reason,"idempotency_key_required");
  const bound=bindUnifiedCommerceReview(authority,now);
  assert.equal(bound.state,"blocked");
  assert.equal(bound.bindingOrderCreated,false);
 }
});
