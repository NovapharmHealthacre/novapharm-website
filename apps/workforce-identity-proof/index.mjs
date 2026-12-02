import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { verifyCognitoWorkforceIdToken, COGNITO_STAGING_CLIENT_ID } from "../../src/core/cognito-workforce-id-proof.mjs";

const domain = "https://novapharm-staging-250675045172.auth.eu-north-1.amazoncognito.com";
const cookie = "__Host-np_workforce_proof";
const headers = {"cache-control":"no-store","referrer-policy":"no-referrer","x-content-type-options":"nosniff","x-robots-tag":"noindex, nofollow","content-security-policy":"default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"};
const originPattern = /^https:\/\/[a-z0-9]{10}\.execute-api\.eu-north-1\.amazonaws\.com$/;
const b64 = bytes => bytes.toString("base64url");
const sign = (key, value) => createHmac("sha256",key).update(value).digest("base64url");
const clearCookie = cookie+"=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0";
const page = (statusCode, message, cookies=[]) => ({statusCode,headers:{...headers,"content-type":"text/plain; charset=utf-8"},cookies,body:message});
function configuration(env) {
  if(env.WORKFORCE_PROOF_ENABLED!=="true" || !originPattern.test(env.WORKFORCE_PROOF_ORIGIN||"") ||
    typeof env.COGNITO_CLIENT_SECRET!=="string" || env.COGNITO_CLIENT_SECRET.length<20 ||
    typeof env.COGNITO_TRANSACTION_KEY!=="string" || env.COGNITO_TRANSACTION_KEY.length<32 ||
    typeof env.WORKFORCE_PILOT_EMAIL!=="string" || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(env.WORKFORCE_PILOT_EMAIL)) return null;
  return {origin:env.WORKFORCE_PROOF_ORIGIN, callback:env.WORKFORCE_PROOF_ORIGIN+"/workforce/callback",secret:env.COGNITO_CLIENT_SECRET,key:env.COGNITO_TRANSACTION_KEY,pilot:env.WORKFORCE_PILOT_EMAIL.toLowerCase()};
}
function transaction(config,now) {
  const state=b64(randomBytes(32)),nonce=b64(randomBytes(32)),verifier=b64(randomBytes(48));
  const payload=b64(Buffer.from(JSON.stringify({state,nonce,verifier,at:now})));
  return {state,nonce,verifier,value:payload+"."+sign(config.key,payload)};
}
function readTransaction(config,event,state,now) {
  if(typeof state!=="string"||!/^[A-Za-z0-9_-]{43}$/.test(state))return null;
  const values=(event.cookies||[]).filter(v=>typeof v==="string"&&v.startsWith(cookie+"="));
  if(values.length!==1||values[0].length>2048)return null;
  const parts=values[0].slice(cookie.length+1).split(".");
  if(parts.length!==2||!/^[A-Za-z0-9_-]{43}$/.test(parts[1]))return null;
  const actual=Buffer.from(parts[1],"base64url"),expected=Buffer.from(sign(config.key,parts[0]),"base64url");
  if(actual.length!==expected.length||!timingSafeEqual(actual,expected))return null;
  try {
    const data=JSON.parse(Buffer.from(parts[0],"base64url").toString("utf8"));
    if(data.state!==state||!Number.isSafeInteger(data.at)||data.at>now||now-data.at>300000||
       !/^[A-Za-z0-9_-]{43}$/.test(data.nonce)||!/^[A-Za-z0-9_-]{64}$/.test(data.verifier))return null;
    return data;
  } catch{return null;}
}
// Fixed categories only: never emit claims, tokens, cookies, codes, email, URLs or exception text.
const verificationReasons = new Map([
  ["Unapproved Cognito pool or app client.","verifier_configuration"],
  ["Malformed identity token.","token_format"],
  ["Malformed JWT segments.","token_format"],
  ["Unparseable identity token.","token_format"],
  ["Unapproved signature algorithm.","signature_algorithm"],
  ["Cognito signing keys unavailable.","jwks_unavailable"],
  ["Oversized signing-key response.","jwks_format"],
  ["Invalid Cognito signing keys.","jwks_format"],
  ["Unexpected signing-key set.","jwks_format"],
  ["Untrusted or ambiguous Cognito signing key.","jwks_key"],
  ["Invalid Cognito signature.","signature_invalid"],
  ["Issuer, audience, or token type mismatch.","token_binding"],
  ["Identity nonce mismatch.","nonce_mismatch"],
  ["Identity token expired or has invalid timestamps.","token_freshness"],
  ["Invalid Cognito subject.","subject_format"],
  ["Unapproved federated identity provider.","provider_identity"],
  ["Required email claim missing.","email_claim"],
]);
const recordDiagnostic = reason => console.info(JSON.stringify({event:"workforce_identity_proof",reason}));
export async function handler(event,{env=process.env,fetcher=globalThis.fetch,verify=verifyCognitoWorkforceIdToken,now=Date.now(),diagnostic=recordDiagnostic}={}) {
  if(event?.requestContext?.http?.method!=="GET")return page(405,"Method not allowed.");
  if(event.rawPath==="/healthz")return page(200,"Workforce identity proof only; no portal session issued.");
  const config=configuration(env);
  if(!config)return page(503,"Workforce identity proof not enabled.");
  if(event.requestContext.domainName!==new URL(config.origin).hostname||event.requestContext.stage!=="$default")return page(400,"Unrecognised destination.");
  if(event.rawPath==="/workforce/start"){
    const tx=transaction(config,now);
    const target=new URL("/oauth2/authorize",domain);
    for(const [key,value] of Object.entries({response_type:"code",client_id:COGNITO_STAGING_CLIENT_ID,redirect_uri:config.callback,scope:"openid email profile",identity_provider:"EntraP1",state:tx.state,nonce:tx.nonce,code_challenge_method:"S256",code_challenge:b64(createHash("sha256").update(tx.verifier).digest()),prompt:"login"}))target.searchParams.set(key,value);
    return {statusCode:302,headers:{...headers,location:target.toString()},cookies:[cookie+"="+tx.value+"; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=300"],body:""};
  }
  if(event.rawPath!=="/workforce/callback")return page(404,"Not found.");
  const fail=reason=>{diagnostic(reason);return page(401,"Microsoft identity could not be verified. Restart the sign-in test.",[clearCookie]);};
  let stage="callback_query";
  try{
    const query=new URLSearchParams(event.rawQueryString||"");
    if(query.has("error"))return fail("upstream_oauth_error");
    if(query.getAll("state").length!==1||query.getAll("code").length!==1)return fail("callback_query");
    stage="transaction_invalid";
    const tx=readTransaction(config,event,query.get("state"),now),code=query.get("code");
    if(!tx||!code||!/^[A-Za-z0-9._~-]{8,2048}$/.test(code))return fail("transaction_invalid");
    stage="token_exchange_unavailable";
    const response=await fetcher(domain+"/oauth2/token",{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded",authorization:"Basic "+Buffer.from(COGNITO_STAGING_CLIENT_ID+":"+config.secret).toString("base64")},body:new URLSearchParams({grant_type:"authorization_code",code,redirect_uri:config.callback,code_verifier:tx.verifier}).toString(),redirect:"error",cache:"no-store",signal:AbortSignal.timeout(8000)});
    if(!response.ok)return fail("token_exchange_rejected");
    stage="token_response_invalid";
    const raw=await response.text();if(raw.length>32000)return fail("token_response_invalid");
    const data=JSON.parse(raw);if(typeof data.id_token!=="string")return fail("token_response_invalid");
    stage="token_verification";
    const identity=await verify(data.id_token,{nonce:tx.nonce,fetchImplementation:fetcher,now:Math.floor(now/1000)});
    if(identity.email!==config.pilot)return fail("pilot_identity_mismatch");
    diagnostic("identity_verified");
    return page(200,"Microsoft Entra identity verified. No portal session or role issued. MFA must be confirmed independently in Microsoft sign-in logs.",[clearCookie]);
  }catch(error){return fail(stage==="token_verification"?(verificationReasons.get(error?.message)||"verification_unclassified"):stage);}
}
