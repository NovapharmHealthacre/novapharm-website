import test from "node:test";
import assert from "node:assert/strict";
import {generateKeyPairSync,sign,verify,constants} from "node:crypto";
import {createGraphCertificateTokenCandidate,createExactMicrosoftSignInCorrelationCandidate} from "../src/core/workforce-oauth-correlation-candidate.mjs";
const now=1796200000,tenantId="11111111-1111-4111-8111-111111111111",clientId="22222222-2222-4222-8222-222222222222",objectId="33333333-3333-4333-8333-333333333333",appId="44444444-4444-4444-8444-444444444444";
const query={tenantId,objectId,exchangeId:"h".repeat(43),providerSubject:"fixture-subject",tokenIdentifier:"signed-uti-fixture"};
const key=generateKeyPairSync("rsa",{modulusLength:2048});
const signAssertion=bytes=>sign("sha256",bytes,{key:key.privateKey,padding:constants.RSA_PKCS1_PSS_PADDING,saltLength:32});
test("pinned certificate OAuth request and actual PS256 assertion verification",async()=>{
 let calls=0;const ids=new Set();
 const get=createGraphCertificateTokenCandidate({tenantId,clientId,certificateSha256:"x".repeat(43),signAssertion,clock:()=>now,fetchImplementation:async(url,o)=>{
  calls++;assert.equal(url,"https://login.microsoftonline.com/"+tenantId+"/oauth2/v2.0/token");assert.equal(o.redirect,"error");assert.equal(o.method,"POST");
  const body=new URLSearchParams(o.body);assert.equal(body.get("scope"),"https://graph.microsoft.com/.default");assert.equal(body.get("grant_type"),"client_credentials");assert.equal(body.has("client_secret"),false);
  const [h,p,s]=body.get("client_assertion").split("."),header=JSON.parse(Buffer.from(h,"base64url")),payload=JSON.parse(Buffer.from(p,"base64url"));
  assert.equal(header.alg,"PS256");assert.equal(header["x5t#S256"],"x".repeat(43));assert.equal(payload.aud,url);assert.equal(payload.iss,clientId);assert.equal(payload.sub,clientId);assert.equal(payload.exp,now+120);assert(!ids.has(payload.jti));ids.add(payload.jti);
  assert(verify("sha256",Buffer.from(h+"."+p),{key:key.publicKey,padding:constants.RSA_PKCS1_PSS_PADDING,saltLength:32},Buffer.from(s,"base64url")));
  return {ok:true,text:async()=>JSON.stringify({access_token:"fixture-access-token-only",token_type:"Bearer",expires_in:3600})};
 }});
 await assert.rejects(()=>get({tenantId,resource:"https://example.test"}));assert.equal(calls,0);
 for(let i=0;i<2;i++)assert.equal(await get({tenantId,resource:"https://graph.microsoft.com"}),"fixture-access-token-only");
 const bad=createGraphCertificateTokenCandidate({tenantId,clientId,certificateSha256:"x".repeat(43),signAssertion,clock:()=>now,fetchImplementation:async()=>({ok:false})});
 await assert.rejects(()=>bad({tenantId,resource:"https://graph.microsoft.com"}));
});
const event={id:"signin-fixture",correlationId:"55555555-5555-4555-8555-555555555555",uniqueTokenIdentifier:query.tokenIdentifier,userId:objectId,appId,homeTenantId:tenantId,isInteractive:true,status:{errorCode:0},createdDateTime:new Date((now-20)*1000).toISOString()};
test("exact signed UTI only; beta off by default; ambiguous, incomplete and wrong identity logs deny",async()=>{
 let calls=0;const make=(data,allow=true)=>createExactMicrosoftSignInCorrelationCandidate({tenantId,appId,allowBetaMfaEvidence:allow,clock:()=>now,getGraphToken:async()=>"fixture-access-token-only",fetchImplementation:async(url,o)=>{calls++;const u=new URL(url);assert.equal(u.origin,"https://graph.microsoft.com");assert.equal(u.pathname,"/beta/auditLogs/signIns");assert.equal(o.redirect,"error");assert(u.searchParams.get("$filter").includes(objectId));return {ok:true,text:async()=>JSON.stringify(data)};}});
 assert.equal(await make({value:[event]},false)(query),null);assert.equal(calls,0);
 const found=await make({value:[event]})(query);assert.equal(found.signInId,event.id);assert.equal(found.tokenIdentifier,query.tokenIdentifier);
 for(const data of [{value:[]},{value:[event,event]},{value:[event],"@odata.nextLink":"https://example.test"},{value:[{...event,uniqueTokenIdentifier:"wrong-uti"}]},{value:[{...event,userId:tenantId}]},{value:[{...event,isInteractive:false}]},{value:[{...event,status:{errorCode:1}}]},{value:[{...event,createdDateTime:new Date((now-301)*1000).toISOString()}]}])assert.equal(await make(data)(query),null);
 assert.equal(await make({value:[event]})({...query,tokenIdentifier:null}),null);
});
