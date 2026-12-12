import assert from "node:assert/strict";
import { test } from "node:test";
import { createNovaBedrockCandidate, NOVA_BEDROCK_MODELS } from "../src/core/ai/provider-bedrock-candidate.mjs";
const manifest = { verifiedServerSide: true, externalAiRightsApproved: true, humanReviewRequired: true, sourceIds: ["synthetic-1"] };
const input = { system: "Review public synthetic evidence.", prompt: "Summarize the sample.", sourceManifest: manifest };
function harness(overrides = {}) {
  const calls = [];
  const provider = createNovaBedrockCandidate({
    enabled: true,
    authorize: async r => ({ approved: true, dataClass: "public-nonpersonal", modelId: r.modelId,
      providerRightsApproved: true, productionWriteAllowed: false, globalProcessingApproved: true }),
    reserve: async r => { calls.push("reserve"); return { committed: true, requestId: r.id, reservationId: "reservation-1" }; },
    recordAudit: async e => { calls.push(e.stage); assert.equal("prompt" in e, false); return { committed: true }; },
    settle: async e => { calls.push("settle"); assert.equal(e.inputTokens, 30); return { committed: true }; },
    makeConverseCommand: x => x,
    client: { send: async x => { calls.push("send"); assert.equal(x.inferenceConfig.maxTokens, 380);
      assert.ok(Object.values(NOVA_BEDROCK_MODELS).includes(x.modelId)); assert.equal("toolConfig" in x, false);
      return { stopReason: "end_turn", usage: { inputTokens: 30, outputTokens: 10 }, output: { message: { content: [{ text: "Synthetic draft." }] } } }; } },
    ...overrides
  });
  return { calls, provider };
}
test("default off and missing dependencies fail closed", () => {
  assert.throws(() => createNovaBedrockCandidate(), /disabled/);
  assert.throws(() => createNovaBedrockCandidate({ enabled: true }), /dependencies_missing/);
});
test("both model tiers use the governed command and settlement lifecycle", async () => {
  for (const tier of ["operational", "advanced"]) {
    const { calls, provider } = harness();
    const result = await provider.complete({ ...input, tier });
    assert.equal(result.modelId, NOVA_BEDROCK_MODELS[tier]);
    assert.equal(result.productionCertified, false);
    assert.deepEqual(calls, ["reserve", "preflight", "send", "settle", "completed"]);
  }
});
test("unapproved global processing, private data and unapproved models deny egress", async () => {
  const grant = { approved: true, providerRightsApproved: true, productionWriteAllowed: false };
  for (const dataClass of ["public-nonpersonal", "private"]) {
    const { calls, provider } = harness({ authorize: async r => ({ ...grant, modelId: r.modelId, dataClass }) });
    await assert.rejects(provider.complete({ ...input, tier: "advanced" }), /authority_rejected/);
    assert.equal(calls.length, 0);
  }
  const { calls, provider } = harness();
  await assert.rejects(provider.complete({ ...input, tier: "constructor" }), /model_rejected/);
  await assert.rejects(provider.complete({ ...input, sourceManifest: { ...manifest, sourceIds: ["same", "same"] } }), /source_rights/);
  assert.equal(calls.length, 0);
});
test("budget denial, missing audit and revoked authority never send", async () => {
  for (const [overrides, pattern] of [
    [{ reserve: async () => ({ committed: false }) }, /budget_denied/],
    [{ recordAudit: async () => ({ committed: false }) }, /audit_denied/]
  ]) {
    const { calls, provider } = harness(overrides);
    await assert.rejects(provider.complete(input), pattern);
    assert.equal(calls.includes("send"), false);
  }
  let checks = 0;
  const { calls, provider } = harness({ authorize: async r => ({ approved: ++checks === 1,
    modelId: r.modelId, dataClass: "public-nonpersonal", providerRightsApproved: true, productionWriteAllowed: false }) });
  await assert.rejects(provider.complete(input), /authority_rejected/);
  assert.equal(calls.includes("send"), false);
});
test("ambiguous upstream usage cannot release a draft or trigger fallback", async () => {
  let sends = 0;
  const { calls, provider } = harness({ client: { send: async () => { sends++; return {}; } } });
  await assert.rejects(provider.complete(input), /usage_unverified/);
  assert.equal(sends, 1);
  assert.equal(calls.includes("settle"), false);
});

test("unaccounted cached usage and inconsistent token totals retain the reservation", async () => {
  for (const usage of [
    { inputTokens: 30, outputTokens: 10, cacheReadInputTokens: 1 },
    { inputTokens: 30, outputTokens: 10, cacheWriteInputTokens: 1 },
    { inputTokens: 30, outputTokens: 10, totalTokens: 41 },
    { inputTokens: Number.MAX_SAFE_INTEGER, outputTokens: 10 },
    { inputTokens: 30, outputTokens: 10, cacheReadInputTokens: null }
  ]) {
    let sends = 0;
    const { calls, provider } = harness({ client: { send: async () => {
      sends++;
      return { usage, stopReason: "end_turn", output: { message: { content: [{ text: "Draft" }] } } };
    } } });
    await assert.rejects(provider.complete(input), /usage_unverified/);
    assert.equal(sends, 1);
    assert.equal(calls.includes("settle"), false);
    assert.equal(calls.includes("completed"), false);
  }
});
test("consistent total and explicit zero cache usage can settle", async () => {
  const { calls, provider } = harness({ client: { send: async () => ({
    usage: { inputTokens: 30, outputTokens: 10, totalTokens: 40, cacheReadInputTokens: 0, cacheWriteInputTokens: 0 },
    stopReason: "end_turn", output: { message: { content: [{ text: "Draft" }] } }
  }) } });
  assert.equal((await provider.complete(input)).productionCertified, false);
  assert.ok(calls.includes("settle"));
});
test("mixed content union cannot release a draft after valid usage settlement", async () => {
  const { calls, provider } = harness({ client: { send: async () => ({
    usage: { inputTokens: 30, outputTokens: 10 }, stopReason: "end_turn",
    output: { message: { content: [{ text: "Draft", reasoningContent: { reasoningText: { text: "Do not release" } } }] } }
  }) } });
  await assert.rejects(provider.complete(input), /incomplete_response/);
  assert.ok(calls.includes("settle"));
});

test("coherent source-rights revocation after reservation and audit prevents Bedrock egress", async()=>{
  let checks=0;
  const {calls,provider}=harness();
  await assert.rejects(provider.complete({...input,verifyEgressAuthority:async()=>++checks===1}),/authority_rejected/);
  assert.deepEqual(calls,["reserve","preflight"]);
  assert.equal(checks,2);
});
test("coherent source-rights revocation after settlement suppresses draft",async()=>{
  let checks=0;
  const {calls,provider}=harness();
  await assert.rejects(provider.complete({...input,verifyEgressAuthority:async()=>++checks<3}),/authority_rejected/);
  assert.deepEqual(calls,["reserve","preflight","send","settle","completed"]);
  assert.equal(checks,3);
});

function converseFixture(content, stopReason = "end_turn") {
  return { usage: { inputTokens: 30, outputTokens: 55 }, stopReason,
    output: { message: { role: "assistant", content } } };
}
test("documented reasoning blocks never enter the draft, audit, or reservation settlement", async () => {
  const reasoningText = { reasoningText: { text: "INTERNAL_SENTINEL", signature: "SIGNATURE_SENTINEL" } };
  const redacted = { redactedContent: new Uint8Array([65, 66, 67]) };
  const recorded = [];
  const { provider } = harness({
    client: { send: async () => converseFixture([
      { reasoningContent: reasoningText }, { text: "Product-name fixture." },
      { reasoningContent: redacted }, { text: "Human review required." },
    ]) },
    recordAudit: async event => { recorded.push(event); return { committed: true }; },
    settle: async event => { assert.equal(event.outputTokens, 55); recorded.push(event); return { committed: true }; },
  });
  const result = await provider.complete(input);
  assert.equal(result.text, "Product-name fixture.\nHuman review required.");
  assert.equal(result.productionCertified, false);
  assert.equal(result.productionWriteAllowed, false);
  assert.doesNotMatch(JSON.stringify({ result, recorded }), /SENTINEL|reasoning|redactedContent/);
});

test("reasoning-only, malformed reasoning, tools and incomplete turns never return a draft", async () => {
  const valid = { reasoningContent: { reasoningText: { text: "Synthetic rationale" } } };
  for (const [content, stop] of [
    [[valid], "end_turn"],
    [[valid, { text: "Answer." }], "max_tokens"],
    [[{ reasoningContent: { reasoningText: { signature: "not-a-text-block" } } }, { text: "Answer." }], "end_turn"],
    [[{ reasoningContent: { reasoningText: { text: "one" }, redactedContent: new Uint8Array([1]) } }, { text: "Answer." }], "end_turn"],
    [[{ reasoningContent: { redactedContent: "not-sdk-binary" } }, { text: "Answer." }], "end_turn"],
    [[valid, { text: "Answer." }, { toolUse: { name: "not-allowed" } }], "end_turn"]
  ]) {
    const { calls, provider } = harness({ client: { send: async () => converseFixture(content, stop) } });
    await assert.rejects(provider.complete(input), /(?:incomplete_response|output_rejected)/);
    assert.ok(calls.includes("settle"));
  }
});
