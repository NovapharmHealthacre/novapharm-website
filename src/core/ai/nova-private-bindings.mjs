import { createNovaAuthorityVerifier, novaAuthoritySubject } from "./nova-signed-authority.mjs";
import { createNovaDurableAudit } from "./nova-durable-audit.mjs";
import { createNovaBedrockRuntime } from "./nova-bedrock-runtime.mjs";
import { createNovaAtlasRetrieval } from "../../data/nova-atlas-retrieval.mjs";
const deny=()=>Object.assign(new Error("NOVA private binding denied"),{code:"nova_private_binding_denied"});
// Trusted server composition, not an HTTP handler. No credentials are read
// from a request. External authority service signs each scoped subject.
export function createNovaPrivateBindings({enabled=false,identity,publicKeyPem,checkCurrent,fetchReceipt,
  sdk,dynamoClient,ledgerTable,budgetKey,auditTable,evidenceCollection,rightsCollection,verifyInputTokenBound,clock=Date.now}={}) {
  if(enabled!==true||identity?.verified!==true||identity?.mfaVerified!==true||
      !Array.isArray(identity.accessScopes)||!identity.accessScopes.some(s=>["board","admin","intelligence:research"].includes(s))||
      typeof fetchReceipt!=="function"||ledgerTable===auditTable)throw deny();
  const {principalId,workspaceId,sessionRevision}=identity;
  const verifyReceipt=createNovaAuthorityVerifier({enabled:true,publicKeyPem,principalId,workspaceId,sessionRevision,checkCurrent,clock});
  async function approved(purpose,value) {
    const subjectSha256=novaAuthoritySubject(value);
    const receipt=await fetchReceipt(Object.freeze({purpose,subjectSha256,principalId,workspaceId,sessionRevision}));
    return verifyReceipt(receipt,{purpose,subjectSha256});
  }
  const audit=createNovaDurableAudit({enabled:true,client:dynamoClient,tableName:auditTable,workspaceId,principalId,clock});
  const atlas=createNovaAtlasRetrieval({enabled:true,workspaceId,evidenceCollection,rightsCollection,
    verifySession:async()=>approved("nova-atlas-session",{principalId,workspaceId,sessionRevision}),
    verifyEvidenceAdmission:row=>approved("nova-evidence-admission",row),
    verifySignedRight:row=>approved("nova-source-right",row)});
  const bedrock=createNovaBedrockRuntime({enabled:true,sdk,dynamoClient,tableName:ledgerTable,budgetKey,now:clock,
    verifyInputTokenBound,recordAudit:audit,
    authorize:async request=>{
      // First binding permits only the operational model. Global routing stays
      // disabled until independently accepted for this specific data class.
      if(request.tier!=="operational")return null;
      const subject={id:request.id,modelId:request.modelId,region:request.region,sourceIds:request.sourceIds,
        system:request.system,prompt:request.prompt,maxOutputTokens:request.maxOutputTokens,dataClass:"public-nonpersonal"};
      if(!await approved("nova-inference",subject))return null;
      return {approved:true,dataClass:"public-nonpersonal",modelId:request.modelId,
        providerRightsApproved:true,productionWriteAllowed:false,globalProcessingApproved:false};
    }});
  // Deliberately no customer route or change to the existing OpenAI gateway.
  return Object.freeze({atlas,bedrock,close:bedrock.close,productionCertified:false});
}
