import {portalModuleByCode} from "./portal-module-catalog.mjs";
const scopes=Object.freeze({employee:"employee",executive:"board",admin:"admin"});
// Source-only composition. The deployment must separately approve the data
// provider and exact route mapping. No automatic connection, migration or route.
export function createGovernedWorkforceModuleReadCandidate({runtime,readSnapshot}={}){
 if(typeof runtime?.authorizeRead!=="function"||typeof readSnapshot!=="function")throw new TypeError("Trusted runtime and reviewed read service required");
 return async function read(request,code){
  try{
   const m=typeof code==="string"?portalModuleByCode.get(code):null;
   if(request?.method!=="GET"||!m||!Object.hasOwn(scopes,m.area)||m.visibleInNavigation!==true||m.releaseClassification!=="informational_only")return null;
   if(await runtime.authorizeRead(request,m.code)!==true)return null;
   // Narrow scope to the authorized area; never take scopes or customer ID from
   // the request. This is a read-only service context, not a general identity.
   const ctx=Object.freeze({accessType:"workforce",accessScopes:Object.freeze([scopes[m.area]])});
   const snapshot=await readSnapshot(m.code,ctx);
   if(snapshot?.module?.code!==m.code||snapshot.readOnly!==true||!Array.isArray(snapshot.actions)||snapshot.actions.length!==0)return null;
   // Revalidate after potentially slow reads, before returning the result.
   if(await runtime.authorizeRead(request,m.code)!==true)return null;
   return snapshot;
  }catch{return null;}
 };
}
// Explicit composition with the existing domain service. Import only after the
// caller's authorization succeeds. Deployment must supply an accepted DB runtime.
export function createEnterpriseDomainReadCandidate(runtime){
 return createGovernedWorkforceModuleReadCandidate({runtime,readSnapshot:async(code,context)=>{
  const {enterpriseModuleSnapshot}=await import("./enterprise-domain-service.mjs");
  return enterpriseModuleSnapshot(code,context);
 }});
}
