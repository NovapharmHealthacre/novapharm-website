import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { preflightExpiredOffers } from "./preflight-expired-connective-offers.mjs";

function fixture() {
  const gtin = "5010058089785", sku = "NP-CP-" + gtin;
  const now = Date.parse("2026-12-07T12:00:00Z");
  const pack = {
    name: "Test supplement", brand: "Fixture", pack: "30 tablets", category: "Vitamins",
    productClass: "food_supplement", image: "/assets/media/products/connective/" + gtin + "/front-800.webp"
  };
  const catalogue = [{ ...pack, ean: gtin, identityConfirmed: true, imageRightsConfirmed: true, publicListingApproved: true }];
  const retail = { ...pack, sku, gtin, netMinor: 500, vatBasisPoints: 2000, grossMinor: 600, supplyModel: "supplier_backed" };
  const prior = { ...retail, expiresAt: Math.floor(now / 1000) - 3600, priceApproved: true, orderingEnabled: true,
    supplierBackedOrdering: true };
  const record = {
    ...retail, imageSha256: "a".repeat(64), availableQuantity: 4, expiresAt: Math.floor(now / 1000) + 3600,
    evidence: Object.fromEntries(["stock", "retailAuthority", "retailPrice", "vat", "fulfilment", "sellerDelivery", "ordering"].map(key =>
      [key, { reference: "private-test-receipt", reviewedBy: "Test reviewer", observedAt: "2026-12-07T11:30:00Z", confirmed: true }]))
  };
  const priorRow = { pk: { S: "RETAIL#APPROVED" }, sk: { S: sku }, offerJson: { S: JSON.stringify(prior, null, 2) } };
  const snapshot = { capturedAt: "2026-12-07T11:59:00Z", coverageComplete: true, rows: [priorRow] };
  return { args: { records: [record], snapshot, catalogue, root: ".", now, verifyImage: () => true }, prior, priorRow, record };
}

test("an expired unchanged offer can reach review; only hashes leave preflight", () => {
  const { args, priorRow } = fixture();
  const report = preflightExpiredOffers(args);
  assert.equal(report.mode, "offline_preflight_only");
  assert.equal(report.reviewable, 1);
  assert.equal(report.rows[0].priorOfferSha256, createHash("sha256").update(priorRow.offerJson.S).digest("hex"));
  assert.match(report.rows[0].candidateOfferSha256, /^[0-9a-f]{64}$/);
  assert.doesNotMatch(JSON.stringify(report), /private-test-receipt|grossMinor|offerJson|TransactWrite/);
});

test("active, withdrawn, mismatched, malformed and absent records do not pass", () => {
  for (const change of [{ expiresAt: 9999999999 }, { orderingEnabled: false }, { gtin: "wrong" }, { expiresAt: 0 }, { supplierBackedOrdering: false }]) {
    const { args, prior, priorRow } = fixture();
    priorRow.offerJson.S = JSON.stringify({ ...prior, ...change });
    assert.equal(preflightExpiredOffers(args).reviewable, 0);
  }
  for (const mode of ["missing", "malformed"]) {
    const { args, priorRow } = fixture();
    if (mode === "missing") args.snapshot.rows = [];
    else priorRow.offerJson.S = "{{";
    assert.match(preflightExpiredOffers(args).rows[0].reasons.join(" "), /previous offer/);
  }
});

test("expired evidence, missing confirmation, conflicting price or pack, and rejected catalogue block review", () => {
  const changes = [
    ({ record }) => { record.evidence.stock.observedAt = "2026-12-07T10:59:00Z"; },
    ({ record }) => { record.evidence.stock.observedAt = "2026-12-07T12:01:00Z"; },
    ({ record }) => { record.evidence.fulfilment.confirmed = false; },
    ({ record }) => { record.netMinor = 600; record.grossMinor = 720; },
    ({ record }) => { record.pack = "60 tablets"; },
    ({ args }) => { args.catalogue[0].publicListingApproved = false; },
    ({ record }) => { record.expiresAt = 0; }
  ];
  for (const change of changes) {
    const sample = fixture();
    change(sample);
    const report = preflightExpiredOffers(sample.args);
    assert.equal(report.reviewable, 0);
    assert.equal(report.rows[0].priorOfferSha256, undefined);
  }
});

test("duplicate, incomplete, stale or future evidence snapshots are refused", () => {
  for (const change of [
    s => { s.coverageComplete = false; },
    s => { s.capturedAt = "2026-12-07T11:54:00Z"; },
    s => { s.capturedAt = "2026-12-07T12:01:00Z"; },
    s => { s.rows.push(s.rows[0]); }
  ]) {
    const { args } = fixture();
    change(args.snapshot);
    assert.throws(() => preflightExpiredOffers(args));
  }
});
