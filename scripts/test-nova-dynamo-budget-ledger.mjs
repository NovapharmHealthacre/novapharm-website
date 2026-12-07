import assert from "node:assert/strict";
import { test } from "node:test";
import { GetItemCommand, TransactWriteItemsCommand } from "@aws-sdk/client-dynamodb";
import { createNovaDynamoBudgetLedger } from "../src/core/ai/nova-dynamo-budget-ledger.mjs";
const S = S => ({ S });
const N = n => ({ N: String(n) });
const model = "openai.gpt-oss-120b-1:0";
const request = { id: "request-1", modelId: model, maxOutputTokens: 380, verifiedInputTokenUpperBound: 1000 };
const event = { id: request.id, reservationId: request.id, modelId: model, inputTokens: 100, outputTokens: 50 };
function harness(overrides = {}) {
  const calls = [];
  const policy = { revision: S("r1"), approved: { BOOL: true }, modelId: S(model),
    expiresAt: N(2000), remainingMicros: N(100000), maxInputTokens: N(1000),
    maxOutputTokens: N(380), inputMicrosPerToken: N(2), outputMicrosPerToken: N(4), ...overrides };
  let row;
  const client = { async send(cmd) {
    calls.push(cmd);
    if (cmd instanceof GetItemCommand) return { Item: cmd.input.Key.pk.S.startsWith("budget:") ? policy : row };
    assert.ok(cmd instanceof TransactWriteItemsCommand);
    const [budget, reservation] = cmd.input.TransactItems;
    const values = budget.Update.ExpressionAttributeValues;
    assert.equal(values[":rev"].S, policy.revision.S);
    if (reservation.Put) {
      if (row || Number(policy.remainingMicros.N) < Number(values[":amount"].N)) throw Error("conditional denial");
      row = reservation.Put.Item;
      policy.remainingMicros = N(Number(policy.remainingMicros.N) - Number(values[":amount"].N));
    } else {
      if (row.state.S !== "held") throw Error("conditional denial");
      for (const [, name, parameter] of budget.Update.ConditionExpression.matchAll(/(#[A-Za-z]+) = (:[A-Za-z]+)/g)) {
        const attribute = budget.Update.ExpressionAttributeNames[name];
        if (!attribute || JSON.stringify(values[parameter]) !== JSON.stringify(policy[attribute])) throw Error("conditional denial");
      }
      const v = reservation.Update.ExpressionAttributeValues;
      row = { ...row, state: S("settled"), actual: v[":actual"], inputTokens: v[":input"], outputTokens: v[":output"] };
      policy.remainingMicros = N(Number(policy.remainingMicros.N) + Number(values[":refund"].N));
    }
    return {};
  } };
  const ledger = createNovaDynamoBudgetLedger({ enabled: true, client, tableName: "test-ledger", budgetKey: "approved-scope", now: () => 1000 });
  return { ledger, calls, policy, changeHeldAmount(amount) { row = { ...row, amount }; } };
}
test("ledger default-off", () => assert.throws(() => createNovaDynamoBudgetLedger(), /disabled/));
test("atomic hold and settlement use integer micros and duplicate settlement cannot refund twice", async () => {
  const { ledger, calls, policy } = harness();
  assert.deepEqual(await ledger.reserve(request), { committed: true, requestId: request.id, reservationId: request.id });
  assert.equal(policy.remainingMicros.N, "96480");
  const tx = calls[1].input.TransactItems;
  assert.match(tx[0].Update.ConditionExpression, /#remaining >= :amount/);
  assert.equal(tx[1].Put.ConditionExpression, "attribute_not_exists(pk)");
  await assert.rejects(ledger.reserve(request), /conditional denial/);
  assert.equal(policy.remainingMicros.N, "96480");
  await ledger.settle(event);
  assert.equal(policy.remainingMicros.N, "99600");
  await ledger.settle(event);
  assert.equal(policy.remainingMicros.N, "99600");
  await assert.rejects(ledger.settle({ ...event, outputTokens: 51 }), /settlement_conflict/);
});
test("unknown, stale, insufficient or wrong-model policy denies before writes", async () => {
  for (const [overrides, pattern] of [
    [{ approved: { BOOL: false } }, /policy_denied/],
    [{ expiresAt: N(1000) }, /policy_denied/],
    [{ remainingMicros: N(1) }, /budget_denied/],
    [{ modelId: S("different") }, /policy_denied/],
    [{ inputMicrosPerToken: N(0) }, /unverified_cost/]
  ]) {
    const { ledger, calls } = harness(overrides);
    await assert.rejects(ledger.reserve(request), pattern);
    assert.equal(calls.length, 1);
  }
});
test("usage outside reserved envelope retains hold", async () => {
  const { ledger, policy } = harness();
  await ledger.reserve(request);
  await assert.rejects(ledger.settle({ ...event, inputTokens: 1001 }), /usage_exceeds_hold/);
  assert.equal(policy.remainingMicros.N, "96480");
});

test("missing or excessive verified input bounds deny before reservation", async () => {
  for (const value of [undefined, null, 0, 1001, 1.5]) {
    const { ledger, calls } = harness();
    await assert.rejects(ledger.reserve({ ...request, verifiedInputTokenUpperBound: value }), /input_bound_denied/);
    assert.equal(calls.length, 1);
  }
});


test("reservation binds the exact priced policy snapshot, even if revision is reused", async () => {
  const { ledger, calls } = harness();
  await ledger.reserve(request);
  const update = calls[1].input.TransactItems[0].Update;
  for (const [key, val, expected] of [
    ["#expires", ":expiry", N(2000)], ["#model", ":model", S(model)],
    ["#maxIn", ":maxIn", N(1000)], ["#maxOut", ":maxOut", N(380)],
    ["#inRate", ":inRate", N(2)], ["#outRate", ":outRate", N(4)]
  ]) {
    assert.ok(update.ConditionExpression.includes(key + " = " + val));
    assert.deepEqual(update.ExpressionAttributeValues[val], expected);
  }
});
test("settlement binds original reservation ownership and token-price envelope", async () => {
  const { ledger, calls } = harness();
  await ledger.reserve(request);
  await ledger.settle(event);
  const update = calls[3].input.TransactItems[1].Update;
  for (const [key, val, expected] of [
    ["#budgetPk", ":budgetPk", S("budget:approved-scope")], ["#model", ":model", S(model)],
    ["#maxIn", ":maxIn", N(1000)], ["#maxOut", ":maxOut", N(380)],
    ["#inRate", ":inRate", N(2)], ["#outRate", ":outRate", N(4)]
  ]) {
    assert.ok(update.ConditionExpression.includes(key + " = " + val));
    assert.deepEqual(update.ExpressionAttributeValues[val], expected);
  }
});

test("same policy revision cannot refund into a changed budget envelope", async () => {
  for (const [attribute, changed] of [
    ["modelId", S("different")], ["expiresAt", N(2100)], ["maxInputTokens", N(1001)],
    ["maxOutputTokens", N(450)], ["inputMicrosPerToken", N(3)], ["outputMicrosPerToken", N(5)]
  ]) {
    const { ledger, policy, calls } = harness();
    await ledger.reserve(request);
    policy[attribute] = changed;
    await assert.rejects(ledger.settle(event), /conditional denial/, attribute);
    assert.equal(policy.remainingMicros.N, "96480", attribute);
    assert.equal(calls[3].input.TransactItems[1].Update.ConditionExpression.includes("policyExpiresAt = :expiry"), true);
  }
});
test("settlement uses the original policy output ceiling, not the request's smaller reservation", async () => {
  const { ledger, policy } = harness({ maxOutputTokens: N(500) });
  await ledger.reserve(request);
  assert.deepEqual(await ledger.settle(event), { committed: true });
  assert.equal(policy.remainingMicros.N, "99600");
});

test("inconsistent recorded hold requires reconciliation before any refund", async () => {
  for (const amount of [N(3521), N(3519), N(0), { N: "9007199254740992" }]) {
    const { ledger, calls, policy, changeHeldAmount } = harness();
    await ledger.reserve(request);
    changeHeldAmount(amount);
    await assert.rejects(ledger.settle(event), /nova_ledger_hold_amount_mismatch/);
    assert.equal(policy.remainingMicros.N, "96480");
    assert.equal(calls.filter(cmd => cmd instanceof TransactWriteItemsCommand).length, 1);
  }
});
