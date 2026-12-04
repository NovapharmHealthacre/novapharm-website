import { portalModuleByCode } from "./portal-module-catalog.mjs";
// Candidate guard for workforce reads only; customer authorization stays separate.
// A trusted acceptance adapter must establish current operational approval per module.
// Never derive acceptance, role or scope from request fields or browser claims.
const areaScope=Object.freeze({employee:"employee",executive:"board",admin:"admin"});
const roleName=Object.freeze({"NovaPharm.Admin":"admin","NovaPharm.Board":"board","NovaPharm.Employee":"employee"});
export function createWorkforceModuleAuthorizationCandidate({resolveSession,isModuleAccepted}={}){
  if(typeof resolveSession!=="function"||typeof isModuleAccepted!=="function")throw new TypeError("Trusted session and acceptance adapters required");
  return async function authorize({handle,moduleCode,operation}={}){
    try{
      if(operation!=="read"||typeof handle!=="string"||! /^[A-Za-z0-9_-]{43}$/.test(handle)||
         typeof moduleCode!=="string")return false;
      const m=portalModuleByCode.get(moduleCode);
      if(!m||!Object.hasOwn(areaScope,m.area)||m.releaseClassification!=="informational_only"||m.visibleInNavigation!==true)return false;
      const scope=areaScope[m.area],s=await resolveSession(handle,scope);
      if(!s||!Object.hasOwn(roleName,s.role)||!Array.isArray(s.scopes)||!s.scopes.includes(scope)||
         !m.authorisedRoles.includes(roleName[s.role]))return false;
      if(await isModuleAccepted(m.code,roleName[s.role])!==true)return false;
      // Approval lookup can outlive the session or race with revocation.
      const current=await resolveSession(handle,scope);
      return Boolean(current&&current.role===s.role&&Array.isArray(current.scopes)&&current.scopes.includes(scope));
    }catch{return false;}
  };
}
