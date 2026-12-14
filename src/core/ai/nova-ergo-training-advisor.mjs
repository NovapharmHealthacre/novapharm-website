import { prepareErgoTrainingPlan } from "./nova-ergo-training-plan.mjs";
import { createNovaBedrockRuntime } from "./nova-bedrock-runtime.mjs";
import { createNovaDurableAudit } from "./nova-durable-audit.mjs";
import { createNovaAuthorityVerifier, novaAuthoritySubject } from "./nova-signed-authority.mjs";
const MODEL="global.amazon.ergo-1.0", REGION="eu-north-1";
const SYSTEM="You are a non-clinical ML engineering advisor. Return review-only recommendations using synthetic examples. Do not execute code, request secrets, or propose production changes.";
const SOURCE="nova-ergo-advisory-synthetic-v1";
const deny=()=>Object.assign(new Error("NOVA Ergo advisory denied"),{code:"nova_ergo_advisory_denied"});
// Trusted server composition. One plan and one attempt per instance.
// No HTTP exposure, training output admission, data reads or tool execution.
export function createNovaErgoTrainingAdvisor({enabled=false,identity,planMetadata,publicKeyPem,checkCurrent,fetchReceipt,
  sdk,dynamoClient,ledgerTable,budgetKey,auditTable,verifyInputTokenBound,clock=Date.now}={}) {
  if(enabled!==true||identity?.verified!==true||identity?.mfaVerified!==true||
    !Array.isArray(identity.accessScopes)||!identity.accessScopes.includes("intelligence:engineering")||
    typeof fetchReceipt!=="function"||typeof verifyInputTokenBound!=="function"||
    typeof clock!=="function"||ledgerTable!=="novapharm-nova-ergo-staging-budget"||
    auditTable!=="novapharm-nova-ergo-staging-audit"||budgetKey!=="ergo-advisory-staging")throw deny();
  const plan=prepareErgoTrainingPlan(planMetadata);
  if(plan.status!=="review-only")throw deny();
  const {principalId,workspaceId,sessionRevision}=identity;
  const verifier=createNovaAuthorityVerifier({enabled:true,publicKeyPem,principalId,workspaceId,sessionRevision,checkCurrent,clock});
  const audit=createNovaDurableAudit({enabled:true,client:dynamoClient,tableName:auditTable,workspaceId,principalId,clock});
  const runtime=createNovaBedrockRuntime({enabled:true,sdk,dynamoClient,tableName:ledgerTable,budgetKey,now:clock,
    verifyInputTokenBound,recordAudit:audit,authorize:async request=>{
      if(request.modelId!==MODEL||request.tier!=="advanced"||request.region!==REGION||
        request.system!==SYSTEM||request.prompt!==plan.advisoryPrompt||
        request.sourceIds.length!==1||request.sourceIds[0]!==SOURCE)return null;
      const subjectSha256=novaAuthoritySubject({scope:"ergo-training-advisory-v1",planSha256:plan.planSha256,
        requestId:request.id,modelId:MODEL,region:REGION,tier:"advanced",dataClass:"public-nonpersonal",
        globalProcessingApproved:true,providerRightsApproved:true,productionWriteAllowed:false,
        outputTrainingUseAllowed:false,sourceIds:request.sourceIds,system:SYSTEM,prompt:plan.advisoryPrompt,
        maxOutputTokens:request.maxOutputTokens,ledgerTable,budgetKey,auditTable});
      const scope=Object.freeze({purpose:"nova-inference",subjectSha256,principalId,workspaceId,sessionRevision});
      if(!await verifier(await fetchReceipt(scope),scope))return null;
      return {approved:true,dataClass:"public-nonpersonal",modelId:MODEL,providerRightsApproved:true,
        globalProcessingApproved:true,productionWriteAllowed:false};
    }});
  let used=false;
  return Object.freeze({
    async advise(...args){
      if(args.length||used)throw deny();
      used=true;
      const result=await runtime.complete({tier:"advanced",system:SYSTEM,prompt:plan.advisoryPrompt,
        sourceManifest:{verifiedServerSide:true,externalAiRightsApproved:true,humanReviewRequired:true,sourceIds:[SOURCE]}});
      if(result.modelId!==MODEL||result.status!=="draft_requires_human_review"||
        result.productionCertified!==false||result.productionWriteAllowed!==false)throw deny();
      return Object.freeze({status:"advisory_requires_human_review",modelId:MODEL,planSha256:plan.planSha256,
        advisoryText:result.text,executionEnabled:false,weightsUpdated:false,productionCertified:false,
        outputTrainingUseAllowed:false});
    },close:runtime.close
  });
}
