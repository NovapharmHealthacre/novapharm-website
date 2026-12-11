import assert from "node:assert/strict";
import { test } from "node:test";
import { generateKeyPairSync, sign } from "node:crypto";
import { createNovaAuthorityVerifier,novaAuthoritySigningBytes,novaAuthoritySubject } from "../src/core/ai/nova-signed-authority.mjs";
import { createNovaDurableAudit, createNovaAnswerAuditSinks } from "../src/core/ai/nova-durable-audit.mjs";
import { createNovaPrivateBindings } from "../src/core/ai/nova-private-bindings.mjs";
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

import { createNovaErgoSmoke } from "../src/core/ai/nova-ergo-smoke.mjs";
function ergoHarness({allow=true, revokeAt=Infinity, budget=100000, output="ERGO_READY"}={}) {
  let checks=0, sends=0, reservation;
  const audits=[];
  const now=()=>1500;
  const number=n=>({N:String(n)});
  const string=S=>({S});
  const policy={pk:string("budget:ergo-synthetic-staging"),approved:{BOOL:true},
    modelId:string("global.amazon.ergo-1.0"),revision:string("revision-1"),expiresAt:number(2000),
    remainingMicros:number(budget),maxInputTokens:number(512),maxOutputTokens:number(380),
    inputMicrosPerToken:number(1),outputMicrosPerToken:number(3)};
  const dynamoClient={async send(command){
    const x=command.input;
    if(x.Key) return {Item:x.Key.pk.S.startsWith("budget:")?policy:reservation};
    if(x.TransactItems){
      const put=x.TransactItems.find(i=>i.Put);
      if(put)reservation=put.Put.Item;
      else reservation={...reservation,state:string("settled")};
      return {};
    }
    if(x.Item){audits.push(x.Item);return {};}
    throw Error("unexpected mock operation");
  }};
  class BedrockRuntimeClient {
    constructor(options){assert.deepEqual(options,{region:"eu-north-1",maxAttempts:1});}
    async send(command){
      sends++;
      assert.equal(command.input.modelId,"global.amazon.ergo-1.0");
      assert.equal(command.input.messages[0].content[0].text,"Return the requested fixed token only.");
      assert.equal("toolConfig" in command.input,false);
      return {stopReason:"end_turn",usage:{inputTokens:35,outputTokens:12,totalTokens:47},
        output:{message:{content:[{text:output}]}}};
    }
  }
  class ConverseCommand {constructor(input){this.input=input;}}
  const options={enabled:true,identity:{...scope,verified:true,mfaVerified:true,accessScopes:["intelligence:engineering"]},
    publicKeyPem,checkCurrent:async()=>++checks<revokeAt,
    fetchReceipt:async s=>receipt({...s,decisionId:"ergo-decision",issuedAt:1000,expiresAt:2000,approved:allow}),
    sdk:{BedrockRuntimeClient,ConverseCommand},dynamoClient,
    ledgerTable:"novapharm-nova-ergo-staging-budget",auditTable:"novapharm-nova-ergo-staging-audit",
    budgetKey:"ergo-synthetic-staging",clock:now,
    verifyInputTokenBound:async r=>({verified:true,requestId:r.id,modelId:r.modelId,upperBound:512})};
  return {options,audits,sends:()=>sends};
}
test("Ergo smoke is default-off, engineering-only and uses dedicated staging policy",()=>{
  const {options}=ergoHarness();
  assert.throws(()=>createNovaErgoSmoke(),/denied/);
  assert.throws(()=>createNovaErgoSmoke({...options,identity:{...options.identity,accessScopes:["admin"]}}),/denied/);
  assert.throws(()=>createNovaErgoSmoke({...options,ledgerTable:"commerce-ledger"}),/denied/);
});
test("Ergo synthetic smoke uses fixed input, signed authority, durable metadata and one attempt",async()=>{
  const h=ergoHarness(),smoke=createNovaErgoSmoke(h.options);
  await assert.rejects(smoke.runSmoke("private input"),/denied/);
  assert.deepEqual(await smoke.runSmoke(),{status:"synthetic_smoke_passed",modelId:"global.amazon.ergo-1.0",
    productionCertified:false,productionWriteAllowed:false});
  await assert.rejects(smoke.runSmoke(),/denied/);
  assert.equal(h.sends(),1);
  assert.equal(h.audits.length,2);
  assert.ok(h.audits.every(a=>a.promptBodyStored.BOOL===false));
});
test("Ergo denies unsigned approval, revoked scope and exhausted budget before inference",async()=>{
  for(const [setup,pattern] of [[{allow:false},/authority_rejected/],[{revokeAt:2},/authority_rejected/],
    [{budget:0},/budget_denied/]]) {
    const h=ergoHarness(setup);
    await assert.rejects(createNovaErgoSmoke(h.options).runSmoke(),pattern);
    assert.equal(h.sends(),0);
  }
});
test("Ergo unexpected output cannot certify a smoke pass or retry",async()=>{
  const h=ergoHarness({output:"unexpected"}),smoke=createNovaErgoSmoke(h.options);
  await assert.rejects(smoke.runSmoke(),/denied/);
  await assert.rejects(smoke.runSmoke(),/denied/);
  assert.equal(h.sends(),1);
});
