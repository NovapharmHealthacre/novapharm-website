import assert from "node:assert/strict";
import { test } from "node:test";
import { generateKeyPairSync,sign } from "node:crypto";
import { createNovaExternalAuthority,createNovaAuthorityHttpsTransport,createNovaExternallyBoundPrivateRuntime,
  novaRevocationSigningBytes } from "../src/core/ai/nova-external-authority.mjs";
const a=generateKeyPairSync("ed25519"),r=generateKeyPairSync("ed25519");
const pem=k=>k.export({type:"spki",format:"pem"});
const scope={principalId:"reviewer-1",workspaceId:"nova-internal",sessionRevision:"revision-1",
  purpose:"nova-inference",subjectSha256:"a".repeat(64),decisionId:"decision-1"};
const config={enabled:true,approvalPublicKeyPem:pem(a.publicKey),revocationPublicKeyPem:pem(r.publicKey),clock:()=>1000};
const signed=(q,changes={},key=r.privateKey)=>{
  const payload={...q,current:true,issuedAt:1000,expiresAt:2000,...changes};
  return {payload,signature:sign(null,novaRevocationSigningBytes(payload),key).toString("base64url")};
};
test("external revocation accepts only fresh separately signed exact nonce and scope",async()=>{
  const good=createNovaExternalAuthority({...config,transport:async(kind,q)=>{assert.equal(kind,"revocation");return signed(q);}});
  assert.equal(await good.checkCurrent(scope),true);
  for(const response of [
    q=>({current:true}),q=>signed(q,{nonce:"replay"}),q=>signed(q,{workspaceId:"other"}),
    q=>signed(q,{current:false}),q=>signed(q,{expiresAt:999}),q=>signed(q,{},a.privateKey)
  ]){
    const candidate=createNovaExternalAuthority({...config,transport:async(kind,q)=>response(q)});
    assert.equal(await candidate.checkCurrent(scope),false);
  }
  const failing=createNovaExternalAuthority({...config,transport:async()=>{throw Error("network");}});
  assert.equal(await failing.checkCurrent(scope),false);
});
test("external receipt request contains only approved metadata and rejects extra fields",async()=>{
  const calls=[];
  const service=createNovaExternalAuthority({...config,transport:async(kind,q)=>{calls.push([kind,q]);return {synthetic:true};}});
  const {decisionId,...receiptScope}=scope;
  await service.fetchReceipt(receiptScope);
  await assert.rejects(service.fetchReceipt({...receiptScope,prompt:"not permitted"}),/denied/);
  assert.deepEqual(calls,[["receipt",receiptScope]]);
});
test("default off, same signing key and missing or unsafe HTTPS configuration deny",()=>{
  assert.throws(()=>createNovaExternalAuthority(),/denied/);
  assert.throws(()=>createNovaExternallyBoundPrivateRuntime(),/denied/);
  assert.throws(()=>createNovaExternalAuthority({...config,revocationPublicKeyPem:pem(a.publicKey),transport:async()=>{}}),/denied/);
  assert.throws(()=>createNovaAuthorityHttpsTransport({enabled:true}),/denied/);
  assert.throws(()=>createNovaAuthorityHttpsTransport({enabled:true,ca:"mock",cert:"mock",key:"mock",
    receiptUrl:"http://example.com/sign",revocationUrl:"https://example.com/revoke"}),/denied/);
});


test("external revocation stays bound to the original scope across asynchronous transport",async()=>{
  const mutableScope={...scope};
  const service=createNovaExternalAuthority({...config,transport:async(kind,q)=>{
    mutableScope.workspaceId="other-workspace";
    return signed(q,{workspaceId:mutableScope.workspaceId});
  }});
  assert.equal(await service.checkCurrent(mutableScope),false);
  const originalScope={...scope};
  const good=createNovaExternalAuthority({...config,transport:async(kind,q)=>{
    originalScope.workspaceId="other-workspace";
    return signed(q);
  }});
  assert.equal(await good.checkCurrent(originalScope),true);
});
