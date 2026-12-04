import test from "node:test";
import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { verifyCandidateIdentity, matchCandidateToCanonicalUser, createCandidateIdentityStore, createCandidateOAuthNonceIssuer } from "../src/core/portal-serverless-identity-broker.mjs";
const root=fileURLToPath(new URL("../",import.meta.url));
test("isolated Python session and infrastructure contracts execute in cross-estate CI",()=>{
 const r=spawnSync("python3",["-m","unittest","discover","-s","apps/portal-serverless-session-candidate","-p","test_*.py","-v"],{cwd:root,encoding:"utf8",env:{...process.env,CANDIDATE_ENABLED:"false",PYTHONDONTWRITEBYTECODE:"1"},timeout:30000});
 assert.equal(r.status,0,r.stderr||r.error?.message);
});
const tenant="aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",audience="bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",subject="cccccccc-cccc-cccc-cccc-cccccccccccc",now=1800000000,nonce="n".repeat(40);
const {privateKey,publicKey}=generateKeyPairSync("rsa",{modulusLength:2048});
const key={...publicKey.export({format:"jwk"}),kid:"test-key",alg:"RS256",use:"sig"};
const claims={iss:"https://login.microsoftonline.com/"+tenant+"/v2.0",tid:tenant,aud:audience,ver:"2.0",oid:subject,sub:"immutable-sub",nonce,acrs:["c1"],auth_time:now-10,iat:now-5,nbf:now-5,exp:now+300};
function jwt(changes={},header={}) {const a=Buffer.from(JSON.stringify({alg:"RS256",kid:"test-key",...header})).toString("base64url"),b=Buffer.from(JSON.stringify({...claims,...changes})).toString("base64url");return a+"."+b+"."+sign("RSA-SHA256",Buffer.from(a+"."+b),privateKey).toString("base64url");}
function opts(changes={}) {return {tenant,audience,authenticationContext:"c1",nonce,requestedRole:"employee",now,fetchImpl:async(url)=>{assert.equal(url,"https://login.microsoftonline.com/"+tenant+"/discovery/v2.0/keys");return {ok:true,text:async()=>JSON.stringify({keys:[key]})};},lookupGrant:async()=>({active:true,tenant,subject,roles:["employee"],evidenceId:"grant-1",expiresAt:now+30}),consumeNonce:async()=>true,...changes};}
test("signed Entra candidate requires scoped authoritative grant and one-use nonce",async()=>{
 const r=await verifyCandidateIdentity(jwt(),opts());assert.equal(r.role,"employee");assert.equal(r.subject,subject);assert.equal(r.mfaAt,now-10);assert.equal(r.authorityExpiresAt,now+30);
 const earlier=await verifyCandidateIdentity(jwt({exp:now+10}),opts());assert.equal(earlier.authorityExpiresAt,now+10);
 for(const changes of [{aud:"wrong"},{tid:"wrong"},{nonce:"bad"},{acrs:[]},{auth_time:now-301},{exp:now},{nbf:now+1},{oid:"email@example.com"}]) await assert.rejects(()=>verifyCandidateIdentity(jwt(changes),opts()));
 await assert.rejects(()=>verifyCandidateIdentity(jwt({}, {jku:"https://example.invalid"}),opts()));
 await assert.rejects(()=>verifyCandidateIdentity(jwt().slice(0,-10)+"aaaaaaaaaa",opts()));
 await assert.rejects(()=>verifyCandidateIdentity(jwt(),opts({consumeNonce:async()=>false})));
 await assert.rejects(()=>verifyCandidateIdentity(jwt(),opts({requestedRole:"admin"})));
 await assert.rejects(()=>verifyCandidateIdentity(jwt(),opts({lookupGrant:async()=>({active:false})})));
});
test("SSR adapter cannot grant a role, link by email or replace canonical SQL identity",()=>{
 const canonical={id:"sql-user-1",username:"internal-user",displayName:"Canonical",accessScopes:["employee","board"],mustChangePassword:false};
 const binding={tenant,subject,canonicalUsername:"internal-user",canonicalUserId:"sql-user-1",expiresAt:now+30,independentlyVerified:true,active:true};
 const candidate={tenant,subject,role:"employee",expiresAt:now+60};
 const p={canonical,binding,candidate,requiredRole:"employee",now};
 assert.deepEqual(matchCandidateToCanonicalUser(p).accessScopes,["employee"]);
 for(const x of [{candidate:{...candidate,subject:"wrong"}},{candidate:{...candidate,expiresAt:now}},{binding:{...binding,independentlyVerified:false}},{requiredRole:"admin"},{canonical:{...canonical,mustChangePassword:true}},{canonical:{...canonical,username:"other"}},{canonical:{...canonical,id:"different-id"}},{binding:{...binding,expiresAt:now}}]) assert.equal(matchCandidateToCanonicalUser({...p,...x}),null);
 assert.equal(matchCandidateToCanonicalUser({...p,requiredRole:"customer",candidate:{...candidate,role:"customer"},canonical:{...canonical,accessScopes:["customer"]}}),null);
});

test("durable identity store requires strongly consistent immutable grant and atomic browser-bound nonce",async()=>{
 const epoch="b".repeat(64),browserBinding="z".repeat(43),tableName="novapharm-isolated-portal-identity-candidate-123456789012";
 const key="grant#"+tenant+"#"+subject;
 const valid={identityKey:{S:key},tenant:{S:tenant},subject:{S:subject},active:{BOOL:true},recoveryEpoch:{S:epoch},expiresAt:{N:String(now+30)},evidenceId:{S:"grant-1"},roles:{SS:["employee"]}};
 const calls=[];let item=valid,consumed=false;
 const client={send:async command=>{const input=command.input;calls.push(input);
   if(command.constructor.name==="GetItemCommand")return {Item:item};
   if(consumed)throw Object.assign(new Error("condition"),{name:"ConditionalCheckFailedException"});
   consumed=true;return {};
 }};
 const store=createCandidateIdentityStore({client,tableName,epoch,browserBinding,requestedRole:"employee",clock:()=>now});
 assert.equal((await store.lookupGrant({tenant,subject})).roles[0],"employee");
 assert.equal(calls[0].ConsistentRead,true);assert.deepEqual(calls[0].Key,{identityKey:{S:key}});
 for(const patch of [{active:{BOOL:false}},{subject:{S:"wrong"}},{recoveryEpoch:{S:"c".repeat(64)}},{expiresAt:{N:String(now)}},{roles:{SS:["admin"]}},{expiresAt:{N:"1e20"}}]) {
   item={...valid,...patch};assert.equal(await store.lookupGrant({tenant,subject}),null);
 }
 item=valid;
 assert.equal(await store.consumeNonce({tenant,subject,nonce}),true);
 assert.equal(await store.consumeNonce({tenant,subject,nonce}),false);
 const del=calls.at(-1);
 assert.match(del.ConditionExpression,/browserHash = :browser/);assert.match(del.ConditionExpression,/expiresAt > :now/);
 assert.match(del.ConditionExpression,/recoveryEpoch = :epoch/);
 assert.deepEqual(del.ExpressionAttributeValues[":browser"],{S:createHash("sha256").update(browserBinding).digest("hex")});
 assert.ok(!JSON.stringify(del).includes(nonce));assert.ok(!JSON.stringify(del).includes(browserBinding));
 assert.throws(()=>createCandidateIdentityStore({client,tableName:"existing-commerce-table",epoch,browserBinding,requestedRole:"employee"}));
 const unavailable=createCandidateIdentityStore({client:{send:async()=>{throw new Error("private detail");}},tableName,epoch,browserBinding,requestedRole:"employee",clock:()=>now});
 await assert.rejects(()=>unavailable.consumeNonce({tenant,subject,nonce}),/candidate_identity_store_unavailable/);
});

test("server-side nonce issuer conditionally persists only a hashed, scoped, short-lived nonce",async()=>{
 const epoch="b".repeat(64),browserBinding="z".repeat(43),tableName="novapharm-isolated-portal-identity-candidate-123456789012";
 const calls=[];
 const client={send:async cmd=>{calls.push(cmd);return {};}};
 const options={client,tableName,epoch,browserBinding,requestedRole:"employee",clock:()=>now};
 const issuer=createCandidateOAuthNonceIssuer(options);
 const a=await issuer.issue({tenant}),b=await issuer.issue({tenant});
 assert.match(a.nonce,/^[A-Za-z0-9_-]{43}$/);
 assert.notEqual(a.nonce,b.nonce);
 assert.equal(a.expiresAt,now+300);
 assert.equal(calls[0].constructor.name,"PutItemCommand");
 const input=calls[0].input;
 assert.equal(input.ConditionExpression,"attribute_not_exists(identityKey)");
 assert.deepEqual(input.Item,{identityKey:{S:"nonce#"+createHash("sha256").update(epoch+":"+a.nonce).digest("hex")},tenant:{S:tenant},browserHash:{S:createHash("sha256").update(browserBinding).digest("hex")},role:{S:"employee"},recoveryEpoch:{S:epoch},expiresAt:{N:String(now+300)}});
 assert.ok(!JSON.stringify(input).includes(a.nonce));
 assert.ok(!JSON.stringify(input).includes(browserBinding));
 await assert.rejects(()=>issuer.issue({tenant:"invalid"}));
 assert.equal(calls.length,2);
 assert.throws(()=>createCandidateOAuthNonceIssuer({...options,tableName:"existing-commerce-table"}));
 await assert.rejects(()=>createCandidateOAuthNonceIssuer({...options,client:{send:async()=>{throw new Error("private detail");}}}).issue({tenant}),/candidate_identity_store_unavailable/);
 let time=now;
 await assert.rejects(()=>createCandidateOAuthNonceIssuer({...options,clock:()=>time,client:{send:async()=>{time+=300;}}}).issue({tenant}),/candidate_identity_denied/);
});
