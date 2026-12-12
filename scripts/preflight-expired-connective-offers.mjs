import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, realpathSync } from "node:fs";
import { sep } from "node:path";
import { pathToFileURL } from "node:url";
import { validGtin } from "../src/core/multibrand-retail.mjs";
import { prepareOffers } from "./prepare-connective-retail-offers.mjs";

const partition = "RETAIL#APPROVED";
const digest = value => createHash("sha256").update(value).digest("hex");
const utcTime = value => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(value)) return NaN;
  const ms = Date.parse(value);
  return Number.isFinite(ms) && new Date(ms).toISOString() === value.replace("Z", ".000Z") ? ms : NaN;
};

export function preflightExpiredOffers({ snapshot, records, catalogue, root, now = Date.now(), verifyImage }) {
  const captured = utcTime(snapshot?.capturedAt);
  assert(Number.isSafeInteger(now) && snapshot?.coverageComplete === true && Array.isArray(snapshot.rows) &&
    captured <= now && now - captured <= 5 * 60_000, "Complete snapshot from the last five minutes required");
  assert(Array.isArray(records) && records.length >= 1 && records.length <= 25, "Expected one batch of 1–25 offers");
  const previous = new Map();
  for (const row of snapshot.rows) {
    const sku = row?.sk?.S;
    assert(row?.pk?.S === partition && typeof sku === "string" && sku.startsWith("NP-CP-") &&
      validGtin(sku.slice(6)) && !previous.has(sku) && typeof row?.offerJson?.S === "string", "Invalid or duplicate snapshot row");
    previous.set(sku, row.offerJson.S);
  }
  const projected = prepareOffers(records, catalogue, root, now, verifyImage);
  const blocked = new Map(projected.blocked.map(row => [row.sku, row.reasons]));
  const candidates = new Map(projected.offers.map(row => [row.sk.S, row.offerJson.S]));
  const rows = records.map(record => {
    const { sku } = record;
    const reasons = [...(blocked.get("NP-CP-" + record.gtin) || [])];
    const raw = previous.get(sku);
    let old;
    try { if (raw !== undefined) old = JSON.parse(raw); } catch { /* Report malformed records without logging raw data. */ }
    if (!old || old.sku !== sku || old.gtin !== record.gtin) reasons.push("Missing or mismatched previous offer");
    else {
      if (old.orderingEnabled !== true || old.priceApproved !== true || old.supplyModel !== "supplier_backed" ||
          old.supplierBackedOrdering !== true) reasons.push("Previous offer was not an enabled supplier-backed offer");
      if (!Number.isSafeInteger(old.expiresAt) || old.expiresAt <= 0 || old.expiresAt * 1000 > captured) {
        reasons.push("Previous offer was not already expired at snapshot");
      }
      if (record.supplyModel !== old.supplyModel || record.pack !== old.pack || record.productClass !== old.productClass ||
          ["netMinor", "grossMinor", "vatBasisPoints"].some(field => record[field] !== old[field])) {
        reasons.push("Price, VAT, pack, product class or supply model needs separate approval");
      }
      for (const key of ["stock", "fulfilment", "sellerDelivery", "ordering"]) {
        const stamp = utcTime(record.evidence?.[key]?.observedAt);
        if (!(stamp > old.expiresAt * 1000 && stamp <= now && now - stamp <= 48 * 3600_000)) {
          reasons.push("Fresh post-expiry " + key + " evidence required");
        }
      }
    }
    if (reasons.length) return { gtin: record.gtin, status: "blocked", reasons };
    return {
      gtin: record.gtin,
      status: "candidate_for_independent_review",
      priorOfferSha256: digest(raw),
      candidateOfferSha256: digest(candidates.get(sku))
    };
  });
  return { mode: "offline_preflight_only", requested: records.length, reviewable: rows.filter(row => row.status !== "blocked").length, rows };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [rootArg, snapshotArg, inputArg, ...extra] = process.argv.slice(2);
    assert(rootArg && snapshotArg && inputArg && !extra.length);
    const root = realpathSync(rootArg);
    const privateJson = path => {
      const file = realpathSync(path);
      assert(file !== root && !file.startsWith(root + sep));
      return JSON.parse(readFileSync(file, "utf8"));
    };
    const report = preflightExpiredOffers({
      root,
      snapshot: privateJson(snapshotArg),
      records: privateJson(inputArg).records,
      catalogue: JSON.parse(readFileSync(root + "/src/content/approved-consumer-catalogue.json", "utf8"))
    });
    console.log(JSON.stringify(report, null, 2));
    if (report.reviewable !== report.requested) process.exitCode = 1;
  } catch {
    console.error("Expiry re-admission preflight refused an invalid input or snapshot. No data was written.");
    process.exitCode = 2;
  }
}
