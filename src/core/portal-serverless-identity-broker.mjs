import { createPublicKey, verify } from "node:crypto";
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const ROLES = new Set(["customer","employee","board","admin"]);
const validId = x => typeof x === "string" && ID.test(x);
const deny = () => { throw new Error("candidate_identity_denied"); };
const parse = s => JSON.parse(Buffer.from(s,"base64url").toString("utf8"));

/** Isolated candidate. Config is trusted operator configuration, never request input.
 * A configured Entra authentication context is not proof of MFA unless the
 * independent security owner verifies the Conditional Access policy behind it.
 * Nonce storage must atomically consume a server-created, browser-bound nonce.
 * Grant lookup must be authoritative, strongly consistent and keyed by tenant+oid.
 */
export async function verifyCandidateIdentity(token, {tenant, audience, authenticationContext,
  nonce, requestedRole, consumeNonce, lookupGrant, fetchImpl=fetch, now=Math.floor(Date.now()/1000)}={}) {
  if (![tenant,audience].every(x=>typeof x==="string"&&GUID.test(x)) ||
      typeof authenticationContext!=="string" || !/^c[1-9][0-9]*$/.test(authenticationContext) ||
      typeof nonce!=="string" || !/^[A-Za-z0-9_-]{32,128}$/.test(nonce) ||
      !ROLES.has(requestedRole) || typeof consumeNonce!=="function" || typeof lookupGrant!=="function" ||
      !Number.isSafeInteger(now)) deny();
  if(typeof token!=="string" || token.length>16000) deny();
  const parts=token.split(".");
  if(parts.length!==3 || parts.some(x=>!/^[A-Za-z0-9_-]+$/.test(x))) deny();
  let h,p;
  try { h=parse(parts[0]);p=parse(parts[1]); } catch { deny(); }
  if(!h || h.alg!=="RS256" || !validId(h.kid) || h.jku!==undefined || h.x5u!==undefined || h.crit!==undefined) deny();
  const issuer="https://login.microsoftonline.com/"+tenant+"/v2.0";
  if(!p || p.iss!==issuer || p.tid!==tenant || p.aud!==audience || p.ver!=="2.0" ||
      !GUID.test(p.oid??"") || !validId(p.sub) || p.nonce!==nonce ||
      !Array.isArray(p.acrs) || !p.acrs.includes(authenticationContext) ||
      !Number.isSafeInteger(p.auth_time) || p.auth_time>now || p.auth_time<now-300 ||
      !Number.isSafeInteger(p.iat) || p.iat>now || p.iat<now-300 ||
      !Number.isSafeInteger(p.nbf) || p.nbf>now ||
      !Number.isSafeInteger(p.exp) || p.exp<=now || p.exp<=p.iat) deny();
  const res=await fetchImpl("https://login.microsoftonline.com/"+tenant+"/discovery/v2.0/keys",
    {redirect:"error",cache:"no-store",signal:AbortSignal.timeout(5000)});
  if(!res.ok) deny();
  const raw=await res.text(); if(raw.length>100000) deny();
  const keys=JSON.parse(raw).keys;
  if(!Array.isArray(keys) || keys.length>50) deny();
  const matches=keys.filter(k=>k?.kid===h.kid && k.kty==="RSA" && (!k.use||k.use==="sig") && (!k.alg||k.alg==="RS256") &&
    (!k.issuer||k.issuer===issuer));
  if(matches.length!==1 || !verify("RSA-SHA256",Buffer.from(parts[0]+"."+parts[1]),
    createPublicKey({key:matches[0],format:"jwk"}),Buffer.from(parts[2],"base64url"))) deny();
  const grant=await lookupGrant({tenant,subject:p.oid});
  if(!grant || grant.active!==true || grant.tenant!==tenant || grant.subject!==p.oid ||
     !Array.isArray(grant.roles) || !grant.roles.includes(requestedRole) || !validId(grant.evidenceId) ||
     !Number.isSafeInteger(grant.expiresAt) || grant.expiresAt<=now) deny();
  const account=requestedRole==="customer"?grant.customerAccountId:null;
  if(requestedRole==="customer" && !validId(account)) deny();
  if(await consumeNonce({tenant,subject:p.oid,nonce})!==true) deny();
  return Object.freeze({tenant,subject:p.oid,role:requestedRole,mfaAt:p.auth_time,
    identityEvidenceId:grant.evidenceId,customerAccountId:account});
}

/** SSR shadow adapter: returns ONLY an existing independently verified canonical
 * SQL-backed user, never creates a user or broadens roles. No production wiring.
 * Candidate and canonical identities must be linked by immutable server-side IDs.
 */
export function matchCandidateToCanonicalUser({candidate, canonical, binding, requiredRole, now=Math.floor(Date.now()/1000)}={}) {
  if(!ROLES.has(requiredRole) || !candidate || !canonical || !binding ||
     binding.independentlyVerified!==true || binding.active!==true ||
     !validId(binding.tenant) || !validId(binding.subject) ||
     candidate.tenant!==binding.tenant || candidate.subject!==binding.subject ||
     candidate.role!==requiredRole || !Number.isSafeInteger(candidate.expiresAt) || candidate.expiresAt<=now ||
     canonical.username!==binding.canonicalUsername || !validId(binding.canonicalUsername) ||
     canonical.mustChangePassword!==false || !Array.isArray(canonical.accessScopes) ||
     !canonical.accessScopes.includes(requiredRole)) return null;
  if(requiredRole==="customer" && (canonical.customerAccountLinked!==true ||
     !validId(binding.customerAccountId) || candidate.customerAccountId!==binding.customerAccountId)) return null;
  // Never return admin expansion, extra roles, or candidate-provided display fields.
  return Object.freeze({...canonical,accessScopes:Object.freeze([requiredRole])});
}
