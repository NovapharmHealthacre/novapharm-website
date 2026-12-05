import { createHash } from "node:crypto";
import { planUnifiedCustomerCommerce } from "./unified-customer-commerce.mjs";

// Server-only, non-binding review evidence. Never a payment token or order.
// Both inputs and stored review records must come from tenant-scoped authorities.
const revision = value => typeof value === "string" && /^[A-Za-z0-9._:-]{1,128}$/.test(value);
const digest = value => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const compare = (a,b) => a < b ? -1 : a > b ? 1 : 0;
const blocked = reason => Object.freeze({ state:"blocked",reason, bindingOrderCreated:false,paymentStarted:false,stockReserved:false,invoiceCreated:false });

export function bindUnifiedCommerceReview(input, now = Date.now()) {
  const plan = planUnifiedCustomerCommerce(input);
  if (!["checkout_review","split_review_required"].includes(plan.state)) return blocked("review_not_eligible");
  if (!Number.isSafeInteger(now) || now < 0 || !revision(input.release?.revision)) return blocked("release_revision_required");
  const bySku = new Map(input.offers.map(o => [o.sku,o]));
  const groups = [];
  let expiresAt = now + 300000;
  if (!Number.isSafeInteger(expiresAt)) return blocked("invalid_clock");
  for (const group of plan.groups) {
    const lines = [];
    for (const line of group.lines) {
      const offer = bySku.get(line.sku);
      if (!revision(offer?.revision) || !Number.isSafeInteger(offer.expiresAt) || offer.expiresAt <= now) return blocked("fresh_offer_revision_required");
      expiresAt = Math.min(expiresAt,offer.expiresAt);
      lines.push({sku:line.sku,quantity:line.quantity,offerRevision:offer.revision,unitPriceMinor:offer.unitPriceMinor,productClass:offer.productClass,offerExpiresAt:offer.expiresAt});
    }
    lines.sort((a,b)=>compare(a.sku,b.sku));
    groups.push({collection:group.collection,currency:group.currency,indicativeSubtotalMinor:group.indicativeSubtotalMinor,lines});
  }
  groups.sort((a,b)=>compare(a.collection+":"+a.currency,b.collection+":"+b.currency));
  const evidence = {version:1,customerId:input.customer.customerId,channel:input.customer.channel,idempotencyKey:input.basket.idempotencyKey.toLowerCase(),releaseRevision:input.release.revision,reviewState:plan.state,groups};
  return Object.freeze({state:"review_bound",customerId:evidence.customerId,idempotencyKey:evidence.idempotencyKey,fingerprint:digest(evidence),expiresAt,reviewState:plan.state,bindingOrderCreated:false,paymentStarted:false,stockReserved:false,invoiceCreated:false});
}

export function revalidateUnifiedCommerceReview(stored, input, now=Date.now()) {
  if (stored?.state !== "review_bound" || !Number.isSafeInteger(now) || !Number.isSafeInteger(stored.expiresAt) || now >= stored.expiresAt) return blocked("review_expired_or_missing");
  const current = bindUnifiedCommerceReview(input,now);
  if (current.state !== "review_bound" || stored.customerId !== current.customerId || stored.idempotencyKey !== current.idempotencyKey || stored.fingerprint !== current.fingerprint || stored.reviewState !== current.reviewState) return blocked("review_changed");
  // This is evidence only; a separate durable transaction must atomically
  // enforce idempotency, revalidate authorities, reserve stock and record audit.
  return Object.freeze({...current,state:"review_revalidated",expiresAt:Math.min(stored.expiresAt,current.expiresAt)});
}
