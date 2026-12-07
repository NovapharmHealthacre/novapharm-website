import assert from "node:assert/strict";
import { test } from "node:test";
import { generateKeyPairSync, sign } from "node:crypto";
import { createNovaAuthorityVerifier,novaAuthoritySigningBytes,novaAuthoritySubject } from "../src/core/ai/nova-signed-authority.mjs";
import { createNovaDurableAudit, createNovaAnswerAuditSinks } from "../src/core/ai/nova-durable-audit.mjs";
import { createNovaPrivateBindings, createNovaAuthenticatedQuestionBoundary } from "../src/core/ai/nova-private-bindings.mjs";
const {publicKey,privateKey}=generateKeyPairSync("ed25519");
const publicKeyPem=publicKey.export({type:"spki",format:"pem"});
const scope={principalId:"reviewer-1",workspaceId:"nova-internal",sessionRevision:"revision-1"};
const subjectSha256=novaAuthoritySubject({source:"synthetic"});
const payload={purpose:"nova-source-right",subjectSha256,...scope,decisionId:"decision-1",issuedAt:1000,expiresAt:2000,approved:true};
const receipt=p=>({payload:p,signature:sign(null,novaAuthoritySigningBytes(p),privateKey).toString("base64url")});
const context={purpose:payload.purpose,subjectSha256};
test("signed receipt binds exact purpose, subject, identity and current revocation",async()=>{
  const verifier=createNovaAuthorityVerifier({enabled:true,publicKeyPem,...scope,clock:()=>1500,checkCurrent:async()=>true});
  assert.equal(await verifier(receipt(payload),context),true);
  assert.equal(await verifier(receipt({...payload,workspaceId:"other"}),context),false);
  assert.equal(await verifier(receipt({...payload,expiresAt:1499}),context),false);
  assert.equal(await verifier(receipt(payload),{...context,subjectSha256:"0".repeat(64)}),false);
  assert.equal(await verifier({...receipt(payload),payload:{...payload,decisionId:"forged"}},context),false);
  const revoked=createNovaAuthorityVerifier({enabled:true,publicKeyPem,...scope,clock:()=>1500,checkCurrent:async()=>false});
  assert.equal(await revoked(receipt(payload),context),false);
});
test("durable audit is conditional, metadata only and fails closed",async()=>{
  const calls=[];
  const audit=createNovaDurableAudit({enabled:true,client:{async send(c){calls.push(c.input);}},tableName:"test-audit",...scope,clock:()=>1500});
  const event={id:"request-1",reservationId:"request-1",modelId:"openai.gpt-oss-120b-1:0",tier:"operational",stage:"preflight"};
  assert.deepEqual(await audit(event),{committed:true});
  assert.equal(calls[0].ConditionExpression,"attribute_not_exists(pk)");
  assert.equal(calls[0].Item.promptBodyStored.BOOL,false);
  await assert.rejects(audit({...event,prompt:"never persist"}),/denied/);
  assert.equal(calls.length,1);
  const failed=createNovaDurableAudit({enabled:true,client:{async send(){throw Error("unavailable");}},tableName:"test-audit",...scope});
  await assert.rejects(failed(event),/unavailable/);
});
test("composition is default-off and rejects unverified or non-MFA identity",()=>{
  assert.throws(()=>createNovaPrivateBindings(),/denied/);
  assert.throws(()=>createNovaPrivateBindings({enabled:true,identity:{verified:true,mfaVerified:false}}),/denied/);
});

test("question-level audit and metric receipts are durable, scoped and metadata-only",async()=>{
  const writes=[];
  const sinks=createNovaAnswerAuditSinks({enabled:true,client:{async send(command){writes.push(command.input);}},
    tableName:"test-audit",...scope,clock:()=>1500});
  const preflight={eventId:"event-1",action:"nova.medicine_answer.preflight",workspaceId:scope.workspaceId,
    principalId:scope.principalId,authorityRevision:scope.sessionRevision,medicineFingerprint:"a".repeat(64),
    sourceFingerprint:"b".repeat(64),sourceCount:2,promptBodyStored:false};
  assert.deepEqual(await sinks.recordAudit(preflight),{committed:true,eventId:"event-1"});
  assert.deepEqual(await sinks.recordMetric({eventId:"event-1",event:"nova_inference_preflight",sourceCount:2}),{recorded:true});
  const draft={eventId:"event-2",parentEventId:"event-1",action:"nova.medicine_answer.draft",workspaceId:scope.workspaceId,
    principalId:scope.principalId,sourceCount:2,citationCount:1,promptBodyStored:false,answerBodyStored:false};
  assert.deepEqual(await sinks.recordAudit(draft),{committed:true,eventId:"event-2"});
  assert.deepEqual(await sinks.recordMetric({eventId:"event-1",event:"nova_inference_completed",
    outcome:"draft_requires_human_review",citationCount:1}),{recorded:true});
  assert.equal(new Set(writes.map(x=>x.Item.pk.S)).size,4);
  assert.ok(writes.every(x=>x.ConditionExpression==="attribute_not_exists(pk)"&&x.Item.promptBodyStored.BOOL===false));
  for(const event of [{...preflight,question:"not allowed"},{...preflight,workspaceId:"other"},
    {...preflight,authorityRevision:"stale"},{...draft,citationCount:3}])
    await assert.rejects(sinks.recordAudit(event),/denied/);
  assert.equal(writes.length,4);
  const failure=createNovaAnswerAuditSinks({enabled:true,client:{async send(){throw Error("storage failed");}},
    tableName:"test-audit",...scope});
  await assert.rejects(failure.recordAudit(preflight),/storage failed/);
});

test("authenticated question boundary accepts only request fields and closes request-local runtime",async()=>{
  assert.throws(()=>createNovaAuthenticatedQuestionBoundary(),/denied/);
  const identity={...scope,verified:true,mfaVerified:true,accessScopes:["intelligence:research"]};
  let calls=0,closed=0,created=0;
  const boundary=createNovaAuthenticatedQuestionBoundary({enabled:true,resolveSession:async()=>identity,
    createRuntime:async bound=>{created++;assert.ok(Object.isFrozen(bound));return {productionCertified:false,
      answerMedicineQuestion:async q=>{calls++;assert.deepEqual(q,{medicineId:"medicine-1",question:"Review evidence"});return {
        status:"draft_requires_human_review",productionCertified:false,controls:{productionWriteAllowed:false}};},
      close(){closed++;}};}});
  await assert.rejects(boundary({medicineId:"medicine-1",question:"Review evidence",identity}),/denied/);
  assert.equal(created,0);
  await boundary({medicineId:"medicine-1",question:"Review evidence"});
  assert.equal(calls,1);assert.equal(closed,1);
  identity.mfaVerified=false;
  await assert.rejects(boundary({medicineId:"medicine-1",question:"Review evidence"}),/denied/);
  assert.equal(created,1);
});
test("authenticated question boundary discards a draft if the server session changes and closes runtime",async()=>{
  const identity={...scope,verified:true,mfaVerified:true,accessScopes:["board"]};
  let closed=0;
  const boundary=createNovaAuthenticatedQuestionBoundary({enabled:true,resolveSession:async()=>identity,
    createRuntime:async()=>({productionCertified:false,answerMedicineQuestion:async()=>{
      identity.sessionRevision="revoked";return {status:"draft_requires_human_review",productionCertified:false,
        controls:{productionWriteAllowed:false}};
    },close(){closed++;}})});
  await assert.rejects(boundary({medicineId:"medicine-1",question:"Review evidence"}),/denied/);
  assert.equal(closed,1);
});
