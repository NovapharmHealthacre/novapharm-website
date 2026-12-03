import { handler as proof } from "./index.mjs";
import { COGNITO_STAGING_CLIENT_ID } from "../../src/core/cognito-workforce-id-proof.mjs";
const unavailable=()=>({statusCode:503,headers:{"cache-control":"no-store","content-type":"text/plain; charset=utf-8","x-content-type-options":"nosniff","x-robots-tag":"noindex, nofollow","referrer-policy":"no-referrer","content-security-policy":"default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"},body:"Workforce identity proof unavailable."});
async function loadSecret(arn) {
  const { SecretsManagerClient, GetSecretValueCommand }=await import("@aws-sdk/client-secrets-manager");
  const client=new SecretsManagerClient({region:"eu-north-1",maxAttempts:2});
  try {const result=await client.send(new GetSecretValueCommand({SecretId:arn}));return JSON.parse(result.SecretString);}
  finally {client.destroy();}
}
export async function handle(event,{env=process.env,readSecret=loadSecret,runProof=proof}={}) {
  if(event?.rawPath==="/healthz" || env.WORKFORCE_PROOF_ENABLED!=="true" || event?.requestContext?.http?.method!=="GET")return runProof(event,{env});
  if(!["/workforce/start","/workforce/callback"].includes(event.rawPath))return unavailable();
  if(!/^arn:aws:secretsmanager:eu-north-1:[0-9]{12}:secret:novapharm\/staging\/workforce-identity-proof-[A-Za-z0-9]+$/.test(env.WORKFORCE_PROOF_SECRET_ARN||""))return unavailable();
  try {
    const s=await readSecret(env.WORKFORCE_PROOF_SECRET_ARN);
    if(s.COGNITO_CLIENT_ID!==COGNITO_STAGING_CLIENT_ID || typeof s.COGNITO_CLIENT_SECRET!=="string" || typeof s.COGNITO_TRANSACTION_KEY!=="string")return unavailable();
    return await runProof(event,{env:{...env,COGNITO_CLIENT_SECRET:s.COGNITO_CLIENT_SECRET,COGNITO_TRANSACTION_KEY:s.COGNITO_TRANSACTION_KEY}});
  }catch{return unavailable();}
}
export const handler=event=>handle(event);
