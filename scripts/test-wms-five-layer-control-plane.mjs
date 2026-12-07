import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import test from "node:test";
import { WMS_CONTROL_LAYERS, reviewWmsFiveLayerObservations } from "../src/core/wms-five-layer-readiness.mjs";

const section=(title,rows=[])=>({title,rows,source:"isolated application snapshot"});
const fixture=(sections=[],dataState="synthetic")=>({
  module:{code:"employee.warehouse",area:"employee",slug:"warehouse"},
  dataState,notices:[],sections,
});

test("five and only five independent control layers are present",()=>{
  assert.deepEqual(WMS_CONTROL_LAYERS.map(x=>x.code),
    ["commercial","inventory","quality","orchestration","intelligence"]);
  assert.equal(new Set(WMS_CONTROL_LAYERS.map(x=>x.destination)).size,5);
});
test("warehouse-employee-only response cannot issue binding operations",()=>{
  const r=reviewWmsFiveLayerObservations(fixture([
    section("Commercial fulfilment queue",[{order_number:"ORDER-001"}]),
    section("Inventory ledger",[{sku:"NUTRAXIN-001",available_quantity:99}]),
    section("Quality and recall observations",[{complaint_number:"QC-001"}]),
    section("Shipment and carrier observations",[{shipment_number:"SHP-001"}]),
    section("Integration delivery exceptions",[{event_type:"feed_pending"}]),
  ]));
  assert.equal(r.status,"observation_only");
  assert.equal(r.rows.length,5);
  assert.deepEqual(r.rows.map(x=>x.observedSampleRows),[1,1,1,1,1]);
  assert.deepEqual(new Set(r.rows.map(x=>x.decision)),new Set(["review_only"]));
  assert.deepEqual(new Set(r.rows.map(x=>x.reconciliation)),new Set(["not_independently_proven"]));
  assert.equal(r.inventoryAvailableToPromise,null);
  assert.equal(r.otifPercent,null);
  assert.equal(r.grossContributionMinor,null);
  assert.equal(r.releaseAuthorised,false);
  assert.equal(r.paymentAuthorised,false);
  assert.equal(r.shipmentAuthorised,false);
});
test("zero or absent dataset means unobserved data, never verified zero problems",()=>{
  const r=reviewWmsFiveLayerObservations(fixture([section("Inventory ledger",[])]));
  assert.deepEqual(r.rows.map(x=>x.observedSampleRows),[null,0,null,null,null]);
  assert.ok(r.rows.every(x=>x.reconciliation==="not_independently_proven"));
});
test("invalid or nonemployee module is denied",()=>{
  for(const m of [{module:{code:"customer.dashboard"},sections:[],notices:[]},
    {module:{code:"employee.orders"},sections:[],notices:[]}, {}, null]){
    const r=reviewWmsFiveLayerObservations(m);
    assert.equal(r.status,"blocked");
    assert.equal(r.releaseAuthorised,false);
    assert.equal(r.inventoryAvailableToPromise,null);
  }
});
test("production enterprise records remain unverified regardless of numeric quantities",()=>{
  const r=reviewWmsFiveLayerObservations(fixture([
    section("Inventory ledger",[{sku:"NUTRAXIN-001",available_quantity:10000}])
  ],"canonical"));
  assert.equal(r.rows[1].dataOrigin,"enterprise_application_ledger_not_independently_reconciled");
  assert.equal(r.inventoryAvailableToPromise,null);
});
test("WMS dispatcher keeps the RBAC gate and separate snapshot read model",()=>{
  const dispatch=readFileSync("src/core/enterprise-domain-service.mjs","utf8");
  const overlay=readFileSync("src/core/enterprise-module-overlays.mjs","utf8");
  const base=readFileSync("src/core/enterprise-domain-service-base.mjs","utf8");
  assert.match(dispatch,/rollingWarehouseView\(await enrichWarehouseControlSnapshot\(snapshot\)\)/);
  assert.match(overlay,/Employee warehouse context required\./);
  for(const heading of ["Commercial fulfilment queue","Receiving and purchasing evidence",
    "Quality and recall observations","Return isolation review","Shipment and carrier observations",
    "Integration delivery exceptions","Five-layer control and release evidence"]) {
    assert.ok(overlay.includes(heading),heading);
  }
  assert.match(overlay,/readOnly: true,\s*actions: \[\]/);
  assert.doesNotMatch(base,/metric\("available", "Released available"/);
  assert.match(base,/Recorded availability, not ATP/);
  assert.match(overlay,/OTIF, gross contribution and physical available-to-promise are not measured/);
});

test("paid retail queue reader is bounded, private, read-only and default-deny",async()=>{
  const {readRetailFulfilmentQueue}=await import("../src/core/retail-fulfilment-read-model.mjs");
  const ctx={userId:"synthetic-staff",accessScopes:["employee"]};
  const id="NUT-aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
  const record={pk:{S:"FULFILMENT#RETAIL"},sk:{S:"ORDER#"+id},orderId:{S:id},
    paymentStatus:{S:"PAID"},status:{S:"AWAITING_WAREHOUSE_REVIEW"},
    stockAllocated:{BOOL:false},dispatchAuthorised:{BOOL:false},email:{S:"not-for-output@example.invalid"},
    manifestJson:{S:JSON.stringify({currency:"GBP",totalGrossMinor:2449,shippingGrossMinor:449,taxMinor:333,
      lines:[{sku:"NUT-UK-MGCX-T60",name:"Magnesium 60 tablets",quantity:2,grossMinor:2000}]})}};
  let called=0;
  const queryItemPage=async p=>{called++;assert.equal(p.TableName,"novapharm-production-nutraxin-payment-ledger");
    assert.equal(p.Limit,30);assert.equal(p.ExpressionAttributeValues[":partition"].S,"FULFILMENT#RETAIL");
    assert.equal(p.ConsistentRead,true);return {Items:[record],LastEvaluatedKey:{pk:{S:"FULFILMENT#RETAIL"}}};};
  await assert.rejects(readRetailFulfilmentQueue({userId:"customer",accessScopes:["customer"]},{enabled:true,queryItemPage}),/scope/);
  assert.equal((await readRetailFulfilmentQueue(ctx,{queryItemPage})).state,"unavailable");
  assert.equal(called,0);
  const out=await readRetailFulfilmentQueue(ctx,{enabled:true,queryItemPage});
  assert.equal(out.state,"observed");assert.equal(out.rows[0].quantity,2);assert.equal(out.truncated,true);
  assert.equal(out.rows[0].total_minor,2000);assert.doesNotMatch(JSON.stringify(out),/example.invalid/);
  for(const bad of [{...record,dispatchAuthorised:{BOOL:true}},{...record,manifestJson:{S:"{}"}}]){
    assert.equal((await readRetailFulfilmentQueue(ctx,{enabled:true,queryItemPage:async()=>({Items:[bad]})})).state,"unavailable");
  }
});

test("candidate retail queue IAM grants only one partition query",()=>{
  const policy=JSON.parse(readFileSync("infra/aws/policies/retail-fulfilment-queue-reader-candidate.json","utf8"));
  assert.deepEqual(policy,{Version:"2012-10-17",Statement:[{Effect:"Allow",Action:"dynamodb:Query",
    Resource:"arn:aws:dynamodb:eu-north-1:250675045172:table/novapharm-production-nutraxin-payment-ledger",
    Condition:{"ForAllValues:StringEquals":{"dynamodb:LeadingKeys":["FULFILMENT#RETAIL"]},Null:{"dynamodb:LeadingKeys":"false"}}}]});
});

test("AWS transport is opt-in, dedicated workload-only and issues just the fixed bounded query",async()=>{
  const {createRetailFulfilmentTransport}=await import("../src/core/retail-fulfilment-aws-transport.mjs");
  const env={NODE_ENV:"production",RETAIL_FULFILMENT_QUEUE_ENABLED:"true",AWS_CONTAINER_CREDENTIALS_RELATIVE_URI:"/v2/credentials/12345678-1234-1234-1234-123456789abc"};
  const role="arn:aws:iam::250675045172:role/novapharm-production-retail-fulfilment-api-task";
  let loads=0,sends=0,fetches=0,metadataRole=role;
  const fetcher=async(url,options)=>{
    fetches++;assert.equal(url,"http://169.254.170.2"+env.AWS_CONTAINER_CREDENTIALS_RELATIVE_URI);
    assert.equal(options.redirect,"error");assert.ok(options.signal);
    return {ok:true,json:async()=>({RoleArn:metadataRole,AccessKeyId:"synthetic",SecretAccessKey:"synthetic",Token:"synthetic",Expiration:new Date(Date.now()+600000).toISOString()})};
  };
  class DynamoDBClient{
    constructor(config){assert.equal(config.region,"eu-north-1");assert.equal(config.maxAttempts,2);assert.equal(config.endpoint,"https://dynamodb.eu-north-1.amazonaws.com");assert.equal(config.ignoreConfiguredEndpointUrls,true);this.credentials=config.credentials;}
    async send(command,options){assert.ok(options.abortSignal);assert.equal(command.input.TableName,"novapharm-production-nutraxin-payment-ledger");const c=await this.credentials();assert.equal(c.sessionToken,"synthetic");sends++;return {Items:[]};}
  }
  class QueryCommand{constructor(input){this.input=input;}}
  const loadSdk=async()=>{loads++;return {DynamoDBClient,QueryCommand};};
  for(const e of [{},{...env,RETAIL_FULFILMENT_QUEUE_ENABLED:"false"},{...env,BROWSER_VALIDATION_MODE:"true"},{...env,AWS_ACCESS_KEY_ID:"fake"},{...env,AWS_WEB_IDENTITY_TOKEN_FILE:"fake"},{...env,AWS_CONTAINER_CREDENTIALS_FULL_URI:"http://example.invalid"},{...env,AWS_ENDPOINT_URL_DYNAMODB:"http://example.invalid"},{...env,AWS_CONTAINER_CREDENTIALS_RELATIVE_URI:"/unexpected"}])
    assert.equal(createRetailFulfilmentTransport({env:e,loadSdk,fetcher}).enabled,false);
  const transport=createRetailFulfilmentTransport({env,loadSdk,fetcher});
  assert.equal(transport.enabled,true);assert.equal(loads,0);assert.equal(fetches,0);
  await assert.rejects(transport.queryItemPage({TableName:"other"}),/outside fixed query/);
  assert.equal(loads,0);
  const {readRetailFulfilmentQueue}=await import("../src/core/retail-fulfilment-read-model.mjs");
  const context={userId:"synthetic-employee",accessScopes:["employee"]};
  const result=await readRetailFulfilmentQueue(context,transport);
  assert.equal(result.state,"observed");assert.equal(loads,1);assert.equal(sends,1);assert.equal(fetches,1);
  metadataRole="arn:aws:iam::250675045172:role/unapproved";
  assert.equal((await readRetailFulfilmentQueue(context,transport)).state,"unavailable");assert.equal(sends,1);
});
