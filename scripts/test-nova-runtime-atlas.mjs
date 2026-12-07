import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { test } from "node:test";
import { createNovaBedrockRuntime, loadNovaBedrockRuntime } from "../src/core/ai/nova-bedrock-runtime.mjs";
import { createNovaAtlasRetrieval, createNovaNormalizedEvidenceReadModel, createNovaNormalizedQuestionRetrieval, createNovaNormalizedPersistencePreparation, novaNormalizedPersistenceSpec } from "../src/data/nova-atlas-retrieval.mjs";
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

function normalizedFixture(){
  const h="a".repeat(64), b="b".repeat(64);
  const content={workspaceId,medicineId,id:"record-1",sourceId:"source-1",sourceVersion:"version-1",
    title:"Synthetic test title",passage:"Synthetic test passage",sourceUrl:"https://publisher.example.org/evidence"};
  const evidence={...content,acceptanceStatus:"accepted",isSample:false,verifiedByEvidenceAuthority:true,
    acceptanceReceiptSha256:h,evidenceType:"observed_fact",provenanceSha256:h,
    recordContentSha256:createHash("sha256").update(JSON.stringify(content)).digest("hex")};
  const right={workspaceId,sourceId:content.sourceId,sourceVersion:content.sourceVersion,status:"active",
    revokedAt:null,verifiedByRightsAuthority:true,externalAiMedicineAnswerApproved:true,rightsRevision:"external-1",
    approvalRecordSha256:b,reviewedBy:"reviewer-1",reviewedAt:"2026-01-01T00:00:00Z",
    approvedPublisherHosts:["publisher.example.org"],allowedPurposes:["external_ai_medicine_answer"],
    validFrom:"2026-01-01T00:00:00Z",validUntil:"2027-01-01T00:00:00Z"};
  const lineage={workspaceId,medicineId,sourceId:content.sourceId,sourceVersion:content.sourceVersion,resourceId:"resource-1",
    resourceSha256:h,rowId:content.id,provenanceSha256:h,manifestSha256:b,transactionId:"transaction-1",
    identityRevision:"identity-1",privateRightsRevision:"private-1",privateAdmissionStatus:"privately_admitted_not_published",
    customerPublishApproved:false};
  const resourceApproval={workspaceId,sourceId:content.sourceId,sourceVersion:content.sourceVersion,
    resourceId:lineage.resourceId,resourceSha256:h,manifestSha256:b,rowId:content.id,
    recordContentSha256:evidence.recordContentSha256,rightsRevision:right.rightsRevision,
    approvalRecordSha256:b,purpose:"external_ai_medicine_answer"};
  return {lineage,evidence,right,resourceApproval};
}
const projectionModel=overrides=>createNovaNormalizedEvidenceReadModel({enabled:true,workspaceId,
  clock:()=>Date.parse("2026-12-01T00:00:00Z"),verifyLineageAdmission:async()=>true,
  verifyResourceExternalAiRight:async()=>true,...overrides});
test("normalized projection preserves exact reviewed content and resource linkage without publishing",async()=>{
  assert.throws(()=>createNovaNormalizedEvidenceReadModel(),/denied/);
  const input=normalizedFixture();const original=input.evidence.passage;
  const model=projectionModel({verifyLineageAdmission:async subject=>{
    assert.ok(Object.isFrozen(subject.evidence));input.evidence.passage="changed";return true;
  }});
  const out=await model.project(input);
  assert.equal(out.evidence.passage,original);assert.equal(out.resourceApproval.resourceId,"resource-1");
  assert.equal(out.productionCertified,false);assert.equal(out.customerPublishApproved,false);
});
test("normalized projection rejects wrong resource, altered content, cross-workspace and private-only rights",async()=>{
  for(const change of [x=>x.resourceApproval.resourceId="other",x=>x.evidence.passage="changed",
    x=>x.lineage.workspaceId="other",x=>x.right.allowedPurposes=["private_observed_prescribing_ingestion"],
    x=>x.lineage.privateAdmissionStatus="quarantined_never_publish",x=>x.resourceApproval.manifestSha256="c".repeat(64),
    x=>x.right.externalAiMedicineAnswerApproved=false]){
    const input=normalizedFixture();change(input);await assert.rejects(projectionModel().project(input),/denied/);
  }
  for(const override of [{verifyLineageAdmission:async()=>false},{verifyResourceExternalAiRight:async()=>false}])
    await assert.rejects(projectionModel(override).project(normalizedFixture()),/denied/);
});
test("normalized projection denies a right expiring during independent verification",async()=>{
  let now=Date.parse("2026-12-01T00:00:00Z");
  const model=projectionModel({clock:()=>now,verifyResourceExternalAiRight:async()=>{now=Date.parse("2027-01-01T00:00:00Z");return true;}});
  await assert.rejects(model.project(normalizedFixture()),/denied/);
});


function questionRetrieval(rows, overrides={}){
  const calls=[];
  const adapter=createNovaNormalizedQuestionRetrieval({enabled:true,workspaceId,medicineId,
    packetCollection:{collectionName:"npi_nova_normalized_evidence",...collection(rows,calls)},
    clock:()=>Date.parse("2026-12-01T00:00:00Z"),verifySession:async()=>true,
    verifyLineageAdmission:async()=>true,verifyResourceExternalAiRight:async()=>true,
    verifyCurrentSnapshot:async()=>true,...overrides});
  return {adapter,calls};
}
const query={workspaceId,medicineId,limit:8};
const authoritySnapshot={workspaceId,principalId:"reviewer-1",authorityRevision:"revision-1"};
test("normalized question retrieval binds exact resource packets and rechecks coherent authority",async()=>{
  const rows=[normalizedFixture()];let snapshots=0;
  const {adapter,calls}=questionRetrieval(rows,{verifyCurrentSnapshot:async subject=>{
    snapshots++;assert.equal(subject.packets[0].resourceApproval.resourceId,"resource-1");
    assert.equal(subject.medicineId,medicineId);return true;
  }});
  assert.equal((await adapter.loadAcceptedEvidence(query)).length,1);
  assert.deepEqual(calls[0].filter,{"lineage.workspaceId":workspaceId,"lineage.medicineId":medicineId});
  assert.equal(calls[1],9);
  assert.equal((await adapter.resolveSourceRight({workspaceId,sourceId:"source-1",sourceVersion:"version-1",purpose:"external_ai_medicine_answer"})).rightsRevision,"external-1");
  assert.equal(await adapter.verifyCurrentAuthority(authoritySnapshot),true);
  assert.equal(snapshots,1);
  rows[0].resourceApproval.resourceId="revoked-resource";
  assert.equal(await adapter.verifyCurrentAuthority(authoritySnapshot),false);
  assert.equal(snapshots,1);
  await assert.rejects(adapter.loadAcceptedEvidence(query),/denied/);
});
test("normalized retrieval denies raw handles, cross-medicine data, duplicate rows and revoked batch",async()=>{
  assert.throws(()=>questionRetrieval([],{packetCollection:{collectionName:"npi_medicine_evidence",find(){}}}),/denied/);
  const other=normalizedFixture();other.lineage.medicineId="other";
  for(const rows of [[],[other],[normalizedFixture(),normalizedFixture()]]){
    await assert.rejects(questionRetrieval(rows).adapter.loadAcceptedEvidence(query),/denied/);
  }
  let permitted=true;
  const {adapter}=questionRetrieval([normalizedFixture()],{verifyResourceExternalAiRight:async()=>permitted});
  await adapter.loadAcceptedEvidence(query);
  permitted=false;
  assert.equal(await adapter.verifyCurrentAuthority(authoritySnapshot),false);
  const denied=questionRetrieval([normalizedFixture()],{verifyCurrentSnapshot:async()=>false}).adapter;
  await denied.loadAcceptedEvidence(query);
  assert.equal(await denied.verifyCurrentAuthority(authoritySnapshot),false);
});


function persistencePreparation(overrides={}){
  const spec=novaNormalizedPersistenceSpec;
  const index={name:spec.indexName,key:spec.keys,unique:true};
  return createNovaNormalizedPersistencePreparation({enabled:true,workspaceId,
    packetCollection:{dbName:spec.databaseName,collectionName:spec.collectionName,
      listIndexes(){return {async toArray(){return [index];}};},
      insertOne(){throw Error("preparation must never write");}},
    clock:()=>Date.parse("2026-12-01T00:00:00Z"),verifySession:async()=>true,
    verifyLineageAdmission:async()=>true,verifyResourceExternalAiRight:async()=>true,
    verifyPersistenceAuthority:async()=>true,...overrides});
}
test("normalized persistence prepares an exact insert-only intent without writing",async()=>{
  assert.throws(()=>createNovaNormalizedPersistencePreparation(),/denied/);
  const input=normalizedFixture();
  const {intent,committed,requiresIndependentTransactionApproval}=await persistencePreparation({
    verifyPersistenceAuthority:async v=>{assert.ok(Object.isFrozen(v.document.evidence));return true;}
  }).prepare(input);
  assert.equal(committed,false);assert.equal(requiresIndependentTransactionApproval,true);
  assert.equal(intent.operation,"insert_only");
  assert.deepEqual(intent.document,input);
  assert.equal(intent.documentSha256,createHash("sha256").update(JSON.stringify(input)).digest("hex"));
  assert.equal(intent.customerPublishApproved,false);
});
test("normalized persistence denies absent index, wrong namespace and revoked authorization",async()=>{
  const spec=novaNormalizedPersistenceSpec;
  assert.throws(()=>persistencePreparation({packetCollection:{dbName:"wrong",collectionName:spec.collectionName}}),/denied/);
  await assert.rejects(persistencePreparation({packetCollection:{dbName:spec.databaseName,collectionName:spec.collectionName,
    listIndexes(){return {async toArray(){return [];}};}}}).prepare(normalizedFixture()),/denied/);
  await assert.rejects(persistencePreparation({verifyPersistenceAuthority:async()=>false}).prepare(normalizedFixture()),/denied/);
  let current=true;
  await assert.rejects(persistencePreparation({verifySession:async()=>current,verifyPersistenceAuthority:async()=>{current=false;return true;}}).prepare(normalizedFixture()),/denied/);
});


test("persistence preparation denies resource rights revoked during separate authorization",async()=>{
  let current=true;
  const preparation=persistencePreparation({
    verifyResourceExternalAiRight:async()=>current,
    verifyPersistenceAuthority:async()=>{current=false;return true;}
  });
  await assert.rejects(preparation.prepare(normalizedFixture()),/denied/);
});
