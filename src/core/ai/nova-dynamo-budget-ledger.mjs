import { GetItemCommand, TransactWriteItemsCommand } from "@aws-sdk/client-dynamodb";

// Source-only adapter. Dedicated, independently approved table with string pk.
// No table creation, default credentials, network operation or live activation on import.
const fail = code => Object.assign(new Error(code), { code });
const S = value => ({ S: value });
const N = value => ({ N: String(value) });
const integer = n => Number.isSafeInteger(n) && n >= 0;
const readN = (row, key) => {
  const v = row?.[key]?.N;
  return typeof v === "string" && /^(0|[1-9][0-9]*)$/.test(v) ? Number(v) : NaN;
};
const id = v => typeof v === "string" && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(v);
const price = (input, output, a, b) => {
  const value = input * a + output * b;
  if (![input, output, a, b, value].every(integer) || a === 0 || b === 0) throw fail("nova_ledger_unverified_cost");
  return value;
};
export function createNovaDynamoBudgetLedger({ enabled = false, client, tableName, budgetKey, now = Date.now } = {}) {
  if (enabled !== true || typeof client?.send !== "function" ||
      !id(tableName) || !id(budgetKey) || typeof now !== "function") throw fail("nova_ledger_disabled");
  const budgetPk = "budget:" + budgetKey;
  const get = async pk => (await client.send(new GetItemCommand({
    TableName: tableName, Key: { pk: S(pk) }, ConsistentRead: true
  })))?.Item;
  const timestamp = () => {
    const t = now();
    if (!integer(t)) throw fail("nova_ledger_clock");
    return t;
  };
  return Object.freeze({
    async reserve(request) {
      if (!id(request?.id) || !id(request?.modelId) || !integer(request?.maxOutputTokens) || request.maxOutputTokens === 0)
        throw fail("nova_ledger_request");
      const policy = await get(budgetPk);
      const t = timestamp();
      const revision = policy?.revision?.S;
      const expires = readN(policy, "expiresAt");
      const available = readN(policy, "remainingMicros");
      const maxInput = readN(policy, "maxInputTokens");
      const maxOutput = readN(policy, "maxOutputTokens");
      const inputRate = readN(policy, "inputMicrosPerToken");
      const outputRate = readN(policy, "outputMicrosPerToken");
      // Policy must be independently attested, with all non-NOVA spend and billing lag
      // deducted before its remaining allowance is published. Integer rates round up.
      if (policy?.approved?.BOOL !== true || policy?.modelId?.S !== request.modelId ||
          !id(revision) || ![expires, available, maxInput, maxOutput].every(integer) ||
          expires <= t || maxInput === 0 || request.maxOutputTokens > maxOutput)
        throw fail("nova_ledger_policy_denied");
      // Trusted runtime provides a verified bound for the exact serialized request.
      // Reserve the full policy envelope, never a caller-estimated token count.
      if (!integer(request.verifiedInputTokenUpperBound) ||
          request.verifiedInputTokenUpperBound === 0 ||
          request.verifiedInputTokenUpperBound > maxInput)
        throw fail("nova_ledger_input_bound_denied");
      const amount = price(maxInput, request.maxOutputTokens, inputRate, outputRate);
      if (amount > available) throw fail("nova_ledger_budget_denied");
      const reservationId = request.id;
      await client.send(new TransactWriteItemsCommand({ TransactItems: [
        { Update: { TableName: tableName, Key: { pk: S(budgetPk) },
          ConditionExpression: "#rev = :rev AND #ok = :yes AND #expires = :expiry AND #expires > :now AND #remaining >= :amount AND #model = :model AND #maxIn = :maxIn AND #maxOut = :maxOut AND #inRate = :inRate AND #outRate = :outRate",
          UpdateExpression: "SET #remaining = #remaining - :amount",
          ExpressionAttributeNames: { "#rev": "revision", "#ok": "approved", "#expires": "expiresAt", "#remaining": "remainingMicros", "#model": "modelId", "#maxIn": "maxInputTokens", "#maxOut": "maxOutputTokens", "#inRate": "inputMicrosPerToken", "#outRate": "outputMicrosPerToken" },
          ExpressionAttributeValues: { ":rev": S(revision), ":yes": { BOOL: true }, ":now": N(t), ":amount": N(amount), ":expiry": N(expires), ":model": S(request.modelId), ":maxIn": N(maxInput), ":maxOut": N(maxOutput), ":inRate": N(inputRate), ":outRate": N(outputRate) } } },
        { Put: { TableName: tableName, ConditionExpression: "attribute_not_exists(pk)",
          Item: { pk: S("reservation:" + reservationId), budgetPk: S(budgetPk), revision: S(revision),
            modelId: S(request.modelId), state: S("held"), amount: N(amount), maxInput: N(maxInput),
            maxOutput: N(request.maxOutputTokens), inputRate: N(inputRate), outputRate: N(outputRate),
            policyExpiresAt: N(expires), policyMaxOutput: N(maxOutput), createdAt: N(t) } } }
      ] }));
      return { committed: true, requestId: request.id, reservationId };
    },
    async settle(event) {
      if (!id(event?.id) || event.reservationId !== event.id || !id(event.modelId) ||
          !integer(event.inputTokens) || !integer(event.outputTokens)) throw fail("nova_ledger_event");
      const pk = "reservation:" + event.id;
      const row = await get(pk);
      if (row?.budgetPk?.S !== budgetPk || row?.modelId?.S !== event.modelId ||
          !id(row?.revision?.S)) throw fail("nova_ledger_reservation_missing");
      const held = readN(row, "amount");
      const maxInput = readN(row, "maxInput");
      const maxOutput = readN(row, "maxOutput");
      const inputRate = readN(row, "inputRate");
      const outputRate = readN(row, "outputRate");
      // A recorded reservation must match the amount computed at placement.
      // Do not refund or attest a settlement against an inconsistent hold.
      if (!integer(held) || held !== price(maxInput, maxOutput, inputRate, outputRate))
        throw fail("nova_ledger_hold_amount_mismatch");
      const actual = price(event.inputTokens, event.outputTokens, inputRate, outputRate);
      if (event.inputTokens > maxInput || event.outputTokens > maxOutput || actual > held)
        throw fail("nova_ledger_usage_exceeds_hold");
      if (row.state?.S === "settled") {
        if (readN(row, "inputTokens") !== event.inputTokens || readN(row, "outputTokens") !== event.outputTokens ||
            readN(row, "actual") !== actual) throw fail("nova_ledger_settlement_conflict");
        return { committed: true };
      }
      if (row.state?.S !== "held") throw fail("nova_ledger_state");
      const t = timestamp();
      const policyExpiresAt = readN(row, "policyExpiresAt");
      const policyMaxOutput = readN(row, "policyMaxOutput");
      if (![policyExpiresAt, policyMaxOutput].every(integer) || policyMaxOutput < maxOutput)
        throw fail("nova_ledger_policy_snapshot_missing");
      // Refund only into the original, still-current policy. A changed/expired policy
      // retains the full hold for independent reconciliation instead of crediting it twice.
      await client.send(new TransactWriteItemsCommand({ TransactItems: [
        { Update: { TableName: tableName, Key: { pk: S(budgetPk) },
          ConditionExpression: "#rev = :rev AND #ok = :yes AND #expires = :expiry AND #expires > :now AND #model = :model AND #maxIn = :maxIn AND #maxOut = :policyMaxOut AND #inRate = :inRate AND #outRate = :outRate",
          UpdateExpression: "SET #remaining = #remaining + :refund",
          ExpressionAttributeNames: { "#rev": "revision", "#ok": "approved", "#expires": "expiresAt", "#remaining": "remainingMicros", "#model": "modelId", "#maxIn": "maxInputTokens", "#maxOut": "maxOutputTokens", "#inRate": "inputMicrosPerToken", "#outRate": "outputMicrosPerToken" },
          ExpressionAttributeValues: { ":rev": row.revision, ":yes": { BOOL: true }, ":now": N(t), ":refund": N(held - actual), ":expiry": N(policyExpiresAt), ":model": S(event.modelId), ":maxIn": N(maxInput), ":policyMaxOut": N(policyMaxOutput), ":inRate": row.inputRate, ":outRate": row.outputRate } } },
        { Update: { TableName: tableName, Key: { pk: S(pk) },
          ConditionExpression: "#state = :held AND #amount = :amount AND #rev = :rev AND #budgetPk = :budgetPk AND #model = :model AND #maxIn = :maxIn AND #maxOut = :maxOut AND #inRate = :inRate AND #outRate = :outRate AND policyExpiresAt = :expiry AND policyMaxOutput = :policyMaxOut",
          UpdateExpression: "SET #state = :settled, actual = :actual, inputTokens = :input, outputTokens = :output, settledAt = :now",
          ExpressionAttributeNames: { "#state": "state", "#amount": "amount", "#rev": "revision", "#budgetPk": "budgetPk", "#model": "modelId", "#maxIn": "maxInput", "#maxOut": "maxOutput", "#inRate": "inputRate", "#outRate": "outputRate" },
          ExpressionAttributeValues: { ":held": S("held"), ":settled": S("settled"), ":amount": N(held), ":rev": row.revision,
            ":actual": N(actual), ":input": N(event.inputTokens), ":output": N(event.outputTokens), ":now": N(t),
            ":budgetPk": S(budgetPk), ":model": S(event.modelId), ":maxIn": N(maxInput), ":maxOut": N(maxOutput),
            ":inRate": row.inputRate, ":outRate": row.outputRate, ":expiry": N(policyExpiresAt), ":policyMaxOut": N(policyMaxOutput) } } }
      ] }));
      return { committed: true };
    }
  });
}
