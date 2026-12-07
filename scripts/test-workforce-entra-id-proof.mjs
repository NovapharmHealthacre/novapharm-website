import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import test from "node:test";
import { COGNITO_STAGING_ISSUER as issuer, COGNITO_STAGING_CLIENT_ID as clientId, verifyCognitoWorkforceIdToken as verify } from "../src/core/cognito-workforce-id-proof.mjs";
test("pinned workforce broker verifies only fresh Entra federated ID tokens", async()=>{
  const { publicKey, privateKey }=generateKeyPairSync("rsa",{modulusLength:2048});
  const jwk={...publicKey.export({format:"jwk"}),kid:"synthetic+key/id=",use:"sig",alg:"RS256"};
  const now=1796112000, nonce="n".repeat(43);
  const claims={iss:issuer,aud:clientId,token_use:"id",nonce,iat:now-10,exp:now+300,auth_time:now-20,sub:"01234567-89ab-cdef-0123-456789abcdef",email:"staff@example.test",name:"Synthetic Staff",identities:[{providerName:"EntraP1",providerType:"OIDC",userId:"synthetic-entra-subject"}]};
  const b64=x=>Buffer.from(JSON.stringify(x)).toString("base64url");
  const jwt=(data,key=privateKey,kid=jwk.kid)=>{const p=b64({alg:"RS256",kid})+"."+b64(data);return p+"."+sign("RSA-SHA256",Buffer.from(p),key).toString("base64url");};
  const fetchImplementation=async(url,opts)=>{assert.equal(url,issuer+"/.well-known/jwks.json");assert.equal(opts.redirect,"error");return {ok:true,text:async()=>JSON.stringify({keys:[jwk]})};};
  const config={nonce,now,fetchImplementation};
  const valid=await verify(jwt(claims),config);
  assert.equal(valid.provider,"entra-workforce-cognito");
  assert.equal(valid.providerSubject,"synthetic-entra-subject");
  assert.equal(Object.hasOwn(valid,"role"),false);
  // Microsoft Entra OIDC subject identifiers may be opaque base64url strings.
  const opaqueSubject = "abc_DEF-0123456789".padEnd(43,"x");
  const identity = userId => [{providerName:"EntraP1",providerType:"OIDC",userId}];
  const opaque = await verify(jwt({...claims,identities:identity(opaqueSubject)}),config);
  assert.equal(opaque.providerSubject,opaqueSubject);
  assert.equal(Object.hasOwn(opaque,"role"),false);
  for (const invalid of ["bad/subject","bad+subject","bad.subject","bad subject","short","x".repeat(129),123456,["abc_DEF"]]) {
    await assert.rejects(verify(jwt({...claims,identities:identity(invalid)}),config));
  }
  for(const patch of [{iss:"https://example.test"},{aud:"wrong-client"},{token_use:"access"},{nonce:"wrong"},{exp:now-1},{auth_time:now-301},{auth_time:undefined},{email:undefined},{identities:[]},{identities:[{providerName:"COGNITO",providerType:"Cognito",userId:"synthetic"}]}])await assert.rejects(verify(jwt({...claims,...patch}),config));
  for (const kid of ["different+key/id=", "bad key=", "bad=key", "x".repeat(129)]) {
    await assert.rejects(verify(jwt(claims,privateKey,kid),config));
  }
  await assert.rejects(verify(jwt(claims),{...config,nonce:undefined}));
  await assert.rejects(verify(jwt(claims,generateKeyPairSync("rsa",{modulusLength:2048}).privateKey),config));
});
