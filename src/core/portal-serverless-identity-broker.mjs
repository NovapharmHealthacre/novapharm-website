import { createHash, createPublicKey, randomBytes, verify } from "node:crypto";
import { DeleteItemCommand, GetItemCommand, PutItemCommand } from "@aws-sdk/client-dynamodb";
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
    identityEvidenceId:grant.evidenceId,customerAccountId:account,
    authorityExpiresAt:Math.min(p.exp,grant.expiresAt)});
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
     !validId(binding.canonicalUserId) || canonical.id!==binding.canonicalUserId ||
     !Number.isSafeInteger(binding.expiresAt) || binding.expiresAt<=now ||
     canonical.mustChangePassword!==false || !Array.isArray(canonical.accessScopes) ||
     !canonical.accessScopes.includes(requiredRole)) return null;
  if(requiredRole==="customer" && (canonical.customerAccountLinked!==true ||
     !validId(binding.customerAccountId) || canonical.customerId!==binding.customerAccountId || candidate.customerAccountId!==binding.customerAccountId)) return null;
  // Never return admin expansion, extra roles, or candidate-provided display fields.
  return Object.freeze({...canonical,accessScopes:Object.freeze([requiredRole])});
}


const EPOCH=/^[a-f0-9]{64}$/;
const BROWSER=/^[A-Za-z0-9_-]{43,128}$/;
const NONCE=/^[A-Za-z0-9_-]{32,128}$/;
const hash=value=>createHash("sha256").update(value,"utf8").digest("hex");
const s=value=>({S:value});
const n=value=>({N:String(value)});

/** Durable, read-only entitlement + one-use nonce adapter for a trusted broker.
 * No grant creation, no table creation, no fallback, no public caller access.
 * The independently provisioned table must use identityKey (String) as its
 * partition key. Nonces are created by a separate browser-bound OAuth start
 * flow; that flow is not implemented or authorized by this adapter.
 * Use an epoch external to database restore snapshots; rotate before serving
 * traffic after recovery. Grant renewal/revocation remains owner-controlled.
 */
export function createCandidateIdentityStore({client,tableName,epoch,browserBinding,requestedRole,clock=()=>Math.floor(Date.now()/1000)}={}) {
  if(!client || typeof client.send!=="function" ||
     typeof tableName!=="string" || !/^novapharm-isolated-portal-identity-candidate-[0-9]{12}$/.test(tableName) ||
     typeof epoch!=="string" || !EPOCH.test(epoch) ||
     typeof browserBinding!=="string" || !BROWSER.test(browserBinding) || !ROLES.has(requestedRole) ||
     typeof clock!=="function") deny();
  const browserHash=hash(browserBinding);
  function timestamp(){const now=clock();if(!Number.isSafeInteger(now)||now<0)deny();return now;}
  function subjectKey(tenant,subject){if(typeof tenant!=="string"||!GUID.test(tenant)||typeof subject!=="string"||!GUID.test(subject))deny();return "grant#"+tenant+"#"+subject;}
  return Object.freeze({
    async lookupGrant({tenant,subject}) {
      const key=subjectKey(tenant,subject),now=timestamp();
      const item=(await client.send(new GetItemCommand({TableName:tableName,Key:{identityKey:s(key)},ConsistentRead:true})))?.Item;
      if(!item || item.identityKey?.S!==key || item.tenant?.S!==tenant || item.subject?.S!==subject ||
         item.active?.BOOL!==true || item.recoveryEpoch?.S!==epoch ||
         typeof item.expiresAt?.N!=="string" || !/^[0-9]{1,12}$/.test(item.expiresAt.N) ||
         !validId(item.evidenceId?.S) || !Array.isArray(item.roles?.SS) ||
         item.roles.SS.some(role=>!ROLES.has(role))) return null;
      const expiresAt=Number(item.expiresAt.N);
      if(!Number.isSafeInteger(expiresAt)||expiresAt<=now || !item.roles.SS.includes(requestedRole))return null;
      const customerAccountId=requestedRole==="customer"?item.customerAccountId?.S:null;
      if(requestedRole==="customer"&&!validId(customerAccountId))return null;
      return Object.freeze({tenant,subject,active:true,roles:Object.freeze([requestedRole]),evidenceId:item.evidenceId.S,expiresAt,customerAccountId});
    },
    async consumeNonce({tenant,subject,nonce}) {
      subjectKey(tenant,subject);
      if(typeof nonce!=="string"||!NONCE.test(nonce))return false;
      const now=timestamp();
      const identityKey="nonce#"+hash(epoch+":"+nonce);
      try {
        await client.send(new DeleteItemCommand({TableName:tableName,Key:{identityKey:s(identityKey)},
          ConditionExpression:"attribute_exists(identityKey) AND tenant = :tenant AND browserHash = :browser AND #role = :role AND recoveryEpoch = :epoch AND expiresAt > :now",
          ExpressionAttributeNames:{"#role":"role"},
          ExpressionAttributeValues:{":tenant":s(tenant),":browser":s(browserHash),":role":s(requestedRole),":epoch":s(epoch),":now":n(now)}}));
        return true;
      } catch(error) {
        if(error?.name==="ConditionalCheckFailedException")return false;
        throw new Error("candidate_identity_store_unavailable");
      }
    }
  });
}

/** Server-only OAuth start primitive. Its narrowly scoped PutItem client must
 * be independently provisioned; the grant reader/nonce consumer gains no new
 * permissions. No OAuth callback, cookie, PKCE transport or live route here.
 */
export function createCandidateOAuthNonceIssuer({client,tableName,epoch,browserBinding,requestedRole,clock=()=>Math.floor(Date.now()/1000)}={}) {
  if(!client || typeof client.send!=="function" ||
     typeof tableName!=="string" || !/^novapharm-isolated-portal-identity-candidate-[0-9]{12}$/.test(tableName) ||
     typeof epoch!=="string" || !EPOCH.test(epoch) ||
     typeof browserBinding!=="string" || !BROWSER.test(browserBinding) ||
     !ROLES.has(requestedRole) || typeof clock!=="function") deny();
  const browserHash=hash(browserBinding);
  return Object.freeze({
    async issue({tenant}={}) {
      if(typeof tenant!=="string" || !GUID.test(tenant)) deny();
      const now=clock();
      if(!Number.isSafeInteger(now)||now<=0||now>253402300499) deny();
      const nonce=randomBytes(32).toString("base64url");
      const identityKey="nonce#"+hash(epoch+":"+nonce);
      const expiresAt=now+300;
      try {
        await client.send(new PutItemCommand({
          TableName:tableName,
          Item:{identityKey:s(identityKey),tenant:s(tenant),browserHash:s(browserHash),
            role:s(requestedRole),recoveryEpoch:s(epoch),expiresAt:n(expiresAt)},
          ConditionExpression:"attribute_not_exists(identityKey)"
        }));
      } catch {
        throw new Error("candidate_identity_store_unavailable");
      }
      const after=clock();
      if(!Number.isSafeInteger(after)||after<now||after>=expiresAt) deny();
      return Object.freeze({nonce,expiresAt});
    }
  });
}
