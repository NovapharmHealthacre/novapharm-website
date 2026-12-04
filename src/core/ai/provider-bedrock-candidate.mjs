import { randomUUID } from "node:crypto";
import { redactSecrets } from "./redaction-service.mjs";

// Candidate only. No SDK construction, network call, credential or deployment at import.
export const NOVA_BEDROCK_MODELS = Object.freeze({
  operational: "openai.gpt-oss-120b-1:0",
  advanced: "global.amazon.ergo-1.0"
});
const fail = code => Object.assign(new Error(code), { code });
const validId = s => typeof s === "string" && /^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,127}$/u.test(s);
const MAX_OUTPUT = 380;

const isRecord = value => value !== null && typeof value === "object" && !Array.isArray(value);
const hasOnly = (value, key) => isRecord(value) &&
  Object.hasOwn(value, key) && Object.keys(value).length === 1;

// Single-turn Converse session: accept known reasoning blocks but never
// retain, expose, audit, or send the provider's private reasoning back.
function isDiscardableReasoning(value) {
  if (hasOnly(value, "redactedContent"))
    return value.redactedContent instanceof Uint8Array;
  if (!hasOnly(value, "reasoningText") || !isRecord(value.reasoningText)) return false;
  const block = value.reasoningText;
  return Object.hasOwn(block, "text") && typeof block.text === "string" &&
    Object.keys(block).every(key => key === "text" || key === "signature") &&
    (!Object.hasOwn(block, "signature") || typeof block.signature === "string");
}

export function createNovaBedrockCandidate({
  enabled = false, region = "eu-north-1", client, makeConverseCommand,
  authorize, reserve, settle, recordAudit
} = {}) {
  if (enabled !== true || region !== "eu-north-1") throw fail("nova_bedrock_disabled");
  if (typeof client?.send !== "function" ||
      [makeConverseCommand, authorize, reserve, settle, recordAudit].some(f => typeof f !== "function"))
    throw fail("nova_bedrock_dependencies_missing");

  return Object.freeze({
    id: "bedrock-candidate",
    async complete({ system, prompt, sourceManifest, tier = "operational", verifyEgressAuthority } = {}) {
      if (verifyEgressAuthority !== undefined && typeof verifyEgressAuthority !== "function")
        throw fail("nova_bedrock_authority_rejected");
      const modelId = Object.hasOwn(NOVA_BEDROCK_MODELS, tier) ? NOVA_BEDROCK_MODELS[tier] : null;
      if (!modelId) throw fail("nova_bedrock_model_rejected");
      const ids = sourceManifest?.sourceIds;
      if (sourceManifest?.verifiedServerSide !== true ||
          sourceManifest?.externalAiRightsApproved !== true ||
          sourceManifest?.humanReviewRequired !== true ||
          !Array.isArray(ids) || !ids.length || ids.length > 16 ||
          !ids.every(validId) || new Set(ids).size !== ids.length)
        throw fail("nova_bedrock_source_rights");
      if (typeof system !== "string" || typeof prompt !== "string" ||
          !system.trim() || !prompt.trim() || system.length > 3000 || prompt.length > 14000 ||
          redactSecrets(system) !== system || redactSecrets(prompt) !== prompt)
        throw fail("nova_bedrock_input_rejected");

      const id = randomUUID();
      const request = Object.freeze({ id, modelId, tier, region, sourceIds: Object.freeze([...ids]),
        system, prompt, maxOutputTokens: MAX_OUTPUT });
      // Must be an independently injected server authority; never bind to HTTP request flags.
      // First rollout allows only synthetic or independently verified public, non-personal data.
      const check = async () => {
        const grant = await authorize(request);
        if (grant?.approved !== true || grant?.dataClass !== "public-nonpersonal" ||
            grant?.modelId !== modelId || grant?.providerRightsApproved !== true ||
            grant?.productionWriteAllowed !== false ||
            (tier === "advanced" && grant?.globalProcessingApproved !== true))
          throw fail("nova_bedrock_authority_rejected");
        // Revalidate the exact medicine/source-rights snapshot after provider
        // authorization, including after ledger reservation and durable audit.
        if (verifyEgressAuthority && await verifyEgressAuthority() !== true)
          throw fail("nova_bedrock_authority_rejected");
      };
      await check();
      // Durable atomic ledger must reserve worst-case costs, including concurrent requests,
      // other AWS spend, verified prices and the stricter active financial limit.
      // Unknown price, credit eligibility, or budget state must result in denial.
      const reservation = await reserve(request);
      if (reservation?.committed !== true || reservation?.requestId !== id ||
          !validId(reservation?.reservationId)) throw fail("nova_bedrock_budget_denied");
      const event = { id, modelId, tier, reservationId: reservation.reservationId };
      // Keep reservation on any failure until independently reconciled; no auto retry/fallback.
      if ((await recordAudit({ ...event, stage: "preflight" }))?.committed !== true)
        throw fail("nova_bedrock_audit_denied");
      await check();
      const response = await client.send(makeConverseCommand({
        modelId, system: [{ text: system }],
        messages: [{ role: "user", content: [{ text: prompt }] }],
        inferenceConfig: { maxTokens: MAX_OUTPUT }
      }), { abortSignal: AbortSignal.timeout(20000) });
      const u = response?.usage;
      if (!Number.isSafeInteger(u?.inputTokens) || u.inputTokens < 0 ||
          !Number.isSafeInteger(u?.outputTokens) || u.outputTokens < 0 ||
          u.outputTokens > MAX_OUTPUT ||
          !Number.isSafeInteger(u.inputTokens + u.outputTokens) ||
          (u.totalTokens !== undefined && u.totalTokens !== u.inputTokens + u.outputTokens) ||
          // Cached token charges are not covered by this candidate settlement contract.
          [u.cacheReadInputTokens, u.cacheWriteInputTokens].some(n => n !== undefined && n !== 0))
        throw fail("nova_bedrock_usage_unverified");
      if ((await settle({ ...event, inputTokens: u.inputTokens, outputTokens: u.outputTokens }))?.committed !== true)
        throw fail("nova_bedrock_settlement_denied");
      if ((await recordAudit({ ...event, stage: "completed" }))?.committed !== true)
        throw fail("nova_bedrock_audit_denied");
      await check();
      const parts = response?.output?.message?.content;
      if (response?.stopReason !== "end_turn" || !Array.isArray(parts))
        throw fail("nova_bedrock_incomplete_response");
      const answer = [];
      for (const part of parts) {
        if (hasOnly(part, "text") && typeof part.text === "string") answer.push(part.text);
        else if (!hasOnly(part, "reasoningContent") || !isDiscardableReasoning(part.reasoningContent))
          throw fail("nova_bedrock_incomplete_response");
      }
      const text = answer.join("\n").trim();
      if (!text || text.length > 6000 || redactSecrets(text) !== text) throw fail("nova_bedrock_output_rejected");
      return Object.freeze({ status: "draft_requires_human_review", text, modelId,
        productionCertified: false, productionWriteAllowed: false });
    }
  });
}
