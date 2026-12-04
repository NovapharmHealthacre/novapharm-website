import { createHash, randomBytes } from "node:crypto";

// SOURCE CANDIDATE ONLY. No routes, configuration, credentials or storage are installed.
// Dependencies are trusted server-side adapters, never browser/request supplied objects.
// The durable store must implement linearizable consume+insert, rotate and revoke.
const ROLE_SCOPES = Object.freeze({
  "NovaPharm.Admin": Object.freeze(["admin", "employee", "board"]),
  "NovaPharm.Board": Object.freeze(["board"]),
  "NovaPharm.Employee": Object.freeze(["employee"])
});
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SUBJECT = /^[A-Za-z0-9_-]{6,128}$/;
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const MAX_AUTH_AGE = 300;
const IDLE = 900;
const ABSOLUTE = 28800;
const hash = value => createHash("sha256").update(value).digest("hex");
const newToken = () => randomBytes(32).toString("base64url");
const validTime = n => Number.isSafeInteger(n) && n >= 0;
const binding = p => [p.tenantId.toLowerCase(), p.objectId.toLowerCase(), p.brokerIssuer, p.brokerSubject, p.providerSubject];
const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const own = (obj,key) => Object.hasOwn(obj,key);
function identityValid(p, policy) {
  return p && p.tenantId === policy.tenantId && UUID.test(p.objectId ?? "") &&
    p.issuer === policy.entraIssuer && p.audience === policy.entraAudience &&
    p.brokerIssuer === policy.brokerIssuer && SUBJECT.test(p.brokerSubject ?? "") &&
    SUBJECT.test(p.providerSubject ?? "") && p.provider === "EntraP1" &&
    Array.isArray(p.roles) && p.roles.length === 1 && typeof p.roles[0] === "string" &&
    own(ROLE_SCOPES,p.roles[0]);
}
function activeApproval(a, id, role, now) {
  return a?.status === "active" && same(a.binding,id) && a.role === role &&
    validTime(a.expiresAt) && a.expiresAt > now && typeof a.version === "string" && a.version.length > 0;
}
function validRecord(r, now) {
  return r && !r.revoked && Array.isArray(r.binding) && r.binding.length === 5 &&
    own(ROLE_SCOPES,r.role) && typeof r.family === "string" && /^[a-f0-9]{64}$/.test(r.family) && typeof r.approvalVersion === "string" &&
    validTime(r.issuedAt) && validTime(r.idleUntil) && validTime(r.absoluteUntil) &&
    r.issuedAt <= now && now < r.idleUntil && now < r.absoluteUntil &&
    r.idleUntil <= r.absoluteUntil && r.absoluteUntil - r.issuedAt <= ABSOLUTE;
}
export function createWorkforceSessionCandidate({ policy, verifyExchange, readApproval, store, clock = () => Math.floor(Date.now()/1000) } = {}) {
  // The adapter must independently verify the Entra and Cognito signatures, tenant/audience,
  // nonce/PKCE and linked immutable identity, and authoritative MFA/role evidence.
  // This module cannot turn a Cognito email, group or screenshot into that evidence.
  if (!policy || !UUID.test(policy.tenantId ?? "") ||
      policy.entraIssuer !== "https://login.microsoftonline.com/"+policy.tenantId+"/v2.0" ||
      !UUID.test(policy.entraAudience ?? "") ||
      typeof policy.brokerIssuer !== "string" || !/^https:\/\/cognito-idp\.eu-north-1\.amazonaws\.com\/eu-north-1_[A-Za-z0-9]+$/.test(policy.brokerIssuer) ||
      typeof verifyExchange !== "function" || typeof readApproval !== "function" ||
      !store || ["consumeAndInsert","read","rotate","revokeFamilyByHandle"].some(k=>typeof store[k] !== "function"))
    throw new TypeError("Explicit trusted verification, policy and atomic storage required.");
  const pinned = Object.freeze({...policy});
  const view = r => Object.freeze({role:r.role,scopes:ROLE_SCOPES[r.role],absoluteUntil:r.absoluteUntil,idleUntil:r.idleUntil});
  async function issue(exchange) {
    try {
      const now = clock();
      const p = await verifyExchange(exchange);
      if (!validTime(now) || !identityValid(p,pinned) || p.mfaVerified !== true ||
          !validTime(p.authTime) || p.authTime > now || now-p.authTime > MAX_AUTH_AGE ||
          !validTime(p.mfaTime) || p.mfaTime > now || now-p.mfaTime > MAX_AUTH_AGE ||
          !validTime(p.expiresAt) || p.expiresAt <= now ||
          typeof p.exchangeId !== "string" || !TOKEN.test(p.exchangeId)) return null;
      const id = binding(p), role = p.roles[0], a = await readApproval(id);
      if (!activeApproval(a,id,role,now)) return null;
      const absoluteUntil = Math.min(now+ABSOLUTE, a.expiresAt);
      const token = newToken();
      const record = {binding:id,role,family:hash(newToken()),approvalVersion:a.version,issuedAt:now,
        absoluteUntil,idleUntil:Math.min(now+IDLE,absoluteUntil),revoked:false};
      // consumeAndInsert must atomically prevent exchange replay across processes,
      // retain the consumed marker at least until the exchange is no longer valid,
      // and never overwrite an existing session hash or family. Store handle-to-family
      // associations, including rotated handles, through absolute expiry.
      if (await store.consumeAndInsert(hash(p.exchangeId),hash(token),record,Math.max(p.expiresAt,p.authTime+MAX_AUTH_AGE+1)) !== true) return null;
      return {token,session:view(record)};
    } catch {return null;}
  }
  async function lookup(token) {
    if (typeof token !== "string" || !TOKEN.test(token)) return null;
    const now = clock(), key = hash(token), r = await store.read(key);
    if (!validTime(now) || !validRecord(r,now)) return null;
    // The trusted approval adapter must fail closed if current upstream role/assignment
    // or independent approval cannot be confirmed. Version changes revoke sessions.
    const a = await readApproval(r.binding);
    const checkedAt = clock();
    if (!validTime(checkedAt) || checkedAt < now || !validRecord(r,checkedAt) ||
        !activeApproval(a,r.binding,r.role,checkedAt) || a.version !== r.approvalVersion) return null;
    // A concurrent logout or rotation may have completed during the authority read.
    const current = await store.read(key), completedAt = clock();
    if (!validTime(completedAt) || completedAt < checkedAt || !validRecord(current,completedAt) ||
        !same(current,r) || !activeApproval(a,current.binding,current.role,completedAt)) return null;
    return {now:completedAt,key,r:current,a};
  }
  async function resolve(token,scope) {
    try {
      const found = await lookup(token);
      return found && ROLE_SCOPES[found.r.role].includes(scope) ? view(found.r) : null;
    } catch {return null;}
  }
  async function renew(token) {
    try {
      const found = await lookup(token);
      if (!found) return null;
      const {now,key,r,a} = found, next = newToken();
      const absoluteUntil = Math.min(r.absoluteUntil,a.expiresAt);
      const replacement = {...r,absoluteUntil,idleUntil:Math.min(now+IDLE,absoluteUntil)};
      // Store atomically compares the entire old record and rotates the key, rejecting
      // expired/revoked or concurrent predecessors. Retain handle-to-family mapping;
      // never resurrect a revoked family.
      if (await store.rotate(key,r,hash(next),replacement,now) !== true) return null;
      return {token:next,session:view(replacement)};
    } catch {return null;}
  }
  async function logout(token) {
    if (typeof token !== "string" || !TOKEN.test(token)) return false;
    try { // A rotated predecessor is invalid for access, but must still identify its
    // family for revocation until absolute expiry. Rotation and family revocation
    // must serialize so concurrent logout cannot leave a valid successor.
    return await store.revokeFamilyByHandle(hash(token)) === true; } catch {return false;}
  }
  return Object.freeze({issue,resolve,renew,logout});
}
export function workforceSessionCookie(token,maxAgeSeconds) {
  if (typeof token !== "string" || !TOKEN.test(token) || !Number.isSafeInteger(maxAgeSeconds) ||
      maxAgeSeconds < 1 || maxAgeSeconds > IDLE) throw new TypeError("Invalid session cookie.");
  return "__Host-np_workforce_session="+token+"; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age="+maxAgeSeconds;
}
export const clearWorkforceSessionCookie = "__Host-np_workforce_session=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0";
