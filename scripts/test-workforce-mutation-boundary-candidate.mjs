import test from "node:test";
import assert from "node:assert/strict";
import { createWorkforceMutationGuard, issueWorkforceCsrfCandidate } from "../src/core/workforce-mutation-boundary-candidate.mjs";
const origin = "https://portal.example.test";
const handle = "A".repeat(43), other = "B".repeat(43);
const csrf = issueWorkforceCsrfCandidate(), second = issueWorkforceCsrfCandidate();
const active = new Map([[handle,csrf.digest],[other,second.digest]]);
const guard = createWorkforceMutationGuard({origin,readActiveCsrfDigest:async h=>active.get(h)});
function req(overrides={},method="POST") {
  const h=new Headers({origin,"sec-fetch-site":"same-origin","content-type":"application/json","x-np-workforce-csrf":csrf.token});
  for(const [k,v] of Object.entries(overrides)) { if(v===null)h.delete(k);else h.set(k,v); }
  return {method,headers:h};
}
test("fresh tokens and digests are independent",()=>{assert.notEqual(csrf.token,second.token);assert.match(csrf.digest,/^[a-f0-9]{64}$/);assert.equal(csrf.token.length,43);});
test("configuration refuses noncanonical or insecure origins",()=>{for(const o of ["http://portal.example.test","https://portal.example.test/","https://user@portal.example.test","https://portal.example.test/path","null"])assert.throws(()=>createWorkforceMutationGuard({origin:o,readActiveCsrfDigest:async()=>null}));});
test("accepts same-origin active-session JSON mutations",async()=>{for(const method of ["POST","PUT","PATCH","DELETE"])assert.equal(await guard(req({},method),handle),true);});
test("denies absent, opaque, sibling, suffix, or combined origin",async()=>{for(const o of [null,"null","https://sibling.example.test",origin+".evil.test",origin+", https://evil.test"])assert.equal(await guard(req({origin:o}),handle),false);});
test("denies cross-site and same-site fetch metadata",async()=>{for(const v of ["cross-site","same-site","none"])assert.equal(await guard(req({"sec-fetch-site":v}),handle),false);});
test("denies unsafe content types and non-mutations",async()=>{for(const v of [null,"text/plain","application/x-www-form-urlencoded","multipart/form-data"])assert.equal(await guard(req({"content-type":v}),handle),false);assert.equal(await guard(req({},"GET"),handle),false);});
test("denies missing, incorrect, or duplicated CSRF token",async()=>{for(const v of [null,second.token,csrf.token+", "+csrf.token])assert.equal(await guard(req({"x-np-workforce-csrf":v}),handle),false);});
test("denies another session and unknown handle",async()=>{assert.equal(await guard(req(),other),false);assert.equal(await guard(req(),"C".repeat(43)),false);});
test("denies revoked or rotated session and adapter failures",async()=>{const local=new Map([[handle,csrf.digest]]);const g=createWorkforceMutationGuard({origin,readActiveCsrfDigest:async h=>local.get(h)});local.delete(handle);assert.equal(await g(req(),handle),false);const bad=createWorkforceMutationGuard({origin,readActiveCsrfDigest:async()=>{throw Error("offline");}});assert.equal(await bad(req(),handle),false);});
test("allows absent fetch metadata only with explicit correct origin and token",async()=>{assert.equal(await guard(req({"sec-fetch-site":null}),handle),true);assert.equal(await guard(req({"sec-fetch-site":null,origin:null}),handle),false);});
