import test from "node:test";
import assert from "node:assert/strict";
import {createMicrosoftWorkforceEvidenceCandidate as make} from "../src/core/workforce-microsoft-evidence-candidate.mjs";
import {createGovernedWorkforceModuleReadCandidate as dispatcher} from "../src/core/workforce-module-read-candidate.mjs";
import {portalModules} from "../src/core/portal-module-catalog.mjs";
import {createWorkforceModuleAuthorizationCandidate} from "../src/core/workforce-module-authorization-candidate.mjs";
const now=1796200000,iso=t=>new Date(t*1000).toISOString(),tenantId="11111111-1111-4111-8111-111111111111",objectId="22222222-2222-4222-8222-222222222222",appId="33333333-3333-4333-8333-333333333333",resourceServicePrincipalId="44444444-4444-4444-8444-444444444444";
const roleIds={"NovaPharm.Admin":"55555555-5555-4555-8555-555555555555","NovaPharm.Board":"66666666-6666-4666-8666-666666666666","NovaPharm.Employee":"77777777-7777-4777-8777-777777777777"};
const binding=[tenantId,objectId,"broker","broker-sub","provider-sub"],query={tenantId,objectId,providerSubject:"provider-sub",tokenIdentifier:"fixture-uti-123456",exchangeId:"h".repeat(43)};
const corr={...query,signInId:"sign-in-fixture",correlationId:"88888888-8888-4888-8888-888888888888",boundAt:now-20};
const entry={principalId:objectId,resourceId:resourceServicePrincipalId,principalType:"User",id:"assignment-fixture",appRoleId:roleIds["NovaPharm.Admin"],createdDateTime:iso(now-100)};
const user={id:objectId,accountEnabled:true,userType:"Member"};
const event={id:corr.signInId,uniqueTokenIdentifier:query.tokenIdentifier,correlationId:corr.correlationId,userId:objectId,appId,homeTenantId:tenantId,isInteractive:true,status:{errorCode:0},authenticationRequirement:"multiFactorAuthentication",createdDateTime:iso(now-20),authenticationDetails:[{succeeded:true,authenticationStepRequirement:"Multi-factor authentication",authenticationStepResultDetail:"MFA successfully completed",authenticationStepDateTime:iso(now-10)}]};
function fixture({u=user,a={value:[entry]},e=event,c=corr,allow=true,failed=false}={}){
 const calls=[];
 const adapter=make({tenantId,appId,resourceServicePrincipalId,roleIds,allowBetaMfaEvidence:allow,clock:()=>now,readExchangeCorrelation:async()=>c,getGraphToken:async()=> "synthetic-token-not-a-secret",fetchImplementation:async(url,options)=>{
 calls.push(url);assert.equal(new URL(url).origin,"https://graph.microsoft.com");assert.equal(options.method,"GET");assert.equal(options.redirect,"error");
 const value=url.includes("/appRoleAssignments")?a:url.includes("/users/")?u:e;
 return {ok:!failed,text:async()=>JSON.stringify(value)};
 }});
 return {adapter,calls};
}
test("direct current assignment only; disabled, group, stale, pagination and mismatched assignment deny",async()=>{
 let f=fixture();let result=await f.adapter.readCurrentAssignment(binding);assert.equal(result.role,"NovaPharm.Admin");assert.equal(result.verifiedAt,now);
 assert.notEqual((await fixture({a:{value:[{...entry,id:"new-assignment"}]}}).adapter.readCurrentAssignment(binding)).version,result.version);
 for(const patch of [{u:{...user,accountEnabled:false}},{u:{...user,userType:"Guest"}},{a:{value:[{...entry,principalType:"Group"}]}},{a:{value:[{...entry,resourceId:tenantId}]}},{a:{value:[entry,entry]}},{a:{value:[entry],"@odata.nextLink":"https://example.test"}},{a:{value:[]}},{failed:true}])assert.equal(await fixture(patch).adapter.readCurrentAssignment(binding),null);
 assert.equal(await f.adapter.readCurrentAssignment([appId,...binding.slice(1)]),null);
});
test("MFA only exact correlated fresh performed step; beta disabled by default for release",async()=>{
 assert.equal((await fixture().adapter.readMfaEvidence(query)).mfaTime,now-10);
 let f=fixture({allow:false});assert.equal(await f.adapter.readMfaEvidence(query),null);assert.equal(f.calls.length,0);
 for(const patch of [{c:{...corr,exchangeId:"x".repeat(43)}},{c:{...corr,boundAt:now-301}},{e:{...event,userId:tenantId}},{e:{...event,appId:tenantId}},{e:{...event,correlationId:appId}},{e:{...event,uniqueTokenIdentifier:"wrong-token-identifier"}},{e:{...event,authenticationDetails:[]}},{e:{...event,authenticationDetails:[{...event.authenticationDetails[0],authenticationStepResultDetail:"MFA requirement satisfied by claim in the token"}]}},{e:{...event,authenticationDetails:[{...event.authenticationDetails[0],authenticationStepDateTime:iso(now-301)}]}},{failed:true}])assert.equal(await fixture(patch).adapter.readMfaEvidence(query),null);
});
test("module dispatch denies customer, hidden, writes, unavailable and changed entitlement; scopes are server derived",async()=>{
 let reads=0,allowed=true,withdraw=false;const d=dispatcher({runtime:{authorizeRead:async()=>allowed},readSnapshot:async(code,ctx)=>{reads++;const m=portalModules.find(x=>x.code===code);assert.deepEqual(ctx.accessScopes,[{employee:"employee",executive:"board",admin:"admin"}[m.area]]);assert.equal(Object.hasOwn(ctx,"customerId"),false);if(withdraw)allowed=false;return {module:{code},readOnly:true,actions:[]};}});
 for(const m of portalModules){const expected=m.area!=="customer"&&m.visibleInNavigation&&m.releaseClassification==="informational_only";assert.equal(Boolean(await d({method:"GET",customerId:"forged",accessScopes:["admin"]},m.code)),expected);assert.equal(await d({method:"POST"},m.code),null);}
 assert.equal(await d({method:"GET"},"unknown"),null);
 const before=reads;allowed=false;assert.equal(await d({method:"GET"},"admin.dashboard"),null);assert.equal(reads,before);
 allowed=true;withdraw=true;assert.equal(await d({method:"GET"},"admin.dashboard"),null);
 const unsafe=dispatcher({runtime:{authorizeRead:async()=>true},readSnapshot:async()=>({module:{code:"admin.dashboard"},readOnly:false,actions:[]})});assert.equal(await unsafe({method:"GET"},"admin.dashboard"),null);
});

test("concurrent canonical 54-module matrix uses actual workforce guard and governed dispatcher",async()=>{
 const area={employee:"employee",executive:"board",admin:"admin"},handle="A".repeat(43);
 const roles=[["NovaPharm.Admin",["admin","employee","board"],"admin"],["NovaPharm.Board",["board"],"board"],["NovaPharm.Employee",["employee"],"employee"]];
 assert.equal(portalModules.length,54);
 for(const [role,scopes,short] of roles){
  let active=true,reads=0;
  const authorize=createWorkforceModuleAuthorizationCandidate({resolveSession:async(h,scope)=>active&&h===handle&&scopes.includes(scope)?{role,scopes}:null,isModuleAccepted:async()=>true});
  const d=dispatcher({runtime:{authorizeRead:async(request,code)=>authorize({handle,moduleCode:code,operation:"read"})},readSnapshot:async(code,ctx)=>{
   reads++;const m=portalModules.find(x=>x.code===code);assert.deepEqual(ctx.accessScopes,[area[m.area]]);assert.equal(Object.hasOwn(ctx,"customerId"),false);return {module:{code},readOnly:true,actions:[]};
  }});
  const expected=portalModules.map(m=>Object.hasOwn(area,m.area)&&m.visibleInNavigation===true&&m.releaseClassification==="informational_only"&&scopes.includes(area[m.area])&&m.authorisedRoles.includes(short));
  const results=await Promise.all(portalModules.map(m=>d({method:"GET",accessScopes:["admin"],customerId:"untrusted"},m.code)));
  assert.deepEqual(results.map(Boolean),expected);assert.equal(reads,expected.filter(Boolean).length);
  active=false;
  assert.ok((await Promise.all(portalModules.map(m=>d({method:"GET"},m.code)))).every(x=>x===null));
 }
});
test("module approval cannot outlive session revocation",async()=>{
 const handle="A".repeat(43);let active=true;
 const authorize=createWorkforceModuleAuthorizationCandidate({resolveSession:async()=>active?{role:"NovaPharm.Admin",scopes:["admin"]}:null,isModuleAccepted:async()=>{active=false;return true;}});
 assert.equal(await authorize({handle,moduleCode:"admin.dashboard",operation:"read"}),false);
});
