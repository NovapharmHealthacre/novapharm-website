import assert from "node:assert/strict";
import test from "node:test";
import {
  planUnifiedCustomerCommerce,
  UNIFIED_COLLECTIONS,
} from "../src/core/unified-customer-commerce.mjs";

const request = "17cce49f-f6b7-452f-8f69-ed448075add0";
const customer = Object.freeze({
  customerId: "CUS_TEST-0001",
  status: "active",
  channel: "business",
  emailVerified: true,
  businessApproved: true,
  accessScopes: ["customer"],
});
const release = Object.freeze({
  productionAccepted: true,
  quoteRequestsEnabled: true,
  bindingOrdersEnabled: true,
  regulatedSalesApproved: false,
  taxVerified: true,
  fulfilmentVerified: true,
  paymentsVerified: true,
  inventoryReservationVerified: true,
});
function offer(sku, collection = "connective", extra = {}) {
  return {
    sku, collection, customerId: customer.customerId, productClass: "consumer",
    entitled: true, rightsVerified: true, saleStatus: "approved",
    allowedChannels: ["business", "personal"], market: "GB",
    minQuantity: 1, maxQuantity: 10, currency: "GBP",
    unitPriceMinor: 1250, priceApproved: true,
    availableToPromiseVerified: true, availableQuantity: 30,
    fulfilmentVerified: true, ...extra,
  };
}
const input = (overrides = {}) => ({
  customer,
  basket: { idempotencyKey: request, lines: [{ sku: "NP-CP-SYNTHETIC-01", quantity: 2 }] },
  offers: [offer("NP-CP-SYNTHETIC-01")],
  release,
  ...overrides,
});

test("all collections map into the same customer Products workspace, not independent checkout portals", () => {
  assert.deepEqual(Object.keys(UNIFIED_COLLECTIONS), ["nutraxin", "connective", "esco"]);
  for (const collection of Object.values(UNIFIED_COLLECTIONS)) {
    assert.match(collection.workspaceRoute, /^\/portal\/products\/\?collection=(?:nutraxin|connective|esco)$/u);
  }
});

test("a verified tenant customer can only be planned for server revalidation, never charged", () => {
  const planned = planUnifiedCustomerCommerce(input());
  assert.equal(planned.state, "checkout_review");
  assert.equal(planned.indicativeSubtotalMinor, 2500);
  assert.equal(planned.groups[0].collection, "connective");
  assert.equal(planned.paymentStarted, false);
  assert.equal(planned.bindingOrderCreated, false);
  assert.equal(planned.stockReserved, false);
  assert.equal(planned.invoiceCreated, false);
});

test("the same customer basket groups NovaBeauty and ESCO without pretending atomic settlement", () => {
  const plan = planUnifiedCustomerCommerce(input({
    basket: {
      idempotencyKey: request,
      lines: [{ sku: "NP-CP-SYNTHETIC-01", quantity: 2 }, { sku: "ESCO-DRESS-0001", quantity: 1 }],
    },
    offers: [offer("NP-CP-SYNTHETIC-01"), offer("ESCO-DRESS-0001", "esco", { unitPriceMinor: 2000 })],
  }));
  assert.equal(plan.state, "split_review_required");
  assert.deepEqual(plan.groups.map(x => x.collection), ["connective", "esco"]);
  assert.equal(plan.indicativeSubtotalMinor, 4500);
  for (const key of ["paymentStarted", "bindingOrderCreated", "invoiceCreated", "stockReserved"]) assert.equal(plan[key], false);
});

test("the basket's client-side price and permission fields cannot change authoritative pricing", () => {
  const plan = planUnifiedCustomerCommerce(input({
    basket: { idempotencyKey: request, lines: [{
      sku: "NP-CP-SYNTHETIC-01", quantity: 2, unitPriceMinor: 1,
      allowed: true, stockAvailable: 1000000, merchantApproved: true,
    }] },
  }));
  assert.equal(plan.state, "checkout_review");
  assert.equal(plan.indicativeSubtotalMinor, 2500);
});

test("release, price, tax, fulfilment and inventory gates default to non-binding outcomes", () => {
  assert.equal(planUnifiedCustomerCommerce(input({ release: {} })).state, "browse_only");
  assert.equal(planUnifiedCustomerCommerce(input({
    release: { ...release, productionAccepted: false },
  })).state, "browse_only");
  assert.equal(planUnifiedCustomerCommerce(input({
    release: { ...release, paymentsVerified: false, quoteRequestsEnabled: false },
  })).state, "browse_only");
  assert.equal(planUnifiedCustomerCommerce(input({
    offers: [offer("NP-CP-SYNTHETIC-01", "connective", { availableQuantity: 0 })],
  })).state, "request_quote");
  assert.equal(planUnifiedCustomerCommerce(input({
    offers: [offer("NP-CP-SYNTHETIC-01", "connective", { priceApproved: false })],
  })).state, "request_quote");
});

test("unverified email, missing linked customer, disabled account, workforce identity are denied", () => {
  for (const changed of [
    { emailVerified: false }, { customerId: null }, { status: "pending" },
    { accessScopes: ["board"] }, { accessScopes: ["employee"] },
    { accessScopes: ["admin"] }, { accessScopes: [] }, { channel: "unknown" },
  ]) {
    assert.equal(planUnifiedCustomerCommerce(input({
      customer: { ...customer, ...changed },
    })).state, "access_denied");
  }
});

test("cross-tenant offers, unknown SKUs and forged quote lines are not disclosed", () => {
  for (const offers of [
    [], [offer("NP-CP-SYNTHETIC-01", "connective", { customerId: "CUS_OTHER-9999" })],
    [offer("NP-CP-SYNTHETIC-01", "unknown")],
    [offer("NP-CP-SYNTHETIC-01", "connective", { entitled: false })],
    [offer("NP-CP-SYNTHETIC-01", "connective", { rightsVerified: false })],
  ]) {
    const denied = planUnifiedCustomerCommerce(input({ offers }));
    assert.equal(denied.state, "blocked");
    assert.equal(denied.reason, "unavailable_or_unauthorised_product");
  }
});

test("unknown, duplicate, fractional, zero and excessive basket quantities fail", () => {
  for (const lines of [
    [], [{ sku: "NP-CP-SYNTHETIC-01", quantity: 0 }],
    [{ sku: "NP-CP-SYNTHETIC-01", quantity: 1.5 }],
    [{ sku: "NP-CP-SYNTHETIC-01", quantity: 10001 }],
    [{ sku: "../../admin", quantity: 2 }],
    [{ sku: "NP-CP-SYNTHETIC-01", quantity: 2 }, { sku: "NP-CP-SYNTHETIC-01", quantity: 1 }],
  ]) {
    assert.equal(planUnifiedCustomerCommerce(input({
      basket: { idempotencyKey: request, lines },
    })).state, "invalid_basket");
  }
});

test("regulated medicines never become orderable without verified regulated approval and trade qualification", () => {
  const medicinal = offer("MED-UK-000001", "esco", { productClass: "medicine" });
  assert.equal(planUnifiedCustomerCommerce(input({
    basket: { idempotencyKey: request, lines: [{ sku: "MED-UK-000001", quantity: 1 }] },
    offers: [medicinal],
  })).reason, "regulated_authorisation_not_released");
  assert.equal(planUnifiedCustomerCommerce(input({
    customer: { ...customer, channel: "personal", businessApproved: false },
    basket: { idempotencyKey: request, lines: [{ sku: "MED-UK-000001", quantity: 1 }] },
    offers: [medicinal],
    release: { ...release, regulatedSalesApproved: true },
  })).state, "blocked");
});

test("only a valid idempotency key may reach checkout review", () => {
  assert.equal(planUnifiedCustomerCommerce(input({
    basket: { idempotencyKey: "untrusted", lines: [{ sku: "NP-CP-SYNTHETIC-01", quantity: 2 }] },
  })).reason, "idempotency_key_required");
  assert.equal(planUnifiedCustomerCommerce(input({
    release: { ...release, bindingOrdersEnabled: false },
  })).state, "request_quote");
});

// Explicitly preserve the owner-approved withdrawal even if stale offer data is forged.
test("withdrawn Nutraxin cannot be ordered, quoted or relabelled as another collection", () => {
  for (const collection of ["nutraxin", "connective", "esco"]) {
    const sku = "NUT-UK-VD3-T120";
    const plan = planUnifiedCustomerCommerce(input({basket: {idempotencyKey: request, lines: [{sku, quantity: 1}]}, offers: [offer(sku, collection)]}));
    assert.equal(plan.state, "blocked");
    assert.equal(plan.reason, "unavailable_or_unauthorised_product");
    assert.equal(plan.paymentStarted, false);
    assert.equal(plan.bindingOrderCreated, false);
  }
  assert.equal(UNIFIED_COLLECTIONS.nutraxin.newOrdersAllowed, false);
});

test("aggregate subtotal outside exact integer range fails before checkout review", () => {
  const a = "NP-CP-SYNTHETIC-01", b = "ESCO-SYNTHETIC-01";
  const plan = planUnifiedCustomerCommerce(input({basket: {idempotencyKey: request, lines: [{sku: a, quantity: 1}, {sku: b, quantity: 1}]}, offers: [offer(a, "connective", {unitPriceMinor: Number.MAX_SAFE_INTEGER}), offer(b, "esco", {unitPriceMinor: 1})]}));
  assert.equal(plan.reason, "basket_amount_outside_safe_range");
  assert.equal(plan.paymentStarted, false);
});
