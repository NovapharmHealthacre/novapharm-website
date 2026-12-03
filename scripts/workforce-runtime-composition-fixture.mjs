import assert from "node:assert/strict";
import {generateKeyPairSync,sign} from "node:crypto";
import {createWorkforceRuntimeCandidate} from "../src/core/workforce-runtime-composition-candidate.mjs";
import {portalModules} from "../src/core/portal-module-catalog.mjs";
import {COGNITO_STAGING_ISSUER,COGNITO_STAGING_CLIENT_ID} from "../src/core/cognito-workforce-id-proof.mjs";

// Called only by the disposable SQL engine test, with two independent runtime pools.
export async function verifyComposedRuntime(providerA,providerB){
 let now=100000;
 const tenantId="11111111-1111-4111-8111-111111111111",objectId="22222222-2222-4222-8222-222222222222",aud="33333333-3333-4333-8333-333333333333";
 const policy={tenantId,entraAudience:aud,entraIssuer:"https://login.microsoftonline.com/"+tenantId+"/v2.0",brokerIssuer:COGNITO_STAGING_ISSUER};
 const n="n".repeat(43),b="b".repeat(43),handle="h".repeat(43),subject="synthetic-subject",brokerSubject="synthetic-broker";
 const kp=generateKeyPairSync("rsa",{modulusLength:2048});
 const jwk={...kp.publicKey.export({format:"jwk"}),kid:"runtime-fixture",use:"sig",alg:"RS256"};
 const enc=x=>Buffer.from(JSON.stringify(x)).toString("base64url");
 function jwt(p){const msg=enc({alg:"RS256",kid:"runtime-fixture"})+"."+enc(p);return msg+"."+sign("RSA-SHA256",Buffer.from(msg),kp.privateKey).toString("base64url");}
 const entra={iss:policy.entraIssuer,aud,tid:tenantId,oid:objectId,sub:subject,ver:"2.0",nonce:n,roles:["NovaPharm.Admin"],iat:now-5,nbf:now-5,exp:now+300,auth_time:now-10};
 const broker={iss:COGNITO_STAGING_ISSUER,aud:COGNITO_STAGING_CLIENT_ID,token_use:"id",nonce:b,sub:brokerSubject,iat:now-5,exp:now+200,auth_time:now-10,email:"fixture@example.test",identities:[{providerName:"EntraP1",providerType:"OIDC",userId:subject}]};
 const binding=[tenantId,objectId,policy.brokerIssuer,brokerSubject,subject];
 const exchange={handle,stateVerified:true,pkceVerified:true,entraNonce:n,brokerNonce:b,entraToken:jwt(entra),brokerToken:jwt(broker)};
 let assignment={binding,role:"NovaPharm.Admin",status:"active",version:"assignment-v1",verifiedAt:now};
 let approval={binding,role:"NovaPharm.Admin",status:"active",version:"approval-v1",expiresAt:now+3600};
 let mfa=true,accepted=true,providerError=false;
 const options={policy,loadExchange:async h=>h===handle?exchange:null,readMfaEvidence:async q=>({...q,verified:mfa,mfaTime:now-10}),readCurrentAssignment:async()=>{if(providerError)throw Error("unavailable");return assignment;},readIndependentApproval:async()=>approval,isModuleAccepted:async()=>accepted,clock:()=>now,
 fetchImplementation:async url=>{assert.ok([policy.entraIssuer.replace("/v2.0","/discovery/v2.0/keys"),COGNITO_STAGING_ISSUER+"/.well-known/jwks.json"].includes(url));return {ok:true,text:async()=>JSON.stringify({keys:[jwk]})};}};
 const a=createWorkforceRuntimeCandidate({...options,sqlProvider:providerA}),c=createWorkforceRuntimeCandidate({...options,sqlProvider:providerB});
 const req=(cookie,method="GET")=>({method,headers:new Headers(cookie?{cookie}:{})});
 mfa=false;assert.equal(await a.issueFromVerifiedCallback(handle),null);mfa=true;
 const issued=await a.issueFromVerifiedCallback(handle);assert.ok(issued);assert.equal(issued.cacheControl,"no-store");
 assert.match(issued.setCookie,/^__Host-np_workforce_session=[A-Za-z0-9_-]{43}; Path=\/; Secure; HttpOnly; SameSite=Strict; Max-Age=900$/);
 const cookie=issued.setCookie.split(";")[0];
 assert.equal(await c.issueFromVerifiedCallback(handle),null);
 assert.equal(portalModules.length,54);
 for(const module of portalModules){
  const expected=["employee","executive","admin"].includes(module.area)&&module.releaseClassification==="informational_only"&&module.visibleInNavigation===true&&module.authorisedRoles.includes("admin");
  assert.equal(await c.authorizeRead(req(cookie),module.code),expected,module.code);
  assert.equal(await c.authorizeRead(req(cookie,"POST"),module.code),false,module.code);
 }
 assert.equal(await c.authorizeRead(req(cookie+"; "+cookie),"admin.dashboard"),false);
 assert.equal(await c.authorizeRead(req(null),"admin.dashboard"),false);
 assert.equal(await c.authorizeRead(req(cookie),"unknown"),false);
 accepted=false;assert.equal(await c.authorizeRead(req(cookie),"admin.dashboard"),false);accepted=true;
 providerError=true;assert.equal(await c.authorizeRead(req(cookie),"admin.dashboard"),false);providerError=false;
 const saved=assignment;
 assignment={...saved,binding:[...binding.slice(0,4),"other-subject"]};assert.equal(await c.authorizeRead(req(cookie),"admin.dashboard"),false);
 assignment={...saved,role:"NovaPharm.Employee"};assert.equal(await c.authorizeRead(req(cookie),"admin.dashboard"),false);
 assignment={...saved,verifiedAt:now-61};assert.equal(await c.authorizeRead(req(cookie),"admin.dashboard"),false);
 assignment={...saved,version:"assignment-v2"};assert.equal(await c.authorizeRead(req(cookie),"admin.dashboard"),false);
 assignment=saved;
 approval={...approval,status:"revoked"};assert.equal(await c.authorizeRead(req(cookie),"admin.dashboard"),false);
 console.log("Composed signed identity, durable SQL session and all 54 module read/write boundaries passed (synthetic authorities)");
}
