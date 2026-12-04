import assert from "node:assert/strict";
import { test } from "node:test";
import { generateKeyPairSync, sign } from "node:crypto";
import { createNovaAuthorityVerifier,novaAuthoritySigningBytes,novaAuthoritySubject } from "../src/core/ai/nova-signed-authority.mjs";
import { createNovaDurableAudit } from "../src/core/ai/nova-durable-audit.mjs";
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
