import {createHash, createPublicKey, verify} from "node:crypto";
import {verifyCognitoWorkforceIdToken, COGNITO_STAGING_ISSUER} from "./cognito-workforce-id-proof.mjs";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NONCE=/^[A-Za-z0-9_-]{32,100}$/;
const SUBJECT=/^[A-Za-z0-9_-]{6,128}$/;
const ROLES=new Set(["NovaPharm.Admin","NovaPharm.Board","NovaPharm.Employee"]);
const safeTime=n=>Number.isSafeInteger(n)&&n>=0;
const reject=()=>{throw new Error("Workforce identity evidence rejected");};
function policyValid(p){return p&&UUID.test(p.tenantId??"")&&UUID.test(p.entraAudience??"")&&p.entraIssuer==="https://login.microsoftonline.com/"+p.tenantId+"/v2.0"&&p.brokerIssuer===COGNITO_STAGING_ISSUER;}
function decode(token){
  if(typeof token!=="string"||token.length<150||token.length>16000)reject();
  const parts=token.split(".");
  if(parts.length!==3||parts.some(x=>!/^[A-Za-z0-9_-]+$/.test(x)))reject();
  return {parts,header:JSON.parse(Buffer.from(parts[0],"base64url")),payload:JSON.parse(Buffer.from(parts[1],"base64url"))};
}
// This verifies an Entra v2 ID token, not a Graph access token or an MFA audit event.
// Configuration comes from reviewed server configuration, never token headers or requests.
export async function verifyEntraWorkforceIdToken(token,{policy,nonce,now,fetchImplementation=globalThis.fetch}={}){
  if(!policyValid(policy)||!safeTime(now)||!NONCE.test(nonce??""))reject();
  const {parts,header:h,payload:p}=decode(token);
  if(h?.alg!=="RS256"||typeof h.kid!=="string"||! /^[A-Za-z0-9._+/-]{1,128}={0,2}$/.test(h.kid)||h.crit!==undefined||h.jku!==undefined||h.x5u!==undefined)reject();
  const res=await fetchImplementation("https://login.microsoftonline.com/"+policy.tenantId+"/discovery/v2.0/keys",{redirect:"error",cache:"no-store",signal:AbortSignal.timeout(8000)});
  if(!res.ok)reject();
  const body=await res.text();
  if(body.length>100000)reject();
  const {keys}=JSON.parse(body);
  if(!Array.isArray(keys)||keys.length>50)reject();
  const matches=keys.filter(k=>k&&k.kid===h.kid&&k.kty==="RSA"&&(!k.use||k.use==="sig")&&(!k.alg||k.alg==="RS256")&&(!k.issuer||k.issuer===policy.entraIssuer||k.issuer==="https://login.microsoftonline.com/{tenantid}/v2.0"));
  if(matches.length!==1)reject();
  const key=createPublicKey({key:matches[0],format:"jwk"});
  if((key.asymmetricKeyDetails?.modulusLength??0)<2048||!verify("RSA-SHA256",Buffer.from(parts[0]+"."+parts[1]),key,Buffer.from(parts[2],"base64url")))reject();
  if(p?.iss!==policy.entraIssuer||p.tid!==policy.tenantId||p.aud!==policy.entraAudience||p.ver!=="2.0"||p.nonce!==nonce||!UUID.test(p.oid??"")||!SUBJECT.test(p.sub??"")||!Array.isArray(p.roles)||p.roles.length!==1||!ROLES.has(p.roles[0]))reject();
  if(![p.iat,p.nbf,p.exp,p.auth_time].every(safeTime)||p.iat>now||p.nbf>now||p.exp<=now||p.exp<=p.iat||p.auth_time>now||now-p.auth_time>300||p.auth_time>p.iat||now-p.iat>300)reject();
  return Object.freeze({tenantId:p.tid,objectId:p.oid,issuer:p.iss,audience:p.aud,providerSubject:p.sub,tokenIdentifier:typeof p.uti==="string"&&/^[A-Za-z0-9_+/-]{8,256}={0,2}$/.test(p.uti)?p.uti:null,roles:Object.freeze([...p.roles]),authTime:p.auth_time,expiresAt:p.exp});
}
// Never expose this factory as a request parser. loadExchange is a trusted server adapter
// for a completed, state/nonce/PKCE-bound code exchange; no caller-supplied tokens or flags.
// readMfaEvidence must retrieve authoritative provider evidence for this exact exchange,
// not infer MFA from email, a screenshot, a previous sign-in or an arbitrary token claim.
export function createTrustedWorkforceExchangeVerifier({policy,loadExchange,readMfaEvidence,fetchImplementation=globalThis.fetch,clock=()=>Math.floor(Date.now()/1000)}={}){
  if(!policyValid(policy)||typeof loadExchange!=="function"||typeof readMfaEvidence!=="function")throw new TypeError("Pinned policy and trusted adapters required");
  const pinned=Object.freeze({...policy});
  return async function verifyExchange(handle){
    try{
      if(typeof handle!=="string"||! /^[A-Za-z0-9_-]{43}$/.test(handle))return null;
      const now=clock(),e=await loadExchange(handle);
      if(!e||e.stateVerified!==true||e.pkceVerified!==true||e.handle!==handle||!NONCE.test(e.entraNonce??"")||!NONCE.test(e.brokerNonce??""))return null;
      const [entra,broker]=await Promise.all([verifyEntraWorkforceIdToken(e.entraToken,{policy:pinned,nonce:e.entraNonce,now,fetchImplementation}),verifyCognitoWorkforceIdToken(e.brokerToken,{nonce:e.brokerNonce,now,fetchImplementation})]);
      if(broker.issuer!==pinned.brokerIssuer||broker.provider!=="entra-workforce-cognito"||broker.providerSubject!==entra.providerSubject)return null;
      const exchangeId=createHash("sha256").update(e.entraToken).update("\0").update(e.brokerToken).digest("base64url");
      const evidence=await readMfaEvidence(Object.freeze({exchangeId,tenantId:entra.tenantId,objectId:entra.objectId,providerSubject:entra.providerSubject,tokenIdentifier:entra.tokenIdentifier}));
      if(evidence?.verified!==true||evidence.exchangeId!==exchangeId||evidence.tenantId!==entra.tenantId||evidence.objectId!==entra.objectId||evidence.providerSubject!==entra.providerSubject||(entra.tokenIdentifier!==null&&evidence.tokenIdentifier!==entra.tokenIdentifier)||!safeTime(evidence.mfaTime)||evidence.mfaTime>now||now-evidence.mfaTime>300)return null;
      // Cognito payload is read only after successful verification of this exact string.
      const bp=decode(e.brokerToken).payload;
      return Object.freeze({...entra,brokerIssuer:broker.issuer,brokerSubject:broker.subject,provider:"EntraP1",exchangeId,mfaVerified:true,mfaTime:evidence.mfaTime,expiresAt:Math.min(entra.expiresAt,bp.exp)});
    }catch{return null;}
  };
}
