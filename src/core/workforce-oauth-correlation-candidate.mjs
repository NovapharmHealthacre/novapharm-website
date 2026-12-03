import {randomUUID} from "node:crypto";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const UTI=/^[A-Za-z0-9_+/-]{8,256}={0,2}$/;
const ID=/^[A-Za-z0-9_-]{8,256}$/;
const HANDLE=/^[A-Za-z0-9_-]{43}$/;
const time=n=>Number.isSafeInteger(n)&&n>=0;
const json64=x=>Buffer.from(JSON.stringify(x)).toString("base64url");
const failure=()=>new Error("Trusted Microsoft evidence unavailable");

// Server-owned certificate signer (PS256 RSA-PSS SHA256, 32-byte salt).
// No secret, certificate registration, token logging or permission grant.
export function createGraphCertificateTokenCandidate({tenantId,clientId,certificateSha256,signAssertion,fetchImplementation=globalThis.fetch,clock=()=>Math.floor(Date.now()/1000)}={}){
 if(!UUID.test(tenantId??"")||!UUID.test(clientId??"")||!HANDLE.test(certificateSha256??"")||typeof signAssertion!=="function"||typeof fetchImplementation!=="function")throw new TypeError("Pinned certificate client and signer required");
 const endpoint="https://login.microsoftonline.com/"+tenantId+"/oauth2/v2.0/token";
 return async function getGraphToken(request){
  if(request?.tenantId!==tenantId||request?.resource!=="https://graph.microsoft.com")throw failure();
  const now=clock();if(!time(now))throw failure();
  const input=json64({alg:"PS256",typ:"JWT","x5t#S256":certificateSha256})+"."+json64({aud:endpoint,iss:clientId,sub:clientId,jti:randomUUID(),iat:now,nbf:now,exp:now+120});
  const signature=await signAssertion(Buffer.from(input));
  if(!(signature instanceof Uint8Array)||signature.length<256||signature.length>1024)throw failure();
  const body=new URLSearchParams({client_id:clientId,scope:"https://graph.microsoft.com/.default",grant_type:"client_credentials",client_assertion_type:"urn:ietf:params:oauth:client-assertion-type:jwt-bearer",client_assertion:input+"."+Buffer.from(signature).toString("base64url")});
  const res=await fetchImplementation(endpoint,{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded",accept:"application/json"},body:body.toString(),redirect:"error",cache:"no-store",signal:AbortSignal.timeout(8000)});
  if(!res?.ok)throw failure();
  const raw=await res.text();if(raw.length>65536)throw failure();
  const v=JSON.parse(raw);
  if(typeof v?.access_token!=="string"||v.access_token.length<20||v.access_token.length>24000||/\s/.test(v.access_token)||typeof v.token_type!=="string"||v.token_type.toLowerCase()!=="bearer"||!Number.isSafeInteger(v.expires_in)||v.expires_in<60||v.expires_in>86400)throw failure();
  return v.access_token;
 };
}

// Accept exactly one provider log with the case-sensitive UTI from the
// already signature-verified ID token. No browser data, email, or time-only
// match. Beta lookup remains disabled unless independently qualified.
export function createExactMicrosoftSignInCorrelationCandidate({tenantId,appId,getGraphToken,allowBetaMfaEvidence=false,fetchImplementation=globalThis.fetch,clock=()=>Math.floor(Date.now()/1000)}={}){
 if(!UUID.test(tenantId??"")||!UUID.test(appId??"")||typeof getGraphToken!=="function")throw new TypeError("Pinned correlation policy required");
 return async function readExchangeCorrelation(q){
  try{
   if(allowBetaMfaEvidence!==true||q?.tenantId!==tenantId||!UUID.test(q.objectId??"")||!HANDLE.test(q.exchangeId??"")||!UTI.test(q.tokenIdentifier??"")||typeof q.providerSubject!=="string"||q.providerSubject.length<6||q.providerSubject.length>128)return null;
   const start=clock();if(!time(start)||start<300)return null;
   const filter="userId eq '"+q.objectId+"' and appId eq '"+appId+"' and createdDateTime ge "+new Date((start-300)*1000).toISOString()+" and createdDateTime le "+new Date(start*1000).toISOString();
   const url=new URL("https://graph.microsoft.com/beta/auditLogs/signIns");
   url.searchParams.set("$filter",filter);url.searchParams.set("$top","100");
   const token=await getGraphToken({tenantId,resource:"https://graph.microsoft.com"});
   if(typeof token!=="string"||token.length<20||token.length>24000||/\s/.test(token))return null;
   const response=await fetchImplementation(url.toString(),{method:"GET",headers:{authorization:"Bearer "+token,accept:"application/json"},redirect:"error",cache:"no-store",signal:AbortSignal.timeout(8000)});
   if(!response?.ok)return null;
   const raw=await response.text();if(raw.length>524288)return null;
   const data=JSON.parse(raw);if(!Array.isArray(data?.value)||data.value.length>100||data["@odata.nextLink"])return null;
   const exact=data.value.filter(x=>x?.uniqueTokenIdentifier===q.tokenIdentifier);
   if(exact.length!==1)return null;
   const e=exact[0],now=clock(),created=Math.floor(Date.parse(e.createdDateTime)/1000);
   if(e.userId!==q.objectId||e.appId!==appId||e.homeTenantId!==tenantId||e.isInteractive!==true||e.status?.errorCode!==0||!ID.test(e.id??"")||!UUID.test(e.correlationId??"")||!time(now)||!time(created)||created>now||now-created>300)return null;
   return Object.freeze({...q,signInId:e.id,correlationId:e.correlationId,boundAt:now});
  }catch{return null;}
 };
}
