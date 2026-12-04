import { createNovaBedrockCandidate } from "./provider-bedrock-candidate.mjs";
import { createNovaDynamoBudgetLedger } from "./nova-dynamo-budget-ledger.mjs";

const deny = code => Object.assign(new Error(code), { code });
const REGION = "eu-north-1";
const validBound = n => Number.isSafeInteger(n) && n > 0;
// Trusted composition root only. SDK module and scoped Dynamo client are
// injected by the private server, never an HTTP caller. No default activation.
export function createNovaBedrockRuntime({
  enabled = false, sdk, dynamoClient, tableName, budgetKey,
  authorize, verifyInputTokenBound, recordAudit, now = Date.now
} = {}) {
  if (enabled !== true) throw deny("nova_runtime_disabled");
  if (typeof sdk?.BedrockRuntimeClient !== "function" ||
      typeof sdk?.ConverseCommand !== "function" ||
      [authorize, verifyInputTokenBound, recordAudit].some(f => typeof f !== "function"))
    throw deny("nova_runtime_dependencies");
  const ledger = createNovaDynamoBudgetLedger({
    enabled: true, client: dynamoClient, tableName, budgetKey, now
  });
  // Exactly one provider attempt: ambiguous outcomes retain the reservation.
  const client = new sdk.BedrockRuntimeClient({ region: REGION, maxAttempts: 1 });
  const provider = createNovaBedrockCandidate({
    enabled: true, region: REGION, client,
    makeConverseCommand: input => new sdk.ConverseCommand(input),
    authorize, recordAudit,
    reserve: async request => {
      // Verification must be model-specific and cover system/message framing;
      // no heuristic character count or untrusted client flag is accepted.
      const bound = await verifyInputTokenBound(request);
      if (bound?.verified !== true || bound.requestId !== request.id ||
          bound.modelId !== request.modelId || !validBound(bound.upperBound))
        throw deny("nova_runtime_input_bound");
      return ledger.reserve({ ...request, verifiedInputTokenUpperBound: bound.upperBound });
    },
    settle: ledger.settle
  });
  return Object.freeze({
    id: provider.id,
    complete: input => provider.complete(input),
    close: () => client.destroy?.()
  });
}

// Deployment must package the independently reviewed/pinned AWS SDK. This
// dynamic import is only reached after explicit activation by the trusted root.
export async function loadNovaBedrockRuntime(options = {}) {
  if (options.enabled !== true) throw deny("nova_runtime_disabled");
  const sdk = await import("../../../integrations/nova-bedrock-runtime/sdk.mjs");
  return createNovaBedrockRuntime({ ...options, sdk });
}
