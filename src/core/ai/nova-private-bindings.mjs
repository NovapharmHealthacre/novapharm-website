import { answerGovernedBedrockMedicineQuestion } from "./nova-governed-medicine-answer.mjs";
import { createNovaAuthorityVerifier, novaAuthoritySubject } from "./nova-signed-authority.mjs";
import { createNovaDurableAudit, createNovaAnswerAuditSinks } from "./nova-durable-audit.mjs";
import { createNovaBedrockRuntime } from "./nova-bedrock-runtime.mjs";
import { createNovaNormalizedQuestionRetrieval } from "../../data/nova-atlas-retrieval.mjs";
const deny=()=>Object.assign(new Error("NOVA private binding denied"),{code:"nova_private_binding_denied"});
// Trusted server composition, not an HTTP handler. No credentials are read
// from a request. External authority service signs each scoped subject.
export function createNovaPrivateBindings({enabled=false,identity,publicKeyPem,checkCurrent,fetchReceipt,
  sdk,dynamoClient,ledgerTable,budgetKey,auditTable,packetCollection,verifyInputTokenBound,clock=Date.now}={}) {
  if(enabled!==true||identity?.verified!==true||identity?.mfaVerified!==true||
      !Array.isArray(identity.accessScopes)||!identity.accessScopes.some(s=>["board","admin","intelligence:research"].includes(s))||
      typeof fetchReceipt!=="function"||ledgerTable===auditTable||
      packetCollection?.collectionName!=="npi_nova_normalized_evidence"||typeof packetCollection.find!=="function")throw deny();
  const {principalId,workspaceId,sessionRevision}=identity;
  const verifyReceipt=createNovaAuthorityVerifier({enabled:true,publicKeyPem,principalId,workspaceId,sessionRevision,checkCurrent,clock});
  async function approved(purpose,value) {
    const subjectSha256=novaAuthoritySubject(value);
    const receipt=await fetchReceipt(Object.freeze({purpose,subjectSha256,principalId,workspaceId,sessionRevision}));
    return verifyReceipt(receipt,{purpose,subjectSha256});
  }
  const audit=createNovaDurableAudit({enabled:true,client:dynamoClient,tableName:auditTable,workspaceId,principalId,clock});
  const answerSinks=createNovaAnswerAuditSinks({enabled:true,client:dynamoClient,tableName:auditTable,
    workspaceId,principalId,sessionRevision,clock});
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
  // Only expose bounded question execution. Never expose raw provider or
  // collection handles to an untrusted caller, even on the private estate.
  const authority=Object.freeze({verified:true,mfaVerified:true,principalId,workspaceId,
    authorityRevision:sessionRevision,accessScopes:Object.freeze([...identity.accessScopes])});
  const answerMedicineQuestion=({medicineId,question}={})=>{
    const atlas=createNovaNormalizedQuestionRetrieval({enabled:true,workspaceId,medicineId,packetCollection,clock,
      verifySession:()=>approved("nova-atlas-session",{principalId,workspaceId,sessionRevision}),
      verifyLineageAdmission:subject=>approved("nova-normalized-lineage",subject),
      verifyResourceExternalAiRight:subject=>approved("nova-normalized-resource-right",subject),
      verifyCurrentSnapshot:subject=>approved("nova-normalized-snapshot",subject)});
    return answerGovernedBedrockMedicineQuestion({
    authority,medicineId,question,loadAcceptedEvidence:atlas.loadAcceptedEvidence,
    resolveSourceRight:atlas.resolveSourceRight,
    verifyCurrentAuthority:async snapshot=>await approved("nova-medicine-authority",snapshot)&&await atlas.verifyCurrentAuthority(snapshot),
    recordAudit:answerSinks.recordAudit,recordMetric:answerSinks.recordMetric,
    provider:Object.freeze({id:bedrock.id,complete:input=>{
      if(typeof input?.verifyEgressAuthority!=="function")throw deny();
      return bedrock.complete(input);
    }}),clock
    });
  };
  return Object.freeze({answerMedicineQuestion,close:bedrock.close,productionCertified:false});
}

// Request-local authenticated composition contract. The identity resolver and
// runtime factory are server-owned dependencies; request bodies cannot carry
// sessions, provider configuration, source grants or collection handles.
export function createNovaAuthenticatedQuestionBoundary({enabled=false,resolveSession,createRuntime}={}) {
  if(enabled!==true||typeof resolveSession!=="function"||typeof createRuntime!=="function")throw deny();
  const id=v=>typeof v==="string"&&/^[A-Za-z0-9][A-Za-z0-9._:/-]{1,127}$/u.test(v);
  const permitted=new Set(["board","admin","intelligence:research"]);
  const snapshot=s=>{
    if(s?.verified!==true||s.mfaVerified!==true||![s.principalId,s.sessionRevision].every(id)||
       typeof s.workspaceId!=="string"||!/^[a-z0-9][a-z0-9_-]{2,63}$/u.test(s.workspaceId)||
       !Array.isArray(s.accessScopes)||!s.accessScopes.every(v=>typeof v==="string")||
       !s.accessScopes.some(v=>permitted.has(v)))throw deny();
    return Object.freeze({verified:true,mfaVerified:true,principalId:s.principalId,workspaceId:s.workspaceId,
      sessionRevision:s.sessionRevision,accessScopes:Object.freeze([...new Set(s.accessScopes)].sort())});
  };
  return async function answer(request) {
    if(!request||typeof request!=="object"||Array.isArray(request)||
       Object.keys(request).length!==2||!Object.hasOwn(request,"medicineId")||!Object.hasOwn(request,"question")||
       !id(request.medicineId)||typeof request.question!=="string"||!request.question.trim()||request.question.length>800)throw deny();
    const question=Object.freeze({medicineId:request.medicineId,question:request.question});
    const identity=snapshot(await resolveSession());
    const runtime=await createRuntime(identity);
    try {
      if(runtime?.productionCertified!==false||typeof runtime.answerMedicineQuestion!=="function"||
         typeof runtime.close!=="function")throw deny();
      if(JSON.stringify(snapshot(await resolveSession()))!==JSON.stringify(identity))throw deny();
      const result=await runtime.answerMedicineQuestion(question);
      if(JSON.stringify(snapshot(await resolveSession()))!==JSON.stringify(identity)||
         result?.productionCertified!==false||result?.status!=="draft_requires_human_review"||
         result?.controls?.productionWriteAllowed!==false)throw deny();
      return result;
    } finally { if(typeof runtime?.close==="function")await runtime.close(); }
  };
}
