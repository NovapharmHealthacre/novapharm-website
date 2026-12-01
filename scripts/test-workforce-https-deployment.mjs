import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { handle } from "../apps/workforce-identity-proof/runtime.mjs";
import { COGNITO_STAGING_CLIENT_ID } from "../src/core/cognito-workforce-id-proof.mjs";
const env={WORKFORCE_PROOF_ENABLED:"true",WORKFORCE_PROOF_SECRET_ARN:"arn:aws:secretsmanager:eu-north-1:123456789012:secret:novapharm/staging/workforce-identity-proof-abcdef"};
const event=path=>({rawPath:path,requestContext:{http:{method:"GET"}}});
test("runtime reads only dedicated secret, never when disabled or healthy",async()=>{
  let reads=0;
  const opts={env,readSecret:async arn=>{reads++;assert.equal(arn,env.WORKFORCE_PROOF_SECRET_ARN);return {COGNITO_CLIENT_ID:COGNITO_STAGING_CLIENT_ID,COGNITO_CLIENT_SECRET:"synthetic",COGNITO_TRANSACTION_KEY:"synthetic"};},runProof:async()=>({statusCode:200})};
  await handle(event("/healthz"),opts);await handle(event("/workforce/start"),{...opts,env:{}});assert.equal(reads,0);
  assert.equal((await handle(event("/workforce/start"),opts)).statusCode,200);assert.equal(reads,1);
  assert.equal((await handle(event("/workforce/start"),{...opts,readSecret:async()=>({COGNITO_CLIENT_ID:"wrong"})})).statusCode,503);
  assert.equal((await handle(event("/workforce/start"),{...opts,env:{...env,WORKFORCE_PROOF_SECRET_ARN:"wrong"}})).statusCode,503);
});
test("CloudFormation proof default-off and least privilege",()=>{
  const p=JSON.parse(readFileSync(new URL("../infra/aws/workforce-identity-proof-staging.json",import.meta.url)));
  assert.equal(p.Resources.Function.Properties.Runtime,"nodejs24.x");
  assert.equal(p.Parameters.ProofEnabled.Default,"false");
  assert.equal(p.Resources.Function.Properties.ReservedConcurrentExecutions,2);
  assert.deepEqual(Object.values(p.Resources).filter(x=>x.Type==="AWS::ApiGatewayV2::Route").map(x=>x.Properties.RouteKey).sort(),["GET /healthz","GET /workforce/callback","GET /workforce/start"]);
  const policies=p.Resources.Role.Properties.Policies.flatMap(x=>x.PolicyDocument.Statement);
  assert.deepEqual(policies[0],{Effect:"Allow",Action:"secretsmanager:GetSecretValue",Resource:{Ref:"ProofSecretArn"}});
  assert.ok(policies.every(x=>x.Resource!=="*"));
  assert.equal(Object.values(p.Resources).some(x=>/DynamoDB|RDS|ECS/.test(x.Type)),false);
  assert.equal(p.Resources.Stage.Properties.AccessLogSettings,undefined);
});
