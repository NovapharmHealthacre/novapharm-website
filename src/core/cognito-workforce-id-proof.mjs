import { createPublicKey, verify } from "node:crypto";

export const COGNITO_STAGING_ISSUER = "https://cognito-idp.eu-north-1.amazonaws.com/eu-north-1_dZRAEzkYa";
export const COGNITO_STAGING_CLIENT_ID = "26al3v0so11731c1l1hglfa8d1";

const verificationCodes = Object.freeze(["issuer_configuration","token_format","token_format","token_format","signature_header","jwks_unavailable","jwks_format","jwks_format","jwks_format","jwks_key_match","signature_invalid","token_binding","nonce","token_time","subject","federation","email_claim"]);
class VerificationFailure extends Error {
  constructor(code, message) { super(message); this.code = code; }
}
export function workforceVerificationFailureCode(error) {
  return error instanceof VerificationFailure && verificationCodes.includes(error.code) ? error.code : "verification_unavailable";
}

export async function verifyCognitoWorkforceIdToken(token, {
  issuer = COGNITO_STAGING_ISSUER,
  clientId = COGNITO_STAGING_CLIENT_ID,
  nonce,
  fetchImplementation = fetch,
  now = Math.floor(Date.now() / 1000)
} = {}) {
  if (issuer !== COGNITO_STAGING_ISSUER || clientId !== COGNITO_STAGING_CLIENT_ID) throw new VerificationFailure("issuer_configuration", "Unapproved Cognito pool or app client.");
  if (typeof token !== "string" || token.length < 150 || token.length > 16000) throw new VerificationFailure("token_format", "Malformed identity token.");
  const parts = token.split(".");
  if (parts.length !== 3 || parts.some(part => !/^[A-Za-z0-9_-]+$/.test(part))) throw new VerificationFailure("token_format", "Malformed JWT segments.");
  let header;
  let payload;
  try {
    header = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
    payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
  } catch {
    throw new VerificationFailure("token_format", "Unparseable identity token.");
  }
  if (header?.alg !== "RS256" || typeof header.kid !== "string" || header.kid.length > 128 || !/^[A-Za-z0-9._+\/-]+={0,2}$/.test(header.kid)) throw new VerificationFailure("signature_header", "Unapproved signature algorithm.");
  const response = await fetchImplementation(COGNITO_STAGING_ISSUER + "/.well-known/jwks.json", { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new VerificationFailure("jwks_unavailable", "Cognito signing keys unavailable.");
  const body = await response.text();
  if (body.length > 50000) throw new VerificationFailure("jwks_format", "Oversized signing-key response.");
  let keySet;
  try { keySet = JSON.parse(body); } catch { throw new VerificationFailure("jwks_format", "Invalid Cognito signing keys."); }
  if (!Array.isArray(keySet.keys) || keySet.keys.length > 30) throw new VerificationFailure("jwks_format", "Unexpected signing-key set.");
  const matching = keySet.keys.filter(key => key && key.kid === header.kid && key.kty === "RSA" &&
    (!key.use || key.use === "sig") && (!key.alg || key.alg === "RS256"));
  if (matching.length !== 1) throw new VerificationFailure("jwks_key_match", "Untrusted or ambiguous Cognito signing key.");
  let valid = false;
  try {
    valid = verify("RSA-SHA256", Buffer.from(parts[0] + "." + parts[1]),
      createPublicKey({ key: matching[0], format: "jwk" }), Buffer.from(parts[2], "base64url"));
  } catch { valid = false; }
  if (!valid) throw new VerificationFailure("signature_invalid", "Invalid Cognito signature.");
  if (payload.iss !== issuer || payload.aud !== clientId || payload.token_use !== "id") throw new VerificationFailure("token_binding", "Issuer, audience, or token type mismatch.");
  if (typeof nonce !== "string" || !/^[A-Za-z0-9_-]{32,100}$/.test(nonce) || payload.nonce !== nonce) throw new VerificationFailure("nonce", "Identity nonce mismatch.");
  if (!Number.isSafeInteger(payload.iat) || payload.iat > now + 60 ||
      !Number.isSafeInteger(payload.exp) || payload.exp <= now || payload.exp <= payload.iat || payload.iat < now - 3600 ||
      (!Number.isSafeInteger(payload.auth_time) || payload.auth_time > now + 60 || payload.auth_time < now - 300)) {
    throw new VerificationFailure("token_time", "Identity token expired or has invalid timestamps.");
  }
  if (typeof payload.sub !== "string" || !/^[a-zA-Z0-9_-]{6,128}$/.test(payload.sub)) throw new VerificationFailure("subject", "Invalid Cognito subject.");
  let identities = payload.identities;
  if (typeof identities === "string") {
    try { identities = JSON.parse(identities); } catch { identities = null; }
  }
  if (!Array.isArray(identities) || identities.length !== 1 ||
      identities[0]?.providerName !== "EntraP1" || identities[0]?.providerType !== "OIDC" ||
      typeof identities[0]?.userId !== "string" ||
      !/^[a-zA-Z0-9_-]{6,128}$/.test(identities[0].userId)) {
    throw new VerificationFailure("federation", "Unapproved federated identity provider.");
  }
  if (typeof payload.email !== "string" || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(payload.email) || payload.email.length > 254) throw new VerificationFailure("email_claim", "Required email claim missing.");
  return Object.freeze({
    issuer,
    subject: payload.sub,
    provider: "entra-workforce-cognito",
    providerSubject: String(identities[0].userId),
    email: typeof payload.email === "string" ? payload.email.toLowerCase() : "",
    displayName: typeof payload.name === "string" ? payload.name.slice(0, 160) : ""
  });
}
