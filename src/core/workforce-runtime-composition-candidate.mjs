import {createHash} from "node:crypto";
import {createTrustedWorkforceExchangeVerifier} from "./workforce-claim-candidate.mjs";
import {createWorkforceSessionCandidate,workforceSessionCookie} from "./workforce-session-candidate.mjs";
import {createWorkforceModuleAuthorizationCandidate} from "./workforce-module-authorization-candidate.mjs";
import {createWorkforceSqlSessionStoreCandidate} from "../data/workforce-sql-session-store-candidate.mjs";

// Source candidate only. This factory must be constructed by trusted server code.
// No HTTP route, provider credentials, Graph permissions or production configuration.
const roles=new Set(["NovaPharm.Admin","NovaPharm.Board","NovaPharm.Employee"]);
const token=/^[A-Za-z0-9_-]{43}$/;
const version=x=>typeof x==="string"&&x.length>0&&x.length<=256;
const time=x=>Number.isSafeInteger(x)&&x>=0;
const same=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&a.length===5&&b.length===5&&a.every((v,i)=>typeof v==="string"&&v.length>0&&v===b[i]);

// Both sources are mandatory. Directory assignment must be freshly observed,
// and independent approval must remain active. Neither token roles nor email
// alone can substitute for either source. Versions must change on revocation/regrant.
export function createCurrentWorkforceApprovalReader({readCurrentAssignment,readIndependentApproval,clock=()=>Math.floor(Date.now()/1000)}={}){
 if(typeof readCurrentAssignment!=="function"||typeof readIndependentApproval!=="function")throw new TypeError("Current assignment and independent approval authorities required");
 return async binding=>{
  try{
   if(!same(binding,binding))return null;
   const [assignment,approval]=await Promise.all([readCurrentAssignment(Object.freeze([...binding])),readIndependentApproval(Object.freeze([...binding]))]);
   const now=clock();
   if(!time(now)||!assignment||!approval||!same(assignment.binding,binding)||!same(approval.binding,binding)||
      assignment.status!=="active"||approval.status!=="active"||!roles.has(assignment.role)||assignment.role!==approval.role||
      !version(assignment.version)||!version(approval.version)||!time(assignment.verifiedAt)||assignment.verifiedAt>now||now-assignment.verifiedAt>60||
      !time(approval.expiresAt)||approval.expiresAt<=now)return null;
   return Object.freeze({binding:Object.freeze([...binding]),role:assignment.role,status:"active",expiresAt:approval.expiresAt,
    version:createHash("sha256").update(JSON.stringify([assignment.version,approval.version])).digest("hex")});
  }catch{return null;}
 };
}

function cookieHandle(headers){
 try{
  if(typeof headers?.get!=="function")return null;
  const raw=headers.get("cookie");
  if(typeof raw!=="string"||raw.length>8192||/[\r\n,]/.test(raw))return null;
  const found=[];
  for(const item of raw.split(";")){
   const eq=item.indexOf("=");if(eq<0)continue;
   if(item.slice(0,eq).trim()==="__Host-np_workforce_session")found.push(item.slice(eq+1).trim());
  }
  return found.length===1&&token.test(found[0])?found[0]:null;
 }catch{return null;}
}

export function createWorkforceRuntimeCandidate({policy,sqlProvider,loadExchange,readMfaEvidence,readCurrentAssignment,readIndependentApproval,isModuleAccepted,fetchImplementation=globalThis.fetch,clock=()=>Math.floor(Date.now()/1000)}={}){
 const readApproval=createCurrentWorkforceApprovalReader({readCurrentAssignment,readIndependentApproval,clock});
 const verifyExchange=createTrustedWorkforceExchangeVerifier({policy,loadExchange,readMfaEvidence,fetchImplementation,clock});
 const store=createWorkforceSqlSessionStoreCandidate({provider:sqlProvider});
 const sessions=createWorkforceSessionCandidate({policy,verifyExchange,readApproval,store,clock});
 const authorize=createWorkforceModuleAuthorizationCandidate({resolveSession:sessions.resolve,isModuleAccepted});
 // Only the trusted callback orchestration may invoke issuance with its
 // completed exchange handle. Never expose a generic token submission endpoint.
 async function issueFromVerifiedCallback(handle){
  try{
   const issued=await sessions.issue(handle);
   if(!issued)return null;
   const age=Math.min(900,issued.session.idleUntil-clock());
   if(!Number.isSafeInteger(age)||age<1)return null;
   return Object.freeze({setCookie:workforceSessionCookie(issued.token,age),cacheControl:"no-store"});
  }catch{return null;}
 }
 // Module code must come from the server's exact route mapping, not a request body.
 // Returns an authorization decision ONLY, not data or a reusable capability.
 // All mutations and customer routes are denied here; no production route is installed.
 async function authorizeRead(request,moduleCode){
  try{
   if(request?.method!=="GET"||typeof moduleCode!=="string")return false;
   const handle=cookieHandle(request.headers);
   if(!handle)return false;
   return await authorize({handle,moduleCode,operation:"read"})===true;
  }catch{return false;}
 }
 return Object.freeze({issueFromVerifiedCallback,authorizeRead});
}
