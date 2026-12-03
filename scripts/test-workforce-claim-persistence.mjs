import test from "node:test";
import assert from "node:assert/strict";
import {generateKeyPairSync,sign,createHash} from "node:crypto";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {verifyEntraWorkforceIdToken,createTrustedWorkforceExchangeVerifier} from "../src/core/workforce-claim-candidate.mjs";
import {openSyntheticWorkforceSessionStore} from "../src/data/staging/workforce-session-synthetic-store.mjs";
import {createWorkforceSessionCandidate} from "../src/core/workforce-session-candidate.mjs";
import {COGNITO_STAGING_ISSUER,COGNITO_STAGING_CLIENT_ID} from "../src/core/cognito-workforce-id-proof.mjs";
const now=100000,tenantId="11111111-1111-4111-8111-111111111111",objectId="22222222-2222-4222-8222-222222222222",aud="33333333-3333-4333-8333-333333333333";
const policy={tenantId,entraAudience:aud,entraIssuer:"https://login.microsoftonline.com/"+tenantId+"/v2.0",brokerIssuer:COGNITO_STAGING_ISSUER};
const n="n".repeat(43),b="b".repeat(43),handle="h".repeat(43),subject="synthetic-subject",brokerSubject="synthetic-broker";
const kp=generateKeyPairSync("rsa",{modulusLength:2048});
const jwk={...kp.publicKey.export({format:"jwk"}),kid:"fixture",use:"sig",alg:"RS256"};
const enc=x=>Buffer.from(JSON.stringify(x)).toString("base64url");
function jwt(p,header={alg:"RS256",kid:"fixture"}){const msg=enc(header)+"."+enc(p);return msg+"."+sign("RSA-SHA256",Buffer.from(msg),kp.privateKey).toString("base64url");}
const entraPayload={iss:policy.entraIssuer,aud,tid:tenantId,oid:objectId,sub:subject,ver:"2.0",nonce:n,roles:["NovaPharm.Admin"],iat:now-5,nbf:now-5,exp:now+300,auth_time:now-10};
const brokerPayload={iss:COGNITO_STAGING_ISSUER,aud:COGNITO_STAGING_CLIENT_ID,token_use:"id",nonce:b,sub:brokerSubject,iat:now-5,exp:now+200,auth_time:now-10,email:"fixture@example.test",identities:[{providerName:"EntraP1",providerType:"OIDC",userId:subject}]};
const fetchImplementation=async url=>{assert.ok([policy.entraIssuer.replace("/v2.0","/discovery/v2.0/keys"),COGNITO_STAGING_ISSUER+"/.well-known/jwks.json"].includes(url));return {ok:true,text:async()=>JSON.stringify({keys:[jwk]})};};
test("signed Entra claims accepted; wrong tenant/audience/nonce/role/time/header denied",async()=>{
  const options={policy,nonce:n,now,fetchImplementation};
  assert.equal((await verifyEntraWorkforceIdToken(jwt(entraPayload),options)).objectId,objectId);
  for(const patch of [{tid:"wrong"},{aud:"wrong"},{iss:"https://example.test"},{nonce:"wrong"},{oid:"wrong"},{roles:["admin"]},{roles:["NovaPharm.Admin","NovaPharm.Employee"]},{exp:now},{auth_time:now-301},{ver:"1.0"}])await assert.rejects(()=>verifyEntraWorkforceIdToken(jwt({...entraPayload,...patch}),options));
  await assert.rejects(()=>verifyEntraWorkforceIdToken(jwt(entraPayload,{alg:"RS256",kid:"fixture",jku:"https://example.test"}),options));
  const tok=jwt(entraPayload);const parts=tok.split(".");parts[1]=enc({...entraPayload,oid:"44444444-4444-4444-8444-444444444444"});await assert.rejects(()=>verifyEntraWorkforceIdToken(parts.join("."),options));
});
test("dual verified tokens require exact subject linkage, server exchange and authoritative MFA",async()=>{
  let e={handle,stateVerified:true,pkceVerified:true,entraNonce:n,brokerNonce:b,entraToken:jwt(entraPayload),brokerToken:jwt(brokerPayload)};
  let mfa=true;
  const verifier=createTrustedWorkforceExchangeVerifier({policy,loadExchange:async()=>e,readMfaEvidence:async q=>({...q,verified:mfa,mfaTime:now-10}),fetchImplementation,clock:()=>now});
  const p=await verifier(handle);assert.ok(p);assert.equal(p.roles[0],"NovaPharm.Admin");assert.equal(p.expiresAt,now+200);
  assert.equal(await verifier(handle.slice(1)),null);
  mfa=false;assert.equal(await verifier(handle),null);mfa=true;
  e.pkceVerified=false;assert.equal(await verifier(handle),null);e.pkceVerified=true;
  e.brokerToken=jwt({...brokerPayload,identities:[{providerName:"EntraP1",providerType:"OIDC",userId:"other-subject"}]});assert.equal(await verifier(handle),null);
});
test("durable synthetic store survives close/reopen and rejects replay, old handles and revoked family",async()=>{
  const dir=mkdtempSync(join(tmpdir(),"np-workforce-fixture-")),file=join(dir,"sessions.sqlite");
  let st;
  try{
    let time=now;
    const proof={tenantId,objectId,issuer:policy.entraIssuer,audience:aud,brokerIssuer:policy.brokerIssuer,brokerSubject,providerSubject:subject,provider:"EntraP1",roles:["NovaPharm.Admin"],mfaVerified:true,mfaTime:now-10,authTime:now-10,expiresAt:now+300,exchangeId:"e".repeat(43)};
    const approval={binding:[tenantId,objectId,policy.brokerIssuer,brokerSubject,subject],role:"NovaPharm.Admin",status:"active",version:"v1",expiresAt:now+40000};
    const make=store=>createWorkforceSessionCandidate({policy,store,verifyExchange:async()=>proof,readApproval:async()=>approval,clock:()=>time});
    st=openSyntheticWorkforceSessionStore(file,{syntheticOnly:true});let service=make(st),s=await service.issue("fixture");assert.ok(s);st.close();st=null;
    st=openSyntheticWorkforceSessionStore(file,{syntheticOnly:true});service=make(st);assert.ok(await service.resolve(s.token,"admin"));assert.equal(await service.resolve(s.token,"customer"),null);assert.equal(await service.issue("fixture"),null);
    const second=openSyntheticWorkforceSessionStore(file,{syntheticOnly:true});
    try{
      time+=30;const [a,b]=await Promise.all([service.renew(s.token),make(second).renew(s.token)]);
      assert.equal([a,b].filter(Boolean).length,1);const next=a||b;assert.equal(await service.resolve(s.token,"admin"),null);assert.ok(await make(second).resolve(next.token,"admin"));assert.equal(await service.logout(s.token),true);assert.equal(await make(second).resolve(next.token,"admin"),null);
    }finally{second.close();}
    st.close();st=null;st=openSyntheticWorkforceSessionStore(file,{syntheticOnly:true});assert.equal(await make(st).resolve(s.token,"admin"),null);
  }finally{if(st)st.close();rmSync(dir,{recursive:true,force:true});}
  assert.throws(()=>openSyntheticWorkforceSessionStore("/var/lib/session.sqlite",{syntheticOnly:true}));
});
