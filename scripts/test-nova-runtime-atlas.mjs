import assert from "node:assert/strict";
import { test } from "node:test";
import { createNovaBedrockRuntime, loadNovaBedrockRuntime } from "../src/core/ai/nova-bedrock-runtime.mjs";
import { createNovaAtlasRetrieval } from "../src/data/nova-atlas-retrieval.mjs";
const workspaceId = "nova-internal";
const medicineId = "medicine-1";
const row = { workspaceId, medicineId, id:"record-1", acceptanceStatus:"accepted",isSample:false,evidenceType:"observed_fact" };
const grant = { workspaceId, sourceId:"source-1",sourceVersion:"version-1",status:"active",allowedPurposes:["external_ai_medicine_answer"] };
function collection(rows, calls) {
  return { find(filter, options) { calls.push({filter,options}); return { limit(n) {
    calls.push(n); return { async toArray() { return rows; } };
  } }; } };
}
function atlas(rows = [row], grants = [grant], overrides = {}) {
  const calls = [];
  return { calls, adapter: createNovaAtlasRetrieval({ enabled:true, workspaceId,
    evidenceCollection:collection(rows,calls),rightsCollection:collection(grants,calls),
    verifyEvidenceAdmission:async()=>true,verifySignedRight:async()=>true,verifySession:async()=>true,...overrides }) };
}
test("default off avoids SDK import and database access", async()=>{
  assert.throws(()=>createNovaBedrockRuntime(), /disabled/);
  await assert.rejects(loadNovaBedrockRuntime(), /disabled/);
  assert.throws(()=>createNovaAtlasRetrieval(), /denied/);
});
test("runtime uses exact region and no retry, denies unverified token bound before inference",async()=>{
  let configured, sends=0, dynamo=0;
  class Client { constructor(config){configured=config;} async send(){sends++;} }
  class Command { constructor(input){this.input=input;} }
  const provider=createNovaBedrockRuntime({enabled:true,sdk:{BedrockRuntimeClient:Client,ConverseCommand:Command},
    dynamoClient:{async send(){dynamo++;}},tableName:"test-ledger",budgetKey:"test-budget",
    authorize:async r=>({approved:true,dataClass:"public-nonpersonal",modelId:r.modelId,providerRightsApproved:true,productionWriteAllowed:false}),
    verifyInputTokenBound:async()=>({verified:false}),recordAudit:async()=>({committed:true})});
  assert.deepEqual(configured,{region:"eu-north-1",maxAttempts:1});
  await assert.rejects(provider.complete({system:"Review evidence",prompt:"Summarize sample",sourceManifest:{
    verifiedServerSide:true,externalAiRightsApproved:true,humanReviewRequired:true,sourceIds:["source-1"]}}),/input_bound/);
  assert.equal(sends,0); assert.equal(dynamo,0);
});
test("Atlas uses exact scoped selectors, projections and bounded queries",async()=>{
  const {adapter,calls}=atlas();
  assert.deepEqual(await adapter.loadAcceptedEvidence({workspaceId,medicineId,limit:8}),[row]);
  assert.deepEqual(calls[0].filter,{workspaceId,medicineId,acceptanceStatus:"accepted",isSample:false,evidenceType:"observed_fact"});
  assert.equal(calls[0].options.projection._id,0);
  assert.equal(calls[1],9);
  assert.deepEqual(await adapter.resolveSourceRight({workspaceId,sourceId:"source-1",sourceVersion:"version-1",purpose:"external_ai_medicine_answer"}),grant);
  assert.equal(calls[3],2);
});
test("Atlas rejects cross-tenant input, operator injection, duplicate/overflow records, forged receipts, and revocation",async()=>{
  for(const a of [atlas([{...row,workspaceId:"different"}]),atlas([row,row]),atlas([row], [grant],{verifyEvidenceAdmission:async()=>false}),atlas([row],[grant],{verifySession:async()=>false})])
    await assert.rejects(a.adapter.loadAcceptedEvidence({workspaceId,medicineId,limit:1}),/denied/);
  const {adapter,calls}=atlas();
  await assert.rejects(adapter.loadAcceptedEvidence({workspaceId:"different",medicineId,limit:1}),/denied/);
  await assert.rejects(adapter.loadAcceptedEvidence({workspaceId,medicineId:{$ne:"x"},limit:1}),/denied/);
  assert.equal(calls.length,0);
  for(const a of [atlas([row],[grant,grant]),atlas([row],[{...grant,revokedAt:"now"}]),atlas([row],[grant],{verifySignedRight:async()=>false})])
    await assert.rejects(a.adapter.resolveSourceRight({workspaceId,sourceId:"source-1",sourceVersion:"version-1",purpose:"external_ai_medicine_answer"}),/denied/);
});

test("verified SDK runtime composes atomic hold, one inference and settlement", async () => {
  const S = S => ({ S });
  const N = n => ({ N: String(n) });
  const model = "openai.gpt-oss-120b-1:0";
  const policy = { revision:S("r1"),approved:{BOOL:true},modelId:S(model),expiresAt:N(2000),
    remainingMicros:N(100000),maxInputTokens:N(1000),maxOutputTokens:N(380),
    inputMicrosPerToken:N(2),outputMicrosPerToken:N(4) };
  const stages = [];
  let held;
  class Client {
    async send(command) {
      stages.push("inference");
      assert.equal(command.input.modelId, model);
      assert.equal(command.input.inferenceConfig.maxTokens, 380);
      assert.ok(held);
      return { stopReason:"end_turn",usage:{inputTokens:30,outputTokens:10},
        output:{message:{content:[{text:"Synthetic review draft"}]}} };
    }
  }
  class Command { constructor(input){this.input=input;} }
  const dynamoClient = { async send(command) {
    const input=command.input;
    if (input.Key) return { Item:input.Key.pk.S.startsWith("budget:")?policy:held };
    const [budget,reservation]=input.TransactItems;
    assert.match(budget.Update.ConditionExpression, /#rev = :rev/);
    if (reservation.Put) { stages.push("hold"); held=reservation.Put.Item; }
    else { stages.push("settle"); assert.equal(reservation.Update.ExpressionAttributeValues[":actual"].N,"100"); }
    return {};
  } };
  const provider=createNovaBedrockRuntime({ enabled:true,sdk:{BedrockRuntimeClient:Client,ConverseCommand:Command},
    dynamoClient,tableName:"test-ledger",budgetKey:"test-budget",now:()=>1000,
    authorize:async r=>({approved:true,dataClass:"public-nonpersonal",modelId:r.modelId,
      providerRightsApproved:true,productionWriteAllowed:false}),
    verifyInputTokenBound:async r=>({verified:true,requestId:r.id,modelId:r.modelId,upperBound:100}),
    recordAudit:async e=>{stages.push(e.stage);return {committed:true};} });
  const result=await provider.complete({system:"Review evidence",prompt:"Summarize sample",sourceManifest:{
    verifiedServerSide:true,externalAiRightsApproved:true,humanReviewRequired:true,sourceIds:["source-1"]}});
  assert.deepEqual(stages,["hold","preflight","inference","settle","completed"]);
  assert.equal(result.productionCertified,false);
});


test("Atlas admission and source-right verification use immutable detached snapshots", async()=>{
  const cachedRow={...row,title:"admitted title"};
  const cachedGrant={...grant,allowedPurposes:[...grant.allowedPurposes],approvedPublisherHosts:["approved.example"]};
  const {adapter}=atlas([cachedRow],[cachedGrant],{
    verifyEvidenceAdmission:async admitted=>{
      assert.ok(Object.isFrozen(admitted));
      cachedRow.title="unadmitted replacement";
      assert.equal(admitted.title,"admitted title");
      return true;
    },
    verifySignedRight:async admitted=>{
      assert.ok(Object.isFrozen(admitted));
      assert.ok(Object.isFrozen(admitted.approvedPublisherHosts));
      cachedGrant.approvedPublisherHosts[0]="unapproved.example";
      cachedGrant.allowedPurposes.length=0;
      return true;
    }
  });
  const [accepted]=await adapter.loadAcceptedEvidence({workspaceId,medicineId,limit:1});
  assert.equal(accepted.title,"admitted title");
  const right=await adapter.resolveSourceRight({workspaceId,sourceId:"source-1",sourceVersion:"version-1",purpose:"external_ai_medicine_answer"});
  assert.deepEqual(right.approvedPublisherHosts,["approved.example"]);
  assert.deepEqual(right.allowedPurposes,["external_ai_medicine_answer"]);
});


test("first-country raw admission and rights handles cannot bind to NOVA retrieval", () => {
  for (const name of ["npi_medicine_evidence", "npi_source_rights"]) {
    let reads=0;
    const raw={collectionName:name,find(){reads++;throw Error("must not query raw admission store");}};
    for (const override of [{evidenceCollection:raw},{rightsCollection:raw}]) {
      assert.throws(()=>atlas([row],[grant],override),/denied/);
    }
    assert.equal(reads,0);
  }
});
test("raw private admission status and resource-scoped rights never imply external AI permission",async()=>{
  const rawEvidence={workspace_id:workspaceId,medicine_identity:medicineId,source_id:"source-1",status:"privately_admitted_not_published"};
  const rawRight={workspace_id:workspaceId,source_id:"source-1",source_version:"version-1",resource_id:"resource-1",rights_revision:"r1",allowed_purposes:["private_medicine_admission"]};
  const {adapter}=atlas([rawEvidence],[rawRight]);
  await assert.rejects(adapter.loadAcceptedEvidence({workspaceId,medicineId,limit:1}),/denied/);
  await assert.rejects(adapter.resolveSourceRight({workspaceId,sourceId:"source-1",sourceVersion:"version-1",purpose:"external_ai_medicine_answer"}),/denied/);
  const privateOnly={...grant,allowedPurposes:["private_medicine_admission"]};
  await assert.rejects(atlas([row],[privateOnly]).adapter.resolveSourceRight({workspaceId,sourceId:"source-1",sourceVersion:"version-1",purpose:"external_ai_medicine_answer"}),/denied/);
});
