import { createHash, createPublicKey, verify } from "node:crypto";
const deny = code => Object.assign(new Error(code), { code });
const ID = /^[A-Za-z0-9][A-Za-z0-9._:/-]{1,127}$/u;
const SHA = /^[a-f0-9]{64}$/u;
const id = v => typeof v === "string" && ID.test(v);
const sha = v => typeof v === "string" && SHA.test(v);
const hash = v => createHash("sha256").update(JSON.stringify(v)).digest("hex");
const time = v => Number.isSafeInteger(v) && v >= 0;
const claims = ["purpose","subjectSha256","principalId","workspaceId","sessionRevision","decisionId","issuedAt","expiresAt","approved"];
const purposes = new Set(["nova-inference","nova-evidence-admission","nova-source-right","nova-atlas-session","nova-medicine-authority","nova-normalized-lineage","nova-normalized-resource-right","nova-normalized-snapshot"]);
export function novaAuthoritySubject(value) { return hash(value); }
export function novaAuthoritySigningBytes(payload) {
  if (!payload || Object.keys(payload).length !== claims.length || claims.some(k => !Object.hasOwn(payload,k)))
    throw deny("nova_authority_claims");
  return Buffer.from(JSON.stringify(claims.map(k => [k,payload[k]])), "utf8");
}
// Public keys and revocation reader are installed by independent security owner.
// No signing key or client grant is accepted by this verifier.
export function createNovaAuthorityVerifier({ enabled=false, publicKeyPem, principalId, workspaceId, sessionRevision,
  checkCurrent, clock=Date.now }={}) {
  if (enabled!==true || ![principalId,workspaceId,sessionRevision].every(id) || typeof checkCurrent!=="function")
    throw deny("nova_authority_disabled");
  const key=createPublicKey(publicKeyPem);
  if (key.asymmetricKeyType!=="ed25519") throw deny("nova_authority_key");
  return async function verifyReceipt(receipt,{purpose,subjectSha256}={}) {
    try {
      if (!purposes.has(purpose)||!sha(subjectSha256)||!receipt ||
          Object.keys(receipt).some(k=>k!=="payload"&&k!=="signature")) return false;
      const p=receipt.payload;
      const signed=novaAuthoritySigningBytes(p);
      const now=clock();
      if (!time(now)||!time(p.issuedAt)||!time(p.expiresAt)||p.issuedAt>now||p.expiresAt<=now||
          p.expiresAt-p.issuedAt>60000||p.approved!==true||p.purpose!==purpose||
          p.subjectSha256!==subjectSha256||p.principalId!==principalId||p.workspaceId!==workspaceId||
          p.sessionRevision!==sessionRevision||!id(p.decisionId)||
          typeof receipt.signature!=="string"||!/^[A-Za-z0-9_-]{86}$/u.test(receipt.signature)) return false;
      if (!verify(null,signed,key,Buffer.from(receipt.signature,"base64url"))) return false;
      const current=await checkCurrent(Object.freeze({principalId,workspaceId,sessionRevision,
        decisionId:p.decisionId,purpose,subjectSha256}));
      const after=clock();
      return current===true&&time(after)&&after>=now&&after<p.expiresAt;
    } catch { return false; }
  };
}
