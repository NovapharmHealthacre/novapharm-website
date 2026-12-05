import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { reviewWmsOperationalExceptionWorklist } from "../src/core/wms-operational-exception-worklist.mjs";

const section=(title,rows)=>({title,rows});
const sample=(sections,extra={})=>({
  module:{code:"employee.warehouse"},readOnly:true,actions:[],sections,...extra
});

test("eight observed sources become a traceable but non-executing review worklist",()=>{
  const out=reviewWmsOperationalExceptionWorklist(sample([
    section("Warehouse exception review",[
      {reason:"EXPIRED_BATCH",batchNumber:"BATCH-001"},
      {reason:"EXPIRY_WITHIN_90_DAYS",batchNumber:"BATCH-002"},
    ]),
    section("Receiving and purchasing evidence",[
      {po_number:"PO-001",receipt_number:"GR-001",received_quantity:20,rejected_quantity:2},
    ]),
    section("Quality and recall observations",[
      {complaint_number:"QC-001",severity:"high",status:"open"},
    ]),
    section("Return isolation review",[
      {return_number:"RMA-001",quality_hold:1},
    ]),
    section("Shipment and carrier observations",[
      {shipment_number:"SHIP-001",shipment_status:"delivered",delivered_at:null,tracking_reference:null},
    ]),
    section("Integration delivery exceptions",[
      {destination_system:"POLAR-SPEED",event_type:"inventory",status:"blocked"},
    ]),
    section("Commercial fulfilment queue",[
      {order_number:"ORDER-001",status:"on_hold"},
    ]),
    {...section("Paid retail picking queue",[]),observationState:"observed"},
  ]));
  assert.equal(out.status,"bounded_application_observations");
  assert.equal(out.observedSignals,9);
  assert.equal(out.rows.length,9);
  assert.equal(out.missingSources.length,0);
  assert.equal(out.rows[0].priority,"high");
  for(const row of out.rows){
    assert.equal(row.evidenceState,"application_record_not_3pl_reconciled");
    assert.ok(row.observationKey.includes(":"));
    assert.ok(row.reviewOwner.length>0);
    assert.ok(["high","standard"].includes(row.priority));
    assert.ok(Object.isFrozen(row));
  }
  for(const field of ["networkCoverageVerified","warehouseCommandIssued",
    "qualityDispositionIssued","shipmentAuthorised","saleAuthorised","externalIncidentCreated"])
    assert.equal(out[field],false,field);
  assert.equal(out.sampleLimited,true);
});

test("unavailable feeds and no recorded flags are unknown, not cleared",()=>{
  const out=reviewWmsOperationalExceptionWorklist(sample([
    section("Warehouse exception review",[])
  ]));
  assert.equal(out.status,"bounded_application_observations");
  assert.equal(out.rows.length,0);
  assert.equal(out.missingSources.length,7);
  assert.equal(out.networkCoverageVerified,false);
  assert.ok(out.reasons.some(x=>x.includes("zero_recorded_signals")));
});

test("non-warehouse view, mutable actions, and bad section input are denied",()=>{
  const invalid=[
    null,
    {},
    sample([], {module:{code:"customer.dashboard"}}),
    sample([], {readOnly:false}),
    sample([], {actions:[{code:"dispatch"}]}),
    sample(null),
  ];
  for(const input of invalid){
    const result=reviewWmsOperationalExceptionWorklist(input);
    assert.equal(result.status,"blocked");
    assert.equal(result.observedSignals,null);
    assert.equal(result.warehouseCommandIssued,false);
  }
});

test("resolved quality cases and non-held returns do not create false work items",()=>{
  const out=reviewWmsOperationalExceptionWorklist(sample([
    section("Quality and recall observations",[{complaint_number:"QC-001",status:"closed"}]),
    section("Return isolation review",[{return_number:"RMA-002",quality_hold:0}]),
    section("Shipment and carrier observations",[{shipment_number:"SHP-002",shipment_status:"pending"}]),
    section("Integration delivery exceptions",[{destination_system:"OTHER",status:"delivered"}]),
  ]));
  assert.equal(out.rows.length,0);
  assert.equal(out.networkCoverageVerified,false);
});

test("bounded samples and masked malformed references do not expand claims",()=>{
  const rows=Array.from({length:140},(_,i)=>({
    complaint_number:i===0?"owner@email.example":`QC-${i+1000}`,status:"open"
  }));
  const out=reviewWmsOperationalExceptionWorklist(sample([
    section("Quality and recall observations",rows),
  ]));
  assert.equal(out.rows.length,120);
  assert.equal(out.worklistTruncated,true);
  assert.equal(out.observedSignals,120);
  assert.equal(out.rows.some(x=>x.reference==="owner@email.example"),false);
  assert.ok(out.rows.some(x=>x.reference==="Not recorded"));
});

test("WMS overlay displays the worklist after five-layer and batch review",()=>{
  const overlay=readFileSync("src/core/enterprise-module-overlays.mjs","utf8");
  assert.match(overlay,/reviewWmsOperationalExceptionWorklist/);
  assert.match(overlay,/NovaPharm Distribution exception worklist/);
  assert.match(overlay,/employee-authorised application evidence only/);
  assert.match(overlay,/zero flags are unknown/);
  assert.doesNotMatch(overlay,/warehouseCommandIssued\s*=\s*true/);
});


test("private payment projection joins triage before review; no allocation or dispatch is authorised",async()=>{
  const {appendRetailFulfilmentSnapshot}=await import("../src/core/retail-fulfilment-read-model.mjs");
  const id="NUT-aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
  const record={pk:{S:"FULFILMENT#RETAIL"},sk:{S:"ORDER#"+id},orderId:{S:id},paymentStatus:{S:"PAID"},status:{S:"RECONCILIATION_REQUIRED"},stockAllocated:{BOOL:false},dispatchAuthorised:{BOOL:false},email:{S:"private@example.invalid"}};
  const initial=sample([], {notices:[]});
  const ctx={userId:"fixture-employee",accessScopes:["employee"]};
  const dependencies={enabled:true,queryItemPage:async()=>({Items:[record],LastEvaluatedKey:{pk:{S:"FULFILMENT#RETAIL"}}})};
  const enriched=await appendRetailFulfilmentSnapshot(initial,ctx,dependencies);
  const result=reviewWmsOperationalExceptionWorklist(enriched);
  assert.equal(result.rows.length,1);
  assert.equal(result.rows[0].reference,id);
  assert.equal(result.rows[0].domain,"Retail payment");
  assert.equal(result.rows[0].priority,"high");
  assert.equal(result.worklistTruncated,true);
  assert.equal(result.shipmentAuthorised,false);
  assert.equal(result.warehouseCommandIssued,false);
  assert.doesNotMatch(JSON.stringify(result),/private@example/);
  const unavailable=reviewWmsOperationalExceptionWorklist(await appendRetailFulfilmentSnapshot(initial,ctx,{enabled:false}));
  assert.ok(unavailable.missingSources.includes("Paid retail picking queue"));
  assert.equal(unavailable.rows.length,0);
  assert.equal(unavailable.networkCoverageVerified,false);
  await assert.rejects(appendRetailFulfilmentSnapshot(initial,{userId:"fixture-customer",accessScopes:["customer"]},dependencies),/scope/);
  assert.match(readFileSync("src/core/enterprise-domain-service.mjs","utf8"),/rollingWarehouseView\(await appendRetailFulfilmentSnapshot\(view, context, retailFulfilment\)\)/);
});

test("paid reconciliation is visible after the first 120 projected product lines",async()=>{
  const {appendRetailFulfilmentSnapshot}=await import("../src/core/retail-fulfilment-read-model.mjs");
  const items=Array.from({length:7},(_,i)=>{
    const id="NUT-aaaaaaaa-bbbb-4ccc-8ddd-"+String(i).padStart(12,"0");
    const needsReview=i===6;
    const manifest={currency:"GBP",totalGrossMinor:2000,shippingGrossMinor:0,taxMinor:0,
      lines:Array.from({length:20},(_,j)=>({sku:"NUT-UK-FIXTURE-"+j,name:"Test retail item",quantity:1,grossMinor:100}))};
    return {pk:{S:"FULFILMENT#RETAIL"},sk:{S:"ORDER#"+id},orderId:{S:id},paymentStatus:{S:"PAID"},
      status:{S:needsReview?"RECONCILIATION_REQUIRED":"AWAITING_WAREHOUSE_REVIEW"},
      stockAllocated:{BOOL:false},dispatchAuthorised:{BOOL:false},manifestJson:{S:JSON.stringify(manifest)}};
  });
  const projected=await appendRetailFulfilmentSnapshot(sample([],{notices:[]}),
    {userId:"fixture-employee",accessScopes:["employee"]},
    {enabled:true,queryItemPage:async()=>({Items:items})});
  assert.equal(projected.sections[0].rows.length,121);
  const result=reviewWmsOperationalExceptionWorklist(projected);
  assert.deepEqual(result.rows.map(row=>row.reference),[items[6].orderId.S]);
  assert.equal(result.worklistTruncated,false);
  assert.equal(result.shipmentAuthorised,false);
  assert.equal(result.warehouseCommandIssued,false);
});

test("unexpectedly oversized paid projection remains bounded and reports truncation",async()=>{
  const {MAX_RETAIL_FULFILMENT_ROWS}=await import("../src/core/retail-fulfilment-read-model.mjs");
  const lines=Array.from({length:MAX_RETAIL_FULFILMENT_ROWS},()=>({status:"AWAITING_WAREHOUSE_REVIEW"}));
  lines.push({status:"RECONCILIATION_REQUIRED",order_number:"OUTSIDE-SAMPLE"});
  const result=reviewWmsOperationalExceptionWorklist(sample([
    {...section("Paid retail picking queue",lines),observationState:"observed"},
  ]));
  assert.equal(result.rows.length,0);
  assert.equal(result.worklistTruncated,true);
  assert.equal(result.networkCoverageVerified,false);
});

test("shipment findings on the same record have unique, independently stable display keys", () => {
  const shipment = { shipment_number: "SHIP-001", shipment_status: "delivered" };
  const findings = (changes = {}) => reviewWmsOperationalExceptionWorklist(sample([
    section("Shipment and carrier observations", [{ ...shipment, ...changes }]),
  ])).rows;
  const both = findings();
  assert.equal(both.length, 2);
  assert.equal(new Set(both.map((row) => row.observationKey)).size, 2);
  const withTracking = findings({ tracking_reference: "TRACK-001" });
  const withTimestamp = findings({ delivered_at: "2026-12-05T04:00:00Z" });
  for (const one of [withTracking, withTimestamp]) {
    assert.equal(one.length, 1);
    assert.equal(one[0].observationKey, both.find((row) => row.signal === one[0].signal)?.observationKey);
  }
});

test("a delivered state does not suppress triage when the delivery timestamp is malformed", () => {
  const review = (delivered_at) => reviewWmsOperationalExceptionWorklist(sample([
    section("Shipment and carrier observations", [{
      shipment_number: "SHIP-001",
      shipment_status: "delivered",
      tracking_reference: "TRACK-001",
      delivered_at,
    }]),
  ]));
  for (const value of [null, "", " ", "not-a-date", "2026-12-05",
    "2026-02-30T04:00:00Z", "2026-12-05T24:00:00Z", true, 1796443200000, new Date(NaN)]) {
    const result = review(value);
    assert.equal(result.rows.length, 1, String(value));
    assert.match(result.rows[0].observationKey, /:missing_delivery_timestamp$/);
    assert.equal(result.rows[0].priority, "high");
    assert.equal(result.shipmentAuthorised, false);
  }
  for (const value of ["2026-12-05T04:00:00Z", "2026-12-05T04:00:00.123Z",
    new Date("2026-12-05T04:00:00.123Z")]) {
    assert.equal(review(value).rows.length, 0);
  }
});


test("invalid or contradictory goods receipt counts become high-priority review findings",()=>{
  for(const [received_quantity,rejected_quantity] of [[-1,0],[10,-1],[2,3],[2.5,0],[10,"bad"]]){
    const result=reviewWmsOperationalExceptionWorklist(sample([section("Receiving and purchasing evidence",[{receipt_number:"GR-001",received_quantity,rejected_quantity}])]));
    assert.equal(result.rows.length,1);
    assert.match(result.rows[0].signal,/inconsistent or invalid/);
    assert.equal(result.rows[0].priority,"high");
    assert.equal(result.warehouseCommandIssued,false);
  }
});
test("upstream warehouse truncation remains visible even if projected worklist has no overflow",()=>{
  const result=reviewWmsOperationalExceptionWorklist(sample([{...section("Warehouse exception review",[{reason:"EXPIRED_BATCH",batchNumber:"BATCH-001"}]),sampleTruncated:true}]));
  assert.equal(result.worklistTruncated,true);
  assert.equal(result.networkCoverageVerified,false);
  const overlay=readFileSync("src/core/enterprise-module-overlays.mjs","utf8");
  assert.match(overlay,/sampleTruncated: wms.findings.length > 120/);
  assert.match(overlay,/This worklist is truncated/);
});
