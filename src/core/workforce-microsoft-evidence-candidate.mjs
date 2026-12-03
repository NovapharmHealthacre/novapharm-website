import {createHash} from "node:crypto";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const HANDLE=/^[A-Za-z0-9_-]{43}$/;
const ID=/^[A-Za-z0-9_-]{8,256}$/;
const UTI=/^[A-Za-z0-9_+/-]{8,256}={0,2}$/;
const ROLES=["NovaPharm.Admin","NovaPharm.Board","NovaPharm.Employee"];
const equal=(a,b)=>typeof a==="string"&&a.toLowerCase()===b;
const unix=s=>typeof s==="string"?Math.floor(Date.parse(s)/1000):NaN;
const validTime=t=>Number.isSafeInteger(t)&&t>=0;
const fresh=(t,now,age)=>validTime(t)&&validTime(now)&&t<=now&&now-t<=age;

// Candidate only. Token acquisition and exchange-to-sign-in correlation are
// trusted server dependencies, not HTTP request parameters. No Graph grants.
export function createMicrosoftWorkforceEvidenceCandidate({tenantId,appId,resourceServicePrincipalId,roleIds,getGraphToken,readExchangeCorrelation,allowBetaMfaEvidence=false,fetchImplementation=globalThis.fetch,clock=()=>Math.floor(Date.now()/1000)}={}){
 if(![tenantId,appId,resourceServicePrincipalId].every(x=>typeof x==="string"&&UUID.test(x))||
 !roleIds||!ROLES.every(r=>UUID.test(roleIds[r]??""))||new Set(ROLES.map(r=>roleIds[r])).size!==3||
 typeof getGraphToken!=="function"||typeof readExchangeCorrelation!=="function"||typeof fetchImplementation!=="function")throw new TypeError("Pinned Microsoft directory policy and trusted adapters required");
 const mapped=new Map(ROLES.map(r=>[roleIds[r],r]));
 async function read(path){
  const access=await getGraphToken(Object.freeze({tenantId,resource:"https://graph.microsoft.com"}));
  if(typeof access!=="string"||access.length<20||access.length>24000||/[\s\r\n]/.test(access))throw Error("Directory evidence unavailable");
  const response=await fetchImplementation("https://graph.microsoft.com"+path,{method:"GET",headers:{authorization:"Bearer "+access,accept:"application/json"},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(8000)});
  if(!response?.ok)throw Error("Directory evidence unavailable");
  const raw=await response.text();if(raw.length>262144)throw Error("Directory evidence unavailable");
  return JSON.parse(raw);
 }
 async function readCurrentAssignment(binding){
  try{
   if(!Array.isArray(binding)||binding.length!==5||binding[0]!==tenantId||!UUID.test(binding[1]??"")||!binding.every(v=>typeof v==="string"&&v.length>0&&v.length<=512))return null;
   const objectId=binding[1];
   const [user,assignments]=await Promise.all([read("/v1.0/users/"+objectId+"?$select=id,accountEnabled,userType"),read("/v1.0/users/"+objectId+"/appRoleAssignments?$filter="+encodeURIComponent("resourceId eq "+resourceServicePrincipalId))]);
   if(!equal(user?.id,objectId)||user.accountEnabled!==true||user.userType!=="Member"||!Array.isArray(assignments?.value)||assignments["@odata.nextLink"]||assignments.value.length!==1)return null;
   const a=assignments.value[0];
   if(!a||!equal(a.principalId,objectId)||!equal(a.resourceId,resourceServicePrincipalId)||a.principalType!=="User"||!ID.test(a.id??"")||!mapped.has(a.appRoleId)||!fresh(unix(a.createdDateTime),clock(),Number.MAX_SAFE_INTEGER))return null;
   const verifiedAt=clock();if(!validTime(verifiedAt))return null;
   return Object.freeze({binding:Object.freeze([...binding]),status:"active",role:mapped.get(a.appRoleId),verifiedAt,version:createHash("sha256").update(JSON.stringify([a.id,a.createdDateTime,a.appRoleId,resourceServicePrincipalId])).digest("hex")});
  }catch{return null;}
 }
 async function readMfaEvidence(query){
  try{
   // Step-level auth details are documented on Graph beta. Explicitly off
   // by default. Live use requires separate review and actual provider evidence.
   if(allowBetaMfaEvidence!==true||!query||query.tenantId!==tenantId||!UUID.test(query.objectId??"")||!HANDLE.test(query.exchangeId??"")||typeof query.providerSubject!=="string"||!UTI.test(query.tokenIdentifier??""))return null;
   const c=await readExchangeCorrelation(Object.freeze({...query}));
   const now=clock();
   if(!c||c.exchangeId!==query.exchangeId||c.tenantId!==tenantId||c.objectId!==query.objectId||c.providerSubject!==query.providerSubject||c.tokenIdentifier!==query.tokenIdentifier||!UUID.test(c.correlationId??"")||!ID.test(c.signInId??"")||!fresh(c.boundAt,now,300))return null;
   const event=await read("/beta/auditLogs/signIns/"+c.signInId);
   const observed=clock(),created=unix(event?.createdDateTime);
   if(!event||event.id!==c.signInId||event.uniqueTokenIdentifier!==query.tokenIdentifier||!equal(event.correlationId,c.correlationId)||!equal(event.userId,query.objectId)||!equal(event.appId,appId)||!equal(event.homeTenantId,tenantId)||event.isInteractive!==true||event.status?.errorCode!==0||event.authenticationRequirement!=="multiFactorAuthentication"||!fresh(created,observed,300)||!Array.isArray(event.authenticationDetails))return null;
   // Accept only a successful freshly performed step. Reused claims,
   // missing details and unknown provider result strings deny by design.
   const steps=event.authenticationDetails.filter(s=>s?.succeeded===true&&s.authenticationStepRequirement==="Multi-factor authentication"&&s.authenticationStepResultDetail==="MFA successfully completed"&&fresh(unix(s.authenticationStepDateTime),observed,300)&&unix(s.authenticationStepDateTime)>=created);
   if(steps.length!==1)return null;
   return Object.freeze({...query,verified:true,mfaTime:unix(steps[0].authenticationStepDateTime)});
  }catch{return null;}
 }
 return Object.freeze({readCurrentAssignment,readMfaEvidence});
}
