import { createNovaBedrockRuntime } from "./nova-bedrock-runtime.mjs";
import { createNovaDurableAudit } from "./nova-durable-audit.mjs";
import { createNovaAuthorityVerifier, novaAuthoritySubject } from "./nova-signed-authority.mjs";

const MODEL = "global.amazon.ergo-1.0";
const REGION = "eu-north-1";
const SYSTEM = "This is a synthetic engineering connectivity test. Return exactly ERGO_READY.";
const PROMPT = "Return the requested fixed token only.";
const SOURCE = "nova-ergo-synthetic-smoke-v1";
const deny = () => Object.assign(new Error("NOVA Ergo smoke denied"), { code: "nova_ergo_smoke_denied" });

// Trusted process composition only. No HTTP route, no user prompt, no data lake,
// no autonomous tools. Global processing must be explicitly signed for each call.
// Separate budget policy and audit storage; no provisioning or default activation.
export function createNovaErgoSmoke({
  enabled = false, identity, publicKeyPem, checkCurrent, fetchReceipt,
  sdk, dynamoClient, ledgerTable, budgetKey, auditTable,
  verifyInputTokenBound, clock = Date.now
} = {}) {
  if (enabled !== true || identity?.verified !== true || identity?.mfaVerified !== true ||
      !Array.isArray(identity.accessScopes) || !identity.accessScopes.includes("intelligence:engineering") ||
      typeof fetchReceipt !== "function" || typeof verifyInputTokenBound !== "function" ||
      typeof clock !== "function" || ledgerTable !== "novapharm-nova-ergo-staging-budget" ||
      auditTable !== "novapharm-nova-ergo-staging-audit" || budgetKey !== "ergo-synthetic-staging") throw deny();
  const { principalId, workspaceId, sessionRevision } = identity;
  const verifyReceipt = createNovaAuthorityVerifier({ enabled:true, publicKeyPem, principalId,
    workspaceId, sessionRevision, checkCurrent, clock });
  const recordAudit = createNovaDurableAudit({ enabled:true, client:dynamoClient,
    tableName:auditTable, workspaceId, principalId, clock });
  const runtime = createNovaBedrockRuntime({
    enabled:true, sdk, dynamoClient, tableName:ledgerTable, budgetKey, now:clock,
    verifyInputTokenBound, recordAudit,
    authorize: async request => {
      if (request.modelId !== MODEL || request.region !== REGION || request.tier !== "advanced" ||
          request.system !== SYSTEM || request.prompt !== PROMPT ||
          request.sourceIds.length !== 1 || request.sourceIds[0] !== SOURCE) return null;
      const subjectSha256 = novaAuthoritySubject({
        scope:"ergo-synthetic-connectivity-v1", requestId:request.id, modelId:MODEL,
        region:REGION, tier:"advanced", globalProcessingApproved:true,
        dataClass:"public-nonpersonal", providerRightsApproved:true, productionWriteAllowed:false,
        sourceIds:request.sourceIds, system:SYSTEM, prompt:PROMPT, maxOutputTokens:request.maxOutputTokens,
        ledgerTable, budgetKey, auditTable
      });
      const scope = Object.freeze({ purpose:"nova-inference", subjectSha256, principalId, workspaceId, sessionRevision });
      if (!await verifyReceipt(await fetchReceipt(scope), scope)) return null;
      return { approved:true, dataClass:"public-nonpersonal", modelId:MODEL,
        providerRightsApproved:true, productionWriteAllowed:false, globalProcessingApproved:true };
    }
  });
  // One attempt per constructed smoke instance. No retries after ambiguous outcomes.
  let used = false;
  return Object.freeze({
    async runSmoke(...args) {
      if (args.length || used) throw deny();
      used = true;
      const result = await runtime.complete({ tier:"advanced", system:SYSTEM, prompt:PROMPT,
        sourceManifest:{ verifiedServerSide:true, externalAiRightsApproved:true,
          humanReviewRequired:true, sourceIds:[SOURCE] } });
      if (result.modelId !== MODEL || result.text !== "ERGO_READY" ||
          result.productionCertified !== false || result.productionWriteAllowed !== false) throw deny();
      return Object.freeze({ status:"synthetic_smoke_passed", modelId:MODEL,
        productionCertified:false, productionWriteAllowed:false });
    },
    close:runtime.close
  });
}
