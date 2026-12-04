import test from "node:test";
import assert from "node:assert/strict";
import { createWorkforceSessionCandidate, workforceSessionCookie, clearWorkforceSessionCookie } from "../src/core/workforce-session-candidate.mjs";
const tenantId="11111111-1111-4111-8111-111111111111",objectId="22222222-2222-4222-8222-222222222222";
const policy={tenantId,entraIssuer:"https://login.microsoftonline.com/"+tenantId+"/v2.0",entraAudience:"33333333-3333-4333-8333-333333333333",brokerIssuer:"https://cognito-idp.eu-north-1.amazonaws.com/eu-north-1_Synthetic"};
function fixture(role="NovaPharm.Admin"){
  let now=100000, proof={tenantId,objectId,issuer:policy.entraIssuer,audience:policy.entraAudience,brokerIssuer:policy.brokerIssuer,brokerSubject:"synthetic-broker",providerSubject:"synthetic-entra",provider:"EntraP1",roles:[role],mfaVerified:true,authTime:now-10,mfaTime:now-10,expiresAt:now+300,exchangeId:"a".repeat(43)};
  let approval={binding:[tenantId,objectId,policy.brokerIssuer,proof.brokerSubject,proof.providerSubject],role,status:"active",expiresAt:now+40000,version:"v1"};
  const records=new Map(),used=new Set(),families=new Map(),revoked=new Set();
  const store={
    async consumeAndInsert(e,k,r){if(used.has(e)||records.has(k))return false;used.add(e);families.set(k,r.family);records.set(k,structuredClone(r));return true;},
    async read(k){const r=records.get(k);return r&&!revoked.has(r.family)?structuredClone(r):undefined;},
    async rotate(k,old,next,r,at){const current=records.get(k);if(!current||JSON.stringify(current)!==JSON.stringify(old)||current.revoked||revoked.has(current.family)||at>=current.idleUntil||at>=current.absoluteUntil||records.has(next))return false;records.delete(k);families.set(next,r.family);records.set(next,structuredClone(r));return true;},
    async revokeFamilyByHandle(k){const family=families.get(k);if(!family)return false;revoked.add(family);for(const [key,r] of records)if(r.family===family)records.delete(key);return true;}
  };
  const service=createWorkforceSessionCandidate({policy,verifyExchange:async()=>proof,readApproval:async()=>approval,store,clock:()=>now});
  return {service,store,records,proof,approval,advance:n=>{now+=n}};
}
test("independent verified identity and matching approval grant only workforce scopes",async()=>{
  const f=fixture(),s=await f.service.issue("opaque exchange");
  assert.ok(s);assert.equal(s.session.role,"NovaPharm.Admin");
  assert.ok(await f.service.resolve(s.token,"admin"));assert.equal(await f.service.resolve(s.token,"customer"),null);
  assert.equal([...f.records.keys()].includes(s.token),false);
  assert.equal(Object.hasOwn(s.session,"token"),false);
});
test("employee cannot access admin, board or customer",async()=>{
  const f=fixture("NovaPharm.Employee"),s=await f.service.issue("exchange");
  assert.ok(await f.service.resolve(s.token,"employee"));
  for(const scope of ["admin","board","customer"])assert.equal(await f.service.resolve(s.token,scope),null);
});
test("wrong issuer, audience, tenant, subject, provider, missing or forged role, missing or stale MFA deny",async()=>{
  for(const patch of [{issuer:"https://example.test"},{audience:"wrong"},{tenantId:"wrong"},{objectId:"wrong"},{brokerIssuer:"https://example.test"},{brokerSubject:"other-subject"},{providerSubject:"other-subject"},{provider:"COGNITO"},{roles:[]},{roles:["admin"]},{roles:["NovaPharm.Admin","NovaPharm.Employee"]},{roles:["toString"]},{mfaVerified:false},{mfaTime:99699},{authTime:99699},{expiresAt:99999},{exchangeId:"bad"}]){
    const f=fixture();Object.assign(f.proof,patch);assert.equal(await f.service.issue("exchange"),null,JSON.stringify(patch));
  }
});
test("approval is separate from sign-in and binds immutable identity",async()=>{
  for(const patch of [{status:"disabled"},{role:"NovaPharm.Employee"},{binding:[]},{expiresAt:99999},{version:""}]){
    const f=fixture();Object.assign(f.approval,patch);assert.equal(await f.service.issue("exchange"),null);
  }
});
test("atomic exchange replay admits exactly one issuance",async()=>{
  const f=fixture();const r=await Promise.all([f.service.issue("exchange"),f.service.issue("exchange")]);assert.equal(r.filter(Boolean).length,1);
});
test("session persists across service instances using same store; renewal rotates and old token fails",async()=>{
  const f=fixture(),s=await f.service.issue("exchange");
  const other=createWorkforceSessionCandidate({policy,verifyExchange:async()=>f.proof,readApproval:async()=>f.approval,store:f.store,clock:()=>100100});
  assert.ok(await other.resolve(s.token,"admin"));
  f.advance(100);const results=await Promise.all([f.service.renew(s.token),f.service.renew(s.token)]);
  assert.equal(results.filter(Boolean).length,1);const next=results.find(Boolean);
  assert.equal(await f.service.resolve(s.token,"admin"),null);assert.ok(await f.service.resolve(next.token,"admin"));
  assert.equal(next.session.absoluteUntil,s.session.absoluteUntil);
  assert.equal(await f.service.logout(next.token),true);assert.equal(await f.service.resolve(next.token,"admin"),null);
});
test("idle and absolute expiry, approval revocation and version changes deny",async()=>{
  let f=fixture(),s=await f.service.issue("exchange");f.advance(900);assert.equal(await f.service.resolve(s.token,"admin"),null);
  f=fixture();s=await f.service.issue("exchange");f.approval.version="v2";assert.equal(await f.service.resolve(s.token,"admin"),null);
  f=fixture();s=await f.service.issue("exchange");f.approval.status="disabled";assert.equal(await f.service.renew(s.token),null);
  f=fixture();s=await f.service.issue("exchange");f.approval.expiresAt=100001;f.advance(1);assert.equal(await f.service.resolve(s.token,"admin"),null);
  f=fixture();s=await f.service.issue("exchange");for(let i=0;i<35;i++){f.advance(800);s=await f.service.renew(s.token);assert.ok(s);}f.advance(800);assert.equal(await f.service.renew(s.token),null);
});
test("store/verification failures deny and cookies have secure attributes",async()=>{
  const f=fixture();f.store.consumeAndInsert=async()=>{throw Error("unavailable")};assert.equal(await f.service.issue("exchange"),null);
  assert.throws(()=>createWorkforceSessionCandidate({policy}));
  assert.throws(()=>workforceSessionCookie("bad",900));
  assert.throws(()=>workforceSessionCookie("a".repeat(43),901));
  const cookie=workforceSessionCookie("a".repeat(43),900);
  for(const part of ["__Host-","Path=/","Secure","HttpOnly","SameSite=Strict","Max-Age=900"])assert.ok(cookie.includes(part));
  assert.ok(clearWorkforceSessionCookie.includes("Max-Age=0"));
});

test("logout revokes rotated family and cannot race into an authenticated successor",async()=>{
  let f=fixture(),s=await f.service.issue("exchange"),next=await f.service.renew(s.token);
  assert.ok(next);assert.equal(await f.service.logout(s.token),true);assert.equal(await f.service.resolve(next.token,"admin"),null);
  f=fixture();s=await f.service.issue("exchange");const [renewed,loggedOut]=await Promise.all([f.service.renew(s.token),f.service.logout(s.token)]);
  assert.equal(loggedOut,true);if(renewed)assert.equal(await f.service.resolve(renewed.token,"admin"),null);
  assert.equal(await f.service.resolve(s.token,"admin"),null);
});

test("slow authority lookup cannot return expired or concurrently revoked sessions",async()=>{
  let f=fixture(),s=await f.service.issue("exchange");
  let now=100000;
  let other=createWorkforceSessionCandidate({policy,verifyExchange:async()=>f.proof,readApproval:async()=>{now+=900;return f.approval;},store:f.store,clock:()=>now});
  assert.equal(await other.resolve(s.token,"admin"),null);
  f=fixture();s=await f.service.issue("exchange");
  other=createWorkforceSessionCandidate({policy,verifyExchange:async()=>f.proof,readApproval:async()=>{await f.service.logout(s.token);return f.approval;},store:f.store,clock:()=>100000});
  assert.equal(await other.resolve(s.token,"admin"),null);
});
