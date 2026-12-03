import test from "node:test";
import assert from "node:assert/strict";
import {portalModules} from "../src/core/portal-module-catalog.mjs";
import {createWorkforceModuleAuthorizationCandidate as make} from "../src/core/workforce-module-authorization-candidate.mjs";
const handle="A".repeat(43);
const roles=[["NovaPharm.Admin",["admin","employee","board"],"admin"],["NovaPharm.Board",["board"],"board"],["NovaPharm.Employee",["employee"],"employee"]];
const area={employee:"employee",executive:"board",admin:"admin"};
test("all 54 canonical modules, three workforce roles, read and mutation boundaries",async()=>{
 assert.equal(portalModules.length,54);
 for(const [role,scopes,short] of roles){
  const guard=make({resolveSession:async(h,s)=>h===handle&&scopes.includes(s)?{role,scopes}:null,isModuleAccepted:async()=>true});
  for(const m of portalModules){
   const expected=Object.hasOwn(area,m.area)&&m.releaseClassification==="informational_only"&&m.visibleInNavigation===true&&scopes.includes(area[m.area])&&m.authorisedRoles.includes(short);
   assert.equal(await guard({handle,moduleCode:m.code,operation:"read"}),expected,m.code+" "+role);
   for(const operation of ["write","delete","approve"])assert.equal(await guard({handle,moduleCode:m.code,operation}),false);
  }
 }
});
test("unaccepted modules, invalid session, unknown module and errors deny",async()=>{
 const input={handle,moduleCode:"admin.dashboard",operation:"read"},session={role:"NovaPharm.Admin",scopes:["admin"]};
 for(const [resolveSession,isModuleAccepted] of [[async()=>session,async()=>false],[async()=>null,async()=>true],[async()=>{throw Error()},async()=>true],[async()=>session,async()=>{throw Error()}],[async()=>({role:"NovaPharm.Employee",scopes:["admin"]}),async()=>true]])assert.equal(await make({resolveSession,isModuleAccepted})(input),false);
 const g=make({resolveSession:async()=>session,isModuleAccepted:async()=>true});
 assert.equal(await g({...input,moduleCode:"unknown"}),false);assert.equal(await g({...input,handle:"invalid"}),false);
});
